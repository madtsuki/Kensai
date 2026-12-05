"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { getPlatform } from "@kensai/game/platform";
import { ApiService } from "@kensai/game/services/ApiService";
import { MetaState } from "@kensai/game/state/MetaState";
import { authClient } from "@/lib/authClient";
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
 * anonymous plugin) when needed, then syncs settings and the server profile
 * (souls, unlocks) into the game's MetaState. On CrazyGames and itch.io the session is a
 * bearer token instead of a cookie (see ApiService.ensureGuestSession).
 * Public pages (`lib/publicPages.ts`) render at once and start no session.
 */
export function GuestSession({ children }: { children: React.ReactNode }) {
  const isPublicPage = isPublicKensaiPath(usePathname());
  const { data: session, isPending } = authClient.useSession();
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const signingIn = useRef(false);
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

    if (isPending) return;
    if (userId === null) {
      if (signingIn.current) return;
      signingIn.current = true;
      // useSession picks up the new session; this effect then runs again with a user id.
      void authClient.signIn
        .anonymous()
        .then((result) => {
          // No database or auth backend: let the game run offline (no saving).
          if (result.error) finish(true);
        })
        .catch(() => finish(true))
        .finally(() => {
          signingIn.current = false;
        });
      return;
    }

    void syncFromServer().then(() => finish(false));
    return () => {
      cancelled = true;
    };
  }, [usesBearer, isPending, userId, offline, isPublicPage]);

  if (!ready && !isPublicPage) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center text-muted-foreground font-mono">
        Preparing your adventure...
      </div>
    );
  }
  return <>{children}</>;
}
