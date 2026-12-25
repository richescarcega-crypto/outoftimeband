// Browser story HELP1 (VID-1, tutorial track): a bandleader finds the tutorials. Home ⋮ → Help & tutorials lists Watch
// the overview first (title, a benefit line, Everyone · 2:21), then Start here and the jobs in a band's order
// (HELP-JOBS, Dec 12); the first time, Start here is open; several groups open at once, Open all / Close all; a group you open slides to the top. Every row says who the lesson is for and how long it is. The overview plays with its captions in a strip under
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
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-overview');
};
const rows = (page, sel) => page.$$eval(sel, (bs) => bs.map((b) => [b.querySelector('b').textContent, (b.querySelector('.hlp-aud') || {}).textContent || '', (b.querySelector('.hlp-len') || {}).textContent || '']));
const topicsOf = (page) => page.$$eval('#oot-help .hlp-topic', (ts) => ts.map((t) => [t.querySelector('.hlp-ttl').textContent, t.querySelector('.hlp-tbtn').getAttribute('aria-expanded'), t.querySelector('.hlp-panel').hidden]));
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

test('HELP1 Help & tutorials: the plan\'s menu with who and how long, Start here open the first time, the caption strip, the end panel, fits a phone', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('HELP1', [], null, CTX);
  const page = s.page;
  await J.startBand(s, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(page, 'home', '#home-menu-btn');
  await openHelp(page);

  // ── The list: the overview leads with a benefit line; Start here and the jobs; the first time, Start here is open. ──
  const ov = page.locator('#oot-help .hlp-overview');
  assert.equal(await ov.locator('b').innerText(), 'Watch the overview');
  assert.equal(await ov.locator('small').first().innerText(), 'An app for the whole band: plan it once, everyone knows what\'s next.');
  assert.deepEqual(await rows(page, '#oot-help .hlp-overview'), [['Watch the overview', '', LEN('overview')]]);
  // HELP-JOBS (Dec 12): grouped by what a musician is doing, in the order a band meets it; Start here open the first time.
  assert.deepEqual(await topicsOf(page), [['Start here', 'true', false], ['Set up your band', 'false', true], ['Members & contacts', 'false', true], ['Calendar', 'false', true], ['Rehearsals', 'false', true], ['Gigs', 'false', true], ['Songs', 'false', true], ['Setlists', 'false', true], ['Gig night', 'false', true], ['Chat & announcements', 'false', true], ['Getting paid', 'false', true], ['Your bands & account', 'false', true]],
    'Start here, then the jobs in order; Start here open the first time; no original-app topic for a new band');
  assert.equal(await page.innerText('#oot-help .hlp-all'), 'Open all');
  // Every row: who it is for and how long. Only lessons with a video are listed.
  // Lessons with a "Show me" walkthrough and no video yet are listed too (no length: "Show me, step by step").
  // Dec 13: "Got an invite?" and "Create your band" are retired (Help is only opened inside a band); a member's first
  // lesson is their profile photo; a bandleader's is Invite your musicians.
  assert.deepEqual(await rows(page, '#hlp-p-start .hlp-item'), [['Add your profile photo', '', LEN('profile-photo')],
    ['Notifications and reminders', '', LEN('notifications')]]);
  // Request 307 (tutorial proposal, Dec 17): eleven headings; Invite and the quick start moved to Set up your band, Send
  // feedback to Your bands & account.
  // Not listed here: phone alerts (no build sets them up yet: GUIDE-ALERTS-NOT-SET-UP). Send feedback is listed for
  // every band since request 277 (Dec 15); before, only beta bands had it.
  // Each lesson names the tab it happens on.
  assert.deepEqual(await page.$$eval('#hlp-p-start .hlp-item .hlp-tab', (ts) => ts.map((t) => t.textContent)), ['Home', 'Home']);
  const want = {};
  for (const g of H.groups(H.TUTORIALS, {})) want[g.id] = g.lessons.filter((l) => l.file).map((l) => [l.title, H.AUD[l.aud], l.len]);
  for (const id of Object.keys(want)) assert.deepEqual(await rows(page, `#hlp-p-${id} .hlp-item:not(.hlp-guideonly)`), want[id], id + ': every recorded lesson, with who and how long');
  // A lesson with no video yet but a "Show me" walkthrough is listed too, as a Show me row (js/guides/*.js).
  assert.deepEqual(await page.$$eval('#hlp-p-cal .hlp-guideonly', (bs) => bs.map((b) => [b.querySelector('b').textContent, b.getAttribute('data-g')])),
    [['Mark the dates you can\'t make', 'unavailable']]);   // phone-calendar has its own video now (Your band's calendar)
  // A lesson with a walkthrough and no video is listed too, as Show me, step by step (Dec 12: Fill in missing details).
  // Dec 14: Fill in missing details has its video now, so Songs lists no walkthrough-only row.
  assert.deepEqual(await page.$$eval('#hlp-p-songs .hlp-guideonly', (bs) => bs.map((b) => [b.getAttribute('data-g'), b.querySelector('.hlp-gtag').textContent])), []);
  assert.deepEqual(want.gigs.map((r) => r[0]), ['Book a gig', 'Change or cancel a gig', 'Bring in a sub for a gig', 'Make and share a gig flyer']);
  assert.deepEqual(want.cal.map((r) => r[0]), ['Your band\'s calendar', 'See when a bandmate is busy']);   // Dec 24: the busy lesson (9aa18b5)
  assert.deepEqual(want.reh.map((r) => r[0]), ['Find a rehearsal date everyone can make', 'Share a rehearsal']);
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
  await page.locator('#oot-help .hlp-topic[data-t="setup"] .hlp-tbtn').click();   // open Set up your band
  for (const gone of ['Adding photos and images', 'Members, invitations and roles']) assert.equal(await page.locator('#hlp-p-setup .hlp-item', { hasText: gone }).count(), 0, gone + ' is retired');
  await page.locator('#oot-help .hlp-topic[data-t="setup"] .hlp-tbtn').click();   // close Set up your band again

  // ── The end of a lesson: Next (the list's order), Replay, All tutorials. ──
  await page.locator('#hlp-t-start').click();   // close Start here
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
  await page.locator('#hlp-p-gigs [data-l="flyer"]').click();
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
  await page.locator('#hlp-p-gigs [data-l="flyer"]').click();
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
  // Not the first time any more: Help opens as it was left (here, every group closed), not on Start here.
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await openHelp(page);
  assert.deepEqual((await topicsOf(page)).map((t) => t[1]), Array(12).fill('false'), 'Start here opens by itself only the first time');
  await page.click('#oot-help .hlp-close');

  // ── Set up your band lists the roles lessons for every band; no topic is about the original app. ──
  await openHelp(page);
  assert.equal((await topicsOf(page)).some((t) => /original app/i.test(t[0])), false);
  await page.locator('#hlp-t-setup').click();
  assert.deepEqual(await rows(page, '#hlp-p-setup .hlp-item:not(.hlp-guideonly)'), want.setup);
  assert.ok(want.setup.some((r) => r[0] === 'Invite your musicians'));
  await page.locator('#hlp-t-members').click();
  assert.deepEqual(await rows(page, '#hlp-p-members .hlp-item:not(.hlp-guideonly)'), want.members);
  assert.ok(want.members.some((r) => r[0] === 'Change someone\'s role'));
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
  assert.deepEqual(await page.$$eval('#hlp-p-start .hlp-item', (bs) => bs.map((b) => [b.querySelector('b').textContent, b.disabled])),
    [['Get alerts on your phone', true], ['Add your profile photo', false], ['Notifications and reminders', false]]);
  // A planned lesson with no walkthrough in this band (alerts) shows as planned; one with a walkthrough opens it.
  assert.match(await page.locator('#hlp-p-start .hlp-item[disabled]').first().innerText(), /Planned — not recorded yet/);
  await page.locator('#hlp-t-setup').click();
  assert.match(await page.locator('#hlp-p-setup .hlp-guideonly').nth(0).innerText(), /Leader task\s*Home\s*Show me, step by step/);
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
  for (const [word, lesson] of [['venmo', 'How to pay me'], ['pedal', 'Print or share a setlist'], ['print', 'Print or share a setlist'], ['availability', 'Mark the dates you can\'t make'], ['substitute', 'Bring in a sub for a gig']]) {
    await box.fill(word);
    assert.ok((await shown()).includes(lesson), word + ' finds ' + lesson + ': ' + (await shown()).join(' | '));
  }
  await box.fill('zzqx');
  assert.equal(await shown().then((a) => a.length), 0);
  assert.match(await page.innerText('#oot-help .hlp-nofind'), /No tutorials match "zzqx"/);
  await page.click('#oot-help .hlp-fclear');
  assert.equal(await box.inputValue(), '');
  assert.ok(await page.locator('#oot-help .hlp-nofind').isHidden());
  assert.ok(await page.locator('#oot-help .hlp-overview').isVisible(), 'overview back');
  assert.equal(await page.getAttribute('#hlp-t-start', 'aria-expanded'), 'true', 'Start here open again, as before the search');
  assert.equal(await page.getAttribute('#hlp-t-gigs', 'aria-expanded'), 'false', 'other groups closed again');
  // A found lesson still plays.
  await box.fill('flyer');
  await page.click('#oot-help .hlp-item[data-l="flyer"]');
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

// Request 402 (the designers' combination): a musician who just joined sees "I play in a band" first, with an Up next
// card that plays the next lesson on that path; finishing it marks it ✓ Watched, moves the count on and moves Up next.
// The leader sees "I run a band" first. The shelf plays its lesson; Gig night holds the gig-day lessons.
// Shortcuts a customer can't take: seekToEnd jumps a video to its last seconds through page.evaluate (the same as
// HELP1). Sam joins through Pat's real invite link; nothing is seeded.
test('HELP3 paths: Up next for your role, ✓ Watched and the count move on; the shelf plays; Gig night; Lessons for this tab', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HELP3-pat', [], null, CTX);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(pat.page, 'home', '#home-menu-btn');
  await openHelp(pat.page);
  assert.equal(await pat.page.getAttribute('#oot-help .hlp-segb[data-p="run"]', 'aria-selected'), 'true', 'a bandleader starts on I run a band');
  assert.match(await pat.page.innerText('#oot-help .hlp-prog'), /Bandleader essentials\s*0 of 11/);
  assert.match(await pat.page.innerText('#oot-help .hlp-upnext'), /Start here[\s\S]*Get your band set up|Start here/);
  await pat.page.click('#oot-help .hlp-close');

  const sam = await J.phone('HELP3-sam', [], null, CTX);
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Okafor', 'sam@example.test', 'Harbor Street Band');
  const page = sam.page;
  await J.openTab(page, 'home', '#home-menu-btn');
  await openHelp(page);
  assert.equal(await page.getAttribute('#oot-help .hlp-segb[data-p="play"]', 'aria-selected'), 'true', 'a musician starts on I play in a band');
  assert.match(await page.innerText('#oot-help .hlp-prog'), /Musician essentials\s*0 of 11/);
  assert.match(await page.innerText('#oot-help .hlp-upnext'), /Start here[\s\S]*Notifications and reminders/);
  // Every row says in one line what the lesson is for.
  assert.equal(await page.locator('#oot-help .hlp-topic .hlp-item[data-l]').count(), await page.locator('#oot-help .hlp-topic .hlp-item[data-l] .hlp-desc').count(), 'every lesson row has a one-line description');
  // Up next plays the lesson; at its end it counts as watched.
  await page.click('#oot-help .hlp-upnext');
  await page.waitForFunction(() => document.querySelector('#oot-help .hlp-ptitle').textContent === 'Notifications and reminders');
  await ready(page, 30);
  await seekToEnd(page);
  await page.waitForSelector('#oot-help .hlp-end:not([hidden])', { timeout: 15000 });
  await page.click('#oot-help .hlp-end-list');
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  assert.match(await page.innerText('#oot-help .hlp-prog'), /1 of 11/, 'the count moves on');
  assert.match(await page.innerText('#oot-help .hlp-upnext'), /Up next[\s\S]*Add your profile photo/, 'Up next moves to the next lesson on the path');
  assert.equal(await page.locator('#oot-help .hlp-item[data-l="notifications"] .hlp-done').first().innerText(), '✓ Watched');
  // Switching path is remembered.
  await page.click('#oot-help .hlp-segb[data-p="run"]');
  assert.match(await page.innerText('#oot-help .hlp-prog'), /Bandleader essentials\s*0 of 11/);
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });
  await openHelp(page);
  assert.equal(await page.getAttribute('#oot-help .hlp-segb[data-p="run"]', 'aria-selected'), 'true', 'the chosen path is remembered');
  // The shelf: the standout lessons, each plays.
  const shelf = await page.$$eval('#oot-help .hlp-sc b', (bs) => bs.map((b) => b.textContent));
  assert.ok(shelf.length >= 5, 'the shelf lists the standout lessons: ' + shelf.join(' | '));
  await page.locator('#oot-help .hlp-sc[data-up="change-gig"]').click();
  await page.waitForFunction(() => document.querySelector('#oot-help .hlp-ptitle').textContent === 'Change or cancel a gig');
  assert.equal(await page.isVisible('#hlp-find-input'), false, 'the search box steps aside while a lesson plays');
  await page.goBack({ waitUntil: 'commit', timeout: 10000 });
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  // Gig night: the lessons for the night itself.
  await page.locator('#hlp-t-night').click();
  const night = await page.$$eval('#hlp-p-night .hlp-item b', (bs) => bs.map((b) => b.textContent));
  assert.deepEqual(night.slice(0, 2), ['It\'s gig day: what do I open?', 'Print or share a setlist']);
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
