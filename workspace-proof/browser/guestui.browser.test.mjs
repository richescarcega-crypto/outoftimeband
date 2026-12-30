// Browser story GUEST-UI (Dec 13, from the guest probe): a sub made a Guest is offered only what the rules let a guest
// do. Before: Rosa's phone showed a $0 Pay tab with + New pay entry, + Add new song, + Add setlist, New rehearsal
// proposal and the band's contacts, and each would have failed or shown nothing. Now each is hidden from the one
// permissions table (js/oot-band-access.js PERMISSIONS, kept in step with the rules by U-GUEST), and a musician still
// sees all of them. Rosa stays payable: Pat's Split gig pay still lists Rosa, under + Add a sub who played.
// Fictional band, emulators only. Shortcuts a customer can't take: the band and its gig are set up off camera
// (harborStreet, addGig); Rosa joins by invite link off camera (J.join); clocks are set by an init script.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { lesson, flat, harborStreet, clockScript, CLOCK, CAST, CTX2, BAND } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('sub-gig', { v2: true });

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

/** What a phone offers, read off the screen the way a person sees it (visible only). */
async function offers(page) {
  const vis = (sel) => page.locator(sel).evaluateAll((els) => els.filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed')
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
    .map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim()).filter(Boolean));
  const sheet = async (tab, ready, menuBtn, sheetSel) => {
    await page.click('#tb-' + tab); await page.waitForSelector(ready);
    await page.click(menuBtn); await page.waitForSelector(sheetSel + ' .songs-sheet-btn');
    const items = await vis(sheetSel + ' .songs-sheet-btn .songs-sheet-btn-label');
    await page.locator(sheetSel + ' .songs-sheet-x').first().click();
    await page.waitForSelector(sheetSel, { state: 'detached', timeout: 5000 }).catch(() => {});
    return items;
  };
  const o = {};
  o.tabs = (await vis('#tabs .tb')).map((t) => t.replace(/^\S+\s/, ''));
  o.songsMenu = await sheet('songs', '#sc-songs.on', '#songs-menu-btn', '#songs-action-sheet');
  o.songsAdd = await page.locator('#sc-songs .oot-first-song').isVisible().catch(() => false);
  o.setsMenu = await sheet('sets', '#sc-sets.on', '#setlists-menu-btn', '#setlists-action-sheet');
  o.setsAdd = await page.locator('#sc-sets .oot-first-setlist, #sc-sets .nsl-add').first().isVisible().catch(() => false);
  await page.click('#tb-cal'); await page.waitForSelector('#sc-cal.on #cal-viewbar .cal-more');
  await page.click('#cal-viewbar .cal-more'); await page.waitForSelector('#cal-action-sheet .songs-sheet-btn');
  o.calMenu = await vis('#cal-action-sheet .songs-sheet-btn .songs-sheet-btn-label');
  await page.locator('#cal-action-sheet .songs-sheet-x').click();
  await page.waitForSelector('#cal-more-menu', { state: 'detached', timeout: 5000 });
  o.matesMenu = await sheet('band', '#sc-band.on #ml [data-mid]', '#band-roster-menu-btn', '#band-roster-action-sheet');
  o.contacts = await page.locator('#contacts-pill').isVisible();
  // SUB-PHOTO: every place a person is offered their own profile photo.
  o.photoCard = await page.locator('#sc-band #ml button:has-text("Add photo")').first().isVisible().catch(() => false);
  const mine = page.locator('#ml .mc', { hasText: o.me = await page.evaluate(() => (members.find((m) => String(m.id) === String(ME)) || {}).name) }).first();
  await mine.locator('.band-member-photo-tap').click(); await page.waitForSelector('#oot-portrait-view');
  o.photoView = flat(await page.innerText('#oot-portrait-view')); await page.locator('#oot-portrait-view .pv-close').first().click();
  await page.click('#tb-home'); await page.click('#home-menu-btn'); await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
  await page.waitForSelector('#oot-help .hlp-list'); if (await page.getAttribute('#hlp-t-start', 'aria-expanded') !== 'true') await page.click('#hlp-t-start');
  o.steps = await page.$$eval('#hlp-p-start .hlp-item b', (bs) => bs.map((b) => b.textContent)); await page.click('#oot-help .hlp-close');
  await page.evaluate(() => 0); await page.waitForTimeout(300);
  return o;
}

