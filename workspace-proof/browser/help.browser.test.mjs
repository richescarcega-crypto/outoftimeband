// Browser story HELP1 (VID-1): a musician finds the tutorials. Home ⋮ → Help & tutorials lists Watch the overview
// first, then the lessons in Rich's order (ones not recorded yet say Coming soon and can't be opened); a lesson plays
// in the app with English captions on; ‹ Tutorials, ✕, phone Back and video completion return to the list.
// ✕ on the list closes Help.
//
// Shortcuts: the account and band are made through the app's own sign-up in the emulator; the clip's playback is
// read from the <video> element (currentTime, its captions track's cues) through page.evaluate.
// The test server does not support byte ranges, so use a seekable copy of the same clip to reach its actual end.
// page.goBack() acts as the phone's Back.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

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

test('HELP1 Help & tutorials: playable lessons with captions, return to the list on close, finish and phone Back', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('HELP1', [], null, CTX);
  const page = s.page;
  await J.startBand(s, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-overview');
  assert.equal(await page.locator('#oot-help .hlp-list .hlp-item').first().locator('b').innerText(), 'Watch the overview', 'the overview comes first');
  // Topics: only those with a playable lesson, each closed at first, announced as closed.
  const topics = await page.$$eval('#oot-help .hlp-topic', (ts) => ts.map((t) => ({ t: t.querySelector('.hlp-ttl').textContent, exp: t.querySelector('.hlp-tbtn').getAttribute('aria-expanded'), hidden: t.querySelector('.hlp-panel').hidden })));
  // The overview leads; both setup lessons are full cards and aren't repeated inside Start here.
  const top = await page.$$eval('#oot-help .hlp-list > .hlp-item', (bs) => bs.map((b) => b.querySelector('b').textContent));
  assert.deepEqual(top, ['Watch the overview', 'Create your band & invite your musicians', 'Got an invite? Join your band']);
  const styles = await page.evaluate(() => {
    const read = q => [...document.querySelectorAll(q)].map(el => {
      const s = getComputedStyle(el);
      return [s.backgroundColor, s.backgroundImage, s.borderRadius, el.offsetHeight];
    });
    const old = document.body.classList.contains('light');
    const result = [false, true].map(light => {
      document.body.classList.toggle('light', light);
      return { setup: read('#oot-help .hlp-setup'), overview: read('#oot-help .hlp-overview')[0] };
    });
    document.body.classList.toggle('light', old);
    return result;
  });
  for (const { setup, overview } of styles) {
    assert.equal(setup.length, 2);
    assert.deepEqual(setup[0], setup[1], 'create and join use matching cards');
    assert.notEqual(overview[1], setup[0][1], 'the overview has its own prominent treatment');
    assert.ok(overview[3] > setup[0][3], 'the overview is visually larger');
  }
  assert.deepEqual(topics, [{ t: 'Start here', exp: 'false', hidden: true }, { t: 'Songs & setlists', exp: 'false', hidden: true }, { t: 'Gigs, rehearsals & calendars', exp: 'false', hidden: true }, { t: 'Chat, flyers & sharing', exp: 'false', hidden: true }, { t: 'Members, contacts & pay', exp: 'false', hidden: true }], 'a topic is listed only once it has a playable lesson of its own, closed at first');
  // Every listed lesson plays (its video and captions are in the build); unrecorded lessons aren't listed.
  const plan = await page.evaluate(() => [OOT_TUTORIALS.overview].concat(...OOT_TUTORIALS.topics.map((t) => t.lessons)));
  const listed = await page.$$eval('#oot-help .hlp-item', (bs) => bs.map((b) => ({ t: b.querySelector('b').textContent, ready: !b.disabled })));
  for (const l of plan) {
    const row = listed.find((x) => x.t === l.title);
    if (l.file) { for (const ext of ['.mp4', '.vtt']) assert.ok(fs.existsSync(path.join(REPO_ROOT, l.file + ext)), l.file + ext + ' is in the build'); assert.ok(row && row.ready, l.title + ' is listed and plays'); }
    else assert.ok(!row, l.title + ' (not recorded) is not listed');
  }
  await page.click('#oot-help .hlp-overview');
  await page.waitForFunction(() => {
    const v = document.querySelector('#oot-help video');
    return v && v.readyState >= 1 && v.duration >= 130 && v.duration < 180 && v.textTracks[0]?.cues?.length;
  }, null, { timeout: 15000 });
  assert.match(await page.evaluate(() => Array.from(document.querySelector('#oot-help video').textTracks[0].cues)
    .slice(0, 4).map(c => c.text).join(' ').replace(/\s+/g, ' ')), /Where.s the setlist\? Who can make rehearsal\?/);
  // TUT-FIT (Rich, Dec 9): the playing lesson fits one phone screen with nothing to scroll, Galaxy, iPhone and a short phone.
  const vp0 = page.viewportSize();
  for (const [w, h] of [[360, 780], [390, 844], [375, 667]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(250);
    const fit = await page.evaluate(() => { const c = document.querySelector('#oot-help .hlp-card'), v = document.querySelector('#oot-help video'), r = c.getBoundingClientRect(), n = document.querySelector('#oot-help .hlp-next'); return { top: r.top, bottom: r.bottom, vh: innerHeight, scroll: c.scrollHeight - c.clientHeight, video: v.getBoundingClientRect().height, next: n.hidden ? 0 : n.getBoundingClientRect().bottom }; });
    assert.ok(fit.top >= 0 && fit.bottom <= fit.vh && fit.scroll <= 1 && fit.next <= fit.vh, `${w}×${h}: the lesson fits the screen ${JSON.stringify(fit)}`);
    assert.ok(fit.video >= h * 0.5, `${w}×${h}: the video gets most of the screen (${fit.video}px)`);
  }
  await page.setViewportSize(vp0);
  await page.click('#oot-help .hlp-back');

  // The approved lesson plays here with captions showing.
  await page.locator('#oot-help .hlp-lead').click();
  await page.waitForSelector('#oot-help .hlp-player:not([hidden]) video');
  assert.equal(await page.innerText('#oot-help .hlp-ptitle'), 'Create your band & invite your musicians');
  await page.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v && v.readyState >= 1 && v.duration > 60; }, null, { timeout: 15000 });
  await page.evaluate(() => { const v = document.querySelector('#oot-help video'); v.muted = true; return v.play().catch(() => {}); });
  await page.waitForFunction(() => document.querySelector('#oot-help video').currentTime > 1, null, { timeout: 15000 });
  const tr = await page.evaluate(() => { const t = document.querySelector('#oot-help video').textTracks[0]; return { kind: t.kind, lang: t.language, mode: t.mode, cues: t.cues ? t.cues.length : 0, first: t.cues && t.cues.length ? t.cues[0].text : '' }; });
  assert.deepEqual([tr.kind, tr.lang, tr.mode], ['captions', 'en', 'showing'], 'captions on by default');
  assert.ok(tr.cues >= 10, 'the captions loaded: ' + tr.cues + ' cues');
  assert.match(tr.first, /Before you start, have your band's name ready/);

  // The player's ✕ returns to the list and unloads the clip.
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  assert.equal(await page.locator('#oot-help video source').count(), 0, 'the player close unloads the clip without exiting tutorials');
  // Got an invite? Join your band › plays the musicians' lesson, with its own captions.
  await page.click('#oot-help .hlp-join');
  await page.waitForSelector('#oot-help .hlp-player:not([hidden]) video');
  assert.equal(await page.innerText('#oot-help .hlp-ptitle'), 'Got an invite? Join your band');
  await page.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v && v.readyState >= 1 && v.duration > 30; }, null, { timeout: 15000 });
  await page.evaluate(() => { const v = document.querySelector('#oot-help video'); v.muted = true; return v.play().catch(() => {}); });
  await page.waitForFunction(() => { const t = document.querySelector('#oot-help video').textTracks[0]; return t && t.cues && t.cues.length > 0; }, null, { timeout: 15000 });
  assert.match(await page.evaluate(() => document.querySelector('#oot-help video').textTracks[0].cues[0].text), /Here's Ed's phone/);
  await page.click('#oot-help .hlp-back');
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  // Songs & setlists → its recorded lessons; Find the right recording and lyrics plays with its own captions.
  await page.locator('#oot-help .hlp-topic', { hasText: 'Songs & setlists' }).locator('.hlp-tbtn').click();
  assert.deepEqual(await page.$$eval('#oot-help .hlp-panel:not([hidden]) .hlp-item b', (bs) => bs.map((b) => b.textContent)), ['Propose a song', 'Find the right recording and lyrics', 'Build a timed setlist', 'Share your setlist'], 'only the recorded lessons are listed');
  await page.locator('#oot-help .hlp-panel:not([hidden]) .hlp-item', { hasText: 'Find the right recording and lyrics' }).click();
  await page.waitForSelector('#oot-help .hlp-player:not([hidden]) video');
  assert.equal(await page.innerText('#oot-help .hlp-ptitle'), 'Find the right recording and lyrics');
  await page.waitForFunction(() => { const v = document.querySelector('#oot-help video'); return v && v.readyState >= 1 && v.duration > 60; }, null, { timeout: 15000 });
  await page.evaluate(() => { const v = document.querySelector('#oot-help video'); v.muted = true; return v.play().catch(() => {}); });
  await page.waitForFunction(() => { const t = document.querySelector('#oot-help video').textTracks[0]; return t && t.cues && t.cues.length > 0; }, null, { timeout: 15000 });
  assert.match(await page.evaluate(() => document.querySelector('#oot-help video').textTracks[0].cues[0].text), /Adding a song\? Let the app find the details/);
  await page.evaluate(async () => {
    const v = document.querySelector('#oot-help video');
    const file = await fetch(v.currentSrc);
    if (!file.ok) throw new Error('Could not fetch tutorial for the end-of-video check');
    const clip = URL.createObjectURL(await file.blob());
    v.addEventListener('ended', () => URL.revokeObjectURL(clip), { once: true });
    await new Promise((resolve, reject) => {
      v.addEventListener('loadedmetadata', resolve, { once: true });
      v.addEventListener('error', () => reject(v.error), { once: true });
      v.src = clip;
    });
    v.currentTime = v.duration - 0.35;
    await v.play();
  });
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  assert.equal(await page.locator('#hlp-t-songs').getAttribute('aria-expanded'), 'true', 'finishing a video keeps the topic open');
  await page.locator('#hlp-p-songs [data-l="build-setlist"]').click();
  await page.waitForSelector('#oot-help .hlp-player:not([hidden]) video');
  assert.equal(await page.innerText('#oot-help .hlp-ptitle'), 'Build a timed setlist');
  await page.goBack({ waitUntil: 'commit', timeout: 10000 });
  await page.waitForSelector('#oot-help .hlp-list:not([hidden])');
  assert.equal(await page.locator('#hlp-t-songs').getAttribute('aria-expanded'), 'true', 'phone Back keeps the topic open');
  // Gigs, rehearsals & calendars → Book or change a gig, Find a rehearsal date everyone can make, It's gig day.
  await page.locator('#oot-help .hlp-topic', { hasText: 'Gigs, rehearsals & calendars' }).locator('.hlp-tbtn').click();
  assert.deepEqual(await page.$$eval('#oot-help .hlp-panel:not([hidden]) .hlp-item b', (bs) => bs.map((b) => b.textContent)), ['Book or change a gig', 'Find a rehearsal date everyone can make', 'Share a rehearsal or save it to your calendar', 'It\'s gig day — what do I open?']);
  await page.locator('#oot-help .hlp-panel:not([hidden]) .hlp-item', { hasText: 'Share a rehearsal or save it to your calendar' }).click();
  await page.waitForFunction(() => {
    const v = document.querySelector('#oot-help video');
    const captions = v && v.textTracks[0];
    return v && v.readyState >= 1 && v.duration > 0 && captions && captions.cues && captions.cues.length > 0;
  }, null, { timeout: 15000 });
  assert.match(await page.evaluate(() => document.querySelector('#oot-help video').textTracks[0].cues[0].text), /tap the date of your rehearsal/);
  await page.click('#oot-help .hlp-back');
  // Chat, flyers & sharing → Band chat and direct messages, Make and share a gig flyer.
  await page.locator('#oot-help .hlp-topic', { hasText: 'Gigs, rehearsals & calendars' }).locator('.hlp-tbtn').click();
  await page.locator('#oot-help .hlp-topic', { hasText: 'Chat, flyers & sharing' }).locator('.hlp-tbtn').click();
  assert.deepEqual(await page.$$eval('#oot-help .hlp-panel:not([hidden]) .hlp-item b', (bs) => bs.map((b) => b.textContent)), ['Band chat and direct messages', 'Make and share a gig flyer']);
  // Members, contacts & pay → Members, invitations and roles; Gig pay and band contacts.
  await page.locator('#oot-help .hlp-topic', { hasText: 'Members, contacts & pay' }).locator('.hlp-tbtn').click();
  assert.deepEqual(await page.$$eval('#oot-help .hlp-panel:not([hidden]) .hlp-item b', (bs) => bs.map((b) => b.textContent)), ['Members, invitations and roles', 'Gig pay and band contacts']);
  await page.click('#oot-help .hlp-close');
  await page.waitForSelector('#oot-help', { state: 'detached' });

  // The development preview (SHORTCUT: the preview flag set with page.evaluate) lists the planned lessons too, so the
  // topics can be checked before they have videos: five, closed at first, one open at a time, announced to screen readers.
  await page.evaluate(() => { window.OOT_HELP_SHOW_PLANNED = true; try { sessionStorage.removeItem('oot_help_place'); } catch (e) {} });
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-topic');
  assert.deepEqual(await page.$$eval('#oot-help .hlp-list > .hlp-item b', (els) => els.map((e) => e.textContent)), ['Watch the overview', 'Create your band & invite your musicians', 'Got an invite? Join your band']);
  const ttl = await page.$$eval('#oot-help .hlp-topic', (ts) => ts.map((t) => [t.querySelector('.hlp-ttl').textContent, t.querySelector('.hlp-tbtn').getAttribute('aria-expanded')]));
  assert.deepEqual(ttl, [['Start here', 'false'], ['Songs & setlists', 'false'], ['Gigs, rehearsals & calendars', 'false'], ['Chat, flyers & sharing', 'false'], ['Members, contacts & pay', 'false']]);
  const t = (name) => page.locator('#oot-help .hlp-topic', { hasText: name }).locator('.hlp-tbtn');
  await t('Songs & setlists').click();
  assert.equal(await t('Songs & setlists').getAttribute('aria-expanded'), 'true');
  assert.deepEqual(await page.$$eval('#oot-help .hlp-panel:not([hidden]) .hlp-item b', (bs) => bs.map((b) => b.textContent)), ['Propose a song', 'Find the right recording and lyrics', 'Manage the song library', 'Build a timed setlist', 'Share your setlist']);
  await t('Gigs, rehearsals & calendars').click();
  assert.equal(await t('Songs & setlists').getAttribute('aria-expanded'), 'false', 'one topic open at a time');
  assert.equal(await page.locator('#oot-help .hlp-panel:not([hidden])').count(), 1);
  await t('Gigs, rehearsals & calendars').click();
  assert.equal(await page.locator('#oot-help .hlp-panel:not([hidden])').count(), 0, 'tapping the open topic closes it');
  await page.click('#oot-help .hlp-close');
  await s.ctx.close();
});
