// Shared steps for the "Show me" walkthrough tests (guide-<lesson>.browser.test.mjs). Everything is a tap or a read of
// what is on screen; geometry and colours are read in the page (page.evaluate, read only).
import assert from 'node:assert/strict';
import { passIntro, guideEnded } from './guide-lessons-kit.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
globalThis.window = globalThis.window || globalThis;
globalThis.window.OOT_BRAND = globalThis.window.OOT_BRAND || require('../../js/oot-brand.js');   // the app's name, as index.html loads it first
export const G = require('../../js/oot-guide.js');
for (const f of fs.readdirSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../../js/guides')).sort()) if (f.endsWith('.js')) require('../../js/guides/' + f);
export const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
export const SHOTS = process.env.OOT_GD_SHOTS || '';
export const texts = (id) => G.GUIDES[id].steps.map((x) => x.text);

/** Collects the walkthrough voice clips the page asks for ("<id>/<step>"). */
export function voiceLog(p) {
  const v = [];
  p.on('request', (r) => { const m = /\/tutorials\/guide\/([a-z-]+)\/(\d+)\.mp3/.exec(r.url()); if (m) v.push(m[1] + '/' + m[2]); });
  return v;
}
/** Home ⋮ → Help & tutorials → the group → the lesson's ☝ SHOW ME tile (the whole row when it has no video yet; HELP-ROW-ONE-TAP). */
export async function openGuide(J, p, group, id, shotDir) {
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await p.waitForSelector('#oot-help .hlp-overview');
  if ((await p.getAttribute('#hlp-t-' + group, 'aria-expanded')) !== 'true') await p.click('#hlp-t-' + group);
  const b = p.locator(`#hlp-p-${group} button[data-g="${id}"]`);
  assert.equal(await b.count(), 1, 'one Show me for ' + id + ' in ' + group);
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await b.scrollIntoViewIfNeeded(); await p.screenshot({ path: path.join(shotDir, '0-help.png') }); }
  await b.click();
  await p.waitForSelector('#oot-help', { state: 'detached' });
  await passIntro(p);
}
/** The card is on step n with `text`, on screen, clear of the ring; the ring is around `sel` (when given). */
export async function onStep(p, n, text, sel, shotDir) {
  await p.waitForFunction((k) => { const g = document.getElementById('oot-guide'); return g && g.getAttribute('data-step') === String(k); }, n, { timeout: 20000 });
  assert.equal((await p.locator('#oot-guide .gd-text').innerText()).trim(), text);
  await p.waitForTimeout(600);   // the ring follows the control (0.25 s checks), after any scroll
  const geo = await p.evaluate((s) => {
    const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
    const ringEl = document.querySelector('#oot-guide .gd-ring');
    const vis = s ? [...document.querySelectorAll(s)].find((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; }) : null;
    return { ring: getComputedStyle(ringEl).display !== 'none' ? r(ringEl) : null, card: r(document.querySelector('#oot-guide .gd-card')), el: r(vis), vh: innerHeight, vw: innerWidth };
  }, sel || null);
  assert.ok(geo.ring, 'step ' + n + ' highlights something');
  assert.ok(geo.card[1] >= 0 && geo.card[3] <= geo.vh, 'the card is on screen');
  assert.ok(geo.card[3] <= geo.ring[1] + 1 || geo.card[1] >= geo.ring[3] - 1, 'the card does not cover the control: ' + JSON.stringify(geo));
  if (sel) {
    assert.ok(geo.el, 'step ' + n + ': ' + sel + ' is on screen');
    // The ring is the control plus 6px, clipped to the screen.
    const want = [Math.max(0, geo.el[0] - 6), Math.max(0, geo.el[1] - 6), Math.min(geo.vw, geo.el[2] + 6), Math.min(geo.vh, geo.el[3] + 6)];
    assert.ok(want.every((v, i) => Math.abs(v - geo.ring[i]) <= 2), 'step ' + n + ' rings ' + sel + ': ' + JSON.stringify({ want, ring: geo.ring }));
  }
  if (shotDir) { fs.mkdirSync(shotDir, { recursive: true }); await p.screenshot({ path: path.join(shotDir, n + '.png') }); }
}
/** Light mode screenshot of the current step (the app's light theme is the body.light class; set in the page). */
export async function lightShot(p, shotDir, name) {
  if (!shotDir) return;
  await p.evaluate(() => document.body.classList.add('light')); await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(shotDir, name + '.png') });
  await p.evaluate(() => document.body.classList.remove('light'));
}
/** Is this control's fill red (r > 170, g and b < 90)? */
export async function isRed(p, sel) {
  return p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const c = (getComputedStyle(e).backgroundColor.match(/[\d.]+/g) || []).map(Number); return c[0] > 170 && c[1] < 90 && c[2] < 90 && (c[3] === undefined || c[3] > 0.3); }, sel);
}
/** Nothing on the walkthrough card is red. */
export async function cardNotRed(p) {
  const reds = await p.evaluate(() => [...document.querySelectorAll('#oot-guide, #oot-guide *')].flatMap((e) => { const cs = getComputedStyle(e); return [cs.color, cs.backgroundColor, cs.borderTopColor]; })
    .map((c) => (c.match(/\d+(\.\d+)?/g) || []).map(Number)).filter(([r, g, b, a]) => (a === undefined || a > 0.1) && r > 170 && g < 90 && b < 90));
  assert.deepEqual(reds, [], 'no red on the walkthrough');
}
/** Finish on the last card: the walkthrough closes. */
export async function finish(p) {
  assert.equal((await p.innerText('#oot-guide .gd-go')).trim(), 'Finish');
  await p.click('#oot-guide .gd-go');
  await guideEnded(p);
}
/** A date `days` from today: months ahead of this one and its day number. */
export function dayAhead(days) {
  const d = new Date(Date.now() + days * 864e5), now = new Date();
  d.setHours(12, 0, 0, 0);
  return { d, months: (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth(), day: d.getDate(), ymd: d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') };
}
export const dateCell = (p, day) => p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first();
