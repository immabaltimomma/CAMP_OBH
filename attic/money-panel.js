/* Camp Office panel: money. Rendered by views/admin/index.js. */

import { errSlot, show } from '../../ui/form-error.js';
import { api } from '../../api.js';
import { el, raw, clear, announce, dayLabel, timeRange, timeLabel, money,
         avatar, PAYMENT_MARK, KIND_SINGULAR, sampleBadge, confirmAction } from '../../util.js';
import { art } from '../../art.js';
import { state, refreshState, render, memberById } from '../../app.js';
import { copyText } from '../install.js';
import { fantasyPanel } from '../admin-fantasy.js';

export async function moneyPanel() {
  const data = await api.get('/api/admin/payments');
  const err = errSlot();
  const wrap = el('div', { class: 'stack' });

  const total = data.rows.reduce((sum, r) => sum + r.price_cents, 0);
  const collected = data.rows.reduce((sum, r) => sum + r.amount_paid_cents, 0);

  wrap.append(el('div', { class: 'card card--deep' },
    el('div', { class: 'grid-2' },
      el('div', {}, el('p', { class: 'stat-num', style: 'margin:0' }, money(collected)),
        el('p', { class: 'label', style: 'margin:0' }, 'Collected')),
      el('div', {}, el('p', { class: 'stat-num', style: 'margin:0' }, money(total - collected)),
        el('p', { class: 'label', style: 'margin:0' }, 'Outstanding')))));

  if (!data.rows.length) {
    wrap.append(el('p', { class: 'empty' }, 'No Field Trip sign-ups yet.'));
    return wrap;
  }

  const byTrip = new Map();
  for (const row of data.rows) {
    if (!byTrip.has(row.title)) byTrip.set(row.title, []);
    byTrip.get(row.title).push(row);
  }

  for (const [title, rows] of byTrip) {
    const body = el('div', {});
    for (const row of rows) {
      const amount = el('input', {
        type: 'number', min: '0', step: '0.01',
        value: (row.amount_paid_cents / 100).toFixed(2),
        'aria-label': `Amount paid by ${row.display_name}`,
        style: 'max-width:120px',
      });
      const paidOn = el('input', {
        type: 'date', value: row.paid_on || '',
        'aria-label': `Date ${row.display_name} paid`,
      });
      const note = el('input', {
        type: 'text', value: row.note || '',
        'aria-label': `Note about ${row.display_name}'s payment`,
      });
      const marks = el('div', { class: 'seg' });
      for (const status of ['unpaid', 'partial', 'paid']) {
        marks.append(el('button', {
          type: 'button', class: 'seg__btn',
          'aria-pressed': row.status === status ? 'true' : 'false',
          onClick: async () => {
            err.hidden = true;
            try {
              await api.post('/api/admin/payments', {
                event_id: row.event_id, member_id: row.member_id, status,
                amount_paid_cents: status === 'partial' ? Math.round(Number(amount.value) * 100) : undefined,
                paid_on: paidOn.value || null, note: note.value || null,
              });
              announce(`${row.display_name} marked ${status}.`);
              await render();
            } catch (e) { show(err, e.message); }
          },
        }, PAYMENT_MARK[status]));
      }

      body.append(el('div', { class: 'card card--sunk', style: 'margin-bottom:8px' },
        el('div', { class: 'row', style: 'gap:10px' },
          avatar(memberById(row.member_id), { size: 'sm' }),
          el('div', { style: 'flex:1;min-width:0' },
            el('p', { style: 'margin:0;font-weight:700' }, row.display_name),
            el('p', { class: 'meta', style: 'margin:0' },
              `${money(row.amount_paid_cents)} of ${money(row.price_cents)}`))),
        marks,
        el('div', { class: 'grid-2', style: 'margin-top:10px' },
          el('div', { class: 'field', style: 'margin:0' },
            el('span', { class: 'field__label' }, 'Amount if part paid'), amount),
          el('div', { class: 'field', style: 'margin:0' },
            el('span', { class: 'field__label' }, 'Paid on'), paidOn)),
        el('div', { class: 'field', style: 'margin:10px 0 0' },
          el('span', { class: 'field__label' }, 'Note'), note)));
    }
    wrap.append(el('section', {}, el('h2', {}, title), body));
  }
  wrap.append(err);
  return wrap;
}
