// Browser story INVITE-ONCE (Rich, Dec 13): an invitation link works once, for one person. Two phones open the same
// link; the first to join gets in, and the second is told plainly the link has been used and to ask for a new one.
//
// The whole task, from nothing: Pat signs up and starts a band (no seeded users, roles or records). Mates ⋮ → Invite a
// musician → "Lee Park, keys" → Create invitation link. The sheet says the link works once, for one person. Lee Park
// and Lee Chen (who was texted the link by mistake) both open it and make accounts, so both phones sit on "Join
// <band>?". Lee Park taps Join band and is in. Lee Chen then taps Join band and gets "This invitation has already been
// used": no band, no Home. A third phone opening the link afterwards sees the same screen before making an account.
// Pat's Invitations list shows the link Accepted by Lee Park, with nothing left to cancel.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for staging; emulator accounts; a fictional band;
//   - phones are emulated (Galaxy width: 412×915 CSS px, 2×, touch);
//   - the invitation link is handed from Pat's phone to the others by the test (a person would text it);
//   - the stored invitation and memberships are read back with the rules switched off (testEnv), to check what was
//     written, and each joiner's account id is read from their phone with page.evaluate.
//   - INVITE-KEEP signs Dana out at the end with page.evaluate (_ootAccountSignOut, what the menu runs), and reads
//     localStorage to show nothing is left on the phone.
// Screenshots (dark) go to OOT_INVITE_ONCE_SHOTS when set.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys, openInvite } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Fictional Low Tide Revue';
const SHOTS = process.env.OOT_INVITE_ONCE_SHOTS || '';
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();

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

async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
async function readDoc(p) { let out; await testEnv.withSecurityRulesDisabled(async (ctx) => { const d = await ctx.firestore().doc(p).get(); out = d.exists ? d.data() : null; }); return out; }
/** Opens the link on a new phone, makes an account, and stops on "Join <band>?" without tapping Join band. */
async function toJoinScreen(s, link, name, email) {
  await s.page.goto(link);
  await J.waitOnb(s.page, 'invite');
  await s.page.click('#oot-onboard .onb-go-create');
  await J.waitOnb(s.page, 'create-account');
  await J.createAccount(s.page, name, email);
  await J.waitOnb(s.page, 'join');
}
const USED_TITLE = 'This invitation has already been used';
const USED_BODY = `It was for ${BAND}, and someone has joined with it. Ask your bandleader for a new link.`;

test('INVITE-ONCE two phones open one link: the first joins; the second is told it was used and to ask for a new one', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('INVONCE-pat', [], null, GALAXY);
  const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);

  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p);
  await p.waitForSelector('#oot-invite .inv-create');
  await p.fill('#oot-invite .inv-for', 'Lee Park, keys');
  await p.click('#oot-invite .inv-create');
  await p.waitForSelector('#oot-invite .inv-link');
  const link = await p.inputValue('#oot-invite .inv-link');
  // The sheet says so before it's sent.
  assert.match(flat(await p.innerText('#oot-invite')), /It works once, for one person, so send it only to the bandmate it's for\./);
  await shot(p, '1-pat-link');
  await p.click('#oot-invite .inv-close');
  const [bandId, token] = new URL(link).searchParams.get('join').split('.');

  // Both Lees open the link and make accounts; both phones are on "Join Fictional Low Tide Revue?".
  const park = await J.phone('INVONCE-park', [], null, GALAXY);
  const chen = await J.phone('INVONCE-chen', [], null, GALAXY);
  await toJoinScreen(park, link, 'Lee Park', 'lee.park@example.test');
  await toJoinScreen(chen, link, 'Lee Chen', 'lee.chen@example.test');
  await shot(chen.page, '2-chen-join-screen');

  // Lee Park joins first.
  await park.page.click('#oot-onboard .onb-join');
  await J.waitOnb(park.page, 'none');
  await waitForToast(park.page, (t) => t.text === `You joined ${BAND}.`, 15000);
  await J.homeShows(park.page, BAND);
  const uidPark = await park.page.evaluate(() => firebase.auth().currentUser.uid);   // page.evaluate, for the check below
  const inv = await readDoc(`bands/${bandId}/invites/${token}`);
  assert.equal(inv.status, 'accepted', 'joining marks the link used, in the same write');
  assert.equal(inv.acceptedBy, uidPark);

  // Lee Chen taps Join band on the same link: refused, with the plain used-link screen.
  await chen.page.click('#oot-onboard .onb-join');
  await J.waitOnb(chen.page, 'invite-used');
  const card = chen.page.locator('#oot-onboard');
  assert.equal(flat(await card.locator('.onb-title').innerText()), USED_TITLE);
  assert.equal(flat(await card.locator('p.onb-muted').first().innerText()), USED_BODY);
  await shot(chen.page, '3-chen-used');
  const uidChen = await chen.page.evaluate(() => firebase.auth().currentUser.uid);   // page.evaluate, for the check below
  assert.equal(await readDoc(`bands/${bandId}/memberships/${uidChen}`), null, 'Lee Chen is not in the band');
  assert.equal((await readDoc(`bands/${bandId}/invites/${token}`)).acceptedBy, uidPark, 'still Lee Park\'s');
  // Go to my bands: Lee Chen has none, so the app offers to start or join one, not this band.
  await chen.page.click('#oot-onboard .onb-mine');
  await chen.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && !/^invite/.test(o.getAttribute('data-onb')); }, null, { timeout: 15000 });
  assert.notEqual(await chen.page.evaluate(() => document.body.getAttribute('data-band-role')), 'member');

  // A third phone opening the link later sees the used screen straight away, before making an account.
  const late = await J.phone('INVONCE-late', [], null, GALAXY);
  await late.page.goto(link);
  await J.waitOnb(late.page, 'invite-used');
  assert.equal(flat(await late.page.locator('#oot-onboard p.onb-muted').first().innerText()), USED_BODY);

  // Pat: the invitation is Accepted by Lee Park, with no Cancel invitation on it.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p);
  const acc = p.locator('#oot-invite .inv-row[data-status="accepted"]');
  await acc.waitFor();
  assert.match(flat(await acc.innerText()), /^Accepted by Lee Park · .*for Lee Park, keys/);
  assert.equal(await acc.locator('.inv-revoke').count(), 0);
  await p.waitForFunction(() => /Lee Park/.test(document.querySelector('#sc-band').innerText), null, { timeout: 15000 });
  assert.doesNotMatch(await p.innerText('#sc-band'), /Lee Chen/);

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await park.ctx.close(); await chen.ctx.close(); await late.ctx.close();
});

