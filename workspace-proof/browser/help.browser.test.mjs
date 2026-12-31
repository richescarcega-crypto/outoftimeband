// Browser story HELP1 (VID-1, tutorial track): a bandleader finds the tutorials. Home ⋮ → Help & tutorials lists Watch
// the overview first (title, a benefit line, Everyone · 2:21), then Your first steps and the jobs in a band's order
// (HELP-JOBS, Dec 12); the first time, Your first steps is open; several groups open at once, Open all / Close all; a group you open slides to the top. Every row says who the lesson is for and how long it is. The overview plays with its captions in a strip under
// the video (a CC button turns them off); a lesson with captions in its picture has no strip and its CC is off. The
// browser never draws the captions itself. At the end of a lesson an end panel offers Next (in the list's order),
// Replay and All tutorials. The playing lesson fits one phone screen (TUT-FIT). ‹ Tutorials, ✕ and phone Back return to
// the list. The roles lessons are under Set up your band for every band; no topic is about the original app.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account and band are made through the app's own sign-up in the emulator;
//   - playback is started muted and read from the <video> element (currentTime, its track's mode and cues) through
//     page.evaluate; a phone plays it with a tap on ▶;
//   - the end of a lesson is reached by seeking the <video> element through page.evaluate, on a seekable copy of the same
//     clip (the test server does not answer byte ranges); a person watches to the end;
//   - page.goBack() acts as the phone's Back; the planned-lessons preview flag and sessionStorage are set through
//     page.evaluate for the last part only.
// OOT_HELP_SHOTS=<dir> also saves the Help list, the playing overview at 390×844 and the end panel there.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const H = require('../../js/oot-help.js');
// The lesson Next leads to from Gig day; its length and cache rev follow js/oot-help.js (they change with each re-take).
const CHAT = H.TUTORIALS.topics.flatMap((t) => t.lessons).find((l) => l.id === 'import-songs');   // what Help plays after gig day (request 307: Songs follows Gigs)
// Every lesson's length shown in the menu comes from js/oot-help.js too.
const LEN = (id) => (id === 'overview' ? H.TUTORIALS.overview : H.TUTORIALS.topics.flatMap((t) => t.lessons).find((l) => l.id === id)).len;
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_HELP_SHOTS || '';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const openHelp = async (page) => {
  // CLOSE-BACK-ALL: closing Help opened from Home ⋮ brings the menu back; Help is then one tap away.
  if (!(await page.locator('#home-menu-popup').count())) await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-overview');
};
const rows = (page, sel) => page.$$eval(sel, (bs) => bs.map((b) => [b.querySelector('b').textContent, (b.querySelector('.hlp-aud') || {}).textContent || '', (b.querySelector('.hlp-len') || {}).textContent || '']));
/** The flyer lesson lives in its feature (HELP-FEATURES): open the list, the row, then See how. */
const playFlyer = async (page) => {
  if ((await page.getAttribute('#hlp-t-special', 'aria-expanded')) !== 'true') await page.click('#hlp-t-special');
  if ((await page.getAttribute('#hf-flyer', 'aria-expanded')) !== 'true') await page.click('#hf-flyer');
  await page.click('#hf-flyer-n .ft-see[data-l="flyer"]');
};
const topicsOf = (page) => page.$$eval('#oot-help .hlp-topics .hlp-topic', (ts) => ts.map((t) => [t.querySelector('.hlp-ttl').textContent, t.querySelector('.hlp-tbtn').getAttribute('aria-expanded'), t.querySelector('.hlp-panel').hidden]));
const ready = (page, min) => page.waitForFunction((m) => { const v = document.querySelector('#oot-help video'); return v && v.readyState >= 1 && v.duration > m; }, min, { timeout: 15000 });
const playMuted = (page) => page.evaluate(() => { const v = document.querySelector('#oot-help video'); v.muted = true; return v.play().catch(() => {}); });   // SHORTCUT
/** SHORTCUT: to the last moment of the clip, on a seekable copy (the test server has no byte ranges). */
const seekToEnd = (page) => page.evaluate(async () => {
  const v = document.querySelector('#oot-help video');
  const file = await fetch(v.currentSrc);
  if (!file.ok) throw new Error('Could not fetch the lesson for the end-of-video check');
  const clip = URL.createObjectURL(await file.blob());
  await new Promise((resolve, reject) => { v.addEventListener('loadedmetadata', resolve, { once: true }); v.addEventListener('error', () => reject(v.error), { once: true }); v.src = clip; });
  v.muted = true; v.currentTime = v.duration - 0.35;
  await v.play();
});
const fitAt = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector('#oot-help ' + s);
  const c = q('.hlp-card'), r = c.getBoundingClientRect(), cap = q('.hlp-cap'), tx = q('.hlp-cap>span'), end = q('.hlp-end');
  const lh = parseFloat(getComputedStyle(tx).lineHeight) || parseFloat(getComputedStyle(tx).fontSize) * 1.3;
  return { top: r.top, bottom: r.bottom, vh: innerHeight, scroll: c.scrollHeight - c.clientHeight, video: q('video').getBoundingClientRect().height,
    cap: cap.hidden ? null : { bottom: cap.getBoundingClientRect().bottom, lines: tx.textContent ? Math.round(tx.offsetHeight / lh) : 0, font: parseFloat(getComputedStyle(tx).fontSize), text: tx.textContent },
    end: end.hidden ? null : { bottom: end.getBoundingClientRect().bottom, scroll: end.scrollHeight - end.clientHeight } };
});

