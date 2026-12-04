---
"@kensai/website": patch
"@kensai/kensai": patch
---

Security sweep before wider play: Next.js 16.5 (fixes critical advisories), security headers on every page (clickjacking protection that still lets portals frame the game, nosniff, referrer and permissions policies, HSTS), a rate limit on settings saves with client-side debouncing, a short CDN cache on the public item codex, and `shadcn` moved to dev dependencies.
