import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { handleRoute } from "@/lib/api";

const registerSchema = z.object({
  email: z.email("Invalid email"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password must be less than 72 characters"),
  name: z.string().min(1, "Name is required").max(100, "Name too long"),
});

async function register(request: Request): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    const firstError = parsed.error.issues[0];
    const message = firstError?.message ?? "Validation failed";
    return Response.json({ error: message }, { status: 400 });
  }

  const { email, password, name } = parsed.data;

  const [existing] = await getDb()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing) {
    return Response.json({ error: "Email already registered" }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await getDb().insert(users).values({
    email,
    name,
    passwordHash,
  });

  return Response.json({ ok: true }, { status: 201 });
}

export async function POST(request: Request) {
  return handleRoute(() => register(request));
}
