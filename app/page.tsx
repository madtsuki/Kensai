"use client";

import Link from "next/link";
import { LegalLinks } from "@/components/LegalLinks";
import { authClient } from "@/lib/authClient";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/UserMenu";

export default function Home() {
  const { data: session } = authClient.useSession();
  const isSignedIn = session !== null;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border px-6 py-4 flex items-center justify-between">
        <Link href="/" className="text-xl font-bold text-foreground">
          Kensai
        </Link>
        <nav className="flex items-center gap-4">
          {!isSignedIn && (
            <>
              <Button variant="ghost" asChild>
                <Link href="/sign-in">Log in</Link>
              </Button>
              <Button asChild>
                <Link href="/sign-up">Sign up</Link>
              </Button>
            </>
          )}
          {isSignedIn && (
            <>
              <Button asChild>
                <Link href="/kensai">Play Kensai</Link>
              </Button>
              <UserMenu />
            </>
          )}
        </nav>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6">
        <h1 className="text-4xl md:text-5xl font-bold mb-4 bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
          Kensai
        </h1>
        <p className="text-muted-foreground text-lg mb-8 text-center max-w-md">
          Roguelite dungeon crawler. Slash through three floors, build your hero, climb the leaderboard.
        </p>
        <Button size="lg" asChild>
          <Link href="/kensai/game">Play now</Link>
        </Button>
        {!isSignedIn && (
          <p className="mt-3 text-sm text-muted-foreground">
            No account needed. <Link href="/sign-up" className="underline">Sign up</Link> any time to keep your progress.
          </p>
        )}
      </main>

      <section className="px-6 pb-12 grid gap-4 sm:grid-cols-3 max-w-4xl mx-auto w-full">
        {[
          ["Three floors", "Procedural dungeons, elites with affixes and three bosses with phase patterns."],
          ["Build your hero", "Talent trees, 27 augments with synergies, two heroes and unlocks."],
          ["Daily run", "One seed for everyone each day. Server-verified leaderboards."],
        ].map(([title, text]) => (
          <div key={title} className="rounded-lg border border-border p-4">
            <h2 className="font-semibold mb-1">{title}</h2>
            <p className="text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>

      <footer className="border-t border-border px-6 py-4 text-center text-sm text-muted-foreground space-x-3">
        <span>Kensai</span>
        <LegalLinks className="inline-flex flex-wrap justify-center gap-x-3" />
      </footer>
    </div>
  );
}
