import { W } from "./gameplay";

/** HUD bar - unified top bar */
export const HUD_BAR_HEIGHT = 56;
export const HUD_BAR_Y = 0;
export const HUD_BAR_COLOR = 0x0a0a12;
export const HUD_BAR_ALPHA = 0.95;
export const HUD_BAR_BORDER = 1;
export const HUD_BAR_BORDER_COLOR = 0x1a1a2e;

/** Padding from edges */
export const HUD_PADDING = 24;
export const HUD_ROW_PADDING = 8;

/** Typography */
export const HUD_VALUE_FONT_SIZE = "24px";
export const HUD_LABEL_FONT_SIZE = "10px";
export const HUD_VALUE_COLOR = "#e8e8ff";
export const HUD_LABEL_COLOR = "#6b6b8a";
export const HUD_ACCENT_COLOR = "#00d4aa";
export const HUD_HEALTH_COLOR = "#ff4466";
export const HUD_FONT_FAMILY = "monospace";

/** Legacy - kept for GameOverScene */
export const HUD_SCORE_COLOR = HUD_ACCENT_COLOR;
export const HUD_SCORE_X = W / 2;
export const HUD_SCORE_Y = 30;
export const HUD_LABEL_Y = 8;
export const HUD_HEALTH_X = 80;
export const HUD_HEALTH_Y = 30;
export const HUD_ROUND_X = 1100;
export const HUD_KILLS_X = 1100;
export const HUD_TIMER_X = 1100;
export const HUD_ROUND_Y = 30;
export const HUD_KILLS_Y = 55;
export const HUD_TIMER_Y = 80;
export const HUD_SCORE_FONT_SIZE = "32px";

/** Floating damage numbers (world space). */
export const DAMAGE_NUMBER_STYLE = {
  fontFamily: HUD_FONT_FAMILY,
  fontSize: "12px",
  color: "#ffffff",
  critColor: "#ffd23f",
  playerColor: "#ff4466",
  stroke: "#000000",
} as const;

/** Tint used while an enemy telegraphs an attack. */
export const TELEGRAPH_TINT = 0xff8a3d;

/** Minimap (UIScene, top-right under the HUD bar). */
export const MINIMAP_STYLE = {
  top: 64,
  cellWidth: 24,
  cellHeight: 15,
  gap: 4,
  padding: 8,
  panelColor: 0x0b0716,
  panelAlpha: 0.85,
  visitedColor: 0x3a3a5a,
  currentColor: 0x00d4aa,
  outlineColor: 0x6b6b8a,
  bossColor: 0xff4466,
  treasureColor: 0xffd23f,
  shopColor: 0x4aa3ff,
  eliteColor: 0xff8a3d,
  dangerColor: 0xff4466,
} as const;

/** Camera framing for dungeon rooms. */
export const DUNGEON_CAMERA = {
  zoom: 1.6,
  /** Screen pixels reserved for the HUD bar above the play area. */
  topInset: 52,
} as const;

/** Augment draft overlay. */
export const DRAFT_OVERLAY_STYLE = {
  /** Choices ignore input this long after the overlay opens (attack clicks in flight). */
  inputGraceMs: 650,
  /** Choices fade from dimmed to full over the end of the grace period. */
  armFadeMs: 200,
  unarmedAlpha: 0.45,
} as const;

/** Dev-only debug overlay (F9). */
export const DEBUG_OVERLAY_STYLE = {
  toggleKey: "F9",
  x: 1272,
  y: 64,
  width: 300,
  background: 0x05050a,
  backgroundAlpha: 0.85,
  fontSize: "12px",
  lineHeight: 18,
  textColor: "#e8e8ff",
  buttonColor: "#00d4aa",
  buttonActiveColor: "#ffcc44",
  depth: 10_000,
} as const;

/** On-screen touch controls (phones and tablets). Sizes in CSS pixels. */
export const TOUCH_CONTROLS_STYLE = {
  buttonRadiusCss: 34,
  joystickRadiusCss: 56,
  /** Left fraction of the screen where a thumb starts the joystick. */
  joystickZoneWidth: 0.45,
  /** Keep the joystick zone clear of the HUD bar. */
  topReservedCss: 48,
  fill: 0x0a0a12,
  fillAlpha: 0.35,
  stroke: 0xe8e8ff,
  labelColor: "#e8e8ff",
  depth: 150,
} as const;

