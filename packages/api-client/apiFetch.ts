/**
 * Low-level fetch for our API (Phaser-free). On our own site the session
 * cookie authenticates. Portal builds (CrazyGames) may have cookies blocked
 * in the iframe or run on another origin, so they keep a Better Auth bearer
 * token in localStorage and send it as `Authorization: Bearer`.
 */

const AUTH_TOKEN_KEY = "kensai-auth-token";
/** Response header carrying a new bearer token (Better Auth bearer plugin). Same as apps/website/lib/cors.ts. */
const AUTH_TOKEN_HEADER = "set-auth-token";

/** Where the API lives: empty on our site, an absolute origin for standalone builds (NEXT_PUBLIC_API_BASE_URL). */
export function apiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/+$/, "");
}

export function apiUrl(path: string): string {
  return `${apiBaseUrl()}${path}`;
}

export interface TokenStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): TokenStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    // Storage can throw in sandboxed iframes.
    return null;
  }
}

export function readAuthToken(storage: TokenStorage | null = defaultStorage()): string | null {
  try {
    const value = storage?.getItem(AUTH_TOKEN_KEY) ?? null;
    return value && value.length > 0 ? value : null;
  } catch {
    return null;
  }
}

export function storeAuthToken(token: string, storage: TokenStorage | null = defaultStorage()): void {
  try {
    storage?.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // Without storage the token only lives until the page reloads.
  }
}

export function clearAuthToken(storage: TokenStorage | null = defaultStorage()): void {
  try {
    storage?.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Nothing stored.
  }
}

/** Keeps the token Better Auth hands out (or rotates) in a response. */
export function rememberAuthToken(response: Response, storage: TokenStorage | null = defaultStorage()): void {
  const token = response.headers.get(AUTH_TOKEN_HEADER);
  if (token) storeAuthToken(token, storage);
}

/** fetch() against our API with the base URL, cookies and, when present, the bearer token. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const token = readAuthToken();
  if (token !== null && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
  const response = await fetch(apiUrl(path), {
    ...init,
    // Cross-origin builds rely on the bearer token; cookies only for our own site.
    credentials: apiBaseUrl() === "" ? "include" : "omit",
    headers,
  });
  rememberAuthToken(response);
  return response;
}
