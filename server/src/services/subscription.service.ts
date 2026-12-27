import {
  BillingCycle,
  InvoiceStatus,
  NotificationType,
  PlanTier,
  SubPaymentMethod,
  SubPaymentStatus,
  SubscriptionStatus,
} from '@prisma/client';
import { prisma } from '../db/prisma.js';
import type { AuthenticatedUser } from '../middleware/auth.js';
import type { AuthenticatedDeveloper } from '../middleware/devAuth.js';
import { AppError } from '../middleware/errorHandler.js';
import { toNumber } from '../utils/calculations.js';

export const DEFAULT_NO_SUBSCRIPTION_MAX_USERS = 10;

export interface StationSubscriptionSnapshot {
  hasSubscription: boolean;
  planCode: PlanTier | 'PREMIUM';
  planName: string;
  monthlyPricePkr: number;
  maxUsers: number;
  includedFeatures: string[];
  status: SubscriptionStatus;
  isInstallationActive: boolean;
  currentPeriodEnd: string | null;
  daysRemaining: number | null;
  unreadNotifications: number;
}

export async function listSubscriptionPlans() {
  return prisma.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: { monthlyPricePkr: 'asc' },
  });
}

export async function getStationSubscriptionSnapshot(
  stationId: string
): Promise<StationSubscriptionSnapshot> {
  const [installation, unreadNotifications] = await Promise.all([
    prisma.stationInstallation.findUnique({
      where: { stationId },
      include: {
        featureFlags: true,
        subscription: { include: { plan: true } },
      },
    }),
    prisma.tenantNotification.count({
      where: { stationId, isRead: false },
    }),
  ]);

  if (!installation || !installation.subscription) {
    return {
      hasSubscription: false,
      planCode: 'PREMIUM',
      planName: 'Default Access',
      monthlyPricePkr: 0,
      maxUsers: DEFAULT_NO_SUBSCRIPTION_MAX_USERS,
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
      status: installation?.subscriptionStatus ?? SubscriptionStatus.ACTIVE,
      isInstallationActive: installation ? installation.isActive : true,
      currentPeriodEnd: null,
      daysRemaining: null,
      unreadNotifications,
    };
  }

  const sub = installation.subscription;
  const planFeatures = Array.isArray(sub.plan.includedFeatures)
    ? (sub.plan.includedFeatures as string[])
    : [];

  // Apply explicit per-installation feature flag overrides
  const flagMap = new Map(installation.featureFlags.map((f) => [f.featureKey, f.isEnabled]));
  const effectiveFeatures = planFeatures.filter((key) => flagMap.get(key) !== false);
  for (const [key, enabled] of flagMap.entries()) {
    if (enabled && !effectiveFeatures.includes(key)) {
      effectiveFeatures.push(key);
    }
  }

  const msLeft = sub.currentPeriodEnd.getTime() - Date.now();
  const daysRemaining = Math.ceil(msLeft / (1000 * 60 * 60 * 24));

  return {
    hasSubscription: true,
    planCode: sub.plan.code,
    planName: sub.plan.name,
    monthlyPricePkr:
      sub.customMonthlyPricePkr !== null
        ? toNumber(sub.customMonthlyPricePkr)
        : toNumber(sub.plan.monthlyPricePkr),
    maxUsers: sub.plan.maxUsers,
    includedFeatures: effectiveFeatures,
    status: sub.status,
    isInstallationActive: installation.isActive,
    currentPeriodEnd: sub.currentPeriodEnd.toISOString(),
    daysRemaining,
    unreadNotifications,
  };
}

export async function assertStationSubscriptionActive(stationId: string): Promise<void> {
  const installation = await prisma.stationInstallation.findUnique({
    where: { stationId },
    include: { subscription: true },
  });

  if (!installation) return;

  if (!installation.isActive || installation.subscriptionStatus === SubscriptionStatus.SUSPENDED) {
    throw new AppError(
      'This petrol station subscription is currently suspended. Please renew your plan or contact FUELFLOW support.',
      403,
      'SUBSCRIPTION_SUSPENDED'
    );
  }

  const sub = installation.subscription;
  if (sub && sub.status === SubscriptionStatus.SUSPENDED) {
    throw new AppError(
      'Your monthly FUELFLOW subscription has expired and is suspended. Please submit renewal payment to reactivate.',
      403,
      'SUBSCRIPTION_SUSPENDED'
    );
  }
}

