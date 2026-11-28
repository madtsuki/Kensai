import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Guest tokens let a guest get back into the same account after their session
 * cookie is gone. Format: `<userId>.<hmac>` signed with AUTH_SECRET.
 */
function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is required for guest tokens");
  return value;
}

function signature(userId: string): string {
  return createHmac("sha256", secret()).update(`guest:${userId}`).digest("base64url");
}

export function signGuestToken(userId: string): string {
  return `${userId}.${signature(userId)}`;
}

/** Returns the user id for a valid token, or null. */
export function verifyGuestToken(token: string): string | null {
  const separator = token.lastIndexOf(".");
  if (separator <= 0) return null;
  const userId = token.slice(0, separator);
  const provided = Buffer.from(token.slice(separator + 1));
  const expected = Buffer.from(signature(userId));
  if (provided.length !== expected.length) return null;
  return timingSafeEqual(provided, expected) ? userId : null;
}

export function guestDisplayName(): string {
  return `Guest-${randomBytes(2).toString("hex").toUpperCase()}`;
}
