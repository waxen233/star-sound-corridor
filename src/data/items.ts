import type { ChapterId } from './stagesRegistry'

export type BoonRarity = 'common' | 'rare' | 'legendary'
export type ShopTier = 'white' | 'blue' | 'purple' | 'gold'
export type ThemePackId = 'terrain' | 'gambler' | 'combo'
export type BoonPoolLayer = 'base' | 'chapter' | 'theme'

export interface BoonDef {
  id: string
  name: string
  rarity: BoonRarity
  layer: BoonPoolLayer
  themePack?: ThemePackId
  icon?: string
  maxStacks?: number
  desc: string
}

export interface ThemePackDef {
  id: ThemePackId
  name: string
  desc: string
  boons: BoonDef[]
}

export interface GearCardDef {
  id: string
  icon: string
  name: string
  stat:
    | 'pickupRange'
    | 'dmgBonus'
    | 'atkSpdBonus'
    | 'moveBonus'
    | 'critBonus'
    | 'maxHpBonus'
    | 'weaponCdBonus'
    | 'weaponSizeBonus'
    | 'allBonus'
  val: number
  basePrice: number
  tier: ShopTier
  desc: string
}

export interface SupplyCardDef {
  id: string
  icon: string
  name: string
  kind: 'heal' | 'fullheal' | 'tempShield' | 'overclock'
  val: number
  basePrice: number
  tier: ShopTier
  desc: string
}

export interface PactCardDef {
  id: string
  icon: string
  name: string
  price: number
  upside: string
  downside: string
  desc: string
}

// ===== 第一层：常驻基础池（15 张，每局必在；严格零吸血、零大招减 CD） =====
export const BASE_BOONS: BoonDef[] = [
  { id: 'might', name: '强音共鸣', rarity: 'common', layer: 'base', icon: 'might', desc: '主角普攻与全部武装伤害 +14%' },
  { id: 'haste', name: '疾弦节拍', rarity: 'common', layer: 'base', icon: 'haste', desc: '主角普攻速度 +14%' },
  { id: 'weapon_cd', name: '武装超频', rarity: 'rare', layer: 'base', icon: 'weapon_cd', desc: '全部武装触发冷却 -12%（可叠加，下限 0.25 秒）' },
  { id: 'weapon_size', name: '广域扩增', rarity: 'rare', layer: 'base', icon: 'weapon_size', desc: '武装生效体积与范围 +14%（可叠加，上限 3.2×）' },
  { id: 'agility', name: '轻盈步法', rarity: 'common', layer: 'base', icon: 'agility', desc: '移动速度 +9%，闪避冷却 -10%' },
  { id: 'pickup', name: '引力调音台', rarity: 'common', layer: 'base', icon: 'pickup', desc: '金币与星屑拾取范围永久扩大 +42' },
  { id: 'crit', name: '暴击狂想', rarity: 'rare', layer: 'base', icon: 'crit', desc: '暴击率 +10%，暴击伤害 +22%' },
  { id: 'vitality', name: '暖光余韵', rarity: 'common', layer: 'base', icon: 'vitality', desc: '最大生命 +18 并立即回复 20 点生命' },
  { id: 'aegis', name: '月影护盾', rarity: 'rare', layer: 'base', icon: 'aegis', desc: '立即获得 22 点护盾，每关开局补充 22 盾（上限 50% 最大生命）' },
  { id: 'regen', name: '余音微光', rarity: 'rare', layer: 'base', icon: 'regen', maxStacks: 2, desc: '最大生命 +8，每 10 秒回复 3 点生命（最多 2 层）' },
  { id: 'syn_starblade', name: '星刃铭纹', rarity: 'common', layer: 'base', icon: 'thrown_blade', desc: '星刃类武装伤害 +16%，投射物弹速 +12%' },
  { id: 'syn_pulse', name: '脉冲共振', rarity: 'common', layer: 'base', icon: 'reverb_pedal', desc: '脉冲类武装伤害 +16%，击退力度 +18%' },
  { id: 'syn_void', name: '虚空回响', rarity: 'common', layer: 'base', icon: 'astral_orb', desc: '虚空类武装伤害 +16%，追踪与穿刺频率 +12%' },
  { id: 'syn_rift', name: '裂隙增幅', rarity: 'common', layer: 'base', icon: 'prism_ricochet', desc: '裂隙类武装伤害 +16%，暴击率 +6%' },
  { id: 'syn_aegis', name: '御守祝祷', rarity: 'common', layer: 'base', icon: 'aegis', desc: '护盾承伤时反震周边敌人，闪避冷却 -8%' }
]

