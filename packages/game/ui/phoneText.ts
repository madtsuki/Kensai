import * as Phaser from "phaser";
import { parseFontPx, phoneFontSize } from "./phoneLayout";

const enlarged = new WeakSet<Phaser.GameObjects.Text>();

function enlarge(text: Phaser.GameObjects.Text): void {
  if (enlarged.has(text)) return;
  const px = parseFontPx(text.style.fontSize);
  if (px === null) return;
  enlarged.add(text);
  const size = phoneFontSize(px);
  if (size !== px) text.setFontSize(size);
}

/**
 * Enlarges every text object the game's scenes add. Call right after
 * `new Phaser.Game` on the phone layout: READY fires once the default textures
 * load, after the scene manager's own READY listener has built the scenes.
 */
export function installPhoneText(game: Phaser.Game): void {
  const attach = (): void => {
    for (const scene of game.scene.scenes) {
      scene.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, (object: Phaser.GameObjects.GameObject) => {
        if (object instanceof Phaser.GameObjects.Text) enlarge(object);
      });
    }
  };
  game.events.once(Phaser.Core.Events.READY, attach);
}
