import { PaymentMode } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { listMeterReadingsAndSales, recordMeterReadingAndSale } from '../services/sales.service.js';

export const salesRouter = Router();

const recordSaleSchema = z.object({
  shiftId: z.string().min(1),
  nozzleId: z.string().min(1),
  readingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  openingReading: z.number().min(0),
  closingReading: z.number().min(0),
  testLitres: z.number().min(0).default(0),
  paymentMode: z.nativeEnum(PaymentMode).default(PaymentMode.CASH),
  customerId: z.string().min(1).optional(),
});

salesRouter.use(requireAuth);

salesRouter.get('/', requirePermission('sales:view'), async (req, res, next) => {
  try {
    const records = await listMeterReadingsAndSales(req.authUser!.stationId);
    res.status(200).json({ success: true, data: records });
  } catch (error) {
    next(error);
  }
});

salesRouter.post(
  '/',
  requirePermission('sales:create'),
  validateRequest({ body: recordSaleSchema }),
  async (req, res, next) => {
    try {
      const result = await recordMeterReadingAndSale(req.authUser!, req.body);
      res.status(201).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);