// ===== 第二层：章节专属池（每章自动投入 4 张） =====
const CHAPTER_BUCKET_TERRAIN: BoonDef[] = [
  { id: 'ch_wall_impact', name: '深渊壁撞', rarity: 'rare', layer: 'chapter', icon: 'terrain', desc: '击退力度 +22%，敌人撞墙额外受到 12% 生命伤害' },
  { id: 'ch_zone_execute', name: '冰渊绝杀', rarity: 'rare', layer: 'chapter', icon: 'terrain', desc: '对减速或眩晕敌人造成伤害 +25%' },
  { id: 'ch_tide_gather', name: '奇点潮汐', rarity: 'common', layer: 'chapter', icon: 'weapon_size', desc: '武装体积 +10%，拾取范围 +30' },
  { id: 'ch_frost_step', name: '霜镜滑步', rarity: 'common', layer: 'chapter', icon: 'agility', desc: '闪避后 2 秒内移速 +18%、暴击率 +10%' }
]

const CHAPTER_BUCKET_OVERCLOCK: BoonDef[] = [
  { id: 'ch_neon_cd', name: '霓虹超频', rarity: 'rare', layer: 'chapter', icon: 'weapon_cd', desc: '武装触发冷却 -10%，连击 ≥50 时额外 -6%' },
  { id: 'ch_clock_surge', name: '钟摆节拍', rarity: 'common', layer: 'chapter', icon: 'combo', desc: '每 30 连击主角攻速 +5%（上限 +30%）' },
  { id: 'ch_step_spark', name: '数据电弧', rarity: 'rare', layer: 'chapter', icon: 'arc_pedal', desc: '闪避时向最近 3 名敌人释放追踪电弧' },
  { id: 'ch_tempo_guard', name: '齿轮护幕', rarity: 'common', layer: 'chapter', icon: 'aegis', desc: '每累计击杀 40 名敌人补充 10 点护盾（受 50% 上限约束）' }
]

const CHAPTER_BUCKET_GAMBLER: BoonDef[] = [
  { id: 'ch_mirror_split', name: '折射残影', rarity: 'rare', layer: 'chapter', icon: 'prism_ricochet', desc: '投射物额外 +1 弹射或穿透，暴击率 +6%' },
  { id: 'ch_sand_jackpot', name: '日蚀豪赌', rarity: 'rare', layer: 'chapter', icon: 'dice', desc: '精英与首领掉落金币 +40%，暴击伤害 +25%' },
  { id: 'ch_tome_crit', name: '秘典暴裂', rarity: 'common', layer: 'chapter', icon: 'crit', desc: '暴击时有 30% 概率引发小型范围爆闪' },
  { id: 'ch_mirage_dash', name: '幻镜身法', rarity: 'common', layer: 'chapter', icon: 'agility', desc: '闪避冷却 -12%，极限闪避额外返还 5 金币' }
]

const CHAPTER_BUCKET_BALANCED: BoonDef[] = [
  { id: 'ch_star_link', name: '星廊联奏', rarity: 'rare', layer: 'chapter', icon: 'overdrive', desc: '每激活 1 项 2/4 流派协同，全伤害 +10%' },
  { id: 'ch_bloom_ward', name: '翡翠护佑', rarity: 'common', layer: 'chapter', icon: 'vitality', desc: '最大生命 +15，场地血球回复量 +35%' },
  { id: 'ch_corridor_pace', name: '星尘疾行', rarity: 'common', layer: 'chapter', icon: 'haste', desc: '移速 +8%，全部武装冷却 -8%' },
  { id: 'ch_star_amplify', name: '星辉扩域', rarity: 'rare', layer: 'chapter', icon: 'weapon_size', desc: '武装体积 +12%，普攻伤害 +12%' }
]

