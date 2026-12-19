import type { CharId } from './characters'

export type TalentStatKey =
  | 'maxHpPct'
  | 'moveSpeedPct'
  | 'primaryDmgPct'
  | 'weaponDmgPct'
  | 'weaponFreqPct'
  | 'critChance'
  | 'critDmgBonus'
  | 'shieldFlat'
  | 'pickupRange'
  | 'dashCdPct'
  | 'extraRerolls'
  | 'startGold'
  | 'crystalBonusPct'

export interface TalentNodeDef {
  id: string
  heroId: CharId
  tier: 1 | 2 | 3 | 4
  col: 0 | 1 | 2
  name: string
  cost: number
  requires: string[]
  desc: string
  /** 仅作用于局内非大招面板与普通武装（严格禁用大招减 CD / 充能 / 吸血） */
  effects?: Partial<Record<TalentStatKey, number>>
  /** 点亮后永久向全角色通用局内卡池解锁该武备 */
  unlockWeaponId?: string
  unlockWeaponName?: string
  /** 第 4 层角色独有机制质变键 */
  apexKey?: string
}

export interface HeroTalentBonuses {
  maxHpPct: number
  moveSpeedPct: number
  primaryDmgPct: number
  weaponDmgPct: number
  weaponFreqPct: number
  critChance: number
  critDmgBonus: number
  shieldFlat: number
  pickupRange: number
  dashCdPct: number
  extraRerolls: number
  startGold: number
  crystalBonusPct: number
  apexUnlocked: boolean
}

export function createEmptyTalentBonuses(): HeroTalentBonuses {
  return {
    maxHpPct: 0,
    moveSpeedPct: 0,
    primaryDmgPct: 0,
    weaponDmgPct: 0,
    weaponFreqPct: 0,
    critChance: 0,
    critDmgBonus: 0,
    shieldFlat: 0,
    pickupRange: 0,
    dashCdPct: 0,
    extraRerolls: 0,
    startGold: 0,
    crystalBonusPct: 0,
    apexUnlocked: false
  }
}

interface HeroTreeConfig {
  heroId: CharId
  heroName: string
  t2Mid: {
    name: string
    desc: string
    cost: number
    unlockWeaponId?: string
    unlockWeaponName?: string
    effects?: Partial<Record<TalentStatKey, number>>
  }
  t2Left: { name: string; desc: string; effects: Partial<Record<TalentStatKey, number>> }
  t2Right: { name: string; desc: string; effects: Partial<Record<TalentStatKey, number>> }
  t4Apex: {
    name: string
    desc: string
    effects: Partial<Record<TalentStatKey, number>>
  }
}

