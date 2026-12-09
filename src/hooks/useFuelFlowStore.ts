import { useState, useEffect } from 'react';
import type { Tank, Nozzle, Shift, MeterReadingRecord, Expense, Customer, CreditTransaction, Supplier, FuelDelivery, User, AuditLogEntry } from '../types';
import {
  addCreditPaymentInState,
  addExpenseInState,
  adjustTankStockInState,
  closeShiftInState,
  openShiftInState,
  recordDeliveryInState,
  recordNozzleReadingInState,
  type EngineResult,
  type FuelFlowState,
} from '../utils/fuelFlowEngine';
import { 
  INITIAL_TANKS, 
  INITIAL_NOZZLES, 
  INITIAL_SHIFTS, 
  INITIAL_METER_READINGS, 
  INITIAL_EXPENSES, 
  INITIAL_CUSTOMERS, 
  INITIAL_CREDIT_TXS, 
  INITIAL_SUPPLIERS, 
  INITIAL_DELIVERIES,
  DEMO_USERS
} from '../data/initialData';

export function useFuelFlowStore() {
  const [currentUser, setCurrentUser] = useState<User>(() => {
    const saved = localStorage.getItem('fuelflow_current_user');
    return saved ? JSON.parse(saved) : DEMO_USERS[0];
  });

  const [tanks, setTanks] = useState<Tank[]>(() => {
    const saved = localStorage.getItem('fuelflow_tanks');
    return saved ? JSON.parse(saved) : INITIAL_TANKS;
  });

  const [nozzles, setNozzles] = useState<Nozzle[]>(() => {
    const saved = localStorage.getItem('fuelflow_nozzles');
    return saved ? JSON.parse(saved) : INITIAL_NOZZLES;
  });

  const [shifts, setShifts] = useState<Shift[]>(() => {
    const saved = localStorage.getItem('fuelflow_shifts');
    return saved ? JSON.parse(saved) : INITIAL_SHIFTS;
  });

  const [meterReadings, setMeterReadings] = useState<MeterReadingRecord[]>(() => {
    const saved = localStorage.getItem('fuelflow_readings');
    return saved ? JSON.parse(saved) : INITIAL_METER_READINGS;
  });

  const [expenses, setExpenses] = useState<Expense[]>(() => {
    const saved = localStorage.getItem('fuelflow_expenses');
    return saved ? JSON.parse(saved) : INITIAL_EXPENSES;
  });

  const [customers, setCustomers] = useState<Customer[]>(() => {
    const saved = localStorage.getItem('fuelflow_customers');
    return saved ? JSON.parse(saved) : INITIAL_CUSTOMERS;
  });

  const [creditTxs, setCreditTxs] = useState<CreditTransaction[]>(() => {
    const saved = localStorage.getItem('fuelflow_credit_txs');
    return saved ? JSON.parse(saved) : INITIAL_CREDIT_TXS;
  });

  const [suppliers, setSuppliers] = useState<Supplier[]>(() => {
    const saved = localStorage.getItem('fuelflow_suppliers');
    return saved ? JSON.parse(saved) : INITIAL_SUPPLIERS;
  });

  const [deliveries, setDeliveries] = useState<FuelDelivery[]>(() => {
    const saved = localStorage.getItem('fuelflow_deliveries');
    return saved ? JSON.parse(saved) : INITIAL_DELIVERIES;
  });

  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => {
    const saved = localStorage.getItem('fuelflow_audit_logs');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => { localStorage.setItem('fuelflow_current_user', JSON.stringify(currentUser)); }, [currentUser]);
  useEffect(() => { localStorage.setItem('fuelflow_tanks', JSON.stringify(tanks)); }, [tanks]);
  useEffect(() => { localStorage.setItem('fuelflow_nozzles', JSON.stringify(nozzles)); }, [nozzles]);
  useEffect(() => { localStorage.setItem('fuelflow_shifts', JSON.stringify(shifts)); }, [shifts]);
  useEffect(() => { localStorage.setItem('fuelflow_readings', JSON.stringify(meterReadings)); }, [meterReadings]);
  useEffect(() => { localStorage.setItem('fuelflow_expenses', JSON.stringify(expenses)); }, [expenses]);
  useEffect(() => { localStorage.setItem('fuelflow_customers', JSON.stringify(customers)); }, [customers]);
  useEffect(() => { localStorage.setItem('fuelflow_credit_txs', JSON.stringify(creditTxs)); }, [creditTxs]);
  useEffect(() => { localStorage.setItem('fuelflow_suppliers', JSON.stringify(suppliers)); }, [suppliers]);
  useEffect(() => { localStorage.setItem('fuelflow_deliveries', JSON.stringify(deliveries)); }, [deliveries]);
  useEffect(() => { localStorage.setItem('fuelflow_audit_logs', JSON.stringify(auditLogs)); }, [auditLogs]);

  const appendAudit = (action: string, entity: string, details: string) => {
    const entry: AuditLogEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      actorName: currentUser.name,
      actorRole: currentUser.role,
      action,
      entity,
      details
    };
    setAuditLogs(prev => [entry, ...prev]);
  };

  const updateNozzle = (nozzleId: string, updates: Partial<Pick<Nozzle, 'pricePerLitre' | 'status' | 'name'>>) => {
    setNozzles(prev => prev.map(n => (n.id === nozzleId ? { ...n, ...updates } : n)));
    appendAudit('UPDATE_NOZZLE', nozzleId, JSON.stringify(updates));
  };

  const addNozzle = (nozzle: Omit<Nozzle, 'id'>) => {
    const newNozzle: Nozzle = { ...nozzle, id: `N-${Date.now()}` };
    setNozzles(prev => [...prev, newNozzle]);
    appendAudit('ADD_NOZZLE', newNozzle.id, `${newNozzle.name} (${newNozzle.fuelType}) @ PKR ${newNozzle.pricePerLitre}`);
  };

  const getSnapshot = (): FuelFlowState => ({
    tanks,
    nozzles,
    shifts,
    meterReadings,
    expenses,
    customers,
    creditTxs,
    suppliers,
    deliveries,
  });

  const commitEngineResult = (res: EngineResult) => {
    if (!res.ok) {
      return { ok: false, error: res.error };
    }
    const next = res.state;
    if (next.tanks !== tanks) setTanks(next.tanks);
    if (next.nozzles !== nozzles) setNozzles(next.nozzles);
    if (next.shifts !== shifts) setShifts(next.shifts);
    if (next.meterReadings !== meterReadings) setMeterReadings(next.meterReadings);
    if (next.expenses !== expenses) setExpenses(next.expenses);
    if (next.customers !== customers) setCustomers(next.customers);
    if (next.creditTxs !== creditTxs) setCreditTxs(next.creditTxs);
    if (next.suppliers !== suppliers) setSuppliers(next.suppliers);
    if (next.deliveries !== deliveries) setDeliveries(next.deliveries);
    if (res.auditAction && res.auditEntity && res.auditDetails) {
      appendAudit(res.auditAction, res.auditEntity, res.auditDetails);
    }
    return { ok: true, shortageOrExcess: res.shortageOrExcess };
  };

  const openNewShift = (shiftName: Shift['shiftName'], openingCash: number) =>
    commitEngineResult(openShiftInState(getSnapshot(), shiftName, openingCash, currentUser.name));

  const closeShift = (shiftId: string, closingCash: number) =>
    commitEngineResult(closeShiftInState(getSnapshot(), shiftId, closingCash));

  const addExpense = (expense: Omit<Expense, 'id'>) =>
    commitEngineResult(addExpenseInState(getSnapshot(), expense));

  const addCustomer = (customer: Omit<Customer, 'id' | 'currentBalance'>) => {
    const newCust: Customer = { ...customer, id: `C-${Date.now()}`, currentBalance: 0 };
    setCustomers(prev => [...prev, newCust]);
    appendAudit('ADD_CUSTOMER', newCust.id, `${newCust.name} (Limit: PKR ${newCust.creditLimit.toLocaleString()})`);
  };

  const addCreditPayment = (customerId: string, amount: number, referenceNo: string, notes: string) =>
    commitEngineResult(addCreditPaymentInState(getSnapshot(), customerId, amount, referenceNo, notes));

  const recordDelivery = (delivery: Omit<FuelDelivery, 'id'>) =>
    commitEngineResult(recordDeliveryInState(getSnapshot(), delivery));

  const adjustTankStock = (tankId: string, deltaLitres: number, reason: string) =>
    commitEngineResult(adjustTankStockInState(getSnapshot(), tankId, deltaLitres, reason));

  const addNozzleReading = (reading: Omit<MeterReadingRecord, 'id' | 'soldLitres' | 'totalAmount'>) =>
    commitEngineResult(recordNozzleReadingInState(getSnapshot(), reading));

  const resetAllData = () => {
    localStorage.clear();
    setTanks(INITIAL_TANKS);
    setNozzles(INITIAL_NOZZLES);
    setShifts(INITIAL_SHIFTS);
    setMeterReadings(INITIAL_METER_READINGS);
    setExpenses(INITIAL_EXPENSES);
    setCustomers(INITIAL_CUSTOMERS);
    setCreditTxs(INITIAL_CREDIT_TXS);
    setSuppliers(INITIAL_SUPPLIERS);
    setDeliveries(INITIAL_DELIVERIES);
    setAuditLogs([]);
    setCurrentUser(DEMO_USERS[0]);
  };

  return {
    currentUser,
    setCurrentUser,
    tanks,
    nozzles,
    shifts,
    setShifts,
    meterReadings,
    expenses,
    customers,
    creditTxs,
    suppliers,
    deliveries,
    auditLogs,
    updateNozzle,
    addNozzle,
    openNewShift,
    closeShift,
    addExpense,
    addCustomer,
    addCreditPayment,
    recordDelivery,
    adjustTankStock,
    addNozzleReading,
    resetAllData
  };
}
