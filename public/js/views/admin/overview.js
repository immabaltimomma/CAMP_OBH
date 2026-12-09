/* Camp Office panel: overview. Rendered by views/admin/index.js. */

import { api } from '../../api.js';
import { el, raw, clear, announce, dayLabel, timeRange, timeLabel,
         avatar, PAYMENT_MARK, KIND_SINGULAR, sampleBadge, confirmAction } from '../../util.js';
import { art } from '../../art.js';
import { state, refreshState, render, memberById } from '../../app.js';
import { copyText } from '../install.js';
import { fantasyPanel } from '../admin-fantasy.js';

export async function overviewPanel() {
  const data = await api.get('/api/admin/overview');
  const c = data.counts;
  const stat = (value, label) => el('div', { class: 'card', style: 'margin:0;text-align:center' },
    el('p', { class: 'stat-num', style: 'margin:0' }, String(value)),
    el('p', { class: 'label', style: 'margin:2px 0 0' }, label));

  return el('div', { class: 'stack' },
    el('div', { class: 'grid-2' },
      stat(`${c.claimed}/${c.members}`, 'Crew joined'),
      stat(c.events, 'Listings'),
      stat(c.sets, 'Sets entered'),
      stat(c.signups, 'Trip sign-ups')),
    c.sets === 0
      ? el('div', { class: 'card card--sunk' },
          el('h2', {}, 'No sets entered yet'),
          el('p', { style: 'margin:0 0 10px' },
            'The lineup and set times are deliberately empty. Nothing in this app invented them. '
            + 'Use bulk entry on the Schedule tab to paste the whole bill in one go when it is published.'),
          el('a', { class: 'btn btn--small', href: '/admin?tab=schedule' }, 'Go to Schedule'))
      : null,
    data.sample_rows > 0
      ? el('div', { class: 'card' },
          el('h2', {}, 'Sample data'),
          el('p', { style: 'margin:0 0 10px' },
            `${data.sample_rows} sample rows are still in place. They carry a Sample tag everywhere `
            + 'they appear. Clear them from the Data tab before January.'),
          el('a', { class: 'btn btn--small btn--secondary', href: '/admin?tab=data' }, 'Data tab'))
      : el('div', { class: 'card card--deep' },
          el('p', { style: 'margin:0' }, '✓ Sample data has been cleared.')),
    !data.photo_uploads
      ? el('div', { class: 'card card--sunk' },
          el('h2', {}, 'Photo storage is off'),
          el('p', { style: 'margin:0' },
            'Profile photos and the Yearbook need R2 storage, and the app cannot reach it '
            + 'right now. Until it can, the upload control stays hidden and everyone gets '
            + 'initials. R2 was switched on in December 2026, so if you are reading this '
            + 'something has changed on the Cloudflare account.'))
      : null);
}
