// Browser story PP1 (PROFILE-PHOTO, Rich's Dec 8 check): a profile photo, asked for the way other apps ask.
// Rich Example signs up and starts a fictional band (Maple Street Trio); while he is alone, Mates shows only the
// first-bandmate invite. Sam Example joins with his own account. On Sam's phone, Mates offers "Add a profile photo so
// the band knows it's you" (Add photo / Not now); Not now hides it, and it stays hidden after he reopens the app. On
// Rich's phone the same card appears once Sam has joined; Add photo opens MY PROFILE PHOTO, whose picker takes any
// picture on the phone (accept image/*, no camera-only capture). He saves one; the card never comes back. Sam sees
// Rich's photo beside Rich's band-chat message and on Rich's Mates card. Tapping your own picture shows it large with
// "Change my profile photo" (or "Add my profile photo" when there is none yet); tapping someone else's, on Mates or in
// Chat, only enlarges it.
// Phone screenshots (412 wide, deviceScaleFactor 2, dark and light) go to $OOT_PP_SHOTS (a temp folder otherwise).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - local emulators: both accounts are made through the app's own sign-up screens on the Auth emulator, and the
//     emulators are cleared before the story (rules loaded with composeBrowserRules, whose band-start approval is off);
//   - pictures are handed to the file picker with Playwright's setInputFiles (a person picks them on the phone);
//   - "reopens the app" is a page reload;
//   - read-only page.evaluate probes: the file input's attributes, which element is first on Mates, and whether the
//     light theme is on (the theme itself is switched through Home ⋮ → Display mode); nothing is written through them.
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
const SHOTS = process.env.OOT_PP_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-pp-'));
const BAND = 'Maple Street Trio';
const PHONE = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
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

