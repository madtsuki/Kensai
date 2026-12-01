/**
 * Audio configuration - all assets and game bindings.
 * Change AUDIO_BINDINGS to swap sounds without touching game code.
 * Paths are relative to /assets/Audio/
 */

/** Full catalog of all music tracks. Reference when changing bindings. */
export const MUSIC_CATALOG = {
  adventureBegin: "Musics/1 - Adventure Begin.ogg",
  theCave: "Musics/2 - The Cave.ogg",
  revelation: "Musics/3 - Revelation.ogg",
  village: "Musics/4 - Village.ogg",
  peaceful: "Musics/5 - Peaceful.ogg",
  story: "Musics/6 - Story.ogg",
  storyShort: "Musics/6 - Story (Short).ogg",
  sadTheme: "Musics/7 - Sad Theme.ogg",
  endTheme: "Musics/8 - End Theme.ogg",
  quiet: "Musics/9 - Quiet.ogg",
  darkCastle: "Musics/10 - Dark Castle.ogg",
  clearing: "Musics/11 - Clearing.ogg",
  temple: "Musics/12 - Temple.ogg",
  mystical: "Musics/13 - Mystical.ogg",
  curse: "Musics/14 - Curse.ogg",
  creditTheme: "Musics/15 - Credit Theme.ogg",
  melancholia: "Musics/16 - Melancholia.ogg",
  fight: "Musics/17 - Fight.ogg",
  aquatic: "Musics/18 - Aquatic.ogg",
  ascension: "Musics/19 - Ascension.ogg",
  goodTime: "Musics/20 - Good Time.ogg",
  dungeon: "Musics/21 - Dungeon.ogg",
  dream: "Musics/22 - Dream.ogg",
  road: "Musics/23 - Road.ogg",
  finalArea: "Musics/24 - Final Area.ogg",
  endTheme2: "Musics/25 - End Theme 2.ogg",
  lostVillage: "Musics/26 - Lost Village.ogg",
  chill: "Musics/27 - Chill.ogg",
  tension: "Musics/28 - Tension.ogg",
  lament: "Musics/29 - Lament.ogg",
  ruins: "Musics/30 - Ruins.ogg",
  sunny: "Musics/31 - Sunny.ogg",
  manor: "Musics/32 - Manor.ogg",
  calmVillage: "Musics/33 - Calm Village.ogg",
  fight2: "Musics/34  - Fight.ogg",
  adventure: "Musics/35 - Adventure.ogg",
  village2: "Musics/36 - Village.ogg",
  darkForest: "Musics/37 - Dark Forest.ogg",
} as const;

