import {
  BillingCycle,
  BillingEmailStatus,
  InvoiceStatus,
  NotificationType,
  PrismaClient,
  SubscriptionStatus,
} from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { toNumber } from '../utils/calculations.js';
import { sendBillingEmail, type EmailSendResult } from './email.service.js';
import { generateInvoicePdfBuffer } from './invoicePdf.service.js';

export const AUTO_BILLING_LOCK_ID = 74291043;

let billingSchedulerTimer: NodeJS.Timeout | null = null;
const activeBillingRuns = new Set<Promise<unknown>>();

function getCycleMonths(cycle: BillingCycle): number {
  if (cycle === BillingCycle.QUARTERLY) return 3;
  if (cycle === BillingCycle.YEARLY) return 12;
  return 1;
}

function addMonthsClamped(base: Date, months: number, billingDay: number): Date {
  const year = base.getUTCFullYear();
  const month = base.getUTCMonth() + months;
  const targetFirst = new Date(Date.UTC(year, month, 1));
  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetFirst.getUTCFullYear(), targetFirst.getUTCMonth() + 1, 0)
  ).getUTCDate();
  const clampedDay = Math.min(Math.max(1, billingDay), lastDayOfTargetMonth);
  return new Date(Date.UTC(targetFirst.getUTCFullYear(), targetFirst.getUTCMonth(), clampedDay));
}

function createSingleConnectionBillingLockClient(): PrismaClient {
  const raw = env.DATABASE_URL ?? '';
  const url = new URL(raw);
  url.searchParams.delete('schema');
  url.searchParams.set('connection_limit', '1');
  return new PrismaClient({
    datasources: { db: { url: url.toString() } },
  });
}

export async function runWithBillingLock<T>(
  task: () => Promise<T>
): Promise<{ acquired: boolean; result?: T }> {
  const lockClient = createSingleConnectionBillingLockClient();
  let acquired = false;
  try {
    const rows = await lockClient.$queryRaw<Array<{ locked: boolean }>>`
      SELECT pg_try_advisory_lock(${AUTO_BILLING_LOCK_ID}) AS locked
    `;
    acquired = Boolean(rows[0]?.locked);
    if (!acquired) {
      return { acquired: false };
    }
    const result = await task();
    return { acquired: true, result };
  } finally {
    if (acquired) {
      await lockClient.$queryRaw`
        SELECT pg_advisory_unlock(${AUTO_BILLING_LOCK_ID})
      `.catch(() => undefined);
    }
    await lockClient.$disconnect().catch(() => undefined);
  }
}

export interface BillingCycleSummary {
  generatedCount: number;
  overdueMarkedCount: number;
  remindersSentCount: number;
  emailsSentCount: number;
  emailsFailedCount: number;
}

