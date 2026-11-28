import { auth } from "@/auth";
import { signGuestToken } from "@/lib/guest";
import { LINK_GUEST_COOKIE } from "@/lib/oauth";

/**
 * Called right before an OAuth redirect. Remembers the current guest in a
 * short-lived httpOnly cookie so the OAuth callback can upgrade that guest
 * (keeping runs, souls and unlocks) instead of creating a new account.
 */
export async function POST() {
  const session = await auth();
  const response = Response.json({ ok: true });
  if (session?.user?.isGuest === true && session.user.id) {
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    response.headers.append(
      "Set-Cookie",
      `${LINK_GUEST_COOKIE}=${signGuestToken(session.user.id)}; Path=/; Max-Age=600; HttpOnly; SameSite=Lax${secure}`
    );
  }
  return response;
}
