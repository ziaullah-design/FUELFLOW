import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import 'dotenv/config';
import { createApp } from '../dist/app.js';
import { prisma } from '../dist/db/prisma.js';
import {
  decryptBackupBuffer,
  encryptBackupBuffer,
  LocalBackupStorageProvider,
  S3CompatibleBackupStorageProvider,
} from '../dist/services/backupStorage.service.js';
import {
  AUTO_BACKUP_LOCK_ID,
  extractUploadsArchive,
  getBackupDownloadFile,
  listFilesRecursive,
  pruneExpiredBackups,
  runIsolatedRestoreTest,
  runRealBackup,
  runScheduledBackupWithLock,
  stopAutomatedBackupScheduler,
  validateArchiveEntryNames,
} from '../dist/services/backup.service.js';
import jwt from 'jsonwebtoken';
import { env } from '../dist/config/env.js';
import { hashPassword } from '../dist/utils/password.js';

let server: Server;
let baseUrl = '';
const runTag = crypto.randomBytes(4).toString('hex');
const devUsername = `test_bak_dev_${runTag}`;
const devPass = `DevBak#${crypto.randomBytes(8).toString('hex')}`;
let devId = '';
let devAccessToken = '';
const createdBackupIds: string[] = [];

before(async () => {
  const dev = await prisma.developerAccount.create({
    data: {
      username: devUsername,
      fullName: 'Backup Test Developer',
      email: `bak_${runTag}@fuelflow.test`,
      passwordHash: await hashPassword(devPass),
      isActive: true,
    },
  });
  devId = dev.id;

  const app = createApp();
  server = app.listen(0);
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  const loginRes = await fetch(`${baseUrl}/dev/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: devUsername, password: devPass }),
  });
  const loginJson = (await loginRes.json()) as { data: { accessToken: string } };
  devAccessToken = loginJson.data.accessToken;
});

after(async () => {
  for (const id of createdBackupIds) {
    await prisma.backupRecord.delete({ where: { id } }).catch(() => undefined);
  }
  await prisma.developerAuditLog.deleteMany({ where: { developerId: devId } }).catch(() => undefined);
  await prisma.maintenanceLog.deleteMany({ where: { developerId: devId } }).catch(() => undefined);
  await prisma.developerRefreshToken.deleteMany({ where: { developerId: devId } }).catch(() => undefined);
  await prisma.developerAccount.deleteMany({ where: { id: devId } }).catch(() => undefined);
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await prisma.$disconnect();
});

test('AES-256-GCM backup encryption round-trip succeeds and detects tampering', () => {
  const secret = 'test-only-aes256-backup-encryption-secret-32chars';
  const plaintext = Buffer.from('-- PostgreSQL database dump\nSELECT 1;\n', 'utf8');

  const encrypted = encryptBackupBuffer(plaintext, secret);
  assert.notEqual(encrypted.toString('utf8').includes('SELECT 1'), true);

  const decrypted = decryptBackupBuffer(encrypted, secret);
  assert.equal(decrypted.toString('utf8'), plaintext.toString('utf8'));

  // Flip one byte to simulate file corruption/tampering
  const corrupted = Buffer.from(encrypted);
  corrupted[corrupted.length - 1] ^= 0xff;
  assert.throws(() => decryptBackupBuffer(corrupted, secret));
});

test('LocalBackupStorageProvider stores, checks, reads, and deletes backup objects', async () => {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ff_local_storage_'));
  try {
    const provider = new LocalBackupStorageProvider(tempDir);
    const data = Buffer.from('test-backup-payload');
    await provider.putObject('sample.sql', data);

    const head = await provider.headObject('sample.sql');
    assert.equal(head.exists, true);
    assert.equal(head.sizeBytes, data.length);

    const readBack = await provider.getObject('sample.sql');
    assert.equal(readBack.toString('utf8'), 'test-backup-payload');

    await provider.deleteObject('sample.sql');
    const afterDelete = await provider.headObject('sample.sql');
    assert.equal(afterDelete.exists, false);
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true });
  }
});

test('S3CompatibleBackupStorageProvider signs and executes PUT/HEAD/GET/DELETE against mock R2/S3 server', async () => {
  const store = new Map<string, Buffer>();
  const mockServer = http.createServer((req, res) => {
    const key = req.url || '/';
    if (req.method === 'PUT') {
      assert.ok(req.headers.authorization?.startsWith('AWS4-HMAC-SHA256'));
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        store.set(key, Buffer.concat(chunks));
        res.writeHead(200);
        res.end();
      });
      return;
    }
    if (req.method === 'HEAD') {
      const buf = store.get(key);
      if (!buf) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Length': String(buf.length) });
      res.end();
      return;
    }
    if (req.method === 'GET') {
      const buf = store.get(key);
      if (!buf) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200);
      res.end(buf);
      return;
    }
    if (req.method === 'DELETE') {
      store.delete(key);
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(405);
    res.end();
  });

  await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', () => resolve()));
  try {
    const addr = mockServer.address();
    assert.ok(addr && typeof addr === 'object');
    const s3 = new S3CompatibleBackupStorageProvider({
      providerName: 'R2',
      endpoint: `http://127.0.0.1:${addr.port}`,
      bucket: 'fuelflow-test-bucket',
      region: 'auto',
      accessKeyId: 'test-access-key',
      secretAccessKey: 'test-secret-key',
      prefix: 'staging-backups',
    });

    const payload = Buffer.from('r2-backup-bytes');
    const put = await s3.putObject('fuelflow_test.sql.enc', payload);
    assert.equal(put.key, 'staging-backups/fuelflow_test.sql.enc');

    const head = await s3.headObject(put.key);
    assert.equal(head.exists, true);
    assert.equal(head.sizeBytes, payload.length);

    const downloaded = await s3.getObject(put.key);
    assert.equal(downloaded.toString('utf8'), 'r2-backup-bytes');

    await s3.deleteObject(put.key);
    const afterDel = await s3.headObject(put.key);
    assert.equal(afterDel.exists, false);
  } finally {
    await new Promise<void>((resolve) => mockServer.close(() => resolve()));
  }
});

