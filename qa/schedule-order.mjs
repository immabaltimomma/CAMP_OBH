/* The sets list must read in time order, across stages, with anything
   starting after midnight at the end of its night rather than the start. */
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
await page.waitForSelector('#gate-pass', { timeout: 20000 });
await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForSelector('button:has-text("Candace")', { timeout: 25000 });
await page.click('button:has-text("Candace")');
await page.waitForSelector('.nav', { timeout: 25000 });

// Unlock the office, then seed two stages and four interleaved sets.
await page.goto(`${B}/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(900);
const code = page.locator('#admin-code');
if (await code.count()) {
  await code.fill('officeonly');
  await page.getByRole('button', { name: /unlock|enter/i }).first().click();
  await page.waitForTimeout(1800);
}
const seed = [
  '2027-01-15\t19:30\t20:30\tset\tBeach Stage\tOpener',
  '2027-01-15\t21:00\t23:00\tset\tMain Stage\tHeadliner',
  '2027-01-15\t22:30\t23:45\tset\tBeach Stage\tMiddle Slot',
  '2027-01-15\t00:30\t02:00\tset\tMain Stage\tLate Night',
  '2027-01-15\t14:00\t15:00\tartist_activity\t\tYoga With The Band',
].join('\n');
for (const name of ['Main Stage', 'Beach Stage']) {
  await page.goto(`${B}/admin?tab=schedule`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.fill('#stage-name', name);
  await page.getByRole('button', { name: 'Add stage' }).click();
  await page.waitForTimeout(1300);
}
await page.goto(`${B}/admin?tab=schedule`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1300);
await page.fill('#bulk-text', seed);
await page.getByRole('button', { name: 'Add these listings' }).click();
await page.waitForTimeout(2000);
ok((await page.locator('.form-note, .form-error').first().textContent()).includes('5 listings added'),
   'seeded five listings');

// Read the rendered order on the schedule for that day.
await page.goto(`${B}/schedule`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
const showDay = async () => {
  await page.click('#tab-2027-01-15');
  await page.waitForTimeout(900);
};
await showDay();

const readDay = async () => page.locator('main section').first().evaluate((n) => ({
  heading: (n.querySelector('h2') || {}).textContent.trim(),
  titles: [...n.querySelectorAll('h3')].map((h) => h.textContent.trim()),
  badges: [...n.querySelectorAll('.badge')].map((b) => b.textContent.trim()),
}));
let day = await readDay();
console.log('   running order:', day.titles.join(' -> '));

ok(await page.locator('main section').count() === 1,
   `the day is one section, not one per type (${await page.locator('main section').count()})`);
ok(/15/.test(day.heading), `the section is headed with the day (${day.heading})`);
ok(day.titles.length === 5, `all five listings in one list (${day.titles.length})`);
ok(day.titles.join('|') === 'Yoga With The Band|Opener|Headliner|Middle Slot|Late Night',
   `the whole day reads in time order, types mixed (${day.titles.join(' -> ')})`);
ok(day.titles.indexOf('Late Night') === 4,
   'a set starting after midnight sorts to the end of the night, not the start');
ok(day.titles[0] === 'Yoga With The Band',
   'a 2pm activity comes before the evening sets rather than in its own section');
ok(day.badges.includes('Set') && day.badges.includes('Artist-hosted activity'),
   `each row carries its type as a badge (${[...new Set(day.badges)].join(', ')})`);

// No stage headings any more; the stage rides on the row.
const stageHeadings = await page.locator('main h3').evaluateAll(
  (ns) => ns.map((n) => n.textContent.trim()).filter((t) => /^(Main|Beach) Stage$/.test(t)));
ok(stageHeadings.length === 0,
   `sets are no longer grouped under stage headings (${stageHeadings.join(', ') || 'none'})`);
ok(day.badges.includes('Main Stage') && day.badges.includes('Beach Stage'),
   'each row still carries its stage as a badge');

// A set with no stage says so on the row rather than in its own bucket.
await page.goto(`${B}/admin?tab=schedule`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1300);
await page.fill('#bulk-text', '2027-01-15\t20:00\t20:45\tset\t\tMystery Guest');
await page.getByRole('button', { name: 'Add these listings' }).click();
await page.waitForTimeout(1900);
await page.goto(`${B}/schedule`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
await showDay();
day = await readDay();
ok(day.titles.join('|') === 'Yoga With The Band|Opener|Mystery Guest|Headliner|Middle Slot|Late Night',
   `an unstaged set sorts by its time like any other (${day.titles.join(' -> ')})`);
ok(await page.getByText('stage to be confirmed').count() === 1,
   'the unstaged set says so under its title');

// The itinerary had the same raw-string sort, so check it too.
for (const t of ['Late Night', 'Opener']) {
  await page.goto(`${B}/schedule`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
  await showDay();
  await page.locator('.card', { has: page.getByRole('heading', { name: t }) }).first().click();
  await page.waitForTimeout(1300);
  await page.getByRole('button', { name: /^Going/ }).first().click();
  await page.waitForTimeout(1200);
}
await page.goto(`${B}/schedule/mine`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1600);
const mine = await page.locator('main h3').evaluateAll((ns) => ns.map((n) => n.textContent.trim()));
ok(mine.indexOf('Opener') < mine.indexOf('Late Night'),
   `the itinerary is chronological too (${mine.join(' -> ')})`);

// Three badges on a row plus a long type label is the tightest case.
await page.setViewportSize({ width: 320, height: 760 });
await page.addStyleTag({ content: 'html{font-size:200%!important}' });
await page.waitForTimeout(700);
ok((await page.evaluate(() => Math.max(0,
   document.documentElement.scrollWidth - window.innerWidth))) === 0,
   'the timeline reflows at 320px with 200% text');
await page.screenshot({ path: new URL('SCHED-timeline-320.png', import.meta.url).pathname,
                        fullPage: true });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(400);
await page.screenshot({ path: new URL('SCHED-timeline.png', import.meta.url).pathname,
                        fullPage: true });

ok(errs.length === 0, `no console or page errors${errs.length ? ': ' + errs.slice(0, 2) : ''}`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
