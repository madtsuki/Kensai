import type { PlatformAdapter } from "./PlatformAdapter";
import { DemoAdProvider, ItchPlatform, WebPlatform } from "./WebPlatform";
import { CrazyGamesPlatform } from "./CrazyGamesPlatform";
import { MetaState } from "../state/MetaState";

export type { PlatformAdapter } from "./PlatformAdapter";

/** Portals iframe our site with ?platform=crazygames; the build-time value is the fallback. */
function requestedPlatform(): string | undefined {
  if (typeof window !== "undefined") {
    const fromUrl = new URLSearchParams(window.location.search).get("platform");
    if (fromUrl !== null) return fromUrl;
  }
  return process.env.NEXT_PUBLIC_PLATFORM;
}

/**
 * Which platform this is: ?platform= in the URL, else NEXT_PUBLIC_PLATFORM
 * (Next.js) or the define in the standalone Vite build: "web" (default),
 * "itch" or "crazygames".
 * NEXT_PUBLIC_DEMO_ADS=1 enables simulated ads on web for local testing.
 */
function createPlatform(): PlatformAdapter {
  switch (requestedPlatform()) {
    case "itch":
      return new ItchPlatform();
    case "crazygames":
      return new CrazyGamesPlatform();
    default:
      return new WebPlatform(process.env.NEXT_PUBLIC_DEMO_ADS === "1" ? new DemoAdProvider() : null);
  }
}

let platform: PlatformAdapter | null = null;

export function getPlatform(): PlatformAdapter {
  if (platform === null) {
    platform = createPlatform();
    // Gear picked per hero follows the player to other devices.
    MetaState.get().setLoadoutSync(platform);
  }
  return platform;
}

/** Test-only: swap in a fake platform. */
export function setPlatformForTests(fake: PlatformAdapter | null): void {
  platform = fake;
}