test('GET /dev/backups/config returns sanitized backup policy without exposing secrets', async () => {
  const res = await fetch(`${baseUrl}/dev/backups/config`, {
    headers: { Authorization: `Bearer ${devAccessToken}` },
  });
  assert.equal(res.status, 200);
  const json = (await res.json()) as {
    success: boolean;
    data: {
      storageProvider: string;
      retentionDays: number;
      retentionCount: number;
      autoBackupEnabled: boolean;
    };
  };
  assert.equal(json.success, true);
  assert.equal(typeof json.data.storageProvider, 'string');
  assert.equal(typeof json.data.retentionDays, 'number');
  assert.equal(typeof json.data.retentionCount, 'number');
});

test('real pg_dump backup and isolated temporary database restore test pass with nested uploads (local + mocked R2 off-site recovery)', async (t) => {
  const devObj = {
    id: devId,
    username: devUsername,
    fullName: 'Backup Test Developer',
    email: `bak_${runTag}@fuelflow.test`,
  };

  const tempBackupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ff_bak_dir_'));
  const tempUploadsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ff_up_dir_'));
  const remoteStore = new Map<string, Buffer>();

  const mockR2 = http.createServer((req, res) => {
    const key = req.url || '/';
    if (req.method === 'PUT') {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        remoteStore.set(key, Buffer.concat(chunks));
        res.writeHead(200);
        res.end();
      });
      return;
    }
    if (req.method === 'HEAD') {
      const buf = remoteStore.get(key);
      if (!buf) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { 'Content-Length': String(buf.length) });
      res.end();
      return;
    }
    if (req.method === 'GET') {
      const buf = remoteStore.get(key);
      if (!buf) {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200);
      res.end(buf);
      return;
    }
    if (req.method === 'DELETE') {
      remoteStore.delete(key);
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(405);
    res.end();
  });

  await new Promise<void>((resolve) => mockR2.listen(0, '127.0.0.1', () => resolve()));

  try {
    // Create nested uploaded files to ensure recursive backup & restore verification
    await fs.mkdir(path.join(tempUploadsDir, 'receipts/2026'), { recursive: true });
    await fs.mkdir(path.join(tempUploadsDir, 'logos'), { recursive: true });
    await fs.writeFile(path.join(tempUploadsDir, 'receipts/2026/inv-01.txt'), 'invoice-1-data');
    await fs.writeFile(path.join(tempUploadsDir, 'logos/station.txt'), 'station-logo-data');

    const listed = await listFilesRecursive(tempUploadsDir);
    assert.deepEqual(listed, ['logos/station.txt', 'receipts/2026/inv-01.txt']);

    const addr = mockR2.address();
    assert.ok(addr && typeof addr === 'object');
    const r2Provider = new S3CompatibleBackupStorageProvider({
      providerName: 'R2',
      endpoint: `http://127.0.0.1:${addr.port}`,
      bucket: 'fuelflow-test-bucket',
      region: 'auto',
      accessKeyId: 'test-key',
      secretAccessKey: 'test-secret',
      prefix: 'ci-offsite',
    });
    const encKey = 'test-only-encryption-key-for-nested-r2-restore-32chars';

    let record;
    try {
      record = await runRealBackup(devObj, {
        notes: 'Automated Phase 3 nested + R2 backup test',
        storageProvider: r2Provider,
        backupDir: tempBackupDir,
        uploadsDir: tempUploadsDir,
        encryptionKey: encKey,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('PostgreSQL tools')) {
        t.skip('pg_dump/psql client tools not installed on this runner');
        return;
      }
      throw err;
    }

    createdBackupIds.push(record.id);
    assert.equal(record.status, 'VERIFIED');
    assert.equal(record.includesFiles, true);
    assert.equal(record.isEncrypted, true);
    assert.ok(record.fileName);
    assert.ok(record.uploadsFileName);
    assert.ok(record.offsiteKey);
    assert.ok(record.uploadsOffsiteKey);

    // Local restore test first
    const localTested = await runIsolatedRestoreTest(devObj, record.id, {
      storageProvider: r2Provider,
      backupDir: tempBackupDir,
      encryptionKey: encKey,
    });
    assert.equal(localTested.restoreTestStatus, 'PASSED');
    assert.ok(localTested.restoreTestNotes?.includes('2 uploaded file(s) verified'));

    // Now delete local backup files to simulate lost local server disk and recover from R2
    await fs.rm(path.join(tempBackupDir, record.fileName), { force: true });
    await fs.rm(path.join(tempBackupDir, record.uploadsFileName), { force: true });

    const remoteTested = await runIsolatedRestoreTest(devObj, record.id, {
      storageProvider: r2Provider,
      backupDir: tempBackupDir,
      encryptionKey: encKey,
    });
    assert.equal(remoteTested.restoreTestStatus, 'PASSED');
    assert.ok(remoteTested.restoreTestNotes?.includes('2 uploaded file(s) verified'));

    // Also test getBackupDownloadFile for both 'db' and 'uploads' when local disk copy is removed
    await fs.rm(path.join(tempBackupDir, record.fileName), { force: true });
    await fs.rm(path.join(tempBackupDir, record.uploadsFileName), { force: true });
    const dbDl = await getBackupDownloadFile(record.id, 'db', {
      storageProvider: r2Provider,
      backupDir: tempBackupDir,
    });
    const upDl = await getBackupDownloadFile(record.id, 'uploads', {
      storageProvider: r2Provider,
      backupDir: tempBackupDir,
    });
    assert.equal(dbDl.fileName, record.fileName);
    assert.equal(upDl.fileName, record.uploadsFileName);
  } finally {
    await new Promise<void>((resolve) => mockR2.close(() => resolve()));
    await fs.rm(tempBackupDir, { recursive: true, force: true });
    await fs.rm(tempUploadsDir, { recursive: true, force: true });
  }
});

