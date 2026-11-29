import * as Phaser from "phaser";

const EMBER_TEXTURE = "neon-ember";

/** Colors and motion for a NeonBackdrop (see MAIN_MENU_STYLE and GAME_OVER_STYLE). */
export interface NeonBackdropStyle {
  readonly backgroundTop: number;
  readonly backgroundBottom: number;
  readonly grid: {
    readonly horizonY: number;
    /** Vanishing point as a fraction of the screen width. */
    readonly vanishX: number;
    readonly color: number;
    readonly alpha: number;
    readonly lineCount: number;
    readonly columnCount: number;
    /** Seconds for one grid row to scroll from the horizon to the bottom edge. */
    readonly rowSeconds: number;
    readonly glowColor: number;
  };
  readonly embers: {
    readonly count: number;
    readonly colors: readonly number[];
    readonly minSpeed: number;
    readonly maxSpeed: number;
  };
  /** Darken the left side, behind a left-aligned menu. */
  readonly shadeLeft: boolean;
}

interface Ember {
  readonly sprite: Phaser.GameObjects.Image;
  readonly speed: number;
  readonly sway: number;
  readonly phase: number;
}

/**
 * Full-screen neon scenery for menu-style scenes: gradient sky, a glowing
 * horizon, a perspective grid floor scrolling toward the viewer, drifting
 * embers and a vignette. Call update() from the scene's update().
 */
/** Draws a Graphics into a render texture shown in its place (same depth order), then frees the Graphics. */
function bake(scene: Phaser.Scene, graphics: Phaser.GameObjects.Graphics, width: number, height: number): void {
  scene.add.renderTexture(0, 0, width, height).setOrigin(0, 0).draw(graphics);
  graphics.destroy();
}

export class NeonBackdrop {
  private readonly grid: Phaser.GameObjects.Graphics;
  private readonly embers: Ember[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly style: NeonBackdropStyle
  ) {
    const { width, height } = scene.scale;
    // Static layers are drawn once into a texture: as live Graphics they are
    // re-tessellated and their overlapping full-screen fills redrawn every frame,
    // which phone GPUs feel.
    const base = scene.make.graphics({}, false);
    base
      .fillGradientStyle(style.backgroundTop, style.backgroundTop, style.backgroundBottom, style.backgroundBottom, 1)
      .fillRect(0, 0, width, height);
    for (let band = 0; band < 12; band += 1) {
      base.fillStyle(style.grid.glowColor, 0.035);
      base.fillEllipse(width * style.grid.vanishX, style.grid.horizonY, 1300 - band * 90, 240 - band * 18);
    }
    bake(scene, base, width, height);

    this.grid = scene.add.graphics();

    if (!scene.textures.exists(EMBER_TEXTURE)) {
      const dot = scene.make.graphics({}, false);
      dot.fillStyle(0xffffff, 0.25).fillCircle(4, 4, 4);
      dot.fillStyle(0xffffff, 1).fillCircle(4, 4, 1.6);
      dot.generateTexture(EMBER_TEXTURE, 8, 8);
      dot.destroy();
    }
    for (let index = 0; index < style.embers.count; index += 1) {
      const color = style.embers.colors[index % style.embers.colors.length] ?? 0xffffff;
      const sprite = scene.add
        .image(Phaser.Math.Between(0, width), Phaser.Math.Between(0, height), EMBER_TEXTURE)
        .setTint(color)
        .setScale(Phaser.Math.FloatBetween(0.6, 1.6))
        .setBlendMode(Phaser.BlendModes.ADD);
      this.embers.push({
        sprite,
        speed: Phaser.Math.FloatBetween(style.embers.minSpeed, style.embers.maxSpeed),
        sway: Phaser.Math.FloatBetween(8, 24),
        phase: Phaser.Math.FloatBetween(0, Math.PI * 2),
      });
    }

    // Vignette: dark edges pull the eye to the middle.
    const vignette = scene.make.graphics({}, false);
    vignette.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.7, 0.7, 0, 0).fillRect(0, 0, width, 120);
    vignette.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0, 0, 0.75, 0.75).fillRect(0, height - 140, width, 140);
    if (style.shadeLeft) {
      vignette.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.55, 0, 0.55, 0).fillRect(0, 0, 640, height);
    }
    bake(scene, vignette, width, height);
  }

  update(time: number, delta: number): void {
    this.drawGrid(time);
    const { width, height } = this.scene.scale;
    for (const ember of this.embers) {
      const sprite = ember.sprite;
      sprite.y -= (ember.speed * delta) / 1000;
      sprite.x += Math.sin(time / 900 + ember.phase) * ember.sway * (delta / 1000);
      if (sprite.y < -10) {
        sprite.y = height + 10;
        sprite.x = Phaser.Math.Between(0, width);
      }
      sprite.setAlpha(0.35 + 0.45 * Math.abs(Math.sin(time / 600 + ember.phase)));
    }
  }

  /** Neon floor that scrolls toward the viewer, like the site's retro grid. */
  private drawGrid(time: number): void {
    const grid = this.grid;
    const style = this.style.grid;
    const { width, height } = this.scene.scale;
    const horizon = style.horizonY;
    const depth = height - horizon;
    const vanishX = width * style.vanishX;
    grid.clear();

    const progress = (time / 1000 / style.rowSeconds) % 1;
    for (let line = 0; line < style.lineCount; line += 1) {
      // Quadratic spacing: rows bunch up near the horizon.
      const position = (line + progress) / style.lineCount;
      const y = horizon + depth * position * position;
      grid.lineStyle(1, style.color, style.alpha * position + 0.05);
      grid.lineBetween(0, y, width, y);
    }
    for (let column = 0; column <= style.columnCount; column += 1) {
      const offset = column / style.columnCount - 0.5;
      grid.lineStyle(1, style.color, style.alpha * 0.8);
      grid.lineBetween(vanishX + offset * 300, horizon, vanishX + offset * 4200, height);
    }
    grid.lineStyle(2, style.color, 0.8);
    grid.lineBetween(0, horizon, width, horizon);
  }
}
