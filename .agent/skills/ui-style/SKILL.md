---
name: ui-style
description: Build or restyle a Kensai game screen (menu scene, overlay, popup, HUD piece) in the game's neon style. Use when adding a new scene or overlay, changing how a screen looks, adding buttons/panels/tabs, or reviewing UI code for style consistency in packages/game.
---

# Kensai UI style (neon)

Kensai has **one** visual style. The main menu (`MenuScene`), HUD (`ui/HUD.ts`) and game over screen (`GameOverScene`) set it. Everything else is built from the same pieces, so a new screen looks like the same game. The rule is `.agent/rules/ui-style.md`; this skill is the how-to.

## 1. Pick the base

| Building | Use | Reference |
|---|---|---|
| A full-screen menu off the main menu | `MenuScreenKit` (`ui/MenuScreenKit.ts`) | `scenes/SettingsScene.ts`, `scenes/ArmoryScene.ts`, `scenes/HeroSelectScene.ts` |
| A modal card over the game or menu | `OverlayKit` (`ui/OverlayKit.ts`) | `ui/PauseOverlay.ts`, `ui/DraftOverlay.ts`, `ui/LeaderboardPanel.ts` |
| A one-off element (toast, badge, HUD piece) | primitives in `ui/neon.ts` | `ui/TutorialGuide.ts`, `scenes/GameOverScene.ts` cards |
| A big moment screen (title, victory) | `NeonBackdrop` with a style from `config/ui.ts` | `MenuScene`, `GameOverScene` |

### Menu scene skeleton

```ts
export class ExampleScene extends Phaser.Scene {
  private kit: MenuScreenKit | null = null;

  create() {
    this.kit = new MenuScreenKit(this); // sets the background and the calm neon backdrop
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.kit?.clear();
      this.kit = null;
    });
    this.render();
  }

  update(time: number, delta: number): void {
    this.kit?.update(time, delta); // animates the grid and embers
  }

  private render(): void {
    const kit = this.kit;
    if (kit === null) return;
    kit.clear();
    kit.title("Example", "Subtitle line", "例  ·  KANJI THEN ENGLISH");
    kit.tabs(TABS, this.tab, (tab) => { this.tab = tab; this.render(); });
    const y = kit.row(0, selected ? NEON.teal : undefined);
    kit.text(kit.rowLeft + 20, y, "Row label", "14px", HUD_VALUE_COLOR);
    kit.button(kit.rowRight - 90, y, 150, "ACTION", enabled, () => this.act());
    kit.back(() => this.scene.start("MenuScene"));
  }
}
```

### Overlay skeleton

```ts
const kit = new OverlayKit(scene, 220);
const { left, top } = kit.card(width, height, NEON.purple); // dim, gradient card, glowing top edge, corners
const centerX = left + width / 2;
kit.heading(centerX, top + 30, "Title", NEON.text.purple);
kit.label(centerX, top + 56, "Body line", "13px", HUD_VALUE_COLOR);
kit.chip(x, y, 120, "OPTION", isActive, () => choose());
kit.button(centerX, top + height - 34, 160, "CLOSE", true, close, NEON.text.amber);
// kit.clear() removes everything
```

## 2. Colors

- Only tokens: `NEON.*` (numbers for fills, strokes and glows), `NEON.text.*` (CSS strings), `HUD_VALUE_COLOR` (bright), `HUD_LABEL_COLOR` (muted), `HUD_ACCENT_COLOR` (teal), and each screen's `*_STYLE`.
- Raw hex in `ui/` or `scenes/` fails lint. Add a named token to `config/ui.ts` instead.
- Convert with `hexToColor` / `colorToHex` from `ui/neon.ts`.
- **Accents:**
  - teal: default, selected, your stuff
  - pink: labels, kickers, underlines, the slash
  - purple/violet: souls, augments, drafts
  - gold: loot, leaderboard, victory, warnings
  - red: damage, errors, quit
  - green: go on
  - amber: back or close
  - blue: rare and info
- **Button colors:**

  | Color | Used for |
  |---|---|
  | green | play, resume, descend, revive |
  | amber | back, close |
  | red | quit, give up |
  | teal | the default action |
  | `NEON.text.idle` | toggles that are off |

## 3. Shapes and type

- **Panels:** `kit.panel(...)` or `drawPanel(graphics, width, height, { accent, corners, topEdge })`. Idle panels have no accent (divider frame). Selected, hover and important panels get an accent frame plus `corners: true`.
- **Hover:** redraw the panel with corners (see the hero cards in `HeroSelectScene`, the draft cards in `DraftOverlay`). Use an invisible `rectangle(..., 0x000000, 0)` or a `zone` as the hit area over a graphics frame.
- **Text:** the font is always `HUD_FONT_FAMILY`. Headings are UPPERCASE, bold, `letterSpacing` 3–6, glowing (`glowText` / `kit.heading`). Small labels are pink and letter-spaced. Body text is plain.
- **Titles:** full-screen titles get a kicker line: kanji, then `  ·  `, then an English subtitle in caps.
- **Motion:** no entrance tweens on screens that re-render on every click (menus, overlays), or they flicker. Moment screens (main menu, game over) can animate.

## 4. Before you finish

1. `pnpm turbo run lint typecheck test --filter=@kensai/game`: the color lint must pass.
2. QA the screen in the browser with audio muted (`qa` skill): open it, hover and click its buttons, check the text is readable over the backdrop.
3. If you added a token or a kit method, mention it in `.agent/rules/ui-style.md` when it changes the rules.
