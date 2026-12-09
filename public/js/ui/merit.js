/* Merit badge rendering.

   A badge row knows nothing about who earned what beyond the flag on each
   record, so the same helper draws the home strip, the crew roster, and the
   Camp Office panel.

   An unearned badge is drawn, not hidden. The empty rings are the point: a
   strip of eight with three filled says something a strip of three does
   not. */

import { el, raw, clear, announce } from '../util.js';
import { meritBadgeArt } from '../art.js';

const TONE_CLASS = {
  green: '', burgundy: 'merit-badge--burgundy',
  terracotta: 'merit-badge--terracotta', lagoon: 'merit-badge--lagoon',
};

/* The badges are now the embroidered patches from Candace's own artwork,
   cropped from the sheet and cut to a circle so they sit on the paper
   rather than on a cream square.

   Each patch carries its own stitched rim, so .merit-badge--photo drops the
   ring this stylesheet would otherwise draw around it. The flat vector
   medallions remain in art.js and are still what a badge falls back to if
   its image is missing, which is also what keeps the Camp Office working if
   someone adds a badge row before there is artwork for it. */
const PATCH = '/icons/badges';
const HAS_PATCH = new Set(['campfire', 'cenote', 'night-owl', 'setlist',
                           'agave', 'palms', 'traveler', 'sunburst']);

export function meritBadge(badge, { size = '', earned = true } = {}) {
  const sized = size ? `merit-badge--${size}` : '';
  const locked = earned ? '' : 'merit-badge--locked';

  if (badge.slug && HAS_PATCH.has(badge.slug)) {
    return el('span', {
      class: ['merit-badge', 'merit-badge--photo', sized, locked].filter(Boolean).join(' '),
      'aria-hidden': 'true',
    }, el('img', { src: `${PATCH}/${badge.slug}.webp`, alt: '', loading: 'lazy', decoding: 'async' }));
  }

  const draw = meritBadgeArt[badge.art_key];
  const classes = ['merit-badge', TONE_CLASS[badge.tone] || '', sized, locked]
    .filter(Boolean).join(' ');
  // The medallion is decorative; the name beside it carries the meaning, so
  // nothing here is announced twice to a screen reader.
  return el('span', { class: classes, 'aria-hidden': 'true' }, draw ? raw(draw()) : null);
}

export function meritRow(badges, { size = '', showCount = false } = {}) {
  const row = el('div', { class: 'merit-row' });
  for (const b of badges) {
    const earned = b.mine !== undefined ? b.mine : (b.earned_count || 0) > 0;
    row.append(el('div', { class: 'merit-item' },
      meritBadge(b, { size, earned }),
      el('span', { class: 'merit-item__label' }, b.name),
      showCount
        ? el('span', { class: 'merit-item__count' },
            b.earned_count === 1 ? '1 camper' : `${b.earned_count || 0} campers`)
        : null));
  }
  return row;
}

/* The small sewn-on labels. Only four fills exist, because only four can
   legally hold text; see the colour contract in app.css. */
export function patchTag(text, tone = 'quiet') {
  return el('span', { class: `patch-tag patch-tag--${tone}` }, text);
}

/* ------------------------------------------------------------- the board

   The strip plus a shared panel underneath it. Tapping a patch opens that
   badge's description in the panel; tapping it again closes it.

   One panel, not eight. A popover or a dialog would mean a focus trap, an
   Escape handler, and a scroll lock, for three lines of text. A block that
   appears directly after the strip in the DOM needs none of that: a screen
   reader reaches it by moving forward, aria-expanded says whether it is
   open, and aria-controls says what it is attached to.

   Each patch becomes a real <button>, so it is reachable by Tab and takes
   the global focus ring. The visible label is the badge name, which is the
   button's accessible name; the earned state is appended out of sight so it
   reads as "Campfire, earned" without printing that twice on screen. */

const ownerList = (names) => {
  if (!names.length) return 'Nobody has earned this one yet.';
  if (names.length === 1) return `Earned by ${names[0]}.`;
  if (names.length === 2) return `Earned by ${names[0]} and ${names[1]}.`;
  return `Earned by ${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}.`;
};

let boardSeq = 0;

/* showOwners is on for the home strip, where "earned by Candy and Simon" is
   the interesting part, and off on a camper card, where you are already
   looking at one person and the holder list is noise.

   allEarned is for a list that is only ever someone's earned badges. Those
   records carry no `mine` flag, so without it every one of them would draw
   faded. */
export function meritBoard(badges, {
  size = '', showCount = false, showOwners = true, allEarned = false,
} = {}) {
  if (!badges || !badges.length) return el('p', { class: 'meta' }, 'No badges yet.');

  const panelId = `merit-detail-${++boardSeq}`;
  const panel = el('div', { id: panelId, class: 'merit-detail', hidden: true });
  const row = el('div', { class: 'merit-row' });
  const buttons = [];
  let openSlug = null;

  const close = () => {
    openSlug = null;
    panel.hidden = true;
    clear(panel);
    for (const b of buttons) b.setAttribute('aria-expanded', 'false');
  };

  const open = (badge, button) => {
    openSlug = badge.slug;
    for (const b of buttons) b.setAttribute('aria-expanded', b === button ? 'true' : 'false');
    /* Node.append() stringifies anything that is not a Node, so a null in
       this list prints the word "null" on the card. el() filters for you;
       the raw DOM call does not. */
    clear(panel).append(...[
      el('p', { class: 'merit-detail__name' }, badge.name),
      badge.blurb ? el('p', { class: 'merit-detail__blurb' }, badge.blurb) : null,
      showOwners
        ? el('p', { class: 'merit-detail__who' },
            ownerList((badge.earned_by || []).map((e) => e.display_name)))
        : null,
    ].filter(Boolean));
    panel.hidden = false;
    announce(`${badge.name}. ${badge.blurb || ''}`);
  };

  for (const badge of badges) {
    const earned = allEarned ? true
      : badge.mine !== undefined ? badge.mine : (badge.earned_count || 0) > 0;
    const button = el('button', {
      type: 'button',
      class: 'merit-item merit-item--btn',
      'aria-expanded': 'false',
      'aria-controls': panelId,
    },
      meritBadge(badge, { size, earned }),
      el('span', { class: 'merit-item__label' }, badge.name),
      el('span', { class: 'visually-hidden' }, earned ? ', earned' : ', not yet earned'),
      showCount
        ? el('span', { class: 'merit-item__count' },
            badge.earned_count === 1 ? '1 camper' : `${badge.earned_count || 0} campers`)
        : null);
    button.addEventListener('click', () => {
      if (openSlug === badge.slug) close(); else open(badge, button);
    });
    buttons.push(button);
    row.append(button);
  }

  return el('div', { class: 'merit-board' }, row, panel);
}
