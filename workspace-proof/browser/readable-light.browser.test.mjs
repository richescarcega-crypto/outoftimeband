// FOUR THINGS A LEADER COULDN'T READ OR HIT (found on the tablet drawings, Dec 30), on a phone and a tablet, dark and light:
//   RL1 GIG-LATEST-LIGHT: "Latest change" on a gig (who has seen it) can be read: every word at least 4.5 to 1 against what it lies on.
//   RL2 REH-SONGS-SMALL: a rehearsal's songs to work on have up, down and remove buttons of at least 44 px, words that can be read, and
//       the buttons do what they say.
//   RL3 FORM-OPENS-SCROLLED: a form left scrolled down opens at its top the next time, and stays put when it is drawn again.
//   RL4 CAL-KINDS-LIGHT: on an empty day, the kinds of event to add can be read in light mode too.
// Shortcuts a customer can't take: the seeded band and its history, made-up accounts in the emulator, a set clock; light is switched in the page;
// a tablet and a phone are window sizes in desktop Chromium. Read-only page.evaluate measures the words and boxes.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { lessonBand, CLOCK, reopened } from './lesson-band.mjs';
import { clockScript } from './tutorial-kit.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.env.OOT_READABLE_OUT || '', SIZES = [[390, 844], [1194, 834]], J = journeys(() => server);
let testEnv, server, browser, p;
before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv(); server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch(); configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const opts = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: false, timezoneId: 'America/Chicago', locale: 'en-US' }, init = clockScript(CLOCK);
  const pat = await J.phone('pat', [], init, opts), jo = await J.phone('jo', [], init, opts);
  await lessonBand(J, testEnv, { pat, jo }, { trio: false }); p = pat.page;
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

