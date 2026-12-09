import type {
  CreditTransaction,
  Customer,
  Expense,
  FuelDelivery,
  MeterReadingRecord,
  Nozzle,
  Shift,
  Supplier,
  Tank,
} from '../types';
import {
  calculateExpectedShiftCash,
  calculateSaleAmount,
  calculateSoldLitres,
} from './calculations.ts';

export interface FuelFlowState {
  tanks: Tank[];
  nozzles: Nozzle[];
  shifts: Shift[];
  meterReadings: MeterReadingRecord[];
  expenses: Expense[];
  customers: Customer[];
  creditTxs: CreditTransaction[];
  suppliers: Supplier[];
  deliveries: FuelDelivery[];
}

export interface EngineResult {
  ok: boolean;
  error?: string;
  state: FuelFlowState;
  shortageOrExcess?: number;
  auditAction?: string;
  auditEntity?: string;
  auditDetails?: string;
}

let seq = 0;
function nextId(prefix: string): string {
  seq += 1;
  return `${prefix}-${Date.now()}-${seq}`;
}

export function openShiftInState(
  state: FuelFlowState,
  shiftName: Shift['shiftName'],
  openingCash: number,
  cashierName: string
): EngineResult {
  if (openingCash < 0 || Number.isNaN(openingCash)) {
    return { ok: false, error: 'Opening cash cannot be negative.', state };
  }
  if (state.shifts.some((s) => s.status === 'Open')) {
    return {
      ok: false,
      error: 'An open shift already exists. Close the active shift before opening a new one.',
      state,
    };
  }

  const newShift: Shift = {
    id: nextId('SH'),
    shiftName,
    date: new Date().toISOString().split('T')[0],
    cashierName,
    status: 'Open',
    openingCash,
    closingCash: 0,
    totalSales: 0,
    cashCollected: 0,
    cashCollections: 0,
    creditSales: 0,
    expenses: 0,
    shortageOrExcess: 0,
  };

  return {
    ok: true,
    state: { ...state, shifts: [newShift, ...state.shifts] },
    auditAction: 'OPEN_SHIFT',
    auditEntity: newShift.id,
    auditDetails: `${shiftName} shift opened with PKR ${openingCash.toLocaleString()}`,
  };
}

export function closeShiftInState(
  state: FuelFlowState,
  shiftId: string,
  closingCash: number
): EngineResult {
  if (closingCash < 0 || Number.isNaN(closingCash)) {
    return { ok: false, error: 'Closing cash cannot be negative.', state };
  }
  const target = state.shifts.find((s) => s.id === shiftId);
  if (!target) {
    return { ok: false, error: 'Shift not found.', state };
  }
  if (target.status !== 'Open') {
    return { ok: false, error: 'Shift is already closed.', state };
  }

  const expectedCash = calculateExpectedShiftCash(target);
  const shortageOrExcess = closingCash - expectedCash;

  const shifts = state.shifts.map((s) =>
    s.id === shiftId
      ? {
          ...s,
          status: 'Closed' as const,
          closingCash,
          cashCollected: closingCash,
          shortageOrExcess,
        }
      : s
  );

  return {
    ok: true,
    shortageOrExcess,
    state: { ...state, shifts },
    auditAction: 'CLOSE_SHIFT',
    auditEntity: shiftId,
    auditDetails: `Closed with PKR ${closingCash.toLocaleString()} (expected: PKR ${expectedCash.toLocaleString()}, diff: PKR ${shortageOrExcess.toLocaleString()})`,
  };
}

