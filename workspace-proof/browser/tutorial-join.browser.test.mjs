// Browser story TUT-J (VID-5): the lesson "Got an invite? Join your band", as an invited musician does it.
// Pat makes an ordinary invitation (Mates → Invite a musician → Create invitation link; off camera: that's the leader's
// lesson, Create your band). On Ed's phone: open the link → Create an account and join → Create account → Join band →
// Home → Setlists (the band's setlist) → Calendar (the next gig) → Home → ⋮ → Help & tutorials → Watch the overview. Ed is in the band exactly once, as a musician.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/join-band/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED: one setlist and one gig are written straight into the band (rules off), standing in for what Pat set
//     up in the app (Book or change a gig and Build a timed setlist show how);
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - the invitation link is handed from Pat's phone to Ed's by the test (a person would text it);
//   - footage only: tap rings and the gold outline (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, seed, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, bandArt, FOOTAGE, cut } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('join-band');
const SETLIST = 'Saturday at the Pier';
const GIG = 'Pier Street Social';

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

const flat = (s) => s.replace(/\s+/g, ' ').trim();
const bandIdOf = (page) => page.evaluate(() => _ootBandIdNow());   // read-only probe

test('TUT-J Got an invite? Join your band: Ed opens an ordinary invitation link, makes an account, joins, then finds the setlist, the next gig and the overview', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const pat = await J.phone('TUTJ-pat', [], null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page

  // Off camera: Pat's band, through the app's own sign-up.
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', L.SCRIPT.band.replace(/ \(.*$/, ''));
  await bandArt(J, pat.page);   // off camera: the band's logo and Home photo, through the app's pickers
  const band = await bandIdOf(pat.page);
  const d = new Date(Date.now() + 12 * 864e5), date = d.toISOString().slice(0, 10);
  const songs = ['Harbor Lights', 'Saltwater Shuffle', 'Last Ferry Home', 'Neon Tide'].map((t, i) => ({ id: 's' + (i + 1), t, d: '3:4' + i, k: 'E', n: '', libId: null }));
  await seed(testEnv, [   // SEEDED: the gig and setlist Pat would have made in the app
    [`bands/${band}/events/9001`, { id: 9001, date, type: 'gig', title: GIG, note: 'Pier Street Hall' }],
    [`bands/${band}/gigdetails/9001`, { venue: 'Pier Street Hall', city: 'Port Ellis', street: '12 Pier St', settime: '8:00 PM', loadin: '', sc: '', contact: '', notes: '' }],
    [`bands/${band}/setlists/pier`, { id: 'pier', name: SETLIST, gd: '', songs, created: 10, linkedGigId: 9001 }]
  ]);
  // Pat: Mates → Invite a musician → Create invitation link (the leader's lesson shows this on camera).
  await pat.page.reload(); await J.homeShows(pat.page, L.SCRIPT.band.replace(/ \(.*$/, ''));
  const link = await J.inviteLink(pat.page);

  // On camera: Ed's phone.
  // Opened now, not earlier: an unused page records no frames, which would shift the cut.
  const ed = await J.phone('TUTJ-ed', [], RECORD ? FOOTAGE : null, L.VCTX);
  ed.t0 = Date.now();
  const p = ed.page;
  await p.goto(link);
  await J.waitOnb(p, 'invite');
  if (RECORD) await p.waitForTimeout(800);
  const g = R.seg.start(ed, 'ed');
  R.say(ed, 'open');
  assert.match(await p.innerText('#oot-onboard'), /You're invited to join Harbor Street Band/);
  assert.match(await p.innerText('#oot-onboard'), /Pat Rivera invited you to Harbor Street Band/);
  assert.doesNotMatch(await p.innerText('#oot-onboard'), /original app|Are you/, 'an ordinary invitation: nothing about the original app');
  await R.settle();
  R.say(ed, 'check');
  await R.show(ed, p.locator('#oot-onboard .onb-muted').first(), 0.9);
  await R.settle();
  R.say(ed, 'signin');
  await R.sameLabel(ed, '#oot-onboard .onb-go-signin', 'Sign in and join');
  await R.settle();
  R.say(ed, 'invite');
  await R.tap(ed, '#oot-onboard .onb-go-create', 'Create an account and join', 0.9);
  await J.waitOnb(p, 'create-account');
  await R.settle();
  R.say(ed, 'form');
  await R.type(ed, '#oot-onboard .onb-name', 'Ed Brooks');
  await R.type(ed, '#oot-onboard .onb-email', 'ed@example.test');
  await R.type(ed, '#oot-onboard .onb-password', PW);
  await p.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box (not narrated yet: the lesson gets its own line when it is re-filmed)
  await R.tap(ed, '#oot-onboard .onb-submit', 'Create account', 0.95);
  await J.waitOnb(p, 'join');
  await R.settle();
  R.say(ed, 'join'); await R.tap(ed, '#oot-onboard .onb-join', 'Join band', 0.8);
  await J.waitOnb(p, 'none');
  await J.homeShows(p, 'Harbor Street Band');
  await R.settle();
  R.say(ed, 'in');
  await R.show(ed, p.locator('#oot-twin'), 0.9);
  await R.settle();
  R.say(ed, 'setlist'); await R.tap(ed, '#tb-sets', 'Setlists', 0.35);
  await p.waitForFunction((n) => document.getElementById('sc-sets').innerText.includes(n), SETLIST, { timeout: 15000 });
  await R.show(ed, p.locator('#sc-sets').getByText(SETLIST).first(), 0.9);
  await R.settle();
  R.say(ed, 'cal'); await R.tap(ed, '#tb-cal', 'Calendar', 0.4);
  // The header's "Next gig · <date>" (NEXTGIG-PILL) is how a musician who just joined finds the show: one tap opens it.
  await p.waitForSelector('#cal-next-gig-widget:visible', { timeout: 15000 });
  // The words say "Next gig"; the control adds the real date ("Next gig · Dec 18"), so they're checked here, not quoted.
  assert.match((await p.innerText('#cal-next-gig-widget')).trim(), /^Next gig\s+[A-Z][a-z]{2} \d{1,2}$/);
  R.say(ed, 'nextgig');
  await R.tap(ed, '#cal-next-gig-widget', null, 0.5);
  await p.waitForFunction((n) => (document.getElementById('cal-drawer') || {}).innerText?.includes(n), GIG, { timeout: 15000 });
  await R.show(ed, p.locator('#cal-drawer').getByText(GIG).first(), 0.9);
  await R.settle();
  // The overview, first in Help & tutorials (Home's "New here?" line is retired: WELCOME-PAGE, Dec 31).
  R.say(ed, 'home');
  await R.tap(ed, '#tb-home', 'Home', 0.6);
  await R.settle();
  await R.closing(ed, 'problem');
  R.say(ed, 'overview');
  await p.click('#home-menu-btn'); await p.locator('#home-action-sheet button', { hasText: 'Help & tutorials' }).click();
  await R.tap(ed, p.locator('#oot-help .hlp-overview b'), 'Watch the overview', 0.95);
  await p.waitForSelector('#oot-help video', { timeout: 15000 });
  if (RECORD) await p.waitForTimeout(2500);
  R.seg.end(g, ed);
  R.allQuotedChecked();

  // What it left behind: Ed is in the band once, as a musician; nothing waits on an original-app claim.
  const ms = Object.values(await listDocs(testEnv, `bands/${band}/memberships`));
  assert.deepEqual(ms.filter((m) => m.displayName === 'Ed Brooks').map((m) => m.role), ['member'], 'Ed joined once, as a musician');
  assert.deepEqual(Object.keys(await listDocs(testEnv, `bands/${band}/r968Links`)), [], 'no original-app claim');
  assert.deepEqual(await p.evaluate(() => window.__forbiddenSeen.slice()), [], 'nothing of another band');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const ve = RECORD ? await p.video().path() : null;
  await pat.ctx.close(); await ed.ctx.close();
  if (RECORD) cut(L, { ed: ve }, R.cues, R.segs);
});
