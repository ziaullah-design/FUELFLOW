import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Server } from 'node:http';
import 'dotenv/config';
import { createApp } from '../dist/app.js';
import { prisma } from '../dist/db/prisma.js';
import { hashPassword } from '../dist/utils/password.js';
import { runAutomatedBillingCycle, runWithBillingLock } from '../dist/services/billingAutomation.service.js';

let server: Server;
let baseUrl = '';
const runTag = crypto.randomBytes(4).toString('hex');

const devUsername = `bill_dev_${runTag}`;
const admin1Username = `bill_adm1_${runTag}`;
const cashier1Username = `bill_cash1_${runTag}`;
const admin2Username = `bill_adm2_${runTag}`;
const testPass = `Bill#${crypto.randomBytes(8).toString('hex')}`;

let devToken = '';
let admin1Token = '';
let cashier1Token = '';
let admin2Token = '';

let client1Id = '';
let station1Id = '';
let inst1Id = '';
let client2Id = '';
let station2Id = '';
let inst2Id = '';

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
  const cashierRole = await prisma.role.findUnique({ where: { name: 'cashier' } });
  assert.ok(adminRole && cashierRole);

  const passwordHash = await hashPassword(testPass);

  await prisma.developerAccount.create({
    data: {
      username: devUsername,
      fullName: 'Billing Test Developer',
      email: `${devUsername}@fuelflow.local`,
      passwordHash,
      isActive: true,
    },
  });

  // Client 1 + Station 1
  const c1 = await prisma.clientOrganization.create({
    data: {
      name: `Alpha Petroleum ${runTag}`,
      contactName: 'Ahmed Khan',
      contactPhone: '0300-1111111',
      contactEmail: `alpha_${runTag}@example.test`,
      city: 'Lahore',
    },
  });
  client1Id = c1.id;

  const s1 = await prisma.station.create({
    data: { code: `B1-${runTag}`, name: `Alpha Station ${runTag}`, currency: 'PKR', isActive: true },
  });
  station1Id = s1.id;

  await prisma.user.createMany({
    data: [
      {
        stationId: station1Id,
        roleId: adminRole.id,
        username: admin1Username,
        fullName: 'Alpha Admin',
        passwordHash,
        isActive: true,
      },
      {
        stationId: station1Id,
        roleId: cashierRole.id,
        username: cashier1Username,
        fullName: 'Alpha Cashier',
        passwordHash,
        isActive: true,
      },
    ],
  });

  const i1 = await prisma.stationInstallation.create({
    data: {
      clientId: client1Id,
      stationId: station1Id,
      installationCode: `INST-B1-${runTag}`,
      name: s1.name,
      currentVersion: '1.0.0',
      subscriptionStatus: 'ACTIVE',
      isActive: true,
    },
  });
  inst1Id = i1.id;

  // Client 2 + Station 2 (for tenant isolation & permanent delete test)
  const c2 = await prisma.clientOrganization.create({
    data: {
      name: `Beta Fuel ${runTag}`,
      contactName: 'Bilal Raza',
      contactPhone: '0300-2222222',
      contactEmail: `beta_${runTag}@example.test`,
      city: 'Karachi',
    },
  });
  client2Id = c2.id;

  const s2 = await prisma.station.create({
    data: { code: `B2-${runTag}`, name: `Beta Station ${runTag}`, currency: 'PKR', isActive: true },
  });
  station2Id = s2.id;

  await prisma.user.create({
    data: {
      stationId: station2Id,
      roleId: adminRole.id,
      username: admin2Username,
      fullName: 'Beta Admin',
      passwordHash,
      isActive: true,
    },
  });

  const i2 = await prisma.stationInstallation.create({
    data: {
      clientId: client2Id,
      stationId: station2Id,
      installationCode: `INST-B2-${runTag}`,
      name: s2.name,
      currentVersion: '1.0.0',
      subscriptionStatus: 'ACTIVE',
      isActive: true,
    },
  });
  inst2Id = i2.id;

  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      assert.ok(addr && typeof addr !== 'string');
      baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
      resolve();
    });
  });

  const devLogin = await apiJson('/dev/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: devUsername, password: testPass }),
  });
  assert.equal(devLogin.status, 200);
  devToken = devLogin.body.data.accessToken;

  const adm1Login = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: admin1Username, password: testPass }),
  });
  assert.equal(adm1Login.status, 200);
  admin1Token = adm1Login.body.data.accessToken;

  const cash1Login = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: cashier1Username, password: testPass }),
  });
  assert.equal(cash1Login.status, 200);
  cashier1Token = cash1Login.body.data.accessToken;

  const adm2Login = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: admin2Username, password: testPass }),
  });
  assert.equal(adm2Login.status, 200);
  admin2Token = adm2Login.body.data.accessToken;
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await prisma.subscriptionPayment.deleteMany({
    where: { invoice: { installationId: { in: [inst1Id, inst2Id] } } },
  });
  await prisma.subscriptionInvoice.deleteMany({
    where: {
      OR: [
        { installationId: { in: [inst1Id, inst2Id] } },
        { archivedClientName: { in: [`Beta Fuel ${runTag}`] } },
      ],
    },
  });
  await prisma.tenantNotification.deleteMany({ where: { stationId: { in: [station1Id, station2Id] } } });
  await prisma.tenantSubscription.deleteMany({ where: { installationId: { in: [inst1Id, inst2Id] } } });
  await prisma.stationInstallation.deleteMany({ where: { id: { in: [inst1Id, inst2Id] } } });
  await prisma.auditLog.deleteMany({ where: { stationId: { in: [station1Id, station2Id] } } });
  await prisma.refreshToken.deleteMany({ where: { user: { stationId: { in: [station1Id, station2Id] } } } });
  await prisma.user.deleteMany({ where: { stationId: { in: [station1Id, station2Id] } } });
  await prisma.station.deleteMany({ where: { id: { in: [station1Id, station2Id] } } });
  await prisma.clientOrganization.deleteMany({ where: { id: { in: [client1Id, client2Id] } } });
  await prisma.developerAuditLog.deleteMany({ where: { developer: { username: devUsername } } });
  await prisma.developerAccount.deleteMany({ where: { username: devUsername } });
  await prisma.$disconnect();
});

