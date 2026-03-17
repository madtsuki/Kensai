const ASSETS_BASE = "/assets";

/**
 * Returns the full asset URL for a path relative to the assets root.
 * Use exact case matching the filesystem (important on Linux).
 */
export function assetPath(relative: string): string {
  return `${ASSETS_BASE}/${relative}`;
}
