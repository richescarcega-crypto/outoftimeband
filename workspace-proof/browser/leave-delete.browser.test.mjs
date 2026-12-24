// LEAVE-DELETE-ERRORS (Dec 24, beta item "Leave a band, delete my account, catch app errors automatically").
// Every story starts from nothing (new accounts made on the sign-up screen, bands started and joined through the app)
// and ends on the bandmates' own phones.
//   LDE1 Eli leaves Copper Lantern Trio after a paid gig: Sam's and Lee's phones drop Eli without a reload; the payout
//        still adds up (Eli's part stays, under Eli's name, marked as having left); Eli's phone says "You left …".
//   LDE2 Lee, who runs the band, can't just leave: Privacy & data says so and offers Hand over or Delete band. Lee deletes
//        it (the band's name typed to confirm). Sam, with the app open, is taken out and told; Eli, whose app was
//        closed, is told on the next open; an invitation sent earlier now says it was canceled.
//   LDE3 Pat deletes Pat's account while running two bands: hands one to Jo (a musician, made owner in one step) and
//        deletes the other, from the same sheet; "Confirm it's you" refuses a wrong password, then deletes. Pat's
//        sign-in is gone; Jo's phone shows Jo running the band; Ana (who runs Pat's third band) no longer lists Pat.
//   LDE4 An app error on Jo's phone is reported on its own: the stored report has no name, email or account id; at
//        most 5 per page load; a signed-out phone sends nothing.
// Pictures (412 px, dark and light) go to OOT_LDE_SHOTS when it is set.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; invitation links are handed between phones by the test;
//   - "app closed" is the page sent to about:blank and opened again;
//   - LDE4 raises the app errors with page.evaluate (a customer can't cause one on purpose); the checks on what is
//     stored read the emulator with the rules off (listDocs, read-only);
//   - light mode for the pictures is set in localStorage (darkMode=0, as the app's own toggle leaves it).
// No seeded data and no injected sign-in.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuItem, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_LDE_SHOTS || '';
const PHONE = { viewport: { width: 412, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const months = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const OWNER_BOX = '#privacy-modal .oot-leave.ol-owner';
const LEAVE_BOX = '#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links)';
const DEL = '#privacy-modal .oot-delacct';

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

async function privacy(page, box = LEAVE_BOX) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Privacy & data')).click();
  await page.locator(box).first().waitFor({ state: 'visible' });
}
async function closePrivacy(page) { if (await page.locator('#privacy-modal.on').count()) await page.click('#privacy-modal .moh button'); }
async function snap(page, name, scrollTo) {
  if (!SHOTS) return;
  if (scrollTo) await page.locator(scrollTo).first().scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(SHOTS, name) });
}
/** Pictures in both themes: draw() opens the screen; called once dark (as the test runs), then light, then back. */
async function bothThemes(page, band, name, draw, scrollTo) {
  if (!SHOTS) return;
  await snap(page, name + '-dark.png', scrollTo);
  await page.evaluate(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} }); await page.reload(); await J.homeShows(page, band);
  await draw(); await snap(page, name + '-light.png', scrollTo);
  await page.evaluate(() => { try { localStorage.setItem('darkMode', '1'); } catch (e) {} }); await page.reload(); await J.homeShows(page, band);
  await draw();
}
async function payTotals(page) {
  await J.openTab(page, 'pay', '#sc-pay button.ab');
  await J.closePayLog(page);
  return { band: flat(await page.innerText('#bt')), mine: flat(await page.innerText('#mc2')) };
}