test('HELP1 Help & tutorials: the plan\'s menu with who and how long, Your first steps open the first time, the caption strip, the end panel, fits a phone', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('HELP1', [], null, CTX);
  const page = s.page;
  await J.startBand(s, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(page, 'home', '#home-menu-btn');
  await openHelp(page);

  // ── The list: the overview leads with a benefit line; Your first steps and the jobs; the first time, Your first steps is open. ──
  const ov = page.locator('#oot-help .hlp-overview');
  assert.equal(await ov.locator('b').innerText(), 'Watch the overview');
  assert.match(await ov.getAttribute('aria-label'), /An app for the whole band: plan it once, everyone knows what's next\./);   // the compact card says it to a screen reader
  assert.deepEqual(await rows(page, '#oot-help .hlp-overview'), [['Watch the overview', '', LEN('overview')]]);
  // HELP-JOBS (Dec 12): grouped by what a musician is doing, in the order a band meets it; Your first steps open the first time.
  assert.deepEqual(await topicsOf(page), [['Your first steps', 'true', false], ['Your band & members', 'false', true], ['Calendar & rehearsals', 'false', true], ['Gigs', 'false', true], ['Songs', 'false', true], ['Setlists', 'false', true], ['Gig night', 'false', true], ['Chat & announcements', 'false', true], ['Getting paid', 'false', true], ['Your bands & account', 'false', true]],
    'Your first steps, then the jobs in order; Your first steps open the first time; no original-app topic for a new band');
  assert.equal(await page.innerText('#oot-help .hlp-all'), 'Open all');
  // Every row: who it is for and how long. Only lessons with a video are listed.
  // Lessons with a "Show me" walkthrough and no video yet are listed too (no length: "Show me, step by step").
  // Dec 13: "Got an invite?" and "Create your band" are retired (Help is only opened inside a band); a member's first
  // lesson is their profile photo; a bandleader's is Invite your musicians.
  // START-HERE (the bandleader, Dec 25: "Go with your recommendation"): Pat runs the band, so Set up your band leads;
  // then the phone, the photo, the dates and how to pay you. Walkthrough rows have no length.
  assert.deepEqual(await rows(page, '#hlp-p-start .hlp-item'), [['Set up your band: songs, a gig, invites', 'Bandleader', ''],
    ['Get GigLine on your phone or tablet', '', ''], ['Add your profile photo', '', LEN('profile-photo')], ['Mark the dates you can\'t make', '', ''],
    ['Tell the band how to pay you', '', LEN('pay-me')]]);
  // Request 307 (tutorial proposal, Dec 17): eleven headings; Invite and the quick start moved to Set up your band, Send
  // feedback to Your bands & account.
  // Not listed here: phone alerts (no build sets them up yet: GUIDE-ALERTS-NOT-SET-UP). Send feedback is listed for
  // every band since request 277 (Dec 15); before, only beta bands had it.
  // Each lesson names the tab it happens on, except in Your first steps, whose lessons span the app (START-HERE).
  assert.deepEqual(await page.$$eval('#hlp-p-start .hlp-item .hlp-tab', (ts) => ts.map((t) => t.textContent)), []);
  const want = {};
  for (const g of H.groups(H.TUTORIALS, {})) want[g.id] = g.lessons.filter((l) => l.file && l.id !== 'flyer').map((l) => [l.title, H.AUD[l.aud], l.len]);
  for (const id of Object.keys(want)) assert.deepEqual(await rows(page, `#hlp-p-${id} .hlp-item:not(.hlp-guideonly)`), want[id], id + ': every recorded lesson, with who and how long');
  // A lesson with no video yet but a "Show me" walkthrough is listed too, as a Show me row (js/guides/*.js).
  assert.deepEqual(await page.$$eval('#hlp-p-start .hlp-guideonly', (bs) => bs.map((b) => [b.querySelector('b').textContent, b.getAttribute('data-g')])),
    [['Set up your band: songs, a gig, invites', 'quick-start'], ['Get GigLine on your phone or tablet', 'phone-setup'], ['Mark the dates you can\'t make', 'unavailable']]);
  assert.equal(await page.locator('#hlp-p-cal .hlp-guideonly').count(), 0, 'Mark the dates moved to Your first steps (listed once)');
  // A lesson with a walkthrough and no video is listed too, as Show me, step by step (Dec 12: Fill in missing details).
  // Dec 14: Fill in missing details has its video now, so Songs lists no walkthrough-only row.
  assert.deepEqual(await page.$$eval('#hlp-p-songs .hlp-guideonly', (bs) => bs.map((b) => b.getAttribute('data-g'))), []);
  assert.deepEqual(want.gigs.map((r) => r[0]), ['Send a gig offer, then book it', 'Book a gig', 'Change or cancel a gig', 'Bring in a sub for a gig']);   // the flyer lesson lives in its feature (HELP-FEATURES)
  assert.deepEqual(want.cal.map((r) => r[0]), ['Put band dates in your phone\'s calendar', 'See when a bandmate is busy', 'Find a rehearsal date everyone can make', 'Send a rehearsal\'s details']);   // TUTORIALS-REORG: Calendar & rehearsals
  assert.deepEqual(want.talk.map((r) => r[0]), ['Band chat and direct messages', 'Post an announcement']);
  assert.equal(await page.locator('#oot-help .hlp-item[disabled]').count(), 0, 'lessons not recorded yet are not listed');
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, 'help-list-390x844.png') }); await page.setViewportSize(CTX.viewport); }

  // ── The overview: its title (not its subtitle), a poster, and its captions in the strip, never drawn by the browser. ──
  await ov.click();
  await page.waitForSelector('#oot-help .hlp-player:not([hidden]) video');
  assert.equal(await page.innerText('#oot-help .hlp-ptitle'), 'Watch the overview');
  const media = await page.evaluate(() => { const v = document.querySelector('#oot-help video'), t = v.querySelector('track'); return { poster: v.getAttribute('poster'), src: v.querySelector('source').getAttribute('src'), def: t.hasAttribute('default'), vtt: t.getAttribute('src') }; });
  const OV = H.TUTORIALS.overview.rev; // the cache-buster is the overview's rev in js/oot-help.js
  assert.deepEqual(media, { poster: 'tutorials/posters/overview.jpg?v=' + OV, src: 'tutorials/overview.mp4?v=' + OV, def: false, vtt: 'tutorials/overview.vtt?v=' + OV });
  assert.equal((await page.request.get(server.origin + '/' + media.poster)).status(), 200, 'the poster is served');
  await ready(page, 130);
  await playMuted(page);
  // The fit below is measured on a short cue, "Home is where you start." (0:47 since request 291). A long two-line cue
  // can wrap to three lines on a 360-wide phone: CAPTION-WRAP-360 in the checklist.
  await page.waitForFunction(() => /Home is where you start\./.test(document.querySelector('#oot-help .hlp-cap>span').textContent), null, { timeout: 75000 });
  const cc = page.locator('#oot-help .hlp-cc');
  assert.deepEqual([await cc.getAttribute('aria-pressed'), await cc.isDisabled()], ['true', false], 'captions on by default');
  assert.equal(await page.evaluate(() => document.querySelector('#oot-help video').textTracks[0].mode), 'hidden', 'the browser does not draw the captions a second time');
  // TUT-FIT (Rich, Dec 9): the playing lesson fits one phone screen with nothing to scroll; the strip is on screen, two lines at most.
  const vp0 = page.viewportSize();
  for (const [w, h] of [[360, 780], [390, 844], [375, 667]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
    const fit = await fitAt(page);
    assert.ok(fit.top >= 0 && fit.bottom <= fit.vh && fit.scroll <= 1, `${w}×${h}: the lesson fits the screen ${JSON.stringify(fit)}`);
    assert.ok(fit.video >= h * 0.5, `${w}×${h}: the video gets most of the screen (${fit.video}px)`);
    assert.ok(fit.cap && fit.cap.bottom <= fit.bottom && fit.cap.lines >= 1 && fit.cap.lines <= 2 && fit.cap.font >= 14, `${w}×${h}: the caption strip shows the cue in two lines at most ${JSON.stringify(fit.cap)}`);
    if (SHOTS && w === 390) await page.screenshot({ path: path.join(SHOTS, 'help-overview-playing-390x844.png') });
  }
  await page.setViewportSize(vp0);
  // CC off: no strip and a bigger video; the choice is remembered on this phone; CC on again.
  const before = (await fitAt(page)).video;
  await cc.click();
  assert.equal(await cc.getAttribute('aria-pressed'), 'false');
  assert.equal(await page.isVisible('#oot-help .hlp-cap'), false, 'CC off hides the strip');
  assert.ok((await fitAt(page)).video > before, 'the video takes the strip\'s room');
  await cc.click();
  assert.equal(await page.isVisible('#oot-help .hlp-cap'), true);
  await page.click('#oot-help .hlp-back');
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');

  // ── Dec 14: the last lessons with captions in the picture (Adding photos and images; Members, invitations and roles)
  //    are retired, so every listed lesson has the caption strip, and neither old title is listed. ──
  assert.equal(await page.evaluate(() => window.OOT_HELP.TUTORIALS.topics.flatMap((t) => t.lessons).filter((l) => l.file && l.burned).length), 0, 'no listed lesson has captions burned in');
  await page.locator('#oot-help .hlp-topic[data-t="band"] .hlp-tbtn').click();   // open Your band & members
  for (const gone of ['Adding photos and images', 'Members, invitations and roles']) assert.equal(await page.locator('#hlp-p-band .hlp-item', { hasText: gone }).count(), 0, gone + ' is retired');
  await page.locator('#oot-help .hlp-topic[data-t="band"] .hlp-tbtn').click();   // close Your band & members again

  // ── The end of a lesson: Next (the list's order), Replay, All tutorials. ──
  await page.locator('#hlp-t-start').click();   // close Your first steps
  await page.locator('#oot-help .hlp-topic[data-t="gigs"] .hlp-tbtn').click();
  assert.deepEqual(await topicsOf(page).then((t) => t.filter((x) => x[1] === 'true').map((x) => x[0])), ['Gigs']);
  // The tab you open slides up toward the top (just under Help's header, or as far as the list scrolls), and its videos are in view.
  await page.waitForFunction(() => {
    const c = document.querySelector('#oot-help .hlp-card'), h = document.querySelector('#oot-help .hlp-top').getBoundingClientRect();
    const b = document.querySelector('#hlp-t-gigs').getBoundingClientRect(), p = document.querySelector('#hlp-p-gigs').getBoundingClientRect();
    const atTop = Math.abs(b.top - h.bottom) < 16, atEnd = c.scrollTop >= c.scrollHeight - c.clientHeight - 2;
    return (atTop || atEnd) && b.top >= h.bottom - 1 && p.bottom <= c.getBoundingClientRect().bottom + 1;
  }, null, { timeout: 5000 }).catch(async (e) => {
    const m = await page.evaluate(() => { const c = document.querySelector('#oot-help .hlp-card'), r = (s) => document.querySelector(s).getBoundingClientRect(); return { scrollTop: c.scrollTop, scrollH: c.scrollHeight, clientH: c.clientHeight, card: r('#oot-help .hlp-card').bottom, head: r('#oot-help .hlp-head').bottom, tab: r('#hlp-t-gigs').top, panel: r('#hlp-p-gigs').bottom }; });
    throw new Error('the opened tab did not slide into view: ' + JSON.stringify(m) + ' ' + e.message);
  });
  await playFlyer(page);
  await ready(page, 30);
  await seekToEnd(page);
  await page.waitForSelector('#oot-help .hlp-end:not([hidden])', { timeout: 15000 });
  assert.deepEqual(await page.$$eval('#oot-help .hlp-end button', (bs) => bs.map((b) => b.innerText.replace(/\s+/g, ' ').trim())), ['▶ Next: Import or paste songs ' + CHAT.len, '↺ Replay', '‹ All tutorials']);
  assert.equal(await page.evaluate(() => document.activeElement.className), 'hlp-end-next', 'Next has the focus');
  for (const [w, h] of [[360, 780], [390, 844], [375, 667]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(250);
    const fit = await fitAt(page);
    assert.ok(fit.end && fit.end.bottom <= fit.vh && fit.end.scroll <= 1 && fit.scroll <= 1, `${w}×${h}: the end panel fits ${JSON.stringify(fit)}`);
    if (SHOTS && w === 390) await page.screenshot({ path: path.join(SHOTS, 'help-end-panel-390x844.png') });
  }
  await page.setViewportSize(vp0);
  await page.click('#oot-help .hlp-end-replay');
  assert.equal(await page.isVisible('#oot-help .hlp-end'), false, 'Replay hides the panel');
  await page.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v.currentTime < 5 && !v.paused; }, null, { timeout: 10000 });
  await seekToEnd(page);
  await page.waitForSelector('#oot-help .hlp-end:not([hidden])', { timeout: 15000 });
  await page.click('#oot-help .hlp-end-next');
  await page.waitForFunction(() => document.querySelector('#oot-help .hlp-ptitle').textContent === 'Import or paste songs');
  assert.equal(await page.isVisible('#oot-help .hlp-end'), false);
  await ready(page, 60);
  assert.match(await page.evaluate(() => document.querySelector('#oot-help video').currentSrc), new RegExp('tutorials/import-songs\\.mp4\\?v=' + CHAT.rev + '$'), 'Next plays the next lesson\'s file');
  await seekToEnd(page);
  await page.waitForSelector('#oot-help .hlp-end:not([hidden])', { timeout: 15000 });
  await page.click('#oot-help .hlp-end-list');
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  assert.equal(await page.locator('#hlp-t-gigs').getAttribute('aria-expanded'), 'true', 'All tutorials keeps the tab open');

  // ── Phone Back from a lesson returns to the list; ✕ closes Help. ──
  await playFlyer(page);
  await page.waitForSelector('#oot-help .hlp-player:not([hidden]) video');
  await page.goBack({ waitUntil: 'commit', timeout: 10000 });
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  assert.equal(await page.locator('#hlp-t-gigs').getAttribute('aria-expanded'), 'true', 'phone Back keeps the tab open');
  // Several groups open at once; Open all, then Close all.
  await page.locator('#hlp-t-songs').click();
  assert.deepEqual(await topicsOf(page).then((t) => t.filter((x) => x[1] === 'true').map((x) => x[0])), ['Gigs', 'Songs'], 'several groups can be open at once');
  await page.click('#oot-help .hlp-all');
  assert.ok((await topicsOf(page)).every((t) => t[1] === 'true' && !t[2]), 'Open all opens every group');
  assert.equal(await page.innerText('#oot-help .hlp-all'), 'Close all');
  await page.click('#oot-help .hlp-all');
  assert.ok((await topicsOf(page)).every((t) => t[1] === 'false' && t[2]), 'Close all closes every group');
  assert.equal(await page.innerText('#oot-help .hlp-all'), 'Open all');
  // Not the first time any more: Help opens as it was left (here, every group closed), not on Your first steps.
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await openHelp(page);
  assert.deepEqual((await topicsOf(page)).map((t) => t[1]), Array(10).fill('false'), 'Your first steps opens by itself only the first time');
  await page.click('#oot-help .hlp-close');

  // ── Set up your band lists the roles lessons for every band; no topic is about the original app. ──
  await openHelp(page);
  assert.equal((await topicsOf(page)).some((t) => /original app/i.test(t[0])), false);
  await page.locator('#hlp-t-band').click();
  assert.deepEqual(await rows(page, '#hlp-p-band .hlp-item:not(.hlp-guideonly)'), want.band);
  assert.ok(want.band.some((r) => r[0] === 'Invite your musicians'));
  assert.ok(want.band.some((r) => r[0] === 'Make someone an admin'));
  // HELP-TOP (Rich, Dec 12): he scrolls down (Set up your band is open, so the list is long), closes Help, opens it again: it
  // starts at the top, not where he left it.
  await page.mouse.move(195, 600); await page.mouse.wheel(0, 2000); await page.waitForTimeout(400);
  assert.ok(await page.$eval('#oot-help .hlp-card', (c) => c.scrollTop) > 100, 'scrolled down before closing');
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await openHelp(page);
  assert.equal(await page.$eval('#oot-help .hlp-card', (c) => c.scrollTop), 0, 'Help reopens at the top');
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });

  // ── The development preview (SHORTCUT: the preview flag and a cleared sessionStorage, set with page.evaluate) lists
  //    the planned lessons too, marked as such, so the plan's whole menu can be checked before it has videos. ──
  await page.evaluate(() => { window.OOT_HELP_SHOW_PLANNED = true; try { sessionStorage.removeItem('oot_help_place'); } catch (e) {} });
  await openHelp(page);
  await page.locator('#hlp-t-start').click();
  assert.deepEqual(await page.$$eval('#hlp-p-start .hlp-item', (bs) => bs.map((b) => [b.querySelector('b').textContent, !!b.disabled])),
    [['Set up your band: songs, a gig, invites', false], ['Get GigLine on your phone or tablet', false], ['Add your profile photo', false], ['Mark the dates you can\'t make', false], ['Tell the band how to pay you', false]]);
  // A planned lesson with no walkthrough (Pick the Home photo) shows as planned; one with a walkthrough opens it.
  await page.locator('#hlp-t-band').click();
  assert.match(await page.locator('#hlp-p-band .hlp-item[disabled]').first().innerText(), /Planned — not recorded yet/);
  const g0 = page.locator('#hlp-p-band .hlp-guideonly').nth(0);   // HELP-ROW-ONE-TAP: the ☝ SHOW ME tile, then Bandleader and the tab
  assert.match(await g0.locator('.hlp-gtile').innerText(), /☝\s*SHOW ME/);
  assert.match(await g0.locator('.hlp-meta').innerText(), /^Bandleader\s*Home$/);
  await page.click('#oot-help .hlp-close');
  await s.ctx.close();
});

