import { ShiftName } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { reopenClosedShift } from '../services/corrections.service.js';
import { closeShift, listShifts, openShift } from '../services/shifts.service.js';

export const shiftsRouter = Router();

const openShiftSchema = z.object({
  shiftName: z.nativeEnum(ShiftName),
  shiftDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  openingCash: z.number().min(0),
});

const closeShiftSchema = z.object({
  closingCash: z.number().min(0),
});

const idParamsSchema = z.object({ id: z.string().min(1) });

shiftsRouter.use(requireAuth);

shiftsRouter.get('/', requirePermission('shift:view'), async (req, res, next) => {
  try {
    const shifts = await listShifts(req.authUser!.stationId);
    res.status(200).json({ success: true, data: shifts });
  } catch (error) {
    next(error);
  }
});

shiftsRouter.post(
  '/open',
  requirePermission('shift:open'),
  validateRequest({ body: openShiftSchema }),
  async (req, res, next) => {
    try {
      const shift = await openShift(req.authUser!, req.body);
      res.status(201).json({ success: true, data: shift });
    } catch (error) {
      next(error);
    }
  }
);

shiftsRouter.post(
  '/:id/close',
  requirePermission('shift:close'),
  validateRequest({ params: idParamsSchema, body: closeShiftSchema }),
  async (req, res, next) => {
    try {
      const { closingCash } = req.body as z.infer<typeof closeShiftSchema>;
      const closed = await closeShift(req.authUser!, String(req.params.id), closingCash);
      res.status(200).json({ success: true, data: closed });
    } catch (error) {
      next(error);
    }
  }
);

const reopenShiftSchema = z.object({ reason: z.string().trim().min(3).max(200) });

shiftsRouter.post(
  '/:id/reopen',
  requirePermission('user:manage'),
  validateRequest({ params: idParamsSchema, body: reopenShiftSchema }),
  async (req, res, next) => {
    try {
      const { reason } = req.body as z.infer<typeof reopenShiftSchema>;
      const reopened = await reopenClosedShift(req.authUser!, String(req.params.id), reason);
      res.status(200).json({ success: true, data: reopened });
    } catch (error) {
      next(error);
    }
  }
);
