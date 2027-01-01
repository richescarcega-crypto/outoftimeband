// Browser stories DV1 to DV4: Use GigLine on another device (DEVICES-TOLD, the bandleader, Dec 31; js/oot-devices.js). Each
// trip follows only what the screen says, with nothing seeded in the band.
//   DV1 phone → tablet, email: Pat starts a band with a long name on a phone (the create-account screen says one login works on
//       both); Home ⋮ → Use GigLine on another device; the code on her screen, dark and light, is read from a screenshot; the
//       tablet opens it on Sign in; the same band; a chat message goes each way. Then the address she already uses, typed
//       into Create your account, leads to Sign in.
//   DV2 tablet → phone, Google: Jo starts on a tablet; the words say phone; the code reads upright and sideways; an iPhone
//       opens it on the Home Screen steps, signs in once from the icon; two bands, so step 4 names the band to tap. The wrong
//       Google address is told so before it becomes a second account. Android phone too: straight to Sign in.
//   DV3 a sub, with no signal: the same menu item, the code still drawn and readable, Copy; her tablet opens the band.
//   DV5 a device where someone is signed in already: the same person goes straight in; anyone else is told who is signed in
//       and can switch or stay; a double tap on Switch, or Enter held or pressed twice, erases nothing, and Erase and switch erases what wasn't sent. An address with no band gets the "address you use there" line. Back from "Sign in here
//       instead" returns to the Home Screen steps; the icon's Sign in says what to do with an invitation.
//   DV4 every size, both themes: the code is big enough, nothing is cut or scrolls sideways, buttons 44 px, Back closes it.
//       Every way an invitation is sent carries the line, and the invitation link itself is unchanged.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - no camera: a screenshot of the screen is read by jsQR (a test-only decoder); the tablet then opens exactly that address,
//     plus ?accounts=1 (and google=1), which stand in for the published build's settings;
//   - a phone and a tablet are separate browser contexts on one machine; the iPhone is Chromium with an iPhone's user agent;
//   - the iPhone's Home Screen app is a third, empty context with navigator.standalone set, opened on the app's start address:
//     it copies Apple's separate storage, it doesn't prove it. Only a real iPhone or iPad can;
//   - Google's account window is the stand-in from googlesignin.browser.test.mjs; accounts are in the Auth emulator;
//   - navigator.share is a stand-in that records what it is given; the clipboard is read back by the test;
//   - DV5 blocks only the database's port for the waiting message (a real lost signal would stop the test's page loading too),
//     and one of its double taps is made from the page, so it lands on Erase the moment it opens;
//   - DV4 resizes the window; pictures set body.light. OOT_DV_SHOTS=<dir> saves pictures.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, openHomeMenu, openInvite, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const jsQR = require('jsqr');
let testEnv, server, browser, reader;
const J = journeys(() => server);
const PHONE = { viewport: { width: 412, height: 892 }, screen: { width: 412, height: 892 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, appFonts: true };
const TABLET = { viewport: { width: 820, height: 1180 }, screen: { width: 820, height: 1180 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true, appFonts: true };
const IPHONE = Object.assign({}, PHONE, { viewport: { width: 393, height: 852 }, screen: { width: 393, height: 852 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
const IPAD = Object.assign({}, TABLET, { userAgent: 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1' });
const SHOTS = process.env.OOT_DV_SHOTS || '';
const BAND = 'The Saturday Night Harbor Street Rhythm and Blues Revue';
const LINE = 'Use GigLine on your phone and tablet with one login.';
const ICON = () => { Object.defineProperty(navigator, 'standalone', { get: () => true }); };   // SHORTCUT: opened from the Home Screen icon
const SHARE = () => { window.__shared = []; navigator.share = (d) => { window.__shared.push(d); return Promise.resolve(); }; };   // SHORTCUT

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  reader = await browser.newPage();
  configureHarness({ browser, origin: server.origin, accountsBuild: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const fresh = async () => { await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); };
const flat = (t) => t.replace(/\s+/g, ' ').trim();
const say = async (p, s) => flat(await p.locator(s).innerText());
const steps = async (p) => (await p.locator('#oot-devices .dv-steps li').allInnerTexts()).map(flat);
const theme = (p, l) => p.evaluate((x) => document.body.classList.toggle('light', x), l);
/** Reads the code from a picture of the screen around it, as the other device's camera would. */
async function scan(page) {
  const b = await page.locator('#oot-devices .dv-code').boundingBox(), v = page.viewportSize(), m = 24, x = Math.max(0, b.x - m), y = Math.max(0, b.y - m);
  const png = (await page.screenshot({ clip: { x, y, width: Math.min(v.width, b.x + b.width + m) - x, height: Math.min(v.height, b.y + b.height + m) - y } })).toString('base64');
  const px = await reader.evaluate(async (b) => {
    const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode();
    const k = Math.min(1, 900 / Math.max(i.width, i.height));   // a softer picture than the screen, and quick to read
    const c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const x = c.getContext('2d'); x.drawImage(i, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data; let t = ''; for (let n = 0; n < d.length; n += 32768) t += String.fromCharCode.apply(null, d.subarray(n, n + 32768));
    return { w: c.width, h: c.height, d: btoa(t) };
  }, png);
  const r = jsQR(new Uint8ClampedArray(Buffer.from(px.d, 'base64')), px.w, px.h);
  if (r) return r.data;
  // Not read: say what was over the code, and print a small picture of it (the online machine keeps only its log).
  const over = await page.evaluate(() => { const b = document.querySelector('#oot-devices .dv-code').getBoundingClientRect(), s = document.getElementById('oot-splash');
    const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return (s ? 'the opening logo is still up, ' : '') + 'at the middle: ' + (e ? e.tagName + ' ' + (e.id || e.getAttribute('class') || '') : 'nothing'); });
  const small = await reader.evaluate(async (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; await i.decode(); const c = document.createElement('canvas'), k = 300 / i.width; c.width = 300; c.height = i.height * k; c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .6); }, png);
  if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); fs.writeFileSync(path.join(SHOTS, 'unread-' + Date.now() + '.png'), Buffer.from(png, 'base64')); }
  console.log('UNREAD CODE (' + over + ') ' + small);
  throw new Error('the code could not be read: ' + over);
}
async function both(page, name) {
  const out = [];
  for (const l of [false, true]) {
    await theme(page, l); await page.waitForTimeout(250);
    out.push(await scan(page));
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '-' + (l ? 'light' : 'dark') + '.png') }); }
  }
  await theme(page, false);
  return out;
}
async function pic(page, name) {
  if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true });
  await page.locator('#oot-splash').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  for (const l of [false, true]) { await theme(page, l); await page.waitForTimeout(350); await page.screenshot({ path: path.join(SHOTS, name + '-' + (l ? 'light' : 'dark') + '.png') }); }
  await theme(page, false);
}
/** Home ⋮ → Use GigLine on another device. */
async function openDevices(page, shot) {
  await page.locator('#oot-splash').waitFor({ state: 'hidden', timeout: 15000 });   // nobody can see the menu, or the code, until the opening logo has gone
  await J.openTab(page, 'home', '#home-menu-btn');
  await openHomeMenu(page);
  const item = page.locator('#home-menu-popup .hm-devices'); await item.scrollIntoViewIfNeeded();
  assert.equal(await page.locator('#home-menu-popup button', { hasText: 'another device' }).count(), 1, 'one way in');
  if (shot) await pic(page, shot);
  await item.click();
  await page.waitForSelector('#oot-devices .dv-code svg');
}
/** The scanned address, with the published build's settings (SHORTCUT). */
const opened = (link, google) => link + '&accounts=1' + (google ? '&google=1' : '');
async function google(page, { email, name }) {
  const [pop] = await Promise.all([page.waitForEvent('popup'), page.click('#oot-onboard .onb-google')]);
  await pop.waitForLoadState('domcontentloaded');
  await pop.fill('#email-input', email); await pop.fill('#display-name-input', name); await pop.click('#sign-in');
  await pop.waitForEvent('close', { timeout: 15000 }).catch(() => {});
}
async function send(page, words) {
  await J.openBandChat(page);
  await page.fill('#cin', words); await page.click('#send-btn');
  await page.locator('#chat-thread-screen', { hasText: words }).waitFor({ timeout: 15000 });
}
const reads = async (page, words) => { await J.openBandChat(page); await page.locator('#chat-thread-screen', { hasText: words }).waitFor({ timeout: 20000 }); };
/** What a code may hold: the address, the mark and five characters that don't show whose code it is. */
const plain = (link) => { assert.match(link, new RegExp('^' + server.origin.replace(/[.]/g, '\\.') + '/\\?signin=[0-9a-v]{5}$')); return link; };
const app = () => server.origin + '/?signin';   // as in an older link, with no characters