export function getChapterBoons(chapterId: ChapterId): BoonDef[] {
  if (
    chapterId === 'stage_02_abyss_jellyfish' ||
    chapterId === 'stage_05_mirror_glacier' ||
    chapterId === 'stage_10_pale_singularity'
  ) {
    return CHAPTER_BUCKET_TERRAIN
  }
  if (chapterId === 'stage_04_neon_datascape' || chapterId === 'stage_06_crimson_clocktower') {
    return CHAPTER_BUCKET_OVERCLOCK
  }
  if (
    chapterId === 'stage_07_inverted_library' ||
    chapterId === 'stage_08_eclipse_desert' ||
    chapterId === 'stage_09_shattered_mirrors'
  ) {
    return CHAPTER_BUCKET_GAMBLER
  }
  return CHAPTER_BUCKET_BALANCED
}

// ===== 第三层：单局随机异象池（3 大主题包，每局随机抽取 2 包投入） =====
export const THEME_PACKS: Record<ThemePackId, ThemePackDef> = {
  terrain: {
    id: 'terrain',
    name: '地形杀',
    desc: '边界撞墙粉碎、机制区处决与向心聚怪',
    boons: [
      { id: 't_wall_crush', name: '边界粉碎', rarity: 'rare', layer: 'theme', themePack: 'terrain', icon: 'terrain', desc: '敌人被击退撞上边界光墙，受到 18% 最大生命伤害并眩晕 0.8 秒' },
      { id: 't_rift_exec', name: '裂隙处决', rarity: 'rare', layer: 'theme', themePack: 'terrain', icon: 'terrain', desc: '场地机制区/力场内敌人承伤 +45%，血量低于 20% 直接斩杀（非首领）' },
      { id: 't_gravity_pull', name: '引力牵引', rarity: 'common', layer: 'theme', themePack: 'terrain', icon: 'weapon_size', desc: '范围爆炸与法阵命中时向中心聚怪，范围 +10%' },
      { id: 't_edge_shock', name: '边缘震荡', rarity: 'common', layer: 'theme', themePack: 'terrain', icon: 'terrain', desc: '贴近舞台边缘闪避时向场内轰出强力击退冲击波' }
    ]
  },
  gambler: {
    id: 'gambler',
    name: '星运猎手',
    desc: '精英悬赏、绝境爆发与暴击追伤（奇异赌博移至代价商铺）',
    boons: [
      { id: 'g_elite_bounty', name: '精英悬赏', rarity: 'rare', layer: 'theme', themePack: 'gambler', icon: 'dice', desc: '对精英与首领伤害 +20%，击杀精英额外掉金 +25%' },
      { id: 'g_clutch_fury', name: '绝境反击', rarity: 'rare', layer: 'theme', themePack: 'gambler', icon: 'crit', desc: '生命低于 50% 时全伤 +22%、闪避冷却 -15%' },
      { id: 'g_crit_echo', name: '锋芒追伤', rarity: 'common', layer: 'theme', themePack: 'gambler', icon: 'crit', desc: '暴击率 +7%，暴击后 2 秒内移速 +10%' },
      { id: 'g_gold_edge', name: '金辉利刃', rarity: 'common', layer: 'theme', themePack: 'gambler', icon: 'might', desc: '每持有 100 金币全伤 +3%（上限 +24%）' }
    ]
  },
  combo: {
    id: 'combo',
    name: '连击叠浪',
    desc: '高连击叠伤扩域、百连狂热与断连保底',
    boons: [
      { id: 'c_tempo_wave', name: '节拍叠浪', rarity: 'rare', layer: 'theme', themePack: 'combo', icon: 'combo', desc: '每 25 连击全武装伤 +6%、体积 +3%（上限 300 连，受击断连清零）' },
      { id: 'c_hundred_fever', name: '百连狂热', rarity: 'legendary', layer: 'theme', themePack: 'combo', icon: 'combo', desc: '≥100 连击全武装触发频率 +25%，每满 100 连触发全屏星尘震荡' },
      { id: 'c_last_stand', name: '孤注连斩', rarity: 'rare', layer: 'theme', themePack: 'combo', icon: 'combo', desc: '受击断连瞬发 1 秒无敌震退周边怪群，并保留 30% 连击数' },
      { id: 'c_combo_linger', name: '连击余韵', rarity: 'common', layer: 'theme', themePack: 'combo', icon: 'combo', desc: '受击提供 2.5 秒断连宽限窗口，且 ≥50 连暴击伤害 +30%' }
    ]
  }
}

