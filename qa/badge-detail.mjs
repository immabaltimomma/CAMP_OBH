/* Badge descriptions. The eight blurbs were written into migration 0007 and
   for three weeks nothing rendered them, so this suite checks the text
   reaches a screen, reaches a screen reader, and survives a 320px phone at
   200% text. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };

const CONTRAST = `(() => {
  const srgb = (c) => { c /= 255; return c <= 0.03928 ? c/12.92 : Math.pow((c+0.055)/1.055, 2.4); };
  const lum = ([r,g,b]) => 0.2126*srgb(r) + 0.7152*srgb(g) + 0.0722*srgb(b);
  const parse = (s) => (s.match(/[\\d.]+/g) || []).slice(0,3).map(Number);
  const ratio = (a,b) => { const [x,y] = [lum(a),lum(b)].sort((p,q)=>q-p); return (x+0.05)/(y+0.05); };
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
    return [255, 249, 236];
  };
  const out = [];
  const scope = document.querySelector('.merit-detail');
  if (!scope) return [{ text: 'no panel', got: 0, need: 4.5 }];
  const w = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const text = n.textContent.trim();
    if (!text) continue;
    const el = n.parentElement;
    if (!el || el.closest('.visually-hidden')) continue;
    const cs = getComputedStyle(el);
    const size = parseFloat(cs.fontSize), weight = Number(cs.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    const got = ratio(parse(cs.color), bgOf(el));
    if (got < need - 0.01) out.push({ text: text.slice(0,40), got: Math.round(got*100)/100,
                                      need, colour: cs.color, cls: String(el.className).slice(0,24) });
  }
  return out;
})()`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#gate-pass', { timeout: 20000 });
await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForSelector('button:has-text("Candace")', { timeout: 25000 });
await page.click('button:has-text("Candace")');
await page.waitForSelector('.nav', { timeout: 25000 });

/* ------------------------------------------------- the data gets through */
const state = await page.evaluate(async () => (await (await fetch('/api/state')).json()));
const defs = state.badges && state.badges.badges;
ok(Array.isArray(defs) && defs.length === 8, `/api/state carries eight badges (${defs ? defs.length : 0})`);
ok(defs && defs.every((b) => b.blurb && b.blurb.length > 10),
   'every badge arrives with a blurb');

/* award one so the panel has a holder to name */
await page.goto(`${B}/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(900);
const code = page.locator('#admin-code');
if (await code.count()) {
  await code.fill('officeonly');
  await page.getByRole('button', { name: /unlock|enter/i }).first().click();
  await page.waitForTimeout(1800);
}
const award = await page.evaluate(async () => {
  const me = await (await fetch('/api/state')).json();
  const r = await fetch('/api/admin/badges/award', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ member_id: me.me.id, badge_id: 1 }),
  });
  return r.status;
});
ok(award === 200, `awarded Campfire for the test (${award})`);

/* ------------------------------------------------------ the strip itself */
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('.merit-board', { timeout: 20000 });
const btns = page.locator('.merit-board .merit-item--btn');
ok(await btns.count() === 8, `eight patches, each a button (${await btns.count()})`);
ok(await page.locator('.merit-board .merit-item--btn[type=button]').count() === 8,
   'each is type=button, so it cannot submit a form');
ok(await page.locator('.merit-board .merit-item--btn[aria-expanded="false"]').count() === 8,
   'all start collapsed');
const controls = await btns.first().getAttribute('aria-controls');
ok(!!controls && await page.locator(`#${controls}`).count() === 1,
   'aria-controls points at a panel that exists');
ok(await page.locator('.merit-detail[hidden]').count() === 1, 'the panel starts hidden');

const name0 = await btns.first().evaluate((n) => n.textContent.replace(/\s+/g, ' ').trim());
ok(/earned/i.test(name0), `the accessible name carries the earned state ("${name0}")`);
ok(!(await btns.first().evaluate((n) =>
      getComputedStyle(n.querySelector('.visually-hidden')).position === 'static')),
   'the earned state is not printed on screen');

