// Browser story BAND1: one real band task, both roles. Rich (leader) finds a song, checks the version (its key, BPM,
// lead vocal, length and the exact practice recording), adds it to Thursday's rehearsal with a cue and to the gig's
// setlist, and opens the gig from the Calendar. Dana (musician) sees the cue on the rehearsal and the song in the gig's
// setlist, from the same Song details screen; Back returns each of them to exactly where they were. Along the way:
// ⋮ menus, icons, Save, Delete and Back in both roles; and an unsaved reorder survives a removed song and a bandmate's edit.
//
// Shortcuts (named, per CLAUDE.md): the staging-only "Fill practice band" (?samples=1) gives the band fictional songs
// with links; `?accounts=1` and the emulator test build; the phone's Back is page.goBack(); a touch drag is sent with
// CDP touch events; outside links (YouTube, practice) are blocked and the address the app asked for is what counts.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_BANDTASK_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'bandtask') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-bandtask-'));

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

const shot = async (page, name) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };
const dayOf = (months, day) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); d.setDate(day); return d; };
async function finger(page, from, to, steps = 14) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y }] });
  await page.waitForTimeout(120);
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps }] }); await page.waitForTimeout(30); }
  await page.waitForTimeout(250);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  await page.waitForTimeout(300);
}
const center = async (loc) => { const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const editorRows = (page) => page.$$eval('#ssl .sr:not(.sr-break)', (rs) => rs.map((r) => (r.querySelector('span[style*="font-size:16px"]') || r).textContent.trim()));
async function openDay(page, months, day) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
}
async function findSong(page, title) {
  await J.openTab(page, 'songs', '#song-search');
  await page.fill('#song-search', title); await page.waitForTimeout(600);
  return page.locator('#library-list .song-lib-card', { hasText: title }).first();
}
const askedFor = async (ctx, page, click) => {
  let url = ''; const on = (r) => { if (!url && !/127\.0\.0\.1|localhost/.test(r.url())) url = r.url(); };
  ctx.on('request', on);
  const [ext] = await Promise.all([ctx.waitForEvent('page', { timeout: 5000 }), click()]);
  await page.waitForTimeout(700); ctx.off('request', on); await ext.close();
  return url;
};

