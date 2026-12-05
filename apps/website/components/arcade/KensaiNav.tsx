"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Gamepad2, Gem, Info, Settings, Shield, Swords, User } from "lucide-react";
import { useIsAdmin } from "@/components/useIsAdmin";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/kensai/game", label: "Game", icon: Gamepad2 },
  { href: "/kensai/about", label: "About", icon: Info },
  { href: "/kensai/heroes", label: "Heroes", icon: Swords },
  { href: "/kensai/items", label: "Items", icon: Gem },
  { href: "/kensai/profile", label: "Profile", icon: User },
  { href: "/kensai/stats", label: "Stats", icon: BarChart3 },
  { href: "/kensai/settings", label: "Settings", icon: Settings },
] as const;

/** Shown to admins only (useIsAdmin). */
const ADMIN_NAV_ITEM = { href: "/admin", label: "Admin", icon: Shield } as const;

/** Game-shell navigation; `variant` switches between the phone top bar and the desktop sidebar. */
export function KensaiNav({ variant }: { readonly variant: "bar" | "sidebar" }) {
  const pathname = usePathname();
  const isAdmin = useIsAdmin();
  const items = isAdmin ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS;

  return (
    <>
      {items.map((item) => {
        const isActive = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-2 font-display uppercase transition-colors",
              variant === "bar" ? "shrink-0 px-2 py-1 text-[8px]" : "px-3 py-3 text-[10px]",
              isActive
                ? "bg-primary text-primary-foreground shadow-[3px_3px_0_0_#000]"
                : "text-muted-foreground hover:bg-accent hover:text-neon-cyan"
            )}
          >
            {variant === "sidebar" && (
              <span aria-hidden className={cn("w-2", isActive ? "animate-blink" : "invisible")}>
                ▶
              </span>
            )}
            <item.icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
    </>
  );
}
