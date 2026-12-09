import { chromium } from 'playwright';
const B = 'https://camp-obh.candace-n-doane.workers.dev';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
// simulate a half-dead connection: let the shell through, block the modules
await page.route('**/js/app.js', r => r.abort());
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(3000);
const txt = (await page.textContent('#main')).replace(/\s+/g, ' ').trim();
console.log('with the app script blocked, the user sees:');
console.log('  "' + txt.slice(0, 120) + '"');
console.log('  reload button present:', !!(await page.$('#camp-reload')));
await browser.close();
