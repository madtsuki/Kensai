"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { getPlatform } from "@kensai/game/platform";
import { ApiService } from "@kensai/game/services/ApiService";
import { MetaState } from "@kensai/game/state/MetaState";
import { authClient, isSigningOut } from "@/lib/authClient";
import { ALREADY_SIGNED_IN, nextGuestSessionStep } from "@/lib/guestSession";
import { isPublicKensaiPath } from "@/lib/publicPages";
import { loadSettingsFromApi } from "@kensai/settings/settings";

async function syncFromServer(): Promise<void> {
  await loadSettingsFromApi();
  try {
    const profile = await ApiService.getProfile();
    if (profile !== null) MetaState.get().applyServerProfile(profile);
  } catch (error) {
    console.warn("Could not load profile", error);
  }
}

/**
 * Makes sure every visitor has a session: signs in as a guest (Better Auth
 * anonymous plugin) when the server says there is none, then syncs settings
 * and the server profile (souls, unlocks) into the game's MetaState. A failed
 * session check is retried and never answered with a guest, since the guest's
 * cookie would replace a signed-in account's (`lib/guestSession.ts`).
 * On CrazyGames and itch.io the session is a bearer token instead of a cookie
 * (see ApiService.ensureGuestSession).
 * Public pages (`lib/publicPages.ts`) render at once and start no session.
 */
export function GuestSession({ children }: { children: React.ReactNode }) {
  const isPublicPage = isPublicKensaiPath(usePathname());
  const { data: session, isPending, error: sessionError, refetch } = authClient.useSession();
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const signingIn = useRef(false);
  const retriesUsed = useRef(0);
  const syncedUserId = useRef<string | null>(null);
  const usesBearer = getPlatform().id !== "web";
  const userId = session?.user.id ?? null;

  useEffect(() => {
    if (offline || isPublicPage) return;
    let cancelled = false;
    const finish = (isOffline: boolean) => {
      if (cancelled) return;
      if (isOffline) setOffline(true);
      setReady(true);
    };

    if (usesBearer) {
      void ApiService.ensureGuestSession().then(async (signedIn) => {
        if (signedIn) await syncFromServer();
        finish(!signedIn);
      });
      return () => {
        cancelled = true;
      };
    }

    const step = nextGuestSessionStep({
      isPending,
      userId,
      failed: sessionError !== null,
      retriesUsed: retriesUsed.current,
      signingOut: isSigningOut(),
    });
    switch (step.kind) {
      case "wait":
        return;
      case "retry": {
        retriesUsed.current += 1;
        const timer = window.setTimeout(() => void refetch(), step.delayMs);
        return () => window.clearTimeout(timer);
      }
      case "offline":
        // The server can't confirm the session: play without saving rather than risk replacing an account with a guest.
        finish(true);
        return;
      case "sign-in-guest": {
        if (signingIn.current) return;
        signingIn.current = true;
        // useSession picks up the new session; this effect then runs again with a user id.
        void authClient.signIn
          .anonymous()
          .then(async (result) => {
            if (result.error === null) return;
            // The browser holds an account session after all: load it.
            if (result.error.code === ALREADY_SIGNED_IN) {
              await refetch();
              return;
            }
            // No database or auth backend: let the game run offline (no saving).
            finish(true);
          })
          .catch(() => finish(true))
          .finally(() => {
            signingIn.current = false;
          });
        return;
      }
      case "sync":
        retriesUsed.current = 0;
        // A failed background refetch keeps the user: no second sync for it.
        if (syncedUserId.current === step.userId) return;
        void syncFromServer().then(() => {
          if (!cancelled) syncedUserId.current = step.userId;
          finish(false);
        });
        return () => {
          cancelled = true;
        };
      default: {
        const exhaustiveCheck: never = step;
        throw new Error(`Unhandled guest session step: ${JSON.stringify(exhaustiveCheck)}`);
      }
    }
  }, [usesBearer, isPending, userId, sessionError, refetch, offline, isPublicPage]);

  if (!ready && !isPublicPage) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center text-muted-foreground font-mono">
        Preparing your adventure...
      </div>
    );
  }
  return <>{children}</>;
}
