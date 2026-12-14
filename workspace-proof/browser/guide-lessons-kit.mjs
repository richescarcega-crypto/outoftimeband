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
  // A lesson with only a walkthrough is a "Show me, step by step" row; once it has a video, its Show me sits beside the video row.
  const only = p.locator('#hlp-p-' + group + ' .hlp-guideonly[data-g="' + id + '"]');
  const row = (await only.count()) ? only : p.locator('#hlp-p-' + group + ' .hlp-show[data-g="' + id + '"]');
  await row.scrollIntoViewIfNeeded();
  assert.match((await row.innerText()).replace(/\s+/g, ' '), (await only.count()) ? /Show me, step by step/ : /Show me/);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, id + '-0-help.png') }); }
  await row.click();
  await p.waitForSelector('#oot-help', { state: 'detached' });
}

/** Step n is showing with `text`, the card is on screen and clear of the ringed control, and that control isn't red. */
export async function onStep(p, id, n, text) {
  await p.waitForFunction((k) => { const g = document.getElementById('oot-guide'); return !!g && g.getAttribute('data-step') === String(k); }, n, { timeout: 20000 });
  assert.equal((await p.locator('#oot-guide .gd-text').innerText()).trim(), text);
  await p.waitForFunction(() => { const g = document.getElementById('oot-guide'); return g && !g.classList.contains('gd-wait'); }, null, { timeout: 15000 })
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
    return { ring: getComputedStyle(ring).display !== 'none' ? r(ring) : null, card: r(document.querySelector('#oot-guide .gd-card')), vh: innerHeight, reds };
  });
  assert.ok(geo.ring, id + ' step ' + n + ' highlights a control');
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
/** Finish closes the walkthrough. */
export async function finish(p) {
  assert.equal((await p.innerText('#oot-guide .gd-go')).trim(), 'Finish');
  await p.click('#oot-guide .gd-go');
  await p.waitForSelector('#oot-guide', { state: 'detached' });
}
