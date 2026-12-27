// Shared steps for the "Show me" walkthrough tests (guide-<id>.browser.test.mjs): open Help → group → Show me, check each
// card (on screen, clear of the ring, its text), screenshots with OOT_GD_SHOTS, and a red check for go-ahead controls.
import assert from 'node:assert/strict';
import { passIntro, guideEnded } from './guide-lessons-kit.mjs';
export { guideEnded };
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const SHOTS = process.env.OOT_GD_SHOTS || '';
export const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

/** The guide's step texts, as the browser loads them (js/oot-guide.js + js/guides/<id>.js). */
export function guideSteps(id) {
  globalThis.window = globalThis.window || globalThis;
  globalThis.window.OOT_BRAND = globalThis.window.OOT_BRAND || require('../../js/oot-brand.js');   // the app's name, as index.html loads it first
  const G = require('../../js/oot-guide.js');
  require('../../js/guides/' + id + '.js');
  return G.GUIDES[id];
}

/** Home ⋮ → Help & tutorials → the group → Show me (beside the video) or the walkthrough-only row.
 *  Returns false when Help has no row for it (the caller then names its shortcut). */
export async function openShowMe(J, p, group, id) {
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-overview');
  if ((await p.getAttribute('#hlp-t-' + group, 'aria-expanded')) !== 'true') await p.click('#hlp-t-' + group);
  const b = p.locator(`#hlp-p-${group} button[data-g="${id}"]`);
  if (!(await b.count())) { await p.click('#oot-help .hlp-close'); return false; }
  if (SHOTS) { await b.scrollIntoViewIfNeeded(); await shot(p, id, '0-help'); }
  await b.first().click();
  await p.waitForSelector('#oot-help', { state: 'detached' });
  await passIntro(p);
  return true;
}

export async function shot(p, id, name) {
  if (!SHOTS) return;
  const dir = path.join(SHOTS, id);
  fs.mkdirSync(dir, { recursive: true });
  await p.screenshot({ path: path.join(dir, name + '.png') });
}

/** Step n is showing with `text`; the card is on screen and clear of the ring; the ring is on a real control. */
export async function onStep(p, id, n, text, { light = false } = {}) {
  await p.waitForFunction((k) => { const g = document.getElementById('oot-guide'); return g && g.getAttribute('data-step') === String(k); }, n, { timeout: 30000 });
  assert.equal((await p.locator('#oot-guide .gd-text').innerText()).trim(), text);
  await p.waitForFunction(() => !document.getElementById('oot-guide').classList.contains('gd-wait'), null, { timeout: 20000 });
  await p.waitForTimeout(450);
  const geo = await p.evaluate(() => {
    const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    return { ring: getComputedStyle(document.querySelector('#oot-guide .gd-ring')).display !== 'none' ? r('#oot-guide .gd-ring') : null, card: r('#oot-guide .gd-card'), vh: innerHeight };
  });
  await shot(p, id, 'step-' + n);
  assert.ok(geo.ring, 'step ' + n + ' highlights a control');
  assert.ok(geo.card[1] >= 0 && geo.card[3] <= geo.vh, 'the card is on screen');
  const ch = geo.card[3] - geo.card[1], tall = geo.ring[1] < ch + 16 + 6 && geo.vh - geo.ring[3] < ch + 16 + 6;
  // A control taller than the room left (a long list): the card sits at the foot, leaving the list's top clear.
  if (tall) assert.ok(geo.card[1] >= geo.ring[1] + (geo.ring[3] - geo.ring[1]) / 2, 'step ' + n + ': the card keeps the top of the list clear: ' + JSON.stringify(geo));
  else assert.ok(geo.card[3] <= geo.ring[1] + 1 || geo.card[1] >= geo.ring[3] - 1, 'step ' + n + ': the card does not cover the control: ' + JSON.stringify(geo));
  if (light && SHOTS) {
    await p.evaluate(() => document.body.classList.add('light')); await p.waitForTimeout(200);
    await shot(p, id, 'step-' + n + '-light');
    await p.evaluate(() => document.body.classList.remove('light'));
  }
}

/** Is a control red (r > 170, g and b < 90) in its background or its text? Reported, never restyled. */
export async function redOf(p, sel) {
  return p.evaluate((s) => {
    const e = Array.from(document.querySelectorAll(s)).find((x) => x.getBoundingClientRect().width > 0); if (!e) return null;
    const cs = getComputedStyle(e);
    const nums = (c) => (c.match(/\d+(\.\d+)?/g) || []).map(Number);
    const red = (c) => { const [r, g, b, a] = nums(c); return (a === undefined || a > 0.1) && r > 170 && g < 90 && b < 90; };
    const bgImg = cs.backgroundImage || '';
    const inImg = (bgImg.match(/rgba?\([^)]+\)/g) || []).some(red);
    return { sel: s, red: red(cs.backgroundColor) || inImg, bg: cs.backgroundColor, img: bgImg.slice(0, 120) };
  }, sel);
}
/** Logs each go-ahead control's colour; returns the red ones. */
export async function goControls(p, tag, sels) {
  const out = [];
  for (const s of sels) { const r = await redOf(p, s); if (r) { out.push(r); if (r.red) console.log('[' + tag + ' RED go-ahead control]', JSON.stringify(r)); } }
  return out.filter((r) => r.red);
}
/** Nothing on the walkthrough itself is red. */
export async function cardNotRed(p) {
  const reds = await p.evaluate(() => [...document.querySelectorAll('#oot-guide, #oot-guide *')].flatMap((e) => { const cs = getComputedStyle(e); return [cs.color, cs.backgroundColor, cs.borderTopColor]; })
    .map((c) => (c.match(/\d+(\.\d+)?/g) || []).map(Number)).filter(([r, g, b, a]) => (a === undefined || a > 0.1) && r > 170 && g < 90 && b < 90));
  assert.deepEqual(reds, [], 'no red on the walkthrough');
}
/** The voice clips the page asked for. */
export function listenVoice(p) {
  const voice = [];
  p.on('request', (r) => { const m = /\/tutorials\/guide\/([a-z-]+)\/(\d+(?:-[a-z]+)?|none)\.mp3/.exec(r.url()); if (m) voice.push(m[1] + '/' + m[2]); });
  return voice;
}
