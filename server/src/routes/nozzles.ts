import { NozzleStatus } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateRequest } from '../middleware/validate.js';
import { createNozzle, listNozzles, updateNozzle } from '../services/nozzles.service.js';

export const nozzlesRouter = Router();

const createNozzleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  tankId: z.string().min(1),
  currentReading: z.number().min(0),
  pricePerLitre: z.number().positive(),
});

const updateNozzleSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    pricePerLitre: z.number().positive().optional(),
    status: z.nativeEnum(NozzleStatus).optional(),
  })
  .refine((v) => v.name !== undefined || v.pricePerLitre !== undefined || v.status !== undefined, {
    message: 'At least one field must be provided to update.',
  });

const idParamsSchema = z.object({ id: z.string().min(1) });

nozzlesRouter.use(requireAuth);

nozzlesRouter.get('/', requirePermission('nozzle:view'), async (req, res, next) => {
  try {
    const nozzles = await listNozzles(req.authUser!.stationId);
    res.status(200).json({ success: true, data: nozzles });
  } catch (error) {
    next(error);
  }
});

nozzlesRouter.post(
  '/',
  requirePermission('nozzle:manage'),
  validateRequest({ body: createNozzleSchema }),
  async (req, res, next) => {
    try {
      const nozzle = await createNozzle(req.authUser!, req.body);
      res.status(201).json({ success: true, data: nozzle });
    } catch (error) {
      next(error);
    }
  }
);

nozzlesRouter.patch(
  '/:id',
  requirePermission('nozzle:view'),
  validateRequest({ params: idParamsSchema, body: updateNozzleSchema }),
  async (req, res, next) => {
    try {
      const authUser = req.authUser!;
      const body = req.body as z.infer<typeof updateNozzleSchema>;
      if (body.pricePerLitre !== undefined && !authUser.permissions.has('nozzle:update_price')) {
        throw new AppError('Insufficient permissions to update nozzle price.', 403, 'FORBIDDEN');
      }
      if (
        (body.status !== undefined || body.name !== undefined) &&
        !authUser.permissions.has('nozzle:manage')
      ) {
        throw new AppError('Insufficient permissions to manage nozzle configuration.', 403, 'FORBIDDEN');
      }

      const updated = await updateNozzle(authUser, String(req.params.id), body);
      res.status(200).json({ success: true, data: updated });
    } catch (error) {
      next(error);
    }
  }
);
