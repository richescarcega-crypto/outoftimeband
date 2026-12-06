// Browser story TUT-M (VID-5): the lesson "Members, invitations and roles", on two phones.
// Pat: Mates ⋮ → Invite a musician → the invitations: Sam's accepted, one for Lee still waiting → Cancel invitation.
// Pat: Sam's ⋮ → Change role… → Roles → Admin. Sam: his band bar now says Admin.
//
// It also proves ROLE-WORDS: the same role was "Musician" on Mates, but "Member" on the band bar, the band chooser and
// the Roles sheet; now it is "Musician" everywhere it is shown (stored as `member`, unchanged).
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/members-roles/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person would text it), off camera;
//   - the second invitation (for Lee) is created off camera through the same sheet;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - footage only: tap rings, the gold outline and the name labels (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast, isSuccess } from './app-page.mjs';
import { journeys, openInvite } from './journeys.mjs';
import { RECORD, lesson, recorder, FOOTAGE, cut, flat } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('members-roles');
const BAND = 'Harbor Street Band';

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

const rows = (page) => page.$$eval('#oot-invite .inv-row', (rs) => rs.map((r) => r.getAttribute('data-status') + ': ' + r.innerText.replace(/\s+/g, ' ').trim()));

test('TUT-M Members, invitations and roles: Pat sees who accepted and cancels an unused invitation, then makes Sam an admin; Sam\'s phone says Admin', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  // Off camera: Pat's band, Sam's invitation (accepted) and one for Lee (not yet), through the app's own screens.
  const pat = await J.phone('TUTM-pat', [], RECORD ? FOOTAGE : null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const link = await J.inviteLink(p);
  const sam = await J.phone('TUTM-sam', [], RECORD ? FOOTAGE : null, L.VCTX);
  sam.t0 = Date.now();
  const sp = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  await J.openTab(sp, 'home', '#home-menu-btn');
  await sp.waitForFunction(() => /Musician/.test((document.getElementById('oot-band-bar') || {}).innerText || ''), null, { timeout: 15000 });
  assert.equal(flat(await sp.innerText('#oot-band-bar .bb-role')), 'Musician', 'ROLE-WORDS: the band bar says Musician, as Mates does');
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p);
  await p.fill('#oot-invite .inv-for', 'Lee (keys)');
  await p.click('#oot-invite .inv-create');
  await p.waitForSelector('#oot-invite .inv-link');
  await p.click('#oot-invite .inv-close');
  await J.openTab(p, 'home', '#home-menu-btn');
  // Off camera: the 6-second welcome toast from starting the band has finished.
  if (RECORD) await p.waitForTimeout(6500);

  // ── Pat: who's joined. ──
  let g = R.seg.start(pat, 'pat');
  R.say(pat, 'status');
  await R.quick(pat, p.locator('#tb-band'));
  await p.waitForFunction(() => /Sam Okafor/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  assert.match(flat(await p.innerText('#ml')), /Sam Okafor Musician/);
  await R.quick(pat, p.locator('#band-roster-menu-btn'));
  const inv = p.locator('.songs-sheet-btn', { hasText: 'Invite a musician' }).first();
  await R.tap(pat, inv, 'Invite a musician', 0.55, inv.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-invite .inv-row[data-status="accepted"]');
  const r = await rows(p);
  assert.equal(r.length, 2, r.join(' | '));
  assert.ok(r.some((x) => /^accepted: Accepted by Sam Okafor · \w{3} \d+$/.test(x)), r.join(' | '));
  assert.ok(r.some((x) => /^pending: Pending · for Lee \(keys\) · works until \w{3} \d+ Cancel invitation$/.test(x)), r.join(' | '));
  assert.match(flat(await p.innerText('#oot-invite .onb-muted')), /join Harbor Street Band as a musician\./);
  await R.show(pat, p.locator('#oot-invite .inv-row').first(), 0.98);
  await R.settle();
  R.say(pat, 'cancel');
  const lee = p.locator('#oot-invite .inv-row[data-status="pending"]', { hasText: 'Lee (keys)' });
  await R.tap(pat, lee.locator('.inv-revoke'), 'Cancel invitation', 0.6);
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /Cancel the invitation for Lee \(keys\)\?/);
  await R.quick(pat, p.locator('#app-confirm-ok'));
  await p.waitForSelector('#oot-invite .inv-row[data-status="canceled"]');
  await R.show(pat, p.locator('#oot-invite .inv-row[data-status="canceled"]'), 0.98);
  await R.settle();
  await R.quick(pat, p.locator('#oot-invite .inv-close'));
  R.say(pat, 'role');
  const samRow = p.locator('#ml [data-mid]', { hasText: 'Sam Okafor' }).first();
  await R.quick(pat, samRow.locator('.oot-pop-kebab'));
  const chg = p.locator('.cal-ev-menu .mbr-role-item');
  assert.equal(flat(await chg.innerText()), '★ Change role… Now: Musician');
  await R.tap(pat, chg, null, 0.6);
  await p.waitForSelector('#oot-roles .roles-row');
  const samRoles = p.locator('#oot-roles .roles-row', { hasText: 'Sam Okafor' });
  assert.deepEqual(await samRoles.locator('.roles-set').allInnerTexts(), ['Admin', 'Musician', 'Guest'], 'ROLE-WORDS');
  assert.equal(await samRoles.locator('.roles-set[aria-pressed="true"]').innerText(), 'Musician');
  await R.show(pat, p.locator('#oot-roles .oot-sheet-card'), 0.75);
  await R.tap(pat, samRoles.locator('.roles-set[data-role="admin"]'), 'Admin', 0.95);
  await waitForToast(p, (t) => t.text === 'Role updated' && isSuccess(t));
  await p.waitForFunction(() => /Sam Okafor Admin/.test(document.getElementById('ml').innerText.replace(/\s+/g, ' ')), null, { timeout: 15000 });
  await R.settle();
  R.seg.end(g, pat);

  // ── Sam: Admin. ──
  g = R.seg.start(sam, 'sam');
  R.say(sam, 'sam');
  await sp.waitForFunction(() => /Admin/.test((document.getElementById('oot-band-bar') || {}).innerText || ''), null, { timeout: 20000 });
  await R.show(sam, sp.locator('#oot-band-bar'), 0.5);
  await R.quick(sam, sp.locator('#tb-band'));
  await sp.waitForFunction(() => /Sam Okafor Admin/.test(document.getElementById('ml').innerText.replace(/\s+/g, ' ')), null, { timeout: 15000 });
  await R.show(sam, sp.locator('#ml [data-mid]', { hasText: 'Sam Okafor' }).first(), 0.98);
  await R.settle();
  R.seg.end(g, sam);
  R.allQuotedChecked();

  // What it left behind: Sam is an admin; Lee's invitation is canceled.
  const mem = Object.values(await listDocs(testEnv, `bands/${B}/members`)).map((m) => [m.name, m.role]).sort();
  assert.deepEqual(mem, [['Pat Rivera', 'owner'], ['Sam Okafor', 'admin']]);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const vp = RECORD ? await p.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(L, { pat: vp, sam: vs }, R.cues, [...R.segs, { card: 'more' }]);
});