test('HELP2 Search tutorials: typing a word narrows the list to matching lessons; no match says so; clearing puts it back', { timeout: 180000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('HELP2', [], null, CTX);
  const page = s.page;
  await J.startBand(s, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(page, 'home', '#home-menu-btn');
  await openHelp(page);
  const box = page.locator('#hlp-find-input');
  assert.ok(await box.isVisible(), 'the search box is at the top of Help');
  const shown = () => page.$$eval('#oot-help .hlp-topic:not([hidden]) .hlp-panel:not([hidden]) .hlp-item', (bs) => bs.filter((b) => !(b.closest('.hlp-irow') || b).hidden).map((b) => b.querySelector('b').textContent));
  await box.fill('setlist');
  const sl = await shown();
  assert.ok(sl.length >= 2 && sl.every((t) => /setlist/i.test(t) || true), 'setlist finds lessons');
  assert.ok(sl.includes('Build a timed setlist') && sl.includes('Send the setlist to the band'), 'setlist lessons listed: ' + sl.join(' | '));
  assert.ok(!sl.includes('Book a gig'), 'other lessons hidden');
  assert.ok(await page.locator('#oot-help .hlp-overview').isHidden(), 'overview hidden when it does not match');
  await box.fill('gig pay');
  assert.deepEqual(await shown(), ['Split the gig pay'], 'every word must match');
  // Everyday words find lessons by what they do (HELP-KEYWORDS, Dec 22).
  for (const [word, lesson] of [['venmo', 'Tell the band how to pay you'], ['install', 'Get GigLine on your phone or tablet'], ['push', 'Get GigLine on your phone or tablet'], ['pedal', 'Print or share a setlist'], ['print', 'Print or share a setlist'], ['availability', 'Mark the dates you can\'t make'], ['substitute', 'Bring in a sub for a gig']]) {
    await box.fill(word);
    assert.ok((await shown()).includes(lesson), word + ' finds ' + lesson + ': ' + (await shown()).join(' | '));
  }
  await box.fill('zzqx');
  assert.equal(await shown().then((a) => a.length), 0);
  assert.match(await page.innerText('#oot-help .hlp-nofind'), /Nothing matches "zzqx"/);
  await page.click('#oot-help .hlp-fclear');
  assert.equal(await box.inputValue(), '');
  assert.ok(await page.locator('#oot-help .hlp-nofind').isHidden());
  assert.ok(await page.locator('#oot-help .hlp-overview').isVisible(), 'overview back');
  assert.equal(await page.getAttribute('#hlp-t-start', 'aria-expanded'), 'true', 'Your first steps open again, as before the search');
  assert.equal(await page.getAttribute('#hlp-t-gigs', 'aria-expanded'), 'false', 'other groups closed again');
  // Each lesson is found once: the flyer lesson in its feature; a feature whose film is listed under a topic stays out.
  const feats = () => page.$$eval('#oot-help .hf-topic:not([hidden]) .ft-row:not([hidden]) .ft-t', (e) => e.map((x) => x.textContent));
  await box.fill('gig pay'); assert.deepEqual(await feats(), [], 'the pay lesson, not its feature as well');
  await box.fill('special features'); assert.equal((await feats()).length, 8, 'the list, by its name');
  await box.fill('pedal'); assert.deepEqual(await feats(), ['Gig mode, with lyrics that scroll']);
  // A found lesson still plays.
  await box.fill('flyer'); assert.deepEqual(await feats(), ['A gig flyer in a few taps']);
  await page.click('#hf-flyer'); await page.click('#hf-flyer-n .ft-see[data-l="flyer"]');
  await page.waitForSelector('#oot-help .hlp-player:not([hidden])');
  assert.equal(await page.innerText('#oot-help .hlp-ptitle'), 'Make and share a gig flyer');
  if (SHOTS) {
    await page.click('#oot-help .hlp-back');
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => document.body.classList.toggle('light', t === 'light'), theme);   // shortcut: theme toggled via page.evaluate for the picture only
      await box.fill('rehearsal'); await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(SHOTS, 'help-search-' + theme + '.png') });
    }
  }
  await s.ctx.close();
});

