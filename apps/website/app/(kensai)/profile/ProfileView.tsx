"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ApiService, type Profile } from "@kensai/game/services/ApiService";
import { MetaState } from "@kensai/game/state/MetaState";
import { isPurchasable, isUnlockOffered, requirementLabel, UNLOCKS } from "@kensai/game/shared/meta";
import { MEDAL_IDS, MEDALS, medalCount } from "@kensai/game/shared/medals";
import { MEDAL_ICONS } from "@kensai/game/content/medalIcons";
import { accountLevel } from "@kensai/game/shared/lifetimeXp";
import { AccountCard } from "@/components/AccountCard";
import { InventoryCard } from "@/components/InventoryCard";
import type { OAuthProviderOption } from "@/lib/oauthProviders";

type LoadState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; profile: Profile };

/** Profile page body (client): stats, account, inventory and unlocks. */
export function ProfileView({ oauthProviders }: { readonly oauthProviders: readonly OAuthProviderOption[] }) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    ApiService.getProfile()
      .then((profile) => {
        if (cancelled) return;
        if (profile === null) {
          setState({ status: "error", error: "Not signed in." });
          return;
        }
        MetaState.get().applyServerProfile(profile);
        setState({ status: "ready", profile });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "error", error: "Could not load your profile." });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const purchase = async (unlockId: string) => {
    setMessage(null);
    try {
      const profile = await ApiService.purchaseUnlock(unlockId);
      if (profile === null) return;
      MetaState.get().applyServerProfile(profile);
      setState({ status: "ready", profile });
    } catch {
      setMessage("Not enough souls, or already unlocked.");
    }
  };

  if (state.status === "loading") return <div className="p-8 text-muted-foreground">Loading profile...</div>;
  if (state.status === "error") return <div className="p-8 text-destructive">{state.error}</div>;
  const { profile } = state;

  return (
    <div className="p-8 space-y-6 max-w-3xl">
      <Card>
        <CardHeader>
          <CardTitle>{profile.displayName}</CardTitle>
          <CardDescription>
            {profile.isGuest ? "Playing as a guest" : "Account"} · {profile.souls} souls
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {profile.isGuest && (
            <div className="rounded-md border border-border p-3 text-sm">
              Your progress is saved on this device.{" "}
              <Link href="/sign-up" className="underline">
                Create an account
              </Link>{" "}
              to keep your runs, souls and unlocks everywhere.
            </div>
          )}
          <dl className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4 text-center">
            {[
              ["Runs", profile.totals.runs],
              ["Victories", profile.totals.victories],
              ["Kills", profile.totals.kills],
              ["Best score", profile.totals.bestScore],
              ["Deepest floor", profile.totals.deepestFloor],
              ["Lifetime XP", profile.totals.lifetimeXp ?? 0],
              ["Account level", accountLevel(profile.totals.lifetimeXp ?? 0).level],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-md bg-muted/40 p-3">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <AccountCard
        profile={profile}
        oauthProviders={oauthProviders}
        onRenamed={(displayName) => setState({ status: "ready", profile: { ...profile, displayName } })}
      />

      <InventoryCard profile={profile} onProfile={(next) => setState({ status: "ready", profile: next })} />

      <Card>
        <CardHeader>
          <CardTitle>Unlocks</CardTitle>
          <CardDescription>Spend souls on new heroes and skins. Unlocks add no stat power; loot does, on standard runs only.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {message && <p className="text-sm text-destructive">{message}</p>}
          {UNLOCKS.filter((unlock) => isPurchasable(unlock) && isUnlockOffered(unlock)).map((unlock) => {
            const owned = profile.unlocks.includes(unlock.id);
            const affordable = profile.souls >= unlock.cost;
            return (
              <div key={unlock.id} className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
                <div>
                  <p className="font-medium">{unlock.name}</p>
                  <p className="text-sm text-muted-foreground">{unlock.description}</p>
                </div>
                {owned ? (
                  <span className="text-sm text-primary">Owned</span>
                ) : (
                  <Button size="sm" disabled={!affordable} onClick={() => void purchase(unlock.id)}>
                    {unlock.cost} souls
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Medals</CardTitle>
          <CardDescription>Earned in runs. Rare medals unlock exclusive skins that can&apos;t be bought.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            {MEDAL_IDS.map((id) => (
              <div key={id} className="rounded-md bg-muted/40 p-2" title={MEDALS[id].description}>
                <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  {/* eslint-disable-next-line @next/next/no-img-element -- 24px pixel art, no optimization needed */}
                  <img
                    src={`/assets/${encodeURI(MEDAL_ICONS[id])}`}
                    alt=""
                    width={24}
                    height={24}
                    className={medalCount(profile.medalTotals, id) > 0 ? "pixelated" : "opacity-40 pixelated"}
                  />
                  {MEDALS[id].name}
                </dt>
                <dd className="text-lg font-bold">{medalCount(profile.medalTotals, id)}</dd>
              </div>
            ))}
          </dl>
          {UNLOCKS.filter((unlock) => !isPurchasable(unlock) && isUnlockOffered(unlock)).map((unlock) => {
            const owned = profile.unlocks.includes(unlock.id);
            const pending = profile.pendingRewards.find((reward) => reward.unlockId === unlock.id);
            const requirement = unlock.requirement;
            const progress = requirement === undefined ? 0 : Math.min(medalCount(profile.medalTotals, requirement.medal), requirement.count);
            return (
              <div key={unlock.id} className="flex items-center justify-between gap-4 rounded-md border border-border p-3">
                <div>
                  <p className="font-medium">{unlock.name}</p>
                  <p className="text-sm text-muted-foreground">{unlock.description}</p>
                </div>
                <span className="text-sm text-right shrink-0">
                  {owned ? (
                    <span className="text-primary">Owned</span>
                  ) : pending !== undefined ? (
                    <span>Earned · arrives {new Date(pending.grantAt).toLocaleString()}</span>
                  ) : (
                    <span className="text-muted-foreground">
                      {requirementLabel(unlock)} ({progress}/{requirement?.count ?? 0})
                    </span>
                  )}
                </span>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
