import 'dotenv/config';
import { PlanTier, PrismaClient, SubscriptionStatus } from '@prisma/client';

const prisma = new PrismaClient();

const PERMISSIONS: Array<{ key: string; description: string }> = [
  { key: 'dashboard:view', description: 'View station dashboard KPIs' },
  { key: 'nozzle:view', description: 'View nozzles and current readings' },
  { key: 'nozzle:manage', description: 'Add or configure nozzles and status' },
  { key: 'nozzle:update_price', description: 'Update fuel sale price per litre' },
  { key: 'sales:view', description: 'View daily meter readings and sales' },
  { key: 'sales:create', description: 'Record meter readings and fuel sales' },
  { key: 'inventory:view', description: 'View tank stock levels and deliveries' },
  { key: 'inventory:record_delivery', description: 'Record bulk tanker fuel deliveries' },
  { key: 'inventory:adjust_stock', description: 'Apply manual tank stock adjustments' },
  { key: 'shift:view', description: 'View shifts and reconciliation' },
  { key: 'shift:open', description: 'Open a new cashier shift' },
  { key: 'shift:close', description: 'Close and reconcile an active shift' },
  { key: 'expense:view', description: 'View station expenses' },
  { key: 'expense:create', description: 'Record station expenses' },
  { key: 'credit:view', description: 'View customer credit accounts and ledger' },
  { key: 'credit:manage_customers', description: 'Create or update credit customer accounts' },
  { key: 'credit:record_payment', description: 'Record customer credit payments' },
  { key: 'supplier:view', description: 'View fuel suppliers and payables' },
  { key: 'supplier:manage', description: 'Manage suppliers and supplier payments' },
  { key: 'reports:view', description: 'View financial and operational reports' },
  { key: 'reports:export', description: 'Export reports to CSV' },
  { key: 'employee:view', description: 'View station employees' },
  { key: 'employee:manage', description: 'Manage station employees' },
  { key: 'user:view', description: 'View station user accounts' },
  { key: 'user:manage', description: 'Manage users, roles, and permissions' },
  { key: 'settings:view', description: 'View station settings' },
  { key: 'settings:manage', description: 'Modify station configuration' },
  { key: 'audit:view', description: 'View immutable financial audit trail' },
];

const ROLE_DEFINITIONS: Array<{
  name: string;
  description: string;
  permissionKeys: string[];
}> = [
  {
    name: 'admin',
    description: 'Full station administration, user/role management, and audit access',
    permissionKeys: PERMISSIONS.map((p) => p.key),
  },
  {
    name: 'manager',
    description: 'Operational management: pricing, deliveries, shifts, credit, suppliers, reports',
    permissionKeys: [
      'dashboard:view',
      'nozzle:view',
      'nozzle:manage',
      'nozzle:update_price',
      'sales:view',
      'sales:create',
      'inventory:view',
      'inventory:record_delivery',
      'inventory:adjust_stock',
      'shift:view',
      'shift:open',
      'shift:close',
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
      'settings:view',
      'audit:view',
    ],
  },
  {
    name: 'cashier',
    description: 'Frontline shift, meter reading, expense, and credit collection operations',
    permissionKeys: [
      'dashboard:view',
      'nozzle:view',
      'sales:view',
      'sales:create',
      'inventory:view',
      'shift:view',
      'shift:open',
      'shift:close',
      'expense:view',
      'expense:create',
      'credit:view',
      'credit:record_payment',
    ],
  },
];

