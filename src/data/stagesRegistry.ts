import type { CharId } from './characters'
import type { EnemyType } from './stages'
import { progression } from '../systems/progression'

export type ChapterId =
  | 'stage_01_starlight_corridor'
  | 'stage_02_abyss_jellyfish'
  | 'stage_03_emerald_ruins'
  | 'stage_04_neon_datascape'
  | 'stage_05_mirror_glacier'
  | 'stage_06_crimson_clocktower'
  | 'stage_07_inverted_library'
  | 'stage_08_eclipse_desert'
  | 'stage_09_shattered_mirrors'
  | 'stage_10_pale_singularity'

export type StageWeatherType =
  | 'stardust'
  | 'abyss_bubbles'
  | 'emerald_spores'
  | 'neon_rain'
  | 'frost_snow'
  | 'golden_embers'
  | 'floating_pages'
  | 'eclipse_sand'
  | 'mirror_shards'
  | 'void_stars'

export type ChapterGimmickType =
  | 'starlight_ring'
  | 'deep_current'
  | 'healing_bloom'
  | 'overclock_pad'
  | 'ice_fissure'
  | 'clock_chime'
  | 'arcane_rune'
  | 'heat_storm'
  | 'mirror_beam'
  | 'gravity_pulse'

export interface ChapterEnemyPool {
  /** 1~2 种本章基础近战怪（第 1~3 关纯近战暖场 & 单关前 30s 主力） */
  basic: EnemyType[]
  /** 1 种本章重甲/进阶近战怪（第 4 关起解锁 & 单关 30s 后混编） */
  advanced: EnemyType[]
  /** 1 种本章稀缺远程怪（第 6 关起解锁，总权重 <=5% 且同屏上限 3~4 只） */
  ranged: EnemyType[]
}

export interface StageMeta {
  id: ChapterId
  index: number
  name: string
  subtitle: string
  posterUrl: string
  accentColor: string
  accentNum: number
  weatherType: StageWeatherType
  gimmickType: ChapterGimmickType
  gimmickName: string
  gimmickDesc: string
  /** 章节阶梯难度星级 (1~5) 与敌怪血量/伤害/精英率/星辉结晶倍率 */
  difficultyStars: 1 | 2 | 3 | 4 | 5
  hpMul: number
  dmgMul: number
  eliteRateAdd: number
  crystalMul: number
  enemyPool: ChapterEnemyPool
  midBossName: string
  bossName: string
  unlockHeroId?: CharId
  unlockLabel: string
  nextChapterId?: ChapterId
  floorOuter: string
  floorInner: string
  gridColor: string
}

