import * as Phaser from "phaser";
import { findText } from "../shared/loot/codex";
import { getAudioManager } from "../services/AudioManager";
import { HUD_FONT_FAMILY, LOOT_STYLE, MAIN_MENU_STYLE, NEON } from "../config/ui";
import { EventBus } from "../EventBus";
import { markTestHookReady } from "../testing/testHook";
import { LeaderboardPanel } from "../ui/LeaderboardPanel";
import { LEADERBOARDS_ENABLED } from "../config/features";
import { ControlsPanel } from "../ui/ControlsPanel";
import { MetaState } from "../state/MetaState";
import { heroAnimationPrefix, PLAYER_CHARACTER_ID, V1_HERO_IDS } from "../content/heroes";
import type { HeroSelectData } from "./HeroSelectScene";
import { onSceneTeardown } from "./sceneTeardown";
import { uiFontSize } from "../ui/phoneLayout";
import { isTouchDevice } from "../input/touch";
import { FullscreenButton, HOME_SCREEN_HINT, needsHomeScreenForFullscreen } from "../ui/fullscreen";
import { getPlatform } from "../platform";
import { FLOOR_MUSIC } from "../config/audio";
import { themeForFloor } from "../shared/dungeon/generateFloor";
import { NeonBackdrop } from "../ui/NeonBackdrop";
import { GAME_VERSION } from "../config/version";

const STYLE = MAIN_MENU_STYLE;

interface MenuButton {
  readonly label: string;
  readonly color: string;
  readonly hint: string;
  readonly onClick: () => void;
}

interface MenuRow {
  readonly button: MenuButton;
  readonly text: Phaser.GameObjects.Text;
  readonly marker: Phaser.GameObjects.Text;
  readonly bar: Phaser.GameObjects.Rectangle;
  readonly edge: Phaser.GameObjects.Rectangle;
  readonly y: number;
  slide: Phaser.Tweens.Tween | null;
}

export class MenuScene extends Phaser.Scene {
  private starting = false;
  private leaderboard: LeaderboardPanel | null = null;
  private controls: ControlsPanel | null = null;
  private rows: MenuRow[] = [];
  private selectedIndex = 0;
  private hintText: Phaser.GameObjects.Text | null = null;
  private backdrop: NeonBackdrop | null = null;

  constructor() {
    super({ key: "MenuScene" });
  }

  create() {
    this.starting = false;
    this.rows = [];
    this.selectedIndex = 0;
    this.cameras.main.setBackgroundColor(NEON.background);
    onSceneTeardown(this, () => {
      this.leaderboard?.destroy();
      this.leaderboard = null;
      this.controls?.destroy();
      this.controls = null;
      this.input.keyboard?.off("keydown", this.onKeyDown);
      this.input.gamepad?.off("down", this.onGamepadDown);
    });

    getAudioManager(this)?.playMusic("menu", this);
    // The first floor's track, so a run starts with its music.
    getAudioManager(this)?.prefetchMusic(this, [FLOOR_MUSIC[themeForFloor(1)]]);

    this.backdrop = new NeonBackdrop(this, STYLE.backdrop);
    this.createShowcase();
    this.createTitle();
    this.createMenu();
    this.createSoulsBadge();
    this.createFooter();
    this.createFullscreen();
    this.select(0, false);

    this.input.keyboard?.on("keydown", this.onKeyDown);
    this.input.gamepad?.on("down", this.onGamepadDown);
    this.cameras.main.fadeIn(350, 7, 6, 15);

    EventBus.emit("current-scene-ready", this);
    markTestHookReady();
  }

  update(time: number, delta: number): void {
    this.backdrop?.update(time, delta);
  }

