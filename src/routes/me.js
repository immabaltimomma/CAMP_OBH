/* The signed-in member's own record, including their photo.

   Takes the request context and returns a Response, or null when none of
   its routes match, so the table in index.js can carry on down the list. */

import { fail, ok } from '../http/responses.js';
import { bool, id, sanitizeText } from '../util.js';
import {
  publicMember,
} from '../queries.js';
import { requireMember } from '../auth/session.js';

export async function handleMe({ request, env, url, ctx, body, method, p }) {
  if (p === '/api/me/photo' && method === 'POST') {
    const guard = requireMember(ctx); if (guard) return guard;
    if (!env.PHOTOS) {
      return fail('Photo storage is not switched on for this app yet. Ask Candace to enable R2.', 503);
    }
    const form = await request.formData().catch(() => null);
    const file = form && form.get('photo');
    if (!file || typeof file === 'string') return fail('Choose an image file');
    if (!/^image\/(jpeg|png|webp)$/.test(file.type || '')) {
      return fail('Use a JPEG, PNG or WebP image');
    }
    if (file.size > 5 * 1024 * 1024) return fail('Keep photos under 5 MB');
    const key = `members/${ctx.member.id}/${Date.now()}`;
    await env.PHOTOS.put(key, file.stream(), { httpMetadata: { contentType: file.type } });
    if (ctx.member.photo_key) await env.PHOTOS.delete(ctx.member.photo_key).catch(() => {});
    await env.DB.prepare('UPDATE members SET photo_key = ? WHERE id = ?')
      .bind(key, ctx.member.id).run();
    return ok({ photo_key: key });
  }

  if (p === '/api/me' && method === 'PATCH') {
    const guard = requireMember(ctx); if (guard) return guard;
    const fields = {
      display_name: sanitizeText(body.display_name, 80) || ctx.member.display_name,
      pronouns: sanitizeText(body.pronouns, 40),
      favorite_songs: sanitizeText(body.favorite_songs, 1000),
      about: sanitizeText(body.about, 1000),
      room_number: sanitizeText(body.room_number, 20),
      arrival_note: sanitizeText(body.arrival_note, 200),
      departure_note: sanitizeText(body.departure_note, 200),
      avatar_tone: ['green', 'burgundy', 'charcoal', 'marigold', 'mustard'].includes(body.avatar_tone)
        ? body.avatar_tone : ctx.member.avatar_tone,
      share_room: bool(body.share_room),
      share_flights: bool(body.share_flights),
      share_itinerary: bool(body.share_itinerary),
    };
    await env.DB.prepare(`
      UPDATE members SET display_name = ?, pronouns = ?, favorite_songs = ?, about = ?,
        room_number = ?, arrival_note = ?, departure_note = ?, avatar_tone = ?,
        share_room = ?, share_flights = ?, share_itinerary = ? WHERE id = ?`)
      .bind(...Object.values(fields), ctx.member.id).run();
    const row = await env.DB.prepare('SELECT * FROM members WHERE id = ?').bind(ctx.member.id).first();
    return ok({ me: await publicMember(env, row, true) });
  }

  if (p === '/api/me/photo' && method === 'DELETE') {
    const guard = requireMember(ctx); if (guard) return guard;
    if (ctx.member.photo_key && env.PHOTOS) await env.PHOTOS.delete(ctx.member.photo_key);
    await env.DB.prepare('UPDATE members SET photo_key = NULL WHERE id = ?').bind(ctx.member.id).run();
    return ok();
  }

  return null;
}
