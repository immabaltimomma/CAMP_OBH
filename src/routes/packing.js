/* Group kit and personal packing lists.

   Takes the request context and returns a Response, or null when none of
   its routes match, so the table in index.js can carry on down the list. */

import { fail, json, ok } from '../http/responses.js';
import { bool, id, sanitizeText } from '../util.js';
import {
  seedPersonalPacking,
} from '../queries.js';
import { requireMember } from '../auth/session.js';

export async function handlePacking({ request, env, url, ctx, body, method, p }) {
  let m;   // captures from a path-pattern route
  if (p === '/api/packing' && method === 'GET') {
    const guard = requireMember(ctx); if (guard) return guard;
    // Self-healing: a member who arrived before the template existed still
    // gets the pre-loaded list the first time they open this screen. No-ops
    // once they have any items of their own.
    await seedPersonalPacking(env, ctx.member.id);
    const [group, personal] = await Promise.all([
      env.DB.prepare(`
        SELECT g.*, o.display_name AS owner_name, c.display_name AS checked_by_name
        FROM packing_group_items g
        LEFT JOIN members o ON o.id = g.owner_id
        LEFT JOIN members c ON c.id = g.checked_by
        ORDER BY g.sort_order, g.id`).all(),
      env.DB.prepare('SELECT * FROM packing_personal_items WHERE member_id = ? ORDER BY sort_order, id')
        .bind(ctx.member.id).all(),
    ]);
    return json({ ok: true, group: group.results, personal: personal.results });
  }

  if (p === '/api/packing/group' && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    const label = sanitizeText(body.label, 160);
    if (!label) return fail('Name the item');
    await env.DB.prepare(
      `INSERT INTO packing_group_items (label, category, owner_id, sort_order)
       VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort_order),0)+1 FROM packing_group_items))`)
      .bind(label, sanitizeText(body.category, 60) || 'Shared kit', sanitizeText(body.owner_id, 80)).run();
    return ok();
  }

  if ((m = p.match(/^\/api\/packing\/group\/(\d+)$/)) && (method === 'PATCH' || method === 'DELETE')) {
    const guard = requireMember(ctx); if (guard) return guard;
    const itemId = Number(m[1]);
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM packing_group_items WHERE id = ?').bind(itemId).run();
      return ok();
    }
    if ('checked' in body) {
      await env.DB.prepare('UPDATE packing_group_items SET checked = ?, checked_by = ? WHERE id = ?')
        .bind(bool(body.checked), body.checked ? ctx.member.id : null, itemId).run();
    }
    if ('owner_id' in body) {
      await env.DB.prepare('UPDATE packing_group_items SET owner_id = ? WHERE id = ?')
        .bind(sanitizeText(body.owner_id, 80), itemId).run();
    }
    return ok();
  }

  if (p === '/api/packing/personal' && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    if (body.reset === true) { await seedPersonalPacking(env, ctx.member.id, true); return ok(); }
    const label = sanitizeText(body.label, 160);
    if (!label) return fail('Name the item');
    await env.DB.prepare(
      `INSERT INTO packing_personal_items (member_id, label, category, origin, sort_order)
       VALUES (?, ?, ?, 'custom',
         (SELECT COALESCE(MAX(sort_order),0)+1 FROM packing_personal_items WHERE member_id = ?))`)
      .bind(ctx.member.id, label, sanitizeText(body.category, 60) || 'General', ctx.member.id).run();
    return ok();
  }

  if ((m = p.match(/^\/api\/packing\/personal\/(\d+)$/)) && (method === 'PATCH' || method === 'DELETE')) {
    const guard = requireMember(ctx); if (guard) return guard;
    const itemId = Number(m[1]);
    const owned = await env.DB.prepare(
      'SELECT id FROM packing_personal_items WHERE id = ? AND member_id = ?')
      .bind(itemId, ctx.member.id).first();
    if (!owned) return fail('That is not your item', 403);
    if (method === 'DELETE') {
      await env.DB.prepare('DELETE FROM packing_personal_items WHERE id = ?').bind(itemId).run();
    } else {
      await env.DB.prepare('UPDATE packing_personal_items SET checked = ? WHERE id = ?')
        .bind(bool(body.checked), itemId).run();
    }
    return ok();
  }

  return null;
}
