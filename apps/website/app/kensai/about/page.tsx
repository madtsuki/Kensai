import type { ReactNode } from "react";
import Link from "next/link";
import { ABILITIES } from "@kensai/game/content/abilities";
import { BALANCE } from "@kensai/game/content/balance";
import { BOSSES, THEME_BOSSES } from "@kensai/game/content/bosses";
import { MONSTER_PROFILES } from "@kensai/game/content/enemies";
import { HERO_PROFILES, V1_HERO_IDS } from "@kensai/game/content/heroes";
import { getTalentTree, DEFAULT_TALENT_TREE_ID, TALENT_POINT_CAP, type TalentPath } from "@kensai/game/content/talents";
import type { EnemyArchetype, HeroProfile } from "@kensai/game/content/types";
import { LOOT_STYLE } from "@kensai/game/config/ui";
import { CAMPAIGN_FLOORS, MAX_FLOOR } from "@kensai/game/shared/dungeon/floors";
import { ITEM_SLOT_LABELS, ITEM_SLOTS, MYTHIC_BASES, UNIQUE_BASES } from "@kensai/game/shared/loot/catalog";
import { RARITIES } from "@kensai/game/shared/loot/rarity";
import { getTier, TIER_COUNT } from "@kensai/game/shared/loot/tiers";
import { MEDALS } from "@kensai/game/shared/medals";
import { UNLOCKS } from "@kensai/game/shared/meta";
import { REWARD_HOLD_MS } from "@/lib/rewards";
import { PixelSprite } from "@/components/arcade/PixelSprite";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = {
  title: "About · Kensai",
  description: "What Kensai is, how a run works, the heroes, enemies and bosses, and how loot, uniques and numbered Mythics drop.",
};

/**
 * The game explained: what it is, how a run works, heroes, enemies, bosses,
 * drops, uniques and Mythics. Numbers and lists are read from the game's
 * content so they follow balance changes; the prose is kept current by
 * `.agent/rules/about-page.md`.
 */

const ARCHETYPE_TEXT: Readonly<Record<EnemyArchetype, string>> = {
  chaser: "Runs straight at you",
  charger: "Winds up, then dashes",
  shooter: "Keeps its distance and fires",
  summoner: "Calls in more enemies",
  tank: "Slow and heavy, shrugs off knockback",
};

const RARITY_LABELS = { common: "Common", rare: "Rare", epic: "Epic", legendary: "Legendary", mythic: "Mythic" } as const;

const LOOT = BALANCE.loot;

function percent(value: number): string {
  return `${(value * 100).toFixed(2).replace(/\.?0+$/, "")}%`;
}

function themeOf(bossId: string): string {
  const theme = Object.entries(THEME_BOSSES).find(([, id]) => id === bossId)?.[0];
  return theme === undefined ? "" : `${theme.charAt(0).toUpperCase()}${theme.slice(1)}`;
}

function abilityOf(path: TalentPath): string | undefined {
  for (const node of path.nodes) {
    if (node.kind === "ability") return ABILITIES[node.ability].name;
  }
  return undefined;
}

