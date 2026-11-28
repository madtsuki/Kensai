"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { openConsentSettings } from "@kensai/settings/consent";

/** Privacy, terms, credits and a way back into the consent choices. */
export function LegalLinks({ className }: { readonly className?: string }) {
  return (
    <nav aria-label="Legal" className={className ?? "flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"}>
      <Link href="/privacy" className="underline">
        Privacy
      </Link>
      <Link href="/terms" className="underline">
        Terms
      </Link>
      <Link href="/credits" className="underline">
        Credits
      </Link>
      <button type="button" className="underline" onClick={openConsentSettings}>
        Privacy choices
      </button>
    </nav>
  );
}

/** Footer for every other page. */
export function SiteFooter() {
  const pathname = usePathname();
  // The landing page has its own footer; the game shell shows LegalLinks in its sidebar.
  if (pathname === "/" || pathname.startsWith("/kensai") || pathname.startsWith("/admin")) return null;
  return (
    <footer className="border-t border-border px-6 py-4">
      <LegalLinks />
    </footer>
  );
}
