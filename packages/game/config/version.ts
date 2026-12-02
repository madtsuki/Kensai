/**
 * The game's version (apps/kensai/package.json), inlined at build time by
 * apps/website/next.config.ts and apps/kensai/vite.config.ts. Empty when unknown.
 */
export const GAME_VERSION = process.env.NEXT_PUBLIC_GAME_VERSION ?? "";
