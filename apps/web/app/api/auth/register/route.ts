import { getDb } from "@kensai/db";
import { users } from "@kensai/db/schema";
import { and, eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { auth } from "@/auth";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { emailSchema, firstIssue, passwordSchema } from "@/lib/accountSchemas";
import { sendVerificationEmail } from "@/lib/accountEmails";
import { validateDisplayName } from "@/lib/displayName";
import { MINIMUM_AGE } from "@/lib/legal";
import { clientIp, RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().max(64, "Name too long"),
  acceptTerms: z.literal(true, `Please confirm you are ${MINIMUM_AGE} or older and accept the terms`),
});

/**
 * Create an account. If the caller is signed in as a guest, the guest row is
 * upgraded in place so runs, souls and unlocks carry over. A verification email
 * goes out; the name appears on public boards once the email is verified.
 */
async function register(request: Request): Promise<Response> {
  const limited = await rateLimited(getDb(), `register:${clientIp(request)}`, RATE_LIMITS.register);
  if (limited !== null) return limited;

  const json = await readJson(request);
  if (!json.ok) return jsonError(400, "Invalid JSON");

  const parsed = registerSchema.safeParse(json.body);
  if (!parsed.success) return jsonError(400, firstIssue(parsed.error));
  const displayName = validateDisplayName(parsed.data.name);
  if (!displayName.ok) return jsonError(400, displayName.error);

  const { email, password } = parsed.data;
  const name = displayName.name;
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
    if (upgraded) {
      await sendVerificationEmail(db, request, upgraded.id, email);
      return Response.json({ ok: true, upgraded: true }, { status: 200 });
    }
  }

  const [created] = await db.insert(users).values({ email, name, displayName: name, passwordHash }).returning({ id: users.id });
  if (created) await sendVerificationEmail(db, request, created.id, email);
  return Response.json({ ok: true, upgraded: false }, { status: 201 });
}

export async function POST(request: Request) {
  return handleRoute(() => register(request));
}
