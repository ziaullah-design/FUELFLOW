import { Router } from 'express';
import { prisma } from '../db/prisma.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';

export const stationRouter = Router();

stationRouter.use(requireAuth);

stationRouter.get('/', requirePermission('dashboard:view'), async (req, res, next) => {
  try {
    const authUser = req.authUser!;
    const station = await prisma.station.findUnique({
      where: { id: authUser.stationId },
      select: {
        id: true,
        code: true,
        name: true,
        city: true,
        currency: true,
        isActive: true,
      },
    });

    if (!station) {
      throw new AppError('Station not found.', 404, 'STATION_NOT_FOUND');
    }

    res.status(200).json({
      success: true,
      data: station,
    });
  } catch (error) {
    next(error);
  }
});

stationRouter.get('/audit-logs', requirePermission('audit:view'), async (req, res, next) => {
  try {
    const authUser = req.authUser!;
    const logs = await prisma.auditLog.findMany({
      where: { stationId: authUser.stationId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        action: true,
        entityType: true,
        entityId: true,
        previousData: true,
        newData: true,
        createdAt: true,
        actor: {
          select: {
            id: true,
            username: true,
            fullName: true,
          },
        },
      },
    });

    res.status(200).json({
      success: true,
      data: logs,
    });
  } catch (error) {
    next(error);
  }
});
