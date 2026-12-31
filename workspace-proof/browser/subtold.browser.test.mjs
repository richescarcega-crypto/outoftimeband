// SUB-NOT-TOLD (Dec 31): a sub isn't ticked under Who needs to know, a line under the names says so, and one tap tells them.
// Local emulators, fictional band. From the leader's tap to the sub's own phone, in all three places.
//   SUBT1 no sub, no line; Edit gig: tap Rosa, the notice is on Rosa's phone, Theo (another sub) gets none; then the gig
//         remembers Rosa in Change the gig and Publish; unticked once, the latest choice wins; Cancel gig asks again.
//   SUBT2 Change the gig, Publish and Cancel gig: a sub from another gig starts unticked in each; the tap reaches Rosa's
//         phone from each; a double tap on the line publishes nothing; a bandmate left off stays off, one who joined since is ticked.
// Shortcuts a customer can't take: accounts made on the emulator with `?accounts=1` (journeys.mjs) and links carried from
// phone to phone by the test; "Theo got nothing" is read on Theo's phone and also in the database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, assertCleanRun, gigMenu } from './app-page.mjs';
import { journeys, openInvite } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band', PHONE = { viewport: { width: 360, height: 780 } };
const flat = (t) => String(t).replace(/\s+/g, ' ').trim();
const ASK = (n) => `${n} is a sub and won’t get this notice. Playing this gig? Tap to tell them too.`;
const ASK_MANY = (...n) => 'These subs won’t get this notice. Tap anyone who’s playing this gig: ' + n.map((x) => '＋ ' + x).join(' ');

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