/** V3 血牛流专属祝福：不设 maxStacks，控制器统一封顶 Lv.10。 */
export const BLOOD_BOONS: BoonDef[] = [
  { id: 'b_heavy_frame', name: '重装体魄', rarity: 'rare', layer: 'base', icon: 'aegis', desc: '最大生命 +35，减伤 +5%/级（上限45%），移速 -2%/级' },
  { id: 'b_vital_power', name: '生命转化', rarity: 'rare', layer: 'base', icon: 'might', desc: '每 20 最大生命使主角与全武装伤害 +3.5%/级' },
  { id: 'b_titan_scale', name: '巨象压迫', rarity: 'rare', layer: 'base', icon: 'weapon_size', desc: '每 40 最大生命使全武装体积与范围 +3.5%/级（上限3.2×）' },
  { id: 'b_thorn_rebound', name: '厚甲荆棘', rarity: 'rare', layer: 'base', icon: 'aegis', desc: '受击向周围释放最大生命×100%/级的震荡反伤（1.2s冷却）' },
  { id: 'b_overheal_shield', name: '生机溢出', rarity: 'rare', layer: 'base', icon: 'vitality', desc: '溢出治疗的 150%/级 转化为护盾（仍受50%生命上限约束）' },
  { id: 'b_eternal_ember', name: '薪火长生', rarity: 'rare', layer: 'base', icon: 'regen', desc: '每通关 1 关永久增加 +12/级 最大生命并立即回复等量生命' }
]

export const ALL_BOONS: BoonDef[] = [
  ...BASE_BOONS,
  ...BLOOD_BOONS,
  ...CHAPTER_BUCKET_TERRAIN,
  ...CHAPTER_BUCKET_OVERCLOCK,
  ...CHAPTER_BUCKET_GAMBLER,
  ...CHAPTER_BUCKET_BALANCED,
  ...THEME_PACKS.terrain.boons,
  ...THEME_PACKS.gambler.boons,
  ...THEME_PACKS.combo.boons
]

/** 兼容旧引用 */
export const BOONS: BoonDef[] = ALL_BOONS

export function findBoon(id: string): BoonDef | undefined {
  return ALL_BOONS.find((b) => b.id === id)
}

export function buildRunBoonPool(chapterId: ChapterId, activeThemePacks: ThemePackId[]): BoonDef[] {
  const pool: BoonDef[] = [...BASE_BOONS, ...BLOOD_BOONS, ...getChapterBoons(chapterId)]
  for (const tp of activeThemePacks) {
    const def = THEME_PACKS[tp]
    if (def) pool.push(...def.boons)
  }
  return pool
}

