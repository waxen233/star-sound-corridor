import { TICKET_TTL_MS, VALID_CHAPTERS, VALID_HEROES, VALID_RULES, getUtc8DateString, hashDeviceToken, isPlainString, isValidDeviceToken, json, readJson, type Handler } from './_shared'

interface TicketRow { ticket_id: string; consumed_at: number | null; expires_at: number }

export const onRequestPost: Handler = async ({ request, env }) => {
  try {
    const body = await readJson(request)
    if (!body || !isValidDeviceToken(body.deviceToken)) return json({ status: 'error', error: 'invalid_request' }, 400)
    if (!isPlainString(body.ruleId, 1, 48) || !VALID_RULES.has(body.ruleId) ||
        !isPlainString(body.heroId, 1, 48) || !VALID_HEROES.has(body.heroId) ||
        !isPlainString(body.chapterId, 1, 64) || !VALID_CHAPTERS.has(body.chapterId) ||
        !isPlainString(body.clientVersion, 1, 48)) return json({ status: 'error', error: 'invalid_request' }, 400)
    const now = Date.now()
    const today = getUtc8DateString(now)
    const playerHash = await hashDeviceToken(body.deviceToken)
    const scored = await env.DAILY_DB.prepare('SELECT 1 AS found FROM daily_scores WHERE date = ? AND player_hash = ?').bind(today, playerHash).first()
    if (scored) return json({ status: 'already_submitted', date: today })
    const existing = await env.DAILY_DB.prepare('SELECT ticket_id, consumed_at, expires_at FROM daily_tickets WHERE date = ? AND player_hash = ?').bind(today, playerHash).first<TicketRow>()
    if (existing) {
      if (existing.consumed_at !== null) return json({ status: 'already_submitted', date: today })
      if (existing.expires_at >= now) return json({ status: 'ok', ticketId: existing.ticket_id, date: today, issuedAt: existing.expires_at - TICKET_TTL_MS })
      return json({ status: 'error', error: 'ticket_expired' }, 409)
    }
    const ticketId = crypto.randomUUID()
    try {
      await env.DAILY_DB.prepare('INSERT INTO daily_tickets (ticket_id, date, player_hash, rule_id, hero_id, chapter_id, issued_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(ticketId, today, playerHash, body.ruleId, body.heroId, body.chapterId, now, now + TICKET_TTL_MS).run()
      return json({ status: 'ok', ticketId, date: today, issuedAt: now })
    } catch {
      // Concurrent start retries converge on the first issued ticket.
      const raced = await env.DAILY_DB.prepare('SELECT ticket_id, consumed_at, expires_at FROM daily_tickets WHERE date = ? AND player_hash = ?').bind(today, playerHash).first<TicketRow>()
      if (raced && raced.consumed_at === null && raced.expires_at >= now) return json({ status: 'ok', ticketId: raced.ticket_id, date: today, issuedAt: raced.expires_at - TICKET_TTL_MS })
      if (raced?.consumed_at !== null && raced?.consumed_at !== undefined) return json({ status: 'already_submitted', date: today })
      return json({ status: 'error', error: 'ticket_issue_failed' }, 503)
    }
  } catch (error) {
    console.error('daily/start failed', error)
    return json({ status: 'error', error: 'service_unavailable' }, 500)
  }
}

export const onRequest: Handler = async ({ request }) => request.method === 'OPTIONS' ? new Response(null, { status: 204 }) : json({ status: 'error', error: 'method_not_allowed' }, 405, { allow: 'POST, OPTIONS' })
