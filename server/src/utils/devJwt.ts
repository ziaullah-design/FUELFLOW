import crypto from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export interface DevAccessTokenPayload {
  sub: string;
  aud: 'fuelflow-developer';
  type: 'dev_access';
}

export interface DevRefreshTokenPayload {
  sub: string;
  familyId: string;
  jti: string;
  aud: 'fuelflow-developer';
  type: 'dev_refresh';
}

function getDevAccessSecret(): string {
  if (env.DEV_JWT_ACCESS_SECRET) return env.DEV_JWT_ACCESS_SECRET;
  if (env.NODE_ENV !== 'production' && env.JWT_ACCESS_SECRET) {
    return crypto.createHash('sha256').update(`dev_access:${env.JWT_ACCESS_SECRET}`).digest('hex');
  }
  throw new AppError('Developer authentication is not configured.', 500, 'DEV_AUTH_CONFIG_ERROR');
}

function getDevRefreshSecret(): string {
  if (env.DEV_JWT_REFRESH_SECRET) return env.DEV_JWT_REFRESH_SECRET;
  if (env.NODE_ENV !== 'production' && env.JWT_REFRESH_SECRET) {
    return crypto.createHash('sha256').update(`dev_refresh:${env.JWT_REFRESH_SECRET}`).digest('hex');
  }
  throw new AppError('Developer authentication is not configured.', 500, 'DEV_AUTH_CONFIG_ERROR');
}

export function signDevAccessToken(developerId: string): string {
  const options: SignOptions = {
    expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    audience: 'fuelflow-developer',
  };
  return jwt.sign({ sub: developerId, type: 'dev_access' }, getDevAccessSecret(), options);
}

export function verifyDevAccessToken(token: string): DevAccessTokenPayload {
  const decoded = jwt.verify(token, getDevAccessSecret(), {
    audience: 'fuelflow-developer',
  });
  if (typeof decoded !== 'object' || decoded === null || decoded.type !== 'dev_access') {
    throw new AppError('Invalid developer access token.', 401, 'INVALID_DEV_TOKEN');
  }
  return decoded as DevAccessTokenPayload;
}

export function signDevRefreshToken(developerId: string, familyId: string, jti: string): string {
  const options: SignOptions = {
    expiresIn: `${env.JWT_REFRESH_EXPIRES_DAYS}d`,
    audience: 'fuelflow-developer',
  };
  return jwt.sign({ sub: developerId, familyId, jti, type: 'dev_refresh' }, getDevRefreshSecret(), options);
}

export function verifyDevRefreshToken(token: string): DevRefreshTokenPayload {
  const decoded = jwt.verify(token, getDevRefreshSecret(), {
    audience: 'fuelflow-developer',
  });
  if (typeof decoded !== 'object' || decoded === null || decoded.type !== 'dev_refresh') {
    throw new AppError('Invalid developer refresh token.', 401, 'INVALID_DEV_REFRESH_TOKEN');
  }
  return decoded as DevRefreshTokenPayload;
}
