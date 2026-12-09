/* Drives the Fantasy Jacket screens in a real browser: picks songs through
   the UI, reorders with the arrows, saves, then audits contrast, focus
   visibility and 320px reflow on every new screen. */
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
// Screenshots belong beside this file. run-ui.sh cds into the project
// first, so relative paths were landing in the worker directory.
const SHOT = (name) => join(dirname(fileURLToPath(import.meta.url)), name);
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };

const AUDIT = `(() => {
  const srgb = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = ([r, g, b]) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
  const parse = (s) => (s.match(/[\\d.]+/g) || []).slice(0, 3).map(Number);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bgOf = (node) => {
    let el = node;
    while (el && el !== document.documentElement) {
      const bg = getComputedStyle(el).backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
        const a = (bg.match(/[\\d.]+/g) || [])[3];
        if (a === undefined || Number(a) > 0.85) return parse(bg);
      }
      el = el.parentElement;
    }
    return [242, 232, 211];
  };
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const text = n.textContent.trim();
    if (!text) continue;
    const el = n.parentElement;
    if (!el || el.closest('svg')) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.3) continue;
    if (el.closest('.visually-hidden')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const size = parseFloat(cs.fontSize), weight = Number(cs.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    const got = ratio(parse(cs.color), bgOf(el));
    if (got < need - 0.01) {
      out.push({ text: text.slice(0, 48), got: Math.round(got * 100) / 100, need, size, weight });
    }
  }
  return out;
})()`;

const PROBE = `(() => {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  // A date or datetime input has internal segments. On the Tab that leaves
  // the last segment, activeElement still points at the host input while
  // :focus is already false, which reads as a missing ring. Trust :focus.
  if (!el.matches(':focus')) return null;
  const cs = getComputedStyle(el);
  const r = el.getBoundingClientRect();
  return {
    tag: el.tagName,
    label: (el.getAttribute('aria-label') || el.textContent || el.id || '').trim().slice(0, 40),
    ring: (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1)
          || cs.boxShadow !== 'none',
    visible: r.width > 0 && r.height > 0,
  };
})()`;

