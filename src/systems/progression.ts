import type { CharId } from '../data/characters'
import { ALL_TALENT_NODES, computeHeroTalentBonuses, getHeroTalentTree, type HeroTalentBonuses } from '../data/talents'

export type GradeStamp = 'A' | 'S' | 'SS' | 'SSS'

export interface ChapterClearRecord {
  bestStage: number
  cleared: boolean
  bestGrade?: GradeStamp
}

export interface ProgressionData {
  unlockedChapters: string[]
  unlockedHeroes: CharId[]
  chapterRecords: Record<string, ChapterClearRecord>
  endlessUnlocked: boolean
  /** 永久局外货币：星辉结晶（受 isDebugRun 严格隔离） */
  starCrystals: number
  /** 每位角色独立已激活天赋节点 ID 列表 */
  unlockedTalents: Record<string, string[]>
  /** 通过角色天赋树全局解锁的武备 ID 列表 */
  unlockedWeapons: string[]
}

const PROG_KEY = 'star-corridor-v5-progression'
const GRADE_RANK: Record<GradeStamp, number> = { A: 1, S: 2, SS: 3, SSS: 4 }

const ALL_CHAPTER_IDS = [
  'stage_01_starlight_corridor',
  'stage_02_abyss_jellyfish',
  'stage_03_emerald_ruins',
  'stage_04_neon_datascape',
  'stage_05_mirror_glacier',
  'stage_06_crimson_clocktower',
  'stage_07_inverted_library',
  'stage_08_eclipse_desert',
  'stage_09_shattered_mirrors',
  'stage_10_pale_singularity'
]

const ALL_HERO_IDS: CharId[] = [
  'anon',
  'mutsumi',
  'sakiko',
  'tomori',
  'soyo',
  'taki',
  'raana',
  'uika',
  'umiri',
  'nyamu'
]

const ALL_TALENT_UNLOCKABLE_WEAPONS = [
  'thrown_blade',
  'orbit_swords',
  'sakiko_keys',
  'astral_orb',
  'prism_ricochet',
  'spotlight_rig'
]

function createDefaultProgression(): ProgressionData {
  return {
    unlockedChapters: ['stage_01_starlight_corridor'],
    unlockedHeroes: ['anon', 'mutsumi', 'sakiko'],
    chapterRecords: {},
    endlessUnlocked: false,
    starCrystals: 0,
    unlockedTalents: {},
    unlockedWeapons: []
  }
}

class ProgressionStore {
  private data: ProgressionData
  /** 调试会话临时星辉结晶与临时解锁（绝不污染正式持久化进度） */
  private debugBonusCrystals = 0
  private debugUnlockedChapters = new Set<string>()
  private debugUnlockedHeroes = new Set<CharId>()
  private debugUnlockedWeapons = new Set<string>()
  private debugUnlockedTalents: Record<string, Set<string>> = {}
  private debugEndless = false

  constructor() {
    this.data = this.load()
  }

  private load(): ProgressionData {
    try {
      const raw = localStorage.getItem(PROG_KEY)
      if (!raw) return createDefaultProgression()
      const parsed = JSON.parse(raw) as Partial<ProgressionData>
      const def = createDefaultProgression()
      const unlockedTalents: Record<string, string[]> = {}
      if (parsed.unlockedTalents && typeof parsed.unlockedTalents === 'object') {
        for (const [hid, arr] of Object.entries(parsed.unlockedTalents)) {
          if (Array.isArray(arr)) unlockedTalents[hid] = Array.from(new Set(arr.filter((x) => typeof x === 'string')))
        }
      }
      // 同步已点亮天赋节点的武备解锁（防旧档遗漏）
      const syncedWeapons = new Set<string>(Array.isArray(parsed.unlockedWeapons) ? parsed.unlockedWeapons : [])
      for (const node of ALL_TALENT_NODES) {
        if (node.unlockWeaponId && (unlockedTalents[node.heroId] || []).includes(node.id)) {
          syncedWeapons.add(node.unlockWeaponId)
        }
      }
      return {
        unlockedChapters: Array.from(new Set([...def.unlockedChapters, ...(parsed.unlockedChapters || [])])),
        unlockedHeroes: Array.from(new Set([...def.unlockedHeroes, ...(parsed.unlockedHeroes || [])])) as CharId[],
        chapterRecords: parsed.chapterRecords || {},
        endlessUnlocked: Boolean(parsed.endlessUnlocked),
        starCrystals: Math.max(0, Math.floor(Number(parsed.starCrystals) || 0)),
        unlockedTalents,
        unlockedWeapons: Array.from(syncedWeapons)
      }
    } catch {
      return createDefaultProgression()
    }
  }