/* -------------------------------------------------------------- opening */
await btns.nth(1).click();
await page.waitForTimeout(250);
ok(await page.locator('.merit-detail:not([hidden])').count() === 1, 'a tap opens the panel');
ok(await btns.nth(1).getAttribute('aria-expanded') === 'true', 'the tapped patch reads expanded');
ok(await page.locator('.merit-board .merit-item--btn[aria-expanded="true"]').count() === 1,
   'only one at a time');
const panelText = await page.locator('.merit-detail').innerText();
ok(/Cenote/i.test(panelText), 'the panel names the badge');
ok(/water/i.test(panelText), 'the panel prints the blurb');
ok(/nobody has earned this one yet/i.test(panelText),
   'an unearned badge says so rather than printing an empty list');
ok(!/\b(null|undefined|NaN)\b/.test(panelText), 'the home panel prints no stray null');

await btns.nth(0).click();
await page.waitForTimeout(250);
const firstPanel = await page.locator('.merit-detail').innerText();
ok(/Campfire/i.test(firstPanel), 'tapping another patch swaps the panel');
ok(/earned by candace/i.test(firstPanel), `an earned badge names who has it`);
ok(await btns.nth(1).getAttribute('aria-expanded') === 'false',
   'the previous patch collapses');

await btns.nth(0).click();
await page.waitForTimeout(250);
ok(await page.locator('.merit-detail[hidden]').count() === 1, 'tapping the same patch closes it');
ok(await btns.nth(0).getAttribute('aria-expanded') === 'false', 'and reads collapsed again');

/* ------------------------------------------------------------- keyboard */
/* :focus-visible does not match a programmatic .focus() in Chromium, so
   this walks there on real Tab presses. Checking the ring after .focus()
   measures the probe, not the app. */
await page.locator('body').click({ position: { x: 2, y: 2 } });
let reached = false;
for (let i = 0; i < 80 && !reached; i++) {
  await page.keyboard.press('Tab');
  reached = await page.evaluate(() =>
    !!document.activeElement && document.activeElement.classList.contains('merit-item--btn'));
}
ok(reached, 'a patch is reachable on Tab');
const ring = await page.evaluate(() => {
  const cs = getComputedStyle(document.activeElement);
  return { w: parseFloat(cs.outlineWidth) || 0, style: cs.outlineStyle, colour: cs.outlineColor };
});
ok(ring.w >= 2 && ring.style !== 'none',
   `the focused patch shows a ring (${ring.w}px ${ring.style} ${ring.colour})`);
ok(await page.evaluate(() => {
     const r = document.activeElement.getBoundingClientRect();
     return r.left >= -1 && r.right <= window.innerWidth + 1;
   }), 'tabbing to a patch scrolls it into view rather than leaving it off screen');
await page.keyboard.press('Enter');
await page.waitForTimeout(250);
ok(await page.locator('.merit-detail:not([hidden])').count() === 1, 'Enter opens it');
await page.keyboard.press(' ');
await page.waitForTimeout(250);
ok(await page.locator('.merit-detail[hidden]').count() === 1, 'Space closes it');

/* ------------------------------------------------------- target and text */
await btns.nth(3).click();
await page.waitForTimeout(250);
const box = await btns.nth(3).boundingBox();
ok(box.width >= 44 && box.height >= 44, `the tap target is ${Math.round(box.width)}x${Math.round(box.height)}`);
const bad = await page.evaluate(CONTRAST);
ok(bad.length === 0, `the open panel passes contrast${bad.length ? ': ' + JSON.stringify(bad) : ''}`);

await page.setViewportSize({ width: 320, height: 760 });
await page.addStyleTag({ content: 'html{font-size:200%!important}' });
await page.waitForTimeout(700);
ok((await page.evaluate(() => Math.max(0,
   document.documentElement.scrollWidth - window.innerWidth))) === 0,
   'the open panel reflows at 320px with 200% text');
