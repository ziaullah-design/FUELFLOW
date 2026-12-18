import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Server } from 'node:http';
import 'dotenv/config';
import { createApp } from '../dist/app.js';
import { prisma } from '../dist/db/prisma.js';
import { hashPassword } from '../dist/utils/password.js';

let server: Server;
let baseUrl = '';
const runTag = crypto.randomBytes(4).toString('hex');

const devUsername = `dev_${runTag}`;
const clientAdminUsername = `devtest_adm_${runTag}`;
const testPass = `Dev#${crypto.randomBytes(8).toString('hex')}`;

let stationId = '';
let devToken = '';
let devRefreshToken = '';
let clientToken = '';

const createdClientIds: string[] = [];
const createdInstIds: string[] = [];
const createdReleaseIds: string[] = [];

before(async () => {
  const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
  assert.ok(adminRole);

  const testStation = await prisma.station.create({
    data: {
      code: `TEST-DEV-${runTag}`,
      name: `Test Station ${runTag}`,
      currency: 'PKR',
      isActive: true,
    },
  });
  stationId = testStation.id;

  const passwordHash = await hashPassword(testPass);

  await prisma.developerAccount.create({
    data: {
      username: devUsername,
      fullName: 'Lead Developer',
      email: `${devUsername}@fuelflow.local`,
      passwordHash,
      isActive: true,
    },
  });

  await prisma.user.create({
    data: {
      stationId,
      roleId: adminRole.id,
      username: clientAdminUsername,
      fullName: 'Client Admin',
      passwordHash,
      isActive: true,
    },
  });

  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4000;
      baseUrl = `http://127.0.0.1:${port}/api/v1`;
      resolve();
    });
  });

  const devLogin = await apiJson('/dev/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: devUsername, password: testPass }),
  });
  assert.equal(devLogin.status, 200);
  devToken = devLogin.body.data.accessToken;
  devRefreshToken = devLogin.body.data.refreshToken;

  const clientLogin = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: clientAdminUsername, password: testPass }),
  });
  assert.equal(clientLogin.status, 200);
  clientToken = clientLogin.body.data.accessToken;
});

after(async () => {
  await prisma.developerAuditLog.deleteMany({
    where: { developer: { username: devUsername } },
  });
  await prisma.maintenanceLog.deleteMany({
    where: { developer: { username: devUsername } },
  });
  await prisma.backupRecord.deleteMany({
    where: { installationId: { in: createdInstIds } },
  });
  await prisma.installationFeatureFlag.deleteMany({
    where: { installationId: { in: createdInstIds } },
  });
  await prisma.stationInstallation.deleteMany({
    where: { id: { in: createdInstIds } },
  });
  await prisma.clientOrganization.deleteMany({
    where: { id: { in: createdClientIds } },
  });
  await prisma.softwareRelease.deleteMany({
    where: { id: { in: createdReleaseIds } },
  });
  await prisma.clientRequest.deleteMany({
    where: { submittedBy: { username: clientAdminUsername } },
  });
  await prisma.auditLog.deleteMany({
    where: { actor: { username: clientAdminUsername } },
  });
  await prisma.user.deleteMany({
    where: { username: clientAdminUsername },
  });
  await prisma.station.deleteMany({
    where: { id: stationId },
  });
  await prisma.developerAccount.deleteMany({
    where: { username: devUsername },
  });
  await prisma.$disconnect();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function apiJson(path: string, init: RequestInit = {}, token?: string) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  });
  const body = await res.json();
  return { status: res.status, body };
}

test('developer and client authentication are strictly isolated', async () => {
  // Unauthenticated access rejected
  assert.equal((await apiJson('/dev/dashboard')).status, 401);

  // Client Admin token CANNOT access developer endpoints
  const clientToDev = await apiJson('/dev/dashboard', {}, clientToken);
  assert.equal(clientToDev.status, 401);

  // Developer token CANNOT access client endpoints
  const devToClient = await apiJson('/station', {}, devToken);
  assert.equal(devToClient.status, 401);

  // Developer refresh rotation & reuse detection
  const rotRes = await apiJson('/dev/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: devRefreshToken }),
  });
  assert.equal(rotRes.status, 200);
  const rotated = rotRes.body.data.refreshToken as string;
  assert.notEqual(rotated, devRefreshToken);

  const reuseRes = await apiJson('/dev/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken: devRefreshToken }),
  });
  assert.equal(reuseRes.status, 401);
});