  private save(): void {
    try {
      localStorage.setItem(PROG_KEY, JSON.stringify(this.data))
    } catch {
      // ignore storage quota
    }
  }

  isChapterUnlocked(chapterId: string): boolean {
    return this.data.unlockedChapters.includes(chapterId) || this.debugUnlockedChapters.has(chapterId)
  }

  isHeroUnlocked(heroId: string): boolean {
    return this.data.unlockedHeroes.includes(heroId as CharId) || this.debugUnlockedHeroes.has(heroId as CharId)
  }

  isWeaponUnlocked(weaponId: string, unlockedByDefault: boolean): boolean {
    if (unlockedByDefault) return true
    return this.data.unlockedWeapons.includes(weaponId) || this.debugUnlockedWeapons.has(weaponId)
  }

  getChapterRecord(chapterId: string): ChapterClearRecord {
    return this.data.chapterRecords[chapterId] || { bestStage: 0, cleared: false }
  }

  isEndlessUnlocked(): boolean {
    return this.data.endlessUnlocked || this.debugEndless
  }

  /** 当前可用星辉结晶（正式余额 + 调试临时余额） */
  getStarCrystals(): number {
    return this.data.starCrystals + this.debugBonusCrystals
  }

  /** 仅返回已持久化的正式星辉结晶余额 */
  getPersistedStarCrystals(): number {
    return this.data.starCrystals
  }

  /** 局内拾取或结算发放星辉结晶：isDebugRun 为 true 时严格拒绝入账，杜绝污染正式进度 */
  addStarCrystals(amount: number, isDebugRun: boolean): number {
    const clean = Math.max(0, Math.floor(amount))
    if (clean <= 0 || isDebugRun) return 0
    this.data.starCrystals += clean
    this.save()
    return clean
  }

  /** F9 调试专用：增加会话级临时星辉结晶（不写入 localStorage） */
  debugAddStarCrystals(amount: number): void {
    this.debugBonusCrystals = Math.max(0, this.debugBonusCrystals + Math.floor(amount))
  }

  getUnlockedTalentIds(heroId: CharId): string[] {
    const persisted = this.data.unlockedTalents[heroId] || []
    const dbg = this.debugUnlockedTalents[heroId]
    if (!dbg || dbg.size === 0) return persisted
    return Array.from(new Set([...persisted, ...dbg]))
  }

  getHeroTalentBonuses(heroId: CharId): HeroTalentBonuses {
    return computeHeroTalentBonuses(heroId, this.getUnlockedTalentIds(heroId))
  }

  canActivateTalentNode(heroId: CharId, nodeId: string): { ok: boolean; reason?: string } {
    if (!this.isHeroUnlocked(heroId)) return { ok: false, reason: '请先解锁该角色' }
    const tree = getHeroTalentTree(heroId)
    const node = tree.find((n) => n.id === nodeId)
    if (!node) return { ok: false, reason: '节点不存在' }
    const unlocked = new Set(this.getUnlockedTalentIds(heroId))
    if (unlocked.has(nodeId)) return { ok: false, reason: '该节点已激活' }
    for (const req of node.requires) {
      if (!unlocked.has(req)) return { ok: false, reason: '需先激活前置节点' }
    }
    if (this.getStarCrystals() < node.cost) return { ok: false, reason: '星辉结晶不足' }
    return { ok: true }
  }

