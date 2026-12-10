"use client";

import { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/authClient";
import { MINIMUM_AGE } from "@/lib/legal";
import type { OAuthProviderOption } from "@/lib/oauthProviders";

/**
 * "Continue with madtsuki/Google/Discord" buttons for the providers the server
 * has configured (none renders nothing). When the visitor is a guest, Better Auth
 * moves the guest's progress to the account after the OAuth callback (madtsuki
 * too: genericOAuth providers use the same `/sign-in/social` and `/callback/:id`).
 */
export function OAuthButtons({
  providers,
  callbackUrl,
}: {
  readonly providers: readonly OAuthProviderOption[];
  readonly callbackUrl: string;
}) {
  const [error, setError] = useState<string | null>(null);

  if (providers.length === 0) return null;

  const start = async (provider: OAuthProviderOption) => {
    setError(null);
    const result = await authClient.signIn.social({
      provider: provider.id,
      callbackURL: callbackUrl,
      errorCallbackURL: "/sign-in",
    });
    if (result.error) setError(`Could not start ${provider.name} sign-in. Please try again.`);
  };

  return (
    <div className="grid gap-2">
      {providers.map((provider) => (
        <Button key={provider.id} type="button" variant="outline" onClick={() => void start(provider)}>
          Continue with {provider.name}
        </Button>
      ))}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <p className="text-center text-xs text-muted-foreground">
        By continuing you confirm you are {MINIMUM_AGE} or older and accept the{" "}
        <Link href="/terms" className="underline">
          terms
        </Link>
        . Or use your email:
      </p>
    </div>
  );
}