export async function runAutomatedBillingCycle(options: {
  now?: Date;
  sendEmailFn?: typeof sendBillingEmail;
} = {}): Promise<BillingCycleSummary> {
  const now = options.now ?? new Date();
  const emailSender = options.sendEmailFn ?? sendBillingEmail;

  const settings = await prisma.billingSettings.upsert({
    where: { id: 'default' },
    update: {},
    create: { id: 'default' },
  });

  let generatedCount = 0;
  let markedOverdueCount = 0;
  let remindersSent = 0;
  let emailsSent = 0;
  let emailsFailed = 0;

  if (settings.autoGenerateEnabled) {
    const subs = await prisma.tenantSubscription.findMany({
      where: {
        status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL, SubscriptionStatus.PAST_DUE] },
        installation: {
          isActive: true,
          client: { status: 'ACTIVE' },
        },
        OR: [{ nextBillingDate: null }, { nextBillingDate: { lte: now } }],
      },
      include: {
        plan: true,
        installation: { include: { client: true, station: true } },
      },
    });

    for (const sub of subs) {
      const periodStart = sub.nextBillingDate
        ? new Date(sub.nextBillingDate)
        : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), Math.min(sub.billingDay, 28)));
      if (periodStart > now) continue;

      const months = getCycleMonths(sub.billingCycle);
      const nextPeriodStart = addMonthsClamped(periodStart, months, sub.billingDay);
      const periodEnd = new Date(nextPeriodStart.getTime() - 24 * 60 * 60 * 1000);
      const billingMonth = `${periodStart.getUTCFullYear()}-${String(periodStart.getUTCMonth() + 1).padStart(2, '0')}`;

      const monthlyBase =
        sub.customMonthlyPricePkr !== null
          ? toNumber(sub.customMonthlyPricePkr)
          : toNumber(sub.plan.monthlyPricePkr);
      const amountPkr = monthlyBase * months;

      const dueDays = sub.dueDays || settings.defaultDueDays || 7;
      const dueDate = new Date(periodStart.getTime() + dueDays * 24 * 60 * 60 * 1000);

      const createdInvoice = await prisma.$transaction(async (tx) => {
        const existing = await tx.subscriptionInvoice.findFirst({
          where: {
            installationId: sub.installationId,
            billingMonth,
            status: { not: InvoiceStatus.VOID },
          },
        });
        if (existing) {
          if (!sub.nextBillingDate || sub.nextBillingDate <= now) {
            await tx.tenantSubscription.update({
              where: { id: sub.id },
              data: { nextBillingDate: nextPeriodStart },
            });
          }
          return null;
        }

        const suffix = `${Date.now().toString().slice(-4)}${Math.floor(10 + Math.random() * 89)}`;
        const invoiceNo = `INV-${billingMonth.replace('-', '')}-${suffix}`;

        const inv = await tx.subscriptionInvoice.create({
          data: {
            invoiceNo,
            installationId: sub.installationId,
            planId: sub.planId,
            billingMonth,
            billingPeriodStart: periodStart,
            billingPeriodEnd: periodEnd,
            issueDate: now,
            amountPkr,
            dueDate,
            status: InvoiceStatus.UNPAID,
            notes: `${sub.plan.name} (${sub.billingCycle}) — ${billingMonth}`,
          },
        });

        await tx.tenantSubscription.update({
          where: { id: sub.id },
          data: { nextBillingDate: nextPeriodStart },
        });

        if (sub.installation.stationId) {
          await tx.tenantNotification.create({
            data: {
              stationId: sub.installation.stationId,
              title: `New Monthly Invoice (${inv.invoiceNo})`,
              message: `Your ${billingMonth} invoice for PKR ${amountPkr.toLocaleString()} is due on ${dueDate.toISOString().slice(0, 10)}.`,
              type: NotificationType.EXPIRY_WARNING,
            },
          });
        }

        return inv;
      });

      if (createdInvoice) {
        generatedCount++;
        const recipient = sub.installation.client.contactEmail;
        if (recipient) {
          const emailRes = await deliverInvoiceEmail(createdInvoice.id, recipient, emailSender, false);
          if (emailRes.sent) emailsSent++;
          else emailsFailed++;
        }
      }
    }
  }

  // 2. Automatically mark past-due UNPAID invoices as OVERDUE
  const overdueCandidates = await prisma.subscriptionInvoice.findMany({
    where: {
      status: InvoiceStatus.UNPAID,
      dueDate: { lt: now },
    },
    include: {
      installation: { include: { client: true } },
    },
  });

  for (const inv of overdueCandidates) {
    await prisma.$transaction(async (tx) => {
      await tx.subscriptionInvoice.update({
        where: { id: inv.id },
        data: { status: InvoiceStatus.OVERDUE },
      });
      if (inv.installation?.stationId) {
        await tx.tenantNotification.create({
          data: {
            stationId: inv.installation.stationId,
            title: `Invoice Overdue (${inv.invoiceNo})`,
            message: `Invoice ${inv.invoiceNo} (PKR ${toNumber(inv.amountPkr).toLocaleString()}) passed its due date on ${inv.dueDate.toISOString().slice(0, 10)}. Please settle payment immediately.`,
            type: NotificationType.EXPIRY_WARNING,
          },
        });
      }
    });
    markedOverdueCount++;
  }

  // 3. Send payment reminders (before due date and after due date, at most once every 24h)
  const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const openInvoices = await prisma.subscriptionInvoice.findMany({
    where: {
      status: { in: [InvoiceStatus.UNPAID, InvoiceStatus.OVERDUE] },
      OR: [{ lastReminderAt: null }, { lastReminderAt: { lt: twentyFourHoursAgo } }],
    },
    include: {
      installation: {
        include: {
          client: true,
          subscription: true,
        },
      },
    },
  });

  for (const inv of openInvoices) {
    const email = inv.installation?.client.contactEmail;
    if (!email) continue;

    const beforeDays = inv.installation?.subscription?.reminderDaysBefore ?? settings.reminderDaysBefore;
    const afterDays = inv.installation?.subscription?.reminderDaysAfter ?? settings.reminderDaysAfter;
    const msUntilDue = inv.dueDate.getTime() - now.getTime();
    const daysUntilDue = Math.ceil(msUntilDue / (1000 * 60 * 60 * 24));
    const daysPastDue = Math.floor(-msUntilDue / (1000 * 60 * 60 * 24));

    const shouldRemindBefore = inv.status === InvoiceStatus.UNPAID && daysUntilDue >= 0 && daysUntilDue <= beforeDays;
    const shouldRemindAfter = inv.status === InvoiceStatus.OVERDUE && daysPastDue >= afterDays;

    if (shouldRemindBefore || shouldRemindAfter) {
      const res = await deliverInvoiceEmail(inv.id, email, emailSender, true);
      if (res.sent) {
        remindersSent++;
        await prisma.subscriptionInvoice.update({
          where: { id: inv.id },
          data: { lastReminderAt: now },
        });
      } else {
        emailsFailed++;
      }
    }
  }

  return {
    generatedCount,
    overdueMarkedCount: markedOverdueCount,
    remindersSentCount: remindersSent,
    emailsSentCount: emailsSent,
    emailsFailedCount: emailsFailed,
  };
}

