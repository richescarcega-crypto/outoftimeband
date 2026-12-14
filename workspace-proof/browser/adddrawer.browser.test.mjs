// Browser story ADD1 (ADD-DRAWER): Add to setlist and Add to rehearsal, from Song details, on a Galaxy-sized phone.
// Rich (Galaxy, Dec 6): "the only setlist is already selected, and the song appears to be added when I tap X." Cause
// found: tapping a setlist in the drawer added the song at once and closed it, so it was never clear when it was saved.
// Now both drawers show where the song goes (one destination: its name as plain text; several: tap one), and nothing is
// written until the one button at the bottom, Add to setlist / Add to rehearsal. ×, Back and tapping outside cancel.
// After Add the drawer closes and says where the song went; a quick second tap adds nothing more. Dana (a musician)
// sees the song in the setlist and on the rehearsal on her own phone.
// ADD-MULTI (Dec 10): every destination is a tick box (none ticked at first, even when there is only one); the button
// reads "Choose a setlist" until one is ticked, then "Add to 1 setlist"; one already holding the song reads "Already in"
// and can't be ticked. Several at once: browser/pickers.browser.test.mjs PK2.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the staging-only "Fill practice band" (?samples=1) gives the band fictional songs;
//   - the invitation link is handed from Rich's phone to Dana's by the test (a person would text it);
//   - the band-start approval is off (composeBrowserRules default; proved in R24/UPG6);
//   - the phone's Back is page.goBack(); what was saved is read from the emulator (listDocs), as well as on screen.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { homeMenuItem, journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };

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

const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
async function songDetails(page, title) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', title); await page.waitForTimeout(600);
  if (await page.locator('#song-info-modal.on').count()) return;
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on .sd-summary');
}

