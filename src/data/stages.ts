import { WORLD } from './config'
import { STAGES_REGISTRY, getStageMeta, type ChapterId } from './stagesRegistry'

export type EnemyType =
  | 'slime'
  | 'goblin'
  | 'bat'
  | 'mini'
  | 'knight'
  | 'stalker'
  | 'bomber'
  | 'splitter'
  | 'golem'
  | 'skeleton'
  | 'wisp'
  | 'mage'
  | 'turret'
  | 'abyss_jellyfish'
  | 'rift_prism_eye'
  | 'clockwork_sentinel'
  | 'eclipse_wraith'
  | 'frost_wolf'
  | 'arcane_grimoire'
  | 'mirror_harlequin'
  | 'glitch_cube'
  | 'midboss'
  | 'boss'
  | 'pale_eclipse'
  | 'void_seraph'

export type SceneId = ChapterId

export interface SceneDef {
  id: SceneId
  act: string
  name: string
  subtitle: string
  accentHex: string
  edgeColor: number
}

export const SCENES: SceneDef[] = STAGES_REGISTRY.map((st) => ({
  id: st.id,
  act: `第 ${st.index} 章`,
  name: st.name,
  subtitle: st.subtitle,
  accentHex: st.accentColor,
  edgeColor: st.accentNum
}))

export function getSceneById(id: ChapterId): SceneDef {
  return SCENES.find((s) => s.id === id) || SCENES[0]
}

export interface PillarRect {
  x: number
  y: number
  w: number
  h: number
}

export const RANGED_ENEMY_TYPES = new Set<EnemyType>([
  'skeleton',
  'wisp',
  'mage',
  'turret',
  'rift_prism_eye',
  'eclipse_wraith',
  'arcane_grimoire',
  'mirror_harlequin'
])

export function isRangedEnemy(type: EnemyType): boolean {
  return RANGED_ENEMY_TYPES.has(type)
}

export interface StageTemplate {
  name: string
  duration?: number
  bossType?: 'midboss' | 'boss' | 'pale_eclipse' | 'void_seraph'
  secondBossType?: 'pale_eclipse'
  isEliteWave?: boolean
  vanguardDuration?: number
  spawnInterval: number
  batchMax: number
  maxAlive: number
  initBatch: number
  pool: EnemyType[]
  basicPool: EnemyType[]
  advancedPool: EnemyType[]
  rangedPool: EnemyType[]
  maxRangedAlive: number
  pillars: PillarRect[]
  hazards: number
}

const CX = WORLD.CENTER_X
const CY = WORLD.CENTER_Y

const PILLAR_LAYOUTS: PillarRect[][] = [
  [
    { x: CX - 430, y: CY - 220, w: 56, h: 56 },
    { x: CX + 374, y: CY - 220, w: 56, h: 56 },
    { x: CX - 430, y: CY + 164, w: 56, h: 56 },
    { x: CX + 374, y: CY + 164, w: 56, h: 56 }
  ],
  [
    { x: CX - 460, y: CY - 28, w: 58, h: 58 },
    { x: CX + 402, y: CY - 28, w: 58, h: 58 },
    { x: CX - 29, y: CY - 290, w: 58, h: 58 },
    { x: CX - 29, y: CY + 232, w: 58, h: 58 }
  ],
  [
    { x: CX - 350, y: CY - 230, w: 54, h: 54 },
    { x: CX + 296, y: CY - 230, w: 54, h: 54 },
    { x: CX - 350, y: CY + 176, w: 54, h: 54 },
    { x: CX + 296, y: CY + 176, w: 54, h: 54 }
  ]
]

/**
 * 10 异次元独立章节 × 15 关节奏生成器：
 * - 第 5 关：前哨精英潮
 * - 第 10 关：中场首领 (midboss)
 * - 第 15 关：关底首领 (boss)
 * - 第 16+ 关：无尽裂隙（每 5 关中/终首领轮换）
 */
