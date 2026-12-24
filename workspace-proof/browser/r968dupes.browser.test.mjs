// DUPE-H — one musician, one row. A band moved from the original app (r968) has a stand-in roster entry for each
// original musician (sample: true, r968Id). When that musician joins, Mates, Chat and the roster pickers must show
// them once, as their real account, whichever way they joined:
//   (a) joined with their original-app link and said "Yes, I'm …"; the owner hasn't confirmed yet
//   (b) the owner confirmed; the band's copy from the original app hasn't run again
//   (c) joined with an ordinary invitation, so nobody said who they were in the original app
//   (d) the owner tapped "Not them" (a mistaken claim): two different people, two rows
//
// RD1 builds the band and walks (a), (d), (b) and (c) through the screens: the owner's phone, two joiners' phones.
// The owner confirms from the row's buttons (Sky) and from the row's ⋮ (Jules), and taps Not them on the row (Pat).
// Fictional band and people only (demo emulator project).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//  - SEEDED: the stand-ins (bands/{b}/members/r968-N) are written with admin access, standing in for the operator's
//    copy from the original app. Everything after that (invitations, joining, "Are you …?", Yes / Not them, the
//    path (c) link) is done by tapping through the app.
//  - The emulator test build (`?accounts=1`, injected emulator config); phones emulated with Playwright.
//  - PROBES (read-only): page.evaluate reads whether the light theme is on (as profilephoto does) and hides the
//    toast before a screenshot; admin reads (listDocs) check the claim records after a tap.
//  - OOT_DUPE_BEFORE=1 runs the same walk without the new screens (to photograph and count the old behaviour): it
//    confirms from Musicians from the original app instead of Mates, and records instead of asserting.
//  Screenshots (390 wide, dark and light) go to $OOT_DUPE_SHOTS (a temp folder otherwise).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, seed } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, openInvite } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BEFORE = process.env.OOT_DUPE_BEFORE === '1';
const SHOTS = process.env.OOT_DUPE_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-dupe-'));
const TAG = BEFORE ? 'before' : 'after';
const BAND = 'Fictional Harbor Static';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const PW = 'band-pass-123';
let testEnv, server, browser;
const J = journeys(() => server);
const log = {};
const check = (fn) => { if (!BEFORE) fn(); };

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(SHOTS, { recursive: true });
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  console.log('# DUPE-H ' + TAG + ': ' + JSON.stringify(log, null, 1));
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

/** Mates as the screen shows it: [{ name, pill, prompt }]. */
async function mates(page) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForSelector('#ml .mc');
  await page.waitForTimeout(900);
  return page.$$eval('#ml .mc', (cards) => cards.map((c) => {
    const h = c.querySelector('[data-mid]');
    const nm = h && h.querySelector('span[style*="Russo"]');
    const pill = c.querySelector('.mbr-role');
    const pr = c.querySelector('.mbr-claim');
    return { name: nm ? nm.textContent.trim() : '', inst: (c.querySelector('.mbr-inst') || {}).textContent || '', pill: pill ? pill.textContent.trim() : '', prompt: pr ? pr.innerText.replace(/\s+/g, ' ').trim() : '' };
  }));
}
/** Chat's people list (names, in order). */
async function chatPeople(page) {
  await J.openTab(page, 'chat', '#chat-threads .chat-thread-row');
  await page.waitForTimeout(600);
  return page.$$eval('#chat-threads .chat-member-row', (rows) => rows.map((r) => { const n = r.querySelector('.chat-thread-open span[style*="Russo"]'); return n ? n.textContent.trim() : ''; }));
}
const count = (rows, re) => rows.filter((r) => re.test(r.name)).length;
async function theme(page, want) {
  if ((await page.evaluate(() => document.body.classList.contains('light'))) === (want === 'light')) return;   // read-only probe
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((l) => document.body.classList.contains('light') === l, want === 'light');
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}
async function shotMates(page, name, scrollTo) {
  for (const t of ['dark', 'light']) {
    await theme(page, t);
    await mates(page);
    if (scrollTo) await page.locator(scrollTo).last().scrollIntoViewIfNeeded();
    await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, `${TAG}-${name}-${t}.png`), fullPage: !scrollTo });
  }
  await theme(page, 'dark');
}
/** Owner: Mates ⋮ → Musicians from the original app. */
async function openOriginal(page) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.click('#band-roster-menu-btn');
  await page.locator('#band-roster-action-sheet .rm-r968').click();
  await page.waitForSelector('#oot-r968-links .r968-row');
}
async function closeOriginal(page) { if (await page.locator('#oot-r968-links .r968-close').count()) await page.click('#oot-r968-links .r968-close'); }
/** Owner: Invite <first> on that musician's row → the link shown there. */
async function originalLink(page, n) {
  await openOriginal(page);
  await page.click(`#oot-r968-links .r968-row[data-n="${n}"] .r968-invite`);
  await page.waitForSelector(`#oot-r968-links .r968-row[data-n="${n}"] .r968-link`);
  const link = await page.inputValue(`#oot-r968-links .r968-row[data-n="${n}"] .r968-link`);
  await closeOriginal(page);
  return link;
}
async function plainLink(page) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await openInvite(page);
  await page.click('#oot-invite .inv-create');
  await page.waitForSelector('#oot-invite .inv-link');
  const link = await page.inputValue('#oot-invite .inv-link');
  await page.click('#oot-invite .inv-close');
  return link;
}
const onbIs = (page, st) => page.waitForFunction((s) => { const o = document.getElementById('oot-onboard'); return s === 'none' ? (!o || o.style.display === 'none') : (o && o.style.display !== 'none' && o.getAttribute('data-onb') === s); }, st, { timeout: 20000 });
/** A new account opens an original-app link, joins and answers "Are you …?" Yes. */
async function joinAndClaim(s, link, name, email) {
  await s.page.goto(link);
  await onbIs(s.page, 'invite');
  await s.page.click('#oot-onboard .onb-go-create');
  await onbIs(s.page, 'create-account');
  await s.page.fill('#oot-onboard .onb-name', name);
  await s.page.fill('#oot-onboard .onb-email', email);
  await s.page.fill('#oot-onboard .onb-password', PW);
  await s.page.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
  await s.page.click('#oot-onboard .onb-submit');
  await onbIs(s.page, 'join');
  await s.page.click('#oot-onboard .onb-join');
  await onbIs(s.page, 'r968-claim');
  await s.page.click('#oot-onboard .onb-r968-yes');
  await onbIs(s.page, 'none');
  await J.homeShows(s.page, BAND);
}

