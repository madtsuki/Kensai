import * as Phaser from "phaser";

/** Fullscreen, then landscape lock where the browser allows it (Android Chrome; iOS Safari has no API). */
export function enterFullscreen(scale: Phaser.Scale.ScaleManager): void {
  if (scale.isFullscreen || !scale.fullscreen.available) return;
  scale.startFullscreen();
  const orientation = typeof screen === "undefined" ? undefined : screen.orientation;
  const lock: unknown = orientation === undefined ? undefined : Reflect.get(orientation, "lock");
  if (typeof lock === "function") {
    Promise.resolve(Reflect.apply(lock, orientation, ["landscape"])).catch(() => undefined);
  }
}

/**
 * Phones: the first tap on the game goes fullscreen, so the browser's bars stop
 * eating the short side. Once only: a player who leaves fullscreen stays out
 * (the in-run [ ] button brings it back).
 */
export function fullscreenOnFirstTap(game: Phaser.Game, container: HTMLElement): void {
  const onTap = (): void => {
    container.removeEventListener("pointerup", onTap);
    enterFullscreen(game.scale);
  };
  container.addEventListener("pointerup", onTap);
  // React remounts destroy the game but keep the container.
  game.events.once(Phaser.Core.Events.DESTROY, () => container.removeEventListener("pointerup", onTap));
}
