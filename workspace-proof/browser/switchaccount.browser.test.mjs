// STAGING-SWITCH (Rich, Dec 10, Galaxy + Chrome on oot-staging): "a button on staging to flip which account I'm signed
// in as — me (the leader) and my test musician — without typing everything each time".
//
// The whole task, from nothing: a bandleader signs up and starts a band; a bandmate joins on her own phone from the
// invitation link. On the leader's phone, Home ⋮ → Switch account (staging) → Sign out and switch → the bandmate signs
// in there (typed like a person) → Home of the same band, as a Musician. Then the sheet lists both accounts: tapping
// the leader signs out and opens Sign in with the leader's email already filled in (the phone's password manager would
// fill the password; here it is typed) → Home of the same band, as Owner. And back to the bandmate the same way.
//   SW1 without the staging flag (the live build and the plain test build), the item is not in Home ⋮ and nothing is
//       remembered on the phone.
//   SW2 with the flag: the switches above; the sheet shows "Signed in as <name> · <role>" and the email; the sign-in
//       fields are marked username / current-password; × forgets an account; no password is kept on the phone.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - accounts are created in the Auth emulator (through the app's own sign-up screens); a fictional band;
//   - the staging build's flag (window.OOT_STAGING = true, written by staging/build-staging.mjs) is injected with an
//     init script before load; `?accounts=1` stands for the deploy setting;
//   - the invitation link is handed from one phone to the other by the test (a person would text it);
//   - the phone's password manager is stood in for by typing the password;
//   - what the phone keeps (localStorage), the input attributes and the sheet's text are read with page.evaluate.
// Screenshots go to OOT_SWITCH_SHOTS when set.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, homeMenuItem, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Fictional Lantern Street';
const LEAD = { name: 'Dale Fiction', email: 'dale.lead@example.test' };
const MATE = { name: 'Sam Fiction', email: 'sam.mate@example.test' };
const SHOTS = process.env.OOT_SWITCH_SHOTS || '';
const STAGING = () => { window.OOT_STAGING = true; };

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

async function menuLabels(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.waitForSelector('#home-menu-popup');
  const labels = await page.locator('#home-menu-popup button').allInnerTexts();
  await page.click('#home-menu-btn');   // closes it
  return labels.map((s) => s.trim());
}
async function openSheet(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Switch account (staging)')).click();
  await page.waitForSelector('#oot-switch .oot-sheet-card .sw-signout');
}
const sheet = (page) => page.evaluate(() => {
  const ov = document.getElementById('oot-switch');
  return {
    me: ov.querySelector('.sw-me').innerText.replace(/\s+/g, ' ').trim(),
    rows: [...ov.querySelectorAll('.sw-row')].map((r) => ({ email: r.getAttribute('data-email'), text: r.innerText.replace(/\s+/g, ' ').trim(), current: !!r.querySelector('[aria-current]'), forget: !!r.querySelector('.sw-forget') })),
    headPinned: getComputedStyle(ov.querySelector('.oot-sheet-card > .sw-head')).position,
    // The pinned bar sits at the card's top and doesn't cover the first line under it.
    headClear: (() => { const c = ov.querySelector('.oot-sheet-card'), h = c.querySelector('.sw-head'), m = ov.querySelector('.sw-me'); return Math.round(h.getBoundingClientRect().top - c.getBoundingClientRect().top) <= 1 && h.getBoundingClientRect().bottom <= m.getBoundingClientRect().top + 1; })(),
  };
});
/** On the sign-in form (after a switch): the email shown, then the password typed like a person; lands on Home. */
async function signInHere(page, email, expectPrefill) {
  await J.waitOnb(page, 'sign-in', 20000);
  if (expectPrefill) await page.waitForFunction(() => document.activeElement && document.activeElement.classList.contains('onb-password'), null, { timeout: 3000 }).catch(() => {});
  const f = await page.evaluate(() => { const e = document.querySelector('#oot-onboard .onb-email'), p = document.querySelector('#oot-onboard .onb-password'); return { email: e.value, ac: e.getAttribute('autocomplete'), pac: p.getAttribute('autocomplete'), focus: document.activeElement === p ? 'password' : document.activeElement === e ? 'email' : '' }; });
  assert.equal(f.ac, 'username', 'the email field is the username for the password manager');
  assert.equal(f.pac, 'current-password');
  if (expectPrefill) { assert.equal(f.email, email, 'the chosen account\'s email is filled in'); assert.equal(f.focus, 'password', 'the password field is ready'); }
  else { assert.equal(f.email, ''); await page.locator('#oot-onboard .onb-email').pressSequentially(email, { delay: 10 }); }
  await page.locator('#oot-onboard .onb-password').pressSequentially(PW, { delay: 10 });
  await page.click('#oot-onboard .onb-submit');
  await J.waitOnb(page, 'none', 20000);
  await J.homeShows(page, BAND);
}
const kept = (page) => page.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });

