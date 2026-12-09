/* Flights, trip info, shared notes, and dining.

   Takes the request context and returns a Response, or null when none of
   its routes match, so the table in index.js can carry on down the list. */

import { fail, json, ok } from '../http/responses.js';
import { bool, id, minutesBetween, sanitizeText } from '../util.js';
import {
  logActivity, tripRow,
} from '../queries.js';
import { requireMember } from '../auth/session.js';

export async function handleTrip({ request, env, url, ctx, body, method, p }) {
  let m;   // captures from a path-pattern route
  if (p === '/api/flights' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const [mine, all] = await Promise.all([
      env.DB.prepare('SELECT * FROM flights WHERE member_id = ?').bind(ctx.member.id).all(),
      env.DB.prepare(`
        SELECT f.*, m.display_name, m.share_flights
        FROM flights f JOIN members m ON m.id = f.member_id`).all(),
    ]);
    const matches = {};
    for (const dir of ['arrival', 'departure']) {
      const own = mine.results.find((f) => f.direction === dir);
      matches[dir] = [];
      if (!own || !own.scheduled_at || !own.share_transfer) continue;
      for (const other of all.results) {
        if (other.member_id === ctx.member.id) continue;
        if (other.direction !== dir || !other.scheduled_at) continue;
        if (!other.share_transfer) continue;
        if (!other.share_flights) continue;
        if (other.airport !== own.airport) continue;
        const gap = minutesBetween(own.scheduled_at, other.scheduled_at);
        if (gap <= 90) {
          matches[dir].push({
            member_id: other.member_id, display_name: other.display_name,
            airline: other.airline, flight_number: other.flight_number,
            scheduled_at: other.scheduled_at, minutes_apart: Math.round(gap),
          });
        }
      }
      matches[dir].sort((a, b) => a.minutes_apart - b.minutes_apart);
    }
    const visible = all.results.filter((f) => f.share_flights || f.member_id === ctx.member.id);
    return json({ ok: true, mine: mine.results, all: visible, matches });
  }

  if (p === '/api/flights' && method === 'PUT') {
    const guard = requireMember(ctx); if (guard) return guard;
    const direction = body.direction === 'departure' ? 'departure' : 'arrival';
    const scheduled = sanitizeText(body.scheduled_at, 20);
    if (scheduled && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(scheduled)) {
      return fail('Use the date and time pickers for the flight time');
    }
    await env.DB.prepare(`
      INSERT INTO flights (member_id, direction, airline, flight_number, airport,
                           scheduled_at, share_transfer, notes, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(member_id, direction) DO UPDATE SET
        airline = excluded.airline, flight_number = excluded.flight_number,
        airport = excluded.airport, scheduled_at = excluded.scheduled_at,
        share_transfer = excluded.share_transfer, notes = excluded.notes,
        updated_at = excluded.updated_at`)
      .bind(ctx.member.id, direction, sanitizeText(body.airline, 60),
            sanitizeText(body.flight_number, 20), sanitizeText(body.airport, 8) || 'CUN',
            scheduled, bool(body.share_transfer), sanitizeText(body.notes, 300)).run();
    await logActivity(env, ctx.member.id, 'flight',
      `${ctx.member.display_name} updated an ${direction} flight`);
    return ok();
  }

  if ((m = p.match(/^\/api\/flights\/(arrival|departure)$/)) && method === 'DELETE') {
    const guard = requireMember(ctx); if (guard) return guard;
    await env.DB.prepare('DELETE FROM flights WHERE member_id = ? AND direction = ?')
      .bind(ctx.member.id, m[1]).run();
    return ok();
  }

  if (p === '/api/trip-info' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    const [blocks, dining, notes, trip] = await Promise.all([
      env.DB.prepare('SELECT * FROM info_blocks ORDER BY section, sort_order, id').all(),
      env.DB.prepare(`
        SELECT d.*, m.display_name AS created_by_name FROM dining_reservations d
        LEFT JOIN members m ON m.id = d.created_by ORDER BY d.reserved_at`).all(),
      env.DB.prepare(`
        SELECT n.*, m.display_name FROM shared_notes n
        LEFT JOIN members m ON m.id = n.member_id ORDER BY n.created_at DESC`).all(),
      tripRow(env),
    ]);
    return json({ ok: true, blocks: blocks.results, dining: dining.results, notes: notes.results, trip });
  }

  if (p === '/api/shared-notes' && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    const text = sanitizeText(body.body, 1000);
    if (!text) return fail('Write something first');
    await env.DB.prepare('INSERT INTO shared_notes (member_id, body) VALUES (?, ?)')
      .bind(ctx.member.id, text).run();
    return ok();
  }

  if ((m = p.match(/^\/api\/shared-notes\/(\d+)$/)) && method === 'DELETE') {
    const guard = requireMember(ctx); if (guard) return guard;
    const row = await env.DB.prepare('SELECT * FROM shared_notes WHERE id = ?').bind(Number(m[1])).first();
    if (!row) return fail('Already gone', 404);
    if (row.member_id !== ctx.member.id && !ctx.admin) return fail('That is not your note', 403);
    await env.DB.prepare('DELETE FROM shared_notes WHERE id = ?').bind(row.id).run();
    return ok();
  }

  if (p === '/api/dining' && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    const restaurant = sanitizeText(body.restaurant, 120);
    if (!restaurant) return fail('Name the restaurant');
    await env.DB.prepare(`
      INSERT INTO dining_reservations (restaurant, reserved_at, party_note, dress_code, created_by)
      VALUES (?, ?, ?, ?, ?)`)
      .bind(restaurant, sanitizeText(body.reserved_at, 20), sanitizeText(body.party_note, 200),
            sanitizeText(body.dress_code, 120), ctx.member.id).run();
    return ok();
  }

  if ((m = p.match(/^\/api\/dining\/(\d+)$/)) && method === 'DELETE') {
    const guard = requireMember(ctx); if (guard) return guard;
    const row = await env.DB.prepare('SELECT * FROM dining_reservations WHERE id = ?').bind(Number(m[1])).first();
    if (!row) return fail('Already gone', 404);
    if (row.created_by !== ctx.member.id && !ctx.admin) return fail('That is not your reservation', 403);
    await env.DB.prepare('DELETE FROM dining_reservations WHERE id = ?').bind(row.id).run();
    return ok();
  }

  return null;
}
