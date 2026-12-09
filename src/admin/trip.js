/* Camp Office: the overview panel, trip configuration, and the passcodes.

   Every route here runs behind the admin guard in admin/index.js. Each
   returns a Response, or null when none of its routes match. */

import { EXPORTABLE } from './tables.js';
import { fail, json, ok } from '../http/responses.js';
import { hashPasscode } from '../auth/crypto.js';
import { putSetting } from '../db/settings.js';
import { id, sanitizeText } from '../util.js';
import {
  loadBalances,
} from '../queries.js';

export async function handleTrip({ request, env, url, ctx, body, method, rest }) {
  if (rest === '/overview' && method === 'GET') {
    const [counts, balances, sample] = await Promise.all([
      env.DB.batch([
        env.DB.prepare('SELECT COUNT(*) AS n FROM members'),
        env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE claimed_at IS NOT NULL'),
        env.DB.prepare('SELECT COUNT(*) AS n FROM events'),
        env.DB.prepare(`SELECT COUNT(*) AS n FROM events WHERE kind = 'set'`),
        env.DB.prepare(`SELECT COUNT(*) AS n FROM events WHERE kind = 'field_trip'`),
        env.DB.prepare('SELECT COUNT(*) AS n FROM field_trip_signups WHERE withdrawn_at IS NULL'),
        env.DB.prepare('SELECT COUNT(*) AS n FROM flights'),
      ]),
      loadBalances(env),
      env.DB.prepare(`
        SELECT (SELECT COUNT(*) FROM members WHERE is_sample = 1)
             + (SELECT COUNT(*) FROM events WHERE is_sample = 1)
             + (SELECT COUNT(*) FROM announcements WHERE is_sample = 1)
             + (SELECT COUNT(*) FROM statuses WHERE is_sample = 1)
             + (SELECT COUNT(*) FROM packing_group_items WHERE is_sample = 1)
             + (SELECT COUNT(*) FROM dining_reservations WHERE is_sample = 1)
             + (SELECT COUNT(*) FROM shared_notes WHERE is_sample = 1)
             + (SELECT COUNT(*) FROM polls WHERE is_sample = 1)
             + (SELECT COUNT(*) FROM activity WHERE is_sample = 1) AS n`).first(),
    ]);
    const [members, claimed, events, sets, trips, signups, flights] = counts.map((c) => c.results[0].n);
    const owed = Object.values(balances).reduce((a, b) => a + Math.max(0, b.balance_cents), 0);
    return json({
      ok: true,
      counts: { members, claimed, events, sets, trips, signups, flights },
      outstanding_cents: owed,
      sample_rows: sample.n,
      exportable: EXPORTABLE,
      photo_uploads: !!env.PHOTOS,
    });
  }

  if (rest === '/trip' && method === 'PUT') {
    const cur = await env.DB.prepare('SELECT * FROM trip WHERE id = 1').first();
    const pick = (key, max = 300) => {
      const v = sanitizeText(body[key], max);
      return v === null ? cur[key] : v;
    };
    await env.DB.prepare(`
      UPDATE trip SET brand_name = ?, tagline = ?, event_name = ?, start_date = ?,
        end_date = ?, countdown_target = ?, venue_name = ?, venue_city = ?,
        venue_country = ?, timezone = ?, arrival_airport = ?, organizer_name = ?,
        venmo_handle = ?, medical_line = ?, consulate_name = ?, consulate_phone = ?,
        consulate_address = ?, disclaimer = ?, updated_at = datetime('now')
      WHERE id = 1`)
      .bind(pick('brand_name', 60), pick('tagline', 80), pick('event_name', 120),
            pick('start_date', 10), pick('end_date', 10), pick('countdown_target', 40),
            pick('venue_name', 160), pick('venue_city', 120), pick('venue_country', 80),
            pick('timezone', 60), pick('arrival_airport', 8), pick('organizer_name', 80),
            (sanitizeText(body.venmo_handle, 60) || cur.venmo_handle).replace(/^@/, ''),
            pick('medical_line', 300), pick('consulate_name', 160),
            pick('consulate_phone', 160), pick('consulate_address', 400),
            pick('disclaimer', 600)).run();
    return ok({ trip: await env.DB.prepare('SELECT * FROM trip WHERE id = 1').first() });
  }

  if (rest === '/passcodes' && method === 'POST') {
    const group = sanitizeText(body.group_passcode, 200);
    const admin = sanitizeText(body.admin_passcode, 200);
    if (!group && !admin) return fail('Nothing to change');
    if (group && group.length < 4) return fail('Group passcode needs at least 4 characters');
    if (admin && admin.length < 4) return fail('Admin code needs at least 4 characters');
    if (group && admin && group === admin) return fail('The two codes must be different');
    if (group) await putSetting(env, 'group_passcode', await hashPasscode(group));
    if (admin) await putSetting(env, 'admin_passcode', await hashPasscode(admin));
    return ok({ changed: [group && 'group', admin && 'admin'].filter(Boolean) });
  }

  return null;
}
