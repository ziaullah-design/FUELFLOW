import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BackupStatus, RestoreTestStatus } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedDeveloper } from '../middleware/devAuth.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  type BackupStorageProvider,
  decryptBackupBuffer,
  encryptBackupBuffer,
  LocalBackupStorageProvider,
  S3CompatibleBackupStorageProvider,
} from './backupStorage.service.js';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BACKUP_DIR = env.BACKUP_DIR
  ? path.resolve(env.BACKUP_DIR)
  : path.resolve(__dirname, '../../backups');
export const UPLOADS_DIR = env.UPLOADS_DIR
  ? path.resolve(env.UPLOADS_DIR)
  : path.resolve(__dirname, '../../uploads');

export function getConfiguredStorageProvider(): BackupStorageProvider {
  if (
    (env.BACKUP_STORAGE_PROVIDER === 'S3' || env.BACKUP_STORAGE_PROVIDER === 'R2') &&
    env.BACKUP_S3_BUCKET &&
    env.BACKUP_S3_ACCESS_KEY_ID &&
    env.BACKUP_S3_SECRET_ACCESS_KEY
  ) {
    const endpoint =
      env.BACKUP_S3_ENDPOINT ||
      `https://s3.${env.BACKUP_S3_REGION || 'us-east-1'}.amazonaws.com`;
    return new S3CompatibleBackupStorageProvider({
      providerName: env.BACKUP_STORAGE_PROVIDER,
      endpoint,
      bucket: env.BACKUP_S3_BUCKET,
      region: env.BACKUP_S3_REGION || 'auto',
      accessKeyId: env.BACKUP_S3_ACCESS_KEY_ID,
      secretAccessKey: env.BACKUP_S3_SECRET_ACCESS_KEY,
      prefix: env.BACKUP_S3_PREFIX,
    });
  }
  return new LocalBackupStorageProvider(BACKUP_DIR);
}

export function getBackupConfigurationSummary() {
  return {
    storageProvider: env.BACKUP_STORAGE_PROVIDER,
    encryptionEnabled: Boolean(env.BACKUP_ENCRYPTION_KEY),
    retentionDays: env.BACKUP_RETENTION_DAYS,
    retentionCount: env.BACKUP_RETENTION_COUNT,
    autoBackupEnabled: env.AUTO_BACKUP_ENABLED === 'true',
    autoBackupIntervalHours: env.AUTO_BACKUP_INTERVAL_HOURS,
    offsiteBucketConfigured: Boolean(
      env.BACKUP_STORAGE_PROVIDER !== 'LOCAL' && env.BACKUP_S3_BUCKET
    ),
  };
}

function getCleanDatabaseUrl(): string {
  const raw = env.DATABASE_URL;
  if (!raw) {
    throw new AppError(
      'Database connection is not configured on this server.',
      500,
      'DATABASE_NOT_CONFIGURED'
    );
  }
  return raw.replace(/\?.*$/, '');
}

async function findPgBinary(binaryName: 'pg_dump' | 'psql'): Promise<string> {
  if (process.platform === 'win32') {
    const pgRoot = 'C:\\Program Files\\PostgreSQL';
    try {
      const versions = await fs.readdir(pgRoot);
      for (const ver of versions.sort().reverse()) {
        const candidate = path.join(pgRoot, ver, 'bin', `${binaryName}.exe`);
        try {
          await fs.access(candidate);
          return candidate;
        } catch {
          // continue searching
        }
      }
    } catch {
      // fallback to PATH
    }
  }
  return binaryName;
}

function computeBufferSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function listUploadedFiles(): Promise<string[]> {
  try {
    await fs.mkdir(UPLOADS_DIR, { recursive: true });
    const entries = await fs.readdir(UPLOADS_DIR, { withFileTypes: true });
    return entries.filter((e) => e.isFile()).map((e) => e.name);
  } catch {
    return [];
  }
}

