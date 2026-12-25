// TERMS-AT-SIGNUP (Dec 24, request 434): the Terms and Privacy policy are readable in the app (welcome, sign-in, the
// sign-up checkbox, Home ⋮ → Privacy & data, and ?legal= links), a new account can't be made until the box is ticked
// (email or Google), the agreement (version + server time) is stored on the account's own record, and someone who had
// an account before the Terms existed is asked once, then again only when the version changes.
//
// Whole task, from nothing: no seeded users, bands or records; every account is made on its own phone through the
// sign-up screens. Shortcuts a customer can't take, named per CLAUDE.md:
//   - emulator accounts (Firebase Auth emulator), as in every browser test;
//   - "an account from before the Terms": the test server serves the app as it was before this change (index.html and
//     js/oot-app.js at BEFORE) while Sam signs up, then today's app (server.useBuild) — a musician who joined last week;
//   - "the Terms change": the test server serves js/oot-legal.js with CONFIG.version bumped (stands in for publishing
//     a new version);
//   - Google's real window can't load here: the test build's stand-in Google window (?google=1, as googlesignin.browser);
//   - reading users/<uid> and the account's uid from the emulators (rules off), to check what was stored (read only);
//   - page.evaluate only to switch dark or light for the pictures, and to read (never change) the page's scroll and
//     which Google account a phone signed in as.
// Pictures: OOT_TERMS_SHOTS=<dir> (412 px phone, dark and light).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, readDoc, uidForEmail } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, homeMenuItem, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
globalThis.OOT_BRAND = require('../../js/oot-brand.js');
const LEGAL = require('../../js/oot-legal.js');
let testEnv, server, browser;
const J = journeys(() => server);
const PHONE = { viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_TERMS_SHOTS || '';
const BEFORE = 'b0ce5ff';   // the last build before TERMS-AT-SIGNUP
const at = (rev, file) => execFileSync('git', ['-C', REPO_ROOT, 'show', rev + ':' + file], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const ONB = '#oot-onboard';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin, accountsBuild: true });
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

async function shoot(page, name) {
  if (!SHOTS) return;
  await page.locator('#oot-splash').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => { document.body.classList.toggle('light', t === 'light'); }, theme);   // pictures only
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + theme + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
const legalOpen = (page, kind) => page.locator('#oot-legal[data-kind="' + kind + '"]').waitFor({ state: 'visible', timeout: 10000 });
const legalGone = (page) => page.locator('#oot-legal').waitFor({ state: 'detached', timeout: 10000 });
async function legalText(page) { return (await page.innerText('#oot-legal')).replace(/\s+/g, ' '); }
async function stored(email) {
  const uid = await uidForEmail(email, PW);
  return readDoc(testEnv, 'users/' + uid);
}
function assertFresh(rec, what) {
  assert.ok(rec, what + ': the agreement is stored');
  assert.equal(rec.termsV, LEGAL.CONFIG.version, what + ': this version');
  const t = rec.termsAt && rec.termsAt.toMillis ? rec.termsAt.toMillis() : 0;
  assert.ok(Math.abs(Date.now() - t) < 5 * 60 * 1000, what + ': the server\'s time, now (' + t + ')');
}

