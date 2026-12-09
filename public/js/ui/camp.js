/* Field Guide furniture: the pieces the mockups use on more than one screen.

   Each returns a node and takes only what it draws, so the views stay about
   their own content. */

import { el, raw } from '../util.js';
import { art } from '../art.js';

/* A centred heading with a spark either side. The sparks are drawn in CSS
   on pseudo-elements, so nothing decorative reaches a screen reader. */
export const campHead = (text, { tone = '' } = {}) =>
  el('h2', { class: `camp-head${tone ? ` camp-head--${tone}` : ''}` }, text);

/* The live status card. Same data as the now strip, given the room it gets
   on home: what is on, where, and what follows it. */
export function liveCard(nowNext, { timeLabel }) {
  if (!nowNext || (!nowNext.now && !nowNext.next)) return null;
  const live = nowNext.now;
  const event = live || nowNext.next;
  const after = live ? nowNext.next : null;

  return el('a', { href: '/schedule', class: 'live-card' },
    el('div', { class: 'live-card__top' },
      el('span', { class: 'live-card__eyebrow' }, 'Live camp status'),
      el('span', { class: 'live-card__flag' },
        live ? `On now · ${timeLabel(event.start_time)}` : `Next · ${timeLabel(event.start_time)}`)),
    el('p', { class: 'live-card__title' }, event.title),
    el('p', { class: 'live-card__where' },
      [event.stage_name, event.end_time
        ? `${timeLabel(event.start_time)} to ${timeLabel(event.end_time)}`
        : timeLabel(event.start_time)].filter(Boolean).join(' · ')),
    after
      ? el('p', { class: 'live-card__next' },
          el('span', { class: 'live-card__dot' }),
          `Next up · ${timeLabel(after.start_time)} · ${after.title}`)
      : null);
}

/* The scalloped progress ticket. Items are {label, done}; the dots and the
   bar are both derived from them, so there is one source of truth. */
export function progressTicket(title, items) {
  const done = items.filter((i) => i.done).length;
  const pct = items.length ? Math.round((done / items.length) * 100) : 0;

  const dots = el('span', { class: 'progress-ticket__dots', 'aria-hidden': 'true' });
  items.forEach((item, i) => dots.append(el('span', {
    class: `progress-dot${item.done ? ' progress-dot--done' : i === done ? ' progress-dot--now' : ''}`,
  })));

  const list = el('ul', { class: 'progress-list' });
  for (const item of items) {
    list.append(el('li', {},
      el('span', { class: 'tick', 'aria-hidden': 'true' },
        raw(item.done ? art.icons.check() : art.icons.more())),
      // The tick and the untracked mark are different shapes, not just
      // different colours, and the word behind them says the same thing to
      // anyone listening rather than looking.
      el('span', { class: 'visually-hidden' }, item.done ? 'Done.' : 'Not done.'),
      el('span', {}, item.label)));
  }

  return el('section', { class: 'progress-ticket' },
    el('div', { class: 'progress-ticket__head' },
      el('div', {},
        el('h3', { style: 'margin:0;font-family:var(--font-label);text-transform:uppercase;letter-spacing:.06em' }, title),
        el('p', { class: 'meta', style: 'margin:2px 0 0' },
          `${done} of ${items.length} done · ${pct}% complete`)),
      dots),
    el('div', { class: 'progress-bar' },
      el('div', { class: 'progress-bar__fill', style: `width:${pct}%` })),
    list);
}
