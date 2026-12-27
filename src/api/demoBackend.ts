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
  ReportsSummaryApi,
  RoleName,
  SaleRecordApi,
  ShiftApi,
  ShopProductApi,
  ShopSaleApi,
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

const ALL_PERMISSIONS = [
  'dashboard:view',
  'nozzle:view',
  'nozzle:manage',
  'nozzle:update_price',
  'inventory:view',
  'inventory:record_delivery',
  'inventory:adjust_stock',
  'shift:view',
  'shift:open',
  'shift:close',
  'sales:view',
  'sales:create',
  'expense:view',
  'expense:create',
  'credit:view',
  'credit:manage_customers',
  'credit:record_payment',
  'supplier:view',
  'supplier:manage',
  'reports:view',
  'reports:export',
  'employee:view',
  'employee:manage',
  'audit:view',
  'user:view',
  'user:manage',
  'settings:view',
  'settings:manage',
];

function createInitialDemoState() {
  const today = new Date().toISOString().slice(0, 10);

  const user: AuthUser = {
    id: 'demo-user-admin',
    username: 'demo.admin',
    fullName: 'Station Admin (Demo)',
    role: 'admin',
    stationId: 'demo-station-01',
    stationCode: 'STATION-01',
    permissions: ALL_PERMISSIONS,
    subscription: {
      hasSubscription: true,
      planCode: 'PREMIUM',
      planName: 'Premium Enterprise Plan',
      monthlyPricePkr: 15000,
      maxUsers: 100,
      includedFeatures: [
        'nozzles',
        'inventory',
        'shifts',
        'sales',
        'expenses',
        'credit',
        'suppliers',
        'reports',
        'pos',
        'employees',
        'audit',
        'users',
      ],
      status: 'ACTIVE',
      isInstallationActive: true,
      currentPeriodEnd: new Date(Date.now() + 25 * 24 * 60 * 60 * 1000).toISOString(),
      daysRemaining: 25,
      unreadNotifications: 1,
    },
  };

  const station: StationInfo = {
    id: 'demo-station-01',
    code: 'STATION-01',
    name: 'FUELFLOW Expressway Service Station #01',
    city: 'Islamabad',
    currency: 'PKR',
    isActive: true,
  };

  const products: FuelProductApi[] = [
    { id: 'prod-petrol', code: 'PETROL', name: 'Petrol', pricePerLitre: 285.5 },
    { id: 'prod-diesel', code: 'DIESEL', name: 'Diesel', pricePerLitre: 293.0 },
  ];

  const tanks: TankApi[] = [
    {
      id: 'tank-petrol-1',
      stationId: station.id,
      fuelProductId: 'prod-petrol',
      name: 'Underground Tank 1 - Petrol',
      capacityLitres: 25000,
      currentStock: 16700,
      lowStockThreshold: 3000,
      fuelProduct: { id: 'prod-petrol', name: 'Petrol', code: 'PETROL', pricePerLitre: 285.5 },
    },
    {
      id: 'tank-diesel-1',
      stationId: station.id,
      fuelProductId: 'prod-diesel',
      name: 'Underground Tank 2 - Diesel',
      capacityLitres: 30000,
      currentStock: 21350,
      lowStockThreshold: 4000,
      fuelProduct: { id: 'prod-diesel', name: 'Diesel', code: 'DIESEL', pricePerLitre: 293.0 },
    },
  ];

  const nozzles: NozzleApi[] = [
    {
      id: 'noz-1',
      name: 'Nozzle 1 - Petrol',
      tankId: 'tank-petrol-1',
      fuelProductId: 'prod-petrol',
      currentReading: 45350,
      pricePerLitre: 285.5,
      status: 'ACTIVE',
      tank: { id: 'tank-petrol-1', name: 'Underground Tank 1 - Petrol', currentStock: 16700 },
      fuelProduct: { id: 'prod-petrol', name: 'Petrol', code: 'PETROL' },
    },
    {
      id: 'noz-2',
      name: 'Nozzle 2 - Petrol',
      tankId: 'tank-petrol-1',
      fuelProductId: 'prod-petrol',
      currentReading: 38120,
      pricePerLitre: 285.5,
      status: 'ACTIVE',
      tank: { id: 'tank-petrol-1', name: 'Underground Tank 1 - Petrol', currentStock: 16700 },
      fuelProduct: { id: 'prod-petrol', name: 'Petrol', code: 'PETROL' },
    },
    {
      id: 'noz-3',
      name: 'Nozzle 3 - Diesel',
      tankId: 'tank-diesel-1',
      fuelProductId: 'prod-diesel',
      currentReading: 62450,
      pricePerLitre: 293.0,
      status: 'ACTIVE',
      tank: { id: 'tank-diesel-1', name: 'Underground Tank 2 - Diesel', currentStock: 21350 },
      fuelProduct: { id: 'prod-diesel', name: 'Diesel', code: 'DIESEL' },
    },
    {
      id: 'noz-4',
      name: 'Nozzle 4 - Diesel',
      tankId: 'tank-diesel-1',
      fuelProductId: 'prod-diesel',
      currentReading: 29800,
      pricePerLitre: 293.0,
      status: 'MAINTENANCE',
      tank: { id: 'tank-diesel-1', name: 'Underground Tank 2 - Diesel', currentStock: 21350 },
      fuelProduct: { id: 'prod-diesel', name: 'Diesel', code: 'DIESEL' },
    },
  ];

  const shifts: ShiftApi[] = [
    {
      id: 'shift-open-1',
      shiftName: 'MORNING',
      shiftDate: today,
      status: 'OPEN',
      openingCash: 50000,
      closingCash: 0,
      totalSales: 333550,
      cashSales: 171300,
      creditSales: 162250,
      cashCollections: 25000,
      expensesTotal: 12500,
      expectedCash: 233800,
      shortageOrExcess: 0,
      openedAt: `${today}T06:00:00.000Z`,
      closedAt: null,
      cashier: { id: user.id, username: user.username, fullName: user.fullName },
    },
  ];

  const customers: CustomerApi[] = [
    {
      id: 'cust-1',
      name: 'Al-Madina Transport',
      company: 'Al-Madina Goods Carrier Pvt Ltd',
      phone: '0300-5551234',
      vehicleNumber: 'LEA-4590',
      creditLimit: 500000,
      currentBalance: 142250,
      isActive: true,
    },
    {
      id: 'cust-2',
      name: 'Crescent Logistics',
      company: 'Crescent Express Fleet',
      phone: '0321-8899001',
      vehicleNumber: 'ICT-7782',
      creditLimit: 300000,
      currentBalance: 85000,
      isActive: true,
    },
  ];

  const sales: SaleRecordApi[] = [
    {
      id: 'sale-rec-1',
      shiftId: 'shift-open-1',
      nozzleId: 'noz-1',
      readingDate: today,
      openingReading: 44750,
      closingReading: 45350,
      testLitres: 0,
      soldLitres: 600,
      nozzle: { id: 'noz-1', name: 'Nozzle 1 - Petrol' },
      shift: { id: 'shift-open-1', shiftName: 'MORNING', shiftDate: today },
      sale: {
        id: 'sale-1',
        paymentMode: 'CASH',
        litres: 600,
        pricePerLitre: 285.5,
        totalAmount: 171300,
        customerId: null,
      },
    },
    {
      id: 'sale-rec-2',
      shiftId: 'shift-open-1',
      nozzleId: 'noz-3',
      readingDate: today,
      openingReading: 61900,
      closingReading: 62450,
      testLitres: 0,
      soldLitres: 550,
      nozzle: { id: 'noz-3', name: 'Nozzle 3 - Diesel' },
      shift: { id: 'shift-open-1', shiftName: 'MORNING', shiftDate: today },
      sale: {
        id: 'sale-2',
        paymentMode: 'CREDIT',
        litres: 550,
        pricePerLitre: 293.0,
        totalAmount: 162250,
        customerId: 'cust-1',
      },
    },
  ];

  const expenses: ExpenseApi[] = [
    {
      id: 'exp-1',
      shiftId: 'shift-open-1',
      expenseDate: today,
      category: 'UTILITIES',
      amount: 8500,
      paidTo: 'IESCO Utility Bill',
      notes: 'Generator & canopy lighting',
      recordedBy: { id: user.id, username: user.username, fullName: user.fullName },
    },
    {
      id: 'exp-2',
      shiftId: 'shift-open-1',
      expenseDate: today,
      category: 'MAINTENANCE',
      amount: 4000,
      paidTo: 'Dispenser Calibration Tech',
      notes: 'Nozzle 4 meter seal inspection',
      recordedBy: { id: user.id, username: user.username, fullName: user.fullName },
    },
  ];

  const creditTxs: CreditTxApi[] = [
    {
      id: 'ctx-1',
      customerId: 'cust-1',
      txDate: today,
      type: 'FUEL_PURCHASE',
      amount: 162250,
      balanceAfter: 167250,
      referenceNo: 'INV-550D',
      notes: 'Fleet diesel fill — Nozzle 3',
      customer: { id: 'cust-1', name: 'Al-Madina Transport', vehicleNumber: 'LEA-4590' },
    },
    {
      id: 'ctx-2',
      customerId: 'cust-1',
      txDate: today,
      type: 'PAYMENT_RECEIVED',
      amount: 25000,
      balanceAfter: 142250,
      referenceNo: 'REC-2309',
      notes: 'Partial cash collection',
      customer: { id: 'cust-1', name: 'Al-Madina Transport', vehicleNumber: 'LEA-4590' },
    },
  ];

  const suppliers: SupplierApi[] = [
    {
      id: 'sup-1',
      name: 'PSO Depot Islamabad',
      fuelProductId: 'prod-petrol',
      contactPerson: 'Tariq Mahmood',
      phone: '051-5559988',
      email: 'dispatch@pso-depot.example',
      currentPayable: 450000,
      fuelProduct: { id: 'prod-petrol', name: 'Petrol', code: 'PETROL' },
    },
    {
      id: 'sup-2',
      name: 'Attock Petroleum Supply',
      fuelProductId: 'prod-diesel',
      contactPerson: 'Kamran Akmal',
      phone: '051-4447711',
      email: 'orders@apl-supply.example',
      currentPayable: 320000,
      fuelProduct: { id: 'prod-diesel', name: 'Diesel', code: 'DIESEL' },
    },
  ];

  const deliveries: DeliveryApi[] = [
    {
      id: 'del-1',
      supplierId: 'sup-1',
      tankId: 'tank-petrol-1',
      deliveryDate: today,
      litresOrdered: 10000,
      litresDelivered: 10000,
      purchasePricePerLitre: 278.0,
      totalAmount: 2780000,
      invoiceNumber: 'PSO-88412',
      supplier: { id: 'sup-1', name: 'PSO Depot Islamabad' },
      tank: { id: 'tank-petrol-1', name: 'Underground Tank 1 - Petrol' },
      fuelProduct: { id: 'prod-petrol', name: 'Petrol', code: 'PETROL' },
    },
  ];

  const supplierPayments: SupplierPaymentApi[] = [
    {
      id: 'spay-1',
      supplierId: 'sup-1',
      paymentDate: today,
      amount: 500000,
      balanceAfter: 450000,
      referenceNo: 'CHQ-10923',
      notes: 'Bank transfer toward PSO-88412',
      supplier: { id: 'sup-1', name: 'PSO Depot Islamabad' },
    },
  ];

  const employees: EmployeeApi[] = [
    {
      id: 'emp-1',
      fullName: 'Muhammad Bilal',
      designation: 'Senior Pump Attendant',
      phone: '0301-4455667',
      cnic: '61101-1234567-1',
      monthlySalary: 38000,
      shiftPreference: 'MORNING',
      isActive: true,
      joinedDate: '2024-03-01',
    },
    {
      id: 'emp-2',
      fullName: 'Usman Ali',
      designation: 'Shift Supervisor',
      phone: '0333-9988776',
      cnic: '61101-7654321-3',
      monthlySalary: 52000,
      shiftPreference: 'EVENING',
      isActive: true,
      joinedDate: '2023-11-15',
    },
  ];

  const employeePayments: EmployeePaymentApi[] = [
    {
      id: 'epay-1',
      employeeId: 'emp-1',
      paymentDate: today,
      type: 'ADVANCE',
      amount: 5000,
      notes: 'Mid-month salary advance',
      employee: { id: 'emp-1', fullName: 'Muhammad Bilal', designation: 'Senior Pump Attendant' },
    },
  ];

  const users: UserAccountApi[] = [
    {
      id: user.id,
      username: 'demo.admin',
      fullName: 'Station Admin (Demo)',
      isActive: true,
      stationId: station.id,
      role: 'admin',
      createdAt: `${today}T06:00:00.000Z`,
    },
    {
      id: 'demo-user-mgr',
      username: 'station.manager',
      fullName: 'Usman Ali (Manager)',
      isActive: true,
      stationId: station.id,
      role: 'manager',
      createdAt: `${today}T06:00:00.000Z`,
    },
    {
      id: 'demo-user-cashier',
      username: 'morning.cashier',
      fullName: 'Bilal Ahmed (Cashier)',
      isActive: true,
      stationId: station.id,
      role: 'cashier',
      createdAt: `${today}T06:00:00.000Z`,
    },
  ];

  const auditLogs: AuditLogApi[] = [
    {
      id: 'aud-1',
      action: 'DEMO_SESSION_STARTED',
      entityType: 'STATION',
      entityId: station.id,
      previousData: null,
      newData: { mode: 'Interactive Client Demo' },
      createdAt: new Date().toISOString(),
      actor: { id: user.id, username: user.username, fullName: user.fullName },
    },
  ];

  const clientRequests: ClientRequestApi[] = [];

  const tankDips: TankDipApi[] = [
    {
      id: 'dip-1',
      tankId: 'tank-petrol-1',
      dipDate: today,
      physicalLitres: 16680,
      systemLitres: 16700,
      varianceLitres: -20,
      notes: 'Normal morning evaporation check',
      createdAt: new Date().toISOString(),
      tank: { id: 'tank-petrol-1', name: 'Underground Tank 1 - Petrol' },
      recordedBy: { id: user.id, fullName: user.fullName, username: user.username },
    },
  ];

  const shopProducts: ShopProductApi[] = [
    { id: 'pos-1', name: 'Shell Helix HX7 4L (10W-40)', category: 'LUBRICANT', unitPrice: 6450, stockQty: 24, isActive: true },
    { id: 'pos-2', name: 'Havoline Motor Oil 1L', category: 'LUBRICANT', unitPrice: 1450, stockQty: 40, isActive: true },
    { id: 'pos-3', name: 'Coolant Bottle 1L', category: 'ACCESSORY', unitPrice: 650, stockQty: 18, isActive: true },
    { id: 'pos-4', name: 'Oil Filter Universal', category: 'FILTER', unitPrice: 850, stockQty: 30, isActive: true },
  ];

  const shopSales: ShopSaleApi[] = [
    {
      id: 'psale-1',
      productId: 'pos-1',
      saleDate: today,
      quantity: 1,
      unitPrice: 6450,
      totalAmount: 6450,
      paymentMode: 'CASH',
      customerId: null,
      createdAt: new Date().toISOString(),
      product: { id: 'pos-1', name: 'Shell Helix HX7 4L (10W-40)', category: 'LUBRICANT' },
      soldBy: { id: user.id, fullName: user.fullName, username: user.username },
    },
  ];

  const demoInvoices: SubscriptionInvoiceApi[] = [
    {
      id: 'dinv-1',
      invoiceNo: 'INV-202612-001',
      billingMonth: today.slice(0, 7),
      amountPkr: 15000,
      dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      status: 'PAID',
      notes: 'Premium Enterprise Plan — Monthly',
      paidAt: new Date().toISOString(),
      plan: { code: 'PREMIUM', name: 'Premium Enterprise Plan' },
      payments: [],
    },
  ];

  const demoNotifications: TenantNotificationApi[] = [
    {
      id: 'dnot-1',
      title: 'Premium Enterprise Plan Active',
      message: 'Your FUELFLOW SaaS subscription is active for 25 more days.',
      type: 'PAYMENT_VERIFIED',
      isRead: false,
      createdAt: new Date().toISOString(),
    },
  ];

  return {
    user,
    station,
    products,
    tanks,
    nozzles,
    shifts,
    sales,
    expenses,
    customers,
    creditTxs,
    suppliers,
    deliveries,
    supplierPayments,
    employees,
    employeePayments,
    users,
    auditLogs,
    clientRequests,
    tankDips,
    shopProducts,
    shopSales,
    demoInvoices,
    demoNotifications,
  };
}

