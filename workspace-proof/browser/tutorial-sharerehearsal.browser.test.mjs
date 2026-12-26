// Browser story TUT-SHREH (TUT-RECUT lesson 17a, re-made Dec 13 for Rich): "Share a rehearsal", live in template 2,
// paced by tutorial-paced.mjs. Replaces the old stills cut (share-rehearsal-options) and drops its native-calendar part.
// It starts from the lesson band (lesson-band.mjs) on Thursday Dec 10: Harbor Street Band with its history, and the
// rehearsal Run-through for Pier Street on Tuesday Dec 15 (7:00–9:00 PM, The Garage, 12 Elm Street), as "Find a rehearsal
// date everyone can make" confirmed it. Sam: Home → Calendar → Dec 15 → the rehearsal's ⋮ → Share rehearsal →
// what gets sent (ringed) → band chat, a bandmate, text or email (ringed) → Harbor Street Band chat → the green note.
// Pat: the rehearsal in the band chat. Ends: "Next: Send a gig offer, then book it." The two calendar-file buttons are named and ringed, not
// tapped (every option is named, Dec 13; no native-calendar demo).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, rehearsals including Run-through for Pier Street, setlists, pay,
//     chat, contacts) is written straight to the emulator database with admin access (lesson-band.mjs seedHistory);
//     join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test, off camera; Eli, Jo, Dana and Maya join on phones
//     that are closed straight after; the art and profile photos go to the app's pickers with setInputFiles;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples (page.evaluate), badges in the cut; a toast is waited out, never
//     hidden.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { toastTap, keepCut } from './tutorial-recut.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat } from './tutorial-kit.mjs';
import { lessonBand, REHEARSALS, BANDS } from './lesson-band.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('share-rehearsal', { v2: true });
const RH = REHEARSALS.find((r) => r.rid === 'reh-dec15'), REH = RH.title, BAND = BANDS.harbor.name;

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

const EXPLORE = !!process.env.OOT_CAL_EXPLORE;

