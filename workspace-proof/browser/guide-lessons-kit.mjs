// Shared steps for the "Show me" lesson tests (guide-<lesson id>.browser.test.mjs): open a walkthrough from Help the way a
// musician does (Home ⋮ → Help & tutorials → the group → the lesson's row), and check each step's card.
//
// Read-only page.evaluate probes used here (named per CLAUDE.md; nothing is written or driven through them):
//   - the card's and the gold ring's positions on screen;
//   - the colours of the ringed control (a go-ahead control must not be red).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
/** The walkthrough's steps as the app registers them (js/oot-guide.js + js/guides/<id>.js), read in Node. */
export function guideSteps(id) {
  globalThis.window = globalThis.window || globalThis;
  globalThis.window.OOT_BRAND = globalThis.window.OOT_BRAND || require('../../js/oot-brand.js');   // the app's name, as index.html loads it first
  const G = require('../../js/oot-guide.js');
  if (!G.has(id)) require('../../js/guides/' + id + '.js');
  return G.GUIDES[id];
}
export const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
export const SHOTS = process.env.OOT_GD_SHOTS || '';

/** Home ⋮ → Help & tutorials → group → the lesson's row (a lesson with only a walkthrough: "Show me, step by step"). */
export async function openFromHelp(J, p, group, id) {
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-overview');
  if ((await p.getAttribute('#hlp-t-' + group, 'aria-expanded')) !== 'true') await p.click('#hlp-t-' + group);
  // HELP-ROW-ONE-TAP (Dec 27): a lesson with only a walkthrough is one button, the whole row; once it has a video too,
  // its ☝ SHOW ME tile sits beside the video's poster tile.
  const row = p.locator('#hlp-p-' + group + ' button[data-g="' + id + '"]');
  assert.equal(await row.count(), 1, 'one Show me for ' + id);
  await row.scrollIntoViewIfNeeded();
  assert.match((await row.innerText()).replace(/\s+/g, ' '), /☝ SHOW ME/);   // the ☝ SHOW ME tile
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, id + '-0-help.png') }); }
  await row.click();
  await p.waitForSelector('#oot-help', { state: 'detached' });
  await passIntro(p);
}
/** Every walkthrough opens on Home with a card that says what it shows (the bandleader, Dec 14). A hands-on one is
 *  started with Start, then asks for the tap to its tab ("Your turn"), which is tapped here like a person would. A tour
 *  card has Pause and no Start. */
/** Screenshots only (OOT_GD_SHOTS): the card in the dark theme, then light (body.light set in the page, a shortcut). */
export async function bothShots(p, name) {
  await p.screenshot({ path: path.join(SHOTS, name + '.png') });
  await p.evaluate(() => document.body.classList.add('light')); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(SHOTS, name + '-light.png') });
  await p.evaluate(() => document.body.classList.remove('light'));
}
export async function passIntro(p) {
  await p.waitForFunction(() => { const g = document.getElementById('oot-guide'); return g && g.getAttribute('data-step') === 'intro'; }, null, { timeout: 15000 });
  assert.ok(await p.locator('#sc-home.on').count(), 'the walkthrough opens on Home');
  const txt = (await p.innerText('#oot-guide .gd-text')).trim();
  assert.match(txt, /^(Let’s|Here’s) /, 'the opening card says what the walkthrough shows: ' + txt);
  const start = p.locator('#oot-guide .gd-go');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.waitForTimeout(500); await bothShots(p, 'intro'); }
  // LANG-PASS (Dec 27): a tour's card only says what it shows (no "it moves on by itself"); it has Pause and no Start.
  if (!(await start.count())) {
    assert.doesNotMatch(txt, /moves on by itself|Tap Pause/, 'no talk about the walkthrough itself: ' + txt);
    assert.equal(await p.locator('#oot-guide .gd-pause').count(), 1, 'a tour card has Pause');
    return;
  }
  assert.match(txt, /You do each step yourself/, 'a hands-on walkthrough says so');
  assert.equal((await start.innerText()).trim(), 'Start');
  await p.waitForTimeout(300);
  await start.click();
  await p.waitForFunction(() => document.getElementById('oot-guide')?.getAttribute('data-step') !== 'intro', null, { timeout: 10000 });
  const tab = await p.getAttribute('#oot-guide', 'data-tab');
  if (tab) {
    assert.match(await p.innerText('#oot-guide .gd-turn'), /Your turn/);
    await p.waitForTimeout(450);
    if (SHOTS) await bothShots(p, 'nav');
    await p.click('#tb-' + tab);
    await p.waitForFunction(() => document.getElementById('oot-guide')?.getAttribute('data-step') !== 'nav', null, { timeout: 10000 });
  }
}


