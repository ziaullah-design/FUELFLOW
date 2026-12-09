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

const adminUsername = `ops_admin_${runTag}`;
const cashierUsername = `ops_cash_${runTag}`;
const otherAdminUsername = `ops_other_${runTag}`;
const testPass = `Ops#${crypto.randomBytes(8).toString('hex')}`;

let stationId = '';
let otherStationId = '';
let petrolId = '';
let adminToken = '';
let cashierToken = '';

const createdTankIds: string[] = [];
const createdSupplierIds: string[] = [];
const createdCustomerIds: string[] = [];

before(async () => {
  const [station, adminRole, cashierRole, petrol] = await Promise.all([
    prisma.station.findUnique({ where: { code: 'STATION-01' } }),
    prisma.role.findUnique({ where: { name: 'admin' } }),
    prisma.role.findUnique({ where: { name: 'cashier' } }),
    prisma.fuelProduct.findFirst({ where: { code: 'PETROL' } }),
  ]);

  assert.ok(station && adminRole && cashierRole && petrol, 'Seeded data must exist');
  stationId = station.id;
  petrolId = petrol.id;

  const passwordHash = await hashPassword(testPass);

  await prisma.user.createMany({
    data: [
      {
        stationId,
        roleId: adminRole.id,
        username: adminUsername,
        fullName: 'Ops Admin',
        passwordHash,
        isActive: true,
      },
      {
        stationId,
        roleId: cashierRole.id,
        username: cashierUsername,
        fullName: 'Ops Cashier',
        passwordHash,
        isActive: true,
      },
    ],
  });

  const otherStation = await prisma.station.create({
    data: {
      code: `ST-TEST-${runTag}`,
      name: 'Other Isolated Station',
      currency: 'PKR',
      isActive: true,
    },
  });
  otherStationId = otherStation.id;

  await prisma.user.create({
    data: {
      stationId: otherStationId,
      roleId: adminRole.id,
      username: otherAdminUsername,
      fullName: 'Other Station Admin',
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

  const adminLogin = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: adminUsername, password: testPass }),
  });
  adminToken = adminLogin.body.data.accessToken;

  const cashierLogin = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: cashierUsername, password: testPass }),
  });
  cashierToken = cashierLogin.body.data.accessToken;
});

