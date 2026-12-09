import { chromium } from 'playwright';

const B = process.env.TARGET || 'http://127.0.0.1:8787';
const errors = [];
const shots = [];

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
});
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('requestfailed', (r) => {
  const f = r.failure();
  if (f && !/net::ERR_ABORTED/.test(f.errorText)) errors.push(`reqfail: ${r.url()} ${f.errorText}`);
});

const shot = async (name) => {
  const path = `/home/claude/qa/${name}.png`;
  await page.screenshot({ path, fullPage: true });
  shots.push(name);
};
const step = async (label, fn) => {
  try { await fn(); console.log(`  ok   ${label}`); }
  catch (e) { console.log(`  FAIL ${label}: ${e.message.split('\n')[0]}`); errors.push(`${label}: ${e.message.split('\n')[0]}`); }
};

console.log('--- walk ---');

await step('load root', async () => {
  await page.goto(B, { waitUntil: 'domcontentloaded' });
});
await shot('01-gate');

await step('get past the door', async () => {
  // A fresh database shows first-run setup; an existing one shows the gate.
  if (await page.$('#set-group')) {
    await page.fill('#set-group', 'marigold2027');
    await page.fill('#set-admin', 'campoffice77');
    await page.click('button[type=submit]');
    await page.waitForSelector('.nav', { timeout: 30000 });
    console.log('       (first-run setup path)');
  } else {
    await page.fill('#gate-pass', 'marigold2027');
    await page.click('button[type=submit]');
    await page.waitForSelector('text=Who are you?', { timeout: 25000 });
    await page.click('button:has-text("Candace")');
    await page.waitForSelector('.nav', { timeout: 30000 });
    console.log('       (returning gate path)');
  }
  await page.waitForTimeout(1800);
});

await shot('03-home-countdown');

await step('countdown is running', async () => {
  const nums = await page.$$eval('.stat-num', (n) => n.map((x) => x.textContent));
  if (!nums.length) throw new Error('no countdown figures');
  console.log(`       countdown: ${nums.slice(0,3).join(' / ')}`);
});

await step('nav to Schedule', async () => {
  await page.click('.nav__link:has-text("Schedule")');
  await page.waitForSelector('h1:has-text("Trail Map")', { timeout: 25000 });
  await page.waitForTimeout(1200);
});
await shot('04-schedule');

await step('day tabs switch', async () => {
  const tabs = await page.$$('[role=tab]');
  if (tabs.length < 5) throw new Error(`expected 5 day tabs, got ${tabs.length}`);
  await tabs[2].click();
  await page.waitForTimeout(1000);
});
await shot('05-schedule-day3');

await step('open an event', async () => {
  await page.click('a[href^="/event/"]');
  await page.waitForSelector('text=Who else is going', { timeout: 25000 });
  await page.waitForTimeout(800);
});
await shot('06-event-detail');

await step('RSVP going', async () => {
  const state0 = await page.$eval('.seg__btn:has-text("Going")', (b) => b.getAttribute('aria-pressed'));
  if (state0 === 'true') { await page.click('.seg__btn:has-text("Going")'); await page.waitForTimeout(2400); }
  await page.click('.seg__btn:has-text("Going")');
  await page.waitForTimeout(2400);
  const pressed = await page.$eval('.seg__btn:has-text("Going")', (b) => b.getAttribute('aria-pressed'));
  if (pressed !== 'true') throw new Error(`aria-pressed is ${pressed} after setting it`);
});
await shot('07-rsvp-set');

