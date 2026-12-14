// Browser test DMR (Rich, request 170, Dec 13): direct messages after a musician is removed from the band.
// Every person signed in on their own phone, everything through the app's screens:
//   - Pat (bandleader) and Sam each texted Jo directly; Ed never did. Pat removes Jo (Mates → Jo's ⋮ → Remove from band).
//   - Pat and Sam still see their chat with Jo in Chat, marked "(left the band)", with the whole history readable, and
//     no way to send: the composer gives way to a note. Ed, who never texted Jo, gets no such row.
//   - Jo, on Jo's own phone, sees none of the band's chats any more (the rules refuse every read; rules test R8.5).
// Pictures of Pat's Chat list and the read-only chat go to OOT_DMR_SHOTS when it is set, in dark and light.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; the invitation links are handed between phones by the test;
//   - light mode for the pictures is set in localStorage (darkMode=0, as the app's own toggle leaves it) and the page
//     reloaded.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'The Night Owls';
const SHOTS = process.env.OOT_DMR_SHOTS || '';
const PHONE = { viewport: { width: 412, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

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

async function send(page, txt) {
  await page.fill('#cin', txt);
  await page.click('#send-btn');
  await page.locator('#cmsgs', { hasText: txt }).waitFor({ timeout: 15000 });
}
const row = (page, name) => page.locator('#chat-threads .chat-member-row', { hasText: name });
async function chatList(page) {
  await J.openTab(page, 'chat', '#chat-threads .chat-band-row');
  if (await page.locator('#chat-thread-screen').isVisible()) await page.locator('#chat-thread-screen .chat-back-btn').first().click();
  await page.locator('#chat-threads .chat-band-row').waitFor({ state: 'visible' });
}

test('DMR after Jo is removed: Pat and Sam keep their direct messages with Jo, read-only and marked; Jo reads nothing', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('DMR-pat', [], null, PHONE), sam = await J.phone('DMR-sam', [], null, PHONE);
  const ed = await J.phone('DMR-ed', [], null, PHONE), jo = await J.phone('DMR-jo', [], null, PHONE);
  const p = pat.page, sp = sam.page, ep = ed.page, jp = jo.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Lane', 'pat@example.test', BAND);
  for (const [s, name, email] of [[sam, 'Sam Ruiz', 'sam@example.test'], [ed, 'Ed Fox', 'ed@example.test'], [jo, 'Jo Marsh', 'jo@example.test']]) {
    await J.join(s, await J.inviteLink(p), name, email, BAND);
  }
  // Jo texts Pat and Sam directly; Pat and Sam answer. Jo also writes in band chat.
  await J.openDm(jp, 'Pat Lane'); await send(jp, 'Pat, can I borrow your capo?');
  await J.openDm(jp, 'Sam Ruiz'); await send(jp, 'Sam, carpool on Friday?');
  await J.openDm(p, 'Jo Marsh'); await send(p, 'Sure, it is in my case.');
  await J.openDm(sp, 'Jo Marsh'); await send(sp, 'Yes, I will pick you up at 6.');

  // Pat removes Jo through Mates.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const jRow = p.locator('#ml [data-mid]', { hasText: 'Jo Marsh' }).first();
  await jRow.locator('.oot-pop-kebab').click();
  await p.locator('.cal-ev-menu .mbr-remove').click();
  await p.locator('#app-confirm-ok').click();
  await p.waitForFunction(() => !/Jo Marsh/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });

  // OOT_DMR_BEFORE (pictures only): Pat's Chat list after the removal, dark then light, on a build without the fix.
  if (SHOTS && process.env.OOT_DMR_BEFORE) {
    await chatList(p); await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(SHOTS, 'list-dark.png') });
    await p.evaluate(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} }); await p.reload(); await J.homeShows(p, BAND);
    await chatList(p); await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(SHOTS, 'list-light.png') });
    for (const s of [pat, sam, ed, jo]) await s.ctx.close();
    return;
  }
  // Pat and Sam: the chat with Jo stays, marked, its history readable, and nothing can be sent.
  for (const [page, mine, theirs] of [[p, 'Sure, it is in my case.', 'Pat, can I borrow your capo?'], [sp, 'Yes, I will pick you up at 6.', 'Sam, carpool on Friday?']]) {
    await chatList(page);
    const r = row(page, 'Jo Marsh (left the band)');
    await r.waitFor({ state: 'visible', timeout: 20000 });
    assert.equal(await row(page, 'Jo Marsh').count(), 1, 'one row for Jo, the marked one');
    await r.locator('.chat-thread-open').click();
    await page.waitForSelector('#chat-thread-screen', { state: 'visible' });
    assert.equal((await page.innerText('#thread-name')).trim(), 'Jo Marsh (left the band)');
    const thread = await page.innerText('#cmsgs');
    assert.ok(thread.includes(mine) && thread.includes(theirs), 'the whole history is readable');
    assert.equal(await page.locator('#cin').isVisible(), false, 'no composer');
    assert.equal(await page.locator('#send-btn').isVisible(), false, 'no send button');
    assert.equal((await page.innerText('#chat-thread-screen .chat-former-note')).trim(), 'Jo Marsh left the band. Your messages stay here, but new ones can\'t be sent.');
  }
  // Leaving that chat for a current bandmate's brings the composer back.
  await p.locator('#chat-thread-screen .chat-back-btn').first().click();
  await J.openDm(p, 'Sam Ruiz');
  assert.ok(await p.locator('#cin').isVisible(), 'a current bandmate\'s chat can still be written to');
  assert.equal(await p.locator('#chat-thread-screen .chat-former-note').isVisible(), false);
  await send(p, 'See you Friday.');

  // Ed never texted Jo: no row for Jo at all.
  await chatList(ep);
  assert.equal(await row(ep, 'Jo Marsh').count(), 0, 'no empty chat with someone who left');

  // Jo, on Jo's own phone, after the app is opened again: none of this band's chats.
  await jp.reload();
  await jp.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none'; }, null, { timeout: 20000 });
  const jt = await jp.innerText('body');
  for (const t of ['Pat, can I borrow your capo?', 'Sure, it is in my case.', 'Sam, carpool on Friday?', 'Yes, I will pick you up at 6.']) assert.ok(!jt.includes(t), 'Jo sees no message from the band: ' + t);
  if (SHOTS) await jp.screenshot({ path: path.join(SHOTS, 'jo-after.png') });

  // Pictures for Rich: Pat's Chat list and the read-only chat, dark then light.
  if (SHOTS) {
    for (const mode of ['dark', 'light']) {
      if (mode === 'light') { await p.evaluate(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} }); await p.reload(); await J.homeShows(p, BAND); }
      await chatList(p);
      await p.screenshot({ path: path.join(SHOTS, `list-${mode}.png`) });
      await row(p, 'Jo Marsh (left the band)').locator('.chat-thread-open').click();
      await p.waitForSelector('#chat-thread-screen', { state: 'visible' });
      await p.waitForTimeout(400);
      await p.screenshot({ path: path.join(SHOTS, `thread-${mode}.png`) });
    }
  }
  for (const s of [pat, sam, ed, jo]) await s.ctx.close();
});
