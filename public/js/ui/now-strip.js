/* What is on now, and what is next.

   The most frequent thing anyone does with this app at a festival is check
   a set time, and until now that cost a tap to the Schedule tab and a scan
   down the day. This strip puts the answer under the header on every
   screen, so the commonest question stops being a destination.

   It prints one line, never two: whatever is happening right now if
   something is, otherwise what is next and how long until it. When the trip
   has not started or the day is done, it prints nothing and takes no space.

   The whole strip is a link to the schedule, so the next question after
   "what is on" is one tap away. */

import { el, clear, timeLabel } from '../util.js';

const KIND_WORD = {
  set: 'Set',
  artist_activity: 'Artist activity',
  resort_experience: 'Resort',
  field_trip: 'Field trip',
  meetup: 'Meetup',
};

/* "in 4 min", "in 1 hr 20 min", "in 3 hrs". Past about six hours it stops
   counting and gives the clock time instead, because "in 9 hrs" is not how
   anyone thinks about tomorrow lunchtime. */
function untilLabel(minutes, startTime) {
  if (minutes <= 0) return 'now';
  if (minutes < 60) return `in ${minutes} min`;
  if (minutes >= 360) return `at ${timeLabel(startTime)}`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const h = `${hrs} ${hrs === 1 ? 'hr' : 'hrs'}`;
  return mins ? `in ${h} ${mins} min` : `in ${h}`;
}

export function nowStrip(host, nowNext) {
  clear(host);
  if (!nowNext || (!nowNext.now && !nowNext.next)) { host.hidden = true; return; }

  const live = nowNext.now;
  const event = live || nowNext.next;
  const kind = KIND_WORD[event.kind] || 'On';

  // The server sent the venue's clock with the payload, so the countdown is
  // worked out against festival time rather than the reader's own, which
  // may be an hour or five away.
  const until = live ? 0 : Math.max(0, startSlot(event) - nowNext.at);

  host.hidden = false;
  host.className = 'now-strip';
  host.append(el('a', { href: '/schedule', class: 'now-strip__link' },
    el('span', { class: `now-strip__flag${live ? ' now-strip__flag--live' : ''}` },
      live ? 'On now' : 'Up next'),
    el('span', { class: 'now-strip__title' }, event.title),
    el('span', { class: 'now-strip__when' },
      live
        ? (event.end_time ? `until ${timeLabel(event.end_time)}` : kind)
        : untilLabel(until, event.start_time)),
    event.stage_name ? el('span', { class: 'now-strip__where' }, event.stage_name) : null));
}

function startSlot(event) {
  const [h, m] = String(event.start_time || '00:00').split(':').map(Number);
  const base = Date.parse(`${event.day}T00:00:00Z`) / 60000;
  return base + h * 60 + m + (h < 5 ? 24 * 60 : 0);
}