  activateTalentNode(heroId: CharId, nodeId: string): { ok: boolean; unlockedWeaponName?: string; reason?: string } {
    const check = this.canActivateTalentNode(heroId, nodeId)
    if (!check.ok) return { ok: false, reason: check.reason }
    const node = getHeroTalentTree(heroId).find((n) => n.id === nodeId)!

    // 若本次消耗动用了 F9 调试结晶，则仅在当前调试会话生效，绝不污染正式持久化存档
    const usedDebugWallet = this.debugBonusCrystals > 0
    if (usedDebugWallet) {
      const fromDbg = Math.min(this.debugBonusCrystals, node.cost)
      this.debugBonusCrystals -= fromDbg
      const remain = node.cost - fromDbg
      if (remain > 0) {
        this.data.starCrystals = Math.max(0, this.data.starCrystals - remain)
      }
      if (!this.debugUnlockedTalents[heroId]) this.debugUnlockedTalents[heroId] = new Set()
      this.debugUnlockedTalents[heroId].add(nodeId)
      if (node.unlockWeaponId) this.debugUnlockedWeapons.add(node.unlockWeaponId)
      return { ok: true, unlockedWeaponName: node.unlockWeaponName }
    }

    this.data.starCrystals = Math.max(0, this.data.starCrystals - node.cost)
    const cur = this.data.unlockedTalents[heroId] || []
    if (!cur.includes(nodeId)) cur.push(nodeId)
    this.data.unlockedTalents[heroId] = cur
    if (node.unlockWeaponId && !this.data.unlockedWeapons.includes(node.unlockWeaponId)) {
      this.data.unlockedWeapons.push(node.unlockWeaponId)
    }
    this.save()
    return { ok: true, unlockedWeaponName: node.unlockWeaponName }
  }

  recordStageReached(
    chapterId: string,
    stageNum: number,
    grade?: GradeStamp,
    unlockHeroId?: CharId,
    nextChapterId?: string,
    nextChapterLabel?: string,
    unlockHeroName?: string,
    allowChapterClearUnlock = false
  ): string[] {
    const newlyUnlocked: string[] = []
    const prev = this.data.chapterRecords[chapterId] || { bestStage: 0, cleared: false }
    const clampedStage = Math.min(15, Math.max(prev.bestStage, stageNum))
    const cleared = prev.cleared || allowChapterClearUnlock
    let bestGrade = prev.bestGrade
    if (grade && (!bestGrade || GRADE_RANK[grade] > GRADE_RANK[bestGrade])) {
      bestGrade = grade
    }
    this.data.chapterRecords[chapterId] = { bestStage: clampedStage, cleared, bestGrade }

    if (allowChapterClearUnlock && stageNum === 15) {
      if (nextChapterId && !this.data.unlockedChapters.includes(nextChapterId)) {
        this.data.unlockedChapters.push(nextChapterId)
        newlyUnlocked.push(`新章节：${nextChapterLabel || nextChapterId}`)
      }
      if (unlockHeroId && !this.data.unlockedHeroes.includes(unlockHeroId)) {
        this.data.unlockedHeroes.push(unlockHeroId)
        newlyUnlocked.push(`新行者：${unlockHeroName || unlockHeroId}`)
      }
      if (chapterId === 'stage_10_pale_singularity') {
        this.data.endlessUnlocked = true
      }
    }
    this.save()
    return newlyUnlocked
  }

  /** F9 调试专用：临时解锁全角色 / 全章节 / 全武备（不覆盖正式持久化进度） */
  unlockAllForDebug(): void {
    for (const cid of ALL_CHAPTER_IDS) this.debugUnlockedChapters.add(cid)
    for (const hid of ALL_HERO_IDS) this.debugUnlockedHeroes.add(hid)
    for (const wid of ALL_TALENT_UNLOCKABLE_WEAPONS) this.debugUnlockedWeapons.add(wid)
    this.debugEndless = true
  }

  resetProgression(): void {
    this.debugBonusCrystals = 0
    this.debugUnlockedChapters.clear()
    this.debugUnlockedHeroes.clear()
    this.debugUnlockedWeapons.clear()
    this.debugUnlockedTalents = {}
    this.debugEndless = false
    this.data = createDefaultProgression()
    this.save()
  }
}

export const progression = new ProgressionStore()
