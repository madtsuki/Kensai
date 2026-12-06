"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { authClient } from "@/lib/authClient";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/UserMenu";
import { showsSiteChrome } from "@/components/LegalLinks";
import { useIsAdmin } from "@/components/useIsAdmin";
import { LEADERBOARDS_ENABLED } from "@kensai/game/config/features";

/** Header for auth, legal and other standalone pages (same routes as SiteFooter). */
export function SiteHeader() {
  const pathname = usePathname();
  if (!showsSiteChrome(pathname)) return null;
  return <ArcadeHeader />;
}

/** Sticky top bar for public pages: pixel logo + auth actions. */
export function ArcadeHeader() {
  const { data: session } = authClient.useSession();
  const isSignedIn = session !== null;
  const isAdmin = useIsAdmin();

  return (
    <header className="sticky top-0 z-50 border-b-2 border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="group flex items-center gap-3">
          <span className="font-display text-sm text-neon-pink neon-text transition-colors group-hover:text-neon-yellow sm:text-base">
            KENSAI
          </span>
          <span className="hidden font-arcade text-xl text-neon-cyan/80 sm:inline">剣聖</span>
        </Link>
        <nav className="flex items-center gap-2 sm:gap-3">
          {LEADERBOARDS_ENABLED && (
            <Link
              href="/#scores"
              className="hidden font-display text-[10px] text-muted-foreground transition-colors hover:text-neon-cyan md:inline"
            >
              Hi-Scores
            </Link>
          )}
          <Link
            href="/#bosses"
            className="mr-2 hidden font-display text-[10px] text-muted-foreground transition-colors hover:text-neon-cyan md:inline"
          >
            Bosses
          </Link>
          <Link
            href="/kensai/about"
            className="mr-1 font-display text-[10px] text-muted-foreground transition-colors hover:text-neon-cyan sm:mr-2"
          >
            About
          </Link>
          {isAdmin && (
            <Link href="/admin" className="mr-2 font-display text-[10px] text-neon-yellow transition-colors hover:text-neon-cyan">
              Admin
            </Link>
          )}
          {isSignedIn ? (
            <>
              <Button size="sm" asChild>
                <Link href="/kensai/game">Play</Link>
              </Button>
              <UserMenu />
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" asChild>
                <Link href="/sign-in">Log in</Link>
              </Button>
              <Button size="sm" asChild>
                <Link href="/sign-up">Sign up</Link>
              </Button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
