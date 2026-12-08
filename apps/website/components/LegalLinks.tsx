"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { openConsentSettings } from "@kensai/settings/consent";
import { isGameShellPath } from "@/lib/publicPages";
import { CommunityLinks } from "@/components/CommunityLinks";

/** Privacy, terms, credits and a way back into the consent choices. */
export function LegalLinks({ className }: { readonly className?: string }) {
  return (
    <nav aria-label="Legal" className={className ?? "flex flex-wrap justify-center gap-x-4 gap-y-1 font-arcade text-lg text-muted-foreground [&_a:hover]:text-neon-cyan [&_button:hover]:text-neon-cyan"}>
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

/**
 * Whether a route uses the shared site header/footer. The landing page draws its own,
 * and the game shell and admin pages have their own navigation.
 */
export function showsSiteChrome(pathname: string): boolean {
  return !(pathname === "/" || isGameShellPath(pathname) || pathname.startsWith("/admin"));
}

/** Footer for every other page. */
export function SiteFooter() {
  const pathname = usePathname();
  // The landing page has its own footer; the game shell shows LegalLinks in its sidebar.
  if (!showsSiteChrome(pathname)) return null;
  return (
    <footer className="mt-auto border-t-2 border-border bg-background/80 px-6 py-5">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 sm:flex-row">
        <Link href="/" className="font-display text-[10px] text-neon-pink hover:text-neon-yellow">
          © KENSAI
        </Link>
        <CommunityLinks />
        <LegalLinks />
      </div>
    </footer>
  );
}
