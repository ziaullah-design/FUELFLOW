import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { requireAuth, resolveUserPermissions } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { loginRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import {
  assertStationSubscriptionActive,
  getStationSubscriptionSnapshot,
} from '../services/subscription.service.js';
import {
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/jwt.js';
import { hashPassword, verifyPassword } from '../utils/password.js';

export const authRouter = Router();

// Pre-computed dummy bcrypt hash so timing is consistent when username does not exist
const DUMMY_PASSWORD_HASH =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEeO6Q4M5h9B4B2O6k9uE8dW7eF3gH1iJ2K';

const loginSchema = z.object({
  username: z.string().trim().min(3).max(64),
  password: z.string().min(1).max(128),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

const REFRESH_COOKIE_NAME = 'ff_refresh_token';

function extractRefreshToken(req: import('express').Request): string | undefined {
  const bodyToken = (req.body as { refreshToken?: string } | undefined)?.refreshToken;
  if (bodyToken) return bodyToken;

  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === REFRESH_COOKIE_NAME) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return undefined;
}

function setRefreshCookie(res: import('express').Response, token: string): void {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(REFRESH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/api/v1/auth',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: import('express').Response): void {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/api/v1/auth',
  });
}

function computeRefreshExpiry(): Date {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.JWT_REFRESH_EXPIRES_DAYS);
  return expiresAt;
}

authRouter.post(
  '/login',
  loginRateLimiter,
  validateRequest({ body: loginSchema }),
  async (req, res, next) => {
    try {
      const { username, password } = req.body as z.infer<typeof loginSchema>;

      const user = await prisma.user.findUnique({
        where: { username },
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

      const passwordMatches = await verifyPassword(
        password,
        user ? user.passwordHash : DUMMY_PASSWORD_HASH
      );

      if (!user || !passwordMatches || !user.isActive || !user.station.isActive) {
        throw new AppError('Invalid username or password.', 401, 'INVALID_CREDENTIALS');
      }

      await assertStationSubscriptionActive(user.stationId);
      const subscription = await getStationSubscriptionSnapshot(user.stationId);

      const familyId = crypto.randomUUID();
      const jti = crypto.randomUUID();

      const accessToken = signAccessToken({
        sub: user.id,
        stationId: user.stationId,
        role: user.role.name,
      });

      const refreshToken = signRefreshToken({
        sub: user.id,
        familyId,
        jti,
      });

      await prisma.$transaction(async (tx) => {
        await tx.refreshToken.create({
          data: {
            userId: user.id,
            tokenHash: hashToken(refreshToken),
            familyId,
            expiresAt: computeRefreshExpiry(),
          },
        });

        await tx.auditLog.create({
          data: {
            stationId: user.stationId,
            actorId: user.id,
            action: 'USER_LOGIN',
            entityType: 'User',
            entityId: user.id,
            newData: { username: user.username, role: user.role.name },
          },
        });
      });

      setRefreshCookie(res, refreshToken);

      res.status(200).json({
        success: true,
        data: {
          accessToken,
          refreshToken,
          user: {
            id: user.id,
            username: user.username,
            fullName: user.fullName,
            role: user.role.name,
            stationId: user.stationId,
            stationCode: user.station.code,
            permissions: resolveUserPermissions(user.role.permissions, user.customPermissions),
            subscription,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

authRouter.post(
  '/refresh',
  validateRequest({ body: refreshSchema }),
  async (req, res, next) => {
    try {
      const rawToken = extractRefreshToken(req);
      if (!rawToken) {
        throw new AppError('Invalid or expired refresh token.', 401, 'INVALID_REFRESH_TOKEN');
      }

      let decoded;
      try {
        decoded = verifyRefreshToken(rawToken);
      } catch {
        throw new AppError('Invalid or expired refresh token.', 401, 'INVALID_REFRESH_TOKEN');
      }

      const tokenHash = hashToken(rawToken);
      const existing = await prisma.refreshToken.findUnique({
        where: { tokenHash },
        include: {
          user: {
            include: {
              station: true,
              role: true,
            },
          },
        },
      });

      if (!existing || existing.userId !== decoded.sub) {
        throw new AppError('Invalid or expired refresh token.', 401, 'INVALID_REFRESH_TOKEN');
      }

      // Reuse detection: if a previously rotated/revoked token is presented, revoke the entire family
      if (existing.revokedAt !== null) {
        await prisma.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new AppError('Refresh token has been revoked.', 401, 'TOKEN_REVOKED');
      }

      if (existing.expiresAt <= new Date()) {
        throw new AppError('Invalid or expired refresh token.', 401, 'INVALID_REFRESH_TOKEN');
      }

      if (!existing.user.isActive || !existing.user.station.isActive) {
        throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
      }

      const newJti = crypto.randomUUID();
      const newAccessToken = signAccessToken({
        sub: existing.user.id,
        stationId: existing.user.stationId,
        role: existing.user.role.name,
      });
      const newRefreshToken = signRefreshToken({
        sub: existing.user.id,
        familyId: existing.familyId,
        jti: newJti,
      });

      await prisma.$transaction(async (tx) => {
        const created = await tx.refreshToken.create({
          data: {
            userId: existing.user.id,
            tokenHash: hashToken(newRefreshToken),
            familyId: existing.familyId,
            expiresAt: computeRefreshExpiry(),
          },
        });

        await tx.refreshToken.update({
          where: { id: existing.id },
          data: {
            revokedAt: new Date(),
            replacedById: created.id,
          },
        });
      });

      setRefreshCookie(res, newRefreshToken);

      res.status(200).json({
        success: true,
        data: {
          accessToken: newAccessToken,
          refreshToken: newRefreshToken,
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

authRouter.post(
  '/logout',
  validateRequest({ body: refreshSchema }),
  async (req, res, next) => {
    try {
      const rawToken = extractRefreshToken(req);
      if (rawToken) {
        const tokenHash = hashToken(rawToken);

        const existing = await prisma.refreshToken.findUnique({
          where: { tokenHash },
        });

        if (existing) {
          await prisma.refreshToken.updateMany({
            where: { familyId: existing.familyId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      }

      clearRefreshCookie(res);

      res.status(200).json({
        success: true,
        data: { message: 'Logged out successfully.' },
      });
    } catch (error) {
      next(error);
    }
  }
);

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = req.authUser!;
    const subscription = await getStationSubscriptionSnapshot(user.stationId);
    res.status(200).json({
      success: true,
      data: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
        stationId: user.stationId,
        stationCode: user.stationCode,
        permissions: Array.from(user.permissions),
        subscription,
      },
    });
  } catch (error) {
    next(error);
  }
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  username: z.string().trim().min(3).max(64),
});

authRouter.patch(
  '/profile',
  requireAuth,
  validateRequest({ body: updateProfileSchema }),
  async (req, res, next) => {
    try {
      const authUser = req.authUser!;
      const { fullName, username } = req.body as z.infer<typeof updateProfileSchema>;

      if (username !== authUser.username) {
        const existing = await prisma.user.findUnique({ where: { username } });
        if (existing && existing.id !== authUser.id) {
          throw new AppError('That username is already taken.', 409, 'USERNAME_TAKEN');
        }
      }

      const updated = await prisma.$transaction(async (tx) => {
        const nextUser = await tx.user.update({
          where: { id: authUser.id },
          data: { fullName, username },
          select: { id: true, username: true, fullName: true },
        });

        await tx.auditLog.create({
          data: {
            stationId: authUser.stationId,
            actorId: authUser.id,
            action: 'USER_PROFILE_UPDATED',
            entityType: 'User',
            entityId: authUser.id,
            previousData: { username: authUser.username, fullName: authUser.fullName },
            newData: { username: nextUser.username, fullName: nextUser.fullName },
          },
        });

        return nextUser;
      });

      res.status(200).json({
        success: true,
        data: {
          ...updated,
          role: authUser.role,
          stationId: authUser.stationId,
          stationCode: authUser.stationCode,
          permissions: Array.from(authUser.permissions),
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128),
});

authRouter.patch(
  '/password',
  requireAuth,
  validateRequest({ body: changePasswordSchema }),
  async (req, res, next) => {
    try {
      const authUser = req.authUser!;
      const { currentPassword, newPassword } = req.body as z.infer<typeof changePasswordSchema>;

      const user = await prisma.user.findUnique({ where: { id: authUser.id } });
      if (!user) {
        throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
      }

      const matches = await verifyPassword(currentPassword, user.passwordHash);
      if (!matches) {
        throw new AppError('Current password is incorrect.', 401, 'INVALID_CURRENT_PASSWORD');
      }

      const newHash = await hashPassword(newPassword);

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: { passwordHash: newHash },
        });

        await tx.auditLog.create({
          data: {
            stationId: authUser.stationId,
            actorId: authUser.id,
            action: 'USER_PASSWORD_CHANGED',
            entityType: 'User',
            entityId: authUser.id,
          },
        });
      });

      res.status(200).json({
        success: true,
        data: { message: 'Password updated successfully.' },
      });
    } catch (error) {
      next(error);
    }
  }
);
