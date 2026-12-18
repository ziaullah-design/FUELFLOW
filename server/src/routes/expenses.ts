import { ExpenseCategory } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { editExpense, voidExpense } from '../services/corrections.service.js';
import { listExpenses, recordExpense } from '../services/expenses.service.js';

export const expensesRouter = Router();

const createExpenseSchema = z.object({
  shiftId: z.string().min(1).optional(),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  category: z.nativeEnum(ExpenseCategory),
  amount: z.number().positive(),
  paidTo: z.string().trim().min(2).max(100),
  notes: z.string().trim().max(300).optional(),
});

expensesRouter.use(requireAuth);

expensesRouter.get('/', requirePermission('expense:view'), async (req, res, next) => {
  try {
    const expenses = await listExpenses(req.authUser!.stationId);
    res.status(200).json({ success: true, data: expenses });
  } catch (error) {
    next(error);
  }
});

expensesRouter.post(
  '/',
  requirePermission('expense:create'),
  validateRequest({ body: createExpenseSchema }),
  async (req, res, next) => {
    try {
      const expense = await recordExpense(req.authUser!, req.body);
      res.status(201).json({ success: true, data: expense });
    } catch (error) {
      next(error);
    }
  }
);

const editExpenseSchema = z.object({
  category: z.nativeEnum(ExpenseCategory),
  amount: z.number().positive(),
  paidTo: z.string().trim().min(2).max(100),
  notes: z.string().trim().max(300).nullable().optional(),
  reason: z.string().trim().min(2).max(200),
});

expensesRouter.patch(
  '/:id',
  requirePermission('expense:view'),
  validateRequest({ body: editExpenseSchema }),
  async (req, res, next) => {
    try {
      const result = await editExpense(req.authUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);

const voidExpenseSchema = z.object({ reason: z.string().trim().min(3).max(200) });

expensesRouter.post(
  '/:id/void',
  requirePermission('user:manage'),
  validateRequest({ body: voidExpenseSchema }),
  async (req, res, next) => {
    try {
      const { reason } = req.body as z.infer<typeof voidExpenseSchema>;
      const result = await voidExpense(req.authUser!, String(req.params.id), reason);
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }
);
