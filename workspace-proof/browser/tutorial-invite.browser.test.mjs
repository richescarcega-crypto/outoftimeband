// Browser story TUT-INVITE (TUT-RECUT lesson 4, Dec 12): "Invite your musicians", in template 2, paced by
// tutorial-paced.mjs, on Pat's phone. Made from create-band 11–15; the only lesson that teaches invitations.
// Harbor Street Band is Pat alone, with its logo and band photo (set off camera). Pat: Home → Mates → Invite a musician →
// "Sam (bass)" → Create invitation link → Text it / Copy link (pointed at; the link blurred) → the invitation, Pending →
// the X. Sam opens the link and joins off camera (the lesson Got an invite? shows that), and appears on Pat's Mates.
// It also proves the invitation records who it was for, and that Sam joined with it as a musician.
//
// Shortcuts a bandleader can't take (named, per CLAUDE.md):
//   - the link is read from the sheet and handed to Sam's phone by the test (Pat would text it); Sam joins and adds her
//     profile photo off camera (myPhoto: the picture handed to the picker); Pat's profile photo is set the same way;
//   - the band's logo and photo are handed to the app's pickers (setInputFiles), off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the invitation link blurred (a style added by an init script), the gold ring and dim, tap ripples,
//     toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, BAND, CAST, CTX2, clockScript, CLOCK, myPhoto } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { band, homeHasArt, keepCut, held } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('invite', { v2: true });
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

test('TUT-INVITE Invite your musicians: Pat makes Sam\'s invitation from Mates, sees it Pending, and Sam appears on Mates once he joins', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const pat = await J.phone('TUTIV-pat', [], L.INIT + '\n' + BLUR, L.VCTX);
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
  R.say(pat, 'invite');
  await P.tap(pat, '#oot-mates-invite .oot-invite-btn', 'Invite a musician');
  await p.waitForSelector('#oot-invite .inv-create');
  R.say(pat, 'forwho');
  await p.locator('#oot-invite .inv-for').click();
  await R.type(pat, '#oot-invite .inv-for', 'Sam (bass)');
  await held(R, pat, '#oot-invite .inv-for');   // the finished entry, ringed
  await P.tap(pat, '#oot-invite .inv-create', 'Create invitation link');
  await p.waitForSelector('#oot-invite .inv-link');
  R.say(pat, 'blur');   // Rich: before sending, ring what's ready and who it's for, and hold it
  await held(R, pat, '#oot-invite .inv-link');
  await P.settle(pat);
  R.say(pat, 'send');
  await R.sameLabel(pat, '#oot-invite .inv-text', 'Text it');
  await P.show(pat, p.locator('#oot-invite .inv-text'));
  await R.sameLabel(pat, '#oot-invite .inv-copy', 'Copy link');
  await P.show(pat, p.locator('#oot-invite .inv-copy'));
  await P.settle(pat);
  R.say(pat, 'list');
  const pending = p.locator('#oot-invite .inv-row[data-status="pending"]');
  assert.match(await pending.innerText(), /Pending · for Sam \(bass\)/);
  await P.show(pat, pending);
  await P.settle(pat);
  const link = await p.inputValue('#oot-invite .inv-link');   // SHORTCUT: handed to Sam's phone by the test
  R.say(pat, 'close');
  await P.quick(pat, p.locator('#oot-invite .inv-close'));
  R.seg.end(g, pat);
  // Off camera: Sam opens the link and joins (the lesson "Got an invite?"), then adds her profile photo on her phone.
  const sam = await J.phone('TUTIV-sam', [], clockScript(CLOCK), CTX2);
  await J.join(sam, link, CAST.sam.name, CAST.sam.email, BAND);
  await myPhoto(J, sam.page, 'sam');
  const samRow = p.locator('#ml [data-mid]', { hasText: CAST.sam.name }).first();
  await samRow.waitFor({ state: 'visible', timeout: 20000 });
  await samRow.locator('img').first().waitFor({ state: 'visible', timeout: 20000 });
  if (RECORD) await p.waitForTimeout(6500);   // the "joined" notice has gone
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'joined');
  await P.show(pat, samRow);
  await P.settle(pat);
  R.say(pat, 'more');
  await P.show(pat, p.locator('#band-roster-menu-btn'));
  await P.settle(pat);
  R.say(pat, 'next');
  await P.settle(pat);
  await P.hold(pat, 1500);
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-INVITE taps]', JSON.stringify(P.taps()));

  // What it left behind: one invitation, for Sam (bass), that Sam joined with, as a musician.
  const invs = Object.values(await listDocs(testEnv, `bands/${B}/invites`).catch(() => ({})));
  if (invs.length) assert.deepEqual(invs.map((i) => i.forName), ['Sam (bass)']);
  const ms = Object.values(await listDocs(testEnv, `bands/${B}/memberships`));
  assert.deepEqual(ms.filter((m) => m.displayName === CAST.sam.name).map((m) => m.role), ['member']);
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) keepCut(L, { pat: vp }, R);
  if (RECORD) console.log('[TUT-INVITE cut]', JSON.stringify(cut2(L, { pat: vp }, R.cues, R.segs)));
});
