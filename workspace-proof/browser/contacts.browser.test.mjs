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
  const rowan = await J.phone('CT1-rowan', [], null, CTX), dana = await J.phone('CT1-dana', [], null, CTX);
  const page = rowan.page, dp = dana.page;
  await J.startBand(rowan, 'Rowan', 'rowan.ct1@example.test', BAND);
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
  // Dec 10 (Rich): one "Show" picker, not a row of pills.
  const pick = page.locator('#contacts-list .ct-filter-pick');
  assert.deepEqual(await pick.locator('option').allInnerTexts(), ['All (2)', 'Promoter (1)', 'Lighting (1)']);
  assert.equal(await page.locator('#contacts-list .ct-filter button').count(), 0);
  await pick.selectOption({ label: 'Lighting (1)' });
  await page.waitForFunction(() => document.querySelectorAll('#contacts-list [data-contact-id]').length === 1);
  assert.match(await page.innerText('#contacts-list [data-contact-id]'), /Lee Lights/);
  assert.equal(await page.inputValue('#contacts-list .ct-filter-pick'), 'lighting');
  await page.locator('#contacts-list .ct-filter-pick').selectOption({ label: 'All (2)' });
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
  for (const s of [rowan, dana]) await s.ctx.close();
});

test('CT2 the sheet and the list in light mode (screenshots, the title inside the card)', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('CT2-rowan', [], null, CTX);
  await s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
  const page = s.page;
  await J.startBand(s, 'Rowan', 'rowan.ct2@example.test', BAND);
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

// CT3 (bandleader's Galaxy review, Dec 10): he typed 8185236952 and it stayed that way; he dictated an email and it
// became "Marcus Dot aurelius@gmail.com"; preferring a text showed call and text but no email. From sign-up:
//   - Add contact: typing 8185236952 key by key shows (818) 523-6952; Backspace walks back over the "-" cleanly;
//   - the email box gets the email keyboard with no auto-capitals or corrections; the dictated text is cleaned on blur;
//   - an address with no @ gets the red note and Save says why; fixing it lets him save;
//   - saved with Text preferred: Text first (gold outline, "Preferred"), then Call and Email, on his phone and on the
//     bandmate's; tel:/sms: use the digits, mailto: the cleaned address;
//   - the bandmate types her own number in My phone & email; the leader sees it formatted and tappable on Mates.
// Shortcuts a customer can't take: accounts are made in the emulator with the test build's `?accounts=1`; the phone is
// Playwright's emulated 390×844 touch phone; dictation is simulated by filling the box with the text the keyboard wrote
// (page.fill), as a voice keyboard commits it in one go; attributes, hrefs, colours and the cursor position are read
// from the page (getAttribute, evaluate on the element); light mode is the app's saved preference (localStorage
// darkMode=0). Nothing is seeded and no app function is called through page.evaluate.
const MARCUS = 'Marcus Aurelius (fictional)';
async function ct3(page, dp, shotPrefix) {
  await openContacts(page);
  await page.locator('#contacts-add-btn button').click();
  await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', MARCUS);
  await sheet(page).getByRole('button', { name: 'Venue / talent buyer', exact: true }).click();
  const ph = page.locator('#ct-ph'), em = page.locator('#ct-em');
  await ph.click();
  await ph.pressSequentially('8185236952');
  await shot(page, shotPrefix + '-phone-typed');
  assert.equal(await ph.inputValue(), '(818) 523-6952', 'formatted as he types');
  assert.equal(await ph.evaluate((el) => el.selectionStart), 14, 'the cursor stays at the end');
  for (let i = 0; i < 5; i++) await ph.press('Backspace');
  assert.equal(await ph.inputValue(), '(818) 52', 'Backspace removes digits, not just the punctuation');
  await ph.pressSequentially('36952');
  assert.equal(await ph.inputValue(), '(818) 523-6952');
  assert.deepEqual(await ph.evaluate((el) => [el.type, el.getAttribute('inputmode'), el.getAttribute('autocomplete')]), ['tel', 'tel', 'tel']);
  assert.deepEqual(await em.evaluate((el) => [el.type, el.getAttribute('inputmode'), el.getAttribute('autocomplete'), el.getAttribute('autocapitalize'), el.getAttribute('autocorrect'), el.getAttribute('spellcheck')]),
    ['email', 'email', 'email', 'off', 'off', 'false']);
  // Not an address: the red note, and Save says why instead of saving.
  await em.fill('marcus aurelius gmail'); await page.locator('#ct-note').click();
  assert.equal(await em.inputValue(), 'marcusaureliusgmail');
  assert.equal(await sheet(page).locator('.oot-em-note').innerText(), "That doesn't look like an email address");
  await shot(page, shotPrefix + '-email-note');
  await page.click('#contact-save-btn');
  assert.match(await sheet(page).locator('.ct-err').innerText(), /That doesn't look like an email address/);
  // The dictated address, as his voice keyboard wrote it, cleaned when he leaves the box.
  // Dec 10: his second try, "Mike the sound guy. engineer@gmail.com", sat with spaces while the box was still focused.
  // Now it's tidied as soon as the words land (simulated: the keyboard inserting the dictated text in one go).
  await em.fill('');
  await em.click();
  await page.keyboard.insertText('Mike the sound guy. engineer@gmail.com');
  await page.waitForFunction(() => document.getElementById('ct-em').value === 'mikethesoundguy.engineer@gmail.com', null, { timeout: 3000 });
  assert.equal(await em.evaluate((e) => e === document.activeElement), true, 'tidied while the box is still focused');
  await em.fill('Marcus Dot aurelius@gmail.com');
  await page.locator('#ct-note').click();
  assert.equal(await em.inputValue(), 'marcus.aurelius@gmail.com');
  assert.equal(await sheet(page).locator('.oot-em-note').isVisible(), false, 'the note goes away');
  await page.selectOption('#ct-pref', 'text');
  await shot(page, shotPrefix + '-filled');
  await page.click('#contact-save-btn');
  await row(page, MARCUS).waitFor();
  const want = [
    ['Text ' + MARCUS + ' (preferred)', 'sms:8185236952', true],
    ['Call ' + MARCUS, 'tel:8185236952', false],
    ['Email ' + MARCUS, 'mailto:marcus.aurelius@gmail.com', false]
  ];
  const acts = (p) => row(p, MARCUS).locator('.ct-acts a').evaluateAll((as) => as.map((a) => [a.getAttribute('aria-label'), a.getAttribute('href'), a.classList.contains('is-pref')]));
  assert.deepEqual(await acts(page), want);
  assert.equal(await row(page, MARCUS).locator('.ct-act.is-pref .ct-pref-tag').innerText(), 'Preferred');
  const border = await row(page, MARCUS).locator('.ct-act.is-pref').evaluate((a) => getComputedStyle(a).borderTopColor);
  assert.ok(/rgb\((245, 197, 24|168, 122, 0)\)/.test(border), 'a gold outline: ' + border);
  await shot(page, shotPrefix + '-row');
  await row(page, MARCUS).locator('[data-cid2]').click();
  const open = await row(page, MARCUS).innerText();
  assert.match(open, /📞 \(818\) 523-6952/); assert.match(open, /✉️ marcus\.aurelius@gmail\.com/);
  await shot(page, shotPrefix + '-row-open');
  // Copy beside the email (EMAIL-HANDOFF-BACK, Dec 10): the address goes on the clipboard and he stays in the app.
  // Reading the clipboard back uses page.evaluate (a check a customer doesn't make; the tap itself is a real click).
  await row(page, MARCUS).locator('.ct-copy-em').click();
  await page.waitForFunction(() => [...document.querySelectorAll('#app-toast, .toast, [role=status]')].some((t) => /Email address copied/.test(t.textContent || '')), null, { timeout: 5000 });
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'marcus.aurelius@gmail.com');
  if (!dp) return;
  // The bandmate's own phone: the same buttons in the same order.
  await openContacts(dp);
  await row(dp, MARCUS).waitFor({ timeout: 15000 });
  assert.deepEqual(await acts(dp), want);
  await shot(dp, shotPrefix + '-bandmate-row');
  // She types her own number in My phone & email; the leader sees it formatted and can tap it.
  await J.openTab(dp, 'band', '#band-roster-menu-btn');
  await dp.locator('#ml [data-mid]', { hasText: 'Dana' }).first().locator('.oot-pop-kebab').tap();
  await dp.click('.cal-ev-menu .mbr-contact');
  await dp.waitForSelector('#oot-mbr-contact .mc-ph');
  await dp.locator('#oot-mbr-contact .mc-ph').pressSequentially('13105550199');
  await dp.locator('#oot-mbr-contact .mc-em').fill('Dana underscore drums at example dot test');
  await dp.locator('#oot-mbr-contact .mc-addr').click();
  assert.equal(await dp.inputValue('#oot-mbr-contact .mc-ph'), '(310) 555-0199');
  assert.equal(await dp.inputValue('#oot-mbr-contact .mc-em'), 'dana_drums@example.test');
  await shot(dp, shotPrefix + '-member-contact');
  await dp.click('#oot-mbr-contact .mc-save');
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.locator('#ml [data-mid]', { hasText: 'Dana' }).first().getByText('Dana', { exact: true }).first().click();
  await page.waitForSelector('#ml a.mbr-tel', { timeout: 15000 });
  assert.equal(await page.locator('#ml a.mbr-tel').getAttribute('href'), 'tel:3105550199');
  assert.equal(await page.locator('#ml a.mbr-tel').innerText(), '(310) 555-0199');
  assert.equal(await page.locator('#ml a.mbr-mail').getAttribute('href'), 'mailto:dana_drums@example.test');
  await shot(page, shotPrefix + '-mates-member');
}

test('CT3 phone formatted as typed, a dictated email cleaned, every way to reach them with the preferred one first (dark, and a bandmate)', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rowan = await J.phone('CT3-rowan', [], null, CTX), dana = await J.phone('CT3-dana', [], null, CTX);
  await J.startBand(rowan, 'Rowan', 'rowan.ct3@example.test', BAND);
  await J.join(dana, await J.inviteLink(rowan.page), 'Dana', 'dana.ct3@example.test', BAND);
  await ct3(rowan.page, dana.page, 'after-dark-ct3');
  for (const s of [rowan, dana]) await s.ctx.close();
});