test('GUEST-UI a guest is offered only what a guest may do; a musician keeps everything; the guest stays payable', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const init = clockScript(CLOCK);
  const pat = await J.phone('GUI-pat', [], L.INIT, CTX2), p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const sam = await J.phone('GUI-sam', [], L.INIT, CTX2), sp = sam.page;
  const rosa = await J.phone('GUI-rosa', [], L.INIT, CTX2), rp = rosa.page;
  await harborStreet(J, pat, sam, { init });
  await J.addGig(p, { months: 0, day: 19, name: 'Lighthouse Winter Dance', venue: 'Lighthouse Pavilion', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.join(rosa, await J.inviteLink(p), CAST.rosa.name, CAST.rosa.email, BAND);

  // Rosa as a Musician first: the controls are there (the "before" a guest used to see).
  await rp.waitForSelector('#tabs #tb-pay', { state: 'visible' });
  // Pat makes Rosa a Guest (Mates → Rosa's ⋮ → Change role → Guest), while Rosa's app is open.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const rosaRow = p.locator('#ml [data-mid]', { hasText: CAST.rosa.name }).first();
  await rosaRow.locator('.oot-pop-kebab').click();
  await p.locator('.cal-ev-menu .mbr-role-item').click();
  await p.locator('#oot-roles .roles-row', { hasText: CAST.rosa.name }).locator('.roles-set[data-role="guest"]').click();
  await J.closeOverlays(p);
  await rp.waitForFunction(() => /Guest/.test((document.querySelector('#oot-band-bar .bb-role') || {}).textContent || ''), null, { timeout: 20000 });
  // Live: the Pay tab goes without a reload.
  await rp.waitForSelector('#tabs #tb-pay', { state: 'hidden', timeout: 10000 });

  const guest = await offers(rp);
  console.log('[GUEST-UI guest]', JSON.stringify(guest));
  assert.deepEqual(guest.tabs, ['Home', 'Calendar', 'Songs', 'Setlists', 'Chat', 'Mates'], 'no Pay tab for a guest');
  assert.ok(!guest.songsMenu.includes('Add new song') && !guest.songsMenu.includes('Import or paste songs'), 'no adding songs: ' + guest.songsMenu);
  assert.equal(guest.songsAdd, false, 'the empty song list offers no + Add new song');
  // Songs is behind Mates now: its text, not its rendering.
  assert.equal(flat(await rp.locator('#sc-songs [data-library-state="empty"]').textContent()), "No songs yet. The band's songs show here once a bandmate adds them.");
  assert.ok(!guest.setsMenu.includes('Add setlist'), 'no Add setlist in Setlists ⋮: ' + guest.setsMenu);
  assert.equal(guest.setsAdd, false, 'no + Add setlist on the Setlists screen');
  assert.deepEqual(guest.calMenu, ['Share band schedule', 'Lessons for this tab', 'Send feedback'], 'Calendar ⋮ has no rehearsal proposals for a guest');   // request 277: Send feedback in every band
  assert.equal(guest.contacts, false, 'no band contacts for a guest');
  assert.ok(!guest.matesMenu.includes('Share contacts'), 'no Share contacts: ' + guest.matesMenu);
  assert.ok(guest.matesMenu.includes('How to pay me'), 'a sub can still say how to be paid (Mates ⋮ → How to pay me)');

  // SUB-PHOTO (Dec 29): the rules refuse a guest's new photo, so nothing offers one (it used to fail on Save).
  assert.equal(guest.photoCard, false, 'no Add photo card for a guest');
  assert.ok(!guest.matesMenu.includes('My profile photo'), 'no My profile photo: ' + guest.matesMenu);
  assert.match(guest.photoView, /Subs show by name and initials here/); assert.doesNotMatch(guest.photoView, /Add my profile photo|until you add one/);
  assert.ok(!guest.steps.includes('Add your profile photo'), 'not one of a guest\'s first steps: ' + guest.steps);

  const musician = await offers(sp);
  console.log('[GUEST-UI musician]', JSON.stringify(musician));
  assert.deepEqual(musician.tabs, ['Home', 'Calendar', 'Songs', 'Setlists', 'Chat', 'Mates', 'Pay'], 'a musician keeps Pay');
  assert.ok(musician.songsMenu.includes('Add new song') && musician.songsMenu.includes('Import or paste songs'), 'a musician adds songs');
  // SETLIST-MEMBER-EDIT: a new band keeps setlists to owners and admins (Setlists ⋮ → Who can change setlists).
  assert.ok(!musician.setsMenu.includes('Add setlist'), 'a musician adds setlists only when the band allows it: ' + musician.setsMenu);
  // GIG-OFFER-ANY-MEMBER (Dec 25): a musician sends gig offers too (a guest doesn't: guest.calMenu above).
  // CAL-MENU-ONE-ROW (Dec 26): one row each; + New proposal and + New gig offer top their lists.
  assert.deepEqual(musician.calMenu, ['Rehearsal proposals', 'Gig offers', 'Share band schedule', 'Lessons for this tab', 'Send feedback']);   // request 277
  assert.equal(musician.contacts, true, 'a musician sees the band contacts');
  assert.ok(musician.matesMenu.includes('Share contacts'));
  assert.ok(musician.matesMenu.includes('My profile photo') && musician.steps.includes('Add your profile photo'), 'a musician keeps their photo');

  // SUB-MATE-NOTSET (Dec 30): Pat has a phone number saved. A bandmate sees it; a sub is told it isn't shared, not "Not set".
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml [data-mid]', { hasText: CAST.pat.name }).first().locator('.oot-pop-kebab').click();
  await p.click('.cal-ev-menu .mbr-contact'); await p.waitForSelector('#oot-mbr-contact .mc-ph');
  await p.locator('#oot-mbr-contact .mc-ph').pressSequentially('3105550151');
  await p.click('#oot-mbr-contact .mc-save'); await p.waitForSelector('#oot-mbr-contact', { state: 'detached' });
  const card = async (page, name) => {
    await J.openTab(page, 'band', '#band-roster-menu-btn');
    const row = page.locator('#ml [data-mid]', { hasText: name }).first();
    await row.getByText(name, { exact: true }).first().click(); await page.waitForTimeout(500);
    return page.locator('#ml .mc', { hasText: name }).first();   // the whole card: the details sit under the name row
  };
  const samSees = await card(sp, CAST.pat.name);
  await samSees.locator('a.mbr-tel').waitFor({ timeout: 15000 });
  assert.equal(await samSees.locator('.mbr-noread').count(), 0, 'a musician gets the number, not the note');
  const rosaSees = await card(rp, CAST.pat.name);
  await rosaSees.locator('.mbr-noread').waitFor({ timeout: 5000 });
  const patCard = flat(await rosaSees.innerText());
  assert.match(patCard, /Phone and email are shared with band members, not with subs\./);
  assert.doesNotMatch(patCard, /Not set|555-0151/);
  if (process.env.GUI_SHOTS) await rp.screenshot({ path: process.env.GUI_SHOTS + '/sub-card-dark.png' });
  // Light mode as a person turns it on: Home ⋮ → Display mode → Light, then back to Mates. Names and the note stay readable.
  await J.openTab(rp, 'home', '#home-menu-btn'); await rp.click('#home-menu-btn');
  await rp.locator('#home-menu-popup button', { hasText: 'Display mode' }).click();
  await rp.click('#mode-btn');
  await rp.locator('#display-mode-modal.on [onclick*="clM"]').first().click();
  await J.openTab(rp, 'band', '#band-roster-menu-btn'); await rp.waitForTimeout(500);
  if (!await rp.locator('#ml .mbr-noread').isVisible().catch(() => false)) await card(rp, CAST.pat.name);
  const inks = await rp.evaluate(() => [...document.querySelectorAll('#ml .mbr-noread')].map((e) => getComputedStyle(e).color).concat(getComputedStyle([...document.querySelectorAll('#ml .mc *')].find((e) => !e.children.length && e.textContent.trim() === 'Pat Rivera')).color));
  if (process.env.GUI_SHOTS) await rp.screenshot({ path: process.env.GUI_SHOTS + '/sub-card-light.png' });
  for (const c of inks) assert.ok(c.match(/\d+/g).slice(0, 3).reduce((a, b) => a + Number(b), 0) < 360, 'dark ink on the light cards: ' + inks.join(' / '));
  const own = flat(await (await card(rp, CAST.rosa.name)).innerText());
  assert.doesNotMatch(own, /shared with band members/, 'a sub still sees their own details: ' + own);

  // Rosa is still payable: Pat's Split gig pay lists her as a guest.
  await J.openTab(p, 'pay', '#pay-menu-btn');
  await p.click('#sc-pay button.ab');
  await p.click('#pay-more .pay-new-split');
  await p.click('#pay-split .psx-change');
  // SUB-PICK (Dec 15): a guest isn't a row of their own; Pat picks Rosa under + Add a sub who played.
  await p.click('#pay-split .psx-addsub');
  await p.locator('#pay-split .psx-pickone', { hasText: CAST.rosa.name }).click();
  const rosaPay = p.locator('#pay-split .psx-p', { hasText: CAST.rosa.name });
  await rosaPay.waitFor({ state: 'visible' });
  assert.match(flat(await rosaPay.innerText()), /^Rosa Diaz \(sub\)/, 'the guest is in the split, payable by Pat');

  // Pictures for the decision (GUEST_UI_SHOTS=<dir>): A is what ships (no Pay tab); B is a MOCK of the alternative
  // ("Pay is for band members" behind a Pay tab), drawn through page.evaluate only for the comparison.
  if (process.env.GUEST_UI_SHOTS) {
    const dir = process.env.GUEST_UI_SHOTS;
    await rp.click('#tb-home'); await rp.waitForTimeout(1200);
    await rp.screenshot({ path: dir + '/A-no-pay-tab.png' });
    await rp.evaluate(() => {   // MOCK, not app code
      document.body.removeAttribute('data-cant');
      document.querySelectorAll('.sc').forEach((x) => x.classList.remove('on')); document.querySelectorAll('.tb').forEach((x) => x.classList.remove('on'));
      const sc = document.getElementById('sc-pay'); sc.classList.add('on'); document.getElementById('tb-pay').classList.add('on');
      const body = sc.querySelector('#pay-hero') ? sc.querySelector('#pay-hero').nextElementSibling : sc;
      const box = document.createElement('div'); box.className = 'oot-first';
      box.innerHTML = '<b>Pay is for band members.</b> Your bandleader pays you for the gigs you play. To say how you like to be paid, open Mates ⋮ → How to pay me.';
      Array.from(sc.children).forEach((c) => { if (c.id !== 'pay-hero') c.style.display = 'none'; });
      sc.appendChild(box);
    });
    await rp.waitForTimeout(500);
    await rp.screenshot({ path: dir + '/B-mock-pay-empty-state.png' });
  }
});