const HERO_TREE_CONFIGS: HeroTreeConfig[] = [
  {
    heroId: 'anon',
    heroName: '千早爱音',
    t2Left: { name: '星幕坚盾', desc: '开局与每关基础护盾 +12（受 50% 生命上限约束）', effects: { shieldFlat: 12 } },
    t2Mid: {
      name: '解锁武备：投掷星剑',
      desc: '【全局武备解锁】永久将手绘武备「投掷星剑」加入全角色三选一与商店卡池',
      cost: 60,
      unlockWeaponId: 'thrown_blade',
      unlockWeaponName: '投掷星剑'
    },
    t2Right: { name: '宽弧重斩', desc: '全部武装伤害 +8%', effects: { weaponDmgPct: 0.08 } },
    t4Apex: {
      name: '终极天赋 · 星刃流光',
      desc: '爱音劈弹反击剑气宽度与伤害 +45%，主武器伤害额外 +10%',
      effects: { primaryDmgPct: 0.10 }
    }
  },
  {
    heroId: 'mutsumi',
    heroName: '若叶睦',
    t2Left: { name: '静默步法', desc: '闪避冷却 -8%，拾取范围 +28', effects: { dashCdPct: 0.08, pickupRange: 28 } },
    t2Mid: {
      name: '解锁武备：浮游星刃',
      desc: '【全局武备解锁】永久将手绘武备「浮游星刃」加入全角色三选一与商店卡池',
      cost: 60,
      unlockWeaponId: 'orbit_swords',
      unlockWeaponName: '浮游星刃'
    },
    t2Right: { name: '翡翠锋矢', desc: '暴击伤害 +20%', effects: { critDmgBonus: 0.20 } },
    t4Apex: {
      name: '终极天赋 · 穿弦连矢',
      desc: '翡翠光弦长弓暴击穿刺额外 +1，暴击伤害额外 +22%',
      effects: { critDmgBonus: 0.22 }
    }
  },
  {
    heroId: 'sakiko',
    heroName: '丰川祥子',
    t2Left: { name: '月华壁垒', desc: '开局与每关基础护盾 +14（受 50% 上限约束）', effects: { shieldFlat: 14 } },
    t2Mid: {
      name: '解锁武备：月蚀圣裁',
      desc: '【全局武备解锁】永久将传说武备「月蚀圣裁」加入全角色三选一与商店卡池',
      cost: 65,
      unlockWeaponId: 'sakiko_keys',
      unlockWeaponName: '月蚀圣裁'
    },
    t2Right: { name: '星穹共鸣', desc: '全部武装伤害 +8%', effects: { weaponDmgPct: 0.08 } },
    t4Apex: {
      name: '终极天赋 · 月冠裁决',
      desc: '月光音柱与护盾反震范围 +28%，基础护盾额外 +14',
      effects: { shieldFlat: 14, weaponDmgPct: 0.06 }
    }
  },
  {
    heroId: 'tomori',
    heroName: '高松灯',
    t2Left: { name: '星尘拾光', desc: '拾取范围 +40，开局额外 +20 金币', effects: { pickupRange: 40, startGold: 20 } },
    t2Mid: {
      name: '解锁武备：追踪星能球',
      desc: '【全局武备解锁】永久将手绘武备「追踪星能球」加入全角色三选一与商店卡池',
      cost: 60,
      unlockWeaponId: 'astral_orb',
      unlockWeaponName: '追踪星能球'
    },
    t2Right: { name: '心声震荡', desc: '全部武装伤害 +8%', effects: { weaponDmgPct: 0.08 } },
    t4Apex: {
      name: '终极天赋 · 星笺回响',
      desc: '第 3 击扩散星环范围 +30%，全部武装伤害额外 +10%',
      effects: { weaponDmgPct: 0.10 }
    }
  },
  {
    heroId: 'soyo',
    heroName: '长崎爽世',
    t2Left: { name: '低频护膜', desc: '开局与每关基础护盾 +14（受 50% 上限约束）', effects: { shieldFlat: 14 } },
    t2Mid: {
      name: '解锁武备：天穹审视光',
      desc: '【全局武备解锁】永久将史诗武备「天穹审视光」加入全角色三选一与商店卡池',
      cost: 65,
      unlockWeaponId: 'spotlight_rig',
      unlockWeaponName: '天穹审视光'
    },
    t2Right: { name: '厚重共鸣', desc: '全部武装伤害 +8%', effects: { weaponDmgPct: 0.08 } },
    t4Apex: {
      name: '终极天赋 · 重低音壁垒',
      desc: '低频震荡波冲击范围与击退 +25%，主武器伤害额外 +10%',
      effects: { primaryDmgPct: 0.10 }
    }
  },
  {
    heroId: 'taki',
    heroName: '椎名立希',
    t2Left: { name: '疾电回身', desc: '闪避冷却 -10%', effects: { dashCdPct: 0.10 } },
    t2Mid: {
      name: '解锁武备：弹射棱镜',
      desc: '【全局武备解锁】永久将手绘武备「弹射棱镜」加入全角色三选一与商店卡池',
      cost: 65,
      unlockWeaponId: 'prism_ricochet',
      unlockWeaponName: '弹射棱镜'
    },
    t2Right: { name: '紫雷过载', desc: '暴击伤害 +20%', effects: { critDmgBonus: 0.20 } },
    t4Apex: {
      name: '终极天赋 · 双雷连闪',
      desc: '紫雷裂地波范围 +25%，暴击伤害额外 +25%',
      effects: { critDmgBonus: 0.25 }
    }
  },
  {
    heroId: 'raana',
    heroName: '要乐奈',
    t2Left: { name: '猫步轻纵', desc: '闪避冷却 -10%，拾取范围 +28', effects: { dashCdPct: 0.10, pickupRange: 28 } },
    t2Mid: {
      name: '专属强化 · 野性直觉',
      desc: '每局初始额外 +1 次三选一重投次数，移速额外 +5%',
      cost: 58,
      effects: { extraRerolls: 1, moveSpeedPct: 0.05 }
    },
    t2Right: { name: '利爪连击', desc: '暴击伤害 +20%', effects: { critDmgBonus: 0.20 } },
    t4Apex: {
      name: '终极天赋 · 疾风乱舞',
      desc: '疾风爪波伤害 +12%，暴击率额外 +5%',
      effects: { primaryDmgPct: 0.12, critChance: 0.05 }
    }
  },
  {
    heroId: 'uika',
    heroName: '三角初华',
    t2Left: { name: '金辉护佑', desc: '基础护盾 +12，拾取范围 +24', effects: { shieldFlat: 12, pickupRange: 24 } },
    t2Mid: {
      name: '专属强化 · 星辉凝炼',
      desc: '暴击伤害 +22%，全部武装伤害 +6%',
      cost: 58,
      effects: { critDmgBonus: 0.22, weaponDmgPct: 0.06 }
    },
    t2Right: { name: '星矛贯虹', desc: '主武器伤害 +8%', effects: { primaryDmgPct: 0.08 } },
    t4Apex: {
      name: '终极天赋 · 超新星余辉',
      desc: '第 3 击十字金星范围 +30%，全部武装伤害额外 +10%',
      effects: { weaponDmgPct: 0.10 }
    }
  },
  {
    heroId: 'umiri',
    heroName: '八幡海铃',
    t2Left: { name: '零失误步', desc: '闪避冷却 -10%，基础护盾 +10', effects: { dashCdPct: 0.10, shieldFlat: 10 } },
    t2Mid: {
      name: '专属强化 · 精密演算',
      desc: '暴击率额外 +5%，每局初始额外 +1 次重投机会',
      cost: 58,
      effects: { critChance: 0.05, extraRerolls: 1 }
    },
    t2Right: { name: '穿甲校准', desc: '暴击伤害 +22%', effects: { critDmgBonus: 0.22 } },
    t4Apex: {
      name: '终极天赋 · 零隙穿甲',
      desc: '对破甲目标主武器伤害额外 +22%，主武基础伤害 +8%',
      effects: { primaryDmgPct: 0.08 }
    }
  },
  {
    heroId: 'nyamu',
    heroName: '祐天寺若麦',
    t2Left: { name: '高光引力', desc: '拾取范围 +45，开局额外 +25 金币', effects: { pickupRange: 45, startGold: 25 } },
    t2Mid: {
      name: '专属强化 · 星晶猎手',
      desc: '局内与结算星辉结晶获取额外 +25%，全部武装伤害 +5%',
      cost: 58,
      effects: { crystalBonusPct: 0.25, weaponDmgPct: 0.05 }
    },
    t2Right: { name: '彩星折射', desc: '暴击伤害 +20%', effects: { critDmgBonus: 0.20 } },
    t4Apex: {
      name: '终极天赋 · 聚光丰收',
      desc: '绯粉弹跳光球额外 +1 次弹射，星辉结晶获取额外 +15%',
      effects: { crystalBonusPct: 0.15, primaryDmgPct: 0.08 }
    }
  }
]