export function buildChapterStageTemplate(chapterId: ChapterId, stageNum: number): StageTemplate {
  const ch = getStageMeta(chapterId)
  const layout = PILLAR_LAYOUTS[(stageNum + ch.index) % PILLAR_LAYOUTS.length]

  // 章节专属生态池 + 15 关渐进登场：
  // - 第 1~9 幕常规关卡严格只刷本章 enemyPool，仅第 10 幕与第 16 关+ 无尽裂隙开启跨章节混编
  // - S1~3：仅 basic 池（近乎纯近战暖场）
  // - S4~5：解锁 advanced 池混编（S5 精英潮）
  // - S6~10：解锁 ranged 池（总权重 <=5% 且同屏上限 3~4 只，S10 中首领）
  // - S11~15：全池出阵 + 精英率提升（S15 关底首领）
  const isCrossChapterMix = ch.index === 10 || stageNum >= 16
  const crossBasic: EnemyType[] = ['slime', 'goblin', 'bat', 'abyss_jellyfish', 'frost_wolf', 'glitch_cube', 'stalker']
  const crossAdvanced: EnemyType[] = ['knight', 'clockwork_sentinel', 'splitter', 'bomber', 'golem']
  const crossRanged: EnemyType[] = ['rift_prism_eye', 'eclipse_wraith', 'arcane_grimoire', 'mirror_harlequin', 'turret', 'wisp']

  const basicPool: EnemyType[] = isCrossChapterMix ? [...crossBasic] : [...ch.enemyPool.basic]
  const advancedPool: EnemyType[] = stageNum >= 4 ? (isCrossChapterMix ? [...crossAdvanced] : [...ch.enemyPool.advanced]) : []
  const rangedPool: EnemyType[] = stageNum >= 6 ? (isCrossChapterMix ? [...crossRanged] : [...ch.enemyPool.ranged]) : []
  const pool: EnemyType[] = [...basicPool, ...advancedPool]

  // 单关时长 80s (S1~4) / 90s (S5~9) / 100s (S10~14 & 进阶/无尽)；同屏尸潮规模随关卡推向 220~360
  const maxRangedAlive = stageNum < 6 ? 0 : stageNum <= 8 ? 3 : stageNum <= 14 ? 4 : 6
  const baseInterval =
    stageNum <= 4
      ? Math.max(0.65, 0.84 - (stageNum - 1) * 0.06)
      : stageNum <= 15
        ? Math.max(0.36, 0.56 - (stageNum - 5) * 0.02)
        : Math.max(0.24, 0.34 - (stageNum - 16) * 0.015)
  const baseMaxAlive =
    stageNum <= 4
      ? 64 + (stageNum - 1) * 14
      : stageNum <= 15
        ? Math.min(240, 120 + (stageNum - 5) * 12)
        : stageNum <= 20
          ? Math.min(340, 260 + (stageNum - 16) * 20)
          : 360
  const baseBatch =
    stageNum <= 4
      ? 6 + Math.floor((stageNum - 1) / 2)
      : stageNum <= 15
        ? Math.min(14, 9 + Math.floor((stageNum - 5) * 0.5))
        : Math.min(18, 14 + Math.floor((stageNum - 16) * 0.7))
  const hazards = stageNum >= 12 ? 2 : stageNum >= 6 ? 1 : 0

  if (stageNum === 5) {
    return {
      name: `前哨精英潮 · ${ch.name}`,
      duration: 90,
      isEliteWave: true,
      spawnInterval: 0.58,
      batchMax: 9,
      maxAlive: 98,
      initBatch: 20,
      pool,
      basicPool,
      advancedPool,
      rangedPool,
      maxRangedAlive: 0,
      pillars: layout,
      hazards: 1
    }
  }

  if (stageNum === 10 || (stageNum > 15 && stageNum % 10 === 5)) {
    return {
      name: ch.midBossName,
      bossType: 'midboss',
      vanguardDuration: 12,
      spawnInterval: 0.60,
      batchMax: 8,
      maxAlive: 88,
      initBatch: 18,
      pool,
      basicPool,
      advancedPool,
      rangedPool,
      maxRangedAlive: 4,
      pillars: layout,
      hazards: 1
    }
  }

  if (stageNum === 15 || stageNum === 20 || (stageNum > 20 && stageNum % 10 === 0)) {
    const seraphChapters = new Set([1, 4, 5, 7, 10])
    const bossType: 'void_seraph' | 'pale_eclipse' = seraphChapters.has(ch.index) ? 'void_seraph' : 'pale_eclipse'
    const isDualFinale = ch.index === 10 && stageNum === 15
    const isHardcoreBoss = stageNum === 20
    return {
      name: isHardcoreBoss
        ? `硬核终焉首领 · ${bossType === 'void_seraph' ? '星盘虚空炽天使' : '苍白日蚀裁决者'}`
        : isDualFinale
          ? `双首领终焉 · 星盘虚空炽天使`
          : bossType === 'void_seraph'
            ? `星盘虚空炽天使 · ${ch.name}`
            : `苍白日蚀裁决者 · ${ch.name}`,
      bossType,
      secondBossType: isDualFinale ? 'pale_eclipse' : undefined,
      vanguardDuration: 12,
      spawnInterval: isHardcoreBoss ? 0.42 : 0.54,
      batchMax: isHardcoreBoss ? 12 : 9,
      maxAlive: isHardcoreBoss ? 220 : 128,
      initBatch: isHardcoreBoss ? 30 : 22,
      pool,
      basicPool,
      advancedPool,
      rangedPool,
      maxRangedAlive: 6,
      pillars: layout,
      hazards: 2
    }
  }

  const duration = stageNum <= 4 ? 80 : stageNum <= 9 ? 90 : 100
  return {
    name:
      stageNum >= 21
        ? `无尽裂隙 · ${ch.name}`
        : stageNum >= 16
          ? `异界硬核通道 · ${ch.name}`
          : ch.name,
    duration,
    spawnInterval: baseInterval,
    batchMax: baseBatch,
    maxAlive: baseMaxAlive,
    initBatch: stageNum <= 4 ? 14 + (stageNum - 1) * 2 : Math.min(34, 22 + Math.floor((stageNum - 5) * 0.85)),
    pool,
    basicPool,
    advancedPool,
    rangedPool,
    maxRangedAlive,
    pillars: layout,
    hazards
  }
}

