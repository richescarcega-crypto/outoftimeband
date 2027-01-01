// Browser tests: "Sign in and start a band" from a blank start, through the real screens.
//
// Fixtures only reset the emulators and add Out of Time decoys to the shared r968
// collections. Every account, band, invitation and membership in these tests is
// created by the app's own sign-up, create-band and invitation screens.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` stands in for the deploy setting that turns accounts on;
//   - the test build points Firebase at the local emulators;
//   - OB3 moves one invitee's page clock 8 days ahead to see an expired invitation
//     (the database's own expiry check is covered by rules test R14.2);
//   - `navigator.clipboard` is granted to the page so "Copy link" can be read back.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { openInvite } from './journeys.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, seed, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, newMusicianPage, waitForToast, isSuccess, shot, assertCleanRun, startWatchedPage, forbiddenSeen
} from './app-page.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

let testEnv, server, browser;
const PW = 'band-pass-123';
const OOT_ROSTER = ['Jim Loughrie', 'Amy Eisenberg', 'Rich Escarcega', 'Ed Escarcega', 'Rachel Cervantes', 'Zach Dennert'];
const SHARED = ['SHARED-DECOY'];

async function resetEmulators() {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
  // Out of Time's shared r968 data, which a new band must never see or touch.
  await seed(testEnv, [
    ['suggestions/1', { id: 1, title: 'SHARED-DECOY Song', votes: 3, yesVoters: [], noVoters: [] }],
    ['announcements/1', { id: 1, text: 'SHARED-DECOY announcement', who: 1 }],
    ['importantDates/1', { title: 'SHARED-DECOY date', date: '2026-12-24' }],
    ['events/1', { id: 1, type: 'gig', date: '2026-12-12', title: 'SHARED-DECOY Gig' }],
    ['setlists/1', { id: 1, name: 'SHARED-DECOY Setlist', songs: [] }]
  ]);
}

const appUrl = (extra) => server.origin + '/?accounts=1' + (extra ? '&' + extra : '');
async function phone(label, opts = {}) {
  const s = await startWatchedPage(label, [...SHARED, ...OOT_ROSTER, ...(opts.forbid || [])], server.origin, { permissions: ['clipboard-read', 'clipboard-write'] });
  if (opts.clock) await s.page.clock.install({ time: opts.clock });
  return s;
}
const onb = (page) => page.evaluate(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' ? o.getAttribute('data-onb') : 'none'; });
async function waitOnb(page, state, timeout = 15000) {
  await page.waitForFunction((st) => { const o = document.getElementById('oot-onboard'); return st === 'none' ? (!o || o.style.display === 'none') : (o && o.style.display !== 'none' && o.getAttribute('data-onb') === st); }, state, { timeout });
}
const cardText = (page) => page.evaluate(() => document.querySelector('#oot-onboard .onb-card').innerText.replace(/\s+/g, ' ').trim());
async function createAccount(page, name, email) {
  await page.fill('#oot-onboard .onb-name', name);
  await page.fill('#oot-onboard .onb-email', email);
  await page.fill('#oot-onboard .onb-password', PW);
  await page.check('#oot-onboard .onb-terms');   // TERMS-AT-SIGNUP: the one agreement box
  await page.click('#oot-onboard .onb-submit');
}
async function signIn(page, email) {
  await page.fill('#oot-onboard .onb-email', email);
  await page.fill('#oot-onboard .onb-password', PW);
  await page.click('#oot-onboard .onb-submit');
}
/** Blank phone → welcome → create account → create my band → Home. */
async function startBand(s, name, email, bandName) {
  await s.page.goto(appUrl());
  await waitOnb(s.page, 'welcome');
  await s.page.click('#oot-onboard .onb-go-create');
  await waitOnb(s.page, 'create-account');
  await createAccount(s.page, name, email);
  await waitOnb(s.page, 'create-band');
  await s.page.fill('#oot-onboard .onb-band-name', bandName);
  await s.page.click('#oot-onboard .onb-create-band');
  await waitOnb(s.page, 'none');
  await s.page.waitForFunction((n) => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === n, bandName, { timeout: 15000 });
}
/** Taps a tab until its screen shows (the app ignores tab taps for a moment while it starts). */
async function openTab(page, id, readySelector) {
  if (await page.isVisible(readySelector)) return;
  for (let i = 0; i < 20; i++) {
    await page.click('#tb-' + id);
    try { await page.waitForSelector(readySelector, { state: 'visible', timeout: 750 }); return; } catch (e) {}
  }
  throw new Error('tab ' + id + ' did not open');
}
async function inviteLink(page) {
  await openTab(page, 'band', '#band-roster-menu-btn');
  await openInvite(page);   // Mates → Invite a musician (once on the screen, not also in ⋮)
  await page.waitForSelector('#oot-invite .inv-create');
  await page.click('#oot-invite .inv-create');
  await page.waitForSelector('#oot-invite .inv-link');
  return page.inputValue('#oot-invite .inv-link');
}
async function bandDocs() {
  const out = {};
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const qs = await ctx.firestore().collection('bands').get();
    for (const d of qs.docs) {
      const ms = await d.ref.collection('memberships').get();
      const roster = await d.ref.collection('members').get();
      out[d.data().name] = { id: d.id, ownerUid: d.data().ownerUid, memberships: ms.docs.map((m) => [m.data().displayName, m.data().role]), roster: roster.size };
    }
  });
  return out;
}
/** Out of Time's own artwork that is visible on screen (logos, band photos, chat picture, portraits). */
async function ootArtVisible(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('img')).filter((el) => {
    if (!/band_image|Logo\.png|logo\.jpg|band_group_chat|contact_icon|band\d*\.png|Jim\.png|Amy\.png|Rich\.png|Ed\.png|Rachel\.png|Zach\.png|oot_flyer/.test(el.getAttribute('src') || '')) return false;
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (!el.offsetParent || r.width < 2 || r.height < 2 || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    return r.bottom > 0 && r.top < innerHeight;
  }).map((el) => el.getAttribute('src')));
}
/** Only band data, the account's own membership list and its own Personal · Only me entries (users/{uid}/personal,
 *  owner-only by the rules) — none of Out of Time's shared collections. The beta lookups are allowed too: is this
 *  band in the beta (betaBands/{band}), this account's own study answer and administrator check, its own feedback
 *  and its own activity — each limited to the account or the band by the rules (R21, R22), none of them r968 data.
 *  Starting a band also reads and moves the account's own band count (bandStarts/{uid}) and reads its own cap
 *  override (bandStarters/{uid}); each is readable only by that account (R24). */
