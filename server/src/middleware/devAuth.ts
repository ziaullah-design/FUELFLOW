import type { NextFunction, Request, Response } from 'express';
import { prisma } from '../db/prisma.js';
import { verifyDevAccessToken } from '../utils/devJwt.js';
import { AppError } from './errorHandler.js';

export interface AuthenticatedDeveloper {
  id: string;
  username: string;
  fullName: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      devUser?: AuthenticatedDeveloper;
    }
  }
}

export async function requireDeveloperAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new AppError('Developer authentication required.', 401, 'DEV_UNAUTHORIZED');
    }

    const token = header.slice(7).trim();
    if (!token) {
      throw new AppError('Developer authentication required.', 401, 'DEV_UNAUTHORIZED');
    }

    let payload;
    try {
      payload = verifyDevAccessToken(token);
    } catch {
      throw new AppError('Invalid or expired developer token.', 401, 'INVALID_DEV_TOKEN');
    }

    const dev = await prisma.developerAccount.findUnique({
      where: { id: payload.sub },
    });

    if (!dev || !dev.isActive) {
      throw new AppError('Developer authentication required.', 401, 'DEV_UNAUTHORIZED');
    }

    req.devUser = {
      id: dev.id,
      username: dev.username,
      fullName: dev.fullName,
      email: dev.email,
    };

    next();
  } catch (error) {
    next(error);
  }
}
