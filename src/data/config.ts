export interface BgmTrackConfig {
  url: string
  volume: number
  label: string
}

export interface BgmConfig {
  fadeSeconds: number
  tracks: {
    lobby: BgmTrackConfig
    battle: BgmTrackConfig
    boss: BgmTrackConfig
    shop: BgmTrackConfig
  }
}

export const BGM_CONFIG: BgmConfig = {
  fadeSeconds: 0.80,
  tracks: {
    lobby: {
      // 可替换为真实音频文件，如 './assets/bgm/lobby-pad.mp3'
      url: '',
      volume: 0.62,
      label: '大厅 / 角色养成（空灵缓拍星际 Pad 和弦）'
    },
    battle: {
      // 可替换为真实音频文件，如 './assets/bgm/battle-synth.mp3'
      url: '',
      volume: 0.58,
      label: '常规异界探索（轻快合成脉冲低音 + 清透星点琶音）'
    },
    boss: {
      // 可替换为真实音频文件，如 './assets/bgm/boss-fever.mp3'
      url: '',
      volume: 0.66,
      label: '首领战 / 星能狂热爆发（高张力律动合成）'
    },
    shop: {
      // 可替换为真实音频文件，如 './assets/bgm/shop-ambient.mp3'
      url: '',
      volume: 0.55,
      label: '裂隙秘宝商铺 / 异界代价商铺（柔和悬疑暗调氛围）'
    }
  }
}

export const WORLD = {
  OUTER_PAD: 260,
  PLAY_W: 1660,
  PLAY_H: 1020,
  WORLD_W: 1660 + 260 * 2,
  WORLD_H: 1020 + 260 * 2,
  PLAY_MIN_X: 260,
  PLAY_MAX_X: 260 + 1660,
  PLAY_MIN_Y: 260,
  PLAY_MAX_Y: 260 + 1020,
  CENTER_X: (1660 + 260 * 2) * 0.5,
  CENTER_Y: (1020 + 260 * 2) * 0.5,
  CELL_SIZE: 128
} as const

export const LIMITS = {
  MAX_RELIC_SLOTS: 6,
  MAX_BOON_SLOTS: 8,
  MAX_BOON_LV: 10,
  MAX_WEAPON_LV: 8,
  MIN_WEAPON_CD: 0.25,
  MAX_WEAPON_SCALE: 3.2,
  MAX_REGEN_STACKS: 2,
  MAX_ACTIVE_ENEMIES_DESKTOP: 360,
  MAX_ACTIVE_ENEMIES_MOBILE: 220,
  MAX_PARTICLES: 120,
  MAX_SPARKS: 80,
  MAX_FLOAT_TEXTS: 45,
  MAX_RETRY_GUARD: 50,
  ULT_CIRC: 238.76,
  CRYSTAL_RUN_CAP_BASE: 120,
  CRYSTAL_RUN_CAP_PER_CHAPTER: 25,
  CRYSTAL_RUN_CAP_DEEP_BONUS: 60,
  CRYSTAL_RUN_CAP_ABSOLUTE: 400
} as const

export const STORAGE_KEYS = {
  RANK_API: 'https://halo.waxen233.top/star-rank-api',
  BEST: 'star-corridor-webgl-best-v1',
  LOCAL_SCORES: 'star-corridor-local-scores-v1',
  SAVE: 'star-corridor-webgl-save-v2',
  SAVE_VERSION: 2,
  UNLOCK: 'star-corridor-mygo-unlocked',
  MUTE: 'star-corridor-mute',
  BGM_MUTE: 'star-corridor-bgm-mute',
  SFX_MUTE: 'star-corridor-sfx-mute',
  BGM_VOL: 'star-corridor-bgm-vol',
  SFX_VOL: 'star-corridor-sfx-vol',
  NAME: 'star-corridor-player-name'
} as const