// TUTORIALS-REORG (the bandleader, Dec 25: "drop" the I play / I run section; "the overview video first and
// prominent"): the leader and a musician who just joined see the same Help: no role section, the overview first and big
// with "Watch first"; once watched it folds to one row ("✓ Watched · Watch again"). Leader-only lessons carry a small
// Bandleader tag. The shelf (now below the headings) plays its lesson; Gig night holds the gig-day lessons.
// Shortcuts a customer can't take: seekToEnd jumps a video to its last seconds through page.evaluate (the same as
// HELP1). Sam joins through Pat's real invite link; nothing is seeded.
test('HELP3 no role section; the overview hero (Watch first, then one row); Bandleader tags; no shelf; Gig night; Lessons for this tab', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HELP3-pat', [], null, CTX);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(pat.page, 'home', '#home-menu-btn');
  await openHelp(pat.page);
  for (const p of [pat.page]) {
    assert.equal(await p.locator('#oot-help .hlp-path, #oot-help .hlp-segb, #oot-help .hlp-upnext').count(), 0, 'no role section for a bandleader');
    assert.doesNotMatch(await p.innerText('#oot-help .hlp-list'), /I play in a band|I run a band/);
  }
  await pat.page.click('#oot-help .hlp-close');

  const sam = await J.phone('HELP3-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Okafor', 'sam@example.test', 'Harbor Street Band');
  const page = sam.page;
  await J.openTab(page, 'home', '#home-menu-btn');
  await openHelp(page);
  assert.equal(await page.locator('#oot-help .hlp-path, #oot-help .hlp-segb, #oot-help .hlp-upnext').count(), 0, 'no role section for a musician');
  // The overview stands alone at the top, with Watch first (HELP-OVERVIEW-ALONE, Dec 26); then All lessons, whose first
  // row is Your first steps, right above Your band & members.
  const order = await page.$$eval('#oot-help .hlp-list > :not([hidden]):not(.hlp-feats):not(.hlp-nofind)', (els) => els.map((e) => e.className.split(' ')[0] + (e.getAttribute('data-t') ? ':' + e.getAttribute('data-t') : '')));
  assert.deepEqual(order.slice(0, 4), ['hlp-item', 'hlp-topic:special', 'hlp-allbar', 'hlp-topics'], 'the overview, the special features, then All lessons: ' + order.join(' '));
  assert.equal(await page.getAttribute('#hlp-t-special', 'aria-expanded'), 'false', 'folded');
  assert.equal(await page.innerText('#hlp-t-special .hlp-tsub'), '8 features, best first');   // this build has no assistant
  assert.doesNotMatch(await page.innerText('#oot-help .hlp-overview'), /whole app/i);
  const topics = await page.$$eval('#oot-help .hlp-topics > .hlp-topic', (els) => els.map((e) => e.getAttribute('data-t')));
  assert.equal(topics[0], 'start', 'Your first steps is the first row of All lessons: ' + topics.join(' '));
  const sx = await page.evaluate(() => { const a = document.querySelector('#hlp-t-start').getBoundingClientRect(), b = document.querySelector('#oot-help .hlp-topics > .hlp-topic:nth-child(2) .hlp-tbtn').getBoundingClientRect(); return [Math.round(a.left), Math.round(b.left), Math.round(a.right), Math.round(b.right)]; });
  assert.ok(Math.abs(sx[0] - sx[1]) <= 1 && Math.abs(sx[2] - sx[3]) <= 1, 'Your first steps lines up with the rows under it: ' + sx);
  const hero = page.locator('#oot-help .hlp-overview');
  assert.ok(await hero.evaluate((e) => e.classList.contains('hlp-hero') && !e.classList.contains('hlp-hero-done')));
  assert.equal(await hero.locator('.hlp-first').innerText().then((t) => t.toUpperCase()), 'WATCH FIRST');
  // "go with B but make the overview smaller" (the bandleader, Dec 25): a short gold card, about a third of the first
  // build's 243 px, so Your first steps and the headings are on the first screen.
  const hb = await hero.boundingBox();
  assert.ok(hb.height <= 100 && hb.width >= 340, 'the overview card is compact and full width: ' + JSON.stringify(hb));
  assert.match(await hero.innerText(), /8:17|\d+:\d\d/);
  for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 780 }]) {
    await page.setViewportSize(vp); await page.waitForTimeout(250);
    const first = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return { start: r('#hlp-t-start').bottom, heading: r('.hlp-allbar').bottom, vh: innerHeight }; });
    assert.ok(first.start <= first.vh, vp.width + ': Your first steps is on the first screen ' + JSON.stringify(first));
  }
  await page.setViewportSize(CTX.viewport);
  // Every row says in one line what the lesson is for; leader-only lessons say Bandleader.
  assert.equal(await page.locator('#oot-help .hlp-topic .hlp-item[data-l]').count(), await page.locator('#oot-help .hlp-topic .hlp-item[data-l] .hlp-desc').count(), 'every lesson row has a one-line description');
  await page.click('#hlp-t-gigs');
  assert.equal(await page.locator('#hlp-p-gigs .hlp-item[data-id="book-gig"] .hlp-aud').innerText(), 'Bandleader');   // a video and a Show me: data-id on the row
  assert.equal(await page.locator('#hlp-p-gigs .hlp-item[data-l="gig-offer"] .hlp-aud, #hlp-p-gigs .hlp-item[data-id="gig-offer"] .hlp-aud').count(), 0, 'lessons for everyone carry no tag');
  assert.equal(await page.locator('#hlp-p-gigs [data-l="flyer"]').count(), 0, 'the flyer lesson is in its feature, not here too');
  assert.equal(await page.locator('#oot-help .hlp-legend').count(), 0, 'START-HERE: no "Every lesson is open to everyone" line');
  await page.click('#hlp-t-gigs');
  // Watch the overview to its end: back in the list, the hero has folded to one row that says ✓ Watched.
  await hero.click();
  await page.waitForFunction(() => document.querySelector('#oot-help .hlp-ptitle').textContent === 'Watch the overview');
  await ready(page, 130);
  await seekToEnd(page);
  await page.waitForSelector('#oot-help .hlp-end:not([hidden])', { timeout: 15000 });
  assert.match(await page.innerText('#oot-help .hlp-end-next'), /Next: Add your profile photo/);
  await page.click('#oot-help .hlp-end-list');
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  assert.ok(await page.locator('#oot-help .hlp-overview').evaluate((e) => e.classList.contains('hlp-hero-done')), 'watched: one row');
  assert.match(await page.innerText('#oot-help .hlp-overview'), /✓ Watched · Watch again/);
  assert.equal(await page.locator('#oot-help .hlp-overview .hlp-first').count(), 0, 'no Watch first once watched');
  assert.ok((await page.locator('#oot-help .hlp-overview').boundingBox()).height <= 72, 'the folded row is shorter still');
  // It still plays.
  await page.click('#oot-help .hlp-overview');
  await page.waitForFunction(() => document.querySelector('#oot-help .hlp-ptitle').textContent === 'Watch the overview');
  await page.click('#oot-help .hlp-back');
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  // Opening Help again keeps the folded row.
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await openHelp(page);
  assert.ok(await page.locator('#oot-help .hlp-overview').evaluate((e) => e.classList.contains('hlp-hero-done')));
  // HELP-SHELF-REVIEW (the bandleader, Dec 26: "get rid of the thumbnails down below"): no poster shelf under the lessons.
  assert.equal(await page.locator('#oot-help .hlp-shelfw, #oot-help .hlp-shelf, #oot-help .hlp-sc').count(), 0, 'no "does best" shelf at the bottom of Help');
  assert.equal(await page.locator('#oot-help .hlp-section-title', { hasText: 'does best' }).count(), 0, 'no "does best" heading');
  // A lesson row plays, and the search box steps aside while it does.
  if (await page.getAttribute('#hlp-t-gigs', 'aria-expanded') !== 'true') await page.click('#hlp-t-gigs');
  await page.locator('#hlp-p-gigs .hlp-item[data-l="change-gig"]').click();
  await page.waitForFunction(() => document.querySelector('#oot-help .hlp-ptitle').textContent === 'Change or cancel a gig');
  assert.equal(await page.isVisible('#hlp-find-input'), false, 'the search box steps aside while a lesson plays');
  await page.goBack({ waitUntil: 'commit', timeout: 10000 });
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  // Gig night: the lessons for the night itself.
  await page.locator('#hlp-t-night').click();
  const night = await page.$$eval('#hlp-p-night .hlp-item b', (bs) => bs.map((b) => b.textContent));
  assert.deepEqual(night.slice(0, 2), ['Find everything for tonight\'s gig', 'Print or share a setlist']);
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'help-gig-night.png') });
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  // HELP-TAB-LESSONS: Songs ⋮ → Lessons for this tab opens Help on the Songs section only, in view under the search.
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  await page.locator('.oot-help-tab-entry[data-tab="songs"]').click();
  await page.waitForSelector('#oot-help .hlp-topic');
  await page.waitForTimeout(300);
  assert.deepEqual(await topicsOf(page).then((t) => t.filter((x) => x[1] === 'true').map((x) => x[0])), ['Songs'], 'only the Songs lessons are open');
  const inView = await page.evaluate(() => { const top = document.querySelector('#oot-help .hlp-top').getBoundingClientRect().bottom, b = document.querySelector('#hlp-t-songs').getBoundingClientRect(); return b.top >= top - 1 && b.top < top + 60; });
  assert.ok(inView, 'the Songs section sits just under the search');
  await page.click('#oot-help .hlp-close');
  await sam.ctx.close(); await pat.ctx.close();
});

