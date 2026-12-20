// Browser story BV1 (BANDVIEW, the bandleader's Dec 10 phone check): "How your bandmates see you".
// Jo Example signs up through the app's screens and starts a fictional band (Juniper Lane Quartet). Alone in the band,
// he sets his profile photo from Mates ⋮ → My profile photo. After Save, Mates shows "How your bandmates see you": his
// Mates row and a sample Chat message from him, drawn by the same code Mates and Chat use, with the photo he just set.
// Done hides it. The portrait editor offers the same view any time ("See how bandmates see you"), as a sheet with
// Change my profile photo. Then Lee Example signs up from Jo's invite link on a second phone. On Lee's phone: Jo's
// photo beside Jo's band-chat message, on Jo's row in the Chat list (a tap opens it large, with nothing to change), on
// the header of their direct conversation, in Read by on Lee's own message, on the new-message banner, and on Jo's
// Mates card: the same picture
// everywhere, and the same one the preview showed Jo. Jo's own bubbles carry no photo (as in most messaging apps).
// Phone screenshots (390×844, dark and light) go to $OOT_BV_SHOTS (a temp folder otherwise).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - local emulators: both accounts are made through the app's own sign-up screens on the Auth emulator, and the
//     emulators are cleared before the story (rules loaded with composeBrowserRules, whose band-start approval is off);
//   - the picture is handed to the file picker with Playwright's setInputFiles (a person picks it on the phone);
//   - "reopens the app" is a page reload;
//   - read-only page.evaluate probes: whether the light theme is on (the theme itself is switched through Home ⋮ →
//     Display mode) and the src of pictures to compare; nothing is written through them.
//   No data is seeded and no sign-in or config is injected.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
const SHOTS = process.env.OOT_BV_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-bv-'));
const BAND = 'Juniper Lane Quartet';
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
let testEnv, server, browser;
const J = journeys(() => server);

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  fs.mkdirSync(SHOTS, { recursive: true });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const CARD = '#ml #oot-bv-card';
const SHEET = '#oot-bv-sheet';
const IMG = 'img[src^="data:image"]';
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
async function mates(page) { await J.openTab(page, 'band', '#band-roster-menu-btn'); await page.waitForSelector('#ml .mc'); }
const matesCardImg = (name) => `#ml .mc:has-text("${name}") .band-member-photo-tap img`;
/** Display mode on Home ⋮, as a musician switches it. */
async function theme(page, want) {
  if ((await page.evaluate(() => document.body.classList.contains('light'))) === (want === 'light')) return;   // read-only probe
  for (const sel of ['#oot-bv-sheet .bv-close', '#oot-portrait-view .pv-close']) if (await page.locator(sel).count()) await page.click(sel);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((l) => document.body.classList.contains('light') === l, want === 'light');
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}
async function bothThemes(page, name, open) {
  for (const t of ['dark', 'light']) { await theme(page, t); await open(); await shot(page, name + '-' + t); }
  await theme(page, 'dark');
}
async function openPortraitEditor(page) {
  await mates(page);
  await page.click('#band-roster-menu-btn');
  await page.locator('#band-roster-action-sheet .songs-sheet-btn-label', { hasText: /^My profile photo$/ }).click();
  await page.waitForSelector('#oot-media[data-slot="portrait"]');
}

