import { PaymentMode } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { requireFeatureEnabled } from '../middleware/featureGate.js';
import { validateRequest } from '../middleware/validate.js';
import { editPosSale, voidPosSale } from '../services/corrections.service.js';
import {
  createShopProduct,
  listShopProducts,
  listShopSales,
  recordShopSale,
  restockShopProduct,
} from '../services/pos.service.js';

export const posRouter = Router();

posRouter.use(requireAuth);
posRouter.use(requireFeatureEnabled('pos'));

posRouter.get('/products', requirePermission('sales:view'), async (req, res, next) => {
  try {
    const data = await listShopProducts(req.authUser!.stationId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const createProductSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(40).default('LUBRICANT'),
  unitPrice: z.number().positive().max(1000000),
  stockQty: z.number().int().nonnegative().max(1000000),
});

posRouter.post(
  '/products',
  requirePermission('inventory:adjust_stock'),
  validateRequest({ body: createProductSchema }),
  async (req, res, next) => {
    try {
      const data = await createShopProduct(req.authUser!, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

const restockSchema = z.object({
  addQty: z.number().int().positive().max(100000),
  unitPrice: z.number().positive().max(1000000).optional(),
});

posRouter.post(
  '/products/:id/restock',
  requirePermission('inventory:adjust_stock'),
  validateRequest({ body: restockSchema }),
  async (req, res, next) => {
    try {
      const { addQty, unitPrice } = req.body as z.infer<typeof restockSchema>;
      const data = await restockShopProduct(req.authUser!, String(req.params.id), addQty, unitPrice);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

posRouter.get('/sales', requirePermission('sales:view'), async (req, res, next) => {
  try {
    const data = await listShopSales(req.authUser!.stationId);
    res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
});

const createSaleSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().int().positive().max(10000),
  paymentMode: z.nativeEnum(PaymentMode).default(PaymentMode.CASH),
  saleDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  customerId: z.string().min(1).optional(),
});

posRouter.post(
  '/sales',
  requirePermission('sales:create'),
  validateRequest({ body: createSaleSchema }),
  async (req, res, next) => {
    try {
      const data = await recordShopSale(req.authUser!, req.body);
      res.status(201).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

const editPosSchema = z.object({
  quantity: z.number().int().positive().max(10000),
  paymentMode: z.nativeEnum(PaymentMode),
  customerId: z.string().min(1).nullable().optional(),
  reason: z.string().trim().min(2).max(200),
});

posRouter.patch(
  '/sales/:id',
  requirePermission('sales:view'),
  validateRequest({ body: editPosSchema }),
  async (req, res, next) => {
    try {
      const data = await editPosSale(req.authUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);

const voidPosSchema = z.object({ reason: z.string().trim().min(3).max(200) });

posRouter.post(
  '/sales/:id/void',
  requirePermission('user:manage'),
  validateRequest({ body: voidPosSchema }),
  async (req, res, next) => {
    try {
      const { reason } = req.body as z.infer<typeof voidPosSchema>;
      const data = await voidPosSale(req.authUser!, String(req.params.id), reason);
      res.status(200).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }
);
