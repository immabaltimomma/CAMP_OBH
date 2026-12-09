/* Camp Office: stages, listings, the bulk importer, and the schedule read.

   Every route here runs behind the admin guard in admin/index.js. Each
   returns a Response, or null when none of its routes match. */

import { EVENT_CHILDREN } from './tables.js';
import { fail, json, ok } from '../http/responses.js';
import { id, sanitizeText } from '../util.js';
import {
  EVENT_KINDS, loadSchedule,
} from '../queries.js';

export async function handleEvents({ request, env, url, ctx, body, method, rest }) {
  let m;   // captures from a path-pattern route
  if (rest === '/stages' && method === 'POST') {
    const name = sanitizeText(body.name, 120);
    if (!name) return fail('Name the stage');
    await env.DB.prepare(`
      INSERT INTO stages (name, blurb, sort_order)
      VALUES (?, ?, (SELECT COALESCE(MAX(sort_order),0)+1 FROM stages))`)
      .bind(name, sanitizeText(body.blurb, 300)).run();
    return ok();
  }

  if ((m = rest.match(/^\/stages\/(\d+)$/))) {
    const stageId = Number(m[1]);
    if (method === 'PUT') {
      const name = sanitizeText(body.name, 120);
      if (!name) return fail('Name the stage');
      await env.DB.prepare('UPDATE stages SET name = ?, blurb = ?, sort_order = ? WHERE id = ?')
        .bind(name, sanitizeText(body.blurb, 300), Number(body.sort_order) || 0, stageId).run();
      return ok();
    }
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM stages WHERE id = ?').bind(stageId).run();
      return ok();
    }
  }

  if (rest === '/events' && method === 'POST') {
    const res = await insertEvent(env, body, ctx.member.id);
    return res.error ? fail(res.error) : ok({ id: res.id });
  }

  if (rest === '/events/bulk' && method === 'POST') {
    const text = String(body.text || '');
    if (!text.trim()) return fail('Paste some lines first');
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const stages = await env.DB.prepare('SELECT id, name FROM stages').all();
    const errors = [];
    let inserted = 0;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^(day|date)\s*[|\t]/i.test(line)) continue;         // skip a header row
      const cols = (line.includes('\t') ? line.split('\t') : line.split('|')).map((c) => c.trim());
      const [day, start, end, kind, stageName, title, location, description,
             price, capacity, deadline] = cols;
      const stage = stages.results.find(
        (s) => stageName && s.name.toLowerCase() === stageName.toLowerCase());
      if (stageName && !stage) {
        errors.push({ line: i + 1, message: `Unknown stage "${stageName}"` });
        continue;
      }
      const res = await insertEvent(env, {
        day, start_time: start, end_time: end, kind: kind || 'set',
        stage_id: stage ? stage.id : null, title, location_text: location,
        description, price: price, capacity: capacity, signup_deadline: deadline,
      }, ctx.member.id);
      if (res.error) errors.push({ line: i + 1, message: res.error });
      else inserted++;
    }
    return json({ ok: true, inserted, errors });
  }

  if ((m = rest.match(/^\/events\/(\d+)$/))) {
    const eventId = Number(m[1]);
    if (method === 'PUT') {
      const title = sanitizeText(body.title, 160);
      const day = sanitizeText(body.day, 10);
      const kind = EVENT_KINDS.includes(body.kind) ? body.kind : null;
      if (!title) return fail('Give it a title');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return fail('Day must be YYYY-MM-DD');
      if (!kind) return fail('Pick a listing type');
      await env.DB.prepare(`
        UPDATE events SET title = ?, kind = ?, stage_id = ?, location_text = ?, day = ?,
          start_time = ?, end_time = ?, description = ? WHERE id = ?`)
        .bind(title, kind, body.stage_id ? Number(body.stage_id) : null,
              sanitizeText(body.location_text, 200), day,
              sanitizeText(body.start_time, 5), sanitizeText(body.end_time, 5),
              sanitizeText(body.description, 2000), eventId).run();
      if (kind === 'field_trip') await upsertFieldTrip(env, eventId, body);
      else await env.DB.prepare('DELETE FROM field_trip_details WHERE event_id = ?').bind(eventId).run();
      return ok();
    }
    if (method === 'DELETE') {
      for (const t of ['payments', 'field_trip_signups', 'event_rsvps', 'field_trip_details']) {
        await env.DB.prepare(`DELETE FROM ${t} WHERE event_id = ?`).bind(eventId).run();
      }
      await env.DB.prepare('DELETE FROM events WHERE id = ?').bind(eventId).run();
      return ok();
    }
  }

  if (rest === '/schedule' && method === 'GET') {
    const data = await loadSchedule(env, ctx.member.id);
    return json({ ok: true, ...data });
  }

  return null;
}

// ------------------------------------------------------------- helpers
// ------------------------------------------------------------------ helpers
async function insertEvent(env, body, memberId) {
  const title = sanitizeText(body.title, 160);
  const day = sanitizeText(body.day, 10);
  const kind = EVENT_KINDS.includes(body.kind) ? body.kind : null;
  if (!title) return { error: 'Missing a title' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day || '')) return { error: `Day must be YYYY-MM-DD, got "${body.day || ''}"` };
  if (!kind) return { error: `Unknown listing type "${body.kind || ''}"` };
  const time = (v) => {
    const s = sanitizeText(v, 5);
    if (!s) return null;
    return /^\d{2}:\d{2}$/.test(s) ? s : undefined;
  };
  const start = time(body.start_time);
  const end = time(body.end_time);
  if (start === undefined || end === undefined) return { error: 'Times must look like 21:30' };

  const res = await env.DB.prepare(`
    INSERT INTO events (title, kind, stage_id, location_text, day, start_time, end_time,
                        description, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(title, kind, body.stage_id ? Number(body.stage_id) : null,
          sanitizeText(body.location_text, 200), day, start, end,
          sanitizeText(body.description, 2000), memberId).run();
  const eventId = res.meta.last_row_id;
  if (kind === 'field_trip') await upsertFieldTrip(env, eventId, body);
  return { id: eventId };
}

async function upsertFieldTrip(env, eventId, body) {
  const money = (v) => {
    if (v === null || v === undefined || v === '') return 0;
    const n = Number(String(v).replace(/[^0-9.]/g, ''));
    return Number.isNaN(n) ? 0 : Math.round(n * 100);
  };
  const cap = body.capacity === '' || body.capacity === null || body.capacity === undefined
    ? null : Math.max(0, Math.round(Number(body.capacity)));
  await env.DB.prepare(`
    INSERT INTO field_trip_details (event_id, price_cents, capacity, signup_deadline, meeting_point)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(event_id) DO UPDATE SET price_cents = excluded.price_cents,
      capacity = excluded.capacity, signup_deadline = excluded.signup_deadline,
      meeting_point = excluded.meeting_point`)
    .bind(eventId,
          body.price_cents !== undefined ? Math.max(0, Math.round(Number(body.price_cents) || 0)) : money(body.price),
          Number.isNaN(cap) ? null : cap,
          sanitizeText(body.signup_deadline, 10),
          sanitizeText(body.meeting_point, 200)).run();
}
