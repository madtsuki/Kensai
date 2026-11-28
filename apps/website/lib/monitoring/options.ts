import type { Breadcrumb, ErrorEvent } from "@sentry/nextjs";
import { scrubEvent, scrubValue } from "./scrub";

/**
 * Sentry options shared by browser, Node and edge. Monitoring is off unless a
 * DSN is configured, so local runs and forks send nothing.
 */
export function baseSentryOptions(dsn: string | undefined, environment: string | undefined) {
  return {
    ...(dsn ? { dsn } : {}),
    enabled: Boolean(dsn),
    environment: environment || "local",
    ...(process.env.NEXT_PUBLIC_SENTRY_RELEASE ? { release: process.env.NEXT_PUBLIC_SENTRY_RELEASE } : {}),
    // Errors only: no performance tracing or session replay (cost and privacy).
    tracesSampleRate: 0,
    sendDefaultPii: false,
    beforeSend: (event: ErrorEvent): ErrorEvent => scrubEvent(event),
    beforeBreadcrumb: (breadcrumb: Breadcrumb): Breadcrumb => {
      for (const key of Object.keys(breadcrumb)) {
        Reflect.set(breadcrumb, key, scrubValue(Reflect.get(breadcrumb, key)));
      }
      return breadcrumb;
    },
  };
}
