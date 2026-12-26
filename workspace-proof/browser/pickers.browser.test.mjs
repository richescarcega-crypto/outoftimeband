// Browser stories PK1–PK2 (Rich's phone review, Dec 10, Galaxy + Chrome): the two pickers that let him down.
//
// PK1 "Who needs to know" was empty. A bandleader who has just started a band, added a gig and a rehearsal, and NOT
// visited Mates, opens Cancel gig, Change the gig and Cancel rehearsal: each says "No bandmates to tell yet" with an
// Invite bandmates button, and the button reads plainly "Cancel gig" / "Save change" / "Cancel rehearsal". Invite
// bandmates opens the invite sheet over Cancel gig; she makes the link and closes it, and Cancel gig is still there.
// Two bandmates join from that link while the sheet stays open: both appear, ticked; Select none / Select all and the
// count follow. She cancels the gig and the rehearsal; both bandmates' phones show the notices.
//
// PK2 Add <song> to rehearsals and setlists: tick one or more. Nothing is ticked at first and the button reads
// "Choose a rehearsal"; a ticked row turns gold with ✓; "Add to 2 rehearsals"; the cue goes on both; the toast says
// where it went. Same for setlists. Then the bandmate sees the song (and cue) on both rehearsals and in both setlists.
//
// Two or three phones (390 × 844), local emulators, fictional bands. Shortcuts a musician can't take (named, per
// CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the band-start approval is off (composeBrowserRules default);
//   - PK2's songs and two setlists come from the staging-only Home ⋮ → Fill practice band (`&samples=1`, a band whose
//     name has "Practice"); it also adds three sample mates, which the Who list leaves out (they have no account);
//   - the invitation link is handed from the leader's phone to the bandmates' by the test (a person would text it);
//   - months change with a mouse drag on the calendar (journeys.toMonth), standing in for a finger;
//   - the song to add is chosen by reading the band's Songs and setlists from the emulator (listDocs), and the writes
//     are checked there too, as well as on screen;
//   - page.evaluate reads computed colours and hides the last toast before a screenshot; nothing in the app is called.
// Screenshots go to OOT_PICKERS_SHOTS when set (else a temporary folder).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys, homeMenuItem, menuCameBack } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_PICKERS_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-pickers-'));
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

