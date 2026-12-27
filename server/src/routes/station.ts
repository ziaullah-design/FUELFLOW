import { ClientRequestCategory, SubPaymentMethod } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../db/prisma.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createClientRequest,
  listClientRequestsForStation,
} from '../services/clientRequests.service.js';
import { getStationConfigWithFlags } from '../services/stationConfig.service.js';
import {
  getClientBillingOverview,
  getStationSubscriptionSnapshot,
  listClientInvoices,
  listClientNotifications,
  markClientNotificationRead,
  submitClientSubscriptionPayment,
} from '../services/subscription.service.js';
import { generateInvoicePdfBuffer } from '../services/invoicePdf.service.js';

export const stationRouter = Router();

stationRouter.use(requireAuth);

stationRouter.get('/', requirePermission('dashboard:view'), async (req, res, next) => {
  try {
    const authUser = req.authUser!;
    const station = await prisma.station.findUnique({
      where: { id: authUser.stationId },
      select: {
        id: true,
        code: true,
        name: true,
        city: true,
        currency: true,
        isActive: true,
      },
    });

    if (!station) {
      throw new AppError('Station not found.', 404, 'STATION_NOT_FOUND');
    }

    res.status(200).json({
      success: true,
      data: station,
    });
  } catch (error) {
    next(error);
  }
});

stationRouter.get('/audit-logs', requirePermission('audit:view'), async (req, res, next) => {
  try {
    const authUser = req.authUser!;
    const logs = await prisma.auditLog.findMany({
      where: { stationId: authUser.stationId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        previousData: true,
        newData: true,
        createdAt: true,
        actor: {
          select: {
            id: true,
            username: true,
            fullName: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: logs,
    });
  } catch (error) {
    next(error);
  }
});

stationRouter.get('/config', requirePermission('dashboard:view'), async (req, res, next) => {
  try {
    const data = await getStationConfigWithFlags(req.authUser!.stationId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const updateStationProfileSchema = z.object({
  name: z.string().trim().min(2).max(120),
  city: z.string().trim().max(80).nullable().optional(),
  lowStockAlertDefault: z.number().nonnegative().max(1000000).optional(),
  receiptFooter: z.string().trim().max(200).optional(),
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
});

stationRouter.patch(
  '/profile',
  requirePermission('settings:manage'),
  validateRequest({ body: updateStationProfileSchema }),
  async (req, res, next) => {
    try {
      const authUser = req.authUser!;
      const body = req.body as z.infer<typeof updateStationProfileSchema>;

      const result = await prisma.$transaction(async (tx) => {
        const prev = await tx.station.findUnique({ where: { id: authUser.stationId } });
        const station = await tx.station.update({
          where: { id: authUser.stationId },
          data: {
            name: body.name,
            ...(body.city !== undefined ? { city: body.city || null } : {}),
          },
          select: { id: true, code: true, name: true, city: true, currency: true, isActive: true },
        });

        const existingCfg = await tx.stationConfig.upsert({
          where: { stationId: authUser.stationId },
          update: {},
          create: { stationId: authUser.stationId },
        });

        const prevBiz = (existingCfg.businessSettings as Record<string, unknown>) || {};
        const config = await tx.stationConfig.update({
          where: { stationId: authUser.stationId },
          data: {
            ...(body.customExpenseCategories !== undefined
              ? { customExpenseCategories: body.customExpenseCategories }
              : {}),
            ...(body.employeeProfileFields !== undefined
              ? { employeeProfileFields: body.employeeProfileFields }
              : {}),
            ...(body.reportOptions !== undefined ? { reportOptions: body.reportOptions } : {}),
            businessSettings: {
              lowStockAlertDefault:
                body.lowStockAlertDefault ?? Number(prevBiz.lowStockAlertDefault ?? 3000),
              receiptFooter:
                body.receiptFooter ??
                String(prevBiz.receiptFooter ?? 'Thank you for fueling with FUELFLOW'),
            },
          },
        });

        await tx.auditLog.create({
          data: {
            stationId: authUser.stationId,
            actorId: authUser.id,
            action: 'STATION_PROFILE_UPDATED',
            entityType: 'Station',
            entityId: authUser.stationId,
            previousData: { name: prev?.name, city: prev?.city },
            newData: { name: station.name, city: station.city },
          },
        });

        return { station, config };
      });

      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);

stationRouter.get('/requests', requirePermission('dashboard:view'), async (req, res, next) => {
  try {
    const data = await listClientRequestsForStation(req.authUser!.stationId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const createRequestSchema = z.object({
  title: z.string().trim().min(3).max(150),
  category: z.nativeEnum(ClientRequestCategory).default(ClientRequestCategory.FEATURE),
  description: z.string().trim().min(5).max(1500),
});

stationRouter.post(
  '/requests',
  requirePermission('dashboard:view'),
  validateRequest({ body: createRequestSchema }),
  async (req, res, next) => {
    try {
      const data = await createClientRequest(req.authUser!, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

stationRouter.get('/subscription', requirePermission('dashboard:view'), async (req, res, next) => {
  try {
    const data = await getStationSubscriptionSnapshot(req.authUser!.stationId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

stationRouter.get('/invoices', requirePermission('settings:view'), async (req, res, next) => {
  try {
    const data = await listClientInvoices(req.authUser!.stationId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

stationRouter.get('/billing', requirePermission('settings:view'), async (req, res, next) => {
  try {
    const data = await getClientBillingOverview(req.authUser!.stationId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

stationRouter.get('/invoices/:id/pdf', requirePermission('settings:view'), async (req, res, next) => {
  try {
    const { fileName, buffer } = await generateInvoicePdfBuffer(
      String(req.params.id),
      req.authUser!.stationId
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.status(200).send(buffer);
  } catch (error) {
    next(error);
  }
});

const submitPaymentSchema = z.object({
  invoiceId: z.string().min(1),
  paymentMethod: z.nativeEnum(SubPaymentMethod),
  referenceNo: z.string().trim().min(2).max(80),
  proofNotes: z.string().trim().max(300).optional(),
});

stationRouter.post(
  '/invoices/pay',
  requirePermission('settings:manage'),
  validateRequest({ body: submitPaymentSchema }),
  async (req, res, next) => {
    try {
      const data = await submitClientSubscriptionPayment(req.authUser!, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

stationRouter.get('/notifications', requirePermission('dashboard:view'), async (req, res, next) => {
  try {
    const data = await listClientNotifications(req.authUser!.stationId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

stationRouter.patch('/notifications/:id/read', requirePermission('dashboard:view'), async (req, res, next) => {
  try {
    const data = await markClientNotificationRead(req.authUser!.stationId, String(req.params.id));
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});
