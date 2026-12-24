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
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuItem, PW } from './journeys.mjs';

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

// LEAVE1 (LEAVE-BAND-SELF, Dec 21; its rules need Rich's yes before they go live): Jo leaves on Jo's own phone, from
// Home ⋮ → Privacy & data → Leave band. Jo's phone comes back without the band (Jo's only band, so Create my band) and
// says "You left The Night Owls."; Pat's Mates no longer lists Jo, and Pat's chat with Jo stays, marked "(left the band)".
// Pat, who started the band, is told why there's no Leave button. Same shortcuts as DMR, plus one read-only
// page.evaluate for the time (to match the toast).
test('LEAVE1 Jo leaves the band from Privacy & data; Jo\'s phone comes back without it; Pat sees Jo as a former member; the owner can\'t leave', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('LV-pat', [], null, PHONE), jo = await J.phone('LV-jo', [], null, PHONE);
  const p = pat.page, jp = jo.page;
  await J.startBand(pat, 'Pat Lane', 'pat.lv@example.test', BAND);
  await J.join(jo, await J.inviteLink(p), 'Jo Marsh', 'jo.lv@example.test', BAND);
  await J.openDm(jp, 'Pat Lane'); await send(jp, 'See you Friday.');

  const privacy = async (page) => {
    await J.openTab(page, 'home', '#home-menu-btn');
    await page.click('#home-menu-btn');
    await (await homeMenuItem(page, 'Privacy & data')).click();
    await page.locator('#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links)').waitFor({ state: 'visible' });
  };
  // Pat runs the band: no Leave button; the reason, then Hand over (OWNER-HANDOVER, HO1) or Delete band (BAND-CLOSE,
  // leave-delete.browser.test.mjs LDE2).
  await privacy(p);
  const own = '#privacy-modal .oot-leave.ol-owner';
  assert.equal((await p.innerText(own + ' .ol-note')).trim(), 'You run The Night Owls, so you can\u2019t just leave it. Hand it to a bandmate, or delete the band.');
  assert.deepEqual((await p.locator(own + ' .ol-btn').allInnerTexts()).map((t) => t.trim()), ['Hand over', 'Delete band']);
  assert.equal(await p.locator(own + ' .ol-handover').count(), 1);
  await p.click('#privacy-modal .moh button');

  // Jo leaves. Stay first (nothing happens), then Leave band.
  await privacy(jp);
  // Pictures only (OOT_DMR_SHOTS): the Leave row, dark then light (the theme is set by a page script, a shortcut).
  if (SHOTS) {
    const snap = async (name) => { await jp.locator('#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links)').scrollIntoViewIfNeeded(); await jp.waitForTimeout(2500); await jp.screenshot({ path: path.join(SHOTS, name) }); };
    await snap('leave-dark.png');
    for (const [v, name] of [['0', 'leave-light.png'], ['1', null]]) {
      await jp.evaluate((x) => { try { localStorage.setItem('darkMode', x); } catch (e) {} }, v); await jp.reload(); await J.homeShows(jp, BAND);
      await privacy(jp); if (name) await snap(name);
    }
  }
  assert.equal((await jp.innerText('#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links) .ol-txt b')).trim(), 'Leave The Night Owls');
  await jp.click('#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links) .ol-btn');
  await jp.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.equal((await jp.innerText('#app-confirm-title')).trim(), 'Leave The Night Owls?');
  assert.equal((await jp.innerText('#app-confirm-ok')).trim(), 'Leave band');
  await jp.click('#app-confirm-cancel');
  await jp.click('#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links) .ol-btn');
  const t0 = await jp.evaluate(() => Date.now());
  await jp.click('#app-confirm-ok');
  // Jo's phone reloads without the band: Jo's only band, so Create my band, and the note.
  await jp.waitForSelector('[data-onb="create-band"]', { timeout: 20000 });
  await waitForToast(jp, (t) => t.at >= t0 && t.text === 'You left The Night Owls.', 15000);
  assert.ok(!/[?&]band=/.test(jp.url()), 'no band in the address');

  // Pat: Jo is gone from Mates, and the chat with Jo is kept, marked.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForFunction(() => !/Jo Marsh/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  await chatList(p);
  await row(p, 'Jo Marsh (left the band)').waitFor({ state: 'visible', timeout: 20000 });

  // Jo can't open the band by its address either.
  await jp.goto(p.url());
  await jp.waitForSelector('[data-onb="not-member"], [data-onb="create-band"]', { timeout: 20000 });
  await pat.ctx.close(); await jo.ctx.close();
});

