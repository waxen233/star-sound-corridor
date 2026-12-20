import { ALLOWED_WEAPONS, MAX_RECENT_DAYS, getUtc8DateString, hashDeviceToken, isRecentAllowedDate, isValidDeviceToken, json, type Handler } from './_shared'

interface ScoreRow {
  date: string; player_hash: string; nickname: string; hero_id: string; stage_reached: number
  score: number; duration_sec: number; weapons_json: string; submitted_at: number
}
interface PublicEntry {
  rank: number; nickname: string; heroId: string; stageReached: number; score: number
  durationSec: number; weapons: string[]; isMe: boolean
}
const RANK_ORDER = 'score DESC, stage_reached DESC, duration_sec ASC, submitted_at ASC'
const BETTER_WHERE = `score > ? OR (score = ? AND stage_reached > ?) OR
  (score = ? AND stage_reached = ? AND duration_sec < ?) OR
  (score = ? AND stage_reached = ? AND duration_sec = ? AND submitted_at < ?)`

function parseWeapons(raw: string): string[] {
  try {
    const value: unknown = JSON.parse(raw)
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string' && ALLOWED_WEAPONS.has(id)).slice(0, 6) : []
  } catch { return [] }
}

export const onRequestGet: Handler = async ({ request, env }) => {
  try {
    const url = new URL(request.url)
    const now = Date.now()
    const today = getUtc8DateString(now)
    const date = url.searchParams.get('date') ?? today
    if (!isRecentAllowedDate(date, today)) return json({ status: 'error', error: 'invalid_date' }, 400)
    const tokenHeader = request.headers.get('X-Device-Token')
    const tokenPresent = tokenHeader !== null
    const tokenValid = isValidDeviceToken(tokenHeader)
    const playerHash = tokenValid ? await hashDeviceToken(tokenHeader as string) : null
    const top = await env.DAILY_DB.prepare(`SELECT date, player_hash, nickname, hero_id, stage_reached, score, duration_sec, weapons_json, submitted_at
      FROM daily_scores WHERE date = ? AND hidden = 0 ORDER BY ${RANK_ORDER} LIMIT 50`).bind(date).all<ScoreRow>()
    const rows = top.results ?? []
    const entries: PublicEntry[] = rows.map((row, index) => ({
      rank: index + 1, nickname: row.nickname, heroId: row.hero_id, stageReached: row.stage_reached,
      score: row.score, durationSec: row.duration_sec, weapons: parseWeapons(row.weapons_json),
      isMe: playerHash !== null && row.player_hash === playerHash,
    }))
    const totalRow = await env.DAILY_DB.prepare('SELECT COUNT(*) AS total FROM daily_scores WHERE date = ? AND hidden = 0').bind(date).first<{ total: number }>()
    let myEntry: PublicEntry | null = null
    if (playerHash !== null && !entries.some(entry => entry.isMe)) {
      const mine = await env.DAILY_DB.prepare(`SELECT date, player_hash, nickname, hero_id, stage_reached, score, duration_sec, weapons_json, submitted_at
        FROM daily_scores WHERE date = ? AND player_hash = ? AND hidden = 0`).bind(date, playerHash).first<ScoreRow>()
      if (mine) {
        const better = await env.DAILY_DB.prepare(`SELECT COUNT(*) AS n FROM daily_scores WHERE date = ? AND hidden = 0 AND (${BETTER_WHERE})`)
          .bind(date, mine.score, mine.score, mine.stage_reached, mine.score, mine.stage_reached, mine.duration_sec, mine.score, mine.stage_reached, mine.duration_sec, mine.submitted_at).first<{ n: number }>()
        myEntry = { rank: Number(better?.n ?? 0) + 1, nickname: mine.nickname, heroId: mine.hero_id, stageReached: mine.stage_reached, score: mine.score, durationSec: mine.duration_sec, weapons: parseWeapons(mine.weapons_json), isMe: true }
      }
    }
    const headers = tokenPresent ? { 'Cache-Control': 'private, no-store' } : { 'Cache-Control': 'public, max-age=30, s-maxage=30' }
    return json({ status: 'ok', date, today, yesterday: getUtc8DateString(now - 86_400_000), entries, myEntry, totalPlayers: Number(totalRow?.total ?? rows.length), windowDays: MAX_RECENT_DAYS }, 200, headers)
  } catch (error) {
    console.error('daily/leaderboard failed', error)
    return json({ status: 'error', error: 'service_unavailable' }, 500, { 'Cache-Control': 'no-store' })
  }
}

export const onRequest: Handler = async ({ request }) => request.method === 'OPTIONS' ? new Response(null, { status: 204 }) : json({ status: 'error', error: 'method_not_allowed' }, 405, { allow: 'GET, OPTIONS' })
