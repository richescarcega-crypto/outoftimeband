// SUB-NOT-TOLD (Dec 31): who starts ticked under Who needs to know, and the line that asks about a sub who isn't.
// Local emulators, fictional band. From the leader's tap to the sub's own phone.
//   SUBT1 no sub, no line; Edit gig: tap Rosa, the notice is on Rosa's phone, Theo (another sub) gets none; then the gig
//         remembers Rosa in Change the gig and Publish; unticked once, the latest choice wins; Cancel gig ticks both.
//   SUBT2 a gig's first change and Cancel gig reach Rosa with no extra tap; Publish asks, and a double tap on the line
//         publishes nothing; a setlist sent to one player doesn't decide who hears about a change; a bandmate left off stays
//         off, one who joined since, or with the sheet open, is ticked; with no signal, Change and Cancel tick everyone.
//   SUBT3 a setlist sent to everyone adds people to the next change; a save that fails leaves the button and the preview
//         counting who is ticked now; the line is announced, once; long names stay in their buttons at 360 px and with
//         letters twice the size; the names say "(sub)"; Edit gig's change is readable in light mode.
//   SUBT4 another leader changes the gig while Change, Publish or Cancel is open: the button saves nothing, says so on screen
//         and stays off; closed, opened again and sent, the notice is on a bandmate's phone.
// Shortcuts a customer can't take: accounts made on the emulator with `?accounts=1` (journeys.mjs) and links carried from
// phone to phone by the test; "no signal" is Playwright's setOffline; SUBT3 sets twice-as-large letters and light mode with page.evaluate; "Theo got nothing" is read on Theo's phone and also in the database.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, assertCleanRun, blockedHosts, gigMenu } from './app-page.mjs';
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
const ticked = (p, sheet, box = '.gc-r') => p.$$eval(`${sheet} ${box}`, (cs) => cs.filter((c) => c.checked).map((c) => c.closest('label').innerText.replace(/\(sub\)/, '').trim()).sort());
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
  // Another setlist still open: back to the list first, as a leader would.
  const other = p.locator('#sll .slc.expanded-setlist-header').filter({ hasNotText: name });
  if (await other.count()) { await other.first().locator('.setlist-back-pill-r888').click(); await other.first().waitFor({ state: 'detached' }); }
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

  // Cancel gig: everyone is ticked, whoever the last change went to. Theo, unticked, is asked about.
  await openChange(p, when, null);
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Rosa Vega', 'Sam Okafor', 'Theo Marsh']);
  assert.equal(await line(p, '#oot-gc'), '');
  await p.locator('#oot-gc .gc-who', { hasText: 'Theo Marsh' }).locator('input').uncheck();
  assert.equal(await line(p, '#oot-gc'), ASK('Theo Marsh'));
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Gig canceled — notice sent to 2/.test(t.text), 15000);
  await hears(rosa, /Winter Supper is canceled/);
  await heardNothing(theo, B, 'Theo Marsh');
  for (const s of [pat, sam, rosa, theo]) await s.ctx.close();
});

