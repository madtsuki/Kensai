"use client";

import { useState } from "react";
import Link from "next/link";
import { HERO_PROFILES, V1_HERO_IDS, type V1HeroId } from "@kensai/game/content/heroes";
import { DEFAULT_TALENT_TREE_ID, getTalentTree } from "@kensai/game/content/talents";
import { makeBaseStats } from "@kensai/game/core/stats";
import { getUnlock, STARTER_HERO_IDS } from "@kensai/game/shared/meta";
import type { HeroProfile } from "@kensai/game/content/types";
import { PixelSprite } from "@/components/arcade/PixelSprite";
import { TalentTreeView } from "@/components/heroes/TalentTreeView";
import { cn } from "@/lib/utils";

function percent(value: number): string {
  return `${Math.round(value * 100)}%`;
}

/** The numbers a player feels: health, speed, damage, cooldowns, crits. */
function heroStats(hero: HeroProfile): ReadonlyArray<readonly [string, string]> {
  const stats = makeBaseStats(hero.baseStats);
  const attack: ReadonlyArray<readonly [string, string]> =
    hero.attackStyle === "melee"
      ? [
          ["Attack", "Melee slash"],
          ["Melee damage", `×${stats.meleeDamage}`],
          ["Attack speed", `×${stats.attackSpeed}`],
        ]
      : [
          ["Attack", "Ranged throw"],
          ["Ranged damage", `×${hero.stats.projectileDamage}`],
          ["Throw cooldown", `${stats.rangedCooldown / 1000}s`],
        ];
  return [
    ["Health", `${hero.stats.maxHealth} hearts`],
    ["Run speed", `${hero.stats.speed}`],
    ...attack,
    ["Crit chance", percent(stats.critChance)],
    ["Dodge cooldown", `${stats.dodgeCooldown / 1000}s`],
    ...(stats.armor > 0 ? [["Damage taken", `-${percent(stats.armor)}`] as const] : []),
  ];
}

function unlockText(heroId: string): string {
  if (STARTER_HERO_IDS.includes(heroId)) return "Starter hero";
  const cost = getUnlock(`hero:${heroId}`)?.cost;
  return cost === undefined ? "Unlockable" : `Unlock for ${cost} souls`;
}

/** Hero picker (tabs with each hero's face) and the chosen hero's card and talent tree. */
export function HeroesBrowser({ initialHeroId }: { readonly initialHeroId: V1HeroId }) {
  const [heroId, setHeroId] = useState<V1HeroId>(initialHeroId);

  // Keep the URL shareable: /kensai/heroes?hero=Monk opens that hero.
  const choose = (id: V1HeroId): void => {
    setHeroId(id);
    window.history.replaceState(null, "", `?hero=${id}`);
  };

  const hero = HERO_PROFILES[heroId];
  if (hero === undefined) return null;
  const tree = getTalentTree(hero.talentTreeId ?? DEFAULT_TALENT_TREE_ID);

  return (
    <div className="space-y-6">
      <div role="tablist" aria-label="Heroes" className="flex flex-wrap gap-3">
        {V1_HERO_IDS.map((id) => {
          const candidate = HERO_PROFILES[id];
          if (candidate === undefined) return null;
          const active = id === heroId;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => choose(id)}
              className={cn(
                "flex items-center gap-3 border-2 bg-card px-3 py-2 text-left transition-colors",
                active ? "border-neon-pink shadow-[3px_3px_0_0_#000,0_0_16px_rgb(255_46_136/0.35)]" : "border-border hover:border-neon-cyan"
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- 38px pixel art, no optimization needed */}
              <img src={`/assets/${candidate.assetPath}/Faceset.png`} alt="" width={38} height={38} className="pixelated" />
              <span>
                <span className={cn("block font-display text-[9px] uppercase", active ? "text-neon-pink" : "text-foreground")}>{candidate.displayName}</span>
                <span className="block font-arcade text-base text-muted-foreground">{getTalentTree(candidate.talentTreeId ?? DEFAULT_TALENT_TREE_ID).name}</span>
              </span>
            </button>
          );
        })}
      </div>

      <section role="tabpanel" aria-label={hero.displayName} className="space-y-6">
        <div className="flex flex-col gap-6 border-2 border-border bg-card p-5 shadow-[4px_4px_0_0_#000] sm:flex-row">
          <div className="flex shrink-0 flex-col items-center gap-3">
            <div className="flex h-32 w-32 items-end justify-center border-2 border-border bg-[#07060f] pb-4">
              <PixelSprite
                key={heroId}
                src={`/assets/${hero.assetPath}/SeparateAnim/Walk.png`}
                frameWidth={16}
                frameHeight={16}
                frames={4}
                axis="y"
                scale={5}
                fps={7}
                label={`${hero.displayName} walking`}
              />
            </div>
            <p className="font-arcade text-base text-neon-yellow">{unlockText(heroId)}</p>
          </div>
          <div className="flex-1 space-y-4">
            <div>
              <h2 className="font-display text-sm text-neon-pink neon-text">{hero.displayName.toUpperCase()}</h2>
              <p className="mt-2 font-arcade text-xl text-muted-foreground">{hero.description}</p>
            </div>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
              {heroStats(hero).map(([label, value]) => (
                <div key={label} className="border border-border bg-muted/40 px-3 py-2">
                  <dt className="font-arcade text-sm text-muted-foreground">{label}</dt>
                  <dd className="font-arcade text-xl">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="font-display text-[10px] text-neon-cyan">— TALENT TREE —</h3>
          <TalentTreeView key={tree.id} treeId={tree.id} />
        </div>

        <p className="font-arcade text-lg text-muted-foreground">
          Unlock heroes with souls in the game&apos;s Armory or on your{" "}
          <Link href="/kensai/profile" className="text-neon-cyan underline-offset-4 hover:underline">
            profile
          </Link>
          , then pick one in hero select.{" "}
          <Link href="/kensai/game" className="text-neon-cyan underline-offset-4 hover:underline">
            Play now ▶
          </Link>
        </p>
      </section>
    </div>
  );
}
