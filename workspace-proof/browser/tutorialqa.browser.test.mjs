// The lesson kit's on-page checks (tutorial-qa.mjs), run in a real browser on small made-up pages: no app, no emulator.
// A change to a check is proved both ways: the fault it exists for is still listed, and the misread is not.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { QA_PAGE, qaProblems, menuSeenProblems } from './tutorial-qa.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { if (browser) await browser.close(); });

/** The words check A lists as crossed by the ring, for `html` with a ring round `ring` (its border box, page px). */
async function crossed(html, ring) {
  const page = await browser.newPage({ viewport: { width: 412, height: 890 } });
  await page.setContent(`<body style="margin:0;font:16px/20px Arial">${html}</body>`);
  await page.evaluate(QA_PAGE);
  await page.evaluate((r) => { const d = document.createElement('div'); d.id = '__spot';
    d.style.cssText = `position:fixed;box-sizing:border-box;pointer-events:none;border:3px solid gold;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`; document.body.appendChild(d);
    window.__ringAsk = window.__ringR = { x: r.x + 5, y: r.y + 5, width: r.w - 10, height: r.h - 10 }; }, ring);
  await page.waitForTimeout(400);
  const got = await page.evaluate(() => window.__qaDrain().filter((x) => x.k === 'ring').map((x) => x.info));
  await page.close();
  return got;
}
const LINES = Array.from({ length: 12 }, (_, i) => `Line ${i + 1} of the message`);
const box = (h) => `<div style="position:absolute;left:40px;top:100px;width:300px;height:${h}px;overflow-y:auto">${LINES.join('<br>')}</div>`;