function buildHeroTree(cfg: HeroTreeConfig): TalentNodeDef[] {
  const h = cfg.heroId
  return [
    // 第 1 层：入门基础（价格低）
    {
      id: `${h}_t1_hp`,
      heroId: h,
      tier: 1,
      col: 0,
      name: '星体韧性',
      cost: 20,
      requires: [],
      desc: '最大生命上限 +10%',
      effects: { maxHpPct: 0.10 }
    },
    {
      id: `${h}_t1_spd`,
      heroId: h,
      tier: 1,
      col: 1,
      name: '星轨疾步',
      cost: 22,
      requires: [],
      desc: '基础移动速度 +6%',
      effects: { moveSpeedPct: 0.06 }
    },
    {
      id: `${h}_t1_atk`,
      heroId: h,
      tier: 1,
      col: 2,
      name: '主武精通',
      cost: 25,
      requires: [],
      desc: '主武器攻击伤害 +8%',
      effects: { primaryDmgPct: 0.08 }
    },
    // 第 2 层：核心解锁节点
    {
      id: `${h}_t2_left`,
      heroId: h,
      tier: 2,
      col: 0,
      name: cfg.t2Left.name,
      cost: 42,
      requires: [`${h}_t1_hp`],
      desc: cfg.t2Left.desc,
      effects: cfg.t2Left.effects
    },
    {
      id: `${h}_t2_core`,
      heroId: h,
      tier: 2,
      col: 1,
      name: cfg.t2Mid.name,
      cost: cfg.t2Mid.cost,
      requires: [`${h}_t1_spd`],
      desc: cfg.t2Mid.desc,
      effects: cfg.t2Mid.effects,
      unlockWeaponId: cfg.t2Mid.unlockWeaponId,
      unlockWeaponName: cfg.t2Mid.unlockWeaponName
    },
    {
      id: `${h}_t2_right`,
      heroId: h,
      tier: 2,
      col: 2,
      name: cfg.t2Right.name,
      cost: 46,
      requires: [`${h}_t1_atk`],
      desc: cfg.t2Right.desc,
      effects: cfg.t2Right.effects
    },
    // 第 3 层：进阶强化（绝不碰大招冷却）
    {
      id: `${h}_t3_hp`,
      heroId: h,
      tier: 3,
      col: 0,
      name: '星域坚壁',
      cost: 85,
      requires: [`${h}_t2_left`],
      desc: '最大生命上限 +15%',
      effects: { maxHpPct: 0.15 }
    },
    {
      id: `${h}_t3_crit`,
      heroId: h,
      tier: 3,
      col: 1,
      name: '裂隙洞察',
      cost: 95,
      requires: [`${h}_t2_core`],
      desc: '全攻击暴击率 +6%',
      effects: { critChance: 0.06 }
    },
    {
      id: `${h}_t3_freq`,
      heroId: h,
      tier: 3,
      col: 2,
      name: '武装共振',
      cost: 105,
      requires: [`${h}_t2_right`],
      desc: '普通武装触发频率 +8%（不影响大招冷却）',
      effects: { weaponFreqPct: 0.08 }
    },
    // 第 4 层：终极个人天赋（价格高，需先点亮第 3 层中枢节点）
    {
      id: `${h}_t4_apex`,
      heroId: h,
      tier: 4,
      col: 1,
      name: cfg.t4Apex.name,
      cost: 165,
      requires: [`${h}_t3_hp`, `${h}_t3_crit`, `${h}_t3_freq`],
      desc: cfg.t4Apex.desc,
      effects: cfg.t4Apex.effects,
      apexKey: `${h}_apex`
    }
  ]
}