export async function assignPlanToInstallation(
  dev: AuthenticatedDeveloper,
  installationId: string,
  input: {
    planCode: PlanTier;
    status?: SubscriptionStatus;
    periodDays?: number;
    graceDays?: number;
    autoSuspend?: boolean;
    customMonthlyPricePkr?: number | null;
    billingCycle?: BillingCycle;
  }
) {
  const [installation, plan] = await Promise.all([
    prisma.stationInstallation.findUnique({ where: { id: installationId } }),
    prisma.subscriptionPlan.findUnique({ where: { code: input.planCode } }),
  ]);

  if (!installation) {
    throw new AppError('Station installation not found.', 404, 'INSTALLATION_NOT_FOUND');
  }
  if (!plan) {
    throw new AppError('Subscription plan not found.', 404, 'PLAN_NOT_FOUND');
  }

  const periodEnd = new Date();
  periodEnd.setDate(periodEnd.getDate() + (input.periodDays ?? 30));
  const nextStatus = input.status ?? SubscriptionStatus.ACTIVE;

  return prisma.$transaction(async (tx) => {
    const sub = await tx.tenantSubscription.upsert({
      where: { installationId: installation.id },
      update: {
        planId: plan.id,
        status: nextStatus,
        currentPeriodEnd: periodEnd,
        ...(input.graceDays !== undefined ? { graceDays: input.graceDays } : {}),
        ...(input.autoSuspend !== undefined ? { autoSuspend: input.autoSuspend } : {}),
        ...(input.customMonthlyPricePkr !== undefined
          ? { customMonthlyPricePkr: input.customMonthlyPricePkr }
          : {}),
        ...(input.billingCycle !== undefined ? { billingCycle: input.billingCycle } : {}),
      },
      create: {
        installationId: installation.id,
        planId: plan.id,
        status: nextStatus,
        startDate: new Date(),
        currentPeriodEnd: periodEnd,
        graceDays: input.graceDays ?? 5,
        autoSuspend: input.autoSuspend ?? true,
        customMonthlyPricePkr: input.customMonthlyPricePkr ?? null,
        billingCycle: input.billingCycle ?? BillingCycle.MONTHLY,
      },
      include: { plan: true },
    });

    await tx.stationInstallation.update({
      where: { id: installation.id },
      data: {
        subscriptionStatus: nextStatus,
        isActive: nextStatus !== SubscriptionStatus.SUSPENDED,
      },
    });

    if (installation.stationId) {
      await tx.tenantNotification.create({
        data: {
          stationId: installation.stationId,
          title: `Subscription Updated: ${plan.name}`,
          message: `Your station is on the ${plan.name} (PKR ${toNumber(plan.monthlyPricePkr).toLocaleString()}/month), valid until ${periodEnd.toISOString().slice(0, 10)}.`,
          type: NotificationType.SYSTEM,
        },
      });
    }

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'SUBSCRIPTION_PLAN_ASSIGNED',
        entityType: 'TenantSubscription',
        entityId: sub.id,
        details: { installationId: installation.id, planCode: plan.code, status: nextStatus },
      },
    });

    return sub;
  });
}

