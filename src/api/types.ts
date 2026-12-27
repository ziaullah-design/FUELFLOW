export type RoleName = 'admin' | 'manager' | 'cashier';

export interface StationSubscriptionApi {
  hasSubscription: boolean;
  planCode: 'BASIC' | 'STANDARD' | 'PREMIUM';
  planName: string;
  monthlyPricePkr: number;
  maxUsers: number;
  includedFeatures: string[];
  status: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'SUSPENDED';
  isInstallationActive: boolean;
  currentPeriodEnd: string | null;
  daysRemaining: number | null;
  unreadNotifications: number;
}

export interface SubscriptionInvoiceApi {
  id: string;
  invoiceNo: string;
  billingMonth: string;
  issueDate?: string;
  billingPeriodStart?: string | null;
  billingPeriodEnd?: string | null;
  amountPkr: string | number;
  creditAdjustmentPkr?: string | number;
  dueDate: string;
  status: 'UNPAID' | 'PENDING_VERIFICATION' | 'PAID' | 'OVERDUE' | 'VOID';
  notes: string | null;
  paidAt: string | null;
  paymentMethod?: string | null;
  paymentReference?: string | null;
  plan: { code: 'BASIC' | 'STANDARD' | 'PREMIUM'; name: string };
  payments: Array<{
    id: string;
    paymentMethod: 'BANK_TRANSFER' | 'JAZZCASH' | 'EASYPAISA' | 'CASH';
    referenceNo: string;
    status: 'PENDING' | 'VERIFIED' | 'REJECTED';
    rejectionReason: string | null;
    createdAt: string;
  }>;
}

export interface StationBillingOverviewApi {
  subscription: StationSubscriptionApi & {
    billingCycle?: 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
    nextBillingDate?: string | null;
    dueDays?: number;
  };
  invoices: SubscriptionInvoiceApi[];
  paymentHistory: Array<{
    id: string;
    invoiceId: string;
    amountPkr: string | number;
    paymentMethod: 'BANK_TRANSFER' | 'JAZZCASH' | 'EASYPAISA' | 'CASH';
    referenceNo: string;
    status: 'PENDING' | 'VERIFIED' | 'REJECTED';
    rejectionReason: string | null;
    verifiedAt: string | null;
    createdAt: string;
    invoice: { invoiceNo: string; billingMonth: string };
  }>;
  billingSettings: {
    paymentInstructions: string;
    supportEmail: string | null;
    supportPhone: string | null;
  };
}

export interface TenantNotificationApi {
  id: string;
  title: string;
  message: string;
  type: 'EXPIRY_WARNING' | 'PAYMENT_VERIFIED' | 'SUSPENDED' | 'SYSTEM';
  isRead: boolean;
  createdAt: string;
}

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: RoleName;
  stationId: string;
  stationCode: string;
  permissions: string[];
  subscription?: StationSubscriptionApi;
}

export interface StationInfo {
  id: string;
  code: string;
  name: string;
  city: string | null;
  currency: string;
  isActive: boolean;
}

export interface FuelProductApi {
  id: string;
  code: string;
  name: string;
  pricePerLitre: string | number;
}

export interface TankApi {
  id: string;
  stationId: string;
  fuelProductId: string;
  name: string;
  capacityLitres: string | number;
  currentStock: string | number;
  lowStockThreshold: string | number;
  fuelProduct: {
    id: string;
    name: string;
    code: string;
    pricePerLitre: string | number;
  };
}

export interface NozzleApi {
  id: string;
  name: string;
  tankId: string;
  fuelProductId: string;
  currentReading: string | number;
  pricePerLitre: string | number;
  status: 'ACTIVE' | 'MAINTENANCE';
  tank: { id: string; name: string; currentStock: string | number };
  fuelProduct: { id: string; name: string; code: string };
}

export interface ShiftApi {
  id: string;
  shiftName: 'MORNING' | 'EVENING' | 'NIGHT';
  shiftDate: string;
  status: 'OPEN' | 'CLOSED';
  openingCash: string | number;
  closingCash: string | number;
  totalSales: string | number;
  cashSales: string | number;
  creditSales: string | number;
  cashCollections: string | number;
  expensesTotal: string | number;
  expectedCash: number;
  shortageOrExcess: string | number;
  openedAt: string;
  closedAt: string | null;
  cashier: { id: string; username: string; fullName: string };
}

export interface SaleRecordApi {
  id: string;
  shiftId: string;
  nozzleId: string;
  readingDate: string;
  openingReading: string | number;
  closingReading: string | number;
  testLitres: string | number;
  soldLitres: string | number;
  nozzle: { id: string; name: string };
  shift: { id: string; shiftName: string; shiftDate: string };
  sale: {
    id: string;
    paymentMode: 'CASH' | 'CREDIT';
    litres: string | number;
    pricePerLitre: string | number;
    totalAmount: string | number;
    customerId: string | null;
    editedByName?: string | null;
    editedByUsername?: string | null;
    editedAt?: string | null;
    editReason?: string | null;
  } | null;
}