test('LDE1 Eli leaves after a paid gig: bandmates\' lists drop Eli at once; the payout still adds up, Eli\'s part kept', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const BAND = 'Copper Lantern Trio';
  const lee = await J.phone('LDE1-lee', [], null, PHONE), sam = await J.phone('LDE1-sam', [], null, PHONE), eli = await J.phone('LDE1-eli', [], null, PHONE);
  const p = lee.page, sp = sam.page, ep = eli.page;
  await J.startBand(lee, 'Lee Park', 'lee.lde1@example.test', BAND);
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam.lde1@example.test', BAND);
  await J.join(eli, await J.inviteLink(p), 'Eli Moss', 'eli.lde1@example.test', BAND);
  const gd = new Date(Date.now() - 3 * 864e5);
  await J.addGig(p, { months: months(gd), day: gd.getDate(), name: 'Friday at the Elks', venue: 'Elks Lodge', settime: '8:00 PM' });
  await J.closeOverlays(p);
  // Lee logs $600 for the gig, split evenly: $200 each.
  await J.openTab(p, 'pay', '#sc-pay button.ab'); await J.closePayLog(p);
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  await p.fill('#pg', '600');
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => /Elks Lodge logged/.test(t.text));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
  const before = await payTotals(p);
  assert.deepEqual(before, { band: '$600.00', mine: '$200.00' });
  await J.openPayLog(p);
  await p.locator('#oot-pay-log #pl .pay-log-row', { hasText: 'Elks Lodge' }).click();
  await p.waitForSelector('#oot-pay-split .ps-row');
  const splitBefore = (await p.locator('#oot-pay-split .ps-row').allInnerTexts()).map(flat);
  console.log('[LDE1 split before]', JSON.stringify(splitBefore));
  await J.closePayLog(p);
  const owedBefore = flat(await p.innerText('#pay-balances .pb-owed'));
  // Sam watches Mates; Lee watches Mates too.
  await J.openTab(sp, 'band', '#band-roster-menu-btn');
  await sp.waitForFunction(() => /Eli Moss/.test(document.getElementById('ml').innerText));

  // Eli: Privacy & data → This band → Leave band. "Stay" first (nothing happens), then Leave band.
  await privacy(ep);
  assert.equal(await ep.locator('#privacy-modal .ol-owner').count(), 0, 'a musician sees Leave, not the owner\'s choices');
  assert.equal(flat(await ep.innerText(LEAVE_BOX + ' .ol-txt b')), 'Leave ' + BAND);
  await ep.click(LEAVE_BOX + ' .ol-btn');
  await ep.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.equal(flat(await ep.innerText('#app-confirm-title')), 'Leave ' + BAND + '?');
  await ep.click('#app-confirm-cancel');
  await ep.click(LEAVE_BOX + ' .ol-btn');
  await ep.waitForSelector('#app-confirm-ok', { state: 'visible' });
  await ep.click('#app-confirm-ok');
  await J.waitOnb(ep, 'create-band', 20000);
  await waitForToast(ep, (t) => t.text === 'You left ' + BAND + '.', 15000);

  // Sam's phone, still open: Eli is gone from Mates without a reload, and Sam's own pay is unchanged.
  await sp.waitForFunction(() => !/Eli Moss/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  assert.equal((await payTotals(sp)).mine, '$200.00');
  // Lee's phone: Mates drops Eli; the band's money still adds up; Eli's $200 is still owed to Eli, by name.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForFunction(() => !/Eli Moss/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  const after = await payTotals(p);
  assert.deepEqual(after, before, 'the band total and Lee\'s pay are unchanged');
  const owedAfter = flat(await p.innerText('#pay-balances .pb-owed'));
  console.log('[LDE1 owed]', owedBefore, '→', owedAfter);
  assert.equal(owedAfter, owedBefore, 'Who\'s owed still counts Eli\'s part');
  await J.openPayLog(p);
  await p.locator('#oot-pay-log #pl .pay-log-row', { hasText: 'Elks Lodge' }).click();
  await p.waitForSelector('#oot-pay-split .ps-row');
  const splitAfter = (await p.locator('#oot-pay-split .ps-row').allInnerTexts()).map(flat);
  console.log('[LDE1 split after]', JSON.stringify(splitAfter));
  assert.equal(splitAfter.length, splitBefore.length, 'nobody dropped off the payout');
  const eliRow = splitAfter.find((t) => /Eli Moss/.test(t));
  assert.ok(eliRow, 'Eli is still named on the payout');
  assert.match(eliRow, /\$200\.00/);
  // The payout row is exactly as before Eli left (same share, still owed); it doesn't say Eli left (PAY-LEAVER-MARK).
  assert.deepEqual(splitAfter, splitBefore, 'the payout reads the same');
  await J.closePayLog(p);
  // The database: the payout itself is untouched (read-only probe).
  const payDocs = Object.values(await listDocs(testEnv, 'bands/' + (await p.evaluate(() => window.OOT_DATA_CONFIG.setlists.bandId)) + '/pay'));
  assert.equal(payDocs.length, 1);
  for (const s of [lee, sam, eli]) await s.ctx.close();
});

