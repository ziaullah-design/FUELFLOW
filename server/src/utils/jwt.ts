import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export interface AccessTokenPayload {
  sub: string;
  stationId: string;
  role: string;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  familyId: string;
  jti: string;
  type: 'refresh';
}

function getAccessSecret(): string {
  if (!env.JWT_ACCESS_SECRET) {
    throw new AppError('Authentication is not configured on this server.', 500, 'AUTH_CONFIG_ERROR');
  }
  return env.JWT_ACCESS_SECRET;
}

function getRefreshSecret(): string {
  if (!env.JWT_REFRESH_SECRET) {
    throw new AppError('Authentication is not configured on this server.', 500, 'AUTH_CONFIG_ERROR');
  }
  return env.JWT_REFRESH_SECRET;
}

export function signAccessToken(payload: Omit<AccessTokenPayload, 'type'>): string {
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign({ ...payload, type: 'access' }, getAccessSecret(), options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, getAccessSecret());
  if (typeof decoded !== 'object' || decoded === null || decoded.type !== 'access') {
    throw new AppError('Invalid access token.', 401, 'INVALID_TOKEN');
  }
  return decoded as AccessTokenPayload;
}

export function signRefreshToken(payload: Omit<RefreshTokenPayload, 'type'>): string {
  const options: SignOptions = {
    expiresIn: `${env.JWT_REFRESH_EXPIRES_DAYS}d`,
  };
  return jwt.sign({ ...payload, type: 'refresh' }, getRefreshSecret(), options);
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, getRefreshSecret());
  if (typeof decoded !== 'object' || decoded === null || decoded.type !== 'refresh') {
    throw new AppError('Invalid refresh token.', 401, 'INVALID_REFRESH_TOKEN');
  }
  return decoded as RefreshTokenPayload;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