function dayFromToday(n) {
  const t = new Date(), d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);
  return { months: (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth(), day: d.getDate(), date: d };
}
const short = (d) => d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
async function bandId(name) {
  let id = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => { const qs = await ctx.firestore().collection('bands').where('name', '==', name).get(); id = qs.docs[0] && qs.docs[0].id; });
  return id;
}
async function shot(page, name) {
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  await page.evaluate(() => { const t = document.getElementById('app-toast'); if (t) t.style.display = ''; });
}
async function setLight(page, on) {
  if (await page.evaluate(() => document.body.classList.contains('light')) === on) return;
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((v) => document.body.classList.contains('light') === v, on);
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}
async function openDay(page, D) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, D.months);
  return page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + D.day + '$') }) }).first();
}
/** Home → next-gig pill → the gig page → ⋮ → the item (Cancel gig… or Send a gig change…). */
async function gigMenu(page, cls) {
  await J.openTab(page, 'home', '#oot-twin .oot-pill-gig');
  await page.click('#oot-twin .oot-pill-gig');
  await page.waitForSelector('#oot-show .sv-kebab');
  await page.click('#oot-show .sv-kebab');
  await page.click('.cal-ev-menu ' + cls);
  await page.waitForSelector('#oot-gc .gc-save');
}
/** Home → next-rehearsal pill → Rehearsal details → ⋮ → Cancel rehearsal. */
async function cancelRehearsal(page) {
  await J.openTab(page, 'home', '#oot-twin .oot-pill-reh');
  await page.click('#oot-twin .oot-pill-reh');
  await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  await page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Cancel rehearsal' }).click();
  await page.waitForSelector('#oot-rc .rc-save');
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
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

test('PK1 Who needs to know: a new band\'s leader sees "No bandmates to tell yet" and Invite bandmates in Cancel gig, Change the gig and Cancel rehearsal; two bandmates who join from those links appear ticked, and both get the notices', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const BAND = 'Lantern Street Trio';
  const lena = await J.phone('PK1-lena', [], null, PHONE);
  const lp = lena.page; lp.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.startBand(lena, 'Lena Brooks', 'lena@lantern.example.test', BAND);
  const G = dayFromToday(3), R = dayFromToday(5);
  await J.addGig(lp, { months: G.months, day: G.day, name: 'Corner Cafe Night', venue: 'Corner Cafe', street: '14 Elm St.', city: 'Millbrook', loadin: '6:00 PM', settime: '8:00 PM' });
  await J.addRehearsal(lp, { months: R.months, day: R.day, title: 'Rehearsal', loc: 'Lena\'s garage', start: '7:00 PM', end: '9:00 PM' });
  const B = await bandId(BAND);

  // ── No bandmates yet, and Mates never opened: Cancel gig ──
  await gigMenu(lp, '.sv-m-cancel');
  await shot(lp, 'pk1-cancel-gig-no-bandmates-dark');
  assert.equal(flat(await lp.innerText('#oot-gc .ow-empty')), 'No bandmates to tell yet Invite your bandmates and they\'ll get notices like this one in the app. Invite bandmates');
  assert.doesNotMatch(await lp.innerText('#oot-gc'), /Choose who to tell/);
  assert.equal(await lp.locator('#oot-gc .gc-r').count(), 0);
  assert.equal(await lp.innerText('#oot-gc .gc-save'), 'Cancel gig', 'no "(no one notified)" when there is nobody to tell');
  assert.match(flat(await lp.innerText('#oot-gc .gc-preview')), /No bandmates to notify yet/);
  await lp.click('#oot-gc .gc-close');
  // Change the gig. (CLOSE-BACK-ALL: closing Cancel gig brought back the gig's ⋮, at once since MENU-RETURN-FLASH.)
  await lp.waitForSelector('.oot-action-backdrop[data-oot-returned] .cal-ev-menu .sv-m-change');
  await lp.click('.cal-ev-menu .sv-m-change');
  await lp.waitForSelector('#oot-gc .ow-empty');
  assert.equal(await lp.innerText('#oot-gc .gc-save'), 'Save change');
  await shot(lp, 'pk1-change-gig-no-bandmates-dark');
  await lp.click('#oot-gc .gc-close');
  await menuCameBack(lp);   // the gig's ⋮ came back: its ×
  await lp.click('#oot-show .sv-close');
  // Cancel rehearsal.
  await cancelRehearsal(lp);
  assert.equal(flat(await lp.innerText('#oot-rc .ow-empty b')), 'No bandmates to tell yet');
  assert.equal(await lp.innerText('#oot-rc .rc-save'), 'Cancel rehearsal');
  await shot(lp, 'pk1-cancel-rehearsal-no-bandmates-dark');
  await lp.click('#oot-rc .rc-close');
  await J.closeOverlays(lp);
  // The same in light mode.
  await setLight(lp, true);
  await gigMenu(lp, '.sv-m-cancel');
  await shot(lp, 'pk1-cancel-gig-no-bandmates-light');
  await lp.click('#oot-gc .gc-close');
  await J.closeOverlays(lp);
  await setLight(lp, false);

  // ── Invite bandmates from Cancel gig: the invite sheet opens over it; closing it comes back here ──
  await gigMenu(lp, '.sv-m-cancel');
  await lp.click('#oot-gc .ow-invite');
  await lp.waitForSelector('#oot-invite .inv-create');
  assert.equal(await lp.evaluate(() => { const b = document.querySelector('#oot-invite .inv-create').getBoundingClientRect(); return !!document.elementFromPoint(b.left + 10, b.top + 10).closest('#oot-invite'); }), true, 'the invite sheet is on top');
  await shot(lp, 'pk1-invite-over-cancel-gig-dark');
  await lp.click('#oot-invite .inv-create');
  await lp.waitForSelector('#oot-invite .inv-link');
  const link = await lp.inputValue('#oot-invite .inv-link');
  await lp.click('#oot-invite .inv-close');
  assert.equal(await lp.locator('#oot-invite').count(), 0);
  assert.ok(await lp.isVisible('#oot-gc .ow-empty'), 'back on Cancel gig');
  // INVITE-ONCE: a link works for one person, so the leader makes a second one the same way for the second bandmate.
  await lp.click('#oot-gc .ow-invite');
  await lp.waitForSelector('#oot-invite .inv-create');
  await lp.click('#oot-invite .inv-create');
  await lp.waitForSelector('#oot-invite .inv-link');
  const link2 = await lp.inputValue('#oot-invite .inv-link');
  assert.notEqual(link2, link, 'a new link for the second bandmate');
  await lp.click('#oot-invite .inv-close');
  assert.ok(await lp.isVisible('#oot-gc .ow-empty'), 'back on Cancel gig');

  // Two bandmates join, each from their own link (the leader's Cancel gig sheet stays open).
  const sam = await J.phone('PK1-sam', [], null, PHONE), kit = await J.phone('PK1-kit', [], null, PHONE);
  await J.join(sam, link, 'Sam Ortiz', 'sam@lantern.example.test', BAND);
  await J.join(kit, link2, 'Kit Malone', 'kit@lantern.example.test', BAND);
  await lp.waitForFunction(() => document.querySelectorAll('#oot-gc .gc-r').length === 2, null, { timeout: 20000 });
  assert.deepEqual(await lp.$$eval('#oot-gc .gc-r', (els) => els.map((e) => e.checked)), [true, true], 'both ticked');
  assert.match(flat(await lp.innerText('#oot-gc .gc-who-box')), /^who needs to know All 2 bandmates Select all Select none (Sam Ortiz Kit Malone|Kit Malone Sam Ortiz)$/i);
  assert.equal(await lp.innerText('#oot-gc .gc-save'), 'Cancel gig and notify 2');
  await lp.click('#oot-gc .ow-all[data-all="0"]');
  assert.equal(await lp.innerText('#oot-gc .gc-save'), 'Cancel gig (no one notified)');
  assert.equal(flat(await lp.innerText('#oot-gc .ow-count')), '0 of 2');
  await lp.locator('#oot-gc .gc-who', { hasText: 'Kit Malone' }).locator('input').check();
  assert.equal(await lp.innerText('#oot-gc .gc-save'), 'Cancel gig and notify 1');
  await lp.click('#oot-gc .ow-all[data-all="1"]');
  assert.equal(await lp.innerText('#oot-gc .gc-save'), 'Cancel gig and notify 2');
  await lp.fill('#oot-gc .gc-note', 'The cafe flooded');
  assert.match(flat(await lp.innerText('#oot-gc .gc-preview')), /Goes to 2: /);
  await shot(lp, 'pk1-cancel-gig-two-bandmates-dark');
  await lp.click('#oot-gc .gc-save');
  await waitForToast(lp, (t) => /^Gig canceled — notice sent to 2/.test(t.text), 15000);
  const gigNotices = Object.values(await listDocs(testEnv, `bands/${B}/gigNotices`));
  assert.equal(gigNotices.length, 2, 'one notice per bandmate');

  // Both bandmates' phones.
  for (const s of [sam, kit]) {
    await J.openTab(s.page, 'home', '#oot-home-notices');
    await s.page.waitForFunction(() => /Corner Cafe Night is canceled/.test(document.getElementById('oot-home-notices').innerText), null, { timeout: 15000 });
    assert.match(flat(await s.page.innerText('#oot-home-notices')), new RegExp('Corner Cafe Night is canceled ' + short(G.date) + ' · The cafe flooded'));
  }
  await shot(kit.page, 'pk1-kit-home-notice-dark');

  // ── Cancel rehearsal, light mode: both listed and ticked; Kit gets it ──
  await J.closeOverlays(lp);
  await setLight(lp, true);
  await cancelRehearsal(lp);
  assert.deepEqual(await lp.$$eval('#oot-rc .rc-r', (els) => els.map((e) => e.checked)), [true, true]);
  assert.equal(await lp.innerText('#oot-rc .rc-save'), 'Cancel rehearsal and notify 2');
  await shot(lp, 'pk1-cancel-rehearsal-two-bandmates-light');
  await lp.click('#oot-rc .rc-save');
  await waitForToast(lp, (t) => /^Rehearsal canceled — notice sent to 2/.test(t.text), 15000);
  await J.openTab(kit.page, 'home', '#oot-home-notices');
  await kit.page.waitForFunction(() => /Rehearsal is canceled/.test(document.getElementById('oot-home-notices').innerText), null, { timeout: 15000 });

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  for (const s of [lena, sam, kit]) await s.ctx.close();
});

