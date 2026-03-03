"use client";

import Link from "next/link";
import { SignedIn, SignedOut, UserButton } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-border px-6 py-4 flex items-center justify-between">
        <Link href="/" className="text-xl font-bold text-foreground">
          Kensai
        </Link>
        <nav className="flex items-center gap-4">
          <SignedOut>
            <Button variant="ghost" asChild>
              <Link href="/sign-in">Log in</Link>
            </Button>
            <Button asChild>
              <Link href="/sign-up">Sign up</Link>
            </Button>
          </SignedOut>
          <SignedIn>
            <Button asChild>
              <Link href="/kensai">Play Kensai</Link>
            </Button>
            <UserButton afterSignOutUrl="/" />
          </SignedIn>
        </nav>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-6">
        <h1 className="text-4xl md:text-5xl font-bold mb-4 bg-gradient-to-r from-primary to-primary/80 bg-clip-text text-transparent">
          Kensai
        </h1>
        <p className="text-muted-foreground text-lg mb-8 text-center max-w-md">
          Hack-and-slash action. Compete on the leaderboard. Master the arena.
        </p>
        <SignedIn>
          <Button size="lg" asChild>
            <Link href="/kensai">Play Kensai</Link>
          </Button>
        </SignedIn>
        <SignedOut>
          <Button size="lg" asChild>
            <Link href="/sign-up">Get started</Link>
          </Button>
        </SignedOut>
      </main>

      <footer className="border-t border-border px-6 py-4 text-center text-sm text-muted-foreground">
        Kensai — Phaser.js + Next.js
      </footer>
    </div>
  );
}
