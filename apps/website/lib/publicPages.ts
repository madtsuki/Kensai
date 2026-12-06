/**
 * Pages of the game shell (`app/(kensai)`): the sidebar, the guest session and the
 * game itself (kept mounted, hidden off the game page). The site header and footer stay off them.
 */
export const GAME_SHELL_PATHS = ["/game", "/about", "/heroes", "/items", "/profile", "/stats", "/settings"] as const;

/**
 * Game-shell pages anyone can read without a session: `GuestSession` renders
 * them straight away (also in the server HTML) and creates no guest for them.
 * The guest session starts once the visitor opens any other game-shell page.
 */
export const PUBLIC_KENSAI_PATHS = ["/about", "/heroes", "/items"] as const;

function matchesAny(paths: readonly string[], pathname: string): boolean {
  return paths.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export function isGameShellPath(pathname: string): boolean {
  return matchesAny(GAME_SHELL_PATHS, pathname);
}

export function isPublicKensaiPath(pathname: string | null): boolean {
  if (pathname === null) return false;
  return matchesAny(PUBLIC_KENSAI_PATHS, pathname);
}
