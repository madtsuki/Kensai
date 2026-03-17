import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { UserMenu } from "@/components/UserMenu";
import { SettingsSync } from "@/components/SettingsSync";
import { Gamepad2, User, BarChart3, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";

export default async function KensaiLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect("/sign-in");
  }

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
      </aside>
      <main className="flex-1 flex flex-col min-h-0 overflow-auto">
        <SettingsSync>{children}</SettingsSync>
      </main>
    </div>
  );
}
