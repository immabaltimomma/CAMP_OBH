import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const errs = [];
p.on('pageerror', e => errs.push(String(e)));
p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(B, { waitUntil: 'domcontentloaded' });
await p.waitForSelector('#gate-pass'); await p.fill('#gate-pass','campobh2027');
await p.click('button[type=submit]');
await p.waitForSelector('button:has-text("Candace")'); await p.click('button:has-text("Candace")');
await p.waitForSelector('.nav');

/* The reference seed has no excursions, so make one that looks like the real
   record: a trip the festival books, with a price still sitting on it. */
await p.evaluate(async () => {
  await fetch('/api/admin-unlock', { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ code: 'officeonly' }) });
  const r = await fetch('/api/admin/events', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title: 'Cenotes and Coba', kind: 'field_trip', day: '2027-01-16',
      start_time: '07:45', end_time: '15:00', location_text: 'Off site',
      description: 'Book through the OBH excursion portal, then mark here you are going.',
      price_cents: 12500, capacity: null, signup_deadline: '2027-01-12',
      meeting_point: 'Hard Rock Convention Center Lobby',
    }),
  });
  const { id } = await r.json();
  if (id) await fetch(`/api/fieldtrips/${id}/signup`, { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify({ join: true }) });
});

await p.goto(`${B}/trip?tab=fieldtrips`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1800);
let t = await p.locator('body').innerText();
ok(!/venmo/i.test(t), 'Field Trips names no Venmo');
ok(!/\bpay\b/i.test(t.replace(/paym/gi,'')), 'no Pay button');
ok(!/your balance/i.test(t), 'no balance card');
ok(!/not paid yet|paid and unpaid/i.test(t), 'no paid and unpaid list');
ok(!/\$\d/.test(t), `no money anywhere on the panel`);
ok(/one big holiday site/i.test(t), 'it says where booking actually happens');
ok(/who is going/i.test(t), 'the signed-up list survived');
ok(await p.locator('.merit-badge').count() === 0,
   'no merit badge art on a trip card, so a patch always means somebody earned it');
ok(await p.locator('.patch-card').count() === 0, 'and the wrapper it sat in is gone too');
ok(/cenotes and coba/i.test(t), 'the trip itself is still there');
ok(await p.locator('a[href*="venmo.com"]').count() === 0, 'no link to venmo.com');
await p.screenshot({ path: new URL('FT-panel.png', import.meta.url).pathname, fullPage: true });

const id = await p.evaluate(async () => {
  const d = await (await fetch('/api/fieldtrips')).json();
  return d.trips.length ? d.trips[0].id : null;
});
if (id) {
  await p.goto(`${B}/event/${id}`, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1500);
  t = await p.locator('body').innerText();
  ok(!/venmo/i.test(t), 'the Details page names no Venmo');
  ok(!/your payment/i.test(t), 'no "Your payment" block');
  ok(!/^price/im.test(t), 'no Price row');
  ok(!/\$\d/.test(t), 'no money on the Details page');
  ok(await p.locator('a[href*="venmo.com"]').count() === 0, 'no link to venmo.com there either');
  ok(/one big holiday site/i.test(t), 'and it points at the OBH site');
  ok(/sign me up|withdraw/i.test(t), 'signing up still works');
  await p.screenshot({ path: new URL('FT-details.png', import.meta.url).pathname, fullPage: true });
} else { ok(false, 'no field trip in the fixture to open'); }
/* ----------------------------------------------- the Camp Office money tab */
await p.goto(`${B}/admin?tab=overview`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1500);
const code2 = p.locator('#admin-code');
if (await code2.count()) {
  await code2.fill('officeonly');
  await p.getByRole('button', { name: /unlock|enter/i }).first().click();
  await p.waitForTimeout(1800);
}
const tabs = await p.locator('.seg__btn, [role=tab]').allInnerTexts();
ok(!tabs.some((x) => /money/i.test(x)), `no Money tab in the Camp Office (${tabs.length} tabs)`);
const ov = await p.locator('body').innerText();
ok(!/owed to you|mark payments/i.test(ov), 'and no "Owed to you" card on the dashboard');
ok(!/\$\d/.test(ov), 'no money figure anywhere on the overview');

/* an old bookmark must not land on a blank panel */
await p.goto(`${B}/admin?tab=money`, { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1500);
const after = await p.locator('body').innerText();
ok(/overview|crew joined|listings/i.test(after),
   'an old ?tab=money link falls back to the overview rather than showing nothing');

ok(errs.length === 0, `no console or page errors${errs.length ? ': ' + errs.slice(0,3) : ''}`);
await b.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