test('CT4 the same in light mode', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('CT4-rowan', [], null, CTX);
  await s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
  await J.startBand(s, 'Rowan', 'rowan.ct4@example.test', BAND);
  await ct3(s.page, null, 'after-light-ct3');
  await s.ctx.close();
});

// CT5 CONTACTS-NESTED-SCROLL (bandleader's Galaxy, Chrome, 412 px wide, Dec 10): with Contacts open he tapped a contact
// near the bottom; its details opened below the fold, and swiping on the card did nothing; only a swipe on the
// "Contact list" pill moved the screen. The list was its own max-height box (overscroll-behavior: contain) inside the
// Mates body. From sign-up:
//   - the leader (412 × 915) adds 12 contacts through + Add contact, the last with a role, phone, email, Prefers a text
//     and a two-line note: 12 is about what it takes for the list to run past a 412 × 915 screen;
//   - a bandmate who joined from the invitation link opens the same list on her own 360 × 780 phone;
//   - on each phone: no element between a card and #band-body has a scroll range of its own; a touch swipe that starts on
//     a card scrolls #band-body; they swipe to the end, tap the last contact, and without any more scrolling its ⋮ and
//     its note are whole below the Contact list pill (which stays at the top) and above + Add contact; a swipe that starts on the
//     open card's details scrolls the tab back; the call / text / email links and the ⋮ menu still work.
// Shortcuts a customer can't take: accounts are made in the emulator with the test build's `?accounts=1`; the phones
// are Playwright's emulated touch phones; the swipes are touches sent straight to Chrome
// (CDP Input.dispatchTouchEvent: touchStart on a card, twelve touchMoves, touchEnd); positions, scrollTop and computed overflow are read from
// the page (boundingBox, evaluate on an element). Nothing is seeded and no app function is called through page.evaluate.
const CREW = ['Ada Amps', 'Ben Booker', 'Cy Cables', 'Dee Drums Tech', 'Eli Engineer', 'Fay Flyers', 'Gus Gaffer',
  'Hal Hall Manager', 'Ivy Ink Printer', 'Jo Joiner', 'Kit Keys Rental'].map((n) => n + ' (fictional)');