test('1. Developer dashboard returns simplified SaaS metrics and recent activity', async () => {
  const res = await apiJson('/dev/dashboard', {}, devToken);
  assert.equal(res.status, 200);
  assert.equal(typeof res.body.data.totalClients, 'number');
  assert.equal(typeof res.body.data.activeClients, 'number');
  assert.equal(typeof res.body.data.deactivatedClients, 'number');
  assert.equal(typeof res.body.data.mrrPkr, 'number');
  assert.equal(typeof res.body.data.pendingInvoices, 'number');
  assert.equal(typeof res.body.data.overdueInvoices, 'number');
  assert.ok(Array.isArray(res.body.data.recentActivity));
});

test('2. Client management: view, edit, deactivate (blocks access), and reactivate', async () => {
  const detail = await apiJson(`/dev/clients/${client1Id}`, {}, devToken);
  assert.equal(detail.status, 200);
  assert.equal(detail.body.data.name, `Alpha Petroleum ${runTag}`);

  const updated = await apiJson(
    `/dev/clients/${client1Id}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ contactPhone: '0300-9998887', city: 'Islamabad' }),
    },
    devToken
  );
  assert.equal(updated.status, 200);
  assert.equal(updated.body.data.city, 'Islamabad');

  const deact = await apiJson(
    `/dev/clients/${client1Id}/deactivate`,
    { method: 'POST', body: JSON.stringify({ reason: 'Test deactivation' }) },
    devToken
  );
  assert.equal(deact.status, 200);

  // Deactivated client cannot access operational endpoints
  const blockedTanks = await apiJson('/inventory/tanks', {}, admin1Token);
  assert.ok(blockedTanks.status === 401 || blockedTanks.status === 403);

  const react = await apiJson(
    `/dev/clients/${client1Id}/reactivate`,
    { method: 'POST', body: JSON.stringify({}) },
    devToken
  );
  assert.equal(react.status, 200);

  const restoredTanks = await apiJson('/inventory/tanks', {}, admin1Token);
  assert.equal(restoredTanks.status, 200);
});

test('3. Billing config, manual invoice, duplicate prevention, PDF download & tenant isolation', async () => {
  // Assign STANDARD plan with custom price 12500
  const assignRes = await apiJson(
    `/dev/installations/${inst1Id}/plan`,
    {
      method: 'PUT',
      body: JSON.stringify({
        planCode: 'STANDARD',
        status: 'ACTIVE',
        customMonthlyPricePkr: 12500,
        billingCycle: 'MONTHLY',
      }),
    },
    devToken
  );
  assert.equal(assignRes.status, 200);

  // Generate invoice for 2026-11
  const invRes = await apiJson(
    '/dev/invoices',
    {
      method: 'POST',
      body: JSON.stringify({ installationId: inst1Id, billingMonth: '2026-11', dueDays: 7 }),
    },
    devToken
  );
  assert.equal(invRes.status, 201);
  assert.equal(Number(invRes.body.data.amountPkr), 12500);
  const invId = invRes.body.data.id as string;

  // Duplicate invoice for same installation & month is blocked
  const dupRes = await apiJson(
    '/dev/invoices',
    {
      method: 'POST',
      body: JSON.stringify({ installationId: inst1Id, billingMonth: '2026-11' }),
    },
    devToken
  );
  assert.equal(dupRes.status, 409);

  // Client 1 admin can view /station/billing and download PDF
  const billingRes = await apiJson('/station/billing', {}, admin1Token);
  assert.equal(billingRes.status, 200);
  assert.equal(billingRes.body.data.subscription.monthlyPricePkr, 12500);
  assert.ok(billingRes.body.data.invoices.some((i: any) => i.id === invId));
  assert.ok(Array.isArray(billingRes.body.data.paymentHistory));

  // Cashier without settings:view is forbidden
  const cashierRes = await apiJson('/station/billing', {}, cashier1Token);
  assert.equal(cashierRes.status, 403);

  // PDF download works for Client 1 admin
  const pdf1 = await fetch(`${baseUrl}/station/invoices/${invId}/pdf`, {
    headers: { Authorization: `Bearer ${admin1Token}` },
  });
  assert.equal(pdf1.status, 200);
  const buf = Buffer.from(await pdf1.arrayBuffer());
  assert.equal(buf.subarray(0, 4).toString('utf8'), '%PDF');

  // Tenant isolation: Client 2 admin CANNOT download Client 1's PDF
  const pdfCross = await fetch(`${baseUrl}/station/invoices/${invId}/pdf`, {
    headers: { Authorization: `Bearer ${admin2Token}` },
  });
  assert.equal(pdfCross.status, 404);

  // Edit invoice (credit adjustment + mark PAID)
  const editRes = await apiJson(
    `/dev/invoices/${invId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'PAID',
        creditAdjustmentPkr: 500,
        paymentMethod: 'BANK_TRANSFER',
        paymentReference: 'TX-998877',
      }),
    },
    devToken
  );
  assert.equal(editRes.status, 200);
  assert.equal(editRes.body.data.status, 'PAID');
});