/** Loot: rarity text colors (match RARITY_COLORS) and the banked-loot toast under the medal toasts. */
export const LOOT_STYLE = {
  rarityTextColors: { common: "#b8b8d0", rare: "#4aa3ff", epic: "#b35cff", legendary: "#ffd23f" },
  toast: {
    top: 172,
    spacing: 34,
    maxVisible: 4,
    paddingX: 12,
    height: 28,
    iconSize: 18,
    fontSize: "13px",
    background: 0x0a0a12,
    backgroundAlpha: 0.9,
    inMs: 160,
    holdMs: 2600,
    outMs: 400,
    /** Gap between toasts of one floor appearing. */
    staggerMs: 250,
    depth: 181,
  },
} as const;

/** Medal popups (UIScene, top-center under the HUD bar). */
export const MEDAL_TOAST_STYLE = {
  /** Left edge of the medal stack. */
  left: 24,
  /** Newest medal's centre sits this far above the bottom (clear of the touch joystick). */
  bottom: 200,
  /** Vertical step between stacked toasts (newer below, older pushed up). */
  spacing: 54,
  /** Most toasts on screen at once; a new one pushes out the oldest. */
  maxVisible: 4,
  /** Square frame behind the medal art, and the art's scale (24px icons). */
  iconFrame: 44,
  iconScale: 1.5,
  /** Space between the frame and the name, and how far the name slides in. */
  labelGap: 10,
  labelSlide: 24,
  fontFamily: HUD_FONT_FAMILY,
  fontSize: "16px",
  background: 0x0a0a12,
  backgroundAlpha: 0.85,
  textColor: "#e8e8ff",
  rarityColors: { common: 0x00d4aa, rare: 0x4aa3ff, legendary: 0xffd23f },
  rarityTextColors: { common: "#00d4aa", rare: "#4aa3ff", legendary: "#ffd23f" },
  /** Pop-in, hold and fade-out durations. */
  inMs: 180,
  holdMs: 2200,
  outMs: 350,
  /** Above the draft overlay (230), so medals earned by the last kill still show. */
  depth: 240,
} as const;

/** Menu screens (Armory, Records, Settings): full-screen scenes off the main menu. */
export const MENU_SCREEN_STYLE = {
  background: "#0a0a0f",
  titleY: 56,
  subtitleY: 92,
  tabsY: 136,
  tabSpacing: 200,
  contentTop: 176,
  rowHeight: 52,
  rowWidth: 1040,
  rowFill: 0x13131f,
  rowStroke: 0x2a2a3e,
  messageY: 708,
  backY: 756,
  pagerY: 668,
  soulsColor: "#b35cff",
  warningColor: "#ffd23f",
  errorColor: "#ff4466",
  backColor: "#ffaa00",
} as const;

/** Main menu (MenuScene): neon grid floor, embers, title, menu list and hero showcase. */
export const MAIN_MENU_STYLE = {
  backdrop: {
    backgroundTop: 0x07060f,
    backgroundBottom: 0x1a0b2e,
    /** Perspective grid floor below the horizon. */
    grid: {
      horizonY: 470,
      vanishX: 0.62,
      color: 0xff2e88,
      alpha: 0.35,
      lineCount: 14,
      columnCount: 26,
      rowSeconds: 2.4,
      glowColor: 0xb35cff,
    },
    embers: {
      count: 46,
      colors: [0xff8a3d, 0xffd23f, 0xff2e88, 0xb35cff],
      minSpeed: 14,
      maxSpeed: 46,
    },
    shadeLeft: true,
  },
  title: {
    x: 112,
    y: 150,
    text: "KENSAI",
    fontSize: "104px",
    color: "#e8fff9",
    stroke: "#00d4aa",
    glowColor: "#00d4aa",
    kicker: "剣聖  ·  THE SWORD SAINT",
    kickerColor: "#ff2e88",
    kickerY: 82,
    slashColor: 0xff2e88,
  },
  list: {
    x: 112,
    top: 300,
    rowHeight: 50,
    width: 380,
    fontSize: "24px",
    selectedFontSize: "26px",
    idleColor: "#a4a4c4",
    fill: 0xffffff,
    fillAlpha: 0.06,
    /** Text shifts right by this much when its row is selected. */
    selectedOffset: 26,
  },
  showcase: {
    x: 900,
    y: 470,
    heroScale: 6,
    sideScale: 4.2,
    sideSpacing: 120,
    haloRadius: 170,
    haloColor: 0x00d4aa,
  },
  souls: {
    x: 1180,
    y: 48,
    color: "#d9a8ff",
    fill: 0x1a0b2e,
    stroke: 0xb35cff,
  },
  hintY: 752,
  hintColor: "#b8b8d0",
  keysColor: "#5a5a78",
} as const;