export const GEAR_CARDS: GearCardDef[] = [
  { id: 'gear_pickup', icon: 'pickup', name: '引力星纹匣', stat: 'pickupRange', val: 42, basePrice: 25, tier: 'white', desc: '拾取范围永久扩大，轻松收割金币、星屑与星辉结晶' },
  { id: 'gear_dmg', icon: 'might', name: '裂隙增幅晶核', stat: 'dmgBonus', val: 0.14, basePrice: 45, tier: 'blue', desc: '全部攻击与武装伤害永久 +14%' },
  { id: 'gear_spd', icon: 'haste', name: '时序加速摆轮', stat: 'atkSpdBonus', val: 0.12, basePrice: 45, tier: 'blue', desc: '主角攻速永久 +12%' },
  { id: 'gear_wcd', icon: 'weapon_cd', name: '脉冲时钟晶振', stat: 'weaponCdBonus', val: 0.10, basePrice: 75, tier: 'purple', desc: '全部武装触发冷却永久 -10%（下限 0.25s）' },
  { id: 'gear_wsize', icon: 'weapon_size', name: '星域扩幅棱镜', stat: 'weaponSizeBonus', val: 0.14, basePrice: 45, tier: 'blue', desc: '全部武装生效体积与范围永久 +14%（上限 3.2×）' },
  { id: 'gear_move', icon: 'agility', name: '虚空疾行战靴', stat: 'moveBonus', val: 0.10, basePrice: 25, tier: 'white', desc: '移动速度永久 +10%，闪避冷却 -8%' },
  { id: 'gear_crit', icon: 'crit', name: '星陨锋芒印记', stat: 'critBonus', val: 0.10, basePrice: 75, tier: 'purple', desc: '暴击率永久 +10%，暴击伤害 +18%' },
  { id: 'gear_hp', icon: 'vitality', name: '圣辉护心符文', stat: 'maxHpBonus', val: 22, basePrice: 25, tier: 'white', desc: '最大生命 +22 并立即回复 22 点生命' },
  { id: 'gear_master', icon: 'overdrive', name: '太古星盘核心', stat: 'allBonus', val: 1, basePrice: 125, tier: 'gold', desc: '全伤 +16%、攻速 +12%、暴击 +8%、武装体积 +10%' }
]

export const SUPPLY_CARDS: SupplyCardDef[] = [
  { id: 'sup_heal', icon: 'vitality', name: '抹茶救急芭菲', kind: 'heal', val: 35, basePrice: 25, tier: 'white', desc: '立即回复 35 点生命值' },
  { id: 'sup_full', icon: 'vitality', name: '全员庆功便当', kind: 'fullheal', val: 100, basePrice: 75, tier: 'purple', desc: '生命回满，并额外获得 +10 最大生命' },
  { id: 'sup_shield', icon: 'aegis', name: '星幕临时护盾', kind: 'tempShield', val: 36, basePrice: 45, tier: 'blue', desc: '立即并确保下一关开局拥有 36 点额外护盾（上限 50% 生命）' },
  { id: 'sup_overclock', icon: 'weapon_cd', name: '星能超频试剂', kind: 'overclock', val: 12, basePrice: 45, tier: 'blue', desc: '下一关开场 12 秒全武装触发频率 +25%（不影响大招冷却）' }
]