  private createShowcase(): void {
    const { x, y } = STYLE.showcase;
    const meta = MetaState.get();
    const leaderId = meta.getSelectedHeroId() ?? PLAYER_CHARACTER_ID;

    // Halo behind the party: soft glow plus a slowly turning dashed ring.
    const halo = this.add.graphics({ x, y: y - 20 }).setBlendMode(Phaser.BlendModes.ADD);
    for (let band = 0; band < 8; band += 1) {
      halo.fillStyle(STYLE.showcase.haloColor, 0.04);
      halo.fillCircle(0, 0, STYLE.showcase.haloRadius - band * 18);
    }
    const ring = this.add.graphics({ x, y: y - 20 }).setBlendMode(Phaser.BlendModes.ADD);
    const dashes = 36;
    for (let dash = 0; dash < dashes; dash += 1) {
      const start = (dash / dashes) * Math.PI * 2;
      ring.lineStyle(dash % 3 === 0 ? 3 : 1.5, STYLE.showcase.haloColor, dash % 3 === 0 ? 0.7 : 0.35);
      ring.beginPath();
      ring.arc(0, 0, STYLE.showcase.haloRadius, start, start + (Math.PI * 2) / dashes / 1.8);
      ring.strokePath();
    }
    this.tweens.add({ targets: ring, angle: 360, duration: 24_000, repeat: -1 });

    // Shadow under the party.
    this.add.ellipse(x, y + 78, 520, 70, 0x000000, 0.45);

    const followers = V1_HERO_IDS.filter((heroId) => heroId !== leaderId);
    const formation = [
      { dx: -STYLE.showcase.sideSpacing * 1.6, dy: 10 },
      { dx: STYLE.showcase.sideSpacing * 1.6, dy: 10 },
      { dx: 0, dy: -96 },
    ];
    followers.forEach((heroId, index) => {
      const slot = formation[index];
      if (slot !== undefined) this.addHero(meta.getSkin(heroId), x + slot.dx, y + slot.dy, STYLE.showcase.sideScale, 200 + index * 260);
    });
    this.addHero(meta.getSkin(leaderId), x, y + 30, STYLE.showcase.heroScale, 0);
  }

  private addHero(characterId: string, x: number, y: number, scale: number, delayMs: number): void {
    const prefix = heroAnimationPrefix(characterId);
    if (!this.textures.exists(`${prefix}-walk`)) return;
    const hero = this.add.sprite(x, y, `${prefix}-walk`).setScale(scale).setDepth(STYLE.showcase.depth + y / this.scale.height);
    if (this.anims.exists(`${prefix}-walk-down`)) hero.play({ key: `${prefix}-walk-down`, frameRate: 5 });
    this.tweens.add({ targets: hero, y: y - 6, duration: 900, yoyo: true, repeat: -1, ease: "Sine.easeInOut", delay: delayMs });
  }