test('DV1 from a phone to a tablet, by email: scan, tap, sign in, the same band; an address already in use leads to Sign in', { timeout: 300000 }, async () => {
  await fresh();
  const pat = await J.phone('DV1-phone', [], SHARE, PHONE), p = pat.page;
  await p.goto(server.origin + '/?accounts=1'); await J.waitOnb(p, 'welcome');
  assert.equal(await p.locator('#oot-onboard .dv-line').count(), 0, 'the first screen stays as it was');
  await p.click('#oot-onboard .onb-go-create'); await J.waitOnb(p, 'create-account');
  assert.equal(await say(p, '#oot-onboard .dv-line'), LINE);
  await pic(p, 'signup-phone');
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await openDevices(p, 'menu-phone');
  assert.deepEqual(await steps(p), ['1 Point your tablet’s camera at this code.',
    '2 Tap the link that comes up. On an iPad, it first shows you how to put GigLine on the Home Screen. Then you sign in there, once.',
    '3 Sign in the same way. Enter pat@example.test and your password, then tap Sign in. Forgot it? Email me a reset link']);
  assert.doesNotMatch(await say(p, '#oot-devices'), /computer|laptop|desktop/i);
  const got = await both(p, 'devices-phone');
  assert.equal(plain(got[0]), got[1], 'the code reads in dark and light, and holds only the address and the mark');
  assert.equal(await p.inputValue('#oot-devices .dv-link'), got[0]);
  await p.click('#oot-devices .dv-copy'); await p.locator('#oot-devices .dv-copy', { hasText: 'Copied' }).waitFor();
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), got[0]);
  await p.click('#oot-devices .dv-share');
  assert.deepEqual(await p.evaluate(() => window.__shared), [{ title: 'GigLine', url: got[0] }]);
  await p.click('#oot-devices .dv-forgot'); await p.locator('#oot-devices .dv-sent').waitFor();
  assert.match(await say(p, '#oot-devices .dv-sent'), /^We emailed you a link to choose a new password\./);

  // The tablet: a first visit, on Sign in.
  const tab = await J.phone('DV1-tablet', [], null, TABLET), t = tab.page;
  await t.goto(opened(got[0])); await J.waitOnb(t, 'sign-in');
  assert.match(await say(t, '#oot-onboard .onb-sameway'), /Sign in the same way here\.$/);
  await pic(t, 'signin-tablet');
  await t.fill('#oot-onboard .onb-email', 'pat@example.test'); await t.fill('#oot-onboard .onb-password', PW); await t.click('#oot-onboard .onb-submit');
  await J.waitOnb(t, 'none'); await J.homeShows(t, BAND);
  assert.equal(new URL(t.url()).searchParams.has('signin'), false, 'the mark is gone once signed in');
  await pic(t, 'home-tablet');
  await p.click('#oot-devices .dv-close'); await J.closeOverlays(p);
  await send(p, 'Load-in is at 6 tonight'); await reads(t, 'Load-in is at 6 tonight');
  await send(t, 'Got it, from my tablet'); await reads(p, 'Got it, from my tablet');

  // A third device where she starts to create an account with the same address.
  const again = await J.phone('DV1-again', [], null, PHONE), a = again.page;
  await a.goto(opened(got[0])); await J.waitOnb(a, 'sign-in');
  await a.click('#oot-onboard .onb-switch'); await J.waitOnb(a, 'create-account');
  await J.createAccount(a, 'Pat Rivera', 'pat@example.test'); await J.waitOnb(a, 'sign-in');
  assert.equal(await a.inputValue('#oot-onboard .onb-email'), 'pat@example.test');
  assert.match(await say(a, '#oot-onboard .onb-error'), /^You already have an account with this email\. Sign in with your password/);
  await pic(a, 'have-account-phone');
  await a.fill('#oot-onboard .onb-password', PW); await a.click('#oot-onboard .onb-submit');
  await J.waitOnb(a, 'none'); await J.homeShows(a, BAND);
  for (const s of [pat, tab, again]) await s.ctx.close();
});