function createEmptyDemoState() {
  const base = createInitialDemoState();
  return {
    ...base,
    tanks: [] as TankApi[],
    nozzles: [] as NozzleApi[],
    shifts: [] as ShiftApi[],
    sales: [] as SaleRecordApi[],
    expenses: [] as ExpenseApi[],
    customers: [] as CustomerApi[],
    creditTxs: [] as CreditTxApi[],
    suppliers: [] as SupplierApi[],
    deliveries: [] as DeliveryApi[],
    supplierPayments: [] as SupplierPaymentApi[],
    employees: [] as EmployeeApi[],
    employeePayments: [] as EmployeePaymentApi[],
    auditLogs: [] as AuditLogApi[],
    clientRequests: [] as ClientRequestApi[],
    tankDips: [] as TankDipApi[],
    shopProducts: [] as ShopProductApi[],
    shopSales: [] as ShopSaleApi[],
  };
}

let state = createInitialDemoState();

export function resetDemoState(empty = false): AuthUser {
  state = empty ? createEmptyDemoState() : createInitialDemoState();
  return state.user;
}

function addAudit(
  action: string,
  entityType: string,
  entityId: string,
  newData: unknown,
  previousData: unknown = null
) {
  state.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    action,
    entityType,
    entityId,
    previousData,
    newData,
    createdAt: new Date().toISOString(),
    actor: {
      id: state.user.id,
      username: state.user.username,
      fullName: state.user.fullName,
    },
  });
}