export function recordNozzleReadingInState(
  state: FuelFlowState,
  reading: Omit<MeterReadingRecord, 'id' | 'soldLitres' | 'totalAmount'>
): EngineResult {
  const shift = state.shifts.find((s) => s.id === reading.shiftId);
  if (!shift || shift.status !== 'Open') {
    return { ok: false, error: 'An open shift is required to record meter readings.', state };
  }

  const nozzle = state.nozzles.find((n) => n.id === reading.nozzleId);
  if (!nozzle) {
    return { ok: false, error: 'Selected nozzle not found.', state };
  }
  if (nozzle.status !== 'Active') {
    return { ok: false, error: `${nozzle.name} is currently under Maintenance.`, state };
  }
  if (reading.closingReading < reading.openingReading) {
    return { ok: false, error: 'Closing reading cannot be less than opening reading.', state };
  }
  if (reading.testLitres < 0) {
    return { ok: false, error: 'Testing litres cannot be negative.', state };
  }
  if (reading.testLitres > reading.closingReading - reading.openingReading) {
    return { ok: false, error: 'Testing litres cannot exceed total meter difference.', state };
  }

  const soldLitres = calculateSoldLitres(
    reading.openingReading,
    reading.closingReading,
    reading.testLitres
  );

  const tank = state.tanks.find((t) => t.id === nozzle.tankId);
  if (!tank) {
    return { ok: false, error: 'Linked fuel tank not found.', state };
  }
  if (soldLitres > tank.currentStock) {
    return {
      ok: false,
      error: `Insufficient stock in ${tank.name} (${tank.currentStock.toLocaleString()} L available, ${soldLitres.toLocaleString()} L requested).`,
      state,
    };
  }

  const paymentMode = reading.paymentMode ?? 'Cash';
  const isCredit = paymentMode === 'Credit';
  let customer: Customer | undefined;
  if (isCredit) {
    if (!reading.customerId) {
      return { ok: false, error: 'A customer account is required for credit sales.', state };
    }
    customer = state.customers.find((c) => c.id === reading.customerId);
    if (!customer) {
      return { ok: false, error: 'Selected credit customer not found.', state };
    }
  }

  const totalAmount = calculateSaleAmount(soldLitres, reading.pricePerLitre);
  const newRecord: MeterReadingRecord = {
    ...reading,
    paymentMode,
    id: nextId('MR'),
    soldLitres,
    totalAmount,
  };

  const nozzles = state.nozzles.map((n) =>
    n.id === reading.nozzleId ? { ...n, currentReading: reading.closingReading } : n
  );
  const tanks = state.tanks.map((t) =>
    t.id === tank.id ? { ...t, currentStock: t.currentStock - soldLitres } : t
  );
  const shifts = state.shifts.map((s) => {
    if (s.id !== reading.shiftId) return s;
    return {
      ...s,
      totalSales: s.totalSales + totalAmount,
      creditSales: isCredit ? s.creditSales + totalAmount : s.creditSales,
      cashCollected: isCredit ? s.cashCollected : s.cashCollected + totalAmount,
    };
  });

  let customers = state.customers;
  let creditTxs = state.creditTxs;
  if (isCredit && customer) {
    const newBalance = customer.currentBalance + totalAmount;
    customers = state.customers.map((c) =>
      c.id === customer!.id ? { ...c, currentBalance: newBalance } : c
    );
    const creditTx: CreditTransaction = {
      id: nextId('CTX'),
      date: reading.date,
      customerId: customer.id,
      type: 'Fuel Purchase',
      amount: totalAmount,
      balanceAfter: newBalance,
      referenceNo: newRecord.id,
      notes: `${soldLitres.toLocaleString()} L (${nozzle.name})`,
    };
    creditTxs = [creditTx, ...state.creditTxs];
  }

  return {
    ok: true,
    state: {
      ...state,
      meterReadings: [newRecord, ...state.meterReadings],
      nozzles,
      tanks,
      shifts,
      customers,
      creditTxs,
    },
    auditAction: 'METER_READING',
    auditEntity: newRecord.id,
    auditDetails: `${soldLitres} L (${paymentMode}) = PKR ${totalAmount.toLocaleString()}`,
  };
}

export function addExpenseInState(
  state: FuelFlowState,
  expense: Omit<Expense, 'id'>
): EngineResult {
  if (expense.amount <= 0 || Number.isNaN(expense.amount)) {
    return { ok: false, error: 'Expense amount must be greater than zero.', state };
  }
  const activeShift = state.shifts.find((s) => s.status === 'Open');
  const shiftId = expense.shiftId ?? activeShift?.id;
  const newExp: Expense = { ...expense, shiftId, id: nextId('EX') };

  const shifts = shiftId
    ? state.shifts.map((s) =>
        s.id === shiftId ? { ...s, expenses: s.expenses + expense.amount } : s
      )
    : state.shifts;

  return {
    ok: true,
    state: {
      ...state,
      expenses: [newExp, ...state.expenses],
      shifts,
    },
    auditAction: 'ADD_EXPENSE',
    auditEntity: newExp.id,
    auditDetails: `${expense.category}: PKR ${expense.amount.toLocaleString()} to ${expense.paidTo}`,
  };
}

