/* Camp Office: the roster and what each camper owes.

   Every route here runs behind the admin guard in admin/index.js. Each
   returns a Response, or null when none of its routes match. */

import { MEMBER_CHILDREN } from './tables.js';
import { fail, json, ok } from '../http/responses.js';
import { id, sanitizeText } from '../util.js';

export async function handleMembers({ request, env, url, ctx, body, method, rest }) {
  let m;   // captures from a path-pattern route
  if (rest === '/members' && method === 'POST') {
    const name = sanitizeText(body.display_name, 80);
    if (!name) return fail('Name the person');
    const clash = await env.DB.prepare('SELECT id FROM members WHERE lower(display_name) = lower(?)')
      .bind(name).first();
    if (clash) return fail('That name is already on the roster');
    const newId = id();
    await env.DB.prepare(
      `INSERT INTO members (id, display_name, role, avatar_tone) VALUES (?, ?, ?, ?)`)
      .bind(newId, name, body.role === 'admin' ? 'admin' : 'member',
            ['green', 'burgundy', 'charcoal', 'marigold', 'mustard'][Math.floor(Math.random() * 5)]).run();
    return ok({ id: newId });
  }

  if ((m = rest.match(/^\/members\/([\w-]+)$/))) {
    const memberId = m[1];
    if (method === 'PATCH') {
      const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(memberId).first();
      if (!row) return fail('No such member', 404);
      const name = sanitizeText(body.display_name, 80) || row.display_name;
      const role = body.role === 'admin' ? 'admin' : body.role === 'member' ? 'member' : row.role;
      // The fun title under a name on the roster. An empty string clears it;
      // leaving the field out entirely keeps whatever is there.
      const roleTag = body.role_tag === undefined
        ? row.role_tag : (sanitizeText(body.role_tag, 40) || null);
      if (row.role === 'admin' && role === 'member') {
        const admins = await env.DB.prepare(`SELECT COUNT(*) AS n FROM members WHERE role = 'admin'`).first();
        if (admins.n <= 1) return fail('There has to be at least one administrator');
      }
      await env.DB.prepare('UPDATE members SET display_name = ?, role = ?, role_tag = ? WHERE id = ?')
        .bind(name, role, roleTag, memberId).run();
      return ok();
    }
    if (method === 'DELETE') {
      if (memberId === ctx.member.id) return fail('You cannot remove yourself');
      const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(memberId).first();
      if (!row) return fail('No such member', 404);
      if (row.photo_key && env.PHOTOS) await env.PHOTOS.delete(row.photo_key).catch(() => {});
      for (const t of MEMBER_CHILDREN) {
        await env.DB.prepare(`DELETE FROM ${t} WHERE member_id = ?`).bind(memberId).run();
      }
      await env.DB.prepare('DELETE FROM members WHERE id = ?').bind(memberId).run();
      return ok();
    }
  }

  if (rest === '/payments' && method === 'POST') {
    const eventId = Number(body.event_id);
    const memberId = sanitizeText(body.member_id, 80);
    const status = ['unpaid', 'partial', 'paid'].includes(body.status) ? body.status : null;
    if (!eventId || !memberId || !status) return fail('Need the trip, the person and a status');
    const detail = await env.DB.prepare('SELECT price_cents FROM field_trip_details WHERE event_id = ?')
      .bind(eventId).first();
    if (!detail) return fail('That is not a field trip', 404);
    let amount = body.amount_paid_cents === undefined || body.amount_paid_cents === null
      ? null : Math.max(0, Math.round(Number(body.amount_paid_cents)));
    if (amount === null || Number.isNaN(amount)) {
      amount = status === 'paid' ? detail.price_cents : status === 'unpaid' ? 0 : 0;
    }
    if (status === 'paid') amount = detail.price_cents;
    if (status === 'unpaid') amount = 0;
    await env.DB.prepare(`
      INSERT INTO payments (event_id, member_id, status, amount_paid_cents, paid_on, note, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(event_id, member_id) DO UPDATE SET status = excluded.status,
        amount_paid_cents = excluded.amount_paid_cents, paid_on = excluded.paid_on,
        note = excluded.note, updated_at = excluded.updated_at`)
      .bind(eventId, memberId, status, amount,
            sanitizeText(body.paid_on, 10), sanitizeText(body.note, 300)).run();
    return ok();
  }

  if (rest === '/payments' && method === 'GET') {
    const { results } = await env.DB.prepare(`
      SELECT s.event_id, e.title, s.member_id, m.display_name, d.price_cents,
             COALESCE(p.status,'unpaid') AS status,
             COALESCE(p.amount_paid_cents,0) AS amount_paid_cents,
             p.paid_on, p.note
      FROM field_trip_signups s
      JOIN events e ON e.id = s.event_id
      JOIN members m ON m.id = s.member_id
      JOIN field_trip_details d ON d.event_id = s.event_id
      LEFT JOIN payments p ON p.event_id = s.event_id AND p.member_id = s.member_id
      WHERE s.withdrawn_at IS NULL
      ORDER BY e.day, e.title, m.display_name`).all();
    return json({ ok: true, rows: results });
  }

  return null;
}
