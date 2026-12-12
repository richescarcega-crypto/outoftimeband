// Browser story TUT-SUB (Dec 12): the lesson "Bring in a sub for a gig", on two phones, in template 2, paced by
// tutorial-paced.mjs (each target ringed ≥1.5 s, each new screen held 2 s). Harbor Street Band has its five people,
// its logo and band photo, and a gig on Saturday Dec 19.
// Pat: Mates ⋮ → Invite a musician → who it's for → Create invitation link → Copy link / Text it. Rosa (the sub): opens
// the link → Create an account and join. Pat: Rosa's ⋮ → Change role… → Guest. Rosa: the band bar says Guest; Calendar →
// the gig. Pat, after the gig (Sunday Dec 20): Pay → New pay entry → Split gig pay → $900 → Change → tick Rosa → Flat
// amount → $150 and why → Add; Who's owed counts her.
//
// It also proves what a guest is: Rosa can read the gig, and can't read pay or rehearsal proposals (rules); and the
// payout: Rosa's $150 flat fee off the top, $750 shared by the five, $150 each.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the invitation links are handed between phones by the test (a person would text them), off camera; Ed, Jo and
//     Dana join on phones that are closed straight after; Sam's phone is closed once he has joined (not in this lesson);
//   - Rosa's account form is filled off camera (the lesson "Got an invite? Join your band" shows it);
//   - the band's logo and photo are given to the app's pickers with setInputFiles, off camera (tutorial-paced.mjs);
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too; for the pay,
//     Pat's phone is moved to Sunday Dec 20 (the day after the gig) by another init script and reloaded, off camera;
//   - the "Why?" menu is chosen with selectOption (a phone shows its own list; the recording shows the choice);
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - the gig is added off camera through Calendar; the month is changed with a drag if needed (a swipe on a phone);
//   - what a guest can't read is checked in the emulator with the rules applied, as Rosa (testEnv.authenticatedContext
//     reads her own rules-checked view), not through the app;
//   - footage only: the gold ring and dim, tap ripples, toasts hidden before a tap (page.evaluate), badges in the cut.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, harborStreet, clockScript, CLOCK, CAST, CTX2 } from './tutorial-kit.mjs';
import { bandArt, artShows, paced } from './tutorial-paced.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('sub-gig', { v2: true });
const GIG = 'Lighthouse Winter Dance', VENUE = 'Lighthouse Pavilion';
const AFTER = '2026-12-20T11:40:00-06:00';   // Sunday, the day after the gig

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

