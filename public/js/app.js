/* CAMP OBH application shell: boot, routing, navigation, phase handling. */
import { nowStrip } from './ui/now-strip.js';
import { api, ApiError, onConnectionChange, onQueueChange, flush, OFFLINE_ENDPOINTS } from './api.js';
import { el, raw, clear, qs, announce, avatar } from './util.js';
import { art } from './art.js';
import { renderGate, renderSetup } from './views/gate.js';
import { renderHome } from './views/home.js';
import { renderSchedule, renderEvent, renderItinerary } from './views/schedule.js';
import { renderCrew, renderMember } from './views/crew.js';
import { renderTrip } from './views/trip/index.js';
import { renderMore, renderProfile, renderAbout } from './views/more.js';
import { renderAdmin } from './views/admin/index.js';
import { renderInstall } from './views/install.js';
import { renderFantasy, renderFantasyNight } from './views/fantasy.js';

export const state = {
  trip: null, me: null, isAdmin: false, phase: 'before', today: null,
  members: [], myBalance: null, photoUploads: false, needsSetup: false, gate: false,
  badges: null, nowNext: null,
};

/* ------------------------------------------------------------------ routes
   Nav labels stay plain and functional. The camp names live inside each
   screen, where there is room for both the name and what it does. */
const NAV = [
  { path: '/',         label: 'Home',     icon: 'home' },
  { path: '/schedule', label: 'Schedule', icon: 'schedule' },
  { path: '/crew',     label: 'Crew',     icon: 'crew' },
  { path: '/trip',     label: 'Trip',     icon: 'trip' },
  { path: '/fantasy',  label: 'Fantasy',  icon: 'music' },
  { path: '/more',     label: 'More',     icon: 'more' },
];

const ROUTES = [
  { pattern: /^\/$/,                  view: renderHome,      tab: '/' },
  { pattern: /^\/schedule$/,          view: renderSchedule,  tab: '/schedule' },
  { pattern: /^\/schedule\/mine$/,    view: renderItinerary, tab: '/schedule' },
  { pattern: /^\/event\/(\d+)$/,      view: renderEvent,     tab: '/schedule' },
  { pattern: /^\/crew$/,              view: renderCrew,      tab: '/crew' },
  { pattern: /^\/crew\/([\w-]+)$/,    view: renderMember,    tab: '/crew' },
  { pattern: /^\/trip$/,              view: renderTrip,      tab: '/trip' },
  { pattern: /^\/fantasy$/,           view: renderFantasy,   tab: '/more' },
  { pattern: /^\/fantasy\/(\d+)$/,     view: renderFantasyNight, tab: '/more' },
  { pattern: /^\/more$/,              view: renderMore,      tab: '/more' },
  { pattern: /^\/profile$/,           view: renderProfile,   tab: '/more' },
  { pattern: /^\/about$/,             view: renderAbout,     tab: '/more' },
  { pattern: /^\/install$/,           view: renderInstall,   tab: '/more' },
  { pattern: /^\/admin$/,             view: renderAdmin,     tab: '/more' },
];

/* -------------------------------------------------------------- navigation */
export function go(path, { replace = false } = {}) {
  if (replace) history.replaceState({}, '', path);
  else history.pushState({}, '', path);
  render();
}

window.addEventListener('popstate', () => render());

/* Chrome fires this once, early, and only when the app actually qualifies for
   installing. Catch it at load and hold it, otherwise the install button on
   the Add to Your Phone screen has nothing to fire. Safari never fires it. */
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstall = event;
});
window.addEventListener('appinstalled', () => { deferredInstall = null; });

export const installPrompt = {
  available: () => !!deferredInstall,
  async show() {
    if (!deferredInstall) return 'unavailable';
    deferredInstall.prompt();
    const { outcome } = await deferredInstall.userChoice;
    if (outcome === 'accepted') deferredInstall = null;
    return outcome;
  },
};

/* Intercept in-app links so the shell never does a full page load. */
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[href^="/"]');
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  go(link.getAttribute('href'));
});