test('ADD1 Add to setlist and Add to rehearsal: the destination shown, nothing saved until Add; ×, Back and outside cancel; one Add says where it went; the musician sees it', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rowan = await J.phone('ADD1-rowan', [], null, CTX), dana = await J.phone('ADD1-dana', [], null, CTX);
  const page = rowan.page, dp = dana.page;
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.startBand(rowan, 'Rowan', 'rowan.add@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana.add@example.test', BAND);
  await J.addRehearsal(page, { months: 1, day: 10, title: 'Thursday run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const setlists = async () => Object.values(await listDocs(testEnv, `bands/${B}/setlists`));
  const count = async (name, title) => ((await setlists()).find((s) => s.name === name).songs || []).filter((r) => r && r.t === title).length;
  const agendas = async () => Object.values(await listDocs(testEnv, `bands/${B}/agendas`));
  const all = await setlists();
  assert.ok(all.length >= 1, 'the practice band has setlists');
  // A song the first setlist doesn't have yet.
  const titles = Object.values(await listDocs(testEnv, `bands/${B}/library`)).map((x) => x.title).sort();
  const SONG = titles.find((t) => !(all[0].songs || []).some((r) => r && r.t === t));
  assert.ok(SONG, 'a song to add');

  // ── Several setlists: they're listed, one is chosen, and nothing is written until Add. ──
  await J.closeOverlays(page);
  await songDetails(page, SONG);
  await page.click('#song-info-modal .sd-add-setlist');
  await page.waitForSelector('#oot-song-pick .sp-add');
  const rows = page.locator('#oot-song-pick button.sp-row');
  const n = await rows.count();
  const target = all[0];
  assert.ok(target, 'a setlist without ' + SONG);
  const before = await count(target.name, SONG);
  assert.equal(n, all.length, 'every setlist is a tick box');
  assert.equal(await page.locator('#oot-song-pick button.sp-row[role="checkbox"][aria-checked="true"]').count(), 0, 'none ticked yet');
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Choose a setlist', 'one clear action at the bottom');
  assert.ok(await page.isDisabled('#oot-song-pick .sp-add'), 'nothing ticked: the button is off');
  // × cancels.
  await page.locator('#oot-song-pick button.sp-row', { hasText: target.name }).first().click();
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Add to 1 setlist');
  await page.click('#oot-song-pick .sp-close');
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('#oot-song-pick').count(), 0);
  assert.equal(await count(target.name, SONG), before, '× added nothing');
  // Back cancels.
  await page.click('#song-info-modal .sd-add-setlist');
  await page.waitForSelector('#oot-song-pick .sp-add');
  await phoneBack(page);
  assert.equal(await page.locator('#oot-song-pick').count(), 0, 'Back closes the drawer');
  assert.ok(await page.locator('#song-info-modal.on').count(), 'Song details is still open');
  await page.waitForTimeout(800);
  assert.equal(await count(target.name, SONG), before, 'Back added nothing');
  // Tapping outside cancels.
  await page.click('#song-info-modal .sd-add-setlist');
  await page.waitForSelector('#oot-song-pick .sp-add');
  await page.mouse.click(206, 20);
  await page.waitForTimeout(800);
  assert.equal(await page.locator('#oot-song-pick').count(), 0, 'outside closes the drawer');
  assert.equal(await count(target.name, SONG), before, 'outside added nothing');
  // Add: chosen, one tap (a quick second tap too), the drawer closes and says where it went.
  await page.click('#song-info-modal .sd-add-setlist');
  await page.waitForSelector('#oot-song-pick .sp-add');
  await page.locator('#oot-song-pick button.sp-row', { hasText: target.name }).first().click();
  assert.equal(await page.locator('#oot-song-pick button.sp-row', { hasText: target.name }).first().getAttribute('aria-checked'), 'true', 'ticked');
  await page.locator('#oot-song-pick .sp-add').dblclick().catch(() => {});
  const breaks = (target.songs || []).filter((r) => r && r.divider).length;
  await waitForToast(page, (t) => t.text === 'Added to ' + target.name + (breaks ? ' · Set ' + (breaks + 1) : ''));
  assert.equal(await page.locator('#oot-song-pick').count(), 0, 'the drawer closed');
  await page.waitForTimeout(1500);
  assert.equal(await count(target.name, SONG), before + 1, 'added once');
  // Opened again: that setlist now says it already has the song and can't add it twice.
  await page.click('#song-info-modal .sd-add-setlist');
  await page.waitForSelector('#oot-song-pick .sp-add');
  const hasRow = page.locator('#oot-song-pick button.sp-row', { hasText: target.name }).first();
  assert.ok(await hasRow.isDisabled(), 'already there: it can\'t be ticked');
  assert.match(await hasRow.innerText(), /Already in/);
  assert.ok(await page.isDisabled('#oot-song-pick .sp-add'), 'nothing ticked: Add is off');
  await page.click('#oot-song-pick .sp-close');

  // ── One rehearsal: a tick box like the rest, a cue, Add. ──
  await page.click('#song-info-modal .sd-add-reh');
  await page.waitForSelector('#oot-song-pick .sp-add');
  assert.equal(await page.locator('#oot-song-pick button.sp-row').count(), 1, 'one rehearsal: one tick box');
  assert.match(await page.innerText('#oot-song-pick button.sp-row'), /Thursday run-through/);
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Choose a rehearsal');
  await page.fill('#oot-song-pick .sp-cue', 'Work on the ending');
  await page.click('#oot-song-pick .sp-close');
  await page.waitForTimeout(1200);
  assert.ok(!(await agendas()).some((a) => (a.songs || []).includes(SONG)), '× added nothing to the rehearsal');
  await page.click('#song-info-modal .sd-add-reh');
  await page.waitForSelector('#oot-song-pick .sp-add');
  await page.fill('#oot-song-pick .sp-cue', 'Work on the ending');
  await page.click('#oot-song-pick button.sp-row');
  assert.equal(await page.innerText('#oot-song-pick .sp-add'), 'Add to 1 rehearsal');
  await page.click('#oot-song-pick .sp-add');
  await waitForToast(page, (t) => /^Added to Thursday run-through · .* — “Work on the ending”$/.test(t.text));
  assert.equal(await page.locator('#oot-song-pick').count(), 0, 'the drawer closed');
  await page.waitForTimeout(1500);
  const ag = (await agendas()).find((a) => (a.songs || []).includes(SONG));
  assert.ok(ag && ag.songs.filter((x) => x === SONG).length === 1 && ag.cues[SONG] === 'Work on the ending', 'on the rehearsal once, with its cue');

  // ── Dana's phone: the song in the setlist, and on the rehearsal with Rich's cue. ──
  await J.openTab(dp, 'cal', '#sc-cal .dc');
  await J.toMonth(dp, 1);
  await dp.locator('#sc-cal .dc', { has: dp.locator('.dn', { hasText: /^10$/ }) }).first().click();
  await dp.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  await dp.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await dp.waitForSelector('#gig-detail-modal.on .reh-song-line');
  assert.ok((await dp.locator('#gig-detail-modal .reh-song-line', { hasText: SONG }).first().innerText()).replace(/\s+/g, ' ').includes('Work on the ending'), 'Dana sees the song and the cue on the rehearsal');
  await dp.evaluate(() => document.body.classList.add('light'));
  const songLine = dp.locator('#gig-detail-modal .reh-song-line', { hasText: SONG }).first();
  // Stage Blue sheets (css/oot-sheets.css): the song is drawn in the value colour (navy in light) on a white field card.
  assert.equal(await songLine.locator('.reh-song').evaluate(el => getComputedStyle(el).webkitTextFillColor), 'rgb(11, 24, 48)');
  assert.equal(await songLine.evaluate(el => getComputedStyle(el.closest('.r366-gig-field')).backgroundColor), 'rgb(255, 255, 255)');
  assert.equal(await songLine.locator('.reh-cue').evaluate(el => getComputedStyle(el).color), 'rgb(83, 54, 119)');
  await dp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  const songsNow = ((await setlists()).find((x) => x.name === target.name).songs || []).filter((r) => r && !r.divider).length;
  await J.openTab(dp, 'sets', '#sll');
  await dp.waitForFunction(({ name, n }) => Array.from(document.querySelectorAll('#sll .slc')).some((c) => c.innerText.includes(name) && new RegExp('\\b' + n + ' songs').test(c.innerText)), { name: target.name, n: songsNow }, { timeout: 15000 });

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  await rowan.ctx.close(); await dana.ctx.close();
});
