// STAGE-MODE (approved plan Dec 21; Rich, Dec 22: the stage part worth doing is the setlist itself, big and readable).
// Kit leads Copper Lane; Rue plays bass. Kit adds four songs (one with a band note), a gig, and its setlist with a set
// break, then opens Stage mode before sending it: it says Working draft. Kit publishes; Rue opens Setlists ⋮ →
// Stage mode on her own phone and plays through it: Next, a swipe, the Set 2 card, a page-turner pedal (arrow key),
// bigger text (Stage settings → Text size, from Stage mode's ⋮), close and reopen on the same song, and Back to the start
// after the last song. The screen-sleep note is in Stage settings (the simpler stage screen, Dec 24).
// Shortcuts a musician can't take: emulator accounts; the swipe is a mouse drag (the same pointer events a finger
// sends); the pedal is a key press (what a Bluetooth page-turner sends); screenshots switch the app's theme with
// toggleDarkMode (page.evaluate) to show stage mode stays dark either way.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_THREE_SHOTS || '';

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

function friday() {
  const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1);
  while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
  return { months: 1, day: d.getDate() + 7 };
}
async function addSong(page, title, artist, key, note) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  await page.fill('#si-key', key);
  if (note) await page.fill('#si-notes', note);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function setlistMenu(page, name, label) {
  await J.openTab(page, 'sets', '#sll .slc');
  const card = page.locator('#sll .slc', { hasText: name }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  if (label === 'Stage mode') return page.locator('#sc-sets .sl-stage-go').first().click();   // its own button, under the setlist's title
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: label }).first().click();
}
async function pick(page, titles) {
  await page.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of titles) await page.locator('#picker-list > div', { hasText: t }).first().click();
  await page.click('#song-picker button[onclick="addPickedSongs()"]');
}
const where = (p) => p.innerText('#oot-stagemode .sm-where');
const title = (p) => p.innerText('#oot-stagemode .sm-title');
async function swipeLeft(p) {
  const b = await p.locator('#oot-stagemode .sm-body').boundingBox();
  await p.mouse.move(b.x + b.width * 0.8, b.y + b.height / 2); await p.mouse.down();
  await p.mouse.move(b.x + b.width * 0.5, b.y + b.height / 2, { steps: 5 }); await p.mouse.move(b.x + b.width * 0.2, b.y + b.height / 2, { steps: 5 }); await p.mouse.up();
}
async function themeShots(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); }, mode);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
}

