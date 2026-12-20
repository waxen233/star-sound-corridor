import { LIMITS } from './config'
import { progression } from '../systems/progression'
import { WEAPON_UNLOCK_MAP } from './talents'

export type SynergyTag = 'starblade' | 'pulse' | 'void' | 'rift' | 'aegis'
export type WeaponRarity = 'rare' | 'epic' | 'legendary'
export type WeaponCategory = '环绕近防' | '地面领域' | '连锁弹射' | '定点轰炸' | '手绘进攻' | '血槽武备'
export type OffensiveSpriteKey = 'astral_orb' | 'thrown_blade' | 'prism_ricochet' | 'orbit_swords' | 'vital_thorns' | 'crimson_core'

/** 模块 3 天赋树正式接管武备分池：false 表示 6 件高阶/进攻武备需经对应角色第 2 层天赋解锁 */
export const ALL_WEAPONS_OPEN_FOR_PLAYTEST = false

export interface SynergyDef {
  id: SynergyTag
  name: string
  colorHex: string
  colorNum: number
  tier2Desc: string
  tier4Desc: string
}

export const SYNERGIES: Record<SynergyTag, SynergyDef> = {
  starblade: {
    id: 'starblade',
    name: '星刃',
    colorHex: '#FF4D8D',
    colorNum: 0xff4d8d,
    tier2Desc: '投射物穿透 +1、弹速 +20%',
    tier4Desc: '【质变】投射物击杀自动分裂 2 道追踪碎刃（0.15s 冷却）'
  },
  pulse: {
    id: 'pulse',
    name: '脉冲',
    colorHex: '#A855F7',
    colorNum: 0xa855f7,
    tier2Desc: '范围半径 +22%、击退增强',
    tier4Desc: '【质变】范围武装每累计命中 10 次引爆全屏低频冲击波'
  },
  void: {
    id: 'void',
    name: '虚空',
    colorHex: '#2DD4BF',
    colorNum: 0x2dd4bf,
    tier2Desc: '召唤/浮游单位 +1',
    tier4Desc: '【质变】闪避原地留存 4s 星影分身复制主角普攻（最多 2 个）'
  },
  rift: {
    id: 'rift',
    name: '裂隙',
    colorHex: '#38BDF8',
    colorNum: 0x38bdf8,
    tier2Desc: '暴击率 +12%、连锁 +1',
    tier4Desc: '【质变】任意暴击在周围 3 敌间拉出空间裂弧并定身 0.4s'
  },
  aegis: {
    id: 'aegis',
    name: '御守',
    colorHex: '#F59E0B',
    colorNum: 0xf59e0b,
    tier2Desc: '闪避冷却 -15%、拾取范围 +35%',
    tier4Desc: '【质变】护盾受损或极限闪避释放 360° 清弹反震波'
  }
}

export type DualEmergenceId = 'infinite_star_arc' | 'myriad_blades' | 'shield_resonance' | 'singularity_collapse'

export interface DualEmergenceDef {
  id: DualEmergenceId
  name: string
  pair: [SynergyTag, SynergyTag]
  colorHex: string
  desc: string
}

export const DUAL_EMERGENCES: DualEmergenceDef[] = [
  {
    id: 'infinite_star_arc',
    name: '无限弹射星弧',
    pair: ['starblade', 'rift'],
    colorHex: '#F472B6',
    desc: '星剑与飞刃暴击后额外折射 3 次'
  },
  {
    id: 'myriad_blades',
    name: '万刃齐射',
    pair: ['void', 'starblade'],
    colorHex: '#2DD4BF',
    desc: '每 3 秒所有浮游单位与分身同步齐射 1 道星刃'
  },
  {
    id: 'shield_resonance',
    name: '爆盾震鸣',
    pair: ['pulse', 'aegis'],
    colorHex: '#F59E0B',
    desc: '获得或消耗护盾时炸开强化共鸣力场震退周围怪群'
  },
  {
    id: 'singularity_collapse',
    name: '奇点坍缩',
    pair: ['rift', 'pulse'],
    colorHex: '#818CF8',
    desc: '雷弧/棱镜每触发 6 次连锁，在终点生成 1.5s 微型黑洞聚怪'
  }
]

