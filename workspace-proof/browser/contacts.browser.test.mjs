// Contacts CT1 (Rich, Dec 9: "does Contacts have the fields a band needs?"; the Add Contact title touched the left edge
// and the top of Name was cut off). A bandleader starts a band, invites a bandmate, books a gig at a venue, then:
//   - opens Mates → Contacts → + Add Contact: a Stage Blue sheet whose title sits inside the card, every field with a
//     visible label, Name whole on screen, Notes a multi-line box, and the hint about fees;
//   - adds a promoter: taps the "Promoter" role chip, types part of the venue and taps the suggestion (the gig's venue),
//     a phone, an email, prefers a text, a website, notes;
//   - adds a lighting tech with a role in his own words ("Lighting, rigging", as every role was typed before the chips),
//     then edits him: the role box still says "Lighting, rigging", Other is chosen, and the role survives the save;
//   - filters the list by role;
//   - edits the gig and picks the booking contact from Contacts; the gig's details show it.
// The bandmate, on her own phone, sees the promoter with Text first (his preferred way), then Call and Email, as real
// sms: / tel: / mailto: links, and the number, address and website as text when she opens the row.
//
// Shortcuts a customer can't take (CLAUDE.md): accounts are made in the emulator and the test build's `?accounts=1`;
// phones are emulated with Playwright; positions and links are read from the page (bounding boxes, getAttribute) and
// light mode is set through the app's saved preference (localStorage darkMode=0) for the screenshots. Nothing is
// seeded and nothing is called through page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, editFromDetails } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harborline Practice (fictional)';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_CONTACTS_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-contacts-'));
const VENUE = 'Harbor Lights Hall';
const PAT = 'Pat Promoter (fictional)', LEE = 'Lee Lights (fictional)';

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

// Screenshots wait for a passing toast to fade, as a person reading the screen would.
const shot = async (page, name) => {
  await page.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || t.style.opacity === '0'; }, null, { timeout: 8000 }).catch(() => {});
  await page.screenshot({ path: path.join(OUT, name + '.png') });
};
async function openContacts(page) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  if (!(await page.locator('#contacts-add-btn button').isVisible())) await page.click('#contacts-pill');
  await page.waitForSelector('#contacts-add-btn button', { state: 'visible' });
}
const row = (page, name) => page.locator('#contacts-list [data-contact-id]', { hasText: name }).first();
const sheet = (page) => page.locator('#contact-modal.on .ct-card');

