/**
 * Phaser-free error reporting seam. The game registers a context provider
 * (scene, seed, floor, room); the host (Next.js client instrumentation, or
 * nothing in the standalone build) registers a sink that ships errors to the
 * monitoring tool. Game code never imports the monitoring SDK directly.
 */
export interface GameErrorContext {
  readonly scenes: string;
  readonly runId: string | null;
  readonly seed: string | null;
  readonly floor: number | null;
  readonly room: string | null;
}

type ContextProvider = () => GameErrorContext | null;
type ErrorSink = (error: unknown) => void;

let contextProvider: ContextProvider | null = null;
let errorSink: ErrorSink | null = null;

export function setGameErrorContextProvider(provider: ContextProvider | null): void {
  contextProvider = provider;
}

/** The current game context, or null when no game is running. Never throws. */
export function currentGameErrorContext(): GameErrorContext | null {
  try {
    return contextProvider?.() ?? null;
  } catch {
    return null;
  }
}

export function setErrorSink(sink: ErrorSink | null): void {
  errorSink = sink;
}

/** Report a caught error (uncaught ones are picked up by the global handlers). */
export function reportError(error: unknown): void {
  if (errorSink === null) {
    console.error(error);
    return;
  }
  errorSink(error);
}

/** Flatten the context into monitoring tags (strings only). */
export function gameErrorTags(context: GameErrorContext): Record<string, string> {
  const tags: Record<string, string> = { scene: context.scenes };
  if (context.seed !== null) tags.seed = context.seed;
  if (context.floor !== null) tags.floor = String(context.floor);
  if (context.room !== null) tags.room = context.room;
  if (context.runId !== null) tags.runId = context.runId;
  return tags;
}
