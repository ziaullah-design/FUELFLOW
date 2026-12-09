import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { requireFeatureEnabled } from '../middleware/featureGate.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createSupplier,
  listSupplierPayments,
  listSuppliers,
  recordSupplierPayment,
  updateSupplier,
} from '../services/suppliers.service.js';

export const suppliersRouter = Router();

const createSupplierSchema = z.object({
  name: z.string().trim().min(2).max(120),
  fuelProductId: z.string().min(1).optional(),
  contactPerson: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(5).max(30),
  email: z.string().trim().email().optional(),
});

const updateSupplierSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    contactPerson: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().min(5).max(30).optional(),
    email: z.string().trim().email().nullable().optional(),
  })
  .refine(
    (v) =>
      v.name !== undefined ||
      v.contactPerson !== undefined ||
      v.phone !== undefined ||
      v.email !== undefined,
    { message: 'At least one field must be provided.' }
  );

const idParamsSchema = z.object({ id: z.string().min(1) });

const supplierPaymentSchema = z.object({
  supplierId: z.string().min(1),
  amount: z.number().positive(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  referenceNo: z.string().trim().min(1).max(64),
  notes: z.string().trim().max(300).optional(),
});

suppliersRouter.use(requireAuth);
suppliersRouter.use(requireFeatureEnabled('suppliers'));

suppliersRouter.get('/payments', requirePermission('supplier:view'), async (req, res, next) => {
  try {
    const payments = await listSupplierPayments(req.authUser!.stationId);
    res.status(200).json({ success: true, data: payments });
  } catch (error) {
    next(error);
  }
});

suppliersRouter.post(
  '/payments',
  requirePermission('supplier:manage'),
  validateRequest({ body: supplierPaymentSchema }),
  async (req, res, next) => {
    try {
      const payment = await recordSupplierPayment(req.authUser!, req.body);
      res.status(201).json({ success: true, data: payment });
    } catch (error) {
      next(error);
    }
  }
);

suppliersRouter.get('/', requirePermission('supplier:view'), async (req, res, next) => {
  try {
    const suppliers = await listSuppliers(req.authUser!.stationId);
    res.status(200).json({ success: true, data: suppliers });
  } catch (error) {
    next(error);
  }
});

suppliersRouter.post(
  '/',
  requirePermission('supplier:manage'),
  validateRequest({ body: createSupplierSchema }),
  async (req, res, next) => {
    try {
      const supplier = await createSupplier(req.authUser!, req.body);
      res.status(201).json({ success: true, data: supplier });
    } catch (error) {
      next(error);
    }
  }
);

suppliersRouter.patch(
  '/:id',
  requirePermission('supplier:manage'),
  validateRequest({ params: idParamsSchema, body: updateSupplierSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateSupplier(req.authUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }
);