test('LDE2 the person who runs the band can\'t just leave; Lee deletes it; Sam (app open) and Eli (app closed) are told; old links are canceled', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const BAND = 'Copper Lantern Trio';
  const lee = await J.phone('LDE2-lee', [], null, PHONE), sam = await J.phone('LDE2-sam', [], null, PHONE), eli = await J.phone('LDE2-eli', [], null, PHONE);
  const p = lee.page, sp = sam.page, ep = eli.page;
  await J.startBand(lee, 'Lee Park', 'lee.lde2@example.test', BAND);
  await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam.lde2@example.test', BAND);
  await J.join(eli, await J.inviteLink(p), 'Eli Moss', 'eli.lde2@example.test', BAND);
  const unused = await J.inviteLink(p);   // sent to someone who hasn't opened it yet
  const bandId = await p.evaluate(() => window.OOT_DATA_CONFIG.setlists.bandId);
  // Eli closes the app.
  await ep.goto('about:blank');

  // Lee: Privacy & data says why there's no Leave button, and offers both ways out.
  await privacy(p, OWNER_BOX);
  assert.equal(flat(await p.innerText(OWNER_BOX + ' .ol-note')), 'You run ' + BAND + ', so you can’t just leave it. Hand it to a bandmate, or delete the band.');
  assert.deepEqual((await p.locator(OWNER_BOX + ' .ol-txt b').allInnerTexts()).map(flat), ['Hand over ' + BAND, 'Delete ' + BAND]);
  assert.deepEqual((await p.locator(OWNER_BOX + ' button').allInnerTexts()).map(flat), ['Hand over', 'Delete band']);
  await bothThemes(p, BAND, 'owner-choices', () => privacy(p, OWNER_BOX), OWNER_BOX);
  // Delete band: the sheet; the button waits for the band's name; Keep the band changes nothing.
  await p.click(OWNER_BOX + ' .ol-close-band');
  await p.waitForSelector('#oot-close-band .cb-name', { state: 'visible' });
  assert.equal(flat(await p.innerText('#oot-close-band .onb-brand')), 'Delete ' + BAND + '?');
  assert.match(flat(await p.innerText('#oot-close-band')), /Everyone in Copper Lantern Trio loses it at once/);
  assert.equal(await p.isDisabled('#oot-close-band .cb-go'), true);
  await p.fill('#oot-close-band .cb-name', 'Copper Lantern');
  assert.equal(await p.isDisabled('#oot-close-band .cb-go'), true, 'not the whole name');
  if (SHOTS) {
    await p.fill('#oot-close-band .cb-name', 'copper lantern trio');
    await bothThemes(p, BAND, 'delete-band-sheet', async () => { await privacy(p, OWNER_BOX); await p.click(OWNER_BOX + ' .ol-close-band'); await p.fill('#oot-close-band .cb-name', 'copper lantern trio'); });
  }
  await p.click('#oot-close-band .cb-keep');
  await p.waitForSelector('#oot-close-band', { state: 'detached' });
  assert.equal((await listDocs(testEnv, 'bands'))[bandId].closedAt, undefined, 'kept: nothing changed');
  // Sam has the app open on Home.
  await J.openTab(sp, 'home', '#home-menu-btn');
  // Now for real (any case is fine).
  if (!(await p.locator('#privacy-modal.on').count())) await privacy(p, OWNER_BOX);
  await p.click(OWNER_BOX + ' .ol-close-band');
  await p.fill('#oot-close-band .cb-name', 'copper lantern trio');
  assert.equal(await p.isDisabled('#oot-close-band .cb-go'), false);
  await p.click('#oot-close-band .cb-go');
  await J.waitOnb(p, 'create-band', 20000);
  await waitForToast(p, (t) => t.text === 'You deleted ' + BAND + '. Your bandmates no longer see it.', 15000);

  // Sam's open phone starts again without the band and says what happened.
  await J.waitOnb(sp, 'create-band', 20000);
  await waitForToast(sp, (t) => t.text === BAND + ' was deleted by the person who ran it. Your account and other bands are as they were.', 15000);
  // The note is on top of the Create my band screen, not under it (read-only probe of both layers' order).
  const toastShot = async (page, name) => {
    await page.locator('#app-toast', { hasText: 'was deleted' }).waitFor({ state: 'visible', timeout: 5000 });
    await page.waitForTimeout(400);
    assert.ok(await page.evaluate(() => { const t = document.getElementById('app-toast'), r = t.getBoundingClientRect(); const z = (e) => Number(getComputedStyle(e).zIndex) || 0; return r.height > 0 && z(t) > z(document.getElementById('oot-onboard')); }), 'the note is seen above the screen');
    if (SHOTS) { await page.waitForTimeout(1600); await page.screenshot({ path: path.join(SHOTS, name) }); }   // after the opening splash
  };
  await toastShot(sp, 'bandmate-told-dark.png');
  // Eli opens the app again: told once, then not again. (Eli's phone is in light mode for the picture.)
  if (SHOTS) await ep.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
  await ep.goto(server.origin + '/?accounts=1');
  await J.waitOnb(ep, 'create-band', 20000);
  await waitForToast(ep, (t) => /^Copper Lantern Trio was deleted by the person who ran it\./.test(t.text), 15000);
  await toastShot(ep, 'bandmate-told-light.png');
  await ep.reload();
  await J.waitOnb(ep, 'create-band', 20000);
  await ep.waitForTimeout(2500);
  assert.ok(!/was deleted/.test(await ep.innerText('#app-toast').catch(() => '')), 'told only once');
  // The unused invitation now says it was canceled.
  const newbie = await J.phone('LDE2-new', [], null, PHONE);
  await newbie.page.goto(unused);
  await newbie.page.waitForFunction(() => /invitation was canceled/.test(document.getElementById('oot-onboard').innerText), null, { timeout: 15000 });
  // The database: everyone is out, the band is marked deleted (read-only probe).
  const ms = Object.values(await listDocs(testEnv, `bands/${bandId}/memberships`));
  assert.deepEqual(ms.map((m) => m.status), ['removed', 'removed', 'removed']);
  assert.ok((await listDocs(testEnv, 'bands'))[bandId].closedAt);
  for (const s of [lee, sam, eli, newbie]) await s.ctx.close();
});

