import type * as Phaser from "phaser";
import type { LeaderboardBoard, LeaderboardEntry, RunMode } from "../services/ApiService";
import { getPlatform } from "../platform";
import { HERO_PROFILES } from "../content/heroes";
import { HUD_ACCENT_COLOR, HUD_FONT_FAMILY, HUD_LABEL_COLOR, HUD_VALUE_COLOR } from "../config/ui";
import { OverlayKit } from "./OverlayKit";
import { MetaState } from "../state/MetaState";
import { TIER_COUNT } from "../shared/loot/tiers";

const TABS: ReadonlyArray<{ readonly label: string; readonly board: LeaderboardBoard; readonly mode: RunMode }> = [
  { label: "Daily run", board: "daily", mode: "daily" },
  { label: "Today", board: "daily", mode: "standard" },
  { label: "This week", board: "weekly", mode: "standard" },
  { label: "All time", board: "alltime", mode: "standard" },
];

/** In-game leaderboard (MenuScene): the daily run, then today, this week and all time per tier; same boards as the stats page. */
export class LeaderboardPanel {
  private readonly kit: OverlayKit;
  private tabIndex = 0;
  private tier = 1;
  private requestId = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly onClose: () => void
  ) {
    this.kit = new OverlayKit(scene, 220);
  }

  show(): void {
    this.tier = MetaState.get().getSelectedTier();
    void this.render(null);
  }

  private async render(entries: LeaderboardEntry[] | "loading" | "error" | null): Promise<void> {
    this.kit.clear();
    const width = 560;
    const height = 520;
    const { left, top } = this.kit.card(width, height, 0xffd23f);
    const centerX = left + width / 2;
    this.kit.label(centerX, top + 30, "LEADERBOARD", "12px", "#ffd23f").setLetterSpacing(4);

    TABS.forEach((tab, index) => {
      const x = left + 80 + index * 133;
      const label = this.kit.label(x, top + 62, tab.label, "13px", index === this.tabIndex ? HUD_ACCENT_COLOR : HUD_LABEL_COLOR);
      label.setInteractive({ useHandCursor: true });
      label.on("pointerdown", () => {
        this.tabIndex = index;
        void this.render(null);
      });
    });

    const tab = TABS[this.tabIndex];
    if (tab?.mode === "standard") {
      const tierLabel = this.kit.label(centerX, top + 88, `<  Tier ${this.tier}  >`, "12px", "#ffd23f");
      tierLabel.setInteractive({ useHandCursor: true });
      tierLabel.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        const step = pointer.x < tierLabel.x ? -1 : 1;
        this.tier = ((this.tier - 1 + step + TIER_COUNT) % TIER_COUNT) + 1;
        void this.render(null);
      });
    }

    if (entries === null) {
      void this.load();
      entries = "loading";
    }
    if (entries === "loading") this.kit.label(centerX, top + 200, "Loading...", "12px");
    else if (entries === "error") this.kit.label(centerX, top + 200, "Could not load the leaderboard.", "12px", "#ff4466");
    else if (entries.length === 0) this.kit.label(centerX, top + 200, "No runs yet. Be the first!", "12px");
    else {
      if (entries.some((entry) => entry.revived)) {
        this.kit.label(centerX, top + height - 70, "♻ used a revive", "10px");
      }
      entries.forEach((entry, index) => {
        const y = top + 112 + index * 32;
        const color = index === 0 ? "#ffd23f" : HUD_VALUE_COLOR;
        this.kit.add(this.scene.add.text(left + 40, y, `${entry.rank}.`, { fontSize: "14px", color, fontFamily: HUD_FONT_FAMILY }));
        this.kit.add(
          this.scene.add.text(left + 80, y, entry.revived ? `${entry.username} ♻` : entry.username, { fontSize: "14px", color, fontFamily: HUD_FONT_FAMILY })
        );
        this.kit.add(
          this.scene.add.text(left + 300, y, HERO_PROFILES[entry.heroId]?.displayName ?? entry.heroId, {
            fontSize: "12px",
            color: HUD_LABEL_COLOR,
            fontFamily: HUD_FONT_FAMILY,
          })
        );
        this.kit.add(
          this.scene.add.text(left + width - 40, y, String(entry.score), { fontSize: "14px", color, fontFamily: HUD_FONT_FAMILY }).setOrigin(1, 0)
        );
      });
    }

    this.kit.button(centerX, top + height - 34, 160, "CLOSE", true, () => {
      this.kit.clear();
      this.onClose();
    });
  }

  private async load(): Promise<void> {
    this.requestId += 1;
    const requestId = this.requestId;
    const tab = TABS[this.tabIndex] ?? TABS[0];
    if (tab === undefined) return;
    try {
      const entries = await getPlatform().getLeaderboard(tab.board, tab.mode, 10, tab.mode === "standard" ? this.tier : 1);
      if (requestId === this.requestId) void this.render(entries ?? []);
    } catch {
      if (requestId === this.requestId) void this.render("error");
    }
  }

  destroy(): void {
    this.kit.clear();
  }
}
