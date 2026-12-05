import { desc, eq } from "drizzle-orm";
import { getDb } from "@kensai/db";
import { accounts, events, playerItems, playerProfiles, runs, users, userSettings } from "@kensai/db/schema";
import { handleRoute, jsonError } from "@/lib/api";
import { isGuestEmail } from "@/lib/auth";
import { currentUser } from "@/lib/profiles";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

/** Download everything stored about the signed-in player as JSON. Password hashes and OAuth tokens are never included. */
export async function GET() {
  return handleRoute(async () => {
    const sessionUser = await currentUser();
    if (sessionUser === null) return jsonError(401, "Unauthorized");
    const db = getDb();
    const limited = await rateLimited(db, `export:${sessionUser.id}`, RATE_LIMITS.accountExport);
    if (limited !== null) return limited;

    const userId = sessionUser.id;
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        isGuest: users.isGuest,
        emailVerified: users.emailVerified,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user) return jsonError(404, "User not found");

    const [profile, settings, runRows, eventRows, linkedAccounts, itemRows] = await Promise.all([
      db.select().from(playerProfiles).where(eq(playerProfiles.userId, userId)).limit(1),
      db.select().from(userSettings).where(eq(userSettings.userId, userId)).limit(1),
      db.select().from(runs).where(eq(runs.userId, userId)).orderBy(desc(runs.startedAt)),
      db
        .select({ name: events.name, props: events.props, platform: events.platform, createdAt: events.createdAt })
        .from(events)
        .where(eq(events.userId, userId))
        .orderBy(desc(events.createdAt)),
      db
        .select({ provider: accounts.providerId, createdAt: accounts.createdAt })
        .from(accounts)
        .where(eq(accounts.userId, userId)),
      db.select().from(playerItems).where(eq(playerItems.userId, userId)).orderBy(desc(playerItems.createdAt)),
    ]);

    const body = {
      exportedAt: new Date().toISOString(),
      // Guests only have a placeholder email.
      user: { ...user, email: user.isGuest || isGuestEmail(user.email) ? null : user.email },
      linkedAccounts,
      profile: profile[0] ?? null,
      settings: settings[0]?.settings ?? null,
      // The run seed stays on the server: with it, an active run's floors and drops could be worked out ahead.
      runs: runRows.map(({ seed: serverSeed, ...run }) => {
        void serverSeed;
        return run;
      }),
      items: itemRows,
      events: eventRows,
    };
    return new Response(JSON.stringify(body, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": 'attachment; filename="kensai-data.json"',
        "Cache-Control": "no-store",
      },
    });
  });
}