export async function generateSubscriptionInvoice(
  dev: AuthenticatedDeveloper,
  input: {
    installationId: string;
    billingMonth: string;
    dueDays?: number;
    amountPkr?: number;
    creditAdjustmentPkr?: number;
    notes?: string;
  }
) {
  const installation = await prisma.stationInstallation.findUnique({
    where: { id: input.installationId },
    include: { subscription: { include: { plan: true } } },
  });
  if (!installation || !installation.subscription) {
    throw new AppError(
      'Assign a subscription plan to this station before generating an invoice.',
      400,
      'SUBSCRIPTION_NOT_FOUND'
    );
  }

  const existingActive = await prisma.subscriptionInvoice.findFirst({
    where: {
      installationId: installation.id,
      billingMonth: input.billingMonth,
      status: { not: InvoiceStatus.VOID },
    },
  });
  if (existingActive) {
    throw new AppError(
      `An active invoice (${existingActive.invoiceNo}) already exists for ${input.billingMonth}.`,
      409,
      'DUPLICATE_INVOICE'
    );
  }

  const plan = installation.subscription.plan;
  const sub = installation.subscription;
  const [yr, mo] = input.billingMonth.split('-').map(Number);
  const periodStart = new Date(Date.UTC(yr, mo - 1, 1));
  const periodEnd = new Date(Date.UTC(yr, mo, 0));
  const dueDate = new Date();
  dueDate.setDate(dueDate.getDate() + (input.dueDays ?? sub.dueDays ?? 7));
  const invoiceNo = `INV-${input.billingMonth.replace('-', '')}-${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
  const amountPkr =
    input.amountPkr !== undefined
      ? input.amountPkr
      : toNumber(sub.customMonthlyPricePkr ?? plan.monthlyPricePkr);
  const creditAdjustmentPkr = input.creditAdjustmentPkr ?? 0;

  return prisma.$transaction(async (tx) => {
    const invoice = await tx.subscriptionInvoice.create({
      data: {
        invoiceNo,
        installationId: installation.id,
        planId: plan.id,
        billingMonth: input.billingMonth,
        billingPeriodStart: periodStart,
        billingPeriodEnd: periodEnd,
        issueDate: new Date(),
        amountPkr,
        creditAdjustmentPkr,
        dueDate,
        status: InvoiceStatus.UNPAID,
        notes: input.notes ?? `${plan.name} — ${input.billingMonth}`,
      },
      include: {
        installation: { select: { id: true, name: true, installationCode: true } },
        plan: { select: { code: true, name: true } },
      },
    });

    if (installation.stationId) {
      await tx.tenantNotification.create({
        data: {
          stationId: installation.stationId,
          title: `New Monthly Invoice (${invoice.invoiceNo})`,
          message: `Invoice for ${input.billingMonth} (${plan.name}) of PKR ${amountPkr.toLocaleString()} is due on ${dueDate.toISOString().slice(0, 10)}.`,
          type: NotificationType.EXPIRY_WARNING,
        },
      });
    }

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'SUBSCRIPTION_INVOICE_CREATED',
        entityType: 'SubscriptionInvoice',
        entityId: invoice.id,
        details: { invoiceNo: invoice.invoiceNo, amountPkr: toNumber(invoice.amountPkr) },
      },
    });

    return invoice;
  });
}

export async function listAllSubscriptionsForDev() {
  return prisma.tenantSubscription.findMany({
    orderBy: { currentPeriodEnd: 'asc' },
    include: {
      plan: true,
      installation: {
        include: {
          client: { select: { id: true, name: true, contactName: true, contactPhone: true, contactEmail: true } },
          station: { select: { id: true, code: true, name: true } },
        },
      },
    },
  });
}

export async function listAllInvoicesForDev(filters: {
  clientId?: string;
  month?: string;
  year?: string;
  status?: InvoiceStatus;
} = {}) {
  return prisma.subscriptionInvoice.findMany({
    where: {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.month && filters.year
        ? { billingMonth: `${filters.year}-${filters.month.padStart(2, '0')}` }
        : filters.year
          ? { billingMonth: { startsWith: `${filters.year}-` } }
          : filters.month
            ? { billingMonth: { endsWith: `-${filters.month.padStart(2, '0')}` } }
            : {}),
      ...(filters.clientId ? { installation: { clientId: filters.clientId } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 200,
    include: {
      plan: { select: { code: true, name: true } },
      installation: {
        select: {
          id: true,
          name: true,
          installationCode: true,
          client: { select: { id: true, name: true, contactPhone: true, contactEmail: true } },
        },
      },
      payments: { orderBy: { createdAt: 'desc' } },
    },
  });
}

export async function updateInvoiceForDev(
  dev: AuthenticatedDeveloper,
  invoiceId: string,
  input: {
    status?: InvoiceStatus;
    amountPkr?: number;
    creditAdjustmentPkr?: number;
    dueDate?: string;
    paidAt?: string | null;
    paymentMethod?: SubPaymentMethod | null;
    paymentReference?: string | null;
    notes?: string | null;
  }
) {
  const existing = await prisma.subscriptionInvoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');
  }
  if (existing.status === InvoiceStatus.VOID) {
    throw new AppError('Voided invoices cannot be edited.', 400, 'INVOICE_VOIDED');
  }

  return prisma.$transaction(async (tx) => {
    const nextStatus = input.status ?? existing.status;
    const resolvedPaidAt =
      nextStatus === InvoiceStatus.PAID
        ? input.paidAt
          ? new Date(input.paidAt)
          : existing.paidAt ?? new Date()
        : input.status && input.status !== InvoiceStatus.PAID
          ? null
          : existing.paidAt;

    const updated = await tx.subscriptionInvoice.update({
      where: { id: existing.id },
      data: {
        ...(input.status !== undefined ? { status: input.status } : {}),
        ...(input.amountPkr !== undefined ? { amountPkr: input.amountPkr } : {}),
        ...(input.creditAdjustmentPkr !== undefined
          ? { creditAdjustmentPkr: input.creditAdjustmentPkr }
          : {}),
        ...(input.dueDate !== undefined ? { dueDate: new Date(input.dueDate) } : {}),
        ...(input.paymentMethod !== undefined ? { paymentMethod: input.paymentMethod } : {}),
        ...(input.paymentReference !== undefined ? { paymentReference: input.paymentReference } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        paidAt: resolvedPaidAt,
      },
      include: {
        plan: { select: { code: true, name: true } },
        installation: {
          select: {
            id: true,
            name: true,
            installationCode: true,
            client: { select: { id: true, name: true, contactPhone: true } },
          },
        },
        payments: true,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'SUBSCRIPTION_INVOICE_UPDATED',
        entityType: 'SubscriptionInvoice',
        entityId: updated.id,
        details: {
          invoiceNo: updated.invoiceNo,
          previousStatus: existing.status,
          newStatus: updated.status,
          amountPkr: toNumber(updated.amountPkr),
          creditAdjustmentPkr: toNumber(updated.creditAdjustmentPkr),
        },
      },
    });

    return updated;
  });
}

export async function voidOrDeleteInvoiceForDev(
  dev: AuthenticatedDeveloper,
  invoiceId: string,
  reason: string
) {
  const existing = await prisma.subscriptionInvoice.findUnique({ where: { id: invoiceId } });
  if (!existing) {
    throw new AppError('Invoice not found.', 404, 'INVOICE_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const voided = await tx.subscriptionInvoice.update({
      where: { id: existing.id },
      data: {
        status: InvoiceStatus.VOID,
        voidReason: reason,
      },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'SUBSCRIPTION_INVOICE_VOIDED',
        entityType: 'SubscriptionInvoice',
        entityId: voided.id,
        details: { invoiceNo: voided.invoiceNo, reason },
      },
    });

    return voided;
  });
}

export async function updateInstallationBillingConfig(
  dev: AuthenticatedDeveloper,
  installationId: string,
  input: {
    customMonthlyPricePkr?: number | null;
    billingCycle?: BillingCycle;
    billingDay?: number;
    dueDays?: number;
    startDate?: string;
    nextBillingDate?: string | null;
    reminderDaysBefore?: number;
    reminderDaysAfter?: number;
  }
) {
  const sub = await prisma.tenantSubscription.findUnique({ where: { installationId } });
  if (!sub) {
    throw new AppError('Subscription not found for this installation.', 404, 'SUBSCRIPTION_NOT_FOUND');
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.tenantSubscription.update({
      where: { id: sub.id },
      data: {
        ...(input.customMonthlyPricePkr !== undefined
          ? { customMonthlyPricePkr: input.customMonthlyPricePkr }
          : {}),
        ...(input.billingCycle !== undefined ? { billingCycle: input.billingCycle } : {}),
        ...(input.billingDay !== undefined ? { billingDay: input.billingDay } : {}),
        ...(input.dueDays !== undefined ? { dueDays: input.dueDays } : {}),
        ...(input.startDate !== undefined ? { startDate: new Date(input.startDate) } : {}),
        ...(input.nextBillingDate !== undefined
          ? { nextBillingDate: input.nextBillingDate ? new Date(input.nextBillingDate) : null }
          : {}),
        ...(input.reminderDaysBefore !== undefined
          ? { reminderDaysBefore: input.reminderDaysBefore }
          : {}),
        ...(input.reminderDaysAfter !== undefined
          ? { reminderDaysAfter: input.reminderDaysAfter }
          : {}),
      },
      include: { plan: true },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'BILLING_CONFIG_UPDATED',
        entityType: 'TenantSubscription',
        entityId: updated.id,
        details: input,
      },
    });

    return updated;
  });
}

export async function getBillingSettings() {
  return prisma.billingSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });
}

export async function updateBillingSettings(
  dev: AuthenticatedDeveloper,
  input: {
    autoGenerateEnabled?: boolean;
    defaultDueDays?: number;
    reminderDaysBefore?: number;
    reminderDaysAfter?: number;
    paymentInstructions?: string;
    supportEmail?: string | null;
    supportPhone?: string | null;
  }
) {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.billingSettings.upsert({
      where: { id: 'default' },
      update: input,
      create: { id: 'default', ...input },
    });

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'GLOBAL_BILLING_SETTINGS_UPDATED',
        entityType: 'BillingSettings',
        entityId: 'default',
        details: input,
      },
    });

    return updated;
  });
}

export async function getClientBillingOverview(stationId: string) {
  const [subscription, billingSettings, invoices] = await Promise.all([
    getStationSubscriptionSnapshot(stationId),
    getBillingSettings(),
    listClientInvoices(stationId),
  ]);

  const installation = await prisma.stationInstallation.findUnique({
    where: { stationId },
    include: { subscription: true },
  });

  const effectiveMonthlyPricePkr = installation?.subscription?.customMonthlyPricePkr
    ? toNumber(installation.subscription.customMonthlyPricePkr)
    : subscription.monthlyPricePkr;

  const paymentHistory = invoices.flatMap((inv) =>
    inv.payments.map((p) => ({
      id: p.id,
      invoiceId: inv.id,
      amountPkr: inv.amountPkr,
      paymentMethod: p.paymentMethod,
      referenceNo: p.referenceNo,
      status: p.status,
      rejectionReason: p.rejectionReason,
      verifiedAt: p.verifiedAt ? p.verifiedAt.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
      invoice: { invoiceNo: inv.invoiceNo, billingMonth: inv.billingMonth },
    }))
  );

  return {
    subscription: {
      ...subscription,
      monthlyPricePkr: effectiveMonthlyPricePkr,
      billingCycle: installation?.subscription?.billingCycle ?? BillingCycle.MONTHLY,
      nextBillingDate: installation?.subscription?.nextBillingDate?.toISOString() ?? null,
    },
    billingSettings: {
      paymentInstructions: billingSettings.paymentInstructions,
      supportEmail: billingSettings.supportEmail,
      supportPhone: billingSettings.supportPhone,
    },
    invoices,
    paymentHistory,
  };
}

export async function listClientInvoices(stationId: string) {
  const installation = await prisma.stationInstallation.findUnique({
    where: { stationId },
    select: { id: true },
  });
  if (!installation) return [];

  return prisma.subscriptionInvoice.findMany({
    where: { installationId: installation.id },
    orderBy: { createdAt: 'desc' },
    include: {
      plan: { select: { code: true, name: true } },
      payments: { orderBy: { createdAt: 'desc' } },
    },
  });
}

export async function submitClientSubscriptionPayment(
  user: AuthenticatedUser,
  input: {
    invoiceId: string;
    paymentMethod: SubPaymentMethod;
    referenceNo: string;
    proofNotes?: string;
  }
) {
  const installation = await prisma.stationInstallation.findUnique({
    where: { stationId: user.stationId },
  });
  if (!installation) {
    throw new AppError('Station installation not linked.', 404, 'INSTALLATION_NOT_FOUND');
  }

  const invoice = await prisma.subscriptionInvoice.findFirst({
    where: { id: input.invoiceId, installationId: installation.id },
  });
  if (!invoice) {
    throw new AppError('Invoice not found for your station.', 404, 'INVOICE_NOT_FOUND');
  }
  if (invoice.status === InvoiceStatus.PAID || invoice.status === InvoiceStatus.VOID) {
    throw new AppError('This invoice is already settled.', 400, 'INVOICE_ALREADY_SETTLED');
  }

  return prisma.$transaction(async (tx) => {
    const payment = await tx.subscriptionPayment.create({
      data: {
        invoiceId: invoice.id,
        amountPkr: invoice.amountPkr,
        paymentMethod: input.paymentMethod,
        referenceNo: input.referenceNo,
        proofNotes: input.proofNotes ?? null,
        status: SubPaymentStatus.PENDING,
      },
    });

    await tx.subscriptionInvoice.update({
      where: { id: invoice.id },
      data: { status: InvoiceStatus.PENDING_VERIFICATION },
    });

    await tx.auditLog.create({
      data: {
        stationId: user.stationId,
        actorId: user.id,
        action: 'SUBSCRIPTION_PAYMENT_SUBMITTED',
        entityType: 'SubscriptionInvoice',
        entityId: invoice.id,
        newData: {
          invoiceNo: invoice.invoiceNo,
          paymentMethod: input.paymentMethod,
          referenceNo: input.referenceNo,
        },
      },
    });

    return payment;
  });
}

export async function verifySubscriptionPayment(
  dev: AuthenticatedDeveloper,
  paymentId: string,
  decision: 'VERIFIED' | 'REJECTED',
  rejectionReason?: string
) {
  const payment = await prisma.subscriptionPayment.findUnique({
    where: { id: paymentId },
    include: {
      invoice: {
        include: {
          installation: { include: { subscription: true } },
          plan: true,
        },
      },
    },
  });
  if (!payment) {
    throw new AppError('Subscription payment record not found.', 404, 'PAYMENT_NOT_FOUND');
  }
  if (payment.status !== SubPaymentStatus.PENDING) {
    throw new AppError('This payment has already been reviewed.', 409, 'PAYMENT_ALREADY_REVIEWED');
  }

  return prisma.$transaction(async (tx) => {
    const updatedPayment = await tx.subscriptionPayment.update({
      where: { id: payment.id },
      data: {
        status: decision === 'VERIFIED' ? SubPaymentStatus.VERIFIED : SubPaymentStatus.REJECTED,
        verifiedByDevId: dev.id,
        verifiedAt: new Date(),
        rejectionReason: decision === 'REJECTED' ? rejectionReason || 'Invalid payment reference' : null,
      },
    });

    const inst = payment.invoice.installation;

    if (decision === 'VERIFIED') {
      await tx.subscriptionInvoice.update({
        where: { id: payment.invoiceId },
        data: {
          status: InvoiceStatus.PAID,
          paidAt: new Date(),
          paymentMethod: payment.paymentMethod,
          paymentReference: payment.referenceNo,
        },
      });

      if (inst) {
        const baseDate =
          inst.subscription && inst.subscription.currentPeriodEnd > new Date()
            ? new Date(inst.subscription.currentPeriodEnd)
            : new Date();
        baseDate.setDate(baseDate.getDate() + 30);

        await tx.tenantSubscription.upsert({
          where: { installationId: inst.id },
          update: {
            planId: payment.invoice.planId,
            status: SubscriptionStatus.ACTIVE,
            currentPeriodEnd: baseDate,
          },
          create: {
            installationId: inst.id,
            planId: payment.invoice.planId,
            status: SubscriptionStatus.ACTIVE,
            startDate: new Date(),
            currentPeriodEnd: baseDate,
          },
        });

        await tx.stationInstallation.update({
          where: { id: inst.id },
          data: { subscriptionStatus: SubscriptionStatus.ACTIVE, isActive: true },
        });

        if (inst.stationId) {
          await tx.tenantNotification.create({
            data: {
              stationId: inst.stationId,
              title: `Payment Verified (${payment.invoice.invoiceNo})`,
              message: `Thank you! Your ${payment.invoice.plan.name} has been renewed until ${baseDate.toISOString().slice(0, 10)}.`,
              type: NotificationType.PAYMENT_VERIFIED,
            },
          });
        }
      }
    } else {
      await tx.subscriptionInvoice.update({
        where: { id: payment.invoiceId },
        data: { status: InvoiceStatus.UNPAID },
      });
    }

    await tx.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: decision === 'VERIFIED' ? 'SUBSCRIPTION_PAYMENT_VERIFIED' : 'SUBSCRIPTION_PAYMENT_REJECTED',
        entityType: 'SubscriptionPayment',
        entityId: payment.id,
        details: { invoiceNo: payment.invoice.invoiceNo, decision, rejectionReason },
      },
    });

    return updatedPayment;
  });
}

export async function runSubscriptionExpirySweep(dev?: AuthenticatedDeveloper) {
  const now = new Date();
  const subs = await prisma.tenantSubscription.findMany({
    where: {
      status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL, SubscriptionStatus.PAST_DUE] },
    },
    include: { installation: true, plan: true },
  });

  let markedPastDue = 0;
  let suspendedCount = 0;

  for (const sub of subs) {
    const expiryTime = sub.currentPeriodEnd.getTime();
    const graceEndTime = expiryTime + sub.graceDays * 24 * 60 * 60 * 1000;

    if (now.getTime() > graceEndTime && sub.autoSuspend) {
      await prisma.$transaction(async (tx) => {
        await tx.tenantSubscription.update({
          where: { id: sub.id },
          data: { status: SubscriptionStatus.SUSPENDED },
        });
        await tx.stationInstallation.update({
          where: { id: sub.installationId },
          data: { subscriptionStatus: SubscriptionStatus.SUSPENDED, isActive: false },
        });
        if (sub.installation.stationId) {
          await tx.tenantNotification.create({
            data: {
              stationId: sub.installation.stationId,
              title: 'Subscription Suspended',
              message: `Your ${sub.plan.name} expired on ${sub.currentPeriodEnd.toISOString().slice(0, 10)}. Please renew to restore access.`,
              type: NotificationType.SUSPENDED,
            },
          });
        }
      });
      suspendedCount += 1;
    } else if (now.getTime() > expiryTime && sub.status !== SubscriptionStatus.PAST_DUE) {
      await prisma.$transaction(async (tx) => {
        await tx.tenantSubscription.update({
          where: { id: sub.id },
          data: { status: SubscriptionStatus.PAST_DUE, lastNotifiedAt: now },
        });
        await tx.stationInstallation.update({
          where: { id: sub.installationId },
          data: { subscriptionStatus: SubscriptionStatus.PAST_DUE },
        });
        if (sub.installation.stationId) {
          await tx.tenantNotification.create({
            data: {
              stationId: sub.installation.stationId,
              title: 'Subscription Renewal Due',
              message: `Your ${sub.plan.name} period ended on ${sub.currentPeriodEnd.toISOString().slice(0, 10)}. You have ${sub.graceDays} grace day(s) before suspension.`,
              type: NotificationType.EXPIRY_WARNING,
            },
          });
        }
      });
      markedPastDue += 1;
    }
  }

  if (dev) {
    await prisma.developerAuditLog.create({
      data: {
        developerId: dev.id,
        action: 'SUBSCRIPTION_EXPIRY_SWEEP_RUN',
        entityType: 'TenantSubscription',
        entityId: 'sweep',
        details: { markedPastDue, suspendedCount },
      },
    });
  }

  return { checked: subs.length, markedPastDue, suspendedCount };
}

export async function getSaasRevenueReport() {
  const [subs, invoices, pendingPayments] = await Promise.all([
    prisma.tenantSubscription.findMany({ include: { plan: true } }),
    prisma.subscriptionInvoice.findMany(),
    prisma.subscriptionPayment.count({ where: { status: SubPaymentStatus.PENDING } }),
  ]);

  const activeSubs = subs.filter((s) => s.status === SubscriptionStatus.ACTIVE);
  const mrrPkr = activeSubs.reduce((sum, s) => sum + toNumber(s.plan.monthlyPricePkr), 0);
  const totalCollectedPkr = invoices
    .filter((i) => i.status === InvoiceStatus.PAID)
    .reduce((sum, i) => sum + toNumber(i.amountPkr), 0);
  const unpaidPkr = invoices
    .filter((i) => i.status === InvoiceStatus.UNPAID || i.status === InvoiceStatus.PENDING_VERIFICATION)
    .reduce((sum, i) => sum + toNumber(i.amountPkr), 0);

  return {
    mrrPkr,
    totalCollectedPkr,
    unpaidPkr,
    pendingVerifications: pendingPayments,
    counts: {
      active: activeSubs.length,
      trial: subs.filter((s) => s.status === SubscriptionStatus.TRIAL).length,
      pastDue: subs.filter((s) => s.status === SubscriptionStatus.PAST_DUE).length,
      suspended: subs.filter((s) => s.status === SubscriptionStatus.SUSPENDED).length,
    },
  };
}

export async function listClientNotifications(stationId: string) {
  return prisma.tenantNotification.findMany({
    where: { OR: [{ stationId }, { stationId: null }] },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
}

export async function markClientNotificationRead(stationId: string, notificationId: string) {
  const note = await prisma.tenantNotification.findFirst({
    where: { id: notificationId, stationId },
  });
  if (!note) throw new AppError('Notification not found.', 404, 'NOTIFICATION_NOT_FOUND');

  return prisma.tenantNotification.update({
    where: { id: note.id },
    data: { isRead: true },
  });
}