test('STAGE1 Stage mode: a musician plays the sent setlist one song at a time: Next, swipe, set break, pedal, bigger text, reopen on the same song', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday();
  const kit = await J.phone('STAGE1-kit');
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  const rue = await J.phone('STAGE1-rue');
  await J.join(rue, await J.inviteLink(kit.page), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');

  await J.openTab(kit.page, 'songs', '#library-list');
  await addSong(kit.page, 'Harbor Lights', 'Mira Holt', 'G', 'Kit counts in; tag the last chorus twice');
  await addSong(kit.page, 'Northbound Train', 'Mira Holt', 'A');
  await addSong(kit.page, 'Paper Moon Waltz', 'Juniper Vale', 'D');
  await addSong(kit.page, 'Salt and Rain', 'The Fictionals', 'Em');
  await J.addGig(kit.page, { months: F.months, day: F.day, name: 'Dockside Friday', venue: 'The Copper Kettle', loadin: '6', settime: '8' });
  await J.openTab(kit.page, 'sets', '#setlists-menu-btn');
  await kit.page.click('#setlists-menu-btn');
  await kit.page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await kit.page.fill('#r636-setlist-name', 'Dockside Set');
  const opt = await kit.page.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Dockside Friday/.test(x[1])));
  await kit.page.selectOption('#r636-setlist-gig', opt[0]);
  await kit.page.click('#r636-create-save');
  await waitForToast(kit.page, (t) => t.text === 'Linked setlist created');
  await kit.page.click('#r639-empty-add-songs');
  await pick(kit.page, ['Harbor Lights', 'Northbound Train', 'Paper Moon Waltz', 'Salt and Rain']);
  await kit.page.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 4, null, { timeout: 15000 });
  await kit.page.click('.setlist-edit-x-r886');
  await setlistMenu(kit.page, 'Dockside Set', 'Add set break');
  await kit.page.locator('#oot-breakpick .bp-song', { hasText: 'After Northbound Train' }).first().click();
  await waitForToast(kit.page, (t) => t.text === 'Set 2 starts after Northbound Train');

  // Before it's sent, Kit's Stage mode says it's the working draft.
  await setlistMenu(kit.page, 'Dockside Set', 'Stage mode');
  await kit.page.waitForSelector('#oot-stagemode');
  assert.equal(await kit.page.innerText('#oot-stagemode .sm-draft'), 'Working draft: not published yet');
  await kit.page.click('#oot-stagemode .sm-x');
  await setlistMenu(kit.page, 'Dockside Set', 'Publish for the gig');
  await kit.page.click('#oot-pub .pub-save');
  await waitForToast(kit.page, (t) => /^Published revision 1/.test(t.text));

  // Rue: Setlists ⋮ → Stage mode.
  const p = rue.page;
  await setlistMenu(p, 'Dockside Set', 'Stage mode');
  await p.waitForSelector('#oot-stagemode');
  assert.equal(await p.locator('#oot-stagemode .sm-draft').count(), 0, 'the sent version: no draft label');
  assert.equal(await where(p), 'Set 1 · Song 1 of 4');
  assert.equal(await title(p), 'Harbor Lights');
  assert.equal(await p.innerText('#oot-stagemode .sm-artist'), 'Mira Holt');
  assert.match(await p.innerText('#oot-stagemode .sm-facts'), /Key\s*G/);
  assert.match(await p.innerText('#oot-stagemode .sm-note'), /Band note\s*Kit counts in; tag the last chorus twice/);
  assert.equal(await p.innerText('#oot-stagemode .sm-next'), 'Next: Northbound Train');
  assert.ok(await p.isDisabled('#oot-stagemode .sm-back'), 'nothing before the first song');
  assert.equal(await p.locator('#oot-stagemode .sm-awake, #oot-stagemode .sm-smaller, #oot-stagemode .sm-bigger').count(), 0, 'no screen note or A−/A+ on the stage');
  // Readable from a mic stand: the title is big, and nothing sticks out sideways.
  const big = await p.$eval('#oot-stagemode .sm-title', (e) => parseFloat(getComputedStyle(e).fontSize));
  assert.ok(big >= 44, 'title at least 44px: ' + big);
  assert.ok(await p.evaluate(() => document.getElementById('oot-stagemode').scrollWidth <= window.innerWidth), 'no sideways scroll');
  await themeShots(p, 'stage-mode-song');
  // Stage mode is always dark: the same colours whichever theme the app is in.
  const look = async () => p.evaluate(() => ['#oot-stagemode', '#oot-stagemode .sm-x', '#oot-stagemode .sm-fwd'].map((q) => getComputedStyle(document.querySelector(q)).backgroundColor).join(' | '));
  const darkLook = await look();
  await p.evaluate(() => window.toggleDarkMode());
  assert.equal(await look(), darkLook, 'same in light mode');
  await p.evaluate(() => window.toggleDarkMode());

  // Next (button), then a swipe: Set 2's card, then a pedal press.
  await p.click('#oot-stagemode .sm-fwd');
  assert.equal(await title(p), 'Northbound Train');
  assert.equal(await p.innerText('#oot-stagemode .sm-next'), 'Next: Paper Moon Waltz');
  await swipeLeft(p);
  assert.equal(await where(p), 'Set 2');
  assert.equal(await p.innerText('#oot-stagemode .sm-num'), 'SET BREAK');
  await themeShots(p, 'stage-mode-break');
  await p.keyboard.press('ArrowRight');
  assert.equal(await where(p), 'Set 2 · Song 3 of 4');
  assert.equal(await title(p), 'Paper Moon Waltz');
  await p.keyboard.press('PageUp');
  assert.equal(await where(p), 'Set 2', 'the pedal goes back too');
  await p.keyboard.press('PageDown');

  // Bigger text, remembered: ⋮ → Stage settings → Text size. Whether the screen stays on is said there too.
  await p.click('#oot-stagemode .sm-menu');
  await p.waitForSelector('#oot-stageset');
  assert.match(await p.innerText('#oot-stageset .ss-awake'), /^(This device keeps the screen on while Stage mode is open\.|The screen may sleep: set it to stay on for the show\.)$/);
  await p.click('#oot-stageset .ss-size-plus'); await p.click('#oot-stageset .ss-size-plus');
  assert.equal(await p.innerText('#oot-stageset .ss-size'), '120%');
  await p.click('#oot-stageset .ss-done');
  const bigger = await p.$eval('#oot-stagemode .sm-title', (e) => parseFloat(getComputedStyle(e).fontSize));
  assert.ok(bigger > big * 1.15, `Text size 120% makes it bigger: ${big} → ${bigger}`);

  // A call comes in: close, reopen on the same song at the same size.
  await p.click('#oot-stagemode .sm-x');
  assert.equal(await p.locator('#oot-stagemode').count(), 0);
  await setlistMenu(p, 'Dockside Set', 'Stage mode');
  await p.waitForSelector('#oot-stagemode');
  assert.equal(await title(p), 'Paper Moon Waltz');
  assert.equal(await p.$eval('#oot-stagemode .sm-title', (e) => parseFloat(getComputedStyle(e).fontSize)), bigger);

  // The last song: no next, and the button goes back to the start.
  await p.click('#oot-stagemode .sm-fwd');
  assert.equal(await title(p), 'Salt and Rain');
  assert.equal(await p.innerText('#oot-stagemode .sm-next'), 'Last song of the night');
  assert.equal(await p.innerText('#oot-stagemode .sm-fwd'), 'Back to the start');
  await p.click('#oot-stagemode .sm-fwd');
  assert.equal(await title(p), 'Harbor Lights');
  await p.click('#oot-stagemode .sm-menu');
  await p.click('#oot-stageset .ss-size-minus'); await p.click('#oot-stageset .ss-size-minus');
  await p.click('#oot-stageset .ss-done');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('#oot-stagemode').count(), 0, 'Escape closes it');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');

  // STAGE-TIP (request 504): the Stage mode lesson, offered the first two times, then never; always in ⋮. Shortcut: until it
  // is filmed, the overview's file stands in for it; and "the first time" is this phone's record cleared (it was opened above).
  const film = async (page) => page.evaluate(() => { const l = OOT_HELP.byId(OOT_HELP.TUTORIALS, 'stage-mode'); if (!l.file) { l.file = 'tutorials/overview'; l.len = '2:10'; } localStorage.removeItem('oot_stage_tip'); });
  const filmed = await p.evaluate(() => !!OOT_HELP.byId(OOT_HELP.TUTORIALS, 'stage-mode').file);
  if (!filmed) {
    await setlistMenu(p, 'Dockside Set', 'Stage mode'); await p.waitForSelector('#oot-stagemode');
    assert.equal(await p.locator('.sm-tip').count(), 0, 'no notice before there is a lesson to watch');
    await p.click('#oot-stagemode .sm-x');
  }
  await film(p);
  const openStage = async (page) => { await setlistMenu(page, 'Dockside Set', 'Stage mode'); await page.waitForSelector('#oot-stagemode'); };
  for (const time of ['first', 'second']) {
    await openStage(p);
    await p.waitForSelector('.sm-tip');
    assert.match(await p.innerText('.sm-tip'), /New to Stage mode\? See how to get your lyrics scrolling on stage\. The lesson is always in ⋮ above\.\s*▶ Watch the tutorial · \d+:\d\d\s*Not now/, time);
    const over = await p.evaluate(() => { const t = document.querySelector('.sm-tip').getBoundingClientRect(), b = document.querySelector('#oot-stagemode .sm-body').getBoundingClientRect(), x = document.querySelector('#oot-stagemode .sm-top').getBoundingClientRect(); return t.bottom > b.top + 1 || t.top < x.bottom - 1; });
    assert.equal(over, false, 'it covers neither the song nor the top bar');
    if (time === 'first') await themeShots(p, 'stage-tip');
    await p.click('.sm-tip-no');
    assert.equal(await p.locator('.sm-tip').count(), 0, 'Not now puts it away');
    assert.ok(await p.isVisible('#oot-stagemode'), 'and Stage mode stays open');
    await p.click('#oot-stagemode .sm-x');
  }
  await openStage(p);
  assert.equal(await p.locator('.sm-tip').count(), 0, 'never a third time');
  await p.click('#oot-stagemode .sm-menu');
  await themeShots(p, 'stage-tip-menu');
  await p.click('#oot-stageset .ss-lesson');
  await p.waitForSelector('#oot-help .hlp-card.hlp-playing');
  const top = (page) => page.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !!(e && e.closest('#oot-help')); });
  assert.ok(await top(p), 'the lesson plays on top of Stage mode');
  await p.goBack();   // the phone's Back
  await p.waitForSelector('#oot-help', { state: 'detached' });
  assert.ok(await p.isVisible('#oot-stagemode'), 'back on Stage mode, still open');
  await p.click('#oot-stagemode .sm-x');
  // Kit watches it the first time: it isn't offered again.
  await kit.page.click('.setlist-edit-x-r886').catch(() => {});
  await film(kit.page); await openStage(kit.page);
  await kit.page.click('.sm-tip-watch');
  await kit.page.waitForSelector('#oot-help .hlp-card.hlp-playing');
  assert.ok(await top(kit.page));
  await kit.page.click('#oot-help .hlp-close');
  await kit.page.waitForSelector('#oot-help', { state: 'detached' });
  assert.equal(await title(kit.page), 'Harbor Lights', 'back on the song');
  assert.equal(await kit.page.locator('.sm-tip').count(), 0);
  await kit.page.click('#oot-stagemode .sm-x'); await openStage(kit.page);
  assert.equal(await kit.page.locator('.sm-tip').count(), 0, 'watched: never offered again');
  await kit.page.click('#oot-stagemode .sm-x');
  // Help: the lesson is in Videos to get started, the first heading (FIRST-VIDEOS, Dec 29), right above Your first steps.
  await kit.page.evaluate(() => _ootOpenHelp());
  await kit.page.waitForSelector('#oot-help .hlp-feat[data-t="first"]');
  assert.deepEqual(await kit.page.$$eval('#oot-help .hlp-feat', (e) => e.map((x) => x.getAttribute('data-t'))), ['first', 'start']);
  await themeShots(kit.page, 'stage-help');
  if (await kit.page.getAttribute('#hlp-t-first', 'aria-expanded') !== 'true') await kit.page.click('#hlp-t-first');
  await kit.page.waitForSelector('#hlp-p-first [data-l="stage-mode"]'); await themeShots(kit.page, 'stage-help-open');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await kit.ctx.close(); await rue.ctx.close();
});

