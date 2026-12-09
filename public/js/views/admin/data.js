/* Camp Office panel: data. Rendered by views/admin/index.js. */

import { errSlot, show } from '../../ui/form-error.js';
import { api } from '../../api.js';
import { el, raw, clear, announce, dayLabel, timeRange, timeLabel, money,
         avatar, PAYMENT_MARK, KIND_SINGULAR, sampleBadge, confirmAction } from '../../util.js';
import { art } from '../../art.js';
import { state, refreshState, render, memberById } from '../../app.js';
import { copyText } from '../install.js';
import { fantasyPanel } from '../admin-fantasy.js';

export async function dataPanel() {
  const data = await api.get('/api/admin/overview');
  const err = errSlot();
  const wrap = el('div', { class: 'stack' });

  /* exports */
  const links = el('div', { class: 'btn-row' },
    el('a', { class: 'btn', href: '/api/admin/export-all', download: 'camp-obh-everything.csv' },
      'Download everything'));
  const perTable = el('div', { class: 'btn-row', style: 'margin-top:10px' });
  for (const table of data.exportable) {
    perTable.append(el('a', {
      class: 'btn btn--small btn--secondary',
      href: `/api/admin/export?table=${encodeURIComponent(table)}`,
      download: `camp-obh-${table}.csv`,
    }, table));
  }
  wrap.append(el('section', { class: 'card' },
    el('h2', {}, 'Export to CSV'),
    el('p', { class: 'field__hint', style: 'margin:-4px 0 10px' },
      'One file with every table, or a file per table.'),
    links, perTable));

  /* invite the crew */
  const invitePass = el('input', {
    type: 'text', id: 'inv-pass', autocomplete: 'off', spellcheck: 'false',
    placeholder: 'the passcode you chose',
  });
  const inviteBox = el('textarea', { id: 'inv-text', rows: '7', readonly: true });
  const inviteNote = el('p', { class: 'form-note', hidden: true, role: 'status' });

  const buildInvite = () => {
    const code = invitePass.value.trim();
    inviteBox.value =
      `CAMP OBH is up. It is our app for ${state.trip?.event_name || 'the trip'}: `
      + `the schedule, who is where, Field Trip sign-ups and the packing list.\n\n`
      + `${location.origin}\n\n`
      + `Passcode: ${code || '[type it in the box above]'}\n\n`
      + `Open that link, put in the passcode, then pick your name from the list.\n\n`
      + `Worth adding it to your home screen so it works when the resort wifi dies. `
      + `On an iPhone: open the link in Safari, tap Share, scroll down, `
      + `Add to Home Screen. On Android your browser will just offer.`;
  };
  invitePass.addEventListener('input', buildInvite);
  buildInvite();

  wrap.append(el('section', { class: 'card' },
    el('h2', {}, 'Invite the crew'),
    el('p', { class: 'field__hint', style: 'margin:-4px 0 10px' },
      'The passcode is stored only as a hash, so this app genuinely cannot read it '
      + 'back to fill in for you. Type it here and it goes into the message. '
      + 'Nothing you type is saved.'),
    el('div', { class: 'field' },
      el('label', { for: 'inv-pass' }, 'Group passcode'),
      invitePass),
    el('div', { class: 'field' },
      el('label', { for: 'inv-text' }, 'The message'),
      inviteBox),
    el('div', { class: 'btn-row' },
      el('button', {
        class: 'btn btn--small btn--warm',
        onClick: async () => {
          const ok = await copyText(inviteBox.value);
          inviteNote.textContent = ok
            ? '\u2713 Copied. Paste it into your group chat.'
            : 'Could not copy automatically. Select the text and copy it.';
          inviteNote.hidden = false;
        },
      }, 'Copy message'),
      navigator.share
        ? el('button', {
            class: 'btn btn--small btn--secondary',
            onClick: () => navigator.share({ text: inviteBox.value }).catch(() => {}),
          }, 'Share')
        : null,
      el('a', { class: 'btn btn--small btn--secondary', href: '/install' }, 'Install help')),
    inviteNote,
    el('p', { class: 'field__hint', style: 'margin:10px 0 0' },
      'This message carries the passcode, so it is as private as wherever you paste it. '
      + 'Anyone who sees that chat, or a screenshot of it, can get in. '
      + 'You can change the passcode below at any time.')));

  /* passcodes */
  const group = el('input', { type: 'password', id: 'pc-group', autocomplete: 'new-password' });
  const admin = el('input', { type: 'password', id: 'pc-admin', autocomplete: 'new-password' });
  const pcNote = el('p', { class: 'form-note', hidden: true, role: 'status' });
  wrap.append(el('form', {
    class: 'card',
    onSubmit: async (event) => {
      event.preventDefault();
      err.hidden = true; pcNote.hidden = true;
      try {
        const res = await api.post('/api/admin/passcodes', {
          group_passcode: group.value || null, admin_passcode: admin.value || null,
        });
        group.value = ''; admin.value = '';
        pcNote.textContent = `Changed: ${res.changed.join(' and ')} code.`;
        pcNote.hidden = false;
        announce('Passcode changed.');
      } catch (e) { show(err, e.message); }
    },
  },
    el('h2', {}, 'Change the codes'),
    el('p', { class: 'field__hint', style: 'margin:-4px 0 10px' },
      'Leave a box empty to keep that code as it is. Codes are hashed, so nothing can show you '
      + 'the current ones, not even this screen.'),
    el('div', { class: 'field' }, el('label', { for: 'pc-group' }, 'New group passcode'), group),
    el('div', { class: 'field' }, el('label', { for: 'pc-admin' }, 'New admin code'), admin),
    pcNote,
    el('button', { type: 'submit', class: 'btn btn--small' }, 'Change')));

  /* clear sample data */
  const confirmBox = el('input', { type: 'text', id: 'clear-confirm', placeholder: 'CLEAR' });
  const clearResult = el('div', {});
  wrap.append(el('section', { class: data.sample_rows > 0 ? 'card card--accent' : 'card' },
    el('h2', {}, 'Clear sample data'),
    data.sample_rows > 0
      ? el('div', {},
          el('p', {}, `${data.sample_rows} sample rows are in place: the nine sample crew members, `
            + 'the placeholder listings, sample sign-ups and payments, statuses, announcements, '
            + 'polls, group kit, reservations, notes and feed items.'),
          el('p', {}, 'What stays: your own account, the three real stages, the pre-loaded packing '
            + 'items, and the trip reference text on tipping, Spanish and emergencies. '
            + 'Clearing leaves you a working, empty app.'),
          el('div', { class: 'field' },
            el('label', { for: 'clear-confirm' }, 'Type CLEAR to confirm'), confirmBox),
          el('button', {
            class: 'btn btn--plum',
            onClick: async () => {
              err.hidden = true;
              if (!confirmAction('Delete all sample data? This cannot be undone.')) return;
              try {
                const res = await api.post('/api/admin/clear-sample', { confirm: confirmBox.value });
                const removed = Object.entries(res.removed).filter(([, n]) => n > 0);
                clear(clearResult).append(el('div', { class: 'form-note' },
                  el('p', { style: 'margin:0' }, 'Sample data cleared.'),
                  el('ul', { class: 'list' }, removed.map(([table, n]) =>
                    el('li', {}, `${table}: ${n} row${n === 1 ? '' : 's'}`)))));
                announce('Sample data cleared.');
                await refreshState();
              } catch (e) { show(err, e.message); }
            },
          }, 'Clear sample data'),
          clearResult)
      : el('p', { style: 'margin:0' }, '✓ Already cleared. Nothing sample-flagged is left.')));

  wrap.append(err);
  return wrap;
}