  private createTitle(): void {
    const title = STYLE.title;
    this.add
      .text(title.x, title.kickerY, title.kicker, { fontSize: "18px", color: title.kickerColor, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(0, 0.5)
      .setLetterSpacing(4);
    const titleText = this.add
      .text(title.x - 6, title.y, title.text, {
        fontSize: title.fontSize,
        color: title.color,
        fontFamily: HUD_FONT_FAMILY,
        fontStyle: "bold",
        stroke: title.stroke,
        strokeThickness: 4,
      })
      .setOrigin(0, 0.5)
      .setLetterSpacing(10)
      .setShadow(0, 0, title.glowColor, 24, true, true);
    this.tweens.add({ targets: titleText, alpha: 0.86, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.easeInOut" });

    // A sword slash under the title.
    const slash = this.add.graphics();
    slash.fillStyle(title.slashColor, 1);
    slash.fillTriangle(0, 64, 440, 58, 440, 62);
    slash.fillStyle(0xffffff, 0.8);
    slash.fillTriangle(80, 63, 440, 59, 440, 60);
    slash.setPosition(title.x, title.y).setScale(0, 1);
    this.tweens.add({ targets: slash, scaleX: 1, duration: 500, delay: 200, ease: "Cubic.easeOut" });
  }

  private createMenu(): void {
    const allButtons: ReadonlyArray<MenuButton | null> = [
      { label: "Play", color: NEON.text.green, hint: "Pick a hero and dive into a fresh dungeon.", onClick: () => this.openHeroSelect("standard") },
      { label: "Daily Run", color: NEON.text.gold, hint: "Daily Run: one seed for everyone today. Same floors, same enemies.", onClick: () => this.openHeroSelect("daily") },
      { label: "Armory", color: NEON.text.violet, hint: "Equip loot, salvage items and spend souls on unlocks.", onClick: () => this.openScreen("ArmoryScene") },
      { label: "Records", color: NEON.text.pink, hint: "Lifetime totals, medals, your account and past runs.", onClick: () => this.openScreen("RecordsScene") },
      LEADERBOARDS_ENABLED ? { label: "Leaderboard", color: NEON.text.blue, hint: "Daily, weekly and all-time boards.", onClick: () => this.openLeaderboard() } : null,
      { label: "Settings", color: NEON.text.bright, hint: "Audio, screen shake, aim mode and key bindings.", onClick: () => this.openScreen("SettingsScene") },
      { label: "Controls", color: NEON.text.body, hint: isTouchDevice() ? "On-screen controls and gamepad. Replay the tutorial." : "Keys, mouse and gamepad. Replay the tutorial.", onClick: () => this.openControls() },
    ];
    const buttons = allButtons.filter((button): button is MenuButton => button !== null);
    const list = STYLE.list;
    buttons.forEach((button, index) => {
      const y = list.top + index * list.rowHeight;
      const bar = this.add.rectangle(list.x - 16, y, list.width, list.rowHeight - 8, list.fill, list.fillAlpha).setOrigin(0, 0.5);
      const edge = this.add.rectangle(list.x - 16, y, 4, list.rowHeight - 8, Phaser.Display.Color.HexStringToColor(button.color).color, 1).setOrigin(0, 0.5);
      const marker = this.add.text(list.x, y, "▶", { fontSize: "18px", color: button.color, fontFamily: HUD_FONT_FAMILY }).setOrigin(0, 0.5);
      const text = this.add
        .text(list.x, y, button.label, { fontSize: list.fontSize, color: list.idleColor, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
        .setOrigin(0, 0.5)
        .setLetterSpacing(2);
      // Fade in one row after another (select() owns the label's x).
      for (const target of [bar, edge, marker, text]) {
        target.alpha = 0;
        this.tweens.add({ targets: target, alpha: 1, duration: 320, delay: 250 + index * 45, ease: "Cubic.easeOut" });
      }
      bar.setInteractive({ useHandCursor: true });
      bar.on("pointerover", () => this.select(index, true));
      bar.on("pointerdown", () => this.activate(index));
      this.rows.push({ button, text, marker, bar, edge, y, slide: null });
    });
  }

  private createSoulsBadge(): void {
    const souls = STYLE.souls;
    const label = this.add
      .text(souls.x, souls.y, `${MetaState.get().getSouls()} souls`, { fontSize: "16px", color: souls.color, fontFamily: HUD_FONT_FAMILY, fontStyle: "bold" })
      .setOrigin(1, 0.5);
    const width = label.width + 56;
    this.add
      .rectangle(souls.x + 16, souls.y, width, 36, souls.fill, 0.85)
      .setOrigin(1, 0.5)
      .setStrokeStyle(1, souls.stroke);
    const gem = this.add.star(souls.x - label.width - 18, souls.y, 4, 4, 10, souls.stroke);
    this.tweens.add({ targets: gem, angle: 360, duration: 6000, repeat: -1 });
    label.setDepth(1);
    gem.setDepth(1);
  }

  /** Corner toggle; on iPhones (no fullscreen for pages) a hint to add the game to the home screen. */
  private createFullscreen(): void {
    new FullscreenButton(this);
    if (getPlatform().id !== "web" || !needsHomeScreenForFullscreen(this.scale)) return;
    this.add
      .text(this.scale.width - 32, STYLE.souls.y + 42, HOME_SCREEN_HINT, { fontSize: "12px", color: STYLE.hintColor, fontFamily: HUD_FONT_FAMILY })
      .setOrigin(1, 0.5);
  }

  private createFooter(): void {
    const { width } = this.scale;
    this.hintText = this.add
      .text(STYLE.list.x - 16, STYLE.hintY - 26, "", { fontSize: "14px", color: STYLE.hintColor, fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0, 0.5);
    this.add
      .text(STYLE.list.x - 16, STYLE.hintY, isTouchDevice() ? "tap to choose" : "↑ ↓  select     ENTER  confirm     click to choose", { fontSize: "12px", color: STYLE.keysColor, fontFamily: HUD_FONT_FAMILY })
      .setOrigin(0, 0.5);
    if (GAME_VERSION !== "") {
      this.add
        .text(width - 32, STYLE.hintY, `v${GAME_VERSION}`, { fontSize: "12px", color: STYLE.keysColor, fontFamily: HUD_FONT_FAMILY })
        .setOrigin(1, 0.5);
    }
    this.createFindTicker(width - 32, STYLE.hintY - 26);
  }

  /** The latest Mythic found by anyone, above the version (online only). */
  private createFindTicker(x: number, y: number): void {
    const ticker = this.add
      .text(x, y, "", { fontSize: "12px", color: LOOT_STYLE.rarityTextColors.mythic, fontFamily: HUD_FONT_FAMILY })
      .setOrigin(1, 0.5);
    void getPlatform()
      .getCodex()
      .then((codex) => {
        const latest = codex?.feed[0];
        if (latest === undefined || !ticker.active) return;
        ticker.setText(`◆ ${findText(latest)}`).setShadow(0, 0, LOOT_STYLE.rarityTextColors.mythic, 8, true, true);
      });
  }

  private select(index: number, fromPointer: boolean): void {
    if (this.panelOpen() && fromPointer) return;
    const count = this.rows.length;
    this.selectedIndex = ((index % count) + count) % count;
    const list = STYLE.list;
    this.rows.forEach((row, rowIndex) => {
      const selected = rowIndex === this.selectedIndex;
      row.slide?.stop();
      row.slide = this.tweens.add({ targets: row.text, x: list.x + (selected ? list.selectedOffset : 0), duration: 140, ease: "Cubic.easeOut" });
      row.text.setColor(selected ? row.button.color : list.idleColor).setFontSize(uiFontSize(selected ? list.selectedFontSize : list.fontSize));
      row.text.setShadow(0, 0, row.button.color, selected ? 14 : 0, true, true);
      row.marker.setVisible(selected);
      row.edge.setVisible(selected);
      row.bar.setFillStyle(list.fill, selected ? list.fillAlpha * 2 : 0);
    });
    const current = this.rows[this.selectedIndex];
    if (current !== undefined) this.hintText?.setText(current.button.hint);
  }

  private activate(index: number): void {
    const row = this.rows[index];
    if (row === undefined || this.starting) return;
    getAudioManager(this)?.playSfx("menuAccept");
    this.tweens.add({ targets: row.text, scale: 1.08, duration: 80, yoyo: true });
    row.button.onClick();
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (this.panelOpen() || this.starting) return;
    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.select(this.selectedIndex - 1, false);
        return;
      case "ArrowDown":
      case "KeyS":
        this.select(this.selectedIndex + 1, false);
        return;
      case "Enter":
      case "Space":
        this.activate(this.selectedIndex);
        return;
      default:
        return;
    }
  };

  /** D-pad up/down moves, A (button 0) confirms. Standard gamepad mapping. */
  private readonly onGamepadDown = (pad: Phaser.Input.Gamepad.Gamepad, button: Phaser.Input.Gamepad.Button): void => {
    if (!pad.connected || this.panelOpen() || this.starting) return;
    if (button.index === 12) this.select(this.selectedIndex - 1, false);
    else if (button.index === 13) this.select(this.selectedIndex + 1, false);
    else if (button.index === 0) this.activate(this.selectedIndex);
  };

  private panelOpen(): boolean {
    return this.leaderboard !== null || this.controls !== null;
  }

  private openHeroSelect(mode: HeroSelectData["mode"]): void {
    if (this.starting || this.panelOpen()) return;
    this.starting = true;
    const data: HeroSelectData = { mode };
    this.scene.start("HeroSelectScene", data);
  }

  /** Full-screen menu scenes (Armory, ...): blocked while a panel is open. */
  private openScreen(sceneKey: string): void {
    if (this.starting || this.panelOpen()) return;
    this.starting = true;
    this.scene.start(sceneKey);
  }

  private openControls(): void {
    if (this.panelOpen()) return;
    this.controls = new ControlsPanel(this, {
      onClose: () => {
        this.controls?.destroy();
        this.controls = null;
      },
      onReplayTutorial: () => {
        MetaState.get().setTutorialDone(false);
        this.controls?.destroy();
        this.controls = null;
        this.openHeroSelect("standard");
      },
    });
    this.controls.show();
  }

  private openLeaderboard(): void {
    if (this.leaderboard !== null) return;
    this.leaderboard = new LeaderboardPanel(this, () => {
      this.leaderboard?.destroy();
      this.leaderboard = null;
    });
    this.leaderboard.show();
  }
}
