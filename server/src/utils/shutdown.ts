import type { Server } from 'node:http';

export interface GracefulShutdownOptions {
  server: Server;
  gracePeriodMs?: number;
  onBeforeClose?: () => void;
  stopBackups: (gracePeriodMs: number) => Promise<void>;
  disconnectDb: () => Promise<void>;
  exit?: (code: number) => void;
  logger?: Pick<Console, 'info' | 'warn'>;
}

export interface GracefulShutdownResult {
  forcedHttpClose: boolean;
}

export function createGracefulShutdown(
  options: GracefulShutdownOptions
): () => Promise<GracefulShutdownResult> {
  const gracePeriodMs = options.gracePeriodMs ?? 30_000;
  const logger = options.logger ?? console;
  let shutdownPromise: Promise<GracefulShutdownResult> | null = null;

  return () => {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    shutdownPromise = (async () => {
      options.onBeforeClose?.();

      let forcedHttpClose = false;

      const httpClosePromise = new Promise<void>((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          clearTimeout(forceTimer);
          resolve();
        };

        const forceTimer = setTimeout(() => {
          forcedHttpClose = true;
          logger.warn(
            `Graceful shutdown grace period (${gracePeriodMs}ms) expired; force-closing remaining HTTP connections.`
          );
          if (typeof options.server.closeAllConnections === 'function') {
            options.server.closeAllConnections();
          }
          // Safety fallback in case close callback does not fire immediately
          const fallbackTimer = setTimeout(finish, 250);
          fallbackTimer.unref();
        }, gracePeriodMs);
        forceTimer.unref();

        options.server.close(() => {
          finish();
        });

        if (typeof options.server.closeIdleConnections === 'function') {
          options.server.closeIdleConnections();
        }
      });

      await Promise.all([httpClosePromise, options.stopBackups(gracePeriodMs)]);
      await options.disconnectDb().catch(() => undefined);

      if (forcedHttpClose) {
        logger.warn('Server shutdown completed after force-closing active HTTP connections.');
      } else {
        logger.info('Server shutdown completed gracefully.');
      }

      options.exit?.(0);
      return { forcedHttpClose };
    })();

    return shutdownPromise;
  };
}
