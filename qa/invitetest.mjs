import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
  permissions: ['clipboard-read','clipboard-write'] });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.goto(B, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2200);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass','marigold2027'); await page.click('button[type=submit]');
  await page.waitForTimeout(2000); await page.click('button:has-text("Candace")');
}
await page.waitForSelector('.nav', { timeout: 30000 });
await page.goto(B + '/admin', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2200);
if (await page.$('#admin-code')) {
  await page.fill('#admin-code','campoffice77');
  await page.click('button[type=submit]:has-text("Unlock")'); await page.waitForTimeout(3000);
}
await page.goto(B + '/admin?tab=data', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(2500);

console.log('before typing the passcode:');
console.log(JSON.stringify((await page.inputValue('#inv-text')).slice(0, 140)));
await page.fill('#inv-pass', 'marigold2027');
await page.waitForTimeout(600);
const msg = await page.inputValue('#inv-text');
console.log('\nafter typing it:\n');
console.log(msg.split('\n').map(l => '  ' + l).join('\n'));
console.log('\npasscode present in message:', msg.includes('marigold2027'));
await page.click('button:has-text("Copy message")');
await page.waitForTimeout(900);
const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => 'unreadable'));
console.log('clipboard matches:', clip === msg);
console.log('note shown:', await page.$eval('.form-note:not([hidden])', e => e.textContent).catch(() => 'none'));
await page.screenshot({ path: '/home/claude/qa/I-invite.png', fullPage: true });
console.log('errors:', errs.length ? errs.join(', ') : 'none');
await browser.close();