/* ----------------------------------------------------------------- chrome */
function renderTopbar() {
  const bar = qs('#topbar');
  clear(bar);
  if (!state.me) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  bar.className = 'topbar';

  const trip = state.trip || {};
  const dates = tripDates(trip);
  const place = [trip.venue_city, trip.venue_country === 'Mexico' ? 'MX' : trip.venue_country]
    .filter(Boolean).join(', ');

  // Every screen carries the same strap line, which is what makes the app
  // read as one printed guide rather than a set of pages.
  bar.append(el('p', { class: 'masthead__strap' },
    raw(art.campfire({ size: 15 })),
    `${trip.brand_name || 'CAMP OBH'} · Private field guide`));

  const onHome = location.pathname === '/';
  if (onHome) {
    // The poster. Only home gets it; elsewhere the space belongs to content.
    bar.append(el('div', { class: 'masthead__full' },
      el('h1', { class: 'masthead__word' }, trip.brand_name || 'CAMP OBH'),
      el('p', { class: 'masthead__sub' }, 'Summer camp and field guide'),
      el('p', { class: 'masthead__where' }, [place, dates].filter(Boolean).join(' · '))));
  } else {
    bar.append(el('div', { class: 'masthead__page' },
      el('a', { href: '/', class: 'masthead__emblem', 'aria-label': 'Camp OBH home' },
        raw(art.logoMark({ size: 52 }))),
      el('div', { style: 'min-width:0;flex:1' },
        el('p', { class: 'masthead__eyebrow' }, trip.event_name || 'One Big Holiday'),
        el('p', { class: 'masthead__name' }, pageTitle()),
        el('p', { class: 'masthead__meta' }, [place, dates].filter(Boolean).join(' · '))),
      el('a', {
        href: '/profile', class: 'masthead__me',
        'aria-label': `Your profile, ${state.me.display_name}`,
      }, avatar(state.me))));
  }
}

/* "13 to 18 Jan 2027", from whatever the trip record holds. */
function tripDates(trip) {
  if (!trip.start_date || !trip.end_date) return '';
  const a = new Date(`${trip.start_date}T00:00:00Z`);
  const b = new Date(`${trip.end_date}T00:00:00Z`);
  const month = b.toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
  return `${a.getUTCDate()} to ${b.getUTCDate()} ${month} ${b.getUTCFullYear()}`;
}

/* The page name in the masthead. Taken from the route table rather than
   from the document title, so it stays in step with the nav. */
function pageTitle() {
  const path = location.pathname;
  const named = {
    '/schedule': 'Trail map', '/crew': 'The crew', '/trip': 'Trip and field trips',
    '/fantasy': 'Fantasy Jacket', '/more': 'More', '/admin': 'Camp Office',
    '/profile': 'Your camper card', '/install': 'Add to home screen',
  };
  return named[path] || (NAV.find((n) => n.path === path) || {}).label || 'Camp OBH';
}

function renderNav(activeTab) {
  const nav = qs('#nav');
  clear(nav);
  if (!state.me) { nav.hidden = true; return; }
  nav.hidden = false;
  const inner = el('div', { class: 'nav__inner' });
  for (const item of NAV) {
    inner.append(el('a', {
      href: item.path,
      class: 'nav__link',
      'aria-current': item.path === activeTab ? 'page' : null,
    }, raw(art.icons[item.icon]()), el('span', {}, item.label)));
  }
  nav.append(inner);
}

function renderDisclaimer() {
  const node = qs('#disclaimer');
  if (node && state.trip?.disclaimer) node.textContent = state.trip.disclaimer;
}

/* ------------------------------------------------------------- offline cue
   One strip says three things, in priority order: changes are being sent,
   changes are waiting, or there is no connection. It never says all three
   at once, because a person glancing at a phone in the sun reads one line
   or none. */
let connection = { online: true };
let queue = { waiting: 0, syncing: false, rejected: 0 };

function paintConnection() {
  const banner = qs('#offline');
  if (!banner) return;
  const { online } = connection;
  const { waiting, syncing, rejected } = queue;

  let message = null;
  if (syncing) message = `Back online. Saving ${waiting} ${waiting === 1 ? 'change' : 'changes'}.`;
  else if (waiting) {
    message = online
      ? `${waiting} ${waiting === 1 ? 'change' : 'changes'} waiting to save.`
      : `Offline. ${waiting} ${waiting === 1 ? 'change is' : 'changes are'} saved on this phone and will go up when you have signal.`;
  } else if (!online) {
    message = 'Offline. Saved pages still work. Ticking things off still works, the rest will not save.';
  } else if (rejected) {
    message = `${rejected} ${rejected === 1 ? 'change' : 'changes'} could not be saved. Check that screen.`;
  }

  if (!message) { banner.hidden = true; clear(banner); return; }
  clear(banner);
  banner.className = 'offline-banner';
  banner.hidden = false;
  banner.append(message);
}

onConnectionChange((online) => { connection = { online }; paintConnection(); });
onQueueChange((status) => {
  queue = { ...queue, ...status };
  if (status.rejected === undefined) queue.rejected = 0;
  paintConnection();
  // A finished sync clears its own message after a moment rather than
  // sitting there claiming to be busy.
  if (!status.syncing && !status.waiting) setTimeout(paintConnection, 2500);
});

// Anything left over from a previous session goes up as soon as the app opens.
flush();