/** In-run HUD bar, minimap frame and boss bar: the main menu's neon look (MAIN_MENU_STYLE). */
export const HUD_STYLE = {
  barHeight: 52,
  padding: 20,
  backgroundTop: 0x07060f,
  backgroundBottom: 0x170a28,
  backgroundAlpha: 0.94,
  /** Neon edge under the bar: a bright line over a soft glow. */
  edgeColor: 0xff2e88,
  edgeGlowColor: 0xb35cff,
  labelColor: "#ff2e88",
  labelFontSize: "9px",
  valueFontSize: "18px",
  portrait: { size: 40, frameColor: 0x00d4aa },
  health: {
    pipWidth: 13,
    pipHeight: 10,
    pipGap: 4,
    /** Pixels the top of each pip leans right, for a blade-like slant. */
    slant: 3,
    fullColor: 0xff4466,
    emptyColor: 0x2a1a2f,
    emptyStroke: 0x5a2a48,
  },
  xp: { width: 150, height: 4, trackColor: 0x24183a, fillColor: 0x00d4aa },
  floor: { width: 132, height: 30, color: "#00d4aa", fill: 0x00d4aa },
  stats: {
    slotWidth: 104,
    dividerColor: 0x3a2350,
    goldColor: "#ffd23f",
    scoreColor: "#00d4aa",
    killsColor: "#ff2e88",
    timeColor: "#e8e8ff",
  },
  shieldColor: "#8ad4ff",
  minimap: { frameColor: 0xff2e88, frameAlpha: 0.55, cornerColor: 0x00d4aa },
  boss: {
    width: 520,
    height: 12,
    fullColor: 0xff2e88,
    trackColor: 0x2a1a2f,
    frameColor: 0xff2e88,
    nameColor: "#ff2e88",
  },
} as const;

/** Game over / victory screen (GameOverScene): the main menu's backdrop in red or gold. */
export const GAME_OVER_STYLE = {
  defeat: {
    title: "GAME OVER",
    kicker: "刃折れ  ·  THE BLADE FALLS",
    color: "#ff4466",
    stroke: "#ff2e88",
    titleFill: "#ffe8ee",
    backdrop: {
      backgroundTop: 0x0a0408,
      backgroundBottom: 0x2a0a18,
      grid: { horizonY: 520, vanishX: 0.5, color: 0xff4466, alpha: 0.3, lineCount: 12, columnCount: 26, rowSeconds: 3.6, glowColor: 0xff2e88 },
      embers: { count: 36, colors: [0xff4466, 0xff8a3d, 0xff2e88], minSpeed: 10, maxSpeed: 32 },
      shadeLeft: false,
    },
  },
  victory: {
    title: "VICTORY",
    kicker: "剣聖  ·  THE DUNGEON IS CLEARED",
    color: "#ffd23f",
    stroke: "#ff8a3d",
    titleFill: "#fff8e0",
    backdrop: {
      backgroundTop: 0x0a0806,
      backgroundBottom: 0x2a1a08,
      grid: { horizonY: 520, vanishX: 0.5, color: 0xffd23f, alpha: 0.3, lineCount: 12, columnCount: 26, rowSeconds: 2.4, glowColor: 0xb35cff },
      embers: { count: 52, colors: [0xffd23f, 0xff8a3d, 0x00d4aa, 0xb35cff], minSpeed: 18, maxSpeed: 52 },
      shadeLeft: false,
    },
  },
  /** A death on an endless floor after beating the campaign: the victory theme with the floor reached. */
  endless: {
    title: "FLOOR",
    kicker: "剣聖  ·  FALLEN IN THE DEPTHS",
  },
  kickerY: 70,
  titleY: 130,
  titleFontSize: "88px",
  subtitleY: 196,
  subtitleColor: "#b8b8d0",
  cards: {
    y: 290,
    width: 210,
    height: 104,
    gap: 22,
    fill: 0x0b0716,
    fillAlpha: 0.82,
    frameAlpha: 0.45,
    labelColor: "#ff2e88",
    scoreColor: "#00d4aa",
    floorsColor: "#e8e8ff",
    rankColor: "#ffaa00",
    soulsColor: "#d9a8ff",
    emptyColor: "#5a5a78",
  },
  medalsY: 380,
  medalsColor: "#00d4aa",
  lootTop: 420,
  lootLineHeight: 22,
  buttons: {
    y: 724,
    width: 260,
    height: 54,
    gap: 28,
    idleColor: "#a4a4c4",
    retryColor: "#39ff14",
    menuColor: "#ffaa00",
  },
} as const;
