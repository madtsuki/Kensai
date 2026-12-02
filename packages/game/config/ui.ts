/**
 * Kensai's one visual style: neon on near-black. Every screen (menus, HUD,
 * overlays, game over) takes its colors from here; see `.agent/rules/ui-style.md`.
 */
export const NEON = {
  /** Accents, as Phaser numbers (fills, strokes, glows). */
  pink: 0xff2e88,
  teal: 0x00d4aa,
  purple: 0xb35cff,
  gold: 0xffd23f,
  orange: 0xff8a3d,
  amber: 0xffaa00,
  red: 0xff4466,
  green: 0x39ff14,
  blue: 0x4aa3ff,
  /** Surfaces: scene background, panel gradient, dividers and idle strokes. */
  ink: 0x07060f,
  /** Scene background (camera color), the ink as CSS. */
  background: "#07060f",
  panelTop: 0x0b0716,
  panelBottom: 0x170a28,
  panelAlpha: 0.9,
  divider: 0x3a2350,
  /** Screen dim behind a modal card. */
  dim: 0x07060f,
  dimAlpha: 0.8,
  /** Text colors (CSS strings). */
  text: {
    bright: "#e8e8ff",
    body: "#c8c8e0",
    idle: "#b8b8d8",
    muted: "#a89ec8",
    faint: "#7c7ca0",
    label: "#ff2e88",
    teal: "#00d4aa",
    pink: "#ff2e88",
    purple: "#d9a8ff",
    violet: "#b35cff",
    gold: "#ffd23f",
    amber: "#ffaa00",
    red: "#ff4466",
    green: "#39ff14",
    blue: "#4aa3ff",
  },
  /** Corner ticks on framed panels and selected buttons. */
  cornerTick: 9,
} as const;

/** Typography shared by every screen. */
export const HUD_VALUE_COLOR = NEON.text.bright;
export const HUD_LABEL_COLOR = NEON.text.muted;
export const HUD_ACCENT_COLOR = NEON.text.teal;
export const HUD_SCORE_COLOR = HUD_ACCENT_COLOR;
export const HUD_FONT_FAMILY = "monospace";

/**
 * Text drawn in the dungeon (prompts, prices, banners): a dark outline keeps it
 * readable on any floor tile. The prompt names the bound key ("[F] Descend").
 */
export const WORLD_TEXT_STYLE = {
  fontFamily: HUD_FONT_FAMILY,
  stroke: "#000000",
  strokeThickness: 3,
  prompt: { fontSize: "11px", color: NEON.text.bright, keyColor: NEON.text.gold, offsetY: 28, depth: 30 },
  price: { fontSize: "11px", affordable: NEON.text.gold, tooExpensive: NEON.text.red, soldOut: NEON.text.idle },
  /** How close the player must be to use something with the interact key (world px). */
  interactRange: 40,
} as const;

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

/**
 * Text on the phone layout (ui/phoneText.ts): small sizes grow to minPx, mid
 * sizes by factor up to capPx, sizes above capPx stay as they are.
 */
export const PHONE_TEXT = {
  minPx: 14,
  factor: 1.45,
  capPx: 28,
  /** Cards and cells that hold text grow by this much (ui/phoneText.ts uiSize). */
  boxScale: 1.3,
} as const;

/** Fullscreen toggle in the top-right corner of the menus and game over screen (ui/fullscreen.ts). */
export const FULLSCREEN_BUTTON_STYLE = {
  size: 36,
  /** Distance of the button's centre from the top and right edges. */
  margin: 30,
  depth: 400,
} as const;

/** On-screen touch controls (phones and tablets). Sizes in CSS pixels. */
export const TOUCH_CONTROLS_STYLE = {
  buttonRadiusCss: 34,
  joystickRadiusCss: 56,
  /** Left fraction of the screen where a thumb starts the joystick. */
  joystickZoneWidth: 0.45,
  /** Keep the joystick zone clear of the HUD bar. */
  topReservedCss: 48,
  fill: NEON.panelTop,
  fillAlpha: 0.35,
  stroke: 0xe8e8ff,
  labelColor: "#e8e8ff",
  depth: 150,
} as const;

