import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BackupStatus, PrismaClient, RestoreTestStatus } from '@prisma/client';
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

export function getConfiguredStorageProvider(
  override?: BackupStorageProvider,
  backupDir: string = BACKUP_DIR
): BackupStorageProvider {
  if (override) return override;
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
  return new LocalBackupStorageProvider(backupDir);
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

export async function listFilesRecursive(dir: string, rootDir: string = dir): Promise<string[]> {
  try {
    await fs.mkdir(dir, { recursive: true });
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const results: string[] = [];
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        const nested = await listFilesRecursive(fullPath, rootDir);
        results.push(...nested);
      } else if (entry.isFile()) {
        results.push(path.relative(rootDir, fullPath).replace(/\\/g, '/'));
      }
    }
    return results.sort();
  } catch {
    return [];
  }
}

async function createUploadsArchive(
  stamp: string,
  tempDir: string,
  uploadsDir: string = UPLOADS_DIR
): Promise<{ name: string; buffer: Buffer; fileCount: number } | null> {
  const uploadedFiles = await listFilesRecursive(uploadsDir);
  if (uploadedFiles.length === 0) return null;

  if (process.platform === 'win32') {
    const zipName = `fuelflow_uploads_${stamp}.zip`;
    const zipPath = path.join(tempDir, zipName);
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        'Compress-Archive -Path (Join-Path $env:FF_UPLOADS_SRC "*") -DestinationPath $env:FF_ZIP_DEST -Force',
      ],
      {
        env: {
          ...process.env,
          FF_UPLOADS_SRC: uploadsDir,
          FF_ZIP_DEST: zipPath,
        },
      }
    );
    return { name: zipName, buffer: await fs.readFile(zipPath), fileCount: uploadedFiles.length };
  }

  const tarName = `fuelflow_uploads_${stamp}.tar.gz`;
  const tarPath = path.join(tempDir, tarName);
  await execFileAsync('tar', ['-czf', tarPath, '-C', uploadsDir, '.']);
  return { name: tarName, buffer: await fs.readFile(tarPath), fileCount: uploadedFiles.length };
}

export function validateArchiveEntryNames(entries: string[]): void {
  for (const raw of entries) {
    const entry = raw.trim();
    if (!entry) continue;
    if (entry.includes('\0')) {
      throw new AppError('Unsafe null byte in backup archive entry.', 400, 'UNSAFE_ARCHIVE_ENTRY');
    }
    if (/^[A-Za-z]:/.test(entry) || entry.startsWith('/') || entry.startsWith('\\')) {
      throw new AppError(`Unsafe absolute path in backup archive: ${entry}`, 400, 'UNSAFE_ARCHIVE_ENTRY');
    }
    const segments = entry.split(/[\\/]+/);
    if (segments.includes('..')) {
      throw new AppError(`Unsafe path traversal in backup archive: ${entry}`, 400, 'UNSAFE_ARCHIVE_ENTRY');
    }
  }
}

async function validateArchiveBeforeExtract(archiveName: string, archivePath: string): Promise<void> {
  if (archiveName.endsWith('.zip') && process.platform === 'win32') {
    const { stdout } = await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        'Add-Type -AssemblyName System.IO.Compression.FileSystem; $z = [System.IO.Compression.ZipFile]::OpenRead($env:FF_ARCHIVE_PATH); try { $z.Entries | ForEach-Object { $_.FullName } } finally { $z.Dispose() }',
      ],
      {
        env: { ...process.env, FF_ARCHIVE_PATH: archivePath },
        timeout: 30_000,
      }
    );
    validateArchiveEntryNames(stdout.split(/\r?\n/));
  } else if (archiveName.endsWith('.tar.gz')) {
    const [{ stdout: verboseOut }, { stdout: listOut }] = await Promise.all([
      execFileAsync('tar', ['-tvzf', archivePath], { timeout: 30_000 }),
      execFileAsync('tar', ['-tzf', archivePath], { timeout: 30_000 }),
    ]);
    for (const line of verboseOut.split(/\r?\n/)) {
      if (/^[lhcbps]/i.test(line.trimStart())) {
        throw new AppError(
          'Unsafe symbolic link, hard link, or special file detected in backup archive.',
          400,
          'UNSAFE_ARCHIVE_ENTRY'
        );
      }
    }
    validateArchiveEntryNames(listOut.split(/\r?\n/));
  }
}

