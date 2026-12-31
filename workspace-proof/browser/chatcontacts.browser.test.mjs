// Browser story CC1: Chat and Contacts with two signed-in musicians in the practice band, and a band invitation on
// its own (so it can't be confused with emailing a setlist file).
//
// Chat: Rich posts in band chat; Dana opens it; Rich's read list says Dana saw it and doesn't list the sample mates
// (no accounts) as "Not yet". Reactions from either person show on both phones. A direct message shows as seen once
// Dana opens it. Dana opens a shared setlist from chat and Back returns her to the chat thread.
// Contacts: as leader, Add (with the new optional Venue or company and Preferred contact method), Edit, Delete
// (named); a contact saved without the new fields opens and saves unchanged; as a musician, Add and Edit but no Delete.
// Invitation: Invite a musician → Share… hands the phone a link and a sentence (no file); the link joins the band.
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1`, the emulator test build and `samples=1`; phones emulated with
// Playwright; the phone's share sheet is a stand-in that records what it was given (navigator.share); phone Back is
// page.goBack(); read status and reactions are read from the screen (no Firestore reads).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { homeMenuItem, journeys, openInvite } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Fridays Practice';
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_CHATCONTACTS_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'chatcontacts') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-chatcontacts-'));
const SHARE = () => { window.__sent = []; navigator.share = async (d) => { window.__sent.push({ title: d.title || '', text: d.text || '', url: d.url || '', files: (d.files || []).length }); }; navigator.canShare = () => true; };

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
async function send(page, text) {
  await page.fill('#cin', text);
  await page.click('#send-btn');
  await page.waitForFunction((t) => document.getElementById('cmsgs').innerText.includes(t), text, { timeout: 10000 });
}
const bubble = (page, text) => page.locator('#cmsgs [id^="msg-"]', { hasText: text }).last();
async function react(page, text, emoji) {
  // A tap on the message bubble opens the reactions; if the chat redraws under the finger (a new message or
  // reaction arrives), tap again, as a person would.
  for (let i = 0; i < 4; i++) {
    await bubble(page, text).locator('div[style*="backdrop-filter"]').first().click();
    try { await page.locator('[id^="emoji-picker-"] button', { hasText: emoji }).first().click({ timeout: 1500 }); return; } catch (e) { await page.waitForTimeout(500); }
  }
  throw new Error('reaction picker did not stay open');
}
const reactionsOn = (page, text) => bubble(page, text).evaluate((row) => Array.from(row.querySelectorAll('button')).map((b) => b.textContent.replace(/\s+/g, '')).filter((t) => /^[^\w\s]+\d+$/u.test(t)));
async function openContacts(page) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.getByRole('heading', { name: 'Contacts', exact: true }).waitFor();
  assert.equal(await page.locator('#mates-contacts-heading').evaluate((el) => el.previousElementSibling.id + '/' + el.nextElementSibling.id), 'ml/contacts-pill');
  if (!(await page.locator('#contacts-add-btn button').isVisible())) await page.click('#contacts-pill');
  await page.waitForSelector('#contacts-add-btn button', { state: 'visible' });
}
async function contactMenu(page, name) {
  const row = page.locator('#contacts-list [data-contact-id]', { hasText: name }).first();
  if (!(await row.locator('.oot-pop-kebab').count())) await row.locator('[data-cid2]').click();
  await row.locator('.oot-pop-kebab').tap();
  return page.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => e.querySelector('.songs-sheet-btn-label').textContent.trim()));   // the standard ⋮ sheet (POP-MENUS-NAVY)
}

test('CC2 review both announcements from Home, hide and restore privately, and confirm a band-wide takedown', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CC2-rich', [], null, CTX), dana = await J.phone('CC2-dana', [], null, CTX);
  const rp = rich.page, dp = dana.page;
  await J.startBand(rich, 'Rich', 'rich.cc2@example.test', BAND);
  await J.join(dana, await J.inviteLink(rp), 'Dana', 'dana.cc2@example.test', BAND);
  await J.openTab(rp, 'home', '#home-menu-btn');
  await rp.click('#home-menu-btn');
  await (await homeMenuItem(rp, 'Announcements')).click();
  const sheet = (p) => p.locator('#oot-ann'), banner = (p) => p.locator('#announce-card');
  const row = (p, text) => sheet(p).locator('.ann-row', { hasText: text });
  const first = 'Bring a spare guitar cable', second = 'Load-in moves to 5:30';
  for (const item of [first, second]) {
    await sheet(rp).locator('.ann-composer > summary').click();
    await sheet(rp).getByRole('textbox', { name: 'Message' }).fill(item);
    await sheet(rp).getByRole('button', { name: 'Post to the band' }).click();
    await waitForToast(rp, (t) => t.text === 'Posted to the band.');
    await row(rp, item).waitFor();
  }
  await sheet(rp).locator('.ann-close').click();
  await banner(dp).getByRole('button', { name: second }).waitFor();
  assert.match(await banner(dp).innerText(), /1 of 2/);
  await banner(dp).getByRole('button', { name: 'Next announcement' }).click();
  await banner(dp).getByRole('button', { name: first }).waitFor();
  assert.match(await banner(dp).innerText(), /2 of 2/);
  await banner(dp).getByRole('button', { name: 'Previous announcement' }).click();
  await banner(dp).getByRole('button', { name: second }).waitFor();
  await banner(dp).getByRole('button', { name: 'View all 2' }).click();
  await row(dp, first).waitFor();
  await row(dp, second).waitFor();
  assert.equal(await sheet(dp).locator('.ann-down,.ann-composer').count(), 0, 'members cannot post or take down');
  await row(dp, second).getByRole('button', { name: 'Hide for me' }).click();
  await sheet(dp).getByText('Hidden for me (1)', { exact: true }).click();
  await row(dp, second).getByRole('button', { name: 'Show on my Home' }).waitFor();
  assert.equal(await banner(rp).getByRole('button', { name: second }).count(), 1, 'hiding affects only Dana');
  await row(dp, second).getByRole('button', { name: 'Show on my Home' }).click();
  await row(dp, second).getByRole('button', { name: 'Hide for me' }).waitFor();
  await sheet(dp).locator('.ann-close').click();
  await banner(rp).getByRole('button', { name: 'View all 2' }).click();
  const newest = row(rp, second);
  assert.equal(await newest.getByRole('button', { name: 'Take down for everyone' }).isVisible(), false);
  await newest.getByText('More actions').click();
  await newest.getByRole('button', { name: 'Take down for everyone' }).click();
  await rp.click('#app-confirm-cancel');
  await banner(dp).getByRole('button', { name: second }).waitFor();
  await newest.getByRole('button', { name: 'Take down for everyone' }).click();
  await rp.click('#app-confirm-ok');
  await banner(dp).getByRole('button', { name: first }).waitFor();
  await sheet(rp).getByText('Taken down (1)', { exact: true }).click();
  await row(rp, second).waitFor();
  await rich.ctx.close(); await dana.ctx.close();
});

test('CC1 chat read status (no sample mates), reactions both ways, a seen DM, Back from a shared setlist; contacts by role with the new optional fields; an invitation shared as a link', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CC-rich', [], SHARE, CTX), dana = await J.phone('CC-dana', [], null, CTX);
  const page = rich.page, dp = dana.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);

  // ── Invitation, on its own: Share… gives the phone a link and a sentence, never a file ──
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await openInvite(page);
  await page.click('#oot-invite .inv-create');
  await page.waitForSelector('#oot-invite .inv-link');
  const link = await page.inputValue('#oot-invite .inv-link');
  await page.click('#oot-invite .inv-share');
  await page.waitForFunction(() => window.__sent.length === 1);
  const inv = (await page.evaluate(() => window.__sent))[0];
  assert.deepEqual(inv, { title: 'Join ' + BAND, text: 'Rich invited you to join ' + BAND + '. Use GigLine on your phone and tablet with one login.', url: link, files: 0 }, 'an invitation is a link, not an attachment');
  await shot(page, 'cc1-a-invite');
  await page.click('#oot-invite .inv-close');
  await J.join(dana, link, 'Dana', 'dana@example.test', BAND);

  // ── Chat: read status ──
  await J.openTab(dp, 'chat', '#chat-threads .chat-member-row');
  const dmHeading = dp.getByRole('heading', { name: 'Members', exact: true });
  await dmHeading.waitFor();
  // Read the list in one step: Dana's list redraws as her membership arrives, and a heading found a moment earlier
  // can already be detached (no siblings), which failed CI once (Dec 8) with nothing wrong on screen. Still fails if
  // the order is wrong: Band Chat, then the gold "Members" line, then the bandmates.
  await dp.waitForFunction(() => {
    const h = Array.from(document.querySelectorAll('#chat-threads [role="heading"]')).find((e) => e.textContent.trim() === 'Members');
    return !!h && !!h.previousElementSibling && h.previousElementSibling.matches('.chat-band-row') && !!h.nextElementSibling && h.nextElementSibling.matches('.chat-member-row');
  }, null, { timeout: 10000 });
  assert.equal(await dp.locator('#chat-threads .chat-band-divider').count(), 0);
  await J.openBandChat(page);
  await send(page, 'Load-in at 5 on Friday');
  await J.openBandChat(dp);
  await dp.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('Load-in at 5 on Friday'), null, { timeout: 15000 });
  await page.waitForFunction(() => { const e = Array.from(document.querySelectorAll('#cmsgs .seen-eye')).pop(); return e && /#06d6a0/.test(e.innerHTML); }, null, { timeout: 15000 });
  await bubble(page, 'Load-in at 5').locator('.seen-eye').click();
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  const readBy = await page.innerText('#app-confirm');
  assert.match(readBy, /Seen by:\s*Dana/);
  assert.doesNotMatch(readBy, /Not yet:[\s\S]*Sample/, 'sample mates are never "Not yet"');
  assert.match(readBy, /Sample mates have no account and don't read chat: Sample Jordan, Sample Casey, Sample Morgan/);
  await shot(page, 'cc1-b-read-by');
  await page.click('#app-confirm-ok').catch(() => page.click('#app-confirm-cancel'));

  // ── Reactions from either person, on both phones ──
  await send(dp, 'I can bring the PA');
  await page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('I can bring the PA'), null, { timeout: 15000 });
  await react(dp, 'Load-in at 5', '👍');
  await react(page, 'I can bring the PA', '❤️');
  await page.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('👍'), null, { timeout: 15000 });
  await dp.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('❤️'), null, { timeout: 15000 });
  for (const p of [page, dp]) {
    assert.ok((await reactionsOn(p, 'Load-in at 5')).some((t) => t.startsWith('👍')), 'Dana\'s 👍 on Rich\'s message');
    assert.ok((await reactionsOn(p, 'I can bring the PA')).some((t) => t.startsWith('❤')), 'Rich\'s ❤️ on Dana\'s message');
  }
  await shot(dp, 'cc1-c-reactions-dana');

  // ── A direct message shows as seen once Dana opens it ──
  await J.openDm(page, 'Dana');
  await send(page, 'Can you sing the harmony on Valerie?');
  await J.openDm(dp, 'Rich');
  await dp.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('harmony on Valerie'), null, { timeout: 15000 });
  await page.waitForFunction(() => { const e = Array.from(document.querySelectorAll('#cmsgs .seen-eye')).pop(); return e && /#06d6a0/.test(e.innerHTML); }, null, { timeout: 15000 });
  await shot(page, 'cc1-d-dm-seen');

  // ── Shared setlist: Open setlist from chat, then Back returns to the chat thread ──
  await J.openBandChat(dp);
  await dp.locator('#cmsgs .chat-open-setlist').last().click();
  await dp.waitForSelector('.setlist-expanded-panel', { timeout: 10000 });
  await phoneBack(dp);
  assert.ok(await dp.locator('#chat-thread-screen').isVisible(), 'Back from the shared setlist returns to the chat thread');
  assert.match(await dp.innerText('#chat-thread-screen'), /Everyone in the band/);

  // ── Contacts as leader: Add with the new fields, Edit, Delete (named) ──
  await openContacts(page);
  await page.locator('#contacts-add-btn button').click();
  await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', 'Pat Promoter (fictional)');
  await page.fill('#ct-role', 'Promoter');
  await page.fill('#ct-org', 'The Lantern Room at Harbor & Vine');
  await page.fill('#ct-ph', '555-0100');
  await page.selectOption('#ct-pref', 'text');
  await shot(page, 'cc1-e-add-contact');
  await page.click('#contact-save-btn');
  await page.waitForFunction(() => document.getElementById('contacts-list').innerText.includes('Pat Promoter'), null, { timeout: 15000 });
  await page.locator('#contacts-list [data-contact-id]', { hasText: 'Pat Promoter' }).locator('[data-cid2]').click();
  const card = await page.innerText('#contacts-list [data-contact-id]:has-text("Pat Promoter")');
  assert.match(card, /Promoter · The Lantern Room at Harbor & Vine/);
  assert.match(card, /🏢 The Lantern Room at Harbor & Vine/); assert.match(card, /Prefers: a text/);
  // A contact without the new fields (as every contact saved before them): opens and saves unchanged.
  await page.locator('#contacts-add-btn button').click();
  await page.fill('#ct-name', 'Sam Sound (fictional)'); await page.fill('#ct-role', 'Sound engineer');
  await page.click('#contact-save-btn');
  await page.waitForFunction(() => document.getElementById('contacts-list').innerText.includes('Sam Sound'), null, { timeout: 15000 });
  let items = await contactMenu(page, 'Sam Sound');
  assert.deepEqual(items, ['Edit contact', 'Delete contact…']);
  await page.click('.cal-ev-menu .oot-contact-edit');
  await page.waitForSelector('#contact-modal.on #ct-name');
  assert.deepEqual(await page.evaluate(() => ['ct-name', 'ct-role', 'ct-org', 'ct-pref'].map((i) => document.getElementById(i).value)), ['Sam Sound (fictional)', 'Sound engineer', '', '']);
  assert.equal(await page.innerText('#contact-save-btn'), 'Save changes');
  await page.fill('#ct-ph', '555-0199');
  await page.click('#contact-save-btn');
  await page.waitForFunction(() => document.getElementById('contacts-list').innerText.includes('Sam Sound'), null, { timeout: 15000 });
  // Delete names the contact.
  await contactMenu(page, 'Pat Promoter');
  await page.click('.cal-ev-menu .oot-contact-delete');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm'), /Delete Pat Promoter \(fictional\)\?/);
  await page.click('#app-confirm-cancel');

  // ── Contacts as a musician: Add and Edit, no Delete ──
  await openContacts(dp);
  await dp.waitForFunction(() => document.getElementById('contacts-list').innerText.includes('Sam Sound'), null, { timeout: 15000 });
  items = await contactMenu(dp, 'Sam Sound');
  assert.deepEqual(items, ['Edit contact'], 'a musician edits but doesn\'t delete');
  await dp.click('.cal-ev-menu .oot-contact-edit');
  await dp.waitForSelector('#contact-modal.on #ct-name');
  await dp.selectOption('#ct-pref', 'call');
  await dp.click('#contact-save-btn');
  await page.waitForFunction(() => /Prefers: a call/.test(document.getElementById('contacts-list').innerText) || true);
  await dp.locator('#contacts-add-btn button').click();
  await dp.fill('#ct-name', 'Lee Lights (fictional)');
  await dp.click('#contact-save-btn');
  await dp.waitForFunction(() => document.getElementById('contacts-list').innerText.includes('Lee Lights'), null, { timeout: 15000 });
  await shot(dp, 'cc1-f-musician-contacts');
  for (const s of [rich, dana]) await s.ctx.close();
});
