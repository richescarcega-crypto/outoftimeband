// Browser story TUT-INVITE (TUT-RECUT lesson 4; Dec 13: the first bandleader lesson, with the useful part of the retired
// "Got an invite?"): "Invite your musicians", in template 2, paced by tutorial-paced.mjs.
// Harbor Street Band was just made by Pat, with its logo and band photo (off camera, through the app's screens).
// Pat: Home → Mates → Invite a musician → "Sam (bass)" → Create invitation link → Text it / Copy link (pointed at; the
// link shown on a fictional .example address) → the invitation, Pending → Cancel invitation (sent to the wrong person,
// request 172) → confirm → its row's Invite again (a new link for Sam) → Copy link → the X. Sam's phone: the invitation (band and inviter ringed; no "Watch"
// link) → Create an account and join → Create account → Join band → Home, Sam's Musician label, then the overview strip.
// Pat's phone: Sam on Mates; the link-not-working tip at Mates ⋮. It also proves the invitation records who it was for,
// and that Sam joined with it as a musician.
//
// Shortcuts a bandleader can't take (named, per CLAUDE.md):
//   - switched off by the test harness on both phones: the What's new sheet, the "turn on notifications" ask and the
//     iPhone "Add to Home Screen" notice. On Pat's phone also the welcome card and "Confirm your email": Pat has used
//     the app for a while and has closed and confirmed them. Sam's phone shows both, as a new member's does;
//   - the link is read from the sheet and handed to Sam's phone by the test (Pat would text it);
//   - Pat's profile photo is added before the lesson, off camera (myPhoto: the picture handed to the picker); the band's logo
//     and photo are handed to the app's pickers (setInputFiles), off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too; the
//     invitation's expiry is then moved to the real clock by an admin write to the emulator (freshenInvites), as the
//     database checks the real date;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - a stand-in share menu (navigator.share) on Pat's phone in the plain run too, as the footage helpers add one: a test
//     browser has none, and Share… shows only where the phone has one;
//   - footage only: the invitation link shown with a fictional https://gigline.example address (page.evaluate), the gold ring and dim, tap ripples,
//     badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, BAND, CAST, flat, freshenInvites, trimNextTap, saveCut, imagesReady, toastsGone } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { band, homeHasArt, keepCut, toastLine } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('invite', { v2: true });
const SHARE = `if (!navigator.share) navigator.share = function () { return Promise.resolve(); };`;
// Sam has just signed up, so Sam's phone shows what a new member's does: Home's "Confirm your email" and the welcome card.
// The harness hides both on every phone (app-page.mjs); they are put back here.
const NEW_MEMBER = `delete window.OOT_VERIFY_FROM; try { localStorage.removeItem('oot_tut_welcome'); } catch (e) {}`;
// Footage only (as in tutorial-subgig): the invitation box is see-through until its address is swapped for a fictional one
// on the reserved .example domain, checked before every painted frame; the real local link is kept for Sam's phone.
const CLEANLINK = `document.addEventListener('DOMContentLoaded', function () {
  var st = document.createElement('style'); st.textContent = 'html.tut-clean #oot-invite .inv-link:not([data-clean]){color:transparent!important;-webkit-text-fill-color:transparent!important}'; document.head.appendChild(st);
  (function f() { var i = window.__cleanLink && document.querySelector('#oot-invite .inv-link');
    if (i && i.value && !/^https:\\/\\/gigline\\.example\\//.test(i.value)) { i.setAttribute('data-real', i.value); i.value = i.value.replace(/^.*?[?&#](join=)/, 'https://gigline.example/?$1'); i.setAttribute('data-clean', ''); }
    requestAnimationFrame(f); })();
});`;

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

/** Waits until the words before `before` in line `id` have been said (measured word times; by characters otherwise). */
async function untilWord(L, R, id, before) {
  const i = L.LINE[id].text.indexOf(before); assert.ok(i > 0, `"${id}" says "${before}"`);
  const t = L.wordEnd ? L.wordEnd(id, i) : null;
  await R.until((t != null ? t : L.dur(id) * i / L.LINE[id].text.length) / L.dur(id), 0);
}

