// Browser story TUT-S (TUT-RECUT lesson 12, Dec 12): "Build a timed setlist", in template 2, paced by
// tutorial-paced.mjs. Harbor Street Band has its five people, its logo and band photo, four songs (each with a
// recording, no length yet) and a gig on Saturday Dec 19 that needs a setlist. On Pat's phone: Setlists → the gig's
// Add setlist → name → Create setlist → Add songs → four songs in playing order → Add selected songs → Done → the card
// says lengths are needed → Find missing lengths (from the songs' recordings) → the card shows songs and total playing
// time → ⋮ (MENU-RULE line) → Add set break → After Midnight Ferry → SET 2 divider. One story (Dec 14): the setlist, songs and break
// the next three lessons send, change and share (tutorial-setlistband.mjs). Ends: "Next: Send the setlist to the band."
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/build-setlist/ and tutorials/.
//
// Demo data only: The Tidewaters, their songs, recordings and lengths are made up.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - YouTube is answered by the test (context.route) with made-up recordings and lengths; the search key is injected;
//   - off camera, through the app's own screens: the songs (Import or paste songs with "Also find a YouTube recording for each";
//     the list is filled in by the test) and the gig (Calendar);
//   - the invitation links are handed between phones by the test, off camera; Sam, Ed, Jo and Dana join on phones that
//     are closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - the details the import's check saved (lengths, BPM, lyrics pages) are cleared with the rules off, off camera, so the
//     lesson's Find missing lengths has blanks (request 327 made that check save as it goes);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { toastLine, toastTap, keepCut, scrollMenuThrough } from './tutorial-recut.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, fakeYouTube, flat, harborStreet, clockScript, CLOCK, CTX2, PIER } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('build-setlist', { v2: true });
const GIG = PIER.name;
// The setlist's name, the same in every setlist lesson (publish-, republish-, stage-setlist: tutorial-setlistband.mjs).
const SET = 'Pier Street Set';
const ART = 'The Tidewaters';
// Playing order, each with its made-up recording's length.
// One story (Dec 14): the four songs the next three lessons send, change and share (tutorial-setlistband.mjs SONGS),
// with the same lengths.
const SONGS = [['Harbor Lights', 'PT4M12S', '4:12'], ['Midnight Ferry', 'PT3M48S', '3:48'], ['Salt Road', 'PT3M35S', '3:35'], ['Last Call', 'PT4M20S', '4:20']];
const TOTAL = '15:55';
const YT = SONGS.map(([t, len], i) => ({ match: t, list: [{ id: ['qT3vX8nLw2E', 'Rb7Kd1sYp0M', 'h5GzNw9cQaU', 'Vx2mPf6tJ4k'][i], yt: ART + ' - ' + t + ' (Official Audio)', channel: 'Tidewaters Official', len, hue: 40 + i * 60, label: t }] }));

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

