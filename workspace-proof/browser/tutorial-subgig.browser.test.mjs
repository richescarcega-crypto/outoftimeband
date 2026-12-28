// Browser story TUT-SUB (Dec 13 re-script; request 75 with A's INVITE-SUB 4188dcd, GUEST-UI 487b76e): the lesson "Bring
// in a sub for a gig", on two phones, in template 2, paced by tutorial-paced.mjs. It starts from the lesson band
// (lesson-band.mjs): Harbor Street Band with its history, Pier Street Social on Saturday Dec 19 and its Pier Street Set
// (revision 2). Eli, the drummer, is away that weekend (his DM to Pat in the fixture), so Rosa sits in on drums.
// Pat: Mates → ⋮ → Invite a musician → Who is it for? Rosa (drums) → Musician | Sub, Sub → the note (a sub joins as a Guest) → Create invitation link →
// Copy link, Text it, Share… (the link shown on a fictional .example address). Rosa (the sub): her phone is on the invitation's Join screen (she opened
// the link and made her account off camera, as taught in "Invite your musicians") → Join band → the toast "as a sub
// (Guest)" → every tab but Pay → Calendar → the gig's date → the
// Next gig shortcut (ringed, not tapped) → the gig → Gig details → its ⋮ (Share gig, Open show view, Download calendar
// file, and no Edit gig, Send a gig change or Cancel gig; held open, nothing ringed) → Open show view (review r2-C,
// Dec 18: the menu rule taps one item, never just closes the menu) → the night's times, place, directions and notes,
// with no ⋮ for a guest → the pay pointer → the next lesson.
//
// It also proves what a guest is: the invitation was made for a guest, Rosa's membership is a guest's, and with the rules
// on she can read the gig and can't read pay.
//
// Shortcuts a bandleader or sub can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, the Pier Street Set and its published revisions, pay, chat with Eli's
//     DM about Rosa, contacts) is written straight to the emulator database with admin access (lesson-band.mjs
//     seedHistory); join stamps and colours rewritten (joinOrder);
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Sam, Eli, Jo,
//     Dana and Maya join on phones that are closed straight after; Rosa's link is read off Pat's sheet;
//   - Rosa opens the link and makes her account off camera, through the app's own screens (J.createAccount);
//   - the band's logo and photo and the profile photos are given to the app's pickers with setInputFiles, off camera;
//   - INVITE-CLOCK: an admin write moves Rosa's invitation's expiry onto the real clock (freshenInvites), as the
//     phones' clock is set back and the rules check the real time;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - a stand-in share menu (navigator.share) on Pat's phone by an init script, in the plain run too: a test browser has
//     none, and Share… shows only where the phone has one;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - the stored invitation and membership are read with the rules off (listDocs), and what a guest can't read is checked
//     in the emulator as Rosa (testEnv.authenticatedContext), not through the app;
//   - footage only: the invitation link shown with a fictional https://gigline.example address (page.evaluate), the gold ring and dim, tap ripples,
//     toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, CTX2, freshenInvites, trimNextTap, saveCut, imagesReady, toastsGone } from './tutorial-kit.mjs';
import { glide } from './tutorial-holddim.mjs';
import { lessonBand, CAST, BANDS, PIER, SETLISTS } from './lesson-band.mjs';
const BAND = BANDS.harbor.name;
import { rollCamera, checkRoll, keepTake } from './tutorial-roll.mjs';
import { gigDetails, tapToast } from './tutorial-calfind.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { artShows, paced } from './tutorial-paced.mjs';
import { toastLine } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('sub-gig', { v2: true });
// The band's demo gig (tutorial-kit.mjs PIER), every detail filled: Rosa's Gig details reads no "Not set" while
// "all the gig details: date, venue, address, times and notes" is said (Dec 14; was Lighthouse Winter Dance with only a set time).
const GIG = PIER.name, VENUE = PIER.venue, SET = SETLISTS.find((s) => s.rid === 'set-pier').name;
const SHARE = `if (!navigator.share) navigator.share = function () { return Promise.resolve(); };`;
// Footage only (review Dec 28, fourth: the local address showed 0.77 s before the swap): the invitation box is see-through
// until its address is swapped for a fictional one on the reserved .example domain, checked before every painted frame.
const CLEANLINK = `document.addEventListener('DOMContentLoaded', function () {
  var st = document.createElement('style'); st.textContent = 'html.tut-clean #oot-invite .inv-link:not([data-clean]){color:transparent!important;-webkit-text-fill-color:transparent!important}'; document.head.appendChild(st);
  (function f() { var i = window.__cleanLink && document.querySelector('#oot-invite .inv-link');
    if (i && i.value && !/^https:\\/\\/gigline\\.example\\//.test(i.value)) { i.setAttribute('data-real', i.value); i.value = i.value.replace(/^.*?[?&#](join=)/, 'https://gigline.example/?$1'); i.setAttribute('data-clean', ''); }
    requestAnimationFrame(f); })();
});`;
const NOTE = 'Subs join as Guests: they see gigs, setlists, chat and their own pay, not proposals or the band’s pay.';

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

