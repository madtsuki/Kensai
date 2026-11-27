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
    <div className="h-screen flex overflow-hidden">
      <aside className="w-56 border-r border-border flex flex-col">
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
