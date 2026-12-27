import {
  BackupStatus,
  BillingCycle,
  ClientRequestStatus,
  InvoiceStatus,
  PlanTier,
  SubPaymentMethod,
  SubscriptionStatus,
} from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireDeveloperAuth } from '../middleware/devAuth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  getBackupConfigurationSummary,
  getBackupDownloadFile,
  pruneExpiredBackups,
  restoreFromBackup,
  runIsolatedRestoreTest,
  runRealBackup,
  verifyBackupIntegrity,
} from '../services/backup.service.js';
import {
  runAutomatedBillingCycle,
  runWithBillingLock,
} from '../services/billingAutomation.service.js';
import {
  listAllClientRequestsForDev,
  updateClientRequestForDev,
} from '../services/clientRequests.service.js';
import {
  createBackupRecord,
  createClient,
  createInstallation,
  createMaintenanceLog,
  createRelease,
  deactivateClient,
  getClientDetails,
  getDevDashboardSummary,
  listAvailableStationsForLinking,
  listBackups,
  listClients,
  listDevAuditLogs,
  listErrors,
  listInstallations,
  listMaintenanceLogs,
  listReleases,
  onboardClientStation,
  permanentlyDeleteClient,
  reactivateClient,
  setFeatureFlag,
  updateClient,
  updateInstallation,
} from '../services/devPanel.service.js';
import { sendBillingEmail } from '../services/email.service.js';
import { generateInvoicePdfBuffer } from '../services/invoicePdf.service.js';
import { updateInstallationConfig } from '../services/stationConfig.service.js';
import {
  assignPlanToInstallation,
  generateSubscriptionInvoice,
  getBillingSettings,
  getSaasRevenueReport,
  listAllInvoicesForDev,
  listAllSubscriptionsForDev,
  listSubscriptionPlans,
  runSubscriptionExpirySweep,
  updateBillingSettings,
  updateInstallationBillingConfig,
  updateInvoiceForDev,
  verifySubscriptionPayment,
  voidOrDeleteInvoiceForDev,
} from '../services/subscription.service.js';
import {
  checkForAvailableUpdates,
  getUpdateManagerStatus,
  installApprovedUpdate,
  rollbackSoftwareWithBackup,
} from '../services/updateManager.service.js';

export const devPanelRouter = Router();

devPanelRouter.use(requireDeveloperAuth);

