import { chromium, devices } from 'playwright';
const B = 'http://127.0.0.1:8787';
const browser = await chromium.launch();

const UAS = {
  iphone:  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  ipchrome:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/122.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0 Safari/537.36',
};

for (const [name, ua] of Object.entries(UAS)) {
  const ctx = await browser.newContext({
    viewport: name === 'desktop' ? { width: 900, height: 800 } : { width: 390, height: 844 },
    deviceScaleFactor: 2, userAgent: ua,
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  page.on('response', r => { if (r.status() >= 400) errs.push(`${r.status()} ${new URL(r.url()).pathname}`); });

  await page.goto(B, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  if (await page.$('#set-group')) {
    await page.fill('#set-group','marigold2027'); await page.fill('#set-admin','campoffice77');
    await page.click('button[type=submit]');
  } else if (await page.$('#gate-pass')) {
    await page.fill('#gate-pass','marigold2027'); await page.click('button[type=submit]');
    await page.waitForTimeout(2000); await page.click('button:has-text("Candace")');
  }
  await page.waitForSelector('.nav', { timeout: 30000 });
  await page.waitForTimeout(2500);

  const nudge = await page.$('.nudge');
  await page.goto(B + '/install', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2200);
  const h2s = await page.$$eval('h2', n => n.map(x => x.textContent.trim()));
  const steps = await page.$$eval('.install-step__title', n => n.map(x => x.textContent.trim()));
  await page.screenshot({ path: `/home/claude/qa/I-${name}.png`, fullPage: true });
  console.log(`\n${name}:`);
  console.log(`  home nudge shown: ${!!nudge}`);
  console.log(`  sections: ${h2s.join(' | ')}`);
  if (steps.length) console.log(`  steps: ${steps.join(' / ')}`);
  console.log(`  errors: ${errs.length ? [...new Set(errs)].join(', ') : 'none'}`);
  await ctx.close();
}
await browser.close();