await step('my picks with conflicts', async () => {
  await page.goto(`${B}/schedule/mine`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1:has-text("My Must-See List")', { timeout: 25000 });
  await page.waitForTimeout(1000);
  const overlaps = await page.$$('text=Overlap');
  console.log(`       overlap flags rendered: ${overlaps.length}`);
});
await shot('08-itinerary-conflicts');

await step('nav to Crew', async () => {
  await page.click('.nav__link:has-text("Crew")');
  await page.waitForSelector('h1:has-text("The Crew")', { timeout: 25000 });
  await page.waitForTimeout(1400);
});
await shot('09-crew');

await step('status board tab + post a status', async () => {
  await page.click('[role=tab]:has-text("Status")');
  await page.waitForSelector('text=Post where you are', { timeout: 25000 });
  await page.fill('#status-note', 'Testing from the pool');
  await page.click('.seg__btn:has-text("At the pool")');
  await page.waitForTimeout(2800);
});
await shot('10-status-board');

await step('polls tab + vote', async () => {
  await page.click('[role=tab]:has-text("Polls")');
  await page.waitForTimeout(1800);
  const opt = await page.$('.seg__btn[aria-pressed]');
  if (opt) { await opt.click(); await page.waitForTimeout(2400); }
});
await shot('11-polls');

await step('nav to Trip, field trips', async () => {
  await page.click('.nav__link:has-text("Trip")');
  await page.waitForSelector('h1:has-text("Base Camp")', { timeout: 25000 });
  await page.waitForTimeout(1800);
});
await shot('12-fieldtrips');

await step('venmo deep link is built correctly', async () => {
  const href = await page.getAttribute('a[href^="https://venmo.com"]', 'href').catch(() => null);
  if (!href) throw new Error('no venmo link found');
  console.log(`       ${href}`);
  if (!href.includes('immabaltimomma')) throw new Error('wrong handle');
  if (!/amount=\d/.test(href)) throw new Error('no amount prefilled');
  if (!/note=Candace/.test(href)) throw new Error('no name in note');
});

await step('packing tab', async () => {
  await page.click('[role=tab]:has-text("Packing")');
  await page.waitForSelector('text=Group kit', { timeout: 25000 });
  await page.waitForTimeout(1200);
});
await shot('13-packing');

await step('tick a packing item', async () => {
  const box = await page.$('input[type=checkbox][id^="p-"]');
  await box.check();
  await page.waitForTimeout(2000);
});

await step('flights tab + ride matches', async () => {
  await page.click('[role=tab]:has-text("Flights")');
  await page.waitForSelector('text=Getting there', { timeout: 25000 });
  await page.waitForTimeout(1400);
  const txt = await page.textContent('body');
  if (!/min apart/.test(txt)) throw new Error('no ride matches rendered');
});
await shot('14-flights');

await step('info tab', async () => {
  await page.click('[role=tab]:has-text("Info")');
  await page.waitForSelector('text=Emergency contacts', { timeout: 25000 });
  await page.waitForTimeout(1400);
});
await shot('15-trip-info');

await step('More + profile', async () => {
  await page.click('.nav__link:has-text("More")');
  await page.waitForSelector('h1:has-text("The Camp Office")', { timeout: 25000 });
  await page.waitForTimeout(800);
});
await shot('16-more');

await step('profile editor saves', async () => {
  await page.goto(`${B}/profile`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('h1:has-text("Your Camper Card")', { timeout: 25000 });
  await page.fill('#pr-pronouns', 'she/her');
  await page.fill('#pr-room', '2101');
  await page.click('button[type=submit]:has-text("Save your card")');
  await page.waitForSelector('.form-note', { timeout: 25000 });
});
await shot('17-profile');

await step('about page', async () => {
  await page.goto(`${B}/about`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
});
await shot('18-about');

await step('admin unlock', async () => {
  await page.goto(`${B}/admin`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#admin-code', { timeout: 25000 });
  await page.fill('#admin-code', 'campoffice77');
  await page.click('button[type=submit]:has-text("Unlock")');
  await page.waitForSelector('h1:has-text("The Camp Office")', { timeout: 30000 });
  await page.waitForTimeout(1800);
});
await shot('19-admin-overview');

await step('admin schedule tab + bulk entry box', async () => {
  await page.click('[role=tab]:has-text("Schedule")');
  await page.waitForSelector('#bulk-text', { timeout: 25000 });
  await page.waitForTimeout(1400);
});
await shot('20-admin-schedule');

await step('admin money tab', async () => {
  await page.click('[role=tab]:has-text("Money")');
  await page.waitForSelector('text=Outstanding', { timeout: 25000 });
  await page.waitForTimeout(1400);
});
await shot('21-admin-money');

await step('mark a payment paid from the UI', async () => {
  const btn = await page.$('.seg__btn:has-text("Paid")');
  if (!btn) throw new Error('no Paid button');
  await btn.click();
  await page.waitForTimeout(3200);
});
await shot('22-admin-money-marked');

await step('admin data tab', async () => {
  await page.goto(`${B}/admin?tab=data`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=Clear sample data', { timeout: 25000 });
  await page.waitForTimeout(1400);
});
await shot('23-admin-data');

await step('admin trip record tab', async () => {
  await page.goto(`${B}/admin?tab=trip`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#tr-venmo_handle', { timeout: 25000 });
  await page.waitForTimeout(1400);
});
await shot('24-admin-trip');

await step('404 route', async () => {
  await page.goto(`${B}/nonsense`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('text=Nothing here', { timeout: 25000 });
});

await step('narrow viewport 320px, no horizontal scroll', async () => {
  await page.setViewportSize({ width: 320, height: 720 });
  for (const path of ['/', '/schedule', '/crew', '/trip', '/more', '/admin']) {
    await page.goto(B + path, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1400);
    const over = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (over > 1) throw new Error(`${path} overflows by ${over}px`);
  }
});
await shot('25-narrow-320');

console.log('');
console.log(`screenshots: ${shots.length}`);
console.log(errors.length ? `\n--- PROBLEMS (${errors.length}) ---` : '\n--- no console or network errors ---');
for (const e of [...new Set(errors)]) console.log('  ' + e);

await browser.close();
