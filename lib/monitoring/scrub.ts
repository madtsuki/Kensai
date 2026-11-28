/**
 * Personal-data scrubbing for error events (client, server and edge). Removes
 * emails, auth tokens, cookies and IPs before anything leaves the process.
 * Works on plain JSON-like values so it can be unit-tested without Sentry.
 */
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** token=..., password=..., code=... in URLs and messages. */
const SECRET_PARAM_PATTERN = /\b(token|password|secret|code|session[_-]?token|access_token|id_token)=([^&\s"']+)/gi;
/** Bearer headers and JWT-shaped strings. */
const BEARER_PATTERN = /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi;
const JWT_PATTERN = /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g;
/** Signed guest tokens: `<uuid>.<base64url hmac>`. */
const GUEST_TOKEN_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[A-Za-z0-9_-]{20,}/gi;

const SENSITIVE_KEYS = /^(password|passwordhash|password_hash|token|secret|authorization|cookie|set-cookie|email|ip_address|x-forwarded-for|x-real-ip|guesttoken)$/i;

export const REDACTED = "[redacted]";

export function scrubString(text: string): string {
  return text
    .replace(BEARER_PATTERN, `Bearer ${REDACTED}`)
    .replace(JWT_PATTERN, REDACTED)
    .replace(GUEST_TOKEN_PATTERN, REDACTED)
    .replace(SECRET_PARAM_PATTERN, `$1=${REDACTED}`)
    .replace(EMAIL_PATTERN, REDACTED);
}

/** Deep-copies a JSON-like value with sensitive keys dropped and strings scrubbed. */
export function scrubValue(value: unknown, depth = 0): unknown {
  if (depth > 12) return REDACTED;
  if (typeof value === "string") return scrubString(value);
  if (Array.isArray(value)) return value.map((item) => scrubValue(item, depth + 1));
  if (typeof value === "object" && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = SENSITIVE_KEYS.test(key) ? REDACTED : scrubValue(entry, depth + 1);
    }
    return result;
  }
  return value;
}

interface ScrubbableEvent {
  user?: { id?: string | number } | undefined;
  request?: { cookies?: unknown; data?: unknown } | undefined;
}

/**
 * Scrub an error event in place and return it. The user id (an opaque uuid)
 * is kept so errors can be grouped per player; everything else about the user
 * is dropped, as are request cookies and bodies.
 */
export function scrubEvent<T extends ScrubbableEvent>(event: T): T {
  const userId = event.user?.id;
  for (const key of Object.keys(event)) {
    Reflect.set(event, key, scrubValue(Reflect.get(event, key)));
  }
  event.user = userId === undefined ? undefined : { id: userId };
  if (event.request) {
    event.request.cookies = undefined;
    if (event.request.data !== undefined) event.request.data = REDACTED;
  }
  return event;
}