export async function extractUploadsArchive(
  archiveName: string,
  archivePath: string,
  destDir: string
): Promise<string[]> {
  await validateArchiveBeforeExtract(archiveName, archivePath);
  await fs.mkdir(destDir, { recursive: true });
  if (archiveName.endsWith('.zip') && process.platform === 'win32') {
    await execFileAsync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        'Expand-Archive -Path $env:FF_ARCHIVE_PATH -DestinationPath $env:FF_DEST_DIR -Force',
      ],
      {
        env: {
          ...process.env,
          FF_ARCHIVE_PATH: archivePath,
          FF_DEST_DIR: destDir,
        },
      }
    );
  } else if (archiveName.endsWith('.tar.gz')) {
    await execFileAsync('tar', ['-xzf', archivePath, '-C', destDir]);
  }
  return listFilesRecursive(destDir);
}

function resolveSafeBackupPath(fileName: string, backupDir: string = BACKUP_DIR): string {
  const safeName = path.basename(fileName);
  if (safeName !== fileName) {
    throw new AppError('Invalid backup file name.', 400, 'INVALID_BACKUP_FILE');
  }
  return path.join(backupDir, safeName);
}

async function readStoredBackupBuffer(
  fileName: string,
  offsiteKey?: string | null,
  storageOverride?: BackupStorageProvider,
  backupDir: string = BACKUP_DIR
): Promise<Buffer> {
  const localPath = resolveSafeBackupPath(fileName, backupDir);
  try {
    return await fs.readFile(localPath);
  } catch {
    const storage = getConfiguredStorageProvider(storageOverride, backupDir);
    if (storage.providerName !== 'LOCAL' && offsiteKey) {
      return storage.getObject(offsiteKey);
    }
    throw new AppError('Backup file is missing from server storage.', 404, 'BACKUP_FILE_MISSING');
  }
}