export interface EnemyBaseStat {
  r: number
  hp: number
  speed: number
  contactDmg: number
  score: number
  xp: number
  gold: number
  fill: number
  stroke: number
}

// 模块 1.5 手感校准：常规普通小怪在模块 1 基础上再乘 0.70，突进/重甲怪下调 22%~23%，方便拉扯聚怪割草
export const ENEMY_STATS: Record<EnemyType, EnemyBaseStat> = {
  slime: { r: 15, hp: 88, speed: 67, contactDmg: 16, score: 38, xp: 3, gold: 1, fill: 0x6f5ca8, stroke: 0xff3a70 },
  goblin: { r: 14, hp: 96, speed: 80, contactDmg: 16, score: 48, xp: 4, gold: 1, fill: 0x3a6b52, stroke: 0x86efac },
  bat: { r: 12, hp: 54, speed: 94, contactDmg: 13, score: 34, xp: 2, gold: 1, fill: 0x592356, stroke: 0xff3a70 },
  mini: { r: 10, hp: 48, speed: 88, contactDmg: 13, score: 22, xp: 2, gold: 1, fill: 0x8c69d4, stroke: 0xff5c90 },
  knight: { r: 20, hp: 230, speed: 65, contactDmg: 20, score: 110, xp: 6, gold: 2, fill: 0x2a2442, stroke: 0x9aa8d8 },
  stalker: { r: 16, hp: 135, speed: 104, contactDmg: 16, score: 92, xp: 5, gold: 1, fill: 0x3d1c45, stroke: 0xff2a85 },
  bomber: { r: 15, hp: 115, speed: 87, contactDmg: 16, score: 94, xp: 5, gold: 1, fill: 0xb83228, stroke: 0xffd25a },
  splitter: { r: 19, hp: 175, speed: 66, contactDmg: 16, score: 102, xp: 6, gold: 2, fill: 0x822b96, stroke: 0xff5c9e },
  golem: { r: 25, hp: 390, speed: 48, contactDmg: 22, score: 180, xp: 9, gold: 3, fill: 0x3a2e4d, stroke: 0xff4d84 },
  skeleton: { r: 15, hp: 92, speed: 57, contactDmg: 16, score: 66, xp: 4, gold: 1, fill: 0xd6d4e6, stroke: 0xff2a85 },
  wisp: { r: 15, hp: 90, speed: 59, contactDmg: 16, score: 66, xp: 4, gold: 1, fill: 0x6d397a, stroke: 0xff2a85 },
  mage: { r: 17, hp: 145, speed: 53, contactDmg: 16, score: 118, xp: 6, gold: 2, fill: 0x2a1647, stroke: 0xb97aff },
  turret: { r: 20, hp: 215, speed: 43, contactDmg: 16, score: 124, xp: 7, gold: 2, fill: 0x2c1836, stroke: 0xff1755 },
  abyss_jellyfish: { r: 16, hp: 105, speed: 85, contactDmg: 16, score: 62, xp: 4, gold: 1, fill: 0x164e63, stroke: 0x22d3ee },
  rift_prism_eye: { r: 16, hp: 118, speed: 60, contactDmg: 16, score: 88, xp: 5, gold: 2, fill: 0x3b0764, stroke: 0xe879f9 },
  clockwork_sentinel: { r: 22, hp: 265, speed: 64, contactDmg: 21, score: 132, xp: 7, gold: 2, fill: 0x451a03, stroke: 0xf59e0b },
  eclipse_wraith: { r: 18, hp: 155, speed: 57, contactDmg: 17, score: 122, xp: 6, gold: 2, fill: 0x1e1b4b, stroke: 0xa78bfa },
  frost_wolf: { r: 16, hp: 130, speed: 114, contactDmg: 17, score: 96, xp: 5, gold: 1, fill: 0x1e3a5f, stroke: 0x93c5fd },
  arcane_grimoire: { r: 16, hp: 138, speed: 56, contactDmg: 16, score: 112, xp: 6, gold: 2, fill: 0x3b0764, stroke: 0xc084fc },
  mirror_harlequin: { r: 17, hp: 148, speed: 63, contactDmg: 17, score: 120, xp: 6, gold: 2, fill: 0x4a044e, stroke: 0xe879f9 },
  glitch_cube: { r: 16, hp: 125, speed: 80, contactDmg: 17, score: 98, xp: 5, gold: 1, fill: 0x31102f, stroke: 0xf43f5e },
  midboss: { r: 34, hp: 1450, speed: 122, contactDmg: 26, score: 680, xp: 75, gold: 32, fill: 0x2a224d, stroke: 0xff5ea0 },
  boss: { r: 42, hp: 3000, speed: 128, contactDmg: 28, score: 1450, xp: 130, gold: 52, fill: 0x2c153b, stroke: 0xff1755 },
  pale_eclipse: { r: 46, hp: 3350, speed: 132, contactDmg: 30, score: 1800, xp: 155, gold: 66, fill: 0x1e1b2e, stroke: 0xc4b5fd },
  void_seraph: { r: 46, hp: 3250, speed: 134, contactDmg: 29, score: 1750, xp: 150, gold: 64, fill: 0x172554, stroke: 0x60a5fa }
}
