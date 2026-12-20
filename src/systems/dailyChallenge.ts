import { CHARS, type CharId } from '../data/characters'
import { STAGES_REGISTRY, type ChapterId } from '../data/stagesRegistry'
import { SYNERGIES, WEAPONS, isWeaponAvailableForRun, type SynergyTag } from '../data/weapons'
import { createSeededRng, hashSeed } from './seededRng'
import { backupCorruptStorage, isPlainRecord } from './storageSafety'
import { normalizeStoredGrade } from './gradeSystem'

export type DailyRuleId =
  | 'red_market' | 'blood_trial' | 'overdrive' | 'frenzy' | 'starblade'
  | 'all_in' | 'shield_bastion' | 'double_elite'
  | 'horde_pressure' | 'minimalist' | 'boss_hunt' | 'endless_outpost'

export interface DailyRuleDef {
  id: DailyRuleId
  name: string
  tagline: string
  description: string
  risk: string
  reward: string
}

/** 12+1 条池：固定轮转保证相邻两天规则不同，同时每天错位抽取流派主题。 */
export const DAILY_RULES: DailyRuleDef[] = [
  { id: 'red_market', name: '赤红秘商', tagline: '契约换命，越赌越强', description: '每关幕间必定出现异界代价契约商店，开局额外携带 80 金币。', risk: '必须面对契约的代价', reward: '每关都能挑选契约' },
  { id: 'blood_trial', name: '血牛试炼', tagline: '以血肉筑成壁垒', description: '开局自带血晶荆棘环 Lv.1，最大生命值额外 +80，但怪物接触伤害 +25%。', risk: '挨打更疼，近身反伤才能兑现收益', reward: '天胡血牛开局' },
  { id: 'overdrive', name: '全员超频', tagline: '快到敌人看不清', description: '所有武装基础冷却 -20%，但怪物移动速度 +15%。', risk: '敌人同样超频', reward: '高频触发爽局' },
  { id: 'frenzy', name: '暴击盛宴', tagline: '金色数字炸屏', description: '初始暴击率额外 +20%，但敌怪生命值 +30%。', risk: '敌怪更耐打', reward: '暴击率白送一大截' },
  { id: 'starblade', name: '极速星刃', tagline: '唯快不破', description: '开局自带投掷星剑 Lv.1，但本局祝福槽位压缩为 6 格。', risk: '少两个祝福槽', reward: '起手即成型飞刃流' },
  { id: 'all_in', name: '孤注一掷', tagline: '命运只认今天的手气', description: '开局自带 1 张命运骰子，每间商店的首次刷新免费。', risk: '命运骰子的代价照常生效', reward: '白嫖首刷，多一张真赌狗契约' },
  { id: 'shield_bastion', name: '护盾壁垒', tagline: '先叠甲，再讲道理', description: '每关开局自动获得相当于最大生命值 40% 的护盾，但场上不再掉落血包。', risk: '护盾破碎后没有血包续航', reward: '每关免费抗一波爆发' },
  { id: 'double_elite', name: '双倍精英', tagline: '精英的掉落也是双份', description: '精英怪刷新率翻倍，同时金币收益额外 +35%。', risk: '精英密度更高', reward: '更多掉落与金币' },
  { id: 'horde_pressure', name: '高压尸潮', tagline: '清场速度就是生命线', description: '每关敌潮刷新密度 +30%，关卡持续节奏缩短至 65 秒。', risk: '更密集的包围', reward: '更快推进的一局' },
  { id: 'minimalist', name: '极简构筑', tagline: '少即是多，精养一件', description: '本局最多携带 4 件武装，但武装升级费用 -30%。', risk: '槽位更少', reward: '更好养出高等级武装' },
  { id: 'boss_hunt', name: '首领围猎', tagline: '每五关都是生死局', description: '第 5、10、15 关强化为精英首领，击杀首领金币赏金翻倍。', risk: '首领更强', reward: '首领赏金双倍' },
  { id: 'endless_outpost', name: '无尽前哨', tagline: '从第 1 关就开始迎战强敌', description: '每 60 秒空降一只强化首领，但全队伤害额外 +20%。', risk: '时间拖得越久越危险', reward: '全程高额增伤' }
]

export type DailyThemePack = 'terrain' | 'gambler' | 'combo'

export interface DailyChallengeConfig {
  date: string
  seed: string
  numericSeed: number
  chapterId: ChapterId
  chapterIndex: number
  chapterName: string
  charId: CharId
  charName: string
  rule: DailyRuleDef
  themePacks: [DailyThemePack, DailyThemePack]
  featuredSynergies: [SynergyTag, SynergyTag]
}

export interface DailyRunRecord {
  /** 稳定记录标识：失败重放/双写去重，不用于防篡改。 */
  runId?: string
  date: string
  seed: string
  score: number
  stageNum: number
  charId: CharId
  charName: string
  grade: string
  kills: number
  runElapsed: number
  completed: boolean
  official: boolean
  ruleName: string
  relicNames: Array<{ id: string; name: string; lv: number }>
  emergences: string[]
  at: number
}