export interface WeaponDef {
  id: string
  name: string
  category: WeaponCategory
  rarity: WeaponRarity
  tags: SynergyTag[]
  colorHex: string
  colorNum: number
  spriteKey?: OffensiveSpriteKey
  unlockedByDefault: boolean
  desc: string
  lvDesc: [string, string, string, string, string, string, string, string]
}

export const WEAPONS: WeaponDef[] = [
  {
    id: 'pick_star',
    name: '星屑飞刃',
    category: '环绕近防',
    rarity: 'rare',
    tags: ['starblade'],
    colorHex: '#FBBF24',
    colorNum: 0xfbbf24,
    unlockedByDefault: true,
    desc: '高速环绕周身的星屑光刃，持续切割贴脸魔物并劈碎敌方红弹。',
    lvDesc: [
      '2 枚星屑飞刃绕身切割并劈碎红弹',
      '增至 3 枚，体积与转速提升',
      '增至 4 枚，切割伤害与半径提高',
      '【Lv.4 中阶觉醒】增至 5 枚，命中迸发追踪飞星',
      '转速与飞刃体积强化，外圈防护更密',
      '增至 6 枚星屑飞刃形成高速刃环',
      '飞刃伤害大幅跃升，飞星触发频率提高',
      '【Lv.8 终极超武·星旋结界】7 枚炎星巨刃 + 高频迸发穿透星雨！'
    ]
  },
  {
    id: 'haruhikage_score',
    name: '残影星盘',
    category: '环绕近防',
    rarity: 'epic',
    tags: ['pulse', 'starblade'],
    colorHex: '#F59E0B',
    colorNum: 0xf59e0b,
    unlockedByDefault: true,
    desc: '大尺寸星盘外圈巡航，高频强力弹开贴脸近战怪潮的核心武装。',
    lvDesc: [
      '1 座残影星盘外圈巡航，强力弹开近战怪',
      '增至 2 座星盘，体积与击退力提升',
      '耀金星盘强化，双盘高速覆盖外圈防线',
      '【Lv.4 中阶觉醒】增至 3 座星盘并周期震出小脉冲环',
      '星盘体积与击退力度大幅强化',
      '转速加快，冲击波冷却缩短',
      '伤害与震退范围显著提升',
      '【Lv.8 终极超武·电弧星盘阵】4 座霓虹电弧巨盘 + 高频全向震波！'
    ]
  },
  {
    id: 'reverb_pedal',
    name: '共鸣力场',
    category: '地面领域',
    rarity: 'rare',
    tags: ['pulse', 'aegis'],
    colorHex: '#A855F7',
    colorNum: 0xa855f7,
    unlockedByDefault: true,
    desc: '脚下脉动的星能共鸣力场，持续减速并震伤踏入范围的所有敌人。',
    lvDesc: [
      '脚下展开共鸣减速域持续震伤敌人',
      '力场范围扩大，跳伤频率加快',
      '减速与范围控制强化',
      '【Lv.4 中阶觉醒】双环共鸣域，附带更强外推击退',
      '领域半径继续扩大，持续输出提升',
      '高频脉冲震荡，压制贴身怪潮',
      '范围伤害与减速持续时间提升',
      '【Lv.8 终极超武·失真共鸣域】超大双环震荡领域 + 强力牵引减速！'
    ]
  },
  {
    id: 'spotlight_rig',
    name: '天穹审视光',
    category: '地面领域',
    rarity: 'epic',
    tags: ['pulse', 'rift'],
    colorHex: '#FF4D8D',
    colorNum: 0xff4d8d,
    unlockedByDefault: false,
    desc: '定时锁敌降下天穹审视光柱，灼烧并减速光圈内怪群。',
    lvDesc: [
      '降下 1 道天穹审视光持续灼烧减速',
      '光圈放大且冷却缩短',
      '同时降下 2 道审视光柱覆盖怪群',
      '【Lv.4 中阶觉醒】光柱消散时触发范围爆裂',
      '双光柱面积与持续灼烧伤害提升',
      '降下 3 道审视光柱交错压制',
      '爆裂伤害与减速压制大幅提升',
      '【Lv.8 终极超武·星穹圣辉阵】4 道巨型圣辉光柱，消散轰然必暴引爆！'
    ]
  },
  {
    id: 'arc_pedal',
    name: '裂隙雷弧',
    category: '连锁弹射',
    rarity: 'rare',
    tags: ['rift'],
    colorHex: '#38BDF8',
    colorNum: 0x38bdf8,
    unlockedByDefault: true,
    desc: '裂隙雷核自动向附近怪群释放高频雷弧，连续弹射清场。',
    lvDesc: [
      '释放雷弧在 4 名敌人间弹射',
      '冷却加快，弹射增至 5 名敌人',
      '雷弧加粗增伤，弹射 6 目标',
      '【Lv.4 中阶觉醒】双路雷弧同步放电，弹射 7 目标',
      '高频放电，每次命中附带电弧溅射',
      '弹射增至 8 目标压制怪潮',
      '雷弧伤害与暴击收益大幅提升',
      '【Lv.8 终极超武·超频雷暴网】三路超粗雷弧同步弹射 10 目标并爆裂！'
    ]
  },
  {
    id: 'amp_turret',
    name: '浮游星核炮',
    category: '连锁弹射',
    rarity: 'rare',
    tags: ['void'],
    colorHex: '#2DD4BF',
    colorNum: 0x2dd4bf,
    unlockedByDefault: true,
    desc: '独立浮游星核僚机自动发射高能星弹，命中后在敌群中反复弹跳。',
    lvDesc: [
      '1 座浮游星核发射 3 次弹跳星弹',
      '攻速与弹体体积提升，弹跳 4 次',
      '部署 2 座星核炮，星弹弹跳 5 次',
      '【Lv.4 中阶觉醒】星弹末段裂变双星飞弹',
      '双星核高频连射，弹跳 6 次',
      '部署 3 座浮游星核炮齐射',
      '星弹伤害与裂变范围大幅提升',
      '【Lv.8 终极超武·星核共振阵】4 座浮游炮齐射巨型星核弹，终弹爆裂散射！'
    ]
  },
  {
    id: 'sakiko_keys',
    name: '月蚀圣裁',
    category: '定点轰炸',
    rarity: 'legendary',
    tags: ['rift', 'pulse'],
    colorHex: '#60A5FA',
    colorNum: 0x60a5fa,
    unlockedByDefault: false,
    desc: '锁定怪潮高威胁目标，从天而降粗壮月蚀圣裁雷柱造成范围轰炸。',
    lvDesc: [
      '每轮定点降下 1 道范围月蚀雷柱',
      '每轮连降 2 道雷柱，范围扩大',
      '冷却缩短，雷柱爆发伤害提高',
      '【Lv.4 中阶觉醒】连降 3 道雷柱并附带 0.45 秒麻痹',
      '范围与震荡伤害继续提升',
      '每轮连降 4 道巨型圣裁雷柱',
      '高额对精英/首领轰炸压制',
      '【Lv.8 终极超武·终末圣裁】6 道必暴天罚雷柱 + 0.7 秒麻痹与灼热符文！'
    ]
  },
  {
    id: 'live_ticket',
    name: '异界星契',
    category: '定点轰炸',
    rarity: 'legendary',
    tags: ['aegis'],
    colorHex: '#F472B6',
    colorNum: 0xf472b6,
    unlockedByDefault: true,
    desc: '高空星契轨道炮锁定敌群，短暂瞄准后轰下高对比粉金贯通光束。',
    lvDesc: [
      '锁敌轰下 1 道高能星契光束',
      '双联星契齐射，光束更粗更痛',
      '瞄准与冷却时间缩短',
      '【Lv.4 中阶觉醒】轰击命中回复 6 点护盾并震退周边敌人',
      '3 道高能星契光束连续点名怪潮',
      '光束半径与伤害大幅增长',
      '蓄力加速，高频精准轰炸',
      '【Lv.8 终极超武·终焉星契炮】4 道超粗必暴粉金星轨炮 + 护盾震波！'
    ]
  },
  // ===== 新增 4 件手绘像素精灵进攻武备（强制使用 weapons_offensive_sheet.json） =====
  {
    id: 'astral_orb',
    name: '追踪星能球',
    category: '手绘进攻',
    rarity: 'rare',
    tags: ['void', 'pulse'],
    colorHex: '#38BDF8',
    colorNum: 0x38bdf8,
    spriteKey: 'astral_orb',
    unlockedByDefault: false,
    desc: '自动发射追踪星能球索敌打击，稳健清理游离与成群异界魔物。',
    lvDesc: [
      '发射 1 颗追踪星能球自动索敌打击',
      '冷却缩短，星能球移速与伤害提升',
      '齐射增至 2 颗追踪星能球',
      '【Lv.4 中阶觉醒】命中附带小型脉冲溅射波',
      '溅射范围扩大，齐射增至 3 颗',
      '追踪转向更敏捷，伤害大幅跃升',
      '齐射 4 颗高能星能球持续轰炸',
      '【Lv.8 终极超武·星核坍缩球】命中裂变 3 颗二次追踪微星核连续爆裂！'
    ]
  },
  {
    id: 'thrown_blade',
    name: '投掷星剑',
    category: '手绘进攻',
    rarity: 'rare',
    tags: ['starblade', 'rift'],
    colorHex: '#FF4D8D',
    colorNum: 0xff4d8d,
    spriteKey: 'thrown_blade',
    unlockedByDefault: false,
    desc: '向密集敌群高速掷出穿透星剑，切开潮水阵型。',
    lvDesc: [
      '掷出 1 柄穿透星剑（穿透 2 名敌人）',
      '投掷频率加快，穿透 +1',
      '同时掷出 2 柄星剑撕裂怪潮',
      '【Lv.4 中阶觉醒】穿透额外 +2 并附带星粉剑尾拖影',
      '同时掷出 3 柄大尺寸星剑',
      '弹速与暴击加成显著提高',
      '掷出 4 柄密集扇形星剑',
      '【Lv.8 终极超武·星陨剑雨】5 柄扇形齐射并在终点高速回旋二段斩！'
    ]
  },
  {
    id: 'prism_ricochet',
    name: '弹射棱镜',
    category: '手绘进攻',
    rarity: 'epic',
    tags: ['rift', 'starblade'],
    colorHex: '#A855F7',
    colorNum: 0xa855f7,
    spriteKey: 'prism_ricochet',
    unlockedByDefault: false,
    desc: '发射高能异界棱镜在敌群间高速折射弹跳，越密集越致命。',
    lvDesc: [
      '发射 1 枚弹射棱镜，在敌群间折射 3 次',
      '折射增至 4 次，弹道速度加快',
      '齐射 2 枚弹射棱镜交叉弹跳',
      '【Lv.4 中阶觉醒】弹射次数额外 +2 且额外 +18% 暴击率',
      '棱镜体积增大，每次折射增伤',
      '齐射 3 枚棱镜高密折返',
      '折射次数与暴击收益继续拔高',
      '【Lv.8 终极超武·碎镜雷网】每次折射点留存青紫电弧爆闪清扫周边！'
    ]
  },
  {
    id: 'orbit_swords',
    name: '浮游星刃',
    category: '手绘进攻',
    rarity: 'epic',
    tags: ['starblade', 'void'],
    colorHex: '#4ADE80',
    colorNum: 0x4ade80,
    spriteKey: 'orbit_swords',
    unlockedByDefault: false,
    desc: '翡翠浮游星刃环绕身侧护体，并主动锁定中近距敌人高速穿刺。',
    lvDesc: [
      '部署 2 柄浮游星刃环绕切击近身敌群',
      '增至 3 柄星刃，环绕半径与伤害提升',
      '切割频率提升，护身防线更稳',
      '【Lv.4 中阶觉醒】星刃可中距主动飞出高速穿刺索敌',
      '增至 4 柄星刃，穿刺冷却缩短',
      '星刃体积放大，穿刺伤害大幅跃升',
      '增至 5 柄浮游星刃频繁出击',
      '【Lv.8 终极超武·苍翠星翼】击杀刷新瞬发穿刺并留翡翠流光轨迹！'
    ]
  },
  {
    id: 'vital_thorns',
    name: '血晶荆棘环',
    category: '血槽武备',
    rarity: 'epic',
    tags: ['aegis', 'pulse'],
    colorHex: '#E11D48',
    colorNum: 0xe11d48,
    spriteKey: 'vital_thorns',
    unlockedByDefault: true,
    desc: '环绕主角的暗红晶棘环，伤害直接附加当前最大生命；受击时向周围爆射血晶刺。',
    lvDesc: [
      '血晶荆棘绕身切割，伤害附加最大生命×5.5%',
      '棘环体积与生命系数提升',
      '荆棘数量与击退继续提升',
      '【Lv.4 中阶觉醒】荆棘环扩大并附带更强击退',
      '生命附加系数与切割频率提升',
      '荆棘晶簇增多，血晶刺覆盖更广',
      '反伤倍率与范围继续提升',
      '【Lv.8 终极超武·猩红荆棘冠】受击或格挡触发全向血晶针刺超新星！'
    ]
  },
  {
    id: 'crimson_core',
    name: '赤星生命核',
    category: '血槽武备',
    rarity: 'epic',
    tags: ['pulse', 'aegis'],
    colorHex: '#F43F5E',
    colorNum: 0xf43f5e,
    spriteKey: 'crimson_core',
    unlockedByDefault: true,
    desc: '周期砸下重型生命冲击波，最大生命越高伤害与范围越大；累计承伤触发赤星核爆。',
    lvDesc: [
      '释放 1 重赤色生命震波，威力随最大生命增长',
      '冲击波伤害与范围提升',
      '触发间隔缩短，范围继续提升',
      '【Lv.4 中阶觉醒】附带第二重延迟生命震波',
      '最大生命伤害系数提高',
      '冲击波扩大并附加更强击退',
      '触发频率与核爆充能效率提升',
      '【Lv.8 终极超武·赤星核爆】每累计承受/格挡伤害自动触发巨型赤金核爆！'
    ]
  }
]