after(async () => {
  await prisma.auditLog.deleteMany({
    where: {
      OR: [
        { stationId: otherStationId },
        {
          actor: {
            username: { in: [adminUsername, cashierUsername, otherAdminUsername] },
          },
        },
      ],
    },
  });
  await prisma.creditTransaction.deleteMany({
    where: { customerId: { in: createdCustomerIds } },
  });
  await prisma.sale.deleteMany({
    where: {
      meterReading: {
        recordedBy: { username: { in: [adminUsername, cashierUsername, otherAdminUsername] } },
      },
    },
  });
  await prisma.meterReading.deleteMany({
    where: {
      recordedBy: { username: { in: [adminUsername, cashierUsername, otherAdminUsername] } },
    },
  });
  await prisma.expense.deleteMany({
    where: {
      recordedBy: { username: { in: [adminUsername, cashierUsername, otherAdminUsername] } },
    },
  });
  await prisma.stockAdjustment.deleteMany({
    where: { tankId: { in: createdTankIds } },
  });
  await prisma.delivery.deleteMany({
    where: { tankId: { in: createdTankIds } },
  });
  await prisma.nozzle.deleteMany({
    where: { tankId: { in: createdTankIds } },
  });
  await prisma.tank.deleteMany({
    where: { id: { in: createdTankIds } },
  });
  await prisma.shift.deleteMany({
    where: {
      cashier: { username: { in: [adminUsername, cashierUsername, otherAdminUsername] } },
    },
  });
  await prisma.customer.deleteMany({
    where: { id: { in: createdCustomerIds } },
  });
  await prisma.supplier.deleteMany({
    where: { id: { in: createdSupplierIds } },
  });
  await prisma.user.deleteMany({
    where: {
      username: { in: [adminUsername, cashierUsername, otherAdminUsername] },
    },
  });
  if (otherStationId) {
    await prisma.station.delete({ where: { id: otherStationId } });
  }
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
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {
    // non-JSON (e.g. CSV)
  }
  return { status: res.status, body, headers: res.headers };
}

test('full operational lifecycle: nozzle, inventory, shift, cash/credit sales, collections, expenses, and reports', async () => {
  // 1. Create Supplier
  const supRes = await apiJson(
    '/suppliers',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `PSO Test ${runTag}`,
        fuelProductId: petrolId,
        contactPerson: 'Tariq',
        phone: '0300-1112223',
      }),
    },
    adminToken
  );
  assert.equal(supRes.status, 201);
  const supplierId = supRes.body.data.id as string;
  createdSupplierIds.push(supplierId);

  // 2. Create Tank (10,000 L initial, 25,000 L capacity)
  const tankRes = await apiJson(
    '/inventory/tanks',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Test Petrol Tank ${runTag}`,
        fuelProductId: petrolId,
        capacityLitres: 25000,
        currentStock: 10000,
        lowStockThreshold: 2000,
      }),
    },
    adminToken
  );
  assert.equal(tankRes.status, 201);
  const tankId = tankRes.body.data.id as string;
  createdTankIds.push(tankId);

  // 3. Create Nozzle & update price to PKR 290
  const nozzleRes = await apiJson(
    '/nozzles',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Nozzle T1 ${runTag}`,
        tankId,
        currentReading: 1000,
        pricePerLitre: 285.5,
      }),
    },
    adminToken
  );
  assert.equal(nozzleRes.status, 201);
  const nozzleId = nozzleRes.body.data.id as string;

  const priceRes = await apiJson(
    `/nozzles/${nozzleId}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ pricePerLitre: 290 }),
    },
    adminToken
  );
  assert.equal(priceRes.status, 200);
  assert.equal(Number(priceRes.body.data.pricePerLitre), 290);

  // 4. Create Credit Customer
  const custRes = await apiJson(
    '/credit/customers',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Fleet ${runTag}`,
        company: 'Pak Express',
        phone: '0321-0001112',
        vehicleNumber: 'LHR-9090',
        creditLimit: 500000,
      }),
    },
    adminToken
  );
  assert.equal(custRes.status, 201);
  const customerId = custRes.body.data.id as string;
  createdCustomerIds.push(customerId);

  // 5. Open Shift (PKR 25,000) as Cashier
  const openRes = await apiJson(
    '/shifts/open',
    {
      method: 'POST',
      body: JSON.stringify({
        shiftName: 'MORNING',
        shiftDate: '2026-12-08',
        openingCash: 25000,
      }),
    },
    cashierToken
  );
  assert.equal(openRes.status, 201);
  const shiftId = openRes.body.data.id as string;

  // Duplicate open shift must fail (409)
  const dupOpenRes = await apiJson(
    '/shifts/open',
    {
      method: 'POST',
      body: JSON.stringify({
        shiftName: 'EVENING',
        shiftDate: '2026-12-08',
        openingCash: 10000,
      }),
    },
    cashierToken
  );
  assert.equal(dupOpenRes.status, 409);

  // 6. Cash Sale: 1000 -> 1505 (5 test litres) => 500 L * 290 = PKR 145,000
  const cashSaleRes = await apiJson(
    '/sales',
    {
      method: 'POST',
      body: JSON.stringify({
        shiftId,
        nozzleId,
        readingDate: '2026-12-08',
        openingReading: 1000,
        closingReading: 1505,
        testLitres: 5,
        paymentMode: 'CASH',
      }),
    },
    cashierToken
  );
  assert.equal(cashSaleRes.status, 201);
  assert.equal(Number(cashSaleRes.body.data.sale.totalAmount), 145000);

  // 7. Credit Sale: 1505 -> 1705 => 200 L * 290 = PKR 58,000 (must NOT be cash)
  const creditSaleRes = await apiJson(
    '/sales',
    {
      method: 'POST',
      body: JSON.stringify({
        shiftId,
        nozzleId,
        readingDate: '2026-12-08',
        openingReading: 1505,
        closingReading: 1705,
        testLitres: 0,
        paymentMode: 'CREDIT',
        customerId,
      }),
    },
    cashierToken
  );
  assert.equal(creditSaleRes.status, 201);

  // 8. Credit Collection: PKR 30,000
  const colRes = await apiJson(
    '/credit/collections',
    {
      method: 'POST',
      body: JSON.stringify({
        customerId,
        amount: 30000,
        txDate: '2026-12-08',
        referenceNo: `REC-${runTag}`,
        notes: 'Partial recovery',
      }),
    },
    cashierToken
  );
  assert.equal(colRes.status, 201);
  assert.equal(Number(colRes.body.data.balanceAfter), 28000);

  // Overpayment (> 28,000) rejected
  const overPayRes = await apiJson(
    '/credit/collections',
    {
      method: 'POST',
      body: JSON.stringify({
        customerId,
        amount: 50000,
        txDate: '2026-12-08',
        referenceNo: `REC-OVER-${runTag}`,
      }),
    },
    cashierToken
  );
  assert.equal(overPayRes.status, 400);

  // 9. Expense: PKR 5,000
  const expRes = await apiJson(
    '/expenses',
    {
      method: 'POST',
      body: JSON.stringify({
        expenseDate: '2026-12-08',
        category: 'UTILITIES',
        amount: 5000,
        paidTo: 'LESCO',
      }),
    },
    cashierToken
  );
  assert.equal(expRes.status, 201);

  // 10. Delivery (+5,000 L) + Stock Adjustment (-50 L)
  const delRes = await apiJson(
    '/inventory/deliveries',
    {
      method: 'POST',
      body: JSON.stringify({
        supplierId,
        tankId,
        deliveryDate: '2026-12-08',
        litresOrdered: 5000,
        litresDelivered: 5000,
        purchasePricePerLitre: 270,
        invoiceNumber: `INV-${runTag}`,
      }),
    },
    adminToken
  );
  assert.equal(delRes.status, 201);

  const adjRes = await apiJson(
    `/inventory/tanks/${tankId}/adjust`,
    {
      method: 'POST',
      body: JSON.stringify({
        deltaLitres: -50,
        reason: 'Dip evaporation check',
      }),
    },
    adminToken
  );
  assert.equal(adjRes.status, 201);
  // Stock = 10000 - 500 - 200 + 5000 - 50 = 14250
  assert.equal(Number(adjRes.body.data.newStock), 14250);

  // 11. Close Shift: expected = 25000 + 145000 + 30000 - 5000 = 195000
  const closeRes = await apiJson(
    `/shifts/${shiftId}/close`,
    {
      method: 'POST',
      body: JSON.stringify({ closingCash: 195000 }),
    },
    cashierToken
  );
  assert.equal(closeRes.status, 200);
  assert.equal(closeRes.body.data.expectedCash, 195000);
  assert.equal(Number(closeRes.body.data.shortageOrExcess), 0);

  // Duplicate shift close must fail (409)
  const dupCloseRes = await apiJson(
    `/shifts/${shiftId}/close`,
    {
      method: 'POST',
      body: JSON.stringify({ closingCash: 195000 }),
    },
    cashierToken
  );
  assert.equal(dupCloseRes.status, 409);

  // 12. Reports & CSV Export
  const summaryRes = await apiJson('/reports/summary', {}, adminToken);
  assert.equal(summaryRes.status, 200);
  assert.equal(summaryRes.body.data.currency, 'PKR');

  const csvRes = await apiJson('/reports/export/sales.csv', {}, adminToken);
  assert.equal(csvRes.status, 200);
  assert.ok(String(csvRes.body).includes('"Sale ID","Date","Shift ID"'));
});

