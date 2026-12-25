import { createApp } from './app.js';
import { env } from './config/env.js';
import { runSubscriptionExpirySweep } from './services/subscription.service.js';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`FUELFLOW API server listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  void runSubscriptionExpirySweep().catch((err) => {
    console.error('Subscription expiry sweep failed:', err);
  });
});

const sweepInterval = setInterval(() => {
  void runSubscriptionExpirySweep().catch((err) => {
    console.error('Scheduled subscription expiry sweep failed:', err);
  });
}, 6 * 60 * 60 * 1000);

process.on('SIGTERM', () => {
  clearInterval(sweepInterval);
  server.close(() => {
    process.exit(0);
  });
});
