// Browser story TUT-SUB (Dec 12; recut TUT-RECUT 20, from sub-gig 7–12): the lesson "Bring in a sub for a gig", on two
// phones, in template 2, paced by tutorial-paced.mjs. Harbor Street Band has its five people, its logo and band photo,
// Pat's, Sam's and Ed's profile photos, and a gig on Saturday Dec 19. Rosa (the sub) has joined off camera with an
// invitation link, like any musician (inviting is taught once, in "Invite your musicians").
// Pat: Rosa's ⋮ → Change role… → Guest. Rosa: the band bar says Guest; Calendar → the gig. Paying her is one line
// pointing at "Split the gig pay" (tutorial-pay), where the flat fee is taught.
//
// It also proves what a guest is: Rosa can read the gig, and can't read pay (rules).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Ed, Jo and
//     Dana join on phones that are closed straight after; Sam's phone is closed once he has joined (not in this lesson);
//   - Rosa joins off camera, through the app's own invitation and sign-up (J.join), and Pat sets her instrument off camera;
//   - the band's logo and photo and the profile photos are given to the app's pickers with setInputFiles, off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - the gig is added off camera through Calendar;
//   - what a guest can't read is checked in the emulator with the rules applied, as Rosa (testEnv.authenticatedContext
//     reads her own rules-checked view), not through the app;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, CAST, CTX2, BAND, setInstruments, myPhoto, PORTRAITS } from './tutorial-kit.mjs';
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { calendarKey, bothWays, walkMenu, tapToast, gigDetails } from './tutorial-calfind.mjs';
import { artShows, paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('sub-gig', { v2: true });
const GIG = 'Lighthouse Winter Dance', VENUE = 'Lighthouse Pavilion';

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

test('TUT-SUB Bring in a sub for a gig: Rosa has joined; Pat makes her a Guest; Rosa sees Guest and the gig', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTSUB-pat', [], L.INIT, L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const rosa = await J.phone('TUTSUB-rosa', [], L.INIT, L.VCTX);
  await rollCamera(rosa);   // its clock starts at its first frame (tutorial-roll.mjs)
  const rp = rosa.page;
  const sam = await J.phone('TUTSUB-sam', [], init, CTX2);
  await harborStreet(J, pat, sam, { init });
  await sam.ctx.close();
  await J.addGig(p, { months: 0, day: 19, name: GIG, venue: VENUE, settime: '8:00 PM' });
  await J.closeOverlays(p);
  // Off camera: Rosa joins by her invitation link, like any musician, and Pat notes what she plays.
  await J.join(rosa, await J.inviteLink(p), CAST.rosa.name, CAST.rosa.email, BAND);
  if (PORTRAITS.rosa) await myPhoto(J, rp, 'rosa');   // her own profile photo, on her phone
  await artShows(rp);
  assert.equal(flat(await rp.innerText('#oot-band-bar .bb-role')), 'Musician', 'a new person joins as a musician');
  await setInstruments(J, p, [CAST.rosa.name]);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 10: every lesson starts on Home, with the band's logo and photo
  const rosaRow = p.locator('#ml [data-mid]', { hasText: CAST.rosa.name }).first();
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat makes her a guest. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await P.quick(pat, p.locator('#tb-band'));   // rule 18: the button the opening line names
  await rosaRow.waitFor({ timeout: 15000 });
  R.say(pat, 'rosajoined');
  await R.showEach(pat, [rosaRow]);
  R.say(pat, 'rosadots');
  await P.quick(pat, rosaRow.locator('.oot-pop-kebab'));
  const chg = p.locator('.cal-ev-menu .mbr-role-item');
  assert.equal(flat(await chg.innerText()), '★ Change role… Now: Musician');
  const items = p.locator('.cal-ev-menu .cal-ev-item');
  assert.deepEqual(await items.evaluateAll((els) => els.map((e) => e.querySelector('.songs-sheet-btn-label').innerText.trim())), ['Edit name & instrument', 'Change role…', 'Remove from band…']);
  await R.until(1, 0);   // the tap's own 2 s hold showed the sheet; a settle here left 3.7 s before the menu line
  await walkMenu(R, pat, items, 'menu');   // Rich, Dec 13: every option ringed, top to bottom
  R.say(pat, 'role');
  await P.quick(pat, chg);
  await p.waitForSelector('#oot-roles .roles-row');
  R.say(pat, 'guest');
  await tapToast(R, pat, p.locator('#oot-roles .roles-row', { hasText: CAST.rosa.name }).locator('.roles-set[data-role="guest"]'), 'Guest', 'updated', /^Role updated$/, P);   // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end
  await p.waitForFunction(() => /Guest/.test([...document.querySelectorAll('#ml [data-mid]')].find((x) => /Rosa Diaz/.test(x.innerText)).innerText), null, { timeout: 15000 });
  // Hold on what was picked, ringed (Rich, Dec 13): Rosa's line in the roles sheet, or on Mates once it has closed.
  const rolesRow = p.locator('#oot-roles .roles-row', { hasText: CAST.rosa.name });
  await R.showEach(pat, [(await rolesRow.isVisible()) ? rolesRow : rosaRow], 1200);   // no settle after it: the switch's own 1.2 s hold follows (the gap was 6.6 s)
  R.seg.end(g, pat);

  // ── Rosa, a guest. ──
  await rp.waitForFunction(() => /Guest/.test((document.querySelector('#oot-band-bar .bb-role') || {}).textContent || ''), null, { timeout: 15000 });
  await artShows(rp);
  if (RECORD) await rp.waitForTimeout(800);
  g = R.seg.start(rosa, 'rosa');
  await P.hold(rosa, 1200);   // the screen is up before its line is said
  R.say(rosa, 'sees');
  await P.show(rosa, rp.locator('#oot-band-bar .bb-role'));
  await P.settle(rosa);
  R.say(rosa, 'cal');
  await P.quick(rosa, rp.locator('#tb-cal'));
  await rp.waitForSelector('#sc-cal.on .dc');
  assert.equal(await rp.locator('#cal-viewseg button[data-v="month"]').getAttribute('aria-pressed'), 'true', 'a new phone opens on Month');
  await R.until(1, 0);   // the line is said in full; the tap's own 2 s hold already showed Month (a settle here left 3.7 s of still calendar)
  // BOTH-WAYS (Rich via the coordinator, Dec 13; replaces ONE-WAY): the gig's date, then the gig, both ringed; the header's
  // Next-gig shortcut ringed while the day is open (ringed only, never tapped); then the gig is tapped, and Gig details has
  // the time and place Rosa needs. The gig is the band's next gig (asserted), so the shortcut is honest.
  R.say(rosa, 'date');
  if (RECORD) R.afterNextTap(async () => { await rp.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' }); await rp.waitForTimeout(600); });
  await P.quick(rosa, rp.locator('#sc-cal .dc', { has: rp.locator('.dn', { hasText: /^19$/ }) }).first());
  const card = rp.locator('#cal-drawer .cal-event-detail-card').first();
  await card.waitFor({ state: 'visible' });
  assert.match(flat(await card.innerText()), new RegExp(GIG + '.*8:00 PM.*Lighthouse Pavilion'));
  await R.showEach(rosa, [card.locator('.cal-event-title')], 900);   // "then the gig": ringed as it is said
  R.say(rosa, 'short');
  const nextGig = rp.locator('#cal-next-gig-widget');
  assert.equal(flat(await nextGig.innerText()), 'Next gig Dec 19', 'the shortcut is honest: this gig is the next gig');
  await R.showEach(rosa, [nextGig], 1200);
  const det = rp.locator('#gig-detail-modal.on');
  if (RECORD) R.afterNextTap(async () => { await det.locator('.r366-gig-grid').waitFor({ state: 'visible', timeout: 10000 }); await rp.waitForTimeout(400); });   // Dec 13 rehearsal: 3.7 s before the details walk at 1.2 s
  await P.quick(rosa, card.locator('.cal-event-title'));
  await det.locator('.r366-gig-grid').waitFor({ state: 'visible', timeout: 10000 });
  // GIG-DETAILS (Rich, Dec 13): what Rosa's Gig details shows, in screen order, each ringed as it's named. A guest sees
  // no flyer button until there's a flyer, no setlist button without a setlist, and no booking contact.
  await gigDetails(R, rosa, ['Date', 'Venue', 'Street address', 'City', 'Load-in', 'Sound check', 'Set time', 'Notes'], [['det1', 4], ['det2', 4]]);
  R.say(rosa, 'pay');
  await P.show(rosa, det.locator('.r366-gig-title'));
  await P.settle(rosa);
  await R.closing(rosa, 'next');
  R.seg.end(g, rosa);
  R.allQuotedChecked();
  console.log('[TUT-SUB taps]', JSON.stringify(P.taps()));

  // What it left behind: Rosa is a guest; with the rules on, she can read the gig but not pay.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const ms = await listDocs(testEnv, `bands/${B}/memberships`);
  const rosaM = Object.entries(ms).find(([, m]) => m.displayName === CAST.rosa.name);
  assert.equal(rosaM[1].role, 'guest');
  const db = testEnv.authenticatedContext(rosaM[0]).firestore();
  const ev = await db.collection(`bands/${B}/events`).get();
  assert.ok(ev.docs.length >= 1, 'a guest reads the gigs');
  await assert.rejects(db.collection(`bands/${B}/pay`).get(), /permission|PERMISSION/i, 'a guest can\'t read pay');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vr = RECORD ? await rp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), rosa.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt); checkRoll(rosa, vr, closedAt);
  if (RECORD) keepTake(L, { pat: vp, rosa: vr }, R);
  if (RECORD) console.log('[TUT-SUB cut]', JSON.stringify(cut2(L, { pat: vp, rosa: vr }, R.cues, R.segs, R.zooms)));
});