export function findWeapon(id: string): WeaponDef | undefined {
  return WEAPONS.find((w) => w.id === id)
}

export const RESTRICTED_BLOOD_WEAPON_IDS = ['vital_thorns', 'crimson_core'] as const
export function isWeaponAvailableForRun(w: WeaponDef, ignoreProgressionUnlock = false): boolean {
  // 血槽武备是每日「血牛试炼」等规则的开局专属赠礼，永不由常规三选一/商店货架随机刷出。
  if ((RESTRICTED_BLOOD_WEAPON_IDS as readonly string[]).includes(w.id)) return false
  return ignoreProgressionUnlock || ALL_WEAPONS_OPEN_FOR_PLAYTEST || progression.isWeaponUnlocked(w.id, w.unlockedByDefault)
}

export function getWeaponUnlockHint(weaponId: string): string {
  const src = WEAPON_UNLOCK_MAP[weaponId]
  if (!src) return '初始默认解锁'
  return `在「角色养成」中点亮 ${src.heroName} 第 2 层天赋解锁`
}

/** 武装视觉与判定体积缩放（自然成长 × 祝福倍率，严格封顶 LIMITS.MAX_WEAPON_SCALE = 3.2×） */
export function weaponSizeScale(lv: number, sizeBonusMul = 1): number {
  const base = 1 + Math.max(0, lv - 1) * 0.14
  return Math.min(LIMITS.MAX_WEAPON_SCALE, base * Math.max(0.5, sizeBonusMul))
}