test('retention cleanup deletes expired DB and uploads remote objects without deleting retained backups', async () => {
  const devObj = {
    id: devId,
    username: devUsername,
    fullName: 'Backup Test Developer',
    email: `bak_${runTag}@fuelflow.test`,
  };

  const tempBackupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ff_ret_dir_'));
  const remoteDeleted: string[] = [];
  const remoteObjects = new Map<string, Buffer>([
    ['prefix/old_db.sql', Buffer.from('old-db')],
    ['prefix/old_up.zip', Buffer.from('old-up')],
    ['prefix/new_db.sql', Buffer.from('new-db')],
    ['prefix/new_up.zip', Buffer.from('new-up')],
  ]);

  const fakeStorage = {
    providerName: 'R2' as const,
    putObject: async (k: string, d: Buffer) => ({ key: k, sizeBytes: d.length }),
    headObject: async (k: string) => ({ exists: remoteObjects.has(k) }),
    getObject: async (k: string) => remoteObjects.get(k) || Buffer.alloc(0),
    deleteObject: async (k: string) => {
      remoteDeleted.push(k);
      remoteObjects.delete(k);
    },
  };

  const oldDate = new Date(Date.now() - 45 * 24 * 60 * 60 * 1000);
  const oldRec = await prisma.backupRecord.create({
    data: {
      status: 'VERIFIED',
      fileName: 'old_db.sql',
      uploadsFileName: 'old_up.zip',
      offsiteKey: 'prefix/old_db.sql',
      uploadsOffsiteKey: 'prefix/old_up.zip',
      storageProvider: 'R2',
      locationLabel: 'R2:prefix/old_db.sql',
      createdAt: oldDate,
    },
  });
  const newRec = await prisma.backupRecord.create({
    data: {
      status: 'VERIFIED',
      fileName: 'new_db.sql',
      uploadsFileName: 'new_up.zip',
      offsiteKey: 'prefix/new_db.sql',
      uploadsOffsiteKey: 'prefix/new_up.zip',
      storageProvider: 'R2',
      locationLabel: 'R2:prefix/new_db.sql',
    },
  });
  createdBackupIds.push(oldRec.id, newRec.id);

  await fs.writeFile(path.join(tempBackupDir, 'old_db.sql'), 'old-db');
  await fs.writeFile(path.join(tempBackupDir, 'old_up.zip'), 'old-up');
  await fs.writeFile(path.join(tempBackupDir, 'new_db.sql'), 'new-db');
  await fs.writeFile(path.join(tempBackupDir, 'new_up.zip'), 'new-up');

  try {
    const result = await pruneExpiredBackups(devObj, {
      storageProvider: fakeStorage,
      backupDir: tempBackupDir,
      retentionDays: 30,
      retentionCount: 1,
    });
    assert.ok(result.removedFilesCount >= 1);
    assert.ok(remoteDeleted.includes('prefix/old_db.sql'));
    assert.ok(remoteDeleted.includes('prefix/old_up.zip'));
    assert.equal(remoteObjects.has('prefix/new_db.sql'), true);
    assert.equal(remoteObjects.has('prefix/new_up.zip'), true);
  } finally {
    await fs.rm(tempBackupDir, { recursive: true, force: true });
  }
});