test('TERMS1 a new musician can read the Terms and Privacy policy, can\'t create the account until the box is ticked, and the agreement is stored', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('TA-pat', [], null, PHONE);
  const p = pat.page;
  await p.goto(J.appUrl());
  await J.waitOnb(p, 'welcome');

  // The public first screen: Terms · Privacy policy at its foot.
  await shoot(p, '1-welcome');
  await p.click(ONB + ' .onb-legal[data-k="privacy"]');
  await legalOpen(p, 'privacy');
  let txt = await legalText(p);
  assert.match(txt, new RegExp(OOT_BRAND.name + ' privacy policy|Privacy policy'));
  assert.match(txt, new RegExp('Last updated: ' + LEGAL.longDate(LEGAL.CONFIG.lastUpdated)));
  // PRIVACY-CONTACT (Dec 24): the bandleader's privacy address is set, so the page gives it (before: Send feedback).
  assert.ok(txt.includes('Questions about your information: ' + LEGAL.CONFIG.privacyEmail), 'the privacy address');
  assert.match(txt, /for people 18 and older/);
  assert.match(txt, /laws of the State of California/);
  assert.match(txt, /If you live outside the United States/);
  await shoot(p, '2-privacy-page');
  // Its own scroll: the whole policy reads in the page (no sideways scroll at 412 px).
  const sc = await p.evaluate(() => { const c = document.querySelector('#oot-legal .oot-legal-card'); return { h: c.scrollHeight > c.clientHeight, w: document.documentElement.scrollWidth <= window.innerWidth + 1 }; });
  assert.ok(sc.h && sc.w, 'the page scrolls down, never sideways: ' + JSON.stringify(sc));
  await p.click('#oot-legal .lg-tab[data-k="terms"]');
  await legalOpen(p, 'terms');
  assert.match(await legalText(p), /You must be 18 or older to join/);
  await shoot(p, '3-terms-page');
  await p.click('#oot-legal .lg-close');
  await legalGone(p);
  await J.waitOnb(p, 'welcome');

  // Create an account: fill the form; Create account waits for the box.
  await p.click(ONB + ' .onb-go-create');
  await J.waitOnb(p, 'create-account');
  await p.fill(ONB + ' .onb-name', 'Pat Rivera');
  await p.fill(ONB + ' .onb-email', 'pat.terms@example.test');
  await p.fill(ONB + ' .onb-password', PW);
  const box = p.locator(ONB + ' .onb-terms');
  assert.equal(await box.isChecked(), false, 'not ticked for them');
  assert.equal(await p.locator(ONB + ' .onb-submit').isDisabled(), true, 'Create account waits for the box');
  assert.equal((await p.innerText(ONB + ' .onb-agree')).replace(/\s+/g, ' ').trim(), 'I’m 18 or older and agree to the Terms and Privacy policy');
  await shoot(p, '4-create-account-unticked');

  // The Terms link opens the page; the phone's Back returns to the form as typed (box still unticked).
  await p.click(ONB + ' .onb-agree .lg-open-terms');
  await legalOpen(p, 'terms');
  assert.equal(await box.isChecked(), false, 'opening the link doesn\'t tick the box');
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await legalGone(p);
  assert.equal(await p.inputValue(ONB + ' .onb-name'), 'Pat Rivera');
  assert.equal(await p.inputValue(ONB + ' .onb-email'), 'pat.terms@example.test');
  assert.equal(await p.inputValue(ONB + ' .onb-password'), PW);
  // The Privacy policy link; its Back button at the foot of the page.
  await p.click(ONB + ' .onb-agree .lg-open-privacy');
  await legalOpen(p, 'privacy');
  await p.locator('#oot-legal .lg-back').scrollIntoViewIfNeeded();
  await p.click('#oot-legal .lg-back');
  await legalGone(p);
  assert.equal(await p.inputValue(ONB + ' .onb-name'), 'Pat Rivera', 'the form keeps what was typed');
  assert.equal(await box.isChecked(), false);
  assert.equal(await p.locator(ONB + ' .onb-submit').isDisabled(), true);
  assert.equal(await stored('pat.terms@example.test').catch(() => null), null, 'no account yet');

  // Tick → Create account.
  await box.check();
  assert.equal(await p.locator(ONB + ' .onb-submit').isDisabled(), false);
  await shoot(p, '5-create-account-ticked');
  await p.click(ONB + ' .onb-submit');
  await J.waitOnb(p, 'create-band');
  assertFresh(await stored('pat.terms@example.test'), 'Pat (email)');
  await p.fill(ONB + ' .onb-band-name', 'The Night Owls');
  await p.click(ONB + ' .onb-create-band');
  await J.waitOnb(p, 'none');
  await J.homeShows(p, 'The Night Owls');

  // In the app: Home ⋮ → Privacy & data → Privacy policy / Terms.
  await p.click('#home-menu-btn');
  await (await homeMenuItem(p, 'Privacy & data')).click();
  await p.locator('#privacy-modal .oot-legal-links').waitFor({ state: 'visible' });
  await shoot(p, '6-privacy-and-data');
  await p.click('#privacy-modal .oot-legal-links .pl-privacy');
  await legalOpen(p, 'privacy');
  await p.goBack({ waitUntil: 'commit' }).catch(() => {});
  await legalGone(p);
  assert.ok(await p.locator('#privacy-modal').isVisible(), 'Back closes only the page; Privacy & data stays open');
  await p.click('#privacy-modal .oot-legal-links .pl-terms');
  await legalOpen(p, 'terms');
  await p.click('#oot-legal .lg-close');
  await legalGone(p);

  // A second phone, Pat signs in: no question (agreed once, on the account).
  const pat2 = await J.phone('TA-pat2', [], null, PHONE);
  const p2 = pat2.page;
  await p2.goto(J.appUrl());
  await J.waitOnb(p2, 'welcome');
  await p2.click(ONB + ' .onb-go-signin');
  await J.waitOnb(p2, 'sign-in');
  assert.equal(await p2.locator(ONB + ' .onb-legal').count(), 2, 'Sign in carries Terms · Privacy policy too');
  assert.equal(await p2.locator(ONB + ' .onb-terms').count(), 0, 'no checkbox to sign in');
  await p2.fill(ONB + ' .onb-email', 'pat.terms@example.test');
  await p2.fill(ONB + ' .onb-password', PW);
  await p2.click(ONB + ' .onb-submit');
  await p2.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return !o || o.style.display === 'none' || o.getAttribute('data-onb') === 'terms'; }, null, { timeout: 15000 });
  assert.notEqual(await p2.locator(ONB).getAttribute('data-onb'), 'terms', 'not asked again');
  await J.homeShows(p2, 'The Night Owls');

  // A shared link opens a page with nobody signed in (the public beta page links here).
  const anon = await J.phone('TA-anon', [], null, PHONE);
  await anon.page.goto(J.appUrl() + '&legal=privacy');
  await legalOpen(anon.page, 'privacy');
  await anon.page.click('#oot-legal .lg-close');
  await legalGone(anon.page);
  await J.waitOnb(anon.page, 'welcome');
  for (const s of [pat, pat2, anon]) await s.ctx.close();
});

