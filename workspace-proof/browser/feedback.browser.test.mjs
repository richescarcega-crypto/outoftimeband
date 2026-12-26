// Browser story FB1: Send feedback in the outside-band beta, with two fictional bands.
// Lee, a musician in Harbor Street Band who joined the beta, starts adding a song, hits a problem,
// opens ⋮ → Send feedback from the Add Song screen, attaches a screenshot they chose, sends it on a dead connection
// (it waits on the phone, then one Retry sends exactly one report), and is back in their song with every word intact.
// Rich, the beta administrator, finds it in the dashboard's Feedback inbox next to a bandmate's report about the same
// thing and an idea from another band, groups the two bug reports, and marks them Fixed with the build and a note.
// Lee opens the app later and sees the fix note in My feedback. Testers see only their own reports.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the beta administrator document is created directly in the emulator, standing in for Rich creating
//     betaAdmins/{his uid} in the Firebase console (no app account can — rules test R21.5);
//   - the band codes are copied from the leaders' phones by the test (a leader texts it to Rich);
//   - `?accounts=1` and the emulator test build stand in for the staging build; phones are emulated;
//   - the dead connection is Playwright's offline switch on Lee's phone (the browser's own offline mode);
//   - the screenshot Lee "chooses" is a picture file handed to the file picker (setInputFiles);
//   - the "only one report" and "no song text sent" checks read the stored reports with rules disabled (an auditor's
//     read, not an app path); who may read what is proven through the rules in R22.
// OOT_WRITE_FEEDBACK_SAMPLES=1 writes the screenshots to docs/audit/2026-11-29-app-audit/samples/feedback/.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys, PW, flyerSize } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const WRITE = process.env.OOT_WRITE_FEEDBACK_SAMPLES === '1';
const OUT = WRITE ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'feedback') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-feedback-'));
const shot = async (page, name) => { await page.waitForTimeout(200); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const SONG = 'Harbor Lights Shuffle', ARTIST = 'The Fictional Tides';
const LEE_WORDS = 'I typed the song name and artist, tapped Find, and the list never loaded. I waited a minute and nothing happened.';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
  testEnv = await initTestEnv();
  await testEnv.clearFirestore(); await clearAuthUsers();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

async function homeMenu(page, label) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  return homeMenuItem(page, label);
}
/** Tap a Home ⋮ item that appears once the account's beta status has loaded (a person closes and reopens the menu). */
async function tapHomeItem(page, label) {
  for (let i = 0; i < 30; i++) {
    const item = await homeMenu(page, label);
    if (await item.count()) { await item.first().click(); return; }
    await J.closeSheet(page); await page.waitForTimeout(500);
  }
  throw new Error('Home ⋮ never showed ' + label);
}
async function bandCode(page) {
  await tapHomeItem(page, 'About the beta');
  await page.waitForSelector('#oot-beta-notice .bn-code');
  const code = (await page.innerText('#oot-beta-notice .bn-code')).trim();
  await page.click('#oot-beta-notice .bn-close, #oot-beta-notice .bn-keep');
  return code;
}
async function uidOf(email) {
  const r = await fetch(`http://${AUTH.host}:${AUTH.port}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo-api-key`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PW, returnSecureToken: true }) });
  return (await r.json()).localId;
}
/** Every report as stored (auditor's read with rules off — a named shortcut). */
async function stored() {
  let out = [];
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const qs = await ctx.firestore().collection('betaFeedback').get();
    out = await Promise.all(qs.docs.map(async (d) => { const s = await ctx.firestore().doc('betaFeedback/' + d.id + '/shot/img').get(); return Object.assign({ id: d.id, _shot: s.exists }, d.data()); }));
  });
  return out;
}
/** The Send feedback entry is the last item of this tab's ⋮ (Home: just above Sign out, which stays last). */
async function entryIsLast(page, tab, ready, open, items) {
  await J.openTab(page, tab, ready);
  await page.click(open);
  // Dec 10 (Rich: "the Chat ⋮ is not opening, I can't see it"): the menu must be on screen and on top, not just present.
  // (A check only: elementFromPoint is read through page.evaluate; nothing is driven that way.)
  const first = page.locator(items).first();
  await first.waitFor({ state: 'visible', timeout: 5000 });
  const box = await first.boundingBox(), vp = page.viewportSize();
  if (process.env.OOT_FB_SHOTS) await page.screenshot({ path: process.env.OOT_FB_SHOTS + '/menu-' + tab + '.png' });
  assert.ok(box && box.y >= 0 && box.y + box.height <= vp.height && box.x >= 0 && box.x + box.width <= vp.width, tab + ' ⋮ is on screen: ' + JSON.stringify(box));
  const onTop = await page.evaluate(([sel, x, y]) => { const el = document.elementFromPoint(x, y); return !!(el && el.closest(sel)); }, [items, box.x + box.width / 2, box.y + box.height / 2]);
  assert.ok(onTop, tab + ' ⋮ is on top of the screen, not behind it');
  const labels = (await page.locator(items).allInnerTexts()).map(flat).filter(Boolean);
  const want = tab === 'home' ? labels[labels.length - 2] : labels[labels.length - 1];
  assert.match(want || '', /^(💬 )?Send feedback/, tab + ' ⋮ ends with Send feedback: ' + labels.join(' | '));
  if (tab === 'home') assert.match(labels[labels.length - 1], /(^| )Sign out$/);
  // Close it as a person would: the backdrop of a sheet, or the same ⋮ again.
  // (A sheet closes with its ×; the tall Home sheet can reach the top of a small screen.)
  if (await page.locator('.oot-action-backdrop').count()) await page.locator('.oot-action-backdrop .songs-sheet-x').first().click(); else await page.click(open);
  await page.waitForFunction(() => !document.querySelector('.oot-action-backdrop, #home-menu-popup, #cal-more-menu, .cal-ev-menu'));
}
async function feedbackFromSongEditor(page) {
  // The song's ⋮, or the one already back on screen after Cancel (CLOSE-BACK-ALL: at once since MENU-RETURN-FLASH).
  if (!(await page.locator('.oot-action-backdrop[data-oot-returned] .cal-ev-menu[data-for="song-editor"]').count())) await page.click('#song-info-modal.on #si-more');
  await page.locator('.cal-ev-menu[data-for="song-editor"] .oot-fb-entry').click();
  await page.waitForSelector('#oot-fb .fb-card');
}
const songDraft = (page) => page.evaluate(() => ({ open: !!document.querySelector('#song-info-modal.on'), title: document.getElementById('si-title-edit').value, artist: document.getElementById('si-artist-edit').value }));