async function createUploadsArchive(stamp: string, tempDir: string): Promise<{ name: string; buffer: Buffer } | null> {
  const uploadedFiles = await listUploadedFiles();
  if (uploadedFiles.length === 0) return null;

  if (process.platform === 'win32') {
    const zipName = `fuelflow_uploads_${stamp}.zip`;
    const zipPath = path.join(tempDir, zipName);
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path "${UPLOADS_DIR}\\*" -DestinationPath "${zipPath}" -Force`,
    ]);
    return { name: zipName, buffer: await fs.readFile(zipPath) };
  }

  const tarName = `fuelflow_uploads_${stamp}.tar.gz`;
  const tarPath = path.join(tempDir, tarName);
  await execFileAsync('tar', ['-czf', tarPath, '-C', UPLOADS_DIR, '.']);
  return { name: tarName, buffer: await fs.readFile(tarPath) };
}

async function extractUploadsArchive(archiveName: string, archivePath: string, destDir: string): Promise<number> {
  await fs.mkdir(destDir, { recursive: true });
  if (archiveName.endsWith('.zip') && process.platform === 'win32') {
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Expand-Archive -Path "${archivePath}" -DestinationPath "${destDir}" -Force`,
    ]);
  } else if (archiveName.endsWith('.tar.gz')) {
    await execFileAsync('tar', ['-xzf', archivePath, '-C', destDir]);
  }
  const entries = await fs.readdir(destDir);
  return entries.length;
}

function resolveSafeBackupPath(fileName: string): string {
  const safeName = path.basename(fileName);
  if (safeName !== fileName) {
    throw new AppError('Invalid backup file name.', 400, 'INVALID_BACKUP_FILE');
  }
  return path.join(BACKUP_DIR, safeName);
}

async function readStoredBackupBuffer(fileName: string, offsiteKey?: string | null): Promise<Buffer> {
  const localPath = resolveSafeBackupPath(fileName);
  try {
    return await fs.readFile(localPath);
  } catch {
    const storage = getConfiguredStorageProvider();
    if (storage.providerName !== 'LOCAL' && offsiteKey) {
      return storage.getObject(offsiteKey);
    }
    throw new AppError('Backup file is missing from server storage.', 404, 'BACKUP_FILE_MISSING');
  }
}

