import { STORAGE_KEYS } from '../data/config'
import { normalizeStoredGrade, type GradeStamp } from './gradeSystem'

export type LocalScoreMode = 'normal' | 'hard' | 'endless'
export type LocalScoreGrade = GradeStamp

export interface LocalScoreRecord {
  id: string
  at: number
  char: string
  charName: string
  chapterName: string
  stage: number
  mode: LocalScoreMode
  score: number
  grade: LocalScoreGrade
  kills: number
  maxCombo: number
  durationSec: number
  uploaded: boolean
  playerName?: string
}

export type LocalScoreInput = Omit<LocalScoreRecord, 'id' | 'at' | 'uploaded' | 'playerName'>

/** 本机战绩最多保留的场数，超出时仅淘汰最旧的一条。 */
export const MAX_LOCAL_SCORES = 200

const MODES: LocalScoreMode[] = ['normal', 'hard', 'endless']

export const LOCAL_MODE_LABEL: Record<LocalScoreMode, string> = {
  normal: '标准模式',
  hard: '异界硬核',
  endless: '无尽裂隙'
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function normalizeRecord(raw: unknown): LocalScoreRecord | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const at = Number(r.at)
  const score = Number(r.score)
  const stage = Number(r.stage)
  const kills = Number(r.kills)
  const maxCombo = Number(r.maxCombo)
  const durationSec = Number(r.durationSec)
  if (typeof r.id !== 'string' || !r.id) return null
  if (!Number.isFinite(at) || at <= 0) return null
  if (!Number.isFinite(score) || score < 0) return null
  if (!Number.isFinite(stage) || stage < 1) return null
  if (!Number.isFinite(kills) || kills < 0) return null
  if (!Number.isFinite(maxCombo) || maxCombo < 0) return null
  if (!Number.isFinite(durationSec) || durationSec < 0) return null
  const mode = MODES.includes(r.mode as LocalScoreMode) ? (r.mode as LocalScoreMode) : 'normal'
  // 历史记录也按新阶梯读档重算，旧版凭积分拿到的虚高印章会即时降回应得评级。
  const normalizedStage = Math.round(stage)
  const grade = normalizeStoredGrade(normalizedStage)
  return {
    id: r.id,
    at,
    char: typeof r.char === 'string' ? r.char : '',
    charName: typeof r.charName === 'string' && r.charName ? r.charName : '未知行者',
    chapterName: typeof r.chapterName === 'string' ? r.chapterName : '',
    stage: normalizedStage,
    mode,
    score: Math.round(score),
    grade,
    kills: Math.round(kills),
    maxCombo: Math.round(maxCombo),
    durationSec: durationSec,
    uploaded: r.uploaded === true,
    ...(typeof r.playerName === 'string' && r.playerName ? { playerName: r.playerName } : {})
  }
}

function writeRecords(records: LocalScoreRecord[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEYS.LOCAL_SCORES, JSON.stringify(records))
    return true
  } catch {
    return false
  }
}

/** 读取本机战绩：按时间倒序返回；损坏的数据会被静默忽略。 */
export function loadLocalScores(): LocalScoreRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOCAL_SCORES)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .map(normalizeRecord)
      .filter((r): r is LocalScoreRecord => r !== null)
      .sort((a, b) => b.at - a.at)
      .slice(0, MAX_LOCAL_SCORES)
  } catch {
    return []
  }
}

/** 每次真实对局结算时调用，自动追加一条本机记录。 */
export function addLocalScore(input: LocalScoreInput): LocalScoreRecord | null {
  const record: LocalScoreRecord = {
    ...input,
    id: makeId(),
    at: Date.now(),
    uploaded: false,
    stage: Math.max(1, Math.round(input.stage)),
    score: Math.max(0, Math.round(input.score)),
    kills: Math.max(0, Math.round(input.kills)),
    maxCombo: Math.max(0, Math.round(input.maxCombo)),
    durationSec: Math.max(0, input.durationSec)
  }
  const records = [record, ...loadLocalScores()]
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_LOCAL_SCORES)
  return writeRecords(records) ? record : null
}

/** 上传成功后标记对应本地记录，不改动分数与时间。 */
export function markLocalScoreUploaded(id: string, playerName: string): void {
  const records = loadLocalScores()
  const target = records.find((r) => r.id === id)
  if (!target) return
  target.uploaded = true
  target.playerName = playerName
  writeRecords(records)
}

/** 删除指定的本机战绩；返回是否成功写回存储。 */
export function deleteLocalScore(id: string): boolean {
  const records = loadLocalScores()
  const next = records.filter((r) => r.id !== id)
  if (next.length === records.length) return false
  return writeRecords(next)
}

/** 读取旧版本留下的最高分标量，仅用于本机最高分汇总。 */
export function loadLegacyBestScore(): number {
  try {
    const value = Number(localStorage.getItem(STORAGE_KEYS.BEST) || '0')
    return Number.isFinite(value) && value > 0 ? Math.round(value) : 0
  } catch {
    return 0
  }
}

export function formatLocalScoreTime(at: number): string {
  const d = new Date(at)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export function formatLocalDuration(sec: number): string {
  const total = Math.max(0, Math.floor(sec))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
