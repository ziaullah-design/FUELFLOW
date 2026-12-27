import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { assertStationSubscriptionActive } from '../services/subscription.service.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { AppError } from './errorHandler.js';

export interface AuthenticatedUser {
  id: string;
  username: string;
  fullName: string;
  stationId: string;
  stationCode: string;
  role: string;
  permissions: Set<string>;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

export function resolveUserPermissions(
  rolePermissions: Array<{ permission: { key: string } }>,
  customPermissions: unknown
): string[] {
  if (Array.isArray(customPermissions)) {
    return customPermissions.filter((p): p is string => typeof p === 'string');
  }
  return rolePermissions.map((rp) => rp.permission.key);
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    const token = header.slice(7).trim();
    if (!token) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    let payload;
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new AppError('Invalid or expired access token.', 401, 'INVALID_TOKEN');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        station: true,
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    if (!user || !user.isActive || !user.station.isActive) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    if (user.stationId !== payload.stationId) {
      throw new AppError('Invalid token station context.', 401, 'INVALID_TOKEN');
    }

    const requestPath = req.originalUrl.split('?')[0];
    const allowWhenSuspended =
      requestPath.startsWith('/api/v1/auth/logout') ||
      requestPath.startsWith('/api/v1/station/subscription') ||
      requestPath.startsWith('/api/v1/station/billing') ||
      requestPath.startsWith('/api/v1/station/invoices');
    if (!allowWhenSuspended) {
      await assertStationSubscriptionActive(user.stationId);
    }

    req.authUser = {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      stationId: user.stationId,
      stationCode: user.station.code,
      role: user.role.name,
      permissions: new Set(resolveUserPermissions(user.role.permissions, user.customPermissions)),
    };

    next();
  } catch (error) {
    next(error);
  }
}

export function requirePermission(...requiredPermissions: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }

    const hasAll = requiredPermissions.every((perm) => req.authUser!.permissions.has(perm));
    if (!hasAll) {
      next(new AppError('Insufficient permissions for this action.', 403, 'FORBIDDEN'));
      return;
    }

    next();
  };
}

export function requireStationScope(getTargetStationId: (req: Request) => string | undefined) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }

    const targetStationId = getTargetStationId(req);
    if (targetStationId && targetStationId !== req.authUser.stationId) {
      next(new AppError('Access to another station is forbidden.', 403, 'CROSS_STATION_FORBIDDEN'));
      return;
    }

    next();
  };
}