// LEAVE2 (LEAVER-NOTICE, Dec 21): Pat runs the band and has the app closed when Jo leaves. When Pat opens it again,
// Home says "Jo Marsh is no longer in The Night Owls"; tapping it opens Mates and the notice is gone for good (also after
// a reload). Sam, a member, gets no notice. When Pat removes Sam from Pat's own phone, Pat isn't told what Pat just did.
// Same shortcuts as LEAVE1 (emulator accounts; invitation links handed between phones by the test); "closed" is Pat's
// page sent to a blank page and back to the band's address; light mode for the picture is set in localStorage.
test('LEAVE2 a leader who had the app closed sees who left on Home; one tap opens Mates and clears it; members and own removals show nothing', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('LN-pat', [], null, PHONE), jo = await J.phone('LN-jo', [], null, PHONE), sam = await J.phone('LN-sam', [], null, PHONE);
  const p = pat.page, jp = jo.page, sp = sam.page;
  await J.startBand(pat, 'Pat Lane', 'pat.ln@example.test', BAND);
  await J.join(jo, await J.inviteLink(p), 'Jo Marsh', 'jo.ln@example.test', BAND);
  await J.join(sam, await J.inviteLink(p), 'Sam Ruiz', 'sam.ln@example.test', BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForFunction(() => /Jo Marsh/.test(document.getElementById('ml').innerText) && /Sam Ruiz/.test(document.getElementById('ml').innerText), null, { timeout: 20000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  assert.equal(await p.locator('#home-leaver-notice').isVisible(), false, 'nothing to say yet');
  const bandUrl = p.url();
  await p.goto('about:blank');   // Pat closes the app

  // Jo leaves from Privacy & data on Jo's own phone.
  await J.openTab(jp, 'home', '#home-menu-btn');
  await jp.click('#home-menu-btn');
  await (await homeMenuItem(jp, 'Privacy & data')).click();
  await jp.click('#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links) .ol-btn');
  await jp.click('#app-confirm-ok');
  await jp.waitForSelector('[data-onb="create-band"]', { timeout: 20000 });

  // Sam, a member, is not told.
  await sp.waitForFunction(() => !(window.members || []).some((m) => m.name === 'Jo Marsh'), null, { timeout: 20000 });
  await sp.waitForTimeout(800);
  assert.equal(await sp.locator('#home-leaver-notice').isVisible(), false, 'members get no notice');

  // Pat opens the app again: the notice is on Home.
  await p.goto(bandUrl); await J.homeShows(p, BAND);
  const note = p.locator('#home-leaver-notice');
  await note.waitFor({ state: 'visible', timeout: 20000 });
  assert.equal((await p.innerText('#home-leaver-notice-text')).trim(), 'Jo Marsh is no longer in The Night Owls');
  if (SHOTS) {   // pictures only: Home with the notice, dark then light
    await p.waitForTimeout(2500); await p.screenshot({ path: path.join(SHOTS, 'leaver-dark.png') });
    await p.evaluate(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} }); await p.reload(); await J.homeShows(p, BAND);
    await note.waitFor({ state: 'visible', timeout: 20000 }); await p.waitForTimeout(2500); await p.screenshot({ path: path.join(SHOTS, 'leaver-light.png') });
    await p.evaluate(() => { try { localStorage.setItem('darkMode', '1'); } catch (e) {} }); await p.reload(); await J.homeShows(p, BAND);
    await note.waitFor({ state: 'visible', timeout: 20000 });
  }
  // One tap: Mates opens, and the notice doesn't come back.
  await note.click();
  await p.locator('#sc-band').waitFor({ state: 'visible' });
  assert.ok(!/Jo Marsh/.test(await p.innerText('#ml')));
  await p.reload(); await J.homeShows(p, BAND);
  await p.waitForFunction(() => (window.members || []).some((m) => m.name === 'Sam Ruiz'), null, { timeout: 20000 });
  await p.waitForTimeout(800);
  assert.equal(await note.isVisible(), false, 'gone after the tap');

  // Pat removes Sam on Pat's own phone: no notice about it.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml [data-mid]', { hasText: 'Sam Ruiz' }).first().locator('.oot-pop-kebab').click();
  await p.locator('.cal-ev-menu .mbr-remove').click();
  await p.locator('#app-confirm-ok').click();
  await p.waitForFunction(() => !/Sam Ruiz/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForTimeout(800);
  assert.equal(await note.isVisible(), false, 'no notice for your own removal');
  for (const s of [pat, jo, sam]) await s.ctx.close();
});

// HO1 (OWNER-HANDOVER, Dec 21; its rules need Rich's yes before they go live): Pat, who started the band, wants to step
// away. From Privacy & data → Hand over, Pat is told only an admin can take over, opens Roles, makes Jo an admin, and
// hands the band to Jo. On Jo's own phone Jo now runs it (Roles offers Jo the handover); Pat, now an admin, leaves.
// Same shortcuts as LEAVE1 (emulator accounts), plus read-only waits on the page's roster (waitForFunction reading
// window.members). Which writes the rules allow is proven by rules test R14.10.
test('HO1 Pat hands the band to Jo (made an admin first); Jo runs it on Jo\'s phone; Pat can then leave', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('HO-pat', [], null, PHONE), jo = await J.phone('HO-jo', [], null, PHONE);
  const p = pat.page, jp = jo.page;
  await J.startBand(pat, 'Pat Lane', 'pat.ho@example.test', BAND);
  await J.join(jo, await J.inviteLink(p), 'Jo Marsh', 'jo.ho@example.test', BAND);
  const privacy = async (page) => {
    await J.openTab(page, 'home', '#home-menu-btn');
    await page.click('#home-menu-btn');
    await (await homeMenuItem(page, 'Privacy & data')).click();
    await page.locator('#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links)').waitFor({ state: 'visible' });
  };
  const roles = async (page) => {
    await J.openTab(page, 'band', '#band-roster-menu-btn');
    await page.click('#band-roster-menu-btn');
    await page.locator('#band-roster-action-sheet button', { hasText: 'Roles' }).first().click();
    await page.locator('#oot-roles .oot-sheet-card').waitFor({ state: 'visible' });
  };
  // Privacy & data → Hand over: nobody can take it yet.
  await privacy(p);
  await p.click('#privacy-modal .ol-handover');
  await p.locator('#oot-handover .ho-none').waitFor({ state: 'visible' });
  assert.match(await p.innerText('#oot-handover .ho-none'), /Only an admin can take over/);
  await p.click('#oot-handover .ho-roles');
  // Roles: make Jo an admin, then Hand over the band…
  await p.locator('#oot-roles .roles-row', { hasText: 'Jo Marsh' }).locator('.roles-set[data-role="admin"]').click();
  await waitForToast(p, (t) => t.text === 'Role updated', 15000);
  await p.waitForFunction(() => (window.members || []).some((m) => m.name === 'Jo Marsh' && m.role === 'admin'), null, { timeout: 15000 });
  await p.locator('#privacy-modal .moh button').click().catch(() => {});
  await roles(p);
  await p.click('#oot-roles .roles-handover');
  await p.locator('#oot-handover .ho-row', { hasText: 'Jo Marsh' }).waitFor({ state: 'visible' });
  if (SHOTS) {   // pictures only: the handover sheet, dark then light (theme set by a page script, a shortcut)
    await p.waitForTimeout(800); await p.screenshot({ path: path.join(SHOTS, 'handover-dark.png') });
    await p.evaluate(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} }); await p.reload(); await J.homeShows(p, BAND);
    await roles(p); await p.click('#oot-roles .roles-handover'); await p.locator('#oot-handover .ho-row').waitFor({ state: 'visible' });
    await p.waitForTimeout(800); await p.screenshot({ path: path.join(SHOTS, 'handover-light.png') });
    await p.evaluate(() => { try { localStorage.setItem('darkMode', '1'); } catch (e) {} }); await p.reload(); await J.homeShows(p, BAND);
    await roles(p); await p.click('#oot-roles .roles-handover'); await p.locator('#oot-handover .ho-row').waitFor({ state: 'visible' });
  }
  // Keep it first (nothing changes), then Hand over.
  await p.click('#oot-handover .ho-pick');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.equal((await p.innerText('#app-confirm-title')).trim(), 'Hand The Night Owls to Jo Marsh?');
  await p.click('#app-confirm-cancel');
  await p.click('#oot-handover .ho-pick');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  await p.click('#app-confirm-ok');
  await waitForToast(p, (t) => t.text === 'Jo Marsh now runs The Night Owls. You\'re an admin.', 15000);

  // Jo's own phone: Jo now runs the band (the handover is offered to Jo; Pat's Roles no longer offers it).
  await jp.waitForFunction(() => (window.members || []).some((m) => m.name === 'Jo Marsh' && m.role === 'owner'), null, { timeout: 20000 });
  await roles(jp);
  assert.equal(await jp.locator('#oot-roles .roles-handover').count(), 1, 'Jo can hand it on');
  await roles(p);
  assert.equal(await p.locator('#oot-roles .roles-handover').count(), 0, 'Pat no longer can');
  await p.click('#oot-roles .roles-close');

  // Pat, now an admin, leaves from Privacy & data.
  await privacy(p);
  await p.click('#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links) .ol-btn:not(.ol-handover)');
  await p.waitForSelector('#app-confirm-ok', { state: 'visible' });
  await p.click('#app-confirm-ok');
  await p.waitForSelector('[data-onb="create-band"]', { timeout: 20000 });
  // Jo's Mates no longer lists Pat.
  await J.openTab(jp, 'band', '#band-roster-menu-btn');
  await jp.waitForFunction(() => !/Pat Lane/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  await pat.ctx.close(); await jo.ctx.close();
});

