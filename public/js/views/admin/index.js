/* The Camp Office: administrator dashboard. Sits behind the second code. */
import { api } from '../../api.js';
import { el, raw, clear, announce, dayLabel, timeRange, timeLabel,
         avatar, PAYMENT_MARK, KIND_SINGULAR, sampleBadge, confirmAction } from '../../util.js';
import { art } from '../../art.js';
import { state, refreshState, render, memberById } from '../../app.js';
import { copyText } from '../install.js';
import { fantasyPanel } from '../admin-fantasy.js';
import { contentPanel } from './content.js';
import { dataPanel } from './data.js';
import { badgesPanel } from './badges.js';
import { noticesPanel } from './notices.js';
import { overviewPanel } from './overview.js';
import { rosterPanel } from './roster.js';
import { schedulePanel } from './schedule.js';
import { tripPanel } from './trip.js';
const TABS = [
  { key: 'overview',  label: 'Overview' },
  { key: 'schedule',  label: 'Schedule' },
  { key: 'roster',    label: 'Roster' },
  { key: 'notices',   label: 'Notices' },
  { key: 'fantasy',   label: 'Fantasy' },
  { key: 'badges',    label: 'Badges' },
  { key: 'content',   label: 'Content' },
  { key: 'trip',      label: 'Trip' },
  { key: 'data',      label: 'Data' },
];

export async function renderAdmin() {
  if (state.me.role !== 'admin') {
    return el('div', { class: 'card' },
      el('h2', {}, 'Not an administrator'),
      el('p', {}, 'This account does not have admin rights.'),
      el('a', { class: 'btn', href: '/more' }, 'Back'));
  }
  if (!state.isAdmin) return unlockCard();

  const params = new URLSearchParams(location.search);
  let active = params.get('tab');
  if (!TABS.some((t) => t.key === active)) active = 'overview';

  const out = el('div', { class: 'stack' });
  out.append(el('div', {},
    el('h1', { style: 'margin:0' }, 'The Camp Office'),
    el('p', { class: 'label label--muted', style: 'margin:2px 0 0' }, 'Administrator dashboard')));

  const panel = el('div', { id: 'admin-panel', role: 'tabpanel' });
  const tablist = el('div', { class: 'seg', role: 'tablist', 'aria-label': 'Admin sections' });

  const paint = async (key) => {
    for (const btn of tablist.children) {
      const on = btn.dataset.key === key;
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
    }
    history.replaceState({}, '', `/admin?tab=${key}`);
    clear(panel).append(el('div', { class: 'spinner', role: 'status', 'aria-label': 'Loading' }));
    try {
      const body = await ({
        overview: overviewPanel, schedule: schedulePanel,
        roster: rosterPanel, notices: noticesPanel, fantasy: fantasyPanel,
        badges: badgesPanel,
        content: contentPanel,
        trip: tripPanel, data: dataPanel,
      })[key]();
      clear(panel).append(body);
    } catch (e) {
      clear(panel).append(el('p', { class: 'form-error' }, e.message));
    }
  };

  TABS.forEach((tab, index) => {
    tablist.append(el('button', {
      type: 'button', class: 'seg__btn pill--stitched', role: 'tab', id: `atab-${tab.key}`,
      'aria-controls': 'admin-panel', dataset: { key: tab.key },
      onClick: () => paint(tab.key),
      onKeydown: (event) => {
        const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!delta) return;
        event.preventDefault();
        const next = TABS[(index + delta + TABS.length) % TABS.length];
        tablist.querySelector(`#atab-${next.key}`).focus();
        paint(next.key);
      },
    }, tab.label));
  });

  out.append(tablist, panel);
  await paint(active);
  return out;
}

function unlockCard() {
  const code = el('input', { type: 'password', id: 'admin-code', autocomplete: 'current-password', required: true });
  const err = el('p', { class: 'form-error', hidden: true, role: 'alert' });
  return el('div', { class: 'stack' },
    el('div', { style: 'text-align:center' }, raw(art.logoCrest({ size: 150 }), 'div')),
    el('form', {
      class: 'card',
      onSubmit: async (event) => {
        event.preventDefault();
        err.hidden = true;
        try {
          await api.post('/api/admin-unlock', { code: code.value });
          await refreshState();
          announce('Admin area unlocked.');
          await render();
        } catch (e) { err.textContent = e.message; err.hidden = false; }
      },
    },
      el('h1', {}, 'Camp Office'),
      el('p', {}, 'The admin area sits behind its own code. It stays unlocked on this device for twelve hours.'),
      el('div', { class: 'field' }, el('label', { for: 'admin-code' }, 'Admin code'), code),
      err,
      el('button', { type: 'submit', class: 'btn btn--block' }, 'Unlock')),
    el('a', { class: 'btn btn--secondary btn--block', href: '/more' }, 'Back'));
}


/* -------------------------------------------------------------- overview */

/* -------------------------------------------------------------- schedule */
/* One listing form, used both to add a listing and to edit one.

   Add and edit need the same eleven fields and the same field-trip
   behaviour, so they share this rather than keeping two copies that drift.
   `prefix` keeps the element ids unique, because an edit form can be open on
   the page at the same time as the add form and labels must point at the
   right input. */


/* ---------------------------------------------------------------- roster */

/* --------------------------------------------------------------- notices */

/* --------------------------------------------------------------- content */

/* ------------------------------------------------------------------ trip */

/* ------------------------------------------------------------------ data */
