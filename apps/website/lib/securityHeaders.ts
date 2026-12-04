/**
 * Security headers on every response (next.config.ts `headers()`), read at
 * build time. No script-src policy: Next's inline scripts, Sentry and ad
 * providers would need nonces; these headers cover framing, sniffing,
 * referrers, plugins and HTTPS.
 */
export interface SecurityHeader {
  readonly key: string;
  readonly value: string;
}

/**
 * Portals iframe our site (`?platform=crazygames`), so the origins allowed to
 * call the API (CORS_ALLOWED_ORIGINS, `https://*.crazygames.com` style) may
 * also frame it. Everyone else is refused, against clickjacking.
 */
export function frameAncestors(allowedOrigins: readonly string[]): string {
  return ["'self'", ...allowedOrigins].join(" ");
}

export function securityHeaders(allowedOrigins: readonly string[]): readonly SecurityHeader[] {
  return [
    {
      key: "Content-Security-Policy",
      value: `frame-ancestors ${frameAncestors(allowedOrigins)}; base-uri 'self'; object-src 'none'`,
    },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // The game uses fullscreen and gamepads (allowed by default); nothing uses these.
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  ];
}