test('A RING-TEXT leaves out lines scrolled out of sight inside their own box (stage-setlist, the share message)', async () => {
  // Ten lines show (200 px); lines 11 and 12 are below the box's edge, where the ring's foot is.
  assert.deepEqual(await crossed(box(200), { x: 33, y: 93, w: 314, h: 214 }), []);
});
test('A RING-TEXT still lists a line of a scrolling box where the ring crosses the part that shows', async () => {
  // The ring's foot runs through line 10, on screen inside the box; and through line 11, half of it showing.
  assert.match((await crossed(box(200), { x: 33, y: 93, w: 314, h: 202 })).join(), /the ring crosses "Line 10/);
  assert.match((await crossed(box(212), { x: 33, y: 93, w: 314, h: 214 })).join(), /the ring crosses "Line 11/);
});
test('A RING-TEXT still lists plain words on screen that the ring crosses', async () => {
  const got = await crossed('<div style="position:absolute;left:40px;top:100px">Send as a message</div>', { x: 33, y: 80, w: 200, h: 34 });
  assert.match(got.join(), /the ring crosses "Send as a message"/);
});
// A closed setlist keeps its gig's line for screen readers only, in a 1 px box that clips it all; the date is drawn in a strip above
// (stage-mode trial, Dec 30: "the ring crosses "Thu, Dec 31"", where no such words were on the ring).
const gigLine = (css) => `<div style="position:absolute;left:6px;top:100px;width:400px;height:90px;background:#123"><div class="g" style="position:absolute;left:12px;top:84px;white-space:nowrap;${css}"><span>Thu, Dec 31</span></div></div>`;
const HIDE = 'width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)', CARD = { x: 2, y: 96, w: 408, h: 98 };
test('A RING-TEXT leaves out words kept for screen readers only, clipped to a 1 px box', async () => {
  assert.deepEqual(await crossed(gigLine(HIDE), CARD), []);
});
test('A RING-TEXT still lists the same words when they show, and when only a small box that clips nothing holds them', async () => {
  assert.match((await crossed(gigLine(''), CARD)).join(), /the ring crosses "Thu, Dec 31"/);
  assert.match((await crossed(gigLine('width:1px;height:1px'), CARD)).join(), /the ring crosses "Thu, Dec 31"/);
});

// A RING-LABEL (musicians timing review, Dec 30): Cash App, PayPal.me and Zelle ringed without the "Cash App" label. The labels wrap their
// boxes, as How to pay me's do, and __fieldLabel is the kit's own, read from its source.
const FIELD_LABEL = fs.readFileSync(new URL('./tutorial-kit.mjs', import.meta.url), 'utf8').match(/window\.__fieldLabel = function[\s\S]*?\n\};/)[0];
async function unlabelled(ring, html) {
  const page = await browser.newPage({ viewport: { width: 412, height: 890 } });
  await page.setContent(`<body style="margin:0;font:12px/16px Arial">${html}</body>`);
  await page.evaluate(FIELD_LABEL); await page.evaluate(QA_PAGE);
  await page.evaluate((r) => { const d = document.createElement('div'); d.id = '__spot';
    d.style.cssText = `position:fixed;box-sizing:border-box;pointer-events:none;border:3px solid gold;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`; document.body.appendChild(d);
    window.__ringAsk = window.__ringR = { x: r.x + 5, y: r.y + 5, width: r.w - 10, height: r.h - 10 }; }, ring);
  await page.waitForTimeout(400);
  const got = await page.evaluate(() => window.__qaDrain().filter((x) => x.k === 'label').map((x) => x.info));
  await page.close();
  return got;
}
const field = (t, y) => `<label style="position:absolute;left:20px;top:${y}px;width:300px">${t}<input style="display:block;box-sizing:border-box;width:300px;height:40px;margin-top:4px"></label>`;
const WAYS = field('Venmo', 100) + field('Cash App', 180) + field('PayPal.me', 260);   // each box starts 20 px under its label
test('A RING-LABEL lists a field ringed without its label, and only that one', async () => {
  const got = await unlabelled({ x: 13, y: 194, w: 314, h: 132 }, WAYS);
  assert.equal(got.length, 1, got.join('; ')); assert.match(got[0], /leaves out its label "Cash App"/);
});
test('A RING-LABEL leaves out a ring that takes the labels in, and one round something with no field', async () => {
  assert.deepEqual(await unlabelled({ x: 13, y: 172, w: 314, h: 154 }, WAYS), []);
  assert.deepEqual(await unlabelled({ x: 13, y: 93, w: 100, h: 28 }, WAYS), []);
});

// B DIM-UNLIT (stage-setlist timing review, Dec 29): the recorder took the ring away and drew its own plain dim while the sheet
// scrolled, 36.80 to 37.70 s of the film. The check knew only the shared kit's dim by its name, so it listed nothing.
/** The unlit-dim spans check B logs (s) while `steps` runs on a page with a sheet. */
async function unlit(steps) {
  const page = await browser.newPage({ viewport: { width: 412, height: 890 } });
  await page.setContent('<body style="margin:0;background:#1450a0;color:#fff;font:16px/20px Arial"><div style="padding:120px 20px">Printable setlist</div></body>');
  await page.evaluate(QA_PAGE);
  await page.evaluate(() => {
    window.ring = (y) => { const d = document.createElement('div'); d.id = '__spot'; d.style.cssText = `position:fixed;box-sizing:border-box;pointer-events:none;border:3px solid gold;left:20px;top:${y}px;width:300px;height:60px`; document.body.appendChild(d); };
    window.cover = (id, css) => { const d = document.createElement('div'); d.id = id; d.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.3);pointer-events:none;' + css; document.body.appendChild(d); };
    window.off = (id) => document.getElementById(id).remove();
  });
  await steps(page);
  const got = await page.evaluate(() => window.__qaDrain().filter((x) => x.k === 'dim').map((x) => (x.b - x.a) / 1000));
  await page.close();
  return got;
}
test('B DIM-UNLIT lists a dim a recorder draws itself, whatever its name (stage-setlist, 36.80 to 37.70 s)', async () => {
  const got = await unlit(async (p) => {
    await p.evaluate(() => window.ring(200)); await p.waitForTimeout(500);
    await p.evaluate(() => { window.off('__spot'); window.cover('__plaindim', 'z-index:2147483645'); }); await p.waitForTimeout(900);
    await p.evaluate(() => { window.off('__plaindim'); window.ring(400); }); await p.waitForTimeout(500);
  });
  assert.equal(got.length, 1, JSON.stringify(got));
  assert.ok(got[0] > 0.6 && got[0] < 1.2, 'the span is about 0.9 s, over the 0.35 s limit: ' + got[0]);
});
test('B DIM-UNLIT lists nothing when the dim lifts with the ring, or while a ring is lit', async () => {
  assert.deepEqual(await unlit(async (p) => {
    await p.evaluate(() => window.ring(200)); await p.waitForTimeout(400);
    await p.evaluate(() => window.off('__spot')); await p.waitForTimeout(700);   // the sheet scrolls, bright
    await p.evaluate(() => { window.cover('__plaindim', ''); window.ring(400); }); await p.waitForTimeout(400);
  }), []);
});
test("B DIM-UNLIT leaves the app's own backdrop, which takes taps, and a clear overlay alone", async () => {
  assert.deepEqual(await unlit(async (p) => {
    await p.evaluate(() => { window.cover('sheet-backdrop', 'pointer-events:auto'); window.cover('tap-marks', 'background:transparent'); }); await p.waitForTimeout(700);
  }), []);
});
// cancel-invite, Dec 29: an app sheet open and bright over its own dark backdrop (css .oot-sheet-ov: the backdrop holds the sheet;
// others are a backdrop with the sheet beside it). No ring is up. `taps`: the backdrop lets taps through as it closes.
const openSheet = (p, { beside = false, taps = 'auto' } = {}) => p.evaluate(({ beside, taps }) => {
  const ov = document.createElement('div'); ov.className = 'oot-sheet-ov'; ov.style.cssText = `position:fixed;inset:0;z-index:9990;background:rgba(0,0,0,${beside ? .5 : .72});pointer-events:${taps}`;
  const card = document.createElement('div'); card.textContent = 'Invitations'; card.style.cssText = 'position:fixed;left:10px;right:10px;top:200px;bottom:0;z-index:9991;background:#1b4fc0';
  document.body.appendChild(ov); (beside ? document.body : ov).appendChild(card);
}, { beside, taps });
test('B DIM-UNLIT passes an open app sheet, bright over its own backdrop, with no ring', async () => {
  for (const o of [{}, { taps: 'none' }, { beside: true }, { beside: true, taps: 'none' }])
    assert.deepEqual(await unlit(async (p) => { await openSheet(p, o); await p.waitForTimeout(600); }), [], JSON.stringify(o));
});
test("B DIM-UNLIT lists the kit's dim and a recorder's dim over that same sheet", async () => {
  for (const o of [{}, { beside: true, taps: 'none' }]) for (const id of ['__holddim', '__plaindim']) {
    const got = await unlit(async (p) => { await openSheet(p, o); await p.evaluate((id) => window.cover(id, 'z-index:2147483645'), id); await p.waitForTimeout(700); });
    assert.equal(got.length, 1, id + JSON.stringify(o)); assert.ok(got[0] > 0.35, id + ' ' + got[0]);
  }
});

// I SETUP-TEXT (lyrics-timing and musicians, Dec 29): "Type the length (recording lengths aren't set up here)." reached two films.
/** The page's log (as the kit reads it, page seconds) while `steps` runs on a page showing `html`. */
async function logged(html, steps = (p) => p.waitForTimeout(300)) {
  const page = await browser.newPage({ viewport: { width: 412, height: 890 } });
  await page.setContent(`<body style="margin:0;background:#1450a0;color:#fff;font:16px/20px Arial">${html}</body>`);
  await page.evaluate(QA_PAGE);
  const t0 = await page.evaluate(() => window.__qaNow());
  await page.evaluate(() => {
    window.ring = (y) => { window.off('__spot'); const d = document.createElement('div'); d.id = '__spot'; d.style.cssText = `position:fixed;z-index:99999;box-sizing:border-box;pointer-events:none;border:3px solid gold;left:20px;top:${y}px;width:300px;height:50px`; document.body.appendChild(d); window.__ringT = performance.now(); };
    window.off = (id) => { const e = document.getElementById(id); if (e) e.remove(); };
    window.menu = (rows) => { window.off('m'); const d = document.createElement('div'); d.id = 'm'; d.className = 'oot-action-backdrop'; d.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.5)';
      d.innerHTML = '<div class="oot-action-sheet" role="dialog" aria-label="Song options" style="position:absolute;left:0;right:0;bottom:0;background:#1b4fc0"><button class="songs-sheet-x">×</button>' + rows.map((r) => `<button class="songs-sheet-btn" style="display:block;height:60px;width:100%">${r}</button>`).join('') + '</div>'; document.body.appendChild(d); };
  });
  await steps(page);
  await page.waitForTimeout(120);
  const xs = await page.evaluate(() => window.__qaDrain());
  await page.close();
  const s = {}, whoOf = new Map([[s, 'pat']]);
  return { items: new Map(xs.map((x) => [x.id, { ...x, s, a: (x.a - t0) / 1000, b: (x.b - t0) / 1000 }])), whoOf };
}
const whole = [{ who: 'pat', s: 0, e: 60 }];
const setupFaults = async (html, steps) => qaProblems(await logged(html, steps), whole).filter((x) => /^I SETUP-TEXT/.test(x));
test('I SETUP-TEXT lists the not-set-up messages the app has, whichever apostrophe they use', async () => {
  for (const m of ["Type the length (recording lengths aren't set up here).", 'Search isn’t set up yet — paste a YouTube link, or fill in the song below.', 'Not set up in this version yet, so a closed app gets nothing.',
    "They get an in-app reminder with your note (phone alerts aren't set up in this version).", 'Tempo lookup not set up: the lyrics helper needs its update'])
    assert.equal((await setupFaults(`<div style="padding:100px 20px"><p>Length</p><p>${m}</p></div>`)).length, 1, m);
  // Shown for a moment only, after the page changed.
  assert.equal((await setupFaults('<p id="n">Length</p>', async (p) => { await p.waitForTimeout(150); await p.evaluate(() => { document.getElementById('n').textContent = "Type the length (recording lengths aren't set up here)."; }); await p.waitForTimeout(80); await p.evaluate(() => { document.getElementById('n').textContent = 'Video runs 4:12'; }); })).length, 1, 'for 80 ms');
});
test('I SETUP-TEXT passes ordinary words, and a message that is hidden or off the screen', async () => {
  const M = "recording lengths aren't set up here";
  for (const h of ['<p>Set up your band. This gig is set up for Dec 19. It is not set in stone. Setup 5 PM</p>', `<p style="display:none">${M}</p>`, `<p style="position:absolute;top:1400px">${M}</p>`, `<p>${M}</p><div style="position:fixed;inset:0;background:#123">Home</div>`])
    assert.deepEqual(await setupFaults(h), [], h);
});