test('CT1 add a contact with a role chip, a venue suggestion and a website; a bandmate calls, texts or emails it; Edit gig picks it', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CT1-rich', [], null, CTX), dana = await J.phone('CT1-dana', [], null, CTX);
  const page = rich.page, dp = dana.page;
  await J.startBand(rich, 'Rich', 'rich.ct1@example.test', BAND);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana.ct1@example.test', BAND);
  await J.addGig(page, { months: 1, day: 12, name: 'Harbor Lights Night', venue: VENUE, settime: '8' });

  // ── The sheet: title inside the card, labels on every field, Name whole, Notes multi-line, the fee hint ──
  await openContacts(page);
  await page.locator('#contacts-add-btn button').click();
  await page.waitForSelector('#contact-modal.on #ct-name');
  const card = await sheet(page).boundingBox(), title = await page.locator('#contact-modal-title').boundingBox(), name = await page.locator('#ct-name').boundingBox();
  assert.equal(await page.innerText('#contact-modal-title'), 'Add contact');
  assert.ok(title.x - card.x >= 12, 'the title sits inside the card, not on its left edge (' + (title.x - card.x) + ' px)');
  assert.ok(name.y >= card.y && name.y + name.height <= card.y + card.height, 'Name is whole on screen');
  for (const label of ['Name', 'Role in your words', 'Venue or company (optional)', 'Phone', 'Email', 'Preferred way to reach them (optional)', 'Website / social (optional)', 'Notes']) {
    assert.equal(await sheet(page).getByLabel(label, { exact: true }).count(), 1, 'a visible label: ' + label);
  }
  assert.equal(await page.locator('#ct-note').evaluate((el) => el.tagName), 'TEXTAREA');
  assert.match(await sheet(page).innerText(), /Bandmates can see this — keep fees in the gig's Booking contact\./);
  assert.deepEqual(await sheet(page).locator('.ct-chip').allInnerTexts(), ['Venue / talent buyer', 'Booker / agent', 'Promoter', 'Sound engineer', 'Lighting', 'Stage manager', 'Photo / video', 'Other']);
  assert.equal(await page.getByRole('button', { name: 'Close' }).filter({ visible: true }).count() >= 1, true, 'a close button named Close');
  await shot(page, 'after-dark-add-contact-empty');

  // Save without a name says so instead of doing nothing.
  await page.click('#contact-save-btn');
  assert.equal(await sheet(page).locator('.ct-err').innerText(), 'Add a name first.');

  // ── A promoter: role chip, venue suggestion, phone, email, prefers a text, website, notes ──
  await page.fill('#ct-name', PAT);
  await sheet(page).getByRole('button', { name: 'Promoter', exact: true }).click();
  assert.equal(await page.inputValue('#ct-role'), 'Promoter');
  assert.equal(await sheet(page).getByRole('button', { name: 'Promoter', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.locator('#ct-org').pressSequentially('harb');
  await sheet(page).locator('.ct-venue', { hasText: VENUE }).click();
  assert.equal(await page.inputValue('#ct-org'), VENUE);
  await page.fill('#ct-ph', '555-0100');
  await page.fill('#ct-em', 'pat@example.test');
  await page.selectOption('#ct-pref', 'text');
  await page.fill('#ct-web', 'instagram.com/patpromotes');
  await page.fill('#ct-note', 'Books the Friday series.\nAsk for the side door.');
  await shot(page, 'after-dark-add-contact-filled');
  await page.click('#contact-save-btn');
  await row(page, PAT).waitFor();

  // ── A role in his own words; editing keeps it ──
  await page.locator('#contacts-add-btn button').click();
  await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', LEE);
  await page.fill('#ct-role', 'Lighting, rigging');
  await page.click('#contact-save-btn');
  await row(page, LEE).waitFor();
  await row(page, LEE).locator('[data-cid2]').click();
  await row(page, LEE).locator('.oot-pop-kebab').click();
  await page.click('.cal-ev-menu .oot-contact-edit');
  await page.waitForSelector('#contact-modal.on #ct-name');
  assert.equal(await page.innerText('#contact-modal-title'), 'Edit contact');
  assert.equal(await page.inputValue('#ct-role'), 'Lighting, rigging');
  assert.equal(await sheet(page).getByRole('button', { name: 'Other', exact: true }).getAttribute('aria-pressed'), 'true');
  await page.fill('#ct-ph', '555-0142');
  await page.click('#contact-save-btn');
  await page.waitForFunction(() => /555-0142/.test(document.getElementById('contacts-list').innerText), null, { timeout: 15000 });
  assert.match(await row(page, LEE).innerText(), /Lighting, rigging/);

  // ── Filter by role ──
  const filter = page.locator('#contacts-list .ct-filter');
  assert.deepEqual((await filter.locator('button').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ')), ['All 2', 'Promoter 1', 'Lighting 1']);
  await filter.locator('button', { hasText: 'Lighting' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#contacts-list [data-contact-id]').length === 1);
  assert.match(await page.innerText('#contacts-list [data-contact-id]'), /Lee Lights/);
  await filter.locator('button', { hasText: 'All' }).click();
  await page.waitForFunction(() => document.querySelectorAll('#contacts-list [data-contact-id]').length === 2);
  await shot(page, 'after-dark-contacts-list');

  // ── The bandmate's own phone: Text first (preferred), then Call and Email; the details as text ──
  await openContacts(dp);
  await row(dp, PAT).waitFor({ timeout: 15000 });
  const acts = row(dp, PAT).locator('.ct-acts a');
  assert.deepEqual(await acts.evaluateAll((as) => as.map((a) => [a.getAttribute('aria-label'), a.getAttribute('href')])), [
    ['Text ' + PAT + ' (preferred)', 'sms:5550100'],
    ['Call ' + PAT, 'tel:5550100'],
    ['Email ' + PAT, 'mailto:pat@example.test']
  ]);
  assert.equal(await row(dp, LEE).locator('.ct-acts a').evaluateAll((as) => as.map((a) => a.getAttribute('href')).join(' ')), 'tel:5550142 sms:5550142');
  await row(dp, PAT).locator('[data-cid2]').click();
  const open = await row(dp, PAT).innerText();
  for (const re of [/Promoter · Harbor Lights Hall/, /📞 555-0100/, /✉️ pat@example\.test/, /🔗 instagram\.com\/patpromotes/, /Prefers: a text/, /Ask for the side door/]) assert.match(open, re);
  assert.equal(await row(dp, PAT).locator('.ct-web-line a').getAttribute('href'), 'https://instagram.com/patpromotes');
  await shot(dp, 'after-dark-bandmate-contacts');

  // ── Edit gig: Booking contact ← Pick from Contacts ──
  await J.openGig(page, { months: 1, day: 12 });
  await editFromDetails(page);
  await page.waitForSelector('#gig-detail-modal.on #gd-contact');
  await page.getByRole('button', { name: 'Pick the booking contact from Contacts' }).click();
  await page.waitForSelector('#oot-ct-pick .ct-pick-row');
  await shot(page, 'after-dark-pick-from-contacts');
  await page.locator('#oot-ct-pick .ct-pick-row', { hasText: PAT }).click();
  assert.equal(await page.inputValue('#gd-contact'), PAT + ' · 555-0100 · pat@example.test');
  await page.click('#r366-gig-save');
  await page.waitForFunction((t) => (document.querySelector('#gig-detail-modal.on #gd-body') || {}).innerText?.includes(t), PAT + ' · 555-0100', { timeout: 15000 });
  assert.match(await page.innerText('#gig-detail-modal.on #gd-body'), /Booking contact \(leaders only\)/i);
  for (const s of [rich, dana]) await s.ctx.close();
});

test('CT2 the sheet and the list in light mode (screenshots, the title inside the card)', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('CT2-rich', [], null, CTX);
  await s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
  const page = s.page;
  await J.startBand(s, 'Rich', 'rich.ct2@example.test', BAND);
  await openContacts(page);
  await page.locator('#contacts-add-btn button').click();
  await page.waitForSelector('#contact-modal.on #ct-name');
  const card = await sheet(page).boundingBox(), title = await page.locator('#contact-modal-title').boundingBox();
  assert.ok(title.x - card.x >= 12);
  await page.fill('#ct-name', PAT);
  await sheet(page).getByRole('button', { name: 'Venue / talent buyer', exact: true }).click();
  await page.fill('#ct-ph', '555-0100'); await page.fill('#ct-em', 'pat@example.test'); await page.selectOption('#ct-pref', 'call');
  await shot(page, 'after-light-add-contact-filled');
  await page.click('#contact-save-btn');
  await row(page, PAT).waitFor();
  assert.deepEqual(await row(page, PAT).locator('.ct-acts a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), ['tel:5550100', 'sms:5550100', 'mailto:pat@example.test']);
  await row(page, PAT).locator('[data-cid2]').click();
  await shot(page, 'after-light-contacts-list');
  await s.ctx.close();
});
