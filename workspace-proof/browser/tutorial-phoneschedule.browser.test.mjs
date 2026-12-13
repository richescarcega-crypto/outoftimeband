// Browser story TUT-SCHED (split from TUT-ICS, Dec 13): "Put your whole band schedule in your native calendar", a live
// recording in template 2, paced by tutorial-paced.mjs. Harbor Street Band has its five people, its logo and band
// photo, a rehearsal on Tuesday Dec 15 and the gig Pier Street Social on Saturday Dec 19 at 8:00 PM.
// Sam: Home → Calendar → ⋮ (its options walked) → Share band schedule → this month or the full band schedule → the
// month's rehearsal and gig → Download calendar file (both in one .ics) → the green note → open it from the phone's
// downloads. Ends: "Next: Book a gig."
//
// It proves what it shows: the download is a real calendar file holding the gig and the rehearsal, read from the file.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - the gig and the rehearsal are made off camera through the app's own screens (Calendar);
//   - opening the downloaded file in the phone's calendar app can't be filmed in a browser: the line says where, and
//     the test reads the file Playwright received instead;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut; a toast is waited out, never
//     hidden.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, CTX2 } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('phone-schedule', { v2: true });
const GIG = 'Pier Street Social', REH = 'Run-through for Pier Street';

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

test('TUT-SCHED Put your whole band schedule in your native calendar: Sam downloads the month\'s gig and rehearsal in one calendar file', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTSCHED-pat', [], init, CTX2);   // Pat isn't filmed in this lesson
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTSCHED-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p);
  await J.addRehearsal(p, { months: 0, day: 15, title: REH, loc: 'The Garage', start: '7:00 PM', end: '9:00 PM' });
  await J.closeOverlays(p);
  await J.addGig(p, { months: 0, day: 19, name: GIG, venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await pat.ctx.close();
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction((g) => (document.getElementById('sc-home') || {}).innerText.includes(g), GIG, { timeout: 20000 });
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await sp.waitForTimeout(8500);   // the toasts have gone

  const g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  await P.show(sam, sp.locator('#tb-cal'));   // the opening rings the tab the next line taps
  await P.settle(sam);
  R.say(sam, 'cal');
  await P.quick(sam, sp.locator('#tb-cal'));
  await sp.waitForSelector('#cal-viewbar .cal-more');
  R.say(sam, 'dots');
  await P.quick(sam, sp.locator('#cal-viewbar .cal-more'));
  const share = sp.locator('#cal-more-menu [data-k="share"]');
  await share.waitFor({ state: 'visible', timeout: 10000 });
  await RR.menu(sam, sp.locator('#cal-action-sheet'), 'opts', ['New rehearsal proposal', 'Rehearsal proposals', 'Share band schedule']);
  R.say(sam, 'share');
  await P.tap(sam, share, 'Share band schedule', share.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-schedshare .ss-icsdl');
  // The scope choice: this month (picked) or the full band schedule, each ringed as it's named.
  const scope = sp.locator('#oot-schedshare .ss-scope button');
  assert.equal(await scope.count(), 2);
  assert.equal(await scope.nth(0).getAttribute('aria-pressed'), 'true', 'this month is picked');
  assert.match(flat(await scope.nth(1).innerText()), /Full band schedule/);
  R.say(sam, 'scope');
  await R.showEach(sam, [scope.nth(0), scope.nth(1)]);
  // What goes in the file: the month's rehearsal and gig, ringed.
  const rows = sp.locator('#oot-schedshare .ss-list');
  const list = flat(await rows.innerText());
  assert.ok(list.indexOf(REH) >= 0 && list.indexOf(GIG) > list.indexOf(REH), 'the rehearsal, then the gig: ' + list);
  R.say(sam, 'list');
  await R.showEach(sam, [rows]);
  const dl = sp.locator('#oot-schedshare .ss-icsdl');
  R.say(sam, 'dl');
  assert.match(flat(await dl.innerText()), /^Download calendar file\b/, 'the button reads Download calendar file (its small print: Save it on this phone)');
  const [file] = await Promise.all([sp.waitForEvent('download', { timeout: 15000 }), P.quick(sam, dl)]);
  assert.match(file.suggestedFilename(), /\.ics$/);
  const ics = fs.readFileSync(await file.path(), 'utf8');
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 2, 'one file, the gig and the rehearsal');
  assert.ok(ics.includes(GIG) && ics.includes(REH));
  await waitForToast(sp, (t) => /^Calendar file downloaded/.test(t.text));
  await RR.note(sam, 'dlnote', /^Calendar file downloaded/);   // said while the app's green note is up, and ringed
  // Opening the file happens in the phone's own downloads and calendar app, which a browser can't film.
  R.say(sam, 'open');
  await P.settle(sam);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-SCHED taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vs = RECORD ? await sam.page.video().path() : null;
  await sam.ctx.close();
  if (RECORD) console.log('[TUT-SCHED cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