async function main() {
  // 1. Initial petrol station (create-if-missing; never overwrite existing data)
  const station = await prisma.station.upsert({
    where: { code: 'STATION-01' },
    update: {},
    create: {
      code: 'STATION-01',
      name: 'FUELFLOW Expressway Service Station #01',
      city: 'Lahore',
      currency: 'PKR',
      isActive: true,
    },
  });

  // 2. Permissions (create-if-missing)
  const permissionMap = new Map<string, string>();
  for (const perm of PERMISSIONS) {
    const record = await prisma.permission.upsert({
      where: { key: perm.key },
      update: {},
      create: {
        key: perm.key,
        description: perm.description,
      },
    });
    permissionMap.set(record.key, record.id);
  }

  // 3. Default roles & role-permission mappings (create-if-missing)
  for (const roleDef of ROLE_DEFINITIONS) {
    const role = await prisma.role.upsert({
      where: { name: roleDef.name },
      update: {},
      create: {
        name: roleDef.name,
        description: roleDef.description,
      },
    });

    for (const permKey of roleDef.permissionKeys) {
      const permissionId = permissionMap.get(permKey);
      if (!permissionId) continue;

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId,
        },
      });
    }
  }

  // 4. Essential initial fuel products for STATION-01 (create-if-missing)
  const fuelProducts = [
    { code: 'PETROL', name: 'Petrol', pricePerLitre: '285.50' },
    { code: 'DIESEL', name: 'Diesel', pricePerLitre: '295.00' },
  ];

  for (const fp of fuelProducts) {
    await prisma.fuelProduct.upsert({
      where: {
        stationId_code: {
          stationId: station.id,
          code: fp.code,
        },
      },
      update: {},
      create: {
        stationId: station.id,
        code: fp.code,
        name: fp.name,
        pricePerLitre: fp.pricePerLitre,
        isActive: true,
      },
    });
  }

  // 5. Subscription Plans (Basic, Standard, Premium) — idempotent
  const plans: Array<{
    code: PlanTier;
    name: string;
    description: string;
    monthlyPricePkr: string;
    maxUsers: number;
    includedFeatures: string[];
  }> = [
    {
      code: PlanTier.BASIC,
      name: 'Basic Pump Plan',
      description: 'Core fuel sales, nozzles, underground tanks & dip, shifts, and expenses.',
      monthlyPricePkr: '5000.00',
      maxUsers: 3,
      includedFeatures: ['nozzles', 'inventory', 'shifts', 'sales', 'expenses'],
    },
    {
      code: PlanTier.STANDARD,
      name: 'Standard Station Plan',
      description: 'Basic features plus Customer Credit, Suppliers & Deliveries, and 8-in-1 Reports.',
      monthlyPricePkr: '10000.00',
      maxUsers: 8,
      includedFeatures: [
        'nozzles',
        'inventory',
        'shifts',
        'sales',
        'expenses',
        'credit',
        'suppliers',
        'reports',
      ],
    },
    {
      code: PlanTier.PREMIUM,
      name: 'Premium Enterprise Plan',
      description: 'Complete FUELFLOW ERP including POS & Lubricants, Employees & Payroll, and Audit Trail.',
      monthlyPricePkr: '15000.00',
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
    },
  ];

  for (const p of plans) {
    await prisma.subscriptionPlan.upsert({
      where: { code: p.code },
      update: {
        name: p.name,
        description: p.description,
        monthlyPricePkr: p.monthlyPricePkr,
        maxUsers: p.maxUsers,
        includedFeatures: p.includedFeatures,
      },
      create: {
        code: p.code,
        name: p.name,
        description: p.description,
        monthlyPricePkr: p.monthlyPricePkr,
        maxUsers: p.maxUsers,
        includedFeatures: p.includedFeatures,
        isActive: true,
      },
    });
  }

  // Ensure existing installations have a subscription so existing logins are never disrupted
  const premiumPlan = await prisma.subscriptionPlan.findUnique({ where: { code: PlanTier.PREMIUM } });
  if (premiumPlan) {
    const existingInstallations = await prisma.stationInstallation.findMany({
      include: { subscription: true },
    });
    const nextMonth = new Date();
    nextMonth.setDate(nextMonth.getDate() + 30);

    for (const inst of existingInstallations) {
      if (!inst.subscription) {
        await prisma.tenantSubscription.create({
          data: {
            installationId: inst.id,
            planId: premiumPlan.id,
            status: SubscriptionStatus.ACTIVE,
            startDate: new Date(),
            currentPeriodEnd: nextMonth,
            graceDays: 5,
            autoSuspend: true,
          },
        });
      }
    }
  }

  // Note: No default users with hardcoded passwords are created here.
  const [stationCount, roleCount, permCount, rolePermCount, productCount, userCount] =
    await Promise.all([
      prisma.station.count(),
      prisma.role.count(),
      prisma.permission.count(),
      prisma.rolePermission.count(),
      prisma.fuelProduct.count(),
      prisma.user.count(),
    ]);

  console.log('FUELFLOW seed completed (idempotent):', {
    stations: stationCount,
    roles: roleCount,
    permissions: permCount,
    rolePermissions: rolePermCount,
    fuelProducts: productCount,
    users: userCount,
  });
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