test('SUBT2 a first change and a cancellation reach Rosa with no extra tap; Publish asks; a setlist or a weak signal never drops anyone', { timeout: 600000 }, async () => {
  const pat = await start(), p = pat.page;
  const G1 = { months: 1, day: 12 }, G2 = { months: 1, day: 19 }, G3 = { months: 1, day: 26 };
  const sam = await joins(p, 'Sam Okafor'), kit = await joins(p, 'Kit Malone'), rosa = await joins(p, 'Rosa Vega', true);
  const google = []; p.on('request', (q) => { if (new URL(q.url()).hostname === 'www.google.com') google.push(q.url()); });
  const B = await bandId(), ALL = ['Ana Cruz', 'Kit Malone', 'Rosa Vega', 'Sam Okafor'];
  const box = (name) => p.locator('#oot-gc .gc-who', { hasText: name }).locator('input');
  for (const [w, name] of [[G1, 'Winter Supper'], [G2, 'Pier Night'], [G3, 'Dock Party']]) await J.addGig(p, { ...w, name, venue: 'Harbor Hall', loadin: '5:30', settime: '8' });

  // Change the gig, its first notice: everyone, Rosa too. Unticked, the line asks about Rosa; a tap puts Rosa back.
  await openChange(p, G1, '5:00 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Kit Malone', 'Rosa Vega', 'Sam Okafor']);
  assert.equal(await line(p, '#oot-gc'), '');
  await box('Rosa Vega').uncheck();
  assert.equal(await line(p, '#oot-gc'), ASK('Rosa Vega'));
  const r = await p.locator('#oot-gc button.ow-sub-tell').boundingBox();
  assert.ok(r.height >= 44 && r.x >= 0 && r.x + r.width <= 360, 'a full-size target, on screen');
  await p.click('#oot-gc .ow-sub-tell');
  assert.equal(await line(p, '#oot-gc'), '');
  await p.click('#oot-gc .gc-close');
  // Straight through: Kit isn't playing this one; nobody touches Rosa.
  await openChange(p, G1, '5:00 PM');
  await box('Kit Malone').uncheck();
  assert.match(flat(await p.innerText('#oot-gc .gc-preview')), /Goes to 2: (Sam Okafor, Rosa Vega|Rosa Vega, Sam Okafor)/);
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Change saved — notice sent to 2/.test(t.text), 15000);
  await hears(rosa, /Load-in changed: 5:30 PM → 5:00 PM/);

  // Ana joins while Change the gig is open: ticked at once, and next time. Kit, left off on purpose, stays off.
  const link = await J.inviteLink(p);
  await J.closeOverlays(p);
  await openChange(p, G1, '4:45 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Rosa Vega', 'Sam Okafor']);
  const ana = await J.phone('SUBT-ana', [], null, PHONE);
  await J.join(ana, link, 'Ana Cruz', 'ana@example.test', BAND);
  await p.waitForFunction(() => document.querySelectorAll('#oot-gc .gc-r').length === 4, null, { timeout: 20000 });
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Ana Cruz', 'Rosa Vega', 'Sam Okafor'], 'just joined: ticked');
  await p.click('#oot-gc .gc-close');
  await openChange(p, G1, '4:45 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Ana Cruz', 'Rosa Vega', 'Sam Okafor'], 'joined since the last change: ticked');
  await p.click('#oot-gc .gc-close');

  // That gig's setlist goes to Kit only. The next change starts with the last change's people, and Kit: a setlist adds people, never drops them.
  await addSetlist(p, 'Supper Set', 'Winter Supper');
  await openPublish(p, 'Supper Set');
  await p.click('#oot-pub .ow-all[data-all="0"]');
  await p.locator('#oot-pub .gc-who', { hasText: 'Kit Malone' }).locator('input').check();
  await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => /^Published revision 1 — sent to 1/.test(t.text), 15000);
  await openChange(p, G1, '4:45 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ALL, 'a setlist sent to one player drops nobody');
  await p.click('#oot-gc .gc-close');

  // Publish, for another gig: Rosa starts unticked there. A double tap on the line ticks Rosa and publishes nothing.
  await addSetlist(p, 'Pier Set', 'Pier Night');
  await openPublish(p, 'Pier Set');
  assert.deepEqual(await ticked(p, '#oot-pub'), ['Ana Cruz', 'Kit Malone', 'Sam Okafor']);
  assert.equal(await line(p, '#oot-pub'), ASK('Rosa Vega'));
  const at = await p.locator('#oot-pub .ow-sub-tell').boundingBox();
  await p.mouse.dblclick(at.x + at.width / 2, at.y + at.height - 6, { delay: 40 });
  await p.waitForTimeout(1200);
  assert.deepEqual(await ticked(p, '#oot-pub'), ['Ana Cruz', 'Kit Malone', 'Rosa Vega', 'Sam Okafor']);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${B}/setlistPubs`)).length, 1, 'a double tap publishes nothing');
  await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => /^Published revision 1 — sent to 4/.test(t.text), 15000);
  await hears(rosa, /New setlist: Pier Set/);

  // A gig whose only notice was a setlist's: its first change starts with everyone.
  await openChange(p, G2, '5:00 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ALL);
  await p.click('#oot-gc .gc-close');

  // Rosa is left off a change on the third gig, so the next one asks about Rosa…
  await openChange(p, G3, '5:00 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ALL);
  await box('Rosa Vega').uncheck();
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Change saved — notice sent to 3/.test(t.text), 15000);
  await openChange(p, G3, '4:45 PM');
  assert.deepEqual(await ticked(p, '#oot-gc'), ['Ana Cruz', 'Kit Malone', 'Sam Okafor']);
  assert.equal(await line(p, '#oot-gc'), ASK('Rosa Vega'));
  await p.click('#oot-gc .gc-close');
  // …but with no signal nobody can tell who it went to: everyone is ticked, the button isn't held up, and an answer that
  // comes later unticks nobody. Cancel gig the same.
  for (const [label, saves] of [['Send a gig change', 'Save and notify 4'], ['Cancel gig', 'Cancel gig and notify 4']]) {
    await J.openGig(p, G3);
    await pat.ctx.setOffline(true);
    const t0 = Date.now();
    await gigMenu(p, label);
    await p.waitForSelector('#oot-gc .gc-r');
    assert.deepEqual(await ticked(p, '#oot-gc'), ALL, label + ': ticked while it waits');
    if (label !== 'Cancel gig') await p.fill('#oot-gc .gc-f[data-k="loadin"]', '4:45 PM');
    await settled(p, '#oot-gc .gc-save');
    assert.ok(Date.now() - t0 < 6000, 'the button is ready within seconds: ' + (Date.now() - t0) + ' ms');
    assert.deepEqual(await ticked(p, '#oot-gc'), ALL, label + ': ticked with no signal');
    await pat.ctx.setOffline(false);
    await p.waitForTimeout(6000);
    assert.deepEqual(await ticked(p, '#oot-gc'), ALL, label + ': a late answer unticks nobody');
    assert.equal(await p.innerText('#oot-gc .gc-save'), saves);
    assert.equal(await line(p, '#oot-gc'), '');
    if (label !== 'Cancel gig') await p.click('#oot-gc .gc-close');
  }
  // Cancel it, touching nothing: Rosa, left off the last change, hears.
  await p.click('#oot-gc .gc-save');
  await waitForToast(p, (t) => /^Gig canceled — notice sent to 4/.test(t.text), 15000);
  await hears(rosa, /Dock Party is canceled/);
  for (const s of [pat, sam, kit, rosa, ana]) await s.ctx.close();
  // With no signal, the database library checks the connection with one small Google image (blocked here): that and nothing else.
  assert.deepEqual(google.filter((u) => !/^https?:\/\/www\.google\.com\/images\/cleardot\.gif(\?|$)/.test(u)), []);
  if (google.length) blockedHosts.delete('www.google.com');
  assertCleanRun();
});

/** WCAG contrast of an element's text against the nearest filled background behind it. */
const contrast = (p, sel) => p.evaluate((s) => {
  const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const el = document.querySelector(s), ink = rgb(getComputedStyle(el).webkitTextFillColor).slice(0, 3);
  let b = el, bg = null;
  while (b && !bg) { const c = rgb(getComputedStyle(b).backgroundColor); if (c.length === 3 || c[3] === 1) bg = c.slice(0, 3); b = b.parentElement; }
  const [x, y] = [lum(ink), lum(bg)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}, sel);

/** Names in the tick rows whose text runs past the list's right edge. */
const spills = (p, rows) => p.$$eval(rows, (ls) => ls.filter((l) => { const r = document.createRange(); r.selectNodeContents(l); return r.getBoundingClientRect().right > l.parentElement.getBoundingClientRect().right + 0.5; }).map((l) => l.innerText.trim()));

/** Where "(sub)" sits after a name in a tick list: its gap from the name's last letter and how far its line is above or below, in letters' heights. */
const subSits = (p, rows, name) => p.$$eval(rows, (ls, n) => {
  const l = ls.find((x) => x.textContent.includes(n)), sub = l.querySelector('.onb-muted'), w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT);
  let node; while ((node = w.nextNode()) && !node.data.includes(n)) { /* the name's own text */ }
  const at = node.data.indexOf(n) + n.length, a = document.createRange(), b = document.createRange();
  a.setStart(node, at - 1); a.setEnd(node, at); b.selectNodeContents(sub);
  const x = a.getBoundingClientRect(), y = b.getBoundingClientRect(), em = parseFloat(getComputedStyle(l).fontSize);
  return { gap: (y.left - x.right) / em, drop: Math.abs((y.top + y.bottom) - (x.top + x.bottom)) / 2 / em };
}, name);

test('SUBT3 a setlist adds people; a failed save counts who is ticked now; the line is announced, wraps and reads "sub"; the change is readable', { timeout: 900000 }, async (t) => {
  const pat = await start(), p = pat.page, G1 = { months: 1, day: 12 }, G2 = { months: 1, day: 19 };
  const phones = [await joins(p, 'Sam Okafor'), await joins(p, 'Kit Malone'), await joins(p, 'Rosa Vega', true)];
  const ALL = ['Kit Malone', 'Rosa Vega', 'Sam Okafor'];
  const box = (sheet, name) => p.locator(sheet + ' .gc-who', { hasText: name }).locator('input');
  for (const [w, name] of [[G1, 'Winter Supper'], [G2, 'Pier Night']]) await J.addGig(p, { ...w, name, venue: 'Harbor Hall', loadin: '5:30', settime: '8' });
  await addSetlist(p, 'Supper Set', 'Winter Supper');
  await addSetlist(p, 'Pier Set', 'Pier Night');
  // Each part starts from the app just opened, whatever the one before it left on the screen.
  const fresh = async () => { await pat.ctx.setOffline(false); await p.reload(); await p.waitForSelector('#home-menu-btn', { state: 'visible', timeout: 30000 }); await p.waitForFunction(() => events.length >= 2, null, { timeout: 30000 }); };   // the gigs have arrived (reads the app, changes nothing)

  await t.test('a change to Sam only, a setlist to everyone, then Change the gig: everyone', async () => {
    await openChange(p, G1, '5:00 PM');
    await box('#oot-gc', 'Kit Malone').uncheck(); await box('#oot-gc', 'Rosa Vega').uncheck();
    await p.click('#oot-gc .gc-save');
    await waitForToast(p, (x) => /^Change saved — notice sent to 1/.test(x.text), 15000);
    await openPublish(p, 'Supper Set');
    await p.click('#oot-pub .ow-all[data-all="1"]');
    await p.click('#oot-pub .pub-save');
    await waitForToast(p, (x) => /^Published revision 1 — sent to 3/.test(x.text), 15000);
    await openChange(p, G1, '4:45 PM');
    assert.deepEqual(await ticked(p, '#oot-gc'), ALL);
  });
  await fresh();

  await t.test('Change the gig fails to save: the button and the preview count who is ticked now', async () => {
    await openChange(p, G2, '5:00 PM');
    assert.equal(await p.innerText('#oot-gc .gc-save'), 'Save and notify 3');
    await pat.ctx.setOffline(true);
    await p.click('#oot-gc .gc-save');
    await box('#oot-gc', 'Kit Malone').uncheck();
    await p.waitForFunction(() => !document.querySelector('#oot-gc .gc-save').disabled, null, { timeout: 120000 });
    assert.equal(await p.innerText('#oot-gc .gc-save'), 'Save and notify 2');
    assert.match(flat(await p.innerText('#oot-gc .gc-preview')), /Goes to 2: (Sam Okafor, Rosa Vega|Rosa Vega, Sam Okafor)/);
  });
  await fresh();

  await t.test('Publish fails to save: the button says what it will do now', async () => {
    await openPublish(p, 'Pier Set');
    await pat.ctx.setOffline(true);
    await p.click('#oot-pub .pub-save');
    await p.click('#oot-pub .ow-all[data-all="0"]');
    await p.waitForFunction(() => !document.querySelector('#oot-pub .pub-save').disabled, null, { timeout: 120000 });
    assert.equal(await p.innerText('#oot-pub .pub-save'), 'Publish revision 1 without telling anyone');
  });
  await fresh();

  await t.test('the line is announced when a sub is unticked, and not again for another tick', async () => {
    await openChange(p, G2, '5:00 PM');
    const live = p.locator('#oot-gc .ow-subs');
    assert.equal(await live.getAttribute('aria-live'), 'polite');
    await box('#oot-gc', 'Rosa Vega').uncheck();
    assert.equal(await line(p, '#oot-gc'), ASK('Rosa Vega'));
    await p.evaluate(() => { document.querySelector('#oot-gc .ow-sub-tell').__same = true; });
    await box('#oot-gc', 'Kit Malone').uncheck();
    assert.equal(await p.evaluate(() => document.querySelector('#oot-gc .ow-sub-tell').__same === true), true, 'the line is left alone, so a screen reader doesn’t say it again');
    await p.click('#oot-gc .gc-close');
  });

  await fresh();
  phones.push(await joins(p, 'Bartholomew Featherstonehaughcholmondeleywilberforce', true));
  await t.test('Edit gig: "(sub)" beside the name, the line announced, the change readable in light mode, long names inside their buttons', async (e) => {
    await openEdit(p, G2, '5:00');
    await p.evaluate(() => document.body.classList.add('light'));
    await e.test('words', async () => {
      const names = flat(await p.innerText('#oot-edit-review .er-who'));
      assert.match(names, /Rosa Vega \(sub\)/); assert.doesNotMatch(names, /guest/i);
    });
    await e.test('announced', async () => assert.equal(await p.locator('#oot-edit-review .er-subs').getAttribute('aria-live'), 'polite'));
    await e.test('readable', async () => { const c = await contrast(p, '#oot-edit-review .er-lines .gc-line'); assert.ok(c >= 7, 'contrast ' + c.toFixed(2)); });
    await e.test('names stay in their rows', async () => assert.deepEqual(await spills(p, '#oot-edit-review .er-who label'), []));
    // The name rows at both phone widths, dark and light, then with letters twice the size.
    for (const big of [false, true]) for (const width of [390, 360]) for (const light of [false, true]) await e.test(`"(sub)" right beside the name: ${width} px, ${light ? 'light' : 'dark'}${big ? ', letters twice the size' : ''}`, async () => {
      await p.setViewportSize({ width, height: 844 });
      await p.evaluate(([l, b]) => { document.body.classList.toggle('light', l);
        document.querySelectorAll('#oot-edit-review .er-who label, #oot-edit-review .er-who label span').forEach((x) => { x.style.fontSize = ''; });
        if (b) [...document.querySelectorAll('#oot-edit-review .er-who label, #oot-edit-review .er-who label span')].map((x) => [x, parseFloat(getComputedStyle(x).fontSize) * 2]).forEach(([x, s]) => x.style.setProperty('font-size', s + 'px', 'important')); }, [light, big]);
      const s = await subSits(p, '#oot-edit-review .er-who label', 'Rosa Vega');
      assert.ok(s.gap > 0 && s.gap < 0.5 && s.drop < 0.15, JSON.stringify(s));
      assert.deepEqual(await spills(p, '#oot-edit-review .er-who label'), []);
    });
    await p.setViewportSize({ width: 360, height: 844 });
    for (const big of [false, true]) await e.test(big ? 'letters twice the size' : '360 px', async () => {
      if (big) await p.evaluate(() => document.querySelectorAll('#oot-edit-review .ow-sub-ask, #oot-edit-review .ow-sub-names button').forEach((b) => b.style.setProperty('font-size', '29px', 'important')));
      const out = await p.$$eval('#oot-edit-review .ow-sub-names button', (bs) => bs.map((b) => { const r = document.createRange(); r.selectNodeContents(b); const w = r.getBoundingClientRect(), o = b.getBoundingClientRect(), c = b.closest('.ow-sub-ask').getBoundingClientRect(); return { name: b.textContent, inside: w.left >= o.left && w.right <= o.right && w.top >= o.top && w.bottom <= o.bottom && o.right <= c.right, tall: o.height >= 44 }; }));
      assert.equal(out.length, 2);
      for (const b of out) assert.ok(b.inside && b.tall, JSON.stringify(b));
    });
  });
  await fresh();
  await t.test('Publish: names stay in their rows', async () => { await openPublish(p, 'Pier Set'); assert.deepEqual(await spills(p, '#oot-pub label.ow-row'), []); });
  for (const s of [pat, ...phones]) await s.ctx.close();
});

test('SUBT4 another leader changes the gig while Change, Publish or Cancel is open: it says so, sends nothing and stays off; opened again, it reaches Sam', { timeout: 600000 }, async (t) => {
  const pat = await start(), p = pat.page, when = { months: 1, day: 12 };
  const sam = await joins(p, 'Sam Okafor'), kit = await joins(p, 'Kit Malone');
  // Pat makes Kit an admin: a second leader.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.click('#band-roster-menu-btn');
  await p.locator('#band-roster-action-sheet button', { hasText: 'Roles' }).first().click();
  await p.locator('#oot-roles .roles-row', { hasText: 'Kit Malone' }).locator('.roles-set[data-role="admin"]').click();
  await waitForToast(p, (x) => x.text === 'Role updated');
  await kit.page.waitForFunction(() => _ootMyBandRole() === 'admin', null, { timeout: 15000 });   // Kit's phone knows (reads the app, changes nothing)
  await p.reload(); await p.waitForSelector('#home-menu-btn', { state: 'visible', timeout: 30000 });
  await J.addGig(p, { ...when, name: 'Winter Supper', venue: 'Harbor Hall', loadin: '5:30', settime: '8' });
  await addSetlist(p, 'Supper Set', 'Winter Supper');
  const B = await bandId();
  const sent = async () => Object.values(await listDocs(testEnv, `bands/${B}/gigChanges`)).length;

  /** Pat's sheet is open; Kit changes the load-in and it's sent; Pat presses the button. */
  const beaten = async (sheet, save, err, loadin, says) => {
    await openChange(kit.page, when, loadin);
    await kit.page.click('#oot-gc .gc-save');
    await kit.page.waitForSelector('#oot-gc', { state: 'detached', timeout: 15000 });
    await hears(sam, new RegExp('Load-in.*' + loadin));
    const n = await sent();
    await p.click(`${sheet} ${save}`);
    await p.waitForSelector(`${sheet} ${err}`, { state: 'visible', timeout: 15000 });
    assert.equal(flat(await p.innerText(`${sheet} ${err}`)), says);
    const seen = await p.$eval(`${sheet} ${err}`, (e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && [r.top + 3, r.bottom - 3].every((y) => y > 0 && y < innerHeight && e.contains(document.elementFromPoint((r.left + r.right) / 2, y))); });
    assert.ok(seen, 'the whole message is on screen, with nothing over it');
    const off = async (why) => assert.equal(await p.isDisabled(`${sheet} ${save}`), true, why);
    await off('off once the message shows');
    await p.locator(`${sheet} .gc-who`, { hasText: 'Kit Malone' }).locator('input').uncheck();
    await off('still off after a name changes');
    if (await p.locator(`${sheet} .gc-note`).count()) { await p.fill(`${sheet} .gc-note`, 'Use the side door'); await off('still off after typing a note'); }
    assert.equal(await sent(), n, 'nothing was sent');
  };

  await t.test('Change the gig', async () => {
    await openChange(p, when, '5:00 PM');
    await beaten('#oot-gc', '.gc-save', '.gc-err', '6:15 PM', 'Kit Malone changed this gig a moment ago. Nothing was saved — close this and review the gig again.');
    await p.click('#oot-gc .gc-close');
    await openChange(p, when, '4:45 PM');
    assert.match(flat(await p.innerText('#oot-gc .gc-preview')), /6:15 PM → 4:45 PM/, 'it starts from Kit’s change');
    await p.click('#oot-gc .gc-save');
    await hears(sam, /Load-in.*4:45 PM/);
  });
  await t.test('Publish setlist', async () => {
    await openPublish(p, 'Supper Set');
    await beaten('#oot-pub', '.pub-save', '.pub-err', '6:30 PM', 'The gig changed a moment ago. Nothing was published — close this and publish again.');
    await p.click('#oot-pub .pub-close');
    await openPublish(p, 'Supper Set');
    await p.click('#oot-pub .pub-save');
    await hears(sam, /New setlist: Supper Set/);
  });
  await t.test('Cancel gig', async () => {
    await openChange(p, when);
    await beaten('#oot-gc', '.gc-save', '.gc-err', '6:45 PM', 'Kit Malone changed this gig a moment ago. Nothing was saved — close this and review the gig again.');
    await p.click('#oot-gc .gc-close');
    await openChange(p, when);
    await p.click('#oot-gc .gc-save');
    await hears(sam, /Winter Supper is canceled/);
  });
  for (const s of [pat, sam, kit]) await s.ctx.close();
});
