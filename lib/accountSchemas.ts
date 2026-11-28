import { z } from "zod";

export const emailSchema = z.email("Invalid email").transform((email) => email.trim().toLowerCase());

/** bcrypt only uses the first 72 bytes. */
export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be less than 72 characters");

export const tokenSchema = z.string().min(16).max(128);

/** First validation message, for a 400 response. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Validation failed";
}
