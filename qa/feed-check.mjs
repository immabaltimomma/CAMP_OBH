import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto(B, { waitUntil: 'domcontentloaded' });
await p.waitForSelector('#gate-pass'); await p.fill('#gate-pass','campobh2027');
await p.click('button[type=submit]');
await p.waitForSelector('button:has-text("Candace")'); await p.click('button:has-text("Candace")');
await p.waitForSelector('.nav');
await p.goto(`${B}/crew`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1200);
const tab = p.getByRole('button', { name: /feed/i }).first();
if (await tab.count()) { await tab.click(); await p.waitForTimeout(1200); }
const txt = await p.locator('body').innerText();
console.log('FEED mentions a badge award :', /earned the .* badge/i.test(txt));
console.log('FEED draws a patch          :', await p.locator('.list .merit-badge').count() > 0);
const line = (txt.split('\n').find((l) => /earned the/i.test(l)) || '(none)').trim();
console.log('the line reads              :', line);
console.log();
for (const [path, label] of [['/more','More'], ['/about','About']]) {
  await p.goto(B + path, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1000);
  const t = await p.locator('body').innerText();
  const hits = t.split('\n').filter((l) => /badge|campfire/i.test(l)).map((l) => l.trim());
  console.log(`${label}: ${hits.length ? hits.join(' | ') : '(no mention of badges)'}`);
}
await b.close();
