import { STORAGE_KEYS } from '../data/config'
import { CHARS, type CharId } from '../data/characters'
import type { ShopTier } from '../data/items'
import { backupCorruptStorage, isPlainRecord } from './storageSafety'

export interface GearBonusState {
  dmgBonus: number
  atkSpdBonus: number
  moveBonus: number
  critBonus: number
  critDmgBonus: number
  chargeBonus: number
  pickupRange: number
  nextTempShield: number
  lifestealBonus: number
  killHealBonus: number
  regenBonus: number
  weaponCdBonus?: number
  weaponSizeBonus?: number
  nextOverclockSec?: number
}

export interface ShopItemState {
  kind: 'weapon' | 'gear' | 'supply' | 'pact'
  id: string
  icon: string
  tier: ShopTier
  catLabel: string
  name: string
  desc: string
  tags?: string[]
  stat?: string
  supplyKind?: 'heal' | 'fullheal' | 'tempShield' | 'overclock'
  val?: number
  price: number
  sold: boolean
  locked: boolean
  hookBadge?: string
  pactDownside?: string
}

export interface EquippedRelic {
  id: string
  lv: number
}

export interface SavePayloadV2 {
  saveVersion: number
  savedAt: number
  charId: CharId
  chapterId?: string
  stageNum: number
  mode: 'normal' | 'hard' | 'endless'
  inShop: boolean
  isPactShop?: boolean
  /** 普通对局的本局种子（SC-XXXXXXXX），旧存档缺省时恢复会自动补一枚 */
  runSeed?: string
  score: number
  gold: number
  kills: number
  runElapsed: number
  hp: number
  maxHp: number
  shield: number
  energy: number
  ultCdRemain?: number
  ultMaxCd?: number
  level: number
  xp: number
  boons: Record<string, number>
  pacts?: string[]
  runThemePacks?: string[]
  relics: EquippedRelic[]
  gearBonuses: GearBonusState
  damageStats: Record<string, number>
  shopItems: (ShopItemState | null)[]
  shopLockedMemory: (ShopItemState | null)[]
  shopRefreshCount: number
}

export function createEmptyGearBonuses(): GearBonusState {
  return {
    dmgBonus: 0,
    atkSpdBonus: 0,
    moveBonus: 0,
    critBonus: 0,
    critDmgBonus: 0,
    chargeBonus: 0,
    pickupRange: 0,
    nextTempShield: 0,
    lifestealBonus: 0,
    killHealBonus: 0,
    regenBonus: 0,
    weaponCdBonus: 0,
    weaponSizeBonus: 0,
    nextOverclockSec: 0
  }
}

export function saveRunPayload(payload: SavePayloadV2): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SAVE, JSON.stringify(payload))
  } catch {
    // storage quota ignored
  }
}

export function loadRunPayload(): SavePayloadV2 | null {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(STORAGE_KEYS.SAVE)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (!isPlainRecord(parsed)) {
      backupCorruptStorage(STORAGE_KEYS.SAVE, raw, 'run payload root is not an object')
      return null
    }
    const d = parsed as Partial<SavePayloadV2>
    if (
      d.saveVersion !== STORAGE_KEYS.SAVE_VERSION ||
      typeof d.charId !== 'string' || !CHARS[d.charId] ||
      typeof d.stageNum !== 'number' || !Number.isFinite(d.stageNum) || d.stageNum < 1 ||
      !Array.isArray(d.relics) || !isPlainRecord(d.boons) || !Array.isArray(d.shopItems) || !isPlainRecord(d.gearBonuses)
    ) {
      backupCorruptStorage(STORAGE_KEYS.SAVE, raw, 'run payload shape is invalid')
      return null
    }
    return d as SavePayloadV2
  } catch {
    if (raw) backupCorruptStorage(STORAGE_KEYS.SAVE, raw, 'run payload JSON parse failed')
    return null
  }
}

export function clearRunPayload(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.SAVE)
  } catch {
    // ignore
  }
}