const PROMPT = '#ml #oot-pphoto-prompt';
const card = (page, name) => page.locator('#ml .mc', { hasText: name }).first();
const shot = (page, name) => page.screenshot({ path: path.join(SHOTS, name + '.png') });
async function mates(page) { await J.openTab(page, 'band', '#band-roster-menu-btn'); await page.waitForSelector('#ml .mc'); }
/** Display mode on Home ⋮, as a musician switches it. */
async function theme(page, want) {
  if ((await page.evaluate(() => document.body.classList.contains('light'))) === (want === 'light')) return;   // read-only probe
  if (await page.locator('#oot-portrait-view').count()) { await page.click('#oot-portrait-view .pv-close'); await page.waitForSelector('#oot-portrait-view', { state: 'detached' }); }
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

test('PP1 a profile photo prompt once per musician (Not now sticks, gone once there is a photo); Add photo from the prompt; seen on a bandmate\'s phone; Change only on your own picture', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rowan = await J.phone('PP-rowan', [], null, PHONE);
  await J.startBand(rowan, 'Rowan Example', 'rowan.pp@example.test', BAND);
  const rp = rowan.page;

  // Alone in the band: Mates leads with the invite, no photo card on top of it.
  await mates(rp);
  await rp.waitForSelector('#oot-mates-invite');
  assert.equal(await rp.locator(PROMPT).count(), 0, 'no photo card while the first-bandmate invite is up');
  const link = await J.inviteLink(rp);

  // Sam joins with his own account and lands on Home: no card there (Home stays uncluttered).
  const sam = await J.phone('PP-sam', [], null, PHONE);
  await J.join(sam, link, 'Sam Example', 'sam.pp@example.test', BAND);
  const sp = sam.page;
  assert.equal(await sp.locator('#oot-pphoto-prompt').count(), 0, 'nothing on Home');

  // Sam → Mates: the card, at the top, with Add photo and Not now.
  await mates(sp);
  await sp.waitForSelector(PROMPT);
  assert.match(await sp.innerText(PROMPT), /Add a profile photo so the band knows it's you/);
  assert.deepEqual(await sp.locator(PROMPT + ' button').allInnerTexts(), ['Add photo', 'Not now']);
  assert.equal(await sp.evaluate(() => document.getElementById('ml').firstElementChild.id), 'oot-pphoto-prompt', 'first thing on Mates');   // read-only probe
  await bothThemes(sp, 'pp1-a-sam-prompt', async () => { await mates(sp); await sp.waitForSelector(PROMPT); });

  // Sam's own picture (initials, no photo yet): large, with Add my profile photo.
  await mates(sp);
  await card(sp, 'Sam Example').locator('.band-member-photo-tap').click();
  await sp.waitForSelector('#oot-portrait-view');
  assert.equal(await sp.innerText('#oot-portrait-view .pv-change'), 'Add my profile photo');
  assert.match(await sp.innerText('#oot-portrait-view'), /No profile photo yet: initials show until you add one/);
  await sp.click('#oot-portrait-view .pv-close');
  await sp.waitForSelector('#oot-portrait-view', { state: 'detached' });

  // Not now: gone, and still gone after Sam reopens the app.
  await sp.click(PROMPT + ' .oot-pphoto-later');
  await sp.waitForSelector(PROMPT, { state: 'detached' });
  await sp.reload(); await J.homeShows(sp, BAND);
  await mates(sp);
  await sp.waitForTimeout(800);   // the roster has drawn (and redrawn as members load)
  assert.equal(await sp.locator(PROMPT).count(), 0, 'Not now sticks');

  // Rich: now that a bandmate has joined, the card shows for him. Add photo → MY PROFILE PHOTO.
  await mates(rp);
  await rp.waitForSelector(PROMPT);
  await rp.click(PROMPT + ' .oot-pphoto-add');
  await rp.waitForSelector('#oot-media[data-slot="portrait"]');
  assert.match(await rp.innerText('#oot-media .onb-brand'), /^My profile photo$/);
  // The same three choices as the band photo (js/oot-photo-choices.js); the camera row uses the front camera here.
  const inputs = await rp.locator('#oot-media .med-pick-row input[type=file]').evaluateAll((is) => is.map((i) => [i.getAttribute('accept'), i.getAttribute('capture')]));   // read-only probe
  assert.deepEqual(inputs, [['image/*,application/pdf', null], ['image/*', 'user'], ['image/*', null]]);
  assert.deepEqual((await rp.locator('#oot-media .med-pick-t').allInnerTexts()), ['🖼️ Choose a photo', '📷 Take a new photo', '⚡ Recent photos']);
  await rp.setInputFiles('#oot-media .med-file', path.join(FIX, 'portrait-avery.jpg'));   // SHORTCUT: setInputFiles
  await rp.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await rp.click('#oot-media .med-save');
  await waitForToast(rp, (t) => t.text === 'Profile photo saved', 20000);
  await rp.waitForSelector('#oot-media', { state: 'detached', timeout: 20000 });
  await rp.waitForSelector('#ml .mc:has-text("Rowan Example") .band-member-photo-tap img[src^="data:image"]', { timeout: 20000 });
  assert.equal(await rp.locator(PROMPT).count(), 0, 'gone once he has a photo');
  await rp.reload(); await J.homeShows(rp, BAND);
  await mates(rp);
  await rp.waitForSelector('#ml .mc:has-text("Rowan Example") .band-member-photo-tap img[src^="data:image"]', { timeout: 20000 });
  assert.equal(await rp.locator(PROMPT).count(), 0, 'a musician with a photo is never asked (he never tapped Not now)');
  const rowanSrc = await rp.getAttribute('#ml .mc:has-text("Rowan Example") .band-member-photo-tap img', 'src');

  // Rich taps his own picture: large, with Change my profile photo, which opens the editor.
  await card(rp, 'Rowan Example').locator('.band-member-photo-tap').click();
  await rp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  assert.equal(await rp.innerText('#oot-portrait-view .pv-change'), 'Change my profile photo');
  const ownView = async () => {
    if (!(await rp.locator('#oot-portrait-view').count())) { await mates(rp); await card(rp, 'Rowan Example').locator('.band-member-photo-tap').click(); }
    await rp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  };
  await bothThemes(rp, 'pp1-b-rowan-own-photo', ownView);
  await ownView();
  await rp.click('#oot-portrait-view .pv-change');
  await rp.waitForSelector('#oot-media[data-slot="portrait"] img.med-portrait-cur[src^="data:image"]');
  assert.match(await rp.innerText('#oot-media .med-portrait-now'), /Current profile photo\. Reframe it, or choose a new picture below\./);
  await rp.click('#oot-media .med-close');
  await rp.waitForSelector('#oot-media', { state: 'detached' });

  // Rich writes in the band chat.
  await J.openBandChat(rp);
  await rp.fill('#cin', 'Load-in at 5, see you there.');
  await rp.click('#send-btn');

  // Sam, on his own phone: Rich's photo beside the message and on Rich's Mates card; tapping either only enlarges it.
  await J.openBandChat(sp);
  const msg = sp.locator('#cmsgs [id^="msg-"]', { hasText: 'Load-in at 5' }).last();
  await msg.waitFor({ timeout: 20000 });
  const av = msg.locator('.chat-pv-tap');
  await sp.waitForFunction(() => { const m = Array.from(document.querySelectorAll('#cmsgs [id^="msg-"]')).filter((e) => /Load-in at 5/.test(e.innerText)).pop(); const i = m && m.querySelector('.chat-pv-tap img'); return i && /^data:image/.test(i.src); }, null, { timeout: 20000 });
  assert.equal(await av.locator('img').getAttribute('src'), rowanSrc, 'Rowan\'s photo beside his message');
  assert.match(await av.getAttribute('aria-label'), /View Rowan Example's profile photo/);
  await bothThemes(sp, 'pp1-c-sam-chat', async () => { await J.openBandChat(sp); await msg.waitFor(); });
  await J.openBandChat(sp);
  await sp.locator('#cmsgs [id^="msg-"]', { hasText: 'Load-in at 5' }).last().locator('.chat-pv-tap').click();
  await sp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  assert.equal(await sp.locator('#oot-portrait-view .pv-change').count(), 0, 'no Change on someone else\'s photo (Chat)');
  assert.match(await sp.innerText('#oot-portrait-view'), /Rowan Example sets their own profile photo/);
  await sp.click('#oot-portrait-view .pv-close');
  // Sam's own messages carry no picture (as in most messaging apps), so there is nothing of his own to tap in Chat.
  await sp.fill('#cin', 'Got it.'); await sp.click('#send-btn');
  const mine = sp.locator('#cmsgs [id^="msg-"]', { hasText: 'Got it.' }).last();
  await mine.waitFor({ timeout: 15000 });
  assert.equal(await mine.locator('.chat-pv-tap').count(), 0);

  await mates(sp);
  await sp.waitForSelector('#ml .mc:has-text("Rowan Example") .band-member-photo-tap img[src^="data:image"]', { timeout: 20000 });
  assert.equal(await sp.getAttribute('#ml .mc:has-text("Rowan Example") .band-member-photo-tap img', 'src'), rowanSrc, 'the same photo on Mates');
  await bothThemes(sp, 'pp1-d-sam-mates', async () => { await mates(sp); await sp.waitForSelector('#ml .mc:has-text("Rowan Example") .band-member-photo-tap img[src^="data:image"]'); });
  await mates(sp);
  await card(sp, 'Rowan Example').locator('.band-member-photo-tap').click();
  await sp.waitForSelector('#oot-portrait-view img.pv-photo[src^="data:image"]');
  assert.equal(await sp.locator('#oot-portrait-view .pv-change').count(), 0, 'no Change on someone else\'s photo (Mates)');
  assert.equal(await sp.locator('#oot-portrait-view input[type=file]').count(), 0);
  await shot(sp, 'pp1-e-sam-views-rowan');
  await sp.click('#oot-portrait-view .pv-close');
  // The menu names it the same way: Mates ⋮ → My profile photo; his card's ⋮ → Change my profile photo.
  await sp.click('#band-roster-menu-btn');
  assert.equal(await sp.locator('#band-roster-action-sheet .songs-sheet-btn-label', { hasText: /^My profile photo$/ }).count(), 1);

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await rowan.ctx.close(); await sam.ctx.close();
});
