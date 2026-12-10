"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/authClient";
import { MINIMUM_AGE } from "@/lib/legal";

/**
 * "Continue with madtsuki", the only way to sign in to a Kensai account. A guest who signs in keeps
 * their progress: the anonymous plugin moves it to the account after the callback (lib/auth.ts).
 */
export function MadtsukiSignInButton({ callbackUrl, enabled }: { readonly callbackUrl: string; readonly enabled: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  if (!enabled) return <p className="text-sm text-muted-foreground">Sign-in is not available right now. You can keep playing as a guest.</p>;

  const start = async () => {
    setError(null);
    setStarting(true);
    const result = await authClient.signIn.social({ provider: "madtsuki", callbackURL: callbackUrl, errorCallbackURL: "/sign-in" });
    // On success the browser is already on its way to madtsuki.com.
    if (result.error) {
      setError("Could not start madtsuki sign-in. Please try again.");
      setStarting(false);
    }
  };

  return (
    <div className="grid gap-2">
      <Button type="button" disabled={starting} onClick={() => void start()}>
        {starting ? "Opening madtsuki…" : "Continue with madtsuki"}
      </Button>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-center text-xs text-muted-foreground">
        One madtsuki account works in every madtsuki game. By continuing you confirm you are {MINIMUM_AGE} or older and accept
        the{" "}
        <Link href="/terms" className="underline">
          terms
        </Link>
        .
      </p>
    </div>
  );
}
