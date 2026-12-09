import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Server } from 'node:http';
import jwt from 'jsonwebtoken';
import 'dotenv/config';
import { createApp } from '../dist/app.js';
import { prisma } from '../dist/db/prisma.js';
import { env } from '../dist/config/env.js';
import { hashPassword, verifyPassword } from '../dist/utils/password.js';

let server: Server;
let baseUrl = '';
const runTag = crypto.randomBytes(4).toString('hex');
const adminUsername = `test_admin_${runTag}`;
const managerUsername = `test_mgr_${runTag}`;
const cashierUsername = `test_cash_${runTag}`;

// Test-only runtime passwords generated per test run (never hardcoded defaults)
const adminPass = `Adm#${crypto.randomBytes(8).toString('hex')}`;
const managerPass = `Mgr#${crypto.randomBytes(8).toString('hex')}`;
const cashierPass = `Csh#${crypto.randomBytes(8).toString('hex')}`;

let stationId = '';
let adminUserId = '';
let cashierUserId = '';

before(async () => {
  const station = await prisma.station.findUnique({ where: { code: 'STATION-01' } });
  assert.ok(station, 'Seeded STATION-01 must exist');
  stationId = station.id;

  const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
  assert.ok(adminRole, 'Seeded admin role must exist');

  const passwordHash = await hashPassword(adminPass);
  const admin = await prisma.user.create({
    data: {
      stationId: station.id,
      roleId: adminRole.id,
      username: adminUsername,
      fullName: 'Test Station Admin',
      passwordHash,
      isActive: true,
    },
  });
  adminUserId = admin.id;

  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4000;
      baseUrl = `http://127.0.0.1:${port}/api/v1`;
      resolve();
    });
  });
});

after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      actor: {
        username: { in: [adminUsername, managerUsername, cashierUsername] },
      },
    },
  });
  await prisma.user.deleteMany({
    where: {
      username: { in: [adminUsername, managerUsername, cashierUsername] },
    },
  });
  await prisma.$disconnect();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function apiJson(path: string, init: RequestInit = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const body = (await res.json()) as {
    success: boolean;
    data?: any;
    error?: { code: string; message: string };
  };
  return { status: res.status, body };
}

test('password hashing verifies matching password and rejects wrong password', async () => {
  const sample = `Pass-${crypto.randomBytes(6).toString('hex')}`;
  const hash = await hashPassword(sample);
  assert.ok(hash.startsWith('$2'));
  assert.equal(await verifyPassword(sample, hash), true);
  assert.equal(await verifyPassword('wrong-password', hash), false);
});

test('login returns generic 401 error for both wrong password and unknown username', async () => {
  const badPass = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: adminUsername, password: 'WrongPassword123!' }),
  });
  assert.equal(badPass.status, 401);
  assert.equal(badPass.body.error?.code, 'INVALID_CREDENTIALS');

  const unknownUser = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: 'nonexistent_user_xyz', password: 'WrongPassword123!' }),
  });
  assert.equal(unknownUser.status, 401);
  assert.equal(unknownUser.body.error?.code, 'INVALID_CREDENTIALS');
  assert.equal(badPass.body.error?.message, unknownUser.body.error?.message);
});

test('expired and missing access tokens are rejected with 401', async () => {
  const noToken = await apiJson('/auth/me');
  assert.equal(noToken.status, 401);

  const expiredToken = jwt.sign(
    { sub: adminUserId, stationId, role: 'admin', type: 'access' },
    env.JWT_ACCESS_SECRET!,
    { expiresIn: -10 }
  );
  const expiredRes = await apiJson('/auth/me', {
    headers: { Authorization: `Bearer ${expiredToken}` },
  });
  assert.equal(expiredRes.status, 401);
  assert.equal(expiredRes.body.error?.code, 'INVALID_TOKEN');
});