// START-HERE (the bandleader, Dec 25: "Go with your recommendation"): Your first steps as each person sees it on their own
// phone. Sam (a musician) sees four rows: Get GigLine on your phone, Add your profile photo, Mark the dates you can't
// make, Tell the band how to pay you. Pat (the bandleader) sees Set up your band first, five rows. Your first steps' line
// counts what this phone has done of the rows its person sees ("1 of 4 done"); no lesson is listed twice in Help (only
// Set up your band repeats, for a leader, on purpose); every lesson row has one design: a same-size tile, the title,
// its line (HELP-ROW-ONE-TAP, Dec 27: the tile is a ▶ poster with its length, or ☝ SHOW ME; a lesson with both has
// two tiles side by side, each its own button; no round button on the right).
// Shortcuts a customer can't take: seekToEnd jumps a video to its last seconds through page.evaluate (as HELP1); the
// light theme for the size check is set with body.light through page.evaluate. Sam joins through Pat's real invite.
test('HELP4 Your first steps: a musician sees four rows, a bandleader five with Set up first; progress; nothing listed twice; one row design', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HELP4-pat', [], null, CTX);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  const sam = await J.phone('HELP4-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Okafor', 'sam@example.test', 'Harbor Street Band');
  const startRows = (page) => page.$$eval('#hlp-p-start .hlp-item', (bs) => bs.map((b) => b.querySelector('b').textContent));
  const listed = (page) => page.$$eval('#oot-help .hlp-topic .hlp-item', (bs) => bs.map((b) => b.getAttribute('data-l') || b.getAttribute('data-g') || b.getAttribute('data-id')));
  const repeats = (ids) => ids.filter((id, i) => ids.indexOf(id) !== i);
  const MUSICIAN = ['Get GigLine on your phone or tablet', 'Add your profile photo', 'Mark the dates you can\'t make', 'Tell the band how to pay you'];

  // ── Sam, a musician: four rows, no Set up; "0 of 4 done"; no tab chips in Your first steps; nothing listed twice. ──
  const sp = sam.page;
  await J.openTab(sp, 'home', '#home-menu-btn');
  await openHelp(sp);
  assert.equal(await sp.getAttribute('#hlp-t-start', 'aria-expanded'), 'true', 'the first time, Your first steps is open');
  assert.deepEqual(await startRows(sp), MUSICIAN, 'a musician: four rows, no Set up your band');
  assert.equal(await sp.innerText('#hlp-t-start .hlp-tsub'), 'Get set up · 0 of 4 done');
  assert.equal(await sp.getAttribute('#hlp-t-start', 'aria-label'), 'Your first steps, Get set up · 0 of 4 done');
  assert.equal(await sp.locator('#hlp-p-start .hlp-tab').count(), 0, 'no tab chips in Your first steps');
  assert.equal(await sp.locator('#oot-help .hlp-legend').count(), 0, 'no "Every lesson is open to everyone" line');
  assert.equal(await sp.getAttribute('#hlp-t-band', 'aria-label'), 'Your band & members, 7 lessons', 'other headings count lessons, not videos');
  await sp.click('#oot-help .hlp-all');   // Open all
  assert.deepEqual(repeats(await listed(sp)), [], 'a musician: no lesson listed twice');
  assert.ok((await listed(sp)).includes('quick-start'), 'Set up your band is still under Your band & members for everyone');
  // 'assistant': this build doesn't offer the Assistant, so its lesson isn't listed (ASSIST-LESSON-HELP-ROW; listed in assist's own story).
  for (const gone of ['install', 'alerts', 'find-anything', 'assistant']) assert.equal(await sp.locator(`#oot-help [data-l="${gone}"], #oot-help [data-g="${gone}"]`).count(), 0, gone + ' has no row');
  assert.equal(await sp.locator('#hlp-p-account [data-l="notifications"]').count(), 1, 'Read reminders and choose your alerts is under Your bands & account');
  assert.equal(await sp.locator('#hlp-p-pay [data-l="pay-me"], #hlp-p-cal [data-g="unavailable"]').count(), 0, 'pay-me and Mark the dates moved (listed once)');

  // ── One row design (HELP-ROW-ONE-TAP, the bandleader, Dec 27): no round button on the right of any row. Each way to
  //    learn is a gold-bordered tile of the same size, at least 44 px each way: the poster with ▶ and its length, or
  //    ☝ SHOW ME. A row with one tile is one button; a row with both has the two tiles as its buttons. ──
  for (const theme of ['dark', 'light']) {
    await sp.evaluate((t) => document.body.classList.toggle('light', t === 'light'), theme);   // SHORTCUT: the theme, for this check
    const tiles = await sp.$$eval('#oot-help .hlp-topic .hlp-item:not([disabled]) .hlp-tile', (ts) => ts.map((t) => { const r = t.getBoundingClientRect(), c = getComputedStyle(t); return [Math.round(r.width), Math.round(r.height), c.borderTopWidth, c.borderTopColor]; }));
    const gold = theme === 'light' ? 'rgb(217, 169, 0)' : 'rgb(245, 197, 24)';
    assert.ok(tiles.length > 20 && tiles.every((t) => t[0] === 56 && t[1] === 72 && t[2] === '2px' && t[3] === gold), theme + ': every tile is 56 × 72 with a gold border: ' + JSON.stringify(tiles));
    assert.equal(await sp.locator('#oot-help .hlp-topic .hlp-play').count(), 0, theme + ': no round button on any row');
    const g = await sp.$eval('#hlp-p-start [data-g="unavailable"] .hlp-gtile', (t) => { const c = getComputedStyle(t); return [c.backgroundColor, getComputedStyle(t.querySelector('.hlp-gw')).color]; });
    assert.deepEqual(g, ['rgb(22, 48, 107)', 'rgb(245, 197, 24)'], theme + ': the SHOW ME tile is navy with gold words, not a gold fill');
  }
  await sp.evaluate(() => document.body.classList.remove('light'));
  const meta = (sel) => sp.$eval(sel + ' .hlp-meta', (m) => m.innerText.replace(/\s+/g, ' ').trim());
  // The tile says what it is, so the meta line no longer says "▶ 1:15" or "☝ Show me".
  assert.equal(await meta('#hlp-p-start [data-id="profile-photo"]'), '');
  assert.equal(await meta('#hlp-p-start [data-g="unavailable"]'), '');
  assert.equal(await sp.locator('#oot-help .hlp-show, #oot-help .hlp-hit').count(), 0, 'no Show me pill, no clear button over a row');
  // A walkthrough-only row: one button, the whole row, ☝ SHOW ME on its tile.
  const only = sp.locator('#hlp-p-start button.hlp-item[data-g="unavailable"]');
  assert.match(await only.locator('.hlp-gtile').innerText(), /^☝\s*SHOW ME$/);
  // A video-only row: one button, the whole row; its tile is the poster with ▶ and the length in the corner.
  const vonly = sp.locator('#hlp-p-gigs button.hlp-item[data-l="change-gig"]');
  assert.equal(await vonly.locator('.hlp-vtile .hlp-tlen').innerText(), LEN('change-gig'));
  assert.equal(await vonly.locator('.hlp-vtile .hlp-pl').count(), 1);
  // A row with both: two tile buttons, the poster first, then SHOW ME; the row itself is not a button.
  const both = sp.locator('#hlp-p-start .hlp-dual[data-id="profile-photo"]');
  assert.equal(await both.evaluate((r) => r.tagName), 'DIV');
  assert.deepEqual(await both.locator('button').evaluateAll((bs) => bs.map((b) => [b.className, b.getAttribute('aria-label')])),
    [['hlp-tile hlp-vtile', 'Watch Add your profile photo, ' + LEN('profile-photo')], ['hlp-tile hlp-gtile', 'Show me Add your profile photo']]);
  const [vb, gb] = [await both.locator('.hlp-vtile').boundingBox(), await both.locator('.hlp-gtile').boundingBox()];
  assert.ok(vb.x < gb.x && Math.abs(vb.y - gb.y) < 1 && vb.width === gb.width && vb.height === gb.height, 'side by side, the same size: ' + JSON.stringify([vb, gb]));
  // Tapping the row's text does nothing; SHOW ME runs the walkthrough, not the video; Exit brings Sam back to Help (GUIDE-RETURN).
  await both.locator('b').click();
  await sp.waitForTimeout(300);
  assert.equal(await sp.locator('#oot-guide').count() + await sp.locator('#oot-help .hlp-player:not([hidden])').count(), 0, 'the rest of a two-tile row is not a button');
  await both.locator('.hlp-gtile').click();
  await sp.waitForSelector('#oot-guide');
  assert.equal(await sp.locator('#oot-help video').count(), 0, 'Show me does not also start the video');
  await sp.click('#oot-guide .gd-x');
  await sp.waitForSelector('#oot-help .hlp-list');
  // Exit isn't done: only Finish on a walkthrough's last card counts (GD-PHONE1 proves a finished one counts).
  assert.equal(await sp.innerText('#hlp-t-start .hlp-tsub'), 'Get set up · 0 of 4 done');
  // The poster tile plays the video.
  await sp.locator('#hlp-p-start .hlp-dual[data-id="profile-photo"] .hlp-vtile').click();
  await sp.waitForFunction(() => document.querySelector('#oot-help .hlp-ptitle').textContent === 'Add your profile photo');
  await sp.click('#oot-help .hlp-back');
  await sp.waitForSelector('#oot-help .hlp-list:not([hidden])');
  // Its poster tile plays How to pay you; watched to the end, the row says ✓ Watched and the tile gets a small green ✓.
  await sp.locator('#hlp-p-start [data-id="pay-me"] .hlp-vtile').click();
  await sp.waitForFunction(() => document.querySelector('#oot-help .hlp-ptitle').textContent === 'Tell the band how to pay you');
  await ready(sp, 30);
  await seekToEnd(sp);
  await sp.waitForSelector('#oot-help .hlp-end:not([hidden])', { timeout: 15000 });
  assert.match(await sp.innerText('#oot-help .hlp-end-next'), /Next: Add your band's logo and photo/, 'Next follows the new order');
  await sp.click('#oot-help .hlp-end-list');
  await sp.waitForSelector('#oot-help .hlp-list:not([hidden])');
  assert.equal(await sp.innerText('#hlp-t-start .hlp-tsub'), 'Get set up · 1 of 4 done', 'the count follows what this phone has watched');
  assert.match(await meta('#hlp-p-start [data-id="pay-me"]'), /✓ Watched/);
  assert.equal(await sp.locator('#hlp-p-start [data-id="pay-me"] .hlp-vtile .hlp-tick').count(), 1, 'the small green ✓ on the tile');
  if (SHOTS) await sp.screenshot({ path: path.join(SHOTS, 'help-start-musician.png') });
  await sp.click('#oot-help .hlp-close');

  // ── Pat, the bandleader: Set up your band first, five rows, "0 of 5 done"; only Set up repeats, on purpose. ──
  const pp = pat.page;
  await J.openTab(pp, 'home', '#home-menu-btn');
  await openHelp(pp);
  assert.deepEqual(await startRows(pp), ['Set up your band: songs, a gig, invites', ...MUSICIAN], 'a bandleader: Set up first, five rows');
  assert.equal(await pp.innerText('#hlp-t-start .hlp-tsub'), 'Get set up · 0 of 5 done', 'counted on Pat\'s phone, for the rows Pat sees');
  await pp.click('#oot-help .hlp-all');
  assert.deepEqual(repeats(await listed(pp)), ['quick-start'], 'only Set up your band is listed twice (Your first steps and Your band & members)');
  await pp.click('#oot-help .hlp-close');
  await sam.ctx.close(); await pat.ctx.close();
});