test('4. Automated billing cycle: generates invoice once, marks overdue, handles email failure & lock', async () => {
  // Set inst1 nextBillingDate to yesterday so it's due
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const dueMonth = yesterday.toISOString().slice(0, 7);

  // Ensure no pre-existing invoice for dueMonth on inst1
  await prisma.subscriptionInvoice.deleteMany({
    where: { installationId: inst1Id, billingMonth: dueMonth },
  });

  await prisma.tenantSubscription.update({
    where: { installationId: inst1Id },
    data: {
      status: 'ACTIVE',
      nextBillingDate: yesterday,
      dueDays: 7,
    },
  });

  let sentCount = 0;
  const firstRun = await runAutomatedBillingCycle({
    now: new Date(),
    sendEmailFn: async () => {
      sentCount += 1;
      return { sent: true, messageId: `mock-${sentCount}` };
    },
  });
  assert.ok(firstRun.generatedCount >= 1);
  assert.ok(firstRun.emailsSentCount >= 1);

  // Second run immediately after must NOT duplicate invoice
  const secondRun = await runAutomatedBillingCycle({
    now: new Date(),
    sendEmailFn: async () => ({ sent: true, messageId: 'mock-repeat' }),
  });
  assert.equal(secondRun.generatedCount, 0);

  // Create a past-due UNPAID invoice and verify auto-OVERDUE + email failure handling
  const pastDueInv = await prisma.subscriptionInvoice.create({
    data: {
      installationId: inst1Id,
      planId: (await prisma.subscriptionPlan.findFirstOrThrow()).id,
      invoiceNo: `INV-OD-${runTag}`,
      billingMonth: '2025-01',
      amountPkr: 10000,
      dueDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      status: 'UNPAID',
    },
  });

  const thirdRun = await runAutomatedBillingCycle({
    now: new Date(),
    sendEmailFn: async () => ({ sent: false, error: 'Simulated SMTP failure' }),
  });
  assert.ok(thirdRun.overdueMarkedCount >= 1);

  const refreshedOd = await prisma.subscriptionInvoice.findUnique({ where: { id: pastDueInv.id } });
  assert.equal(refreshedOd?.status, 'OVERDUE');

  // Verify advisory lock prevents concurrent overlapping execution
  const lock1 = await runWithBillingLock(async () => {
    const nested = await runWithBillingLock(async () => 'should-not-run');
    assert.equal(nested.acquired, false);
    return 'outer-ran';
  });
  assert.equal(lock1.acquired, true);
  assert.equal(lock1.result, 'outer-ran');
});

