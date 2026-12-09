import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';

const AUDIT = `(() => {
  const issues = [];
  const label = (el) => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') +
    (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '');

  // form controls need an accessible name
  for (const el of document.querySelectorAll('input, select, textarea')) {
    if (el.type === 'hidden') continue;
    const byFor = el.id && document.querySelector('label[for="' + CSS.escape(el.id) + '"]');
    const wrapped = el.closest('label');
    const aria = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby');
    if (!byFor && !wrapped && !aria) issues.push('unlabelled control: ' + label(el));
  }
  // buttons and links need a name
  for (const el of document.querySelectorAll('button, a')) {
    const txt = (el.innerText || el.textContent || '').trim();
    if (!txt && !el.getAttribute('aria-label') && !el.getAttribute('title')) {
      issues.push('nameless ' + el.tagName.toLowerCase() + ': ' + label(el));
    }
  }
  // tap targets
  for (const el of document.querySelectorAll('button, a.btn, a.nav__link, input[type=checkbox], .seg__btn')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.height < 36 || r.width < 36) {
      issues.push('small tap target ' + Math.round(r.width) + 'x' + Math.round(r.height) + ': ' + label(el));
    }
  }
  // heading order
  const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')]
    .filter((h) => h.getBoundingClientRect().height > 0);
  let prev = 0;
  for (const h of hs) {
    const lvl = Number(h.tagName[1]);
    if (prev && lvl > prev + 1) issues.push('heading jump h' + prev + ' -> h' + lvl + ': "' + h.textContent.trim().slice(0, 36) + '"');
    prev = lvl;
  }
  const h1s = hs.filter((h) => h.tagName === 'H1').length;
  if (h1s > 1) issues.push(h1s + ' h1 elements');
  // images
  for (const img of document.querySelectorAll('img')) {
    if (!img.hasAttribute('alt')) issues.push('img with no alt attribute');
  }
  // landmarks
  if (!document.querySelector('main')) issues.push('no main landmark');
  // decorative svg must be hidden from the tree
  for (const svg of document.querySelectorAll('svg')) {
    const hasTitle = svg.querySelector('title');
    const hidden = svg.getAttribute('aria-hidden') === 'true';
    const labelled = svg.getAttribute('aria-labelledby') || svg.getAttribute('aria-label');
    if (!hidden && !labelled && !hasTitle) issues.push('svg neither hidden nor labelled');
  }
  return issues;
})()`;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(800);
if (await page.$('#gate-pass')) {
  await page.fill('#gate-pass', 'marigold2027');
  await page.click('button[type=submit]'); await page.waitForTimeout(1200);
  await page.click('button:has-text("Candace")'); await page.waitForSelector('.nav', { timeout: 10000 });
}
await page.goto(`${B}/admin`, { waitUntil: 'domcontentloaded' });
if (await page.$('#admin-code')) {
  await page.fill('#admin-code', 'campoffice77');
  await page.click('button[type=submit]:has-text("Unlock")'); await page.waitForTimeout(1800);
}

const PAGES = [['home','/'],['schedule','/schedule'],['itinerary','/schedule/mine'],['event','/event/14'],
  ['crew','/crew'],['board','/crew?tab=board'],['polls','/crew?tab=polls'],
  ['trips','/trip?tab=fieldtrips'],['packing','/trip?tab=packing'],['flights','/trip?tab=flights'],
  ['info','/trip?tab=info'],['more','/more'],['profile','/profile'],['about','/about'],['install','/install'],
  ['admin-ov','/admin?tab=overview'],['admin-sch','/admin?tab=schedule'],['admin-money','/admin?tab=money'],
  ['admin-roster','/admin?tab=roster'],['admin-notices','/admin?tab=notices'],
  ['admin-content','/admin?tab=content'],['admin-trip','/admin?tab=trip'],['admin-data','/admin?tab=data']];

const all = new Map();
for (const [name, path] of PAGES) {
  await page.goto(B + path, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1000);
  for (const issue of await page.evaluate(AUDIT)) {
    if (!all.has(issue)) all.set(issue, []);
    all.get(issue).push(name);
  }
}
console.log('--- structure ---');
if (!all.size) console.log('  no issues');
for (const [issue, pages] of all) console.log(`  ${issue}   [${[...new Set(pages)].join(', ')}]`);

// keyboard pass
console.log('\n--- keyboard ---');
await page.goto(`${B}/trip?tab=fieldtrips`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1000);
let reached = 0, invisibleFocus = 0;
for (let i = 0; i < 45; i++) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const ring = cs.outlineWidth !== '0px' && cs.outlineStyle !== 'none';
    return { tag: el.tagName, ring, visible: r.width > 0 && r.height > 0 };
  });
  if (!info) continue;
  reached++;
  if (info.visible && !info.ring) invisibleFocus++;
}
console.log(`  reached ${reached} focusable elements in 45 tabs`);
console.log(`  focused elements with no visible focus ring: ${invisibleFocus}`);

const skip = await page.evaluate(() => {
  const a = document.querySelector('.skip-link');
  return a ? a.getAttribute('href') : null;
});
console.log(`  skip link: ${skip || 'MISSING'}`);

// reduced motion + zoom reflow
await page.emulateMedia({ reducedMotion: 'reduce' });
await page.goto(B + '/', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(600);
console.log('\n--- reflow at 320px and 200% text ---');
for (const [name, path] of [['home','/'],['schedule','/schedule'],['trips','/trip?tab=fieldtrips'],['admin-money','/admin?tab=money']]) {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(B + path, { waitUntil: 'domcontentloaded' });
  await page.addStyleTag({ content: 'html{font-size:200%}' });
  await page.waitForTimeout(900);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(`  ${name}: horizontal overflow ${over}px ${over > 1 ? 'FAIL' : 'ok'}`);
}
await browser.close();
