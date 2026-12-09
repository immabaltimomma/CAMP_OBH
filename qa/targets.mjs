import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await page.goto(B, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass', 'marigold2027'); await page.click('button[type=submit]');
  await page.waitForTimeout(1200); await page.click('button:has-text("Candace")');
  await page.waitForSelector('.nav', { timeout: 10000 });
}
for (const [name, path] of [['packing','/trip?tab=packing'],['profile','/profile'],['flights','/trip?tab=flights']]) {
  await page.goto(B + path, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
  const rows = await page.evaluate(() => {
    const out = [];
    for (const box of document.querySelectorAll('input[type=checkbox]')) {
      const lab = box.id ? document.querySelector('label[for="' + CSS.escape(box.id) + '"]') : null;
      const row = box.closest('.check-row, .field--inline, li, .field');
      const b = box.getBoundingClientRect();
      const l = lab ? lab.getBoundingClientRect() : null;
      const r = row ? row.getBoundingClientRect() : null;
      out.push({
        id: box.id,
        box: Math.round(b.width) + 'x' + Math.round(b.height),
        labelClickable: !!lab,
        label: l ? Math.round(l.width) + 'x' + Math.round(l.height) : 'none',
        row: r ? Math.round(r.width) + 'x' + Math.round(r.height) : 'none',
      });
    }
    return out.slice(0, 3);
  });
  console.log(`${name}:`);
  for (const r of rows) console.log(`   ${r.id}: box ${r.box}, label ${r.label} (clickable ${r.labelClickable}), row ${r.row}`);
}
// prove clicking the label toggles the box
await page.goto(B + '/trip?tab=packing', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(1200);
const before = await page.$eval('input[type=checkbox][id^="p-"]', (b) => b.checked);
await page.click('label[for="' + (await page.$eval('input[type=checkbox][id^="p-"]', b => b.id)) + '"]');
await page.waitForTimeout(900);
const after = await page.$eval('input[type=checkbox][id^="p-"]', (b) => b.checked);
console.log(`\nclicking the label toggled the checkbox: ${before} -> ${after} ${before !== after ? 'ok' : 'FAIL'}`);
await browser.close();