export async function runRealBackup(
  dev: AuthenticatedDeveloper | null,
  options: { installationId?: string; notes?: string } = {}
) {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fuelflow_bak_'));
  const pgDump = await findPgBinary('pg_dump');
  const cleanUrl = getCleanDatabaseUrl();

  const stamp = new Date()
    .toISOString()
    .replace(/[-:T]/g, '')
    .slice(0, 15)
    .replace(/^(\d{8})(\d{6}).*/, '$1_$2');
  const rawSqlName = `fuelflow_db_${stamp}.sql`;
  const rawSqlPath = path.join(tempDir, rawSqlName);

  try {
    try {
      await execFileAsync(
        pgDump,
        ['--no-owner', '--no-privileges', '--clean', '--if-exists', '-f', rawSqlPath, cleanUrl],
        { timeout: 60_000 }
      );
    } catch (err) {
      const failed = await prisma.backupRecord.create({
        data: {
          installationId: options.installationId ?? null,
          status: BackupStatus.FAILED,
          storageProvider: env.BACKUP_STORAGE_PROVIDER,
          locationLabel: `backups/${rawSqlName}`,
          notes: options.notes || 'Backup failed while exporting database.',
        },
      });
      throw new AppError(
        `Could not create database backup. Please ensure PostgreSQL tools are installed on the server. (${failed.id})`,
        500,
        'BACKUP_FAILED',
        err instanceof Error ? err.message : undefined
      );
    }

    const sqlBuffer = await fs.readFile(rawSqlPath);
    if (sqlBuffer.length < 100) {
      throw new AppError(
        'Backup file was empty or incomplete, so it was not marked as safe.',
        500,
        'BACKUP_VERIFICATION_FAILED'
      );
    }

    const head = sqlBuffer.subarray(0, 2048).toString('utf8');
    if (!head.includes('PostgreSQL database dump') && !head.includes('SET ')) {
      throw new AppError('Backup file failed integrity verification.', 500, 'BACKUP_VERIFICATION_FAILED');
    }

    const encKey = env.BACKUP_ENCRYPTION_KEY;
    const isEncrypted = Boolean(encKey);

    const primaryFileName = isEncrypted ? `${rawSqlName}.enc` : rawSqlName;
    const primaryPayload = encKey ? encryptBackupBuffer(sqlBuffer, encKey) : sqlBuffer;
    const checksumSha256 = computeBufferSha256(primaryPayload);

    // Always write a local copy for quick download/verification
    await fs.writeFile(path.join(BACKUP_DIR, primaryFileName), primaryPayload);

    // Create identifiable uploaded-files archive if uploads exist
    const uploadsArchive = await createUploadsArchive(stamp, tempDir);
    let finalUploadsName: string | null = null;
    if (uploadsArchive) {
      finalUploadsName = isEncrypted ? `${uploadsArchive.name}.enc` : uploadsArchive.name;
      const uploadsPayload = encKey
        ? encryptBackupBuffer(uploadsArchive.buffer, encKey)
        : uploadsArchive.buffer;
      await fs.writeFile(path.join(BACKUP_DIR, finalUploadsName), uploadsPayload);
    }

    // Upload to configured storage provider (LOCAL or S3/R2 off-site)
    const storage = getConfiguredStorageProvider();
    let offsiteKey: string | null = null;
    if (storage.providerName !== 'LOCAL') {
      const uploaded = await storage.putObject(primaryFileName, primaryPayload);
      const remoteHead = await storage.headObject(uploaded.key);
      if (!remoteHead.exists) {
        throw new AppError('Off-site backup upload verification failed.', 500, 'OFFSITE_UPLOAD_FAILED');
      }
      offsiteKey = uploaded.key;

      if (finalUploadsName) {
        const uploadsBuf = await fs.readFile(path.join(BACKUP_DIR, finalUploadsName));
        await storage.putObject(finalUploadsName, uploadsBuf);
      }
    }

    return prisma.$transaction(async (tx) => {
      const record = await tx.backupRecord.create({
        data: {
          installationId: options.installationId ?? null,
          status: BackupStatus.VERIFIED,
          fileName: primaryFileName,
          uploadsFileName: finalUploadsName,
          checksumSha256,
          includesFiles: Boolean(finalUploadsName),
          sizeBytes: primaryPayload.length,
          storageProvider: storage.providerName,
          offsiteKey,
          isEncrypted,
          locationLabel: offsiteKey
            ? `${storage.providerName}:${offsiteKey}`
            : `backups/${primaryFileName}`,
          notes:
            options.notes ||
            (finalUploadsName
              ? `Verified DB + uploaded files (${finalUploadsName})${isEncrypted ? ' [AES-256-GCM]' : ''}`
              : `Verified PostgreSQL database backup${isEncrypted ? ' [AES-256-GCM]' : ''}`),
          verifiedAt: new Date(),
        },
      });

      if (dev) {
        await tx.developerAuditLog.create({
          data: {
            developerId: dev.id,
            action: 'BACKUP_CREATED_AND_VERIFIED',
            entityType: 'BackupRecord',
            entityId: record.id,
            details: {
              fileName: primaryFileName,
              uploadsFileName: finalUploadsName,
              sizeBytes: primaryPayload.length,
              storageProvider: storage.providerName,
              isEncrypted,
            },
          },
        });
      }

      return record;
    });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function verifyBackupIntegrity(dev: AuthenticatedDeveloper, backupId: string) {
  const record = await prisma.backupRecord.findUnique({ where: { id: backupId } });
  if (!record || !record.fileName) {
    throw new AppError('Backup file record was not found on disk.', 404, 'BACKUP_NOT_FOUND');
  }

  let buffer: Buffer;
  try {
    buffer = await readStoredBackupBuffer(record.fileName, record.offsiteKey);
  } catch {
    await prisma.backupRecord.update({
      where: { id: record.id },
      data: { status: BackupStatus.FAILED },
    });
    throw new AppError('Backup file is missing or empty on the server.', 400, 'BACKUP_MISSING_OR_EMPTY');
  }

  if (buffer.length === 0) {
    await prisma.backupRecord.update({
      where: { id: record.id },
      data: { status: BackupStatus.FAILED },
    });
    throw new AppError('Backup file is missing or empty on the server.', 400, 'BACKUP_MISSING_OR_EMPTY');
  }

  const actualSha = computeBufferSha256(buffer);
  let integrityOk = !record.checksumSha256 || record.checksumSha256 === actualSha;

  if (integrityOk && record.isEncrypted) {
    if (!env.BACKUP_ENCRYPTION_KEY) {
      throw new AppError(
        'BACKUP_ENCRYPTION_KEY is required to verify this encrypted backup.',
        400,
        'MISSING_ENCRYPTION_KEY'
      );
    }
    try {
      decryptBackupBuffer(buffer, env.BACKUP_ENCRYPTION_KEY);
    } catch {
      integrityOk = false;
    }
  }

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.backupRecord.update({
      where: { id: record.id },
      data: {
        status: integrityOk ? BackupStatus.VERIFIED : BackupStatus.FAILED,
        checksumSha256: record.checksumSha256 ?? actualSha,
        sizeBytes: buffer.length,
        verifiedAt: integrityOk ? new Date() : record.verifiedAt,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: integrityOk ? 'BACKUP_VERIFIED' : 'BACKUP_VERIFICATION_FAILED',
        entityType: 'BackupRecord',
        entityId: record.id,
        details: { fileName: record.fileName, checksumOk: integrityOk, sizeBytes: buffer.length },
      },
    });

    return next;
  });

  if (!integrityOk) {
    throw new AppError(
      'Backup file integrity check failed because the file was altered or corrupted.',
      400,
      'BACKUP_CORRUPTED'
    );
  }

  return updated;
}