/** Loot: rarity text colors (match RARITY_COLORS) and the banked-loot toast under the medal toasts. */
export const LOOT_STYLE = {
  rarityTextColors: { common: "#b8b8d0", rare: "#4aa3ff", epic: "#b35cff", legendary: "#ffd23f", mythic: "#ff2e88" },
  /** The same colors as Phaser numbers (world glow, tooltip frame). */
  rarityColors: { common: 0xb8b8d0, rare: NEON.blue, epic: NEON.purple, legendary: NEON.gold, mythic: NEON.pink },
  /** Items lying in the dungeon (entities/WorldItem.ts). */
  world: {
    depth: 7,
    /** Icon size in world pixels. */
    iconSize: 14,
    /** Halo under the item: radius, and its alpha pulsing between the two values. */
    haloRadius: { common: 9, rare: 11, epic: 13, legendary: 15, mythic: 18 },
    haloAlpha: { min: 0.25, max: 0.6 },
    pulseMs: 900,
    /** Glow FX strength around the icon (WebGL only). */
    glowStrength: { common: 2, rare: 3, epic: 4, legendary: 6, mythic: 8 },
    /** Epic and legendary items send a column of light up from the floor. */
    beamHeight: { common: 0, rare: 0, epic: 26, legendary: 40, mythic: 64 },
    beamWidth: 4,
    beamAlpha: 0.35,
    bobPixels: 2,
    bobMs: 1100,
    /** How far it hops out of the enemy, and for how long. */
    popDistance: 14,
    popMs: 320,
    /** Can't be picked up for this long after it falls, so it is seen landing. */
    armMs: 200,
    /** Walk this close to pick it up. */
    pickupDistance: 22,
    /** The tooltip shows when the mouse is this close (world px), or the player is (touch screens have no hover). */
    hoverRadius: 12,
    nearRadius: 36,
  },
  /** Stat card next to a hovered item (UIScene, screen space). */
  tooltip: {
    depth: 182,
    width: 220,
    paddingX: 12,
    paddingY: 10,
    lineGap: 4,
    /** Gap between the item and the card. */
    offsetY: 18,
    titleSize: "14px",
    lineSize: "12px",
    hintSize: "11px",
  },
  toast: {
    top: 172,
    spacing: 34,
    maxVisible: 4,
    paddingX: 12,
    height: 28,
    iconSize: 18,
    fontSize: "13px",
    background: NEON.panelTop,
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
  background: NEON.panelTop,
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

/**
 * Menu screens (hero select, Armory, Records, Settings): full-screen scenes off
 * the main menu. Same neon backdrop as the main menu, calmer so lists stay readable.
 */
export const MENU_SCREEN_STYLE = {
  background: NEON.background,
  backdrop: {
    backgroundTop: NEON.ink,
    backgroundBottom: 0x14092a,
    grid: { horizonY: 640, vanishX: 0.5, color: NEON.pink, alpha: 0.16, lineCount: 8, columnCount: 26, rowSeconds: 5, glowColor: NEON.purple },
    embers: { count: 18, colors: [NEON.orange, NEON.pink, NEON.purple], minSpeed: 8, maxSpeed: 22 },
    shadeLeft: false,
  },
  kickerY: 26,
  titleY: 58,
  titleFontSize: "38px",
  titleColor: "#e8fff9",
  titleStroke: "#00d4aa",
  slashY: 84,
  subtitleY: 104,
  tabsY: 140,
  tabSpacing: 200,
  contentTop: 176,
  rowHeight: 52,
  /** One option of an open dropdown list (MenuScreenKit.dropdown). */
  dropdownRowHeight: 28,
  rowWidth: 1040,
  rowFill: NEON.panelTop,
  rowStroke: NEON.divider,
  messageY: 708,
  backY: 756,
  pagerY: 668,
  soulsColor: NEON.text.purple,
  warningColor: NEON.text.gold,
  errorColor: NEON.text.red,
  backColor: NEON.text.amber,
} as const;

/**
 * Armory inventory tab: the paper doll (equipped slots around the hero) on the
 * left, the bag grid with filters on the right, item details under the grid.
 */
export const ARMORY_STYLE = {
  /** Header line: "Equipped" heading and the item count. */
  headerY: 190,
  doll: { left: 120, width: 400, top: 214, height: 440 },
  /** Slot boxes: left column helmet, chest, gloves; right column weapon, boots, relic. */
  slotSize: 68,
  slotColumnOffset: 128,
  slotRowsTop: 268,
  slotRowSpacing: 88,
  slotIconSize: 44,
  portraitScale: 3,
  /** "<" and ">" either side of the doll's heading: switch hero (each hero keeps its own gear). */
  heroSwitch: { offset: 170, width: 44 },
  /** Dot in a bag cell's corner: another hero wears this item. */
  wornElsewhere: { inset: 9, color: NEON.text.gold },
  totalsTop: 500,
  totalsWrap: 360,
  filtersY: 236,
  /** Filter and sort dropdowns, at the bag's left and right edges. */
  dropdownWidth: 250,
  grid: { left: 560, top: 266, columns: 9, rows: 4, cell: 56, gap: 8 },
  cellIconSize: 36,
  detail: { centerY: 588, height: 116 },
  /** Pixels the pointer must move before a press becomes a drag. */
  dragThreshold: 6,
  /** Two clicks on the same item within this many ms equip or unequip it. */
  doubleClickMs: 320,
  dragDepth: 1000,
  validSlotColor: NEON.teal,
  emptySlotAlpha: 0.35,
  /** Card beside a hovered item: its stats and what it changes against the equipped one. */
  compare: { width: 270, padding: 12, lineGap: 3, offset: 10, depth: 50, divider: NEON.divider, betterColor: NEON.text.green, worseColor: NEON.text.red },
} as const;

/** Modal cards (OverlayKit): pause, draft, talents, controls, leaderboard, revive. */
export const OVERLAY_STYLE = {
  buttonHeight: 38,
  /** Edge under a card's top: a bright line over a soft glow, as under the HUD bar. */
  edgeGlowAlpha: 0.22,
  frameAlpha: 0.5,
  buttonFillAlpha: 0.1,
  buttonHoverAlpha: 0.24,
} as const;

/**
 * Talent tree (TalentTreeOverlay): icon slots on a grid, arrows from each
 * prerequisite, a rank badge per slot and a detail panel for the hovered talent.
 */
export const TALENT_TREE_STYLE = {
  slotSize: 50,
  columnGap: 34,
  rowGap: 22,
  /** Gap between the two halves of a choice node. */
  choiceGap: 8,
  iconScale: 2,
  detailWidth: 280,
  /** Space left of the grid for the tier numerals and gates. */
  tierGutter: 40,
  treePadding: 18,
  /** Gap between the two path panels. */
  pathGap: 14,
  /** Height of a path panel's header (name, spec tag, points). */
  pathHeader: 34,
  /** The spec's path; the other path, dimmed past its open tiers. */
  specColor: NEON.pink,
  offPathAlpha: 0.55,
  /** Capstone ability slots. */
  abilityColor: NEON.gold,
  /** Slot frames: lit (learned or learnable), maxed and locked. */
  litColor: NEON.teal,
  maxedColor: NEON.gold,
  lockedColor: NEON.divider,
  slotFill: NEON.ink,
  lockedIconAlpha: 0.28,
  lockedIconTint: 0x8080a8,
  idleIconAlpha: 0.7,
  /** Arrows: lit once the prerequisite has a rank. */
  arrowLitColor: NEON.teal,
  arrowIdleColor: 0x4a3a66,
  arrowWidth: 3,
  badgeWidth: 30,
  badgeHeight: 15,
  tierNumerals: ["I", "II", "III", "IV", "V"],
} as const;

/** The capstone ability slot at the bottom of the run screen (keyboard, mouse and gamepad; touch has its own button). */
export const ABILITY_SLOT_STYLE = {
  size: 52,
  /** Distance from the bottom edge to the slot's centre. */
  bottom: 76,
  frameColor: NEON.gold,
  fill: NEON.ink,
  /** Dark sweep over the icon while the ability recharges. */
  coolingColor: NEON.ink,
  coolingAlpha: 0.72,
  keyColor: NEON.text.gold,
  nameColor: NEON.text.body,
  depth: 100,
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
    idleColor: "#b8b8d8",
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
    /** Heroes sort by y inside [depth, depth + 1), below every modal (OverlayKit cards sit at 200+). */
    depth: 2,
  },
  souls: {
    x: 1180,
    y: 48,
    color: "#d9a8ff",
    fill: 0x1a0b2e,
    stroke: 0xb35cff,
  },
  hintY: 752,
  hintColor: "#c8c8e0",
  keysColor: "#9a9abe",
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
  labelFontSize: "10px",
  valueFontSize: "18px",
  portrait: { size: 40, frameColor: 0x00d4aa },
  health: {
    pipWidth: 13,
    pipHeight: 10,
    pipGap: 4,
    /** Pixels the top of each pip leans right, for a blade-like slant. */
    slant: 3,
    fullColor: 0xff4466,
    /** Stroke on a pip that just changed. */
    flashStroke: 0xffb3c2,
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
  subtitleColor: "#c8c8e0",
  /** Tint on the fallen hero under the buttons. */
  fallenTint: 0x9a8090,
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
    idleColor: "#b8b8d8",
    retryColor: "#39ff14",
    menuColor: "#ffaa00",
  },
} as const;