test('TERMS2 Continue with Google needs the same agreement; a new Google account from Sign in is asked before it starts', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const withGoogle = (url) => url + '&google=1';
  async function google(page, { email, name }) {
    const [pop] = await Promise.all([page.waitForEvent('popup'), page.click(ONB + ' .onb-google')]);
    await pop.waitForLoadState('domcontentloaded');
    await pop.fill('#email-input', email);
    await pop.fill('#display-name-input', name);
    await pop.click('#sign-in');
    await pop.waitForEvent('close', { timeout: 15000 }).catch(() => {});
  }

  // Create your account → Continue with Google, unticked: it asks for the box first, and no Google window opens.
  const jo = await J.phone('TA-jo', [], null, PHONE);
  const jp = jo.page;
  await jp.goto(withGoogle(J.appUrl()));
  await J.waitOnb(jp, 'welcome');
  await jp.click(ONB + ' .onb-go-create');
  await J.waitOnb(jp, 'create-account');
  let popped = false; jp.on('popup', () => { popped = true; });
  await jp.click(ONB + ' .onb-google');
  await jp.locator(ONB + ' .onb-error').waitFor({ state: 'visible' });
  assert.match(await jp.innerText(ONB + ' .onb-error'), /Tick the box first: you.re 18 or older and agree to the Terms and Privacy policy/);
  await jp.waitForTimeout(800);
  assert.equal(popped, false, 'Google didn\'t open');
  await shoot(jp, '7-google-needs-the-box');
  await jp.check(ONB + ' .onb-terms');
  assert.equal(await jp.locator(ONB + ' .onb-error').isVisible(), false, 'ticking clears the note');
  jp.removeAllListeners('popup');
  await google(jp, { email: 'jo.terms@example.test', name: 'Jo Park' });
  await J.waitOnb(jp, 'create-band');
  const joUid = await jp.evaluate(() => firebase.auth().currentUser.uid);   // read only: which account this phone is
  assertFresh(await readDoc(testEnv, 'users/' + joUid), 'Jo (Google, ticked on Create your account)');

  // Sign in → Continue with Google with an account that doesn't exist yet: Google makes it, then the same box.
  const kim = await J.phone('TA-kim', [], null, PHONE);
  const kp = kim.page;
  await kp.goto(withGoogle(J.appUrl()));
  await J.waitOnb(kp, 'welcome');
  await kp.click(ONB + ' .onb-go-signin');
  await J.waitOnb(kp, 'sign-in');
  await google(kp, { email: 'kim.terms@example.test', name: 'Kim Lee' });
  await J.waitOnb(kp, 'terms-new');
  assert.match(await kp.innerText(ONB), /One more step/);
  assert.equal(await kp.locator(ONB + ' .onb-terms-agree').isDisabled(), true, 'Continue waits for the box');
  await shoot(kp, '8-new-google-account-asked');
  await kp.click(ONB + ' .onb-agree .lg-open-privacy');
  await legalOpen(kp, 'privacy');
  await kp.goBack({ waitUntil: 'commit' }).catch(() => {});
  await legalGone(kp);
  await J.waitOnb(kp, 'terms-new');
  await kp.check(ONB + ' .onb-terms');
  await kp.click(ONB + ' .onb-terms-agree');
  await J.waitOnb(kp, 'create-band');
  const kimUid = await kp.evaluate(() => firebase.auth().currentUser.uid);   // read only
  assertFresh(await readDoc(testEnv, 'users/' + kimUid), 'Kim (Google from Sign in)');
  for (const s of [jo, kim]) await s.ctx.close();
});

