// Shared database queries used by both the member and admin routers.
import { slotMinutes } from './util.js';

export const STATUS_PRESETS = [
  'at_the_show', 'at_the_beach', 'at_the_pool', 'getting_food',
  'at_the_bar', 'back_at_the_room', 'looking_for_the_crew', 'other',
];
export const RSVP_STATUSES = ['going', 'interested', 'maybe'];
export const EVENT_KINDS = ['set', 'artist_activity', 'resort_experience', 'field_trip', 'meetup'];

export const tripRow = (env) => env.DB.prepare('SELECT * FROM trip WHERE id = 1').first();

export async function publicMember(env, row, viewerIsSelf = false) {
  return {
    id: row.id,
    display_name: row.display_name,
    role: row.role,
    role_tag: row.role_tag,          // the fun title under the name
    pronouns: row.pronouns,
    photo_key: row.photo_key,
    avatar_tone: row.avatar_tone,
    favorite_songs: row.favorite_songs,
    about: row.about,
    // Members choose what the group sees. Self always sees own values.
    room_number: viewerIsSelf || row.share_room ? row.room_number : null,
    arrival_note: viewerIsSelf || row.share_flights ? row.arrival_note : null,
    departure_note: viewerIsSelf || row.share_flights ? row.departure_note : null,
    share_room: row.share_room,
    share_flights: row.share_flights,
    share_itinerary: row.share_itinerary,
    claimed: !!row.claimed_at,
    is_sample: row.is_sample,
  };
}

export async function logActivity(env, memberId, kind, summary) {
  await env.DB.prepare('INSERT INTO activity (member_id, kind, summary) VALUES (?, ?, ?)')
    .bind(memberId, kind, summary).run();
}

export async function loadSchedule(env, memberId) {
  const [events, stages, rsvps, signups] = await Promise.all([
    env.DB.prepare(`
      SELECT e.*, s.name AS stage_name,
             d.price_cents, d.capacity, d.signup_deadline, d.meeting_point,
             m.display_name AS created_by_name
      FROM events e
      LEFT JOIN stages s ON s.id = e.stage_id
      LEFT JOIN field_trip_details d ON d.event_id = e.id
      LEFT JOIN members m ON m.id = e.created_by
      ORDER BY e.day, (e.start_time IS NULL), e.start_time, e.id`).all(),
    env.DB.prepare('SELECT * FROM stages ORDER BY sort_order, id').all(),
    env.DB.prepare('SELECT event_id, member_id, status FROM event_rsvps').all(),
    env.DB.prepare('SELECT event_id, member_id FROM field_trip_signups WHERE withdrawn_at IS NULL').all(),
  ]);

  const rsvpByEvent = new Map();
  for (const r of rsvps.results) {
    if (!rsvpByEvent.has(r.event_id)) rsvpByEvent.set(r.event_id, []);
    rsvpByEvent.get(r.event_id).push(r);
  }
  const signupByEvent = new Map();
  for (const s of signups.results) {
    if (!signupByEvent.has(s.event_id)) signupByEvent.set(s.event_id, []);
    signupByEvent.get(s.event_id).push(s.member_id);
  }

  const list = events.results.map((e) => {
    const attendees = rsvpByEvent.get(e.id) || [];
    const signedUp = signupByEvent.get(e.id) || [];
    const mine = attendees.find((a) => a.member_id === memberId);
    return {
      ...e,
      going: attendees.filter((a) => a.status === 'going').map((a) => a.member_id),
      interested: attendees.filter((a) => a.status === 'interested').map((a) => a.member_id),
      maybe: attendees.filter((a) => a.status === 'maybe').map((a) => a.member_id),
      signed_up: signedUp,
      my_status: e.kind === 'field_trip'
        ? (signedUp.includes(memberId) ? 'signed_up' : null)
        : (mine ? mine.status : null),
      spots_left: e.capacity === null || e.capacity === undefined
        ? null : Math.max(0, e.capacity - signedUp.length),
    };
  });
  return { events: list, stages: stages.results };
}

// Overlapping picks, flagged rather than blocked.
export function findConflicts(picks) {
  const timed = picks
    .filter((p) => p.start_time)
    .map((p) => ({
      ...p,
      from: slotMinutes(p.day, p.start_time),
      to: slotMinutes(p.day, p.end_time || p.start_time) + (p.end_time ? 0 : 60),
    }))
    .sort((a, b) => a.from - b.from);
  const pairs = [];
  for (let i = 0; i < timed.length; i++) {
    for (let j = i + 1; j < timed.length; j++) {
      if (timed[j].from >= timed[i].to) break;
      pairs.push([timed[i].id, timed[j].id]);
    }
  }
  return pairs;
}

export async function loadBalances(env) {
  const { results } = await env.DB.prepare(`
    SELECT s.member_id,
           SUM(COALESCE(d.price_cents,0))                   AS owed_cents,
           SUM(COALESCE(p.amount_paid_cents,0))             AS paid_cents
    FROM field_trip_signups s
    JOIN field_trip_details d ON d.event_id = s.event_id
    LEFT JOIN payments p ON p.event_id = s.event_id AND p.member_id = s.member_id
    WHERE s.withdrawn_at IS NULL
    GROUP BY s.member_id`).all();
  const map = {};
  for (const r of results) {
    map[r.member_id] = {
      owed_cents: r.owed_cents || 0,
      paid_cents: r.paid_cents || 0,
      balance_cents: (r.owed_cents || 0) - (r.paid_cents || 0),
    };
  }
  return map;
}

// Copy the pre-loaded packing template onto a member's personal list.
export async function seedPersonalPacking(env, memberId, reset = false) {
  if (reset) {
    await env.DB.prepare(
      `DELETE FROM packing_personal_items WHERE member_id = ? AND origin = 'preloaded'`)
      .bind(memberId).run();
  } else {
    const existing = await env.DB.prepare(
      'SELECT COUNT(*) AS n FROM packing_personal_items WHERE member_id = ?').bind(memberId).first();
    if (existing.n > 0) return;
  }
  await env.DB.prepare(`
    INSERT INTO packing_personal_items (member_id, label, category, origin, sort_order)
    SELECT ?, label, category, 'preloaded', sort_order FROM packing_templates
    ORDER BY sort_order`).bind(memberId).run();
}

