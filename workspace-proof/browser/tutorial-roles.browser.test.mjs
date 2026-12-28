// Browser story TUT-ROLES (TUT-RECUT lesson 6, Dec 12): "Roles: admins, guests, and removing someone", in template 2,
// paced by tutorial-paced.mjs, on Pat's and Ed's phones. Made from members-roles 9–24, starting with Ed already in the
// band (inviting is the lesson Invite your musicians). Harbor Street Band has its five people, logo and band photo, set
// up off camera. Lee Park (keys) is invited on camera, the link texted to Lee Chen by mistake, and canceled (Rich, requests 79, 104).
// Pat: Home (the question, rule 10) → Mates → Ed's ⋮ (a Musician) → Change role → (Musician and Guest explained) →
// Admin → X. Ed: his Home says Admin. Pat: Jo's ⋮ →
// Remove from band → Remove; Mates ⋮ (its seven options) → Invite a musician → "Lee Park, keys" → Create invitation link →
// Copy link → Lee's pending row → Cancel invitation → Cancel invitation (the dialog) → (make a new invitation, as in Invite your musicians) → X.
// It also proves ROLE-WORDS (Admin, Musician, Guest), Ed stored as admin, Jo removed, Lee's link canceled.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test; Sam, Jo and Dana join on phones closed straight after;
//   - the band's logo and photo are handed to the app's pickers (setInputFiles), off camera;
//   - Pat's paste into a text to Lee is said, not shown (it happens in the phone's Messages app);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the invitation link blurred (a style added by an init script), the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, CAST } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { band, homeHasArt, keepCut, held, toastTap, toastLine } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('roles', { v2: true });
const WRONG = 'Lee Park, keys';   // Rich (request 104): the two Lees made concrete, Lee Park (keys) and Lee Chen (a friend)
const BLUR = `document.addEventListener('DOMContentLoaded', function () { var s = document.createElement('style'); s.textContent = '#oot-invite .inv-link{filter:blur(7px)}'; document.head.appendChild(s); });`;
// MATES-MENU-ORDER (request 493): People, You, Band settings, then the Help and feedback rows every menu ends with.
const MATES_MENU = ['Invitations', 'Roles', 'Share contacts', 'How to pay me', 'My profile photo', 'Who can change setlists', 'Who sees the band\u2019s money', 'Band logo', 'Band photo', 'Band name', 'Lessons for this tab', 'Send feedback'];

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

const mate = (page, name) => page.locator('#ml [data-mid]', { hasText: name }).first();

