import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import 'dotenv/config';
import { prisma } from '../dist/db/prisma.js';
import {
  AUTO_BACKUP_LOCK_ID,
  runScheduledBackupWithLock,
  stopAutomatedBackupScheduler,
} from '../dist/services/backup.service.js';
import { createGracefulShutdown } from '../dist/utils/shutdown.js';

after(async () => {
  await prisma.$disconnect();
});

test('normal shutdown completes gracefully and calls exit(0) once', async () => {
  const server = http.createServer((_req, res) => {
    res.writeHead(200);
    res.end('ok');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  const exitCodes: number[] = [];
  const infoLogs: string[] = [];
  const warnLogs: string[] = [];
  let dbDisconnected = 0;

  const shutdown = createGracefulShutdown({
    server,
    gracePeriodMs: 500,
    stopBackups: stopAutomatedBackupScheduler,
    disconnectDb: async () => {
      dbDisconnected++;
    },
    exit: (code) => exitCodes.push(code),
    logger: {
      info: (msg: string) => infoLogs.push(msg),
      warn: (msg: string) => warnLogs.push(msg),
    },
  });

  const result = await shutdown();
  assert.equal(result.forcedHttpClose, false);
  assert.deepEqual(exitCodes, [0]);
  assert.equal(dbDisconnected, 1);
  assert.ok(infoLogs.some((m) => m.includes('gracefully')));
  assert.equal(warnLogs.length, 0);
});

test('active HTTP connection does not hang shutdown and is force-closed after grace period', async () => {
  let reqReceived!: () => void;
  const requestActive = new Promise<void>((resolve) => {
    reqReceived = resolve;
  });

  // Server intentionally leaves /hang open forever
  const server = http.createServer((_req, _res) => {
    reqReceived();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');

  const clientReq = http.get(`http://127.0.0.1:${addr.port}/hang`);
  clientReq.on('error', () => {
    // Expected when server force-closes the socket
  });
  await requestActive;

  const warnLogs: string[] = [];
  const exitCodes: number[] = [];

  const shutdown = createGracefulShutdown({
    server,
    gracePeriodMs: 120,
    stopBackups: stopAutomatedBackupScheduler,
    disconnectDb: async () => undefined,
    exit: (code) => exitCodes.push(code),
    logger: {
      info: () => undefined,
      warn: (msg: string) => warnLogs.push(msg),
    },
  });

  // Repeated shutdown calls must be idempotent and return the same promise
  const [res1, res2] = await Promise.all([shutdown(), shutdown()]);
  assert.equal(res1.forcedHttpClose, true);
  assert.equal(res2.forcedHttpClose, true);
  assert.deepEqual(exitCodes, [0]);
  assert.ok(warnLogs.some((m) => m.includes('force-closing')));
});

test('shutdown with both active HTTP connection and active backup aborts backup cooperatives, preserves advisory lock until task finishes, and force-closes HTTP', async () => {
  let reqReceived!: () => void;
  const requestActive = new Promise<void>((resolve) => {
    reqReceived = resolve;
  });
  const server = http.createServer((_req, _res) => {
    reqReceived();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');

  const clientReq = http.get(`http://127.0.0.1:${addr.port}/hang`);
  clientReq.on('error', () => undefined);
  await requestActive;

  let notifyBackupStarted!: () => void;
  const backupStarted = new Promise<void>((resolve) => {
    notifyBackupStarted = resolve;
  });
  let releaseBackup!: () => void;
  const backupHold = new Promise<void>((resolve) => {
    releaseBackup = resolve;
  });
  let abortObserved = false;

  const backupRun = runScheduledBackupWithLock(async (signal) => {
    signal.addEventListener('abort', () => {
      abortObserved = true;
    });
    notifyBackupStarted();
    await backupHold;
  });
  await backupStarted;

  const shutdown = createGracefulShutdown({
    server,
    gracePeriodMs: 120,
    stopBackups: stopAutomatedBackupScheduler,
    disconnectDb: async () => undefined,
    exit: () => undefined,
    logger: { info: () => undefined, warn: () => undefined },
  });

  // Trigger shutdown twice concurrently
  const p1 = shutdown();
  const p2 = shutdown();

  // Wait for grace period to elapse while backup is still running
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.forcedHttpClose, true);
  assert.equal(r2.forcedHttpClose, true);
  assert.equal(abortObserved, true);

  // Advisory lock must STILL be held while backupRun has not finished
  const heldLocks = await prisma.$queryRaw<Array<{ objid: number }>>`
    SELECT objid::int AS objid
    FROM pg_locks
    WHERE locktype = 'advisory' AND objid = ${AUTO_BACKUP_LOCK_ID} AND granted = true
  `;
  assert.equal(heldLocks.length, 1);

  const blockedSecond = await runScheduledBackupWithLock(async () => {
    throw new Error('Must not acquire lock while first backup is active');
  });
  assert.equal(blockedSecond.acquired, false);

  // Finish backup cleanly and verify lock is now released
  releaseBackup();
  await backupRun;

  const releasedAfterBackup = await runScheduledBackupWithLock(async () => 'ok');
  assert.equal(releasedAfterBackup.acquired, true);
});