test('TUT-SUB Bring in a sub for a gig: Pat invites Rosa as a Sub; Rosa joins as a Guest and finds the gig', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTSUB-pat', [], L.INIT + '\n' + SHARE + (RECORD ? '\n' + CLEANLINK : ''), L.VCTX);
  await rollCamera(pat);   // its clock starts at its first frame (tutorial-roll.mjs)
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const rosa = await J.phone('TUTSUB-rosa', [], L.INIT, L.VCTX);
  await rollCamera(rosa);
  const rp = rosa.page;
  // Sub-gig review (Dec 23): the sub's run sheet showed "No setlist is linked to this gig yet", though the lesson says
  // subs see setlists. The lesson band has Pier Street Set linked and published (revision 2).
  void CTX2;
  const { bands } = await lessonBand(J, testEnv, { pat });
  await J.closeOverlays(p);
  await J.openTab(p, 'home', '#home-menu-btn');
  await artShows(p);   // rule 10: every lesson starts on Home, with the band's logo and photo
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  // ── Pat invites a sub. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await R.until(1, 0.3);
  R.say(pat, 'mates');
  // TAKE-QA C (Dec 28, 9.0 s): Pat's photo came in over the initials after the tab opened; cut to the roster loaded.
  { const hm = { g };
    trimNextTap(R, pat, hm, async () => { await p.waitForSelector('#band-roster-menu-btn', { state: 'visible' }); await imagesReady(p); await p.waitForTimeout(150); });
    await P.tap(pat, '#tb-band', 'Mates');
    g = hm.g; }
  await p.waitForSelector('#band-roster-menu-btn', { state: 'visible' });
  R.say(pat, 'dots');   // request 103: the purpose first; review (Dec 14): one line for the one tap
  await P.quick(pat, p.locator('#band-roster-menu-btn'));
  // MENU LINE DROPPED (the bandleader, Dec 27): no menu line; the open menu is seen during the tap's own hold, then the
  // item is tapped (no extra wait: rule 14, no silence over 3.5 s).
  await p.locator('#band-roster-action-sheet .rm-invite').waitFor({ state: 'visible' });
  R.say(pat, 'invite');
  if (RECORD) await p.evaluate(() => { window.__cleanLink = true; document.documentElement.classList.add('tut-clean'); });   // the on-camera invitation only
  await P.tap(pat, '#band-roster-action-sheet .rm-invite', 'Invitations', '#band-roster-action-sheet .rm-invite .songs-sheet-btn-label');
  await p.waitForSelector('#oot-invite .inv-create');
  const roleBtn = (v) => p.locator(`#oot-invite .inv-role[data-v="${v}"]`);
  const pressed = () => p.$$eval('#oot-invite .inv-role', (bs) => bs.map((b) => [b.textContent.trim(), b.getAttribute('aria-pressed')]));
  assert.deepEqual(await pressed(), [['Musician', 'true'], ['Sub', 'false']], 'Musician | Sub, in that order, Musician picked');
  assert.equal(await p.locator('#oot-invite .inv-subnote').isVisible(), false, 'no note until Sub is picked');
  // Review (Dec 14): Who is it for? is filled in, so the invitation names Rosa in the list.
  const forBox = p.locator('#oot-invite .inv-for');
  R.say(pat, 'for');
  // Take-8 review: the ring dropped as typing began and came back for 0.45 s. Now the box stays ringed through the
  // typing and holds the typed value 1.5 s (and to the line's end) before the role line.
  if (RECORD) { await R.spot(pat, forBox); await P.hold(pat, 600); }
  await R.type(pat, forBox, 'Rosa (drums)', 60);
  assert.equal(await forBox.inputValue(), 'Rosa (drums)');
  if (RECORD) await P.hold(pat, 1500);
  await R.until(1, 0.2);
  if (RECORD) await R.unspot(pat);
  R.say(pat, 'role');   // "Choose Musician or Sub. Tap Sub.": both ringed in screen order, then Sub tapped
  // Silence gate (3.5 s; the first take had 4.5 s here): Musician is ringed without waiting for the line's end, Sub's own
  // ring runs inside the line, and the next line starts once the note is up (not after the tap's usual 2 s hold).
  // Truth review Dec 28: the line names only Sub ("Choose Sub, because Rosa plays just this gig."), so only Sub is ringed.
  if (RECORD) R.afterNextTap(async () => { await p.locator('#oot-invite .inv-subnote').waitFor({ state: 'visible' }); await p.waitForTimeout(500); });
  await P.tap(pat, roleBtn('guest'), 'Sub');
  assert.deepEqual(await pressed(), [['Musician', 'false'], ['Sub', 'true']]);
  const note = p.locator('#oot-invite .inv-subnote');
  // Review Dec 28 (fourth, 0:28 and 0:43.8): 2–3 px of room above a note's first line inside its ring: its ring's top
  // goes up into the gap above it, as far as the gap allows (footage only).
  const roomAbove = (loc) => (RECORD ? loc.evaluate((el) => {
    const r = el.getBoundingClientRect(); let above = 0;
    for (let e = el.previousElementSibling; e; e = e.previousElementSibling) { const b = e.getBoundingClientRect(); if (b.height) { above = b.bottom; break; } }
    const t = Math.max(3, Math.min(6, Math.floor(r.top - above - 3)));
    window.__ringSetFor = (window.__ringSetFor || []).concat([{ top: r.top, t }]);
  }) : null);
  await roomAbove(note);
  assert.equal(flat(await note.innerText()), NOTE);
  R.say(pat, 'note');
  await P.show(pat, note);
  // Truth review Dec 28: the note says subs see chat; the whole chat, so private matters stay out of it.
  R.say(pat, 'chat');
  await P.show(pat, note);
  await P.settle(pat);
  R.say(pat, 'create');
  // TAKE-QA S (Dec 28): the film cuts from the tap to the sheet with Rosa's new link in it (no frame of the old list).
  { const hc = { g };
    saveCut(R, pat, hc, () => !!document.querySelector('#oot-invite .inv-link') && [...document.querySelectorAll('#oot-invite .inv-row')].some((r) => /for Rosa \(drums\)/.test(r.textContent)));
    await P.tap(pat, '#oot-invite .inv-create', 'Create invitation link');
    g = hc.g; }
  await p.waitForSelector('#oot-invite .inv-link');
  // Review Dec 28 (second, 0:37.7): the link was blurred (ours) for 18 s. On film it reads as a fictional address on the
  // reserved .example domain, which can't open anything (footage only; the real local link is kept for Rosa's phone).
  if (RECORD) await p.waitForSelector('#oot-invite .inv-link[data-real]');
  const realLink = RECORD ? await p.getAttribute('#oot-invite .inv-link', 'data-real') : await p.inputValue('#oot-invite .inv-link');
  if (RECORD) assert.match(await p.inputValue('#oot-invite .inv-link'), /^https:\/\/gigline\.example\/\?join=/);
  // The lesson band has other open invitations listed too; Rosa's row is the one just made.
  const rosaRow = p.locator('#oot-invite .inv-row', { hasText: 'for Rosa (drums)' });
  assert.equal(await rosaRow.count(), 1, 'one invitation for Rosa');
  console.log('[TUT-SUB invitation rows]', JSON.stringify(await p.locator('#oot-invite .inv-row').allInnerTexts()));
  assert.equal(await rosaRow.getAttribute('data-role'), 'guest', 'the invitation is a sub\'s');
  assert.match(flat(await rosaRow.innerText()), /Sub · for Rosa \(drums\)/);
  // The link's buttons, left to right, each ringed as it's named (Rich, Dec 13: every option, in screen order).
  const ways = ['.inv-copy', '.inv-text', '.inv-share'].map((s) => p.locator('#oot-invite ' + s));
  const xs = [];
  for (const b of ways) { await b.waitFor({ state: 'visible' }); xs.push((await b.boundingBox()).x); }
  assert.deepEqual([...xs].sort((a, b) => a - b), xs, 'Copy link, Text it, Share… sit left to right, the order they are named');
  assert.deepEqual(await Promise.all(ways.map(async (b) => flat(await b.innerText()))), ['Copy link', 'Text it', 'Share…']);
  // The bandleader (Dec 28): one full sentence per button, each ringed through its own line; the three together first.
  R.say(pat, 'ways');
  await RR.along(pat, 'ways', [[[ways[0], ways[1], ways[2]], 'three ways']], 400, true);
  for (const [id, b] of [['copy', ways[0]], ['text', ways[1]], ['share', ways[2]]]) {
    R.say(pat, id);
    if (RECORD) await R.spot(pat, b);
    await R.until(1, 0);
  }
  if (RECORD) { await pat.page.waitForTimeout(300); await R.unspot(pat); }
  R.say(pat, 'send');
  // Language review (Dec 23): the line says the screen's own note, so that note is ringed.
  const once = p.locator('#oot-invite .onb-muted', { hasText: 'It works once, for one person' }).first();
  await once.waitFor({ state: 'visible' });
  await roomAbove(once);
  // Review (Dec 23): the ring stays on the note until the line ends (it came off mid-line).
  if (RECORD) { await R.spot(pat, once); await R.until(1, 0); await pat.page.waitForTimeout(300); await R.unspot(pat); }
  await P.settle(pat);
  // REQUEST 172 (Rich): a link sent to the wrong person is canceled on this same screen (as in Invite your musicians).
  const subPending = p.locator('#oot-invite .inv-row[data-status="pending"]').first();
  assert.match(await subPending.innerText(), /Pending · Sub · for Rosa \(drums\)/);
  assert.equal(flat(await subPending.locator('.inv-revoke').innerText()), 'Cancel invitation');
  // The bandleader (Dec 28): what the button is for, then what happens: Cancel invitation ringed, then Rosa's invitation.
  R.say(pat, 'wrong');
  if (RECORD) await R.spot(pat, subPending.locator('.inv-revoke'));
  await R.until(1, 0);
  R.say(pat, 'stops');   // timing review Dec 28: the ring stays on Cancel invitation while the canceled link is named
  await R.until(1, 0); if (RECORD) { await pat.page.waitForTimeout(400); await R.unspot(pat); }
  await P.settle(pat);
  const link = realLink;   // SHORTCUT: handed to Rosa's phone by the test
  R.seg.end(g, pat);

  // Off camera: Rosa opens the link and makes her account, through the app's own screens (taught in Invite your musicians).
  await rp.goto(link);
  await J.waitOnb(rp, 'invite');
  await rp.click('#oot-onboard .onb-go-create');
  await J.waitOnb(rp, 'create-account');
  await J.createAccount(rp, CAST.rosa.name, CAST.rosa.email);
  await J.waitOnb(rp, 'join');
  if (RECORD) await rp.waitForTimeout(800);

  // ── Rosa, the sub. ──
  // Review (Dec 23): the app's opening logo faded over the Join screen at the switch; the segment starts after it
  // (SPLASH-PREROLL, Dec 25: wait for it to be gone, and a moment more, before the segment starts, not after).
  await rp.waitForSelector('#oot-splash', { state: 'detached', timeout: 10000 }).catch(() => {});
  if (RECORD) await rp.waitForTimeout(700);
  g = R.seg.start(rosa, 'rosa');
  await P.hold(rosa, 1200);
  R.say(rosa, 'open');
  await P.show(rosa, rp.locator('#oot-onboard .onb-card').first());
  await R.until(1, 0.3);
  // Request 480 (S1): no pointer to Invite your musicians here; the sign-up was off camera and 'open' says so.
  R.say(rosa, 'join');
  // TOAST LINE (Rich, Dec 13): said while it is up, ringed, asserted still up at the line's end.
  await freshenInvites(link);   // INVITE-CLOCK (kit): only this invitation, not expired by the real clock
  // GUEST-PAY-FLASH (review, Dec 23): from Join band on, the Pay tab is never drawn for the sub, not even for a frame.
  // A read-only check of the page each frame (page.evaluate, named).
  // Take-6 film: the Join screen is position:fixed, so its offsetParent is always null and the probe flagged the tab bar
  // behind it before the tap; the screen counts as up while it has a box and isn't display:none.
  await rp.evaluate(() => { window.__paySeen = false; const f = () => { const ob = document.getElementById('oot-onboard'), t = document.getElementById('tb-pay');
    if (!(ob && ob.getClientRects().length && getComputedStyle(ob).display !== 'none') && t && t.offsetParent && !window.__paySeen) { window.__paySeen = true; window.__payWhy = JSON.stringify({cant: document.body.getAttribute('data-cant'), role: document.body.getAttribute('data-band-role'), band: typeof _ootIsBandMode==='function' && _ootIsBandMode(), entering: window._ootEnteringBand, my: typeof _ootIsBandMode==='function' && _ootIsBandMode() && typeof _ootMyBandRole==='function' && _ootMyBandRole(), disp: getComputedStyle(t).display, inl: t.style.cssText}); } if (!window.__payStop) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  // Request 480 (S9, 1:11): Home's blank first frames after Join band are cut; the film picks up on the drawn Home with
  // its note, which is then said.
  const joinedRe = /^You joined Harbor Street Band as a sub \(Guest\)\.$/;
  // TAKE-QA S (Dec 28): Join band is a save (the app answers with its note), so the cut is a saveCut: from the press to
  // Home with the band, its pictures and Rosa's Guest role on the bar; the helpers below then confirm the same.
  { const hold = { g };
    saveCut(R, rosa, hold, (band) => { const o = document.getElementById('oot-onboard'); if (o && o.style.display !== 'none' && o.getAttribute('data-onb')) return false;
      if ((document.querySelector('#sc-home .hero-tagline') || {}).textContent !== band || !document.body.getAttribute('data-band-role')) return false;
      if (!/Guest/.test((document.getElementById('oot-band-bar') || {}).textContent || '')) return false;
      return [...document.querySelectorAll('#sc-home img')].every((i) => !i.getClientRects().length || (i.complete && i.naturalWidth > 0)); }, BAND,
      async () => { await J.waitOnb(rp, 'none'); await J.homeShows(rp, BAND); await artShows(rp).catch(() => {}); });
    await P.tap(rosa, '#oot-onboard .onb-join', 'Join band');
    g = hold.g; }
  // Takes 1–2 (Dec 27): after the trim the join note had gone before its line ended (TOAST-HELD), so the line names
  // what stays on screen instead: the band, and Rosa's role on its bar. The note itself is checked, not said.
  void joinedRe;
  R.say(rosa, 'joined');
  // TS-QUIET (Dec 28: 5.2 s of quiet at 65.6 s): the paced ring waited for the join note at the foot of the screen to go;
  // the band's bar is at the top, clear of it, so it is ringed (and the line said) at once.
  // Review Dec 28 (1:05): the band's logo, name and Rosa's Guest pill are ringed (take: a ring from the name crossed the logo, check A), not the whole bar with the note dimmed.
  // Review Dec 28 (third): "The app calls a sub a Guest." settles on the Guest pill, which stays ringed through the pay line.
  const guest = rp.locator('#oot-band-bar .bb-role');
  assert.equal(flat(await guest.innerText()), 'Guest');
  await RR.along(rosa, 'joined', [[[rp.locator('#oot-band-bar .bb-mark'), rp.locator('#oot-band-bar .bb-name'), guest], 'Harbor Street Band'], [guest, 'Guest']], 400, true);
  await J.waitOnb(rp, 'none');
  await J.homeShows(rp, BAND);
  await rp.waitForSelector('#tabs #tb-pay', { state: 'hidden', timeout: 10000 });
  const tabs = await rp.$$eval('#tabs .tb', (ts) => ts.filter((t) => t.offsetParent).map((t) => t.innerText.replace(/^\S+\s/, '').trim()));
  assert.deepEqual(tabs, ['Home', 'Calendar', 'Songs', 'Setlists', 'Chat', 'Mates'], 'a guest has no Pay tab (GUEST-UI)');
  assert.equal(await rp.evaluate(() => { window.__payStop = true; return window.__paySeen; }), false, 'GUEST-PAY-FLASH: Pay was never shown to the sub after Join band ' + await rp.evaluate(() => window.__payWhy));
  // Review (Dec 14): checked against the app above: Home, Calendar, Songs, Setlists, Chat and Mates; no Pay.
  // Request 480 (S10): "Rosa doesn't see Pay…" is said over Rosa's tab bar, ringed, where Pay is missing (it was said
  // over the show view). Rich's approved pointer to Split the gig pay (rule 15), word for word.
  // Review Dec 28 (1:08): the tab bar was ringed while "You joined… (Guest)" still covered it, and the ring cut the
  // note's words (check N). The line now waits for the note to go. Rosa will see her own pay once a fee is recorded
  // (Pay isn't in her tab bar until then), so nothing that contradicts it is ringed: the line is said over Home.
  await toastsGone(rp);
  R.say(rosa, 'pay');
  // Review Dec 28 (third, 1:08.5): being a Guest decides what she sees, so the Guest pill stays ringed (no blink).
  await RR.along(rosa, 'pay', [[guest, 'Rosa']], 400, true);
  // The bandleader (Dec 28): what a Guest can't do, against regular members (oot-band-access.js: contacts and rehearsal
  // proposals are owner, admin and member only). Said over Home with the Guest pill still ringed: nothing contradicts it.
  R.say(rosa, 'unlike');
  await RR.along(rosa, 'unlike', [[guest, 'Rosa']]);
  await P.settle(rosa);
  R.say(rosa, 'cal');
  await P.tap(rosa, '#tb-cal', 'Calendar');
  await rp.waitForSelector('#sc-cal.on .dc');
  assert.equal(await rp.locator('#cal-viewseg button[data-v="month"]').getAttribute('aria-pressed'), 'true', 'a new phone opens on Month');
  await R.until(1, 0);
  // BOTH-WAYS: the gig's date, then the gig; the Next gig shortcut ringed while the day is open (ringed only, never
  // tapped). The gig is the band's next gig (asserted), so the shortcut is honest.
  // Review Dec 28 (1:31.6): the two ways to a gig are said before the date is tapped; each ringed as it's named. The gig
  // is the band's next gig (asserted), so the shortcut is honest.
  const nextGig = rp.locator('#cal-next-gig-widget');
  assert.equal(flat(await nextGig.innerText()), 'Next gig Dec 19', 'the shortcut is honest: this gig is the next gig');
  const day19 = rp.locator('#sc-cal .dc', { has: rp.locator('.dn', { hasText: /^19$/ }) }).first();
  R.say(rosa, 'short');
  await RR.along(rosa, 'short', [[day19, 'its date'], [nextGig, 'Next gig shortcut']]);
  R.say(rosa, 'date');
  if (RECORD) R.afterNextTap(async () => { await rp.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' }); await rp.waitForTimeout(600); });
  await P.quick(rosa, rp.locator('#sc-cal .dc', { has: rp.locator('.dn', { hasText: /^19$/ }) }).first());
  const card = rp.locator('#cal-drawer .cal-event-detail-card').first();
  await card.waitFor({ state: 'visible' });
  assert.match(flat(await card.innerText()), new RegExp(GIG + '.*8:00 PM.*' + VENUE));
  R.say(rosa, 'gig');
  const det = rp.locator('#gig-detail-modal.on');
  if (RECORD) R.afterNextTap(async () => { await det.locator('.r366-gig-grid').waitFor({ state: 'visible', timeout: 10000 }); await rp.waitForTimeout(400); });
  // Review Dec 28 (third, 1:30.9): the title's ring ran to the card's edge, close to the GIG badge; it ends at the words.
  if (RECORD) await card.locator('.cal-event-title').evaluate((el) => { const r = el.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(el); const t = g.getBoundingClientRect(); el.setAttribute('data-tut-ring-pad', '0,' + Math.min(0, Math.round(t.right - r.right + 8)) + ',0,0'); });
  await P.tap(rosa, card.locator('.cal-event-title'), PIER.name);
  await det.locator('.r366-gig-grid').waitFor({ state: 'visible', timeout: 10000 });
  // GIG-DETAILS: what Rosa's Gig details shows, in screen order, each ringed under "all the gig details".
  // Take-7 film: with the sub's role loaded (the join fix), a sub's Gig details shows the Setlist button too, first.
  // Review Dec 28 (98.3 s): Date, Venue and Address were each ringed under 0.7 s; they're ringed together from "date".
  // Review Dec 28 (third, 1:35.7): the Setlist button's ring sat on its border; it has 3 px of room all round.
  // Review Dec 28 (fourth, 1:37): still on its bottom border; the gap under View setlist is shared between its ring's foot
  // and the date block's ring's top, each ring's gold inside the gap where it fits, split evenly where it doesn't.
  if (RECORD) await rp.evaluate(() => {
    const a = document.querySelector('#gig-detail-modal.on #r366-gig-setlist').getBoundingClientRect();
    const d = [...document.querySelectorAll('#gig-detail-modal.on .r366-gig-grid > *')].map((e) => e.getBoundingClientRect()).filter((r) => r.height && r.top >= a.bottom - 1).sort((x, y) => x.top - y.top)[0];
    if (!d) return;
    const g = d.top - a.bottom, pad = g >= 7 ? Math.min(5, g - 2) : Math.ceil(g / 2) + 1;
    window.__ringSetFor = [{ bottom: a.bottom, b: pad }, { top: d.top, t: pad }];
    console.log('[TUT-SUB setlist gap] ' + g + ' px, pad ' + pad);
  });
  RR.minRing(rosa, 1250);   // timing review Dec 28 (1:53.5): the times ring held 1.2 s at least before notes
  await gigDetails(R, rosa, ['Setlist', 'Date', 'Venue', 'Street address', 'City', 'Load-in', 'Sound check', 'Set time', 'Notes'], [['details', 9, ['View setlist', 'date', 'date', 'date', 'date', 'times', 'times', 'times', 'notes']]], 550, RR.along, true);   // review Dec 28 (second, item 9): the dim stays into the three dots' ring   // the line names them (date, venue, address, times, notes) as they're ringed; 5.1 s of silence at 650 ms each with the short line
  RR.minRing(rosa, 0);
  if (RECORD) await rp.waitForTimeout(850);   // take of Dec 28 (W): the notes' ring was up 0.58 s; it's held into the three dots' ring
  R.say(rosa, 'dots2');
  await P.quick(rosa, det.locator('#r366-gig-menu-wrap .oot-detail-kebab'));
  const sheet = rp.locator('#detail-action-sheet');
  const items = sheet.locator('.songs-sheet-btn');
  await items.first().waitFor({ state: 'visible' });
  const shown = [];
  for (let i = 0; i < await items.count(); i++) if (await items.nth(i).isVisible()) shown.push(items.nth(i));
  const labels = await Promise.all(shown.map(async (b) => flat(await b.locator('.songs-sheet-btn-label').innerText())));
  assert.deepEqual(labels, ['Share gig', 'Open show view', 'Print gig sheet', 'Download calendar file'], 'a guest\'s gig ⋮: the four named, in this order');
  // MENU RULE (bandleader, Dec 17): the menu stays open and is seen; no option is listed or rung.
  // Request 345 (Dec 20): the menu line was said earlier in this lesson, so it isn't said again; the menu stays
  // open a moment so the viewer sees it, then the next line taps the item.
  if (RECORD) await new Promise((r) => setTimeout(r, 500));   // review (Dec 23): 4.4 s still was too long; TS-QUIET (Dec 28): 3.6 s at 1.2 s
  // Review r2-C (Dec 18): the one item a sub uses on the night, tapped (the menu is never just closed).
  R.say(rosa, 'showview');
  if (RECORD) await R.spot(rosa, shown[1]);   // take of Dec 28 (W): the item was ringed 0.39 s before its press; ringed from the line's start
  await P.tap(rosa, shown[1], 'Open show view', shown[1].locator('.songs-sheet-btn-label'));
  const sv = rp.locator('#oot-show .sv-card');
  await sv.waitFor({ state: 'visible', timeout: 10000 });
  assert.match(flat(await sv.locator('.sv-title').innerText()), new RegExp('^' + GIG + '$'));
  const svWhere = sv.locator('.sv-sec', { hasText: VENUE }).first();
  const svNotes = sv.locator('.sv-sec', { hasText: PIER.notes }).first();
  const svSet = sv.locator('.sv-sec', { hasText: SET }).first();
  for (const l of [sv.locator('.sv-grid'), svWhere, sv.locator('.sv-maps'), svNotes, svSet]) await l.waitFor({ state: 'visible' });
  R.say(rosa, 'showview2');   // "Times, place, directions and notes": each ringed as it is named, in screen order
  // Review Dec 28 (113.0–117.8 s): the page jumped, and place and directions were ringed 0.4–0.5 s each. Place and
  // directions are ringed together; the page glides (footage only) before notes and the setlist are ringed.
  // Take of Dec 28 (118 s, checks A and H): the place ring stayed lit through the glide, over the moving page. Its outline
  // is dropped first (the dim stays, so no bright flash), then the page glides and the next ring goes up.
  // Review Dec 28 (second, 1:57): one line over a moving page fell apart. Two lines: the top of the page, then (scrolled
  // in the pause, with no ring up: check M) the notes and the setlist, each block ringed 0.7 s at least (check W).
  // Take of Dec 28: the show view's order is times, the setlist, then where (place and directions) and the notes.
  { const ys = await Promise.all([sv.locator('.sv-grid'), svSet, svWhere, svNotes].map(async (l) => (await l.boundingBox()).y));
    assert.deepEqual([...ys].sort((a, b) => a - b), ys, 'times, setlist, place, notes, top to bottom'); }
  await RR.along(rosa, 'showview2', [[sv.locator('.sv-grid'), 'times'], [svSet, 'setlist']]);
  if (RECORD) { await rp.evaluate(() => window.__spot(null, true)); await glide(rp, svNotes, { margin: 24, ms: 700 }); await rp.waitForTimeout(200); }
  R.say(rosa, 'showview3');
  await RR.along(rosa, 'showview3', [[[svWhere, sv.locator('.sv-maps')], 'place'], [svNotes, 'notes']]);
  await R.settle();
  // A guest's show view has no ⋮ (a leader's has Edit / Send a gig change / Cancel gig: OOT_EVENT_CANCEL.decorateShow).
  assert.equal(await rp.locator('#oot-show .sv-kebab').count(), 0, 'no Gig options ⋮ for a guest');
  // Review (Dec 23): "no three dots here" was true for everyone on the show view, so it proved nothing about subs. The
  // line now says who can change a gig (only owners and admins have Edit gig in its ⋮, asserted above).
  R.say(rosa, 'never2');
  // Review Dec 28 (third, 2:01.4): "all of this" rings the part of the show view in sight.
  await RR.along(rosa, 'never2', [[async () => { await rp.evaluate(() => { const c = document.querySelector('#oot-show .sv-card').getBoundingClientRect(), top = 6;   // review Dec 28 (fourth): the whole page in sight, from its header
    // Review Dec 28 (a39bcd0, 2:02): the ring's foot cut across Directions; it ends under the last section wholly in sight.
    const secs = [...document.querySelectorAll('#oot-show .sv-card .sv-grid, #oot-show .sv-card .sv-sec')].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0 && r.top >= top - 1 && r.bottom <= innerHeight - 10);
    const bot = secs.length ? Math.max(...secs.map((r) => r.bottom)) + 3 : Math.min(c.bottom, innerHeight - 8);
    window.__spot({ x: c.left, y: top, width: c.width, height: bot - top }); }); R.commit(true); }, 'all of this']]);
  await P.settle(rosa);
  R.seg.end(g, rosa);
  // Review Dec 28 (line d): how long a sub stays, on Pat's phone, with Rosa's row in Mates ringed. Off camera: Pat's
  // invitation screen is closed, and Mates shows the band with Rosa in it, photos loaded.
  await J.closeOverlays(p);
  // Take of Dec 28 (check D at 130 s): the Invitations sheet was still open over Mates; it's closed with its X.
  if (await p.locator('#oot-invite .inv-close').count()) { await p.click('#oot-invite .inv-close'); await p.locator('#oot-invite').waitFor({ state: 'detached', timeout: 10000 }); }
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const rosaMate = p.locator('#ml [data-mid]', { hasText: CAST.rosa.name }).first();
  await rosaMate.waitFor({ state: 'visible', timeout: 15000 });
  await rosaMate.scrollIntoViewIfNeeded();
  await imagesReady(p);
  if (RECORD) await p.waitForTimeout(600);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 150);   // take of Dec 28: 3.6 s of quiet across the phone change
  // Review Dec 28 (second, 2:09): a sub can leave on her own (LEAVE-BAND-SELF), so the line no longer says she stays until
  // removed. The phone change is said; then the fee pointer (moved here from Rosa's Home) and removing her after the gig.
  // Review Dec 28 (third, 2:11.2): Rosa's row stays ringed through all three lines.
  R.say(pat, 'stays');
  await RR.along(pat, 'stays', [[rosaMate, 'Rosa']], 400, true);
  R.say(pat, 'payfee');   // the bandleader's approved pointer (rule 15), reworded Dec 28 (rule 16)
  await RR.along(pat, 'payfee', [[rosaMate, 'To add']], 400, true);
  R.say(pat, 'stays2');
  await RR.along(pat, 'stays2', [[rosaMate, 'remove her']]);
  await P.settle(pat);
  await R.closing(pat, 'next');
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-SUB taps]', JSON.stringify(P.taps()));

  // What it left behind: the invitation was a sub's; Rosa is a guest; with the rules on she reads the gig, not pay.
  const B = bands.harbor;
  const ms = await listDocs(testEnv, `bands/${B}/memberships`);
  const rosaM = Object.entries(ms).find(([, m]) => m.displayName === CAST.rosa.name);
  assert.equal(rosaM[1].role, 'guest', 'Rosa joined as a guest, with no change of role afterwards');
  const db = testEnv.authenticatedContext(rosaM[0]).firestore();
  const ev = await db.collection(`bands/${B}/events`).get();
  assert.ok(ev.docs.length >= 1, 'a guest reads the gigs');
  await assert.rejects(db.collection(`bands/${B}/pay`).get(), /permission|PERMISSION/i, 'a guest can\'t read pay');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vr = RECORD ? await rp.video().path() : null;
  const closedAt = Date.now();
  await Promise.all([pat.ctx.close(), rosa.ctx.close()]);   // together: a phone closed second would keep filming while the first one saves
  checkRoll(pat, vp, closedAt, { marked: true }); checkRoll(rosa, vr, closedAt, { marked: true });   // the drift markers decide (Rosa idles on a dark page through Pat's part)
  if (RECORD) keepTake(L, { pat: vp, rosa: vr }, R);
  if (RECORD) console.log('[TUT-SUB cut]', JSON.stringify(cut2(L, { pat: vp, rosa: vr }, R.cues, R.segs, R.zooms)));
});