test('BV1 after saving a profile photo the bandleader sees how bandmates see him (Mates row + a Chat message); a bandmate who joins by invite sees that same photo in Chat (message, list, conversation header, Read by) and on Mates', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const jo = await J.phone('BV-jo', [], null, PHONE);
  await J.startBand(jo, 'Jo Example', 'jo.bv@example.test', BAND);
  const jp = jo.page;

  // Alone in the band: Mates ⋮ → My profile photo. Before any photo the editor already offers the preview.
  await openPortraitEditor(jp);
  assert.equal(await jp.innerText('#oot-media .med-bandview'), 'See how bandmates see you');
  await jp.click('#oot-media .med-bandview');
  await jp.waitForSelector(SHEET);
  assert.match(await jp.innerText(SHEET), /No profile photo yet: your initials show until you add one\./);
  assert.equal(await jp.locator(SHEET + ' .oot-bv-mates .oot-initials').innerText(), 'JE', 'initials on the Mates row');
  await jp.click(SHEET + ' .bv-change');   // Change my profile photo → back to the editor
  await jp.waitForSelector('#oot-media[data-slot="portrait"]');
  await jp.setInputFiles('#oot-media .med-file', path.join(FIX, 'portrait-avery.jpg'));   // SHORTCUT: setInputFiles
  await jp.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  // PHOTO-INVIEW (Rich, Dec 12): the picked photo comes fully into view on its own, not mostly below the screen's bottom.
  await jp.waitForFunction(() => { const r = document.querySelector('#oot-media .med-preview').getBoundingClientRect(); return r.height > 50 && r.top >= 0 && r.bottom <= innerHeight; }, null, { timeout: 4000 });
  await jp.click('#oot-media .med-save');
  await waitForToast(jp, (t) => t.text === 'Profile photo saved', 20000);
  await jp.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });

  // The confirmation on Mates: his row and a Chat message from him, with the photo, as bandmates see them.
  await jp.waitForSelector(`${CARD} .oot-bv-mates ${IMG}`, { timeout: 20000 });
  await jp.waitForSelector(`${CARD} .oot-bv-chat ${IMG}`, { timeout: 20000 });
  await jp.waitForSelector(`${matesCardImg('Jo Example')}[src^="data:image"]`, { timeout: 20000 });
  const joSrc = await jp.getAttribute(matesCardImg('Jo Example'), 'src');
  const card = await jp.innerText(CARD);
  assert.match(card, /^How your bandmates see you/);
  assert.match(card, new RegExp('This is how you look on their phones in ' + BAND + '\\.'));
  assert.match(card, /On Mates\s+Jo Example\s+Owner/);
  assert.match(card, /In Chat, beside your messages\s+Jo\s+See you at rehearsal!/);
  assert.match(card, /On your own phone, your messages don't show your photo, as in most messaging apps\./);
  assert.equal(await jp.getAttribute(`${CARD} .oot-bv-mates img`, 'src'), joSrc, 'the Mates row shows the photo Mates shows');
  assert.equal(await jp.getAttribute(`${CARD} .oot-bv-chat img`, 'src'), joSrc, 'the Chat message shows the same photo');
  assert.equal(await jp.locator('#ml .mc:has-text("Jo Example")').count(), 1, 'the preview is not counted as a Mates card');
  await bothThemes(jp, 'bv1-a-jo-after-save', async () => { await mates(jp); await jp.waitForSelector(`${CARD} .oot-bv-chat ${IMG}`, { timeout: 20000 }); await jp.locator(CARD).scrollIntoViewIfNeeded(); });
  await mates(jp);
  await jp.click(CARD + ' .oot-bv-done');
  await jp.waitForSelector(CARD, { state: 'detached' });
  await jp.reload(); await J.homeShows(jp, BAND);
  await mates(jp); await jp.waitForTimeout(800);
  assert.equal(await jp.locator(CARD).count(), 0, 'Done: gone, and not back after reopening the app');

  // Any time later: the portrait editor → See how bandmates see you (a sheet with Change my profile photo and Done).
  await openPortraitEditor(jp);
  await jp.click('#oot-media .med-bandview');
  await jp.waitForSelector(`${SHEET} .oot-bv-chat ${IMG}`, { timeout: 20000 });
  assert.equal(await jp.getAttribute(`${SHEET} .oot-bv-chat img`, 'src'), joSrc);
  assert.equal(await jp.getAttribute(`${SHEET} .oot-bv-mates img`, 'src'), joSrc);
  assert.deepEqual(await jp.locator(SHEET + ' .oot-bv-actions button').allInnerTexts(), ['Change my profile photo', 'Done']);
  const sheetOpen = async () => {
    if (!(await jp.locator(SHEET).count())) { await openPortraitEditor(jp); await jp.click('#oot-media .med-bandview'); }
    await jp.waitForSelector(`${SHEET} .oot-bv-chat ${IMG}`, { timeout: 20000 });
  };
  await bothThemes(jp, 'bv1-b-jo-see-how', sheetOpen);
  await sheetOpen();
  await jp.click(SHEET + ' .bv-done');
  await jp.waitForSelector(SHEET, { state: 'detached' });

  // Lee joins from Jo's invite link with his own account, on his own phone.
  const link = await J.inviteLink(jp);
  const lee = await J.phone('BV-lee', [], null, PHONE);
  await J.join(lee, link, 'Lee Example', 'lee.bv@example.test', BAND);
  const lp = lee.page;

  // Jo writes in the band chat; his own bubble carries no photo.
  await J.openBandChat(jp);
  await jp.fill('#cin', 'Load-in at 5 at the Fictional Hall.');
  await jp.click('#send-btn');
  const joMine = jp.locator('#cmsgs [id^="msg-"]', { hasText: 'Load-in at 5' }).last();
  await joMine.waitFor({ timeout: 15000 });
  assert.equal(await joMine.locator('img').count(), 0, 'his own bubble: no photo (as in most messaging apps)');
  // Lee, on Home: the new-message banner carries Jo's photo too.
  await lp.waitForSelector('#app-banner-av img[src^="data:image"]', { timeout: 20000 });
  assert.match(await lp.innerText('#app-banner'), /Jo · band chat/);
  const bannerSrc = await lp.getAttribute('#app-banner-av img', 'src');
  await lp.waitForTimeout(400); await shot(lp, 'bv1-c0-lee-banner-dark');

  // Lee's phone: Jo's photo beside Jo's message.
  await J.openBandChat(lp);
  const msg = lp.locator('#cmsgs [id^="msg-"]', { hasText: 'Load-in at 5' }).last();
  await msg.waitFor({ timeout: 20000 });
  await msg.locator('.chat-pv-tap ' + IMG).waitFor({ timeout: 20000 });
  assert.equal(await msg.locator('.chat-pv-tap img').getAttribute('src'), joSrc, 'Jo\'s photo beside his message on Lee\'s phone');
  assert.equal(bannerSrc, joSrc, 'the same photo on the new-message banner');
  await bothThemes(lp, 'bv1-c-lee-band-chat', async () => { await J.openBandChat(lp); await msg.locator('.chat-pv-tap ' + IMG).waitFor({ timeout: 20000 }); });

  // Lee writes back; once Jo has read it, Read by on Lee's message lists Jo with his photo.
  await J.openBandChat(lp);
  await lp.fill('#cin', 'Got it, see you there.'); await lp.click('#send-btn');
  const leeMsg = lp.locator('#cmsgs [id^="msg-"]', { hasText: 'Got it, see you there.' }).last();
  await leeMsg.waitFor({ timeout: 15000 });
  await J.openBandChat(jp);
  await jp.locator('#cmsgs [id^="msg-"]', { hasText: 'Got it, see you there.' }).last().waitFor({ timeout: 20000 });
  await lp.waitForFunction(() => { const e = Array.from(document.querySelectorAll('#cmsgs .seen-eye')).pop(); return e && /#06d6a0/.test(e.innerHTML); }, null, { timeout: 20000 });
  await leeMsg.locator('.seen-eye').click();
  await lp.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await lp.innerText('#app-confirm'), /Seen by:\s*Jo Example/);
  assert.equal(await lp.getAttribute('#app-confirm .oot-bv-chip img', 'src'), joSrc, 'Jo\'s photo in Read by');
  await lp.waitForTimeout(500);   // the dialog has faded in
  const face = await lp.locator('#app-confirm .oot-bv-chip img').boundingBox();
  assert.ok(face && face.width <= 24 && face.height <= 24, 'a small face beside the name');
  await shot(lp, 'bv1-d-lee-read-by-dark');
  await lp.click('#app-confirm-ok');
  // On Jo's phone, Read by on his own message lists Lee, who has no photo yet: initials, and the list reads as a name.
  await J.openBandChat(jp);
  await jp.waitForFunction(() => { const m = Array.from(document.querySelectorAll('#cmsgs [id^="msg-"]')).filter((e) => /Load-in at 5/.test(e.innerText)).pop(); const e = m && m.querySelector('.seen-eye'); return e && /#06d6a0/.test(e.innerHTML); }, null, { timeout: 20000 });
  await joMine.locator('.seen-eye').click();
  await jp.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await jp.innerText('#app-confirm'), /Seen by:\s*Lee Example/);
  assert.equal(await jp.getAttribute('#app-confirm .oot-bv-chip .oot-bv-ini', 'data-i'), 'LE');
  await jp.click('#app-confirm-ok');

  // The Chat list: Jo's row shows his photo; a tap opens it large, with nothing to change.
  await J.openTab(lp, 'chat', '#chat-threads .chat-member-row');
  const row = '#chat-threads .chat-member-row:has-text("Jo Example")';
  await lp.waitForSelector(`${row} ${IMG}`, { timeout: 20000 });
  assert.equal(await lp.getAttribute(`${row} img`, 'src'), joSrc, 'the same photo in the Chat list');
  await bothThemes(lp, 'bv1-e-lee-chat-list', async () => { await J.openTab(lp, 'chat', '#chat-threads .chat-member-row'); await lp.waitForSelector(`${row} ${IMG}`, { timeout: 20000 }); });
  await J.openTab(lp, 'chat', '#chat-threads .chat-member-row');
  await lp.click(`${row} .chat-thread-art`);
  await lp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  assert.match(await lp.innerText('#oot-portrait-view'), /Jo Example sets their own profile photo/);
  assert.equal(await lp.locator('#oot-portrait-view .pv-change').count(), 0);
  assert.equal(await lp.locator('#member-lightbox:visible').count(), 0, 'never Out of Time\'s picture viewer in a private band');
  await lp.click('#oot-portrait-view .pv-close');
  await lp.waitForSelector('#oot-portrait-view', { state: 'detached' });
  // The band's own row in the Chat list opens the band chat (it used to show Out of Time's band picture).
  await lp.click('#chat-threads .chat-band-row .chat-thread-art');
  await lp.waitForSelector('#chat-thread-screen', { state: 'visible' });
  assert.match(await lp.innerText('#thread-name'), new RegExp(BAND + ' chat', 'i'));
  assert.equal(await lp.locator('#member-lightbox:visible').count(), 0);

  // Their direct conversation: Jo's photo on its header.
  await J.openDm(lp, 'Jo Example');
  await lp.waitForSelector('#thread-av ' + IMG, { timeout: 20000 });
  assert.equal(await lp.getAttribute('#thread-av img', 'src'), joSrc, 'the same photo on the conversation header');

  // Mates on Lee's phone: Jo's card.
  await mates(lp);
  await lp.waitForSelector(`${matesCardImg('Jo Example')}[src^="data:image"]`, { timeout: 20000 });
  assert.equal(await lp.getAttribute(matesCardImg('Jo Example'), 'src'), joSrc, 'the same photo on Mates');
  assert.equal(await lp.locator(CARD).count(), 0, 'the preview is only for the musician who saved');
  await shot(lp, 'bv1-f-lee-mates-dark');

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await jo.ctx.close(); await lee.ctx.close();
});

// BV-NAME (OV-4, beta plan Dec 20): the owner fixes a typo in the band's name from Mates ⋮ → Band name. A bandmate's open
// app follows without a reload; the bandmate (a musician) has no Band name item. Everything through the screens;
// two read-only page.evaluate probes (document.title, and the band record's name read back through the app's own
// connection as the bandmate, which the rules allow).
test('BV-NAME the owner renames the band from Mates ⋮; a bandmate\'s open app shows the new name without a reload; musicians can\'t rename', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('BVN-pat', [], null, PHONE);
  const sam = await J.phone('BVN-sam', [], null, PHONE);
  await J.startBand(pat, 'Pat Example', 'pat.bvn@example.test', 'Harbour Stret Band');
  await J.join(sam, await J.inviteLink(pat.page), 'Sam Example', 'sam.bvn@example.test', 'Harbour Stret Band');
  const pp = pat.page, sp = sam.page;
  await sp.waitForFunction(() => /Harbour Stret Band/.test((document.querySelector('#oot-band-bar .bb-name') || {}).textContent || ''), null, { timeout: 15000 });

  await mates(pp);
  await pp.click('#band-roster-menu-btn');
  const item = pp.locator('#band-roster-action-sheet [data-action="band-name"]');
  assert.match((await item.innerText()).replace(/\s+/g, ' '), /Band name Harbour Stret Band · change it for everyone in the band/);
  await item.click();
  await pp.waitForSelector('#app-prompt-input', { state: 'visible' });
  assert.equal(await pp.inputValue('#app-prompt-input'), 'Harbour Stret Band', 'the current name, ready to fix');
  await pp.fill('#app-prompt-input', '  Harbor   Street Band ');
  const t0 = await pp.evaluate(() => Date.now());
  await pp.click('#app-prompt-ok');
  await waitForToast(pp, (t) => t.at >= t0 && t.text === 'The band is now Harbor Street Band');
  assert.equal((await pp.innerText('#oot-band-bar .bb-name')).trim(), 'Harbor Street Band');

  // Sam's phone, still open: the band bar and the page title follow.
  await sp.waitForFunction(() => (document.querySelector('#oot-band-bar .bb-name') || {}).textContent === 'Harbor Street Band', null, { timeout: 15000 });
  assert.equal(await sp.evaluate(() => document.title), 'Harbor Street Band');
  // Sam is a musician: Mates ⋮ has no Band name.
  await mates(sp);
  await sp.click('#band-roster-menu-btn');
  await sp.waitForSelector('#band-roster-action-sheet');
  assert.equal(await sp.locator('#band-roster-action-sheet [data-action="band-name"]').count(), 0, 'only the owner renames the band');
  // A reload keeps it (it was saved, not just shown).
  await sp.reload();
  await sp.waitForFunction(() => (document.querySelector('#oot-band-bar .bb-name') || {}).textContent === 'Harbor Street Band', null, { timeout: 20000 });
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await sam.ctx.close();
});
