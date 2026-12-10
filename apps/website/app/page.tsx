"use client";

import Link from "next/link";
import { authClient } from "@/lib/authClient";
import { Button } from "@/components/ui/button";
import { LegalLinks } from "@/components/LegalLinks";
import { CommunityLinks } from "@/components/CommunityLinks";
import { ArcadeHeader } from "@/components/arcade/ArcadeHeader";
import { HighScoreBoard } from "@/components/arcade/HighScoreBoard";
import { PixelSprite } from "@/components/arcade/PixelSprite";
import { HERO_PROFILES, V1_HERO_IDS } from "@kensai/game/content/heroes";
import { BOSSES } from "@kensai/game/content/bosses";
import { LEADERBOARDS_ENABLED } from "@kensai/game/config/features";
import { cn } from "@/lib/utils";

const MARQUEE_ITEMS = [
  "Daily run is live",
  "3 floors",
  "3 bosses",
  "2 heroes, 4 specs",
  "Talent trees",
  "Server-verified scores",
  "Free play",
] as const;

const FEATURES = [
  {
    title: "Three floors",
    text: "Procedural dungeons, elite enemies with affixes and a boss guarding every floor.",
    color: "text-neon-pink",
    frame: "border-neon-pink",
  },
  {
    title: "Build your hero",
    text: "Pick a spec, then build it level by level: two talent paths per hero, either/or choices and a capstone ability.",
    color: "text-neon-cyan",
    frame: "border-neon-cyan",
  },
  {
    title: "Daily run",
    text: "One seed for everyone each day. Same dungeon, same odds for every player.",
    color: "text-neon-yellow",
    frame: "border-neon-yellow",
  },
] as const;

const CONTROLS = [
  { keys: ["W", "A", "S", "D"], action: "Move" },
  { keys: ["Mouse"], action: "Aim" },
  { keys: ["Click", "Space"], action: "Attack" },
  { keys: ["Shift"], action: "Dodge" },
] as const;

/** Hero blurbs + 0-5 stat pips for the select screen. */
const HERO_CARDS: Record<(typeof V1_HERO_IDS)[number], { readonly role: string; readonly stats: readonly [string, number][] }> = {
  NinjaDark: { role: "Shuriken thrower", stats: [["Range", 5], ["Speed", 5], ["Dodge", 4], ["Toughness", 2]] },
  Hero: { role: "Brawler", stats: [["Melee", 5], ["Speed", 3], ["Dodge", 2], ["Toughness", 5]] },
};

function SectionTitle({ kicker, title, id }: { readonly kicker: string; readonly title: string; readonly id?: string }) {
  return (
    <div id={id} className="mb-10 scroll-mt-24 text-center">
      <p className="mb-3 font-arcade text-xl tracking-widest text-neon-cyan">{kicker}</p>
      <h2 className="font-display text-lg text-foreground sm:text-2xl">{title}</h2>
    </div>
  );
}

function Keycap({ label }: { readonly label: string }) {
  return (
    <kbd className="inline-flex min-w-9 items-center justify-center border-2 border-border border-b-[5px] bg-secondary px-2 py-1 font-display text-[9px] text-foreground">
      {label}
    </kbd>
  );
}

function StatPips({ value }: { readonly value: number }) {
  return (
    <span className="flex gap-1" aria-label={`${value} of 5`}>
      {[1, 2, 3, 4, 5].map((pip) => (
        <span key={pip} className={cn("h-3 w-4", pip <= value ? "bg-neon-green" : "bg-muted")} />
      ))}
    </span>
  );
}

