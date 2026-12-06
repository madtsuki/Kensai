import { V1_HERO_IDS, type V1HeroId } from "@kensai/game/content/heroes";
import { HeroesBrowser } from "@/components/heroes/HeroesBrowser";

export const metadata = { title: "Heroes · Kensai" };

function isHeroId(value: unknown): value is V1HeroId {
  return V1_HERO_IDS.some((id) => id === value);
}

/** Heroes and their talent trees; `?hero=Monk` opens that hero. */
export default async function HeroesPage({ searchParams }: { readonly searchParams: Promise<{ readonly hero?: string | string[] }> }) {
  const { hero } = await searchParams;
  const initialHeroId = isHeroId(hero) ? hero : V1_HERO_IDS[0];
  return (
    <div className="max-w-5xl space-y-6 p-4 sm:p-8">
      <header className="space-y-2">
        <p className="font-display text-[8px] text-neon-cyan">英雄 · CHOOSE YOUR BLADE</p>
        <h1 className="font-display text-lg text-neon-pink neon-text">HEROES</h1>
        <p className="font-arcade text-xl text-muted-foreground">Every hero fights differently and levels through a talent tree of their own.</p>
      </header>
      <HeroesBrowser initialHeroId={initialHeroId} />
    </div>
  );
}