export async function runRealBackup(
  dev: AuthenticatedDeveloper | null,
  options: {
    installationId?: string;
    notes?: string;
    storageProvider?: BackupStorageProvider;
    uploadsDir?: string;
    backupDir?: string;
    encryptionKey?: string;
  } = {}
) {
  const backupDir = options.backupDir ? path.resolve(options.backupDir) : BACKUP_DIR;
  const uploadsDir = options.uploadsDir ? path.resolve(options.uploadsDir) : UPLOADS_DIR;
  await fs.mkdir(backupDir, { recursive: true });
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
  const writtenLocalPaths: string[] = [];
  const uploadedRemoteKeys: string[] = [];
  let storageForCleanup: BackupStorageProvider | null = null;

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
          storageProvider: options.storageProvider?.providerName ?? env.BACKUP_STORAGE_PROVIDER,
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

    const encKey = options.encryptionKey ?? env.BACKUP_ENCRYPTION_KEY;
    const isEncrypted = Boolean(encKey);

    const primaryFileName = isEncrypted ? `${rawSqlName}.enc` : rawSqlName;
    const primaryPayload = encKey ? encryptBackupBuffer(sqlBuffer, encKey) : sqlBuffer;
    const checksumSha256 = computeBufferSha256(primaryPayload);

    const primaryLocalPath = path.join(backupDir, primaryFileName);
    await fs.writeFile(primaryLocalPath, primaryPayload);
    writtenLocalPaths.push(primaryLocalPath);

    const uploadsArchive = await createUploadsArchive(stamp, tempDir, uploadsDir);
    let finalUploadsName: string | null = null;
    let uploadsPayload: Buffer | null = null;
    if (uploadsArchive) {
      finalUploadsName = isEncrypted ? `${uploadsArchive.name}.enc` : uploadsArchive.name;
      uploadsPayload = encKey
        ? encryptBackupBuffer(uploadsArchive.buffer, encKey)
        : uploadsArchive.buffer;
      const uploadsLocalPath = path.join(backupDir, finalUploadsName);
      await fs.writeFile(uploadsLocalPath, uploadsPayload);
      writtenLocalPaths.push(uploadsLocalPath);
    }

    const storage = getConfiguredStorageProvider(options.storageProvider, backupDir);
    storageForCleanup = storage;
    let offsiteKey: string | null = null;
    let uploadsOffsiteKey: string | null = null;

    if (storage.providerName !== 'LOCAL') {
      const uploaded = await storage.putObject(primaryFileName, primaryPayload);
      uploadedRemoteKeys.push(uploaded.key);
      const remoteHead = await storage.headObject(uploaded.key);
      if (!remoteHead.exists) {
        throw new AppError('Off-site backup upload verification failed.', 500, 'OFFSITE_UPLOAD_FAILED');
      }
      offsiteKey = uploaded.key;

      if (finalUploadsName && uploadsPayload) {
        const upUploaded = await storage.putObject(finalUploadsName, uploadsPayload);
        uploadedRemoteKeys.push(upUploaded.key);
        const upHead = await storage.headObject(upUploaded.key);
        if (!upHead.exists) {
          throw new AppError(
            'Off-site uploaded-files archive verification failed.',
            500,
            'OFFSITE_UPLOAD_FAILED'
          );
        }
        uploadsOffsiteKey = upUploaded.key;
      }
    }

    return await prisma.$transaction(async (tx) => {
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
          uploadsOffsiteKey,
          isEncrypted,
          locationLabel: offsiteKey
            ? `${storage.providerName}:${offsiteKey}`
            : `backups/${primaryFileName}`,
          notes:
            options.notes ||
            (finalUploadsName
              ? `Verified DB + ${uploadsArchive?.fileCount ?? 0} uploaded file(s) (${finalUploadsName})${isEncrypted ? ' [AES-256-GCM]' : ''}`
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
              uploadsOffsiteKey,
              sizeBytes: primaryPayload.length,
              storageProvider: storage.providerName,
              isEncrypted,
            },
          },
        });
      }

      return record;
    });
  } catch (err) {
    for (const localPath of writtenLocalPaths) {
      await fs.rm(localPath, { force: true }).catch(() => undefined);
    }
    if (storageForCleanup && storageForCleanup.providerName !== 'LOCAL') {
      for (const remoteKey of uploadedRemoteKeys) {
        await storageForCleanup.deleteObject(remoteKey).catch(() => undefined);
      }
    }
    throw err;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

export async function verifyBackupIntegrity(
  dev: AuthenticatedDeveloper,
  backupId: string,
  options: { storageProvider?: BackupStorageProvider; backupDir?: string; encryptionKey?: string } = {}
) {
  const backupDir = options.backupDir ? path.resolve(options.backupDir) : BACKUP_DIR;
  const record = await prisma.backupRecord.findUnique({ where: { id: backupId } });
  if (!record || !record.fileName) {
    throw new AppError('Backup file record was not found on disk.', 404, 'BACKUP_NOT_FOUND');
  }

  let buffer: Buffer;
  try {
    buffer = await readStoredBackupBuffer(
      record.fileName,
      record.offsiteKey,
      options.storageProvider,
      backupDir
    );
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
  const encKey = options.encryptionKey ?? env.BACKUP_ENCRYPTION_KEY;

  if (integrityOk && record.isEncrypted) {
    if (!encKey) {
      throw new AppError(
        'BACKUP_ENCRYPTION_KEY is required to verify this encrypted backup.',
        400,
        'MISSING_ENCRYPTION_KEY'
      );
    }
    try {
      decryptBackupBuffer(buffer, encKey);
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

export async function getBackupDownloadFile(
  backupIdOrLatest: string,
  kind: 'db' | 'uploads' = 'db',
  options: { storageProvider?: BackupStorageProvider; backupDir?: string } = {}
) {
  const backupDir = options.backupDir ? path.resolve(options.backupDir) : BACKUP_DIR;
  const record =
    backupIdOrLatest === 'latest'
      ? await prisma.backupRecord.findFirst({
          where: { status: BackupStatus.VERIFIED, fileName: { not: null } },
          orderBy: { createdAt: 'desc' },
        })
      : await prisma.backupRecord.findUnique({ where: { id: backupIdOrLatest } });

  const targetName = kind === 'uploads' ? record?.uploadsFileName : record?.fileName;
  const targetOffsiteKey = kind === 'uploads' ? record?.uploadsOffsiteKey : record?.offsiteKey;

  if (!record || !targetName) {
    throw new AppError('No downloadable backup file was found.', 404, 'BACKUP_NOT_FOUND');
  }

  const filePath = resolveSafeBackupPath(targetName, backupDir);
  const existsLocally = await fs
    .access(filePath)
    .then(() => true)
    .catch(() => false);

  if (!existsLocally) {
    const buf = await readStoredBackupBuffer(
      targetName,
      targetOffsiteKey,
      options.storageProvider,
      backupDir
    );
    await fs.mkdir(backupDir, { recursive: true });
    await fs.writeFile(filePath, buf);
  }

  return { filePath, fileName: targetName };
}

async function materializeDecryptedSql(
  record: { fileName: string | null; offsiteKey: string | null; isEncrypted: boolean },
  tempDir: string,
  options: { storageProvider?: BackupStorageProvider; backupDir?: string; encryptionKey?: string } = {}
): Promise<string> {
  if (!record.fileName) {
    throw new AppError('Selected backup has no SQL file.', 400, 'BACKUP_NOT_FOUND');
  }

  let sqlBuf = await readStoredBackupBuffer(
    record.fileName,
    record.offsiteKey,
    options.storageProvider,
    options.backupDir
  );
  const encKey = options.encryptionKey ?? env.BACKUP_ENCRYPTION_KEY;
  if (record.isEncrypted) {
    if (!encKey) {
      throw new AppError(
        'BACKUP_ENCRYPTION_KEY is required to decrypt this backup.',
        400,
        'MISSING_ENCRYPTION_KEY'
      );
    }
    sqlBuf = decryptBackupBuffer(sqlBuf, encKey);
  }

  // Strip PostgreSQL 17+ `SET transaction_timeout = ...;` so dumps remain compatible with PG 16 and earlier
  const sanitizedSql = sqlBuf
    .toString('utf8')
    .replace(/^SET\s+transaction_timeout\s*=.*;\r?\n/gm, '');

  const outPath = path.join(tempDir, 'restore.sql');
  await fs.writeFile(outPath, sanitizedSql, 'utf8');
  return outPath;
}

export async function runIsolatedRestoreTest(
  dev: AuthenticatedDeveloper,
  backupId: string,
  options: { storageProvider?: BackupStorageProvider; backupDir?: string; encryptionKey?: string } = {}
) {
  const backupDir = options.backupDir ? path.resolve(options.backupDir) : BACKUP_DIR;
  const verified = await verifyBackupIntegrity(dev, backupId, options);
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fuelflow_restore_test_'));
  const psql = await findPgBinary('psql');
  const cleanUrl = getCleanDatabaseUrl();
  const parsedUrl = new URL(cleanUrl);
  const sourceDbName = parsedUrl.pathname.replace(/^\//, '');
  const tempDbName = `fuelflow_restore_test_${Date.now()}`;
  if (!tempDbName.startsWith('fuelflow_restore_test_') || tempDbName === sourceDbName) {
    throw new AppError('Unsafe restore-test database target.', 500, 'UNSAFE_RESTORE_TEST_DB');
  }
  const adminUrl = new URL(cleanUrl);
  adminUrl.pathname = '/postgres';
  const tempDbUrl = new URL(cleanUrl);
  tempDbUrl.pathname = `/${tempDbName}`;

  let createdTempDb = false;

  try {
    const sqlPath = await materializeDecryptedSql(verified, tempDir, options);

    await execFileAsync(
      psql,
      ['-v', 'ON_ERROR_STOP=1', '-c', `CREATE DATABASE "${tempDbName}";`, adminUrl.toString()],
      { timeout: 30_000 }
    );
    createdTempDb = true;

    await execFileAsync(psql, ['-v', 'ON_ERROR_STOP=1', '-f', sqlPath, tempDbUrl.toString()], {
      timeout: 120_000,
    });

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
    let restoredUploadFiles: string[] = [];
    if (verified.uploadsFileName) {
      let upBuf = await readStoredBackupBuffer(
        verified.uploadsFileName,
        verified.uploadsOffsiteKey,
        options.storageProvider,
        backupDir
      );
      const encKey = options.encryptionKey ?? env.BACKUP_ENCRYPTION_KEY;
      if (verified.isEncrypted && encKey) {
        upBuf = decryptBackupBuffer(upBuf, encKey);
      }
      const cleanArchiveName = verified.uploadsFileName.replace(/\.enc$/, '');
      const archivePath = path.join(tempDir, cleanArchiveName);
      await fs.writeFile(archivePath, upBuf);
      restoredUploadFiles = await extractUploadsArchive(
        cleanArchiveName,
        archivePath,
        path.join(tempDir, 'uploads_check')
      );
      uploadsVerifiedNote = `${restoredUploadFiles.length} uploaded file(s) verified`;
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
          details: {
            fileName: verified.fileName,
            stationCount,
            userCount,
            saleCount,
            restoredUploadFilesCount: restoredUploadFiles.length,
          },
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

export async function pruneExpiredBackups(
  dev?: AuthenticatedDeveloper,
  options: {
    storageProvider?: BackupStorageProvider;
    backupDir?: string;
    retentionDays?: number;
    retentionCount?: number;
  } = {}
) {
  const backupDir = options.backupDir ? path.resolve(options.backupDir) : BACKUP_DIR;
  const retentionDays = options.retentionDays ?? env.BACKUP_RETENTION_DAYS;
  const retentionCount = options.retentionCount ?? env.BACKUP_RETENTION_COUNT;
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);

  const all = await prisma.backupRecord.findMany({
    where: { fileName: { not: null } },
    orderBy: { createdAt: 'desc' },
  });

  const storage = getConfiguredStorageProvider(options.storageProvider, backupDir);
  let removedCount = 0;

  for (let i = 0; i < all.length; i++) {
    const rec = all[i];
    // Always preserve at least the latest backup and anything within retentionCount or retentionDays
    if (i === 0 || i < retentionCount || rec.createdAt >= cutoff) {
      continue;
    }

    if (rec.fileName) {
      await fs.rm(resolveSafeBackupPath(rec.fileName, backupDir), { force: true }).catch(() => undefined);
      if (rec.offsiteKey && storage.providerName !== 'LOCAL') {
        await storage.deleteObject(rec.offsiteKey);
      }
    }
    if (rec.uploadsFileName) {
      await fs
        .rm(resolveSafeBackupPath(rec.uploadsFileName, backupDir), { force: true })
        .catch(() => undefined);
      if (rec.uploadsOffsiteKey && storage.providerName !== 'LOCAL') {
        await storage.deleteObject(rec.uploadsOffsiteKey);
      }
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
          retentionDays,
          retentionCount,
        },
      },
    });
  }

  return {
    removedFilesCount: removedCount,
    retentionDays,
    retentionCount,
  };
}

let schedulerTimer: NodeJS.Timeout | null = null;
const activeScheduledBackups = new Set<Promise<unknown>>();
const activeBackupAbortControllers = new Set<AbortController>();

export const AUTO_BACKUP_LOCK_ID = 74291042;

function createSingleConnectionLockClient(): PrismaClient {
  const url = new URL(getCleanDatabaseUrl());
  url.searchParams.set('connection_limit', '1');
  return new PrismaClient({
    datasources: { db: { url: url.toString() } },
  });
}

export async function runScheduledBackupWithLock(
  task: (signal: AbortSignal) => Promise<unknown> = async (signal) => {
    if (signal.aborted) return;
    await runRealBackup(null, { notes: 'Automated scheduled backup' });
    if (!signal.aborted) {
      await pruneExpiredBackups();
    }
  }
): Promise<{ acquired: boolean }> {
  const lockClient = createSingleConnectionLockClient();
  const controller = new AbortController();
  let acquired = false;

  // On shutdown signal, request cooperative stop ONLY; never disconnect lockClient
  // before task completes, or another instance could acquire the lock mid-backup.
  const onSignal = () => {
    controller.abort();
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
  activeBackupAbortControllers.add(controller);

  const runPromise = (async () => {
    try {
      const rows = await lockClient.$queryRaw<Array<{ locked: boolean }>>`
        SELECT pg_try_advisory_lock(${AUTO_BACKUP_LOCK_ID}) AS locked
      `;
      acquired = Boolean(rows[0]?.locked);
      if (!acquired) {
        return { acquired: false };
      }
      await task(controller.signal);
      return { acquired: true };
    } finally {
      process.off('SIGINT', onSignal);
      process.off('SIGTERM', onSignal);
      activeBackupAbortControllers.delete(controller);
      if (acquired) {
        await lockClient.$queryRaw`
          SELECT pg_advisory_unlock(${AUTO_BACKUP_LOCK_ID})
        `.catch(() => undefined);
      }
      await lockClient.$disconnect().catch(() => undefined);
    }
  })();

  activeScheduledBackups.add(runPromise);
  try {
    return await runPromise;
  } finally {
    activeScheduledBackups.delete(runPromise);
  }
}

export async function stopAutomatedBackupScheduler(gracePeriodMs: number = 30_000): Promise<void> {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
  for (const controller of activeBackupAbortControllers) {
    controller.abort();
  }
  if (activeScheduledBackups.size === 0) {
    return;
  }
  await Promise.race([
    Promise.allSettled(Array.from(activeScheduledBackups)),
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, gracePeriodMs);
      timer.unref();
    }),
  ]);
}

export function startAutomatedBackupScheduler(): void {
  if (env.AUTO_BACKUP_ENABLED !== 'true' || env.NODE_ENV === 'test' || schedulerTimer) {
    return;
  }
  const intervalMs = env.AUTO_BACKUP_INTERVAL_HOURS * 60 * 60 * 1000;
  schedulerTimer = setInterval(() => {
    void runScheduledBackupWithLock().catch((err) => {
      console.error('Automated scheduled backup failed:', err);
    });
  }, intervalMs);
  schedulerTimer.unref();
}

export async function restoreFromBackup(
  dev: AuthenticatedDeveloper,
  backupId: string,
  confirmPhrase: string,
  options: { storageProvider?: BackupStorageProvider; backupDir?: string; encryptionKey?: string } = {}
) {
  if (confirmPhrase !== 'RESTORE BACKUP') {
    throw new AppError(
      'Please type RESTORE BACKUP to confirm restoring the database.',
      400,
      'CONFIRMATION_REQUIRED'
    );
  }

  const verified = await verifyBackupIntegrity(dev, backupId, options);
  if (!verified.fileName) {
    throw new AppError('Selected backup has no SQL file to restore.', 400, 'BACKUP_NOT_FOUND');
  }

  // Create a safety backup right before restoring
  const safetyBackup = await runRealBackup(dev, {
    notes: `Automatic pre-restore safety backup before restoring ${verified.fileName}`,
    storageProvider: options.storageProvider,
    backupDir: options.backupDir,
    encryptionKey: options.encryptionKey,
  });

  const psql = await findPgBinary('psql');
  const cleanUrl = getCleanDatabaseUrl();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'fuelflow_restore_'));

  try {
    const sqlToRestore = await materializeDecryptedSql(verified, tempDir, options);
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
