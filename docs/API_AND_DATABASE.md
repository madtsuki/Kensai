# API and Database

## Neon PostgreSQL Setup

1. Create a project at [Neon Console](https://console.neon.tech)
2. Copy the connection string from the dashboard
3. Create `.env.local` in the project root:

```
DATABASE_URL="postgresql://<user>:<password>@<endpoint>.neon.tech/<dbname>?sslmode=require"
```

4. Restart the dev server after adding the env file

## API Route Pattern

Route Handlers live in `app/api/<route>/route.ts`:

```typescript
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";  // Disable static caching

export async function GET() {
  if (!sql) {
    return Response.json({ error: "Database not configured" }, { status: 503 });
  }
  const rows = await sql`SELECT * FROM my_table`;
  return Response.json(rows);
}

export async function POST(request: Request) {
  const body = await request.json();
  // Validate, then insert
  return Response.json({ success: true });
}
```

## Health Check

`GET /api/health` returns:

- `{ ok: true, db: "connected" }` – DB configured and reachable
- `{ ok: true, db: "not configured" }` – No DATABASE_URL
- `{ ok: false, db: "error" }` – DB error

## Future: Clerk Authentication

To gate `/game` (or other routes) with Clerk:

1. Install: `pnpm add @clerk/nextjs`
2. Add `NEXT_PUBLIC_CLERK_*` and `CLERK_SECRET_KEY` to `.env.local`
3. Create `middleware.ts` (or `proxy.ts` in Next 16):

```typescript
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtectedRoute = createRouteMatcher(["/game(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (isProtectedRoute(req)) await auth.protect();
});
```

4. Wrap the app with `<ClerkProvider>` in the root layout

## Future: Paywall Schema

When adding a paywall, consider tables like:

- `users` – id, clerk_user_id, email, created_at
- `subscriptions` – user_id, plan, status, expires_at
- `entitlements` – user_id, feature_key, granted_at

API routes can use `auth()` from Clerk to get the current user, then query these tables before allowing access to premium content.