async function subLink(p) {
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p);
  await p.click('#oot-invite .inv-role[data-v="guest"]');
  await p.click('#oot-invite .inv-create');
  await p.waitForSelector('#oot-invite .inv-link');
  const link = await p.inputValue('#oot-invite .inv-link');
  await p.click('#oot-invite .inv-close');
  return link;
}
async function joins(leader, name, sub) {
  const s = await J.phone('SUBT-' + name, [], null, PHONE);
  await J.join(s, sub ? await subLink(leader) : await J.inviteLink(leader), name, name.split(' ')[0].toLowerCase() + '@example.test', BAND);
  await J.closeOverlays(leader);
  return s;
}
async function start() {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('SUBT-pat', [], null, PHONE);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  return pat;
}
const bandId = async () => { let id; await testEnv.withSecurityRulesDisabled(async (c) => { id = (await c.firestore().collection('bands').where('name', '==', BAND).get()).docs[0].id; }); return id; };
/** Who is ticked, by name. sel: the sheet; box: its tick boxes. */
const ticked = (p, sheet, box = '.gc-r') => p.$$eval(`${sheet} ${box}`, (cs) => cs.filter((c) => c.checked).map((c) => c.closest('label').innerText.replace(/\(guest\)/, '').trim()).sort());
const line = async (p, sheet) => flat((await p.locator(`${sheet} .ow-sub-ask`).allInnerTexts()).join(' | '));
const settled = (p, sel) => p.waitForFunction((s) => { const b = document.querySelector(s); return b && !b.disabled; }, sel, { timeout: 10000 });
async function openEdit(p, when, loadin) {
  await J.openGig(p, when);
  await gigMenu(p, 'Edit gig');
  await p.waitForSelector('#gig-detail-modal.on #gd-loadin');
  await p.fill('#gd-loadin', loadin); await p.locator('#gd-loadin').blur();
  await p.click('#r366-gig-save');
  await settled(p, '#oot-edit-review .er-save');
}
async function openChange(p, when, loadin) {
  await J.openGig(p, when);
  await gigMenu(p, loadin ? 'Send a gig change' : 'Cancel gig');
  await p.waitForSelector('#oot-gc .gc-r');
  if (loadin) await p.fill('#oot-gc .gc-f[data-k="loadin"]', loadin);
  await settled(p, '#oot-gc .gc-save');
}
async function openPublish(p, name) {
  await J.openTab(p, 'sets', '#sll .slc');
  const card = p.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first().click();
  await p.waitForSelector('#oot-pub .ow-count');
  await settled(p, '#oot-pub .pub-save');
}
async function addSetlist(p, name, gig) {
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', name);
  await p.selectOption('#r636-setlist-gig', await p.$$eval('#r636-setlist-gig option', (os, g) => os.find((o) => o.textContent.includes(g)).value, gig));
  await p.click('#r636-create-save');
  await waitForToast(p, (t) => t.text === 'Linked setlist created');
  await p.click('.setlist-edit-x-r886');
}
/** The notice, opened from Home on their own phone. */
async function hears(s, re) {
  await J.openTab(s.page, 'home', '#home-menu-btn');
  await s.page.waitForFunction((src) => new RegExp(src).test((document.getElementById('oot-home-notices') || {}).innerText || ''), re.source, { timeout: 20000 });
}
async function heardNothing(s, B, name) {
  const id = Object.entries(await listDocs(testEnv, `bands/${B}/members`)).find(([, m]) => m.name === name)[0];
  assert.deepEqual(Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`)).filter((n) => String(n.to) === id), [], name + ' has no notice');
  await J.openTab(s.page, 'home', '#home-menu-btn');
  assert.equal(await s.page.locator('#oot-band-bar .bb-bell b').count(), 0, name + '’s bell shows nothing');
  assert.doesNotMatch(await s.page.evaluate(() => (document.getElementById('oot-home-notices') || {}).innerText || ''), /Load-in|setlist|canceled/i);
}

test('SUBT1 Edit gig says who isn’t told; a tap tells Rosa, on Rosa’s phone; the gig remembers, and the latest choice wins', { timeout: 420000 }, async () => {
  const pat = await start(), p = pat.page, when = { months: 1, day: 12 };
  const sam = await joins(p, 'Sam Okafor');
  await J.addGig(p, { ...when, name: 'Winter Supper', venue: 'Harbor Hall', loadin: '5:30', settime: '8' });
  // No sub in the band: no line.
  await openChange(p, when, '5:15 PM');
  assert.equal(await line(p, '#oot-gc'), '');
  await p.click('#oot-gc .gc-close');
  const rosa = await joins(p, 'Rosa Vega', true), theo = await joins(p, 'Theo Marsh', true);
  const B = await bandId();

  // Edit gig → Save. Two subs, a button for each; after Rosa, the line is about Theo.
  await openEdit(p, when, '5:00');
  assert.deepEqual(await ticked(p, '#oot-edit-review', '.er-r'), ['Sam Okafor']);
  assert.match(await line(p, '#oot-edit-review'), new RegExp('^(' + ASK_MANY('Rosa Vega', 'Theo Marsh') + '|' + ASK_MANY('Theo Marsh', 'Rosa Vega') + ')$'));
  for (const b of await p.locator('#oot-edit-review .ow-sub-tell').all()) { const r = await b.boundingBox(); assert.ok(r.height >= 44 && r.x >= 0 && r.x + r.width <= 360, 'a full-size target, on screen: ' + JSON.stringify(r)); }
  // "Tell the band" off: nobody is told, so nobody is asked about.
  await p.uncheck('#oot-edit-review .er-tell');
  assert.equal(await p.locator('#oot-edit-review .ow-sub-ask').isVisible(), false);
  await p.check('#oot-edit-review .er-tell');
  await p.click('#oot-edit-review .ow-sub-tell[aria-label="Tell Rosa Vega too"]');
  assert.deepEqual(await ticked(p, '#oot-edit-review', '.er-r'), ['Rosa Vega', 'Sam Okafor']);
  assert.equal(await line(p, '#oot-edit-review'), ASK('Theo Marsh'));
  assert.equal(await p.innerText('#oot-edit-review .er-save'), 'Save and tell 2 bandmates');
  await p.click('#oot-edit-review .er-save');
  await waitForToast(p, (t) => /^Saved — 2 bandmates told/.test(t.text), 15000);
  await hears(rosa, /Load-in changed: 5:30 PM → 5:00 PM/);
  await hears(sam, /Load-in changed: 5:30 PM → 5:00 PM/);
  await heardNothing(theo, B, 'Theo Marsh');

  // The gig remembers Rosa: Change the gig, then its setlist.
  await openChange(p, when, '4:45 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Rosa Vega', 'Sam Okafor']);
  assert.equal(await line(p, '#oot-gc'), ASK('Theo Marsh'));
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Change saved — notice sent to 2/.test(t.text), 15000);
  await hears(rosa, /5:00 PM → 4:45 PM/);
  await addSetlist(p, 'Supper Set', 'Winter Supper');
  await openPublish(p, 'Supper Set');
  assert.deepEqual(await ticked(p, '#oot-pub'), ['Rosa Vega', 'Sam Okafor']);
  await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => /^Published revision 1 — sent to 2/.test(t.text), 15000);
  await hears(rosa, /New setlist: Supper Set/);

  // Unticked for one change: the line is back at once, and the next change starts without Rosa.
  await openChange(p, when, '4:30 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Rosa Vega', 'Sam Okafor'], 'a setlist keeps the gig’s sub');
  await p.locator('#oot-gc .gc-who', { hasText: 'Rosa Vega' }).locator('input').uncheck();
  assert.match(await line(p, '#oot-gc'), /^These subs won’t get this notice\./);
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Change saved — notice sent to 1/.test(t.text), 15000);
  await openEdit(p, when, '4:15');
  assert.deepEqual(await ticked(p, '#oot-edit-review', '.er-r'), ['Sam Okafor'], 'the latest choice wins');
  await p.click('#oot-edit-review .ow-sub-tell[aria-label="Tell Rosa Vega too"]');
  await p.click('#oot-edit-review .er-save');
  await waitForToast(p, (t) => /^Saved — 2 bandmates told/.test(t.text) , 15000);

  // Cancel gig: the gig's sub is ticked, the other one is asked about.
  await openChange(p, when, null);
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Rosa Vega', 'Sam Okafor']);
  assert.equal(await line(p, '#oot-gc'), ASK('Theo Marsh'));
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Gig canceled — notice sent to 2/.test(t.text), 15000);
  await hears(rosa, /Winter Supper is canceled/);
  await heardNothing(theo, B, 'Theo Marsh');
  for (const s of [pat, sam, rosa, theo]) await s.ctx.close();
});

test('SUBT2 Change the gig, Publish and Cancel gig: one tap each reaches Rosa; another gig’s sub starts unticked; new bandmates are never missed', { timeout: 420000 }, async () => {
  const pat = await start(), p = pat.page;
  const G1 = { months: 1, day: 12 }, G2 = { months: 1, day: 19 }, G3 = { months: 1, day: 26 };
  const sam = await joins(p, 'Sam Okafor'), kit = await joins(p, 'Kit Malone'), rosa = await joins(p, 'Rosa Vega', true);
  const B = await bandId();
  for (const [w, name] of [[G1, 'Winter Supper'], [G2, 'Pier Night'], [G3, 'Dock Party']]) await J.addGig(p, { ...w, name, venue: 'Harbor Hall', loadin: '5:30', settime: '8' });

  // Change the gig. Kit isn't playing this one.
  await openChange(p, G1, '5:00 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Kit Malone', 'Sam Okafor']);
  assert.equal(await line(p, '#oot-gc'), ASK('Rosa Vega'));
  const r = await p.locator('#oot-gc button.ow-sub-tell').boundingBox();
  assert.ok(r.height >= 44 && r.x >= 0 && r.x + r.width <= 360, 'a full-size target, on screen');
  await p.locator('#oot-gc .gc-who', { hasText: 'Kit Malone' }).locator('input').uncheck();
  await p.click('#oot-gc .ow-sub-tell');
  assert.equal(await line(p, '#oot-gc'), '');
  assert.match(flat(await p.innerText('#oot-gc .gc-preview')), /Goes to 2: (Sam Okafor, Rosa Vega|Rosa Vega, Sam Okafor)/);
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Change saved — notice sent to 2/.test(t.text), 15000);
  await hears(rosa, /Load-in changed: 5:30 PM → 5:00 PM/);

  // Someone joins the band after that change: ticked next time. Kit, left off on purpose, stays off.
  const ana = await joins(p, 'Ana Cruz');
  await openChange(p, G1, '4:45 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Ana Cruz', 'Rosa Vega', 'Sam Okafor']);
  await p.click('#oot-gc .gc-close');

  // Publish, for another gig: Rosa starts unticked there. A double tap on the line ticks Rosa and publishes nothing.
  await addSetlist(p, 'Pier Set', 'Pier Night');
  await openPublish(p, 'Pier Set');
  assert.deepEqual(await ticked(p, '#oot-pub'), ['Ana Cruz', 'Kit Malone', 'Sam Okafor']);
  assert.equal(await line(p, '#oot-pub'), ASK('Rosa Vega'));
  const box = await p.locator('#oot-pub .ow-sub-tell').boundingBox();
  await p.mouse.dblclick(box.x + box.width / 2, box.y + box.height - 6, { delay: 40 });
  await p.waitForTimeout(1200);
  assert.deepEqual(await ticked(p, '#oot-pub'), ['Ana Cruz', 'Kit Malone', 'Rosa Vega', 'Sam Okafor']);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${B}/setlistPubs`)).length, 0, 'a double tap publishes nothing');
  await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => /^Published revision 1 — sent to 4/.test(t.text), 15000);
  await hears(rosa, /New setlist: Pier Set/);

  // Cancel a third gig: every bandmate is ticked, Rosa is asked about and told with a tap.
  await openChange(p, G3, null);
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Ana Cruz', 'Kit Malone', 'Sam Okafor']);
  assert.equal(await line(p, '#oot-gc'), ASK('Rosa Vega'));
  await p.click('#oot-gc .ow-sub-tell');
  assert.equal(await p.innerText('#oot-gc .gc-save'), 'Cancel gig and notify 4');
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Gig canceled — notice sent to 4/.test(t.text), 15000);
  await hears(rosa, /Dock Party is canceled/);
  for (const s of [pat, sam, kit, rosa, ana]) await s.ctx.close();
  assertCleanRun();
});
