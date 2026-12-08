// Browser story TUT-M (VID-5): the lesson "Members, invitations and roles", as the handoff between a leader and a
// musician who played with the band in the original app (Rich, 2026-12-06), on two phones.
// Pat: Mates ⋮ → Musicians from the original app → Invite Ed → Share… (texts it). Ed: opens the link → Create an account
// and join → Join band → "Are you Ed Brooks?" → Yes, I'm Ed. Pat: Musicians from the original app → Ed's row says he
// says this is him → Yes, that's Ed → Confirm it's Ed → Confirmed (what that means, and when the history moves).
// Pat: Ed's ⋮ → Change role… → Admin. Ed: his band bar says Admin.
//
// It also proves ROLE-WORDS (the role is "Musician" wherever it is shown; stored as `member`), R968-SHARE (the link
// made for Ed can be texted from the row, as Invite a musician can) and the Confirmed wording: Confirmed is not Linked;
// the history moves only when the band's copy from the original app runs again (MIGRATION-R968.md).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/members-roles/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED: Ed's roster entry, as the band's copy from the original app writes it (no copy runs here);
//   - the link Pat texts is handed from Pat's phone to Ed's by the test; the phone's share sheet is a stand-in
//     (navigator.share resolves at once) and the link is blurred on camera;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate is shown in TUT-C, proved in R24/UPG6);
//   - Pat learns Ed has joined by opening Mates; Home has no cue for it yet (LEADER-CLAIM-CUE in CHECKLIST.md);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, seed } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, isSuccess } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('members-roles');
const BAND = 'Harbor Street Band';
const PW = 'harbor-street-ed-1';
// The phone's share sheet (a Galaxy or iPhone has one; the test browser doesn't): records what was shared.
const SHARE = `window.__shared = []; navigator.share = function (d) { window.__shared.push(d); return Promise.resolve(); };`;
const BLUR = `document.addEventListener('DOMContentLoaded', function () { var s = document.createElement('style'); s.textContent = '#oot-r968-links .r968-link{filter:blur(7px)}'; document.head.appendChild(s); });`;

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

const edRow = (page) => page.locator('#oot-r968-links .r968-row[data-n="2"]');
const openOriginal = async (R, who, page) => {
  await R.quick(who, page.locator('#band-roster-menu-btn'));
  const b = page.locator('#band-roster-action-sheet .rm-r968');
  await R.tap(who, b, 'Musicians from the original app', 0.55, b.locator('.songs-sheet-btn-label'));
  await page.waitForSelector('#oot-r968-links .r968-row[data-n="2"]');
};

