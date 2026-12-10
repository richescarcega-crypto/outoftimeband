// Browser story TUT-J (VID-5): the lesson "Got an invite? Join your band", as an invited musician does it.
// Pat's band was moved over from the original app, so Ed Brooks is already on its roster. Pat sends Ed his own link
// (off camera: that's the leader's lesson). On Ed's phone: open the link → Create an account and join → Create account →
// Join band → "Are you Ed?" → Yes, I'm Ed → Home → Setlists (the band's setlist) → Calendar (the next gig) → Home ⋮ → What’s New. Back on
// Pat's side the claim waits for Pat's confirmation, and Ed is in the band exactly once.
//
// OOT_RECORD_TUTORIAL=1 records it (tutorial-kit.mjs) into docs/.../samples/tutorials/join-band/ and tutorials/.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED: Ed's roster entry, one setlist and one gig are written straight into the band (rules off), standing in
//     for the band's copy from the original app;
//   - the band-start approval is off for Pat (composeBrowserRules default; the gate itself is proved in R24 and UPG6);
//   - the invitation link is handed from Pat's phone to Ed's by the test (a person would text it);
//   - What's New is shown on Ed's first visit, so it marks the newest update as new (nothing is added to it);
//   - footage only: tap rings and the gold outline (tutorial-kit.mjs).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, seed, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { RECORD, lesson, recorder, FOOTAGE, cut } from './tutorial-kit.mjs';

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

test('TUT-J Got an invite? Join your band: Ed opens his link, makes an account, joins, says Yes, I\'m Ed, then finds the setlist, the next gig and What\'s New', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L);
  const pat = await J.phone('TUTJ-pat', [], null, L.VCTX);
  pat.t0 = Date.now();   // its recording starts with its page

  // Off camera: Pat's band, through the app's own sign-up.
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', L.SCRIPT.band.replace(/ \(.*$/, ''));
  const band = await bandIdOf(pat.page);
  const d = new Date(Date.now() + 12 * 864e5), date = d.toISOString().slice(0, 10);
  const songs = ['Harbor Lights', 'Saltwater Shuffle', 'Last Ferry Home', 'Neon Tide'].map((t, i) => ({ id: 's' + (i + 1), t, d: '3:4' + i, k: 'E', n: '', libId: null }));
  await seed(testEnv, [   // SEEDED: the band's copy from the original app
    [`bands/${band}/members/r968-2`, { name: 'Ed Brooks', inst: 'Bass', status: 'active', sample: true, r968Id: 2 }],
    [`bands/${band}/events/9001`, { id: 9001, date, type: 'gig', title: GIG, note: 'Pier Street Hall' }],
    [`bands/${band}/gigdetails/9001`, { venue: 'Pier Street Hall', city: 'Port Ellis', street: '12 Pier St', settime: '8:00 PM', loadin: '', sc: '', contact: '', notes: '' }],
    [`bands/${band}/setlists/pier`, { id: 'pier', name: SETLIST, gd: '', songs, created: 10, linkedGigId: 9001 }]
  ]);
  // Pat: Mates ⋮ → Musicians from the original app → Invite Ed (the leader's lesson shows this on camera).
  await pat.page.reload(); await J.homeShows(pat.page, L.SCRIPT.band.replace(/ \(.*$/, ''));
  await J.openTab(pat.page, 'band', '#band-roster-menu-btn');
  await pat.page.click('#band-roster-menu-btn');
  await pat.page.locator('#band-roster-action-sheet .rm-r968').click();
  await pat.page.locator('#oot-r968-links .r968-row[data-n="2"] .r968-invite').click();
  const link = await pat.page.locator('#oot-r968-links .r968-link').inputValue();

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
  assert.match(await p.innerText('#oot-onboard'), /Pat Rivera invited you to Harbor Street Band as Ed Brooks/);
  await R.settle();
  R.say(ed, 'invite');
  await R.sameLabel(ed, '#oot-onboard .onb-go-signin', 'Sign in and join');
  await R.tap(ed, '#oot-onboard .onb-go-create', 'Create an account and join', 0.9);
  await J.waitOnb(p, 'create-account');
  await R.settle();
  R.say(ed, 'form');
  await R.type(ed, '#oot-onboard .onb-name', 'Ed Brooks');
  await R.type(ed, '#oot-onboard .onb-email', 'ed@example.test');
  await R.type(ed, '#oot-onboard .onb-password', PW);
  await R.tap(ed, '#oot-onboard .onb-submit', 'Create account', 0.95);
  await J.waitOnb(p, 'join');
  await R.settle();
  R.say(ed, 'join'); await R.tap(ed, '#oot-onboard .onb-join', 'Join band', 0.8);
  await J.waitOnb(p, 'r968-claim');
  await R.settle();
  R.say(ed, 'areyou');
  assert.match(await p.innerText('#oot-onboard'), /Are you Ed Brooks\?/);
  await R.tap(ed, '#oot-onboard .onb-r968-yes', "Yes, I'm Ed", 0.9);
  await J.waitOnb(p, 'none');
  await J.homeShows(p, 'Harbor Street Band');
  await R.settle();
  R.say(ed, 'in');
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
  // What's New: Home ⋮ → What's New, newest first, with the count of what's new since last time.
  R.say(ed, 'home');
  await R.tap(ed, '#tb-home', 'Home');
  R.say(ed, 'menu');
  await R.quick(ed, p.locator('#home-menu-btn'));
  const wn = p.locator('#home-menu-popup .hm-whatsnew');
  await wn.waitFor({ state: 'visible' });
  assert.match(flat(await wn.locator('.songs-sheet-btn-label').innerText()), /What’s New 1$/, 'the menu says one update is new');
  assert.ok(L.LINE.wn.text.includes('What’s New'));
  R.say(ed, 'wn');
  await R.tap(ed, wn, null, 0.45);
  await p.waitForSelector('#oot-whatsnew .wn-rel');
  R.say(ed, 'updates');
  await R.show(ed, p.locator('#oot-whatsnew .wn-rel').first(), 0.95);
  await R.settle();
  R.seg.end(g, ed);
  R.allQuotedChecked();

  // What it left behind: Ed is in the band once, and the claim on Ed Brooks waits for Pat.
  const ms = Object.values(await listDocs(testEnv, `bands/${band}/memberships`));
  assert.equal(ms.filter((m) => m.displayName === 'Ed Brooks').length, 1, 'Ed joined once');
  const links = Object.values(await listDocs(testEnv, `bands/${band}/r968Links`));
  assert.deepEqual(links.map((x) => [x.r968Id, x.status]), [[2, 'claimed']], 'one claim, on Ed\'s roster entry, waiting for Pat');
  assert.deepEqual(await p.evaluate(() => window.__forbiddenSeen.slice()), [], 'nothing of another band');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  const ve = RECORD ? await p.video().path() : null;
  await pat.ctx.close(); await ed.ctx.close();
  if (RECORD) cut(L, { ed: ve }, R.cues, [...R.segs, { card: 'problem' }]);
});