test('RD1 one person, one row: claimed, confirmed, joined without a claim, Not them', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const lead = await J.phone('RD-lead', [], null, CTX);
  const sky = await J.phone('RD-sky', [], null, CTX);
  const jules = await J.phone('RD-jules', [], null, CTX);
  const pat = await J.phone('RD-pat', [], null, CTX);
  await J.startBand(lead, 'Quinn Avery', 'quinn.rd@example.test', BAND);
  const bands = await listDocs(testEnv, 'bands');
  const B = Object.keys(bands).find((id) => bands[id].name === BAND);
  // SEEDED: the operator's copy from the original app (four musicians).
  await seed(testEnv, [
    [`bands/${B}/members/r968-2`, { name: 'Sky Morrow', inst: 'Bass', color: '#4ad295', status: 'active', sample: true, r968Id: 2, order: 2 }],
    [`bands/${B}/members/r968-3`, { name: 'Jules Harper', inst: 'Drums', color: '#ff8a5b', status: 'active', sample: true, r968Id: 3, order: 3 }],
    [`bands/${B}/members/r968-4`, { name: 'Robin Vale', inst: 'Keys', color: '#c084fc', status: 'active', sample: true, r968Id: 4, order: 4 }],
    [`bands/${B}/members/r968-5`, { name: 'Remy Stone', inst: 'Guitar', color: '#f5c518', status: 'active', sample: true, r968Id: 5, order: 5 }]
  ]);
  await lead.page.reload(); await J.homeShows(lead.page, BAND);
  const roster0 = await mates(lead.page);
  log.start = roster0.map((r) => r.name);
  check(() => assert.equal(roster0.length, 5, 'the owner and four musicians from the original app'));

  // The owner sends Sky's and Robin's original-app links, and an ordinary invitation (which reaches Jules).
  const skyLink = await originalLink(lead.page, 2);
  const robinLink = await originalLink(lead.page, 4);
  const plain = await plainLink(lead.page);

  // (c) Jules joins with the ordinary invitation: no "Are you …?".
  await J.join(jules, plain, 'Jules Harper', 'jules.rd@example.test', BAND);
  // (a) Sky joins with Sky's link, under a different surname, and says Yes. (Robin's link reached Pat by mistake.)
  await joinAndClaim(sky, skyLink, 'Sky Brennan', 'sky.rd@example.test');
  await joinAndClaim(pat, robinLink, 'Pat Kerr', 'pat.rd@example.test');

  // ── (a) claimed, not confirmed ──
  await lead.page.waitForTimeout(1500);
  const a = await mates(lead.page);
  log.a_owner = a;
  await shotMates(lead.page, 'a-claimed-owner');
  check(() => {
    assert.equal(count(a, /^Sky /), 1, 'Sky shows once on the owner\'s Mates: ' + JSON.stringify(a));
    const row = a.find((r) => /^Sky /.test(r.name));
    assert.equal(row.name, 'Sky Morrow', 'the stand-in\'s row (portrait, instrument) carries the account');
    assert.equal(row.inst, 'Bass');
    assert.match(row.pill, /Joined · confirm it's them/);
    assert.match(row.prompt, /Joined as Sky Brennan\. Is this Sky\? Yes, that's Sky Not them/);
    assert.equal(count(a, /^(Robin|Pat) /), 1, 'Pat\'s claim on Robin also shows as one row until the owner decides');
  });
  const chatA = await chatPeople(lead.page);
  log.a_owner_chat = chatA;
  check(() => assert.equal(chatA.filter((n) => /^Sky /.test(n)).length, 1, 'Sky once in the owner\'s Chat: ' + JSON.stringify(chatA)));
  const aJules = await mates(jules.page);
  log.a_musician = aJules.map((r) => r.name + ' [' + r.pill + ']');

  // (c) before linking: Jules's account and Jules's stand-in are two rows; the account row says how to link them.
  const c0 = a.filter((r) => /^Jules /.test(r.name));
  log.c_before_link = c0;
  await shotMates(lead.page, 'c-joined-plain-owner', '#ml .mc');
  check(() => {
    assert.equal(c0.length, 2, 'nobody has said who Jules was in the original app yet');
    assert.ok(c0.some((r) => /Is this Jules Harper from the original app\? Link…/.test(r.prompt)), 'the account row offers the link: ' + JSON.stringify(c0));
  });

  // ── (d) Not them: Pat isn't Robin ──
  if (!BEFORE) {
    await mates(lead.page);
    await lead.page.click('#ml .mbr-claim[data-n="4"] .mbr-claim-no');
  } else {
    await openOriginal(lead.page);
    await lead.page.click('#oot-r968-links .r968-row[data-n="4"] .r968-reject');
    await lead.page.waitForSelector('#oot-r968-links .r968-row[data-n="4"]:not([data-state="claimed"])');
    await closeOriginal(lead.page);
  }
  await lead.page.waitForFunction(() => !document.querySelector('#ml .mbr-claim[data-n="4"]'));
  await lead.page.waitForTimeout(1200);
  const d = await mates(lead.page);
  log.d_owner = d;
  check(() => {
    assert.equal(count(d, /^Pat Kerr$/), 1, 'Pat stays, as themselves');
    const robin = d.find((r) => r.name === 'Robin Vale');
    assert.ok(robin, 'Robin\'s stand-in is back on its own');
    assert.match(robin.pill, /Not joined yet/);
  });
  assert.equal((await listDocs(testEnv, `bands/${B}/r968Links`))['4'], undefined, 'Pat\'s claim is gone');

  // ── (b) the owner confirms Sky ──
  if (!BEFORE) {
    await mates(lead.page);
    await lead.page.click('#ml .mbr-claim[data-n="2"] .mbr-claim-yes');
    await lead.page.waitForSelector('#app-confirm .lk-pair');
    const dlg = (await lead.page.innerText('#app-confirm')).replace(/\s+/g, ' ');
    log.b_dialog = dlg;
    assert.match(dlg, /named Sky Brennan as on their account/, 'the owner is told which name the band will see');
    await lead.page.click('#app-confirm-ok');
  } else {
    await openOriginal(lead.page);
    await lead.page.click('#oot-r968-links .r968-row[data-n="2"] .r968-confirm');
    await lead.page.click('#app-confirm-ok');
    await lead.page.waitForSelector('#oot-r968-links .r968-row[data-n="2"][data-state="confirmed"]', { timeout: 10000 }).catch(() => {});
    await closeOriginal(lead.page);
  }
  await lead.page.waitForFunction(() => !document.querySelector('#ml .mbr-claim[data-n="2"]'));
  await lead.page.waitForTimeout(1500);
  assert.equal((await listDocs(testEnv, `bands/${B}/r968Links`))['2'].status, 'confirmed');
  const b = await mates(lead.page);
  log.b_owner = b;
  await shotMates(lead.page, 'b-confirmed-owner');
  check(() => {
    assert.equal(count(b, /^Sky /), 1, 'Sky once after confirming, before any copy: ' + JSON.stringify(b));
    const row = b.find((r) => /^Sky /.test(r.name));
    assert.equal(row.name, 'Sky Brennan', 'the account\'s name');
    assert.equal(row.inst, 'Bass', 'the instrument from the original app, until Sky sets one');
    assert.equal(b.indexOf(row), 1, 'where the band knew Sky (the stand-in\'s place), not at the bottom');
  });
  const bJules = await mates(jules.page);
  log.b_musician = bJules.map((r) => r.name + ' [' + r.pill + ']');
  await shotMates(jules.page, 'b-confirmed-musician');
  const chatJ = await chatPeople(jules.page);
  log.b_musician_chat = chatJ;
  check(() => {
    assert.equal(count(bJules, /^Sky /), 1, 'Sky once on a bandmate\'s phone: ' + JSON.stringify(bJules));
    assert.equal(chatJ.filter((n) => /^Sky /.test(n)).length, 1, 'Sky once in a bandmate\'s Chat: ' + JSON.stringify(chatJ));
  });
  const chatB = await chatPeople(lead.page);
  log.b_owner_chat = chatB;
  check(() => assert.equal(chatB.filter((n) => /^Sky /.test(n)).length, 1));

  if (BEFORE) return;
  // ── (c) the owner links Jules from the duplicate row ──
  await J.openTab(lead.page, 'band', '#band-roster-menu-btn');
  await lead.page.locator('#ml .mc', { has: lead.page.locator('.mbr-maybe') }).filter({ hasText: 'Jules Harper' }).locator('.mbr-maybe-link').click();
  await lead.page.waitForSelector('#oot-r968-pick .r968-pick');
  const pickText = (await lead.page.innerText('#oot-r968-pick')).replace(/\s+/g, ' ');
  assert.match(pickText, /Jules Harper · Drums \(same first name\)/, 'the same-name musician first');
  await lead.page.locator('#oot-r968-pick .r968-pick', { hasText: 'Jules Harper' }).click();
  await lead.page.waitForSelector('#oot-r968-links .r968-row[data-n="3"] .r968-link');
  const julesLink = await lead.page.inputValue('#oot-r968-links .r968-row[data-n="3"] .r968-link');
  assert.match(await lead.page.innerText('#oot-r968-links .r968-row[data-n="3"] .r968-for-acct'), /Send it to Jules Harper/);
  await closeOriginal(lead.page);
  // The same, from the account row's ⋮ (findable either way).
  await lead.page.locator('#ml [data-mid]', { hasText: 'Jules Harper' }).filter({ hasNot: lead.page.locator('.mbr-role[data-role="sample"]') }).first().locator('.oot-pop-kebab').tap();
  await lead.page.waitForSelector('.cal-ev-menu .mbr-r968-link');
  await lead.page.keyboard.press('Escape').catch(() => {});
  await J.closeOverlays(lead.page);
  if (await lead.page.locator('.cal-ev-menu').count()) await lead.page.mouse.click(5, 5);
  // Jules, already in the band and signed in, opens the link: "Are you Jules Harper?" → Yes.
  await jules.page.goto(julesLink);
  await onbIs(jules.page, 'r968-claim');
  await jules.page.click('#oot-onboard .onb-r968-yes');
  await onbIs(jules.page, 'none');
  await lead.page.waitForSelector('#ml .mbr-claim[data-n="3"]', { timeout: 15000 });
  const c1 = await mates(lead.page);
  log.c_claimed = c1.filter((r) => /^Jules /.test(r.name));
  assert.equal(count(c1, /^Jules /), 1, 'one Jules while the owner decides');
  // This time from the row's ⋮ (the same confirm, where a leader looks for a row's actions).
  await mates(lead.page);
  await lead.page.locator('#ml .mc', { has: lead.page.locator('.mbr-claim[data-n="3"]') }).locator('.oot-pop-kebab').tap();
  await lead.page.waitForSelector('.cal-ev-menu .mbr-claim-confirm');
  await lead.page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
  await lead.page.screenshot({ path: path.join(SHOTS, `${TAG}-a-row-menu-dark.png`) });
  assert.match(await lead.page.innerText('.cal-ev-menu'), /Yes, that's Jules[\s\S]*Not them/);
  await lead.page.click('.cal-ev-menu .mbr-claim-confirm');
  await lead.page.waitForSelector('#app-confirm .lk-pair');
  assert.doesNotMatch(await lead.page.innerText('#app-confirm'), /as on their account/, 'same name: nothing to explain');
  await lead.page.click('#app-confirm-ok');
  await lead.page.waitForFunction(() => !document.querySelector('#ml .mbr-claim[data-n="3"]'));
  await lead.page.waitForTimeout(1500);
  const c2 = await mates(lead.page);
  log.c_confirmed = c2;
  assert.equal(count(c2, /^Jules /), 1);
  const final = await mates(jules.page);
  log.final_musician = final.map((r) => r.name + ' [' + r.pill + ']');
  assert.deepEqual(final.map((r) => r.name).sort(), ['Jules Harper', 'Pat Kerr', 'Quinn Avery', 'Remy Stone', 'Robin Vale', 'Sky Brennan'], 'everyone once on a bandmate\'s phone');
  await shotMates(lead.page, 'final-owner');
});
