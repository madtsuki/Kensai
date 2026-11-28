import { handleRoute, jsonError } from "@/lib/api";
import { currentUser } from "@/lib/profiles";
import { signGuestToken } from "@/lib/guest";

/** A token that restores this guest later (stored in localStorage by the client). */
export async function GET() {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");
    if (!user.isGuest) return jsonError(400, "Not a guest");
    return Response.json({ token: signGuestToken(user.id) });
  });
}