test('LDE3 Pat deletes Pat\'s account while running two bands: hands one to Jo, deletes the other, confirms it\'s Pat; bandmates see the result', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const A = 'Harbor Street Band', C = 'Pat Solo Project', N = 'Northside Swing Collective';
  const pat = await J.phone('LDE3-pat', [], null, PHONE), jo = await J.phone('LDE3-jo', [], null, PHONE), ana = await J.phone('LDE3-ana', [], null, PHONE);
  const p = pat.page, jp = jo.page, ap = ana.page;
  await J.startBand(pat, 'Pat Lane', 'pat.lde3@example.test', A);
  await J.join(jo, await J.inviteLink(p), 'Jo Marsh', 'jo.lde3@example.test', A);
  await J.startBand(ana, 'Ana Ruiz', 'ana.lde3@example.test', N);
  await J.join(pat, await J.inviteLink(ap), 'Pat Lane', 'pat.lde3@example.test', N);
  // Pat starts a third band alone.
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('button:visible', { hasText: 'Create another band' }).click();
  await J.waitOnb(p, 'create-band');
  await p.fill('#oot-onboard .onb-band-name', C);
  await p.click('#oot-onboard .onb-create-band');
  await J.homeShows(p, C);
  await J.openTab(ap, 'band', '#band-roster-menu-btn');
  await ap.waitForFunction(() => /Pat Lane/.test(document.getElementById('ml').innerText));

  // Privacy & data → Delete account: first, the bands Pat runs.
  await privacy(p, DEL);
  await p.click(DEL + ' .ol-btn');
  await p.waitForSelector('#oot-del-owned .do-band');
  assert.equal(flat(await p.innerText('#oot-del-owned .onb-brand')), 'First, the bands you run');
  assert.deepEqual((await p.locator('#oot-del-owned .do-name').allInnerTexts()).map(flat).sort(), [A, C].sort());
  await bothThemes(p, C, 'delete-account-owned', async () => { await privacy(p, DEL); await p.click(DEL + ' .ol-btn'); await p.waitForSelector('#oot-del-owned .do-band'); });
  // Harbor Street Band → Hand it to a bandmate → Jo (a musician): named confirm, Keep it first.
  const rowA = p.locator('#oot-del-owned .do-band', { hasText: A });
  await rowA.locator('.do-hand').click();
  await p.waitForSelector('#oot-del-hand .dh-row');
  assert.match(flat(await p.innerText('#oot-del-hand .dh-row')), /^Jo Marsh · Musician Hand to Jo$/);
  await p.click('#oot-del-hand .dh-pick');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.equal(flat(await p.innerText('#app-confirm-title')), 'Hand ' + A + ' to Jo Marsh?');
  await p.click('#app-confirm-cancel');
  await p.click('#oot-del-hand .dh-pick');
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => t.text === 'Jo Marsh now runs ' + A + '.', 15000);
  await p.waitForFunction((a) => ![...document.querySelectorAll('#oot-del-owned .do-name')].some((x) => x.textContent === a), A, { timeout: 15000 });
  // Pat Solo Project → Delete: the band's name typed.
  await p.locator('#oot-del-owned .do-band', { hasText: C }).locator('.do-delete').click();
  await p.fill('#oot-close-band .cb-name', C);
  await p.click('#oot-close-band .cb-go');
  // No bands left to settle: on to "Delete your account?", then Confirm it's you.
  await p.waitForSelector('#app-confirm-ok', { state: 'visible', timeout: 20000 });
  assert.equal(flat(await p.innerText('#app-confirm-title')), 'Delete your account?');
  assert.match(flat(await p.innerText('#app-confirm-message')), new RegExp('You leave (' + A + ', ' + N + '|' + N + ', ' + A + ')\\.'));
  await p.click('#app-confirm-ok');
  await p.waitForSelector('#oot-del-reauth .ra-pw', { state: 'visible' });
  assert.equal(flat(await p.innerText('#oot-del-reauth .onb-brand')), 'Confirm it’s you');
  if (SHOTS) {
    await snap(p, 'confirm-its-you-dark.png');
    await p.evaluate(() => document.body.classList.add('light')); await snap(p, 'confirm-its-you-light.png'); await p.evaluate(() => document.body.classList.remove('light'));
  }
  await p.fill('#oot-del-reauth .ra-pw', 'not-my-password');
  await p.click('#oot-del-reauth .ra-go');
  await p.waitForFunction(() => /That password isn’t right\. Nothing is deleted\./.test(document.querySelector('#oot-del-reauth .ra-err').textContent), null, { timeout: 15000 });
  assert.equal(Object.values(await listDocs(testEnv, `bands/${await jp.evaluate(() => window.OOT_DATA_CONFIG.setlists.bandId)}/memberships`)).filter((m) => m.displayName === 'Pat Lane')[0].status, 'active', 'nothing removed yet');
  await p.fill('#oot-del-reauth .ra-pw', PW);
  await p.click('#oot-del-reauth .ra-go');
  await J.waitOnb(p, 'welcome', 30000);
  await waitForToast(p, (t) => /^Your account is deleted\./.test(t.text), 15000);
  // The sign-in is gone.
  await p.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(p, 'sign-in');
  await p.fill('#oot-onboard .onb-email', 'pat.lde3@example.test');
  await p.fill('#oot-onboard .onb-password', PW);
  await p.click('#oot-onboard .onb-submit');
  await p.waitForFunction(() => /don.t match/.test((document.querySelector('#oot-onboard .onb-error') || {}).textContent || ''), null, { timeout: 15000 });

  // Jo's phone: Jo runs Harbor Street Band now (Roles offers the handover to Jo); Pat is gone from Mates.
  await J.openTab(jp, 'band', '#band-roster-menu-btn');
  await jp.waitForFunction(() => (window.members || []).some((m) => m.name === 'Jo Marsh' && m.role === 'owner'), null, { timeout: 20000 });
  await jp.waitForFunction(() => !/Pat Lane/.test(document.getElementById('ml').innerText), null, { timeout: 20000 });
  await jp.click('#band-roster-menu-btn');
  await jp.locator('#band-roster-action-sheet button', { hasText: 'Roles' }).first().click();
  await jp.locator('#oot-roles .roles-handover').waitFor({ state: 'visible' });
  // Ana's phone: Pat is gone from Northside's Mates.
  await ap.waitForFunction(() => !/Pat Lane/.test(document.getElementById('ml').innerText), null, { timeout: 20000 });
  // The database (read-only probe): Pat's records outside the bands are gone; the solo band is marked deleted.
  const users = await listDocs(testEnv, 'users');
  assert.equal(Object.keys(users).length, 2, 'only Jo\'s and Ana\'s account records remain');
  const closed = Object.values(await listDocs(testEnv, 'bands')).filter((b) => b.closedAt).map((b) => b.name);
  assert.deepEqual(closed, [C]);
  for (const s of [pat, jo, ana]) await s.ctx.close();
});

