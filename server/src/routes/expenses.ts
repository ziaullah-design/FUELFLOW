import { ExpenseCategory } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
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