export const STAGES_REGISTRY: StageMeta[] = [
  {
    id: 'stage_01_starlight_corridor',
    index: 1,
    name: '星屑浮空回廊',
    subtitle: '漂浮在星海边缘的残破回廊，星尘缓缓坠落',
    posterUrl: './assets/posters/stages/stage_01_starlight_corridor.webp',
    accentColor: '#60a5fa',
    accentNum: 0x60a5fa,
    weatherType: 'stardust',
    gimmickType: 'starlight_ring',
    gimmickName: '星光增幅圈',
    gimmickDesc: '周期浮现星光圈，踏入其中攻速 +20%',
    difficultyStars: 1,
    hpMul: 1.0,
    dmgMul: 1.0,
    eliteRateAdd: 0.0,
    crystalMul: 1.0,
    enemyPool: { basic: ['slime', 'bat'], advanced: ['knight'], ranged: ['rift_prism_eye'] },
    midBossName: '星廊守卫·失谐龙骑',
    bossName: '星盘虚空炽天使',
    unlockLabel: '初始开放（爱音 / 睦 / 祥子）',
    nextChapterId: 'stage_02_abyss_jellyfish',
    floorOuter: '#0a0e18',
    floorInner: '#131926',
    gridColor: 'rgba(96,165,250,0.08)'
  },
  {
    id: 'stage_02_abyss_jellyfish',
    index: 2,
    name: '深渊荧光水母海',
    subtitle: '幽蓝深海遗迹，荧光气泡与微潮暗流交织',
    posterUrl: './assets/posters/stages/stage_02_abyss_jellyfish.webp',
    accentColor: '#22d3ee',
    accentNum: 0x22d3ee,
    weatherType: 'abyss_bubbles',
    gimmickType: 'deep_current',
    gimmickName: '深海暗流',
    gimmickDesc: '定时涌动深海暗流，轻推小怪并聚拢掉落物',
    difficultyStars: 1,
    hpMul: 1.18,
    dmgMul: 1.1,
    eliteRateAdd: 0.02,
    crystalMul: 1.2,
    enemyPool: { basic: ['abyss_jellyfish', 'slime'], advanced: ['splitter'], ranged: ['wisp'] },
    midBossName: '深海潮卫',
    bossName: '苍白日蚀裁决者',
    unlockHeroId: 'tomori',
    unlockLabel: '通关解锁行者：高松灯',
    nextChapterId: 'stage_03_emerald_ruins',
    floorOuter: '#07121a',
    floorInner: '#0f1f29',
    gridColor: 'rgba(34,211,238,0.08)'
  },
  {
    id: 'stage_03_emerald_ruins',
    index: 3,
    name: '翡翠荆棘古遗迹',
    subtitle: '藤蔓缠绕的古代石庭，荧光孢子在林间游弋',
    posterUrl: './assets/posters/stages/stage_03_emerald_ruins.webp',
    accentColor: '#34d399',
    accentNum: 0x34d399,
    weatherType: 'emerald_spores',
    gimmickType: 'healing_bloom',
    gimmickName: '治愈晶花',
    gimmickDesc: '边缘周期绽放治愈晶花，击破必掉小血包',
    difficultyStars: 2,
    hpMul: 1.38,
    dmgMul: 1.22,
    eliteRateAdd: 0.04,
    crystalMul: 1.4,
    enemyPool: { basic: ['goblin', 'bat'], advanced: ['golem'], ranged: ['skeleton'] },
    midBossName: '荆棘重甲骑',
    bossName: '苍白日蚀裁决者',
    unlockHeroId: 'soyo',
    unlockLabel: '通关解锁行者：长崎爽世',
    nextChapterId: 'stage_04_neon_datascape',
    floorOuter: '#091410',
    floorInner: '#12211b',
    gridColor: 'rgba(52,211,153,0.08)'
  },
  {
    id: 'stage_04_neon_datascape',
    index: 4,
    name: '失重霓虹数据城',
    subtitle: '悬浮在雨夜云端的数据矩阵，霓虹细雨斜掠',
    posterUrl: './assets/posters/stages/stage_04_neon_datascape.webp',
    accentColor: '#f43f5e',
    accentNum: 0xf43f5e,
    weatherType: 'neon_rain',
    gimmickType: 'overclock_pad',
    gimmickName: '超频跳板',
    gimmickDesc: '随机生成超频踏板，踩中立刻重置闪避冷却',
    difficultyStars: 2,
    hpMul: 1.6,
    dmgMul: 1.36,
    eliteRateAdd: 0.06,
    crystalMul: 1.7,
    enemyPool: { basic: ['glitch_cube', 'stalker'], advanced: ['bomber'], ranged: ['turret'] },
    midBossName: '失真数据卫',
    bossName: '星盘虚空炽天使',
    unlockHeroId: 'taki',
    unlockLabel: '通关解锁行者：椎名立希',
    nextChapterId: 'stage_05_mirror_glacier',
    floorOuter: '#120a12',
    floorInner: '#1c121e',
    gridColor: 'rgba(244,63,94,0.08)'
  },
  {
    id: 'stage_05_mirror_glacier',
    index: 5,
    name: '白昼镜面冰原',
    subtitle: '寒风掠过的无垠镜湖冰川，飘落冰晶细雪',
    posterUrl: './assets/posters/stages/stage_05_mirror_glacier.webp',
    accentColor: '#93c5fd',
    accentNum: 0x93c5fd,
    weatherType: 'frost_snow',
    gimmickType: 'ice_fissure',
    gimmickName: '脆冰裂隙',
    gimmickDesc: '间歇浮现寒冰裂隙，踏入怪物减速 35%',
    difficultyStars: 3,
    hpMul: 1.84,
    dmgMul: 1.51,
    eliteRateAdd: 0.08,
    crystalMul: 2.0,
    enemyPool: { basic: ['frost_wolf', 'abyss_jellyfish'], advanced: ['knight'], ranged: ['rift_prism_eye'] },
    midBossName: '霜甲冰骑',
    bossName: '星盘虚空炽天使',
    unlockHeroId: 'raana',
    unlockLabel: '通关解锁行者：要乐奈',
    nextChapterId: 'stage_06_crimson_clocktower',
    floorOuter: '#0b121c',
    floorInner: '#15202e',
    gridColor: 'rgba(147,197,253,0.08)'
  },
  {
    id: 'stage_06_crimson_clocktower',
    index: 6,
    name: '绯红齿轮钟楼塔',
    subtitle: '巨型黄铜齿轮与红丝绒回廊，火星缓缓升腾',
    posterUrl: './assets/posters/stages/stage_06_crimson_clocktower.webp',
    accentColor: '#f59e0b',
    accentNum: 0xf59e0b,
    weatherType: 'golden_embers',
    gimmickType: 'clock_chime',
    gimmickName: '时停钟鸣',
    gimmickDesc: '每 20 秒敲响钟楼巨钟，缓速全场怪物 3 秒',
    difficultyStars: 3,
    hpMul: 2.1,
    dmgMul: 1.67,
    eliteRateAdd: 0.1,
    crystalMul: 2.4,
    enemyPool: { basic: ['goblin', 'glitch_cube'], advanced: ['clockwork_sentinel'], ranged: ['turret'] },
    midBossName: '齿轮执政官',
    bossName: '苍白日蚀裁决者',
    unlockHeroId: 'uika',
    unlockLabel: '通关解锁行者：三角初华',
    nextChapterId: 'stage_07_inverted_library',
    floorOuter: '#160d0b',
    floorInner: '#241614',
    gridColor: 'rgba(245,158,11,0.08)'
  },
  {
    id: 'stage_07_inverted_library',
    index: 7,
    name: '琉璃倒悬书海殿',
    subtitle: '倒悬穹顶与发光书页漂浮的无尽秘典回廊',
    posterUrl: './assets/posters/stages/stage_07_inverted_library.webp',
    accentColor: '#a78bfa',
    accentNum: 0xa78bfa,
    weatherType: 'floating_pages',
    gimmickType: 'arcane_rune',
    gimmickName: '秘纹增幅阵',
    gimmickDesc: '随机点亮秘纹阵，阵内暴击率额外 +20%',
    difficultyStars: 4,
    hpMul: 2.36,
    dmgMul: 1.84,
    eliteRateAdd: 0.12,
    crystalMul: 2.8,
    enemyPool: { basic: ['bat', 'stalker'], advanced: ['splitter'], ranged: ['arcane_grimoire'] },
    midBossName: '禁书守望者',
    bossName: '星盘虚空炽天使',
    unlockHeroId: 'umiri',
    unlockLabel: '通关解锁行者：八幡海铃',
    nextChapterId: 'stage_08_eclipse_desert',
    floorOuter: '#0f0c1a',
    floorInner: '#19142b',
    gridColor: 'rgba(167,139,250,0.08)'
  },
  {
    id: 'stage_08_eclipse_desert',
    index: 8,
    name: '枯骨沙海与日蚀',
    subtitle: '黑日悬空的焦金大漠，沙尘与热浪交错翻涌',
    posterUrl: './assets/posters/stages/stage_08_eclipse_desert.webp',
    accentColor: '#fb923c',
    accentNum: 0xfb923c,
    weatherType: 'eclipse_sand',
    gimmickType: 'heat_storm',
    gimmickName: '日蚀热浪',
    gimmickDesc: '周期刮起热浪风暴，敌我伤害同时 +25%',
    difficultyStars: 4,
    hpMul: 2.64,
    dmgMul: 2.03,
    eliteRateAdd: 0.15,
    crystalMul: 3.3,
    enemyPool: { basic: ['frost_wolf', 'goblin'], advanced: ['golem'], ranged: ['eclipse_wraith'] },
    midBossName: '沙海骸骨骑',
    bossName: '苍白日蚀裁决者',
    unlockHeroId: 'nyamu',
    unlockLabel: '通关解锁行者：祐天寺若麦',
    nextChapterId: 'stage_09_shattered_mirrors',
    floorOuter: '#17100a',
    floorInner: '#261a11',
    gridColor: 'rgba(251,146,60,0.08)'
  },
  {
    id: 'stage_09_shattered_mirrors',
    index: 9,
    name: '裂镜假面回廊',
    subtitle: '悬浮千面残镜的紫红幻域，折射异界虚影',
    posterUrl: './assets/posters/stages/stage_09_shattered_mirrors.webp',
    accentColor: '#e879f9',
    accentNum: 0xe879f9,
    weatherType: 'mirror_shards',
    gimmickType: 'mirror_beam',
    gimmickName: '虚影折射镜',
    gimmickDesc: '边缘虚影之镜间歇发射预警折射光束',
    difficultyStars: 5,
    hpMul: 2.92,
    dmgMul: 2.23,
    eliteRateAdd: 0.18,
    crystalMul: 3.9,
    enemyPool: { basic: ['stalker', 'glitch_cube'], advanced: ['bomber'], ranged: ['mirror_harlequin'] },
    midBossName: '裂镜假面卫',
    bossName: '苍白日蚀裁决者',
    unlockLabel: '通关解锁里程碑徽章与终章',
    nextChapterId: 'stage_10_pale_singularity',
    floorOuter: '#150b18',
    floorInner: '#221329',
    gridColor: 'rgba(232,121,249,0.08)'
  },
  {
    id: 'stage_10_pale_singularity',
    index: 10,
    name: '终焉苍白星渊',
    subtitle: '重力崩塌的苍白奇点，残碎星辰环绕黑曜悬台',
    posterUrl: './assets/posters/stages/stage_10_pale_singularity.webp',
    accentColor: '#c4b5fd',
    accentNum: 0xc4b5fd,
    weatherType: 'void_stars',
    gimmickType: 'gravity_pulse',
    gimmickName: '奇点引力脉动',
    gimmickDesc: '空间裂隙周期释放引力牵引，需灵活闪避',
    difficultyStars: 5,
    hpMul: 3.2,
    dmgMul: 2.45,
    eliteRateAdd: 0.22,
    crystalMul: 4.6,
    enemyPool: {
      basic: ['abyss_jellyfish', 'frost_wolf', 'glitch_cube', 'stalker'],
      advanced: ['clockwork_sentinel', 'splitter', 'golem', 'bomber'],
      ranged: ['rift_prism_eye', 'eclipse_wraith', 'arcane_grimoire', 'mirror_harlequin']
    },
    midBossName: '苍白虚空使徒',
    bossName: '虚空炽天使 → 苍白日蚀裁决者',
    unlockLabel: '通关解禁全章节无尽裂隙模式',
    floorOuter: '#080811',
    floorInner: '#121222',
    gridColor: 'rgba(196,181,253,0.09)'
  }
]

export function getStageMeta(id: string): StageMeta {
  return STAGES_REGISTRY.find((s) => s.id === id) || STAGES_REGISTRY[0]
}

export function isChapterPlayableNow(id: ChapterId): boolean {
  return progression.isChapterUnlocked(id)
}

/** 章节倍率前 3 关渐进释放系数（第 1 关 30% / 第 2 关 65% / 第 3 关起 100%） */
export function getChapterRampProgress(stageNum: number): number {
  if (stageNum <= 1) return 0.3
  if (stageNum === 2) return 0.65
  return 1.0
}

/** 单局星辉结晶硬上限：第 1 幕 120 颗，每高 1 幕 +25 颗；硬核/无尽额外 +60 颗，全游戏封顶 400 颗 */
export function getRunCrystalCap(chapterIndex: number, isDeepChannel: boolean): number {
  const base = 120 + Math.max(0, chapterIndex - 1) * 25
  const deepBonus = isDeepChannel ? 60 : 0
  return Math.min(400, base + deepBonus)
}