export async function getBackupDownloadFile(backupIdOrLatest: string) {
  const record =
    backupIdOrLatest === 'latest'
      ? await prisma.backupRecord.findFirst({
          where: { status: BackupStatus.VERIFIED, fileName: { not: null } },
          orderBy: { createdAt: 'desc' },
        })
      : await prisma.backupRecord.findUnique({ where: { id: backupIdOrLatest } });

  if (!record || !record.fileName) {
    throw new AppError('No downloadable backup file was found.', 404, 'BACKUP_NOT_FOUND');
  }

  const filePath = resolveSafeBackupPath(record.fileName);
  const existsLocally = await fs
    .access(filePath)
    .then(() => true)
    .catch(() => false);

  if (!existsLocally) {
    const buf = await readStoredBackupBuffer(record.fileName, record.offsiteKey);
    await fs.mkdir(BACKUP_DIR, { recursive: true });
    await fs.writeFile(filePath, buf);
  }

  return { filePath, fileName: record.fileName };
}

async function materializeDecryptedSql(
  record: { fileName: string | null; offsiteKey: string | null; isEncrypted: boolean },
  tempDir: string
): Promise<string> {
  if (!record.fileName) {
    throw new AppError('Selected backup has no SQL file.', 400, 'BACKUP_NOT_FOUND');
  }

  let sqlBuf = await readStoredBackupBuffer(record.fileName, record.offsiteKey);
  if (record.isEncrypted) {
    if (!env.BACKUP_ENCRYPTION_KEY) {
      throw new AppError(
        'BACKUP_ENCRYPTION_KEY is required to decrypt this backup.',
        400,
        'MISSING_ENCRYPTION_KEY'
      );
    }
    sqlBuf = decryptBackupBuffer(sqlBuf, env.BACKUP_ENCRYPTION_KEY);
  }

  // Strip PostgreSQL 17+ `SET transaction_timeout = ...;` so dumps remain compatible with PG 16 and earlier
  const sanitizedSql = sqlBuf
    .toString('utf8')
    .replace(/^SET\s+transaction_timeout\s*=.*;\r?\n/gm, '');

  const outPath = path.join(tempDir, 'restore.sql');
  await fs.writeFile(outPath, sanitizedSql, 'utf8');
  return outPath;
}

