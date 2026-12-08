import Link from "next/link";
import { UserMenu } from "@/components/UserMenu";
import { LegalLinks } from "@/components/LegalLinks";
import { CommunityLinks } from "@/components/CommunityLinks";
import { KensaiNav } from "@/components/arcade/KensaiNav";

function Logo({ className }: { readonly className?: string }) {
  return (
    <Link href="/" className={className}>
      <span className="font-display text-neon-pink neon-text transition-colors hover:text-neon-yellow">KENSAI</span>
    </Link>
  );
}

/** Game-shell frame: the menu sidebar (top bar on phones) beside the page. Used by the game-shell pages (`app/(kensai)`) and `/admin/*`. */
export function KensaiShell({ children }: { readonly children: React.ReactNode }) {
  return (
    <div className="group/kensai h-dvh flex flex-col lg:flex-row overflow-hidden">
      {/* Phones and small tablets: a slim top bar instead of the sidebar (hidden over the game on phones in landscape, so the game gets the whole short side). */}
      <nav className="kensai-bar lg:hidden flex pointer-coarse:group-has-[[data-game-visible]]/kensai:[@media(max-height:600px)]:hidden shrink-0 items-center gap-1 overflow-x-auto border-b border-border bg-sidebar px-2 py-1">
        <Logo className="mr-2 px-1 text-[10px]" />
        <KensaiNav variant="bar" />
      </nav>
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r-2 border-border bg-sidebar">
        <div className="flex items-center justify-between border-b-2 border-border p-4">
          <Logo className="text-sm" />
          <UserMenu />
        </div>
        <p className="px-4 pb-2 pt-5 font-display text-[8px] text-neon-cyan">— MENU —</p>
        <nav className="flex-1 space-y-2 px-3">
          <KensaiNav variant="sidebar" />
        </nav>
        <div className="border-t-2 border-border p-4">
          <p className="mb-3 font-display text-[8px] text-muted-foreground">
            FREE PLAY <span className="animate-blink text-neon-yellow">●</span>
          </p>
          <CommunityLinks className="mb-3 flex items-center gap-3" />
          <LegalLinks className="flex flex-wrap gap-x-3 gap-y-1 font-arcade text-base text-muted-foreground [&_a:hover]:text-neon-cyan [&_button:hover]:text-neon-cyan" />
        </div>
      </aside>
      <main className="flex-1 flex flex-col min-h-0 overflow-auto">{children}</main>
    </div>
  );
}
