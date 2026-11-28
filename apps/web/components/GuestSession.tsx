"use client";

import { useEffect, useRef, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { loadSettingsFromApi } from "@kensai/settings/settings";
import { ApiService } from "@kensai/game/services/ApiService";
import { MetaState } from "@kensai/game/state/MetaState";

const GUEST_TOKEN_KEY = "kensai-guest-token";

function readGuestToken(): string {
  try {
    return localStorage.getItem(GUEST_TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

function storeGuestToken(token: string): void {
  try {
    localStorage.setItem(GUEST_TOKEN_KEY, token);
  } catch {
    // Without storage the guest only lasts as long as the session cookie.
  }
}

/** Forget the stored guest (after account deletion), so the next visit starts fresh. */
export function clearGuestToken(): void {
  try {
    localStorage.removeItem(GUEST_TOKEN_KEY);
  } catch {
    // Nothing stored.
  }
}

async function rememberGuest(): Promise<void> {
  const response = await fetch("/api/guest/token", { credentials: "include" });
  if (!response.ok) return;
  const body: unknown = await response.json();
  if (typeof body === "object" && body !== null && "token" in body && typeof body.token === "string") {
    storeGuestToken(body.token);
  }
}

/**
 * Makes sure every visitor has a session: signs in as a guest when needed
 * (restoring the same guest from a stored token), then syncs settings and the
 * server profile (souls, unlocks) into the game's MetaState.
 */
export function GuestSession({ children }: { children: React.ReactNode }) {
  const { data: session, status, update } = useSession();
  const [ready, setReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const signingIn = useRef(false);

  useEffect(() => {
    if (status === "loading" || offline) return;
    if (status === "unauthenticated") {
      if (signingIn.current) return;
      signingIn.current = true;
      void signIn("guest", { token: readGuestToken(), redirect: false })
        .then(async (result) => {
          if (result?.error) {
            // No database or auth backend: let the game run offline (no saving).
            setOffline(true);
            setReady(true);
            return;
          }
          await update();
        })
        .catch(() => {
          setOffline(true);
          setReady(true);
        })
        .finally(() => {
          signingIn.current = false;
        });
      return;
    }

    let cancelled = false;
    void (async () => {
      if (session?.user?.isGuest === true) await rememberGuest();
      await loadSettingsFromApi();
      try {
        const profile = await ApiService.getProfile();
        if (profile !== null) MetaState.get().applyServerProfile(profile);
      } catch (error) {
        console.warn("Could not load profile", error);
      }
      if (!cancelled) setReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [status, session?.user?.id, session?.user?.isGuest, update, offline]);

  if (!ready) {
    return (
      <div className="flex-1 min-h-0 flex items-center justify-center text-muted-foreground font-mono">
        Preparing your adventure...
      </div>
    );
  }
  return <>{children}</>;
}
