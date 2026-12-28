// Browser story TUT-BETAINVITE: "Invite an outside band to the beta", a walkthrough for the app's owner (the beta
// administrator), not a Help lesson. Template 2, three phones, paced by tutorial-paced.mjs. The steps of
// docs/audit/2026-11-29-app-audit/BETA-OUTSIDE-BAND.md, in order, through the app's own screens:
//   Jordan Lake (BANDLEADER · Jordan's phone): the app link → Create an account → Create my band "Northside Rhythm"
//     → Home (the Confirm your email notice, as every new tester sees it) → Home ⋮ → About the beta → Copy (the code
//     is texted in Jordan's own messages app, which isn't filmed);
//   you (YOU · beta admin): Home ⋮ → Admin → Beta dashboard → the code in Band code → Add → "Northside Rhythm is in
//     the beta.";
//   Jordan: the beta terms come up by themselves → Join beta → Mates → Invite a musician → Casey's name → Create
//     invitation link (the link blurred);
//   Casey Moon (BANDMATE · Casey's phone): the link → Create an account and join → Create account → Join band → the
//     beta terms → Join beta → Northside Rhythm's Home;
//   Jordan: Home ⋮ → Send feedback → a short note → Send;
//   you: Home ⋮ → Admin → Beta dashboard → Northside Rhythm (Jordan and Casey, both in the beta) → Feedback (Jordan's note).
// It also proves what the band left behind: the band is in betaBands under its own name, Jordan and Casey each said
// yes for themselves, and Jordan's note is the one feedback report, from Northside Rhythm.
//
// Not in Help: the clip goes only to OOT_TUTORIAL_OUT (or the samples folder), never to tutorials/ (it would need
// narration and no OOT_TUTORIAL_OUT for the kit to copy it there: run it with OOT_TUTORIAL_OUT set).
// HARD RULE 2 ("Next: <lesson>") is waived: this isn't a Help lesson (the script's note says so).
// Template 2 except its fixed clock (Thursday Dec 10, 6:20 PM): the phones run on the real date, because the Beta
// dashboard shows server-stamped times (when feedback arrived) that must agree with what Jordan's phone showed.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the beta administrator's account and own band ("Beta Office Band") are made off camera through the app's own
//     sign-up; the betaAdmins document for that account is written straight into the emulator (the owner's Firebase
//     console step, as in GATE1);
//   - the administrator's phone is told its account predates email confirmation (window.OOT_VERIFY_FROM, an init
//     script), as the owner's real account does; Jordan's and Casey's phones have that override removed, so they see
//     the "Confirm your email" notice exactly as new testers will;
//   - the band code is handed from Jordan's phone to yours by the test (Jordan texts it) and put in the Band code box
//     with fill(), all at once, as a paste does;
//   - the invitation link is handed from Jordan's phone to Casey's by the test (Jordan texts it);
//   - the test harness's start-up seeds (app-page.mjs): the What's new, tutorials-welcome, phone-alert and iPhone
//     install prompts already answered on every phone; Home's "New here?" banner dismissed on your phone (localStorage
//     oot_newhere_off, as its ✕ leaves it); Jordan's and Casey's phones keep the banner, as new testers see it;
//   - the band-start approval is off (composeBrowserRules default); the emulator test build stands in for the live
//     app; the phones are emulated;
//   - footage only (never in the plain run): the invitation link blurred (a style added by an init script), the gold
//     ring and dim, tap ripples (page.evaluate), the drift markers, and the whose-phone badges added in the cut.
// Nothing is seeded into the band and no app function is called through page.evaluate in what is filmed.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, CAST, MENU_INTRO, flat, toastsGone, FOOTAGE2 } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { held, toastTap, keepCut } from './tutorial-recut.mjs';
import { rollCamera } from './tutorial-roll.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('beta-invite', { v2: true });
const BAND = 'Northside Rhythm', ADMIN_BAND = 'Beta Office Band';
const NOTE = 'Love the flyer maker. How do I add a second set?';
// The cast of this walkthrough (fictional, they/them). Colours are the kit's: gold for a bandleader, blue for a
// bandmate, and the kit's third badge colour for you.
Object.assign(CAST, {
  admin: { name: 'Morgan Blake', email: 'morgan.admin@example.test', badge: 'YOU · beta admin', bg: '0xc47dff', ink: '0xffffff' },
  jordan: { name: 'Jordan Lake', email: 'jordan@example.test', badge: "BANDLEADER · Jordan's phone", bg: '0xf5c518', ink: '0x0d2050' },
  casey: { name: 'Casey Moon', email: 'casey@example.test', badge: "BANDMATE · Casey's phone", bg: '0x4a9eff', ink: '0xffffff' }
});
const BLUR = `document.addEventListener('DOMContentLoaded', function () { var s = document.createElement('style'); s.textContent = '#oot-invite .inv-link{filter:blur(7px)}'; document.head.appendChild(s); });`;
const OLD_ACCOUNT = `window.OOT_VERIFY_FROM = Date.parse('2100-01-01T00:00:00Z');`;   // SHORTCUT: the owner's account predates email confirmation
const NEW_ACCOUNT = `delete window.OOT_VERIFY_FROM;`;   // a new tester: the app's own date applies
// No fixed clock (see the top): footage helpers only when recording; your phone has Home's "New here?" dismissed.
const FOOT = RECORD ? FOOTAGE2 + '\n' : '';
const NEWHERE_OFF = "try { localStorage.setItem('oot_newhere_off', '1'); } catch (e) {}";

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