// REJOIN-REMOVED (Dec 13), on phones: accounts that already have a membership in the band.
// (a) Jo is removed (her membership stays, marked removed), then sent a new link: Join band brings her back as a
//     musician, "Welcome back to <band>.", and the link is used. (b) Rosa joined as a sub; a musician's link opened on
//     her phone offers Join band, and she becomes a musician, "You're now a musician in <band>.". Removal keeps the
//     membership, so (c), a former member, is the same case as (a).
// Shortcuts as above (links handed over by the test; stored records read with the rules off; account ids read with
// page.evaluate).
test('REJOIN-REMOVED a removed musician comes back, and a sub becomes a musician, with a new link', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('INVONCE2-pat', [], null, GALAXY);
  const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const newLink = async (forName, sub) => {
    await J.openTab(p, 'band', '#band-roster-menu-btn');
    await openInvite(p);
    await p.waitForSelector('#oot-invite .inv-create');
    await p.fill('#oot-invite .inv-for', forName);
    if (sub) await p.click('#oot-invite .inv-role[data-v="guest"]');
    await p.click('#oot-invite .inv-create');
    await p.waitForSelector('#oot-invite .inv-link');
    const l = await p.inputValue('#oot-invite .inv-link');
    await p.click('#oot-invite .inv-close');
    return l;
  };
  const tokenOf = (l) => new URL(l).searchParams.get('join').split('.');
  const mates = () => p.innerText('#ml');

  // Jo joins, then Pat removes her (Mates: Jo's ⋮ → Remove from band → Remove).
  const jo = await J.phone('INVONCE2-jo', [], null, GALAXY);
  await J.join(jo, await newLink('Jo Marsh, keys'), 'Jo Marsh', 'jo@example.test', BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const joRow = p.locator('#ml [data-mid]', { hasText: 'Jo Marsh' }).first();
  await joRow.waitFor();
  await joRow.locator('.oot-pop-kebab').click();
  await p.locator('.cal-ev-menu .mbr-remove').click();
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => /^Jo Marsh removed from/.test(t.text), 15000);
  await p.waitForFunction(() => !/Jo Marsh/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  // (a) A new link for Jo, opened on her phone (still signed in): Join band → back in, as a musician.
  const again = await newLink('Jo Marsh, keys');
  const [bandId, tokAgain] = tokenOf(again);
  await jo.page.goto(again);
  await J.waitOnb(jo.page, 'join');
  await shot(jo.page, '4-jo-join-again');
  await jo.page.click('#oot-onboard .onb-join');
  await J.waitOnb(jo.page, 'none');
  await waitForToast(jo.page, (t) => t.text === `Welcome back to ${BAND}.`, 15000);
  await J.homeShows(jo.page, BAND);
  assert.equal(await jo.page.evaluate(() => document.body.getAttribute('data-band-role')), 'member');
  const uidJo = await jo.page.evaluate(() => firebase.auth().currentUser.uid);   // page.evaluate, for the check below
  assert.equal((await readDoc(`bands/${bandId}/memberships/${uidJo}`)).status, 'active');
  assert.equal((await readDoc(`bands/${bandId}/invites/${tokAgain}`)).acceptedBy, uidJo, 'the link is used, by Jo');
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForFunction(() => /Jo Marsh/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });

  // (b) Rosa joins as a sub; then a musician's link opened on her phone: Join band → a musician.
  const rosa = await J.phone('INVONCE2-rosa', [], null, GALAXY);
  await J.join(rosa, await newLink('Rosa Diaz, sub', true), 'Rosa Diaz', 'rosa@example.test', BAND);
  assert.equal(await rosa.page.evaluate(() => document.body.getAttribute('data-band-role')), 'guest');
  const mus = await newLink('Rosa Diaz, keys');
  const [, tokMus] = tokenOf(mus);
  await rosa.page.goto(mus);
  await J.waitOnb(rosa.page, 'join');
  await rosa.page.click('#oot-onboard .onb-join');
  await J.waitOnb(rosa.page, 'none');
  await waitForToast(rosa.page, (t) => t.text === `You're now a musician in ${BAND}.`, 15000);
  await J.homeShows(rosa.page, BAND);
  assert.equal(await rosa.page.evaluate(() => document.body.getAttribute('data-band-role')), 'member');
  const uidRosa = await rosa.page.evaluate(() => firebase.auth().currentUser.uid);   // page.evaluate, for the check below
  assert.equal((await readDoc(`bands/${bandId}/members/${uidRosa}`)).role, 'member', 'her bandmates see Musician too');
  assert.equal((await readDoc(`bands/${bandId}/invites/${tokMus}`)).acceptedBy, uidRosa);
  // Pat's Invitations: both of Jo's links read Accepted by Jo Marsh (the first one too, after her rejoin).
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p);
  await p.locator('#oot-invite .inv-row[data-status="accepted"]').first().waitFor();
  const acc = await p.locator('#oot-invite .inv-row[data-status="accepted"]').allInnerTexts();
  assert.equal(acc.filter((t) => /^Accepted by Jo Marsh/.test(t)).length, 2, acc.join(' | '));
  assert.equal(await p.locator('#oot-invite .inv-row[data-status="accepted"]').filter({ hasText: /^Accepted by\s*·/ }).count(), 0, 'no row without a name');

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await jo.ctx.close(); await rosa.ctx.close();
});