let link;
test('SW1 without the staging flag, Home ⋮ has no Switch account and the phone remembers no accounts', { timeout: 300000 }, async () => {
  const lead = await J.phone('SW-plain', [], null, CTX);
  lead.page.setDefaultTimeout(15000);
  await J.startBand(lead, LEAD.name, LEAD.email, BAND);
  link = await J.inviteLink(lead.page);
  const labels = await menuLabels(lead.page);
  assert.ok(labels.some((l) => /Sign Out/.test(l)), 'the menu opened: ' + labels.join(' | '));
  assert.ok(!labels.some((l) => /Switch account/i.test(l)), 'no Switch account item without the staging flag: ' + labels.join(' | '));
  const ls = await kept(lead.page);
  assert.ok(!('oot_staging_accounts' in ls), 'nothing remembered without the staging flag');
  assert.equal(await lead.page.evaluate(() => window.OOT_SWITCH.offered()), false);
  // ?samples=1 (which anyone can type on the live site) does not turn it on either.
  await lead.page.goto(J.appUrl() + '&samples=1'); await J.homeShows(lead.page, BAND);
  assert.ok(!(await menuLabels(lead.page)).some((l) => /Switch account/i.test(l)), 'samples=1 does not offer it');
  await lead.ctx.close();
});

test('SW2 staging: switch from the leader to a bandmate and back, same band, email filled in', { timeout: 600000 }, async () => {
  // The bandmate joins on her own phone from the invitation link.
  const mate = await J.phone('SW-mate', [], null, CTX);
  mate.page.setDefaultTimeout(15000);
  await J.join(mate, link, MATE.name, MATE.email, BAND);
  await mate.ctx.close();

  // The leader's phone, on the staging build: he signs in as himself.
  const s = await J.phone('SW-lead', [], STAGING, CTX);
  const page = s.page; page.setDefaultTimeout(15000);
  await page.goto(J.appUrl());
  await J.waitOnb(page, 'welcome');
  await page.click('#oot-onboard .onb-go-signin');
  await J.waitOnb(page, 'sign-in');
  await page.locator('#oot-onboard .onb-email').pressSequentially(LEAD.email, { delay: 10 });
  await page.locator('#oot-onboard .onb-password').pressSequentially(PW, { delay: 10 });
  await page.click('#oot-onboard .onb-submit');
  await J.waitOnb(page, 'none', 20000); await J.homeShows(page, BAND);

  assert.ok((await menuLabels(page)).includes('Switch account (staging)'), 'staging: the item is in Home ⋮');
  await openSheet(page);
  let sh = await sheet(page);
  assert.equal(sh.me, `Signed in as ${LEAD.name} · Owner ${LEAD.email}`);
  assert.deepEqual(sh.rows.map((r) => [r.email, r.current]), [[LEAD.email, true]]);
  assert.equal(sh.headPinned, 'sticky', 'the title bar stays at the top of the sheet');
  assert.ok(sh.headClear, 'the title bar does not cover "Signed in as"');
  // To someone not listed yet: Sign out and switch → a blank Sign in.
  await page.click('#oot-switch .sw-signout');
  await signInHere(page, MATE.email, false);
  assert.equal(await page.evaluate(() => document.body.getAttribute('data-band-role')), 'member', 'the bandmate is a musician in the same band');

  await openSheet(page);
  sh = await sheet(page);
  assert.equal(sh.me, `Signed in as ${MATE.name} · Musician ${MATE.email}`);
  assert.deepEqual(sh.rows.map((r) => [r.email, r.current]), [[MATE.email, true], [LEAD.email, false]]);
  assert.match(sh.rows[1].text, new RegExp(LEAD.name));
  if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'switch-sheet-390.png') });
  // Tap the leader: signed out, Sign in opens with his email filled in.
  await page.locator('#oot-switch .sw-row[data-email="' + LEAD.email + '"] .sw-acct').click();
  await signInHere(page, LEAD.email, true);
  assert.equal(await page.evaluate(() => document.body.getAttribute('data-band-role')), 'owner');
  // And back to the bandmate.
  await openSheet(page);
  assert.equal((await sheet(page)).me, `Signed in as ${LEAD.name} · Owner ${LEAD.email}`);
  await page.locator('#oot-switch .sw-row[data-email="' + MATE.email + '"] .sw-acct').click();
  await signInHere(page, MATE.email, true);
  assert.equal(await page.evaluate(() => document.body.getAttribute('data-band-role')), 'member');

  // × forgets an account on this phone (the one signed in has no ×).
  await openSheet(page);
  sh = await sheet(page);
  assert.deepEqual(sh.rows.map((r) => r.forget), [false, true]);
  await page.locator('#oot-switch .sw-row[data-email="' + LEAD.email + '"] .sw-forget').click();
  assert.deepEqual((await sheet(page)).rows.map((r) => r.email), [MATE.email]);
  await page.click('#oot-switch .sw-close');

  // No password anywhere on the phone; only emails and names in the staging list.
  const ls = await kept(page);
  assert.ok(!Object.values(ls).some((v) => String(v).includes(PW)), 'no password is kept on the phone');
  assert.deepEqual(JSON.parse(ls.oot_staging_accounts), [{ email: MATE.email, name: MATE.name }]);
  assert.deepEqual(pageErrors, [], 'no page errors');
  await s.ctx.close();
});