const fresh = async (w, h) => { await p.setViewportSize({ width: w, height: h }); await p.reload(); await reopened(J, p, 'Harbor Street Band'); await p.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 }); await p.waitForTimeout(700); };
const day = (d) => p.locator('#cgrid .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first().click();
const kind = (words) => p.locator('#evm button:visible, #cal-drawer button:visible', { hasText: words }).first().click();
const shot = async (n) => { if (OUT) await p.screenshot({ path: path.join(OUT, n + '.png') }); };
const light = async (on) => { await p.evaluate((l) => document.body.classList.toggle('light', l), on); await p.waitForTimeout(300); };
/** Words in `sel` below 4.5 to 1 against the colours painted behind them (a gradient counts as its hardest colour). */
const faint = (sel) => p.evaluate((sel) => {
  const parse = (s) => (s.match(/rgba?\([^)]+\)/g) || []).map((x) => { const v = x.match(/[\d.]+/g).map(Number); return [v[0], v[1], v[2], v[3] === undefined ? 1 : v[3]]; });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const under = (e) => { const stack = []; for (let q = e; q; q = q.parentElement) { const c = getComputedStyle(q), g = parse(c.backgroundImage), b = parse(c.backgroundColor)[0]; if (g.length) stack.push(g); if (b && b[3]) stack.push([b]); if (b && b[3] === 1 || g.length && g.every((x) => x[3] === 1)) break; } let bs = [[255, 255, 255, 1]]; for (const layer of stack.reverse()) bs = layer.flatMap((a) => bs.map((b) => over(a, b))); return bs; };
  const out = [];
  for (const e of document.querySelectorAll(sel + ', ' + sel + ' *')) {
    if (!e.getClientRects().length || !Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const ink = parse(getComputedStyle(e).webkitTextFillColor)[0], worst = Math.min(...under(e).map((b) => { const a = lum(over(ink, b)), c = lum(b); return (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05); }));
    if (worst < 4.5) out.push('"' + e.textContent.trim().slice(0, 40) + '" ' + worst.toFixed(1));
  }
  return out;
}, sel);

test('RL1 the "Latest change" box on a gig can be read, on a phone and a tablet, dark and light', { timeout: 240000 }, async () => {
  const bad = [];
  for (const [w, h] of SIZES) {
    await fresh(w, h); await p.click('#tb-cal'); await p.waitForTimeout(300); await day(19); await p.waitForTimeout(500);
    const card = p.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Pier Street' }).first(), read = async (box, name) => { await p.waitForSelector(box, { timeout: 15000 }); await p.waitForTimeout(400); for (const l of [false, true]) { await light(l); await p.locator(box).first().scrollIntoViewIfNeeded(); await shot('latest-' + name + (l ? '-light' : '-dark')); for (const f of await faint(box + ' > :not(.evt-pick-i)')) bad   /* the words; the icon is a drawing */.push(name + (l ? ' light: ' : ' dark: ') + f); } await light(false); };
    if (w < 700) { await card.click(); await read('#gig-detail-modal.on .gc-status', 'phone'); }
    else {   // beside the month, and the same gig opened from another tab as its own window (asked for directly here: a shortcut)
      await read('#cal-drawer .gc-status', 'tablet-day'); await p.click('#tb-home'); await p.waitForTimeout(400);
      await p.evaluate(() => _r366OpenGigReadOnly(events.find((e) => /Pier Street Social/.test(e.title)))); await read('#gig-detail-modal.on .gc-status', 'tablet-window');
    }
  }
  assert.deepEqual(bad, [], 'every word can be read'); assert.deepEqual(pageErrors.splice(0), []);
});

test('RL2 the songs to work on: buttons a finger can hit, words that can be read, and they reorder and remove', { timeout: 240000 }, async () => {
  const bad = [];
  for (const [w, h] of SIZES) {
    await fresh(w, h); await p.click('#tb-cal'); await p.waitForTimeout(300); await day(22); await p.waitForTimeout(400);
    await kind('Practice, run-through'); await p.waitForSelector('#gig-detail-modal.on #rh-date');
    for (const n of ['Africa', 'Brown Eyed Girl', 'Get Lucky']) { await p.locator('#gd-body button', { hasText: /^Add$/ }).click(); await p.locator('#r384-rh-song-picker button', { hasText: n }).first().click(); await p.waitForTimeout(300); if (await p.locator('#r384-rh-song-picker').count()) { await p.goBack(); await p.waitForTimeout(400); } }
    const songs = () => p.locator('#rh-agenda-list > div').evaluateAll((r) => r.map((x) => x.textContent.replace(/[▲▼✕]/g, '').trim()));
    assert.deepEqual((await songs()).map((s) => s.slice(0, 6)), ['1.Afri', '2.Brow', '3.Get ']);
    for (const l of [false, true]) {
      await light(l); await p.locator('#rh-agenda-list').scrollIntoViewIfNeeded(); await shot('songs-' + w + (l ? '-light' : '-dark'));
      for (const f of await faint('#rh-agenda-list > div')) bad.push(w + (l ? ' light ' : ' dark ') + f);
      for (const [n, bw, bh] of await p.locator('#rh-agenda-list button').evaluateAll((b) => b.map((x) => [x.getAttribute('aria-label') || x.textContent, x.getBoundingClientRect().width, x.getBoundingClientRect().height]))) if (bw < 44 || bh < 44) bad.push(w + ' ' + n + ' is ' + bw + ' x ' + bh);
      const wide = await p.evaluate(() => { const l = document.getElementById('rh-agenda-list'), r = l.getBoundingClientRect(); return Array.from(l.querySelectorAll('*')).filter((e) => e.getBoundingClientRect().right > r.right + 1).length; }); if (wide) bad.push(w + ' something runs past the edge');
    }
    await light(false);
    if (!bad.length) {
      await p.click('#rh-agenda-list button[aria-label^="Move down: Africa"]'); await p.click('#rh-agenda-list button[aria-label^="Move up: Get Lucky"]'); await p.click('#rh-agenda-list button[aria-label^="Remove Brown"]');
      assert.deepEqual((await songs()).map((s) => s.slice(0, 6)), ['1.Get ', '2.Afri']);
    }
    for (let i = 0; i < 4 && await p.locator('#gig-detail-modal.on').count(); i++) { await p.goBack(); await p.waitForTimeout(500); if (await p.locator('#app-confirm').isVisible()) { await p.click('#app-confirm-ok'); await p.waitForTimeout(500); } } await J.closeOverlays(p);
  }
  assert.deepEqual(bad, [], 'the songs to work on'); assert.deepEqual(pageErrors.splice(0), []);
});

test('RL3 a gig form left scrolled down opens at its top the next time, on a phone and a tablet', { timeout: 120000 }, async () => {
  const y = () => p.locator('#gig-detail-modal .mo').evaluate((e) => e.scrollTop);
  for (const [w, h] of [[390, 844], [1194, 700]]) {
    await fresh(w, h);
    const open = async () => { await p.click('#tb-cal'); await p.waitForTimeout(400); if (await p.locator('#cal-drawer .cal-drawer-back').isVisible()) { await p.click('#cal-drawer .cal-drawer-back'); await p.waitForTimeout(500); } await day(22); await p.waitForTimeout(400); await kind('Show, performance'); await p.waitForSelector('#gig-detail-modal.on #gd-name'); await p.waitForTimeout(400); };
    const leave = async () => { for (let i = 0; i < 4 && await p.locator('#gig-detail-modal.on').count(); i++) { await p.goBack(); await p.waitForTimeout(500); } await J.closeOverlays(p); };
    await open(); await p.locator('#gig-detail-modal .mo').evaluate((e) => { e.scrollTop = 9999; }); const left = await y(); assert.ok(left > 50, 'the form is longer than its window at ' + w);
    await p.evaluate(() => opM('gig-detail-modal')); assert.equal(await y(), left, 'drawn again while open: it stays'); await leave();
    await open(); assert.equal(await y(), 0, 'a second gig starts at its date and name at ' + w); await leave();
  }
  assert.deepEqual(pageErrors.splice(0), []);
});

test('RL4 an empty Calendar day: the kinds of event can be read, on a phone and a tablet, dark and light', { timeout: 120000 }, async () => {
  const bad = [];
  for (const [w, h] of SIZES) {
    await fresh(w, h); await p.click('#tb-cal'); await p.waitForTimeout(300); await day(22); await p.waitForTimeout(700);
    const box = w > 700 ? '#cal-drawer .cal-kinds > button' : '#evm #eex > button'; assert.ok(await p.locator(box).count() >= 5, 'the kinds are there at ' + w);
    for (const l of [false, true]) { await light(l); await shot('kinds-' + w + (l ? '-light' : '-dark')); for (const f of await faint(box + ' > :not(.evt-pick-i)')) bad.push(w + (l ? ' light ' : ' dark ') + f);   /* the words; the icon is a drawing */ }
    await light(false); await J.closeOverlays(p);
  }
  assert.deepEqual(bad, [], 'every word can be read'); assert.deepEqual(pageErrors.splice(0), []);
});
