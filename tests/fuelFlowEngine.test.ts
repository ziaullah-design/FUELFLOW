import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateExpectedShiftCash,
  calculateSaleAmount,
  calculateSoldLitres,
} from '../src/utils/calculations.ts';
import {
  addCreditPaymentInState,
  addExpenseInState,
  adjustTankStockInState,
  closeShiftInState,
  openShiftInState,
  recordDeliveryInState,
  recordNozzleReadingInState,
  type FuelFlowState,
} from '../src/utils/fuelFlowEngine.ts';

function createBaseState(): FuelFlowState {
  return {
    tanks: [
      {
        id: 'T1',
        name: 'Main Petrol Tank',
        fuelType: 'Petrol',
        capacity: 25000,
        currentStock: 10000,
        lowStockThreshold: 2000,
      },
      {
        id: 'T2',
        name: 'Main Diesel Tank',
        fuelType: 'Diesel',
        capacity: 30000,
        currentStock: 15000,
        lowStockThreshold: 3000,
      },
    ],
    nozzles: [
      {
        id: 'N1',
        name: 'Nozzle 1 - Petrol',
        fuelType: 'Petrol',
        tankId: 'T1',
        currentReading: 12000,
        pricePerLitre: 285.5,
        status: 'Active',
      },
      {
        id: 'N2',
        name: 'Nozzle 2 - Diesel',
        fuelType: 'Diesel',
        tankId: 'T2',
        currentReading: 8500,
        pricePerLitre: 295,
        status: 'Maintenance',
      },
    ],
    shifts: [
      {
        id: 'SH-1',
        shiftName: 'Morning',
        date: '2026-12-07',
        cashierName: 'Ali Raza',
        status: 'Open',
        openingCash: 25000,
        closingCash: 0,
        totalSales: 0,
        cashCollected: 0,
        cashCollections: 0,
        creditSales: 0,
        expenses: 0,
        shortageOrExcess: 0,
      },
    ],
    meterReadings: [],
    expenses: [],
    customers: [
      {
        id: 'C1',
        name: 'Lahore Logistics Fleet',
        company: 'Lahore Logistics (Pvt) Ltd',
        phone: '0300-1234567',
        vehicleNumber: 'LEA-4421',
        creditLimit: 500000,
        currentBalance: 100000,
      },
    ],
    creditTxs: [],
    suppliers: [
      {
        id: 'S1',
        name: 'PSO Depot',
        fuelType: 'Petrol',
        contactPerson: 'Kamran',
        phone: '0321-7654321',
        email: 'supply@pso.pk',
        currentPayable: 400000,
      },
    ],
    deliveries: [],
  };
}

test('core calculation helpers compute litres, PKR amounts, and expected shift cash', () => {
  const litres = calculateSoldLitres(12000, 12505, 5);
  assert.equal(litres, 500);
  assert.equal(calculateSaleAmount(litres, 285.5), 142750);

  const expected = calculateExpectedShiftCash({
    openingCash: 25000,
    totalSales: 200000,
    creditSales: 60000,
    cashCollections: 40000,
    expenses: 15000,
  });
  // 25,000 + (200,000 - 60,000) + 40,000 - 15,000 = 190,000
  assert.equal(expected, 190000);
});

