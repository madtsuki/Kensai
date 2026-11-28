import * as Sentry from "@sentry/nextjs";
import { baseSentryOptions } from "@/lib/monitoring/options";
import { scrubEvent } from "@/lib/monitoring/scrub";
import { currentGameErrorContext, gameErrorTags, setErrorSink } from "@kensai/game/services/errorReporting";

// Browser error monitoring. Uncaught errors and unhandled rejections (including
// ones thrown inside Phaser scenes) are captured by Sentry's global handlers and
// tagged with the scene, seed, floor and room they happened in.
const options = baseSentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN, process.env.NEXT_PUBLIC_VERCEL_ENV);

Sentry.init({
  ...options,
  beforeSend: (event) => {
    const game = currentGameErrorContext();
    if (game !== null) {
      event.tags = { ...event.tags, ...gameErrorTags(game) };
      event.contexts = { ...event.contexts, game: { ...game } };
    }
    return scrubEvent(event);
  },
});

setErrorSink((error) => Sentry.captureException(error));

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
