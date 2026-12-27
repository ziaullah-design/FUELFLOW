import { apiRequest, downloadAuthenticatedCsv, downloadAuthenticatedPdf } from './client';
import type {
  AuditLogApi,
  AuthUser,
  ClientRequestApi,
  CreditTxApi,
  CustomerApi,
  DeliveryApi,
  EmployeeApi,
  EmployeePaymentApi,
  ExpenseApi,
  FuelProductApi,
  NozzleApi,
  PermissionOptionApi,
  ReportsSummaryApi,
  RoleName,
  SaleRecordApi,
  ShiftApi,
  ShopProductApi,
  ShopSaleApi,
  StationBillingOverviewApi,
  StationInfo,
  StationSubscriptionApi,
  SubscriptionInvoiceApi,
  SupplierApi,
  SupplierPaymentApi,
  TankApi,
  TankDipApi,
  TenantNotificationApi,
  UserAccountApi,
} from './types';

export const authApi = {
  login: (username: string, password: string) =>
    apiRequest<{ accessToken: string; user: AuthUser }>('/auth/login', {
      method: 'POST',
      skipAuthRefresh: true,
      body: JSON.stringify({ username, password }),
    }),
  me: () => apiRequest<AuthUser>('/auth/me'),
  updateProfile: (payload: { fullName: string; username: string }) =>
    apiRequest<AuthUser>('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  changePassword: (payload: { currentPassword: string; newPassword: string }) =>
    apiRequest<{ message: string }>('/auth/password', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  logout: () =>
    apiRequest<{ message: string }>('/auth/logout', {
      method: 'POST',
      skipAuthRefresh: true,
      body: JSON.stringify({}),
    }),
};

export const stationApi = {
  getProfile: () => apiRequest<StationInfo>('/station'),
  getConfig: () =>
    apiRequest<{
      station: StationInfo | null;
      config: {
        customExpenseCategories?: string[];
        employeeProfileFields?: {
          showCnic: boolean;
          requireCnic: boolean;
          showShiftPreference: boolean;
        };
        reportOptions?: {
          allowCsvExport: boolean;
          includeAuditSummary: boolean;
          defaultCurrencyLabel: string;
        };
        businessSettings?: {
          lowStockAlertDefault?: number;
          receiptFooter?: string;
        };
      };
    }>('/station/config'),
  updateProfile: (payload: {
    name: string;
    city?: string | null;
    lowStockAlertDefault?: number;
    receiptFooter?: string;
    customExpenseCategories?: string[];
    employeeProfileFields?: {
      showCnic: boolean;
      requireCnic: boolean;
      showShiftPreference: boolean;
    };
    reportOptions?: {
      allowCsvExport: boolean;
      includeAuditSummary: boolean;
      defaultCurrencyLabel: string;
    };
  }) =>
    apiRequest<{ station: StationInfo }>('/station/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getAuditLogs: () => apiRequest<AuditLogApi[]>('/station/audit-logs'),
  listRequests: () => apiRequest<ClientRequestApi[]>('/station/requests'),
  createRequest: (payload: {
    title: string;
    category: 'FEATURE' | 'SUPPORT' | 'BUG';
    description: string;
  }) =>
    apiRequest<ClientRequestApi>('/station/requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getSubscription: () => apiRequest<StationSubscriptionApi>('/station/subscription'),
  getBillingOverview: () => apiRequest<StationBillingOverviewApi>('/station/billing'),
  listInvoices: () => apiRequest<SubscriptionInvoiceApi[]>('/station/invoices'),
  downloadInvoicePdf: (invoiceId: string, invoiceNo: string) =>
    downloadAuthenticatedPdf(`/station/invoices/${encodeURIComponent(invoiceId)}/pdf`, `${invoiceNo}.pdf`),
  submitInvoicePayment: (payload: {
    invoiceId: string;
    paymentMethod: 'BANK_TRANSFER' | 'JAZZCASH' | 'EASYPAISA' | 'CASH';
    referenceNo: string;
    proofNotes?: string;
  }) =>
    apiRequest<unknown>('/station/invoices/pay', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listNotifications: () => apiRequest<TenantNotificationApi[]>('/station/notifications'),
  markNotificationRead: (id: string) =>
    apiRequest<TenantNotificationApi>(`/station/notifications/${id}/read`, {
      method: 'PATCH',
      body: JSON.stringify({}),
    }),
};

export const nozzlesApi = {
  list: () => apiRequest<NozzleApi[]>('/nozzles'),
  create: (payload: {
    name: string;
    tankId: string;
    currentReading: number;
    pricePerLitre: number;
  }) =>
    apiRequest<NozzleApi>('/nozzles', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (
    id: string,
    payload: { name?: string; pricePerLitre?: number; status?: 'ACTIVE' | 'MAINTENANCE' }
  ) =>
    apiRequest<NozzleApi>(`/nozzles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const inventoryApi = {
  listProducts: () => apiRequest<FuelProductApi[]>('/inventory/products'),
  listTanks: () => apiRequest<TankApi[]>('/inventory/tanks'),
  createTank: (payload: {
    name: string;
    fuelProductId: string;
    capacityLitres: number;
    currentStock: number;
    lowStockThreshold: number;
  }) =>
    apiRequest<TankApi>('/inventory/tanks', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  adjustTank: (tankId: string, payload: { deltaLitres: number; reason: string }) =>
    apiRequest<unknown>(`/inventory/tanks/${tankId}/adjust`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listDeliveries: () => apiRequest<DeliveryApi[]>('/inventory/deliveries'),
  recordDelivery: (payload: {
    supplierId: string;
    tankId: string;
    deliveryDate: string;
    litresOrdered: number;
    litresDelivered: number;
    purchasePricePerLitre: number;
    invoiceNumber: string;
  }) =>
    apiRequest<DeliveryApi>('/inventory/deliveries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listDips: () => apiRequest<TankDipApi[]>('/inventory/dips'),
  recordDip: (payload: {
    tankId: string;
    dipDate: string;
    physicalLitres: number;
    notes?: string;
  }) =>
    apiRequest<TankDipApi>('/inventory/dips', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const shiftsApi = {
  list: () => apiRequest<ShiftApi[]>('/shifts'),
  open: (payload: { shiftName: 'MORNING' | 'EVENING' | 'NIGHT'; shiftDate: string; openingCash: number }) =>
    apiRequest<ShiftApi>('/shifts/open', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  close: (shiftId: string, closingCash: number) =>
    apiRequest<ShiftApi>(`/shifts/${shiftId}/close`, {
      method: 'POST',
      body: JSON.stringify({ closingCash }),
    }),
  reopen: (shiftId: string, reason: string) =>
    apiRequest<ShiftApi>(`/shifts/${shiftId}/reopen`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
};

export const salesApi = {
  list: () => apiRequest<SaleRecordApi[]>('/sales'),
  record: (payload: {
    shiftId: string;
    nozzleId: string;
    readingDate: string;
    openingReading: number;
    closingReading: number;
    testLitres: number;
    paymentMode: 'CASH' | 'CREDIT';
    customerId?: string;
  }) =>
    apiRequest<{ meterReading: SaleRecordApi; sale: SaleRecordApi['sale'] }>('/sales', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  voidSale: (saleId: string, reason: string) =>
    apiRequest<{ id: string; isVoided: boolean; message: string }>(`/sales/${saleId}/void`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  editSale: (
    saleId: string,
    payload: {
      closingReading: number;
      testLitres: number;
      paymentMode: 'CASH' | 'CREDIT';
      customerId?: string | null;
      reason: string;
    }
  ) =>
    apiRequest<unknown>(`/sales/${saleId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const expensesApi = {
  list: () => apiRequest<ExpenseApi[]>('/expenses'),
  create: (payload: {
    shiftId?: string;
    expenseDate: string;
    category: 'UTILITIES' | 'MAINTENANCE' | 'SALARY' | 'TRANSPORT' | 'OTHER';
    amount: number;
    paidTo: string;
    notes?: string;
  }) =>
    apiRequest<ExpenseApi>('/expenses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  voidExpense: (expenseId: string, reason: string) =>
    apiRequest<{ id: string; isVoided: boolean; message: string }>(`/expenses/${expenseId}/void`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  editExpense: (
    expenseId: string,
    payload: {
      category: 'UTILITIES' | 'MAINTENANCE' | 'SALARY' | 'TRANSPORT' | 'OTHER';
      amount: number;
      paidTo: string;
      notes?: string | null;
      reason: string;
    }
  ) =>
    apiRequest<ExpenseApi>(`/expenses/${expenseId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const creditApi = {
  listCustomers: () => apiRequest<CustomerApi[]>('/credit/customers'),
  createCustomer: (payload: {
    name: string;
    company: string;
    phone: string;
    vehicleNumber: string;
    creditLimit: number;
  }) =>
    apiRequest<CustomerApi>('/credit/customers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listTransactions: (customerId?: string) =>
    apiRequest<CreditTxApi[]>(
      customerId ? `/credit/transactions?customerId=${encodeURIComponent(customerId)}` : '/credit/transactions'
    ),
  recordCollection: (payload: {
    customerId: string;
    amount: number;
    txDate: string;
    referenceNo: string;
    notes?: string;
  }) =>
    apiRequest<CreditTxApi>('/credit/collections', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  voidCollection: (txId: string, reason: string) =>
    apiRequest<{ id: string; isVoided: boolean; message: string }>(
      `/credit/transactions/${txId}/void`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  editCollection: (
    txId: string,
    payload: { amount: number; referenceNo: string; notes?: string | null; reason: string }
  ) =>
    apiRequest<CreditTxApi>(`/credit/transactions/${txId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};

export const suppliersApi = {
  list: () => apiRequest<SupplierApi[]>('/suppliers'),
  create: (payload: {
    name: string;
    fuelProductId?: string;
    contactPerson: string;
    phone: string;
    email?: string;
  }) =>
    apiRequest<SupplierApi>('/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listPayments: () => apiRequest<SupplierPaymentApi[]>('/suppliers/payments'),
  recordPayment: (payload: {
    supplierId: string;
    amount: number;
    paymentDate: string;
    referenceNo: string;
    notes?: string;
  }) =>
    apiRequest<SupplierPaymentApi>('/suppliers/payments', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const employeesApi = {
  list: () => apiRequest<EmployeeApi[]>('/employees'),
  listPayments: () => apiRequest<EmployeePaymentApi[]>('/employees/payments'),
  create: (payload: {
    fullName: string;
    designation: string;
    phone: string;
    cnic?: string;
    monthlySalary: number;
    shiftPreference?: 'MORNING' | 'EVENING' | 'NIGHT';
    joinedDate: string;
  }) =>
    apiRequest<EmployeeApi>('/employees', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  update: (id: string, payload: { isActive?: boolean; monthlySalary?: number; designation?: string }) =>
    apiRequest<EmployeeApi>(`/employees/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  recordPayment: (
    employeeId: string,
    payload: {
      type: 'SALARY' | 'ADVANCE';
      amount: number;
      paymentDate: string;
      notes?: string;
      recordAsShiftExpense?: boolean;
    }
  ) =>
    apiRequest<EmployeePaymentApi>(`/employees/${employeeId}/payments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export const reportsApi = {
  summary: () => apiRequest<ReportsSummaryApi>('/reports/summary'),
  downloadSalesCsv: () => downloadAuthenticatedCsv('/reports/export/sales.csv', 'fuelflow_sales_report.csv'),
  downloadExpensesCsv: () =>
    downloadAuthenticatedCsv('/reports/export/expenses.csv', 'fuelflow_expenses_report.csv'),
};

export const usersApi = {
  list: () => apiRequest<UserAccountApi[]>('/users'),
  listPermissions: () => apiRequest<PermissionOptionApi[]>('/users/permissions'),
  create: (payload: { username: string; fullName: string; password: string; roleName: RoleName }) =>
    apiRequest<UserAccountApi>('/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateStatus: (id: string, isActive: boolean) =>
    apiRequest<UserAccountApi>(`/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  updatePermissions: (id: string, permissions: string[] | null) =>
    apiRequest<{ id: string; hasCustomPermissions: boolean; permissions: string[] }>(
      `/users/${id}/permissions`,
      {
        method: 'PATCH',
        body: JSON.stringify({ permissions }),
      }
    ),
  resetPassword: (id: string, newPassword: string) =>
    apiRequest<{ message: string }>(`/users/${id}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ newPassword }),
    }),
};

export const posApi = {
  listProducts: () => apiRequest<ShopProductApi[]>('/pos/products'),
  createProduct: (payload: {
    name: string;
    category: string;
    unitPrice: number;
    stockQty: number;
  }) =>
    apiRequest<ShopProductApi>('/pos/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  restockProduct: (id: string, payload: { addQty: number; unitPrice?: number }) =>
    apiRequest<ShopProductApi>(`/pos/products/${id}/restock`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listSales: () => apiRequest<ShopSaleApi[]>('/pos/sales'),
  recordSale: (payload: {
    productId: string;
    quantity: number;
    paymentMode: 'CASH' | 'CREDIT';
    saleDate: string;
    customerId?: string;
  }) =>
    apiRequest<ShopSaleApi>('/pos/sales', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  voidSale: (posSaleId: string, reason: string) =>
    apiRequest<{ id: string; isVoided: boolean; message: string }>(
      `/pos/sales/${posSaleId}/void`,
      { method: 'POST', body: JSON.stringify({ reason }) }
    ),
  editSale: (
    posSaleId: string,
    payload: {
      quantity: number;
      paymentMode: 'CASH' | 'CREDIT';
      customerId?: string | null;
      reason: string;
    }
  ) =>
    apiRequest<ShopSaleApi>(`/pos/sales/${posSaleId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
};