test('developer panel manages clients, installations, versions, backups, and server-enforced feature flags', async () => {
  const clientRes = await apiJson(
    '/dev/clients',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Client Org ${runTag}`,
        contactName: 'Usman',
        contactPhone: '0300-4445556',
        city: 'Lahore',
      }),
    },
    devToken
  );
  assert.equal(clientRes.status, 201);
  const clientId = clientRes.body.data.id as string;
  createdClientIds.push(clientId);

  const instRes = await apiJson(
    '/dev/installations',
    {
      method: 'POST',
      body: JSON.stringify({
        clientId,
        stationId,
        installationCode: `INST-${runTag}`,
        name: `Station Install ${runTag}`,
        currentVersion: '1.0.0',
        subscriptionStatus: 'ACTIVE',
      }),
    },
    devToken
  );
  assert.equal(instRes.status, 201);
  const installationId = instRes.body.data.id as string;
  createdInstIds.push(installationId);

  // Disable 'reports' feature for this installation -> client Admin gets 403 FEATURE_DISABLED
  const flagOff = await apiJson(
    `/dev/installations/${installationId}/features`,
    {
      method: 'PUT',
      body: JSON.stringify({ featureKey: 'reports', isEnabled: false }),
    },
    devToken
  );
  assert.equal(flagOff.status, 200);

  const blockedReport = await apiJson('/reports/summary', {}, clientToken);
  assert.equal(blockedReport.status, 403);
  assert.equal(blockedReport.body.error.code, 'FEATURE_DISABLED');

  // Re-enable 'reports' -> client Admin gets 200 OK
  const flagOn = await apiJson(
    `/dev/installations/${installationId}/features`,
    {
      method: 'PUT',
      body: JSON.stringify({ featureKey: 'reports', isEnabled: true }),
    },
    devToken
  );
  assert.equal(flagOn.status, 200);
  assert.equal((await apiJson('/reports/summary', {}, clientToken)).status, 200);

  // Release, backup, maintenance, and dashboard
  const relRes = await apiJson(
    '/dev/releases',
    {
      method: 'POST',
      body: JSON.stringify({
        version: `1.1.0-${runTag}`,
        releaseNotes: 'Added Employee Management and Supplier Payments',
        isCurrent: false,
      }),
    },
    devToken
  );
  assert.equal(relRes.status, 201);
  createdReleaseIds.push(relRes.body.data.id);

  const bkpRes = await apiJson(
    '/dev/backups',
    {
      method: 'POST',
      body: JSON.stringify({
        installationId,
        status: 'VERIFIED',
        locationLabel: 'local-pg-dump-test',
        notes: 'Verified restore check',
      }),
    },
    devToken
  );
  assert.equal(bkpRes.status, 201);

  const dashRes = await apiJson('/dev/dashboard', {}, devToken);
  assert.equal(dashRes.status, 200);
  assert.equal(dashRes.body.data.systemHealth.databaseConnected, true);

  const auditRes = await apiJson('/dev/audit-logs', {}, devToken);
  assert.equal(auditRes.status, 200);
  assert.ok(auditRes.body.data.some((a: any) => a.action === 'FEATURE_FLAG_UPDATED'));
});

test('non-technical developer panel supports client requests, update status, and real backup verification', async () => {
  // Client submits a feature request
  const submitReq = await apiJson(
    '/station/requests',
    {
      method: 'POST',
      body: JSON.stringify({
        title: 'Add generator fuel expense category',
        category: 'FEATURE',
        description: 'Need a quick category for daily generator diesel.',
      }),
    },
    clientToken
  );
  assert.equal(submitReq.status, 201);
  const requestId = submitReq.body.data.id;

  // Client cannot access developer requests endpoint
  const clientBlocked = await apiJson('/dev/requests', {}, clientToken);
  assert.equal(clientBlocked.status, 401);

  // Developer views and marks request completed
  const devList = await apiJson('/dev/requests', {}, devToken);
  assert.equal(devList.status, 200);
  assert.ok(devList.body.data.some((r: any) => r.id === requestId));

  const devUpdate = await apiJson(
    `/dev/requests/${requestId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'COMPLETED',
        developerNotes: 'Added via Feature Manager custom categories.',
        implementedVersion: '1.0.1',
      }),
    },
    devToken
  );
  assert.equal(devUpdate.status, 200);
  assert.equal(devUpdate.body.data.status, 'COMPLETED');

  // Developer checks update manager status
  const updRes = await apiJson('/dev/updates', {}, devToken);
  assert.equal(updRes.status, 200);
  assert.ok(updRes.body.data.installedVersion);

  // Developer runs a real database backup and verifies it
  const runBkp = await apiJson(
    '/dev/backups/run',
    { method: 'POST', body: JSON.stringify({ notes: 'Automated test backup' }) },
    devToken
  );
  assert.equal(runBkp.status, 201);
  assert.equal(runBkp.body.data.status, 'VERIFIED');
  assert.ok(runBkp.body.data.sizeBytes > 100);

  const verifyRes = await apiJson(
    `/dev/backups/${runBkp.body.data.id}/verify`,
    { method: 'POST', body: JSON.stringify({}) },
    devToken
  );
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.data.status, 'VERIFIED');
});
