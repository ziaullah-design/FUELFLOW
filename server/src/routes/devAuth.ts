import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';
import { requireDeveloperAuth } from '../middleware/devAuth.js';
import { AppError } from '../middleware/errorHandler.js';
import { loginRateLimiter } from '../middleware/rateLimit.js';
import { validateRequest } from '../middleware/validate.js';
import {
  signDevAccessToken,
  signDevRefreshToken,
  verifyDevRefreshToken,
} from '../utils/devJwt.js';
import { hashToken } from '../utils/jwt.js';
import { verifyPassword } from '../utils/password.js';

export const devAuthRouter = Router();

const DUMMY_PASSWORD_HASH =
  '$2b$12$C6UzMDM.H6dfI/f/IKcEeO6Q4M5h9B4B2O6k9uE8dW7eF3gH1iJ2K';
const DEV_REFRESH_COOKIE = 'ff_dev_refresh_token';

const loginSchema = z.object({
  username: z.string().trim().min(3).max(64),
  password: z.string().min(1).max(128),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

function extractDevRefreshToken(req: Request): string | undefined {
  const bodyToken = (req.body as { refreshToken?: string } | undefined)?.refreshToken;
  if (bodyToken) return bodyToken;

  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === DEV_REFRESH_COOKIE) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return undefined;
}

function setDevRefreshCookie(res: Response, token: string): void {
  const isProd = env.NODE_ENV === 'production';
  res.cookie(DEV_REFRESH_COOKIE, token, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/api/v1/dev/auth',
    maxAge: env.JWT_REFRESH_EXPIRES_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearDevRefreshCookie(res: Response): void {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie(DEV_REFRESH_COOKIE, {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    path: '/api/v1/dev/auth',
  });
}

function computeRefreshExpiry(): Date {
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.JWT_REFRESH_EXPIRES_DAYS);
  return expiresAt;
}

devAuthRouter.post(
  '/login',
  loginRateLimiter,
  validateRequest({ body: loginSchema }),
  async (req, res, next) => {
    try {
      const { username, password } = req.body as z.infer<typeof loginSchema>;

      const dev = await prisma.developerAccount.findUnique({ where: { username } });
      const matches = await verifyPassword(password, dev ? dev.passwordHash : DUMMY_PASSWORD_HASH);

      if (!dev || !matches || !dev.isActive) {
        throw new AppError('Invalid developer credentials.', 401, 'DEV_INVALID_CREDENTIALS');
      }

      const familyId = crypto.randomUUID();
      const jti = crypto.randomUUID();
      const accessToken = signDevAccessToken(dev.id);
      const refreshToken = signDevRefreshToken(dev.id, familyId, jti);

      await prisma.$transaction(async (tx) => {
        await tx.developerRefreshToken.create({
          data: {
            developerId: dev.id,
            tokenHash: hashToken(refreshToken),
            familyId,
            expiresAt: computeRefreshExpiry(),
          },
        });

        await tx.developerAuditLog.create({
          data: {
            developerId: dev.id,
            action: 'DEV_LOGIN',
            entityType: 'DeveloperAccount',
            entityId: dev.id,
          },
        });
      });

      setDevRefreshCookie(res, refreshToken);

      res.status(200).json({
        success: true,
        data: {
          accessToken,
          refreshToken,
          developer: {
            id: dev.id,
            username: dev.username,
            fullName: dev.fullName,
            email: dev.email,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }
);

devAuthRouter.post(
  '/refresh',
  validateRequest({ body: refreshSchema }),
  async (req, res, next) => {
    try {
      const rawToken = extractDevRefreshToken(req);
      if (!rawToken) {
        throw new AppError('Invalid or expired developer refresh token.', 401, 'INVALID_DEV_REFRESH_TOKEN');
      }

      let decoded;
      try {
        decoded = verifyDevRefreshToken(rawToken);
      } catch {
        throw new AppError('Invalid or expired developer refresh token.', 401, 'INVALID_DEV_REFRESH_TOKEN');
      }

      const tokenHash = hashToken(rawToken);
      const existing = await prisma.developerRefreshToken.findUnique({
        where: { tokenHash },
        include: { developer: true },
      });

      if (!existing || existing.developerId !== decoded.sub) {
        throw new AppError('Invalid or expired developer refresh token.', 401, 'INVALID_DEV_REFRESH_TOKEN');
      }

      if (existing.revokedAt !== null) {
        await prisma.developerRefreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        throw new AppError('Developer refresh token has been revoked.', 401, 'DEV_TOKEN_REVOKED');
      }

      if (existing.expiresAt <= new Date() || !existing.developer.isActive) {
        throw new AppError('Developer session expired.', 401, 'INVALID_DEV_REFRESH_TOKEN');
      }

      const newAccessToken = signDevAccessToken(existing.developer.id);
      const newRefreshToken = signDevRefreshToken(
        existing.developer.id,
        existing.familyId,
        crypto.randomUUID()
      );

      await prisma.$transaction(async (tx) => {
        const created = await tx.developerRefreshToken.create({
          data: {
            developerId: existing.developer.id,
            tokenHash: hashToken(newRefreshToken),
            familyId: existing.familyId,
            expiresAt: computeRefreshExpiry(),
          },
        });
        await tx.developerRefreshToken.update({
          where: { id: existing.id },
          data: { revokedAt: new Date(), replacedById: created.id },
        });
      });

      setDevRefreshCookie(res, newRefreshToken);

      res.status(200).json({
        success: true,
        data: { accessToken: newAccessToken, refreshToken: newRefreshToken },
      });
    } catch (error) {
      next(error);
    }
  }
);

devAuthRouter.post(
  '/logout',
  validateRequest({ body: refreshSchema }),
  async (req, res, next) => {
    try {
      const rawToken = extractDevRefreshToken(req);
      if (rawToken) {
        const existing = await prisma.developerRefreshToken.findUnique({
          where: { tokenHash: hashToken(rawToken) },
        });
        if (existing) {
          await prisma.developerRefreshToken.updateMany({
            where: { familyId: existing.familyId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
        }
      }
      clearDevRefreshCookie(res);
      res.status(200).json({ success: true, data: { message: 'Developer logged out.' } });
    } catch (error) {
      next(error);
    }
  }
);

devAuthRouter.get('/me', requireDeveloperAuth, (req, res) => {
  res.status(200).json({ success: true, data: req.devUser });
});
