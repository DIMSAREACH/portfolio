import { Server } from 'http';
import config from './config/environment';
import { initSentry, captureBackendException, flushSentry } from './config/sentry';

// Initialize Sentry as early as possible before loading Express routes/middleware
initSentry();

import app from './app';
import logger from './utils/logger';
import { connectDatabase, disconnectDatabase } from './config/database';
import { markShuttingDown, resetHealthState } from './utils/healthState';

let server: Server | undefined;
let shutdownInProgress = false;

/**
 * Connect to database and start the HTTP server.
 */
export const startServer = async (): Promise<Server> => {
  try {
    resetHealthState();
    shutdownInProgress = false;

    // 1. Connect to MongoDB database
    await connectDatabase();

    // 2. Start Express server listener
    server = app.listen(config.PORT, () => {
      logger.info(
        `Server running in ${config.NODE_ENV} mode on port ${config.PORT}`,
      );

      // In Render deployments only, keep free tier awake when RENDER_EXTERNAL_URL is explicitly configured
      if (config.NODE_ENV === 'production' && process.env.RENDER_EXTERNAL_URL) {
        const pingInterval = 10 * 60 * 1000;
        const healthUrl = `${process.env.RENDER_EXTERNAL_URL.replace(/\/+$/, '')}/api/v1/health`;

        setInterval(async () => {
          try {
            const res = await fetch(healthUrl);
            logger.info(`[KeepAlive] Pinged ${healthUrl} (status: ${res.status})`);
          } catch (err) {
            logger.warn(`[KeepAlive] Ping failed:`, err);
          }
        }, pingInterval).unref();
      }
    });

    // Align HTTP keep-alive & header timeouts with reverse proxies (Nginx/Cloudflare)
    server.keepAliveTimeout = 65000;
    server.headersTimeout = 66000;
    server.requestTimeout = 30000;

    return server;
  } catch (error) {
    logger.error('Server startup failed:', error);
    process.exit(1);
  }
};

/**
 * Gracefully shut down the server and database connections.
 */
export const handleGracefulShutdown = async (signal: string): Promise<void> => {
  if (shutdownInProgress) {
    return;
  }
  shutdownInProgress = true;
  markShuttingDown();
  logger.info(`${signal} received: closing HTTP server and database connections`);

  const activeServer = server;
  if (activeServer) {
    // Fallback force shutdown if connections fail to close within 10s
    const forceTimer = setTimeout(() => {
      logger.error('Forced shutdown due to timeout');
      process.exit(1);
    }, 10000);
    forceTimer.unref();

    activeServer.close(async (closeErr) => {
      clearTimeout(forceTimer);
      if (closeErr) {
        logger.error('Error closing HTTP server:', closeErr);
      } else {
        logger.info('HTTP server closed');
      }

      try {
        await flushSentry();
        await disconnectDatabase();
        process.exit(closeErr ? 1 : 0);
      } catch (dbErr) {
        logger.error('Error disconnecting database during shutdown:', dbErr);
        process.exit(1);
      }
    });
  } else {
    try {
      await flushSentry();
      await disconnectDatabase();
      process.exit(0);
    } catch (dbErr) {
      logger.error('Error disconnecting database during shutdown:', dbErr);
      process.exit(1);
    }
  }
};

// Process termination signal handlers
process.on('SIGINT', () => {
  void handleGracefulShutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void handleGracefulShutdown('SIGTERM');
});

// Unhandled error handlers
process.on('unhandledRejection', (reason: unknown) => {
  logger.error('Unhandled Promise Rejection:', reason);
  captureBackendException(reason, { source: 'unhandledRejection' });
});

process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught Exception:', error);
  captureBackendException(error, { source: 'uncaughtException' });
  handleGracefulShutdown('UNCAUGHT_EXCEPTION');
});

// Auto-start server in non-test environments
if (config.NODE_ENV !== 'test') {
  startServer();
}

export default server;
