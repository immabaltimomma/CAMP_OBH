/* Small DOM and formatting helpers.

   `el` builds real DOM nodes and puts every string through textContent, so
   member-entered text can never be interpreted as markup. The only place
   innerHTML is used is `raw`, and only ever with artwork this app authored. */

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style') node.setAttribute('style', value);
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key === 'html') node.innerHTML = value;   // trusted artwork only
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, value);
  }
  add(node, children);
  return node;
}

function add(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export const frag = (...children) => { const f = document.createDocumentFragment(); add(f, children); return f; };
export const raw = (markup, tag = 'span') => el(tag, { html: markup });
export const clear = (node) => { while (node.firstChild) node.removeChild(node.firstChild); return node; };
export const qs = (sel, root = document) => root.querySelector(sel);

export function announce(message) {
  const live = qs('#live');
  if (!live) return;
  live.textContent = '';
  setTimeout(() => { live.textContent = message; }, 40);
}

/* ------------------------------------------------------------- formatting */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function parseDay(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
export function dayLabel(day, { short = false } = {}) {
  if (!day) return '';
  const dt = parseDay(day);
  const name = DAYS[dt.getUTCDay()];
  return short
    ? `${name.slice(0, 3)} ${dt.getUTCDate()}`
    : `${name}, ${MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
}
export function timeLabel(time) {
  if (!time) return 'Time TBA';
  const [h, m] = time.split(':').map(Number);
  const suffix = h < 12 ? 'am' : 'pm';
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}:${String(m).padStart(2, '0')}${suffix}`;
}
export function timeRange(start, end) {
  if (!start) return 'Time TBA';
  return end ? `${timeLabel(start)} to ${timeLabel(end)}` : timeLabel(start);
}
export function dateTimeLabel(value) {
  if (!value) return '';
  const [date, time] = String(value).split('T');
  return `${dayLabel(date, { short: true })}, ${timeLabel((time || '').slice(0, 5))}`;
}
export const money = (cents) =>
  `$${((cents || 0) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function agoLabel(iso) {
  if (!iso) return '';
  const then = Date.parse(iso.includes('T') ? iso : iso.replace(' ', 'T') + 'Z');
  if (Number.isNaN(then)) return '';
  const mins = Math.round((Date.now() - then) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export const initials = (name) => String(name || '?').trim().split(/\s+/)
  .slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export const KIND_LABELS = {
  set: 'Sets',
  artist_activity: 'Artist-hosted',
  resort_experience: 'Resort experiences',
  field_trip: 'Field Trips',
  meetup: 'Crew meetups',
};
export const KIND_SINGULAR = {
  set: 'Set',
  artist_activity: 'Artist-hosted activity',
  resort_experience: 'Resort experience',
  field_trip: 'Field Trip',
  meetup: 'Crew meetup',
};
export const STATUS_LABELS = {
  at_the_show: 'At the show',
  at_the_beach: 'At the beach',
  at_the_pool: 'At the pool',
  getting_food: 'Getting food',
  at_the_bar: 'At the bar',
  back_at_the_room: 'Back at the room',
  looking_for_the_crew: 'Looking for the crew',
  other: 'Something else',
};
export const RSVP_LABELS = { going: 'Going', interested: 'Interested', maybe: 'Maybe' };

export function avatar(member, { size = '' } = {}) {
  const cls = `avatar avatar--${member?.avatar_tone || 'green'}${size ? ` avatar--${size}` : ''}`;
  if (member?.photo_key) {
    return el('span', { class: cls },
      el('img', { src: `/img/${encodeURIComponent(member.photo_key)}`, alt: '', loading: 'lazy' }));
  }
  return el('span', { class: cls, 'aria-hidden': 'true' }, initials(member?.display_name));
}

/* A tick, cross or dash alongside every colour-coded payment state so the
   meaning never rests on colour alone. */
export const PAYMENT_MARK = { paid: '✓ Paid', partial: '◑ Part paid', unpaid: '— Unpaid' };

export function sampleBadge(isSample) {
  return isSample ? el('span', { class: 'badge badge--sample' }, 'Sample') : null;
}

export function confirmAction(message) {
  return window.confirm(message);
}

/* Sort key for a listing, mirroring slotMinutes on the server.

   Anything starting before 05:00 belongs to the night before, so a set at
   00:30 sorts after one at 23:00 rather than to the top of the day. Without
   this a festival day reads back to front the moment something runs past
   midnight. Listings with no time sort last. */
export function slotOf(day, time) {
  if (!time) return Number.MAX_SAFE_INTEGER;
  const [h, m] = String(time).split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return Number.MAX_SAFE_INTEGER;
  const base = Date.parse(`${day}T00:00:00Z`) / 60000;
  return base + h * 60 + m + (h < 5 ? 24 * 60 : 0);
}

/* Chronological, with no-time listings at the end and a stable tiebreak. */
export function byTime(a, b) {
  return slotOf(a.day, a.start_time) - slotOf(b.day, b.start_time) || (a.id - b.id);
}

/* The two halves of a ticket stub: the month, and the day of the month.
   Kept here rather than in the view so the schedule and the field trips
   print a date the same way. */
export function stubDate(day) {
  if (!day) return { month: '', date: '' };
  const dt = parseDay(day);
  return { month: MONTHS[dt.getUTCMonth()].slice(0, 3), date: String(dt.getUTCDate()) };
}
