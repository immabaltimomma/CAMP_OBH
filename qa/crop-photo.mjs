/* The photo cropper. The fixture is a 600x400 picture whose left half is red
   and right half is blue, so where the crop landed can be read off the
   colour of what came back rather than taken on trust. */
import { chromium } from 'playwright';
const B = 'http://127.0.0.1:8787';
let pass = 0, fail = 0;
const ok = (c, m) => { console.log((c ? 'PASS  ' : 'FAIL  ') + m); c ? pass++ : fail++; };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });

await page.goto(B, { waitUntil: 'domcontentloaded' });
await page.waitForSelector('#gate-pass'); await page.fill('#gate-pass', 'campobh2027');
await page.click('button[type=submit]');
await page.waitForSelector('button:has-text("Candace")'); await page.click('button:has-text("Candace")');
await page.waitForSelector('.nav');
await page.goto(`${B}/profile`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);

/* --------------------------------------------------------- before a file */
ok(await page.locator('.cropper').count() === 1, 'the cropper is on the page');
ok(await page.locator('.cropper[hidden]').count() === 1, 'and hidden until a picture is picked');
ok(await page.locator('button:has-text("Save photo")').isDisabled(), 'Save is disabled with nothing loaded');

await page.setInputFiles('#photo-file', '/home/claude/qa/test-photo.png');
await page.waitForTimeout(900);
ok(await page.locator('.cropper:not([hidden])').count() === 1, 'picking a file reveals the frame');
ok(!(await page.locator('button:has-text("Save photo")').isDisabled()), 'and enables Save');

/* ------------------------------------------------------------- the frame */
const frame = page.locator('.cropper__frame');
const box = await frame.boundingBox();
ok(Math.abs(box.width - box.height) < 2, `the frame is square (${Math.round(box.width)}x${Math.round(box.height)})`);
ok(await frame.getAttribute('tabindex') === '0', 'the frame can be reached by Tab');
ok(!!(await frame.getAttribute('aria-label')), 'it has an accessible name');
const desc = await frame.getAttribute('aria-describedby');
ok(!!desc && await page.locator(`#${desc}`).count() === 1, 'and points at instructions that exist');
ok(await page.locator('label[for="cropper-zoom"]').count() === 1, 'the zoom slider has a real label');
ok(await page.locator('input#cropper-zoom[type=range]').count() === 1,
   'zoom is a range input, so it works from the keyboard without any code of mine');

/* ------------------------------ a 600x400 photo starts filling the frame */
const start = await page.evaluate(() => {
  const c = document.querySelector('.cropper__frame');
  const g = c.getContext('2d');
  const px = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data).slice(0, 3);
  return { mid: px(c.width / 2, c.height / 2), left: px(4, c.height / 2), right: px(c.width - 4, c.height / 2) };
});
ok(start.left[0] > 150 && start.left[2] < 120, `the left of the frame shows the red half (${start.left})`);
ok(start.right[2] > 150 && start.right[0] < 120, `the right shows the blue half (${start.right})`);

/* ----------------------------------------------- the arrow keys move it */
/* The fixture is red then blue, so the seam between them is a landmark.
   Where it sits across the frame says exactly how far the picture moved,
   which a single sampled pixel does not: at full travel the frame still
   starts inside the red half, so a red pixel on the left proves nothing. */
const seam = () => page.evaluate(() => {
  const c = document.querySelector('.cropper__frame');
  const g = c.getContext('2d');
  const row = g.getImageData(0, Math.floor(c.height / 2), c.width, 1).data;
  for (let x = 0; x < c.width; x++) {
    if (row[x * 4 + 2] > row[x * 4]) return x / c.width;
  }
  return 1;
});
const before = await seam();
ok(Math.abs(before - 0.5) < 0.04, `the seam starts centred (${before.toFixed(2)} across)`);

await frame.focus();
await page.keyboard.press('ArrowRight');
await page.waitForTimeout(150);
const oneStep = await seam();
ok(oneStep < before - 0.01, `one arrow key moves it (${before.toFixed(2)} to ${oneStep.toFixed(2)})`);

