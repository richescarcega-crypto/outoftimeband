// Browser story TUT-INVITED (TUT-RECUT lesson 1, Dec 12): "Got an invite? Join your band", in template 2, paced by
// tutorial-paced.mjs, on Ed's phone. Made from join-band. Harbor Street Band (Pat, Sam, Jo, Dana) has its logo and band
// photo, its next gig and that gig's setlist, all made off camera through the app's own screens; Pat makes an ordinary
// invitation for Ed (Mates → Invite a musician; that's the lesson Invite your musicians).
// Ed: the invitation → Create an account and join → Create account → Join band → Home (logo and photo) → Setlists →
// Calendar → Next gig → Home; the link-not-working tip, then "Next: Add your profile photo."
// It also proves Ed is in the band once, as a musician, and Home shows the band's art before it is filmed.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test (a person texts them); Sam, Jo and Dana join on phones
//     closed straight after; the logo and band photo are handed to the app's pickers (setInputFiles);
//   - the four songs are typed into Quick paste with fill(); the gig and setlist are made by clicking through Calendar
//     and Setlists, off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, BAND, CAST } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { band, gigWithSetlist, homeHasArt, quiet, GIG, SETLIST, keepCut, held, toastLine } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('invited', { v2: true });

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

test('TUT-INVITED Got an invite? Ed opens his link, makes an account, joins, finds the setlist and next gig, and is told what to do if a link fails', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const pat = await J.phone('TUTIN-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await band(J, pat, ['sam', 'jo', 'dana']);
  await gigWithSetlist(J, p);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const link = await J.inviteLink(p);

  // ── Ed's phone, opened now (an unused page records no frames). ──
  const ed = await J.phone('TUTIN-ed', [], L.INIT, L.VCTX);
  ed.t0 = Date.now();
  const e = ed.page;
  await e.goto(link);   // SHORTCUT: the link Pat texted, handed over by the test
  await J.waitOnb(e, 'invite');
  if (RECORD) await e.waitForTimeout(800);
  const g = R.seg.start(ed, 'ed');
  await P.hold(ed, 1200);
  R.say(ed, 'hook');
  const card = e.locator('#oot-onboard');
  assert.match(await card.innerText(), /Pat Rivera invited you to Harbor Street Band/);
  assert.doesNotMatch(await card.innerText(), /original app/);
  await P.settle(ed);
  R.say(ed, 'check');
  // Rule 16: the band's name, then who invited Ed, each ringed in turn.
  const who = card.locator('p.onb-muted', { hasText: 'invited you to' }).first().locator('b');
  await R.showEach(ed, [who.nth(1), who.nth(0)]);
  await P.settle(ed);
  R.say(ed, 'signin');
  await R.sameLabel(ed, '#oot-onboard .onb-go-signin', 'Sign in and join');
  await P.show(ed, e.locator('#oot-onboard .onb-go-signin'));
  await P.settle(ed);
  R.say(ed, 'create');
  await P.tap(ed, '#oot-onboard .onb-go-create', 'Create an account and join');
  await J.waitOnb(e, 'create-account');
  R.say(ed, 'form');
  await R.type(ed, '#oot-onboard .onb-name', CAST.ed.name);
  await held(R, ed, '#oot-onboard .onb-name');   // the finished entry, ringed
  await R.type(ed, '#oot-onboard .onb-email', CAST.ed.email);
  await held(R, ed, '#oot-onboard .onb-email');   // the finished entry, ringed
  await R.type(ed, '#oot-onboard .onb-password', PW);
  await held(R, ed, '#oot-onboard .onb-password');   // the finished entry, ringed
  await P.tap(ed, '#oot-onboard .onb-submit', 'Create account');
  await J.waitOnb(e, 'join');
  R.say(ed, 'join');
  await P.tap(ed, '#oot-onboard .onb-join', 'Join band');
  await J.waitOnb(e, 'none');
  await toastLine(R, P, ed, 'joined', /^You joined Harbor Street Band\.$/);   // Rich: the toast is said while it's up
  await J.homeShows(e, BAND);
  await homeHasArt(e);   // rule 7: the band's logo and photo, before Home is filmed
  R.say(ed, 'in');
  await R.showEach(ed, [e.locator('#oot-twin .oot-pill-gig'), e.locator('#oot-twin .oot-pill-reh')]);
  await P.settle(ed);
  R.say(ed, 'overview');   // Rich: every note on screen is spoken about
  await P.show(ed, e.locator('#oot-newhere .nh-go'));
  await P.settle(ed);
  R.say(ed, 'setlist');
  await P.tap(ed, '#tb-sets', 'Setlists');
  await e.waitForFunction((n) => document.getElementById('sc-sets').innerText.includes(n), SETLIST, { timeout: 15000 });
  await P.show(ed, e.locator('#sc-sets').getByText(SETLIST).first());
  await P.settle(ed);
  R.say(ed, 'cal');
  await P.tap(ed, '#tb-cal', 'Calendar');
  await e.waitForSelector('#cal-next-gig-widget:visible', { timeout: 15000 });
  // The control reads "Next gig · Dec 18"; the line says "Next gig", so the words are checked here.
  assert.match(flat(await e.innerText('#cal-next-gig-widget')), /^Next gig\s*·?\s*Dec 18$/);
  R.say(ed, 'nextgig');
  await P.quick(ed, e.locator('#cal-next-gig-widget'));
  await e.waitForFunction((n) => ((document.getElementById('cal-drawer') || {}).innerText || '').includes(n), GIG, { timeout: 15000 });
  await P.show(ed, e.locator('#cal-drawer').getByText(GIG).first());
  await P.settle(ed);
  R.say(ed, 'home');   // style §6: name the result before moving off it
  await P.show(ed, e.locator('#cal-drawer').getByText(GIG).first());
  await P.tap(ed, '#tb-home', 'Home');
  await homeHasArt(e);
  R.say(ed, 'problem');
  await P.show(ed, e.locator('#oot-home-photo'));
  await P.settle(ed);
  R.say(ed, 'next');
  await P.settle(ed);
  await P.hold(ed, 1500);
  R.seg.end(g, ed);
  R.allQuotedChecked();
  console.log('[TUT-INVITED taps]', JSON.stringify(P.taps()));

  // What it left behind: Ed is in the band once, as a musician.
  const ms = Object.values(await listDocs(testEnv, `bands/${B}/memberships`));
  assert.deepEqual(ms.filter((m) => m.displayName === CAST.ed.name).map((m) => m.role), ['member'], 'Ed joined once, as a musician');
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const ve = RECORD ? await e.video().path() : null;
  await pat.ctx.close(); await ed.ctx.close();
  if (RECORD) keepCut(L, { ed: ve }, R);
  if (RECORD) console.log('[TUT-INVITED cut]', JSON.stringify(cut2(L, { ed: ve }, R.cues, R.segs)));
});
