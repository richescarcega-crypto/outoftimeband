// Browser story TUT-ICS (TUT-RECUT lesson 17, Dec 12): "Put a gig or rehearsal in your phone's native calendar", a live
// recording in template 2 (it replaces share-rehearsal-options, which was made from stills), paced by
// tutorial-paced.mjs. Harbor Street Band has its five people, its logo and band photo, a rehearsal on Tuesday Dec 15
// and the gig Pier Street Social on Saturday Dec 19 at 8:00 PM.
// Sam: Home → Calendar → Dec 19 → the gig → ⋮ → Download calendar file (one .ics with the gig). Off camera, Pat moves
// the show time to 8:30 PM (Send a gig change). Sam: a banner on Home (two things need you: the change, and CHANGED SINCE YOUR CALENDAR FILE) → Download updated file
// → the X → Calendar ⋮ → Share band schedule → this month or the full schedule → send or download → Download calendar file (the month's gig and
// rehearsal in one file). Ends: "Next: Book a gig."
//
// It also proves what it shows: each download is a real calendar file holding what the line says (the gig at 8:00, then
// at 8:30; then the gig and the rehearsal), read from the download itself.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test, off camera; Ed, Jo and Dana join on phones that are
//     closed straight after; the logo and band photo are set off camera with setInputFiles (tutorial-paced.mjs);
//   - the gig, the rehearsal and Pat's change are made off camera through the app's own screens (Calendar; the gig's
//     ⋮ → Send a gig change…);
//   - opening the downloaded file in the phone's calendar app can't be filmed in a browser: the line says it, and the
//     test reads the file Playwright received instead;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, a toast over a target is waited out, never hidden, badges in the cut.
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