for (let i = 0; i < 30; i++) await page.keyboard.press('ArrowRight');
await page.waitForTimeout(250);
const far = await seam();
ok(Math.abs(far - 0.25) < 0.04,
   `and it stops at the edge of the photo rather than running off it (${far.toFixed(2)})`);

await page.keyboard.press('ArrowLeft');
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(200);
ok((await seam()) > far, 'left brings it back');

await page.click('button:has-text("Centre the picture")');
await page.waitForTimeout(250);
ok(Math.abs((await seam()) - 0.5) < 0.04, 'and Centre puts it back to the middle');

/* zooming keeps the middle in the middle */
await page.locator('#cropper-zoom').fill('200');
await page.waitForTimeout(250);
ok(Math.abs((await seam()) - 0.5) < 0.06, 'zooming in holds the same centre');
await page.click('button:has-text("Centre the picture")');
await page.waitForTimeout(200);

/* -------------------------------------------------- and the crop follows */
await page.click('button:has-text("Centre the picture")');
await page.waitForTimeout(200);
await frame.focus();
for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowRight');
await page.waitForTimeout(250);
await page.click('button:has-text("Save photo")');
await page.waitForTimeout(2500);

const key = await page.evaluate(async () => (await (await fetch('/api/state')).json()).me.photo_key);
ok(!!key, `the crop uploaded (${key || 'nothing'})`);

if (key) {
  const r = await page.request.get(`${B}/img/${key}`);
  ok(r.status() === 200, `it comes back (${r.status()})`);
  const type = r.headers()['content-type'] || '';
  ok(/^image\/(webp|jpeg)$/.test(type), `as a photo format, not PNG (${type})`);
  const bytes = (await r.body()).length;
  ok(bytes < 200000, `and it is small: ${(bytes / 1024).toFixed(1)}KB`);

  const shot = await page.evaluate(async (k) => {
    const im = new Image();
    im.src = `/img/${k}`;
    await im.decode();
    const c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    c.getContext('2d').drawImage(im, 0, 0);
    const g = c.getContext('2d');
    const px = (x, y) => Array.from(g.getImageData(x, y, 1, 1).data).slice(0, 3);
    return { w: im.naturalWidth, h: im.naturalHeight, mid: px(c.width / 2, c.height / 2) };
  }, key);
  ok(shot.w === 512 && shot.h === 512, `the stored photo is a 512 square (${shot.w}x${shot.h})`);
  ok(shot.mid[2] > 140 && shot.mid[0] < 140,
     `what was uploaded is the part that was showing, the blue end (${shot.mid})`);
}

/* ------------------------------------------------------- it still fits */
for (const w of [390, 320]) {
  await page.setViewportSize({ width: w, height: 844 });
  await page.goto(`${B}/profile`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(900);
  await page.setInputFiles('#photo-file', '/home/claude/qa/test-photo.png');
  await page.waitForTimeout(700);
  ok((await page.evaluate(() => Math.max(0,
     document.documentElement.scrollWidth - window.innerWidth))) === 0,
     `the camper card fits ${w}px with the cropper open`);
}
await page.addStyleTag({ content: 'html{font-size:200%!important}' });
await page.waitForTimeout(600);
ok((await page.evaluate(() => Math.max(0,
   document.documentElement.scrollWidth - window.innerWidth))) === 0,
   'and at 320px with 200% text');
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${B}/profile`, { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(900);
await page.setInputFiles('#photo-file', '/home/claude/qa/test-photo.png');
await page.waitForTimeout(800);
await page.screenshot({ path: new URL('CROP-open.png', import.meta.url).pathname, fullPage: true });
await page.locator('.cropper').screenshot({ path: new URL('CROP-frame.png', import.meta.url).pathname });

ok(errs.length === 0, `no console or page errors${errs.length ? ': ' + errs.slice(0, 3) : ''}`);
await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
