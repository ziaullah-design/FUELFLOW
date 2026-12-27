import { Router } from 'express';
import { env } from '../config/env.js';
import { prisma } from '../db/prisma.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'fuelflow-server',
      environment: env.APP_ENV,
      nodeEnv: env.NODE_ENV,
      currency: 'PKR',
      database: env.DATABASE_URL ? 'configured' : 'not_configured',
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

healthRouter.get('/ready', async (_req, res) => {
  if (!env.DATABASE_URL) {
    res.status(503).json({
      success: false,
      error: { code: 'DB_NOT_CONFIGURED', message: 'Database is not configured.' },
    });
    return;
  }

  const start = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      success: true,
      data: {
        status: 'ready',
        environment: env.APP_ENV,
        database: 'connected',
        latencyMs: Date.now() - start,
        timestamp: new Date().toISOString(),
      },
    });
  } catch {
    res.status(503).json({
      success: false,
      error: { code: 'DB_UNREACHABLE', message: 'Database connectivity check failed.' },
    });
  }
});
