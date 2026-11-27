import Link from "next/link";

export const metadata = { title: "Privacy · Kensai" };

/**
 * Plain-language privacy notice. Required by game portals and ad partners.
 * Review with someone qualified before launch; this describes what the code does today.
 */
export default function PrivacyPage() {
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
            password itself), plus everything a guest has.
          </li>
          <li>
            <strong>Game settings</strong> (keys, volume, accessibility options), saved in your browser and to your profile.
          </li>
          <li>
            <strong>Gameplay analytics:</strong> events such as a run starting, a room cleared, the floor where a run ended and
            whether an optional ad was completed. We use them to balance the game; we do not sell them.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">What others see</h2>
        <p>Leaderboards show your display name, hero and score. Your email address is never shown.</p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Ads</h2>
        <p>
          Ads are optional and only appear when you choose them (for example to revive) or between runs on game portals.
          On portals such as CrazyGames, ads are served by the portal under its own privacy policy.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Your choices</h2>
        <p>
          You can play as a guest without giving us any personal information. To delete your account and its data, use the
          account deletion option in your profile or contact us.
        </p>
      </section>

      <p className="text-sm text-muted-foreground">
        <Link className="underline" href="/">
          Back to Kensai
        </Link>{" "}
        · <Link className="underline" href="/credits">Credits</Link>
      </p>
    </main>
  );
}