test('BAND1 a leader finds a song, checks the version, adds it to a rehearsal with a cue and to the gig\'s setlist, and opens the gig; a musician sees the cue and the setlist on the same song screen; Back returns both to where they were; an unsaved reorder survives a removed song and a bandmate\'s edit', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('BAND1-rich', [], null, CTX), dana = await J.phone('BAND1-dana', [], null, CTX);
  const page = rich.page, dp = dana.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', BAND);
  // The week: a rehearsal on the 10th and a gig on the 14th, next month.
  await J.addRehearsal(page, { months: 1, day: 10, title: 'Thursday run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });
  await J.addGig(page, { months: 1, day: 14, name: 'Harbor Night', venue: 'Harbor Lights', settime: '8:00 PM' });
  // The gig's setlist, made from its Calendar card (Add setlist).
  await openDay(page, 1, 14);
  await page.click('#cal-drawer .r633-setlist-pill');
  await page.waitForSelector('#app-prompt-input', { state: 'visible' });   // "Create linked setlist"
  await page.fill('#app-prompt-input', 'Harbor Night set');
  await page.click('#app-prompt-ok');
  await waitForToast(page, (t) => t.text === 'Linked setlist created');
  await page.waitForSelector('.setlist-expanded-panel, #se', { timeout: 10000 }).catch(() => {});
  await J.closeOverlays(page);
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  const setlistId = () => listDocs(testEnv, `bands/${B}/setlists`).then((d) => Object.entries(d).find(([, s]) => s.name === 'Harbor Night set')[0]);

  // 1. Rich finds Valerie: the title opens Song details — the band's key, BPM, lead vocal, length, its practice recording, Lyrics.
  await page.fill('#song-search', '').catch(() => {});
  const song = await findSong(page, 'Valerie');
  const scroll0 = await page.evaluate(() => document.getElementById('sc-songs').scrollTop);
  await song.locator('.song-card-title').click();
  await page.waitForSelector('#song-info-modal.on .sd-summary');
  // SONG-EDITOR-ONE: key, BPM, lead vocal and length are the editor's fields, shown once.
  assert.equal(await page.locator('#song-info-modal .sd-fact').count(), 0, 'no read-only summary repeating the fields');
  for (const id of ['#si-key', '#si-bpm', '#si-vocal', '#si-dur']) assert.equal(await page.locator(id).count(), 1, id);
  await shot(page, 'band1-a-song-details');
  const lib = Object.entries(await listDocs(testEnv, `bands/${B}/library`)).find(([, s]) => s.title === 'Valerie');
  const sd = (await listDocs(testEnv, `bands/${B}/songdetails`))[lib[0]] || {};
  if (sd.practice) assert.equal(await askedFor(rich.ctx, page, () => page.click('#song-info-modal .sd-practice')), sd.practice, 'the exact practice recording');
  else assert.equal((await page.innerText('#song-info-modal .sd-nopractice')).trim(), 'No practice recording yet', 'no practice recording yet: said so (status text, not a button)');
  if (sd.lyrics) assert.equal(await askedFor(rich.ctx, page, () => page.click('#song-info-modal .sd-lyrics')), sd.lyrics, 'its lyrics link');
  await page.waitForTimeout(1500);
  if (!(await page.locator('#song-info-modal.on').count())) { await song.locator('.song-card-title').click(); await page.waitForSelector('#song-info-modal.on .sd-summary'); }
  // Band notes and my notes are two different notes.
  assert.ok(await page.isVisible('#si-notes-tab-band') && await page.isVisible('#si-notes-tab-mine'), 'band notes and my notes are separate');

  // 2. Add to rehearsal… with a cue; Add to setlist… (the gig's).
  await page.click('#song-info-modal .sd-add-reh');
  await page.waitForSelector('#oot-song-pick .sp-row');
  await page.fill('#oot-song-pick .sp-cue', 'Work on the ending');
  await page.locator('#oot-song-pick .sp-row', { hasText: 'Thursday run-through' }).click();
  await page.click('#oot-song-pick .sp-add');   // ADD-DRAWER: nothing is written until Add
  await waitForToast(page, (t) => /^Added to Thursday run-through/.test(t.text));
  await page.click('#song-info-modal .sd-add-setlist');
  await page.waitForSelector('#oot-song-pick .sp-row');
  assert.match(await page.locator('#oot-song-pick .sp-row').first().innerText(), /Harbor Night set[\s\S]*Harbor Night/, 'the next gig\'s setlist is first');
  await shot(page, 'band1-b-add-to-setlist');
  await page.locator('#oot-song-pick .sp-row', { hasText: 'Harbor Night set' }).click();
  await page.click('#oot-song-pick .sp-add');   // ADD-DRAWER: nothing is written until Add
  await waitForToast(page, (t) => t.text === 'Added to Harbor Night set');
  // Back: Song details closes, Songs is where it was (search and scroll).
  await phoneBack(page);
  await page.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 5000 });
  assert.equal(await page.inputValue('#song-search'), 'Valerie');
  assert.ok(Math.abs((await page.evaluate(() => document.getElementById('sc-songs').scrollTop)) - scroll0) < 3);

  // 3. Rich opens the gig from the Calendar: its setlist pill, Valerie at the end.
  await openDay(page, 1, 14);
  assert.match(await page.innerText('#cal-drawer .r633-setlist-pill'), /View setlist/);
  assert.equal(await page.getAttribute('#cal-drawer .r633-setlist-pill', 'aria-label'), 'View setlist: Harbor Night set');
  await page.click('#cal-drawer .r633-setlist-pill');
  await page.waitForSelector('.setlist-expanded-panel');
  const titles = await page.$$eval('.setlist-expanded-panel .setlist-expanded-song', (r) => r.map((x) => x.getAttribute('data-title')));
  assert.equal(titles[titles.length - 1], 'Valerie');

  // 4. Dana: the rehearsal shows Valerie with Rich's cue; the song opens the same Song details; Back → the rehearsal.
  await openDay(dp, 1, 10);
  await dp.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await dp.waitForSelector('#gig-detail-modal.on .reh-song-line');
  const line = (await dp.innerText('#gig-detail-modal .reh-song-line')).replace(/\s+/g, ' ');
  assert.match(line, /Valerie Cue: Work on the ending|Valerie.*Work on the ending/);
  await shot(dp, 'band1-c-dana-rehearsal-cue');
  await dp.click('#gig-detail-modal .reh-song');
  await dp.waitForSelector('#song-info-modal.on .sd-summary');
  // Request 277: the song screen's ⋮ holds Send feedback for everyone; a musician gets no Delete song… in it.
  await dp.click('#si-more');
  await dp.locator('.cal-ev-menu[data-for="song-editor"] .oot-fb-entry').waitFor({ state: 'visible' });
  assert.equal(await dp.locator('.cal-ev-menu[data-for="song-editor"] .si-delete-item').count(), 0, 'a musician gets no Delete song…');
  await dp.mouse.click(6, 6);   // a tap outside the menu closes it
  await dp.locator('.cal-ev-menu[data-for="song-editor"]').waitFor({ state: 'hidden', timeout: 5000 });
  await phoneBack(dp);
  await dp.waitForFunction(() => !document.querySelector('#song-info-modal.on') && !!document.querySelector('#gig-detail-modal.on .reh-song-line'), null, { timeout: 5000 });
  await dp.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  // …and the gig's setlist, from the Calendar: Valerie is in it.
  await openDay(dp, 1, 14);
  await dp.click('#cal-drawer .r633-setlist-pill');
  await dp.waitForSelector('.setlist-expanded-panel');
  assert.ok((await dp.$$eval('.setlist-expanded-panel .setlist-expanded-song', (r) => r.map((x) => x.getAttribute('data-title')))).includes('Valerie'));
  // A setlist song opens the same Song details; Back → the same expanded setlist.
  await dp.locator('.setlist-expanded-panel .setlist-expanded-song[data-title="Valerie"] .setlist-expanded-info').click();
  await dp.waitForSelector('#song-info-modal.on .sd-summary');
  await phoneBack(dp);
  await dp.waitForSelector('.setlist-expanded-panel');
  await shot(dp, 'band1-d-dana-setlist');

  // 5. Rich reorders the setlist without saving; Dana adds a song (her edit arrives); Rich removes one — his order stays.
  // Dana may change setlists because Rich lets everyone (Setlists ⋮ → Who can change setlists; SETLIST-MEMBER-EDIT).
  await J.setlistEdit(page, 'everyone');
  const sid = await setlistId();
  // Give the set a few songs first (Add to setlist… from Songs, as above).
  for (const t of ['September', 'Superstition', 'Proud Mary']) {
    const c = await findSong(page, t);
    await c.locator('.song-card-title').click();
    await page.waitForSelector('#song-info-modal.on .sd-add-setlist');
    await page.click('#song-info-modal .sd-add-setlist');
    await page.locator('#oot-song-pick .sp-row', { hasText: 'Harbor Night set' }).click();
    await page.click('#oot-song-pick .sp-add');   // ADD-DRAWER: nothing is written until Add
    await waitForToast(page, (x) => x.text === 'Added to Harbor Night set');
    await phoneBack(page);
  }
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  const card = page.locator('#sll .slc', { hasText: 'Harbor Night set' }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.waitForSelector('.setlist-expanded-panel');
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.locator('button.songs-sheet-btn', { hasText: 'Reorder songs' }).click();
  await page.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  assert.deepEqual(await editorRows(page), ['Valerie', 'September', 'Superstition', 'Proud Mary']);
  const from = await center(page.locator('#ssl .sr', { hasText: 'Proud Mary' }).locator('.grip'));
  const to = await center(page.locator('#ssl .sr', { hasText: 'Valerie' }));
  await finger(page, from, { x: from.x, y: to.y - 12 });
  assert.deepEqual(await editorRows(page), ['Proud Mary', 'Valerie', 'September', 'Superstition'], 'dragged, not saved');
  // Dana adds Brown Eyed Girl to the same setlist.
  const d1 = await findSong(dp, 'Brown Eyed Girl');
  await d1.locator('.song-card-title').click();
  await dp.waitForSelector('#song-info-modal.on .sd-add-setlist');
  await dp.click('#song-info-modal .sd-add-setlist');
  await dp.locator('#oot-song-pick .sp-row', { hasText: 'Harbor Night set' }).click();
  await dp.click('#oot-song-pick .sp-add');   // ADD-DRAWER: nothing is written until Add
  await waitForToast(dp, (x) => x.text === 'Added to Harbor Night set');
  await page.waitForFunction(() => /Brown Eyed Girl/.test(document.getElementById('ssl').innerText), null, { timeout: 15000 });
  assert.deepEqual(await editorRows(page), ['Proud Mary', 'Valerie', 'September', 'Superstition', 'Brown Eyed Girl'], 'her edit arrived; his order kept, her song at the end');
  // Rich removes September while still reordering.
  await page.locator('#ssl .sr', { hasText: 'September' }).locator('.sr-rm').click();
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.click('#app-confirm-ok');
  await page.waitForFunction(() => !/September/.test(document.getElementById('ssl').innerText), null, { timeout: 15000 });
  assert.deepEqual(await editorRows(page), ['Proud Mary', 'Valerie', 'Superstition', 'Brown Eyed Girl'], 'the removal kept his unsaved order');
  await shot(page, 'band1-e-reorder-kept');
  await page.click('#sl-save-order-icon');
  await waitForToast(page, (x) => x.text === 'Setlist order saved');
  const saved = (await listDocs(testEnv, `bands/${B}/setlists`))[sid].songs.filter((r) => !r.divider).map((r) => r.t);
  assert.deepEqual(saved, ['Proud Mary', 'Valerie', 'Superstition', 'Brown Eyed Girl'], 'Save order saved what he saw');
  await rich.ctx.close(); await dana.ctx.close();
});