/** Full catalog of all sound effects by category. Reference when changing bindings. */
export const SOUND_CATALOG = {
  alert: {
    alert: "Sounds/Alert/Alert.wav",
    alert2: "Sounds/Alert/Alert2.wav",
    alert3: "Sounds/Alert/Alert3.wav",
    alert4: "Sounds/Alert/Alert4.wav",
    alert5: "Sounds/Alert/Alert5.wav",
    alert6: "Sounds/Alert/Alert6.wav",
  },
  ambient: {
    rain: "Sounds/Ambient/Rain.wav",
    rain2: "Sounds/Ambient/Rain2.wav",
    rain3: "Sounds/Ambient/Rain3.wav",
    river: "Sounds/Ambient/River.wav",
    storm: "Sounds/Ambient/Storm.wav",
    waveFar: "Sounds/Ambient/WaveFar.wav",
    wave: "Sounds/Ambient/Wave.wav",
    wind2: "Sounds/Ambient/Wind2.wav",
    wind: "Sounds/Ambient/Wind.wav",
  },
  bonus: {
    bonus: "Sounds/Bonus/Bonus.wav",
    bonus2: "Sounds/Bonus/Bonus2.wav",
    bonus3: "Sounds/Bonus/Bonus3.wav",
    coin: "Sounds/Bonus/Coin.wav",
    coin2: "Sounds/Bonus/Coin2.wav",
    coin3: "Sounds/Bonus/Coin3.wav",
    gold1: "Sounds/Bonus/Gold1.wav",
    gold2: "Sounds/Bonus/Gold2.wav",
    powerUp1: "Sounds/Bonus/PowerUp1.wav",
    powerUp2: "Sounds/Bonus/PowerUp2.wav",
  },
  creature: {
    bird: "Sounds/Creature/Bird.wav",
    dog: "Sounds/Creature/Dog.wav",
    duck: "Sounds/Creature/Duck.wav",
    wings: "Sounds/Creature/Wings.wav",
    wings2: "Sounds/Creature/Wings2.wav",
  },
  elemental: {
    bubble: "Sounds/Elemental/Bubble.wav",
    bubble2: "Sounds/Elemental/Bubble2.wav",
    explosion: "Sounds/Elemental/Explosion.wav",
    explosion2: "Sounds/Elemental/Explosion2.wav",
    explosion3: "Sounds/Elemental/Explosion3.wav",
    explosion4: "Sounds/Elemental/Explosion4.wav",
    explosion5: "Sounds/Elemental/Explosion5.wav",
    explosion6: "Sounds/Elemental/Explosion6.wav",
    fire: "Sounds/Elemental/Fire.wav",
    fire2: "Sounds/Elemental/Fire2.wav",
    fire3: "Sounds/Elemental/Fire3.wav",
    fireball: "Sounds/Elemental/Fireball.wav",
    fireball2: "Sounds/Elemental/Fireball2.wav",
    grass: "Sounds/Elemental/Grass.wav",
    grass2: "Sounds/Elemental/Grass2.wav",
    water1: "Sounds/Elemental/Water1.wav",
    water2: "Sounds/Elemental/Water2.wav",
    water3: "Sounds/Elemental/Water3.wav",
    water4: "Sounds/Elemental/Water4.wav",
    water5: "Sounds/Elemental/Water5.wav",
    water6: "Sounds/Elemental/Water6.wav",
    water7: "Sounds/Elemental/Water7.wav",
    water8: "Sounds/Elemental/Water8.wav",
    water9: "Sounds/Elemental/Water9.wav",
    water10: "Sounds/Elemental/Water10.wav",
    waterDrop: "Sounds/Elemental/WaterDrop.wav",
  },
  hitImpact: {
    hit1: "Sounds/Hit & Impact/Hit1.wav",
    hit2: "Sounds/Hit & Impact/Hit2.wav",
    hit3: "Sounds/Hit & Impact/Hit3.wav",
    hit5: "Sounds/Hit & Impact/Hit5.wav",
    hit6: "Sounds/Hit & Impact/Hit6.wav",
    hit7: "Sounds/Hit & Impact/Hit7.wav",
    hit8: "Sounds/Hit & Impact/Hit8.wav",
    hit9: "Sounds/Hit & Impact/Hit9.wav",
    impact: "Sounds/Hit & Impact/Impact.wav",
    impact2: "Sounds/Hit & Impact/Impact2.wav",
    impact3: "Sounds/Hit & Impact/Impact3.wav",
    impact4: "Sounds/Hit & Impact/Impact4.wav",
    impact5: "Sounds/Hit & Impact/Impact5.wav",
  },
  jumpBounce: {
    bounce: "Sounds/Jump & Bounce/Bounce.wav",
    bounce2: "Sounds/Jump & Bounce/Bounce2.wav",
    bounce3: "Sounds/Jump & Bounce/Bounce3.wav",
    bounce4: "Sounds/Jump & Bounce/Bounce4.wav",
    bounce5: "Sounds/Jump & Bounce/Bounce5.wav",
    jump: "Sounds/Jump & Bounce/Jump.wav",
    jump2: "Sounds/Jump & Bounce/Jump2.wav",
    jump3: "Sounds/Jump & Bounce/Jump3.wav",
  },
  magicSkill: {
    fx: "Sounds/Magic & Skill/Fx.wav",
    heal: "Sounds/Magic & Skill/Heal.wav",
    heal2: "Sounds/Magic & Skill/Heal2.wav",
    heal3: "Sounds/Magic & Skill/Heal3.wav",
    magic1: "Sounds/Magic & Skill/Magic1.wav",
    magic2: "Sounds/Magic & Skill/Magic2.wav",
    magic3: "Sounds/Magic & Skill/Magic3.wav",
    magic4: "Sounds/Magic & Skill/Magic4.wav",
    magic5: "Sounds/Magic & Skill/Magic5.wav",
    spirit: "Sounds/Magic & Skill/Spirit.wav",
    strange: "Sounds/Magic & Skill/Strange.wav",
  },
  menu: {
    accept: "Sounds/Menu/Accept.wav",
    accept2: "Sounds/Menu/Accept2.wav",
    accept3: "Sounds/Menu/Accept3.wav",
    accept4: "Sounds/Menu/Accept4.wav",
    accept5: "Sounds/Menu/Accept5.wav",
    accept6: "Sounds/Menu/Accept6.wav",
    accept7: "Sounds/Menu/Accept7.wav",
    accept8: "Sounds/Menu/Accept8.wav",
    accept9: "Sounds/Menu/Accept9.wav",
    cancel: "Sounds/Menu/Cancel.wav",
    cancel2: "Sounds/Menu/Cancel2.wav",
    menu5: "Sounds/Menu/Menu5.wav",
    menu6: "Sounds/Menu/Menu6.wav",
    menu8: "Sounds/Menu/Menu8.wav",
    menu10: "Sounds/Menu/Menu10.wav",
    menu11: "Sounds/Menu/Menu11.wav",
    menu12: "Sounds/Menu/Menu12.wav",
    move1: "Sounds/Menu/Move1.wav",
    move2: "Sounds/Menu/Move2.wav",
    move3: "Sounds/Menu/Move3.wav",
    move4: "Sounds/Menu/Move4.wav",
    move5: "Sounds/Menu/Move5.wav",
    move6: "Sounds/Menu/Move6.wav",
    move7: "Sounds/Menu/Move7.wav",
    move8: "Sounds/Menu/Move8.wav",
  },
  voice: {
    voice1: "Sounds/Voice/Voice1.wav",
    voice2: "Sounds/Voice/Voice2.wav",
    voice3: "Sounds/Voice/Voice3.wav",
    voice4: "Sounds/Voice/Voice4.wav",
    voice5: "Sounds/Voice/Voice5.wav",
    voice6: "Sounds/Voice/Voice6.wav",
    voice7: "Sounds/Voice/Voice7.wav",
    voice8: "Sounds/Voice/Voice8.wav",
    voice9: "Sounds/Voice/Voice9.wav",
    voice10: "Sounds/Voice/Voice10.wav",
  },
  whooshSlash: {
    launch: "Sounds/Whoosh & Slash/Launch.wav",
    slash: "Sounds/Whoosh & Slash/Slash.wav",
    slash2: "Sounds/Whoosh & Slash/Slash2.wav",
    slash3: "Sounds/Whoosh & Slash/Slash3.wav",
    slash4: "Sounds/Whoosh & Slash/Slash4.wav",
    slash5: "Sounds/Whoosh & Slash/Slash5.wav",
    sword2: "Sounds/Whoosh & Slash/Sword2.wav",
    whoosh: "Sounds/Whoosh & Slash/Whoosh.wav",
    whoosh2: "Sounds/Whoosh & Slash/Whoosh2.wav",
  },
} as const;