test('LDE4 app errors are reported on their own, scrubbed: no name, email or account; 5 a page load; none when signed out', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const BAND = 'Copper Lantern Trio';
  const jo = await J.phone('LDE4-jo', [], null, PHONE), jp = jo.page;
  await J.startBand(jo, 'Jo Marsh', 'jo.lde4@example.test', BAND);
  // SHORTCUT: an app error raised from the page (a customer can't break the app on purpose).
  await jp.evaluate(() => setTimeout(() => { throw new TypeError('Cannot save Jo Marsh (jo.lde4@example.test) for Copper Lantern Trio, call 555-014-2123'); }, 0));
  let reports = {};
  for (let i = 0; i < 40 && Object.keys(reports).length < 1; i++) { await jp.waitForTimeout(250); reports = await listDocs(testEnv, 'errorReports'); }
  const list = Object.values(reports);
  assert.equal(list.length, 1, 'one report arrived');
  const r = list[0];
  console.log('[LDE4 report]', JSON.stringify(r));
  const uid = await jp.evaluate(() => firebase.auth().currentUser.uid);
  const all = JSON.stringify(r);
  for (const bad of ['Jo', 'Marsh', 'jo.lde4', 'example.test', 'Copper', 'Lantern', '555', uid]) assert.ok(!all.includes(bad), bad + ' in ' + all);
  assert.match(r.m, /^(Uncaught )?TypeError: Cannot save \[name\] \(\[email\]\) for \[name\], call \[number\]$/);
  assert.match(r.br, /^Chrome \d+ · (Android|Linux)$/);
  assert.equal(r.s, 'Home');
  assert.ok(r.at && r.n === 1);
  // Six different errors on one page load: five reports (one sent above), the sixth stays on the phone only.
  await jp.evaluate(() => { for (let i = 1; i <= 6; i++) setTimeout(() => { throw new Error('Failure number ' + 'abcdef'[i - 1]); }, i * 30); });
  for (let i = 0; i < 40 && Object.keys(reports).length < 5; i++) { await jp.waitForTimeout(250); reports = await listDocs(testEnv, 'errorReports'); }
  await jp.waitForTimeout(3000);
  reports = await listDocs(testEnv, 'errorReports');
  assert.equal(Object.keys(reports).length, 5, 'five per page load');
  // Send feedback still offers the lines this phone kept (CRASH-CAPTURE), including the one not sent.
  assert.equal((await jp.evaluate(() => window.OOT_ERROR_LOG.list().length)), 7);
  // Signed out: an error is kept on the phone only.
  await J.openTab(jp, 'home', '#home-menu-btn');
  await jp.click('#home-menu-btn');
  await (await homeMenuItem(jp, 'Sign out')).click();
  await jp.click('#app-confirm-ok');
  await jp.waitForSelector('#oot-onboard[data-onb="welcome"], #oot-onboard[data-onb="signin"]', { state: 'visible', timeout: 20000 });
  await jp.evaluate(() => setTimeout(() => { throw new Error('Signed-out failure'); }, 0));
  await jp.waitForTimeout(3500);
  assert.equal(Object.keys(await listDocs(testEnv, 'errorReports')).length, 5, 'nothing sent while signed out');
  // The daily count in the rules (read-only probe).
  assert.equal((await listDocs(testEnv, 'errorGate'))[uid].c, 5);
  await jo.ctx.close();
});