const LAST = 'Zoe Zenith Promoter (fictional)';
const NOTE = 'Books the Saturday late slot.\nLoad in through the alley door, ask for Mo.';
const bandBody = (page) => page.locator('#band-body');
const scrollTopOf = (page) => bandBody(page).evaluate((el) => el.scrollTop);
async function settled(page) {
  let last = -1, same = 0;
  for (let i = 0; i < 40 && same < 3; i++) { const t = await scrollTopOf(page); same = Math.abs(t - last) < 0.5 ? same + 1 : 0; last = t; await page.waitForTimeout(120); }
  return last;
}
async function swipe(page, cdp, box, dy) {
  // dy < 0: the thumb moves up and the content scrolls down. The swipe starts at the middle of the given box.
  const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2), steps = 12;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= steps; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(y + dy * i / steps) }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return settled(page);
}
// The part of the list a person can actually see: below the sticky pill, above the sticky + Add contact bar.
async function visibleBand(page) {
  const b = await bandBody(page).boundingBox(), pill = await page.locator('#contacts-pill').boundingBox(), add = await page.locator('#contacts-add-btn').boundingBox();
  return { top: Math.max(b.y, pill.y + pill.height), bottom: Math.min(b.y + b.height, add.y) };
}
const inside = (box, v) => !!box && box.y >= v.top - 0.5 && box.y + box.height <= v.bottom + 0.5;
async function addContact(page, c) {
  await page.locator('#contacts-add-btn button').click();
  await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', c.name);
  if (c.role) await sheet(page).getByRole('button', { name: c.role, exact: true }).click();
  await page.fill('#ct-ph', c.ph);
  if (c.em) await page.fill('#ct-em', c.em);
  if (c.pref) await page.selectOption('#ct-pref', c.pref);
  if (c.note) await page.fill('#ct-note', c.note);
  await page.click('#contact-save-btn');
  await row(page, c.name).waitFor();
}
async function ct5(s, label) {
  const page = s.page, cdp = await s.ctx.newCDPSession(page);
  await openContacts(page);
  await row(page, LAST).waitFor({ timeout: 15000 });
  await settled(page);
  const first = page.locator('#contacts-list [data-contact-id]').first();
  // One scroller: nothing between a card and #band-body scrolls on its own.
  const nested = await first.evaluate((card) => {
    const out = [], stop = document.getElementById('band-body');
    for (let el = card.parentElement; el && el !== stop; el = el.parentElement) {
      const oy = getComputedStyle(el).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight + 1) out.push(el.id || el.className);
    }
    return { out, reached: !!stop && stop.contains(card) };
  });
  assert.ok(nested.reached, 'the cards are inside #band-body');
  assert.deepEqual(nested.out, [], label + ': no box between a card and #band-body scrolls on its own');
  assert.equal(await page.locator('#contacts-list').evaluate((el) => getComputedStyle(el).maxHeight), 'none', label + ': the list has no height cap');
  const lastRow = row(page, LAST);
  let v = await visibleBand(page);
  assert.ok((await lastRow.boundingBox()).y > v.bottom, label + ': the list runs past the screen (the last contact starts below the fold)');
  // A swipe that starts on a card's body scrolls the tab.
  const t0 = await scrollTopOf(page);
  const t1 = await swipe(page, cdp, await first.locator('.ct-id').boundingBox(), -250);
  assert.ok(t1 > t0 + 50, label + ': a swipe starting on a card scrolls #band-body (' + t0 + ' → ' + t1 + ')');
  // Keep swiping on cards to the end of the list, as a person would.
  for (let i = 0; i < 12; i++) {
    v = await visibleBand(page);
    const lb = await lastRow.boundingBox();
    if (lb.y + lb.height <= v.bottom) break;
    const cards = page.locator('#contacts-list [data-contact-id] .ct-id');
    let target = null;
    for (let k = 0; k < await cards.count(); k++) { const bb = await cards.nth(k).boundingBox(); if (bb && bb.y > v.top + 10 && bb.y + bb.height < v.bottom - 10) { target = bb; break; } }
    assert.ok(target, label + ': a card on screen to swipe on');
    await swipe(page, cdp, target, -250);
  }
  v = await visibleBand(page);
  assert.ok(inside(await lastRow.locator('[data-cid2]').boundingBox(), v), label + ': the last contact\'s row is on screen');
  const pillNow = await page.locator('#contacts-pill').boundingBox(), bodyNow = await bandBody(page).boundingBox();
  assert.ok(Math.abs(pillNow.y - bodyNow.y) < 2, label + ': the Contact list pill stays at the top of the tab body while the list scrolls under it');
  // Tap it: its details open and come into view by themselves.
  const before = await scrollTopOf(page);
  await lastRow.locator('.ct-id').tap();
  await lastRow.locator('.ct-note-line').waitFor();
  const after = await settled(page);
  v = await visibleBand(page);
  const kebab = await lastRow.locator('.oot-pop-kebab').boundingBox(), note = await lastRow.locator('.ct-note-line').boundingBox();
  assert.ok(after > before, label + ': opening the last contact scrolled the tab to show it (' + before + ' → ' + after + ')');
  assert.ok(inside(kebab, v), label + ': the ⋮ is whole on screen ' + JSON.stringify({ kebab, v }));
  assert.ok(inside(note, v), label + ': the note is whole on screen ' + JSON.stringify({ note, v }));
  assert.match(await lastRow.innerText(), /Prefers: a text/);
  await page.waitForTimeout(300);
  await shot(page, 'after-dark-ct5-' + label + '-last-open');
  // A swipe that starts on the open card's details scrolls the tab back.
  const t2 = await swipe(page, cdp, note, 250);
  assert.ok(t2 < after - 50, label + ': a swipe starting on the open details scrolls #band-body (' + after + ' → ' + t2 + ')');
  // Call / text / email and the ⋮ still work.
  assert.deepEqual(await lastRow.locator('.ct-acts a').evaluateAll((as) => as.map((a) => a.getAttribute('href'))), ['sms:5550199', 'tel:5550199', 'mailto:zoe@example.test']);
  await lastRow.locator('.oot-pop-kebab').tap();
  await page.waitForSelector('.cal-ev-menu .oot-contact-edit', { state: 'visible' });
  await page.locator('.cal-ev-menu .oot-contact-edit').tap();
  await page.waitForSelector('#contact-modal.on #ct-name');
  assert.equal(await page.inputValue('#ct-name'), LAST);
}

test('CT5 a long contact list scrolls with the tab: swipe on a card, open the last contact and see all of it (412 and 360 wide)', { timeout: 400000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const SMALL = { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const rowan = await J.phone('CT5-rowan', [], null, GALAXY), dana = await J.phone('CT5-dana', [], null, SMALL);
  await J.startBand(rowan, 'Rowan', 'rowan.ct5@example.test', BAND);
  await J.join(dana, await J.inviteLink(rowan.page), 'Dana', 'dana.ct5@example.test', BAND);
  await openContacts(rowan.page);
  for (const [i, name] of CREW.entries()) await addContact(rowan.page, { name, ph: '555-01' + String(10 + i) });
  await addContact(rowan.page, { name: LAST, role: 'Promoter', ph: '555-0199', em: 'zoe@example.test', pref: 'text', note: NOTE });
  // Leave Mates and come back, as he would the next time (leaving closes the list).
  await J.openTab(rowan.page, 'home', '#home-menu-btn');
  await ct5(rowan, '412');
  await ct5(dana, '360');
  for (const s of [rowan, dana]) await s.ctx.close();
});
