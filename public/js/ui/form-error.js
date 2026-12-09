/* The inline error slot used under forms.

   A paragraph that starts hidden and announces itself when filled, so a
   screen reader hears the message without the form having to move focus.
   Shared by several Camp Office panels, which is why it lives here rather
   than in whichever one happened to declare it first. */

import { el } from '../util.js';

export const errSlot = () => el('p', { class: 'form-error', hidden: true, role: 'alert' });

export const show = (slot, message) => { slot.textContent = message; slot.hidden = false; };
