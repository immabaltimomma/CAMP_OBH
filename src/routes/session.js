/* Gate, roster, sign in and out, and the one-time setup.

   Takes the request context and returns a Response, or null when none of
   its routes match, so the table in index.js can carry on down the list. */

import { hashPasscode, sign, verifyPasscode } from '../auth/crypto.js';
import { getSetting, putSetting } from '../db/settings.js';
import { clearCookie, setCookie } from '../http/cookies.js';
import { fail, json, ok } from '../http/responses.js';
import { id, phaseFor, sanitizeText, venueToday } from '../util.js';
import {
  logActivity, publicMember, seedPersonalPacking, tripRow,
} from '../queries.js';
import { ADMIN_COOKIE, GATE_COOKIE, MEMBER_COOKIE, requireGate, requireMember } from '../auth/session.js';

export async function handleSession({ request, env, url, ctx, body, method, p }) {
  if (p === '/api/bootstrap' && method === 'GET') {
    const groupHash = await getSetting(env, 'group_passcode');
    const trip = await tripRow(env);
    return json({
      ok: true,
      needs_setup: !groupHash,
      gate: ctx.gate,
      me: ctx.member ? await publicMember(env, ctx.member, true) : null,
      is_admin: ctx.admin,
      trip,
      phase: phaseFor(trip),
      today: venueToday(trip?.timezone),
      photo_uploads: !!env.PHOTOS,
    });
  }

  if (p === '/api/setup' && method === 'POST') {
    if (await getSetting(env, 'group_passcode')) return fail('Already set up', 409);
    const group = sanitizeText(body.group_passcode, 200);
    const admin = sanitizeText(body.admin_passcode, 200);
    const name = sanitizeText(body.display_name, 80) || 'Candace';
    if (!group || group.length < 4) return fail('Group passcode needs at least 4 characters');
    if (!admin || admin.length < 4) return fail('Admin code needs at least 4 characters');
    if (group === admin) return fail('The admin code must be different from the group passcode');
    await putSetting(env, 'group_passcode', await hashPasscode(group));
    await putSetting(env, 'admin_passcode', await hashPasscode(admin));

    let me = await env.DB.prepare('SELECT * FROM members WHERE role = ? ORDER BY created_at LIMIT 1')
      .bind('admin').first();
    if (!me) {
      const newId = id();
      await env.DB.prepare(
        `INSERT INTO members (id, display_name, role, avatar_tone, claimed_at)
         VALUES (?, ?, 'admin', 'burgundy', datetime('now'))`).bind(newId, name).run();
      me = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(newId).first();
    }
    const headers = new Headers();
    headers.append('set-cookie', setCookie(GATE_COOKIE, await sign(ctx.secret, 'gate')));
    headers.append('set-cookie', setCookie(MEMBER_COOKIE, await sign(ctx.secret, `member:${me.id}`)));
    headers.append('set-cookie', setCookie(ADMIN_COOKIE, await sign(ctx.secret, `admin:${me.id}`)));
    return json({ ok: true, me: await publicMember(env, me, true) }, { headers });
  }

  if (p === '/api/gate' && method === 'POST') {
    const passed = await verifyPasscode(sanitizeText(body.passcode, 200) || '',
                                        await getSetting(env, 'group_passcode'));
    if (!passed) return fail('That passcode did not match', 401);
    return json({ ok: true }, {
      headers: { 'set-cookie': setCookie(GATE_COOKIE, await sign(ctx.secret, 'gate')) },
    });
  }

  if (p === '/api/roster' && method === 'GET') {
    const guard = requireGate(ctx); if (guard) return guard;
    const { results } = await env.DB
      .prepare('SELECT id, display_name, claimed_at, is_sample FROM members ORDER BY display_name').all();
    return json({ ok: true, roster: results });
  }

  if (p === '/api/claim' && method === 'POST') {
    const guard = requireGate(ctx); if (guard) return guard;
    let memberId = sanitizeText(body.member_id, 80);
    if (memberId) {
      const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(memberId).first();
      if (!row) return fail('That name is not on the roster');
    } else {
      const name = sanitizeText(body.display_name, 80);
      if (!name) return fail('Enter the name you want the crew to see');
      const clash = await env.DB.prepare('SELECT id FROM members WHERE lower(display_name) = lower(?)')
        .bind(name).first();
      if (clash) return fail('Somebody is already using that name. Pick it from the roster instead.');
      memberId = id();
      await env.DB.prepare(
        `INSERT INTO members (id, display_name, avatar_tone, claimed_at)
         VALUES (?, ?, ?, datetime('now'))`)
        .bind(memberId, name, ['green', 'burgundy', 'charcoal', 'marigold', 'mustard'][Math.floor(Math.random() * 5)])
        .run();
      await seedPersonalPacking(env, memberId);
      await logActivity(env, memberId, 'joined', `${name} joined the crew`);
    }
    await env.DB.prepare(
      `UPDATE members SET claimed_at = COALESCE(claimed_at, datetime('now')),
         last_seen_at = datetime('now') WHERE id = ?`).bind(memberId).run();
    await seedPersonalPacking(env, memberId);
    const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(memberId).first();
    return json({ ok: true, me: await publicMember(env, row, true) }, {
      headers: { 'set-cookie': setCookie(MEMBER_COOKIE, await sign(ctx.secret, `member:${memberId}`)) },
    });
  }

  if (p === '/api/signout' && method === 'POST') {
    const headers = new Headers();
    for (const c of [MEMBER_COOKIE, ADMIN_COOKIE]) headers.append('set-cookie', clearCookie(c));
    return json({ ok: true }, { headers });
  }

  if (p === '/api/admin-unlock' && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    if (ctx.member.role !== 'admin') return fail('This account is not an administrator', 403);
    const passed = await verifyPasscode(sanitizeText(body.code, 200) || '',
                                        await getSetting(env, 'admin_passcode'));
    if (!passed) return fail('That admin code did not match', 401);
    return json({ ok: true }, {
      headers: { 'set-cookie': setCookie(ADMIN_COOKIE, await sign(ctx.secret, `admin:${ctx.member.id}`), { maxAge: 60 * 60 * 12 }) },
    });
  }

  return null;
}