test('DV2 from a tablet to a phone, with Google: the Home Screen first on an iPhone, one sign-in, the band named', { timeout: 300000 }, async () => {
  await fresh();
  const jo = await J.phone('DV2-tablet', [], SHARE, TABLET), t = jo.page, JO = { email: 'jo.park@example.test', name: 'Jo Park' };
  await t.goto(server.origin + '/?accounts=1&google=1'); await J.waitOnb(t, 'welcome');
  await t.click('#oot-onboard .onb-go-create'); await J.waitOnb(t, 'create-account'); await pic(t, 'signup-tablet');
  await t.check('#oot-onboard .onb-terms'); await google(t, JO); await J.waitOnb(t, 'create-band');
  await t.fill('#oot-onboard .onb-band-name', 'Pier Three'); await t.click('#oot-onboard .onb-create-band'); await J.waitOnb(t, 'none'); await J.homeShows(t, 'Pier Three');
  await J.openTab(t, 'home', '#home-menu-btn'); await openHomeMenu(t); await t.click('#home-menu-popup .hm-new-band'); await J.waitOnb(t, 'create-band');
  await t.fill('#oot-onboard .onb-band-name', BAND); await t.click('#oot-onboard .onb-create-band'); await J.waitOnb(t, 'none'); await J.homeShows(t, BAND);
  await openDevices(t, 'menu-tablet');
  assert.deepEqual(await steps(t), ['1 Point your phone’s camera at this code.',
    '2 Tap the link that comes up. On an iPhone, it first shows you how to put GigLine on the Home Screen. Then you sign in there, once.',
    '3 Sign in the same way. Tap Continue with Google and choose jo.park@example.test.', '4 Tap ' + BAND + '. You’re in 2 bands, so it asks which one to open.']);
  const jc = plain(await t.inputValue('#oot-devices .dv-link'));
  assert.deepEqual(await both(t, 'devices-tablet'), [jc, jc]);
  await t.setViewportSize({ width: 1180, height: 820 }); await t.waitForTimeout(400);
  assert.deepEqual(await both(t, 'devices-tablet-side'), [jc, jc], 'sideways too');
  await t.setViewportSize(TABLET.viewport); await t.click('#oot-devices .dv-close'); await J.closeOverlays(t);

  // The iPhone's browser: the Home Screen comes first; the icon then opens on Sign in.
  const tabbed = await J.phone('DV2-iphone', [], null, IPHONE), s = tabbed.page;
  await s.goto(opened(app(), true)); await J.waitOnb(s, 'home-screen-first');
  assert.match(await say(s, '#oot-onboard'), /Put GigLine on your iPhone first.*Tap Share .*tap Add to Home Screen\..*Then open GigLine from your Home Screen\..*Sign in there, the same way as on your other device\./);
  await pic(s, 'homescreen-iphone');
  const icon = await J.phone('DV2-icon', [], ICON, IPHONE), i = icon.page;
  await i.goto(server.origin + '/?accounts=1&google=1'); await J.waitOnb(i, 'sign-in');
  await google(i, JO);
  await J.waitOnb(i, 'choose-band'); await pic(i, 'choose-iphone');
  await i.locator('#oot-onboard .onb-band', { hasText: BAND }).click(); await J.waitOnb(i, 'none'); await J.homeShows(i, BAND); await pic(i, 'home-iphone');
  await send(i, 'Setlist is up'); await reads(t, 'Setlist is up');

  // In the browser instead; and an Android phone goes straight to Sign in, where the wrong address is caught.
  await s.click('#oot-onboard .dv-here'); await J.waitOnb(s, 'sign-in');
  const droid = await J.phone('DV2-android', [], null, PHONE), d = droid.page;
  await d.goto(opened(app(), true)); await J.waitOnb(d, 'sign-in'); await pic(d, 'signin-phone');
  await google(d, { email: 'other.jo@example.test', name: 'Jo Park' }); await J.waitOnb(d, 'terms-new');
  assert.match(await say(d, '#oot-onboard .onb-newaddr'), /^other\.jo@example\.test is new here\. If you already use GigLine on another device, sign out below/);
  await pic(d, 'wrong-google-phone');
  for (const x of [jo, tabbed, icon, droid]) await x.ctx.close();
});

