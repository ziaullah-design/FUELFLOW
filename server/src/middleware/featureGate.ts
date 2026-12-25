import { SubscriptionStatus } from '@prisma/client';
import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { AppError } from './errorHandler.js';

/**
 * Server-side subscription & feature flag enforcement for station installations.
 * Defaults to enabled when no installation/subscription override exists.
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
          subscription: {
            include: { plan: true },
          },
        },
      });

      if (installation && (!installation.isActive || installation.subscriptionStatus === SubscriptionStatus.SUSPENDED)) {
        throw new AppError(
          'This station installation is currently suspended or deactivated.',
          403,
          'SUBSCRIPTION_SUSPENDED'
        );
      }

      const sub = installation?.subscription;
      if (sub && sub.status === SubscriptionStatus.SUSPENDED) {
        throw new AppError(
          'Your subscription has expired and is suspended. Please renew to continue.',
          403,
          'SUBSCRIPTION_SUSPENDED'
        );
      }

      const flag = installation?.featureFlags[0];
      if (flag) {
        if (!flag.isEnabled) {
          throw new AppError(
            `Feature '${featureKey}' is disabled for this installation.`,
            403,
            'FEATURE_DISABLED'
          );
        }
        next();
        return;
      }

      if (sub && Array.isArray(sub.plan.includedFeatures)) {
        const included = sub.plan.includedFeatures as string[];
        if (!included.includes(featureKey)) {
          throw new AppError(
            `Feature '${featureKey}' is not included in your ${sub.plan.name}. Upgrade to unlock it.`,
            403,
            'PLAN_FEATURE_LOCKED'
          );
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}