// Tab through the page for real: programmatic focus() does not match
// :focus-visible, which is what the stylesheet hangs the ring on.
async function focusSweep(page, taps = 60) {
  await page.evaluate('document.body.focus()');
  const bad = [];
  let reached = 0;
  for (let i = 0; i < taps; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(PROBE);
    if (!info || !info.visible) continue;
    reached += 1;
    if (!info.ring) bad.push(`${info.tag} ${info.label}`);
  }
  return { reached, bad: [...new Set(bad)] };
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

async function audit(label) {
  const bad = await page.evaluate(AUDIT);
  ok(bad.length === 0, `${label}: contrast` + (bad.length ? ` -> ${JSON.stringify(bad.slice(0, 4))}` : ''));
  const sweep = await focusSweep(page);
  ok(sweep.reached > 5 && sweep.bad.length === 0,
     `${label}: focus ring on all ${sweep.reached} tabbable controls`
     + (sweep.bad.length ? ` -> ${JSON.stringify(sweep.bad.slice(0, 3))}` : ''));
  const h = await page.evaluate(`(() => {
    const ls = [...document.querySelectorAll('h1,h2,h3,h4')].map((e) => Number(e.tagName[1]));
    for (let i = 1; i < ls.length; i++) if (ls[i] - ls[i - 1] > 1) return [ls[i - 1], ls[i]];
    return null;
  })()`);
  ok(h === null, `${label}: heading levels never skip` + (h ? ` -> h${h[0]} to h${h[1]}` : ''));
}

// ------------------------------------------------------------- sign in
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#main', { timeout: 15000 });
await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForSelector('button:has-text("Candace")', { timeout: 25000 });
await page.click('button:has-text("Candace")');
await page.waitForSelector('.nav', { timeout: 30000 });
await page.waitForTimeout(1500);
ok(await page.locator('#nav').isVisible(), 'signed in, nav visible');

// Home has to render. The suite used to jump straight to /fantasy, so a
// home screen that threw on load passed everything.
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
const homeText = (await page.locator('main').textContent()).trim();
ok(!/did not load/i.test(homeText), `home renders without throwing (${homeText.slice(0, 60)})`);
ok((await page.locator('.tile').count()) >= 7,
   `home shows the module tiles (${await page.locator('.tile').count()})`);
ok((await page.locator('.tile', { hasText: 'Fantasy Jacket' }).count()) === 1,
   'Fantasy Jacket has exactly one entry on home');

// --------------------------------------------------- fantasy overview
await page.goto(`${B}/fantasy`, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('h1', { timeout: 10000 });
ok((await page.locator('h1').first().textContent()).includes('Fantasy Jacket'),
   'overview renders the Fantasy Jacket heading');
ok(await page.getByRole('heading', { name: 'The nights' }).isVisible(), 'overview lists the nights');
ok((await page.locator('.card').count()) >= 4, 'three night cards plus the intro');
await audit('overview');
await page.screenshot({ path: SHOT('FJ-1-overview.png'), fullPage: true });

// ------------------------------------------------------------ picker
await page.getByRole('link', { name: /Make your picks|Change your picks/ }).first().click();
await page.waitForSelector('.slot-list', { timeout: 10000 });
ok((await page.locator('.slot').count()) === 8, 'eight slots rendered');
ok((await page.locator('.slot--empty').count()) === 8, 'all eight start empty');
ok((await page.locator('.slot__points').first().textContent()).trim() === '8',
   'the first slot is worth 8');

const songIn = async (i) => page.inputValue(`#pick-${i}`);

// Eight autocomplete fields, no album browse.
ok((await page.locator('.ac > input').count()) === 8, 'eight autocomplete fields');
ok((await page.locator('details.group').count()) === 0, 'the album accordion is gone');

// Focusing an empty field offers a starting set of suggestions.
await page.focus('#pick-0');
await page.waitForTimeout(300);
ok(await page.locator('#pick-list-0').isVisible(), 'focusing a slot opens suggestions');
const seeded = await page.locator('#pick-list-0 .ac-option__title').allTextContents();
ok(seeded[0] === 'One Big Holiday', `empty field leads with the most played (${seeded[0]})`);
ok(seeded.length === 8, `empty field offers 8 starting suggestions (${seeded.length})`);

// Typing filters, and titles that START with the query come first.
await page.fill('#pick-0', 'gold');
await page.waitForTimeout(300);
const hits = await page.locator('#pick-list-0 .ac-option__title').allTextContents();
ok(hits.includes('Golden'), `typing filters to matches (${JSON.stringify(hits.slice(0, 3))})`);
ok(hits[0].toLowerCase().startsWith('gold'), 'a title starting with the query ranks first');

// Keyboard: arrow down then Enter picks, without touching the mouse.
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(150);
const activeId = await page.getAttribute('#pick-0', 'aria-activedescendant');
ok(!!activeId, 'arrow key sets aria-activedescendant');
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
ok((await page.inputValue('#pick-0')) === 'Golden', 'Enter selects the highlighted song');
ok(!(await page.locator('#pick-list-0').isVisible()), 'the list closes after choosing');

// --- the suggestion list must scroll -------------------------------------
await page.focus('#pick-7');
await page.fill('#pick-7', 'the');
await page.waitForTimeout(350);
const box = page.locator('#pick-list-7');
const metrics = await box.evaluate((n) => ({
  options: n.children.length,
  scrollHeight: n.scrollHeight,
  clientHeight: n.clientHeight,
}));
ok(metrics.options >= 8, `a broad query fills the list (${metrics.options} options)`);
ok(metrics.scrollHeight > metrics.clientHeight,
   `the list overflows and so must scroll (${metrics.scrollHeight} > ${metrics.clientHeight})`);
ok(metrics.clientHeight <= 260,
   `the list is capped so the keyboard cannot bury it (${metrics.clientHeight}px)`);

// The regression itself: preventDefault on an option's pointerdown cancels
// the browser's scroll gesture, so a finger drag does nothing.
const prevented = await box.evaluate((n) => {
  const option = n.querySelector('.ac-option');
  const ev = new PointerEvent('pointerdown', { bubbles: true, cancelable: true });
  option.dispatchEvent(ev);
  return ev.defaultPrevented;
});
ok(prevented === false, 'pressing an option does not cancel the scroll gesture');

// And the list genuinely scrolls.
await box.evaluate((n) => { n.scrollTop = 80; });
await page.waitForTimeout(120);
ok((await box.evaluate((n) => n.scrollTop)) > 0, 'the list holds a scroll position');

// Arrowing to the bottom must scroll the list, not jump the page.
const pageYBefore = await page.evaluate(() => window.scrollY);
for (let i = 0; i < metrics.options; i++) {
  await page.keyboard.press('ArrowDown');
}
await page.waitForTimeout(200);
const after = await page.evaluate((sel) => ({
  listTop: document.querySelector(sel).scrollTop,
  pageY: window.scrollY,
}), '#pick-list-7');
ok(after.pageY === pageYBefore,
   `arrowing through suggestions does not scroll the page (${pageYBefore} -> ${after.pageY})`);

// Selecting still works now that it happens on click rather than pointerdown.
await box.locator('.ac-option').first().click();
await page.waitForTimeout(300);
ok((await page.inputValue('#pick-7')).length > 0, 'tapping an option still selects it');
await page.locator('.slot').nth(7).getByRole('button', { name: /^Clear / }).click();
await page.waitForTimeout(200);

// A song already on the sheet is not offered again.
await page.focus('#pick-1');
await page.fill('#pick-1', 'gold');
await page.waitForTimeout(300);
const again = await page.locator('#pick-list-1 .ac-option__title').allTextContents();
ok(!again.includes('Golden'), 'a song already picked is not suggested in another slot');

// Escape closes without committing a half-typed title.
await page.fill('#pick-1', 'wordl');
await page.waitForTimeout(250);
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
ok((await page.inputValue('#pick-1')) === '', 'Escape reverts a half-typed slot to empty');

// Fill the rest by keyboard.
for (let i = 1; i < 8; i++) {
  await page.focus(`#pick-${i}`);
  await page.waitForTimeout(220);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(120);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(220);
}
const values = [];
for (let i = 0; i < 8; i++) values.push(await page.inputValue(`#pick-${i}`));
ok(values.every(Boolean), `all eight slots filled (${values.filter(Boolean).length})`);
ok(new Set(values).size === 8, 'no song appears in two slots');

// Reorder with the arrows.
const topBefore = values[0], nextBefore = values[1];
await page.locator('.slot').nth(1).getByRole('button', { name: /Move .* up/ }).click();
await page.waitForTimeout(250);
ok((await page.inputValue('#pick-0')) === nextBefore, 'the up arrow promotes a song to 8 points');
ok((await page.inputValue('#pick-1')) === topBefore, 'the song it passed drops to 7');
ok(await page.locator('.slot').nth(0).getByRole('button', { name: /Move .* up/ }).isDisabled(),
   'the top slot cannot move up');
const topAfter = nextBefore;   // what slot 8 holds after the swap

await audit('picker');
await page.screenshot({ path: SHOT('FJ-2-picker.png'), fullPage: true });

// Remove one, confirm the save button goes dead, then put it back.
await page.locator('.slot').nth(3).getByRole('button', { name: /^Clear / }).click();
await page.waitForTimeout(200);
ok(await page.getByRole('button', { name: /Lock in my sheet|Save changes/ }).isDisabled(),
   'cannot save with seven picks');
ok(await page.getByText('1 more to pick').isVisible(), 'says how many are left');
await page.focus('#pick-3');
await page.waitForTimeout(220);
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(120);
await page.keyboard.press('Enter');
await page.waitForTimeout(250);
ok(!(await page.getByRole('button', { name: /Lock in my sheet|Save changes/ }).isDisabled()),
   'save re-enables at eight');

// Save for real.
await page.getByRole('button', { name: /Lock in my sheet|Save changes/ }).click();
await page.waitForTimeout(1500);
ok(page.url().endsWith('/fantasy'), 'saving returns to the overview');
ok(await page.getByText(/Your sheet is in/).isVisible(), 'overview shows the sheet is in');

// Reopening the picker shows the saved sheet.
await page.getByRole('link', { name: /Change your picks/ }).first().click();
await page.waitForSelector('.slot-list', { timeout: 10000 });
ok((await page.locator('.slot--empty').count()) === 0, 'saved picks come back on reload');
ok((await songIn(0)) === topAfter, 'the saved order is the order that was shown');

// -------------------------------------------------------- 320px reflow
await page.setViewportSize({ width: 320, height: 760 });
await page.waitForTimeout(400);
const overflow = await page.evaluate(
  '(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth))()');
ok(overflow === 0, `no sideways scrolling at 320px (overflow ${overflow}px)`);
const smallTaps = await page.evaluate(`(() => {
  const bad = [];
  for (const el of document.querySelectorAll('button:not([disabled]), a[href], summary')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.height < 40) bad.push((el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 36));
  }
  return bad;
})()`);
ok(smallTaps.length === 0, `tap targets at least 40px tall`
   + (smallTaps.length ? ` -> ${JSON.stringify(smallTaps.slice(0, 4))}` : ''));
await page.screenshot({ path: SHOT('FJ-3-picker-320.png'), fullPage: true });

// 200% text on top of 320px, which is the brief's hardest reflow case.
await page.setViewportSize({ width: 320, height: 760 });
await page.addStyleTag({ content: 'html{font-size:200%!important}' });
await page.waitForTimeout(400);
const overflow2 = await page.evaluate(
  '(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth))()');
ok(overflow2 <= 2, `no sideways scrolling at 320px with 200% text (overflow ${overflow2}px)`);
await page.screenshot({ path: SHOT('FJ-4-picker-320-200.png'), fullPage: true });

// ---------------------------------------------------------- admin panel
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${B}/admin?tab=fantasy`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(600);
const code = page.locator('#admin-code');
if (await code.count()) {
  await code.fill('officeonly');
  await page.getByRole('button', { name: /unlock|enter/i }).first().click();
  await page.waitForTimeout(1500);
  await page.goto(`${B}/admin?tab=fantasy`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
}
ok(await page.getByRole('heading', { name: 'Fantasy Jacket' }).isVisible(),
   'admin fantasy panel loads');
ok(await page.getByText(/songs in the pool/).isVisible(), 'panel reports the pool size');
ok(await page.getByText('What they played').first().isVisible(),
   'setlist entry is on the page');

// Paste-match a setlist.
await page.locator('textarea[id^=fn-paste]').first().fill(
  '1. One Big Holiday\n2. Golden (acoustic)\nWordless Chorus\nEncore\nNot A Real Song');
await page.getByRole('button', { name: 'Match pasted lines' }).first().click();
await page.waitForTimeout(400);
const matchText = await page.locator('[role=status]').filter({ hasText: 'matched' }).first().textContent();
ok(/3 matched/.test(matchText), `paste matched 3 of 5 lines -> ${matchText.slice(0, 90)}`);
ok(/Not A Real Song/.test(matchText), 'paste names the line it could not match');
ok(!/Encore/.test(matchText), 'paste ignores an encore marker rather than failing on it');
await audit('admin fantasy');
await page.screenshot({ path: SHOT('FJ-5-admin.png'), fullPage: true });

ok(errors.length === 0, `no console or page errors` + (errors.length ? ` -> ${errors.slice(0, 3)}` : ''));

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
