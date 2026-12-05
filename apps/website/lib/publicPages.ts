/**
 * `/kensai` pages anyone can read without a session: `GuestSession` renders
 * them straight away (also in the server HTML) and creates no guest for them.
 * The guest session starts once the visitor opens any other `/kensai` page.
 */
export const PUBLIC_KENSAI_PATHS = ["/kensai/about", "/kensai/heroes", "/kensai/items"] as const;

export function isPublicKensaiPath(pathname: string | null): boolean {
  if (pathname === null) return false;
  return PUBLIC_KENSAI_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
