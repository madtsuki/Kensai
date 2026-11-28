"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ApiService, type Profile } from "@kensai/game/services/ApiService";
import { MetaState } from "@kensai/game/state/MetaState";
import { UNLOCKS } from "@kensai/game/shared/meta";
import { AccountCard } from "@/components/AccountCard";

type LoadState =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "ready"; profile: Profile };

export default function ProfilePage() {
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
          <dl className="grid grid-cols-2 sm:grid-cols-5 gap-4 text-center">
            {[
              ["Runs", profile.totals.runs],
              ["Victories", profile.totals.victories],
              ["Kills", profile.totals.kills],
              ["Best score", profile.totals.bestScore],
              ["Deepest floor", profile.totals.deepestFloor],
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
        onRenamed={(displayName) => setState({ status: "ready", profile: { ...profile, displayName } })}
      />

      <Card>
        <CardHeader>
          <CardTitle>Unlocks</CardTitle>
          <CardDescription>Spend souls on new heroes, augment pools, wider drafts and skins. No permanent stat power.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {message && <p className="text-sm text-destructive">{message}</p>}
          {UNLOCKS.map((unlock) => {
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
    </div>
  );
}
