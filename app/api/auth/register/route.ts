import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { and, eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/auth";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { clientIp, RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const registerSchema = z.object({
  email: z.email("Invalid email"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be less than 72 characters"),
  name: z.string().trim().min(1, "Name is required").max(32, "Name too long"),
});

/**
 * Create an account. If the caller is signed in as a guest, the guest row is
 * upgraded in place so runs, souls and unlocks carry over.
 */
async function register(request: Request): Promise<Response> {
  const limited = await rateLimited(getDb(), `register:${clientIp(request)}`, RATE_LIMITS.register);
  if (limited !== null) return limited;

  const json = await readJson(request);
  if (!json.ok) return jsonError(400, "Invalid JSON");

  const parsed = registerSchema.safeParse(json.body);
  if (!parsed.success) {
    return jsonError(400, parsed.error.issues[0]?.message ?? "Validation failed");
  }

  const email = parsed.data.email.trim().toLowerCase();
  const { password, name } = parsed.data;
  const db = getDb();

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`)
    .limit(1);
  if (existing) return jsonError(409, "Email already registered");

  const passwordHash = await bcrypt.hash(password, 12);
  const session = await auth();
  const guestId = session?.user?.isGuest === true ? session.user.id : null;

  if (guestId !== null) {
    const [upgraded] = await db
      .update(users)
      .set({ email, name, displayName: name, passwordHash, isGuest: false })
      .where(and(eq(users.id, guestId), eq(users.isGuest, true)))
      .returning({ id: users.id });
    if (upgraded) return Response.json({ ok: true, upgraded: true }, { status: 200 });
  }

  await db.insert(users).values({ email, name, displayName: name, passwordHash });
  return Response.json({ ok: true, upgraded: false }, { status: 201 });
}

export async function POST(request: Request) {
  return handleRoute(() => register(request));
}