test('refresh token rotation works, reuse revokes token family, and logout revokes session', async () => {
  const loginRes = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: adminUsername, password: adminPass }),
  });
  assert.equal(loginRes.status, 200);
  const token1 = loginRes.body.data.refreshToken as string;
  assert.equal(loginRes.body.data.user.passwordHash, undefined);

  // Rotate token1 -> token2
  const refreshRes = await apiJson('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: token1 }),
  });
  assert.equal(refreshRes.status, 200);
  const token2 = refreshRes.body.data.refreshToken as string;
  assert.notEqual(token1, token2);

  // Reuse old token1 -> triggers family revocation
  const reuseRes = await apiJson('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: token1 }),
  });
  assert.equal(reuseRes.status, 401);
  assert.equal(reuseRes.body.error?.code, 'TOKEN_REVOKED');

  // Newer token2 in the same family must now also be revoked
  const token2AfterReuse = await apiJson('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: token2 }),
  });
  assert.equal(token2AfterReuse.status, 401);
  assert.equal(token2AfterReuse.body.error?.code, 'TOKEN_REVOKED');

  // Fresh login + explicit logout
  const login2 = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: adminUsername, password: adminPass }),
  });
  const freshRefresh = login2.body.data.refreshToken as string;
  const logoutRes = await apiJson('/auth/logout', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: freshRefresh }),
  });
  assert.equal(logoutRes.status, 200);

  const afterLogout = await apiJson('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: freshRefresh }),
  });
  assert.equal(afterLogout.status, 401);
  assert.equal(afterLogout.body.error?.code, 'TOKEN_REVOKED');
});

test('server-side RBAC enforces Admin, Manager, and Cashier permissions and blocks deactivated users', async () => {
  const adminLogin = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: adminUsername, password: adminPass }),
  });
  const adminToken = adminLogin.body.data.accessToken as string;

  // Admin creates Manager and Cashier
  const createMgr = await apiJson('/users', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      username: managerUsername,
      fullName: 'Test Manager',
      password: managerPass,
      roleName: 'manager',
    }),
  });
  assert.equal(createMgr.status, 201);

  const createCash = await apiJson('/users', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({
      username: cashierUsername,
      fullName: 'Test Cashier',
      password: cashierPass,
      roleName: 'cashier',
    }),
  });
  assert.equal(createCash.status, 201);
  cashierUserId = createCash.body.data.id;

  // Login as Manager and Cashier
  const mgrLogin = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: managerUsername, password: managerPass }),
  });
  const mgrToken = mgrLogin.body.data.accessToken as string;

  const cashLogin = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: cashierUsername, password: cashierPass }),
  });
  const cashToken = cashLogin.body.data.accessToken as string;

  // Station dashboard: all 3 roles allowed
  assert.equal((await apiJson('/station', { headers: { Authorization: `Bearer ${adminToken}` } })).status, 200);
  assert.equal((await apiJson('/station', { headers: { Authorization: `Bearer ${mgrToken}` } })).status, 200);
  assert.equal((await apiJson('/station', { headers: { Authorization: `Bearer ${cashToken}` } })).status, 200);

  // Audit logs: Admin & Manager allowed, Cashier forbidden (403)
  assert.equal((await apiJson('/station/audit-logs', { headers: { Authorization: `Bearer ${adminToken}` } })).status, 200);
  assert.equal((await apiJson('/station/audit-logs', { headers: { Authorization: `Bearer ${mgrToken}` } })).status, 200);
  assert.equal((await apiJson('/station/audit-logs', { headers: { Authorization: `Bearer ${cashToken}` } })).status, 403);

  // User management: Admin allowed, Manager & Cashier forbidden (403)
  assert.equal((await apiJson('/users', { headers: { Authorization: `Bearer ${adminToken}` } })).status, 200);
  assert.equal((await apiJson('/users', { headers: { Authorization: `Bearer ${mgrToken}` } })).status, 403);
  assert.equal((await apiJson('/users', { headers: { Authorization: `Bearer ${cashToken}` } })).status, 403);

  // Deactivate Cashier -> existing access token immediately rejected & login blocked
  const deactivateRes = await apiJson(`/users/${cashierUserId}/status`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ isActive: false }),
  });
  assert.equal(deactivateRes.status, 200);

  const cashMeAfter = await apiJson('/auth/me', {
    headers: { Authorization: `Bearer ${cashToken}` },
  });
  assert.equal(cashMeAfter.status, 401);

  const cashLoginAfter = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: cashierUsername, password: cashierPass }),
  });
  assert.equal(cashLoginAfter.status, 401);
});
