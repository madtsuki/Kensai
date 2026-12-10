import Link from "next/link";
import { MINIMUM_AGE } from "@/lib/legal";

export const metadata = { title: "Terms · Kensai" };

/**
 * Terms of service in plain language. Review with someone qualified before
 * launch; this describes how the game and its rules work today.
 */
export default function TermsPage() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <main className="max-w-2xl mx-auto px-6 py-12 space-y-6">
      <h1 className="text-3xl font-bold">Terms of service</h1>
      <p className="text-sm text-muted-foreground">Last updated: November 2026</p>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Playing Kensai</h2>
        <p>
          Kensai is free to play in your browser. By playing or creating an account you agree to these terms and to the{" "}
          <Link href="/privacy" className="underline">
            privacy policy
          </Link>
          . If you don&apos;t agree, please don&apos;t use the game.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Age</h2>
        <p>
          You must be at least {MINIMUM_AGE} years old to create an account. Players under {MINIMUM_AGE} may only play as
          guests with a parent or guardian&apos;s permission. Kensai is not directed at children under {MINIMUM_AGE}: we
          don&apos;t knowingly collect their personal information, and if we learn that an account belongs to a child under{" "}
          {MINIMUM_AGE} we delete it. Ads on our site are optional, only shown after consent, and never targeted at
          children.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Your account</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>You sign in with your madtsuki account. Keep it secure: you are responsible for what happens on your account.</li>
          <li>One person per account. Don&apos;t sell, share or trade accounts.</li>
          <li>You can delete your account and download your data at any time from your profile.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Leaderboards and fair play</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>
            Display names must not be offensive, hateful, sexual, or impersonate other people, staff or Kensai. We may rename
            or hide names that break this rule.
          </li>
          <li>
            Scores are checked on the server by replaying your run from its seed. Don&apos;t cheat: no modified clients,
            scripts, bots, memory editing, or tampering with requests.
          </li>
          <li>
            Don&apos;t exploit bugs to gain rank; report them instead. Runs that fail validation are rejected, and we may
            remove scores, reset progress or ban accounts that cheat.
          </li>
          <li>Don&apos;t attack, overload or try to break into our servers or other players&apos; accounts.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Virtual items</h2>
        <p>
          Souls, unlocks, gold and other in-game items have no real-world value, can&apos;t be exchanged for money, and may
          change as we balance the game.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">The game itself</h2>
        <p>
          Kensai is provided as is, without warranties. We may change, pause or end the game or these terms; if the terms
          change in a way that matters, we&apos;ll say so in the game. Art and sound come from third-party packs, listed on the{" "}
          <Link href="/credits" className="underline">
            credits page
          </Link>
          .
        </p>
      </section>

      {contact && (
        <section className="space-y-2">
          <h2 className="text-xl font-semibold">Contact</h2>
          <p>
            Questions about these terms:{" "}
            <a className="underline" href={`mailto:${contact}`}>
              {contact}
            </a>
          </p>
        </section>
      )}

      <p className="text-sm text-muted-foreground">
        <Link className="underline" href="/">
          Back to Kensai
        </Link>
      </p>
    </main>
  );
}