async function uidOf(email) {
  const r = await fetch(`http://${AUTH.host}:${AUTH.port}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }) });
  return (await r.json()).localId;
}
const rows = async (coll) => { let out = []; await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection(coll).get(); out = qs.docs.map((d) => ({ id: d.id, ...d.data() })); }); return out; };
const quiet = (s, ms = 6500) => (RECORD ? s.page.waitForTimeout(ms).then(() => toastsGone(s.page)) : Promise.resolve());

test('TUT-BETAINVITE an outside band joins the beta: Jordan starts it and sends the code, you add it, Jordan and Casey each join the beta, Jordan sends feedback, and you see them on the Beta dashboard', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const menuItem = (p, label) => p.locator('#home-menu-popup button.songs-sheet-btn', { hasText: label }).first();

  // ── Off camera: your account and band, through the app's sign-up; then the betaAdmins document (SHORTCUT). ──
  const admin = await J.phone('TUTBI-admin', [], FOOT + NEWHERE_OFF + '\n' + OLD_ACCOUNT, L.VCTX);
  await rollCamera(admin);
  const ap = admin.page;
  ap.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(admin, CAST.admin.name, CAST.admin.email, ADMIN_BAND);
  const adminUid = await uidOf(CAST.admin.email);
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + adminUid).set({ note: 'console' }); });
  await ap.reload(); await J.homeShows(ap, ADMIN_BAND);
  assert.equal(await ap.locator('#home-verify-notice').isVisible(), false, 'your account is not asked to confirm its email');

  // Jordan's phone, at the app link (the welcome message's link).
  const jordan = await J.phone('TUTBI-jordan', [], FOOT + NEW_ACCOUNT + '\n' + (RECORD ? BLUR : ''), L.VCTX);
  await rollCamera(jordan);
  const jp = jordan.page;
  jp.on('dialog', (x) => x.dismiss().catch(() => {}));
  await jp.goto(J.appUrl());
  await J.waitOnb(jp, 'welcome');
  await quiet(admin);

  // ── Your phone: the hook. ──
  let g = R.seg.start(admin, 'admin');
  await P.hold(admin, 1200);
  R.say(admin, 'hook');
  await P.settle(admin);
  R.seg.end(g, admin);

  // ── Jordan: account, band, Home. ──
  g = R.seg.start(jordan, 'jordan');
  await P.hold(jordan, 1200);
  R.say(jordan, 'j-open');
  await P.tap(jordan, '#oot-onboard .onb-go-create', 'Create an account');
  await J.waitOnb(jp, 'create-account');
  R.say(jordan, 'j-account');
  await R.type(jordan, '#oot-onboard .onb-name', CAST.jordan.name, 35);
  await R.type(jordan, '#oot-onboard .onb-email', CAST.jordan.email, 30);
  await R.type(jordan, '#oot-onboard .onb-password', PW, 30);
  await jp.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box (not narrated yet: the lesson gets its own line when it is re-filmed)
  await P.tap(jordan, '#oot-onboard .onb-submit', 'Create account');
  await J.waitOnb(jp, 'create-band');
  R.say(jordan, 'j-band');
  await jp.locator('#oot-onboard .onb-band-name').click();
  await R.type(jordan, '#oot-onboard .onb-band-name', BAND, 45);
  await held(R, jordan, '#oot-onboard .onb-band-name', 1000);
  await toastTap(R, P, jordan, '#oot-onboard .onb-create-band', 'Create my band', 'j-made', new RegExp('^Welcome to ' + BAND + '! Start with your logo and band photo\\.$'));
  await J.waitOnb(jp, 'none');
  await J.homeShows(jp, BAND);
  await P.settle(jordan);
  // Email confirmation is on for new accounts: Home says so, and nothing is blocked.
  const verify = jp.locator('#home-verify-notice');
  await verify.waitFor({ state: 'visible', timeout: 15000 });
  assert.equal(flat(await jp.innerText('#home-verify-notice-text')), 'Confirm your email: tap the link we sent you');
  R.say(jordan, 'j-verify');
  await P.show(jordan, verify);
  await P.settle(jordan);

  // ── Jordan: Home ⋮ → About the beta → Copy. ──
  R.say(jordan, 'j-menu');
  await P.quick(jordan, jp.locator('#home-menu-btn'));
  await jp.waitForSelector('#home-menu-popup #home-action-sheet');
  assert.equal(L.LINE['j-menuline'].text, MENU_INTRO);
  R.say(jordan, 'j-menuline');
  await P.settle(jordan);
  R.say(jordan, 'j-about');
  await P.tap(jordan, menuItem(jp, 'About the beta'), 'About the beta');
  await jp.waitForSelector('#oot-beta-notice .bn-code');
  assert.match(flat(await jp.innerText('#oot-beta-notice')), new RegExp(BAND + ' isn’t in the beta\\. To join, send this band code to .* before you invite anyone'));
  const code = flat(await jp.innerText('#oot-beta-notice .bn-code'));   // SHORTCUT: handed to your phone by the test (Jordan texts it)
  R.say(jordan, 'j-copy');
  await P.tap(jordan, '#oot-beta-notice .bn-copy', 'Copy');
  await jp.locator('#oot-beta-notice .bn-msg', { hasText: 'Band code copied' }).waitFor({ timeout: 10000 });
  R.say(jordan, 'j-code');
  await P.show(jordan, jp.locator('#oot-beta-notice .bn-code-row'));
  await P.settle(jordan);
  R.seg.end(g, jordan);
  await jp.click('#oot-beta-notice .bn-x');   // off camera: Jordan closes the sheet

  // ── You: Home ⋮ → Admin → Beta dashboard → Band code → Add. ──
  g = R.seg.start(admin, 'admin');
  await P.hold(admin, 1000);
  R.say(admin, 'a-menu');
  await P.quick(admin, ap.locator('#home-menu-btn'));
  await ap.waitForSelector('#home-menu-popup #home-action-sheet');
  if (RECORD) await ap.waitForTimeout(1200);   // menuAgain: the menu stays a moment
  R.say(admin, 'a-admin');
  await P.tap(admin, '#home-menu-popup details.hm-admin > summary', 'Admin');
  await menuItem(ap, 'Beta dashboard').waitFor({ state: 'visible' });
  R.say(admin, 'a-dash');
  await P.tap(admin, menuItem(ap, 'Beta dashboard'), 'Beta dashboard');
  const box = ap.locator('#oot-beta-dash .bd-code');
  await box.waitFor({ state: 'visible', timeout: 15000 });
  await ap.locator('#oot-beta-dash .bd-card', { hasText: 'No bands in the beta yet' }).waitFor({ timeout: 15000 });
  R.say(admin, 'a-paste');
  if (RECORD) { await R.spot(admin, box); await ap.waitForTimeout(1500); }
  await box.fill(code);   // SHORTCUT: the texted code, put in at once as a paste does
  await held(R, admin, box, 1200);
  await P.tap(admin, '#oot-beta-dash .bd-add', 'Add');
  const added = ap.locator('#oot-beta-dash .bd-add-msg', { hasText: BAND + ' is in the beta.' });
  await added.waitFor({ timeout: 15000 });
  assert.equal(flat(await added.innerText()), BAND + ' is in the beta.', 'nobody else uses the band yet, so nobody else is asked');
  await ap.locator('#oot-beta-dash .bd-band .bd-name', { hasText: BAND }).waitFor({ timeout: 15000 });
  R.say(admin, 'a-added');
  await P.show(admin, ap.locator('#oot-beta-dash .bd-add-msg'));
  await P.settle(admin);
  R.seg.end(g, admin);
  await ap.click('#oot-beta-dash .bd-x');   // off camera: you close the dashboard

  // ── Jordan: the beta terms, by themselves → Join beta → Mates → Invite a musician → the link. ──
  await J.waitOnb(jp, 'beta-terms', 20000);
  const terms = jp.locator('#oot-onboard');
  assert.match(flat(await terms.innerText()), new RegExp('Join the GigLine beta.*' + BAND + ' is in .*private beta'));
  await quiet(jordan, 1500);
  g = R.seg.start(jordan, 'jordan');
  await P.hold(jordan, 1200);
  R.say(jordan, 'j-terms');
  await P.show(jordan, jp.locator('#oot-onboard .onb-card').first());
  await P.settle(jordan);
  R.say(jordan, 'j-joinbeta');
  await P.tap(jordan, '#oot-onboard .onb-beta-join', 'Join beta');
  await J.waitOnb(jp, 'none');
  await J.homeShows(jp, BAND);
  R.say(jordan, 'j-mates');
  await P.tap(jordan, '#tb-band', 'Mates');
  const invBtn = jp.locator('#oot-mates-invite .oot-invite-btn');
  await invBtn.waitFor({ state: 'visible', timeout: 15000 });
  R.say(jordan, 'j-invite');
  await P.tap(jordan, invBtn, 'Invite a musician');
  await jp.waitForSelector('#oot-invite .inv-create');
  R.say(jordan, 'j-link');
  await jp.locator('#oot-invite .inv-for').click();
  await R.type(jordan, '#oot-invite .inv-for', CAST.casey.name, 40);
  await held(R, jordan, '#oot-invite .inv-for', 800);
  await P.tap(jordan, '#oot-invite .inv-create', 'Create invitation link');
  await jp.waitForSelector('#oot-invite .inv-link');
  const link = await jp.inputValue('#oot-invite .inv-link');   // SHORTCUT: handed to Casey's phone by the test (Jordan texts it)
  R.say(jordan, 'j-text');
  await P.show(jordan, jp.locator('#oot-invite .inv-link'));
  await P.settle(jordan);
  R.seg.end(g, jordan);
  await jp.click('#oot-invite .inv-close');   // off camera: Jordan closes the sheet

  // ── Casey: the link → account → Join band → the beta terms → Join beta → Home. ──
  const casey = await J.phone('TUTBI-casey', [], FOOT + NEW_ACCOUNT, L.VCTX);
  await rollCamera(casey);
  const cp = casey.page;
  cp.on('dialog', (x) => x.dismiss().catch(() => {}));
  await cp.goto(link);
  await J.waitOnb(cp, 'invite');
  assert.match(await cp.innerText('#oot-onboard'), new RegExp(CAST.jordan.name + ' invited you to ' + BAND));
  if (RECORD) await cp.waitForTimeout(800);
  g = R.seg.start(casey, 'casey');
  await P.hold(casey, 1200);
  R.say(casey, 'c-open');
  await P.tap(casey, '#oot-onboard .onb-go-create', 'Create an account and join');
  await J.waitOnb(cp, 'create-account');
  R.say(casey, 'c-account');
  await R.type(casey, '#oot-onboard .onb-name', CAST.casey.name, 35);
  await R.type(casey, '#oot-onboard .onb-email', CAST.casey.email, 30);
  await R.type(casey, '#oot-onboard .onb-password', PW, 30);
  await cp.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box (not narrated yet: the lesson gets its own line when it is re-filmed)
  await P.tap(casey, '#oot-onboard .onb-submit', 'Create account');
  await J.waitOnb(cp, 'join');
  R.say(casey, 'c-join');
  await P.tap(casey, '#oot-onboard .onb-join', 'Join band');
  await J.waitOnb(cp, 'beta-terms', 20000);
  assert.match(flat(await cp.innerText('#oot-onboard')), new RegExp(BAND + ' is in .*private beta'));
  R.say(casey, 'c-terms');
  await P.show(casey, cp.locator('#oot-onboard .onb-card').first());
  await P.settle(casey);
  R.say(casey, 'c-joinbeta');
  await P.tap(casey, '#oot-onboard .onb-beta-join', 'Join beta');
  await J.waitOnb(cp, 'none');
  await J.homeShows(cp, BAND);
  R.say(casey, 'c-home');
  await P.show(casey, cp.locator('#sc-home .hero-tagline'));
  await P.settle(casey);
  R.seg.end(g, casey);

  // ── Jordan: Home ⋮ → Send feedback → the note → Send. ──
  await J.openTab(jp, 'home', '#home-menu-btn');
  await quiet(jordan);   // a "Casey joined" notice came while the camera was on Casey's phone; it has gone
  g = R.seg.start(jordan, 'jordan');
  await P.hold(jordan, 1200);
  R.say(jordan, 'j-menu2');
  await P.quick(jordan, jp.locator('#home-menu-btn'));
  await jp.waitForSelector('#home-menu-popup #home-action-sheet');
  if (RECORD) await jp.waitForTimeout(1200);
  R.say(jordan, 'j-fb');
  await P.tap(jordan, menuItem(jp, 'Send feedback'), 'Send feedback');
  await jp.waitForSelector('#oot-fb #oot-fb-text');
  R.say(jordan, 'j-note');
  await R.type(jordan, '#oot-fb #oot-fb-text', NOTE, 30);
  await held(R, jordan, '#oot-fb #oot-fb-text', 800);
  const sentDay = flat(await jp.innerText('#oot-fb .fb-ctx-time')).replace(/,.*$/, '');   // "Dec 22": the day Jordan's sheet says it's sent
  await P.tap(jordan, '#oot-fb .fb-send', 'Send');
  const done = jp.locator('#oot-fb .fb-done');
  await done.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await done.innerText()), /^✓ Sent\. Thank you! The GigLine team will see it with where you were\./);
  R.say(jordan, 'j-sent');
  await P.show(jordan, done);
  await P.settle(jordan);
  R.seg.end(g, jordan);

  // ── You: Home ⋮ → Admin → Beta dashboard → Northside Rhythm's people → Feedback. ──
  await J.openTab(ap, 'home', '#home-menu-btn');   // the menu Add a beta band was opened from comes back: closed with its × (off camera)
  g = R.seg.start(admin, 'admin');
  await P.hold(admin, 1000);
  R.say(admin, 'a-menu2');
  await P.quick(admin, ap.locator('#home-menu-btn'));
  await ap.waitForSelector('#home-menu-popup #home-action-sheet');
  if (RECORD) await ap.waitForTimeout(1200);
  R.say(admin, 'a-admin2');
  await P.tap(admin, '#home-menu-popup details.hm-admin > summary', 'Admin');
  await menuItem(ap, 'Beta dashboard').waitFor({ state: 'visible' });
  R.say(admin, 'a-dash2');
  await P.tap(admin, menuItem(ap, 'Beta dashboard'), 'Beta dashboard');
  const bandCard = ap.locator('#oot-beta-dash .bd-band', { hasText: BAND }).first();
  await bandCard.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await bandCard.innerText()), /^Northside Rhythm 2 with accounts · 2 in the beta · 0 not in the beta/);
  R.say(admin, 'a-band');
  await P.tap(admin, bandCard, 'Northside Rhythm', bandCard.locator('.bd-name'));
  const person = (n) => ap.locator('#oot-beta-dash .bd-person', { hasText: n }).first();
  await person(CAST.jordan.name).waitFor({ state: 'visible', timeout: 15000 });
  await person(CAST.casey.name).waitFor({ state: 'visible', timeout: 15000 });
  for (const n of [CAST.jordan.name, CAST.casey.name]) assert.doesNotMatch(await person(n).innerText(), /Not in the beta|Declined/i, n + ' is in the beta');
  R.say(admin, 'a-people');
  await R.showEach(admin, [person(CAST.jordan.name), person(CAST.casey.name)], 1500);
  await P.settle(admin);
  const fbTab = ap.locator('#oot-beta-dash [data-view="feedback"]');
  // The line says "Feedback"; the tab adds its count of new reports, so it is checked here rather than quoted.
  assert.equal(flat(await fbTab.innerText()), 'Feedback (1 new)');
  R.say(admin, 'a-fb');
  await P.tap(admin, fbTab, null);
  const report = ap.locator('#oot-beta-dash .bd-fb', { hasText: CAST.jordan.name }).first();
  await report.waitFor({ state: 'visible', timeout: 15000 });
  assert.match(flat(await report.innerText()), new RegExp(CAST.jordan.name + ' · ' + BAND + '.*“' + NOTE.replace(/[.?]/g, '\\$&') + '”'));
  // The database stamps the real time; the phones' clock is set to Dec 10 for the film (a named shortcut), so the real day counts too.
  const realDay = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: await ap.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone) });
  assert.match(flat(await report.innerText()), new RegExp('· (' + sentDay + '|' + realDay + '), '), 'the dashboard dates the report the day it was sent');
  R.say(admin, 'a-note');
  await P.show(admin, report);
  await P.settle(admin);
  await R.closing(admin, 'end');
  R.seg.end(g, admin);
  R.allQuotedChecked();
  console.log('[TUT-BETAINVITE taps]', JSON.stringify(P.taps()));

  // What it left behind.
  const [bandId] = (await rows('betaBands')).filter((b) => b.name === BAND).map((b) => b.id);
  assert.equal(bandId, code, 'the band is in the beta under the code Jordan sent');
  const parts = Object.fromEntries((await rows('betaParticipants')).map((p) => [p.id, p.state]));
  assert.equal(parts[await uidOf(CAST.jordan.email)], 'in', 'Jordan joined the beta');
  assert.equal(parts[await uidOf(CAST.casey.email)], 'in', 'Casey joined the beta for themselves');
  const fb = await rows('betaFeedback');
  assert.deepEqual(fb.map((r) => [r.b, r.text]), [[code, NOTE]], 'one report, Jordan’s, from Northside Rhythm');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const src = RECORD ? { admin: await ap.video().path(), jordan: await jp.video().path(), casey: await cp.video().path() } : null;
  await admin.ctx.close(); await jordan.ctx.close(); await casey.ctx.close();
  if (RECORD) keepCut(L, src, R);
  if (RECORD) console.log('[TUT-BETAINVITE cut]', JSON.stringify(cut2(L, src, R.cues, R.segs)));
});
