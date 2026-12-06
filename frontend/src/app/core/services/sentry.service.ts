import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

type SentryModule = typeof import('@sentry/browser');

/**
 * Lazy-loaded Sentry browser error tracking service.
 * Dynamically imports @sentry/browser after initial page paint (or immediately on first error)
 * so it adds 0 KB to the initial JavaScript bundle and protects mobile FCP/LCP/TBT.
 */
@Injectable({
  providedIn: 'root',
})
export class SentryService {
  private sentryPromise: Promise<SentryModule | null> | null = null;
  private scheduled = false;

  private isEnabled(): boolean {
    return Boolean(
      environment.production &&
        environment.sentryDsn &&
        typeof window !== 'undefined',
    );
  }

  /**
   * Defer Sentry initialization until after initial render and idle time.
   */
  public scheduleInit(): void {
    if (this.scheduled || !this.isEnabled()) {
      return;
    }
    this.scheduled = true;

    const trigger = (): void => {
      void this.ensureInitialized();
    };

    window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(trigger, { timeout: 2000 });
      } else {
        trigger();
      }
    }, 4500);
  }

  /**
   * Capture an unexpected frontend error asynchronously.
   */
  public captureError(error: unknown, extras?: Record<string, unknown>): void {
    if (!this.isEnabled()) {
      return;
    }

    void this.ensureInitialized().then((Sentry) => {
      if (!Sentry) {
        return;
      }
      Sentry.withScope((scope) => {
        if (extras) {
          scope.setExtras(extras);
        }
        if (error instanceof Error) {
          Sentry.captureException(error);
        } else {
          Sentry.captureMessage(
            typeof error === 'string' ? error : 'Unhandled non-Error exception',
            'error',
          );
        }
      });
    });
  }

  private ensureInitialized(): Promise<SentryModule | null> {
    if (!this.isEnabled()) {
      return Promise.resolve(null);
    }

    if (!this.sentryPromise) {
      this.sentryPromise = import('@sentry/browser')
        .then((Sentry) => {
          Sentry.init({
            dsn: environment.sentryDsn,
            environment: 'production',
            tracesSampleRate: 0.1,
          });
          return Sentry;
        })
        .catch(() => null);
    }

    return this.sentryPromise;
  }
}
