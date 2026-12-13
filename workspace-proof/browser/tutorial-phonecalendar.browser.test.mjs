// Browser story TUT-ICS (TUT-RECUT lesson 17, Rich Dec 13): "Put a gig in your phone's native calendar (optional)",
// about a minute, live in template 2, paced by tutorial-paced.mjs. It leads with the band app's Calendar: gigs,
// rehearsals and Sam's own private events all live there, so there's no need for another calendar; the native calendar
// is an option, shown once. Harbor Street Band has its five people, its logo and band photo, a rehearsal on Tuesday
// Dec 15 and the gig Pier Street Social on Saturday Dec 19 at 8:00 PM; Sam has a private event (Dentist) on Dec 17.
// Sam: Home → Calendar (the three kinds ringed) → Dec 19 → the gig → ⋮ (walked) → Download calendar file (one .ics with
// the gig, read by the test) → the green note → open it from downloads → the X → the gig ringed on the month → ⋮ →
// Share band schedule ringed. Ends: "Next: Book a gig." The stale-copy flow (Changed since your calendar file) stays in
// the app; this lesson doesn't teach it.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - the gig, the rehearsal and Sam's private event are made off camera through the app's own screens (Calendar; the
//     day's Personal · only me sheet);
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
import { toastLine } from './tutorial-recut.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, CTX2 } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('phone-calendar', { v2: true });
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

/** The calendar file a tap downloads: its text, read from what the browser received. */
const icsOf = async (page, tap) => {
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), tap()]);
  assert.match(dl.suggestedFilename(), /\.ics$/);
  return fs.readFileSync(await dl.path(), 'utf8');
};

test('TUT-ICS Put a gig in your phone\'s native calendar (optional): the band app\'s Calendar holds everything; Sam downloads one gig\'s calendar file', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTICS-pat', [], init, CTX2);   // Pat isn't filmed in this lesson
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTICS-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p);
  await J.addRehearsal(p, { months: 0, day: 15, title: REH, loc: 'The Garage', start: '7:00 PM', end: '9:00 PM' });
  await J.closeOverlays(p);
  await J.addGig(p, { months: 0, day: 19, name: GIG, venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await pat.ctx.close();
  // Off camera: Sam's own private event on Dec 17, through the day's Personal · only me sheet.
  await J.openTab(sp, 'cal', '#sc-cal .dc');
  const dayOf = (n) => sp.locator('#sc-cal .dc', { has: sp.locator('.dn', { hasText: new RegExp('^' + n + '$') }) }).first();
  await dayOf(17).click();
  await sp.waitForSelector('#evm.on');
  await sp.locator('#evm button[data-type="personal"]').click();   // its label reads Personal
  await sp.waitForSelector('#oot-personal .ps-title');
  await sp.fill('#oot-personal .ps-title', 'Dentist');
  await sp.fill('#oot-personal .ps-start', '2:00 PM'); await sp.locator('#oot-personal .ps-start').blur();
  await sp.fill('#oot-personal .ps-end', '3:00 PM'); await sp.locator('#oot-personal .ps-end').blur();
  await sp.click('#oot-personal .ps-save');
  await waitForToast(sp, (t) => /^Saved — only you see it/.test(t.text));
  await J.closeOverlays(sp);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction((g) => (document.getElementById('sc-home') || {}).innerText.includes(g), GIG, { timeout: 20000 });
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await sp.waitForTimeout(8500);   // the toasts have gone

  const g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  await P.show(sam, sp.locator('#tb-cal'));   // rule 18: the opening rings the tab the next line taps
  await P.settle(sam);
  R.say(sam, 'cal');
  await P.quick(sam, sp.locator('#tb-cal'));
  await sp.waitForSelector('#sc-cal .dc');
  if (await sp.locator('#cal-drawer').isVisible()) await J.closeOverlays(sp);
  // Everything lives here: the gig, the rehearsal and Sam's private event, each ringed as it's named.
  const day = dayOf(19);
  R.say(sam, 'all');
  await R.showEach(sam, [day, dayOf(15), dayOf(17)]);
  R.say(sam, 'noneed');
  await P.settle(sam);
  R.say(sam, 'also');
  await P.settle(sam);
  R.say(sam, 'date');
  await P.quick(sam, day);
  const title = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: GIG }).first();
  await title.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'name');
  await P.quick(sam, title);
  await sp.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  R.say(sam, 'dots');
  await P.quick(sam, sp.locator('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab'));
  const ics = sp.locator('#detail-action-sheet .dt-ics');
  await ics.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'dl');
  await R.sameLabel(sam, ics.locator('.songs-sheet-btn-label'), 'Download calendar file');
  const dlNote = sp.locator('#app-toast').filter({ hasText: /^Calendar file downloaded/ });
  R.afterNextTap(() => dlNote.waitFor({ state: 'visible', timeout: 10000 }));   // the tap's settle ends when the note is up
  const f1 = await icsOf(sp, () => P.quick(sam, ics));
  assert.match(f1, /BEGIN:VEVENT[\s\S]*SUMMARY:[^\r\n]*Pier Street Social/);
  assert.match(f1, /DTSTART[^:\r\n]*:(20261219T200000|20261220T020000Z)/, 'the gig at 8:00 PM (Chicago)');
  assert.ok(!/Dentist/.test(f1), 'a private event never goes in the gig\'s file');
  assert.equal(flat(await dlNote.innerText()), 'Calendar file downloaded. Open it to add this gig.');
  await toastLine(R, P, sam, 'dlnote', /^Calendar file downloaded/);   // the line starts the moment the note is up (REQUESTS-LOG 59)
  // Opening the file happens in the phone's own downloads and calendar app, which a browser can't film.
  R.say(sam, 'open');
  await P.settle(sam);
  R.say(sam, 'close');
  await P.quick(sam, sp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first());
  await sp.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 });
  // The band app's Calendar always has the current gig: ringed on the month.
  R.say(sam, 'copy');
  await R.showEach(sam, [day]);
  await P.settle(sam);
  // No tap: the Calendar's ⋮ is ringed while the line says the whole schedule can be copied from it.
  const more = sp.locator('#cal-viewbar .cal-more');
  await more.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'whole');
  await R.showEach(sam, [more]);
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-ICS taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vs = RECORD ? await sp.video().path() : null;
  await sam.ctx.close();
  if (RECORD) console.log('[TUT-ICS cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
