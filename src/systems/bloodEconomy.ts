/** V3 血牛流纯函数：伤害、反伤、溢出护盾与上限规则集中在此，便于独立验算。 */
export const BLOOD_MAX_REDUCTION = 0.45
export const PICKUP_BONUS_CAP = 0.40
export const SHOP_HARDCORE_EXTRA = 1.24

export type BloodCurseId =
  | 'pact_shatter_star'
  | 'pact_horde_fuse'
  | 'pact_glass_edge'
  | 'pact_lone_star'
  | 'pact_void_overclock'
  | 'pact_greed_prism'
  | 'pact_blood_oath'
  | 'pact_burn_life'
  | 'pact_blind_fury'
  | 'pact_doom_wheel'

export const BLOOD_CURSE_PENALTY: Record<string, number> = {
  pact_shatter_star: 0.28,
  pact_horde_fuse: 0.32,
  pact_glass_edge: 0.45,
  pact_lone_star: 0.25,
  pact_void_overclock: 0.38,
  pact_greed_prism: 0.24
}

/** 每 20 最大生命 +3.5%/级，受血祭圣约 +35% 放大。 */
export function vitalPowerBonus(maxHp: number, level: number, bloodOath: boolean): number {
  if (level <= 0) return 0
  return Math.floor(Math.max(0, maxHp) / 20) * 0.035 * level * (bloodOath ? 1.35 : 1)
}

/** 每 40 最大生命 +3.5%/级，最终体积仍由 LIMITS.MAX_WEAPON_SCALE 封底。 */
export function titanScaleBonus(maxHp: number, level: number): number {
  return level > 0 ? Math.floor(Math.max(0, maxHp) / 40) * 0.035 * level : 0
}

export function heavyFrameReduction(level: number): number {
  return Math.min(BLOOD_MAX_REDUCTION, Math.max(0, level) * 0.05)
}

/** 血晶荆棘：基础 + 最大生命×系数（每级提高系数），Lv.8 再获得超新星倍率。 */
export function vitalThornDamage(maxHp: number, level: number, bloodOath: boolean): number {
  const coefficient = 0.055 + Math.max(0, level - 1) * 0.009
  return Math.max(0, maxHp) * coefficient * (bloodOath ? 1.35 : 1)
}

/** 赤星生命核：伤害与范围均随最大生命增长，返回已应用全局 3.2× 上限的倍率。 */
export function crimsonCoreProfile(maxHp: number, level: number, sizeMul: number, bloodOath: boolean): { damage: number; radiusMul: number } {
  const hp = Math.max(0, maxHp)
  const lv = Math.max(1, level)
  const baseRadius = 1 + Math.min(1.35, hp / 420) + Math.max(0, lv - 1) * 0.015
  const damage = (hp * (0.085 + lv * 0.012) + 18 + lv * 9) * (bloodOath ? 1.35 : 1)
  return { damage, radiusMul: Math.min(3.2, baseRadius * Math.max(0.5, sizeMul)) }
}

/** 厚甲荆棘：100% 最大生命比例反伤，每级 +22%，内置 CD 由控制器执行。 */
export function thornReboundDamage(maxHp: number, level: number, bloodOath: boolean): number {
  return Math.max(0, maxHp) * (1 + Math.max(0, level - 1) * 0.22) * (bloodOath ? 1.35 : 1)
}

export function overhealShield(overheal: number, level: number): number {
  return Math.max(0, overheal) * 1.5 * Math.max(0, level)
}

export function eternalEmberGain(level: number): number {
  return Math.max(0, level) * 12
}

export function isAtGlobalCap(id: string, level: number, ctx: { pickupPct: number; regenStacks: number; sizeMul: number; weaponRate: number; heavyReduction: number }): boolean {
  if (level >= 10) return true
  if (id === 'pickup' || id === 'ch_tide_gather') return ctx.pickupPct >= PICKUP_BONUS_CAP + 1e-6
  if (id === 'regen') return ctx.regenStacks >= 2
  if (id === 'weapon_size' || id === 'titan_scale' || id === 'b_titan_scale') return ctx.sizeMul >= 3.2
  if (id === 'weapon_cd' || id === 'ch_neon_cd' || id === 'ch_corridor_pace') return ctx.weaponRate >= 4.0 - 1e-6
  if (id === 'b_heavy_frame') return ctx.heavyReduction >= BLOOD_MAX_REDUCTION
  return false
}

export function earlyStageGoldMul(stageNum: number, mode: string): number {
  return mode === 'normal' && stageNum >= 1 && stageNum <= 3 ? 1.5 : 1
}

export function hardcoreMonsterMul(stageNum: number, mode: string): number {
  return (mode === 'hard' || stageNum >= 16) ? 1.4 : 1
}

/** 裂隙处决改为按当前生命重创：普通怪实打实是当前生命的 80%，首领只吃 12%。 */
export function riftExecutionDamage(currentHp: number, eliteOrBoss: boolean): number {
  return Math.max(1, currentHp * (eliteOrBoss ? 0.12 : 0.80))
}