// DEL1 (ACCOUNT-DELETE, Dec 21; its rules need Rich's yes before they go live): Jo deletes Jo's account on Jo's own
// phone, from Home ⋮ → Privacy & data → Delete account. Pat, who runs the band, is first asked to hand it on or delete it
// (Keep my account here; both choices are LDE3 in leave-delete.browser.test.mjs). Jo confirms it's Jo with Jo's password.
// Jo's phone comes back at Welcome with "Your account is deleted."; Jo's email and password no longer sign in; Pat's
// Mates no longer lists Jo and Pat's chat with Jo stays, marked "(left the band)". Same shortcuts as LEAVE1. What is
// removed from the band's records is proven by rules test R14.9.
test('DEL1 Jo deletes their account from Privacy & data; the sign-in is gone; Pat sees Jo as a former member; the owner settles the band first', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('DL-pat', [], null, PHONE), jo = await J.phone('DL-jo', [], null, PHONE);
  const p = pat.page, jp = jo.page;
  await J.startBand(pat, 'Pat Lane', 'pat.dl@example.test', BAND);
  await J.join(jo, await J.inviteLink(p), 'Jo Marsh', 'jo.dl@example.test', BAND);
  await J.openDm(jp, 'Pat Lane'); await send(jp, 'See you Friday.');
  const DEL = '#privacy-modal .oot-delacct';
  const privacy = async (page) => {
    await J.openTab(page, 'home', '#home-menu-btn');
    await page.click('#home-menu-btn');
    await (await homeMenuItem(page, 'Privacy & data')).click();
    await page.locator(DEL).waitFor({ state: 'visible' });
  };
  // Pat runs the band: first, the band (hand it on or delete it). Pat keeps the account: nothing changes.
  await privacy(p);
  await p.click(DEL + ' .ol-btn');
  await p.waitForSelector('#oot-del-owned .do-band');
  assert.equal((await p.innerText('#oot-del-owned .onb-brand')).trim(), 'First, the band you run');
  assert.equal((await p.innerText('#oot-del-owned .do-name')).trim(), 'The Night Owls');
  await p.click('#oot-del-owned .do-keep');
  await p.waitForSelector('#oot-del-owned', { state: 'detached' });
  await p.click('#privacy-modal .moh button');

  // Jo: Keep account first (nothing happens), then Delete account.
  await privacy(jp);
  if (SHOTS) {
    const snap = async (name) => { await jp.locator(DEL).scrollIntoViewIfNeeded(); await jp.waitForTimeout(2500); await jp.screenshot({ path: path.join(SHOTS, name) }); };
    await snap('delete-dark.png');
    for (const [v, name] of [['0', 'delete-light.png'], ['1', null]]) {
      await jp.evaluate((x) => { try { localStorage.setItem('darkMode', x); } catch (e) {} }, v); await jp.reload(); await J.homeShows(jp, BAND);
      await privacy(jp); if (name) await snap(name);
    }
  }
  assert.equal((await jp.innerText(DEL + ' .ol-txt b')).trim(), 'Delete my account');
  await jp.click(DEL + ' .ol-btn');
  await jp.waitForSelector('#app-confirm-ok', { state: 'visible' });
  assert.equal((await jp.innerText('#app-confirm-title')).trim(), 'Delete your account?');
  assert.equal((await jp.innerText('#app-confirm-ok')).trim(), 'Delete account');
  await jp.click('#app-confirm-cancel');
  await jp.click(DEL + ' .ol-btn');
  await jp.click('#app-confirm-ok');
  // Confirm it's you (LEAVE-DELETE-ERRORS): Jo's password, then the account goes.
  await jp.waitForSelector('#oot-del-reauth .ra-pw', { state: 'visible' });
  await jp.fill('#oot-del-reauth .ra-pw', PW);
  const t0 = await jp.evaluate(() => Date.now());
  await jp.click('#oot-del-reauth .ra-go');
  await jp.waitForSelector('[data-onb="welcome"]', { timeout: 30000 });
  await waitForToast(jp, (t) => t.at >= t0 && /^Your account is deleted\./.test(t.text), 15000);

  // The old email and password no longer sign in.
  await jp.click('#oot-onboard .onb-go-signin');
  await jp.waitForSelector('[data-onb="sign-in"]');
  await jp.fill('#oot-onboard .onb-email', 'jo.dl@example.test');
  await jp.fill('#oot-onboard .onb-password', PW);
  await jp.click('#oot-onboard .onb-submit');
  await jp.waitForFunction(() => /don.t match/.test((document.querySelector('#oot-onboard .onb-error') || {}).textContent || ''), null, { timeout: 15000 });

  // Pat: Jo is gone from Mates, and the chat with Jo is kept, marked.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForFunction(() => !/Jo Marsh/.test(document.getElementById('ml').innerText), null, { timeout: 15000 });
  await chatList(p);
  await row(p, 'Jo Marsh (left the band)').waitFor({ state: 'visible', timeout: 20000 });
  await pat.ctx.close(); await jo.ctx.close();
});
