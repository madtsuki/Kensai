import Link from "next/link";

export const metadata = { title: "Credits · Kensai" };

export default function CreditsPage() {
  return (
    <main className="max-w-2xl mx-auto px-6 py-12 space-y-8">
      <h1 className="text-3xl font-bold">Credits</h1>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Art and audio</h2>
        <p>
          Characters, monsters, bosses, tilesets, items, effects, music and sound effects come from the{" "}
          <a className="underline" href="https://pixel-boy.itch.io/ninja-adventure-asset-pack" rel="noreferrer" target="_blank">
            Ninja Adventure asset pack
          </a>{" "}
          by <strong>Pixel-boy</strong> and <strong>AAA</strong>, released under{" "}
          <a className="underline" href="https://creativecommons.org/publicdomain/zero/1.0/" rel="noreferrer" target="_blank">
            CC0 1.0
          </a>
          . Attribution is not required by the license, but they deserve it: thank you.
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-xl font-semibold">Built with</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Phaser 3 (game engine)</li>
          <li>Next.js, React and Tailwind CSS (website)</li>
          <li>NextAuth.js, Drizzle ORM and PostgreSQL (accounts, runs and leaderboards)</li>
        </ul>
      </section>

      <p className="text-sm text-muted-foreground">
        <Link className="underline" href="/">
          Back to Kensai
        </Link>{" "}
        · <Link className="underline" href="/privacy">Privacy</Link>
      </p>
    </main>
  );
}