test('cash sale, credit sale, credit collection, expense, and shift closing reconcile accurately', () => {
  let state = createBaseState();

  // 1. Cash sale: 500 L Petrol @ PKR 285.50 = PKR 142,750
  const cashRes = recordNozzleReadingInState(state, {
    shiftId: 'SH-1',
    date: '2026-12-07',
    nozzleId: 'N1',
    openingReading: 12000,
    closingReading: 12505,
    testLitres: 5,
    pricePerLitre: 285.5,
    paymentMode: 'Cash',
  });
  assert.equal(cashRes.ok, true);
  state = cashRes.state;
  assert.equal(state.nozzles[0].currentReading, 12505);
  assert.equal(state.tanks[0].currentStock, 9500);
  assert.equal(state.shifts[0].totalSales, 142750);
  assert.equal(state.shifts[0].creditSales, 0);

  // 2. Credit sale: 200 L Petrol @ PKR 285.50 = PKR 57,100
  const creditRes = recordNozzleReadingInState(state, {
    shiftId: 'SH-1',
    date: '2026-12-07',
    nozzleId: 'N1',
    openingReading: 12505,
    closingReading: 12705,
    testLitres: 0,
    pricePerLitre: 285.5,
    paymentMode: 'Credit',
    customerId: 'C1',
  });
  assert.equal(creditRes.ok, true);
  state = creditRes.state;
  assert.equal(state.tanks[0].currentStock, 9300);
  assert.equal(state.customers[0].currentBalance, 157100);
  assert.equal(state.creditTxs[0].type, 'Fuel Purchase');
  assert.equal(state.shifts[0].totalSales, 199850);
  assert.equal(state.shifts[0].creditSales, 57100);

  // 3. Credit collection: PKR 50,000
  const payRes = addCreditPaymentInState(state, 'C1', 50000, 'REC-101', 'Cash recovery');
  assert.equal(payRes.ok, true);
  state = payRes.state;
  assert.equal(state.customers[0].currentBalance, 107100);
  assert.equal(state.shifts[0].cashCollections, 50000);

  // 4. Expense: PKR 7,750
  const expRes = addExpenseInState(state, {
    date: '2026-12-07',
    category: 'Utilities',
    amount: 7750,
    paidTo: 'LESCO',
    notes: 'Station bill',
  });
  assert.equal(expRes.ok, true);
  state = expRes.state;
  assert.equal(state.shifts[0].expenses, 7750);

  // Expected cash = 25,000 + 142,750 + 50,000 - 7,750 = 210,000
  assert.equal(calculateExpectedShiftCash(state.shifts[0]), 210000);

  // 5. Close shift with exact cash PKR 210,000
  const closeRes = closeShiftInState(state, 'SH-1', 210000);
  assert.equal(closeRes.ok, true);
  assert.equal(closeRes.shortageOrExcess, 0);
  state = closeRes.state;
  assert.equal(state.shifts[0].status, 'Closed');

  // 6. Duplicate close must be rejected
  const dupClose = closeShiftInState(state, 'SH-1', 210000);
  assert.equal(dupClose.ok, false);
});

test('data integrity guards prevent negative stock, negative customer balance, invalid readings, and duplicate open shifts', () => {
  const state = createBaseState();

  // Duplicate open shift rejected
  const dupShift = openShiftInState(state, 'Evening', 30000, 'Bilal');
  assert.equal(dupShift.ok, false);

  // Maintenance nozzle rejected
  const maintSale = recordNozzleReadingInState(state, {
    shiftId: 'SH-1',
    date: '2026-12-07',
    nozzleId: 'N2',
    openingReading: 8500,
    closingReading: 8600,
    testLitres: 0,
    pricePerLitre: 295,
    paymentMode: 'Cash',
  });
  assert.equal(maintSale.ok, false);

  // Sale exceeding tank stock (10,000 L) rejected
  const overStockSale = recordNozzleReadingInState(state, {
    shiftId: 'SH-1',
    date: '2026-12-07',
    nozzleId: 'N1',
    openingReading: 12000,
    closingReading: 25000,
    testLitres: 0,
    pricePerLitre: 285.5,
    paymentMode: 'Cash',
  });
  assert.equal(overStockSale.ok, false);

  // Stock adjustment causing negative stock rejected
  const negAdj = adjustTankStockInState(state, 'T1', -12000, 'Invalid dip');
  assert.equal(negAdj.ok, false);

  // Credit payment exceeding balance (PKR 100,000) rejected
  const overPay = addCreditPaymentInState(state, 'C1', 150000, 'REC-999', 'Overpayment');
  assert.equal(overPay.ok, false);

  // Delivery updates both tank stock and supplier payable
  const delRes = recordDeliveryInState(state, {
    date: '2026-12-07',
    supplierId: 'S1',
    tankId: 'T1',
    fuelType: 'Petrol',
    litresOrdered: 5000,
    litresDelivered: 5000,
    purchasePricePerLitre: 270,
    totalAmount: 1350000,
    invoiceNumber: 'INV-555',
  });
  assert.equal(delRes.ok, true);
  assert.equal(delRes.state.tanks[0].currentStock, 15000);
  assert.equal(delRes.state.suppliers[0].currentPayable, 1750000);
});
