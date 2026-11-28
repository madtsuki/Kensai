import * as Sentry from "@sentry/nextjs";

/** Report an error that a route caught and turned into a 5xx response. */
export function captureServerError(error: unknown): void {
  Sentry.captureException(error, { tags: { source: "api-route" } });
}