export async function runIsolatedRestoreTest(dev: AuthenticatedDeveloper, backupId: string) {
  const verified = await verifyBackupIntegrity(dev, backupId);
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fuelflow_restore_test_'));
  const psql = await findPgBinary('psql');
  const cleanUrl = getCleanDatabaseUrl();
  const parsedUrl = new URL(cleanUrl);
  const tempDbName = `fuelflow_restore_test_${Date.now()}`;
  const adminUrl = new URL(cleanUrl);
  adminUrl.pathname = '/postgres';
  const tempDbUrl = new URL(cleanUrl);
  tempDbUrl.pathname = `/${tempDbName}`;

  let createdTempDb = false;

  try {
    const sqlPath = await materializeDecryptedSql(verified, tempDir);

    // Create isolated temporary PostgreSQL database (never touches live/staging DB)
    await execFileAsync(
      psql,
      ['-v', 'ON_ERROR_STOP=1', '-c', `CREATE DATABASE "${tempDbName}";`, adminUrl.toString()],
      { timeout: 30_000 }
    );
    createdTempDb = true;

    // Restore SQL dump into isolated temp database
    await execFileAsync(psql, ['-v', 'ON_ERROR_STOP=1', '-f', sqlPath, tempDbUrl.toString()], {
      timeout: 120_000,
    });

    // Verify core tables and record counts inside temp database
    const { stdout } = await execFileAsync(
      psql,
      [
        '-t',
        '-A',
        '-c',
        'SELECT (SELECT count(*) FROM "Station"), (SELECT count(*) FROM "User"), (SELECT count(*) FROM "Sale");',
        tempDbUrl.toString(),
      ],
      { timeout: 30_000 }
    );
    const [stationCount, userCount, saleCount] = stdout.trim().split('|').map((v) => Number(v || 0));

    let uploadsVerifiedNote = 'No uploaded files in this backup';
    if (verified.uploadsFileName) {
      let upBuf = await readStoredBackupBuffer(verified.uploadsFileName, null);
      if (verified.isEncrypted && env.BACKUP_ENCRYPTION_KEY) {
        upBuf = decryptBackupBuffer(upBuf, env.BACKUP_ENCRYPTION_KEY);
      }
      const cleanArchiveName = verified.uploadsFileName.replace(/\.enc$/, '');
      const archivePath = path.join(tempDir, cleanArchiveName);
      await fs.writeFile(archivePath, upBuf);
      const count = await extractUploadsArchive(
        cleanArchiveName,
        archivePath,
        path.join(tempDir, 'uploads_check')
      );
      uploadsVerifiedNote = `${count} uploaded file(s) verified`;
    }

    const summaryNote = `Isolated DB ${tempDbName} on ${parsedUrl.hostname} restored cleanly (Stations: ${stationCount}, Users: ${userCount}, Sales: ${saleCount}; ${uploadsVerifiedNote}).`;

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.backupRecord.update({
        where: { id: verified.id },
        data: {
          restoreTestStatus: RestoreTestStatus.PASSED,
          restoreTestedAt: new Date(),
          restoreTestNotes: summaryNote,
        },
      });

      await tx.maintenanceLog.create({
        data: {
          developerId: dev.id,
          installationId: verified.installationId,
          title: `Isolated restore test PASSED for ${verified.fileName}`,
          notes: summaryNote,
        },
      });

      await tx.developerAuditLog.create({
        data: {
          developerId: dev.id,
          action: 'BACKUP_RESTORE_TEST_PASSED',
          entityType: 'BackupRecord',
          entityId: verified.id,
          details: { fileName: verified.fileName, stationCount, userCount, saleCount },
        },
      });

      return next;
    });

    return updated;
  } catch (err) {
    const failMessage = err instanceof Error ? err.message : 'Isolated restore test failed.';
    await prisma.backupRecord
      .update({
        where: { id: verified.id },
        data: {
          restoreTestStatus: RestoreTestStatus.FAILED,
          restoreTestedAt: new Date(),
          restoreTestNotes: failMessage.slice(0, 500),
        },
      })
      .catch(() => undefined);
    throw new AppError(`Restore test failed: ${failMessage}`, 500, 'RESTORE_TEST_FAILED');
  } finally {
    if (createdTempDb) {
      await execFileAsync(
        psql,
        [
          '-c',
          `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '${tempDbName}' AND pid <> pg_backend_pid();`,
          adminUrl.toString(),
        ],
        { timeout: 15_000 }
      ).catch(() => undefined);
      await execFileAsync(
        psql,
        ['-c', `DROP DATABASE IF EXISTS "${tempDbName}";`, adminUrl.toString()],
        { timeout: 30_000 }
      ).catch(() => undefined);
    }
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function pruneExpiredBackups(dev?: AuthenticatedDeveloper) {
  const cutoff = new Date(Date.now() - env.BACKUP_RETENTION_DAYS * 24 * 60 * 60 * 1000);
  const all = await prisma.backupRecord.findMany({
    where: { fileName: { not: null } },
    orderBy: { createdAt: 'desc' },
  });

  const keepCount = env.BACKUP_RETENTION_COUNT;
  const storage = getConfiguredStorageProvider();
  let removedCount = 0;

  for (let i = 0; i < all.length; i++) {
    const rec = all[i];
    // Always preserve at least the latest verified backup and anything within retentionCount or retentionDays
    if (i === 0 || i < keepCount || rec.createdAt >= cutoff) {
      continue;
    }

    if (rec.fileName) {
      await fs.rm(resolveSafeBackupPath(rec.fileName), { force: true }).catch(() => undefined);
      if (rec.offsiteKey && storage.providerName !== 'LOCAL') {
        await storage.deleteObject(rec.offsiteKey);
      }
    }
    if (rec.uploadsFileName) {
      await fs.rm(resolveSafeBackupPath(rec.uploadsFileName), { force: true }).catch(() => undefined);
    }
    removedCount++;
  }

  if (dev) {
    await prisma.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'BACKUP_RETENTION_CLEANUP',
        entityType: 'BackupRecord',
        entityId: 'retention',
        details: {
          removedFilesCount: removedCount,
          retentionDays: env.BACKUP_RETENTION_DAYS,
          retentionCount: env.BACKUP_RETENTION_COUNT,
        },
      },
    });
  }

  return {
    removedFilesCount: removedCount,
    retentionDays: env.BACKUP_RETENTION_DAYS,
    retentionCount: env.BACKUP_RETENTION_COUNT,
  };
}