test('DV3 a sub with no signal: the code is still drawn and reads; an iPad gets its own Home Screen steps', { timeout: 300000 }, async () => {
  await fresh();
  const pat = await J.phone('DV3-pat', [], null, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const rosa = await J.phone('DV3-rosa', [], null, PHONE), r = rosa.page;
  await J.join(rosa, await J.inviteLink(p), 'Rosa Diaz', 'rosa@example.test', BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml [data-mid]', { hasText: 'Rosa Diaz' }).first().locator('.oot-pop-kebab').click(); await p.locator('.cal-ev-menu .mbr-role-item').click();
  await p.locator('#oot-roles .roles-row', { hasText: 'Rosa Diaz' }).locator('.roles-set[data-role="guest"]').click();
  await r.waitForFunction(() => document.body.getAttribute('data-band-role') === 'guest', null, { timeout: 20000 });
  await rosa.ctx.setOffline(true);
  await openDevices(r);
  assert.equal(plain(await scan(r)), await r.inputValue('#oot-devices .dv-link'), 'drawn and readable with no signal');
  assert.match((await steps(r))[2], /^3 Sign in the same way\. Enter rosa@example\.test/);
  await rosa.ctx.setOffline(false);
  const ipad = await J.phone('DV3-ipad', [], null, IPAD), t = ipad.page;
  await t.goto(opened(app())); await J.waitOnb(t, 'home-screen-first');
  assert.match(await say(t, '#oot-onboard'), /Put GigLine on your iPad first.*Tap Share at the top right\./);
  await pic(t, 'homescreen-ipad');
  const icon = await J.phone('DV3-icon', [], ICON, IPAD), i = icon.page;
  await i.goto(server.origin + '/?accounts=1'); await J.waitOnb(i, 'sign-in');
  await i.fill('#oot-onboard .onb-email', 'rosa@example.test'); await i.fill('#oot-onboard .onb-password', PW); await i.click('#oot-onboard .onb-submit');
  await J.waitOnb(i, 'none'); await J.homeShows(i, BAND);
  assert.equal(await i.evaluate(() => document.body.getAttribute('data-band-role')), 'guest', 'still a sub, in the same band');
  for (const x of [pat, rosa, ipad, icon]) await x.ctx.close();
});

test('DV5 a device already signed in says who, unless it is the same person; an address with no band; Back to the Home Screen steps', { timeout: 300000 }, async () => {
  await fresh();
  const pat = await J.phone('DV5-pat', [], null, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const kim = await J.phone('DV5-kim', [], null, TABLET), t = kim.page;
  await J.startBand(kim, 'Kim Lowe', 'kim@example.test', 'Pier Three');
  await openDevices(p);
  const code = plain(await scan(p)); await p.click('#oot-devices .dv-close');
  // Two codes from one person don't match, and neither holds the account.
  const two = await p.evaluate(() => [OOT_DEVICES.link('', OOT_ONB.user.uid), OOT_DEVICES.link('', OOT_ONB.user.uid), OOT_ONB.user.uid]);
  assert.ok(!two[0].includes(two[2].slice(0, 5)) && plain(two[0]) && plain(two[1]));

  // Kim's tablet, Pat's code: not a word of Kim's band opens before someone says so.
  await t.goto(opened(code)); await J.waitOnb(t, 'signed-in-as');
  assert.match(await say(t, '#oot-onboard'), /Kim Lowe is signed in here This device uses kim@example\.test\. The code or link you opened is from a different account\. Switch accounts Keep using this account Switching signs Kim Lowe out on this device\./);
  await pic(t, 'signed-in-as');
  await t.click('#oot-onboard .dv-stay'); await J.waitOnb(t, 'none'); await J.homeShows(t, 'Pier Three');
  assert.equal(new URL(t.url()).searchParams.has('signin'), false);
  await t.goto(opened(app())); await J.waitOnb(t, 'signed-in-as');
  assert.doesNotMatch(await say(t, '#oot-onboard'), /different account/, 'an older link can’t tell, so it only says who is signed in');
  await t.goto(opened(code)); await J.waitOnb(t, 'signed-in-as'); await t.click('#oot-onboard .dv-switch'); await J.waitOnb(t, 'sign-in');

  // Kim has a half-written message and a change with no signal: switching says so first, and Stay keeps both.
  const lost = await J.phone('DV5-unsent', [], null, TABLET), m = lost.page;
  const LONG = 'kimberly.alexandra.lowe.and.the.pier.three.rhythm.section.bookings@example.test';
  await J.startBand(lost, 'Kimberly Alexa Lowe', LONG, 'Pier Four');
  await J.openBandChat(m); await m.fill('#cin', 'Can you bring the'); await m.goto(opened(code)); await J.waitOnb(m, 'signed-in-as');
  await m.click('#oot-onboard .dv-switch'); await m.locator('#app-confirm-title', { hasText: 'Erase what isn’t sent?' }).waitFor();
  assert.equal(await say(m, '#app-confirm-message'), 'Kimberly Alexa Lowe has an unsent message on this device. Switching accounts erases that. To keep it, tap Stay, then Keep using this account, and send it first.');
  await pic(m, 'unsent'); await m.click('#app-confirm-cancel'); await m.locator('#app-confirm').waitFor({ state: 'hidden' }); await J.waitOnb(m, 'signed-in-as');
  // A double tap on Switch accounts, on an upright tablet with a two-line name, erases nothing, wherever the second tap lands.
  assert.deepEqual(m.viewportSize(), { width: 820, height: 1180 });
  assert.equal(await m.locator('#oot-onboard .onb-title').evaluate((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight))), 2, 'two lines');
  const drafts = () => m.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('oot-draft:')).length);
  const sw = await m.locator('#oot-onboard .dv-switch').boundingBox(), at = [sw.x + sw.width * .75, sw.y + sw.height / 2];
  // What the two taps really hit, for the message if this ever fails.
  await m.evaluate(() => { window.__taps = []; const t0 = performance.now(), ms = (x) => Math.round(x - t0); document.addEventListener('pointerdown', (e) => window.__taps.push((e.target.id || e.target.className || e.target.tagName) + ' ' + ms(e.timeStamp)), true); new MutationObserver(() => window.__taps.push('box ' + document.getElementById('app-confirm').style.display + ' ' + ms(performance.now()))).observe(document.getElementById('app-confirm'), { attributeFilter: ['style'] }); });
  const what = (gap) => m.evaluate((g) => g + ' ms apart: ' + window.__taps.splice(0).join(', ') + '; ' + Object.keys(localStorage).filter((k) => k.startsWith('oot-draft:')).length + ' draft kept', gap).catch(() => 'signed out and reloaded: it was erased');
  for (const gap of [60, 250]) {
    const one = m.touchscreen.tap(...at); await new Promise((r) => setTimeout(r, gap)); await Promise.all([one, m.touchscreen.tap(...at)]); await m.locator('#app-confirm-ok').waitFor();
    await m.waitForTimeout(700); const saw = await what(gap); assert.match(saw, /dv-switch/, 'the first tap is on Switch accounts: ' + saw);
    assert.equal(await m.locator('#app-confirm').isVisible(), true, 'the question waits for an answer: ' + saw); assert.equal(await drafts(), 1);
    await m.click('#app-confirm-cancel'); await m.locator('#app-confirm').waitFor({ state: 'hidden' }); assert.equal(await say(m, '#oot-onboard .dv-switch'), 'Switch accounts');
  }
  // The same when the next taps are right on Erase from the moment it opens, just after a quick Stay (the last box's half second mustn't count for this one).
  await m.click('#oot-onboard .dv-switch'); await m.click('#app-confirm-cancel'); await m.locator('#app-confirm').waitFor({ state: 'hidden' });
  await m.evaluate(() => { const box = document.getElementById('app-confirm'); new MutationObserver((l, o) => { if (box.style.display === 'none') return; o.disconnect(); const e = document.getElementById('app-confirm-ok'); e.click(); for (let t = 50; t <= 400; t += 50) setTimeout(() => e.click(), t); }).observe(box, { attributes: true }); });   // SHORTCUT: taps from the page
  await m.click('#oot-onboard .dv-switch'); await m.locator('#app-confirm-ok').waitFor(); await m.waitForTimeout(700); assert.equal(await m.locator('#app-confirm').isVisible(), true, 'nothing erased in the first half second'); assert.equal(await drafts(), 1);
  await m.click('#app-confirm-cancel'); await m.locator('#app-confirm').waitFor({ state: 'hidden' });
  // With a keyboard: Enter held down on Switch accounts, then pressed twice. Neither answers the question.
  for (const held of [true, false]) {
    await m.focus('#oot-onboard .dv-switch');
    if (held) { for (let i = 0; i < 30; i++) { await m.keyboard.down('Enter'); await m.waitForTimeout(40); } await m.keyboard.up('Enter'); }   // the first is the press, the rest are its repeats: over a second
    else { await m.keyboard.press('Enter'); await m.locator('#app-confirm-ok').waitFor(); await m.keyboard.press('Enter'); }
    await m.locator('#app-confirm-ok').waitFor(); await m.waitForTimeout(700); assert.equal(await m.locator('#app-confirm').isVisible(), true, 'Enter ' + (held ? 'held' : 'twice') + ' erases nothing'); assert.equal(await drafts(), 1);
    await m.click('#app-confirm-cancel'); await m.locator('#app-confirm').waitFor({ state: 'hidden' });
  }
  // Tab to Stay, once Erase can be used, and Enter: that is Stay.
  await m.click('#oot-onboard .dv-switch'); await m.locator('#app-confirm-ok:enabled').waitFor(); await m.click('#app-confirm-message'); await m.keyboard.press('Tab');
  assert.equal(await m.evaluate(() => document.activeElement.id), 'app-confirm-cancel'); await m.keyboard.press('Enter'); await m.locator('#app-confirm').waitFor({ state: 'hidden' }); await m.waitForTimeout(700);
  assert.equal(await say(m, '#oot-onboard .dv-switch'), 'Switch accounts', 'Stay was pressed: still signed in'); assert.equal(await drafts(), 1);
  // A message sent with no way to the database, and another half written. Keep using this account first: that is where they are.
  await m.click('#oot-onboard .dv-stay'); await J.waitOnb(m, 'none'); await J.homeShows(m, 'Pier Four'); await J.openBandChat(m);
  const cut = (u) => u.port === String(FIRESTORE.port);
  await lost.ctx.route(cut, (r) => r.abort());   // SHORTCUT: only the database is out of reach (the test's page still has to load)
  await m.fill('#cin', 'Running late, start without me'); await m.click('#send-btn'); await m.locator('#chat-thread-screen', { hasText: 'Running late' }).waitFor(); await m.fill('#cin', 'Can you bring the'); await m.waitForTimeout(800);
  const WORDS = 'an unsent message and changes still waiting to be sent on this device', saved = async () => { let n = 0; await testEnv.withSecurityRulesDisabled(async (c) => { const b = await c.firestore().collection('bands').get(); for (const d of b.docs) n += (await d.ref.collection('messages').get()).docs.filter((x) => JSON.stringify(x.data()).includes('Running late')).length; }); return n; };
  await m.goto(opened(code)); await J.waitOnb(m, 'signed-in-as'); await m.click('#oot-onboard .dv-switch');
  assert.equal(await say(m, '#oot-onboard .dv-switch'), 'One moment…', 'it says it is checking');
  await m.locator('#app-confirm-message', { hasText: WORDS }).waitFor({ timeout: 8000 }); await pic(m, 'unsent-both');
  await m.click('#app-confirm-ok'); await J.waitOnb(m, 'sign-in'); assert.equal(await drafts(), 0, 'the draft is gone');
  await lost.ctx.unroute(cut); await m.fill('#oot-onboard .onb-email', LONG); await m.fill('#oot-onboard .onb-password', PW); await m.click('#oot-onboard .onb-submit'); await J.waitOnb(m, 'none'); await J.homeShows(m, 'Pier Four');
  await J.openBandChat(m); await m.waitForTimeout(3000); assert.equal(await m.inputValue('#cin'), ''); assert.doesNotMatch(await m.innerText('#chat-thread-screen'), /Running late/); assert.equal(await saved(), 0, 'the waiting message is gone, and never reached the band');
  await m.fill('#cin', 'Can you bring the'); await m.goto(opened(code)); await J.waitOnb(m, 'signed-in-as');
  // A long address and name stay on the card, on a small phone and with letters 30% larger.
  const inside = async (x, at) => { for (const big of [false, true]) { const r = await x.evaluate((k) => {
    const o = document.getElementById('oot-onboard'), all = [...o.querySelectorAll('.onb-card *')].filter((e) => !e.closest('svg')); all.forEach((e) => e.style.removeProperty('font-size'));
    const z = all.map((e) => parseFloat(getComputedStyle(e).fontSize)); if (k) all.forEach((e, i) => e.style.setProperty('font-size', z[i] * 1.3 + 'px', 'important'));   // SHORTCUT: as an Android phone's text size does
    const c = o.querySelector('.onb-card').getBoundingClientRect(), off = all.filter((e) => e.getClientRects().length && (e.getBoundingClientRect().right > c.right + 1 || (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && e.tagName !== 'INPUT'))).map((e) => e.className + ':' + e.textContent.slice(0, 20));
    return { side: o.scrollWidth - o.clientWidth, off }; }, big); assert.deepEqual(r, { side: 0, off: [] }, at + (big ? ' large' : '')); await pic(x, 'long-' + at + (big ? '-large' : '')); } };
  await m.setViewportSize({ width: 360, height: 640 }); await inside(m, 'signed-in-as');
  await m.click('#oot-onboard .dv-stay'); await J.waitOnb(m, 'none'); await J.homeShows(m, 'Pier Four'); await J.openBandChat(m);
  assert.equal(await m.inputValue('#cin'), 'Can you bring the', 'nothing was erased'); await m.fill('#cin', '');
  await m.goto(opened(code)); await J.waitOnb(m, 'signed-in-as'); await m.click('#oot-onboard .dv-switch'); await J.waitOnb(m, 'sign-in');   // nothing unsent: no question
  const SMALL = Object.assign({}, PHONE, { viewport: { width: 360, height: 640 }, screen: { width: 360, height: 640 } });
  const one = await J.phone('DV5-long', [], null, SMALL), y = one.page, NEW = 'new.' + LONG;
  await y.goto(server.origin + '/?accounts=1'); await J.waitOnb(y, 'welcome'); await y.click('#oot-onboard .onb-go-create'); await J.waitOnb(y, 'create-account');
  await J.createAccount(y, 'Kim', NEW); await J.waitOnb(y, 'create-band'); await y.click('#oot-onboard .onb-signout'); await J.waitOnb(y, 'welcome'); await y.click('#oot-onboard .onb-go-signin'); await J.waitOnb(y, 'sign-in');
  await y.fill('#oot-onboard .onb-email', NEW); await y.fill('#oot-onboard .onb-password', PW); await y.click('#oot-onboard .onb-submit'); await J.waitOnb(y, 'create-band'); await y.locator('#oot-onboard .onb-newaddr').waitFor();
  await inside(y, 'no-band'); await y.click('#oot-onboard .onb-signout'); await J.waitOnb(y, 'welcome');
  await y.goto(opened(code, true)); await J.waitOnb(y, 'sign-in'); await google(y, { email: 'google.' + LONG, name: 'Kim' }); await J.waitOnb(y, 'terms-new'); await inside(y, 'new-address');
  await lost.ctx.close(); await one.ctx.close();

  // An address with no band: first made on a phone, then typed here by mistake. Signing out leads back to Sign in.
  const lee = await J.phone('DV5-lee', [], null, PHONE), l = lee.page;
  await l.goto(server.origin + '/?accounts=1'); await J.waitOnb(l, 'welcome'); await l.click('#oot-onboard .onb-go-create'); await J.waitOnb(l, 'create-account');
  await J.createAccount(l, 'Pat Rivera', 'pat.old@example.test'); await J.waitOnb(l, 'create-band');
  assert.equal(await l.locator('#oot-onboard .onb-newaddr').count(), 0, 'someone new isn’t asked about another device');
  const sign = async (x, email) => { await x.fill('#oot-onboard .onb-email', email); await x.fill('#oot-onboard .onb-password', PW); await x.click('#oot-onboard .onb-submit'); };
  await sign(t, 'pat.old@example.test'); await J.waitOnb(t, 'create-band');
  assert.equal(await say(t, '#oot-onboard .onb-newaddr'), 'pat.old@example.test isn’t in a band. If you already use GigLine on another device, sign out below and choose the address you use there.');
  await pic(t, 'no-band');
  await t.click('#oot-onboard .onb-signout'); await J.waitOnb(t, 'sign-in');
  await sign(t, 'pat@example.test'); await J.waitOnb(t, 'none'); await J.homeShows(t, BAND);
  // Pat's code again, now that Pat is signed in here: straight in, nothing asked.
  await t.evaluate(() => { window.__seen = []; });
  await t.addInitScript(() => { window.__seen = []; new MutationObserver(() => { const o = document.getElementById('oot-onboard'), s = o && o.getAttribute('data-onb'); if (s && !window.__seen.includes(s)) window.__seen.push(s); }).observe(document, { childList: true, subtree: true, attributes: true }); });
  await t.goto(opened(code)); await J.homeShows(t, BAND);
  assert.equal((await t.evaluate(() => window.__seen)).includes('signed-in-as'), false);
  assert.equal(new URL(t.url()).searchParams.has('signin'), false);

  // iPhone: Sign in here instead, then Back, is the Home Screen steps again.
  const tab = await J.phone('DV5-iphone', [], null, IPHONE), i = tab.page;
  await i.goto(opened(code)); await J.waitOnb(i, 'home-screen-first'); await i.click('#oot-onboard .dv-here'); await J.waitOnb(i, 'sign-in');
  await i.click('#oot-onboard .onb-topback'); await J.waitOnb(i, 'home-screen-first');
  await i.click('#oot-onboard .dv-here'); await J.waitOnb(i, 'sign-in'); assert.equal(await i.locator('#oot-onboard .onb-help').count(), 0, 'the tip is for the icon');
  // The icon, added before the invitation was opened: Sign in says where to go.
  const icon = await J.phone('DV5-icon', [], ICON, IPHONE), k = icon.page;
  await k.goto(server.origin + '/?accounts=1'); await J.waitOnb(k, 'sign-in'); await k.click('#oot-onboard .onb-help summary');
  assert.equal(await say(k, '#oot-onboard .onb-help'), 'Joining a band someone else set up? Open the invitation link your bandleader sent you. It opens in your browser. Join the band there, then come back and sign in here the same way.');
  await pic(k, 'icon-tip');
  for (const x of [pat, kim, lee, tab, icon]) await x.ctx.close();
});

