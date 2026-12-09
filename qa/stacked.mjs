/* The home strips, stacked instead of scrolled. The thing to prove is that
   nothing is off screen any more, at every width, and that a long role tag
   cannot push into the next person. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#gate-pass'); await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForSelector('button:has-text("Candace")'); await page.click('button:has-text("Candace")');
await page.waitForSelector('.nav');

await page.evaluate(async () => {
  await fetch('/api/admin-unlock', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: 'officeonly' }) });
  for (const n of ['Simon', 'Elena', 'Kat', 'Kelly', 'Rob']) {
    await fetch('/api/admin/members', { method: 'POST',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ display_name: n }) });
  }
  const s = await (await fetch('/api/state')).json();
  // a deliberately silly title, because a short one proves nothing
  await fetch(`/api/admin/members/${s.me.id}`, { method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ role_tag: 'Supreme Commander of Breakfast' }) });
  for (const id of [1, 4]) {
    await fetch('/api/admin/badges/award', { method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ member_id: s.me.id, badge_id: id }) });
  }
});

const look = () => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const inside = (sel) => {
    const box = q(sel).getBoundingClientRect();
    return [...q(sel).children].every((c) => {
      const r = c.getBoundingClientRect();
      return r.left >= box.left - 1 && r.right <= box.right + 1;
    });
  };
  const rowsOf = (sel) => {
    const tops = [...q(sel).children].map((c) => Math.round(c.getBoundingClientRect().top));
    return new Set(tops).size;
  };
  const tag = q('.crew-strip .patch-tag');
  const owner = tag && tag.closest('.crew-strip__item');
  return {
    pageOver: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    meritScrolls: q('.merit-row').scrollWidth > q('.merit-row').clientWidth + 1,
    crewScrolls: q('.crew-strip').scrollWidth > q('.crew-strip').clientWidth + 1,
    meritAllIn: inside('.merit-row'),
    crewAllIn: inside('.crew-strip'),
    meritRows: rowsOf('.merit-row'),
    crewRows: rowsOf('.crew-strip'),
    badgeW: Math.round(q('.merit-row .merit-badge').getBoundingClientRect().width),
    tagW: tag ? Math.round(tag.getBoundingClientRect().width) : 0,
    cellW: owner ? Math.round(owner.getBoundingClientRect().width) : 0,
  };
});

for (const w of [320, 360, 390, 430]) {
  await page.setViewportSize({ width: w, height: 844 });
  await page.goto(B, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  const r = await look();
  ok(!r.meritScrolls, `${w}px: badges do not scroll sideways`);
  ok(!r.crewScrolls, `${w}px: crew does not scroll sideways`);
  ok(r.meritAllIn, `${w}px: every badge is inside the strip`);
  ok(r.crewAllIn, `${w}px: every person is inside the strip`);
  ok(r.meritRows === 2, `${w}px: eight badges in two rows, not three (${r.meritRows})`);
  ok(r.pageOver === 0, `${w}px: the page itself does not run off sideways`);
  ok(r.tagW <= r.cellW + 1,
     `${w}px: a long title is clipped to its own column (${r.tagW} in ${r.cellW})`);
  if (w === 320) ok(r.badgeW >= 56, `320px: the patch keeps a usable size (${r.badgeW}px)`);
  if (w === 390) ok(r.badgeW === 64, `390px: the patch is full size (${r.badgeW}px)`);
}

/* 200% text is where a grid usually gives up */
await page.setViewportSize({ width: 320, height: 844 });
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
await page.addStyleTag({ content: 'html{font-size:200%!important}' });
await page.waitForTimeout(700);
const big = await look();
ok(big.pageOver === 0, 'at 320px with 200% text the page still fits');
ok(big.meritAllIn && big.crewAllIn, 'and nothing has spilled out of either strip');

/* the badges still work as buttons */
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1400);
const btn = page.locator('.merit-item--btn').nth(5);
await btn.click();
await page.waitForTimeout(300);
ok(await page.locator('.merit-detail:not([hidden])').count() === 1,
   'tapping a badge in the grid still opens its description');
await page.locator('body').click({ position: { x: 2, y: 2 } });
let reached = false;
for (let i = 0; i < 60 && !reached; i++) {
  await page.keyboard.press('Tab');
  reached = await page.evaluate(() =>
    !!document.activeElement && document.activeElement.classList.contains('merit-item--btn'));
}
ok(reached, 'and is still reachable on Tab');
const ring = await page.evaluate(() => {
  const cs = getComputedStyle(document.activeElement);
  return { w: parseFloat(cs.outlineWidth) || 0, off: cs.outlineOffset };
});
ok(ring.w >= 2, `with a focus ring, now drawn outside the button (${ring.w}px, offset ${ring.off})`);

await page.screenshot({ path: new URL('STACK-home.png', import.meta.url).pathname, fullPage: true });
await page.locator('.crew-strip').screenshot({ path: new URL('STACK-crew.png', import.meta.url).pathname });
await page.locator('.merit-board').screenshot({ path: new URL('STACK-badges.png', import.meta.url).pathname });

ok(errs.length === 0, `no console or page errors${errs.length ? ': ' + errs.slice(0, 3) : ''}`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