test('5. Permanent client deletion requires exact station/client name and preserves financial invoices', async () => {
  // Create an invoice for Client 2 first
  const assign2 = await apiJson(
    `/dev/installations/${inst2Id}/plan`,
    {
      method: 'PUT',
      body: JSON.stringify({ planCode: 'BASIC', status: 'ACTIVE' }),
    },
    devToken
  );
  assert.equal(assign2.status, 200);

  const inv2 = await apiJson(
    '/dev/invoices',
    {
      method: 'POST',
      body: JSON.stringify({ installationId: inst2Id, billingMonth: '2026-10' }),
    },
    devToken
  );
  assert.equal(inv2.status, 201);
  const inv2Id = inv2.body.data.id as string;

  // Wrong confirmation name must be rejected
  const badDel = await apiJson(
    `/dev/clients/${client2Id}`,
    {
      method: 'DELETE',
      body: JSON.stringify({ confirmStationName: 'Wrong Name', confirmDelete: true }),
    },
    devToken
  );
  assert.equal(badDel.status, 400);

  // Exact name + explicit confirm succeeds
  const okDel = await apiJson(
    `/dev/clients/${client2Id}`,
    {
      method: 'DELETE',
      body: JSON.stringify({ confirmStationName: `Beta Station ${runTag}`, confirmDelete: true }),
    },
    devToken
  );
  assert.equal(okDel.status, 200);
  assert.equal(okDel.body.data.financialRecordsPreserved, true);

  // Financial invoice is preserved with archivedClientName
  const preserved = await prisma.subscriptionInvoice.findUnique({ where: { id: inv2Id } });
  assert.ok(preserved);
  assert.equal(preserved.installationId, null);
  assert.equal(preserved.archivedClientName, `Beta Fuel ${runTag}`);
});
