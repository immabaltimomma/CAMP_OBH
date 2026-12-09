/* Camp Office panel: roster. Rendered by views/admin/index.js. */

import { errSlot, show } from '../../ui/form-error.js';
import { api } from '../../api.js';
import { el, raw, clear, announce, dayLabel, timeRange, timeLabel, money,
         avatar, PAYMENT_MARK, KIND_SINGULAR, sampleBadge, confirmAction } from '../../util.js';
import { art } from '../../art.js';
import { state, refreshState, render, memberById } from '../../app.js';
import { copyText } from '../install.js';
import { fantasyPanel } from '../admin-fantasy.js';
import { meritBadge, patchTag } from '../../ui/merit.js';

export async function rosterPanel() {
  const err = errSlot();
  /* Who has which badge and title, so the state of play is on the page you
     are already on rather than one tab over. Read only here: awarding and
     revoking stay in the badges panel, which is the one place that writes. */
  const badgesBy = {};
  try {
    const crew = await api.get('/api/crew');
    for (const m of crew.members) badgesBy[m.id] = m.badges || [];
  } catch { /* the roster is still editable without them */ }
  const wrap = el('div', { class: 'stack' });
  const name = el('input', { type: 'text', id: 'add-name', required: true });

  wrap.append(el('form', {
    class: 'card',
    onSubmit: async (event) => {
      event.preventDefault();
      err.hidden = true;
      try {
        await api.post('/api/admin/members', { display_name: name.value });
        announce('Added to the roster.');
        await refreshState();
        await render();
      } catch (e) { show(err, e.message); }
    },
  },
    el('h2', {}, 'Add to the roster'),
    el('p', { class: 'field__hint', style: 'margin:-4px 0 10px' },
      'Put the crew on here before you send the passcode, so people pick their own name instead of typing it.'),
    el('div', { class: 'field' }, el('label', { for: 'add-name' }, 'Name'), name),
    el('button', { type: 'submit', class: 'btn btn--small' }, 'Add')));

  const list = el('div', {});
  for (const person of state.members) {
    const rename = el('input', {
      type: 'text', value: person.display_name,
      'aria-label': `Name for ${person.display_name}`,
    });
    const role = el('select', { 'aria-label': `Role for ${person.display_name}` },
      el('option', { value: 'member', selected: person.role === 'member' ? true : null }, 'Member'),
      el('option', { value: 'admin', selected: person.role === 'admin' ? true : null }, 'Administrator'));

    list.append(el('div', { class: 'card', style: 'margin-bottom:8px' },
      el('div', { class: 'row', style: 'gap:10px' },
        avatar(person, { size: 'sm' }),
        el('div', { style: 'flex:1;min-width:0' },
          el('p', { style: 'margin:0;font-weight:700' }, person.display_name),
          person.role_tag
            ? el('p', { style: 'margin:3px 0 0' }, patchTag(person.role_tag, 'warm'))
            : null,
          (badgesBy[person.id] || []).length
            ? el('div', { class: 'row',
                          style: 'gap:3px;margin-top:5px;flex-wrap:wrap;position:relative' },
                el('span', { class: 'visually-hidden' },
                  `Merit badges: ${badgesBy[person.id].map((b) => b.name).join(', ')}.`),
                ...badgesBy[person.id].map((b) => meritBadge(b, { size: 'sm' })))
            : null),
        sampleBadge(person.is_sample),
        person.claimed ? el('span', { class: 'badge badge--green' }, 'Joined') : el('span', { class: 'badge' }, 'Not joined')),
      el('div', { class: 'grid-2', style: 'margin-top:10px' },
        el('div', { class: 'field', style: 'margin:0' },
          el('span', { class: 'field__label' }, 'Name'), rename),
        el('div', { class: 'field', style: 'margin:0' },
          el('span', { class: 'field__label' }, 'Role'), role)),
      el('div', { class: 'btn-row', style: 'margin-top:10px' },
        el('button', {
          class: 'btn btn--small',
          onClick: async () => {
            err.hidden = true;
            try {
              await api.patch(`/api/admin/members/${person.id}`, {
                display_name: rename.value, role: role.value,
              });
              announce('Saved.');
              await refreshState();
              await render();
            } catch (e) { show(err, e.message); }
          },
        }, 'Save'),
        person.id !== state.me.id
          ? el('button', {
              class: 'btn btn--small btn--danger',
              onClick: async () => {
                if (!confirmAction(`Remove ${person.display_name} and everything they entered?`)) return;
                try {
                  await api.del(`/api/admin/members/${person.id}`);
                  announce('Removed.');
                  await refreshState();
                  await render();
                } catch (e) { show(err, e.message); }
              },
            }, 'Remove')
          : null)));
  }
  wrap.append(el('section', {}, el('h2', {}, `Roster (${state.members.length})`), list), err);
  return wrap;
}