export function formatDailyDate(d = new Date()): string {
  // 统一以 UTC+8 自然日为权威日期，跨时区玩家看到同一份考卷
  const shifted = new Date(d.getTime() + 8 * 3600 * 1000)
  const y = shifted.getUTCFullYear()
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const day = String(shifted.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** 距离下一个 UTC+8 零点刷新的毫秒数。 */
export function msUntilDailyReset(now = Date.now()): number {
  const shifted = now + 8 * 3600 * 1000
  const next = (Math.floor(shifted / 86400000) + 1) * 86400000
  return next - shifted
}

export function dayIndexForDate(date: string): number {
  return Math.floor(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86400000)
}

export function getDailySeedForDate(date: string): string {
  return 'DAILY-' + date.replace(/-/g, '')
}

const SYNERGY_ORDER: SynergyTag[] = Object.values(SYNERGIES).map((s) => s.id)

export function generateDailyChallenge(date: string): DailyChallengeConfig {
  const idx = dayIndexForDate(date)
  const n = idx + 20400
  const seed = getDailySeedForDate(date)
  const rng = createSeededRng(seed)
  const stagePool = STAGES_REGISTRY.filter((s) => s.index <= 10)
  const chapter = stagePool[n % stagePool.length]
  const chars = Object.values(CHARS)
  const char = chars[(n * 3 + Math.floor(n / chars.length)) % chars.length]
  const rule = DAILY_RULES[n % DAILY_RULES.length]
  const packs = rng.shuffle(['terrain', 'gambler', 'combo'] as const).slice(0, 2) as DailyChallengeConfig['themePacks']
  const a = SYNERGY_ORDER[n % SYNERGY_ORDER.length]
  let b = SYNERGY_ORDER[(n + 2) % SYNERGY_ORDER.length]
  if (b === a) b = SYNERGY_ORDER[(n + 1) % SYNERGY_ORDER.length]
  return {
    date, seed, numericSeed: hashSeed(seed), chapterId: chapter.id, chapterIndex: chapter.index, chapterName: chapter.name,
    charId: char.id as CharId, charName: char.name, rule, themePacks: packs, featuredSynergies: [a, b]
  }
}

export function dailyStageSeed(seed: string, stageNum: number): number {
  return hashSeed(`${seed}|stage:${Math.max(1, Math.floor(stageNum))}`)
}

export function isFreeRefreshNight(): boolean {
  const d = new Date().getDay()
  return d === 0 || d === 6
}

export interface WeightedLike { weight: number }
export function pickWeightedWith<T>(items: Array<{ item: T; weight: number }>, rng: { next(): number }): T | null {
  if (items.length === 0) return null
  let total = 0
  for (const i of items) total += Math.max(0.0001, i.weight)
  let r = rng.next() * total
  for (const i of items) { r -= Math.max(0.0001, i.weight); if (r <= 0) return i.item }
  return items[items.length - 1].item
}

/** 审计辅助：不进入构建运行路径，用于校验同种子同池。 */
export function simulateDailyPools(date: string, draftPicks = 24) {
  const cfg = generateDailyChallenge(date)
  const rng = createSeededRng(dailyStageSeed(cfg.seed, 1))
  // 与真实控制器共用同一套白名单：血槽专属武备不参与每日三选一随机池，只由规则直接发放。
  const weapons = WEAPONS.filter((w) => isWeaponAvailableForRun(w, true)).map((w) => w.id)
  const drafts = Array.from({ length: draftPicks }, () => rng.shuffle(weapons).slice(0, 3))
  const packs = rng.shuffle(cfg.themePacks)
  return { seed: cfg.seed, drafts, packs }
}

// ============ 纯本地每日档案（不参与在线榜，不写入普通模式进度） ============
export interface DailyDayState {
  seed: string
  firstStarted: boolean
  firstRecord: DailyRunRecord | null
  rewardClaimed: boolean
  practiceBest: DailyRunRecord | null
  history: DailyRunRecord[]
}
interface DailyStoreV1 { version: 1; days: Record<string, DailyDayState> }
export const DAILY_KEY = 'star-corridor-daily-v1'
export const DAILY_STORAGE_LOCK = 'star-corridor-daily-session'

function canStore(): boolean {
  try { return typeof localStorage !== 'undefined' } catch { return false }
}
function isValidDayState(value: unknown): boolean {
  if (!isPlainRecord(value)) return false
  return typeof value.seed === 'string' &&
    typeof value.firstStarted === 'boolean' &&
    typeof value.rewardClaimed === 'boolean' &&
    Array.isArray(value.history) &&
    (value.firstRecord === null || isPlainRecord(value.firstRecord)) &&
    (value.practiceBest === null || isPlainRecord(value.practiceBest))
}
function normalizeStoredRunRecord(record: DailyRunRecord): DailyRunRecord {
  const stageNum = Number(record.stageNum)
  return { ...record, grade: normalizeStoredGrade(Number.isFinite(stageNum) ? stageNum : 1) }
}
export function loadDailyStore(): DailyStoreV1 {
  if (!canStore()) return { version: 1, days: {} }
  let raw: string | null = null
  try {
    raw = localStorage.getItem(DAILY_KEY)
    if (!raw) return { version: 1, days: {} }
    const parsed: unknown = JSON.parse(raw)
    if (!isPlainRecord(parsed) || parsed.version !== 1 || !isPlainRecord(parsed.days)) {
      backupCorruptStorage(DAILY_KEY, raw, 'daily store shape is invalid')
      return { version: 1, days: {} }
    }
    const days: Record<string, DailyDayState> = {}
    for (const [date, day] of Object.entries(parsed.days)) {
      if (!isValidDayState(day)) continue
      const valid = day as unknown as DailyDayState
      // 旧每日战报同样按新关卡阶梯重算印章，刷新后不再显示“第1关 S”。
      days[date] = {
        ...valid,
        firstRecord: valid.firstRecord ? normalizeStoredRunRecord(valid.firstRecord) : null,
        practiceBest: valid.practiceBest ? normalizeStoredRunRecord(valid.practiceBest) : null,
        history: (valid.history as unknown[]).filter(isPlainRecord).map((r) => normalizeStoredRunRecord(r as unknown as DailyRunRecord))
      }
    }
    return { version: 1, days }
  } catch {
    if (raw) backupCorruptStorage(DAILY_KEY, raw, 'daily store JSON parse failed')
    return { version: 1, days: {} }
  }
}
export function makeDailyRunId(date: string, official: boolean, at = Date.now()): string {
  let rand4 = ''
  try {
    const buf = new Uint32Array(1)
    globalThis.crypto.getRandomValues(buf)
    rand4 = (buf[0] & 0xffff).toString(16).padStart(4, '0')
  } catch {
    rand4 = Math.floor(Math.random() * 0x10000).toString(16).padStart(4, '0')
  }
  return `${date}:${official ? 'official' : 'practice'}:${at}:${rand4}`
}
function saveDailyStore(store: DailyStoreV1): void {
  if (!canStore()) return
  try { localStorage.setItem(DAILY_KEY, JSON.stringify(store)) } catch { /* private mode/full */ }
}
function ensureDay(store: DailyStoreV1, date: string, seed: string): DailyDayState {
  let day = store.days[date]
  if (!day) { day = { seed, firstStarted: false, firstRecord: null, rewardClaimed: false, practiceBest: null, history: [] }; store.days[date] = day }
  if (day.seed !== seed) day.seed = seed
  return day
}
export function getDailyDayState(date: string, seed: string): DailyDayState {
  return loadDailyStore().days[date] || { seed, firstStarted: false, firstRecord: null, rewardClaimed: false, practiceBest: null, history: [] }
}
/** 当日首战开跑即锁定“正式挑战”；日后无论成绩如何都进当日首战记录，不能刷新重掷。 */
export function beginDailyAttempt(date: string, seed: string): 'official' | 'practice' {
  const store = loadDailyStore()
  const day = ensureDay(store, date, seed)
  const kind = day.firstStarted ? 'practice' : 'official'
  if (!day.firstStarted) { day.firstStarted = true; saveDailyStore(store) }
  return kind
}
export function recordDailyAttempt(date: string, seed: string, record: DailyRunRecord): DailyDayState {
  const store = loadDailyStore()
  const day = ensureDay(store, date, seed)
  // 同一稳定 runId 只记一次：结算回调重入或跨标签重放不会重复挤占历史。
  if (record.runId) {
    if (day.history.some((r) => r.runId === record.runId)) return day
    if (day.firstRecord?.runId === record.runId || day.practiceBest?.runId === record.runId) return day
  }
  day.history.unshift(record)
  day.history = day.history.slice(0, 40)
  if (record.official && !day.firstRecord) day.firstRecord = record
  else if (!record.official && (!day.practiceBest || record.score > day.practiceBest.score)) day.practiceBest = record
  saveDailyStore(store)
  return day
}
export function claimDailyReward(date: string, seed: string): boolean {
  const store = loadDailyStore()
  const day = ensureDay(store, date, seed)
  if (day.rewardClaimed) return false
  day.rewardClaimed = true
  saveDailyStore(store)
  return true
}
export function clearPracticeHistory(date: string, seed: string): void {
  const store = loadDailyStore()
  if (!store.days[date]) return
  const day = ensureDay(store, date, seed)
  day.practiceBest = null
  day.history = day.history.filter((r) => r.official)
  saveDailyStore(store)
}