const BETA_OWN = ['betaBands', 'betaParticipants', 'betaAdmins', 'betaFeedback', 'betaActivity', 'bandStarts', 'bandStarters'];
async function onlyBandData(page, label) {
  const top = await page.evaluate(() => Object.assign({}, window.__fsTop));
  const extra = Object.keys(top).filter((k) => !['bands', 'memberships', 'users'].concat(BETA_OWN).includes(k));
  assert.deepEqual(extra, [], `${label}: touched shared collections ${JSON.stringify(top)}`);
}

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

test('OB1 Rich and Mary each start a band from a blank phone; Rich invites his drummer, who joins and gets a shared setlist; each sees only their own band', async () => {
  await resetEmulators();
  const rich = await phone('OB1-rich');
  await startBand(rich, 'Rich Rocker', 'rich@example.test', 'Out of Time');
  await shot(rich.page, 'ob1-rich-home');
  // A fresh band: neutral Home, empty records, nothing from Out of Time's shared data.
  const home = await rich.page.evaluate(() => document.getElementById('sc-home').innerText);
  assert.ok(!/Where Rock & Roll/.test(home), 'no Out of Time tagline');
  assert.equal(await rich.page.evaluate(() => getComputedStyle(document.querySelector('#sc-home .hero-l')).display), 'none', 'no Out of Time logo');
  assert.ok(!/band_image|\.png|\.jpg/.test(await rich.page.evaluate(() => getComputedStyle(document.getElementById('home-social-row')).backgroundImage)), 'no Out of Time band photo');
  for (const tab of ['home', 'songs', 'sets', 'chat', 'band', 'pay']) {
    await rich.page.click('#tb-' + tab); await rich.page.waitForTimeout(300);
    assert.deepEqual(await ootArtVisible(rich.page), [], 'Out of Time artwork visible on ' + tab);
  }
  await rich.page.click('#tb-home'); await rich.page.waitForSelector('#sc-home.on');
  assert.equal(await rich.page.evaluate(() => String(ME) === firebase.auth().currentUser.uid && myName === 'Rich Rocker'), true, 'identity is the signed-in account');
  assert.match((await waitForToast(rich.page, (t) => t.text.startsWith('Welcome to Out of Time'))).text, /^Welcome to Out of Time! Start with your logo and band photo\.$/);
  const mary = await phone('OB1-mary', { forbid: ['Out of Time', 'Rich Rocker', 'Dex Drums'] });
  await startBand(mary, 'Mary Maverick', 'mary@example.test', 'Mary and the Mavericks');

  // Rich: Mates → ⋮ → Invite a musician → Create invitation link → Copy.
  const link = await inviteLink(rich.page);
  assert.match(link, /[?&]join=out-of-time-[a-z0-9]{4}\.[a-z0-9]{24}$/);
  await rich.page.click('#oot-invite .inv-copy');
  await waitForToast(rich.page, (t) => t.text.startsWith('Link copied') && isSuccess(t));
  assert.equal(await rich.page.evaluate(() => navigator.clipboard.readText()), link);
  // INVITE-TEXT-IT: "Text it" beside Copy link opens Messages with a short invitation and the link (sms:?&body=, Android
  // and iOS); the link itself stays on screen as text. The href is read, not followed (headless Chromium has no Messages).
  const textIt = rich.page.locator('#oot-invite a.inv-text');
  assert.ok(await textIt.isVisible(), 'Text it shows beside Copy link');
  assert.equal((await textIt.innerText()).trim(), 'Text it');
  const smsHref = await textIt.getAttribute('href');
  assert.equal(smsHref, 'sms:?&body=' + encodeURIComponent('Rich Rocker invited you to join Out of Time. Use GigLine on your phone and tablet with one login. Tap to join: ' + link));
  assert.equal(decodeURIComponent(smsHref.slice('sms:?&body='.length)).endsWith(link), true, 'the message ends with the whole link');
  assert.ok(!/[\s&?#]/.test(smsHref.slice('sms:?&body='.length)), 'the body is fully encoded (no raw space, &, ? or #)');
  assert.equal(await rich.page.inputValue('#oot-invite .inv-link'), link, 'the link stays visible as text');
  const row = await rich.page.evaluate(() => { const a = document.querySelector('#oot-invite .inv-copy').getBoundingClientRect(), b = document.querySelector('#oot-invite .inv-text').getBoundingClientRect(); return { sameRow: Math.abs(a.top - b.top) < 2, fits: b.right <= window.innerWidth }; });
  assert.deepEqual(row, { sameRow: true, fits: true }, 'Text it sits beside Copy link, on screen');
  assert.match(await rich.page.evaluate(() => document.getElementById('oot-invite').innerText), /^\s*Invitations\b[\s\S]*Sent invitations\s+Pending · works until/i); // the heading is a section title, shown in capitals
  await shot(rich.page, 'ob1-invite-sheet');
  // INVITE-LIGHT (Dec 28): Text it and Invite another read as clearly in light mode (Invite another was pale blue on white).
  await rich.page.evaluate(() => toggleDarkMode());
  const inks = await rich.page.$$eval('#oot-invite .inv-text, #oot-invite .inv-another', (els) => els.map((e) => getComputedStyle(e).webkitTextFillColor));
  await rich.page.evaluate(() => toggleDarkMode());
  assert.equal(inks.length, 2); assert.deepEqual([...new Set(inks)], ['rgb(29, 58, 110)'], 'dark blue on white: ' + inks.join(' | '));
  await rich.page.click('#oot-invite .inv-close');

  // Drummer: opens the link on a blank phone → sees who invited him → creates an account → joins.
  const dex = await phone('OB1-dex', { forbid: ['Mary and the Mavericks', 'Mary Maverick'] });
  await dex.page.goto(link);
  await waitOnb(dex.page, 'invite');
  assert.match(await cardText(dex.page), /You're invited to join Out of Time Rich Rocker invited you to Out of Time\. Sign in or create an account to join\./);
  await shot(dex.page, 'ob1-invite-preview');
  await dex.page.click('#oot-onboard .onb-go-create');
  await waitOnb(dex.page, 'create-account');
  await createAccount(dex.page, 'Dex Drums', 'dex@example.test');
  await waitOnb(dex.page, 'join');
  assert.equal(await dex.page.inputValue('#oot-onboard .onb-my-name'), 'Dex Drums');
  await dex.page.click('#oot-onboard .onb-join');
  await waitOnb(dex.page, 'none');
  await waitForToast(dex.page, (t) => t.text === 'You joined Out of Time.' && isSuccess(t));
  assert.ok(!/[?&](join|band)=/.test(await dex.page.evaluate(() => location.search)), 'the invitation is removed from the address bar');

  // Rich sees Dex in Mates; Dex is a member, not an owner (no Invite for him).
  await rich.page.click('#tb-band');
  await rich.page.waitForFunction(() => /Dex Drums/.test(document.getElementById('sc-band').innerText), null, { timeout: 15000 });
  await openTab(dex.page, 'band', '#band-roster-menu-btn');
  assert.equal(await dex.page.locator('#oot-mates-invite').count(), 0, 'no invite panel for a member: the roster comes first');
  await dex.page.click('#band-roster-menu-btn');
  assert.equal(await dex.page.locator('.songs-sheet-btn', { hasText: 'Invitations' }).count(), 0, 'and none in ⋮');
  await dex.page.goBack({ waitUntil: 'commit' }).catch(() => {}); await dex.page.waitForTimeout(600);

  // Rich makes a setlist and sends it to band chat; Dex receives it.
  await rich.page.click('#tb-sets');
  await rich.page.waitForSelector('#sll [data-setlists-state="empty"], #sll .slc', { timeout: 15000 });
  await rich.page.click('#setlists-menu-btn');
  await rich.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await rich.page.fill('#r636-setlist-name', 'First Rehearsal Set');
  await rich.page.click('#r636-create-save');
  // The new setlist opens straight away in its editor (CREATE-SETLIST-FLASH, 3a6637a); its × returns to the list.
  await rich.page.waitForSelector('.setlist-edit-x-r886', { state: 'visible', timeout: 15000 });
  await rich.page.click('.setlist-edit-x-r886');
  await rich.page.waitForSelector('#sll .slc', { timeout: 15000 });
  const card = rich.page.locator('#sll .slc').first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await rich.page.locator('.setlist-expanded-kebab').first().click();
  await rich.page.locator('button.songs-sheet-btn', { hasText: 'Share setlist' }).click();
  await rich.page.waitForSelector('#oot-share-pv[data-kind="setlist"]', { timeout: 5000 });
  await rich.page.locator('#oot-share-pv .spv-chat').click();
  await waitForToast(rich.page, (t) => isSuccess(t) && t.text === 'Sent to Band Chat');
  await dex.page.click('#tb-chat');
  await dex.page.waitForSelector('#chat-threads .chat-thread-row', { timeout: 15000 });
  await dex.page.locator('#chat-threads .chat-thread-row').first().click();
  await dex.page.waitForFunction(() => /FIRST REHEARSAL SET/i.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  await shot(dex.page, 'ob1-dex-receives-setlist');

  // Mary sees only her own band: empty Setlists, roster of one, no Out of Time chat.
  await mary.page.click('#tb-sets');
  await mary.page.waitForSelector('#sll [data-setlists-state="empty"]', { timeout: 15000 });
  await mary.page.click('#tb-band');
  await mary.page.waitForTimeout(800);
  assert.ok(!/Dex Drums|Rich Rocker/.test(await mary.page.evaluate(() => document.getElementById('sc-band').innerText)));

  // What the database now holds was all made by the screens above.
  const docs = await bandDocs();
  assert.deepEqual(Object.keys(docs).sort(), ['Mary and the Mavericks', 'Out of Time']);
  assert.deepEqual(docs['Out of Time'].memberships.sort(), [['Dex Drums', 'member'], ['Rich Rocker', 'owner']]);
  assert.deepEqual(docs['Mary and the Mavericks'].memberships, [['Mary Maverick', 'owner']]);
  assert.equal(docs['Out of Time'].roster, 2);

  // Reopening: someone in one band goes straight there (no chooser).
  const again = await rich.ctx.newPage();
  await again.goto(appUrl());
  await again.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Out of Time', null, { timeout: 15000 });
  assert.equal(await onb(again), 'none');
  await again.close();

  for (const s of [rich, mary, dex]) { await onlyBandData(s.page, 'OB1'); assert.deepEqual(await forbiddenSeen(s.page), []); }
  const shared = await listDocs(testEnv, 'setlists');
  assert.deepEqual(Object.keys(shared), ['1'], 'shared Out of Time setlists untouched');
  for (const s of [rich, mary, dex]) await s.ctx.close();
});

test('OB2 an uninvited account opening Rich\'s band through a copied band URL sees nothing from it', async () => {
  await resetEmulators();
  const rich = await phone('OB2-rich');
  await startBand(rich, 'Rich Rocker', 'rich@example.test', 'Out of Time');
  const bandId = Object.values(await bandDocs())[0].id;
  // Owner's band URL works for Rich.
  const own = await rich.ctx.newPage();
  await own.goto(appUrl('band=' + bandId));
  await own.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Out of Time', null, { timeout: 15000 });
  await own.close();
  // An outsider with the copied URL: "You're not in this band", and the database refuses a direct read.
  const eve = await phone('OB2-eve', { forbid: ['Out of Time', 'Rich Rocker'] });
  await eve.page.goto(appUrl('band=' + bandId));
  await waitOnb(eve.page, 'welcome');
  await eve.page.click('#oot-onboard .onb-go-create');
  await createAccount(eve.page, 'Eve Outsider', 'eve@example.test');
  await waitOnb(eve.page, 'not-member');
  assert.match(await cardText(eve.page), /You're not in this band.*Band pages are private to their members\./);
  await shot(eve.page, 'ob2-not-member');
  const direct = await eve.page.evaluate(async (b) => { const out = []; for (const p of ['bands/' + b, 'bands/' + b + '/setlists', 'bands/' + b + '/members']) { try { await (p.split('/').length % 2 ? db.collection(p).get() : db.doc(p).get()); out.push('read'); } catch (e) { out.push(e.code); } } return out; }, bandId);
  assert.deepEqual(direct, ['permission-denied', 'permission-denied', 'permission-denied']);
  assert.equal(await eve.page.evaluate(() => window.OOT_DATA_CONFIG), undefined, 'the app never opened the band');
  // "Go to my bands" → she has none → Create my band.
  await eve.page.click('#oot-onboard .onb-mine');
  await waitOnb(eve.page, 'create-band');
  await onlyBandData(eve.page, 'OB2');
  assert.deepEqual(await forbiddenSeen(eve.page), []);
  for (const s of [rich, eve]) await s.ctx.close();
});

test('OB3 canceled and expired invitations show what to do next; reopening a valid one after sign-in; an interrupted join retried makes one membership', async () => {
  await resetEmulators();
  const rich = await phone('OB3-rich');
  await startBand(rich, 'Rich Rocker', 'rich@example.test', 'Out of Time');
  const canceled = await inviteLink(rich.page);
  // Cancel it from the Invitations list.
  await rich.page.click('#oot-invite .inv-row[data-state="active"] .inv-revoke');
  await rich.page.click('#app-confirm-ok');
  await waitForToast(rich.page, (t) => t.text === 'Invitation canceled' && isSuccess(t));
  await rich.page.waitForSelector('#oot-invite .inv-row[data-state="revoked"]');
  await rich.page.click('#oot-invite .inv-close');
  const valid = await inviteLink(rich.page);
  await rich.page.click('#oot-invite .inv-close');

  // Canceled link.
  const pat = await phone('OB3-pat');
  await pat.page.goto(canceled);
  await waitOnb(pat.page, 'invite-revoked');
  assert.match(await cardText(pat.page), /This invitation was canceled It was for Out of Time\. Ask Rich Rocker to send you a new invitation link\./);
  // Expired: the same valid link opened 8 days later (page clock moved ahead).
  const late = await phone('OB3-late', { clock: Date.now() + 8 * 24 * 3600 * 1000 });
  await late.page.goto(valid);
  await waitOnb(late.page, 'invite-expired');
  await late.page.click('#oot-onboard .onb-help summary');
  assert.match(await cardText(late.page), /This invitation has expired.*Ask Rich Rocker to send you a new invitation link\..*Why did this happen\? Each invitation link works once, for one person, within 7 days, and a bandleader can cancel one at any time/);
  await shot(late.page, 'ob3-expired');
  await late.ctx.close();

  // Pat creates an account first (no band), then opens the valid invitation while signed in.
  await pat.page.click('#oot-onboard .onb-mine');
  await waitOnb(pat.page, 'welcome');
  await pat.page.click('#oot-onboard .onb-go-create');
  await createAccount(pat.page, 'Pat Bass', 'pat@example.test');
  await waitOnb(pat.page, 'create-band');
  await pat.page.goto(valid);
  await waitOnb(pat.page, 'join');
  assert.match(await cardText(pat.page), /Join Out of Time\? Invited by Rich Rocker\. You're signed in as pat@example\.test\./);
  // Interrupted join: tap Join and close the phone immediately.
  await pat.page.click('#oot-onboard .onb-join');
  await pat.page.close();
  // Reopen the same link: either the join landed (straight to the band) or it didn't (Join again).
  const retry = await pat.ctx.newPage();
  await retry.goto(valid);
  await retry.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && (o.style.display === 'none' || o.getAttribute('data-onb') === 'join'); }, null, { timeout: 15000 });
  if ((await onb(retry)) === 'join') { await retry.click('#oot-onboard .onb-join'); await waitOnb(retry, 'none'); }
  await retry.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Out of Time', null, { timeout: 15000 });
  // And once more, already a member: straight in, nothing new written.
  const third = await pat.ctx.newPage();
  await third.goto(valid);
  await third.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Out of Time', null, { timeout: 15000 });
  const docs = (await bandDocs())['Out of Time'];
  assert.deepEqual(docs.memberships.sort(), [['Pat Bass', 'member'], ['Rich Rocker', 'owner']], 'one membership for Pat');
  assert.equal(docs.roster, 2, 'one roster profile for Pat');
  for (const s of [rich, pat]) await s.ctx.close();
});

test('OB4 someone in two bands reopens into the band last opened, gets a chooser from Switch, can switch bands from the menu, and signing out returns to the welcome screen', async () => {
  await resetEmulators();
  const rich = await phone('OB4-rich');
  await startBand(rich, 'Rich Rocker', 'rich@example.test', 'Out of Time');
  const mary = await phone('OB4-mary');
  await startBand(mary, 'Mary Maverick', 'mary@example.test', 'Mary and the Mavericks');
  const link = await inviteLink(mary.page);
  // Rich joins Mary's band too (signed in already on his phone).
  await rich.page.goto(link);
  await waitOnb(rich.page, 'join');
  await rich.page.click('#oot-onboard .onb-join');
  await rich.page.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Mary and the Mavericks', null, { timeout: 15000 });
  // REOPEN-LAST-BAND (Dec 24): reopening in two bands goes straight back into the band last opened (Mary's), no chooser.
  const p2 = await rich.ctx.newPage();
  await p2.goto(appUrl());
  await p2.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Mary and the Mavericks', null, { timeout: 20000 });
  assert.equal(await p2.evaluate(() => { const o = document.getElementById('oot-onboard'); return !!o && o.style.display !== 'none'; }), false, 'no "Choose a band" on reopening');
  // The Switch pill still opens the chooser.
  await p2.click('#oot-band-bar .bb-switch');
  await waitOnb(p2, 'choose-band');
  // ONB-BRANDED: each band carries its mark (its initials until it has a logo).
  assert.match(await cardText(p2), /Choose a band You're in 2 bands\. MM Mary and the Mavericks Musician · last opened OT Out of Time Owner/);
  await shot(p2, 'ob4-chooser');
  await p2.locator('#oot-onboard .onb-band', { hasText: 'Out of Time' }).click();
  await p2.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Out of Time', null, { timeout: 15000 });
  // Reopen again: now Out of Time, the band just picked.
  const p3 = await rich.ctx.newPage();
  await p3.goto(appUrl());
  await p3.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Out of Time', null, { timeout: 20000 });
  // A last band this account no longer has (e.g. removed from it on another phone) → Choose a band.
  // SHORTCUT (named): the phone's remembered band is set to one Rich isn't in through page.evaluate, standing in for a removal.
  await p3.evaluate(() => localStorage.setItem('oot_last_band', 'a-band-rich-left-xxxx'));
  await p3.goto(appUrl());
  await waitOnb(p3, 'choose-band');
  await p3.locator('#oot-onboard .onb-band', { hasText: 'Out of Time' }).click();
  await p3.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Out of Time', null, { timeout: 15000 });
  await p3.close();
  // Home ⋮ → Your bands → Mary's band; Out of Time's setlists/roster leave the screen.
  await p2.click('#home-menu-btn');
  await p2.locator('button', { hasText: 'Your bands' }).click();
  await waitOnb(p2, 'choose-band');
  await p2.locator('#oot-onboard .onb-band', { hasText: 'Mary and the Mavericks' }).click();
  await p2.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Mary and the Mavericks', null, { timeout: 15000 });
  await p2.click('#tb-band');
  await p2.waitForFunction(() => /Mary Maverick/.test(document.getElementById('sc-band').innerText), null, { timeout: 15000 });
  // Sign out → welcome.
  await p2.click('#tb-home');
  await p2.click('#home-menu-btn');
  await p2.locator('button', { hasText: 'Sign out' }).click();
  await p2.click('#app-confirm-ok');
  await waitOnb(p2, 'welcome');
  await onlyBandData(p2, 'OB4');
  for (const s of [rich, mary]) await s.ctx.close();
});

// CREATE-BAND-SILENT (Dec 30). SHORTCUTS: the extra membership lookup is made to fail, and creating the band is held back
// 8 seconds, both from the page (a weak signal at just that moment can't be produced by hand).
test('OB6 on a weak signal: Create my band and Join band open the band without a second lookup, and a slow one says it is still working', async () => {
  await resetEmulators();
  const lookupFails = (page) => page.evaluate(() => { window.OOT_BAND_SETUP.getMembership = () => Promise.reject(Object.assign(new Error('offline'), { code: 'unavailable' })); });
  const quinn = await phone('OB6-quinn'), q = quinn.page;
  await q.goto(appUrl());
  await waitOnb(q, 'welcome'); await q.click('#oot-onboard .onb-go-create');
  await waitOnb(q, 'create-account'); await createAccount(q, 'Quinn Vale', 'quinn@example.test');
  await waitOnb(q, 'create-band');
  await lookupFails(q);
  await q.evaluate(() => { const real = window.OOT_BAND_SETUP.createBand; window.OOT_BAND_SETUP.createBand = (d, o) => new Promise((r) => setTimeout(r, 8000)).then(() => real(d, o)); });
  await q.fill('#oot-onboard .onb-band-name', 'Weak Signal Trio');
  await q.click('#oot-onboard .onb-create-band');
  await q.waitForSelector('#oot-onboard .onb-slow', { timeout: 7500 });
  assert.match(await cardText(q), /Still working on it\. Your signal may be weak, so keep this screen open\./);
  await shot(q, 'ob6-still-working');
  await waitOnb(q, 'none', 20000);
  await q.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Weak Signal Trio', null, { timeout: 15000 });
  assert.equal(Object.keys(await listDocs(testEnv, 'bands')).length, 1, 'one band, not two');

  const link = await q.evaluate(() => window.OOT_BAND_SETUP.createInvite(db, { bandId: _ootBandIdNow(), bandName: 'Weak Signal Trio', inviterName: 'Quinn Vale', memberId: String(ME), href: location.href }).then((r) => r.link));   // SHORTCUT: the invitation screen has its own tests
  const remy = await phone('OB6-remy'), r = remy.page;
  await r.goto(link);
  await waitOnb(r, 'invite'); await r.click('#oot-onboard .onb-go-create');
  await waitOnb(r, 'create-account'); await createAccount(r, 'Remy Fox', 'remy@example.test');
  await waitOnb(r, 'join');
  await lookupFails(r);
  await r.click('#oot-onboard .onb-join');
  await waitOnb(r, 'none');
  await r.waitForFunction(() => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === 'Weak Signal Trio', null, { timeout: 15000 });
  await quinn.ctx.close(); await remy.ctx.close();
});

test('OL1 legacy (r968): without accounts the name picker and shared data are unchanged', async () => {
  await resetEmulators();
  const s = await newMusicianPage('OL1-legacy', server.origin);
  await s.page.addInitScript(() => { try { localStorage.removeItem('oot_me'); localStorage.removeItem('oot_me_id'); } catch (e) {} });
  await s.page.goto(server.origin + '/');
  await s.page.waitForSelector('#name-picker-overlay', { state: 'visible', timeout: 15000 });
  assert.equal(await s.page.$('#oot-onboard'), null, 'no onboarding in r968');
  assert.match(await s.page.evaluate(() => document.getElementById('name-picker-overlay').innerText), /Jim Loughrie/);
  await s.ctx.close();
});

test('OB5 whole run: no production traffic, no unexpected hosts, no page errors', () => {
  assertCleanRun({ allowLegacyPush: ['OL1'] });
});