test('TUT-S Build a timed setlist: from the gig that needs one, four songs in playing order, Find missing lengths, total playing time, a set break', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTS-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  await fakeYouTube(pat.ctx, YT);   // SHORTCUT: YouTube answered by the test
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const sam = await J.phone('TUTS-sam', [], init, CTX2);
  await harborStreet(J, pat, sam, { init });
  await sam.ctx.close();
  await bandArt(J, p);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  // Off camera: the songs (each with a recording) and the gig.
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
  await p.fill('#import-songs-textarea', SONGS.map(([t]) => t + ' - ' + ART).join('\n'));
  await p.click('#import-songs-preview-btn'); await p.check('#import-songs-lookup'); await p.click('#import-songs-commit-btn');
  await waitForToast(p, (t) => /found 4 recordings/.test(t.text), 30000);
  // IMPORT-DETAILS: after an import, Find missing details opens on the new songs and (since request 327) saves each
  // song's details as it checks it. Off camera, Pat lets it finish and closes it; then the details it saved are cleared
  // (SHORTCUT: written with the rules off, standing in for a band whose songs have recordings but no lengths yet), so
  // this lesson's Find missing lengths has blanks to fill.
  if (await p.waitForSelector('#oot-bulk', { timeout: 8000 }).catch(() => null)) {
    await p.waitForSelector('#oot-bulk .bk-fill, #oot-bulk .bk-still', { timeout: 60000 });
    await p.click('#oot-bulk .bk-close');
    await p.waitForSelector('#oot-bulk', { state: 'detached', timeout: 10000 });
  }
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const fs = ctx.firestore(), drop = (o, ks) => Object.fromEntries(Object.entries(o).filter(([k]) => !ks.includes(k)));
    for (const col of ['library', 'songdetails']) {
      const qs = await fs.collection('bands/' + B + '/' + col).get();
      for (const d of qs.docs) await d.ref.set(drop(d.data(), ['dur', 'bpm', 'lyrics', 'ytLen', 'sources']));
    }
  });
  await p.reload(); await J.openTab(p, 'songs', '#song-search');
  await p.waitForFunction(() => (window.library || []).length === 4 && window.library.every((x) => !x.dur), null, { timeout: 15000 });
  await J.addGig(p, { months: 0, ...PIER });   // the demo gig with every detail filled (tutorial-kit.mjs)
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#sll');
  await p.waitForSelector('#sll .oot-needsl .nsl-row');
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 7 and 10: the video starts on Home, with its logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the toasts have gone

  const g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await P.show(pat, p.locator('#tb-sets'));   // rule 18: the opening rings the button the next line taps
  await P.settle(pat);
  R.say(pat, 'tab');
  await P.quick(pat, p.locator('#tb-sets'));
  const need = p.locator('#sll .oot-needsl .nsl-row', { hasText: GIG });
  await need.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await need.innerText()), new RegExp(GIG + ' · Needs setlist Add setlist'));
  // REQUEST 133 pattern (Rich): the big yellow + Add setlist is named first; the gig row's Add setlist is the one
  // tapped, because it links the gig for you.
  const firstSet = p.locator('.oot-first-setlist');
  assert.equal(flat(await firstSet.innerText()).replace(/^\W+/, ''), 'Add setlist');
  R.say(pat, 'need');
  await P.show(pat, firstSet);
  await R.until();
  R.say(pat, 'need2');
  // Review (build r2): the gig is ringed while "This gig needs a setlist" is said, then its Add setlist for the tap.
  if (RECORD) { await R.spot(pat, need); await R.untilPause(0, 0.4); await R.unspot(pat); }
  await P.tap(pat, need.locator('.nsl-add'), 'Add setlist');
  await p.waitForSelector('#r636-setlist-name');
  assert.match(await p.$eval('#r636-setlist-gig', (s) => s.options[s.selectedIndex].textContent), new RegExp(GIG), 'the gig is preselected');
  R.say(pat, 'create');
  // Typing inside its line (Rich, Dec 13: "It's linked for you" was said just before, so no second "already linked"):
  // the name is typed while "Here, rename it Pier Street Set" is said, then the finished name is rung.
  const nameBox = p.locator('#r636-setlist-name');
  // The box starts with the gig's name; the old text is selected and typed over (as a person selects it and types).
  assert.equal(await nameBox.inputValue(), GIG);
  // Review (build r2): the gig's name stays ringed until "…the gig's name." ends; it's typed over during "Here, rename it…".
  if (RECORD) { await R.spot(pat, nameBox); await R.untilPause(0, 0.5); await R.unspot(pat); }
  await nameBox.selectText();
  await R.type(pat, nameBox, SET, 60);
  assert.equal(await nameBox.inputValue(), SET);
  await R.spot(pat, nameBox); await P.hold(pat, 1200); await R.unspot(pat);
  await R.until();
  // NO DEAD AIR (lead, Dec 13) and TUTORIAL-STYLE section 7 (purpose before the tap): the Create tap has its own line.
  R.say(pat, 'create2');
  await toastTap(R, P, pat, '#r636-create-save', 'Create setlist', 'created', /^Linked setlist created$/);
  await p.waitForSelector('#r639-empty-add-songs', { state: 'visible', timeout: 15000 });
  R.say(pat, 'add');
  await P.tap(pat, '#r639-empty-add-songs', 'Add songs');
  await p.waitForSelector('#song-picker #picker-list > div');
  // Review (Dec 14): one line before the picks, not three (the old ones ran ~9 s before any song was tapped).
  R.say(pat, 'pick');
  await P.show(pat, p.locator('#song-picker #picker-list'));
  // One tap, one line: each title is said plainly as it's tapped.
  for (const [i, [t]] of SONGS.entries()) {
    R.say(pat, 'p' + (i + 1));
    // NO DEAD AIR (lead, Dec 13: nothing silent over 3.5 s): a pick is a tick on the same screen, not a new one, so
    // the tap's 2 s new-screen hold is 0.7 s here; with the 1.8 s ring-hold each title's caption is still up ~2.5 s.
    R.afterNextTap(() => p.waitForTimeout(RECORD ? 700 : 0));
    await P.quick(pat, p.locator('#picker-list > div', { hasText: t }).first());
  }
  R.say(pat, 'addsel');
  // Review (Dec 14): the "Saved to Pier Street Set" note is said while it's up.
  await toastTap(R, P, pat, '#song-picker button.sb', 'Add selected songs', 'saved', new RegExp('^Saved to ' + SET + '$'));
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 4, null, { timeout: 10000 });
  const rows = await p.locator('#ssl .sr').allInnerTexts();
  SONGS.forEach(([t], i) => assert.ok(rows[i].includes(t), 'the playing order is the order tapped: ' + (i + 1) + '. ' + t));
  // Request 134 (Rich): the editor ends with a gold Done at the top right.
  const done = p.locator('#eh .setlist-edit-x-r886.se-done');
  R.say(pat, 'order');
  await R.sameLabel(pat, done, 'Done');
  // Review (build r2): the numbered list is ringed while it's named, then Done.
  if (RECORD) { await R.spot(pat, p.locator('#ssl')); await R.untilPause(0, 0.55); await R.unspot(pat); }
  await P.quick(pat, done);
  await J.openTab(p, 'sets', '#sll');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor();
  assert.match(flat(await card.innerText()), /4 songs · lengths needed/);
  R.say(pat, 'card');
  await P.quick(pat, card);
  const ft = p.locator('.sl-findtimes').first();
  await ft.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'times');
  // Rule 16: the "4 songs need a length" bar is ringed before the button is tapped.
  const bar = p.locator('#sll .sl-findtimes-bar > span').first();
  await bar.waitFor({ state: 'visible' });
  assert.match(flat(await bar.innerText()), /4 songs need a length/);
  await R.spot(pat, bar); await P.hold(pat, 1800); await R.until(); await R.unspot(pat);   // "times" is said in full first (it ran 4.8 s over a 1.9 s ring: two voices at once)
  R.say(pat, 'find');
  await P.tap(pat, ft, 'Find missing lengths');
  await p.waitForFunction(() => /Found 4 of 4/.test((document.querySelector('#oot-findtimes .ft-sum') || {}).textContent || ''), null, { timeout: 20000 });
  R.say(pat, 'found');
  await P.show(pat, p.locator('#oot-findtimes .ft-sum'));
  await P.settle(pat);
  R.say(pat, 'total');
  await P.quick(pat, p.locator('#oot-findtimes .ft-close'));
  const head = p.locator('#sll').getByText(new RegExp('4 songs · ' + TOTAL)).first();
  await head.waitFor({ timeout: 10000 });
  R.say(pat, 'total2');
  await P.show(pat, head);
  await P.settle(pat);
  R.say(pat, 'brk');
  await P.quick(pat, p.locator('.setlist-expanded-kebab').first());
  const sb = p.locator('button.songs-sheet-btn', { hasText: 'Add set break' });
  await sb.waitFor({ state: 'visible', timeout: 10000 });
  // MENU-RULE (the bandleader's hard rule): the menu stays open while this line is said; nothing is ringed or listed.
  R.say(pat, 'menu');
  await scrollMenuThrough(p, sb, null, RECORD);   // MENU-SEEN (Dec 23)
  await R.until(1, 0); await P.hold(pat, 600);
  R.say(pat, 'brk2');
  await P.tap(pat, sb, 'Add set break', sb.locator('.songs-sheet-btn-label'));
  const after = p.locator('#oot-breakpick .bp-song', { hasText: 'After Midnight Ferry' });
  await after.waitFor({ state: 'visible', timeout: 10000 });
  R.say(pat, 'brk3');
  const brkNote = p.locator('#app-toast').filter({ hasText: /^Set 2 starts after Midnight Ferry$/ });
  R.afterNextTap(() => brkNote.waitFor({ state: 'visible', timeout: 10000 }));
  await P.quick(pat, after);
  await toastLine(R, P, pat, 'brknote', /^Set 2 starts after Midnight Ferry$/);
  R.say(pat, 'done');
  const brk = p.locator('#sll').getByText(/^SET 2$/).first();
  await brk.waitFor({ timeout: 10000 });
  await P.show(pat, brk);
  await P.settle(pat);
  await R.closing(pat, 'next', p.locator('#sll .slc', { hasText: SET }));
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-S taps]', JSON.stringify(P.taps()));

  // What it left behind: one setlist linked to the gig, in playing order with a break, every song timed.
  const sets = Object.values(await listDocs(testEnv, `bands/${B}/setlists`));
  assert.equal(sets.length, 1);
  const lib = Object.values(await listDocs(testEnv, `bands/${B}/library`));
  const names = sets[0].songs.map((x) => x.divider ? x.t : (lib.find((l) => String(l.id) === String(x.libId)) || {}).title);
  assert.deepEqual(names, ['Harbor Lights', 'Midnight Ferry', 'Set 2', 'Salt Road', 'Last Call']);
  assert.ok(sets[0].linkedGigId, 'linked to the gig');
  assert.deepEqual(SONGS.map(([t]) => lib.find((l) => l.title === t).dur), SONGS.map((s) => s[2]), 'every song has its length');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const v = RECORD ? await p.video().path() : null;
  await pat.ctx.close();
  if (RECORD) keepCut(L, { pat: v }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-S cut]', JSON.stringify(cut2(L, { pat: v }, R.cues, R.segs, R.zooms)));
});
