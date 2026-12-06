"use client";

import { usePathname } from "next/navigation";

/** CRT scanline overlay for the site; skipped on the game itself so it never dims gameplay. */
export function CrtOverlay() {
  const pathname = usePathname();
  if (pathname === "/game" || pathname.startsWith("/game/")) return null;
  return <div aria-hidden className="crt-overlay" />;
}