export function addCreditPaymentInState(
  state: FuelFlowState,
  customerId: string,
  amount: number,
  referenceNo: string,
  notes: string
): EngineResult {
  if (amount <= 0 || Number.isNaN(amount)) {
    return { ok: false, error: 'Payment amount must be greater than zero.', state };
  }
  const cust = state.customers.find((c) => c.id === customerId);
  if (!cust) {
    return { ok: false, error: 'Customer not found.', state };
  }
  if (amount > cust.currentBalance) {
    return {
      ok: false,
      error: `Payment (PKR ${amount.toLocaleString()}) cannot exceed outstanding balance (PKR ${cust.currentBalance.toLocaleString()}).`,
      state,
    };
  }

  const newBalance = cust.currentBalance - amount;
  const customers = state.customers.map((c) =>
    c.id === customerId ? { ...c, currentBalance: newBalance } : c
  );

  const newTx: CreditTransaction = {
    id: nextId('CTX'),
    date: new Date().toISOString().split('T')[0],
    customerId,
    type: 'Payment Received',
    amount,
    balanceAfter: newBalance,
    referenceNo,
    notes,
  };

  const activeShift = state.shifts.find((s) => s.status === 'Open');
  const shifts = activeShift
    ? state.shifts.map((s) =>
        s.id === activeShift.id
          ? { ...s, cashCollections: (s.cashCollections ?? 0) + amount }
          : s
      )
    : state.shifts;

  return {
    ok: true,
    state: {
      ...state,
      customers,
      creditTxs: [newTx, ...state.creditTxs],
      shifts,
    },
    auditAction: 'CREDIT_PAYMENT',
    auditEntity: customerId,
    auditDetails: `Received PKR ${amount.toLocaleString()} (Ref: ${referenceNo})`,
  };
}

export function recordDeliveryInState(
  state: FuelFlowState,
  delivery: Omit<FuelDelivery, 'id'>
): EngineResult {
  if (delivery.litresDelivered <= 0 || Number.isNaN(delivery.litresDelivered)) {
    return { ok: false, error: 'Delivered litres must be greater than zero.', state };
  }
  if (delivery.totalAmount < 0 || Number.isNaN(delivery.totalAmount)) {
    return { ok: false, error: 'Delivery amount cannot be negative.', state };
  }
  const tank = state.tanks.find((t) => t.id === delivery.tankId);
  if (!tank) {
    return { ok: false, error: 'Target tank not found.', state };
  }

  const newDel: FuelDelivery = { ...delivery, id: nextId('DEL') };
  const tanks = state.tanks.map((t) =>
    t.id === delivery.tankId ? { ...t, currentStock: t.currentStock + delivery.litresDelivered } : t
  );
  const suppliers = state.suppliers.map((sup) =>
    sup.id === delivery.supplierId
      ? { ...sup, currentPayable: sup.currentPayable + delivery.totalAmount }
      : sup
  );

  return {
    ok: true,
    state: {
      ...state,
      deliveries: [newDel, ...state.deliveries],
      tanks,
      suppliers,
    },
    auditAction: 'RECORD_DELIVERY',
    auditEntity: newDel.id,
    auditDetails: `${delivery.litresDelivered} L ${delivery.fuelType} (PKR ${delivery.totalAmount.toLocaleString()})`,
  };
}

export function adjustTankStockInState(
  state: FuelFlowState,
  tankId: string,
  deltaLitres: number,
  reason: string
): EngineResult {
  if (deltaLitres === 0 || Number.isNaN(deltaLitres)) {
    return { ok: false, error: 'Adjustment litres must be non-zero.', state };
  }
  const tank = state.tanks.find((t) => t.id === tankId);
  if (!tank) {
    return { ok: false, error: 'Tank not found.', state };
  }
  if (tank.currentStock + deltaLitres < 0) {
    return {
      ok: false,
      error: `Adjustment would result in negative stock for ${tank.name}.`,
      state,
    };
  }

  const tanks = state.tanks.map((t) =>
    t.id === tankId ? { ...t, currentStock: t.currentStock + deltaLitres } : t
  );

  return {
    ok: true,
    state: { ...state, tanks },
    auditAction: 'ADJUST_STOCK',
    auditEntity: tankId,
    auditDetails: `Delta: ${deltaLitres} L — ${reason}`,
  };
}
