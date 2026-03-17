/** Audio asset keys and paths. Paths are relative to /assets/Audio/ */
export const AUDIO_ASSETS = {
  music: {
    menu: "Musics/1 - Adventure Begin.ogg",
    combat: "Musics/17 - Fight.ogg",
    gameOver: "Musics/7 - Sad Theme.ogg",
  },
  sfx: {
    shoot: "Sounds/Whoosh & Slash/Whoosh.wav",
    hit: "Sounds/Hit & Impact/Hit1.wav",
    enemyDeath: "Sounds/Elemental/Explosion.wav",
    roundComplete: "Jingles/LevelUp1.wav",
    gameOver: "Jingles/GameOver.wav",
    menuAccept: "Sounds/Menu/Accept.wav",
    menuCancel: "Sounds/Menu/Cancel.wav",
  },
} as const;

export type MusicKey = keyof typeof AUDIO_ASSETS.music;
export type SfxKey = keyof typeof AUDIO_ASSETS.sfx;

export function getAudioPath(relativePath: string): string {
  return `/assets/Audio/${encodeURI(relativePath)}`;
}
