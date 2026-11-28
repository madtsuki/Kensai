import Link from "next/link";
import { UserMenu } from "@/components/UserMenu";
import { GuestSession } from "@/components/GuestSession";
import { Gamepad2, User, BarChart3, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LegalLinks } from "@/components/LegalLinks";

export default function KensaiLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const navItems = [
    { href: "/kensai/game", label: "Game", icon: Gamepad2 },
    { href: "/kensai/profile", label: "Profile", icon: User },
    { href: "/kensai/stats", label: "Stats", icon: BarChart3 },
    { href: "/kensai/settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="h-dvh flex flex-col lg:flex-row overflow-hidden">
      {/* Phones and small tablets: a slim top bar instead of the sidebar. */}
      <nav className="lg:hidden flex shrink-0 items-center gap-1 overflow-x-auto border-b border-border px-2 py-1 text-sm">
        <Link href="/kensai" className="px-2 font-bold">
          Kensai
        </Link>
        {navItems.map((item) => (
          <Link key={item.href} href={item.href} className="flex items-center gap-1 rounded px-2 py-1 hover:bg-muted">
            <item.icon className="size-4" />
            {item.label}
          </Link>
        ))}
      </nav>
      <aside className="hidden lg:flex w-56 border-r border-border flex-col">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <Link href="/kensai" className="font-bold text-lg">
            Kensai
          </Link>
          <UserMenu />
        </div>
        <nav className="flex-1 p-4 space-y-1">
          {navItems.map((item) => (
            <Button
              key={item.href}
              variant="ghost"
              className="w-full justify-start"
              asChild
            >
              <Link href={item.href} className="flex items-center gap-2">
                <item.icon className="size-4" />
                {item.label}
              </Link>
            </Button>
          ))}
        </nav>
        <div className="border-t border-border p-4">
          <LegalLinks />
        </div>
      </aside>
      <main className="flex-1 flex flex-col min-h-0 overflow-auto">
        <GuestSession>{children}</GuestSession>
      </main>
    </div>
  );
}
