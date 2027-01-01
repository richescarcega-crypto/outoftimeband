// Browser story TUT-D (VID-5; recut TUT-RECUT 22): the lesson "Find everything for tonight's gig" (was "It's gig day: what do I open?"), on Sam's phone, in
// template 2. It starts from the lesson band (lesson-band.mjs) at Saturday Dec 19, 2:30 PM, the day of the gig: Harbor
// Street Band with its history, Pier Street Social (load-in 5:30 PM, as changed in "Change or cancel a gig") and its
// Pier Street Set, revision 2 (Last Call first), read and acknowledged by everyone. Off camera, Pat sends the change the
// band already made in change-gig: load-in 6:00 → 5:30 PM (the gig starts as booked in book-gig, 6:00 PM), so every
// lesson agrees: booked at 6:00, moved to 5:30 (coordinator, Dec 24).
// Sam: Home → Tonight → the show screen: load-in and show time, where with Directions, the latest change → Got it,
// Pat's note for tonight, and the published setlist with keys.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/gig-day/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the phones' clock is set to Saturday Dec 19, 2:30 PM by init scripts (template 2's Thursday, moved on), in the
//     plain run too;
//   - SEEDED DATA: the bands' history up to the gig day (songs, gigs, the Pier Street Set's two published revisions with
//     every notice acknowledged, pay, chat, contacts) is written straight to the emulator database with admin access
//     (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - off camera, through the app's own screens: Pat's sound-check change (Send a gig change);
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - the venue's signal going down is Playwright's context.setOffline on Sam's phone (request 121), on camera; off camera,
//     still offline, Sam closes Tonight and opens it again from Home, and the phone goes back online before the end;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, gigMenu } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, clockScript, CTX2 } from './tutorial-kit.mjs';
import { lessonBand, PIER, BANDS, CITY, setRows, catalogue, SETLISTS } from './lesson-band.mjs';
const BAND = BANDS.harbor.name;
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { glide } from './tutorial-holddim.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('gig-day', { v2: true });
const GIG = PIER.name, DAY = PIER.day;
// The change Pat sent (off camera, as in change-gig): load-in from 6:00 to 5:30 PM. Sound check and show as booked.
const SC_FROM = PIER.bookedLoadin, SC_TO = PIER.loadin;
const TIMES = new RegExp(`Load-in ${PIER.loadin} Sound check ${PIER.sc} Show ${PIER.settime}`, 'i');
const WHERE = new RegExp(`Where ${PIER.venue} ${PIER.street}, ${CITY} Directions`, 'i');
const GIGDAY = '2026-12-19T14:30:00-06:00';   // Saturday, the day of the gig
// The published setlist as the show view lists it, under its Gig mode button (request 606): four songs with their keys, Set 2 after Midnight Ferry.
// The published setlist at rest: revision 2 (Last Call first), each song with its number and key, and the break.
const SETRE = (() => {
  const sl = SETLISTS.find((x) => x.rid === 'set-pier'), cat = catalogue(), esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let n = 0;
  const parts = sl.songs.map((x) => (x === '|' ? 'Set 2' : `${++n}\\. ${esc(cat[x].title)} ${esc(cat[x].key)}`));
  return new RegExp('Setlist Gig mode ' + sl.name + ' Published revision 2 .*' + parts.join('.*'), 'i');
})();
void setRows;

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

