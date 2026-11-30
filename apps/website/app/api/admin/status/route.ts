import { isDatabaseConfigured } from "@kensai/db";
import { currentAdmin } from "@/lib/admin";
import { handleRoute } from "@/lib/api";

/** Whether the signed-in user is an admin, so the site menus can show the admin link. Everyone else gets `false`. */
export async function GET() {
  return handleRoute(async () => {
    if (!isDatabaseConfigured()) return Response.json({ admin: false });
    const admin = (await currentAdmin()) !== null;
    return Response.json({ admin }, { headers: { "Cache-Control": "private, no-store" } });
  });
}