/** Kensai's own UI sounds, synthesized by scripts/generate-ui-sounds.mjs. */
export const KENSAI_SOUNDS = {
  ding: "Sounds/Kensai/Ding.wav",
  softDing: "Sounds/Kensai/SoftDing.wav",
  chime: "Sounds/Kensai/Chime.wav",
} as const;

/** Full catalog of all jingles. Reference when changing bindings. */
export const JINGLE_CATALOG = {
  gameOver: "Jingles/GameOver.wav",
  gameOver2: "Jingles/GameOver2.wav",
  gameOver3: "Jingles/GameOver3.wav",
  gameOver4: "Jingles/GameOver4.wav",
  levelUp1: "Jingles/LevelUp1.wav",
  levelUp2: "Jingles/LevelUp2.wav",
  levelUp3: "Jingles/LevelUp3.wav",
  secret1: "Jingles/Secret1.wav",
  secret2: "Jingles/Secret2.wav",
  secret3: "Jingles/Secret3.wav",
  secret4: "Jingles/Secret4.wav",
  success1: "Jingles/Success1.wav",
  success2: "Jingles/Success2.wav",
  success3: "Jingles/Success3.wav",
  success4: "Jingles/Success4.wav",
} as const;

/**
 * Game bindings - which asset plays for each game event.
 * Change these to swap sounds without touching game code.
 * Use paths from MUSIC_CATALOG, SOUND_CATALOG, or JINGLE_CATALOG.
 */