// INVITE-LOST-ON-SIGNUP (beta plan, Dec 20; seen on a real Galaxy Dec 16). Dana's phone is still signed in as Jo, who
// has a band of her own. Dana opens Pat's link, sees "You're signed in as jo@…", taps "Not you? Sign out", and without
// opening the link again makes her own account: she lands on "Join <band>?" and is in after one tap. No stray band.
// Then the phone forgets the invitation: Dana reloading goes to her band, and Jo signing back in isn't asked to join.
test('INVITE-KEEP an invitation survives "Not you? Sign out" and Create account: one tap joins, no second link', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('INVKEEP-pat', [], null, GALAXY);
  const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p);
  await p.waitForSelector('#oot-invite .inv-create');
  await p.fill('#oot-invite .inv-for', 'Dana Reyes, bass');
  await p.click('#oot-invite .inv-create');
  await p.waitForSelector('#oot-invite .inv-link');
  const link = await p.inputValue('#oot-invite .inv-link');
  await p.click('#oot-invite .inv-close');

  // The shared phone: Jo is signed in, with her own band.
  const shared = await J.phone('INVKEEP-shared', [], null, GALAXY);
  const s = shared.page;
  await J.startBand(shared, 'Jo Marsh', 'jo@example.test', 'Fictional Jo Trio');
  await s.goto(link);
  await J.waitOnb(s, 'join');
  assert.match(flat(await s.innerText('#oot-onboard')), /You're signed in as jo@example\.test/);
  await s.click('#oot-onboard .onb-signout');
  // After sign-out the page reloads and the address no longer holds the link, yet the invitation is still offered.
  await J.waitOnb(s, 'invite', 20000);
  assert.equal(new URL(s.url()).searchParams.get('join'), null, 'the address was cleared; the phone remembered it');
  assert.match(flat(await s.innerText('#oot-onboard')), new RegExp(BAND));
  await shot(s, 'keep-1-invite-after-signout');
  await s.click('#oot-onboard .onb-go-create');
  await J.waitOnb(s, 'create-account');
  assert.match(flat(await s.innerText('#oot-onboard')), new RegExp('To join ' + BAND));
  await J.createAccount(s, 'Dana Reyes', 'dana@example.test');
  await J.waitOnb(s, 'join');
  await s.click('#oot-onboard .onb-join');
  await J.waitOnb(s, 'none');
  await waitForToast(s, (t) => t.text === `You joined ${BAND}.`, 15000);
  await J.homeShows(s, BAND);
  await shot(s, 'keep-2-joined');

  // Forgotten once used: a reload opens Dana's band, not the invitation.
  await s.reload();
  await J.waitOnb(s, 'none', 20000);
  await J.homeShows(s, BAND);
  // Jo signs back in on the same phone: her own band, no invitation offered.
  await s.evaluate(() => _ootAccountSignOut());   // page.evaluate: the same sign-out the ⋮ menu runs (shortcut, named)
  await J.waitOnb(s, 'welcome', 20000);
  assert.equal(await s.evaluate(() => localStorage.getItem('oot_pending_join')), null, 'nothing left on the phone');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await shared.ctx.close();
});
