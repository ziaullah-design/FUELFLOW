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

const devUsername = `sub_dev_${runTag}`;
const adminUsername = `sub_adm_${runTag}`;
const testPass = `Sub#${crypto.randomBytes(8).toString('hex')}`;

let stationId = '';
let clientId = '';
let installationId = '';
let devToken = '';
let clientToken = '';

async function apiJson(path: string, init: RequestInit = {}, token?: string) {
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers || {}),
    },
  });
  const body = (await res.json().catch(() => ({}))) as any;
  return { status: res.status, body };
}

before(async () => {
  const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
  assert.ok(adminRole);

  const passwordHash = await hashPassword(testPass);

  await prisma.developerAccount.create({
    data: {
      username: devUsername,
      fullName: 'SaaS Super Admin',
      email: `${devUsername}@fuelflow.local`,
      passwordHash,
      isActive: true,
    },
  });

  const client = await prisma.clientOrganization.create({
    data: {
      name: `SaaS Pump Org ${runTag}`,
      contactName: 'Tariq',
      contactPhone: '0300-1122334',
      city: 'Multan',
    },
  });
  clientId = client.id;

  const station = await prisma.station.create({
    data: {
      code: `SAAS-${runTag}`,
      name: `SaaS Station ${runTag}`,
      currency: 'PKR',
      isActive: true,
    },
  });
  stationId = station.id;

  await prisma.user.create({
    data: {
      stationId,
      roleId: adminRole.id,
      username: adminUsername,
      fullName: 'Tenant Admin',
      passwordHash,
      isActive: true,
    },
  });

  const inst = await prisma.stationInstallation.create({
    data: {
      clientId,
      stationId,
      installationCode: `INST-SAAS-${runTag}`,
      name: station.name,
      currentVersion: '1.0.0',
      subscriptionStatus: 'ACTIVE',
      isActive: true,
    },
  });
  installationId = inst.id;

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

  const cliLogin = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: adminUsername, password: testPass }),
  });
  assert.equal(cliLogin.status, 200);
  clientToken = cliLogin.body.data.accessToken;
});

after(async () => {
  await prisma.tenantNotification.deleteMany({ where: { stationId } });
  await prisma.subscriptionInvoice.deleteMany({ where: { installationId } });
  await prisma.tenantSubscription.deleteMany({ where: { installationId } });
  await prisma.developerAuditLog.deleteMany({ where: { developer: { username: devUsername } } });
  await prisma.auditLog.deleteMany({ where: { stationId } });
  await prisma.stationInstallation.deleteMany({ where: { id: installationId } });
  await prisma.clientOrganization.deleteMany({ where: { id: clientId } });
  await prisma.user.deleteMany({ where: { stationId } });
  await prisma.station.deleteMany({ where: { id: stationId } });
  await prisma.developerAccount.deleteMany({ where: { username: devUsername } });
  await prisma.$disconnect();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('multi-tenant SaaS plan gating, invoice payment verification, and suspension lockout', async () => {
  // 1. Assign BASIC plan -> 'credit' module should be locked (403 PLAN_FEATURE_LOCKED)
  const assignBasic = await apiJson(
    `/dev/installations/${installationId}/plan`,
    {
      method: 'PUT',
      body: JSON.stringify({ planCode: 'BASIC', status: 'ACTIVE', periodDays: 30 }),
    },
    devToken
  );
  assert.equal(assignBasic.status, 200);

  const lockedCredit = await apiJson('/credit/customers', {}, clientToken);
  assert.equal(lockedCredit.status, 403);
  assert.equal(lockedCredit.body.error.code, 'PLAN_FEATURE_LOCKED');

  // 2. Upgrade to STANDARD -> 'credit' module unlocks (200 OK)
  const assignStd = await apiJson(
    `/dev/installations/${installationId}/plan`,
    {
      method: 'PUT',
      body: JSON.stringify({ planCode: 'STANDARD', status: 'ACTIVE', periodDays: 30 }),
    },
    devToken
  );
  assert.equal(assignStd.status, 200);
  const unlockedCredit = await apiJson('/credit/customers', {}, clientToken);
  assert.equal(unlockedCredit.status, 200);

  // 3. Generate invoice, client submits payment proof, Super Admin verifies -> invoice PAID
  const invRes = await apiJson(
    '/dev/invoices',
    {
      method: 'POST',
      body: JSON.stringify({ installationId, billingMonth: '2026-12', dueDays: 7 }),
    },
    devToken
  );
  assert.equal(invRes.status, 201);
  const invoiceId = invRes.body.data.id;

  const payRes = await apiJson(
    '/station/invoices/pay',
    {
      method: 'POST',
      body: JSON.stringify({
        invoiceId,
        paymentMethod: 'JAZZCASH',
        referenceNo: `JC-${runTag}`,
      }),
    },
    clientToken
  );
  assert.equal(payRes.status, 201);
  const paymentId = payRes.body.data.id;

  const verifyRes = await apiJson(
    `/dev/payments/${paymentId}/verify`,
    {
      method: 'POST',
      body: JSON.stringify({ decision: 'VERIFIED' }),
    },
    devToken
  );
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.body.data.status, 'VERIFIED');

  // 4. Suspend tenant -> login AND existing access token on operational routes are blocked with 403 SUBSCRIPTION_SUSPENDED
  const suspendRes = await apiJson(
    `/dev/installations/${installationId}/plan`,
    {
      method: 'PUT',
      body: JSON.stringify({ planCode: 'STANDARD', status: 'SUSPENDED', periodDays: 30 }),
    },
    devToken
  );
  assert.equal(suspendRes.status, 200);

  const blockedLogin = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: adminUsername, password: testPass }),
  });
  assert.equal(blockedLogin.status, 403);
  assert.equal(blockedLogin.body.error.code, 'SUBSCRIPTION_SUSPENDED');

  const blockedExistingToken = await apiJson('/nozzles', {}, clientToken);
  assert.equal(blockedExistingToken.status, 403);
  assert.equal(blockedExistingToken.body.error.code, 'SUBSCRIPTION_SUSPENDED');

  // Billing/subscription endpoints remain reachable so suspended tenants can view invoices
  const billingCheck = await apiJson('/station/subscription', {}, clientToken);
  assert.equal(billingCheck.status, 200);

  // 5. Enforce maxUsers plan limit when creating users
  const reactivateBasic = await apiJson(
    `/dev/installations/${installationId}/plan`,
    {
      method: 'PUT',
      body: JSON.stringify({ planCode: 'BASIC', status: 'ACTIVE', periodDays: 30 }),
    },
    devToken
  );
  assert.equal(reactivateBasic.status, 200);

  const subInfo = await apiJson('/station/subscription', {}, clientToken);
  const maxUsers = subInfo.body.data.maxUsers as number;
  for (let i = 1; i < maxUsers; i++) {
    const createOk = await apiJson(
      '/users',
      {
        method: 'POST',
        body: JSON.stringify({
          username: `sub_staff_${runTag}_${i}`,
          fullName: `Staff ${i}`,
          password: testPass,
          roleName: 'cashier',
        }),
      },
      clientToken
    );
    assert.equal(createOk.status, 201);
  }

  const overLimit = await apiJson(
    '/users',
    {
      method: 'POST',
      body: JSON.stringify({
        username: `sub_staff_${runTag}_over`,
        fullName: 'Over Limit',
        password: testPass,
        roleName: 'cashier',
      }),
    },
    clientToken
  );
  assert.equal(overLimit.status, 403);
  assert.equal(overLimit.body.error.code, 'USER_LIMIT_REACHED');
});
