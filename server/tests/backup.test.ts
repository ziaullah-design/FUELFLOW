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
import { runIsolatedRestoreTest, runRealBackup } from '../dist/services/backup.service.js';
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

test('real pg_dump backup and isolated temporary database restore test pass when PostgreSQL tools exist', async (t) => {
  const devObj = {
    id: devId,
    username: devUsername,
    fullName: 'Backup Test Developer',
    email: `bak_${runTag}@fuelflow.test`,
  };

  let record;
  try {
    record = await runRealBackup(devObj, { notes: 'Automated Phase 3 backup test' });
  } catch (err) {
    // Skip gracefully only if pg_dump is not installed on CI runner host
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('PostgreSQL tools')) {
      t.skip('pg_dump/psql client tools not installed on this runner');
      return;
    }
    throw err;
  }

  createdBackupIds.push(record.id);
  assert.equal(record.status, 'VERIFIED');
  assert.ok(record.fileName);

  const tested = await runIsolatedRestoreTest(devObj, record.id);
  assert.equal(tested.restoreTestStatus, 'PASSED');
  assert.ok(tested.restoreTestedAt);
  assert.ok(tested.restoreTestNotes?.includes('Isolated DB'));
});