test('TUT-SHREH Share a rehearsal: Sam sends the rehearsal to the band chat; Pat sees it there', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const init = L.INIT;   // every phone, filmed or not: the kit's clock and the New here? banner dismissed (kit 8a1f457)
  const pat = await J.phone('TUTSHREH-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('TUTSHREH-sam', [], L.INIT, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  void init;
  await lessonBand(J, testEnv, { pat, sam });
  await J.closeOverlays(p);
  // Off camera: Pat has the band chat open.
  await J.openTab(p, 'chat', '#chat-threads .chat-band-row');
  await p.locator('#chat-threads .chat-band-row .chat-thread-open').click();
  await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
  await J.openTab(sp, 'home', '#home-menu-btn');
  await artShows(sp);   // rule 7: the filmed Home has its logo and photo
  if (RECORD) await sp.waitForTimeout(8500);   // the toasts have gone

  let g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'hook');
  await P.settle(sam);
  R.say(sam, 'cal');
  await P.tap(sam, '#tb-cal', 'Calendar');
  await sp.waitForSelector('#sc-cal .dc');
  if (await sp.locator('#cal-drawer').isVisible()) await J.closeOverlays(sp);
  const day = sp.locator('#sc-cal .dc', { has: sp.locator('.dn', { hasText: /^15$/ }) }).first();
  // Take-3 review: the header's Next rehearsal shortcut opens the same card, so it's named and ringed as the other route.
  const nextReh = sp.locator('#cal-next-rehearsal');
  await nextReh.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(await nextReh.getAttribute('aria-label'), /^Next rehearsal: /);
  R.say(sam, 'route');
  await P.show(sam, nextReh);
  R.say(sam, 'date');
  await P.quick(sam, day);
  const card = sp.locator('#cal-drawer .cal-event-detail-card', { hasText: REH }).first();
  await card.waitFor({ state: 'visible', timeout: 10000 });
  R.say(sam, 'dots');
  await P.quick(sam, card.locator('.cal-ev-kebab'));
  const share = sp.locator('.cal-ev-menu .cal-ev-share').first();
  await share.waitFor({ state: 'visible', timeout: 10000 });
  if (EXPLORE) console.log('[EXPLORE menu]', JSON.stringify(await sp.locator('.cal-ev-menu').first().innerText()));
  // Sam's ⋮ here has one item (Share rehearsal), so no menu line (menuOneItem, HARD RULE 1).
  R.say(sam, 'share');
  await P.tap(sam, share, 'Share rehearsal');
  const one = sp.locator('#oot-schedshare .ss-one');
  await one.waitFor({ state: 'visible', timeout: 10000 });
  if (EXPLORE) console.log('[EXPLORE sheet]', JSON.stringify(await sp.locator('#oot-schedshare').innerText()));
  assert.equal(flat(await one.innerText()), REH + ' Tue, Dec 15 · 7:00–9:00 PM ' + RH.loc, 'TRUTH: the rehearsal "Find a rehearsal date" booked');
  R.say(sam, 'what');
  await RR.along(sam, 'what', [[one, 'preview']]);
  const ss = (c) => sp.locator('#oot-schedshare ' + c);
  R.say(sam, 'ways');
  // Review r1-D: the line names four routes; the ring ended on one of them. The Send to block is ringed as a whole.
  // Language review (Dec 23): each button is ringed as it is named (button-row rule).
  await RR.along(sam, 'ways', [[ss('.ss-chat'), 'Harbor Street Band chat'], [ss('.ss-member'), 'a bandmate'], [ss('.ss-text'), 'text message'], [ss('.ss-email'), 'email']]);
  // Take-4 film: the first "calendar file" says which calendar it's for (wording rule). Take-5 review: in on-screen
  // order (Share on the left, then Download).
  R.say(sam, 'files');   // named and ringed, not tapped (no native-calendar demo)
  await RR.along(sam, 'files', [[ss('.ss-ics'), 'Share calendar file']]);
  R.say(sam, 'files2');
  await RR.along(sam, 'files2', [[ss('.ss-icsdl'), 'Download calendar file']]);
  // Calsongs review (Dec 14): the sheet's own note, said and rung: a calendar file doesn't follow later changes.
  assert.equal(flat(await ss('.ss-ics-note').innerText()), 'Calendar files: one-time copy. Future changes won\u2019t update automatically.');
  R.say(sam, 'onetime');
  await RR.along(sam, 'onetime', [[ss('.ss-ics-note'), 'A calendar file']]);   // take-3 review: ringed from the line's start
  R.say(sam, 'chat');
  await toastTap(R, P, sam, '#oot-schedshare .ss-chat', BAND + ' chat', 'sent', new RegExp('^Rehearsal sent to ' + BAND + ' chat$'));
  // Take-3 review: Pat's phone showed 3.5 s before it was named; it's named on Sam's phone, then the cut.
  R.say(sam, 'topat');
  await R.until(1, 0.1);
  R.seg.end(g, sam);

  // ── Pat's phone: the rehearsal in the band chat. ──
  await p.waitForFunction((t) => (document.getElementById('cmsgs') || {}).innerText.includes(t), REH, { timeout: 15000 });
  const msg = p.locator('#cmsgs [id^="msg-"]', { hasText: REH }).last();
  if (EXPLORE) console.log('[EXPLORE msg]', JSON.stringify(await msg.innerText()));
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'pat');
  await RR.along(pat, 'pat', [[msg, 'Here it is']]);
  if (RECORD) await p.waitForTimeout(1500);   // calsongs review: the message is seen a moment before the Up next card
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-SHREH taps]', JSON.stringify(P.taps()));
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { sam: vs, pat: vp }, R);   // the footage and cut plan, kept for a later re-cut (recut-kept.mjs)
  if (RECORD) console.log('[TUT-SHREH cut]', JSON.stringify(cut2(L, { sam: vs, pat: vp }, R.cues, R.segs, R.zooms)));
});
