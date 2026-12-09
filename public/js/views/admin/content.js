/* Camp Office panel: content. Rendered by views/admin/index.js. */

import { errSlot, show } from '../../ui/form-error.js';
import { api } from '../../api.js';
import { el, raw, clear, announce, dayLabel, timeRange, timeLabel, money,
         avatar, PAYMENT_MARK, KIND_SINGULAR, sampleBadge, confirmAction } from '../../util.js';
import { art } from '../../art.js';
import { state, refreshState, render, memberById } from '../../app.js';
import { copyText } from '../install.js';
import { fantasyPanel } from '../admin-fantasy.js';

export async function contentPanel() {
  const data = await api.get('/api/trip-info');
  const packing = await api.get('/api/packing');
  const err = errSlot();
  const wrap = el('div', { class: 'stack' });

  const SECTIONS = ['resort', 'dining', 'emergency', 'tips', 'spanish'];
  const section = el('select', { id: 'ib-section' }, SECTIONS.map((s) =>
    el('option', { value: s }, s.charAt(0).toUpperCase() + s.slice(1))));
  const title = el('input', { type: 'text', id: 'ib-title', required: true });
  const body = el('textarea', { id: 'ib-body', rows: '3', required: true });

  wrap.append(el('form', {
    class: 'card',
    onSubmit: async (event) => {
      event.preventDefault();
      err.hidden = true;
      try {
        await api.post('/api/admin/info-blocks', {
          section: section.value, title: title.value, body: body.value,
        });
        announce('Added.');
        await render();
      } catch (e) { show(err, e.message); }
    },
  },
    el('h2', {}, 'Add trip information'),
    el('div', { class: 'field' }, el('label', { for: 'ib-section' }, 'Section'), section),
    el('div', { class: 'field' }, el('label', { for: 'ib-title' }, 'Title'), title),
    el('div', { class: 'field' }, el('label', { for: 'ib-body' }, 'Text'), body),
    el('button', { type: 'submit', class: 'btn btn--small' }, 'Add')));

  for (const key of SECTIONS) {
    const blocks = data.blocks.filter((b) => b.section === key);
    if (!blocks.length) continue;
    const list = el('div', {});
    for (const block of blocks) {
      const bTitle = el('input', { type: 'text', value: block.title, 'aria-label': `Title of ${block.title}` });
      const bBody = el('textarea', { rows: '3', 'aria-label': `Text of ${block.title}` }, block.body);
      list.append(el('div', { class: 'card card--sunk', style: 'margin-bottom:8px' },
        el('div', { class: 'field', style: 'margin:0 0 8px' },
          el('span', { class: 'field__label' }, 'Title'), bTitle),
        el('div', { class: 'field', style: 'margin:0 0 8px' },
          el('span', { class: 'field__label' }, 'Text'), bBody),
        el('div', { class: 'btn-row' },
          el('button', {
            class: 'btn btn--small',
            onClick: async () => {
              err.hidden = true;
              try {
                await api.put(`/api/admin/info-blocks/${block.id}`, {
                  title: bTitle.value, body: bBody.value,
                });
                announce('Saved.');
              } catch (e) { show(err, e.message); }
            },
          }, 'Save'),
          el('button', {
            class: 'btn btn--small btn--danger',
            onClick: async () => {
              if (!confirmAction(`Delete "${block.title}"?`)) return;
              await api.del(`/api/admin/info-blocks/${block.id}`);
              announce('Deleted.');
              await render();
            },
          }, 'Delete'))));
    }
    wrap.append(el('section', {},
      el('h2', {}, key.charAt(0).toUpperCase() + key.slice(1)), list));
  }

  /* packing templates */
  const tLabel = el('input', { type: 'text', id: 'pt-label', required: true });
  const tCategory = el('input', { type: 'text', id: 'pt-cat', placeholder: 'General' });
  wrap.append(el('section', { class: 'card' },
    el('h2', {}, 'Pre-loaded packing items'),
    el('p', { class: 'field__hint', style: 'margin:-4px 0 10px' },
      'These are copied onto each member\'s personal list when they join. '
      + `${packing.personal.length} items are on yours.`),
    el('form', {
      onSubmit: async (event) => {
        event.preventDefault();
        err.hidden = true;
        try {
          await api.post('/api/admin/packing-templates', {
            label: tLabel.value, category: tCategory.value || 'General',
          });
          announce('Template item added.');
          await render();
        } catch (e) { show(err, e.message); }
      },
    },
      el('div', { class: 'grid-2' },
        el('div', { class: 'field' }, el('label', { for: 'pt-label' }, 'Item'), tLabel),
        el('div', { class: 'field' }, el('label', { for: 'pt-cat' }, 'Category'), tCategory)),
      el('button', { type: 'submit', class: 'btn btn--small' }, 'Add'))));

  wrap.append(err);
  return wrap;
}
