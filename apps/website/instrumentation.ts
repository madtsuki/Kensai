import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions } from "@/lib/monitoring/options";

/** Server and edge error monitoring (API routes, server components, middleware). */
export async function register(): Promise<void> {
  const options = baseSentryOptions(process.env.SENTRY_DSN ?? process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.VERCEL_ENV);
  if (process.env.NEXT_RUNTIME === "nodejs" || process.env.NEXT_RUNTIME === "edge") {
    Sentry.init(options);
  }
  // `next dev` only: seed the dev admin account (lib/devAdmin.ts). Never blocks startup.
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NODE_ENV === "development") {
    const { seedDevAdmin } = await import("@/lib/devSeed");
    seedDevAdmin().catch((error: unknown) => {
      console.warn("dev admin: seed failed (is the database running?):", error instanceof Error ? error.message : error);
    });
  }
}

/** Uncaught errors in route handlers, server components and middleware. */
export const onRequestError = Sentry.captureRequestError;
