import * as Sentry from '@sentry/node';
import config from './environment';
import logger from '../utils/logger';

let sentryInitialized = false;

/**
 * Initialize Sentry error tracking in non-test environments when SENTRY_DSN is configured.
 */
export function initSentry(): boolean {
  if (sentryInitialized) {
    return true;
  }

  if (config.NODE_ENV === 'test' || !config.SENTRY_DSN) {
    return false;
  }

  Sentry.init({
    dsn: config.SENTRY_DSN,
    environment: config.NODE_ENV,
    tracesSampleRate: 0.1,
  });

  sentryInitialized = true;
  logger.info('Sentry error monitoring initialized');
  return true;
}

/**
 * Report an unexpected server error to Sentry when active.
 */
export function captureBackendException(
  error: unknown,
  context?: Record<string, unknown>,
): void {
  if (!sentryInitialized) {
    return;
  }

  Sentry.withScope((scope) => {
    if (context) {
      scope.setContext('request', context);
    }
    Sentry.captureException(error);
  });
}

/**
 * Flush pending Sentry events gracefully before process exit.
 */
export async function flushSentry(timeoutMs = 2000): Promise<void> {
  if (!sentryInitialized) {
    return;
  }
  try {
    await Sentry.flush(timeoutMs);
  } catch {
    // Ignore flush failures during shutdown
  }
}

export function isSentryInitialized(): boolean {
  return sentryInitialized;
}