devPanelRouter.get('/dashboard', async (_req, res, next) => {
  try {
    const data = await getDevDashboardSummary();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.get('/stations', async (_req, res, next) => {
  try {
    const data = await listAvailableStationsForLinking();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const onboardStationSchema = z.object({
  clientId: z.string().min(1),
  stationCode: z.string().trim().min(2).max(30),
  stationName: z.string().trim().min(2).max(120),
  city: z.string().trim().max(80).optional(),
  adminUsername: z.string().trim().min(3).max(64),
  adminFullName: z.string().trim().min(2).max(100),
  adminPassword: z.string().min(8).max(128),
});

devPanelRouter.post(
  '/stations/onboard',
  validateRequest({ body: onboardStationSchema }),
  async (req, res, next) => {
    try {
      const data = await onboardClientStation(req.devUser!, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

const createClientSchema = z.object({
  name: z.string().trim().min(2).max(120),
  contactName: z.string().trim().min(2).max(100),
  contactPhone: z.string().trim().min(5).max(30),
  contactEmail: z.string().trim().email().optional(),
  city: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
});

devPanelRouter.get('/clients', async (_req, res, next) => {
  try {
    const data = await listClients();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/clients', validateRequest({ body: createClientSchema }), async (req, res, next) => {
  try {
    const data = await createClient(req.devUser!, req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.get('/clients/:id', async (req, res, next) => {
  try {
    const data = await getClientDetails(String(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const updateClientSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  contactName: z.string().trim().min(2).max(100).optional(),
  contactPhone: z.string().trim().min(5).max(30).optional(),
  contactEmail: z.string().trim().email().nullable().optional(),
  city: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

devPanelRouter.patch('/clients/:id', validateRequest({ body: updateClientSchema }), async (req, res, next) => {
  try {
    const data = await updateClient(req.devUser!, String(req.params.id), req.body);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/clients/:id/deactivate', async (req, res, next) => {
  try {
    const data = await deactivateClient(req.devUser!, String(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/clients/:id/reactivate', async (req, res, next) => {
  try {
    const data = await reactivateClient(req.devUser!, String(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const deleteClientSchema = z.object({
  confirmStationName: z.string().trim().min(1),
  confirmDelete: z.boolean(),
});

devPanelRouter.delete('/clients/:id', validateRequest({ body: deleteClientSchema }), async (req, res, next) => {
  try {
    const data = await permanentlyDeleteClient(req.devUser!, String(req.params.id), req.body);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const createInstSchema = z.object({
  clientId: z.string().min(1),
  stationId: z.string().min(1).optional(),
  installationCode: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(120),
  currentVersion: z.string().trim().min(1).max(30).default('1.0.0'),
  subscriptionStatus: z.nativeEnum(SubscriptionStatus).default(SubscriptionStatus.ACTIVE),
  supportNotes: z.string().trim().max(500).optional(),
});

const updateInstSchema = z.object({
  isActive: z.boolean().optional(),
  subscriptionStatus: z.nativeEnum(SubscriptionStatus).optional(),
  currentVersion: z.string().trim().min(1).max(30).optional(),
  targetVersion: z.string().trim().max(30).nullable().optional(),
  supportNotes: z.string().trim().max(500).nullable().optional(),
});

devPanelRouter.get('/installations', async (_req, res, next) => {
  try {
    const data = await listInstallations();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post(
  '/installations',
  validateRequest({ body: createInstSchema }),
  async (req, res, next) => {
    try {
      const data = await createInstallation(req.devUser!, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

devPanelRouter.patch(
  '/installations/:id',
  validateRequest({ body: updateInstSchema }),
  async (req, res, next) => {
    try {
      const data = await updateInstallation(req.devUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

const featureFlagSchema = z.object({
  featureKey: z.string().trim().min(2).max(60),
  isEnabled: z.boolean(),
});

devPanelRouter.put(
  '/installations/:id/features',
  validateRequest({ body: featureFlagSchema }),
  async (req, res, next) => {
    try {
      const { featureKey, isEnabled } = req.body as z.infer<typeof featureFlagSchema>;
      const data = await setFeatureFlag(req.devUser!, String(req.params.id), featureKey, isEnabled);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

const releaseSchema = z.object({
  version: z.string().trim().min(1).max(30),
  releaseNotes: z.string().trim().min(3).max(2000),
  isCurrent: z.boolean().optional(),
});

devPanelRouter.get('/releases', async (_req, res, next) => {
  try {
    const data = await listReleases();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/releases', validateRequest({ body: releaseSchema }), async (req, res, next) => {
  try {
    const data = await createRelease(req.devUser!, req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.get('/errors', async (_req, res, next) => {
  try {
    const data = await listErrors();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const backupSchema = z.object({
  installationId: z.string().min(1).optional(),
  status: z.nativeEnum(BackupStatus),
  sizeBytes: z.number().int().nonnegative().optional(),
  locationLabel: z.string().trim().min(2).max(200),
  notes: z.string().trim().max(500).optional(),
});

devPanelRouter.get('/backups', async (_req, res, next) => {
  try {
    const data = await listBackups();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/backups', validateRequest({ body: backupSchema }), async (req, res, next) => {
  try {
    const data = await createBackupRecord(req.devUser!, req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const maintenanceSchema = z.object({
  installationId: z.string().min(1).optional(),
  title: z.string().trim().min(2).max(150),
  notes: z.string().trim().min(2).max(1000),
});

devPanelRouter.get('/maintenance', async (_req, res, next) => {
  try {
    const data = await listMaintenanceLogs();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post(
  '/maintenance',
  validateRequest({ body: maintenanceSchema }),
  async (req, res, next) => {
    try {
      const data = await createMaintenanceLog(req.devUser!, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

devPanelRouter.get('/audit-logs', async (_req, res, next) => {
  try {
    const data = await listDevAuditLogs();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

// ============================================================================
// STAGE 1: Real Backup & Restore Endpoints
// ============================================================================

const runBackupSchema = z.object({
  installationId: z.string().min(1).optional(),
  notes: z.string().trim().max(500).optional(),
});

devPanelRouter.get('/backups/config', (_req, res) => {
  res.status(200).json({ success: true, data: getBackupConfigurationSummary() });
});

devPanelRouter.post('/backups/run', validateRequest({ body: runBackupSchema }), async (req, res, next) => {
  try {
    const data = await runRealBackup(req.devUser!, req.body);
    res.status(201).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/backups/retention-cleanup', async (req, res, next) => {
  try {
    const data = await pruneExpiredBackups(req.devUser!);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/backups/:id/test-restore', async (req, res, next) => {
  try {
    const data = await runIsolatedRestoreTest(req.devUser!, String(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.get('/backups/:id/download', async (req, res, next) => {
  try {
    const kind = req.query.type === 'uploads' ? 'uploads' : 'db';
    const { filePath, fileName } = await getBackupDownloadFile(String(req.params.id), kind);
    res.download(filePath, fileName);
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/backups/:id/verify', async (req, res, next) => {
  try {
    const data = await verifyBackupIntegrity(req.devUser!, String(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const restoreBackupSchema = z.object({
  confirmPhrase: z.string().trim().min(1),
});

devPanelRouter.post(
  '/backups/:id/restore',
  validateRequest({ body: restoreBackupSchema }),
  async (req, res, next) => {
    try {
      const { confirmPhrase } = req.body as z.infer<typeof restoreBackupSchema>;
      const data = await restoreFromBackup(req.devUser!, String(req.params.id), confirmPhrase);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

// ============================================================================
// STAGE 2: Station Feature & Business Config Manager
// ============================================================================

const installationConfigSchema = z.object({
  customExpenseCategories: z.array(z.string().trim().min(2).max(40)).max(20).optional(),
  employeeProfileFields: z
    .object({
      showCnic: z.boolean(),
      requireCnic: z.boolean(),
      showShiftPreference: z.boolean(),
    })
    .optional(),
  reportOptions: z
    .object({
      allowCsvExport: z.boolean(),
      includeAuditSummary: z.boolean(),
      defaultCurrencyLabel: z.string().trim().min(1).max(10),
    })
    .optional(),
  businessSettings: z
    .object({
      stationName: z.string().trim().min(2).max(120).optional(),
      city: z.string().trim().max(80).optional(),
      lowStockAlertDefault: z.number().nonnegative().max(1000000),
      receiptFooter: z.string().trim().max(200),
    })
    .optional(),
});

devPanelRouter.put(
  '/installations/:id/config',
  validateRequest({ body: installationConfigSchema }),
  async (req, res, next) => {
    try {
      const data = await updateInstallationConfig(req.devUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

// ============================================================================
// STAGE 3: Client Requests Management
// ============================================================================

const updateClientRequestSchema = z.object({
  status: z.nativeEnum(ClientRequestStatus).optional(),
  developerNotes: z.string().trim().max(1000).nullable().optional(),
  implementedVersion: z.string().trim().max(30).nullable().optional(),
});

devPanelRouter.get('/requests', async (_req, res, next) => {
  try {
    const data = await listAllClientRequestsForDev();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.patch(
  '/requests/:id',
  validateRequest({ body: updateClientRequestSchema }),
  async (req, res, next) => {
    try {
      const data = await updateClientRequestForDev(req.devUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

// ============================================================================
// STAGE 4: Software Update Manager
// ============================================================================

devPanelRouter.get('/updates', async (_req, res, next) => {
  try {
    const data = await getUpdateManagerStatus();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/updates/check', async (req, res, next) => {
  try {
    const data = await checkForAvailableUpdates(req.devUser!);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const installUpdateSchema = z.object({
  targetVersion: z.string().trim().min(1).max(30),
  installationId: z.string().min(1).optional(),
});

devPanelRouter.post(
  '/updates/install',
  validateRequest({ body: installUpdateSchema }),
  async (req, res, next) => {
    try {
      const data = await installApprovedUpdate(req.devUser!, req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

const rollbackUpdateSchema = z.object({
  backupId: z.string().min(1),
  previousVersion: z.string().trim().min(1).max(30),
  installationId: z.string().min(1).optional(),
  confirmPhrase: z.string().trim().min(1),
});

devPanelRouter.post(
  '/updates/rollback',
  validateRequest({ body: rollbackUpdateSchema }),
  async (req, res, next) => {
    try {
      const data = await rollbackSoftwareWithBackup(req.devUser!, req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

// ============================================================================
// MULTI-TENANT SAAS: Plans, Subscriptions, Invoices & Revenue Reports
// ============================================================================

devPanelRouter.get('/plans', async (_req, res, next) => {
  try {
    const data = await listSubscriptionPlans();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.get('/subscriptions', async (_req, res, next) => {
  try {
    const data = await listAllSubscriptionsForDev();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const assignPlanSchema = z.object({
  planCode: z.nativeEnum(PlanTier),
  status: z.nativeEnum(SubscriptionStatus).optional(),
  periodDays: z.number().int().positive().max(3650).optional(),
  graceDays: z.number().int().min(0).max(60).optional(),
  autoSuspend: z.boolean().optional(),
  customMonthlyPricePkr: z.number().nonnegative().max(10_000_000).nullable().optional(),
  billingCycle: z.nativeEnum(BillingCycle).optional(),
});

devPanelRouter.put(
  '/installations/:id/plan',
  validateRequest({ body: assignPlanSchema }),
  async (req, res, next) => {
    try {
      const data = await assignPlanToInstallation(req.devUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

devPanelRouter.get('/invoices', async (req, res, next) => {
  try {
    const q = req.query as {
      clientId?: string;
      month?: string;
      year?: string;
      status?: InvoiceStatus;
    };
    const data = await listAllInvoicesForDev({
      clientId: q.clientId || undefined,
      month: q.month || undefined,
      year: q.year || undefined,
      status: q.status && Object.values(InvoiceStatus).includes(q.status) ? q.status : undefined,
    });
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const createInvoiceSchema = z.object({
  installationId: z.string().min(1),
  billingMonth: z.string().regex(/^\d{4}-\d{2}$/),
  dueDays: z.number().int().positive().max(90).optional(),
  amountPkr: z.number().nonnegative().max(10_000_000).optional(),
  creditAdjustmentPkr: z.number().nonnegative().max(10_000_000).optional(),
  notes: z.string().trim().max(300).optional(),
});

devPanelRouter.post(
  '/invoices',
  validateRequest({ body: createInvoiceSchema }),
  async (req, res, next) => {
    try {
      const data = await generateSubscriptionInvoice(req.devUser!, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

const updateInvoiceSchema = z.object({
  status: z.enum(['UNPAID', 'PENDING_VERIFICATION', 'PAID', 'OVERDUE']).optional(),
  amountPkr: z.number().nonnegative().max(10_000_000).optional(),
  creditAdjustmentPkr: z.number().nonnegative().max(10_000_000).optional(),
  dueDate: z.string().min(1).optional(),
  paidAt: z.string().nullable().optional(),
  paymentMethod: z.nativeEnum(SubPaymentMethod).nullable().optional(),
  paymentReference: z.string().trim().max(80).nullable().optional(),
  notes: z.string().trim().max(300).nullable().optional(),
});

devPanelRouter.patch(
  '/invoices/:id',
  validateRequest({ body: updateInvoiceSchema }),
  async (req, res, next) => {
    try {
      const data = await updateInvoiceForDev(req.devUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

const voidInvoiceSchema = z.object({
  reason: z.string().trim().min(3).max(300).default('Voided by developer administrator'),
});

devPanelRouter.delete(
  '/invoices/:id',
  validateRequest({ body: voidInvoiceSchema }),
  async (req, res, next) => {
    try {
      const { reason } = req.body as z.infer<typeof voidInvoiceSchema>;
      const data = await voidOrDeleteInvoiceForDev(req.devUser!, String(req.params.id), reason);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

devPanelRouter.get('/invoices/:id/pdf', async (req, res, next) => {
  try {
    const { fileName, buffer } = await generateInvoicePdfBuffer(String(req.params.id));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
});

devPanelRouter.post('/invoices/:id/send-email', async (req, res, next) => {
  try {
    const { prisma } = await import('../db/prisma.js');
    const invoice = await prisma.subscriptionInvoice.findUnique({
      where: { id: String(req.params.id) },
      include: { installation: { include: { client: true } } },
    });
    const recipient = invoice?.installation?.client.contactEmail;
    if (!invoice || !recipient) {
      res.status(400).json({
        success: false,
        error: { code: 'NO_CLIENT_EMAIL', message: 'Client does not have a registered email address.' },
      });
      return;
    }
    const { fileName, buffer } = await generateInvoicePdfBuffer(invoice.id);
    const result = await sendBillingEmail({
      to: recipient,
      subject: `FUELFLOW Invoice ${invoice.invoiceNo} (${invoice.billingMonth})`,
      text: `Please find attached your FUELFLOW subscription invoice ${invoice.invoiceNo} due on ${invoice.dueDate.toISOString().slice(0, 10)}.`,
      attachment: { filename: fileName, content: buffer },
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

const billingConfigSchema = z.object({
  customMonthlyPricePkr: z.number().nonnegative().max(10_000_000).nullable().optional(),
  billingCycle: z.nativeEnum(BillingCycle).optional(),
  billingDay: z.number().int().min(1).max(28).optional(),
  dueDays: z.number().int().min(1).max(90).optional(),
  startDate: z.string().min(1).optional(),
  nextBillingDate: z.string().nullable().optional(),
  reminderDaysBefore: z.number().int().min(0).max(30).optional(),
  reminderDaysAfter: z.number().int().min(0).max(30).optional(),
});

devPanelRouter.put(
  '/installations/:id/billing-config',
  validateRequest({ body: billingConfigSchema }),
  async (req, res, next) => {
    try {
      const data = await updateInstallationBillingConfig(
        req.devUser!,
        String(req.params.id),
        req.body
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

devPanelRouter.get('/billing-settings', async (_req, res, next) => {
  try {
    const data = await getBillingSettings();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const globalBillingSettingsSchema = z.object({
  autoGenerateEnabled: z.boolean().optional(),
  defaultDueDays: z.number().int().min(1).max(90).optional(),
  reminderDaysBefore: z.number().int().min(0).max(30).optional(),
  reminderDaysAfter: z.number().int().min(0).max(30).optional(),
  paymentInstructions: z.string().trim().min(5).max(1000).optional(),
  supportEmail: z.string().trim().email().nullable().optional(),
  supportPhone: z.string().trim().max(40).nullable().optional(),
});

devPanelRouter.put(
  '/billing-settings',
  validateRequest({ body: globalBillingSettingsSchema }),
  async (req, res, next) => {
    try {
      const data = await updateBillingSettings(req.devUser!, req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

devPanelRouter.post('/billing/run-cycle', async (_req, res, next) => {
  try {
    const lockRes = await runWithBillingLock(() => runAutomatedBillingCycle());
    res.status(200).json({
      success: true,
      data: lockRes.acquired
        ? lockRes.result
        : { skipped: true, reason: 'Billing cycle is already running on another instance.' },
    });
  } catch (error) {
    next(error);
  }
});

const verifyPaymentSchema = z.object({
  decision: z.enum(['VERIFIED', 'REJECTED']),
  rejectionReason: z.string().trim().max(300).optional(),
});

devPanelRouter.post(
  '/payments/:id/verify',
  validateRequest({ body: verifyPaymentSchema }),
  async (req, res, next) => {
    try {
      const { decision, rejectionReason } = req.body as z.infer<typeof verifyPaymentSchema>;
      const data = await verifySubscriptionPayment(
        req.devUser!,
        String(req.params.id),
        decision,
        rejectionReason
      );
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

devPanelRouter.post('/subscriptions/sweep', async (req, res, next) => {
  try {
    const data = await runSubscriptionExpirySweep(req.devUser!);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

devPanelRouter.get('/revenue-report', async (_req, res, next) => {
  try {
    const data = await getSaasRevenueReport();
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});