test('TUT-ROLES Roles: Pat makes Ed an admin (Guest explained), removes Jo and cancels an invitation sent to the wrong person', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const pat = await J.phone('TUTRO-pat', [], L.INIT + '\n' + BLUR, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const ed = await J.phone('TUTRO-ed', [], L.INIT, L.VCTX);
  ed.t0 = Date.now();
  const e = ed.page;
  await band(J, pat, ['sam', 'ed', 'jo', 'dana'], { ed });
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await J.openTab(e, 'home', '#home-menu-btn');
  await homeHasArt(e);
  await J.openTab(p, 'home', '#home-menu-btn');
  await homeHasArt(p);
  if (RECORD) await p.waitForTimeout(6500);   // the setup toasts have gone

  // ── Pat: Home (the question), Mates, Ed becomes an admin. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // rules 10 and 18: on Home, the question, then the button named and ringed before the tap
  await P.settle(pat);
  R.say(pat, 'hook2');   // Rich (request 99): "…remove someone from the band?" is 16 words with this, so it's its own line
  await P.tap(pat, '#tb-band', 'Mates');
  await mate(p, 'Ed Brooks').waitFor({ timeout: 20000 });
  R.say(pat, 'role');
  assert.equal(flat(await e.innerText('#oot-band-bar .bb-role')), 'Musician', 'ROLE-WORDS: Ed\'s band bar says Musician');
  await P.show(pat, mate(p, 'Ed Brooks'));
  await P.settle(pat);
  R.say(pat, 'dots');   // Rich (request 78): every ⋮ is led in with a statement, "To see Ed's options, tap Ed's three dots."
  await P.quick(pat, mate(p, 'Ed Brooks').locator('.oot-pop-kebab'));
  const chg = p.locator('.cal-ev-menu .mbr-role-item');
  await chg.waitFor({ state: 'visible' });
  assert.equal(flat(await chg.innerText()), '★ Change role… Now: Musician');
  // Hard Rule 1 (request 477): the menu is left on screen, never listed or ringed; the next line taps Change role.
  await R.settle();
  R.say(pat, 'role2');
  await P.quick(pat, chg);
  await p.waitForSelector('#oot-roles .roles-row');
  const edRoles = p.locator('#oot-roles .roles-row', { hasText: 'Ed Brooks' });
  assert.deepEqual(await edRoles.locator('.roles-set').allInnerTexts(), ['Admin', 'Musician', 'Guest'], 'ROLE-WORDS');
  // The row left to right, each ringed as it's named (Rich, Dec 13): Admin, Musician, Guest; then the pick.
  R.say(pat, 'admins');
  await P.show(pat, edRoles.locator('.roles-set[data-role="admin"]'));
  await P.settle(pat);
  R.say(pat, 'musician');
  await P.show(pat, edRoles.locator('.roles-set[data-role="member"]'));
  await P.settle(pat);
  R.say(pat, 'guest');
  await P.show(pat, edRoles.locator('.roles-set[data-role="guest"]'));
  await P.settle(pat);
  R.say(pat, 'role3');
  await toastTap(R, P, pat, edRoles.locator('.roles-set[data-role="admin"]'), 'Admin', 'roleset', /^Role updated$/);
  // Picking a role closes the Roles sheet by itself (back on Mates), so there's no X to tap.
  await p.locator('#oot-roles').waitFor({ state: 'detached', timeout: 10000 });
  R.seg.end(g, pat);

  // ── Ed: Admin. ──
  await e.waitForFunction(() => /Admin/.test((document.getElementById('oot-band-bar') || {}).innerText || ''), null, { timeout: 20000 });
  if (RECORD) await e.waitForTimeout(800);
  g = R.seg.start(ed, 'ed');
  await P.hold(ed, 1200);
  R.say(ed, 'admin');
  await P.show(ed, e.locator('#oot-band-bar .bb-role'));
  await P.settle(ed);
  R.say(ed, 'admin2');
  await P.show(ed, e.locator('#oot-home-photo'));
  await P.settle(ed);
  R.seg.end(g, ed);

  // ── Pat: Jo leaves; the wrong invitation is canceled. ──
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'remove');
  await P.show(pat, mate(p, 'Jo Marsh'));
  await P.settle(pat);
  R.say(pat, 'removedots');
  await P.quick(pat, mate(p, 'Jo Marsh').locator('.oot-pop-kebab'));
  const rm = p.locator('.cal-ev-menu .mbr-remove');
  await rm.waitFor({ state: 'visible' });
  assert.match(flat(await rm.innerText()), /Remove from band… Removes them from this band only\. Any other bands they're in stay as they are\.$/);
  R.say(pat, 'remove2');
  await P.quick(pat, rm);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /Remove Jo Marsh from Harbor Street Band\?/);
  R.say(pat, 'remove3');   // Rich: ring what the box says before the tap
  await held(R, pat, '#app-confirm-card');
  await toastTap(R, P, pat, '#app-confirm-ok', 'Remove', 'removed', /^Jo Marsh removed from Harbor Street Band$/);
  await p.waitForFunction(() => !/Jo Marsh/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  // ── Lee, invited on camera; the link goes to the wrong Lee and is canceled (Rich, request 79). ──
  R.say(pat, 'lee');
  await P.settle(pat);
  R.say(pat, 'leedots');
  await P.settle(pat);
  R.say(pat, 'leedots2');   // the tap goes with "Tap the three dots at the top right." (Rich, request 103)
  await P.quick(pat, p.locator('#band-roster-menu-btn'));
  const sheet = p.locator('#band-roster-action-sheet');
  const inv = sheet.locator('.rm-invite');
  await inv.waitFor({ state: 'visible', timeout: 10000 });
  const items = [];
  for (const b of await sheet.locator('.songs-sheet-btn').all()) if (await b.isVisible()) items.push(b);
  const labels = [];
  for (const b of items) labels.push(flat(await b.locator('.songs-sheet-btn-label').innerText()));
  assert.deepEqual(labels, MATES_MENU, 'the Mates ⋮ options, top to bottom (request 493)');
  assert.deepEqual(await sheet.locator('.rm-group').allInnerTexts(), ['People', 'You', 'Band settings']);
  // Hard Rule 1 (request 477): the menu stays on screen a moment, unlisted and unringed; the next line taps Invite a musician.
  await R.settle();
  R.say(pat, 'leeinvite');
  await P.tap(pat, inv, 'Invitations', inv.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-invite .inv-create');
  R.say(pat, 'leefor');
  await p.locator('#oot-invite .inv-for').click();
  await R.type(pat, '#oot-invite .inv-for', WRONG);
  await held(R, pat, '#oot-invite .inv-for');
  // Rich (request 130): the Musician | Sub choice is said and ringed, as in Invite your musicians.
  const leeRoles = p.locator('#oot-invite .inv-role');
  assert.deepEqual((await leeRoles.allInnerTexts()).map((x) => x.trim()), ['Musician', 'Sub'], 'Musician, then Sub');
  assert.equal(await leeRoles.nth(0).getAttribute('aria-pressed'), 'true', 'Musician is picked');
  R.say(pat, 'leemusician');
  await P.show(pat, leeRoles.nth(0));
  await P.settle(pat);
  R.say(pat, 'leecreate');
  await P.tap(pat, '#oot-invite .inv-create', 'Create invitation link');
  await p.waitForSelector('#oot-invite .inv-link');
  // Rich (request 83): a line that says tap shows the tap. Copy link, its toast spoken while it's up, then the paste.
  R.say(pat, 'leecopy');
  await toastTap(R, P, pat, '#oot-invite .inv-copy', 'Copy link', 'leecopied', /^Link copied/);
  R.say(pat, 'leepaste');
  await P.settle(pat);
  R.say(pat, 'oops');
  await P.settle(pat);
  const lee = p.locator('#oot-invite .inv-row[data-status="pending"]', { hasText: WRONG });
  await lee.waitFor({ timeout: 15000 });
  assert.match(flat(await lee.innerText()), /^Pending · for Lee Park, keys/);
  R.say(pat, 'oops2');   // Lee's pending row, ringed
  await P.show(pat, lee);
  await P.settle(pat);
  R.say(pat, 'wrong3');
  await P.tap(pat, lee.locator('.inv-revoke'), 'Cancel invitation');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /Cancel this invitation\? Nobody will be able to join with the link for “Lee Park, keys”\./);
  assert.equal(flat(await p.innerText('#app-confirm-ok')), 'Cancel invitation', 'the dialog button the line names');
  R.say(pat, 'wrong4');
  await held(R, pat, '#app-confirm-card');
  await toastTap(R, P, pat, '#app-confirm-ok', 'Cancel invitation', 'canceled', /^Invitation canceled$/);
  await p.locator('#oot-invite .inv-row[data-status="pending"]', { hasText: WRONG }).waitFor({ state: 'detached', timeout: 15000 });
  R.say(pat, 'newlink');   // Rich (request 104): finish the job, pointing to the Invite lesson
  await P.settle(pat);
  R.say(pat, 'wrongx');
  await P.quick(pat, p.locator('#oot-invite .inv-close'));
  R.say(pat, 'owner');
  await P.show(pat, mate(p, 'Ed Brooks'));
  await P.settle(pat);
  R.say(pat, 'next');
  await P.settle(pat);
  await P.hold(pat, 1500);
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-ROLES taps]', JSON.stringify(P.taps()));

  const ms = Object.values(await listDocs(testEnv, `bands/${B}/memberships`));
  assert.deepEqual(ms.filter((m) => m.displayName === 'Ed Brooks').map((m) => m.role), ['admin']);
  assert.deepEqual(ms.filter((m) => m.displayName === 'Jo Marsh').map((m) => m.status || m.role), ['removed']);
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null, ve = RECORD ? await e.video().path() : null;
  await pat.ctx.close(); await ed.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, ed: ve }, R);
  if (RECORD) console.log('[TUT-ROLES cut]', JSON.stringify(cut2(L, { pat: vp, ed: ve }, R.cues, R.segs)));
});