test('TERMS3 a musician from before the Terms is asked once (Read first, then Agree); asked again only when the version changes', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  // Last week's app: Sam signs up and starts a band (no Terms existed).
  server.useBuild({ html: at(BEFORE, 'index.html'), files: { '/js/oot-app.js': at(BEFORE, 'js/oot-app.js') } });
  let sam;
  try {
    sam = await J.phone('TA-sam-old', [], null, PHONE);
    await J.startBand(sam, 'Sam Okafor', 'sam.terms@example.test', 'Harbor Lights');
    assert.equal(await sam.page.locator(ONB + ' .onb-terms').count(), 0);
  } finally { server.useBuild(null); }
  assert.equal(await stored('sam.terms@example.test'), null, 'nothing agreed before the Terms existed');
  await sam.ctx.close();

  // Today's app, Sam opens it on their phone (signs in).
  const s1 = await J.phone('TA-sam', [], null, PHONE);
  const sp = s1.page;
  await sp.goto(J.appUrl());
  await J.waitOnb(sp, 'welcome');
  await sp.click(ONB + ' .onb-go-signin');
  await J.waitOnb(sp, 'sign-in');
  await sp.fill(ONB + ' .onb-email', 'sam.terms@example.test');
  await sp.fill(ONB + ' .onb-password', PW);
  await sp.click(ONB + ' .onb-submit');
  await J.waitOnb(sp, 'terms');
  const card = (await sp.innerText(ONB)).replace(/\s+/g, ' ');
  assert.match(card, /We.ve added Terms and a Privacy policy\. Please read and agree to keep using the app\./);
  assert.equal(await sp.innerText(ONB + ' .onb-terms-agree'), 'Agree');
  assert.equal(await sp.innerText(ONB + ' .onb-terms-read'), 'Read first');
  await shoot(sp, '9-existing-member-card');
  // Read first: the Terms, then the Privacy policy, then Back to the card.
  await sp.click(ONB + ' .onb-terms-read');
  await legalOpen(sp, 'terms');
  await sp.click('#oot-legal .lg-other');
  await legalOpen(sp, 'privacy');
  await sp.goBack({ waitUntil: 'commit' }).catch(() => {});
  await legalGone(sp);
  await J.waitOnb(sp, 'terms');
  await sp.click(ONB + ' .onb-terms-agree');
  await J.waitOnb(sp, 'none');
  await J.homeShows(sp, 'Harbor Lights');
  assertFresh(await stored('sam.terms@example.test'), 'Sam (card)');
  // Once: reopening the app goes straight to the band.
  await sp.reload();
  await sp.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return !o || o.style.display === 'none' || o.getAttribute('data-onb') === 'terms'; }, null, { timeout: 15000 });
  await J.homeShows(sp, 'Harbor Lights');
  assert.notEqual(await sp.locator(ONB).getAttribute('data-onb'), 'terms', 'shown once');

  // The Terms change (a new version is published): Sam is asked again on the next open, once.
  const bumped = fs.readFileSync(path.join(REPO_ROOT, 'js/oot-legal.js'), 'utf8').replace("version: '" + LEGAL.CONFIG.version + "'", "version: '2027-02-01'");
  assert.ok(bumped.includes("version: '2027-02-01'"));
  server.useBuild({ files: { '/js/oot-legal.js': bumped } });
  try {
    await sp.reload();
    await J.waitOnb(sp, 'terms');
    await sp.click(ONB + ' .onb-terms-agree');
    await J.waitOnb(sp, 'none');
    await J.homeShows(sp, 'Harbor Lights');
    assert.equal((await stored('sam.terms@example.test')).termsV, '2027-02-01', 'the new version is the one agreed');
    await sp.reload();
    await J.homeShows(sp, 'Harbor Lights');
    assert.notEqual(await sp.locator(ONB).getAttribute('data-onb'), 'terms', 'the new version is asked once too');
  } finally { server.useBuild(null); }
  await s1.ctx.close();
});
