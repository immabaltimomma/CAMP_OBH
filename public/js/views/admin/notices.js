/* Camp Office panel: notices. Rendered by views/admin/index.js. */

import { errSlot, show } from '../../ui/form-error.js';
import { api } from '../../api.js';
import { el, raw, clear, announce, dayLabel, timeRange, timeLabel, money,
         avatar, PAYMENT_MARK, KIND_SINGULAR, sampleBadge, confirmAction } from '../../util.js';
import { art } from '../../art.js';
import { state, refreshState, render, memberById } from '../../app.js';
import { copyText } from '../install.js';
import { fantasyPanel } from '../admin-fantasy.js';

export async function noticesPanel() {
  const [notes, polls] = await Promise.all([
    api.get('/api/announcements'), api.get('/api/polls'),
  ]);
  const err = errSlot();
  const wrap = el('div', { class: 'stack' });

  const title = el('input', { type: 'text', id: 'an-title', required: true });
  const body = el('textarea', { id: 'an-body', rows: '3', required: true });
  const pinned = el('input', { type: 'checkbox', id: 'an-pin' });

  wrap.append(el('form', {
    class: 'card',
    onSubmit: async (event) => {
      event.preventDefault();
      err.hidden = true;
      try {
        await api.post('/api/admin/announcements', {
          title: title.value, body: body.value, pinned: pinned.checked,
        });
        announce('Announcement posted.');
        await render();
      } catch (e) { show(err, e.message); }
    },
  },
    el('h2', {}, 'Post an announcement'),
    el('div', { class: 'field' }, el('label', { for: 'an-title' }, 'Title'), title),
    el('div', { class: 'field' }, el('label', { for: 'an-body' }, 'Message'), body),
    el('div', { class: 'field field--inline' }, pinned, el('label', { for: 'an-pin' }, 'Pin to the top')),
    el('button', { type: 'submit', class: 'btn btn--small' }, 'Post')));

  const noteList = el('div', {});
  for (const note of notes.announcements) {
    noteList.append(el('div', { class: 'card', style: 'margin-bottom:8px' },
      el('div', { class: 'row wrap', style: 'gap:6px' },
        note.pinned ? el('span', { class: 'badge badge--light' }, '★ Pinned') : null,
        sampleBadge(note.is_sample)),
      el('h3', { style: 'margin:8px 0 4px' }, note.title),
      el('p', { style: 'margin:0 0 8px;white-space:pre-wrap' }, note.body),
      el('div', { class: 'btn-row' },
        el('button', {
          class: 'btn btn--small btn--secondary',
          onClick: async () => {
            await api.patch(`/api/admin/announcements/${note.id}`, { pinned: !note.pinned });
            announce(note.pinned ? 'Unpinned.' : 'Pinned.');
            await render();
          },
        }, note.pinned ? 'Unpin' : 'Pin'),
        el('button', {
          class: 'btn btn--small btn--danger',
          onClick: async () => {
            if (!confirmAction('Delete this announcement?')) return;
            await api.del(`/api/admin/announcements/${note.id}`);
            announce('Deleted.');
            await render();
          },
        }, 'Delete'))));
  }
  wrap.append(el('section', {}, el('h2', {}, 'Announcements'),
    notes.announcements.length ? noteList : el('p', { class: 'empty' }, 'None yet.')));

  /* polls */
  const question = el('input', { type: 'text', id: 'poll-q', required: true });
  const options = el('textarea', { id: 'poll-opts', rows: '4', required: true });
  const multi = el('input', { type: 'checkbox', id: 'poll-multi' });

  wrap.append(el('form', {
    class: 'card',
    onSubmit: async (event) => {
      event.preventDefault();
      err.hidden = true;
      try {
        await api.post('/api/admin/polls', {
          question: question.value, multi: multi.checked,
          options: options.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean),
        });
        announce('Poll created.');
        await render();
      } catch (e) { show(err, e.message); }
    },
  },
    el('h2', {}, 'Create a poll'),
    el('div', { class: 'field' }, el('label', { for: 'poll-q' }, 'Question'), question),
    el('div', { class: 'field' },
      el('label', { for: 'poll-opts' }, 'Options'), options,
      el('span', { class: 'field__hint' }, 'One per line, at least two.')),
    el('div', { class: 'field field--inline' }, multi,
      el('label', { for: 'poll-multi' }, 'Let people pick more than one')),
    el('button', { type: 'submit', class: 'btn btn--small' }, 'Create')));

  const pollList = el('div', {});
  for (const poll of polls.polls) {
    pollList.append(el('div', { class: 'card', style: 'margin-bottom:8px' },
      el('div', { class: 'row wrap', style: 'gap:6px' },
        el('span', { class: 'badge badge--green' }, poll.multi ? 'Pick any' : 'Pick one'),
        poll.is_closed ? el('span', { class: 'badge badge--plum' }, 'Closed') : null,
        sampleBadge(poll.is_sample)),
      el('h3', { style: 'margin:8px 0 6px' }, poll.question),
      el('ul', { class: 'list' }, poll.options.map((o) =>
        el('li', {}, `${o.label} — ${o.votes} vote${o.votes === 1 ? '' : 's'}`))),
      el('div', { class: 'btn-row', style: 'margin-top:8px' },
        el('button', {
          class: 'btn btn--small btn--secondary',
          onClick: async () => {
            await api.patch(`/api/admin/polls/${poll.id}`, { is_closed: !poll.is_closed });
            announce(poll.is_closed ? 'Reopened.' : 'Closed.');
            await render();
          },
        }, poll.is_closed ? 'Reopen' : 'Close'),
        el('button', {
          class: 'btn btn--small btn--danger',
          onClick: async () => {
            if (!confirmAction('Delete this poll and its votes?')) return;
            await api.del(`/api/admin/polls/${poll.id}`);
            announce('Deleted.');
            await render();
          },
        }, 'Delete'))));
  }
  wrap.append(el('section', {}, el('h2', {}, 'Polls'),
    polls.polls.length ? pollList : el('p', { class: 'empty' }, 'None yet.')), err);
  return wrap;
}
