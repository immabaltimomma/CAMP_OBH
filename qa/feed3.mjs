import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 } });
await p.goto(B, { waitUntil: 'domcontentloaded' });
await p.waitForSelector('#gate-pass'); await p.fill('#gate-pass','campobh2027');
await p.click('button[type=submit]');
await p.waitForSelector('button:has-text("Candace")'); await p.click('button:has-text("Candace")');
await p.waitForSelector('.nav');
await p.goto(`${B}/crew?tab=feed`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1300);

await p.waitForTimeout(1500);
const txt = await p.locator('body').innerText();
console.log('feed shows the award sentence:', /earned the .* badge/i.test(txt));
console.log('feed draws the patch         :', await p.locator('.merit-badge').count() > 0);
console.log('line:', (txt.split('\n').find(l => /earned the/i.test(l)) || '(none)').trim());
await p.locator('.card').first().screenshot({ path: 'BADGE-feed.png' }).catch(()=>{});
await b.close();
