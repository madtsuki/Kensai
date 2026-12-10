/**
 * The site's base URL from the environment (`AUTH_URL`, `NEXT_PUBLIC_SITE_URL`, else the Vercel
 * deployment), or undefined to fall back to the request. No trailing slash.
 */
export function configuredBaseUrl(): string | undefined {
  const configured = process.env.AUTH_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return undefined;
}