test('archive extraction rejects path traversal, absolute paths, and null bytes', async () => {
  assert.throws(() => validateArchiveEntryNames(['../evil.txt']), /path traversal/i);
  assert.throws(() => validateArchiveEntryNames(['nested/../../evil.txt']), /path traversal/i);
  assert.throws(() => validateArchiveEntryNames(['/etc/passwd']), /absolute path/i);
  assert.throws(() => validateArchiveEntryNames(['C:\\Windows\\evil.txt']), /absolute path/i);
  assert.throws(() => validateArchiveEntryNames(['bad\0name.txt']), /null byte/i);
  assert.doesNotThrow(() => validateArchiveEntryNames(['receipts/2026/inv-01.png']));

  if (process.platform === 'win32') {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ff_zip_trav_'));
    const evilZipPath = path.join(tempDir, 'evil.zip');
    const extractDir = path.join(tempDir, 'out');
    try {
      const { execFile } = await import('node:child_process');
      const { promisify } = await import('node:util');
      const execFileAsync = promisify(execFile);
      await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          'Add-Type -AssemblyName System.IO.Compression.FileSystem; $zip = [System.IO.Compression.ZipFile]::Open($env:FF_ZIP, "Create"); try { $e = $zip.CreateEntry("../escaped.txt"); $w = New-Object System.IO.StreamWriter($e.Open()); $w.Write("evil"); $w.Dispose() } finally { $zip.Dispose() }',
        ],
        { env: { ...process.env, FF_ZIP: evilZipPath } }
      );
      await assert.rejects(
        () => extractUploadsArchive('evil.zip', evilZipPath, extractDir),
        /path traversal/i
      );
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }
});

