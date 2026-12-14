// Browser story TUT-M (VID-5): the lesson "Members, invitations and roles", on a leader's and a new musician's phones.
// Pat: Mates ⋮ → Invite a musician → "Ed (bass)" → Create invitation link → Share… (texts it). Ed: opens the link →
// Create an account and join → Join band → Home, as a Musician. Pat: Ed's ⋮ → Change role… → Admin; Ed's band bar says
// Admin. Pat: Sam's ⋮ → Remove from band… → Remove. Pat: Invite a musician → the link sent to the wrong person
// (Dana) → Cancel invitation. Nothing in it is about the original app (the bandleader, Dec 12: almost every viewer is
// setting up a brand-new band).
//
// It also proves ROLE-WORDS (the role is "Musician" wherever it is shown; stored as `member`).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/members-roles/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - off camera, through the app's own screens: Pat's band, Sam joining with his own link on a second phone, and the
//     invitation sent to the wrong person (Dana);
//   - the link Pat texts is handed from Pat's phone to Ed's by the test; the phone's share sheet is a stand-in
//     (navigator.share resolves at once) and the link is blurred on camera;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate is shown in TUT-C, proved in R24/UPG6);
//   - footage only: tap rings, the gold outline, toasts hidden where they cover what a line points at, and the name
//     labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, isSuccess } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut, flat, setInstruments } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('members-roles');
const BAND = 'Harbor Street Band';
const PW = 'harbor-street-ed-1';
// The phone's share sheet (a Galaxy or iPhone has one; the test browser doesn't): records what was shared.
const SHARE = `window.__shared = []; navigator.share = function (d) { window.__shared.push(d); return Promise.resolve(); };`;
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

// Mates ⋮ → Invite a musician (on camera when `R` is given).
const openInviteMenu = async (R, who, page, second) => {
  await R.quick(who, page.locator('#band-roster-menu-btn'));
  const b = page.locator('#band-roster-action-sheet .rm-invite');
  await b.waitFor({ state: 'visible', timeout: 10000 });
  await R.settle();
  R.say(who, second);
  await R.tap(who, b, 'Invite a musician', 0.4, b.locator('.songs-sheet-btn-label'));
  await page.waitForSelector('#oot-invite .inv-create');
};
const mate = (page, name) => page.locator('#ml [data-mid]', { hasText: name }).first();