test('TUT-D It\'s gig day: Sam opens Tonight from Home and finds the times, the place, the latest change (Got it), tonight\'s note and the published setlist on one screen', { timeout: 400000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const TODAY = DAY;
  const day = clockScript(GIGDAY);
  // Off camera, through the app's own screens. Pat's phone isn't filmed.
  const pat = await J.phone('TUTD-pat', [], day, CTX2);
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTD-sam', [], L.INIT + '\n' + clockScript(GIGDAY), L.VCTX);
  await rollCamera(sam);   // its clock starts at its first frame (tutorial-roll.mjs)
  const sp = sam.page;
  // Off camera: the lesson band on the gig's day (Pier Street Set at revision 2, read by everyone).
  const { bands } = await lessonBand(J, testEnv, { pat, sam }, { at: GIGDAY, gigs: { pier: { loadin: PIER.bookedLoadin } } });
  assert.match(await sp.evaluate(() => new Date().toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' })), /^Saturday 2:3\d PM$/);
  const B = bands.harbor;
  // Load-in moves to 5:30 PM (Pat, through Send a gig change, as in change-gig).
  await J.openGig(p, { months: 0, day: TODAY });
  await gigMenu(p, 'Send a gig change');
  await p.fill('#oot-gc .gc-f[data-k="loadin"]', '5:30');
  await p.locator('#oot-gc .gc-f[data-k="loadin"]').blur();
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Change saved — notice sent to 4/.test(t.text));
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction((li) => /^TONIGHT/.test((document.querySelector('#oot-twin .oot-pill-gig .op-k') || {}).innerText || '') && document.querySelector('#oot-twin .oot-pill-gig').innerText.includes(li), PIER.loadin, { timeout: 20000 });

  await artShows(sp);
  if (RECORD) await sp.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Sam: Home → Tonight. ──
  const g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);   // the screen is up before its line is said
  // Request 159: the purpose first, over Home; then the Next gig shortcut and its label, which reads Tonight instead of
  // the date on the gig's day (_ootTwinWhen compares the date), ringed in the order said; then the tap on its own line.
  R.say(sam, 'hook');
  const pill = sp.locator('#oot-twin .oot-pill-gig');
  assert.equal(flat(await pill.innerText()), 'TONIGHT ' + GIG + ' Load-in ' + PIER.loadin, 'TRUTH: the load-in every other lesson has (5:30 PM)');
  await R.until(1, 0.3);
  R.say(sam, 'hook2');
  await R.showEach(sam, [pill, pill.locator('.op-k')], 1500);
  await R.settle();
  R.say(sam, 'open');
  await P.quick(sam, pill);   // ringed and held while the line is said, then tapped
  await sp.waitForSelector('#oot-show .sv-card .sv-songs', { timeout: 20000 });
  await R.settle();
  R.say(sam, 'where');
  const sv = flat(await sp.innerText('#oot-show'));
  assert.match(sv, new RegExp(BAND + ' ' + GIG + ' .* · TONIGHT'));
  assert.match(sv, TIMES);
  assert.match(sv, WHERE);
  // NAMED-RINGS (calsongs review, Dec 14): each part rung as its word is said (it was rung ahead of the words).
  await RR.along(sam, 'where', [[sp.locator('#oot-show .sv-grid > div', { has: sp.locator('.sv-loadin') }).first(), 'load-in'], [sp.locator('#oot-show .sv-grid > div', { has: sp.locator('.sv-sc') }).first(), 'sound check'], [sp.locator('#oot-show .sv-grid > div', { has: sp.locator('.sv-settime') }).first(), 'show time'], [sp.locator('#oot-show .sv-sec', { has: sp.locator('.sv-songs') }).first(), 'setlist'], [sp.locator('#oot-show .sv-sec', { hasText: 'Where' }).first(), 'venue']]);
  await R.settle();
  R.say(sam, 'maps');
  await R.show(sam, sp.locator('#oot-show .sv-maps'));
  await R.settle();
  // No jumps (TUTORIAL-STYLE §5): the change Pat made off camera is said before its result is shown.
  assert.match(sv, new RegExp(`Latest change · from Pat Rivera Load-in: ${SC_FROM} → ${SC_TO}`), 'TRUTH: the change the line names');
  assert.ok(L.LINE.change0.text.includes(SC_FROM.replace(' PM', '')) && L.LINE.change0.text.includes(SC_TO.replace(' PM', '')), 'the line says the same times');
  // Gig-day take-40 review: the ring on the change jumped the page 255 px in a frame; it glides there first, change and
  // Got it in view (footage only, page code; a person would swipe).
  // Take-42 review: the "Acknowledged" note (bottom of the screen) covered half of the ringed "You acknowledged this";
  // the change card glides up far enough (150 px clear of the bottom) that the note comes up below it.
  if (RECORD) await glide(sp, sp.locator('#oot-show .gc-mine').first(), { margin: 150, ms: 700 });
  R.say(sam, 'change0');
  await R.showEach(sam, [sp.locator('#oot-show .gc-mine .gc-line').first()]);
  await R.settle();
  R.say(sam, 'change');
  // TOAST LINE (Rich, Dec 13): said while the note is up. NAMED-RINGS (calsongs review, Dec 14): the green note is rung
  // as it's named, then the "You acknowledged this" mark as "acknowledged" is said.
  const ackNote = sp.locator('#app-toast').filter({ hasText: /^Acknowledged — Pat/ });
  R.afterNextTap(() => ackNote.waitFor({ state: 'visible', timeout: 10000 }));
  await P.tap(sam, '#oot-show .sv-ack', 'Got it');
  await sp.waitForFunction(() => /You acknowledged this/.test(document.getElementById('oot-show').innerText), null, { timeout: 15000 });
  R.say(sam, 'ackd');
  await RR.along(sam, 'ackd', [[ackNote, 'green note'], [sp.locator('#oot-show .gc-acked'), 'acknowledged']], 200);
  await R.settle();
  const sv2 = flat(await sp.innerText('#oot-show'));
  assert.match(sv2, /For this show Use the side door on Pier Road/i);
  assert.match(sv2, SETRE);
  // Take-41 review: the ring on Pat's note jumped the page 132 px in a frame; it glides there first (footage only).
  if (RECORD) await glide(sp, sp.locator('#oot-show .sv-note'), { margin: 24, ms: 600 });
  R.say(sam, 'note');
  // Gig-day take-43 review: a ring round the note alone ran through its "For this show" label; the section is ringed.
  await R.show(sam, sp.locator('#oot-show .sv-sec', { has: sp.locator('.sv-note') }));
  await R.settle();
  // Request 121 (Rich's note on Video 34): the weak-signal line in two cues, shown for real. Sam's phone loses its
  // signal as the first is said (SHORTCUT: Playwright's context.setOffline stands in for the venue's Wi-Fi or phone
  // signal going down); the screen says it's offline, and everything on it is still there.
  // Calsongs review (Dec 14): one sentence, one cue: "With weak or no signal at the venue, this page still shows your last update."
  R.say(sam, 'more');
  await sam.ctx.setOffline(true);
  const sync = sp.locator('#oot-show .sv-sync');
  await sp.waitForFunction(() => /Offline — showing what this phone last loaded at/.test((document.querySelector('#oot-show .sv-sync') || {}).innerText || ''), null, { timeout: 10000 });
  // Gig-day take-40 review: the offline note (pinned to the page's bottom) covered "Use the side door on Pier Road"
  // half-way. The page glides to its end, where the note sits below everything (footage only; a person would swipe).
  if (RECORD) await glide(sp, sync, { to: 1e6, ms: 600 });
  const offline = async () => {
    const t = flat(await sp.innerText('#oot-show'));
    assert.match(t, TIMES);
    assert.match(t, WHERE);
    assert.match(t, /For this show Use the side door on Pier Road/i);
    assert.match(t, SETRE);
  };
  await offline();   // everything Sam's phone last loaded is still on the screen with no signal
  // "Offline — showing what this phone last loaded at …", rung for the whole line (a ring round "this page" would be
  // the whole screen, which reads as no ring at all: first gig-day re-take, Dec 14).
  // Gig-day take-43 review: at the page's end the note sits ~3 px under "Who sees what here?", and the ring (drawn 5 px
  // outside what it rings) ran through that line. The ring's top is drawn on the note's own top edge instead.
  const syncRing = { waitFor: (o) => sync.waitFor(o), scrollIntoViewIfNeeded: async () => {},
    boundingBox: async () => { const b = await sync.boundingBox(); return { x: b.x, y: b.y + 6, width: b.width, height: b.height - 6 }; } };
  await RR.along(sam, 'more', [[[syncRing], 'signal']]);
  await R.settle();
  await R.closing(sam, 'next');
  R.seg.end(g, sam);
  R.allQuotedChecked();
  // Off camera, still offline: Sam closes Tonight and opens it again from Home. It opens from what the phone last loaded.
  await sp.click('#oot-show .sv-close');
  await sp.waitForFunction(() => !document.querySelector('#oot-show .sv-card') || getComputedStyle(document.getElementById('oot-show')).display === 'none', null, { timeout: 10000 });
  await sp.locator('#oot-twin .oot-pill-gig').click();
  await sp.waitForSelector('#oot-show .sv-card .sv-songs', { timeout: 10000 });
  await offline();
  await sam.ctx.setOffline(false);   // back online, so Sam's Got it writes have synced before they're read below

  // What it left behind: both of Sam's notices acknowledged.
  // The last Got it's write can still be on its way when the lesson ends: read again for up to 10 s.
  let notes = [];
  for (let k = 0; k < 20; k++) { notes = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((n) => n.kind !== 'setlist'); if (notes.filter((n) => n.ackAt).length >= 1) break; await new Promise((r) => setTimeout(r, 500)); }
  assert.equal(notes.length, 4, 'the sound-check change: one notice for each of the four musicians');
  assert.equal(notes.filter((n) => n.ackAt).length, 1, 'Sam has it (the others weren\'t on camera)');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vs = RECORD ? await sp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), sam.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(sam, vs, closedAt);
  if (RECORD) keepTake(L, { sam: vs }, R);
  if (RECORD) console.log('[TUT-D cut]', JSON.stringify(cut2(L, { sam: vs }, R.cues, R.segs, R.zooms)));
});
