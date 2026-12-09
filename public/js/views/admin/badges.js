/* Camp Office panel: merit badges and crew titles.

   Badges are given out by hand, which is the whole idea. Nothing in the app
   watches for someone swimming in a cenote and awards the badge itself;
   Candace decides, which is how a summer camp works and is a great deal
   more fun than a rule engine.

   The panel does three things: show who has what, award or take back a
   badge, and set the fun title that sits under a name on the roster. */

import { el, clear, raw } from '../../util.js';
import { api } from '../../api.js';
import { announce } from '../../app.js';
import { meritBadge, patchTag } from '../../ui/merit.js';
import { errSlot, show } from '../../ui/form-error.js';

export async function badgesPanel() {
  const data = await api.get('/api/admin/badges');
  const out = el('div', { class: 'stack' });
  const err = errSlot();

  const byMember = {};
  for (const a of data.awards) (byMember[a.member_id] ||= []).push(a.badge_id);

  const refresh = async () => {
    const fresh = await badgesPanel();
    const host = document.querySelector('#admin-panel');
    if (host) clear(host).append(fresh);
  };

  /* ------------------------------------------------------- award a badge */
  const memberSelect = el('select', { id: 'badge-member', required: true },
    el('option', { value: '' }, 'Pick a camper'),
    ...data.members.map((m) => el('option', { value: m.id }, m.display_name)));
  const badgeSelect = el('select', { id: 'badge-which', required: true,
                                    'aria-describedby': 'badge-which-blurb' },
    el('option', { value: '' }, 'Pick a badge'),
    ...data.badges.map((b) => el('option', { value: String(b.id) }, b.name)));

  /* What the badge is for, shown as soon as one is picked. A select option
     cannot carry it, and awarding a badge without being able to read what it
     means is how the eight descriptions drift away from how they get used. */
  const badgeBlurb = el('p', { id: 'badge-which-blurb', class: 'meta', style: 'margin:4px 0 0' });
  const showBlurb = () => {
    const picked = data.badges.find((b) => String(b.id) === badgeSelect.value);
    badgeBlurb.textContent = picked ? (picked.blurb || 'No description written yet.') : '';
  };
  badgeSelect.addEventListener('change', showBlurb);

  out.append(el('form', {
    class: 'card card--patch',
    onSubmit: async (event) => {
      event.preventDefault();
      err.hidden = true;
      try {
        await api.post('/api/admin/badges/award', {
          member_id: memberSelect.value, badge_id: Number(badgeSelect.value),
        });
        announce('Badge awarded.');
        await refresh();
      } catch (e) { show(err, e.message); }
    },
  },
    el('h2', { style: 'margin:0 0 8px' }, 'Award a badge'),
    el('div', { class: 'field' }, el('label', { for: 'badge-member' }, 'Camper'), memberSelect),
    el('div', { class: 'field' }, el('label', { for: 'badge-which' }, 'Badge'), badgeSelect, badgeBlurb),
    err,
    el('button', { class: 'btn btn--warm', type: 'submit' }, 'Award it')));

  /* --------------------------------------------------------- who has what */
  const roster = el('div', { class: 'stack' });
  for (const m of data.members) {
    const mine = (byMember[m.id] || []);
    const tagInput = el('input', {
      type: 'text', value: m.role_tag || '', maxLength: 40,
      placeholder: 'Camp Chief, Taco Patrol, ...',
      'aria-label': `Title for ${m.display_name}`,
    });
    roster.append(el('section', { class: 'card card--patch' },
      el('div', { class: 'card__head' },
        el('h3', { style: 'margin:0' }, m.display_name),
        el('span', { class: 'badge' }, `${mine.length} of ${data.badges.length}`)),
      el('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap;margin:6px 0' },
        ...data.badges.map((b) => {
          const earned = mine.includes(b.id);
          return el('button', {
            type: 'button',
            class: 'btn-bare',
            style: 'padding:0;background:none;border:0;cursor:pointer',
            title: earned ? `Take back ${b.name}` : `Award ${b.name}`,
            'aria-label': earned
              ? `Take the ${b.name} badge back from ${m.display_name}`
              : `Award the ${b.name} badge to ${m.display_name}`,
            onClick: async () => {
              try {
                if (earned) await api.del(`/api/admin/badges/award/${m.id}/${b.id}`);
                else await api.post('/api/admin/badges/award', { member_id: m.id, badge_id: b.id });
                announce(earned ? `${b.name} taken back.` : `${b.name} awarded.`);
                await refresh();
              } catch (e) { show(err, e.message); }
            },
          }, meritBadge(b, { size: 'sm', earned }));
        })),
      el('div', { class: 'row', style: 'gap:8px;align-items:flex-end' },
        el('div', { class: 'field', style: 'flex:1;margin:0' },
          el('label', {}, 'Title on the roster'), tagInput),
        el('button', {
          type: 'button', class: 'btn btn--quiet',
          onClick: async () => {
            try {
              await api.patch(`/api/admin/members/${m.id}`, { role_tag: tagInput.value });
              announce('Title saved.');
              await refresh();
            } catch (e) { show(err, e.message); }
          },
        }, 'Save')),
      m.role_tag ? el('p', { style: 'margin:8px 0 0' }, patchTag(m.role_tag, 'warm')) : null));
  }

  out.append(el('h2', { style: 'margin:16px 0 0' }, 'Who has what'), roster);
  return out;
}