export const HERO_TALENT_TREES: Record<CharId, TalentNodeDef[]> = HERO_TREE_CONFIGS.reduce(
  (acc, cfg) => {
    acc[cfg.heroId] = buildHeroTree(cfg)
    return acc
  },
  {} as Record<CharId, TalentNodeDef[]>
)

export const ALL_TALENT_NODES: TalentNodeDef[] = Object.values(HERO_TALENT_TREES).flat()

export const WEAPON_UNLOCK_MAP: Record<string, { heroId: CharId; heroName: string; nodeId: string; nodeName: string }> = {}
for (const cfg of HERO_TREE_CONFIGS) {
  if (cfg.t2Mid.unlockWeaponId) {
    WEAPON_UNLOCK_MAP[cfg.t2Mid.unlockWeaponId] = {
      heroId: cfg.heroId,
      heroName: cfg.heroName,
      nodeId: `${cfg.heroId}_t2_core`,
      nodeName: cfg.t2Mid.name
    }
  }
}

export function getHeroTalentTree(heroId: CharId): TalentNodeDef[] {
  return HERO_TALENT_TREES[heroId] || HERO_TALENT_TREES.anon
}

export function computeHeroTalentBonuses(heroId: CharId, unlockedIds: string[]): HeroTalentBonuses {
  const res = createEmptyTalentBonuses()
  const set = new Set(unlockedIds)
  const tree = getHeroTalentTree(heroId)
  for (const node of tree) {
    if (!set.has(node.id)) continue
    if (node.apexKey) res.apexUnlocked = true
    if (!node.effects) continue
    for (const [k, v] of Object.entries(node.effects)) {
      if (typeof v !== 'number') continue
      const key = k as TalentStatKey
      res[key] += v
    }
  }
  return res
}
