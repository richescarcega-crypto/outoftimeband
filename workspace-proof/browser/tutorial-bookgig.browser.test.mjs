// Browser story TUT-G (VID-4a, recut TUT-RECUT 18): the lesson "Book a gig", on two phones, in template 2.
// Harbor Street Band has its five people, its logo and band photo, and Pat's, Sam's and Ed's profile photos.
// Pat: Home → Calendar → Saturday Dec 19 → Gig → name, venue, load-in, set time → Add gig. Sam: Home shows the next gig
// with its load-in. Changing or canceling it is the next lesson ("Change or cancel a gig", tutorial-changegig).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/book-gig/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Ed, Jo and
//     Dana join on phones that are closed straight after (harborStreet);
//   - the band's logo and photo, and the profile photos, are given to the app's pickers with setInputFiles, off camera;
//   - the phones' clock is set to Thursday Dec 10, 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, BAND } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { sayToast } from './tutorial-calfind.mjs';
import { artShows } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('book-gig', { v2: true });
const GIG = 'Pier Street Social', DAY = 19;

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

test('TUT-G Book a gig: Pat adds a gig from Calendar, Sam\'s Home shows it with its load-in', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const pat = await J.phone('TUTG-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (d) => d.dismiss().catch(() => {}));
  const sam = await J.phone('TUTG-sam', [], L.INIT, L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init: clockScript(CLOCK) });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await J.openTab(p, 'home', '#home-menu-btn');
  // Rule 7: every Home on camera has the band's logo and photo.
  await artShows(p); await artShows(sp);
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat books the gig. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'hook');
  const bookPill = p.locator('#oot-twin .oot-pill-gig.oot-pill-empty');
  assert.match(flat(await bookPill.innerText()), /^NO GIG YET .* \+ Book a gig$/);
  await R.quick(pat, bookPill);   // rule 18: the button the opening line names, ringed, then tapped
  await p.waitForSelector('#sc-cal.on .dc');
  await R.settle();
  R.say(pat, 'book');
  await R.quick(pat, p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first());
  await p.waitForSelector('#evm.on');
  await R.settle();
  R.say(pat, 'book2');
  const gigBtn = p.locator('#evm button', { hasText: 'Show, performance' }).first();
  assert.match(flat(await gigBtn.innerText()), /^gig show, performance, paid event$/i, 'the option reads Gig');
  await R.quick(pat, gigBtn);
  await p.waitForSelector('#gd-name');
  await R.settle();
  R.say(pat, 'details');
  await R.type(pat, '#gd-name', GIG);
  await R.type(pat, '#gd-venue', 'Pier Street Hall');
  await R.showEach(pat, [p.locator('#gd-name'), p.locator('#gd-venue')]);   // Rich, Dec 13: what was typed, held and ringed
  await R.settle();
  R.say(pat, 'times');
  await R.type(pat, '#gd-loadin', '6:00'); await p.locator('#gd-loadin').blur();
  await R.type(pat, '#gd-settime', '8:00'); await p.locator('#gd-settime').blur();
  assert.deepEqual([await p.inputValue('#gd-loadin'), await p.inputValue('#gd-settime')], ['6:00 PM', '8:00 PM']);
  await R.showEach(pat, [p.locator('#gd-loadin'), p.locator('#gd-settime')]);
  await R.settle();
  R.say(pat, 'add');
  await R.tap(pat, '#gig-detail-modal #gd-body button.sb', 'Add gig');
  await sayToast(R, pat, 'saved', /^Gig saved$/);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await R.settle();
  // The Calendar key's gig mark, on the new gig's date (Rich, Dec 13: the key is explained in the next lesson).
  const day = p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + DAY + '$') }) }).first();
  await day.locator('[data-evt="gig"], .cal-evt-gig, svg').first().waitFor({ state: 'attached', timeout: 10000 });
  R.say(pat, 'mark');
  await R.showEach(pat, [day]);
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam's Home. ──
  const next = sp.locator('#sc-home').getByText(GIG).first();
  await next.waitFor({ timeout: 15000 });
  await sp.waitForFunction(() => /Load-in 6:00 PM/.test(document.getElementById('sc-home').innerText), null, { timeout: 15000 });
  assert.match(flat(await sp.innerText('#sc-home')), new RegExp('NEXT GIG ' + GIG + ' Sat, Dec ' + DAY + ' · Load-in 6:00 PM'));
  await artShows(sp);
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'sees');
  await R.show(sam, next);
  await R.settle();
  await R.closing(sam, 'next', sp.locator('#oot-home-photo'));
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: one gig on Dec 19 with its times.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const gd = Object.values(await listDocs(testEnv, `bands/${B}/gigdetails`));
  assert.deepEqual(gd.map((x) => x.loadin), ['6:00 PM']);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { pat: vp, sam: vs }, R);
  if (RECORD) console.log('[TUT-G cut]', JSON.stringify(cut2(L, { pat: vp, sam: vs }, R.cues, R.segs, R.zooms)));
});
