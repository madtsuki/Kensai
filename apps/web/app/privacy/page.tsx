import Link from "next/link";
import { MINIMUM_AGE } from "@/lib/legal";
import { RETENTION } from "@/lib/retention";

export const metadata = { title: "Privacy · Kensai" };

/**
 * Plain-language privacy policy. Required by game portals and ad partners.
 * Review with someone qualified before launch; this describes what the code does today.
 */
export default function PrivacyPage() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <main className="max-w-2xl mx-auto px-6 py-12 space-y-6">
      <h1 className="text-3xl font-bold">Privacy</h1>
      <p className="text-sm text-muted-foreground">Last updated: November 2026</p>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">What we store</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>
            <strong>Guest players:</strong> a random display name (for example &quot;Guest-1A2B&quot;), your runs, souls and unlocks.
            A sign-in cookie and a token in your browser&apos;s local storage let you come back to the same guest.
          </li>
          <li>
            <strong>Accounts:</strong> your email address, the name you choose and a hashed password (we never store your
            password itself), plus everything a guest has. If you sign in with Google or Discord we store which provider and
            its account id, and your email if the provider has verified it.
          </li>
          <li>
            <strong>Runs:</strong> seed, hero, choices, score and outcome of each run, so the server can check scores and
            show leaderboards.
          </li>
          <li>
            <strong>Game settings</strong> (keys, volume, accessibility options), saved in your browser and to your profile.
          </li>
          <li>
            <strong>Gameplay analytics, only if you allow them:</strong> events such as a run starting, a room cleared, the
            floor where a run ended and whether an optional ad was completed. We use them to balance the game and never sell
            them.
          </li>
          <li>
            <strong>Error reports:</strong> when the game or our server crashes, we send the error, the page and game context
            (scene, floor, seed) to our error monitoring service. Emails, tokens, cookies and request bodies are removed
            first; reports are linked at most to your random user id.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Your consent</h2>
        <p>
          On your first visit we ask before collecting analytics or showing ads. Until you choose, and whenever you decline,
          the game sends no analytics events and makes no ad requests. Your browser&apos;s{" "}
          <strong>Global Privacy Control</strong> signal is honored: with it on, ads stay off. You can change your choice any
          time with the &quot;Privacy choices&quot; link at the bottom of every page.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Ads</h2>
        <p>
          Ads are optional and only appear when you choose them (for example to revive) or between runs on game portals.
          On our site they only run with your consent. On portals such as CrazyGames, ads are served by the portal under
          its own privacy policy and consent tools.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">What others see</h2>
        <p>
          Leaderboards show your display name, hero and score. An account&apos;s chosen name appears only after its email is
          verified; until then it shows as &quot;Player-XXXX&quot;. Your email address is never shown.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">How long we keep it</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Account, guest, runs, profile and settings: until you delete the account.</li>
          <li>Analytics events: at most {RETENTION.analyticsEventsMonths} months, then deleted automatically.</li>
          <li>Email links (verification, password reset): single use, expire after 24 hours or 1 hour.</li>
          <li>Error reports: kept by our monitoring service for up to 90 days.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Your choices and rights</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Play as a guest without giving us any personal information.</li>
          <li>
            <strong>Download</strong> everything we store about you as a file, or <strong>delete</strong> your account and all
            its runs, scores, souls and settings, from your{" "}
            <Link href="/kensai/profile" className="underline">
              profile
            </Link>
            . Deleting is immediate and permanent; analytics events stay only without any link to you.
          </li>
          <li>Change your display name or consent at any time.</li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Children</h2>
        <p>
          Accounts are for players aged {MINIMUM_AGE} or older. We don&apos;t knowingly collect personal information from
          children under {MINIMUM_AGE}; if we learn that an account belongs to one, we delete it.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Who processes data for us</h2>
        <p>
          Hosting (Vercel), database (Neon), transactional email (Resend), error monitoring (Sentry), and, if you sign in
          with them, Google or Discord. They only process data to run the game for us.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Contact</h2>
        {contact ? (
          <p>
            Privacy questions or requests:{" "}
            <a className="underline" href={`mailto:${contact}`}>
              {contact}
            </a>
          </p>
        ) : (
          <p>For privacy questions or requests, use the contact link on Kensai&apos;s game page where you found it.</p>
        )}
      </section>

      <p className="text-sm text-muted-foreground">
        <Link className="underline" href="/">
          Back to Kensai
        </Link>
      </p>
    </main>
  );
}