test('TUT-ICS Put a gig or rehearsal in your phone\'s calendar: Sam downloads the gig\'s calendar file, is told when it changes and downloads the update, then the whole month', { timeout: 480000 }, async () => {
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
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction((g) => (document.getElementById('sc-home') || {}).innerText.includes(g), GIG, { timeout: 20000 });
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await sp.waitForTimeout(6500);   // the toasts have gone

  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  await P.settle(sam);
  R.say(sam, 'names');
  await P.settle(sam);
  R.say(sam, 'hook2');
  await P.show(sam, sp.locator('#tb-cal'));   // rule 18: the opening rings the button the next line taps
  await P.settle(sam);
  R.say(sam, 'cal');
  await P.quick(sam, sp.locator('#tb-cal'));
  await sp.waitForSelector('#sc-cal .dc');
  const day = sp.locator('#sc-cal .dc', { has: sp.locator('.dn', { hasText: /^19$/ }) }).first();
  // Rich, Dec 13: the Calendar key, once: the gig and rehearsal marks are ringed as they're named, then it closes.
  R.say(sam, 'key');
  await P.quick(sam, sp.locator('#calendar-hero-menu-btn'));
  const keySheet = sp.locator('#cal-key-sheet');
  await keySheet.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'keysheet');
  await R.showEach(sam, [keySheet]);
  assert.match(flat(await keySheet.locator('.cal-legend-item[data-evt="gig"]').innerText()), /Gig/);
  assert.match(flat(await keySheet.locator('.cal-legend-item[data-evt="rehearsal"]').innerText()), /Rehearsal/);
  R.say(sam, 'key2');
  await R.showEach(sam, [keySheet.locator('.cal-legend-item[data-evt="gig"]'), keySheet.locator('.cal-legend-item[data-evt="rehearsal"]')]);
  R.say(sam, 'key3');
  await P.quick(sam, keySheet.locator('.songs-sheet-x'));
  await keySheet.waitFor({ state: 'detached', timeout: 10000 });
  // Rich, Dec 13: any day is reached by its date; the next gig by the Next gig button in the header.
  R.say(sam, 'two');
  await P.settle(sam);
  const ng = sp.locator('#cal-next-gig-widget');
  assert.match(flat(await ng.innerText()), /19/);
  R.say(sam, 'two1');
  await P.show(sam, ng);   // pointed at, not tapped
  await P.settle(sam);
  R.say(sam, 'date');
  await P.quick(sam, day);
  const title = sp.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: GIG }).first();
  await title.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'day');   // the day panel is named and ringed before its gig is tapped
  await R.showEach(sam, [sp.locator('#cal-drawer')]);
  R.say(sam, 'name');
  await P.quick(sam, title);
  await sp.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  // Both ways in (the Next gig shortcut opens the same day card, filtered to the gig) end on Gig details.
  R.say(sam, 'land');
  await R.showEach(sam, [sp.locator('#gig-detail-modal.on .mo').first()], 1500);
  R.say(sam, 'dots');
  await P.quick(sam, sp.locator('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab'));
  const ics = sp.locator('#detail-action-sheet .dt-ics');
  await ics.waitFor({ state: 'visible', timeout: 10000 });
  await RR.menu(sam, sp.locator('#detail-action-sheet'), 'opts', ['Share gig', 'Open show view', 'Note for next time here', 'Download calendar file']);
  R.say(sam, 'dl');
  await R.sameLabel(sam, ics.locator('.songs-sheet-btn-label'), 'Download calendar file');
  const f1 = await icsOf(sp, () => P.quick(sam, ics));
  assert.match(f1, /BEGIN:VEVENT[\s\S]*SUMMARY:[^\r\n]*Pier Street Social/);
  assert.match(f1, /DTSTART[^:\r\n]*:(20261219T200000|20261220T020000Z)/, 'the gig at 8:00 PM (Chicago)');
  await waitForToast(sp, (t) => t.text === 'Calendar file downloaded. Open it to add this gig.');
  await RR.note(sam, 'dlnote', /^Calendar file downloaded/);   // said while the app's note is up, and ringed
  // Opening the file happens in the phone's own downloads and calendar app, which a browser can't film: the lines
  // say exactly where, over the gig the file holds.
  R.say(sam, 'open1');
  await P.settle(sam);
  R.say(sam, 'open');
  await P.show(sam, sp.locator('#gig-detail-modal.on .r366-gig-title'));
  await P.settle(sam);
  R.say(sam, 'close');
  await P.quick(sam, sp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first());
  await sp.waitForFunction(() => !document.querySelector('#gig-detail-modal.on'), null, { timeout: 10000 });
  // The title promises rehearsals too: the Dec 15 rehearsal (its blue microphone) is ringed on the month.
  const rday = sp.locator('#sc-cal .dc', { has: sp.locator('.dn', { hasText: /^15$/ }) }).first();
  R.say(sam, 'reh');
  await R.showEach(sam, [rday]);
  await P.settle(sam);
  R.seg.end(g, sam);

  // Off camera: the venue moves the show to 8:30, and Pat sends the change (the lesson "Change or cancel a gig").
  await J.openGig(p, { months: 0, day: 19 });
  await p.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  await p.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Send a gig change' }).first().click();
  await p.waitForSelector('#oot-gc .gc-save');
  await p.locator('#oot-gc .gc-f[data-k="settime"]').fill('8:30 PM');
  await p.locator('#oot-gc .gc-f[data-k="settime"]').blur();
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => t.text.startsWith('Change saved'));
  await pat.ctx.close();

  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  // The change was made off camera, so it's said before its result is shown (style guide 5).
  R.say(sam, 'changed');
  await P.show(sam, day);
  await P.settle(sam);
  R.say(sam, 'changed2');
  await P.settle(sam);
  R.say(sam, 'home');
  await P.quick(sam, sp.locator('#tb-home'));
  // HOME-CROWDED: Sam has two notices now (the gig change itself, and the calendar file), so Home folds them into
  // one NEEDS YOU row; its sheet lists each, and the calendar line opens the same list the notice does.
  const needs = sp.locator('#oot-home-needs');
  await needs.waitFor({ state: 'visible', timeout: 20000 });
  await artShows(sp);   // rule 7
  assert.match(flat(await sp.locator('#oot-cal-stale').textContent()), /^📅 CHANGED SINCE YOUR CALENDAR FILE · 1\s*Pier Street Social: .*8:00 PM → .*8:30 PM/);
  assert.match(flat(await needs.innerText()), /^NEEDS YOU\W*2 /);   // the count is a red badge (3092e6b)
  R.say(sam, 'stale');
  await P.quick(sam, needs);
  const calLine = sp.locator('#oot-needs-sheet .nd-item', { hasText: 'Your calendar file' }).first();
  await calLine.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await calLine.innerText()), /Pier Street Social: .*8:00 PM → .*8:30 PM/);
  const items = sp.locator('#oot-needs-sheet .nd-item');
  assert.equal(await items.count(), 2, 'two things need Sam');
  const chg = items.filter({ hasNotText: 'Your calendar file' }).first();
  assert.match(flat(await chg.innerText()), /8:30/);
  R.say(sam, 'stale1');
  await R.showEach(sam, [chg, calLine]);
  R.say(sam, 'stale2');
  await P.quick(sam, calLine);
  const upd = sp.locator('#oot-calfix .cf-update');
  await upd.waitFor({ state: 'visible', timeout: 10000 });
  // The sheet's own instruction is said too (style guide 5), before the update clears it from the sheet.
  const sub = sp.locator('#oot-calfix .cf-sub').first();
  assert.match(flat(await sub.innerText()), /delete the .* entry if your calendar shows both/);
  R.say(sam, 'twice');
  await R.showEach(sam, [sub]);
  R.say(sam, 'update');
  const f2 = await icsOf(sp, () => P.tap(sam, upd, 'Download updated file'));
  assert.match(f2, /DTSTART[^:\r\n]*:(20261219T203000|20261220T023000Z)/, 'the gig at 8:30 PM (Chicago)');
  await RR.note(sam, 'upnote', /^Calendar file downloaded/);
  R.say(sam, 'close2');
  await P.quick(sam, sp.locator('#oot-calfix .cf-close'));
  await sp.waitForSelector('#oot-calfix', { state: 'detached', timeout: 10000 }).catch(() => {});
  assert.equal(await sp.locator('#oot-cal-stale').count(), 0, 'Home no longer says the file is out of date');
  R.say(sam, 'all');
  await P.quick(sam, sp.locator('#tb-cal'));
  await sp.waitForSelector('#cal-viewbar .cal-more');
  R.say(sam, 'dots2');
  await P.quick(sam, sp.locator('#cal-viewbar .cal-more'));
  const share = sp.locator('#cal-more-menu [data-k="share"]');
  await share.waitFor({ state: 'visible', timeout: 10000 });
  await RR.menu(sam, sp.locator('#cal-action-sheet'), 'opts2', ['New rehearsal proposal', 'Rehearsal proposals', 'Share band schedule']);
  R.say(sam, 'share');
  await P.tap(sam, share, 'Share band schedule', share.locator('.songs-sheet-btn-label'));
  await sp.waitForSelector('#oot-schedshare .ss-icsdl');
  const list = flat(await sp.innerText('#oot-schedshare'));
  assert.ok(list.includes(GIG) && list.includes(REH), 'the gig and the rehearsal are listed');
  // The scope choice: this month (picked) or the full band schedule; each ringed as it's named.
  const scope = sp.locator('#oot-schedshare .ss-scope button');
  assert.equal(await scope.count(), 2);
  assert.match(flat(await scope.nth(1).innerText()), /Full band schedule/);
  R.say(sam, 'scope');
  await R.showEach(sam, [scope.nth(0), scope.nth(1)]);
  // Sending is taught in its own lessons: one line, the send buttons and the download ringed.
  R.say(sam, 'ways');
  await R.showEach(sam, [sp.locator('#oot-schedshare .ss-dest').first(), sp.locator('#oot-schedshare .ss-icsdl')]);
  R.say(sam, 'dl2');
  const f3 = await icsOf(sp, () => P.quick(sam, sp.locator('#oot-schedshare .ss-icsdl')));
  assert.equal((f3.match(/BEGIN:VEVENT/g) || []).length, 2, 'one file, the gig and the rehearsal');
  assert.ok(f3.includes('Pier Street Social') && f3.includes('Run-through for Pier Street'));
  await RR.note(sam, 'dl2note', /^Calendar file downloaded/);
  await R.closing(sam, 'next', sp.locator('#sc-cal'));
  R.seg.end(g, sam);
  R.allQuotedChecked();
  console.log('[TUT-ICS taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phone closes
  const vs = RECORD ? await sp.video().path() : null;
  await sam.ctx.close();
  if (RECORD) console.log('[TUT-ICS cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
