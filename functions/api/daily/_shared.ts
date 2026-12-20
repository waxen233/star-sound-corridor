// Shared pure helpers for the three same-origin daily leaderboard Functions.
export interface D1Meta { changes?: number }
export interface D1Result<T = unknown> { success: boolean; results?: T[]; meta?: D1Meta }
export interface D1Statement {
  bind(...values: unknown[]): D1Statement
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>
  run<T = unknown>(): Promise<D1Result<T>>
}
export interface D1Database {
  prepare(query: string): D1Statement
  batch<T = unknown>(statements: D1Statement[]): Promise<D1Result<T>[]>
}
export interface Env { DAILY_DB: D1Database }
export interface Ctx { waitUntil(promise: Promise<unknown>): void }
export type Handler = (context: { request: Request; env: Env; params: Record<string, string | string[]>; waitUntil: (promise: Promise<unknown>) => void }) => Promise<Response> | Response

export const ALLOWED_WEAPONS = new Set([
  'starblade', 'pulse', 'void', 'rift', 'aegis', 'infinite_star_arc', 'myriad_blades',
  'shield_resonance', 'singularity_collapse', 'pick_star', 'haruhikage_score', 'reverb_pedal',
  'spotlight_rig', 'arc_pedal', 'amp_turret', 'sakiko_keys', 'live_ticket', 'astral_orb',
  'thrown_blade', 'prism_ricochet', 'orbit_swords', 'vital_thorns', 'crimson_core',
])
export const VALID_RULES = new Set([
  'red_market', 'blood_trial', 'overdrive', 'frenzy', 'starblade', 'all_in',
  'shield_bastion', 'double_elite', 'horde_pressure', 'minimalist', 'boss_hunt', 'endless_outpost',
])
export const VALID_HEROES = new Set([
  'anon', 'mutsumi', 'sakiko', 'tomori', 'soyo', 'taki', 'raana', 'uika', 'umiri', 'nyamu',
])
export const VALID_CHAPTERS = new Set([
  'stage_01_starlight_corridor', 'stage_02_abyss_jellyfish', 'stage_03_emerald_ruins',
  'stage_04_neon_datascape', 'stage_05_mirror_glacier', 'stage_06_crimson_clocktower',
  'stage_07_inverted_library', 'stage_08_eclipse_desert', 'stage_09_shattered_mirrors', 'stage_10_pale_singularity',
])
export const TICKET_TTL_MS = 26 * 60 * 60 * 1000
export const MAX_STAGE = 100
export const MAX_SCORE = 100_000_000
export const MAX_DURATION_SEC = 100_000
export const MAX_KILLS = 1_000_000
export const MIN_SEC_PER_COMPLETED_STAGE = 3
export const MAX_RECENT_DAYS = 7

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', ...headers },
  })
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const text = await request.text()
    if (text.length > 32_768) return null
    const data: unknown = JSON.parse(text)
    return data !== null && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null
  } catch { return null }
}

export function isPlainString(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.length >= min && value.length <= max && !/\p{Cc}/u.test(value)
}

export function isValidDeviceToken(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{32,64}$/.test(value)
}

export function getUtc8DateString(nowMs: number): string {
  return new Date(nowMs + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export function isValidDateString(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [y, m, d] = value.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d
}

export function isRecentAllowedDate(value: string, todayUtc8: string): boolean {
  if (!isValidDateString(value) || !isValidDateString(todayUtc8)) return false
  const day = (s: string) => Math.floor(Date.parse(`${s}T00:00:00Z`) / 86_400_000)
  const age = day(todayUtc8) - day(value)
  return age >= 0 && age < MAX_RECENT_DAYS
}

export async function hashDeviceToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
}

export function sanitizeNickname(raw: unknown, playerHash: string): string {
  const cleaned = typeof raw === 'string' ? Array.from(raw.replace(/\p{Cc}/gu, '').trim()).slice(0, 12).join('') : ''
  return cleaned || `星音旅人#${playerHash.slice(0, 4).toUpperCase()}`
}

export interface ValidatedSubmission {
  nickname: string
  stageReached: number
  score: number
  durationSec: number
  kills: number
  weapons: string[]
  clientVersion: string
}

export function validateSubmission(body: Record<string, unknown>, nowMs: number, issuedAt: number, playerHash: string): { ok: true; value: ValidatedSubmission } | { ok: false; error: string } {
  if (body.isDebugRun === true) return { ok: false, error: 'debug_run_forbidden' }
  const { stageReached, score, durationSec, kills, weapons } = body
  for (const n of [stageReached, score, durationSec, kills]) {
    if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) return { ok: false, error: 'invalid_numeric_fields' }
  }
  const stage = stageReached as number, sc = score as number, dur = durationSec as number, k = kills as number
  if (stage > MAX_STAGE || sc > MAX_SCORE || dur > MAX_DURATION_SEC || k > MAX_KILLS) return { ok: false, error: 'outside_reasonable_envelope' }
  if (Math.floor((nowMs - issuedAt) / 1000) + 15 < dur) return { ok: false, error: 'duration_exceeds_wall_clock' }
  if (stage >= 2 && dur < (stage - 1) * MIN_SEC_PER_COMPLETED_STAGE) return { ok: false, error: 'duration_below_physical_minimum' }
  if (!Array.isArray(weapons) || weapons.length > 6) return { ok: false, error: 'invalid_weapons' }
  if (!weapons.every(w => typeof w === 'string' && ALLOWED_WEAPONS.has(w))) return { ok: false, error: 'invalid_weapons' }
  if (new Set(weapons).size !== weapons.length) return { ok: false, error: 'duplicate_weapons' }
  if (!isPlainString(body.clientVersion, 1, 48)) return { ok: false, error: 'invalid_client_version' }
  return { ok: true, value: { nickname: sanitizeNickname(body.nickname, playerHash), stageReached: stage, score: sc, durationSec: dur, kills: k, weapons: weapons as string[], clientVersion: body.clientVersion } }
}