test('STAGE2 Stage mode asks a bandleader whose later changes the band never got: play the sent version, or send them first and both phones have the new song', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const F = friday(), kit = await J.phone('STAGE2-kit'), k = kit.page;
  await J.startBand(kit, 'Kit Lane', 'kit@copperlane.example.test', 'Copper Lane');
  const rue = await J.phone('STAGE2-rue'), p = rue.page;
  await J.join(rue, await J.inviteLink(k), 'Rue Park', 'rue@copperlane.example.test', 'Copper Lane');
  await J.openTab(k, 'songs', '#library-list');
  await addSong(k, 'Harbor Lights', 'Mira Holt', 'G'); await addSong(k, 'Salt and Rain', 'The Fictionals', 'Em');
  await J.addGig(k, { months: F.months, day: F.day, name: 'Dockside Friday', venue: 'The Copper Kettle', loadin: '6', settime: '8' });
  await J.openTab(k, 'sets', '#setlists-menu-btn');
  await k.click('#setlists-menu-btn');
  await k.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await k.fill('#r636-setlist-name', 'Dockside Set');
  await k.selectOption('#r636-setlist-gig', (await k.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Dockside Friday/.test(x[1]))))[0]);
  await k.click('#r636-create-save');
  await k.click('#r639-empty-add-songs');
  await pick(k, ['Harbor Lights']);
  await k.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 1, null, { timeout: 15000 });
  await k.click('.setlist-edit-x-r886');
  await setlistMenu(k, 'Dockside Set', 'Publish for the gig');
  await k.click('#oot-pub .pub-save');
  await waitForToast(k, (t) => /^Published revision 1/.test(t.text));
  // Nothing changed since: Stage mode opens straight away.
  await setlistMenu(k, 'Dockside Set', 'Stage mode'); await k.waitForSelector('#oot-stagemode');
  assert.equal(await k.locator('#app-confirm').isVisible(), false, 'no question when the band has it all');
  await k.click('#oot-stagemode .sm-x');
  // Kit adds a song from the song's own page, as a leader would before a show.
  await J.openTab(k, 'songs', '#library-list');
  await k.locator('#library-list').getByText('Salt and Rain', { exact: true }).first().click();
  await k.locator('#song-info-modal .sd-adds button', { hasText: '+ Setlist' }).click(); await k.waitForSelector('#oot-song-pick');
  await k.locator('#oot-song-pick').getByText('Dockside Set').first().click();
  await k.click('#oot-song-pick .sp-add');
  await waitForToast(k, (t) => /^Added to Dockside Set/.test(t.text));
  if (await k.locator('#oot-song-pick').count()) await k.click('#oot-song-pick .sp-close');
  await k.goBack();   // the phone's Back closes the song's page
  await k.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 10000 });
  await setlistMenu(k, 'Dockside Set', 'Stage mode');
  await k.waitForSelector('#app-confirm', { state: 'visible' });
  assert.equal(await k.innerText('#app-confirm-title'), 'The band doesn\'t have the latest changes');
  assert.equal(await k.locator('#oot-stagemode').count(), 0, 'asked before Stage mode opens');
  await themeShots(k, 'stage-unsent');
  await k.click('#app-confirm-cancel');   // Play the sent version
  await k.waitForSelector('#oot-stagemode');
  assert.equal(await where(k), 'Song 1 of 1', 'the version the band has');
  await k.click('#oot-stagemode .sm-x');
  // Send changes first: the usual Publish sheet, then Stage mode opens by itself with the new song.
  await setlistMenu(k, 'Dockside Set', 'Stage mode');
  await k.waitForSelector('#app-confirm', { state: 'visible' });
  await k.click('#app-confirm-ok');
  await k.click('#oot-pub .pub-save');
  await k.waitForSelector('#oot-stagemode', { timeout: 15000 });
  assert.equal(await where(k), 'Song 1 of 2');
  await k.click('#oot-stagemode .sm-x');
  // Rue, never asked anything, has it too.
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.waitForFunction(() => (_ootPubs[String(sets[0].id)] || [])[0].rev === 2, null, { timeout: 15000 });   // read-only: the new version reached this phone
  await setlistMenu(p, 'Dockside Set', 'Stage mode'); await p.waitForSelector('#oot-stagemode');
  assert.equal(await p.locator('#app-confirm').isVisible(), false);
  assert.equal(await where(p), 'Song 1 of 2');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await kit.ctx.close(); await rue.ctx.close();
});
