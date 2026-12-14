// Browser story TUT-ANN (Dec 12; recut TUT-RECUT 24): the lesson "Post an announcement", for bandleaders, on two phones,
// in template 2, paced by tutorial-paced.mjs; the last line names the next lesson ("Split the gig pay"). Harbor Street Band has its five people and its logo and band photo (set off camera).
// Pat (owner): Home ⋮ → Announcements → ＋ New announcement → the message → Post to the band → × → the banner across the
// top of Home. Sam (musician): the same banner on his Home; his × hides it only for him. Pat: the banner → More actions →
// Take down for everyone → Take down. Sam: it's gone from his Home.
//
// It also proves who can post: Sam's Announcements sheet has no New announcement and no Take down (firestore.rules:
// announcements create = owner/admin), and the announcement is stored taken down (active: false).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - Sam's Announcements sheet is opened and closed off camera to check what a musician is offered;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, PIER } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { tapToast, typeInLine } from './tutorial-calfind.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('announcement', { v2: true });
const MSG = 'Saturday load-in moved to 5:30 PM. Bring the long cables!';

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

test('TUT-ANN Post an announcement: Pat posts from Home ⋮ → Announcements, it tops every Home, Sam sees it, Pat takes it down', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  // A toast that ends a phone's part (silence gate, 3.5 s; 4.9 s here before): its line, the 0.3 s check, then 0.8 s on
  // screen instead of the usual 2 s, before the next phone's 1.2 s opening hold.
  const Pend = Object.assign({}, P, { settle: async (s) => { await R.until(1, 0); if (RECORD) await s.page.waitForTimeout(800); } });
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTAN-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTAN-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p);
  // Off camera: the band's demo gig, Saturday Dec 19 (tutorial-kit.mjs PIER), so Saturday's load-in has a gig on Home
  // (review, Dec 14: both phones said "No gig yet" under an announcement about Saturday's load-in).
  await J.addGig(p, { months: 0, ...PIER });
  await J.closeOverlays(p);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);
  await sp.waitForFunction((n) => document.body.innerText.includes(n), PIER.name, { timeout: 20000 });   // Sam's Home: Next gig
  // Off camera: a musician is offered no New announcement.
  await sp.click('#home-menu-btn');
  await sp.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click();
  await sp.waitForSelector('#oot-ann .ann-sheet');
  assert.equal(await sp.locator('#oot-ann .ann-composer, #oot-ann .ann-down').count(), 0, 'a musician can\'t post or take down');
  await sp.click('#oot-ann .ann-close');
  await J.openTab(p, 'home', '#home-menu-btn');
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat posts. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.until(1, 0.3);
  R.say(pat, 'hook2');   // section 7: the purpose, then the tap on its own cue
  await P.quick(pat, p.locator('#home-menu-btn'));
  const item = p.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first();
  await item.waitFor({ state: 'visible' });
  // Rich's note (announcement re-take): the menu's six groups are not read out; straight to Announcements.
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.say(pat, 'menu');
  await P.tap(pat, item, 'Announcements', item.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-ann .ann-composer');
  R.say(pat, 'new');
  await P.tap(pat, '#oot-ann .ann-composer summary', 'New announcement');
  R.say(pat, 'type');
  await typeInLine(R, L, pat, '#oot-ann .ann-new', MSG);
  await R.showEach(pat, [p.locator('#oot-ann .ann-new')], 900);   // Rich, Dec 13: what was typed, held and ringed, before Post
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.say(pat, 'post');
  await tapToast(R, pat, '#oot-ann .ann-post', 'Post to the band', 'posted', /^Posted to the band\.$/, P);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await p.waitForSelector('#oot-ann .ann-row');
  R.say(pat, 'close');
  await P.quick(pat, p.locator('#oot-ann .ann-close'));
  R.say(pat, 'banner');
  const banner = (pg) => pg.locator('#announce-card .ann-b-card');
  assert.equal(flat(await banner(p).locator('.ann-b-text').innerText()), MSG);
  await P.show(pat, banner(p), 2000);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.seg.end(g, pat);

  // ── Sam sees it. ──
  await banner(sp).waitFor({ timeout: 15000 });
  assert.match(flat(await banner(sp).innerText()), new RegExp('^📣 Pat Rivera · Dec 10 ' + MSG.replace(/[.!]/g, '\\$&')));
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'sam');
  await P.show(sam, banner(sp), 2000);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.say(sam, 'samx');
  await P.show(sam, banner(sp).locator('.ann-b-x'));
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  R.seg.end(g, sam);

  // ── Pat takes it down. ──
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'later');
  await P.quick(pat, banner(p).locator('.ann-b-open'));
  await p.waitForSelector('#oot-ann .ann-row');
  const row = p.locator('#oot-ann .ann-row').first();
  R.say(pat, 'more');
  await P.tap(pat, row.locator('.ann-manage summary'), 'More actions');
  R.say(pat, 'down');
  await P.tap(pat, row.locator('.ann-down'), 'Take down for everyone');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.equal(flat(await p.innerText('#app-confirm-message')), 'It will disappear for everyone in this band, not just you.');
  R.say(pat, 'confirm');   // review (Dec 14): "Tap Take down for everyone." then "To confirm, tap Take down.": two sentences, one tap each
  await tapToast(R, pat, '#app-confirm-ok', 'Take down', 'downed', /^Taken down for everyone$/, Pend);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  R.seg.end(g, pat);

  // ── Sam: gone. ──
  await banner(sp).waitFor({ state: 'detached', timeout: 15000 });
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  R.say(sam, 'gone');
  await P.show(sam, sp.locator('#oot-home-photo'), 2000);
  await R.settle();   // DEAD-AIR (pay review, Dec 13): 0.8 s after the line, not 2 s
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-ANN taps]', JSON.stringify(P.taps()));

  // What it left behind: one announcement by Pat, taken down.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const ann = Object.values(await listDocs(testEnv, `bands/${B}/announcements`));
  assert.deepEqual(ann.map((a) => [a.text, a.byName, a.active]), [[MSG, 'Pat Rivera', false]]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-ANN cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