export default function Home() {
  const { data: session } = authClient.useSession();
  const isSignedIn = session !== null;

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden">
      {/* Attract-mode ticker */}
      <div className="overflow-hidden border-b-2 border-black bg-neon-yellow py-1.5 text-background">
        <div className="flex w-max animate-marquee gap-8 font-display text-[10px] uppercase">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex gap-8" aria-hidden={copy === 1}>
              {MARQUEE_ITEMS.map((item) => (
                <span key={item} className="whitespace-nowrap">
                  ★ {item}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      <ArcadeHeader />

      <main className="flex-1">
        {/* ---------- Title screen ---------- */}
        <section className="relative isolate flex min-h-[calc(100dvh-6rem)] flex-col items-center justify-center overflow-hidden px-6 pb-40 pt-16 text-center">
          {/* sun + floor grid */}
          <div
            aria-hidden
            className="absolute left-1/2 top-[48%] -z-10 size-[26rem] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[linear-gradient(to_bottom,#ffd23f_0%,#ff2e88_55%,#7a1fff_100%)] opacity-25 blur-[2px] [mask-image:repeating-linear-gradient(to_bottom,#000_0_14px,transparent_14px_20px)]"
          />
          <div aria-hidden className="absolute inset-x-[-50%] bottom-0 -z-10 h-[42%]">
            <div className="retro-grid size-full" />
          </div>

          <p className="mb-6 font-display text-[10px] text-neon-cyan sm:text-xs">ROGUELITE · HACK &amp; SLASH</p>

          <h1 className="relative font-display text-5xl leading-none text-neon-pink sm:text-7xl md:text-8xl">
            <span
              aria-hidden
              className="absolute inset-0 translate-x-[4px] translate-y-[4px] text-neon-cyan/70 sm:translate-x-[6px] sm:translate-y-[6px]"
            >
              KENSAI
            </span>
            <span className="relative neon-text animate-flicker">KENSAI</span>
          </h1>
          <p className="mt-5 font-arcade text-3xl tracking-[0.5em] text-neon-yellow neon-text">剣聖</p>

          <p className="mt-6 max-w-xl font-arcade text-2xl leading-tight text-muted-foreground">
            Slash through three dungeon floors, build your hero, and carve your name into the high score table.
          </p>

          <div className="mt-10 flex flex-col items-center gap-4">
            <Button size="lg" asChild className="text-sm">
              <Link href="/game">
                <span className="animate-blink">▶</span> Press start
              </Link>
            </Button>
            <Button variant="outline" size="lg" asChild className="text-sm">
              <Link href="/kensai/about">How it works</Link>
            </Button>
            {!isSignedIn && (
              <p className="font-arcade text-xl text-muted-foreground">
                No account needed.{" "}
                <Link href="/sign-in" className="text-neon-cyan underline underline-offset-4 hover:text-neon-yellow">
                  Sign in with madtsuki
                </Link>{" "}
                any time to keep your progress.
              </p>
            )}
          </div>

          {/* heroes vs boss on the grid */}
          <div aria-hidden className="absolute inset-x-0 bottom-8 flex origin-bottom scale-[0.7] items-end justify-center gap-6 sm:scale-100 sm:gap-12">
            <PixelSprite src="/assets/Actor/Characters/NinjaDark/SeparateAnim/Walk.png" frameWidth={16} frameHeight={16} frames={4} axis="y" column={3} scale={5} fps={7} />
            <PixelSprite src="/assets/Actor/Characters/Cavegirl/SeparateAnim/Walk.png" frameWidth={16} frameHeight={16} frames={4} axis="y" column={3} scale={5} fps={6} />
            <span className="mb-6 font-display text-xs text-neon-yellow animate-blink">VS</span>
            <PixelSprite src="/assets/Actor/Boss/GiantRedSamurai/Idle.png" frameWidth={72} frameHeight={48} frames={8} scale={2.5} fps={8} />
          </div>

          <p className="absolute bottom-2 right-4 font-display text-[8px] text-muted-foreground">FREE PLAY · CREDIT 99</p>
        </section>

        {/* ---------- Features ---------- */}
        <section className="mx-auto max-w-6xl px-6 py-24">
          <SectionTitle kicker="— HOW IT WORKS —" title="ENTER THE DUNGEON" />
          <div className="grid gap-8 md:grid-cols-3">
            {FEATURES.map((feature, index) => (
              <article
                key={feature.title}
                className={cn("relative border-2 bg-card/80 p-6 shadow-[6px_6px_0_0_#000]", feature.frame)}
              >
                <span className={cn("font-display text-[10px]", feature.color)}>STAGE 0{index + 1}</span>
                <h3 className="mt-3 font-display text-sm leading-relaxed">{feature.title}</h3>
                <p className="mt-3 font-arcade text-xl leading-tight text-muted-foreground">{feature.text}</p>
              </article>
            ))}
          </div>
          <p className="mt-10 text-center font-arcade text-xl text-muted-foreground">
            Heroes, enemies, loot, tiers and Mythics:{" "}
            <Link href="/kensai/about" className="text-neon-cyan underline underline-offset-4 hover:text-neon-yellow">
              read the full guide
            </Link>
            .
          </p>
        </section>

        {/* ---------- Hero select ---------- */}
        <section className="border-y-2 border-border bg-card/40 py-24">
          <div className="mx-auto max-w-6xl px-6">
            <SectionTitle kicker="— PLAYER 1 —" title="SELECT YOUR HERO" />
            <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
              {V1_HERO_IDS.map((heroId) => {
                const hero = HERO_PROFILES[heroId];
                const card = HERO_CARDS[heroId];
                if (!hero) return null;
                return (
                  <article
                    key={heroId}
                    className="group border-2 border-border bg-background/70 p-6 shadow-[6px_6px_0_0_#000] transition-colors hover:border-neon-pink"
                  >
                    <div className="flex items-center gap-5">
                      <div className="grid size-28 shrink-0 place-items-center border-2 border-border bg-[radial-gradient(circle,rgb(255_46_136/0.25),transparent_70%)] group-hover:border-neon-pink">
                        <PixelSprite
                          src={`/assets/${hero.assetPath}/SeparateAnim/Walk.png`}
                          frameWidth={16}
                          frameHeight={16}
                          frames={4}
                          axis="y"
                          scale={5}
                          fps={6}
                          label={hero.displayName}
                        />
                      </div>
                      <div>
                        <p className="font-display text-[10px] text-neon-cyan">{card.role}</p>
                        <h3 className="mt-2 font-display text-sm leading-relaxed">{hero.displayName}</h3>
                      </div>
                    </div>
                    {hero.description && (
                      <p className="mt-5 font-arcade text-xl leading-tight text-muted-foreground">{hero.description}</p>
                    )}
                    <dl className="mt-5 space-y-2">
                      {card.stats.map(([label, value]) => (
                        <div key={label} className="flex items-center justify-between gap-4">
                          <dt className="font-display text-[9px] text-muted-foreground">{label}</dt>
                          <dd>
                            <StatPips value={value} />
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* ---------- Bosses ---------- */}
        <section className="mx-auto max-w-6xl px-6 py-24">
          <SectionTitle id="bosses" kicker="— WARNING —" title="BOSS RUSH" />
          <div className="grid gap-8 md:grid-cols-3">
            {BOSSES.map((boss, index) => (
              <article
                key={boss.id}
                className="flex flex-col items-center border-2 border-destructive/70 bg-card/80 p-6 text-center shadow-[6px_6px_0_0_#000]"
              >
                <span className="font-display text-[10px] text-destructive">FLOOR {index + 1}</span>
                <div className="my-6 grid h-36 place-items-center">
                  <PixelSprite
                    src={`/assets/${boss.assetPath}/${boss.idle.file}`}
                    frameWidth={boss.idle.frameWidth}
                    frameHeight={boss.idle.frameHeight}
                    frames={boss.idle.frames}
                    scale={2.5}
                    fps={7}
                    label={boss.name}
                    className="animate-float"
                  />
                </div>
                <h3 className="font-display text-sm">{boss.name}</h3>
                <div className="mt-4 w-full">
                  <div className="mb-1 flex justify-between font-display text-[8px] text-muted-foreground">
                    <span>HP</span>
                    <span>{boss.baseHp}</span>
                  </div>
                  <div className="h-3 w-full border-2 border-black bg-muted">
                    <div className="h-full bg-destructive" style={{ width: `${Math.min(100, (boss.baseHp / 120) * 100)}%` }} />
                  </div>
                </div>
                <p className="mt-4 font-arcade text-xl text-neon-yellow">{boss.points} PTS</p>
              </article>
            ))}
          </div>
        </section>

        {/* ---------- High scores (hidden while LEADERBOARDS_ENABLED is off) ---------- */}
        {LEADERBOARDS_ENABLED && (
          <section className="border-y-2 border-border bg-card/40 py-24">
            <div className="px-6">
              <SectionTitle id="scores" kicker="— HALL OF FAME —" title="HIGH SCORES" />
              <HighScoreBoard />
            </div>
          </section>
        )}

        {/* ---------- Controls ---------- */}
        <section className="mx-auto max-w-4xl px-6 py-24">
          <SectionTitle kicker="— HOW TO PLAY —" title="CONTROLS" />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CONTROLS.map((control) => (
              <li key={control.action} className="flex items-center justify-between gap-4 border-2 border-border bg-card/70 px-4 py-3">
                <span className="flex flex-wrap gap-1.5">
                  {control.keys.map((key) => (
                    <Keycap key={key} label={key} />
                  ))}
                </span>
                <span className="font-display text-[10px] text-neon-cyan">{control.action}</span>
              </li>
            ))}
          </ul>
          <p className="mt-6 text-center font-arcade text-xl text-muted-foreground">
            Rebind every key in Settings. Touch controls appear on phones.
          </p>
        </section>

        {/* ---------- Final CTA ---------- */}
        <section className="px-6 pb-28 pt-8 text-center">
          <p className="font-display text-2xl text-neon-yellow neon-text sm:text-4xl">
            INSERT COIN<span className="animate-blink">_</span>
          </p>
          <p className="mt-4 font-arcade text-2xl text-muted-foreground">Or don&apos;t. It&apos;s free.</p>
          <Button size="lg" asChild className="mt-10">
            <Link href="/game">Play now</Link>
          </Button>
        </section>
      </main>

      <footer className="border-t-2 border-border bg-background/80 px-6 py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 sm:flex-row">
          <span className="font-display text-[10px] text-neon-pink">© KENSAI</span>
          <CommunityLinks />
          <LegalLinks className="flex flex-wrap justify-center gap-x-4 gap-y-1 font-arcade text-lg text-muted-foreground [&_a:hover]:text-neon-cyan [&_button:hover]:text-neon-cyan" />
        </div>
      </footer>
    </div>
  );
}
