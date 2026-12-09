import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { AppError } from './errorHandler.js';

/**
 * Server-side feature flag enforcement for station installations.
 * Defaults to enabled when no explicit override exists.
 */
export function requireFeatureEnabled(featureKey: string) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const stationId = req.authUser?.stationId;
      if (!stationId) {
        next();
        return;
      }

      const installation = await prisma.stationInstallation.findUnique({
        where: { stationId },
        include: {
          featureFlags: {
            where: { featureKey },
          },
        },
      });

      if (installation && !installation.isActive) {
        throw new AppError(
          'This station installation is currently deactivated.',
          403,
          'INSTALLATION_INACTIVE'
        );
      }

      const flag = installation?.featureFlags[0];
      if (flag && !flag.isEnabled) {
        throw new AppError(
          `Feature '${featureKey}' is disabled for this installation.`,
          403,
          'FEATURE_DISABLED'
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