test('TUT-M Members, invitations and roles: Pat invites Ed with an ordinary link, Ed joins as a Musician, Pat makes him an admin, removes Sam and cancels an invitation sent to the wrong person', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const init = SHARE + '\n' + (RECORD ? FOOTAGE + '\n' + BLUR : '');
  const pat = await J.phone('TUTM-pat', [], init, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  // Off camera, through the app: Pat's band; Sam joins with his own link; an invitation goes to the wrong person (Dana).
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const samLink = await J.inviteLink(p);
  const sam = await J.phone('TUTM-sam', []);
  await J.join(sam, samLink, 'Sam Okafor', 'sam@example.test', BAND);
  await sam.ctx.close();
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForFunction(() => /Sam Okafor/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  await setInstruments(J, p, ['Pat Rivera', 'Sam Okafor']);   // off camera: Mates ⋮ → Edit name & instrument
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.click('#band-roster-menu-btn');
  await p.locator('#band-roster-action-sheet .rm-invite').click();
  await p.fill('#oot-invite .inv-for', 'Dana (drums)');
  await p.click('#oot-invite .inv-create');
  await p.waitForSelector('#oot-invite .inv-link');
  await p.click('#oot-invite .inv-close');
  if (RECORD) await p.waitForTimeout(6500);   // the welcome toast from starting the band has finished

  // ── Pat: an invitation for Ed, sent by text. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'invite');
  await openInviteMenu(R, pat, p, 'invite2');
  await R.settle();
  R.say(pat, 'invite3');
  await p.locator('#oot-invite .inv-for').click();
  await R.type(pat, '#oot-invite .inv-for', 'Ed (bass)');
  await R.tap(pat, '#oot-invite .inv-create', 'Create invitation link', 0.95);
  await p.waitForSelector('#oot-invite .inv-link');
  await R.settle();
  R.say(pat, 'text');
  await R.tap(pat, '#oot-invite .inv-share', 'Share…', 0.7);
  const shared = await p.evaluate(() => window.__shared.slice());   // read-only probe of what the share sheet got
  assert.equal(shared.length, 1);
  assert.equal(shared[0].text, 'Pat Rivera invited you to join Harbor Street Band.');
  const link = shared[0].url;
  assert.equal(link, await p.locator('#oot-invite .inv-link').inputValue(), 'the link shared is the one shown');
  await R.settle();
  R.say(pat, 'textx');
  await R.quick(pat, p.locator('#oot-invite .inv-close'));
  await R.settle();
  R.seg.end(g, pat);

  // ── Ed: opens the text's link and joins. ──
  const ed = await J.phone('TUTM-ed', [], RECORD ? FOOTAGE : null, L.VCTX);
  ed.t0 = Date.now();
  const e = ed.page;
  await e.goto(link);
  await J.waitOnb(e, 'invite');
  if (RECORD) await e.waitForTimeout(800);
  g = R.seg.start(ed, 'ed');
  R.say(ed, 'open');
  assert.match(await e.innerText('#oot-onboard'), /Pat Rivera invited you to Harbor Street Band/);
  assert.doesNotMatch(await e.innerText('#oot-onboard'), /original app/);
  await R.tap(ed, '#oot-onboard .onb-go-create', 'Create an account and join', 0.5);
  await J.waitOnb(e, 'create-account');
  await R.settle();
  R.say(ed, 'open2');
  await R.type(ed, '#oot-onboard .onb-name', 'Ed Brooks');
  await R.type(ed, '#oot-onboard .onb-email', 'ed@example.test');
  await R.type(ed, '#oot-onboard .onb-password', PW);
  await R.tap(ed, '#oot-onboard .onb-submit', 'Create account', 0.8);
  await J.waitOnb(e, 'join');
  await R.settle();
  R.say(ed, 'open3');
  await R.tap(ed, '#oot-onboard .onb-join', 'Join band', 0.95);
  await J.waitOnb(e, 'none');
  await J.homeShows(e, BAND);
  await R.settle();
  R.say(ed, 'in');
  assert.equal(flat(await e.innerText('#oot-band-bar .bb-role')), 'Musician', 'ROLE-WORDS: the band bar says Musician');
  await R.show(ed, e.locator('#oot-band-bar .bb-role'), 0.9);
  await R.settle();
  R.seg.end(g, ed);

  // ── Pat: makes Ed an admin. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'role');
  const edMember = mate(p, 'Ed Brooks');
  await edMember.waitFor({ timeout: 20000 });
  await R.quick(pat, edMember.locator('.oot-pop-kebab'));
  const chg = p.locator('.cal-ev-menu .mbr-role-item');
  assert.equal(flat(await chg.innerText()), '★ Change role… Now: Musician');
  await R.settle();
  R.say(pat, 'role2');
  await R.tap(pat, chg, null, 0.6);
  await p.waitForSelector('#oot-roles .roles-row');
  const edRoles = p.locator('#oot-roles .roles-row', { hasText: 'Ed Brooks' });
  assert.equal(await edRoles.count(), 1);
  assert.deepEqual(await edRoles.locator('.roles-set').allInnerTexts(), ['Admin', 'Musician', 'Guest'], 'ROLE-WORDS');
  await R.settle();
  R.say(pat, 'role3');
  await R.tap(pat, edRoles.locator('.roles-set[data-role="admin"]'), 'Admin', 0.95);
  await waitForToast(p, (t) => t.text === 'Role updated' && isSuccess(t));
  await R.settle();
  if (await p.locator('#oot-roles .roles-close').isVisible().catch(() => false)) { R.say(pat, 'rolex'); await R.quick(pat, p.locator('#oot-roles .roles-close')); await R.settle(); }
  R.seg.end(g, pat);

  // ── Ed: Admin. ──
  g = R.seg.start(ed, 'ed');
  R.say(ed, 'admin');
  await e.waitForFunction(() => /Admin/.test((document.getElementById('oot-band-bar') || {}).innerText || ''), null, { timeout: 20000 });
  await R.show(ed, e.locator('#oot-band-bar'), 0.6);
  await R.settle();
  R.seg.end(g, ed);

  // ── Pat: Sam leaves the band. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'remove');
  await R.quick(pat, mate(p, 'Sam Okafor').locator('.oot-pop-kebab'));
  const rm = p.locator('.cal-ev-menu .mbr-remove');
  assert.match(flat(await rm.innerText()), /Remove from band… Removes them from this band only\. Any other bands they're in stay as they are\.$/);
  await R.settle();
  R.say(pat, 'remove2');
  await R.tap(pat, rm, null, 0.45);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  await R.settle();
  R.say(pat, 'remove3');
  assert.match(flat(await p.innerText('#app-confirm')), /Remove Sam Okafor from Harbor Street Band\?/);
  await R.tap(pat, '#app-confirm-ok', 'Remove', 0.85);
  await waitForToast(p, (t) => t.text === 'Sam Okafor removed from Harbor Street Band');
  await p.waitForFunction(() => !/Sam Okafor/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  await R.settle();

  // ── Pat: the invitation sent to the wrong person. ──
  R.say(pat, 'wrong');
  await openInviteMenu(R, pat, p, 'wrong2');
  const dana = p.locator('#oot-invite .inv-row[data-status="pending"]', { hasText: 'Dana (drums)' });
  await dana.waitFor({ timeout: 15000 });
  await R.settle();
  R.say(pat, 'wrong2b');
  await R.show(pat, dana);
  await R.settle();
  R.say(pat, 'wrong3');
  await R.tap(pat, dana.locator('.inv-revoke'), 'Cancel invitation', 0.75);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /Cancel this invitation\? Nobody will be able to join with the link for “Dana \(drums\)”\./);
  await R.settle();
  R.say(pat, 'wrong4');
  await R.quick(pat, p.locator('#app-confirm-ok'));
  await waitForToast(p, (t) => t.text === 'Invitation canceled' && isSuccess(t));
  await p.locator('#oot-invite .inv-row[data-status="pending"]', { hasText: 'Dana (drums)' }).waitFor({ state: 'detached', timeout: 15000 });
  await R.settle();
  // The closing tip, over Mates: Ed is now an admin.
  R.say(pat, 'wrongx');
  await R.quick(pat, p.locator('#oot-invite .inv-close'));
  await R.settle();
  await R.closing(pat, 'more', mate(p, 'Ed Brooks'));
  R.seg.end(g, pat);
  R.allQuotedChecked();

  // What it left behind: Ed is in the band once, as an admin; Sam is out; Dana's link no longer works.
  const ms = Object.values(await listDocs(testEnv, `bands/${B}/memberships`));
  assert.deepEqual(ms.filter((m) => m.displayName === 'Ed Brooks').map((m) => m.role), ['admin']);
  assert.deepEqual(ms.filter((m) => m.displayName === 'Sam Okafor').map((m) => m.status || m.role), ['removed']);
  assert.deepEqual(Object.keys(await listDocs(testEnv, `bands/${B}/r968Links`)), [], 'nothing about the original app');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, ve = RECORD ? await e.video().path() : null;
  await pat.ctx.close(); await ed.ctx.close();
  if (RECORD) cut(L, { pat: vp, ed: ve }, R.cues, R.segs);
});
