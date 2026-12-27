import { createApp } from './app.js';
import { env } from './config/env.js';
import { prisma } from './db/prisma.js';
import {
  startAutomatedBackupScheduler,
  stopAutomatedBackupScheduler,
} from './services/backup.service.js';
import {
  startAutomatedBillingScheduler,
  stopAutomatedBillingScheduler,
} from './services/billingAutomation.service.js';
import { runSubscriptionExpirySweep } from './services/subscription.service.js';
import { createGracefulShutdown } from './utils/shutdown.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`FUELFLOW API server listening on http://localhost:${env.PORT} (${env.APP_ENV})`);
  startAutomatedBackupScheduler();
  startAutomatedBillingScheduler();
  void runSubscriptionExpirySweep().catch((err) => {
    console.error('Subscription expiry sweep failed:', err);
  });
});

const sweepInterval = setInterval(() => {
  void runSubscriptionExpirySweep().catch((err) => {
    console.error('Scheduled subscription expiry sweep failed:', err);
  });
}, 6 * 60 * 60 * 1000);

const gracefulShutdown = createGracefulShutdown({
  server,
  gracePeriodMs: 30_000,
  onBeforeClose: () => {
    clearInterval(sweepInterval);
  },
  stopBackups: async () => {
    await Promise.all([stopAutomatedBackupScheduler(), stopAutomatedBillingScheduler()]);
  },
  disconnectDb: () => prisma.$disconnect(),
  exit: (code) => process.exit(code),
});

process.on('SIGTERM', () => {
  void gracefulShutdown();
});

process.on('SIGINT', () => {
  void gracefulShutdown();
});