test('DV4 every size and theme; the invitation carries the line and its link is unchanged', { timeout: 300000 }, async () => {
  await fresh();
  const pat = await J.phone('DV4-pat', [], SHARE, PHONE), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.rivera.long.address.for.the.band@example.test', BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p); await p.click('#oot-invite .inv-create'); await p.waitForSelector('#oot-invite .inv-link');
  const link = await p.inputValue('#oot-invite .inv-link');
  assert.deepEqual([...new URL(link).searchParams.keys()].filter((k) => k !== 'accounts').sort(), ['join'], 'the invitation link holds what it always did');
  assert.equal(decodeURIComponent((await p.getAttribute('#oot-invite .inv-text', 'href')).slice('sms:?&body='.length)), 'Pat Rivera invited you to join ' + BAND + '. ' + LINE + ' Tap to join: ' + link);
  await p.click('#oot-invite .inv-share');
  assert.deepEqual((await p.evaluate(() => window.__shared)).pop(), { title: 'Join ' + BAND, text: 'Pat Rivera invited you to join ' + BAND + '. ' + LINE, url: link });
  await p.click('#oot-invite .inv-copy'); await p.waitForTimeout(300);
  assert.equal(await p.evaluate(() => navigator.clipboard.readText()), link, 'Copy link is the link alone');
  await pic(p, 'invite-phone'); await p.click('#oot-invite .inv-close');
  await openDevices(p);
  const code = plain(await p.inputValue('#oot-devices .dv-link'));
  for (const [w, h, name, min] of [[412, 892, 'phone', 230], [360, 640, 'small-phone', 230], [844, 390, 'phone-side', 210], [820, 1180, 'tablet', 380], [1180, 820, 'tablet-side', 380], [1366, 1024, 'big-tablet-side', 380]]) {
    await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(350);
    await p.locator('#oot-devices .oot-sheet-card').evaluate((c) => { c.scrollTop = 0; });
    const m = await p.evaluate(() => {
      const c = document.querySelector('#oot-devices .oot-sheet-card'), q = document.querySelector('#oot-devices .dv-code').getBoundingClientRect();
      const small = [...c.querySelectorAll('button')].filter((b) => b.getClientRects().length && b.getBoundingClientRect().height < 40).map((b) => b.className);
      const cut = [...c.querySelectorAll('p,small,.onb-brand,.dv-h')].filter((e) => e.getClientRects().length && e.scrollWidth > e.clientWidth + 1).map((e) => e.className || e.textContent);
      return { code: Math.round(q.width), square: Math.abs(q.width - q.height) < 1, on: q.top >= 0 && q.bottom <= innerHeight, side: c.scrollWidth <= c.clientWidth, small, cut };
    });
    assert.ok(m.code >= min && m.square && m.on && m.side, name + ' ' + JSON.stringify(m)); assert.deepEqual([m.small, m.cut], [[], []], name);
    assert.deepEqual(await both(p, 'size-' + name), [code, code], name + ' reads in both themes');
  }
  await p.setViewportSize(PHONE.viewport);
  await p.goBack(); await p.waitForSelector('#oot-devices', { state: 'detached' });
  await pat.ctx.close();
});