await page.screenshot({ path: new URL('BADGE-320.png', import.meta.url).pathname, fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
await page.screenshot({ path: new URL('BADGE-home.png', import.meta.url).pathname, fullPage: true });

/* ------------------------------------------------------------ the roster */
await page.goto(`${B}/crew`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
const hidden = page.locator('.merit-badge').first();
ok(await hidden.count() === 1, 'the roster still draws patches');
const srText = await page.locator('a.card .visually-hidden').allInnerTexts();
ok(srText.some((t) => /merit badges: .*campfire/i.test(t)),
   'the roster tells a screen reader which badges a camper has');
ok(await page.locator('a.card button').count() === 0,
   'no button is nested inside the roster link');

/* -------------------------------------------------------- the Camp Office */
await page.goto(`${B}/admin?tab=badges`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1500);
const sel = page.locator('#badge-which');
if (await sel.count()) {
  await sel.selectOption({ index: 3 });
  await page.waitForTimeout(250);
  const blurb = (await page.locator('#badge-which-blurb').innerText()).trim();
  ok(blurb.length > 10, `picking a badge shows what it is for ("${blurb.slice(0, 44)}")`);
  ok(await page.locator('#badge-which').getAttribute('aria-describedby') === 'badge-which-blurb',
     'and the description is tied to the field, not just sitting near it');
  await sel.selectOption({ index: 0 });
  await page.waitForTimeout(200);
  ok((await page.locator('#badge-which-blurb').innerText()).trim() === '',
     'clearing the picker clears the description');
} else {
  ok(false, 'the Camp Office badge panel did not load');
}

/* ------------------------------------------------- the two camper cards */
const meId = await page.evaluate(async () => (await (await fetch('/api/state')).json()).me.id);
await page.evaluate(async (id) => {
  await fetch(`/api/admin/members/${id}`, { method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ role_tag: 'Camp Chief' }) });
}, meId);

for (const [path, label] of [['/profile', 'your camper card'], [`/crew/${meId}`, 'a camper card']]) {
  await page.goto(B + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  const cardBtns = page.locator('.merit-board .merit-item--btn');
  ok(await cardBtns.count() === 1, `${label} shows the earned badge (${await cardBtns.count()})`);
  ok(await page.locator('.merit-badge--locked').count() === 0,
     `${label} draws it earned, not faded`);
  ok(/camp chief/i.test(await page.locator('body').innerText()),
     `${label} shows the role tag`);
  await cardBtns.first().click();
  await page.waitForTimeout(250);
  const t = await page.locator('.merit-detail').innerText();
  ok(/showed up for the first night/i.test(t), `${label} opens the same description panel`);
  ok(!/earned by/i.test(t), `${label} leaves off the holder list`);
  ok(!/\b(null|undefined|NaN)\b/.test(t),
     `${label} prints no stray null in the panel`);
  ok((await page.evaluate(() => Math.max(0,
       document.documentElement.scrollWidth - window.innerWidth))) === 0,
     `${label} has no sideways overflow with the panel open`);
}

/* ------------------------------------------- the Camp Office roster tab */
await page.goto(`${B}/admin?tab=roster`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
ok(await page.locator('.merit-badge').count() > 0, 'the Camp Office roster shows patches');
ok(/camp chief/i.test(await page.locator('body').innerText()),
   'and the role tag beside the name');
ok(await page.locator('.merit-badge button, button .merit-item--btn').count() === 0,
   'they are read only there, since awarding lives in the badges tab');
ok((await page.locator('.card .visually-hidden').allInnerTexts())
     .some((x) => /merit badges: .*campfire/i.test(x)),
   'and a screen reader is told which badges each camper has');

ok(errs.length === 0, `no console or page errors${errs.length ? ': ' + errs.slice(0,3) : ''}`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
