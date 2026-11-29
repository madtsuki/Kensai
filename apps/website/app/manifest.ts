import type { MetadataRoute } from "next";

/**
 * Installable web app: launched from the home screen, Kensai opens straight
 * into the game without the browser's bars. On iPhones this is the only way to
 * play fullscreen (Safari has no fullscreen API for pages). Icons are the Shadow
 * Ninja faceset, pixel-scaled (public/icons, app/icon.png, app/apple-icon.png).
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Kensai",
    short_name: "Kensai",
    description: "Hack-and-slash action. Compete on the leaderboard. Master the arena.",
    start_url: "/kensai/game",
    scope: "/",
    display: "fullscreen",
    display_override: ["fullscreen", "standalone"],
    orientation: "landscape",
    background_color: "#07060f",
    theme_color: "#0a0614",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
