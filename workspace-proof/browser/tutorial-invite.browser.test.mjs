// Browser story TUT-INVITE (TUT-RECUT lesson 4; Dec 13: the first bandleader lesson, with the useful part of the retired
// "Got an invite?"): "Invite your musicians", in template 2, paced by tutorial-paced.mjs.
// Harbor Street Band was just made by Pat, with its logo and band photo (off camera, through the app's screens).
// Pat: Home → Mates → Invite a musician → "Sam (bass)" → Create invitation link → Text it / Copy link (pointed at; the
// link blurred) → the invitation, Pending → Cancel invitation (sent to the wrong person, request 172) → confirm →
// Create invitation link again (a new one) → the X. Sam's phone: the invitation (band and inviter ringed; no "Watch"
// link) → Create an account and join → Create account → Join band (its toast spoken) → Home with the overview strip.
// Pat's phone: Sam on Mates; the link-not-working tip at Mates ⋮. It also proves the invitation records who it was for,
// and that Sam joined with it as a musician.
//
// Shortcuts a bandleader can't take (named, per CLAUDE.md):
//   - the link is read from the sheet and handed to Sam's phone by the test (Pat would text it);
//   - Pat's profile photo is added before the lesson, off camera (myPhoto: the picture handed to the picker); the band's logo
//     and photo are handed to the app's pickers (setInputFiles), off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too; the
//     invitation's expiry is then moved to the real clock by an admin write to the emulator (freshenInvites), as the
//     database checks the real date;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - a stand-in share menu (navigator.share) on Pat's phone in the plain run too, as the footage helpers add one: a test
//     browser has none, and Share… shows only where the phone has one;
//   - footage only: the invitation link blurred (a style added by an init script), the gold ring and dim, tap ripples,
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
import { RECORD, lesson, recorder, cut2, BAND, CAST, CTX2, clockScript, CLOCK, myPhoto, flat, freshenInvites } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { band, homeHasArt, keepCut, held, toastTap } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('invite', { v2: true });
const SHARE = `if (!navigator.share) navigator.share = function () { return Promise.resolve(); };`;
const BLUR = `document.addEventListener('DOMContentLoaded', function () { var s = document.createElement('style'); s.textContent = '#oot-invite .inv-link{filter:blur(7px)}'; document.head.appendChild(s); });`;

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
  const R = recorder(L), P = paced(R);
  const pat = await J.phone('TUTIV-pat', [], L.INIT + '\n' + SHARE + '\n' + BLUR, L.VCTX);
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
  await P.tap(pat, '#tb-band', 'Mates');
  await p.waitForSelector('#oot-mates-invite .oot-invite-btn', { state: 'visible' });
  // Rich (request 127): say who can add members (the bandleader and admins), with the "just you so far" card ringed, then show how.
  R.say(pat, 'justyou');
  await P.show(pat, p.locator('#oot-mates-invite'));
  await P.settle(pat);
  // Truth review (must-fix 2, 0:14): where Invite lives once this card is gone: Mates, the three dots.
  R.say(pat, 'later');
  await P.show(pat, p.locator('#band-roster-menu-btn'));
  await P.settle(pat);
  R.say(pat, 'invite');
  await P.tap(pat, '#oot-mates-invite .oot-invite-btn', 'Invite a musician');
  await p.waitForSelector('#oot-invite .inv-create');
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
  // Musician, Sub, then Musician again as "leave Musician selected" is said; no extra hold after (Dec 13 silence gate).
  await R.showEach(pat, [roles.nth(0), roles.nth(1), roles.nth(0)], 1200);
  assert.equal(await roles.nth(0).getAttribute('aria-pressed'), 'true', 'Musician stays picked');
  R.say(pat, 'createlink');
  await P.tap(pat, '#oot-invite .inv-create', 'Create invitation link');
  await p.waitForSelector('#oot-invite .inv-link');
  R.say(pat, 'blur');   // Rich: before sending, ring what's ready and who it's for, and hold it
  // Take-4 review: the ring stays on the link through "The first person…" (request 480, T10: the line no longer talks about the video) (it dropped after the first sentence).
  if (RECORD) { await R.spot(pat, p.locator('#oot-invite .inv-link')); await R.until(1, 0); await p.waitForTimeout(300); await R.unspot(pat); }
  await P.settle(pat);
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
    await P.show(pat, p.locator('#oot-invite ' + sel));
    await P.settle(pat);
  }
  // Rich, Dec 13: how long a link lasts; review Dec 14: said while the sheet's own "Works until" note is ringed, and the
  // link is for one person (never one link shared with several).
  R.say(pat, 'days');
  assert.match(fs.readFileSync(path.join(REPO_ROOT, 'js', 'oot-band-setup.js'), 'utf8'), /var INVITE_DAYS = 7;/, 'links last 7 days, as said');
  const note = p.locator('#oot-invite .onb-muted', { hasText: 'Works until' }).first();
  assert.match(flat(await note.innerText()), /^Works until Thu, Dec 17\. It works once, for one person/, 'the date the line says (INVITE-EXPIRY-TWICE: one format)');
  await P.show(pat, note);
  await P.settle(pat);
  // appfix-g: after a link is made, Invite another starts the next person's form (named and ringed, not tapped).
  R.say(pat, 'another');
  await R.sameLabel(pat, '#oot-invite .inv-another', 'Invite another');
  await P.show(pat, p.locator('#oot-invite .inv-another'));
  await P.settle(pat);
  R.say(pat, 'list');
  const pending = p.locator('#oot-invite .inv-row[data-status="pending"]');
  assert.match(await pending.innerText(), /Pending · for Sam \(bass\)/);
  assert.match(await pending.innerText(), /works until \S+/);
  await P.show(pat, pending);
  await P.settle(pat);
  // Rich (request 172): a wrong invite link is noticed right after sending, so it's canceled here, on the same screen,
  // and a new one made with one tap (the canceled link is never used; Sam gets the new one).
  const firstLink = await p.inputValue('#oot-invite .inv-link');
  R.say(pat, 'wrong');
  await P.tap(pat, pending.locator('.inv-revoke'), 'Cancel invitation');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.equal(flat(await p.innerText('#app-confirm-ok')), 'Cancel invitation', 'the dialog button the line names');
  assert.equal(flat(await p.innerText('#app-confirm-title')), 'Cancel this invitation?', 'appfix-g: the confirm asks plainly');
  R.say(pat, 'wrongok');
  await toastTap(R, P, pat, '#app-confirm-ok', 'Cancel invitation', 'wrongdone', /^Invitation canceled$/);
  await p.locator('#oot-invite .inv-row[data-status="pending"]').waitFor({ state: 'detached', timeout: 15000 });
  R.say(pat, 'newlink');   // the form comes back empty: Sam's name is typed again, as the lesson advised
  if (RECORD) await R.spot(pat, p.locator('#oot-invite .inv-for'));   // take-5 review: ringed before the tap and typing
  await untilWord(L, R, 'newlink', ', type');   // take-4 review: typed as "type" is said
  // Take-6 review: the click lifted the dim for 0.5–3.5 s; typing focuses the box itself, under the ring.
  await R.type(pat, '#oot-invite .inv-for', 'Sam (bass)', 30);
  await held(R, pat, '#oot-invite .inv-for', 900);
  await P.tap(pat, '#oot-invite .inv-create', 'Create invitation link');
  await p.waitForFunction((old) => { const i = document.querySelector('#oot-invite .inv-link'); return i && i.value && i.value !== old; }, firstLink, { timeout: 15000 });
  await p.locator('#oot-invite .inv-row[data-status="pending"]').first().waitFor({ timeout: 15000 });
  // Silence gate (Dec 14 re-take: 4.5 s here): the tap's own hold shows the new link; then straight to the X.
  const link = await p.inputValue('#oot-invite .inv-link');   // SHORTCUT: handed to Sam's phone by the test
  // Truth review of 7e430bd (request 480, must-fix 2): the new link was made and the sheet closed without sending it.
  // Now Copy link is tapped and its green note said, before the X.
  R.say(pat, 'sendnew');
  await toastTap(R, P, pat, p.locator('#oot-invite .inv-copy'), 'Copy link', 'copied', /^Link copied — paste it into a text or email to your bandmate\.$/);
  R.say(pat, 'close');
  await P.quick(pat, p.locator('#oot-invite .inv-close'));
  R.seg.end(g, pat);
  // ── Sam's phone: what a bandmate sees with the link (Dec 13: the useful part of the retired "Got an invite?"). ──
  const sam = await J.phone('TUTIV-sam', [], L.INIT_NEWHERE, L.VCTX);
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
  R.say(sam, 'create');
  await P.tap(sam, '#oot-onboard .onb-go-create', 'Create an account and join');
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
  await R.type(sam, fld('email'), CAST.sam.email, 15);
  await untilWord(L, R, 'form', ' and password');
  if (RECORD) await R.spot(sam, fld('password'));
  await R.type(sam, fld('password'), PW, 20);
  await P.settle(sam);   // take-7 review: Password stays ringed until "password" ends
  if (RECORD) await R.unspot(sam);
  // TERMS-IN-LESSONS: the one agreement box gets its own line and tap (Create account stays grey until it's checked).
  R.say(sam, 'agree');
  await P.tap(sam, '#oot-onboard .onb-terms', 'I\u2019m 18 or older and agree to the Terms and Privacy policy', '#oot-onboard #onb-terms-txt');
  assert.ok(await sp.locator('#oot-onboard .onb-terms').isChecked(), 'the agreement box is checked');
  R.say(sam, 'submit');
  await P.tap(sam, '#oot-onboard .onb-submit', 'Create account');
  await J.waitOnb(sp, 'join');
  R.say(sam, 'join');
  // INVITE-CLOCK (kit): the phones' clock is Dec 10, so the link "expires Dec 17" by it; the database checks the real
  // date. Only this invitation's expiry is moved to the real clock (SHORTCUT: an admin write to the emulator).
  await freshenInvites(link);
  await toastTap(R, P, sam, '#oot-onboard .onb-join', 'Join band', 'joined', /^You joined Harbor Street Band\.$/);   // the toast is said while it's up
  await J.waitOnb(sp, 'none');
  await homeHasArt(sp);
  R.say(sam, 'home');
  await P.show(sam, sp.locator('#oot-newhere .nh-go'));
  await P.hold(sam, 900);   // review Dec 14: the line ends on Sam's Home, well before the cut to Pat's Mates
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
  await P.settle(pat);
  await P.hold(pat, 300);   // TAKE-QA E: 3.19 s after the last word was over the 3 s limit; about 2.3 s now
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
