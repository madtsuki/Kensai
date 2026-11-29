import * as Phaser from "phaser";
import { FULLSCREEN_BUTTON_STYLE, NEON } from "../config/ui";
import { uiSize } from "./phoneLayout";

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

/** Into fullscreen or back out. Call from a pointerup: browsers only allow it in a user gesture. */
export function toggleFullscreen(scale: Phaser.Scale.ScaleManager): void {
  if (scale.isFullscreen) scale.stopFullscreen();
  else enterFullscreen(scale);
}

/** Launched from the home screen (installed web app): already without browser bars. */
export function isInstalledApp(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (Reflect.get(navigator, "standalone") === true) return true;
  return typeof window.matchMedia === "function" && window.matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches;
}

/**
 * iPhone Safari: no fullscreen API for pages, so the way to play without the
 * browser's bars is Share → Add to Home Screen (apps/website/app/manifest.ts).
 */
export function needsHomeScreenForFullscreen(scale: Phaser.Scale.ScaleManager): boolean {
  if (scale.fullscreen.available || isInstalledApp() || typeof navigator === "undefined") return false;
  return /iPhone|iPod/.test(navigator.userAgent);
}

export const HOME_SCREEN_HINT = "For fullscreen: Share → Add to Home Screen";

/**
 * Phones: the first tap on the game goes fullscreen, so the browser's bars stop
 * eating the short side. Once only: a player who leaves fullscreen stays out
 * (the fullscreen buttons bring it back).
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

/**
 * Corner button on the menus and the game over screen: four brackets pointing
 * out (enter) or in (leave). Not shown where the browser has no fullscreen.
 */
export class FullscreenButton {
  private readonly icon: Phaser.GameObjects.Graphics;
  private readonly zone: Phaser.GameObjects.Zone;
  private hovered = false;

  constructor(
    private readonly scene: Phaser.Scene,
    x = scene.scale.width - FULLSCREEN_BUTTON_STYLE.margin,
    y = FULLSCREEN_BUTTON_STYLE.margin
  ) {
    const size = uiSize(FULLSCREEN_BUTTON_STYLE.size);
    this.icon = scene.add.graphics({ x, y }).setScrollFactor(0).setDepth(FULLSCREEN_BUTTON_STYLE.depth);
    this.zone = scene.add.zone(x, y, size + 16, size + 16).setScrollFactor(0).setDepth(FULLSCREEN_BUTTON_STYLE.depth);
    if (!scene.scale.fullscreen.available) {
      this.icon.setVisible(false);
      return;
    }
    this.zone.setInteractive({ useHandCursor: true });
    this.zone.on("pointerup", () => toggleFullscreen(scene.scale));
    this.zone.on("pointerover", () => this.setHovered(true));
    this.zone.on("pointerout", () => this.setHovered(false));
    scene.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, this.draw, this);
    scene.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, this.draw, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    this.draw();
  }

  private setHovered(hovered: boolean): void {
    this.hovered = hovered;
    this.draw();
  }

  private draw(): void {
    const half = uiSize(FULLSCREEN_BUTTON_STYLE.size) / 2;
    const tick = half * 0.6;
    const inward = this.scene.scale.isFullscreen;
    const icon = this.icon.clear();
    icon.fillStyle(NEON.panelTop, this.hovered ? 0.95 : 0.75).fillRect(-half, -half, half * 2, half * 2);
    icon.lineStyle(1, NEON.teal, this.hovered ? 0.9 : 0.45).strokeRect(-half, -half, half * 2, half * 2);
    icon.lineStyle(3, NEON.teal, 1);
    const reach = half - 6;
    for (const [directionX, directionY] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      // Enter: brackets at the corners pointing out. Leave: pulled to the middle, pointing in.
      const cornerX = inward ? directionX * (reach - tick) : directionX * reach;
      const cornerY = inward ? directionY * (reach - tick) : directionY * reach;
      const towardX = inward ? directionX : -directionX;
      const towardY = inward ? directionY : -directionY;
      icon.lineBetween(cornerX, cornerY, cornerX + towardX * tick, cornerY);
      icon.lineBetween(cornerX, cornerY, cornerX, cornerY + towardY * tick);
    }
  }

  destroy(): void {
    this.scene.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, this.draw, this);
    this.scene.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, this.draw, this);
    if (this.icon.active) this.icon.destroy();
    if (this.zone.active) this.zone.destroy();
  }
}
