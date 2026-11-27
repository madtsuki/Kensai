"use client";

import { useEffect, useState } from "react";
import { getProviders, signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";

interface OAuthProvider {
  readonly id: string;
  readonly name: string;
}

/**
 * "Continue with Google/Discord" buttons for the providers the server has
 * configured (none renders nothing). The current guest is remembered first so
 * the OAuth callback upgrades it instead of starting a fresh account.
 */
export function OAuthButtons({ callbackUrl }: { readonly callbackUrl: string }) {
  const [providers, setProviders] = useState<readonly OAuthProvider[]>([]);

  useEffect(() => {
    let cancelled = false;
    getProviders()
      .then((all) => {
        if (cancelled || all === null) return;
        setProviders(
          Object.values(all)
            .filter((provider) => provider.type === "oauth" || provider.type === "oidc")
            .map((provider) => ({ id: provider.id, name: provider.name }))
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  if (providers.length === 0) return null;

  const start = async (providerId: string) => {
    await fetch("/api/auth/link-guest", { method: "POST" }).catch(() => undefined);
    await signIn(providerId, { callbackUrl });
  };

  return (
    <div className="grid gap-2">
      {providers.map((provider) => (
        <Button key={provider.id} type="button" variant="outline" onClick={() => void start(provider.id)}>
          Continue with {provider.name}
        </Button>
      ))}
      <p className="text-center text-xs text-muted-foreground">or use your email</p>
    </div>
  );
}
