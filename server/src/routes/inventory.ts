import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  adjustTankStock,
  createTank,
  listDeliveries,
  listTankDips,
  listTanks,
  recordDelivery,
  recordTankDip,
} from '../services/inventory.service.js';

export const inventoryRouter = Router();

const createTankSchema = z.object({
  name: z.string().trim().min(2).max(80),
  fuelProductId: z.string().min(1),
  capacityLitres: z.number().positive(),
  currentStock: z.number().min(0),
  lowStockThreshold: z.number().min(0),
});

const deliverySchema = z.object({
  supplierId: z.string().min(1),
  tankId: z.string().min(1),
  deliveryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  litresOrdered: z.number().positive(),
  litresDelivered: z.number().positive(),
  purchasePricePerLitre: z.number().positive(),
  invoiceNumber: z.string().trim().min(1).max(64),
});

const adjustStockSchema = z.object({
  deltaLitres: z.number().refine((v) => v !== 0, 'Adjustment litres must be non-zero.'),
  reason: z.string().trim().min(3).max(200),
});

const tankIdParamsSchema = z.object({ id: z.string().min(1) });

inventoryRouter.use(requireAuth);

inventoryRouter.get('/products', requirePermission('inventory:view'), async (req, res, next) => {
  try {
    const { prisma } = await import('../db/prisma.js');
    const products = await prisma.fuelProduct.findMany({
      where: { stationId: req.authUser!.stationId, isActive: true },
      orderBy: { name: 'asc' },
    });
    res.status(200).json({ success: true, data: products });
  } catch (error) {
    next(error);
  }
});

inventoryRouter.get('/tanks', requirePermission('inventory:view'), async (req, res, next) => {
  try {
    const tanks = await listTanks(req.authUser!.stationId);
    res.status(200).json({ success: true, data: tanks });
  } catch (error) {
    next(error);
  }
});

inventoryRouter.post(
  '/tanks',
  requirePermission('inventory:adjust_stock'),
  validateRequest({ body: createTankSchema }),
  async (req, res, next) => {
    try {
      const tank = await createTank(req.authUser!, req.body);
      res.status(201).json({ success: true, data: tank });
    } catch (error) {
      next(error);
    }
  }
);

inventoryRouter.post(
  '/tanks/:id/adjust',
  requirePermission('inventory:adjust_stock'),
  validateRequest({ params: tankIdParamsSchema, body: adjustStockSchema }),
  async (req, res, next) => {
    try {
      const { deltaLitres, reason } = req.body as z.infer<typeof adjustStockSchema>;
      const adjustment = await adjustTankStock(req.authUser!, String(req.params.id), deltaLitres, reason);
      res.status(201).json({ success: true, data: adjustment });
    } catch (error) {
      next(error);
    }
  }
);

inventoryRouter.get('/deliveries', requirePermission('inventory:view'), async (req, res, next) => {
  try {
    const deliveries = await listDeliveries(req.authUser!.stationId);
    res.status(200).json({ success: true, data: deliveries });
  } catch (error) {
    next(error);
  }
});

inventoryRouter.post(
  '/deliveries',
  requirePermission('inventory:record_delivery'),
  validateRequest({ body: deliverySchema }),
  async (req, res, next) => {
    try {
      const delivery = await recordDelivery(req.authUser!, req.body);
      res.status(201).json({ success: true, data: delivery });
    } catch (error) {
      next(error);
    }
  }
);

inventoryRouter.get('/dips', requirePermission('inventory:view'), async (req, res, next) => {
  try {
    const dips = await listTankDips(req.authUser!.stationId);
    res.status(200).json({ success: true, data: dips });
  } catch (error) {
    next(error);
  }
});

const dipSchema = z.object({
  tankId: z.string().min(1),
  dipDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  physicalLitres: z.number().nonnegative().max(10000000),
  notes: z.string().trim().max(300).optional(),
});

inventoryRouter.post(
  '/dips',
  requirePermission('inventory:adjust_stock'),
  validateRequest({ body: dipSchema }),
  async (req, res, next) => {
    try {
      const dip = await recordTankDip(req.authUser!, req.body);
      res.status(201).json({ success: true, data: dip });
    } catch (error) {
      next(error);
    }
  }
);
