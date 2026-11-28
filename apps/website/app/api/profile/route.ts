import { getDb } from "@kensai/db";
import { handleRoute, jsonError } from "@/lib/api";
import { currentUser, loadProfileView } from "@/lib/profiles";

export async function GET() {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");
    const profile = await loadProfileView(getDb(), user.id);
    if (profile === null) return jsonError(404, "User not found");
    return Response.json({ profile });
  });
}
