import { ItemCodex } from "@/components/ItemCodex";

export const metadata = { title: "Items · Kensai" };

/** Every named item and Mythic: where it drops, what it does, and who holds the Mythics. */
export default function ItemsPage() {
  return (
    <div className="max-w-5xl space-y-6 p-4 sm:p-8">
      <header className="space-y-2">
        <p className="font-display text-[8px] text-neon-cyan">宝物 · NAMED ITEMS AND MYTHICS</p>
        <h1 className="font-display text-lg text-neon-pink neon-text">ITEMS</h1>
        <p className="font-arcade text-xl text-muted-foreground">
          Named uniques drop where their rules allow. Mythics have a fixed supply: once every copy is claimed, they stop dropping.
        </p>
      </header>
      <ItemCodex />
    </div>
  );
}