test('concurrency, validation, RBAC, and cross-station isolation', async () => {
  // Create a small tank (100 L) and nozzle
  const tankRes = await apiJson(
    '/inventory/tanks',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Conc Tank ${runTag}`,
        fuelProductId: petrolId,
        capacityLitres: 1000,
        currentStock: 100,
        lowStockThreshold: 50,
      }),
    },
    adminToken
  );
  assert.equal(tankRes.status, 201);
  const tankId = tankRes.body.data.id as string;
  createdTankIds.push(tankId);

  const nozzleRes = await apiJson(
    '/nozzles',
    {
      method: 'POST',
      body: JSON.stringify({
        name: `Conc Nozzle ${runTag}`,
        tankId,
        currentReading: 500,
        pricePerLitre: 285,
      }),
    },
    adminToken
  );
  assert.equal(nozzleRes.status, 201);
  const nozzleId = nozzleRes.body.data.id as string;

  const shiftRes = await apiJson(
    '/shifts/open',
    {
      method: 'POST',
      body: JSON.stringify({
        shiftName: 'EVENING',
        shiftDate: '2026-12-08',
        openingCash: 10000,
      }),
    },
    cashierToken
  );
  assert.equal(shiftRes.status, 201);
  const shiftId = shiftRes.body.data.id as string;

  // Invalid meter reading (closing < opening)
  const badMeter = await apiJson(
    '/sales',
    {
      method: 'POST',
      body: JSON.stringify({
        shiftId,
        nozzleId,
        readingDate: '2026-12-08',
        openingReading: 500,
        closingReading: 450,
        testLitres: 0,
        paymentMode: 'CASH',
      }),
    },
    cashierToken
  );
  assert.equal(badMeter.status, 400);

  // Concurrent sales: 2 simultaneous 80 L requests against 100 L stock -> 1 succeeds, 1 fails
  const [saleA, saleB] = await Promise.all([
    apiJson(
      '/sales',
      {
        method: 'POST',
        body: JSON.stringify({
          shiftId,
          nozzleId,
          readingDate: '2026-12-08',
          openingReading: 500,
          closingReading: 580,
          testLitres: 0,
          paymentMode: 'CASH',
        }),
      },
      cashierToken
    ),
    apiJson(
      '/sales',
      {
        method: 'POST',
        body: JSON.stringify({
          shiftId,
          nozzleId,
          readingDate: '2026-12-08',
          openingReading: 500,
          closingReading: 580,
          testLitres: 0,
          paymentMode: 'CASH',
        }),
      },
      cashierToken
    ),
  ]);

  const statuses = [saleA.status, saleB.status].sort();
  assert.deepEqual(statuses, [201, 400]);

  const tankRow = await prisma.tank.findUnique({ where: { id: tankId } });
  assert.equal(Number(tankRow!.currentStock), 20);

  // RBAC: Cashier forbidden from pricing, deliveries, suppliers, and reports
  assert.equal(
    (
      await apiJson(
        `/nozzles/${nozzleId}`,
        { method: 'PATCH', body: JSON.stringify({ pricePerLitre: 999 }) },
        cashierToken
      )
    ).status,
    403
  );
  assert.equal(
    (
      await apiJson(
        '/suppliers',
        {
          method: 'POST',
          body: JSON.stringify({ name: 'X', contactPerson: 'Y', phone: '123456' }),
        },
        cashierToken
      )
    ).status,
    403
  );
  assert.equal((await apiJson('/reports/summary', {}, cashierToken)).status, 403);

  // Cross-station isolation: otherStation admin cannot adjust STATION-01 tank or close its shift
  const otherLogin = await apiJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username: otherAdminUsername, password: testPass }),
  });
  const otherToken = otherLogin.body.data.accessToken as string;

  const crossAdj = await apiJson(
    `/inventory/tanks/${tankId}/adjust`,
    {
      method: 'POST',
      body: JSON.stringify({ deltaLitres: -10, reason: 'Cross station attempt' }),
    },
    otherToken
  );
  assert.equal(crossAdj.status, 404);

  const crossClose = await apiJson(
    `/shifts/${shiftId}/close`,
    { method: 'POST', body: JSON.stringify({ closingCash: 10000 }) },
    otherToken
  );
  assert.equal(crossClose.status, 404);
});
