/* The listing editor: pre-fills from the real row, saves every field,
   switches the field-trip block on and off, and leaves the rest alone. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const openSchedule = async () => {
  await page.goto(`${B}/admin?tab=schedule`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1400);
};

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#gate-pass', { timeout: 20000 });
await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForSelector('button:has-text("Candace")', { timeout: 25000 });
await page.click('button:has-text("Candace")');
await page.waitForSelector('.nav', { timeout: 25000 });

await page.goto(`${B}/admin`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(900);
const code = page.locator('#admin-code');
if (await code.count()) {
  await code.fill('officeonly');
  await page.getByRole('button', { name: /unlock|enter/i }).first().click();
  await page.waitForTimeout(1800);
}
await openSchedule();
await page.fill('#stage-name', 'Main Stage');
await page.getByRole('button', { name: 'Add stage' }).click();
await page.waitForTimeout(1400);
await openSchedule();

// The add form now shares its code with the editor, so this also proves the
// refactor did not break adding.
await page.getByText('Add one listing').click();
await page.waitForTimeout(350);
await page.fill('#ev-title', 'Soundcheck Surprise');
await page.selectOption('#ev-kind', 'set');
await page.fill('#ev-start', '20:00');
await page.fill('#ev-end', '21:00');
await page.fill('#ev-loc', 'Courtyard');
await page.getByRole('button', { name: 'Add listing' }).click();
await page.waitForTimeout(1800);
ok(await page.getByRole('heading', { name: 'Soundcheck Surprise' }).count() > 0,
   'add form still works after sharing its code with the editor');

const cardFor = (title) => page.locator('.card', {
  has: page.getByRole('heading', { name: title }),
}).first();
let card = cardFor('Soundcheck Surprise');
ok(await card.getByRole('button', { name: 'Edit' }).count() === 1, 'each listing has an Edit button');
ok(await card.getByText('No stage set').count() === 1, 'a set with no stage is flagged');

// Open the editor; it must be pre-filled from the row.
await card.getByRole('button', { name: 'Edit' }).click();
await page.waitForTimeout(500);
const pre = await page.evaluate(() => {
  const f = (id) => (document.querySelector(id) || {}).value;
  const ed = [...document.querySelectorAll('[id^=ed]')].find((n) => n.id.endsWith('-title'));
  const p = ed.id.replace('-title', '');
  return { p, title: f(`#${p}-title`), start: f(`#${p}-start`), end: f(`#${p}-end`),
           loc: f(`#${p}-loc`), kind: f(`#${p}-kind`), stage: f(`#${p}-stage`) };
});
ok(pre.title === 'Soundcheck Surprise', `editor pre-fills the title (${pre.title})`);
ok(pre.start === '20:00' && pre.end === '21:00', `pre-fills the times (${pre.start}-${pre.end})`);
ok(pre.loc === 'Courtyard', `pre-fills the location (${pre.loc})`);
ok(pre.kind === 'set', `pre-fills the type (${pre.kind})`);
ok(pre.stage === '', 'pre-fills an empty stage as empty');
ok(await card.getByRole('button', { name: 'Close editor' }).count() === 1,
   'the Edit button becomes Close editor');
ok(await page.locator(`#${pre.p}-title`).evaluate((n) => n === document.activeElement),
   'focus moves into the editor');

// Cancel must change nothing.
await card.getByRole('button', { name: 'Cancel' }).click();
await page.waitForTimeout(400);
ok(await page.locator(`#${pre.p}-title`).count() === 0, 'Cancel closes the editor');
ok(await card.getByRole('button', { name: 'Edit' }).count() === 1, 'the button returns to Edit');

// Edit for real: rename, retime, assign the stage.
await card.getByRole('button', { name: 'Edit' }).click();
await page.waitForTimeout(450);
await page.fill(`#${pre.p}-title`, 'Soundcheck Surprise (moved)');
await page.fill(`#${pre.p}-start`, '22:15');
await page.selectOption(`#${pre.p}-stage`, { label: 'Main Stage' });
await page.getByRole('button', { name: 'Save changes' }).click();
await page.waitForTimeout(1800);
ok(await page.getByRole('heading', { name: 'Soundcheck Surprise (moved)' }).count() > 0,
   'the rename saved');
card = cardFor('Soundcheck Surprise (moved)');
ok(await card.getByText('Main Stage').count() > 0, 'the stage assignment saved');
ok(await card.getByText('No stage set').count() === 0, 'the no-stage warning clears once set');
ok((await card.textContent()).includes('10:15'), 'the new time saved and renders');

// Changing the type to a field trip must reveal and save the money fields.
await card.getByRole('button', { name: 'Edit' }).click();
await page.waitForTimeout(450);
const fieldset = page.locator(`#${pre.p}-price`);
ok(await fieldset.count() > 0 && !(await fieldset.isVisible()),
   'field trip fields stay hidden for a set');
await page.selectOption(`#${pre.p}-kind`, 'field_trip');
await page.waitForTimeout(300);
ok(await fieldset.isVisible(), 'choosing Field Trip reveals the price fields');
await page.fill(`#${pre.p}-price`, '95.50');
await page.fill(`#${pre.p}-cap`, '12');
await page.fill(`#${pre.p}-deadline`, '2026-12-27');
await page.fill(`#${pre.p}-meet`, 'Lobby bar');
await page.getByRole('button', { name: 'Save changes' }).click();
await page.waitForTimeout(1900);
card = cardFor('Soundcheck Surprise (moved)');
const text = await card.textContent();
ok(/\$95\.50/.test(text), `the price saved and renders (${(text.match(/\$[\d.]+/) || [])[0]})`);

// Reopen and confirm the field trip values came back from the database.
await card.getByRole('button', { name: 'Edit' }).click();
await page.waitForTimeout(500);
const back = await page.evaluate((p) => ({
  price: document.querySelector(`#${p}-price`).value,
  cap: document.querySelector(`#${p}-cap`).value,
  deadline: document.querySelector(`#${p}-deadline`).value,
  meet: document.querySelector(`#${p}-meet`).value,
  kind: document.querySelector(`#${p}-kind`).value,
}), pre.p);
ok(back.price === '95.50', `price round-trips (${back.price})`);
ok(back.cap === '12', `cap round-trips (${back.cap})`);
ok(back.deadline === '2026-12-27', `deadline round-trips (${back.deadline})`);
ok(back.meet === 'Lobby bar', `meeting point round-trips (${back.meet})`);
ok(back.kind === 'field_trip', 'the type round-trips');
ok(await page.locator(`#${pre.p}-price`).isVisible(),
   'reopening a field trip shows the money fields straight away');

// Two editors open at once must not fight over element ids.
await openSchedule();
await page.getByText('Add one listing').click();
await page.waitForTimeout(300);
await page.fill('#ev-title', 'Second Listing');
await page.getByRole('button', { name: 'Add listing' }).click();
await page.waitForTimeout(1800);
for (const t of ['Soundcheck Surprise (moved)', 'Second Listing']) {
  await cardFor(t).getByRole('button', { name: 'Edit' }).click();
  await page.waitForTimeout(400);
}
const openEditors = await page.locator('[id$=-title][id^=ed]').count();
ok(openEditors === 2, `two editors can be open at once (${openEditors})`);
const ids = await page.locator('[id$=-title][id^=ed]').evaluateAll((ns) => ns.map((n) => n.id));
ok(new Set(ids).size === 2, `their element ids are unique (${ids.join(', ')})`);
const labelled = await page.locator('[id$=-title][id^=ed]').evaluateAll(
  (ns) => ns.every((n) => !!document.querySelector(`label[for="${n.id}"]`)));
ok(labelled, 'both editors have labels pointing at their own inputs');

ok(errs.length === 0, `no console or page errors${errs.length ? ': ' + errs.slice(0, 2) : ''}`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