/* --------------------------------------------------------------- rendering */
let renderToken = 0;

export async function render() {
  const token = ++renderToken;
  const path = location.pathname.replace(/\/+$/, '') || '/';
  const main = qs('#main');

  if (state.needsSetup) {
    renderTopbar(); renderNav(null);
    clear(main).append(await renderSetup());
    return;
  }
  if (!state.gate || !state.me) {
    renderTopbar(); renderNav(null);
    clear(main).append(await renderGate());
    return;
  }

  const route = ROUTES.find((r) => r.pattern.test(path));
  if (!route) {
    renderTopbar(); renderNav(null);
    clear(main).append(el('div', { class: 'card' },
      el('h1', {}, 'Nothing here'),
      el('p', {}, 'That page does not exist in CAMP OBH.'),
      el('a', { class: 'btn', href: '/' }, 'Back to Home')));
    return;
  }

  renderTopbar();
  renderNav(route.tab);
  clear(main).append(el('div', { class: 'spinner', role: 'status', 'aria-label': 'Loading' }));

  const params = path.match(route.pattern).slice(1);
  try {
    const node = await route.view(...params);
    if (token !== renderToken) return;
    clear(main).append(node);
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  } catch (err) {
    if (token !== renderToken) return;
    clear(main).append(errorCard(err));
  }
}

export function errorCard(err) {
  const offline = err instanceof ApiError && err.offline;
  return el('div', { class: 'card' },
    el('h2', {}, offline ? 'No signal' : 'That did not load'),
    el('p', {}, err.message || 'Something went wrong.'),
    el('button', { class: 'btn', onClick: () => render() }, 'Try again'));
}

/* Refresh the shared state, then re-render the current screen. */
export async function refreshState() {
  const data = await api.get('/api/state');
  Object.assign(state, {
    trip: data.trip, me: data.me, isAdmin: data.is_admin, phase: data.phase,
    today: data.today, members: data.members, myBalance: data.my_balance,
    photoUploads: data.photo_uploads, gate: true, needsSetup: false,
    badges: data.badges,
  });
  renderDisclaimer();
  paintNowStrip(data.now_next);
  return data;
}

/* The strip counts down between state refreshes rather than re-fetching, so
   "in 12 min" becomes "in 11 min" without a request. The venue clock the
   server sent is advanced a minute at a time; a real refresh replaces it. */
let nowNext = null;
function paintNowStrip(payload) {
  if (payload !== undefined) { nowNext = payload; state.nowNext = payload; }
  const host = qs('#now-strip');
  if (!host) return;
  if (!state.me) { host.hidden = true; clear(host); return; }
  // Home shows the fuller live card, so the strip stands down there rather
  // than saying the same thing twice on one screen.
  if (location.pathname === '/') { host.hidden = true; clear(host); return; }
  nowStrip(host, nowNext);
}
setInterval(() => {
  if (!nowNext) return;
  nowNext = { ...nowNext, at: nowNext.at + 1 };
  paintNowStrip();
}, 60000);

export const memberById = (id) => state.members.find((m) => m.id === id);
export const nameOf = (id) => memberById(id)?.display_name || 'Someone';

/* -------------------------------------------------------------------- boot */
async function boot() {
  qs('#grain').innerHTML = art.grainDefs();

  try {
    const info = await api.get('/api/bootstrap');
    state.needsSetup = info.needs_setup;
    state.gate = info.gate;
    state.me = info.me;
    state.isAdmin = info.is_admin;
    state.trip = info.trip;
    state.phase = info.phase;
    state.today = info.today;
    state.photoUploads = info.photo_uploads;
    renderDisclaimer();
    if (state.me && state.gate) await refreshState();
  } catch (err) {
    qs('#main').replaceChildren(errorCard(err));
    return;
  }
  connection = { online: navigator.onLine };
  paintConnection();
  await render();
  // Tells the inline watchdog in index.html that the app is up.
  window.dispatchEvent(new Event('camp:booted'));

  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('/sw.js');
      warmOfflineCache();
    } catch { /* offline support is a bonus, never a blocker */ }
  }
}

/* Pull the screens the brief says must work without signal into the cache,
   whether or not the member has opened them. Done quietly after the first
   render, one at a time, so it never competes with what is on screen. */
async function warmOfflineCache() {
  // Only once somebody is actually signed in. Running it at the passcode
  // screen just fires a row of 401s at the server for no reason.
  if (!navigator.onLine || !state.gate || !state.me) return;
  for (const endpoint of OFFLINE_ENDPOINTS) {
    try {
      await fetch(endpoint, { credentials: 'same-origin' });
      await new Promise((r) => setTimeout(r, 250));
    } catch { return; }
  }
}

boot();
export { announce, NAV };
