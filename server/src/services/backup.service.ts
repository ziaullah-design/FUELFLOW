import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { BackupStatus } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedDeveloper } from '../middleware/devAuth.js';
import { AppError } from '../middleware/errorHandler.js';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const BACKUP_DIR = env.BACKUP_DIR
  ? path.resolve(env.BACKUP_DIR)
  : path.resolve(__dirname, '../../backups');
export const UPLOADS_DIR = env.UPLOADS_DIR
  ? path.resolve(env.UPLOADS_DIR)
  : path.resolve(__dirname, '../../uploads');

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

async function computeFileSha256(filePath: string): Promise<string> {
  const buffer = await fs.readFile(filePath);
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

export async function runRealBackup(
  dev: AuthenticatedDeveloper,
  options: { installationId?: string; notes?: string } = {}
) {
  await fs.mkdir(BACKUP_DIR, { recursive: true });
  const pgDump = await findPgBinary('pg_dump');
  const cleanUrl = getCleanDatabaseUrl();

  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 15).replace(/^(\d{8})(\d{6}).*/, '$1_$2');
  const sqlFileName = `fuelflow_${stamp}.sql`;
  const sqlFilePath = path.join(BACKUP_DIR, sqlFileName);

  try {
    await execFileAsync(pgDump, ['--no-owner', '--no-privileges', '--clean', '--if-exists', '-f', sqlFilePath, cleanUrl], {
      timeout: 60_000,
    });
  } catch (err) {
    await fs.rm(sqlFilePath, { force: true }).catch(() => undefined);
    const failed = await prisma.backupRecord.create({
      data: {
        installationId: options.installationId ?? null,
        status: BackupStatus.FAILED,
        locationLabel: `backups/${sqlFileName}`,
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

  // Verify the generated SQL file is non-empty and valid
  const stat = await fs.stat(sqlFilePath).catch(() => null);
  if (!stat || stat.size < 100) {
    await fs.rm(sqlFilePath, { force: true }).catch(() => undefined);
    throw new AppError(
      'Backup file was empty or incomplete, so it was not marked as safe.',
      500,
      'BACKUP_VERIFICATION_FAILED'
    );
  }

  const head = (await fs.readFile(sqlFilePath, 'utf8')).slice(0, 2048);
  if (!head.includes('PostgreSQL database dump') && !head.includes('SET ')) {
    await fs.rm(sqlFilePath, { force: true }).catch(() => undefined);
    throw new AppError(
      'Backup file failed integrity verification.',
      500,
      'BACKUP_VERIFICATION_FAILED'
    );
  }

  const uploadedFiles = await listUploadedFiles();
  let finalFileName = sqlFileName;
  let finalSizeBytes = stat.size;
  let includesFiles = false;

  if (uploadedFiles.length > 0 && process.platform === 'win32') {
    const zipName = `fuelflow_complete_${stamp}.zip`;
    const zipPath = path.join(BACKUP_DIR, zipName);
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-Command',
      `Compress-Archive -Path "${sqlFilePath}","${UPLOADS_DIR}" -DestinationPath "${zipPath}" -Force`,
    ]);
    const zipStat = await fs.stat(zipPath);
    if (zipStat.size > 0) {
      finalFileName = zipName;
      finalSizeBytes = zipStat.size;
      includesFiles = true;
    }
  }

  const checksumSha256 = await computeFileSha256(path.join(BACKUP_DIR, finalFileName));

  return prisma.$transaction(async (tx) => {
    const record = await tx.backupRecord.create({
      data: {
        installationId: options.installationId ?? null,
        status: BackupStatus.VERIFIED,
        fileName: finalFileName,
        checksumSha256,
        includesFiles,
        sizeBytes: finalSizeBytes,
        locationLabel: `backups/${finalFileName}`,
        notes:
          options.notes ||
          (includesFiles
            ? `Complete backup (database + ${uploadedFiles.length} business file(s))`
            : 'Verified PostgreSQL database backup'),
        verifiedAt: new Date(),
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'BACKUP_CREATED_AND_VERIFIED',
        entityType: 'BackupRecord',
        entityId: record.id,
        details: {
          fileName: finalFileName,
          sizeBytes: finalSizeBytes,
          includesFiles,
        },
      },
    });

    return record;
  });
}

function resolveSafeBackupPath(fileName: string): string {
  const safeName = path.basename(fileName);
  if (safeName !== fileName) {
    throw new AppError('Invalid backup file name.', 400, 'INVALID_BACKUP_FILE');
  }
  return path.join(BACKUP_DIR, safeName);
}

export async function verifyBackupIntegrity(dev: AuthenticatedDeveloper, backupId: string) {
  const record = await prisma.backupRecord.findUnique({ where: { id: backupId } });
  if (!record || !record.fileName) {
    throw new AppError('Backup file record was not found on disk.', 404, 'BACKUP_NOT_FOUND');
  }

  const filePath = resolveSafeBackupPath(record.fileName);
  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat || stat.size === 0) {
    await prisma.backupRecord.update({
      where: { id: record.id },
      data: { status: BackupStatus.FAILED },
    });
    throw new AppError(
      'Backup file is missing or empty on the server.',
      400,
      'BACKUP_MISSING_OR_EMPTY'
    );
  }

  const actualSha = await computeFileSha256(filePath);
  const checksumOk = !record.checksumSha256 || record.checksumSha256 === actualSha;

  const updated = await prisma.$transaction(async (tx) => {
    const next = await tx.backupRecord.update({
      where: { id: record.id },
      data: {
        status: checksumOk ? BackupStatus.VERIFIED : BackupStatus.FAILED,
        checksumSha256: record.checksumSha256 ?? actualSha,
        sizeBytes: stat.size,
        verifiedAt: checksumOk ? new Date() : record.verifiedAt,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: checksumOk ? 'BACKUP_VERIFIED' : 'BACKUP_VERIFICATION_FAILED',
        entityType: 'BackupRecord',
        entityId: record.id,
        details: { fileName: record.fileName, checksumOk, sizeBytes: stat.size },
      },
    });

    return next;
  });

  if (!checksumOk) {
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
  await fs.access(filePath).catch(() => {
    throw new AppError('Backup file is missing from server storage.', 404, 'BACKUP_FILE_MISSING');
  });

  return { filePath, fileName: record.fileName };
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
  let sqlToRestore = resolveSafeBackupPath(verified.fileName);
  let tempExtractDir: string | null = null;

  try {
    if (verified.fileName.endsWith('.zip') && process.platform === 'win32') {
      tempExtractDir = path.join(BACKUP_DIR, `_restore_tmp_${Date.now()}`);
      await fs.mkdir(tempExtractDir, { recursive: true });
      await execFileAsync('powershell.exe', [
        '-NoProfile',
        '-Command',
        `Expand-Archive -Path "${sqlToRestore}" -DestinationPath "${tempExtractDir}" -Force`,
      ]);
      const extractedEntries = await fs.readdir(tempExtractDir);
      const sqlEntry = extractedEntries.find((f) => f.endsWith('.sql'));
      if (!sqlEntry) {
        throw new AppError('No SQL database file found inside the backup archive.', 400, 'INVALID_BACKUP_ARCHIVE');
      }
      sqlToRestore = path.join(tempExtractDir, sqlEntry);
    }

    await execFileAsync(psql, ['-v', 'ON_ERROR_STOP=1', '-f', sqlToRestore, cleanUrl], {
      timeout: 120_000,
    });
  } finally {
    if (tempExtractDir) {
      await fs.rm(tempExtractDir, { recursive: true, force: true }).catch(() => undefined);
    }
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