test('TUT-INVITE Invite your musicians: Pat makes Sam\'s invitation from Mates, sees it Pending, and Sam appears on Mates once Sam joins', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTIV-pat', [], L.INIT + '\n' + SHARE + (RECORD ? '\n' + CLEANLINK : ''), L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await band(J, pat, []);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await J.openTab(p, 'home', '#home-menu-btn');
  await homeHasArt(p);
  if (RECORD) await p.waitForTimeout(6500);   // the "saved" toasts have gone

  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // rules 10 and 18: on Home, the question names the button, ringed before the tap
  // Timing review: the film cuts from the tap to Mates with its photos drawn (TAKE-QA C).
  { const h = { g };
    trimNextTap(R, pat, h, async () => { await p.waitForSelector('#oot-mates-invite .oot-invite-btn', { state: 'visible' }); await imagesReady(p); await p.waitForTimeout(150); });
    await P.tap(pat, '#tb-band', 'Mates');
    g = h.g; }
  // Rich (request 127): say who can add members (the bandleader and admins), with the "just you so far" card ringed, then show how.
  R.say(pat, 'justyou');
  await P.show(pat, p.locator('#oot-mates-invite'));
  await P.settle(pat);
  // Truth review (must-fix 2, 0:14): where Invite lives once this card is gone: Mates, the three dots.
  R.say(pat, 'later');
  await P.show(pat, p.locator('#band-roster-menu-btn'));
  await P.settle(pat);
  R.say(pat, 'invite');
  // Timing review (16.8 s): the page went dark a step before the sheet came; cut to the sheet with its list read.
  { const h = { g };
    trimNextTap(R, pat, h, async () => { await p.waitForSelector('#oot-invite .inv-create', { state: 'visible' }); await p.locator('#oot-invite .inv-card', { hasText: 'None yet.' }).waitFor({ state: 'visible' }); await p.waitForTimeout(400); });
    await P.tap(pat, '#oot-mates-invite .oot-invite-btn', 'Invite a musician');
    g = h.g; }
  if (RECORD) await p.evaluate(() => { window.__cleanLink = true; document.documentElement.classList.add('tut-clean'); });   // the on-camera links only
  R.say(pat, 'forwho');
  // Take-5 review: the box is ringed from the line's start, tapped as "type" is said, typed under the ring, and stays
  // ringed to the line's end.
  if (RECORD) await R.spot(pat, p.locator('#oot-invite .inv-for'));
  await untilWord(L, R, 'forwho', ', type');
  // Take-6 review: the click lifted the dim for 0.5–3.5 s; typing focuses the box itself, under the ring.
  await R.type(pat, '#oot-invite .inv-for', 'Sam (bass)', 40);
  await R.until(1, 0.2); await R.unspot(pat);   // the longer "Under Who is it for…" line ends before the next starts (NO-OVERLAP)
  // Rich (request 75/Video 21): name both choices, in order, each ringed; Musician stays picked (nothing tapped).
  const roles = p.locator('#oot-invite .inv-role');
  assert.deepEqual((await roles.allInnerTexts()).map((x) => x.trim()), ['Musician', 'Sub'], 'Musician, then Sub');
  assert.equal(await roles.nth(0).getAttribute('aria-pressed'), 'true', 'Musician is picked');
  R.say(pat, 'musician');
  // Truth review (Dec 28): what each choice is for, each ringed as it's named; then why Musician stays.
  await RR.along(pat, 'musician', [[roles.nth(0), 'For a regular'], [roles.nth(1), 'For a fill-in']], 100, true);
  R.say(pat, 'leave');
  if (RECORD) await R.spot(pat, roles.nth(0));
  await R.until(1, 0.2);
  assert.equal(await roles.nth(0).getAttribute('aria-pressed'), 'true', 'Musician stays picked');
  const linkUp = (old) => { const i = document.querySelector('#oot-invite .inv-link'); return !!i && !!i.value && (i.getAttribute('data-real') || i.value) !== old && (!window.__cleanLink || i.hasAttribute('data-clean')) && [...document.querySelectorAll('#oot-invite .inv-row[data-status="pending"]')].some((r) => /for Sam \(bass\)/.test(r.textContent)); };
  const realLink = async () => (await p.getAttribute('#oot-invite .inv-link', 'data-real')) || p.inputValue('#oot-invite .inv-link');
  R.say(pat, 'createlink');
  { const h = { g };
    saveCut(R, pat, h, linkUp, '');
    await P.tap(pat, '#oot-invite .inv-create', 'Create invitation link');
    g = h.g; }
  await p.waitForSelector('#oot-invite .inv-link');
  assert.match(flat(await p.innerText('#oot-invite label.onb-label')), /^Invitation link/, 'the label the line says');
  if (RECORD) assert.match(await p.inputValue('#oot-invite .inv-link'), /^https:\/\/gigline\.example\/\?join=/);
  R.say(pat, 'link');   // Rich: before sending, ring what's ready and who it's for, and hold it
  if (RECORD) await R.spot(pat, p.locator('#oot-invite .inv-link'));
  await R.until(1, 0.2);
  // The link's button row, left to right, each ringed as it's named (Rich, Dec 13: every button, in on-screen order).
  const row = [['copy', '.inv-copy', 'Copy link'], ['textit', '.inv-text', 'Text it'], ['share', '.inv-share', 'Share']];
  const xs = [];
  for (const [, sel] of row) {
    const b = p.locator('#oot-invite ' + sel);
    await b.waitFor({ state: 'visible' });   // Share… renders only where the phone has a share menu (navigator.share)
    xs.push((await b.boundingBox()).x);
  }
  assert.deepEqual([...xs].sort((a, b) => a - b), xs, 'Copy link, Text it, Share… sit left to right, the order they are named');
  for (const [id, sel, label] of row) {
    R.say(pat, id);
    await R.sameLabel(pat, '#oot-invite ' + sel, label);
    if (RECORD) await R.spot(pat, p.locator('#oot-invite ' + sel));   // each ring moves straight to the next (no blink)
    await R.until(1, 0.2);
  }
  // Rich, Dec 13: how long a link lasts; review Dec 14: said while the sheet's own "Works until" note is ringed, and the
  // link is for one person (never one link shared with several).
  R.say(pat, 'days');
  assert.match(fs.readFileSync(path.join(REPO_ROOT, 'js', 'oot-band-setup.js'), 'utf8'), /var INVITE_DAYS = 7;/, 'links last 7 days, as said');
  const note = p.locator('#oot-invite .inv-works');
  assert.match(flat(await note.innerText()), /^Works until Thu, Dec 17\. It works once, for one person/, 'the date the line says (INVITE-EXPIRY-TWICE: one format)');
  // Room above the note's first line inside its ring, as in tutorial-subgig (footage only).
  if (RECORD) await note.evaluate((el) => { const r = el.getBoundingClientRect(), a = el.previousElementSibling.getBoundingClientRect(); window.__ringSetFor = [{ top: r.top, t: Math.max(3, Math.min(6, Math.floor(r.top - a.bottom - 3))) }]; });
  if (RECORD) await R.spot(pat, note);
  await R.until(1, 0.2);
  // appfix-g: after a link is made, Invite another starts the next person's form (named and ringed, not tapped).
  R.say(pat, 'another');
  await R.sameLabel(pat, '#oot-invite .inv-another', 'Invite another');
  if (RECORD) await R.spot(pat, p.locator('#oot-invite .inv-another'));
  await R.until(1, 0.2);
  R.say(pat, 'list');
  const pending = p.locator('#oot-invite .inv-row[data-status="pending"]');
  assert.match(await pending.innerText(), /Pending · for Sam \(bass\)/);
  assert.match(await pending.innerText(), /works until \S+/);
  await P.show(pat, pending);
  await P.settle(pat);
  // Rich (request 172): a wrong invite link is noticed right after sending, so it's canceled here, on the same screen,
  // and a new one made with one tap (the canceled link is never used; Sam gets the new one).
  const firstLink = await realLink();
  R.say(pat, 'wrong');
  await P.tap(pat, pending.locator('.inv-revoke'), 'Cancel invitation');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.equal(flat(await p.innerText('#app-confirm-ok')), 'Cancel invitation', 'the dialog button the line names');
  assert.equal(flat(await p.innerText('#app-confirm-title')), 'Cancel this invitation?', 'appfix-g: the confirm asks plainly');
  R.say(pat, 'wrongok');
  // As in tutorial-cancelinvite: cut from the tap to the row reading Canceled, and tell the result over that row.
  { const h = { g };
    saveCut(R, pat, h, () => {
      const cc = document.getElementById('app-confirm'); if (cc && cc.getClientRects().length && getComputedStyle(cc).visibility !== 'hidden' && +getComputedStyle(cc).opacity > 0.01) return false;
      return !!document.querySelector('#oot-invite .inv-row[data-status="canceled"]') && !document.querySelector('#oot-invite .inv-row[data-status="pending"]');
    });
    await P.tap(pat, '#app-confirm-ok', 'Cancel invitation');
    g = h.g; }
  const canceled = p.locator('#oot-invite .inv-row[data-status="canceled"]');
  assert.match(flat(await canceled.innerText()), /^Canceled · for Sam \(bass\)/);
  R.say(pat, 'wrongdone');
  // The row's own words are ringed, clear of the app's note just under them.
  if (RECORD) await R.spot(pat, canceled.locator('xpath=./span').first());
  await R.until(1, 0.3); await R.unspot(pat);
  // The canceled invitation's own Invite again makes the new link in one tap (INVITE-FOLLOWUP).
  R.say(pat, 'newlink');
  { const h = { g };
    saveCut(R, pat, h, linkUp, firstLink);
    await P.tap(pat, canceled.locator('.inv-renew'), 'Invite again');
    g = h.g; }
  const link = await realLink();   // SHORTCUT: handed to Sam's phone by the test
  assert.notEqual(link, firstLink, 'a new link');
  // Truth review of 7e430bd (request 480, must-fix 2): the new link is copied to send, before the X.
  R.say(pat, 'sendnew');
  R.noSaveCut('the app answers Copy link with its note over the same sheet: nothing else changes');
  if (RECORD) R.afterNextTap(() => p.locator('#app-toast').filter({ hasText: /^Link copied/ }).waitFor({ state: 'visible', timeout: 10000 }));
  await P.tap(pat, '#oot-invite .inv-copy', 'Copy link');
  await toastLine(R, P, pat, 'copied', /^Link copied — paste it into a text or email to your bandmate\.$/, null, { inside: true });
  R.say(pat, 'close');
  await P.quick(pat, p.locator('#oot-invite .inv-close'));
  R.seg.end(g, pat);
  // ── Sam's phone: what a bandmate sees with the link (Dec 13: the useful part of the retired "Got an invite?"). ──
  const sam = await J.phone('TUTIV-sam', [], L.INIT_NEWHERE + '\n' + NEW_MEMBER, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await sp.goto(link);   // SHORTCUT: the link Pat texted, handed over by the test
  await J.waitOnb(sp, 'invite');
  // SPLASH-PREROLL (Dec 27 takes): under load the opening screen was still up as Sam's section began; it must be gone first.
  await sp.waitForSelector('#oot-splash', { state: 'detached', timeout: 20000 });
  if (RECORD) await sp.waitForTimeout(800);
  g = R.seg.start(sam, 'sam');
  await P.hold(sam, 1200);
  R.say(sam, 'sees');
  const card = sp.locator('#oot-onboard');
  assert.match(await card.innerText(), /Pat Rivera invited you to Harbor Street Band/);
  assert.equal(await card.locator('.onb-watch-join').count(), 0, 'no "Watch: Got an invite?" link on the invitation (retired Dec 13)');
  await P.show(sam, card.locator('.onb-card'));   // the invitation page
  await P.settle(sam);
  R.say(sam, 'check');
  const who = card.locator('p.onb-muted', { hasText: 'invited you to' }).first().locator('b');
  // Take-4 review: two tight rings covered letters of the words beside them; the sentence is ringed once.
  await R.showEach(sam, [card.locator('p.onb-muted', { hasText: 'invited you to' }).first()]);
  await P.settle(sam);
  R.say(sam, 'already');
  await R.sameLabel(sam, '#oot-onboard .onb-go-signin', 'Sign in and join');
  if (RECORD) await R.spot(sam, sp.locator('#oot-onboard .onb-go-signin'));
  await R.until(1, 0.2);
  R.say(sam, 'create');
  const onbUp = (st) => { const o = document.getElementById('oot-onboard'); return !!o && o.getAttribute('data-onb') === st && [...o.querySelectorAll('img')].every((i) => i.complete && i.naturalWidth > 0); };
  { const h = { g };
    saveCut(R, sam, h, onbUp, 'create-account');
    await P.tap(sam, '#oot-onboard .onb-go-create', 'Create an account and join');
    g = h.g; }
  await J.waitOnb(sp, 'create-account');
  R.say(sam, 'form');
  // Rich (request 88): the typing keeps up with the line (30 ms a key, a short ring on each field), so the form is
  // filled while it's said, not 7 s after.
  // Take-5 review: each box ringed and typed as its word is said (name, email, password), each ring held until the
  // next replaces it (R.spot moves the ring without lifting the dim: no flicker); Create account ringed by the tap.
  const fld = (c) => sp.locator('#oot-onboard .onb-' + c);
  if (RECORD) await R.spot(sam, fld('name'));
  await untilWord(L, R, 'form', ' a name');
  await R.type(sam, fld('name'), CAST.sam.name, 20);
  await untilWord(L, R, 'form', ' email');
  if (RECORD) await R.spot(sam, fld('email'));
  await fld('email').fill(CAST.sam.email);   // timing review (Dec 28): typed key by key it ran 0.9 s past its word, and Password's ring came late
  await untilWord(L, R, 'form', ' and password');
  if (RECORD) await R.spot(sam, fld('password'));
  await R.type(sam, fld('password'), PW, 20);
  await R.until(1, 0.4);   // take-7 review: Password stays ringed until "password" ends (0.4 s more, not a full settle: 3.5 s went by without words)
  if (RECORD) await R.unspot(sam);
  // TERMS-IN-LESSONS: the one agreement box gets its own line and tap (Create account stays grey until it's checked).
  // Timing review (Dec 28): the whole agreement panel is ringed (box and both lines); the tap stays on the box, so no
  // link opens.
  if (RECORD) await sp.locator('#oot-onboard .onb-terms').evaluate((el) => {
    const q = el.getBoundingClientRect(); let o = el.parentElement;
    while (o && !(o.contains(document.getElementById('onb-terms-txt')) && o.getBoundingClientRect().width > 250)) o = o.parentElement;
    const b = o.getBoundingClientRect();
    el.setAttribute('data-tut-ring-pad', [q.top - b.top, b.right - q.right, b.bottom - q.bottom, q.left - b.left].map((x) => Math.round(x)).join(','));
  });
  R.say(sam, 'agree');
  assert.match(flat(await sp.innerText('#oot-onboard #onb-terms-txt')), /^I’m 18 or older and agree to the Terms and Privacy policy/, 'what the box says');
  await P.quick(sam, sp.locator('#oot-onboard .onb-terms'));
  assert.ok(await sp.locator('#oot-onboard .onb-terms').isChecked(), 'the agreement box is checked');
  if (RECORD) await sp.waitForTimeout(150);   // the checked box is seen a moment before the next ring
  R.say(sam, 'submit');
  { const h = { g };
    saveCut(R, sam, h, onbUp, 'join');
    await P.tap(sam, '#oot-onboard .onb-submit', 'Create account');
    g = h.g; }
  await J.waitOnb(sp, 'join');
  // Truth review (Dec 28): a new email account is asked to confirm its address. The link is sent as the account is made
  // (_ootVerifySend), so it's said here, over the address it goes to; Home's own notice shows a moment later.
  R.say(sam, 'email');
  const signedIn = sp.locator('#oot-onboard p.onb-muted', { hasText: "signed in as" }).first();
  assert.match(flat(await signedIn.innerText()), /You.re signed in as sam@example\.com/);
  await R.showEach(sam, [signedIn]);
  await R.until(1, 0.2);
  R.say(sam, 'join');
  // INVITE-CLOCK (kit): the phones' clock is Dec 10, so the link "expires Dec 17" by it; the database checks the real
  // date. Only this invitation's expiry is moved to the real clock (SHORTCUT: an admin write to the emulator).
  await freshenInvites(link);
  // Timing review (146–148 s): Sam's Home showed half loaded. The film cuts from Join band to Home with the band's logo,
  // photo and Sam's Musician label drawn (as tutorial-subgig). The app's note may go before a line ends after that cut,
  // so the result is told over what stays: the band's bar.
  { const h = { g };
    saveCut(R, sam, h, (b) => { const o = document.getElementById('oot-onboard'); if (o && o.style.display !== 'none' && o.getAttribute('data-onb')) return false;
      if ((document.querySelector('#sc-home .hero-tagline') || {}).textContent !== b || !document.body.getAttribute('data-band-role')) return false;
      if (!/Musician/.test((document.getElementById('oot-band-bar') || {}).textContent || '') || !document.querySelector('#oot-band-logo') || !document.querySelector('#oot-home-photo img.oot-home-photo-img') || !document.querySelector('#oot-newhere .nh-go')) return false;
      return [...document.querySelectorAll('#sc-home img, #oot-band-bar img')].every((i) => !i.getClientRects().length || (i.complete && i.naturalWidth > 0)); }, BAND,
      async () => { await J.waitOnb(sp, 'none'); await J.homeShows(sp, BAND); await homeHasArt(sp); await imagesReady(sp); });
    await P.tap(sam, '#oot-onboard .onb-join', 'Join band');
    g = h.g; }
  await J.waitOnb(sp, 'none');
  await homeHasArt(sp);
  R.say(sam, 'joined');
  const role = sp.locator('#oot-band-bar .bb-role');
  assert.equal(flat(await role.innerText()), 'Musician');
  await RR.along(sam, 'joined', [[[sp.locator('#oot-band-bar .bb-mark'), sp.locator('#oot-band-bar .bb-name'), role], 'in the band'], [role, 'as a Musician']], 100);
  assert.ok(await sp.locator('#home-verify-notice').isVisible(), 'Home asks Sam to confirm the email, as a new account sees it');
  // Truth review (Dec 28): the harness hid the welcome card every new member gets a few seconds after joining. It's real
  // here: it opens by itself once the "You joined" note has gone.
  const welcome = sp.locator('#oot-tutwelcome .tw-card');
  await P.hold(sam, 500);
  R.seg.end(g, sam);   // the few seconds until the card comes are cut (3.9 s without words on the first take)
  { const ended = g, at0 = Date.now(); await welcome.waitFor({ state: 'visible', timeout: 15000 });
    if (RECORD) { for (let k = 0; k < 100 && !(ended.endMark && ended.endMark.off != null); k++) await sp.waitForTimeout(50);
      await sp.waitForTimeout(Math.max(900, 1500 - (Date.now() - at0))); }
    g = R.seg.start(sam, 'sam'); }
  assert.match(flat(await welcome.innerText()), /Welcome to Harbor Street Band.s app/);
  if (RECORD) await sp.waitForTimeout(300);
  R.say(sam, 'welcome');
  await R.showEach(sam, [welcome]);
  await R.until(1, 0.3);
  R.seg.end(g, sam);
  // No off-camera change to Sam: Pat's Mates shows Sam exactly as Sam joined (initials, no photo yet), so nothing
  // appears that the viewer didn't see happen.
  const samRow = p.locator('#ml [data-mid]', { hasText: CAST.sam.name }).first();
  await samRow.waitFor({ state: 'visible', timeout: 20000 });
  if (RECORD) await p.waitForTimeout(6500);   // Pat's "joined" notice came while the camera was on Sam's phone; it has gone

  // ── Back on Pat's phone. ──
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'mates');
  await P.show(pat, samRow);
  await P.settle(pat);
  // Take-4 review: "If an invite link expires…" named a menu item that was never shown; the line is cut (this lesson
  // already shows Invite a musician, from the Mates ⋮).
  R.say(pat, 'next');
  await R.until(1, 0);
  await P.hold(pat, 1900);   // about 2 s after the last word (2.7 s was long)
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-INVITE taps]', JSON.stringify(P.taps()));

  // What it left behind: two invitations for Sam (bass): the canceled one, and the one Sam joined with, as a musician.
  const invs = Object.values(await listDocs(testEnv, `bands/${B}/invites`).catch(() => ({})));
  if (invs.length) assert.deepEqual(invs.map((i) => i.forName + ' ' + i.status).sort(), ['Sam (bass) accepted', 'Sam (bass) revoked']);
  const ms = Object.values(await listDocs(testEnv, `bands/${B}/memberships`));
  assert.deepEqual(ms.filter((m) => m.displayName === CAST.sam.name).map((m) => m.role), ['member']);
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null;
  const sv = RECORD ? await sam.page.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, sam: sv }, R);
  if (RECORD) console.log('[TUT-INVITE cut]', JSON.stringify(cut2(L, { pat: vp, sam: sv }, R.cues, R.segs)));
});