async function deliverInvoiceEmail(
  invoiceId: string,
  recipient: string,
  emailSender: typeof sendBillingEmail,
  isReminder: boolean
): Promise<EmailSendResult> {
  try {
    const [{ fileName, buffer }, invoice] = await Promise.all([
      generateInvoicePdfBuffer(invoiceId),
      prisma.subscriptionInvoice.findUnique({ where: { id: invoiceId } }),
    ]);
    if (!invoice) return { sent: false, error: 'Invoice missing' };

    const net = Math.max(0, toNumber(invoice.amountPkr) - toNumber(invoice.creditAdjustmentPkr));
    const subject = isReminder
      ? `Payment Reminder: FUELFLOW Invoice ${invoice.invoiceNo} (${invoice.status})`
      : `New FUELFLOW Invoice ${invoice.invoiceNo} — ${invoice.billingMonth}`;
    const text = [
      `Dear FUELFLOW Client,`,
      ``,
      isReminder
        ? `This is a reminder for your FUELFLOW invoice ${invoice.invoiceNo} (Status: ${invoice.status}).`
        : `Your monthly FUELFLOW invoice ${invoice.invoiceNo} for ${invoice.billingMonth} is now available.`,
      `Amount Payable: PKR ${net.toLocaleString()}`,
      `Due Date: ${invoice.dueDate.toISOString().slice(0, 10)}`,
      ``,
      `Please find the PDF invoice attached. You can also view and submit your payment reference inside your FUELFLOW Billing section.`,
    ].join('\n');

    const res = await emailSender({
      to: recipient,
      subject,
      text,
      attachment: { filename: fileName, content: buffer },
    });

    await prisma.subscriptionInvoice.update({
      where: { id: invoiceId },
      data: {
        emailStatus: res.sent ? BillingEmailStatus.SENT : BillingEmailStatus.FAILED,
        emailSentAt: res.sent ? new Date() : undefined,
        emailError: res.sent ? null : (res.error ?? 'Email failed'),
      },
    });
    return res;
  } catch (err) {
    const msg = err instanceof Error ? err.message.slice(0, 300) : 'Email dispatch error';
    await prisma.subscriptionInvoice
      .update({
        where: { id: invoiceId },
        data: { emailStatus: BillingEmailStatus.FAILED, emailError: msg },
      })
      .catch(() => undefined);
    return { sent: false, error: msg };
  }
}

export function startAutomatedBillingScheduler(): void {
  if (env.AUTO_BILLING_ENABLED !== 'true' || env.NODE_ENV === 'test' || billingSchedulerTimer) {
    return;
  }
  const runOnce = () => {
    const p = runWithBillingLock(() => runAutomatedBillingCycle()).catch((err) => {
      console.error('Automated billing cycle failed:', err);
    });
    activeBillingRuns.add(p);
    void p.finally(() => activeBillingRuns.delete(p));
  };

  // Run every 6 hours
  billingSchedulerTimer = setInterval(runOnce, 6 * 60 * 60 * 1000);
  billingSchedulerTimer.unref();
}

export async function stopAutomatedBillingScheduler(): Promise<void> {
  if (billingSchedulerTimer) {
    clearInterval(billingSchedulerTimer);
    billingSchedulerTimer = null;
  }
  if (activeBillingRuns.size > 0) {
    await Promise.allSettled(Array.from(activeBillingRuns));
  }
}