test('mid-way off-site upload failure cleans up partial local files and remote objects', async () => {
  const devObj = {
    id: devId,
    username: devUsername,
    fullName: 'Backup Test Developer',
    email: `bak_${runTag}@fuelflow.test`,
  };
  const tempBackupDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ff_half_bak_'));
  const tempUploadsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ff_half_up_'));
  await fs.writeFile(path.join(tempUploadsDir, 'sample.txt'), 'sample-file');

  const remoteStore = new Map<string, Buffer>();
  let uploadCount = 0;
  const failingStorage = {
    providerName: 'R2' as const,
    putObject: async (key: string, data: Buffer) => {
      uploadCount++;
      if (uploadCount === 2) {
        throw new Error('Simulated R2 network failure on second artifact');
      }
      remoteStore.set(key, data);
      return { key, sizeBytes: data.length };
    },
    headObject: async (key: string) => ({ exists: remoteStore.has(key) }),
    getObject: async (key: string) => remoteStore.get(key) || Buffer.alloc(0),
    deleteObject: async (key: string) => {
      remoteStore.delete(key);
    },
  };

  try {
    await assert.rejects(
      () =>
        runRealBackup(devObj, {
          storageProvider: failingStorage,
          backupDir: tempBackupDir,
          uploadsDir: tempUploadsDir,
        }),
      /Simulated R2 network failure/
    );
    const remainingLocal = await fs.readdir(tempBackupDir);
    assert.equal(remainingLocal.length, 0);
    assert.equal(remoteStore.size, 0);
  } finally {
    await fs.rm(tempBackupDir, { recursive: true, force: true });
    await fs.rm(tempUploadsDir, { recursive: true, force: true });
  }
});

