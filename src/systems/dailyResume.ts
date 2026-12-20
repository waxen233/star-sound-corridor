/** 每日会话的独立检查点存储；与普通存档键完全分离，普通模式永远不读这里。 */
import { backupCorruptStorage, isPlainRecord } from './storageSafety'

export const DAILY_CHECKPOINT_KEY = 'star-corridor-daily-resume-v1'
export const DAILY_CHECKPOINT_VERSION = 1
export const DAILY_RNG_STREAMS = ['stage', 'draft', 'shop', 'spawn', 'combat'] as const
export type DailyRngStream = typeof DAILY_RNG_STREAMS[number]
export type DailyCheckpointPhase = 'draft' | 'shop' | 'intermission_walk' | 'runtime'

export interface DailyCheckpoint {
  version: typeof DAILY_CHECKPOINT_VERSION
  savedAt: number
  date: string
  seed: string
  runId: string
  attemptKind: 'official' | 'practice'
  /** V5：正式首战在服务端申请到的一次性票据；续玩继续沿用，练习/离线时缺省。 */
  onlineTicketId?: string | null
  phase: DailyCheckpointPhase
  payload: Record<string, unknown>
  rng: Record<DailyRngStream, number>
}

export function saveDailyCheckpoint(cp: DailyCheckpoint): boolean {
  try {
    if (!isPlainRecord(cp.payload) || !isPlainRecord(cp.rng)) return false
    for (const s of DAILY_RNG_STREAMS) if (typeof cp.rng[s] !== 'number' || !Number.isFinite(cp.rng[s])) return false
    localStorage.setItem(DAILY_CHECKPOINT_KEY, JSON.stringify(cp))
    return true
  } catch {
    return false
  }
}

export function loadDailyCheckpoint(): DailyCheckpoint | null {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(DAILY_CHECKPOINT_KEY)
    if (!raw) return null
    const d: unknown = JSON.parse(raw)
    if (!isPlainRecord(d) || d.version !== DAILY_CHECKPOINT_VERSION ||
        typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date) ||
        typeof d.seed !== 'string' || !/^DAILY-\d{8}$/.test(d.seed) ||
        typeof d.runId !== 'string' || !d.runId || typeof d.savedAt !== 'number' ||
        (d.attemptKind !== 'official' && d.attemptKind !== 'practice') ||
        !['draft', 'shop', 'intermission_walk', 'runtime'].includes(String(d.phase)) ||
        !isPlainRecord(d.payload) || !isPlainRecord(d.rng)) {
      backupCorruptStorage(DAILY_CHECKPOINT_KEY, raw, 'daily checkpoint shape is invalid')
      return null
    }
    for (const s of DAILY_RNG_STREAMS) if (typeof d.rng[s] !== 'number' || !Number.isFinite(d.rng[s])) {
      backupCorruptStorage(DAILY_CHECKPOINT_KEY, raw, 'daily checkpoint RNG stream is invalid')
      return null
    }
    if (d.onlineTicketId !== undefined && d.onlineTicketId !== null &&
        (typeof d.onlineTicketId !== 'string' || !/^[A-Za-z0-9-]{16,64}$/.test(d.onlineTicketId))) {
      delete d.onlineTicketId
    }
    return d as unknown as DailyCheckpoint
  } catch {
    if (raw) backupCorruptStorage(DAILY_CHECKPOINT_KEY, raw, 'daily checkpoint JSON parse failed')
    return null
  }
}

export function clearDailyCheckpoint(): void {
  try { localStorage.removeItem(DAILY_CHECKPOINT_KEY) } catch { /* ignore */ }
}
