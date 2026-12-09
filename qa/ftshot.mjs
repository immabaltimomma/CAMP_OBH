import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 900 }, deviceScaleFactor: 2 })).newPage();
await page.goto(B, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2200);
if (await page.$('#set-group')) {
  await page.fill('#set-group','marigold2027'); await page.fill('#set-admin','campoffice77');
  await page.click('button[type=submit]');
} else if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass','marigold2027'); await page.click('button[type=submit]');
  await page.waitForTimeout(2000); await page.click('button:has-text("Candace")');
}
await page.waitForSelector('.nav', { timeout: 30000 });
await page.goto(B + '/admin', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2200);
if (await page.$('#admin-code')) {
  await page.fill('#admin-code','campoffice77');
  await page.click('button[type=submit]:has-text("Unlock")'); await page.waitForTimeout(3000);
}
await page.goto(B + '/admin?tab=schedule', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2500);

// open the single-listing form and switch it to Field Trip
await page.click('summary:has-text("Add one listing")');
await page.waitForTimeout(600);
await page.selectOption('#ev-kind', 'field_trip');
await page.waitForTimeout(600);

const labels = await page.$$eval('#ev-title, #ev-kind, #ev-day, #ev-start, #ev-end, #ev-stage, #ev-loc, #ev-desc, #ev-price, #ev-cap, #ev-deadline, #ev-meet',
  els => els.map(e => {
    const l = document.querySelector('label[for="' + e.id + '"]');
    const vis = e.offsetParent !== null;
    return (l ? l.textContent.trim() : e.id) + (vis ? '' : '  (hidden)');
  }));
console.log('fields on the Add one listing form with Type = Field Trip:');
labels.forEach(l => console.log('   ' + l));
const tabs = await page.$$eval('[role=tab]', n => n.map(x => x.textContent.trim()));
console.log('\nadmin tabs:', tabs.join(' | '));
const el = await page.$('details.card');
if (el) await el.screenshot({ path: '/home/claude/qa/FT-form.png' });
await page.screenshot({ path: '/home/claude/qa/FT-page.png', fullPage: false });
await browser.close();
