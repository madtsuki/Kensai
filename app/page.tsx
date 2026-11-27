"use client";

import Link from "next/link";
import { useSession } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { UserMenu } from "@/components/UserMenu";

export default function Home() {
  const { status } = useSession();
  const isSignedIn = status === "authenticated";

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

      <footer className="border-t border-border px-6 py-4 text-center text-sm text-muted-foreground">
        Kensai — Phaser.js + Next.js
      </footer>
    </div>
  );
}
