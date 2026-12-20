/**
 * V5 每日在线榜的弱依赖客户端：身份/昵称本地持久化、带超时的同源请求与结果归一化。
 * 在线榜永远是增强项；本模块不抛异常到游戏循环，也不参与 +60 结晶或本地档案写入。
 */
import { findWeapon } from '../data/weapons'
import { formatDailyDate, type DailyChallengeConfig } from './dailyChallenge'

export const DAILY_IDENTITY_KEY = 'star-corridor-daily-identity-v1'
export const DAILY_ONLINE_TIMEOUT_START_MS = 2500
export const DAILY_ONLINE_TIMEOUT_SUBMIT_MS = 4000
export const CLIENT_VERSION = 'star-corridor-web/1.0.0-v5'

export interface DailyIdentity { deviceToken: string; nickname: string }
export interface OnlineLeaderboardEntry {
  rank: number; nickname: string; heroId: string; stageReached: number; score: number
  durationSec: number; weapons: string[]; isMe: boolean
}
export interface OnlineLeaderboardData {
  date: string; today: string; yesterday: string; entries: OnlineLeaderboardEntry[]
  myEntry: OnlineLeaderboardEntry | null; totalPlayers: number
}
export type DailyTicketResult = { status: 'ok'; ticketId: string; date: string } | { status: 'unavailable' | 'already_submitted'; date?: string }
export type DailyOnlineSubmitResult =
  | { status: 'ok'; date: string; nickname: string; myRank: number; totalPlayers: number }
  | { status: 'unavailable'; reason: string }

let memoryIdentity: DailyIdentity | null = null

export function isOnlineLeaderboardEnabled(): boolean {
  return String((import.meta as unknown as { env?: Record<string, unknown> }).env?.VITE_LEADERBOARD_ENABLED ?? 'false') === 'true'
}

function validIdentity(value: unknown): value is DailyIdentity {
  if (!value || typeof value !== 'object') return false
  const v = value as { deviceToken?: unknown; nickname?: unknown }
  return typeof v.deviceToken === 'string' && /^[A-Za-z0-9_-]{32,64}$/.test(v.deviceToken) && typeof v.nickname === 'string'
}

export function sanitizeOnlineNickname(raw: string): string {
  return Array.from(raw.replace(/\p{Cc}/gu, '').trim()).slice(0, 12).join('')
}

export function defaultOnlineNickname(deviceToken: string): Promise<string> {
  // 与服务端一致：playerHash = SHA-256(token)，默认代号取 playerHash 的前 4 位。
  return hashTokenPreview(deviceToken).then(playerHash => hashTokenPreview(playerHash)).then(hash => `星音旅人#${hash.slice(0, 4).toUpperCase()}`)
}

async function hashTokenPreview(token: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('')
  }
  // 仅用于界面默认代号预览；服务端仍会独立计算权威哈希。
  let h = 2166136261
  for (const c of token) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  return h.toString(16).padStart(8, '0')
}

function makeDeviceToken(): string {
  const bytes = new Uint8Array(24)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes)
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
}

export function loadDailyIdentity(): DailyIdentity {
  try {
    const raw = localStorage.getItem(DAILY_IDENTITY_KEY)
    if (raw) {
      const parsed: unknown = JSON.parse(raw)
      if (validIdentity(parsed)) {
        const identity = { deviceToken: parsed.deviceToken, nickname: sanitizeOnlineNickname(parsed.nickname) }
        memoryIdentity = identity
        return identity
      }
    }
  } catch { /* 隐身模式或损坏值：仍可使用内存身份，不阻塞游戏 */ }
  if (!memoryIdentity) memoryIdentity = { deviceToken: makeDeviceToken(), nickname: '' }
  saveDailyIdentity(memoryIdentity)
  return memoryIdentity
}

export function saveDailyIdentity(identity: DailyIdentity): boolean {
  const clean = { deviceToken: identity.deviceToken, nickname: sanitizeOnlineNickname(identity.nickname) }
  memoryIdentity = clean
  try { localStorage.setItem(DAILY_IDENTITY_KEY, JSON.stringify(clean)); return true } catch { return false }
}

export function setDailyNickname(raw: string): DailyIdentity {
  const identity = loadDailyIdentity()
  identity.nickname = sanitizeOnlineNickname(raw)
  saveDailyIdentity(identity)
  return identity
}

async function fetchJsonWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Record<string, unknown> | null> {
  if (typeof fetch !== 'function') return null
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null
  try {
    const response = await fetch(url, { ...init, ...(ctrl ? { signal: ctrl.signal } : {}) })
    if (!response.ok) return null
    const data: unknown = await response.json()
    return data !== null && typeof data === 'object' && !Array.isArray(data) ? data as Record<string, unknown> : null
  } catch { return null } finally { if (timer !== null) clearTimeout(timer) }
}