function Section({ id, kanji, eyebrow, title, children }: { readonly id: string; readonly kanji: string; readonly eyebrow: string; readonly title: string; readonly children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-20 space-y-4">
      <div className="space-y-1">
        <p className="font-display text-[8px] text-neon-cyan">
          {kanji} · {eyebrow}
        </p>
        <h2 id={`${id}-title`} className="font-display text-sm text-neon-pink">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}

function Prose({ children }: { readonly children: ReactNode }) {
  return <div className="space-y-3 font-arcade text-xl leading-snug text-muted-foreground [&_strong]:text-foreground">{children}</div>;
}

function HeroCard({ hero }: { readonly hero: HeroProfile }) {
  const tree = getTalentTree(hero.talentTreeId ?? DEFAULT_TALENT_TREE_ID);
  return (
    <Card>
      <CardContent className="flex gap-4">
        <PixelSprite src={`/assets/${hero.assetPath}/SeparateAnim/Walk.png`} frameWidth={16} frameHeight={16} frames={4} axis="y" scale={4} fps={7} label={hero.displayName} />
        <div className="space-y-2">
          <h3 className="font-display text-[10px] text-foreground">{hero.displayName}</h3>
          <p className="font-arcade text-lg text-muted-foreground">{hero.description}</p>
          <ul className="space-y-1 font-arcade text-lg">
            {tree.paths.map((path) => (
              <li key={path.id}>
                <span className="text-neon-yellow">{path.name}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {path.description}
                  {abilityOf(path) !== undefined && <> Capstone: {abilityOf(path)}.</>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}

/** Kensai explained, for new players and anyone curious how the loot works. */
export default function AboutPage() {
  const heroes = V1_HERO_IDS.map((id) => HERO_PROFILES[id]).filter((hero) => hero !== undefined);
  const monsters = Object.values(MONSTER_PROFILES);
  const tiers = Array.from({ length: TIER_COUNT }, (_, index) => getTier(index + 1));
  const exclusives = UNLOCKS.filter((unlock) => unlock.requirement !== undefined);

  return (
    <div className="max-w-5xl space-y-10 p-4 sm:p-8">
      <header className="space-y-2">
        <p className="font-display text-[8px] text-neon-cyan">剣聖 · THE SWORD SAINT</p>
        <h1 className="font-display text-lg text-neon-pink neon-text">ABOUT KENSAI</h1>
        <p className="font-arcade text-xl text-muted-foreground">
          Kensai is a fast hack-and-slash dungeon crawler in the browser. Pick a hero, fight down through generated floors, beat the bosses and carry your loot
          home. Every run is new; the gear you find stays.
        </p>
        <nav aria-label="On this page" className="flex flex-wrap gap-x-4 gap-y-1 pt-2 font-display text-[8px] uppercase">
          {[
            ["how-it-works", "How it works"],
            ["heroes", "Heroes"],
            ["enemies", "Enemies"],
            ["bosses", "Bosses"],
            ["loot", "Loot"],
            ["exclusive", "Uniques & Mythics"],
            ["progress", "Progress"],
          ].map(([href, label]) => (
            <a key={href} href={`#${href}`} className="text-muted-foreground hover:text-neon-cyan">
              ▶ {label}
            </a>
          ))}
        </nav>
      </header>

      <Section id="how-it-works" kanji="道" eyebrow="A RUN" title="HOW IT WORKS">
        <Prose>
          <p>
            A <strong>run</strong> starts on floor 1 and lasts until you die, quit or clear floor {MAX_FLOOR}. Each floor is a fresh map of rooms built from the
            run&apos;s seed: fight rooms, elite rooms, treasure and shop rooms with a chest, and a boss room at the end. Beat the boss, step through the portal,
            and the next floor begins.
          </p>
          <p>
            Clearing floor {CAMPAIGN_FLOORS} is the <strong>victory</strong>. You can keep going: floors past {CAMPAIGN_FLOORS} are endless, with the themes and
            bosses cycling and enemies growing tougher every floor.
          </p>
          <p>
            Kills give <strong>XP</strong>; each level gives a <strong>talent point</strong> (up to {TALENT_POINT_CAP} a run). <strong>Gold</strong> buys
            things in shop rooms. Talents and gold reset every run. <strong>Souls</strong>, earned at the end of every run, stay and unlock new heroes and
            skins.
          </p>
          <p>
            Two modes: a <strong>standard</strong> run on a random seed, at any difficulty tier you have unlocked, with your gear; and the{" "}
            <strong>daily</strong> run, the same seed for everyone that day, at tier 1 with no gear.
          </p>
          <p>
            Rooms award <strong>medals</strong> for style: {Object.values(MEDALS).map((medal) => medal.name).join(", ")}. They are counted for life on your
            profile.
          </p>
        </Prose>
      </Section>

      <Section id="heroes" kanji="英雄" eyebrow="CHOOSE YOUR BLADE" title="HEROES">
        <Prose>
          <p>
            Each hero has one attack and a talent tree with two paths. In hero select you pick a <strong>spec</strong>: that path opens all the way to its
            capstone ability on the secondary button, the other path only partly. Full trees on the{" "}
            <Link href="/kensai/heroes" className="text-neon-cyan underline">
              Heroes page
            </Link>
            .
          </p>
        </Prose>
        <div className="grid gap-4 md:grid-cols-2">
          {heroes.map((hero) => (
            <HeroCard key={hero.id} hero={hero} />
          ))}
        </div>
      </Section>

      <Section id="enemies" kanji="妖怪" eyebrow="WHAT WAITS BELOW" title="ENEMIES">
        <Prose>
          <p>
            Enemies hunt in packs and walk around walls to reach you: some chase, some cut you off, some flank. Watch for the red <strong>!</strong> that
            warns of an attack, then dodge through it. Elite rooms bring tougher foes with affixes: fast, shielded or explosive.
          </p>
        </Prose>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {monsters.map((monster) => (
            <Card key={monster.id}>
              <CardContent className="flex items-center gap-3">
                <PixelSprite
                  src={`/assets/${monster.assetPath}/${monster.assetFileName ?? "SpriteSheet.png"}`}
                  frameWidth={16}
                  frameHeight={16}
                  frames={4}
                  axis="y"
                  scale={3}
                  fps={6}
                  label={monster.displayName}
                />
                <div>
                  <h3 className="font-display text-[8px] text-foreground">{monster.displayName}</h3>
                  <p className="font-arcade text-base leading-tight text-muted-foreground">{ARCHETYPE_TEXT[monster.archetype]}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </Section>

      <Section id="bosses" kanji="鬼" eyebrow="END OF EVERY FLOOR" title="BOSSES">
        <Prose>
          <p>
            Every floor ends with a boss. Bosses change pattern as they lose health: slams, dashes, bullet fans, spirals and summons. A boss always drops an
            item, and each has <strong>signature uniques</strong> that only it can drop.
          </p>
        </Prose>
        <div className="grid gap-4 md:grid-cols-3">
          {BOSSES.map((boss) => (
            <Card key={boss.id}>
              <CardContent className="flex flex-col items-center gap-3 text-center">
                <div className="flex h-36 items-center">
                  <PixelSprite
                    src={`/assets/${boss.assetPath}/${boss.idle.file}`}
                    frameWidth={boss.idle.frameWidth}
                    frameHeight={boss.idle.frameHeight}
                    frames={boss.idle.frames}
                    scale={2}
                    fps={6}
                    label={boss.name}
                  />
                </div>
                <h3 className="font-display text-[10px] text-foreground">{boss.name}</h3>
                <p className="font-arcade text-lg text-muted-foreground">
                  {themeOf(boss.id)} floors · {boss.phases.length} phases
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      </Section>

      <Section id="loot" kanji="宝" eyebrow="GEAR THAT STAYS" title="LOOT">
        <Prose>
          <p>
            You wear gear in six slots: {ITEM_SLOTS.map((slot) => ITEM_SLOT_LABELS[slot]).join(", ")}. Each hero keeps a loadout of their own. Items come in
            rarities, and rarer items have stronger stats and more bonus lines:
          </p>
        </Prose>
        <div className="flex flex-wrap gap-2">
          {[...RARITIES, "mythic" as const].map((rarity) => (
            <span key={rarity} className="border-2 border-border bg-card px-3 py-1 font-display text-[8px]" style={{ color: LOOT_STYLE.rarityTextColors[rarity] }}>
              {RARITY_LABELS[rarity]} · ×{LOOT.rarityPower[rarity]}
            </span>
          ))}
        </div>
        <Prose>
          <p>
            <strong>Where it drops.</strong> Any enemy has a {percent(LOOT.enemyDropChance)} chance to carry an item, {percent(LOOT.eliteDropChance)} in
            elite rooms. A treasure or shop chest holds one {percent(LOOT.chestDropChance)} of the time, and the floor boss always drops one, never common.
            Items fall where the carrier dies and glow in their rarity color; walk over one to pick it up.
          </p>
          <p>
            <strong>Banking.</strong> Drops are <strong>banked</strong> when you beat the floor&apos;s boss, even ones you left on the ground. When the run
            ends the server checks it and adds the banked items to your inventory (up to {LOOT.inventoryCap} items; past that they turn into souls). Die
            before the boss and that floor&apos;s drops are lost. You can swap gear mid-run from the pause menu&apos;s Armory, banked drops included.
          </p>
          <p>
            <strong>Salvage</strong> anything you don&apos;t need for souls, from the Armory or your profile.
          </p>
        </Prose>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse font-arcade text-lg">
            <caption className="pb-2 text-left font-display text-[8px] text-neon-cyan">DIFFICULTY TIERS</caption>
            <thead>
              <tr className="border-b-2 border-border text-left text-muted-foreground">
                <th className="py-1 pr-3 font-normal">Tier</th>
                <th className="py-1 pr-3 font-normal">Enemy HP</th>
                <th className="py-1 pr-3 font-normal">Enemy dmg</th>
                <th className="py-1 pr-3 font-normal">Item level</th>
                {RARITIES.map((rarity) => (
                  <th key={rarity} className="py-1 pr-3 font-normal" style={{ color: LOOT_STYLE.rarityTextColors[rarity] }}>
                    {RARITY_LABELS[rarity]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tiers.map((tier) => {
                const total = RARITIES.reduce((sum, rarity) => sum + tier.rarityWeights[rarity], 0);
                return (
                  <tr key={tier.tier} className="border-b border-border">
                    <td className="py-1 pr-3 text-foreground">{tier.tier}</td>
                    <td className="py-1 pr-3">×{tier.enemyHpMultiplier}</td>
                    <td className="py-1 pr-3">×{tier.enemyDamageMultiplier}</td>
                    <td className="py-1 pr-3">
                      {tier.itemLevelMin}–{tier.itemLevelMax}
                    </td>
                    {RARITIES.map((rarity) => (
                      <td key={rarity} className="py-1 pr-3">
                        {percent(Math.round((tier.rarityWeights[rarity] / total) * 1000) / 1000)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Prose>
          <p>Winning a run (clearing floor {CAMPAIGN_FLOORS}) on your highest tier unlocks the next one. Deeper floors roll higher item levels within the tier.</p>
        </Prose>
      </Section>

      <Section id="exclusive" kanji="唯一" eyebrow="ONE OF A KIND" title="UNIQUES AND MYTHICS">
        <Prose>
          <p>
            <strong>Named uniques</strong> ({UNIQUE_BASES.length} so far) are always legendary, with a fixed name, fixed lines, lore and often a special
            effect. Each has its own drop rules: some only from elites, some only on higher tiers or deeper floors, and some only from one boss. About{" "}
            {percent(LOOT.uniqueShare)} of legendary drops become a unique where one can drop.
          </p>
          <p>
            <strong>Mythics</strong> are the rarest items in Kensai, and they are truly exclusive: each one has a <strong>fixed supply</strong> of numbered
            copies for every player in the world. Once every copy is claimed it never drops again, unless a holder salvages theirs and it returns to the pool.
          </p>
        </Prose>
        <div className="grid gap-4 md:grid-cols-3">
          {MYTHIC_BASES.map((mythic) => (
            <Card key={mythic.id} className="border-neon-pink">
              <CardContent className="space-y-2">
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element -- 16px pixel art, no optimization needed */}
                  <img src={`/assets/${mythic.icon}`} alt="" width={32} height={32} className="pixelated size-8 object-contain" />
                  <div>
                    <h3 className="font-display text-[10px]" style={{ color: LOOT_STYLE.rarityTextColors.mythic }}>
                      {mythic.name}
                    </h3>
                    <p className="font-arcade text-base text-muted-foreground">
                      {ITEM_SLOT_LABELS[mythic.slot]} · {mythic.unique?.supply ?? 0} copies ever
                    </p>
                  </div>
                </div>
                <p className="font-arcade text-lg italic text-muted-foreground">{mythic.unique?.flavor}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <Prose>
          <p>
            <strong>How a Mythic drops.</strong> Any kill can roll one: {percent(LOOT.mythicChance.enemy)} per enemy, {percent(LOOT.mythicChance.elite)} per
            elite and {percent(LOOT.mythicChance.boss)} per boss drop. When you enter a room the server reserves the lowest free serial for you. Bank it by
            beating the floor&apos;s boss, and the copy is <strong>held for {LOOT.mythicHoldHours} hours</strong> while the run is reviewed; after that it is
            yours, with its serial (#1, #2, …) on it forever. If no copy is left, the drop is a legendary instead.
          </p>
          <p>
            Mythics need an <strong>account</strong>: guests never find them. Runs are checked on the server, and a flagged run loses its items and its
            Mythics go back to the supply. The{" "}
            <Link href="/kensai/items" className="text-neon-cyan underline">
              Item codex
            </Link>{" "}
            shows every unique and Mythic, how many copies are claimed, who holds them and the latest finds.
          </p>
        </Prose>
      </Section>

      <Section id="progress" kanji="魂" eyebrow="WHAT YOU KEEP" title="PROGRESS">
        <Prose>
          <p>
            Between runs you keep your <strong>souls</strong>, <strong>unlocks</strong>, <strong>gear</strong>, highest <strong>tier</strong>, lifetime{" "}
            <strong>medals</strong> and stats, and your account level from lifetime XP. Spend souls on heroes and skins in hero select, the Armory or your{" "}
            <Link href="/kensai/profile" className="text-neon-cyan underline">
              profile
            </Link>
            .
          </p>
          {exclusives.length > 0 && (
            <p>
              Some skins can&apos;t be bought at all; they are earned with medals:{" "}
              {exclusives
                .map((unlock) =>
                  unlock.requirement === undefined ? unlock.name : `${unlock.name} (${unlock.requirement.count}× ${MEDALS[unlock.requirement.medal].name})`
                )
                .join(", ")}
              . They are granted after a {REWARD_HOLD_MS / 3_600_000}-hour hold, like Mythics.
            </p>
          )}
          <p>
            Ready?{" "}
            <Link href="/kensai/game" className="text-neon-pink underline">
              Play Kensai
            </Link>
            .
          </p>
        </Prose>
      </Section>
    </div>
  );
}