test('TUT-M Members, invitations and roles: Pat texts Ed his own link, Ed joins and says it is him, Pat confirms (Confirmed, not yet Linked), then makes Ed an admin; Ed\'s phone says Admin', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const init = SHARE + '\n' + (RECORD ? FOOTAGE + '\n' + BLUR : '');
  const pat = await J.phone('TUTM-pat', [], init, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  // Off camera: Pat's band, through the app's own sign-up; Ed's roster entry as the copy from the original app leaves it.
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await seed(testEnv, [[`bands/${B}/members/r968-2`, { name: 'Ed Brooks', inst: 'Bass', status: 'active', sample: true, r968Id: 2 }]]);   // SEEDED
  await p.reload(); await J.homeShows(p, BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForFunction(() => /Ed Brooks/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  if (RECORD) await p.waitForTimeout(6500);   // the welcome toast from starting the band has finished

  // ── Pat: Ed's own link, sent by text. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'invite');
  await openOriginal(R, pat, p);
  assert.match(flat(await edRow(p).innerText()), /^Ed Brooks · Bass Not invited yet/);
  await R.tap(pat, edRow(p).locator('.r968-invite'), 'Invite Ed', 0.6);
  await edRow(p).locator('.r968-link').waitFor();
  assert.match(flat(await edRow(p).innerText()), /When Ed joins and you confirm it's them, Ed's band history from the original app moves to their account at the band's next copy\./);
  await R.settle();
  R.say(pat, 'text');
  await R.tap(pat, edRow(p).locator('.r968-share'), 'Share…', 0.7);
  const shared = await p.evaluate(() => window.__shared.slice());   // read-only probe of what the share sheet got
  assert.equal(shared.length, 1);
  assert.equal(shared[0].text, 'Pat Rivera invited you to join Harbor Street Band, as Ed Brooks.');
  const link = shared[0].url;
  assert.equal(link, await edRow(p).locator('.r968-link').inputValue(), 'the link shared is the one shown');
  await R.settle();
  await R.quick(pat, p.locator('#oot-r968-links .r968-close'));
  R.seg.end(g, pat);

  // ── Ed: opens the text's link, joins, says it's him. ──
  const ed = await J.phone('TUTM-ed', [], RECORD ? FOOTAGE : null, L.VCTX);
  ed.t0 = Date.now();
  const e = ed.page;
  await e.goto(link);
  await J.waitOnb(e, 'invite');
  if (RECORD) await e.waitForTimeout(800);
  g = R.seg.start(ed, 'ed');
  R.say(ed, 'open');
  assert.match(await e.innerText('#oot-onboard'), /Pat Rivera invited you to Harbor Street Band as Ed Brooks/);
  await R.tap(ed, '#oot-onboard .onb-go-create', 'Create an account and join', 0.5);
  await J.waitOnb(e, 'create-account');
  await R.type(ed, '#oot-onboard .onb-name', 'Ed Brooks');
  await R.type(ed, '#oot-onboard .onb-email', 'ed@example.test');
  await R.type(ed, '#oot-onboard .onb-password', PW);
  await R.tap(ed, '#oot-onboard .onb-submit', null, 0.8);
  await J.waitOnb(e, 'join');
  await R.tap(ed, '#oot-onboard .onb-join', 'Join band', 0.95);
  await J.waitOnb(e, 'r968-claim');
  await R.settle();
  R.say(ed, 'areyou');
  assert.match(await e.innerText('#oot-onboard'), /Are you Ed Brooks\?/);
  await R.tap(ed, '#oot-onboard .onb-r968-yes', "Yes, I'm Ed", 0.6);
  await J.waitOnb(e, 'none');
  await J.homeShows(e, BAND);
  assert.equal(flat(await e.innerText('#oot-band-bar .bb-role')), 'Musician', 'ROLE-WORDS: the band bar says Musician');
  await R.settle();
  R.seg.end(g, ed);

  // ── Pat: confirms the match. ──
  g = R.seg.start(pat, 'pat');
  R.say(pat, 'check');
  // R968-MATES: Mates tells the leader, without the list open (it reads the claim when Mates is opened).
  const edEntry = p.locator('#ml div[data-mid="r968-2"]');
  for (let i = 0; ; i++) {
    await R.quick(pat, p.locator('#tb-home'));
    await R.quick(pat, p.locator('#tb-band'));
    try { await p.waitForFunction(() => /Joined · confirm it's them/.test((document.querySelector('#ml [data-mid="r968-2"]') || {}).innerText || ''), null, { timeout: 6000 }); break; } catch (x) { if (i === 2) throw x; }
  }
  assert.equal(flat(await edEntry.locator('.mbr-role').innerText()), "Joined · confirm it's them");
  await R.show(pat, edEntry, 0.4);
  await openOriginal(R, pat, p);
  assert.match(flat(await edRow(p).innerText()), /Ed Brooks says this is them \(account: Ed Brooks\)/);
  await R.show(pat, edRow(p), 0.6);
  await R.settle();
  R.say(pat, 'confirm');
  await R.tap(pat, edRow(p).locator('.r968-confirm'), "Yes, that's Ed", 0.3);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  const dlg = flat(await p.innerText('#app-confirm'));
  assert.match(dlg, /Is this Ed Brooks\?/);
  assert.match(dlg, /Account Ed Brooks joined with the invitation for Ed Roster entry from the original app Ed Brooks Bass/);
  assert.match(dlg, /moves to it the next time the band's copy from the original app runs; this list then says Linked\./);
  await R.show(pat, p.locator('#app-confirm-card'), 0.6);
  await R.tap(pat, '#app-confirm-ok', "Confirm it's Ed", 0.95);
  await waitForToast(p, (t) => t.text === 'Confirmed: Ed Brooks is Ed Brooks. Their history moves at the next copy.' && isSuccess(t));
  await p.waitForSelector('#oot-r968-links .r968-row[data-n="2"][data-state="confirmed"]');
  await R.settle();
  R.say(pat, 'confirmed');
  assert.equal(flat(await edRow(p).locator('.r968-detail').innerText()), 'Confirmed as Ed Brooks — their messages and notes move at the next copy');
  assert.match(flat(await p.innerText('#oot-r968-links .r968-summary')), /^0 linked · 1 confirmed · 0 need you/);
  await R.show(pat, edRow(p), 0.98);
  await R.settle();
  await R.quick(pat, p.locator('#oot-r968-links .r968-close'));
  // REV8-MERGE: once confirmed, Mates shows Ed once (his account), not his account plus the original-app entry.
  await p.waitForFunction(() => !document.querySelector('#ml [data-mid="r968-2"]') && [...document.querySelectorAll('#ml [data-mid]')].filter((x) => /Ed Brooks/.test(x.innerText)).length === 1, null, { timeout: 10000 });

  // ── Pat: makes Ed an admin. ──
  R.say(pat, 'role');
  const edMember = p.locator('#ml [data-mid]:not([data-mid^="r968"])', { hasText: 'Ed Brooks' }).first();
  await edMember.waitFor();
  await R.quick(pat, edMember.locator('.oot-pop-kebab'));
  const chg = p.locator('.cal-ev-menu .mbr-role-item');
  assert.equal(flat(await chg.innerText()), '★ Change role… Now: Musician');
  await R.tap(pat, chg, null, 0.6);
  await p.waitForSelector('#oot-roles .roles-row');
  const edRoles = p.locator('#oot-roles .roles-row', { hasText: 'Ed Brooks' });
  assert.equal(await edRoles.count(), 1, 'ROLES-SAMPLE: Ed once, his account; the roster entry from the original app has no role to set');
  assert.deepEqual(await edRoles.locator('.roles-set').allInnerTexts(), ['Admin', 'Musician', 'Guest'], 'ROLE-WORDS');
  await R.tap(pat, edRoles.locator('.roles-set[data-role="admin"]'), 'Admin', 0.95);
  await waitForToast(p, (t) => t.text === 'Role updated' && isSuccess(t));
  await R.settle();
  R.seg.end(g, pat);

  // ── Ed: Admin. ──
  g = R.seg.start(ed, 'ed');
  R.say(ed, 'admin');
  await e.waitForFunction(() => /Admin/.test((document.getElementById('oot-band-bar') || {}).innerText || ''), null, { timeout: 20000 });
  await R.show(ed, e.locator('#oot-band-bar'), 0.6);
  await R.settle();
  R.seg.end(g, ed);
  R.allQuotedChecked();

  // What it left behind: Ed is in the band once, as an admin; the match is confirmed, waiting for the next copy.
  const ms = Object.values(await listDocs(testEnv, `bands/${B}/memberships`));
  assert.deepEqual(ms.filter((m) => m.displayName === 'Ed Brooks').map((m) => m.role), ['admin']);
  const links = Object.values(await listDocs(testEnv, `bands/${B}/r968Links`));
  assert.deepEqual(links.map((x) => [x.r968Id, x.status]), [[2, 'confirmed']]);
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, ve = RECORD ? await e.video().path() : null;
  await pat.ctx.close(); await ed.ctx.close();
  if (RECORD) cut(L, { pat: vp, ed: ve }, R.cues, [...R.segs, { card: 'more' }]);
});