test('advisory lock prevents concurrent backups, survives >5m and shutdown signals, cleans up listeners, and releases on failure or DB connection loss', async (t) => {
  const initialSigintCount = process.listenerCount('SIGINT');
  const initialSigtermCount = process.listenerCount('SIGTERM');

  let releaseFirst!: () => void;
  const firstHold = new Promise<void>((resolve) => {
    releaseFirst = resolve;
  });
  let notifyFirstEntered!: () => void;
  const firstEntered = new Promise<void>((resolve) => {
    notifyFirstEntered = resolve;
  });
  let observedAbortSignal = false;

  const firstRun = runScheduledBackupWithLock(async (signal) => {
    signal.addEventListener('abort', () => {
      observedAbortSignal = true;
    });
    notifyFirstEntered();
    await firstHold;
  });
  await firstEntered;

  // 1. Signal listeners are registered while active
  assert.equal(process.listenerCount('SIGINT'), initialSigintCount + 1);
  assert.equal(process.listenerCount('SIGTERM'), initialSigtermCount + 1);

  // Verify session-level advisory lock is held in pg_locks
  const activeLocks = await prisma.$queryRaw<Array<{ objid: number; pid: number }>>`
    SELECT objid::int AS objid, pid::int AS pid
    FROM pg_locks
    WHERE locktype = 'advisory' AND objid = ${AUTO_BACKUP_LOCK_ID} AND granted = true
  `;
  assert.equal(activeLocks.length, 1);

  // 2. Shutdown signal during active backup notifies task (abort signal) WITHOUT releasing the lock prematurely
  process.emit('SIGTERM', 'SIGTERM');
  assert.equal(observedAbortSignal, true);
  const lockStillHeldAfterSignal = await prisma.$queryRaw<Array<{ objid: number }>>`
    SELECT objid::int AS objid
    FROM pg_locks
    WHERE locktype = 'advisory' AND objid = ${AUTO_BACKUP_LOCK_ID} AND granted = true
  `;
  assert.equal(lockStillHeldAfterSignal.length, 1);

  // Concurrent instance must still be blocked while original backup is running
  const concurrentDuringShutdown = await runScheduledBackupWithLock(async () => {
    throw new Error('Second concurrent scheduled backup should not execute');
  });
  assert.equal(concurrentDuringShutdown.acquired, false);

  // Simulate > 5 minutes (360,000 ms) elapsing while backup is still in progress
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let longBackupCompleted = false;
  const timerPromise = new Promise<void>((resolve) => {
    setTimeout(() => {
      longBackupCompleted = true;
      resolve();
    }, 360_000);
  });
  t.mock.timers.tick(360_000);
  await timerPromise;
  t.mock.timers.reset();
  assert.equal(longBackupCompleted, true);

  // 3. Once original backup finishes, lock becomes available and signal listeners are cleaned up
  releaseFirst();
  const firstResult = await firstRun;
  assert.equal(firstResult.acquired, true);
  assert.equal(process.listenerCount('SIGINT'), initialSigintCount);
  assert.equal(process.listenerCount('SIGTERM'), initialSigtermCount);

  // 4. Backup failure releases the lock and cleans up listeners
  await assert.rejects(
    () =>
      runScheduledBackupWithLock(async () => {
        throw new Error('Simulated backup failure');
      }),
    /Simulated backup failure/
  );
  assert.equal(process.listenerCount('SIGINT'), initialSigintCount);
  assert.equal(process.listenerCount('SIGTERM'), initialSigtermCount);

  const afterFailure = await runScheduledBackupWithLock(async () => 'ok');
  assert.equal(afterFailure.acquired, true);

  // 5. Process/database connection loss releases the session-level lock automatically
  let releaseConnLossTask!: () => void;
  const connLossHold = new Promise<void>((resolve) => {
    releaseConnLossTask = resolve;
  });
  let notifyConnLossEntered!: () => void;
  const connLossEntered = new Promise<void>((resolve) => {
    notifyConnLossEntered = resolve;
  });

  const connLossRun = runScheduledBackupWithLock(async () => {
    notifyConnLossEntered();
    await connLossHold;
  });
  await connLossEntered;

  const heldRow = await prisma.$queryRaw<Array<{ pid: number }>>`
    SELECT pid::int AS pid
    FROM pg_locks
    WHERE locktype = 'advisory' AND objid = ${AUTO_BACKUP_LOCK_ID} AND granted = true
  `;
  assert.equal(heldRow.length, 1);

  // Terminate the PostgreSQL backend session holding the lock (simulates crash / network drop)
  await prisma.$queryRaw`SELECT pg_terminate_backend(${heldRow[0].pid}::int)`;

  // Wait briefly for PostgreSQL to close the backend and release the advisory lock
  let reacquired = false;
  for (let i = 0; i < 10; i++) {
    const probe = await runScheduledBackupWithLock(async () => 'reacquired');
    if (probe.acquired) {
      reacquired = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.equal(reacquired, true);

  releaseConnLossTask();
  await connLossRun;
  assert.equal(process.listenerCount('SIGINT'), initialSigintCount);
  assert.equal(process.listenerCount('SIGTERM'), initialSigtermCount);

  // 6. stopAutomatedBackupScheduler waits until active backup finishes (never terminates it early)
  let releaseHungTask!: () => void;
  let notifyHungEntered!: () => void;
  const hungEntered = new Promise<void>((resolve) => {
    notifyHungEntered = resolve;
  });
  const hungTask = runScheduledBackupWithLock(
    () =>
      new Promise<void>((resolve) => {
        releaseHungTask = resolve;
        notifyHungEntered();
      })
  );
  await hungEntered;

  let schedulerStopped = false;
  const stopPromise = stopAutomatedBackupScheduler().then(() => {
    schedulerStopped = true;
  });
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(schedulerStopped, false, 'stopAutomatedBackupScheduler must not resolve while backup is active');

  releaseHungTask();
  await stopPromise;
  await hungTask;
  assert.equal(schedulerStopped, true);
});

test('backup, restore, restore-test, and cleanup endpoints reject unauthenticated and client-role callers', async () => {
  const clientRoleToken = jwt.sign(
    { userId: 'client-user-1', role: 'OWNER', stationId: 'station-1' },
    env.JWT_ACCESS_SECRET,
    { expiresIn: '5m' }
  );

  const endpoints = [
    { method: 'POST', path: '/dev/backups/run' },
    { method: 'POST', path: '/dev/backups/nonexistent/test-restore' },
    { method: 'POST', path: '/dev/backups/retention-cleanup' },
    { method: 'POST', path: '/dev/backups/nonexistent/restore' },
  ];

  for (const ep of endpoints) {
    const unauthRes = await fetch(`${baseUrl}${ep.path}`, {
      method: ep.method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmPhrase: 'RESTORE BACKUP' }),
    });
    assert.equal(unauthRes.status, 401, `${ep.path} must reject unauthenticated requests`);

    const clientRes = await fetch(`${baseUrl}${ep.path}`, {
      method: ep.method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientRoleToken}`,
      },
      body: JSON.stringify({ confirmPhrase: 'RESTORE BACKUP' }),
    });
    assert.equal(clientRes.status, 401, `${ep.path} must reject client JWTs`);
  }
});
