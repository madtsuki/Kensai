"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { CONSENT_CHANGED_EVENT, getConsent, OPEN_CONSENT_EVENT, saveConsent, type ConsentView } from "@kensai/settings/consent";

/**
 * First-visit consent banner. Nothing optional runs until the player picks:
 * "Reject" is as easy as "Accept", and Global Privacy Control keeps ads off.
 * Reopened from any "Privacy choices" link.
 */
function subscribe(onChange: () => void): () => void {
  window.addEventListener(CONSENT_CHANGED_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CONSENT_CHANGED_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** A primitive snapshot so React can compare it; null on the server. */
function consentSnapshot(): string {
  const consent = getConsent();
  return [consent.decided, consent.analytics, consent.ads, consent.globalPrivacyControl].join(",");
}

export function ConsentBanner() {
  const snapshot = useSyncExternalStore(subscribe, consentSnapshot, () => null);
  const consent: ConsentView | null = snapshot === null ? null : getConsent();
  const [reopened, setReopened] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [ads, setAds] = useState(false);

  useEffect(() => {
    const reopen = () => {
      const latest = getConsent();
      setAnalytics(latest.analytics);
      setAds(latest.ads);
      setCustomizing(true);
      setReopened(true);
    };
    window.addEventListener(OPEN_CONSENT_EVENT, reopen);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, reopen);
  }, []);

  if (consent === null || (consent.decided && !reopened)) return null;

  const choose = (choice: { analytics: boolean; ads: boolean }) => {
    saveConsent(choice);
    setReopened(false);
    setCustomizing(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Privacy choices"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background/95 p-4 shadow-lg backdrop-blur"
    >
      <div className="mx-auto max-w-3xl space-y-3 text-sm">
        <p>
          Kensai only uses the cookies and storage it needs to sign you in and save your game. With your OK we also collect <strong>gameplay analytics</strong> (to
          balance the game) and may show <strong>optional ads</strong> (for example to revive). Nothing optional runs until
          you choose. See the{" "}
          <Link href="/privacy" className="underline">
            privacy policy
          </Link>
          .
        </p>
        {consent.globalPrivacyControl && (
          <p className="text-muted-foreground">Your browser sends Global Privacy Control, so ads stay off.</p>
        )}
        {customizing && (
          <div className="space-y-2 rounded-md border border-border p-3">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={analytics} onChange={(event) => setAnalytics(event.target.checked)} />
              Gameplay analytics (first-party, never sold)
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={ads && !consent.globalPrivacyControl}
                disabled={consent.globalPrivacyControl}
                onChange={(event) => setAds(event.target.checked)}
              />
              Optional ads
            </label>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => choose({ analytics: true, ads: true })}>
            Accept all
          </Button>
          <Button size="sm" variant="outline" onClick={() => choose({ analytics: false, ads: false })}>
            Reject all
          </Button>
          {customizing ? (
            <Button size="sm" variant="ghost" onClick={() => choose({ analytics, ads })}>
              Save choices
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => setCustomizing(true)}>
              Choose
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
