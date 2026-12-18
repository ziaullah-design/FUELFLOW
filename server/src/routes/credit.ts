import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { requireFeatureEnabled } from '../middleware/featureGate.js';
import { validateRequest } from '../middleware/validate.js';
import { editCreditCollection, voidCreditCollection } from '../services/corrections.service.js';
import {
  createCustomer,
  listCreditTransactions,
  listCustomers,
  recordCreditCollection,
} from '../services/credit.service.js';

export const creditRouter = Router();

const createCustomerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  company: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(5).max(30),
  vehicleNumber: z.string().trim().min(2).max(30),
  creditLimit: z.number().min(0),
});

const collectionSchema = z.object({
  customerId: z.string().min(1),
  amount: z.number().positive(),
  txDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  referenceNo: z.string().trim().min(1).max(64),
  notes: z.string().trim().max(300).optional(),
});

const txQuerySchema = z.object({
  customerId: z.string().min(1).optional(),
});

creditRouter.use(requireAuth);
creditRouter.use(requireFeatureEnabled('credit'));

creditRouter.get('/customers', requirePermission('credit:view'), async (req, res, next) => {
  try {
    const customers = await listCustomers(req.authUser!.stationId);
    res.status(200).json({ success: true, data: customers });
  } catch (error) {
    next(error);
  }
});

creditRouter.post(
  '/customers',
  requirePermission('credit:manage_customers'),
  validateRequest({ body: createCustomerSchema }),
  async (req, res, next) => {
    try {
      const customer = await createCustomer(req.authUser!, req.body);
      res.status(201).json({ success: true, data: customer });
    } catch (error) {
      next(error);
    }
  }
);

creditRouter.get(
  '/transactions',
  requirePermission('credit:view'),
  validateRequest({ query: txQuerySchema }),
  async (req, res, next) => {
    try {
      const { customerId } = req.query as z.infer<typeof txQuerySchema>;
      const txs = await listCreditTransactions(req.authUser!.stationId, customerId);
      res.status(200).json({ success: true, data: txs });
    } catch (error) {
      next(error);
    }
  }
);

creditRouter.post(
  '/collections',
  requirePermission('credit:record_payment'),
  validateRequest({ body: collectionSchema }),
  async (req, res, next) => {
    try {
      const tx = await recordCreditCollection(req.authUser!, req.body);
      res.status(201).json({ success: true, data: tx });
    } catch (error) {
      next(error);
    }
  }
);

const editCreditSchema = z.object({
  amount: z.number().positive(),
  referenceNo: z.string().trim().min(2).max(60),
  notes: z.string().trim().max(300).nullable().optional(),
  reason: z.string().trim().min(2).max(200),
});

creditRouter.patch(
  '/transactions/:id',
  requirePermission('credit:view'),
  validateRequest({ body: editCreditSchema }),
  async (req, res, next) => {
    try {
      const result = await editCreditCollection(req.authUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);

const voidCreditSchema = z.object({ reason: z.string().trim().min(3).max(200) });

creditRouter.post(
  '/transactions/:id/void',
  requirePermission('user:manage'),
  validateRequest({ body: voidCreditSchema }),
  async (req, res, next) => {
    try {
      const { reason } = req.body as z.infer<typeof voidCreditSchema>;
      const result = await voidCreditCollection(req.authUser!, String(req.params.id), reason);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);