export interface ExpenseApi {
  id: string;
  shiftId: string | null;
  expenseDate: string;
  category: 'UTILITIES' | 'MAINTENANCE' | 'SALARY' | 'TRANSPORT' | 'OTHER';
  amount: string | number;
  paidTo: string;
  notes: string | null;
  editedByName?: string | null;
  editedByUsername?: string | null;
  editedAt?: string | null;
  editReason?: string | null;
  recordedBy: { id: string; username: string; fullName: string };
}

export interface CustomerApi {
  id: string;
  name: string;
  company: string;
  phone: string;
  vehicleNumber: string;
  creditLimit: string | number;
  currentBalance: string | number;
  isActive: boolean;
}

export interface CreditTxApi {
  id: string;
  customerId: string;
  txDate: string;
  type: 'FUEL_PURCHASE' | 'PAYMENT_RECEIVED';
  amount: string | number;
  balanceAfter: string | number;
  referenceNo: string;
  notes: string | null;
  editedByName?: string | null;
  editedByUsername?: string | null;
  editedAt?: string | null;
  editReason?: string | null;
  customer: { id: string; name: string; vehicleNumber: string };
}

export interface SupplierApi {
  id: string;
  name: string;
  fuelProductId: string | null;
  contactPerson: string;
  phone: string;
  email: string | null;
  currentPayable: string | number;
  fuelProduct: { id: string; name: string; code: string } | null;
}

export interface DeliveryApi {
  id: string;
  supplierId: string;
  tankId: string;
  deliveryDate: string;
  litresOrdered: string | number;
  litresDelivered: string | number;
  purchasePricePerLitre: string | number;
  totalAmount: string | number;
  invoiceNumber: string;
  supplier: { id: string; name: string };
  tank: { id: string; name: string };
  fuelProduct: { id: string; name: string; code: string };
}

export interface ReportsSummaryApi {
  currency: string;
  totalSales: number;
  cashSales: number;
  creditSales: number;
  totalLitres: number;
  totalExpenses: number;
  netRevenue: number;
  totalCreditOutstanding: number;
  totalTankStock: number;
}

export interface UserAccountApi {
  id: string;
  username: string;
  fullName: string;
  isActive: boolean;
  stationId: string;
  role: RoleName;
  hasCustomPermissions?: boolean;
  permissions?: string[];
  createdAt: string;
}

export interface PermissionOptionApi {
  key: string;
  description: string | null;
}

export interface SupplierPaymentApi {
  id: string;
  supplierId: string;
  paymentDate: string;
  amount: string | number;
  balanceAfter: string | number;
  referenceNo: string;
  notes: string | null;
  supplier: { id: string; name: string };
}

export interface EmployeeApi {
  id: string;
  fullName: string;
  designation: string;
  phone: string;
  cnic: string | null;
  monthlySalary: string | number;
  shiftPreference: 'MORNING' | 'EVENING' | 'NIGHT' | null;
  isActive: boolean;
  joinedDate: string;
}

export interface EmployeePaymentApi {
  id: string;
  employeeId: string;
  paymentDate: string;
  type: 'SALARY' | 'ADVANCE';
  amount: string | number;
  notes: string | null;
  employee: { id: string; fullName: string; designation: string };
}

export interface AuditLogApi {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  previousData: unknown;
  newData: unknown;
  createdAt: string;
  actor: { id: string; username: string; fullName: string };
}

export interface ClientRequestApi {
  id: string;
  title: string;
  category: 'FEATURE' | 'SUPPORT' | 'BUG';
  description: string;
  status: 'PENDING' | 'APPROVED' | 'IN_PROGRESS' | 'COMPLETED' | 'REJECTED';
  developerNotes: string | null;
  implementedVersion: string | null;
  createdAt: string;
  submittedBy: { id: string; fullName: string; username: string };
}

export interface TankDipApi {
  id: string;
  tankId: string;
  dipDate: string;
  physicalLitres: string | number;
  systemLitres: string | number;
  varianceLitres: string | number;
  notes: string | null;
  createdAt: string;
  tank: { id: string; name: string };
  recordedBy: { id: string; fullName: string; username: string };
}

export interface ShopProductApi {
  id: string;
  name: string;
  category: string;
  unitPrice: string | number;
  stockQty: number;
  isActive: boolean;
}

export interface ShopSaleApi {
  id: string;
  productId: string;
  saleDate: string;
  quantity: number;
  unitPrice: string | number;
  totalAmount: string | number;
  paymentMode: 'CASH' | 'CREDIT';
  customerId: string | null;
  editedByName?: string | null;
  editedByUsername?: string | null;
  editedAt?: string | null;
  editReason?: string | null;
  createdAt: string;
  product: { id: string; name: string; category: string };
  soldBy: { id: string; fullName: string; username: string };
}
