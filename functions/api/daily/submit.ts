import { getUtc8DateString, hashDeviceToken, isPlainString, isValidDeviceToken, json, readJson, validateSubmission, type Handler } from './_shared'

interface TicketRow {
  ticket_id: string; date: string; player_hash: string; hero_id: string
  issued_at: number; expires_at: number; consumed_at: number | null
}

export const onRequestPost: Handler = async ({ request, env }) => {
  try {
    const body = await readJson(request)
    if (!body || !isValidDeviceToken(body.deviceToken) || !isPlainString(body.ticketId, 16, 64)) return json({ status: 'error', error: 'invalid_request' }, 400)
    if (body.isDebugRun === true) return json({ status: 'error', error: 'debug_run_forbidden' }, 400)
    const now = Date.now()
    const today = getUtc8DateString(now)
    const playerHash = await hashDeviceToken(body.deviceToken)
    const ticket = await env.DAILY_DB.prepare('SELECT ticket_id, date, player_hash, hero_id, issued_at, expires_at, consumed_at FROM daily_tickets WHERE ticket_id = ?').bind(body.ticketId).first<TicketRow>()
    if (!ticket || ticket.player_hash !== playerHash) return json({ status: 'error', error: 'invalid_ticket' }, 400)
    if (ticket.consumed_at !== null) return json({ status: 'error', error: 'ticket_already_used' }, 409)
    if (now > ticket.expires_at) return json({ status: 'error', error: 'ticket_expired' }, 400)
    if (ticket.date > today) return json({ status: 'error', error: 'invalid_ticket_date' }, 400)
    const validated = validateSubmission(body, now, ticket.issued_at, playerHash)
    if (!validated.ok) return json({ status: 'error', error: validated.error }, 400)
    const value = validated.value
    const weaponsJson = JSON.stringify(value.weapons)
    let results
    try {
      results = await env.DAILY_DB.batch([
        env.DAILY_DB.prepare('UPDATE daily_tickets SET consumed_at = ? WHERE ticket_id = ? AND player_hash = ? AND consumed_at IS NULL').bind(now, ticket.ticket_id, playerHash),
        env.DAILY_DB.prepare(`INSERT OR IGNORE INTO daily_scores
          (date, player_hash, ticket_id, nickname, hero_id, stage_reached, score, duration_sec, kills, weapons_json, client_version, submitted_at, hidden)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`)
          .bind(ticket.date, playerHash, ticket.ticket_id, value.nickname, ticket.hero_id, value.stageReached, value.score, value.durationSec, value.kills, weaponsJson, value.clientVersion, now),
      ])
    } catch (error) {
      // UNIQUE constraints are the final judge under concurrent submission.
      const used = await env.DAILY_DB.prepare('SELECT consumed_at FROM daily_tickets WHERE ticket_id = ?').bind(ticket.ticket_id).first<TicketRow>()
      if (used?.consumed_at !== null && used?.consumed_at !== undefined) return json({ status: 'error', error: 'ticket_already_used' }, 409)
      throw error
    }
    if ((results[0]?.meta?.changes ?? 0) !== 1 || (results[1]?.meta?.changes ?? 0) !== 1) {
      const already = await env.DAILY_DB.prepare('SELECT 1 AS found FROM daily_scores WHERE ticket_id = ?').bind(ticket.ticket_id).first()
      if (already) return json({ status: 'error', error: 'ticket_already_used' }, 409)
      return json({ status: 'error', error: 'submission_conflict' }, 409)
    }
    const rankRow = await env.DAILY_DB.prepare(`SELECT COUNT(*) + 1 AS myRank FROM daily_scores
      WHERE date = ? AND hidden = 0 AND (
        score > ? OR (score = ? AND stage_reached > ?) OR
        (score = ? AND stage_reached = ? AND duration_sec < ?) OR
        (score = ? AND stage_reached = ? AND duration_sec = ? AND submitted_at < ?)
      )`).bind(ticket.date, value.score, value.score, value.stageReached, value.score, value.stageReached, value.durationSec, value.score, value.stageReached, value.durationSec, now).first<{ myRank: number }>()
    const totalRow = await env.DAILY_DB.prepare('SELECT COUNT(*) AS totalPlayers FROM daily_scores WHERE date = ? AND hidden = 0').bind(ticket.date).first<{ totalPlayers: number }>()
    return json({ status: 'ok', date: ticket.date, nickname: value.nickname, myRank: Number(rankRow?.myRank ?? 1), totalPlayers: Number(totalRow?.totalPlayers ?? 1) })
  } catch (error) {
    console.error('daily/submit failed', error)
    return json({ status: 'error', error: 'service_unavailable' }, 500)
  }
}

export const onRequest: Handler = async ({ request }) => request.method === 'OPTIONS' ? new Response(null, { status: 204 }) : json({ status: 'error', error: 'method_not_allowed' }, 405, { allow: 'POST, OPTIONS' })