export const AUDIO_BINDINGS = {
  music: {
    menu: MUSIC_CATALOG.adventureBegin,
    combat: MUSIC_CATALOG.fight,
    gameOver: MUSIC_CATALOG.sadTheme,
    dungeon: MUSIC_CATALOG.dungeon,
    cavern: MUSIC_CATALOG.theCave,
    temple: MUSIC_CATALOG.temple,
    boss: MUSIC_CATALOG.finalArea,
  },
  sfx: {
    shoot: SOUND_CATALOG.whooshSlash.whoosh,
    slash: SOUND_CATALOG.whooshSlash.slash,
    slashHeavy: SOUND_CATALOG.whooshSlash.sword2,
    dodge: SOUND_CATALOG.whooshSlash.whoosh2,
    critHit: SOUND_CATALOG.hitImpact.impact3,
    playerHurt: SOUND_CATALOG.hitImpact.impact,
    enemyShoot: SOUND_CATALOG.whooshSlash.launch,
    telegraph: SOUND_CATALOG.alert.alert2,
    coin: SOUND_CATALOG.bonus.coin,
    victory: JINGLE_CATALOG.success2,
    chestOpen: SOUND_CATALOG.bonus.bonus2,
    doorLock: SOUND_CATALOG.alert.alert,
    heal: SOUND_CATALOG.bonus.powerUp2,
    portal: JINGLE_CATALOG.secret1,
    levelUp: KENSAI_SOUNDS.ding,
    /** Spending a talent point. */
    talentRankUp: KENSAI_SOUNDS.ding,
    /** Buying an unlock (Armory, hero select). */
    unlock: SOUND_CATALOG.bonus.powerUp1,
    /** A fighting room cleared; the floor-complete screen keeps the full jingle. */
    roomClear: KENSAI_SOUNDS.softDing,
    draftOpen: KENSAI_SOUNDS.chime,
    hit: SOUND_CATALOG.hitImpact.hit1,
    enemyDeath: SOUND_CATALOG.elemental.explosion,
    roundComplete: JINGLE_CATALOG.success1,
    gameOver: JINGLE_CATALOG.gameOver,
    menuAccept: SOUND_CATALOG.menu.accept3,
    menuCancel: SOUND_CATALOG.menu.cancel,
    medal: SOUND_CATALOG.bonus.bonus,
    medalRare: SOUND_CATALOG.bonus.bonus3,
    medalLegendary: JINGLE_CATALOG.success3,
  },
} as const;

/** Runtime asset map - derived from bindings for AudioManager. */
export const AUDIO_ASSETS = AUDIO_BINDINGS;

export type MusicKey = keyof typeof AUDIO_BINDINGS.music;
export type SfxKey = keyof typeof AUDIO_BINDINGS.sfx;

/**
 * Mix levels (#14 "audio is too loud"). The volume sliders scale these: 100% on
 * a slider means the mixed level below, not full-scale. Raw pack files are
 * mastered loud, so music sits well under effects and the harshest effects are trimmed.
 */
export const AUDIO_MIX = {
  musicGain: 0.4,
  sfxGain: 0.55,
  sfxTrim: {
    hit: 0.7,
    critHit: 0.7,
    enemyDeath: 0.45,
    playerHurt: 0.8,
    coin: 0.45,
    enemyShoot: 0.5,
    doorLock: 0.6,
    telegraph: 0.5,
    shoot: 0.8,
    slash: 0.85,
    victory: 0.8,
    gameOver: 0.8,
    medal: 0.6,
    medalRare: 0.7,
    medalLegendary: 0.75,
    levelUp: 0.6,
    talentRankUp: 0.45,
    roomClear: 0.5,
    draftOpen: 0.55,
  } satisfies Partial<Record<SfxKey, number>>,
  /** The same effect never plays twice within this many milliseconds. */
  sfxMinIntervalMs: 60,
  /** At most this many effects play at once; extras are dropped. */
  maxConcurrentSfx: 8,
} as const;

/** Final playback volume for a slider value (0..1). */
export function musicVolume(sliderValue: number): number {
  return clamp01(sliderValue) * AUDIO_MIX.musicGain;
}

export function sfxVolume(sliderValue: number, key: SfxKey): number {
  const trims: Partial<Record<SfxKey, number>> = AUDIO_MIX.sfxTrim;
  return clamp01(sliderValue) * AUDIO_MIX.sfxGain * (trims[key] ?? 1);
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function getAudioPath(relativePath: string): string {
  return `/assets/Audio/${encodeURI(relativePath)}`;
}

/** Each floor theme's track (DungeonScene). */
export const FLOOR_MUSIC: Readonly<Record<"dungeon" | "cavern" | "temple", MusicKey>> = {
  dungeon: "dungeon",
  cavern: "cavern",
  temple: "temple",
};
