// Browser story TUT-S (VID-4c): the lesson "Build a timed setlist", as a bandleader does it.
// Pat's Harbor Street Band has five songs and a gig that needs a setlist. On Pat's phone: Setlists → the gig's
// Add setlist → name → Create setlist → Add songs → five songs in playing order → Add selected songs → close → the
// card says lengths are needed → Find missing times (from the songs' recordings) → the card shows songs and total
// playing time → ⋮ → Add set break → After Neon Tide → SET 2 divider.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/build-setlist/ and tutorials/.
//
// Demo data only: The Tidewaters, their songs, recordings and lengths are made up.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube is answered by the test (page.route) with made-up recordings and lengths; the search key is injected;
//   - off camera, through the app's own screens: the songs (Quick paste with "Also find a YouTube recording for each")
//     and the gig (Calendar);
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - footage only: tap rings and the gold outline (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, fakeYouTube, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('build-setlist');
const BAND = 'Harbor Street Band';
const GIG = 'Pier Street Social';
const SET = 'Pier Street Social set';
const ART = 'The Tidewaters';
// Playing order, each with its made-up recording's length.
const SONGS = [['Harbor Lights', 'PT4M12S', '4:12'], ['Neon Tide', 'PT4M14S', '4:14'], ['Last Ferry Home', 'PT4M05S', '4:05'], ['Saltwater Shuffle', 'PT3M29S', '3:29'], ['Pier Street Stomp', 'PT3M02S', '3:02']];
const TOTAL = '19:02';
const YT = SONGS.map(([t, len], i) => ({ match: t, list: [{ id: ('Tide' + t.replace(/\W/g, '')).slice(0, 9) + String(i).padStart(2, '0'), yt: ART + ' - ' + t + ' (Official Audio)', channel: 'Tidewaters Official', len, hue: 40 + i * 60, label: t }] }));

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

test('TUT-S Build a timed setlist: from the gig that needs one, five songs in playing order, Find missing times, total playing time, a set break', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const pat = await J.phone('TUTS-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  await fakeYouTube(pat.ctx, YT);
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));

  // Off camera: the band, its songs (each with a recording) and the gig.
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'Quick paste' }).first().click();
  await p.fill('#import-songs-textarea', SONGS.map(([t]) => t + ' - ' + ART).join('\n'));
  await p.click('#import-songs-preview-btn'); await p.check('#import-songs-lookup'); await p.click('#import-songs-commit-btn');
  await waitForToast(p, (t) => t.text.startsWith('Found recordings for 5 songs'), 30000);
  const d = new Date(Date.now() + 9 * 864e5), now = new Date();
  await J.addGig(p, { months: (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth(), day: d.getDate(), name: GIG, venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#sll');
  await p.waitForSelector('#sll .oot-needsl .nsl-row');

  // On camera.
  if (RECORD) await p.waitForTimeout(800);
  const g = R.seg.start(pat, 'pat');
  R.say(pat, 'need');
  const need = p.locator('#sll .oot-needsl .nsl-row', { hasText: GIG });
  assert.match(flat(await need.innerText()), new RegExp(GIG + ' · Needs setlist Add setlist'));
  await R.show(pat, need, 0.5);
  await R.tap(pat, need.locator('.nsl-add'), 'Add setlist', 0.95);
  await p.waitForSelector('#r636-setlist-name');
  assert.match(await p.$eval('#r636-setlist-gig', (s) => s.options[s.selectedIndex].textContent), new RegExp(GIG), 'the gig is preselected');
  await R.settle();
  R.say(pat, 'create');
  await R.show(pat, p.locator('#r636-setlist-gig'), 0.3);
  await R.type(pat, '#r636-setlist-name', SET);
  await R.tap(pat, '#r636-create-save', 'Create setlist', 0.95);
  await p.waitForSelector('#r639-empty-add-songs', { state: 'visible', timeout: 15000 });
  await R.settle();
  R.say(pat, 'add');
  await R.tap(pat, '#r639-empty-add-songs', 'Add songs', 0.9);
  await p.waitForSelector('#song-picker #picker-list > div');
  await R.settle();
  for (const [i, [t]] of SONGS.entries()) {
    R.say(pat, 'pick' + (i + 1));
    await R.quick(pat, p.locator('#picker-list > div', { hasText: t }).first());
  }
  await R.settle();
  R.say(pat, 'addsel');
  await R.tap(pat, '#song-picker button.sb', 'Add selected songs', 0.95);
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 5, null, { timeout: 10000 });
  const rows = await p.locator('#ssl .sr').allInnerTexts();
  SONGS.forEach(([t], i) => assert.ok(rows[i].includes(t), 'the playing order is the order tapped: ' + (i + 1) + '. ' + t));
  await R.settle();
  R.say(pat, 'order');
  await R.quick(pat, p.locator('.setlist-edit-x-r886'));
  await J.openTab(p, 'sets', '#sll');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor();
  assert.match(flat(await card.innerText()), /5 songs · lengths needed/);
  await R.settle();
  R.say(pat, 'card');
  await R.quick(pat, card);
  const ft = p.locator('.sl-findtimes').first();
  await ft.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'times');
  await R.tap(pat, ft, 'Find missing lengths', 0.9);
  await p.waitForFunction(() => /Found 5 of 5/.test((document.querySelector('#oot-findtimes .ft-sum') || {}).textContent || ''), null, { timeout: 20000 });
  await R.settle();
  R.say(pat, 'found');
  await R.show(pat, p.locator('#oot-findtimes .ft-sum'), 0.99);
  await R.settle();
  R.say(pat, 'total');
  await R.quick(pat, p.locator('#oot-findtimes .ft-close'));
  const head = p.locator('#sll').getByText(new RegExp('5 songs · ' + TOTAL)).first();
  await head.waitFor({ timeout: 10000 });
  await R.settle();
  R.say(pat, 'total2');
  await R.show(pat, head, 0.95);
  await R.settle();
  R.say(pat, 'brk');
  await R.quick(pat, p.locator('.setlist-expanded-kebab').first());
  const sb = p.locator('button.songs-sheet-btn', { hasText: 'Add set break' });
  await sb.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'brk2');
  await R.tap(pat, sb, 'Add set break', 0.75, sb.locator('.songs-sheet-btn-label'));
  const after = p.locator('#oot-breakpick .bp-song', { hasText: 'After Neon Tide' });
  await after.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(pat, 'brk3');
  await R.quick(pat, after);
  await waitForToast(p, (t) => t.text === 'Set 2 starts after Neon Tide');
  await R.settle();
  R.say(pat, 'done');
  const brk = p.locator('#sll').getByText(/^SET 2$/).first();
  await brk.waitFor({ timeout: 10000 });
  await R.show(pat, brk, 0.9);
  await R.settle();
  // The closing tip, over the setlist's own menu: Reorder songs is in it.
  R.say(pat, 'later');
  await R.quick(pat, p.locator('.setlist-expanded-kebab').first());
  await R.closing(pat, 'later2', p.locator('button.songs-sheet-btn', { hasText: 'Reorder songs' }));
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // What it left behind: one setlist linked to the gig, in playing order with a break, every song timed.
  const sets = Object.values(await listDocs(testEnv, `bands/${B}/setlists`));
  assert.equal(sets.length, 1);
  const lib = Object.values(await listDocs(testEnv, `bands/${B}/library`));
  const names = sets[0].songs.map((x) => x.divider ? x.t : (lib.find((l) => String(l.id) === String(x.libId)) || {}).title);
  assert.deepEqual(names, ['Harbor Lights', 'Neon Tide', 'Set 2', 'Last Ferry Home', 'Saltwater Shuffle', 'Pier Street Stomp']);
  assert.ok(sets[0].linkedGigId, 'linked to the gig');
  assert.deepEqual(SONGS.map(([t]) => lib.find((l) => l.title === t).dur), SONGS.map((s) => s[2]), 'every song has its length');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');

  const v = RECORD ? await p.video().path() : null;
  await pat.ctx.close();
  if (RECORD) cut(L, { pat: v }, R.cues, R.segs);
});
