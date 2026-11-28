import { z } from "zod";

/**
 * Player consent for optional data uses. Privacy-preserving default: until the
 * player chooses, nothing optional runs (no analytics events, no ads on our
 * site). Global Privacy Control turns ads off whatever is stored.
 *
 * Error monitoring is not covered here: it is needed to keep the game working,
 * carries no personal data (see lib/monitoring/scrub.ts) and loads no ad or
 * analytics network.
 */
export const CONSENT_PURPOSES = ["analytics", "ads"] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

/** Bump when the purposes change, so players are asked again. */
export const CONSENT_VERSION = 1;
export const CONSENT_STORAGE_KEY = "kensai-consent";
export const CONSENT_CHANGED_EVENT = "kensai-consent-changed";
/** Dispatch on window to reopen the banner ("Privacy choices" links). */
export const OPEN_CONSENT_EVENT = "kensai-open-consent";

const storedConsentSchema = z.object({
  version: z.literal(CONSENT_VERSION),
  analytics: z.boolean(),
  ads: z.boolean(),
  decidedAt: z.string(),
});

export type StoredConsent = z.infer<typeof storedConsentSchema>;

export interface ConsentEnvironment {
  readonly stored: unknown;
  /** navigator.globalPrivacyControl */
  readonly globalPrivacyControl: boolean;
}

export interface ConsentView {
  /** False until the player has chosen (banner shows). */
  readonly decided: boolean;
  readonly analytics: boolean;
  readonly ads: boolean;
  readonly globalPrivacyControl: boolean;
}

/** Pure: what is allowed given what is stored and the browser's signals. */
export function resolveConsent(environment: ConsentEnvironment): ConsentView {
  const parsed = storedConsentSchema.safeParse(environment.stored);
  const stored = parsed.success ? parsed.data : null;
  return {
    decided: stored !== null,
    analytics: stored?.analytics ?? false,
    ads: (stored?.ads ?? false) && !environment.globalPrivacyControl,
    globalPrivacyControl: environment.globalPrivacyControl,
  };
}

function browserEnvironment(): ConsentEnvironment {
  if (typeof window === "undefined") return { stored: null, globalPrivacyControl: false };
  let stored: unknown = null;
  try {
    const raw = localStorage.getItem(CONSENT_STORAGE_KEY);
    stored = raw === null ? null : JSON.parse(raw);
  } catch {
    stored = null;
  }
  const gpc = "globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true;
  return { stored, globalPrivacyControl: gpc };
}

export function getConsent(): ConsentView {
  return resolveConsent(browserEnvironment());
}

export function consentAllows(purpose: ConsentPurpose): boolean {
  return getConsent()[purpose];
}

export function saveConsent(choice: { readonly analytics: boolean; readonly ads: boolean }): ConsentView {
  const stored: StoredConsent = {
    version: CONSENT_VERSION,
    analytics: choice.analytics,
    ads: choice.ads,
    decidedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Without storage the choice lasts for this page only; defaults stay off.
  }
  const view = getConsent();
  window.dispatchEvent(new Event(CONSENT_CHANGED_EVENT));
  return view;
}

export function openConsentSettings(): void {
  window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));
}
