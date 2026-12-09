/* The stamped roster disc.

   The Field Guide counterpart to avatar(). avatar() fills the disc with the
   member's tone and puts pale text on it, which only works for the dark
   tones; that is why avatar--lagoon and avatar--terracotta quietly resolve
   to green and burgundy. A stamp leaves the disc on paper and spends the
   tone on a ring instead, so every tone in the palette can be itself.

   Use it where a person is the subject of the row and the disc is large
   enough for a ring to read: the crew roster, a member's own page. For the
   small inline cases, a run of attendees under a set, a name in a fantasy
   table, avatar() is still the better shape. */

import { el, initials } from '../util.js';

export function stamp(member, { size = '' } = {}) {
  const tone = member?.avatar_tone || 'green';
  const cls = `stamp stamp--${tone}${size ? ` stamp--${size}` : ''}`;
  if (member?.photo_key) {
    return el('span', { class: cls },
      el('img', { src: `/img/${encodeURIComponent(member.photo_key)}`, alt: '', loading: 'lazy' }));
  }
  return el('span', { class: cls, 'aria-hidden': 'true' },
    el('span', { class: 'stamp__mark' }, initials(member?.display_name)));
}