// ===== 异界代价商铺：10 张双刃剑契约与非黑即白真赌狗卡 =====
export const PACT_CARDS: PactCardDef[] = [
  {
    id: 'pact_shatter_star',
    icon: 'pact',
    name: '碎星契约',
    price: 75,
    upside: '全部武装伤害 +42%',
    downside: '最大生命上限 -28%',
    desc: '【契约】全部武装伤害 +42%；【代价】最大生命上限永久 -28%'
  },
  {
    id: 'pact_horde_fuse',
    icon: 'pact',
    name: '狂潮引信',
    price: 45,
    upside: '金币收益 +45%、武装冷却 -12%',
    downside: '怪物血量与刷新密度 +32%',
    desc: '【契约】金币收益 +45%、武装冷却 -12%；【代价】敌怪血量与刷怪密度 +32%'
  },
  {
    id: 'pact_glass_edge',
    icon: 'pact',
    name: '玻璃锋芒',
    price: 75,
    upside: '暴击率 +20%、暴击伤害 +45%',
    downside: '自身承受伤害 +45%',
    desc: '【契约】暴击率 +20%、暴击伤害 +45%；【代价】自身受到的所有伤害 +45%'
  },
  {
    id: 'pact_lone_star',
    icon: 'pact',
    name: '孤星独行',
    price: 45,
    upside: '普攻与当前武装伤害 +35%',
    downside: '锁定武装槽位，商店刷新费用 +25%',
    desc: '【契约】普攻与当前武装伤害 +35%；【代价】锁定武装槽位（已装备武装仍可升至 Lv.8），商店刷新费用 +25%'
  },
  {
    id: 'pact_void_overclock',
    icon: 'pact',
    name: '虚空超频',
    price: 75,
    upside: '武装频率 +28%、体积 +18%',
    downside: '闪避冷却 +38%',
    desc: '【契约】武装触发频率 +28%、体积 +18%；【代价】闪避冷却延长 +38%'
  },
  {
    id: 'pact_greed_prism',
    icon: 'pact',
    name: '贪婪棱镜',
    price: 25,
    upside: '立即获 120 金币、精英双倍掉金',
    downside: '敌怪移速 +24%',
    desc: '【契约】立即获得 120 金币且精英双倍掉金；【代价】全体敌怪移速 +24%'
  },
  {
    id: 'pact_two_coin',
    icon: 'dice',
    name: '双面硬币',
    price: 45,
    upside: '每关 50% 掷出正面：本关全伤 +50%',
    downside: '50% 掷出反面：本关承伤 +40% 且移速 -15%',
    desc: '【真赌博】每关开局掷币：50% 全伤 +50%；50% 本关承伤 +40% 且移速 -15%'
  },
  {
    id: 'pact_fate_dice',
    icon: 'dice',
    name: '命运骰子',
    price: 75,
    upside: '暴击 50% 打出 3.8× 超大金字暴击',
    downside: '50% 暴击失效仅造成 0.25× 刮痧',
    desc: '【真赌博】每次暴击掷骰：50% 触发 3.8× 超大金字暴击；50% 暴击失效仅造成 0.25× 伤害'
  },
  {
    id: 'pact_star_box',
    icon: 'dice',
    name: '星界盲盒',
    price: 45,
    upside: '过关随机 1 件已装备武装 +1 级',
    downside: '强制扣除当前 35% 金币，25% 概率本关最大生命 -15%',
    desc: '【真赌博】过关随机 1 件武装 +1 级；【代价】扣除 35% 金币，且 25% 概率本关最大生命 -15%'
  },
  {
    id: 'pact_blood_oath',
    icon: 'pact',
    name: '血祭圣约',
    price: 75,
    upside: '最大生命 +45%，反伤与生命转化伤害 +35%',
    downside: '移速 -18%，闪避无敌帧 -30%',
    desc: '【契约】最大生命 +45%，反伤与生命转化伤害 +35%；【代价】移速 -18%，闪避无敌帧缩短 30%'
  },
  {
    id: 'pact_burn_life',
    icon: 'pact',
    name: '折寿超载',
    price: 75,
    upside: '全武装频率 +35%，暴击伤害 +40%',
    downside: '每 8 秒流失 4% 当前生命（最低留 1 血）',
    desc: '【契约】全武装频率 +35%，暴伤 +40%；【代价】每 8 秒流失 4% 当前生命（最低留 1 血）'
  },
  {
    id: 'pact_blind_fury',
    icon: 'pact',
    name: '盲目狂怒',
    price: 75,
    upside: '全伤害 +55%',
    downside: '拾取范围 -35%，每关商店少 1 个商品槽',
    desc: '【契约】全伤害 +55%；【代价】拾取范围 -35%，每关商店少 1 个商品槽'
  },
  {
    id: 'pact_doom_wheel',
    icon: 'dice',
    name: '厄运轮盘',
    price: 45,
    upside: '立即随机使 2 件已装备武装 +1 级',
    downside: '精英出现率 +20%，首领血量 +35%',
    desc: '【真赌博】立即随机使 2 件已装备武装 +1 级；【代价】精英出现率额外 +20%，首领血量 +35%'
  },
  {
    id: 'pact_sky_miracle',
    icon: 'dice',
    name: '天降奇观',
    price: 45,
    upside: '击杀 1% 概率引爆星陨清扫附近敌群',
    downside: '触发时消耗 10% 护盾并激怒周边敌怪移速 +15%',
    desc: '【真赌博】击杀 1% 概率召唤星陨清扫敌群；【代价】消耗护盾并激怒周边敌怪加速 3 秒'
  }
]

export const TIER_LABEL: Record<ShopTier, string> = {
  white: '普通',
  blue: '稀有',
  purple: '史诗',
  gold: '传说'
}

export const RARITY_LABEL: Record<BoonRarity, string> = {
  common: '普通',
  rare: '稀有',
  legendary: '传说'
}