test('FB1 Send feedback: from a half-added song, offline then one retry, back to the intact draft; Rich groups, fixes, and the tester sees the note', { timeout: 420000 }, async () => {
  // ── Rich: an ordinary account, made beta administrator in the console (shortcut). ──
  const rich = await J.phone('fb-rich');
  await J.startBand(rich, 'Rich B', 'rich.fb@example.test', 'Beta Office Band');
  const richUid = await uidOf('rich.fb@example.test');
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('betaAdmins/' + richUid).set({ note: 'console' }); });

  // ── Two fictional bands; each leader sends Rich the band code from Home ⋮ → About the beta. ──
  const pat = await J.phone('fb-pat');
  await J.startBand(pat, 'Pat Harbor', 'pat.fb@harbor.test', 'Harbor Street Band');
  const leeLink = await J.inviteLink(pat.page);
  // Request 277: not in the beta yet, and Send feedback is still there (every band can send feedback).
  await J.openTab(pat.page, 'songs', '#songs-menu-btn');
  await pat.page.click('#songs-menu-btn');
  await pat.page.locator('#songs-action-sheet .oot-fb-entry').waitFor({ state: 'visible', timeout: 10000 });   // every band, beta or not
  await pat.page.mouse.click(6, 6);
  const harborCode = await bandCode(pat.page);
  const morgan = await J.phone('fb-morgan');
  await J.startBand(morgan, 'Morgan Vale', 'morgan.fb@velvet.test', 'Velvet Static Trio');
  const velvetCode = await bandCode(morgan.page);

  await rich.page.reload(); await J.homeShows(rich.page, 'Beta Office Band');
  await tapHomeItem(rich.page, 'Beta dashboard');
  await rich.page.waitForSelector('#oot-beta-dash .bd-code');
  for (const [code, name] of [[harborCode, 'Harbor Street Band'], [velvetCode, 'Velvet Static Trio']]) {
    // The dashboard redraws after the previous band is added, which can empty the code box between fill and tap;
    // retry (up to 3 times) only when the app says the box held no valid code.
    for (let i = 0; ; i++) {
      await rich.page.fill('#oot-beta-dash .bd-code', code);
      await rich.page.click('#oot-beta-dash .bd-add');
      const ok = await rich.page.locator('#oot-beta-dash .bd-add-msg', { hasText: name + ' is in the beta.' }).waitFor({ timeout: 15000 }).then(() => true, () => false);
      if (ok) break;
      const said = await rich.page.innerText('#oot-beta-dash .bd-add-msg').catch(() => '?');
      if (i >= 2 || !/look like a band code/.test(said)) throw new Error('Add band ' + code + ': ' + said);
      await rich.page.waitForTimeout(500);
    }
  }
  await rich.page.click('#oot-beta-dash .bd-x');

  // ── Lee joins Harbor Street Band and the beta (the beta terms on Lee's own phone). ──
  const lee = await J.phone('fb-lee');
  await J.join(lee, leeLink, 'Lee Park', 'lee.fb@harbor.test', 'Harbor Street Band', 'join');
  const page = lee.page;

  // One compact entry, at the foot of every tab's ⋮.
  await entryIsLast(page, 'home', '#home-menu-btn', '#home-menu-btn', '#home-menu-popup button');
  await entryIsLast(page, 'cal', '#cal-viewbar .cal-more', '#cal-viewbar .cal-more', '#cal-more-menu button');
  await entryIsLast(page, 'songs', '#songs-menu-btn', '#songs-menu-btn', '#songs-action-sheet .songs-sheet-btn');
  await entryIsLast(page, 'sets', '#setlists-menu-btn', '#setlists-menu-btn', '#setlists-action-sheet .songs-sheet-btn');
  // Dec 10 (Rich: "consistency please"): Chat's ⋮ is the same bottom sheet as Songs, Setlists, Mates and Pay.
  await entryIsLast(page, 'chat', '#chat-menu-btn', '#chat-menu-btn', '#chat-action-sheet .songs-sheet-btn');
  await entryIsLast(page, 'band', '#band-roster-menu-btn', '#band-roster-menu-btn', '#band-roster-action-sheet .songs-sheet-btn');
  if (await page.isVisible('#tb-pay')) await entryIsLast(page, 'pay', '#pay-menu-btn', '#pay-menu-btn', '#pay-action-sheet .songs-sheet-btn');

  // ── Lee starts adding a song… ──
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', SONG);
  await page.fill('#si-artist-edit', ARTIST);
  await shot(page, 'fb-0-add-song-draft');

  // …opens ⋮ → Send feedback from the Add Song screen. It shows exactly what will be sent with it.
  await feedbackFromSongEditor(page);
  // FB-CTX-TUCKED (content audit, Dec 24): what's sent is one tap away (closed), so the build stamp isn't on every tester's form.
  assert.equal(await page.evaluate(() => document.querySelector('#oot-fb .fb-ctx').tagName + ':' + document.querySelector('#oot-fb .fb-ctx').open), 'DETAILS:false');   // read-only probe
  assert.equal(await page.isVisible('#oot-fb .fb-ctx-build'), false, 'the build number is not on the form');
  assert.equal(flat(await page.innerText('#oot-fb .fb-ctx > summary')), 'What’s sent with your report');
  // One tap opens it, as a tester checking would.
  await page.click('#oot-fb .fb-ctx > summary');
  assert.equal(flat(await page.innerText('#oot-fb .fb-ctx-where')), 'Songs → Add Song');
  const build = flat(await page.innerText('#oot-fb .fb-ctx-build'));
  assert.ok(build && build !== 'unknown', 'the app build');
  assert.match(flat(await page.innerText('#oot-fb .fb-ctx-time')), /\d{1,2}:\d{2}/);
  assert.match(flat(await page.innerText('#oot-fb .fb-ctx-from')), /Lee Park · Harbor Street Band/);
  assert.match(flat(await page.innerText('#oot-fb .fb-ctx')), /not what you’ve typed in a song or flyer, and no chat messages/);
  assert.deepEqual((await page.locator('#oot-fb .fb-cat').allInnerTexts()).map(flat), ['Something broke', 'I have an idea', 'Other feedback']);
  await page.click('#oot-fb .fb-cat[data-cat="bug"]');
  assert.equal(flat(await page.innerText('#oot-fb .fb-prompt')), 'What did you try, and what happened?');
  await page.fill('#oot-fb .fb-text', LEE_WORDS);

  // Cancel: back in the song, every word where it was; the feedback words are kept for next time.
  await page.click('#oot-fb .fb-cancel');
  await page.waitForSelector('#oot-fb', { state: 'detached' });
  assert.deepEqual(await songDraft(page), { open: true, title: SONG, artist: ARTIST }, 'cancel returns to the intact song draft');
  await feedbackFromSongEditor(page);
  assert.equal(await page.inputValue('#oot-fb .fb-text'), LEE_WORDS, 'what they wrote is still there');
  assert.equal(await page.getAttribute('#oot-fb .fb-cat[data-cat="bug"]', 'aria-checked'), 'true');

  // A screenshot they choose and see before sending (a picture taken earlier with the phone).
  const pic = path.join(OUT, 'fb-0-add-song-draft.png');   // the picture of the song screen taken earlier
  await page.setInputFiles('#oot-fb .fb-shot-in', pic);
  await page.waitForSelector('#oot-fb .fb-shot-img');
  assert.equal(flat(await page.textContent('#oot-fb .fb-ctx-screenshot')), 'The one you chose');
  await shot(page, 'fb-1-form-from-add-song');

  // ── The connection drops: Send waits on the phone and says so, with the words kept. ──
  await lee.ctx.setOffline(true);
  await page.click('#oot-fb .fb-send');
  await page.locator('#oot-fb .fb-state', { hasText: 'Not sent yet.' }).waitFor({ timeout: 20000 })
    .catch(async (e) => { throw new Error('offline send: ' + flat(await page.innerText('#oot-fb').catch(() => 'no sheet')) + ' / ' + e.message); });
  assert.equal(await page.inputValue('#oot-fb .fb-text'), LEE_WORDS);
  assert.ok(await page.isVisible('#oot-fb .fb-retry'));
  assert.equal((await stored()).length, 0, 'nothing reached the server');
  await shot(page, 'fb-2-not-sent-yet');

  // Lee taps Retry while still offline: still not sent, and it says so again.
  await page.click('#oot-fb .fb-retry');
  await page.locator('#oot-fb .fb-state', { hasText: 'Not sent yet.' }).waitFor({ timeout: 20000 });
  assert.equal((await stored()).length, 0);
  // Back online: the waiting report sends itself (Retry is there for anyone who doesn't want to wait). Both tries
  // reach the server; exactly one report exists, screenshot included.
  await lee.ctx.setOffline(false);
  await page.waitForSelector('#oot-fb .fb-done', { timeout: 60000 });
  await shot(page, 'fb-3-sent');
  await page.waitForTimeout(1500);   // anything still queued from the offline try has landed or been refused by now
  let all = await stored();
  assert.equal(all.length, 1, 'one report, not two');
  const leeReport = all[0];
  assert.equal(leeReport.text, LEE_WORDS);
  assert.equal(leeReport.where, 'Songs → Add Song');
  assert.equal(leeReport.cat, 'bug');
  assert.equal(leeReport.build, build);
  assert.equal(leeReport._shot, true, 'the chosen screenshot came with it');
  assert.ok(!JSON.stringify(leeReport).includes(SONG) && !JSON.stringify(leeReport).includes(ARTIST), 'nothing typed in the song is sent');

  // Done: back in the song, intact, and Lee finishes adding it.
  await page.click('#oot-fb .fb-ok');
  assert.deepEqual(await songDraft(page), { open: true, title: SONG, artist: ARTIST }, 'submitting returns to the intact song draft');
  await page.click('#si-save-btn');
  await page.locator('#library-list', { hasText: SONG }).waitFor({ timeout: 15000 });

  // ── Pat (bandleader, takes part in the study) reports the same problem in their own words. ──
  await J.betaGate(pat.page, 'join', 'Harbor Street Band');   // Pat's open band closed itself when it joined the beta
  await J.openTab(pat.page, 'songs', '#songs-menu-btn');
  await pat.page.click('#songs-menu-btn');
  await pat.page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await pat.page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await feedbackFromSongEditor(pat.page);
  await pat.page.click('#oot-fb .fb-cat[data-cat="bug"]');
  await pat.page.fill('#oot-fb .fb-text', 'Find on Add Song spins forever for me too.');
  await pat.page.click('#oot-fb .fb-send');
  await pat.page.waitForSelector('#oot-fb .fb-done', { timeout: 20000 });
  // My feedback: Pat's own report only — never Lee's.
  await pat.page.click('#oot-fb .fb-tab[data-v="mine"]');
  assert.deepEqual((await pat.page.locator('#oot-fb .fb-item-text').allInnerTexts()).map(flat), ['Find on Add Song spins forever for me too.']);
  await pat.page.click('#oot-fb .fb-x');
  await pat.page.click('#song-info-modal.on [aria-label="Close song details"]');

  // Also from Make flyer: Pat's unsaved choice is still there after Cancel.
  const d = new Date(); d.setDate(d.getDate() + 6);
  const months = (d.getFullYear() - new Date().getFullYear()) * 12 + d.getMonth() - new Date().getMonth();
  await J.addGig(pat.page, { months, day: d.getDate(), name: 'Pier Party', venue: 'The Fictional Pier', settime: '8:00' });
  await J.openGig(pat.page, { months, day: d.getDate() });
  await pat.page.click('#r366-gig-flyer');
  await pat.page.waitForSelector('#oot-flyer .fly-canvas');
  await flyerSize(pat.page, 'feed');
  await pat.page.click('#oot-flyer .fly-more');
  await pat.page.locator('.cal-ev-menu[data-for="flyer-editor"] .oot-fb-entry').click();
  assert.equal(flat(await pat.page.textContent('#oot-fb .fb-ctx-where')), 'Calendar → Make flyer');
  await pat.page.click('#oot-fb .fb-cancel');
  assert.equal(await pat.page.getAttribute('#oot-flyer .fly-canvas', 'data-format'), 'feed', 'the flyer is as Pat left it');
  await J.closeOverlays(pat.page);

  // ── Morgan (Velvet Static Trio) sends an idea from Setlists. ──
  await J.betaGate(morgan.page, 'join', 'Velvet Static Trio');
  await J.openTab(morgan.page, 'sets', '#setlists-menu-btn');
  await morgan.page.click('#setlists-menu-btn');
  await morgan.page.locator('#setlists-action-sheet .oot-fb-entry').click();
  await morgan.page.click('#oot-fb .fb-cat[data-cat="idea"]');
  await morgan.page.fill('#oot-fb .fb-text', 'Could a setlist show the total time of each set?');
  await morgan.page.click('#oot-fb .fb-send');
  await morgan.page.waitForSelector('#oot-fb .fb-done', { timeout: 20000 });
  await morgan.page.click('#oot-fb .fb-ok');

  // ── Rich's Feedback inbox. ──
  const R = rich.page;
  await R.reload(); await J.homeShows(R, 'Beta Office Band');
  await tapHomeItem(R, 'Beta dashboard');
  await R.locator('#oot-beta-dash [data-view="feedback"]', { hasText: 'Feedback (3 new)' }).click();
  await R.waitForSelector('#oot-beta-dash .bd-fb');
  const leeRow = R.locator('#oot-beta-dash .bd-fb', { hasText: 'Lee Park' });
  const leeText = flat(await leeRow.innerText());
  for (const want of ['Lee Park', 'Harbor Street Band', 'Something broke', 'Songs → Add Song', 'build ' + build, LEE_WORDS]) assert.ok(leeText.includes(want), 'inbox row shows ' + want + ': ' + leeText);
  // Bugs apart from ideas; by band; by feature.
  await R.click('#oot-beta-dash [data-fbcat="bug"]');
  assert.equal(await R.locator('#oot-beta-dash .bd-fb').count(), 2);
  await R.click('#oot-beta-dash [data-fbcat="idea"]');
  assert.deepEqual((await R.locator('#oot-beta-dash .bd-fb .bd-fb-who').allInnerTexts()).map(flat), ['Morgan Vale']);
  await R.click('#oot-beta-dash [data-fbcat="all"]');
  await R.selectOption('#oot-beta-dash .bd-fb-band', velvetCode);
  assert.equal(await R.locator('#oot-beta-dash .bd-fb').count(), 1);
  await R.selectOption('#oot-beta-dash .bd-fb-band', 'all');
  await R.selectOption('#oot-beta-dash .bd-fb-area', 'Songs');
  assert.equal(await R.locator('#oot-beta-dash .bd-fb').count(), 2);
  // The screenshot Lee chose.
  await leeRow.locator('.bd-fb-shot').click();
  await R.waitForSelector('#oot-beta-dash .bd-fb-shotimg');
  // Group the two Add Song reports as one issue: each keeps its own words.
  await R.locator('#oot-beta-dash .bd-fb', { hasText: 'Lee Park' }).locator('.bd-fb-pick').check();
  await R.locator('#oot-beta-dash .bd-fb', { hasText: 'Pat Harbor' }).locator('.bd-fb-pick').check();
  await R.click('#oot-beta-dash .bd-fb-group');
  await R.locator('#oot-beta-dash .bd-fb-msg', { hasText: '2 reports grouped as one issue.' }).waitFor();
  const card = R.locator('#oot-beta-dash .bd-fb-card', { hasText: 'Lee Park' });
  assert.equal(await card.locator('.bd-fb').count(), 2);
  const words = (await card.locator('.bd-fb-text').allInnerTexts()).map(flat);
  assert.deepEqual(words, ['“' + LEE_WORDS + '”', '“Find on Add Song spins forever for me too.”']);
  // Pat takes part in the study: from the report to Pat's activity, and back.
  await card.locator('.bd-fb', { hasText: 'Pat Harbor' }).locator('.bd-fb-activity').click();
  await R.waitForSelector('#oot-beta-dash .bd-person-fb');
  assert.match(flat(await R.innerText('#oot-beta-dash .bd-body')), /Pat Harbor[^]*Their feedback[^]*Find on Add Song spins forever/i);
  await R.click('#oot-beta-dash .bd-fb-goto');
  await R.waitForSelector('#oot-beta-dash .bd-fb.bd-fb-focus');
  await shot(R, 'fb-4-inbox-grouped');
  // Fixed, with the build to retest on and a short note — for the whole group.
  const fixBuild = 'r1002-fb';
  const fixed = R.locator('#oot-beta-dash .bd-fb-card', { hasText: 'Lee Park' });
  await fixed.locator('.bd-fb-status').selectOption('fixed');
  await R.locator('#oot-beta-dash .bd-fb-card', { hasText: 'Lee Park' }).locator('.bd-fb-build').fill(fixBuild);
  await R.locator('#oot-beta-dash .bd-fb-card', { hasText: 'Lee Park' }).locator('.bd-fb-note').fill('Find loads results again — try adding your song once more.');
  await R.locator('#oot-beta-dash .bd-fb-card', { hasText: 'Lee Park' }).locator('.bd-fb-save').click();
  await R.locator('#oot-beta-dash .bd-fb-msg', { hasText: 'Saved: Fixed for all 2 reports.' }).waitFor({ timeout: 15000 });
  all = await stored();
  assert.deepEqual(all.filter((r) => r.status === 'fixed').map((r) => r.name).sort(), ['Lee Park', 'Pat Harbor']);
  assert.ok(all.every((r) => r.text && !r.text.startsWith('“')), 'the testers’ words are stored as they wrote them');

  // ── Later, Lee opens the app: told once, and My feedback shows what to retest. ──
  await page.reload(); await J.homeShows(page, 'Harbor Street Band');
  await waitForToast(page, (t) => /The GigLine team fixed something you reported \(build r1002-fb\)/.test(String(t.text || t)), 20000);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup .oot-fb-entry', { hasText: 'Send feedback · 1 update' }).click();
  await page.click('#oot-fb .fb-tab[data-v="mine"]');
  const mine = page.locator('#oot-fb .fb-item');
  assert.equal(await mine.count(), 1, 'Lee sees only Lee’s report');
  const line = flat(await mine.innerText());
  assert.match(line, /Fixed/);
  assert.ok(line.includes('Fixed in build r1002-fb — Find loads results again — try adding your song once more. Please try it again.'), line);
  assert.ok(line.includes(LEE_WORDS));
  await shot(page, 'fb-5-my-feedback-fixed');
  // Seen: the entry no longer counts it as an update.
  await page.click('#oot-fb .fb-x');
  // Home ⋮ is back after the ×, rebuilt fresh (CLOSE-BACK-ALL; at once since MENU-RETURN-FLASH).
  await page.waitForSelector('#home-menu-popup[data-oot-returned]');
  assert.equal(flat(await page.locator('#home-menu-popup .oot-fb-entry .songs-sheet-btn-label').innerText()), 'Send feedback');
});

