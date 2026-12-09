import type { Tank, Nozzle, Shift, MeterReadingRecord, Expense, Customer, CreditTransaction, Supplier, FuelDelivery, User } from '../types';

export const INITIAL_TANKS: Tank[] = [
  { id: 'T1', name: 'Underground Tank 1', fuelType: 'Petrol', capacity: 50000, currentStock: 34500, lowStockThreshold: 5000 },
  { id: 'T2', name: 'Underground Tank 2', fuelType: 'Diesel', capacity: 50000, currentStock: 28900, lowStockThreshold: 5000 }
];

export const INITIAL_NOZZLES: Nozzle[] = [
  { id: 'N1', name: 'Dispenser 1 - Petrol A', fuelType: 'Petrol', tankId: 'T1', currentReading: 125430.5, pricePerLitre: 285.50, status: 'Active' },
  { id: 'N2', name: 'Dispenser 1 - Petrol B', fuelType: 'Petrol', tankId: 'T1', currentReading: 98210.0, pricePerLitre: 285.50, status: 'Active' },
  { id: 'N3', name: 'Dispenser 2 - Diesel A', fuelType: 'Diesel', tankId: 'T2', currentReading: 210450.2, pricePerLitre: 292.00, status: 'Active' },
  { id: 'N4', name: 'Dispenser 2 - Diesel B', fuelType: 'Diesel', tankId: 'T2', currentReading: 185600.0, pricePerLitre: 292.00, status: 'Active' }
];

export const INITIAL_SHIFTS: Shift[] = [
  {
    id: 'SH-101',
    shiftName: 'Morning',
    date: new Date().toISOString().split('T')[0],
    cashierName: 'Ali Khan',
    status: 'Open',
    openingCash: 25000,
    closingCash: 0,
    totalSales: 452000,
    cashCollected: 382000,
    creditSales: 70000,
    expenses: 2500,
    shortageOrExcess: 0
  }
];

export const INITIAL_METER_READINGS: MeterReadingRecord[] = [
  {
    id: 'MR-1',
    shiftId: 'SH-101',
    date: new Date().toISOString().split('T')[0],
    nozzleId: 'N1',
    openingReading: 124430.5,
    closingReading: 125430.5,
    testLitres: 0,
    soldLitres: 1000,
    pricePerLitre: 285.50,
    totalAmount: 285500
  },
  {
    id: 'MR-2',
    shiftId: 'SH-101',
    date: new Date().toISOString().split('T')[0],
    nozzleId: 'N3',
    openingReading: 209870.2,
    closingReading: 210450.2,
    testLitres: 0,
    soldLitres: 580,
    pricePerLitre: 292.00,
    totalAmount: 169360
  }
];

export const INITIAL_EXPENSES: Expense[] = [
  {
    id: 'EX-1',
    date: new Date().toISOString().split('T')[0],
    category: 'Utilities',
    amount: 2500,
    paidTo: 'Generator Fuel',
    notes: 'Emergency diesel for generator',
    shiftId: 'SH-101'
  }
];

export const INITIAL_CUSTOMERS: Customer[] = [
  { id: 'C1', name: 'Metro Logistics (Pvt) Ltd', company: 'Metro Logistics', phone: '0300-1234567', vehicleNumber: 'LHR-786', creditLimit: 500000, currentBalance: 145000 },
  { id: 'C2', name: 'Al-Madina Cargo', company: 'Al-Madina', phone: '0321-9876543', vehicleNumber: 'ISB-921', creditLimit: 300000, currentBalance: 82000 },
  { id: 'C3', name: 'City Express Cabs', company: 'City Cabs', phone: '0333-5554433', vehicleNumber: 'RWP-112', creditLimit: 200000, currentBalance: 35000 }
];

export const INITIAL_CREDIT_TXS: CreditTransaction[] = [
  {
    id: 'CTX-1',
    date: new Date().toISOString().split('T')[0],
    customerId: 'C1',
    type: 'Fuel Purchase',
    amount: 70000,
    balanceAfter: 145000,
    referenceNo: 'SL-901',
    notes: 'Diesel bulk purchase for fleet'
  }
];

export const INITIAL_SUPPLIERS: Supplier[] = [
  { id: 'S1', name: 'Pakistan State Oil (PSO)', fuelType: 'Petrol', contactPerson: 'Malik Tariq', phone: '042-111-PSO-111', email: 'orders@psopk.com', currentPayable: 1250000 },
  { id: 'S2', name: 'Total Parco Pakistan', fuelType: 'Diesel', contactPerson: 'Asim Raza', phone: '051-222-TOTAL', email: 'dispatch@totalparco.com', currentPayable: 890000 }
];

export const INITIAL_DELIVERIES: FuelDelivery[] = [
  {
    id: 'DEL-1',
    date: new Date().toISOString().split('T')[0],
    supplierId: 'S1',
    tankId: 'T1',
    fuelType: 'Petrol',
    litresOrdered: 10000,
    litresDelivered: 10000,
    purchasePricePerLitre: 272.50,
    totalAmount: 2725000,
    invoiceNumber: 'PSO-INV-8891'
  }
];

export const DEMO_USERS: User[] = [
  { username: 'admin', name: 'Muhammad Ali (Admin)', role: 'admin' },
  { username: 'manager', name: 'Usman Ahmed (Manager)', role: 'manager' },
  { username: 'cashier', name: 'Ali Khan (Cashier)', role: 'cashier' }
];
