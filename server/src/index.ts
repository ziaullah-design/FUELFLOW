import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import {
  startAutomatedBackupScheduler,
  stopAutomatedBackupScheduler,
} from './services/backup.service.js';
import { runSubscriptionExpirySweep } from './services/subscription.service.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`FUELFLOW API server listening on http://localhost:${env.PORT} (${env.APP_ENV})`);
  startAutomatedBackupScheduler();
  void runSubscriptionExpirySweep().catch((err) => {
    console.error('Subscription expiry sweep failed:', err);
  });
});

const sweepInterval = setInterval(() => {
  void runSubscriptionExpirySweep().catch((err) => {
    console.error('Scheduled subscription expiry sweep failed:', err);
  });
}, 6 * 60 * 60 * 1000);

let isShuttingDown = false;
async function gracefulShutdown(): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  clearInterval(sweepInterval);

  await Promise.all([
    new Promise<void>((resolve) => server.close(() => resolve())),
    stopAutomatedBackupScheduler(30_000),
  ]);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(0);
}

process.on('SIGTERM', () => {
  void gracefulShutdown();
});

process.on('SIGINT', () => {
  void gracefulShutdown();
});
