import { BackupStatus, SubscriptionStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireDeveloperAuth } from '../middleware/devAuth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createBackupRecord,
  createClient,
  createInstallation,
  createMaintenanceLog,
  createRelease,
  getDevDashboardSummary,
  listAvailableStationsForLinking,
  listBackups,
  listClients,
  listDevAuditLogs,
  listErrors,
  listInstallations,
  listMaintenanceLogs,
  listReleases,
  setFeatureFlag,
  updateInstallation,
} from '../services/devPanel.service.js';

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
