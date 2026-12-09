import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
await page.goto(B, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass', 'marigold2027'); await page.click('button[type=submit]');
  await page.waitForTimeout(1200); await page.click('button:has-text("Candace")');
  await page.waitForSelector('.nav', { timeout: 10000 });
}
await page.goto(`${B}/admin`, { waitUntil: 'domcontentloaded' });
if (await page.$('#admin-code')) {
  await page.fill('#admin-code', 'campoffice77');
  await page.click('button[type=submit]:has-text("Unlock")'); await page.waitForTimeout(1800);
}
for (const [name, path, full] of [
  ['f-home','/',false], ['f-schedule','/schedule',false], ['f-itinerary','/schedule/mine',false],
  ['f-crew','/crew',false], ['f-packing','/trip?tab=packing',false],
  ['f-admin-money','/admin?tab=money',false], ['f-profile','/profile',false]]) {
  await page.goto(B + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: `/home/claude/qa/${name}.png`, fullPage: full });
}
console.log('done');
await browser.close();