function syncNozzleTanks(tankId: string, newStock: number) {
  state.nozzles = state.nozzles.map((n) =>
    n.tankId === tankId ? { ...n, tank: { ...n.tank, currentStock: newStock } } : n
  );
}

function computeSummary(): ReportsSummaryApi {
  const cashSales = state.sales
    .filter((s) => s.sale?.paymentMode !== 'CREDIT')
    .reduce((acc, s) => acc + Number(s.sale?.totalAmount ?? 0), 0);
  const creditSales = state.sales
    .filter((s) => s.sale?.paymentMode === 'CREDIT')
    .reduce((acc, s) => acc + Number(s.sale?.totalAmount ?? 0), 0);
  const totalSales = cashSales + creditSales;
  const totalLitres = state.sales.reduce((acc, s) => acc + Number(s.soldLitres ?? 0), 0);
  const totalExpenses = state.expenses.reduce((acc, e) => acc + Number(e.amount ?? 0), 0);
  const totalCreditOutstanding = state.customers.reduce(
    (acc, c) => acc + Number(c.currentBalance ?? 0),
    0
  );
  const totalTankStock = state.tanks.reduce((acc, t) => acc + Number(t.currentStock ?? 0), 0);

  return {
    currency: state.station.currency,
    totalSales,
    cashSales,
    creditSales,
    totalLitres,
    totalExpenses,
    netRevenue: totalSales - totalExpenses,
    totalCreditOutstanding,
    totalTankStock,
  };
}