test('PK2 Add a song to two rehearsals and two setlists at once: tick boxes, a counting button, one cue for both, a toast that says where; the bandmate sees it on both rehearsals and in both setlists', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const BAND = 'Harbor Practice Quartet';
  const theo = await J.phone('PK2-theo', [], null, PHONE), ivy = await J.phone('PK2-ivy', [], null, PHONE);
  const page = theo.page, ip = ivy.page;
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.startBand(theo, 'Theo Park', 'theo@harbor.example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  await J.join(ivy, await J.inviteLink(page), 'Ivy Chen', 'ivy@harbor.example.test', BAND);
  const R1 = dayFromToday(6), R2 = dayFromToday(9);
  await J.addRehearsal(page, { months: R1.months, day: R1.day, title: 'Rehearsal', loc: 'Studio B', start: '7:00 PM', end: '9:00 PM' });
  await J.addRehearsal(page, { months: R2.months, day: R2.day, title: 'Rehearsal', loc: 'Studio B', start: '7:00 PM', end: '9:00 PM' });
  const B = await bandId(BAND);
  const setlists = async () => Object.values(await listDocs(testEnv, `bands/${B}/setlists`));
  const sl0 = await setlists();
  assert.equal(sl0.length, 2, 'the practice band has two setlists');
  const titles = Object.values(await listDocs(testEnv, `bands/${B}/library`)).map((x) => x.title).sort();
  const SONG = titles.find((t) => sl0.every((s) => !(s.songs || []).some((r) => r && r.t === t)));
  assert.ok(SONG, 'a song in neither setlist');

  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', SONG); await page.waitForTimeout(600);
  await page.locator('#library-list .song-lib-card', { hasText: SONG }).first().locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on .sd-summary');

  // ── ＋ Rehearsal: two tick boxes, none ticked ──
  await page.click('#song-info-modal .sd-add-reh');
  await page.waitForSelector('#oot-song-pick .sp-add');
  const rows = page.locator('#oot-song-pick button.sp-row');
  assert.equal(await rows.count(), 2);
  assert.deepEqual(await rows.evaluateAll((els) => els.map((e) => [e.getAttribute('role'), e.getAttribute('aria-checked')])), [['checkbox', 'false'], ['checkbox', 'false']]);
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Choose a rehearsal');
  assert.ok(await page.isDisabled('#oot-song-pick .sp-add'));
  await rows.nth(0).click();
  await shot(page, 'pk2-add-to-rehearsal-one-ticked-dark');
  assert.equal(await rows.nth(0).getAttribute('aria-checked'), 'true', 'a tap ticks it');
  assert.equal(await rows.nth(0).evaluate((el) => getComputedStyle(el).borderTopColor), 'rgb(245, 197, 24)', 'a ticked row turns gold');
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Add to 1 rehearsal');
  await rows.nth(1).click();
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Add to 2 rehearsals');
  await rows.nth(1).click();
  assert.equal(await rows.nth(1).getAttribute('aria-checked'), 'false', 'a second tap unticks');
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Add to 1 rehearsal');
  await rows.nth(1).click();
  await page.fill('#oot-song-pick .sp-cue', 'Watch the bridge');
  await shot(page, 'pk2-add-to-rehearsal-two-ticked-dark');
  await page.click('#oot-song-pick .sp-add');
  await waitForToast(page, (t) => t.text === 'Added to ' + short(R1.date) + ' and ' + short(R2.date) + ' — “Watch the bridge”', 10000);
  assert.equal(await page.locator('#oot-song-pick').count(), 0);
  await page.waitForTimeout(1200);
  const ags = Object.values(await listDocs(testEnv, `bands/${B}/agendas`)).filter((a) => (a.songs || []).includes(SONG));
  assert.equal(ags.length, 2, 'on both rehearsals');
  assert.ok(ags.every((a) => a.songs.filter((x) => x === SONG).length === 1 && a.cues[SONG] === 'Watch the bridge'), 'once each, with the cue');
  // Again: both say "Already in" and can't be ticked.
  await page.click('#song-info-modal .sd-add-reh');
  await page.waitForSelector('#oot-song-pick .sp-add');
  assert.deepEqual(await rows.evaluateAll((els) => els.map((e) => [e.disabled, /Already in/.test(e.innerText)])), [[true, true], [true, true]]);
  assert.ok(await page.isDisabled('#oot-song-pick .sp-add'));
  // Typing a cue makes them tickable to change only the cue there (the one place a cue is edited).
  await page.fill('#oot-song-pick .sp-cue', 'Slower intro');
  assert.equal(await rows.nth(0).isDisabled(), false);
  await rows.nth(0).click();
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Save cue on 1 rehearsal');
  await page.click('#oot-song-pick .sp-add');
  await waitForToast(page, (t) => t.text === 'Cue updated on ' + short(R1.date) + ' — “Slower intro”', 10000);
  await page.waitForTimeout(1200);
  const cued = Object.values(await listDocs(testEnv, `bands/${B}/agendas`)).filter((a) => (a.songs || []).includes(SONG)).map((a) => [a.songs.filter((x) => x === SONG).length, a.cues[SONG]]).sort();
  assert.deepEqual(cued, [[1, 'Slower intro'], [1, 'Watch the bridge']], 'the song is not added twice; only R1\'s cue changed');

  // ── ＋ Setlist: tick both ──
  await page.click('#song-info-modal .sd-add-setlist');
  await page.waitForSelector('#oot-song-pick .sp-add');
  assert.equal(await rows.count(), 2);
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Choose a setlist');
  await rows.nth(0).click(); await rows.nth(1).click();
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Add to 2 setlists');
  await shot(page, 'pk2-add-to-setlist-two-ticked-dark');
  const names = (await rows.evaluateAll((els) => els.map((e) => e.querySelector('b').textContent)));
  await page.click('#oot-song-pick .sp-add');
  await waitForToast(page, (t) => t.text === 'Added to ' + names[0] + ' and ' + names[1], 10000);
  await page.waitForTimeout(1200);
  assert.ok((await setlists()).every((s) => (s.songs || []).filter((r) => r && r.t === SONG).length === 1), 'in both setlists, once');
  // Light mode: the same sheet, ticked.
  await page.locator('#song-info-modal.on [aria-label="Close song details"]').click();
  await setLight(page, true);
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', SONG); await page.waitForTimeout(600);
  await page.locator('#library-list .song-lib-card', { hasText: SONG }).first().locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on .sd-summary');
  await page.click('#song-info-modal .sd-add-reh');
  await page.waitForSelector('#oot-song-pick .sp-add');
  await shot(page, 'pk2-add-to-rehearsal-already-in-light');
  await page.click('#oot-song-pick .sp-close');

  // ── Ivy's phone: both rehearsals show the song and cue; both setlists have it ──
  for (const R of [R1, R2]) {
    const day = await openDay(ip, R); await day.click();
    await ip.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
    await ip.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
    await ip.waitForSelector('#gig-detail-modal.on .reh-song-line');
    assert.match(flat(await ip.locator('#gig-detail-modal .reh-song-line', { hasText: SONG }).first().innerText()), R === R1 ? /Slower intro/ : /Watch the bridge/);
    await J.closeOverlays(ip);
  }
  await J.openTab(ip, 'sets', '#sll');
  for (const name of names) {
    const card = ip.locator('#sll .slc', { hasText: name }).first();
    if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
    await ip.waitForFunction((s) => /./.test(s) && !!document.querySelector('.setlist-expanded-panel') && document.querySelector('.setlist-expanded-panel').innerText.includes(s), SONG, { timeout: 15000 });
    await shot(ip, 'pk2-ivy-setlist-' + names.indexOf(name) + '-dark');
    await card.click().catch(() => {});
    await ip.waitForTimeout(500);
  }

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  for (const s of [theo, ivy]) await s.ctx.close();
});
