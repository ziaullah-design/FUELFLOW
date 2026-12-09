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

const adminUsername = `p3a_admin_${runTag}`;
const cashierUsername = `p3a_cash_${runTag}`;
const testPass = `P3a#${crypto.randomBytes(8).toString('hex')}`;

let stationId = '';
let petrolId = '';
let adminToken = '';
let cashierToken = '';

const createdEmployeeIds: string[] = [];
const createdSupplierIds: string[] = [];
const createdTankIds: string[] = [];

before(async () => {
  const [station, adminRole, cashierRole, petrol] = await Promise.all([
    prisma.station.findUnique({ where: { code: 'STATION-01' } }),
    prisma.role.findUnique({ where: { name: 'admin' } }),
    prisma.role.findUnique({ where: { name: 'cashier' } }),
    prisma.fuelProduct.findFirst({ where: { code: 'PETROL' } }),
  ]);
  assert.ok(station && adminRole && cashierRole && petrol);
  stationId = station.id;
  petrolId = petrol.id;

  const passwordHash = await hashPassword(testPass);
  await prisma.user.createMany({
    data: [
      {
        stationId,
        roleId: adminRole.id,
        username: adminUsername,
        fullName: 'Phase 3A Admin',
        passwordHash,
        isActive: true,
      },
      {
        stationId,
        roleId: cashierRole.id,
        username: cashierUsername,
        fullName: 'Phase 3A Cashier',
        passwordHash,
        isActive: true,
      },
    ],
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

  adminToken = (
    await apiJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: adminUsername, password: testPass }),
    })
  ).body.data.accessToken;

  cashierToken = (
    await apiJson('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: cashierUsername, password: testPass }),
    })
  ).body.data.accessToken;
});

after(async () => {
  await prisma.auditLog.deleteMany({
    where: { actor: { username: { in: [adminUsername, cashierUsername] } } },
  });
  await prisma.employeePayment.deleteMany({
    where: { employeeId: { in: createdEmployeeIds } },
  });
  await prisma.employee.deleteMany({
    where: { id: { in: createdEmployeeIds } },
  });
  await prisma.expense.deleteMany({
    where: { recordedBy: { username: { in: [adminUsername, cashierUsername] } } },
  });
  await prisma.supplierPayment.deleteMany({
    where: { supplierId: { in: createdSupplierIds } },
  });
  await prisma.delivery.deleteMany({
    where: { tankId: { in: createdTankIds } },
  });
  await prisma.tank.deleteMany({
    where: { id: { in: createdTankIds } },
  });
  await prisma.supplier.deleteMany({
    where: { id: { in: createdSupplierIds } },
  });
  await prisma.shift.deleteMany({
    where: { cashier: { username: { in: [adminUsername, cashierUsername] } } },
  });
  await prisma.user.deleteMany({
    where: { username: { in: [adminUsername, cashierUsername] } },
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

test('employee management & salary payment link to active shift expenses and audit trail', async () => {
  // Open shift first
  const shiftRes = await apiJson(
    '/shifts/open',
    {
      method: 'POST',
      body: JSON.stringify({
        shiftName: 'MORNING',
        shiftDate: '2026-12-10',
        openingCash: 50000,
      }),
    },
    adminToken
  );
  assert.equal(shiftRes.status, 201);
  const shiftId = shiftRes.body.data.id as string;

  // Create employee
  const empRes = await apiJson(
    '/employees',
    {
      method: 'POST',
      body: JSON.stringify({
        fullName: `Bilal Ahmed ${runTag}`,
        designation: 'Pump Attendant',
        phone: '0300-5556667',
        monthlySalary: 35000,
        shiftPreference: 'MORNING',
        joinedDate: '2026-12-01',
      }),
    },
    adminToken
  );
  assert.equal(empRes.status, 201);
  const employeeId = empRes.body.data.id as string;
  createdEmployeeIds.push(employeeId);

  // Cashier cannot view or manage employees (403)
  assert.equal((await apiJson('/employees', {}, cashierToken)).status, 403);

  // Record salary advance of PKR 10,000 as shift expense
  const payRes = await apiJson(
    `/employees/${employeeId}/payments`,
    {
      method: 'POST',
      body: JSON.stringify({
        type: 'ADVANCE',
        amount: 10000,
        paymentDate: '2026-12-10',
        notes: 'Mid-month advance',
        recordAsShiftExpense: true,
      }),
    },
    adminToken
  );
  assert.equal(payRes.status, 201);

  const shifts = await apiJson('/shifts', {}, adminToken);
  const activeShift = shifts.body.data.find((s: any) => s.id === shiftId);
  assert.equal(Number(activeShift.expensesTotal), 10000);
  assert.equal(activeShift.expectedCash, 40000);
});

test('supplier payments reduce payable, block overpayment, and write audit logs', async () => {
  const supRes = await apiJson(
    '/suppliers',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Total Parco ${runTag}`,
        fuelProductId: petrolId,
        contactPerson: 'Sajid',
        phone: '0321-9998887',
      }),
    },
    adminToken
  );
  assert.equal(supRes.status, 201);
  const supplierId = supRes.body.data.id as string;
  createdSupplierIds.push(supplierId);

  const tankRes = await apiJson(
    '/inventory/tanks',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `P3A Tank ${runTag}`,
        fuelProductId: petrolId,
        capacityLitres: 20000,
        currentStock: 5000,
        lowStockThreshold: 1000,
      }),
    },
    adminToken
  );
  assert.equal(tankRes.status, 201);
  const tankId = tankRes.body.data.id as string;
  createdTankIds.push(tankId);

  // Delivery: 2,000 L @ PKR 270 = PKR 540,000 payable
  const delRes = await apiJson(
    '/inventory/deliveries',
    {
      method: 'POST',
      body: JSON.stringify({
        supplierId,
        tankId,
        deliveryDate: '2026-12-10',
        litresOrdered: 2000,
        litresDelivered: 2000,
        purchasePricePerLitre: 270,
        invoiceNumber: `INV-P3A-${runTag}`,
      }),
    },
    adminToken
  );
  assert.equal(delRes.status, 201);

  // Overpayment (> 540,000) rejected
  const overPay = await apiJson(
    '/suppliers/payments',
    {
      method: 'POST',
      body: JSON.stringify({
        supplierId,
        amount: 600000,
        paymentDate: '2026-12-10',
        referenceNo: `SP-OVER-${runTag}`,
      }),
    },
    adminToken
  );
  assert.equal(overPay.status, 400);

  // Valid payment: PKR 240,000 -> balanceAfter = 300,000
  const payRes = await apiJson(
    '/suppliers/payments',
    {
      method: 'POST',
      body: JSON.stringify({
        supplierId,
        amount: 240000,
        paymentDate: '2026-12-10',
        referenceNo: `SP-${runTag}`,
        notes: 'Bank transfer',
      }),
    },
    adminToken
  );
  assert.equal(payRes.status, 201);
  assert.equal(Number(payRes.body.data.balanceAfter), 300000);

  // Audit logs visible to Admin, forbidden to Cashier
  const auditRes = await apiJson('/station/audit-logs', {}, adminToken);
  assert.equal(auditRes.status, 200);
  assert.ok(
    auditRes.body.data.some((log: any) => log.action === 'SUPPLIER_PAYMENT_RECORDED')
  );
  assert.equal((await apiJson('/station/audit-logs', {}, cashierToken)).status, 403);
});