/** Step n is showing with `text`, the card is on screen and clear of the ringed control, and that control isn't red. */
export async function onStep(p, id, n, text) {
  await p.waitForFunction((k) => { const g = document.getElementById('oot-guide'); return !!g && g.getAttribute('data-step') === String(k); }, n, { timeout: 20000 });
  assert.equal((await p.locator('#oot-guide .gd-text').innerText()).trim(), text);
  // Waits for the ring itself, not only for "not waiting": a card's first check runs before the tour has opened what
  // it rings (the invitation sheet on a slow machine, Dec 15), so "not waiting" alone could pass a moment too early.
  await p.waitForFunction(() => { const g = document.getElementById('oot-guide'); const r = g && g.querySelector('.gd-ring'); return g && !g.classList.contains('gd-wait') && r && getComputedStyle(r).display !== 'none'; }, null, { timeout: 15000 })
    .catch(() => { throw new Error(id + ' step ' + n + ': nothing is highlighted (the control is not on screen)'); });
  await p.waitForTimeout(450);   // the ring follows the control (0.25 s checks) and the scroll settles
  assert.equal(await p.evaluate(() => { const t = document.getElementById('app-toast'); return !!t && t.style.display !== 'none' && getComputedStyle(t).visibility !== 'hidden'; }), false, id + ' step ' + n + ': an app message is showing over the walkthrough');   // read-only probe
  const geo = await p.evaluate(() => {   // read-only probe
    const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    const ring = document.querySelector('#oot-guide .gd-ring');
    const run = window.OOT_GUIDE.running(), s = window.OOT_GUIDE.GUIDES[run.id].steps[run.step - 1];
    const el = [...document.querySelectorAll(s.target)].find((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; });
    const reds = el ? [el, ...el.querySelectorAll('button')].flatMap((e) => { const cs = getComputedStyle(e); return [cs.backgroundColor, cs.color]; })
      .map((c) => (c.match(/\d+(\.\d+)?/g) || []).map(Number)).filter(([R, G, B, a]) => (a === undefined || a > 0.1) && R > 170 && G < 90 && B < 90) : [];
    const all = [...document.querySelectorAll(s.target)].map((e) => r(e));
    return { ring: getComputedStyle(ring).display !== 'none' ? r(ring) : null, card: r(document.querySelector('#oot-guide .gd-card')), vh: innerHeight, reds, target: s.target, found: all, wait: document.getElementById('oot-guide').className, onb: (() => { const o = document.getElementById('oot-onboard'); return o ? [o.style.display, o.getAttribute('data-onb'), r(o), getComputedStyle(o).display] : null; })() };
  });
  assert.ok(geo.ring, id + ' step ' + n + ' highlights a control: ' + JSON.stringify({ target: geo.target, found: geo.found, guide: geo.wait, onb: geo.onb }));
  assert.ok(geo.card[1] >= 0 && geo.card[3] <= geo.vh, 'the card is on screen');
  assert.ok(geo.card[3] <= geo.ring[1] + 1 || geo.card[1] >= geo.ring[3] - 1, id + ' step ' + n + ': the card does not cover the control: ' + JSON.stringify(geo));
  assert.deepEqual(geo.reds, [], id + ' step ' + n + ': the ringed control is not red');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, id + '-' + n + '.png') }); }
}

/** The voice: the clips the browser asked for, per lesson (a phone plays them; the test can't listen). */
export function listenForVoice(p) {
  const heard = [];
  p.on('request', (r) => { const m = /\/tutorials\/guide\/([a-z-]+)\/(\d+)\.mp3/.exec(r.url()); if (m) heard.push(m[1] + '/' + m[2]); });
  return heard;
}
export function assertVoice(heard, id, steps) {
  assert.deepEqual([...new Set(heard.filter((h) => h.startsWith(id + '/')))], Array.from({ length: steps }, (_, i) => id + '/' + (i + 1)), heard.join(' '));
}
/** The walkthrough has ended. One started from Help & tutorials comes back to that list (GUIDE-RETURN, Rich Dec 14):
 *  Help reopens on the tab it was opened from, with the same group open; the member closes it with its X, as a person would. */
export async function guideEnded(p, opts = {}) {
  await p.waitForSelector('#oot-guide', { state: 'detached', timeout: opts.timeout || 30000 });
  const back = await p.waitForSelector('#oot-help .hlp-list', { timeout: opts.fromHelp ? 5000 : 2500 }).then(() => true, () => false);
  if (opts.fromHelp) assert.ok(back, 'Finish or Exit returns to Help & tutorials');
  if (back) { await p.click('#oot-help .hlp-close'); await p.waitForSelector('#oot-help', { state: 'detached' }); }
  return back;
}
/** Finish closes the walkthrough. */
export async function finish(p) {
  assert.equal((await p.innerText('#oot-guide .gd-go')).trim(), 'Finish');
  await p.click('#oot-guide .gd-go');
  await guideEnded(p);
}