let schedulerTimer: NodeJS.Timeout | null = null;

export function startAutomatedBackupScheduler(): void {
  if (env.AUTO_BACKUP_ENABLED !== 'true' || env.NODE_ENV === 'test' || schedulerTimer) {
    return;
  }
  const intervalMs = env.AUTO_BACKUP_INTERVAL_HOURS * 60 * 60 * 1000;
  schedulerTimer = setInterval(() => {
    void runRealBackup(null, { notes: 'Automated scheduled backup' })
      .then(() => pruneExpiredBackups())
      .catch((err) => {
        console.error('Automated scheduled backup failed:', err);
      });
  }, intervalMs);
  schedulerTimer.unref();
}

export async function restoreFromBackup(
  dev: AuthenticatedDeveloper,
  backupId: string,
  confirmPhrase: string
) {
  if (confirmPhrase !== 'RESTORE BACKUP') {
    throw new AppError(
      'Please type RESTORE BACKUP to confirm restoring the database.',
      400,
      'CONFIRMATION_REQUIRED'
    );
  }

  const verified = await verifyBackupIntegrity(dev, backupId);
  if (!verified.fileName) {
    throw new AppError('Selected backup has no file to restore.', 400, 'BACKUP_NOT_FOUND');
  }

  // Create a safety backup right before restoring
  const safetyBackup = await runRealBackup(dev, {
    notes: `Automatic pre-restore safety backup before restoring ${verified.fileName}`,
  });

  const psql = await findPgBinary('psql');
  const cleanUrl = getCleanDatabaseUrl();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fuelflow_restore_'));

  try {
    const sqlToRestore = await materializeDecryptedSql(verified, tempDir);
    await execFileAsync(psql, ['-v', 'ON_ERROR_STOP=1', '-f', sqlToRestore, cleanUrl], {
      timeout: 120_000,
    });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }

  await prisma.$transaction(async (tx) => {
    await tx.maintenanceLog.create({
      data: {
        developerId: dev.id,
        installationId: verified.installationId,
        title: `Database restored from ${verified.fileName}`,
        notes: `Safety backup created first (${safetyBackup.fileName}).`,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'BACKUP_RESTORED',
        entityType: 'BackupRecord',
        entityId: verified.id,
        details: { restoredFile: verified.fileName, safetyBackupId: safetyBackup.id },
      },
    });
  });

  return {
    restoredFile: verified.fileName,
    safetyBackupFile: safetyBackup.fileName,
    message: `Database successfully restored from ${verified.fileName}.`,
  };
}
