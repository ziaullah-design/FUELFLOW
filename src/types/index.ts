export interface Nozzle {
  id: string;
  name: string;
  fuelType: 'Petrol' | 'Diesel';
  tankId: string;
  currentReading: number;
  pricePerLitre: number;
  status: 'Active' | 'Maintenance';
}

export interface Tank {
  id: string;
  name: string;
  fuelType: 'Petrol' | 'Diesel';
  capacity: number;
  currentStock: number;
  lowStockThreshold: number;
}

export interface Shift {
  id: string;
  shiftName: 'Morning' | 'Evening' | 'Night';
  date: string;
  cashierName: string;
  status: 'Open' | 'Closed';
  openingCash: number;
  closingCash: number;
  totalSales: number;
  cashCollected: number;
  cashCollections?: number;
  creditSales: number;
  expenses: number;
  shortageOrExcess: number;
}

export interface MeterReadingRecord {
  id: string;
  shiftId: string;
  date: string;
  nozzleId: string;
  openingReading: number;
  closingReading: number;
  testLitres: number;
  soldLitres: number;
  pricePerLitre: number;
  totalAmount: number;
  paymentMode?: 'Cash' | 'Credit';
  customerId?: string;
}

export interface Expense {
  id: string;
  date: string;
  category: 'Utilities' | 'Maintenance' | 'Salary' | 'Transport' | 'Other';
  amount: number;
  paidTo: string;
  notes: string;
  shiftId?: string;
}

export interface Customer {
  id: string;
  name: string;
  company: string;
  phone: string;
  vehicleNumber: string;
  creditLimit: number;
  currentBalance: number; // Positive means they owe us
}

export interface CreditTransaction {
  id: string;
  date: string;
  customerId: string;
  type: 'Fuel Purchase' | 'Payment Received';
  amount: number;
  balanceAfter: number;
  referenceNo: string;
  notes: string;
}

export interface Supplier {
  id: string;
  name: string;
  fuelType: 'Petrol' | 'Diesel';
  contactPerson: string;
  phone: string;
  email: string;
  currentPayable: number;
}

export interface FuelDelivery {
  id: string;
  date: string;
  supplierId: string;
  tankId: string;
  fuelType: 'Petrol' | 'Diesel';
  litresOrdered: number;
  litresDelivered: number;
  purchasePricePerLitre: number;
  totalAmount: number;
  invoiceNumber: string;
}

export type Role = 'admin' | 'manager' | 'cashier';

export interface User {
  username: string;
  name: string;
  role: Role;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entity: string;
  details: string;
}
