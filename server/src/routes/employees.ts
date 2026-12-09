import { EmployeePaymentType, ShiftName } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { requireFeatureEnabled } from '../middleware/featureGate.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createEmployee,
  listEmployeePayments,
  listEmployees,
  recordEmployeePayment,
  updateEmployee,
} from '../services/employees.service.js';

export const employeesRouter = Router();

const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  designation: z.string().trim().min(2).max(80),
  phone: z.string().trim().min(5).max(30),
  cnic: z.string().trim().max(20).optional(),
  monthlySalary: z.number().min(0),
  shiftPreference: z.nativeEnum(ShiftName).optional(),
  joinedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const updateEmployeeSchema = z
  .object({
    designation: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().min(5).max(30).optional(),
    monthlySalary: z.number().min(0).optional(),
    shiftPreference: z.nativeEnum(ShiftName).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (v) =>
      v.designation !== undefined ||
      v.phone !== undefined ||
      v.monthlySalary !== undefined ||
      v.shiftPreference !== undefined ||
      v.isActive !== undefined,
    { message: 'At least one field must be provided.' }
  );

const paymentSchema = z.object({
  type: z.nativeEnum(EmployeePaymentType),
  amount: z.number().positive(),
  paymentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(300).optional(),
  recordAsShiftExpense: z.boolean().optional(),
});

const idParamsSchema = z.object({ id: z.string().min(1) });

employeesRouter.use(requireAuth);
employeesRouter.use(requireFeatureEnabled('employees'));

employeesRouter.get('/', requirePermission('employee:view'), async (req, res, next) => {
  try {
    const employees = await listEmployees(req.authUser!.stationId);
    res.status(200).json({ success: true, data: employees });
  } catch (error) {
    next(error);
  }
});

employeesRouter.get('/payments', requirePermission('employee:view'), async (req, res, next) => {
  try {
    const payments = await listEmployeePayments(req.authUser!.stationId);
    res.status(200).json({ success: true, data: payments });
  } catch (error) {
    next(error);
  }
});

employeesRouter.post(
  '/',
  requirePermission('employee:manage'),
  validateRequest({ body: createEmployeeSchema }),
  async (req, res, next) => {
    try {
      const employee = await createEmployee(req.authUser!, req.body);
      res.status(201).json({ success: true, data: employee });
    } catch (error) {
      next(error);
    }
  }
);

employeesRouter.patch(
  '/:id',
  requirePermission('employee:manage'),
  validateRequest({ params: idParamsSchema, body: updateEmployeeSchema }),
  async (req, res, next) => {
    try {
      const updated = await updateEmployee(req.authUser!, String(req.params.id), req.body);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }
);

employeesRouter.post(
  '/:id/payments',
  requirePermission('employee:manage'),
  validateRequest({ params: idParamsSchema, body: paymentSchema }),
  async (req, res, next) => {
    try {
      const payment = await recordEmployeePayment(req.authUser!, String(req.params.id), req.body);
      res.status(201).json({ success: true, data: payment });
    } catch (error) {
      next(error);
    }
  }
);