export async function handleDemoApiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const body = options.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : {};

  if (path === '/auth/login' && method === 'POST') {
    const user = resetDemoState(body.username === 'demo.empty');
    return { accessToken: 'demo-access-token', user } as T;
  }
  if (path === '/auth/me') {
    return state.user as T;
  }
  if (path === '/auth/profile' && method === 'PATCH') {
    state.user = {
      ...state.user,
      fullName: String(body.fullName || state.user.fullName),
      username: String(body.username || state.user.username),
    };
    return state.user as T;
  }
  if (path === '/auth/password' && method === 'PATCH') {
    return { message: 'Password updated in demo session.' } as T;
  }
  if (path === '/auth/logout') {
    return { message: 'Logged out of demo session.' } as T;
  }

  if (path === '/station' && method === 'GET') {
    return state.station as T;
  }
  if (path === '/station/config' && method === 'GET') {
    return {
      station: state.station,
      config: {
        customExpenseCategories: ['Generator Fuel', 'Canopy Cleaning', 'Staff Tea'],
        employeeProfileFields: { showCnic: true, requireCnic: false, showShiftPreference: true },
        reportOptions: { allowCsvExport: true, includeAuditSummary: true, defaultCurrencyLabel: 'PKR' },
        businessSettings: {
          lowStockAlertDefault: 3000,
          receiptFooter: 'Thank you for fueling with FUELFLOW',
        },
      },
    } as T;
  }
  if (path === '/station/profile' && method === 'PATCH') {
    state.station = {
      ...state.station,
      name: String(body.name || state.station.name),
      city: body.city !== undefined ? (body.city ? String(body.city) : null) : state.station.city,
    };
    return { station: state.station } as T;
  }
  if (path === '/station/audit-logs' && method === 'GET') {
    return state.auditLogs as T;
  }
  if (path === '/station/requests' && method === 'GET') {
    return state.clientRequests as T;
  }
  if (path === '/station/requests' && method === 'POST') {
    const created: ClientRequestApi = {
      id: `req-${Date.now()}`,
      title: String(body.title),
      category: (body.category as ClientRequestApi['category']) || 'FEATURE',
      description: String(body.description),
      status: 'PENDING',
      developerNotes: null,
      implementedVersion: null,
      createdAt: new Date().toISOString(),
      submittedBy: { id: state.user.id, fullName: state.user.fullName, username: state.user.username },
    };
    state.clientRequests.unshift(created);
    return created as T;
  }
  if (path === '/station/subscription' && method === 'GET') {
    return state.user.subscription as StationSubscriptionApi as T;
  }
  if (path === '/station/billing' && method === 'GET') {
    return {
      subscription: {
        ...(state.user.subscription as StationSubscriptionApi),
        billingCycle: 'MONTHLY',
        nextBillingDate: state.user.subscription?.currentPeriodEnd || new Date().toISOString(),
        dueDays: 7,
      },
      invoices: state.demoInvoices,
      paymentHistory: state.demoInvoices.flatMap((inv) =>
        inv.payments.map((p) => ({
          ...p,
          invoiceId: inv.id,
          amountPkr: inv.amountPkr,
          verifiedAt: p.status === 'VERIFIED' ? p.createdAt : null,
          invoice: { invoiceNo: inv.invoiceNo, billingMonth: inv.billingMonth },
        }))
      ),
      billingSettings: {
        paymentInstructions: 'Bank Transfer: Meezan Bank PK00MEZN0000000000000000 (FUELFLOW Systems)',
        supportEmail: 'billing@fuelflow.pk',
        supportPhone: '+92-300-0000000',
      },
    } as T;
  }
  if (path === '/station/invoices' && method === 'GET') {
    return state.demoInvoices as T;
  }
  if (path === '/station/invoices/pay' && method === 'POST') {
    const inv = state.demoInvoices.find((i) => i.id === body.invoiceId);
    if (inv) inv.status = 'PENDING_VERIFICATION';
    return { id: `pay-${Date.now()}`, status: 'PENDING' } as T;
  }
  if (path === '/station/notifications' && method === 'GET') {
    return state.demoNotifications as T;
  }
  if (path.startsWith('/station/notifications/') && path.endsWith('/read') && method === 'PATCH') {
    const nid = path.split('/')[3];
    const n = state.demoNotifications.find((x) => x.id === nid);
    if (n) n.isRead = true;
    return n as T;
  }

  if (path === '/nozzles' && method === 'GET') {
    return state.nozzles as T;
  }
  if (path === '/nozzles' && method === 'POST') {
    const tank = state.tanks.find((t) => t.id === body.tankId);
    if (!tank) throw new Error('Selected tank not found.');
    const created: NozzleApi = {
      id: `noz-${Date.now()}`,
      name: String(body.name),
      tankId: tank.id,
      fuelProductId: tank.fuelProductId,
      currentReading: Number(body.currentReading ?? 0),
      pricePerLitre: Number(body.pricePerLitre ?? tank.fuelProduct.pricePerLitre),
      status: 'ACTIVE',
      tank: { id: tank.id, name: tank.name, currentStock: tank.currentStock },
      fuelProduct: {
        id: tank.fuelProduct.id,
        name: tank.fuelProduct.name,
        code: tank.fuelProduct.code,
      },
    };
    state.nozzles.push(created);
    addAudit('NOZZLE_CREATED', 'NOZZLE', created.id, created);
    return created as T;
  }
  if (path.startsWith('/nozzles/') && method === 'PATCH') {
    const id = path.replace('/nozzles/', '');
    const nozzle = state.nozzles.find((n) => n.id === id);
    if (!nozzle) throw new Error('Nozzle not found.');
    if (body.name !== undefined) nozzle.name = String(body.name);
    if (body.pricePerLitre !== undefined) nozzle.pricePerLitre = Number(body.pricePerLitre);
    if (body.status === 'ACTIVE' || body.status === 'MAINTENANCE') nozzle.status = body.status;
    addAudit('NOZZLE_UPDATED', 'NOZZLE', nozzle.id, body);
    return nozzle as T;
  }

  if (path === '/inventory/products' && method === 'GET') {
    return state.products as T;
  }
  if (path === '/inventory/tanks' && method === 'GET') {
    return state.tanks as T;
  }
  if (path === '/inventory/tanks' && method === 'POST') {
    const prod = state.products.find((p) => p.id === body.fuelProductId);
    if (!prod) throw new Error('Fuel product not found.');
    const created: TankApi = {
      id: `tank-${Date.now()}`,
      stationId: state.station.id,
      fuelProductId: prod.id,
      name: String(body.name),
      capacityLitres: Number(body.capacityLitres),
      currentStock: Number(body.currentStock),
      lowStockThreshold: Number(body.lowStockThreshold),
      fuelProduct: { ...prod },
    };
    state.tanks.push(created);
    addAudit('TANK_CREATED', 'TANK', created.id, created);
    return created as T;
  }
  if (path.startsWith('/inventory/tanks/') && path.endsWith('/adjust') && method === 'POST') {
    const tankId = path.split('/')[3];
    const tank = state.tanks.find((t) => t.id === tankId);
    if (!tank) throw new Error('Tank not found.');
    const nextStock = Number(tank.currentStock) + Number(body.deltaLitres);
    if (nextStock < 0) throw new Error('Stock cannot become negative.');
    tank.currentStock = nextStock;
    syncNozzleTanks(tank.id, nextStock);
    addAudit('TANK_ADJUSTED', 'TANK', tank.id, body);
    return tank as T;
  }
  if (path === '/inventory/deliveries' && method === 'GET') {
    return state.deliveries as T;
  }
  if (path === '/inventory/deliveries' && method === 'POST') {
    const supplier = state.suppliers.find((s) => s.id === body.supplierId);
    const tank = state.tanks.find((t) => t.id === body.tankId);
    if (!supplier || !tank) throw new Error('Supplier or tank not found.');
    const litresDelivered = Number(body.litresDelivered);
    const price = Number(body.purchasePricePerLitre);
    const totalAmount = litresDelivered * price;
    tank.currentStock = Number(tank.currentStock) + litresDelivered;
    syncNozzleTanks(tank.id, Number(tank.currentStock));
    supplier.currentPayable = Number(supplier.currentPayable) + totalAmount;
    const created: DeliveryApi = {
      id: `del-${Date.now()}`,
      supplierId: supplier.id,
      tankId: tank.id,
      deliveryDate: String(body.deliveryDate),
      litresOrdered: Number(body.litresOrdered),
      litresDelivered,
      purchasePricePerLitre: price,
      totalAmount,
      invoiceNumber: String(body.invoiceNumber),
      supplier: { id: supplier.id, name: supplier.name },
      tank: { id: tank.id, name: tank.name },
      fuelProduct: {
        id: tank.fuelProduct.id,
        name: tank.fuelProduct.name,
        code: tank.fuelProduct.code,
      },
    };
    state.deliveries.unshift(created);
    addAudit('DELIVERY_RECORDED', 'DELIVERY', created.id, created);
    return created as T;
  }

  if (path === '/shifts' && method === 'GET') {
    return state.shifts as T;
  }
  if (path === '/shifts/open' && method === 'POST') {
    if (state.shifts.some((s) => s.status === 'OPEN')) {
      throw new Error('Close the currently open shift before opening a new shift.');
    }
    const openingCash = Number(body.openingCash ?? 0);
    const created: ShiftApi = {
      id: `shift-${Date.now()}`,
      shiftName: (body.shiftName as ShiftApi['shiftName']) || 'MORNING',
      shiftDate: String(body.shiftDate),
      status: 'OPEN',
      openingCash,
      closingCash: 0,
      totalSales: 0,
      cashSales: 0,
      creditSales: 0,
      cashCollections: 0,
      expensesTotal: 0,
      expectedCash: openingCash,
      shortageOrExcess: 0,
      openedAt: new Date().toISOString(),
      closedAt: null,
      cashier: { id: state.user.id, username: state.user.username, fullName: state.user.fullName },
    };
    state.shifts.unshift(created);
    addAudit('SHIFT_OPENED', 'SHIFT', created.id, created);
    return created as T;
  }
  if (path.startsWith('/shifts/') && path.endsWith('/close') && method === 'POST') {
    const shiftId = path.split('/')[2];
    const shift = state.shifts.find((s) => s.id === shiftId);
    if (!shift || shift.status === 'CLOSED') throw new Error('Open shift not found.');
    const closingCash = Number(body.closingCash ?? 0);
    shift.status = 'CLOSED';
    shift.closingCash = closingCash;
    shift.shortageOrExcess = closingCash - shift.expectedCash;
    shift.closedAt = new Date().toISOString();
    addAudit('SHIFT_CLOSED', 'SHIFT', shift.id, { closingCash, expectedCash: shift.expectedCash });
    return shift as T;
  }

  if (path === '/sales' && method === 'GET') {
    return state.sales as T;
  }
  if (path === '/sales' && method === 'POST') {
    const nozzle = state.nozzles.find((n) => n.id === body.nozzleId);
    const shift = state.shifts.find((s) => s.id === body.shiftId);
    if (!nozzle || !shift) throw new Error('Nozzle or shift not found.');
    const tank = state.tanks.find((t) => t.id === nozzle.tankId);
    if (!tank) throw new Error('Connected tank not found.');

    const opening = Number(body.openingReading);
    const closing = Number(body.closingReading);
    const testLitres = Number(body.testLitres ?? 0);
    const soldLitres = closing - opening - testLitres;
    if (soldLitres <= 0) throw new Error('Closing meter must be greater than opening + test litres.');
    if (Number(tank.currentStock) < soldLitres) {
      throw new Error('Insufficient tank stock for this sale.');
    }

    const price = Number(nozzle.pricePerLitre);
    const totalAmount = soldLitres * price;
    const paymentMode = body.paymentMode === 'CREDIT' ? 'CREDIT' : 'CASH';

    if (paymentMode === 'CREDIT') {
      const customer = state.customers.find((c) => c.id === body.customerId);
      if (!customer) throw new Error('Select a customer for credit sale.');
      customer.currentBalance = Number(customer.currentBalance) + totalAmount;
      state.creditTxs.unshift({
        id: `ctx-${Date.now()}`,
        customerId: customer.id,
        txDate: String(body.readingDate),
        type: 'FUEL_PURCHASE',
        amount: totalAmount,
        balanceAfter: customer.currentBalance,
        referenceNo: `SALE-${Date.now().toString().slice(-4)}`,
        notes: `${soldLitres} L via ${nozzle.name}`,
        customer: { id: customer.id, name: customer.name, vehicleNumber: customer.vehicleNumber },
      });
      shift.creditSales = Number(shift.creditSales) + totalAmount;
    } else {
      shift.cashSales = Number(shift.cashSales) + totalAmount;
      shift.expectedCash = Number(shift.expectedCash) + totalAmount;
    }

    shift.totalSales = Number(shift.totalSales) + totalAmount;
    nozzle.currentReading = closing;
    tank.currentStock = Number(tank.currentStock) - soldLitres;
    syncNozzleTanks(tank.id, Number(tank.currentStock));

    const saleRec: SaleRecordApi = {
      id: `sale-rec-${Date.now()}`,
      shiftId: shift.id,
      nozzleId: nozzle.id,
      readingDate: String(body.readingDate),
      openingReading: opening,
      closingReading: closing,
      testLitres,
      soldLitres,
      nozzle: { id: nozzle.id, name: nozzle.name },
      shift: { id: shift.id, shiftName: shift.shiftName, shiftDate: shift.shiftDate },
      sale: {
        id: `sale-${Date.now()}`,
        paymentMode,
        litres: soldLitres,
        pricePerLitre: price,
        totalAmount,
        customerId: paymentMode === 'CREDIT' ? String(body.customerId) : null,
      },
    };
    state.sales.unshift(saleRec);
    addAudit('SALE_RECORDED', 'SALE', saleRec.id, { soldLitres, totalAmount, paymentMode });
    return { meterReading: saleRec, sale: saleRec.sale } as T;
  }

  if (path === '/expenses' && method === 'GET') {
    return state.expenses as T;
  }
  if (path === '/expenses' && method === 'POST') {
    const amount = Number(body.amount);
    const created: ExpenseApi = {
      id: `exp-${Date.now()}`,
      shiftId: body.shiftId ? String(body.shiftId) : null,
      expenseDate: String(body.expenseDate),
      category: (body.category as ExpenseApi['category']) || 'OTHER',
      amount,
      paidTo: String(body.paidTo),
      notes: body.notes ? String(body.notes) : null,
      recordedBy: { id: state.user.id, username: state.user.username, fullName: state.user.fullName },
    };
    state.expenses.unshift(created);
    const openShift = state.shifts.find((s) => s.status === 'OPEN');
    if (openShift) {
      openShift.expensesTotal = Number(openShift.expensesTotal) + amount;
      openShift.expectedCash = Number(openShift.expectedCash) - amount;
    }
    addAudit('EXPENSE_RECORDED', 'EXPENSE', created.id, created);
    return created as T;
  }

  if (path === '/credit/customers' && method === 'GET') {
    return state.customers as T;
  }
  if (path === '/credit/customers' && method === 'POST') {
    const created: CustomerApi = {
      id: `cust-${Date.now()}`,
      name: String(body.name),
      company: String(body.company),
      phone: String(body.phone),
      vehicleNumber: String(body.vehicleNumber),
      creditLimit: Number(body.creditLimit),
      currentBalance: 0,
      isActive: true,
    };
    state.customers.push(created);
    addAudit('CUSTOMER_CREATED', 'CUSTOMER', created.id, created);
    return created as T;
  }
  if (path.startsWith('/credit/transactions') && method === 'GET') {
    return state.creditTxs as T;
  }
  if (path === '/credit/collections' && method === 'POST') {
    const customer = state.customers.find((c) => c.id === body.customerId);
    if (!customer) throw new Error('Customer not found.');
    const amount = Number(body.amount);
    if (amount <= 0 || amount > Number(customer.currentBalance)) {
      throw new Error('Payment amount must be positive and not exceed balance.');
    }
    customer.currentBalance = Number(customer.currentBalance) - amount;
    const openShift = state.shifts.find((s) => s.status === 'OPEN');
    if (openShift) {
      openShift.cashCollections = Number(openShift.cashCollections) + amount;
      openShift.expectedCash = Number(openShift.expectedCash) + amount;
    }
    const tx: CreditTxApi = {
      id: `ctx-${Date.now()}`,
      customerId: customer.id,
      txDate: String(body.txDate),
      type: 'PAYMENT_RECEIVED',
      amount,
      balanceAfter: customer.currentBalance,
      referenceNo: String(body.referenceNo),
      notes: body.notes ? String(body.notes) : null,
      customer: { id: customer.id, name: customer.name, vehicleNumber: customer.vehicleNumber },
    };
    state.creditTxs.unshift(tx);
    addAudit('CREDIT_COLLECTION_RECORDED', 'CREDIT_TX', tx.id, tx);
    return tx as T;
  }

  if (path === '/suppliers' && method === 'GET') {
    return state.suppliers as T;
  }
  if (path === '/suppliers' && method === 'POST') {
    const prod = state.products.find((p) => p.id === body.fuelProductId) ?? null;
    const created: SupplierApi = {
      id: `sup-${Date.now()}`,
      name: String(body.name),
      fuelProductId: prod?.id ?? null,
      contactPerson: String(body.contactPerson),
      phone: String(body.phone),
      email: body.email ? String(body.email) : null,
      currentPayable: 0,
      fuelProduct: prod ? { id: prod.id, name: prod.name, code: prod.code } : null,
    };
    state.suppliers.push(created);
    return created as T;
  }
  if (path === '/suppliers/payments' && method === 'GET') {
    return state.supplierPayments as T;
  }
  if (path === '/suppliers/payments' && method === 'POST') {
    const supplier = state.suppliers.find((s) => s.id === body.supplierId);
    if (!supplier) throw new Error('Supplier not found.');
    const amount = Number(body.amount);
    supplier.currentPayable = Math.max(0, Number(supplier.currentPayable) - amount);
    const pay: SupplierPaymentApi = {
      id: `spay-${Date.now()}`,
      supplierId: supplier.id,
      paymentDate: String(body.paymentDate),
      amount,
      balanceAfter: supplier.currentPayable,
      referenceNo: String(body.referenceNo),
      notes: body.notes ? String(body.notes) : null,
      supplier: { id: supplier.id, name: supplier.name },
    };
    state.supplierPayments.unshift(pay);
    return pay as T;
  }

  if (path === '/employees' && method === 'GET') {
    return state.employees as T;
  }
  if (path === '/employees/payments' && method === 'GET') {
    return state.employeePayments as T;
  }
  if (path === '/employees' && method === 'POST') {
    const created: EmployeeApi = {
      id: `emp-${Date.now()}`,
      fullName: String(body.fullName),
      designation: String(body.designation),
      phone: String(body.phone),
      cnic: body.cnic ? String(body.cnic) : null,
      monthlySalary: Number(body.monthlySalary),
      shiftPreference: (body.shiftPreference as EmployeeApi['shiftPreference']) ?? null,
      isActive: true,
      joinedDate: String(body.joinedDate),
    };
    state.employees.push(created);
    return created as T;
  }
  if (path.startsWith('/employees/') && path.endsWith('/payments') && method === 'POST') {
    const empId = path.split('/')[2];
    const emp = state.employees.find((e) => e.id === empId);
    if (!emp) throw new Error('Employee not found.');
    const pay: EmployeePaymentApi = {
      id: `epay-${Date.now()}`,
      employeeId: emp.id,
      paymentDate: String(body.paymentDate),
      type: body.type === 'ADVANCE' ? 'ADVANCE' : 'SALARY',
      amount: Number(body.amount),
      notes: body.notes ? String(body.notes) : null,
      employee: { id: emp.id, fullName: emp.fullName, designation: emp.designation },
    };
    state.employeePayments.unshift(pay);
    return pay as T;
  }
  if (path.startsWith('/employees/') && method === 'PATCH') {
    const empId = path.split('/')[2];
    const emp = state.employees.find((e) => e.id === empId);
    if (!emp) throw new Error('Employee not found.');
    if (body.isActive !== undefined) emp.isActive = Boolean(body.isActive);
    if (body.monthlySalary !== undefined) emp.monthlySalary = Number(body.monthlySalary);
    if (body.designation !== undefined) emp.designation = String(body.designation);
    return emp as T;
  }

  if (path === '/reports/summary' && method === 'GET') {
    return computeSummary() as T;
  }

  if (path === '/users' && method === 'GET') {
    return state.users.map((u) => ({
      ...u,
      hasCustomPermissions: false,
      permissions: ALL_PERMISSIONS,
    })) as T;
  }
  if (path === '/users/permissions' && method === 'GET') {
    return ALL_PERMISSIONS.map((key) => ({ key, description: key })) as T;
  }
  if (path.startsWith('/users/') && path.endsWith('/permissions') && method === 'PATCH') {
    const userId = path.split('/')[2];
    const perms = Array.isArray(body.permissions) ? (body.permissions as string[]) : ALL_PERMISSIONS;
    return { id: userId, hasCustomPermissions: Array.isArray(body.permissions), permissions: perms } as T;
  }
  if (path.startsWith('/sales/') && path.endsWith('/void') && method === 'POST') {
    const saleId = path.split('/')[2];
    const rec = state.sales.find((s) => s.sale?.id === saleId);
    state.sales = state.sales.filter((s) => s.sale?.id !== saleId);
    addAudit(
      'SALE_REVERSED',
      'Sale',
      saleId,
      { reason: body.reason },
      rec?.sale ? { totalAmount: rec.sale.totalAmount, litres: rec.sale.litres } : null
    );
    return { id: saleId, isVoided: true, message: 'Fuel sale reversed in demo session.' } as T;
  }
  if (path.startsWith('/sales/') && method === 'PATCH') {
    const saleId = path.split('/')[2];
    const rec = state.sales.find((s) => s.sale?.id === saleId);
    if (!rec || !rec.sale) throw new Error('Fuel sale not found.');
    const oldAmount = Number(rec.sale.totalAmount);
    const oldLitres = Number(rec.sale.litres);
    const oldMode = rec.sale.paymentMode;
    const closing = Number(body.closingReading);
    const testLitres = Number(body.testLitres ?? 0);
    const sold = closing - Number(rec.openingReading) - testLitres;
    if (sold <= 0) throw new Error('Closing meter must exceed opening + test litres.');
    rec.closingReading = closing;
    rec.testLitres = testLitres;
    rec.soldLitres = sold;
    rec.sale.litres = sold;
    rec.sale.paymentMode = body.paymentMode === 'CREDIT' ? 'CREDIT' : 'CASH';
    rec.sale.totalAmount = sold * Number(rec.sale.pricePerLitre);
    rec.sale.editedByName = state.user.fullName;
    rec.sale.editedByUsername = state.user.username;
    rec.sale.editedAt = new Date().toISOString();
    rec.sale.editReason = String(body.reason || 'Edited');
    addAudit(
      'SALE_EDITED',
      'Sale',
      saleId,
      {
        litres: sold,
        totalAmount: rec.sale.totalAmount,
        paymentMode: rec.sale.paymentMode,
        reason: rec.sale.editReason,
      },
      { litres: oldLitres, totalAmount: oldAmount, paymentMode: oldMode }
    );
    return rec.sale as T;
  }
  if (path.startsWith('/expenses/') && path.endsWith('/void') && method === 'POST') {
    const expId = path.split('/')[2];
    const exp = state.expenses.find((e) => e.id === expId);
    state.expenses = state.expenses.filter((e) => e.id !== expId);
    addAudit(
      'EXPENSE_REVERSED',
      'Expense',
      expId,
      { reason: body.reason },
      exp ? { amount: exp.amount, paidTo: exp.paidTo } : null
    );
    return { id: expId, isVoided: true, message: 'Expense reversed in demo session.' } as T;
  }
  if (path.startsWith('/expenses/') && method === 'PATCH') {
    const expId = path.split('/')[2];
    const exp = state.expenses.find((e) => e.id === expId);
    if (!exp) throw new Error('Expense not found.');
    const oldAmount = Number(exp.amount);
    const oldCategory = exp.category;
    const oldPaidTo = exp.paidTo;
    exp.category = (body.category as ExpenseApi['category']) || exp.category;
    exp.amount = Number(body.amount);
    exp.paidTo = String(body.paidTo);
    exp.notes = body.notes ? String(body.notes) : null;
    exp.editedByName = state.user.fullName;
    exp.editedByUsername = state.user.username;
    exp.editedAt = new Date().toISOString();
    exp.editReason = String(body.reason || 'Edited');
    addAudit(
      'EXPENSE_EDITED',
      'Expense',
      expId,
      { category: exp.category, amount: exp.amount, paidTo: exp.paidTo, reason: exp.editReason },
      { category: oldCategory, amount: oldAmount, paidTo: oldPaidTo }
    );
    return exp as T;
  }
  if (path.startsWith('/pos/sales/') && path.endsWith('/void') && method === 'POST') {
    const posId = path.split('/')[3];
    const ps = state.shopSales.find((p) => p.id === posId);
    state.shopSales = state.shopSales.filter((p) => p.id !== posId);
    addAudit(
      'POS_SALE_REVERSED',
      'ShopSale',
      posId,
      { reason: body.reason },
      ps ? { totalAmount: ps.totalAmount, quantity: ps.quantity } : null
    );
    return { id: posId, isVoided: true, message: 'POS sale reversed in demo session.' } as T;
  }
  if (path.startsWith('/pos/sales/') && method === 'PATCH') {
    const posId = path.split('/')[3];
    const ps = state.shopSales.find((p) => p.id === posId);
    if (!ps) throw new Error('POS sale not found.');
    const oldQty = ps.quantity;
    const oldAmount = Number(ps.totalAmount);
    ps.quantity = Number(body.quantity);
    ps.paymentMode = body.paymentMode === 'CREDIT' ? 'CREDIT' : 'CASH';
    ps.totalAmount = ps.quantity * Number(ps.unitPrice);
    ps.editedByName = state.user.fullName;
    ps.editedByUsername = state.user.username;
    ps.editedAt = new Date().toISOString();
    ps.editReason = String(body.reason || 'Edited');
    addAudit(
      'POS_SALE_EDITED',
      'ShopSale',
      posId,
      { quantity: ps.quantity, totalAmount: ps.totalAmount, reason: ps.editReason },
      { quantity: oldQty, totalAmount: oldAmount }
    );
    return ps as T;
  }
  if (path.startsWith('/credit/transactions/') && path.endsWith('/void') && method === 'POST') {
    const txId = path.split('/')[3];
    const tx = state.creditTxs.find((c) => c.id === txId);
    state.creditTxs = state.creditTxs.filter((c) => c.id !== txId);
    addAudit(
      'CREDIT_COLLECTION_REVERSED',
      'CreditTransaction',
      txId,
      { reason: body.reason },
      tx ? { amount: tx.amount, referenceNo: tx.referenceNo } : null
    );
    return { id: txId, isVoided: true, message: 'Receipt reversed in demo session.' } as T;
  }
  if (path.startsWith('/credit/transactions/') && method === 'PATCH') {
    const txId = path.split('/')[3];
    const tx = state.creditTxs.find((c) => c.id === txId);
    if (!tx) throw new Error('Receipt not found.');
    const oldAmount = Number(tx.amount);
    const oldRef = tx.referenceNo;
    tx.amount = Number(body.amount);
    tx.referenceNo = String(body.referenceNo);
    tx.notes = body.notes ? String(body.notes) : null;
    tx.editedByName = state.user.fullName;
    tx.editedByUsername = state.user.username;
    tx.editedAt = new Date().toISOString();
    tx.editReason = String(body.reason || 'Edited');
    addAudit(
      'CREDIT_COLLECTION_EDITED',
      'CreditTransaction',
      txId,
      { amount: tx.amount, referenceNo: tx.referenceNo, reason: tx.editReason },
      { amount: oldAmount, referenceNo: oldRef }
    );
    return tx as T;
  }
  if (path.startsWith('/shifts/') && path.endsWith('/reopen') && method === 'POST') {
    const shiftId = path.split('/')[2];
    const s = state.shifts.find((x) => x.id === shiftId);
    if (!s) throw new Error('Shift not found.');
    s.status = 'OPEN';
    s.closedAt = null;
    s.closingCash = 0;
    s.shortageOrExcess = 0;
    return s as T;
  }
  if (path === '/users' && method === 'POST') {
    const created: UserAccountApi = {
      id: `user-${Date.now()}`,
      username: String(body.username),
      fullName: String(body.fullName),
      isActive: true,
      stationId: state.station.id,
      role: (body.roleName as RoleName) || 'cashier',
      createdAt: new Date().toISOString(),
    };
    state.users.push(created);
    return created as T;
  }
  if (path.startsWith('/users/') && path.endsWith('/status') && method === 'PATCH') {
    const userId = path.split('/')[2];
    const u = state.users.find((x) => x.id === userId);
    if (!u) throw new Error('User not found.');
    u.isActive = Boolean(body.isActive);
    return u as T;
  }
  if (path.startsWith('/users/') && path.endsWith('/password') && method === 'PATCH') {
    const userId = path.split('/')[2];
    const u = state.users.find((x) => x.id === userId);
    if (!u) throw new Error('User not found.');
    return { message: `Password reset for ${u.username}.` } as T;
  }

  if (path === '/inventory/dips' && method === 'GET') {
    return state.tankDips as T;
  }
  if (path === '/inventory/dips' && method === 'POST') {
    const tank = state.tanks.find((t) => t.id === body.tankId);
    if (!tank) throw new Error('Tank not found.');
    const physicalLitres = Number(body.physicalLitres);
    const systemLitres = Number(tank.currentStock);
    const created: TankDipApi = {
      id: `dip-${Date.now()}`,
      tankId: tank.id,
      dipDate: String(body.dipDate),
      physicalLitres,
      systemLitres,
      varianceLitres: Number((physicalLitres - systemLitres).toFixed(3)),
      notes: body.notes ? String(body.notes) : null,
      createdAt: new Date().toISOString(),
      tank: { id: tank.id, name: tank.name },
      recordedBy: { id: state.user.id, fullName: state.user.fullName, username: state.user.username },
    };
    state.tankDips.unshift(created);
    return created as T;
  }

  if (path === '/pos/products' && method === 'GET') {
    return state.shopProducts as T;
  }
  if (path === '/pos/products' && method === 'POST') {
    const created: ShopProductApi = {
      id: `pos-${Date.now()}`,
      name: String(body.name),
      category: String(body.category || 'LUBRICANT'),
      unitPrice: Number(body.unitPrice),
      stockQty: Number(body.stockQty),
      isActive: true,
    };
    state.shopProducts.push(created);
    return created as T;
  }
  if (path.startsWith('/pos/products/') && path.endsWith('/restock') && method === 'POST') {
    const pid = path.split('/')[3];
    const prod = state.shopProducts.find((p) => p.id === pid);
    if (!prod) throw new Error('POS item not found.');
    prod.stockQty += Number(body.addQty);
    if (body.unitPrice !== undefined) prod.unitPrice = Number(body.unitPrice);
    return prod as T;
  }
  if (path === '/pos/sales' && method === 'GET') {
    return state.shopSales as T;
  }
  if (path === '/pos/sales' && method === 'POST') {
    const prod = state.shopProducts.find((p) => p.id === body.productId);
    if (!prod) throw new Error('POS item not found.');
    const qty = Number(body.quantity);
    if (prod.stockQty < qty) throw new Error(`Insufficient stock for ${prod.name}.`);
    prod.stockQty -= qty;
    const unitPrice = Number(prod.unitPrice);
    const totalAmount = unitPrice * qty;
    const mode = body.paymentMode === 'CREDIT' ? 'CREDIT' : 'CASH';
    if (mode === 'CREDIT') {
      const cust = state.customers.find((c) => c.id === body.customerId);
      if (!cust) throw new Error('Select a customer for credit POS sale.');
      cust.currentBalance = Number(cust.currentBalance) + totalAmount;
    }
    const openShift = state.shifts.find((s) => s.status === 'OPEN');
    if (openShift) {
      openShift.totalSales = Number(openShift.totalSales) + totalAmount;
      if (mode === 'CASH') {
        openShift.cashSales = Number(openShift.cashSales) + totalAmount;
        openShift.expectedCash = Number(openShift.expectedCash) + totalAmount;
      } else {
        openShift.creditSales = Number(openShift.creditSales) + totalAmount;
      }
    }
    const sale: ShopSaleApi = {
      id: `psale-${Date.now()}`,
      productId: prod.id,
      saleDate: String(body.saleDate),
      quantity: qty,
      unitPrice,
      totalAmount,
      paymentMode: mode,
      customerId: mode === 'CREDIT' ? String(body.customerId) : null,
      createdAt: new Date().toISOString(),
      product: { id: prod.id, name: prod.name, category: prod.category },
      soldBy: { id: state.user.id, fullName: state.user.fullName, username: state.user.username },
    };
    state.shopSales.unshift(sale);
    return sale as T;
  }

  throw new Error(`Demo endpoint not implemented: ${method} ${path}`);
}

export function generateDemoCsv(path: string): string {
  if (path.includes('expenses')) {
    const rows = [
      ['Date', 'Category', 'Paid To', 'Amount (PKR)', 'Notes'].join(','),
      ...state.expenses.map((e) =>
        [e.expenseDate, e.category, `"${e.paidTo}"`, e.amount, `"${e.notes ?? ''}"`].join(',')
      ),
    ];
    return rows.join('\n');
  }
  const rows = [
    ['Date', 'Nozzle', 'Opening', 'Closing', 'Sold Litres', 'Mode', 'Total (PKR)'].join(','),
    ...state.sales.map((s) =>
      [
        s.readingDate,
        `"${s.nozzle.name}"`,
        s.openingReading,
        s.closingReading,
        s.soldLitres,
        s.sale?.paymentMode ?? 'CASH',
        s.sale?.totalAmount ?? 0,
      ].join(',')
    ),
  ];
  return rows.join('\n');
}