// J MENU-SEEN (musicians timing review, Dec 29): menus dimmed 0.33 s and 0.23 s after they opened.
const SONG = ['Set lyrics to scroll', 'Practice', 'Remove from Songs'];
const menuFaults = async (steps, plan = whole) => menuSeenProblems(await logged('<p style="padding:80px 20px">Harbor Lights</p>', steps), plan);
test('J MENU-SEEN lists a menu dimmed by a ring 0.33 s after it opened', async () => {
  const got = await menuFaults(async (p) => { await p.evaluate((r) => window.menu(r), SONG); await p.waitForTimeout(330); await p.evaluate(() => window.ring(700)); });
  assert.equal(got.length, 1, JSON.stringify(got)); assert.match(got[0], /the menu "Song options" \(3 choices\) shows for 0\.[2-5]\d s before a ring dims it/);
});
test('J MENU-SEEN passes a menu on screen for a second first, and lists nothing for one with a single choice', async () => {
  assert.deepEqual(await menuFaults(async (p) => { await p.evaluate((r) => window.menu(r), SONG); await p.waitForTimeout(1000); await p.evaluate(() => window.ring(700)); await p.waitForTimeout(200); await p.evaluate(() => window.ring(760)); }), []);
  assert.deepEqual(await menuFaults(async (p) => { await p.evaluate(() => window.menu(['Add a contact'])); await p.waitForTimeout(100); await p.evaluate(() => window.ring(800)); }), []);
});
test("J MENU-SEEN isn't fooled by the opening tap's own ring, a menu drawn again, or time that isn't in the film", async () => {
  // The ring on the three dots is still up as the menu opens; the menu is then clear for 1 s. It passes.
  assert.deepEqual(await menuFaults(async (p) => { await p.evaluate(() => window.ring(40)); await p.waitForTimeout(100); await p.evaluate((r) => window.menu(r), SONG); await p.waitForTimeout(120); await p.evaluate(() => window.off('__spot')); await p.waitForTimeout(1000); await p.evaluate(() => window.ring(700)); }), []);
  // Drawn again half-way, 0.5 + 0.5 s: the viewer saw it for a second.
  assert.deepEqual(await menuFaults(async (p) => { await p.evaluate((r) => window.menu(r), SONG); await p.waitForTimeout(500); await p.evaluate((r) => window.menu(r), SONG); await p.waitForTimeout(500); await p.evaluate(() => window.ring(700)); }), []);
  // Up for 1.2 s, but under a plain dim for most of it.
  assert.equal((await menuFaults(async (p) => { await p.evaluate((r) => window.menu(r), SONG); await p.waitForTimeout(200); await p.evaluate(() => { const d = document.createElement('div'); d.id = 'dim'; d.style.cssText = 'position:fixed;inset:0;z-index:99990;background:rgba(0,0,0,.3);pointer-events:none'; document.body.appendChild(d); }); await p.waitForTimeout(800); await p.evaluate(() => window.off('dim')); await p.waitForTimeout(200); await p.evaluate(() => window.ring(700)); })).length, 1);
  // On screen for 1.2 s on the phone, but the film cuts in 0.3 s before the ring.
  const qa = await logged('<p>Harbor Lights</p>', async (p) => { await p.evaluate((r) => window.menu(r), SONG); await p.waitForTimeout(1200); await p.evaluate(() => window.ring(700)); }), x = [...qa.items.values()].find((y) => y.k === 'menu');
  assert.equal(menuSeenProblems(qa, [{ who: 'pat', s: x.b - 0.3, e: x.b + 3 }]).length, 1);
  assert.equal(menuSeenProblems(qa, whole).length, 0);
  assert.equal(menuSeenProblems(qa, [{ who: 'pat', s: 0, e: x.b - 0.5 }]).length, 0, 'a ring that goes up off camera is not judged');
});