// FB-ERR (CRASH-CAPTURE, beta plan Dec 21): the app's own errors are kept on the phone and offered in Send feedback,
// ticked, with every line shown. Sent once, the list starts over. Unticked, the words go alone.
// Shortcuts: the errors are raised in the page with page.evaluate (a real crash can't be made on purpose through the
// screens): one from an app file, one from another site's script (ignored), one with an e-mail address (scrubbed).
// The stored report is an auditor's read with rules off.
test('FB-ERR app problems this phone noticed: offered ticked in Send feedback, lines shown, scrubbed, sent once', { timeout: 240000 }, async () => {
  const sam = await J.phone('fb-sam');
  await J.startBand(sam, 'Sam Okafor', 'sam.fberr@example.test', 'Night Shift');
  const page = sam.page;
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.evaluate((o) => {
    const fire = (message, filename, lineno) => window.dispatchEvent(new ErrorEvent('error', { message, filename, lineno }));
    fire('TypeError: Cannot read properties of undefined (reading \'songs\')', o + '/index.html?v=x', 42001);
    fire('Uncaught ReferenceError: ad is not defined', 'https://ads.example.net/tag.js', 3);
    fire('Sync failed for sam.fberr@example.test', o + '/js/oot-chat-store.js', 88);
  }, new URL(page.url()).origin);
  await page.click('#songs-menu-btn');
  await page.locator('#songs-action-sheet .oot-fb-entry').click();
  await page.waitForSelector('#oot-fb .fb-card');
  assert.equal(flat(await page.innerText('#oot-fb .fb-errs-lab')), 'Include the 2 app problems this phone noticed');
  assert.equal(await page.isChecked('#oot-fb .fb-errs-in'), true, 'ticked to start');
  await page.click('#oot-fb .fb-errs-det summary');
  const lines = (await page.locator('#oot-fb .fb-errs-det li').allInnerTexts()).map(flat);
  assert.equal(lines.length, 2);
  if (process.env.OOT_FB_SHOTS) for (const light of [false, true]) { await page.evaluate((l) => document.body.classList.toggle('light', l), light); await page.locator('#oot-fb .fb-errs').scrollIntoViewIfNeeded(); await page.screenshot({ path: process.env.OOT_FB_SHOTS + '/fb-errs-' + (light ? 'light' : 'dark') + '.png' }); }
  await page.evaluate(() => document.body.classList.remove('light'));
  assert.match(lines[0], / · Songs · Sync failed for \[email\] \(oot-chat-store\.js:88\)/);
  assert.match(lines[1], /Cannot read properties of undefined \(reading 'songs'\) \(index\.html:42001\)/);
  assert.ok(!lines.join(' ').includes('ads.example.net') && !lines.join(' ').includes('sam.fberr@'), 'no other sites, no e-mail');
  await page.click('#oot-fb .fb-cat[data-cat="bug"]');
  await page.fill('#oot-fb .fb-text', 'The song list went blank.');
  await page.click('#oot-fb .fb-send');
  await page.waitForSelector('#oot-fb .fb-done', { timeout: 20000 });
  const mine = (await stored()).filter((r) => r.name === 'Sam Okafor');
  assert.equal(mine.length, 1);
  assert.match(mine[0].text, /^The song list went blank\.\n\n— App problems this phone noticed —\n.*oot-chat-store\.js:88.*\n.*index\.html:42001/);
  await page.click('#oot-fb .fb-ok');
  // Sent once: the next report starts with none.
  await page.click('#songs-menu-btn');
  await page.locator('#songs-action-sheet .oot-fb-entry').click();
  await page.waitForSelector('#oot-fb .fb-card');
  assert.equal(await page.locator('#oot-fb .fb-errs').count(), 0, 'nothing left to include');
  await sam.ctx.close();
});