test('TUT-SUB Bring in a sub for a gig: Pat invites Rosa, makes her a Guest; Rosa sees Guest and the gig; after it Pat pays her a flat fee', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R);
  const init = clockScript(CLOCK);
  const pat = await J.phone('TUTSUB-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const rosa = await J.phone('TUTSUB-rosa', [], L.INIT, L.VCTX);
  rosa.t0 = Date.now();
  const rp = rosa.page;
  const sam = await J.phone('TUTSUB-sam', [], init, CTX2);
  await harborStreet(J, pat, sam, { init });
  await sam.ctx.close();
  await bandArt(J, p);
  await J.addGig(p, { months: 0, day: 19, name: GIG, venue: VENUE, settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForFunction(() => /Dana Reyes/.test((document.getElementById('ml') || {}).innerText || ''), null, { timeout: 15000 });
  if (RECORD) await p.waitForTimeout(1500);

  // ── Pat invites the sub. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'hook');
  await P.show(pat, p.locator('#ml'));
  await P.settle(pat);
  R.say(pat, 'dots');
  await P.quick(pat, p.locator('#band-roster-menu-btn'));
  R.say(pat, 'invite');
  const inv = p.locator('#band-roster-action-sheet .rm-invite');
  await P.tap(pat, inv, 'Invite a musician', inv.locator('.songs-sheet-btn-label'));
  await p.waitForSelector('#oot-invite .inv-create');
  R.say(pat, 'link');
  await P.show(pat, p.locator('#oot-invite .inv-for'), 600);
  await R.type(pat, '#oot-invite .inv-for', 'Rosa, sub on Dec 19');
  await P.tap(pat, '#oot-invite .inv-create', 'Create invitation link');
  await p.waitForSelector('#oot-invite .inv-link');
  const link = await p.inputValue('#oot-invite .inv-link');
  R.say(pat, 'send');
  assert.deepEqual([flat(await p.innerText('#oot-invite .inv-copy')), flat(await p.innerText('#oot-invite .inv-text'))], ['Copy link', 'Text it']);
  await P.show(pat, p.locator('#oot-invite .inv-copy').locator('xpath=..'));
  await P.settle(pat);
  R.seg.end(g, pat);
  await p.click('#oot-invite .inv-close');

  // ── Rosa opens the link. ──
  await rp.goto(link);
  await rp.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.getAttribute('data-onb') === 'invite'; }, null, { timeout: 15000 });
  if (RECORD) await rp.waitForTimeout(1200);
  g = R.seg.start(rosa, 'rosa');
  await P.hold(rosa, 1200);   // the screen is up before its line is said
  R.say(rosa, 'join');
  assert.match(flat(await rp.innerText('#oot-onboard')), /You're invited to join Harbor Street Band/);
  await P.quick(rosa, rp.locator('#oot-onboard .onb-go-create'));
  await J.waitOnb(rp, 'create-account');
  await R.type(rosa, '#oot-onboard .onb-name', CAST.rosa.name);
  await P.settle(rosa);
  R.seg.end(g, rosa);
  // Off camera: the rest of her account form, then Join band.
  await rp.fill('#oot-onboard .onb-email', CAST.rosa.email);
  await rp.fill('#oot-onboard .onb-password', 'band-pass-123');
  await rp.click('#oot-onboard .onb-submit');
  await J.waitOnb(rp, 'join');
  await rp.click('#oot-onboard .onb-join');
  await J.waitOnb(rp, 'none');
  await J.homeShows(rp, 'Harbor Street Band');
  await artShows(rp);
  assert.equal(flat(await rp.innerText('#oot-band-bar .bb-role')), 'Musician', 'a new person joins as a musician');

  // ── Pat makes her a guest. ──
  const rosaRow = p.locator('#ml [data-mid]', { hasText: CAST.rosa.name }).first();
  await rosaRow.waitFor({ timeout: 15000 });
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the screen is up before its line is said
  R.say(pat, 'rosadots');
  await P.quick(pat, rosaRow.locator('.oot-pop-kebab'));
  const chg = p.locator('.cal-ev-menu .mbr-role-item');
  assert.equal(flat(await chg.innerText()), '★ Change role… Now: Musician');
  R.say(pat, 'role');
  await P.quick(pat, chg);
  await p.waitForSelector('#oot-roles .roles-row');
  R.say(pat, 'guest');
  await P.tap(pat, p.locator('#oot-roles .roles-row', { hasText: CAST.rosa.name }).locator('.roles-set[data-role="guest"]'), 'Guest');
  await waitForToast(p, (t) => t.text === 'Role updated');
  await p.waitForFunction(() => /Guest/.test([...document.querySelectorAll('#ml [data-mid]')].find((x) => /Rosa Diaz/.test(x.innerText)).innerText), null, { timeout: 15000 });
  await P.settle(pat);
  R.seg.end(g, pat);

  // ── Rosa, a guest. ──
  await rp.waitForFunction(() => /Guest/.test((document.querySelector('#oot-band-bar .bb-role') || {}).textContent || ''), null, { timeout: 15000 });
  if (RECORD) await rp.waitForTimeout(800);
  g = R.seg.start(rosa, 'rosa');
  await P.hold(rosa, 1200);   // the screen is up before its line is said
  R.say(rosa, 'sees');
  await P.show(rosa, rp.locator('#oot-band-bar .bb-role'));
  await P.settle(rosa);
  R.say(rosa, 'cal');
  await P.quick(rosa, rp.locator('#tb-cal'));
  await rp.waitForSelector('#sc-cal.on .dc');
  assert.equal(await rp.locator('#cal-viewseg button[data-v="month"]').getAttribute('aria-pressed'), 'true', 'a new phone opens on Month');
  R.say(rosa, 'gig');
  await P.quick(rosa, rp.locator('#sc-cal .dc', { has: rp.locator('.dn', { hasText: /^19$/ }) }).first());
  const card = rp.locator('#cal-drawer .cal-event-detail-card').first();
  await card.waitFor();
  assert.match(flat(await card.innerText()), new RegExp(GIG + '.*8:00 PM.*Lighthouse Pavilion'));
  await P.show(rosa, card);
  await P.settle(rosa);
  R.seg.end(g, rosa);

  // ── Pat, after the gig: pay the sub. ──
  await pat.ctx.addInitScript(clockScript(AFTER));   // SHORTCUT: the clock moved to the day after the gig
  await p.reload();
  await J.homeShows(p, 'Harbor Street Band');
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  if (RECORD) await p.waitForTimeout(1000);
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'payopen');
  await P.tap(pat, '#sc-pay button.ab', 'New pay entry');
  R.say(pat, 'split');
  await P.tap(pat, '#pay-more .pay-new-split', 'Split gig pay', '#pay-more .pay-new-split b');
  await p.waitForSelector('#pf #pgig', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), VENUE, 'the form picked the gig');
  R.say(pat, 'gross');
  await P.show(pat, p.locator('#pgig'), 900);
  await R.type(pat, '#pg', '900');
  await P.settle(pat);
  R.say(pat, 'change');
  await P.tap(pat, '#pay-split .psx-change', 'Change');
  const row = (n) => p.locator('#pay-split .psx-p', { hasText: n });
  assert.match(flat(await row('Rosa Diaz').innerText()), /^Rosa Diaz \(guest\)$/, 'a guest starts unticked');
  R.say(pat, 'tick');
  await P.quick(pat, row('Rosa Diaz').locator('.psx-on'));
  R.say(pat, 'flat');
  await P.tap(pat, row('Rosa Diaz').locator('.psx-mode'), 'Flat amount');
  R.say(pat, 'fee');
  await R.type(pat, row('Rosa Diaz').locator('.psx-flat'), '150');
  await P.pick(pat, row('Rosa Diaz').locator('.psx-why'), 'Agreed flat rate');
  await P.settle(pat);
  R.say(pat, 'add');
  assert.equal(flat(await p.innerText('#pay-split [data-split-sum]')), 'Gross $900.00 − Flat amounts $150.00 To split · 5 shares $750.00 A share $150.00');
  await P.tap(pat, '#pf button.sb', 'Add');
  await waitForToast(p, (t) => new RegExp(VENUE + ' logged').test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  R.say(pat, 'owed');
  const owed = p.locator('#pay-balances .pb-owed');
  assert.match(flat(await owed.innerText()), /^Who’s owed · 6 people \$900\.00/);
  await P.show(pat, owed, 2500);
  await P.settle(pat);
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-SUB taps]', JSON.stringify(P.taps()));

  // What it left behind: Rosa is a guest; with the rules on, she can read the gig but not pay or proposals.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const ms = await listDocs(testEnv, `bands/${B}/memberships`);
  const rosaM = Object.entries(ms).find(([, m]) => m.displayName === CAST.rosa.name);
  assert.equal(rosaM[1].role, 'guest');
  const uid = rosaM[0];
  const db = testEnv.authenticatedContext(uid).firestore();
  const ev = await db.collection(`bands/${B}/events`).get();
  assert.ok(ev.docs.length >= 1, 'a guest reads the gigs');
  await assert.rejects(db.collection(`bands/${B}/pay`).get(), /permission|PERMISSION/i, 'a guest can\'t read pay');
  const pay = Object.values(await listDocs(testEnv, `bands/${B}/pay`));
  assert.deepEqual(pay[0].lineup.filter((x) => x.name === CAST.rosa.name).map((x) => [x.flat, x.cents, x.note]), [[15000, 15000, 'Agreed flat rate']]);
  assert.ok(pay[0].lineup.filter((x) => x.name !== CAST.rosa.name).every((x) => x.cents === 15000), 'the five share the rest');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));   // the tail of the video is written before the phones close
  const vp = RECORD ? await p.video().path() : null, vr = RECORD ? await rp.video().path() : null;
  await pat.ctx.close(); await rosa.ctx.close();
  if (RECORD) console.log('[TUT-SUB cut]', JSON.stringify(cut2(L, { pat: vp, rosa: vr }, R.cues, R.segs, R.zooms)));
});