/** 每日正式首战开局：2.5s 超时；任何失败都返回 unavailable，游戏照常开局。 */
export async function requestDailyOnlineTicket(cfg: DailyChallengeConfig, timeoutMs = DAILY_ONLINE_TIMEOUT_START_MS): Promise<DailyTicketResult> {
  if (!isOnlineLeaderboardEnabled()) return { status: 'unavailable' }
  try {
    const identity = loadDailyIdentity()
    const data = await fetchJsonWithTimeout('./api/daily/start', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deviceToken: identity.deviceToken, ruleId: cfg.rule.id, heroId: cfg.charId, chapterId: cfg.chapterId, clientVersion: CLIENT_VERSION }),
    }, timeoutMs)
    if (!data) return { status: 'unavailable' }
    if (data.status === 'ok' && typeof data.ticketId === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(data.ticketId) && data.date === cfg.date) {
      return { status: 'ok', ticketId: data.ticketId, date: data.date }
    }
    if (data.status === 'already_submitted') return { status: 'already_submitted', date: typeof data.date === 'string' ? data.date : undefined }
  } catch { /* 弱依赖降级 */ }
  return { status: 'unavailable' }
}

/** 提交正式首战；玩家只需拿到成功/不可用，不因网络异常影响本地结算。 */
export async function submitDailyOnlineScore(
  ticketId: string,
  report: { score: number; stageNum: number; kills: number; runElapsed: number; isDebugRun: boolean; relics: Array<{ id: string }>; daily?: { date: string; attemptKind: 'official' | 'practice'; voidedByDebug?: boolean } },
  timeoutMs = DAILY_ONLINE_TIMEOUT_SUBMIT_MS
): Promise<DailyOnlineSubmitResult> {
  if (!isOnlineLeaderboardEnabled()) return { status: 'unavailable', reason: 'disabled' }
  if (!report.daily || report.daily.attemptKind !== 'official' || report.isDebugRun || report.daily.voidedByDebug) return { status: 'unavailable', reason: 'not_official' }
  if (!/^[A-Za-z0-9-]{16,64}$/.test(ticketId)) return { status: 'unavailable', reason: 'no_ticket' }
  try {
    const identity = loadDailyIdentity()
    const weapons = Array.from(new Set(report.relics.map(r => r.id).filter(id => Boolean(findWeapon(id))))).slice(0, 6)
    const data = await fetchJsonWithTimeout('./api/daily/submit', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        deviceToken: identity.deviceToken, ticketId, nickname: identity.nickname,
        stageReached: report.stageNum, score: report.score, durationSec: Math.max(0, Math.floor(report.runElapsed)),
        kills: report.kills, weapons, isDebugRun: false, clientVersion: CLIENT_VERSION,
      }),
    }, timeoutMs)
    if (data?.status === 'ok' && typeof data.nickname === 'string' && typeof data.myRank === 'number' && typeof data.totalPlayers === 'number' && typeof data.date === 'string') {
      return { status: 'ok', date: data.date, nickname: data.nickname, myRank: data.myRank, totalPlayers: data.totalPlayers }
    }
    return { status: 'unavailable', reason: typeof data?.error === 'string' ? data.error : 'network' }
  } catch { return { status: 'unavailable', reason: 'network' } }
}

export async function fetchDailyOnlineLeaderboard(date?: string, timeoutMs = DAILY_ONLINE_TIMEOUT_SUBMIT_MS): Promise<OnlineLeaderboardData | null> {
  if (!isOnlineLeaderboardEnabled()) return null
  try {
    const identity = loadDailyIdentity()
    const target = date || formatDailyDate()
    const data = await fetchJsonWithTimeout(`./api/daily/leaderboard?date=${encodeURIComponent(target)}`, {
      method: 'GET', headers: { 'X-Device-Token': identity.deviceToken }, cache: 'no-store',
    }, timeoutMs)
    if (!data || data.status !== 'ok' || !Array.isArray(data.entries)) return null
    return {
      date: String(data.date || target), today: String(data.today || target), yesterday: String(data.yesterday || target),
      entries: data.entries as OnlineLeaderboardEntry[],
      myEntry: data.myEntry && typeof data.myEntry === 'object' ? data.myEntry as OnlineLeaderboardEntry : null,
      totalPlayers: Number(data.totalPlayers || 0),
    }
  } catch { return null }
}

export function formatOnlineDuration(sec: number): string {
  const total = Math.max(0, Math.floor(Number(sec) || 0))
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}
