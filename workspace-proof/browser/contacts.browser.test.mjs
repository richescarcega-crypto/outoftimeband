// Contacts CT1 (Rich, Dec 9: "does Contacts have the fields a band needs?"; the Add Contact title touched the left edge
// and the top of Name was cut off). A bandleader starts a band, invites a bandmate, books a gig at a venue, then:
//   - opens Mates → Contacts → + Add Contact: a Stage Blue sheet whose title sits inside the card, every field with a
//     visible label, Name whole on screen, Notes a multi-line box, and the hint about fees;
//   - adds a promoter: taps the "Promoter" role chip, types part of the venue and taps the suggestion (the gig's venue),
//     a phone, an email, prefers a text, a website, notes;
//   - adds a lighting tech with a role in his own words ("Lighting, rigging", as every role was typed before the chips),
//     then edits him: the role box still says "Lighting, rigging", Other is chosen, and the role survives the save;
//   - sees the list A to Z by first name, with no role picker (MATES-CONTACTS-COMPACT);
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

  // ── No role picker; A to Z by first name (MATES-CONTACTS-COMPACT, Dec 26: the "Show" picker went) ──
  assert.equal(await page.locator('#contacts-list .ct-filter, #contacts-list select').count(), 0, 'no "Show" role picker');
  assert.deepEqual(await page.locator('#contacts-list [data-contact-id] .ct-name').allInnerTexts(), [LEE, PAT], 'A to Z by first name, not the order they were added');
  assert.equal(await page.locator('#contacts-list .ct-search').count(), 0, 'two contacts: no search box');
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

// CT3 (bandleader's Galaxy review, Dec 10): he typed 5555550142 and it stayed that way; he dictated an email and it
// became "Marcus Dot sample@example.test"; preferring a text showed call and text but no email. From sign-up:
//   - Add contact: typing 5555550142 key by key shows (555) 555-0142; Backspace walks back over the "-" cleanly;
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
  await ph.pressSequentially('5555550142');
  await shot(page, shotPrefix + '-phone-typed');
  assert.equal(await ph.inputValue(), '(555) 555-0142', 'formatted as he types');
  assert.equal(await ph.evaluate((el) => el.selectionStart), 14, 'the cursor stays at the end');
  for (let i = 0; i < 5; i++) await ph.press('Backspace');
  assert.equal(await ph.inputValue(), '(555) 55', 'Backspace removes digits, not just the punctuation');
  await ph.pressSequentially('50142');
  assert.equal(await ph.inputValue(), '(555) 555-0142');
  assert.deepEqual(await ph.evaluate((el) => [el.type, el.getAttribute('inputmode'), el.getAttribute('autocomplete')]), ['tel', 'tel', 'tel']);
  assert.deepEqual(await em.evaluate((el) => [el.type, el.getAttribute('inputmode'), el.getAttribute('autocomplete'), el.getAttribute('autocapitalize'), el.getAttribute('autocorrect'), el.getAttribute('spellcheck')]),
    ['email', 'email', 'email', 'off', 'off', 'false']);
  // Not an address: the red note, and Save says why instead of saving.
  await em.fill('marcus sample example'); await page.locator('#ct-note').click();
  assert.equal(await em.inputValue(), 'marcussampleexample');
  assert.equal(await sheet(page).locator('.oot-em-note').innerText(), "That doesn't look like an email address");
  await shot(page, shotPrefix + '-email-note');
  await page.click('#contact-save-btn');
  assert.match(await sheet(page).locator('.ct-err').innerText(), /That doesn't look like an email address/);
  // The dictated address, as his voice keyboard wrote it, cleaned when he leaves the box.
  // Dec 10: his second try, "Mike the sound guy. engineer@example.test", sat with spaces while the box was still focused.
  // Now it's tidied as soon as the words land (simulated: the keyboard inserting the dictated text in one go).
  await em.fill('');
  await em.click();
  await page.keyboard.insertText('Mike the sound guy. engineer@example.test');
  await page.waitForFunction(() => document.getElementById('ct-em').value === 'mikethesoundguy.engineer@example.test', null, { timeout: 3000 });
  assert.equal(await em.evaluate((e) => e === document.activeElement), true, 'tidied while the box is still focused');
  await em.fill('Marcus Dot sample@example.test');
  await page.locator('#ct-note').click();
  assert.equal(await em.inputValue(), 'marcus.sample@example.test');
  assert.equal(await sheet(page).locator('.oot-em-note').isVisible(), false, 'the note goes away');
  await page.selectOption('#ct-pref', 'text');
  await shot(page, shotPrefix + '-filled');
  await page.click('#contact-save-btn');
  await row(page, MARCUS).waitFor();
  const want = [
    ['Text ' + MARCUS + ' (preferred)', 'sms:5555550142', true],
    ['Call ' + MARCUS, 'tel:5555550142', false],
    ['Email ' + MARCUS, 'mailto:marcus.sample@example.test', false]
  ];
  const acts = (p) => row(p, MARCUS).locator('.ct-acts a').evaluateAll((as) => as.map((a) => [a.getAttribute('aria-label'), a.getAttribute('href'), a.classList.contains('is-pref')]));
  assert.deepEqual(await acts(page), want);
  assert.equal(await row(page, MARCUS).locator('.ct-act.is-pref .ct-pref-tag').innerText(), 'Preferred');
  const border = await row(page, MARCUS).locator('.ct-act.is-pref').evaluate((a) => getComputedStyle(a).borderTopColor);
  assert.ok(/rgb\((245, 197, 24|168, 122, 0)\)/.test(border), 'a gold outline: ' + border);
  await shot(page, shotPrefix + '-row');
  await row(page, MARCUS).locator('[data-cid2]').click();
  const open = await row(page, MARCUS).innerText();
  assert.match(open, /📞 \(555\) 555-0142/); assert.match(open, /✉️ marcus\.sample@example\.test/);
  await shot(page, shotPrefix + '-row-open');
  // Copy beside the email (EMAIL-HANDOFF-BACK, Dec 10): the address goes on the clipboard and he stays in the app.
  // Reading the clipboard back uses page.evaluate (a check a customer doesn't make; the tap itself is a real click).
  await row(page, MARCUS).locator('.ct-copy-em').click();
  await page.waitForFunction(() => [...document.querySelectorAll('#app-toast, .toast, [role=status]')].some((t) => /Email address copied/.test(t.textContent || '')), null, { timeout: 5000 });
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'marcus.sample@example.test');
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
  const rich = await J.phone('CT3-rich', [], null, CTX), dana = await J.phone('CT3-dana', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich.ct3@example.test', BAND);
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana.ct3@example.test', BAND);
  await ct3(rich.page, dana.page, 'after-dark-ct3');
  for (const s of [rich, dana]) await s.ctx.close();
});

test('CT4 the same in light mode', { timeout: 200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const s = await J.phone('CT4-rich', [], null, CTX);
  await s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
  await J.startBand(s, 'Rich', 'rich.ct4@example.test', BAND);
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
// The part of the list a person can actually see: below the sticky pill and the strip that sticks under it (+ Add
// contact, and the search box from 8 contacts: MATES-CONTACTS-COMPACT, ADD-AT-TOP), down to the bottom of the tab.
async function visibleBand(page) {
  const b = await bandBody(page).boundingBox(), pill = await page.locator('#contacts-pill').boundingBox();
  const strip = await page.locator('#contacts-list .ct-strip').boundingBox().catch(() => null);
  return { top: Math.max(b.y, pill.y + pill.height, strip ? strip.y + strip.height : 0), bottom: b.y + b.height };
}
const inside = (box, v) => !!box && box.y >= v.top - 0.5 && box.y + box.height <= v.bottom + 0.5;
async function addContact(page, c) {
  await page.locator('#contacts-add-btn button').click();
  await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', c.name);
  if (c.role) await sheet(page).getByRole('button', { name: c.role, exact: true }).click();
  if (c.ownRole) await page.fill('#ct-role', c.ownRole);
  if (c.ph) await page.fill('#ct-ph', c.ph);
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
  const rich = await J.phone('CT5-rich', [], null, GALAXY), dana = await J.phone('CT5-dana', [], null, SMALL);
  await J.startBand(rich, 'Rich', 'rich.ct5@example.test', BAND);
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana.ct5@example.test', BAND);
  await openContacts(rich.page);
  for (const [i, name] of CREW.entries()) await addContact(rich.page, { name, ph: '555-01' + String(10 + i) });
  await addContact(rich.page, { name: LAST, role: 'Promoter', ph: '555-0199', em: 'zoe@example.test', pref: 'text', note: NOTE });
  // Leave Mates and come back, as he would the next time (leaving closes the list).
  await J.openTab(rich.page, 'home', '#home-menu-btn');
  await ct5(rich, '412');
  await ct5(dana, '360');
  for (const s of [rich, dana]) await s.ctx.close();
});

// CT6 MATES-CONTACTS-COMPACT (the bandleader, Dec 26: "Yes build the contacts, great design, let's go with the compact
// design": option A of design review C2). His asks: no role pills and no count on the Contacts strip, a sleeker strip
// with the arrow placed properly, no "Show" role picker, A to Z by first name, a search box for a
// long list and an A–Z jump for 200 contacts. The designers' numbers: a 64px strip, the chevron in a 40px round button
// like the roster's ⋮, the search box from 8 contacts, the A–Z index from 15. From sign-up:
//   - the leader (390 × 844, dark) starts a band; three bandmates join from the invitation link on their own phones
//     (360 light, 360 dark, 390 light);
//   - the leader adds 18 contacts through + Add contact, in no particular order: no search box at 7, a search box from
//     the 8th, no A–Z at 14, the A–Z from the 15th;
//   - on every phone: the closed strip is 64px tall with CONTACTS and a 40px round chevron button, no chips and no count;
//     the opened list is A to Z by first name in one plain list; typing "ra" narrows it to the four names with a
//     word starting "ra" and then the one whose role does ("Radio DJ"), highlighted, with "5 contacts match “ra”";
//     tapping a row keeps the search; × brings the whole list back; a phone number finds its contact and Escape clears;
//     tapping R on the A–Z puts the R contacts just under the search box, and sliding a thumb from A to K follows it;
//     letters with no contact are dimmed and can't be tapped;
//   - a bandmate's ⋮ has Edit but no Delete; the leader deletes the only K contact and K goes from the list and the A–Z.
// Shortcuts a customer can't take: accounts are made in the emulator with the test build's `?accounts=1`; the phones are
// Playwright's emulated touch phones; light mode is the app's saved preference (localStorage darkMode=0); the thumb held
// and slid down the A–Z is touches sent straight to Chrome (CDP Input.dispatchTouchEvent); sizes, positions, styles and
// scrollTop are read from the page (boundingBox, evaluate on an element). Nothing is seeded and no app function is called
// through page.evaluate.
const F6 = (n) => n + ' (fictional)';
const CT6_ADDS = [
  ['Zoe Hart', 'Promoter'], ['Marco Diaz', 'Sound engineer'], ['Ana Ruiz', 'Booker / agent'], ['Riley Shaw', 'Venue / talent buyer'],
  ['Chris Lane', 'Promoter'], ['Rafael Ortega', 'Sound engineer'], ['Dana Price', 'Venue / talent buyer'], ['Ben Ashby', 'Lighting'],
  ['Raina Ng', 'Booker / agent'], ['Ivy Chen', 'Photo / video'], ['Ramon Cruz', 'Promoter'], ['Elena Ruiz', 'Stage manager'],
  ['Quinn Avery', null, 'Radio DJ'], ['Uma Rao', 'Promoter'], ['Gabe Torres', 'Sound engineer'], ['Rosa Lind', 'Photo / video'],
  ['Theo Banks', 'Lighting'], ['Kai Morgan', 'Stage manager']
].map(([n, role, ownRole], i) => ({ name: F6(n), role, ownRole, ph: '555-01' + String(10 + i), pref: i === 3 ? 'text' : '' }));
const CT6_SORTED = CT6_ADDS.map((c) => c.name).sort((a, b) => a.localeCompare(b));
const CT6_LETTERS = [...new Set(CT6_SORTED.map((n) => n[0]))];
const CT6_RA = ['Rafael Ortega', 'Raina Ng', 'Ramon Cruz', 'Uma Rao', 'Quinn Avery'].map(F6);
const shownNames = (page) => page.locator('#contacts-list [data-contact-id]:not([hidden]) .ct-name').allInnerTexts();
const has = async (page, sel) => (await page.locator(sel).count()) > 0 && page.locator(sel).first().isVisible();

async function ct6Strip(page, label) {
  // Closed: the strip at the bottom of Mates, as a bandmate first sees it.
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  const pill = page.locator('#contacts-pill');
  if (await pill.getAttribute('aria-expanded') === 'true') await pill.click();
  await pill.scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  const box = await pill.boundingBox(), chev = await pill.locator('.cd-chev').boundingBox();
  assert.ok(Math.abs(box.height - 64) <= 2, label + ': the strip is 64px tall (' + box.height + ')');
  assert.equal((await pill.innerText()).trim().toLowerCase(), 'contacts', label + ': CONTACTS only, no count');
  assert.equal(await pill.locator('.cd-chips').count(), 0, label + ': no role chips');
  assert.ok(Math.abs(chev.width - 40) <= 1 && Math.abs(chev.height - 40) <= 1, label + ': a 40px chevron button');
  assert.ok(chev.x + chev.width <= box.x + box.width - 8 && Math.abs((chev.y + chev.height / 2) - (box.y + box.height / 2)) <= 2, label + ': the chevron sits at the right, centred');
  assert.equal(await pill.locator('.cd-chev').evaluate((el) => getComputedStyle(el).borderTopLeftRadius), '50%');
  await shot(page, 'after-ct6-' + label + '-closed');
  await pill.click();
  await page.waitForSelector('#contacts-add-btn button', { state: 'visible' });
  assert.equal(await pill.getAttribute('aria-expanded'), 'true');
}

async function ct6List(s, label) {
  const page = s.page, cdp = await s.ctx.newCDPSession(page);
  await ct6Strip(page, label);
  await page.waitForFunction((n) => document.querySelectorAll('#contacts-list [data-contact-id]').length === n, CT6_SORTED.length, { timeout: 15000 });
  // A to Z by first name, one plain list with no letter headings (the bandleader, Dec 27); the A–Z index with the empty letters dimmed.
  assert.deepEqual(await shownNames(page), CT6_SORTED, label + ': A to Z by first name');
  assert.equal(await page.locator('#contacts-list [role="heading"], #contacts-list .ct-letter').count(), 0, label + ': no letter headings in the list');
  const tops = await page.locator('#contacts-list [data-contact-id]').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r, i, a) => (i ? Math.round(r.top - a[i - 1].bottom) : 0)).slice(1));
  assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, label + ': the cards are evenly spaced, no gaps between letters ' + tops);
  assert.equal(await page.locator('#contacts-list .ct-filter, #contacts-list select').count(), 0, label + ': no "Show" role picker');
  assert.equal(await page.locator('#ct-az button').count(), 27);
  const enabled = await page.locator('#ct-az button:not([disabled])').allInnerTexts();
  assert.deepEqual(enabled, CT6_LETTERS, label + ': only letters with contacts can be tapped');
  const pillBox = await page.locator('#contacts-pill').boundingBox();
  const body = bandBody(page);
  await body.evaluate((el, y) => { el.scrollTop += y; }, pillBox.y - (await body.boundingBox()).y);   // the strip at the top, as opening it leaves it
  await page.waitForTimeout(200);
  const az = await page.locator('#ct-az').boundingBox(), vw = page.viewportSize().width;
  assert.ok(az.x + az.width <= vw && az.x > vw - 40, label + ': the A–Z runs down the right edge');
  const firstCard = await page.locator('#contacts-list [data-contact-id]').first().boundingBox();
  assert.ok(firstCard.x + firstCard.width <= az.x + 2, label + ': the cards stop before the A–Z');
  await shot(page, 'after-ct6-' + label + '-opened');

  // Search: "ra" narrows it; name matches first, then the role match; highlighted; the count says so.
  const input = page.locator('#ct-search-input');
  await input.click();
  await input.pressSequentially('ra');
  await page.waitForFunction(() => /match/.test((document.querySelector('#contacts-list .ct-found') || {}).textContent || ''));
  assert.deepEqual(await shownNames(page), CT6_RA, label + ': "ra" finds four names and a Radio DJ, names first');
  assert.equal(await page.innerText('#contacts-list .ct-found'), '5 contacts match \u201cra\u201d');
  assert.equal(await page.locator('#contacts-list [data-contact-id]:not([hidden]) mark.ct-hit').count(), 5, label + ': what matched is highlighted');
  assert.equal(await has(page, '#ct-az'), false, label + ': no A–Z while searching');
  await shot(page, 'after-ct6-' + label + '-search-ra');
  // Opening a result keeps the search (the list draws again when a row opens).
  await page.locator('#contacts-list [data-contact-id]', { hasText: F6('Uma Rao') }).locator('.ct-id').tap();
  await page.locator('#contacts-list [data-contact-id]', { hasText: F6('Uma Rao') }).locator('.oot-pop-kebab').waitFor();
  assert.equal(await input.inputValue(), 'ra');
  assert.deepEqual(await shownNames(page), CT6_RA, label + ': still searching after opening a row');
  await page.locator('#contacts-list [data-contact-id]', { hasText: F6('Uma Rao') }).locator('[data-cid2]').tap();   // close it again
  // × clears it: the whole list and the A–Z come back.
  await page.locator('#contacts-list .ct-search-x').click();
  assert.equal(await input.inputValue(), '');
  assert.deepEqual(await shownNames(page), CT6_SORTED, label + ': × brings everyone back, A to Z');
  assert.equal(await has(page, '#ct-az'), true);
  assert.equal(await has(page, '#contacts-list .ct-search-x'), false, label + ': no × with nothing typed');
  // A phone number finds its contact; Escape clears.
  await input.fill('555-0113');
  assert.deepEqual(await shownNames(page), [F6('Riley Shaw')], label + ': a phone number finds its contact');
  await input.press('Escape');
  assert.equal(await input.inputValue(), '');
  assert.equal((await shownNames(page)).length, CT6_SORTED.length);
  await input.blur();
  await body.evaluate((el, y) => { el.scrollTop += y; }, (await page.locator('#contacts-pill').boundingBox()).y - (await body.boundingBox()).y);
  await page.waitForTimeout(200);

  // A–Z: tap R and the R contacts sit just under the search box.
  const t0 = await scrollTopOf(page);
  await page.locator('#ct-az button[data-l="R"]').tap();
  await page.waitForTimeout(250);
  const search = await page.locator('#contacts-list .ct-search').boundingBox();
  const rafael = await page.locator('#contacts-list [data-contact-id]', { hasText: F6('Rafael Ortega') }).boundingBox();
  assert.ok(await scrollTopOf(page) > t0 + 100, label + ': tapping R scrolled the list');
  assert.ok(rafael.y >= search.y + search.height && rafael.y <= search.y + search.height + 30, label + ': the first R contact is just under the search box ' + JSON.stringify({ rafael, search }));
  // AZ-LANDS (Dec 28; CI caught it once, 39 px off): a list still gliding when the letter is tapped carried on past the letter's place
  // and left the first contact under the search box. Shortcut a customer can't take: the leftover glide is 39 px added by script.
  await body.evaluate((el) => { el.scrollTop -= 300; });
  await page.waitForTimeout(150);
  await body.evaluate((el) => el.addEventListener('scroll', () => { el.scrollTop += 39; }, { once: true }));
  await page.locator('#ct-az button[data-l="R"]').tap();
  await page.waitForTimeout(300);
  const again = await page.locator('#contacts-list [data-contact-id]', { hasText: F6('Rafael Ortega') }).boundingBox();
  assert.ok(again.y >= search.y + search.height && again.y <= search.y + search.height + 30, label + ': a leftover glide is put right ' + JSON.stringify({ again, search }));
  // Held: the big letter beside the thumb.
  const zBox = await page.locator('#ct-az button[data-l="Z"]').boundingBox();
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(zBox.x + zBox.width / 2), y: Math.round(zBox.y + zBox.height / 2) }] });
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#ct-az-bubble').isVisible(), true, label + ': the letter shows beside the thumb');
  assert.equal(await page.innerText('#ct-az-bubble'), 'Z');
  await shot(page, 'after-ct6-' + label + '-jump-held');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.locator('#ct-az button[data-l="R"]').tap();
  await page.waitForTimeout(300);
  await shot(page, 'after-ct6-' + label + '-jump-R');
  // A dimmed letter does nothing.
  assert.equal(await page.locator('#ct-az button[data-l="X"]').isDisabled(), true);
  // Slide a thumb from A down to K: the list follows the letter under it.
  const a = await page.locator('#ct-az button[data-l="A"]').boundingBox(), k = await page.locator('#ct-az button[data-l="K"]').boundingBox();
  const x = Math.round(a.x + a.width / 2);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: Math.round(a.y + a.height / 2) }] });
  for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: Math.round(a.y + a.height / 2 + (k.y - a.y) * i / 8) }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(250);
  const kai = await page.locator('#contacts-list [data-contact-id]', { hasText: F6('Kai Morgan') }).boundingBox();
  const search2 = await page.locator('#contacts-list .ct-search').boundingBox();
  assert.ok(kai.y >= search2.y + search2.height && kai.y <= search2.y + search2.height + 30, label + ': sliding to K brings the K contact under the search box');
  // Calling still works from the list.
  assert.equal(await page.locator('#contacts-list [data-contact-id]', { hasText: F6('Kai Morgan') }).locator('a.ct-act-call').getAttribute('href'), 'tel:5550127');
}

test('CT6 the compact Contacts: a 64px strip, A to Z, search from 8, the A–Z from 15 (390 and 360, dark and light)', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const SMALL = { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const light = (s) => s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
  const rich = await J.phone('CT6-rich', [], null, CTX);
  const dana = await J.phone('CT6-dana', [], null, SMALL); await light(dana);
  const eli = await J.phone('CT6-eli', [], null, SMALL);
  const fay = await J.phone('CT6-fay', [], null, CTX); await light(fay);
  await J.startBand(rich, 'Rich', 'rich.ct6@example.test', BAND);
  const link = await J.inviteLink(rich.page);
  await J.join(dana, link, 'Dana', 'dana.ct6@example.test', BAND);
  await J.join(eli, await J.inviteLink(rich.page), 'Eli', 'eli.ct6@example.test', BAND);
  await J.join(fay, await J.inviteLink(rich.page), 'Fay', 'fay.ct6@example.test', BAND);
  const page = rich.page;

  // The leader adds them one by one: the search box arrives with the 8th, the A–Z with the 15th.
  await openContacts(page);
  for (const [i, c] of CT6_ADDS.entries()) {
    await addContact(page, c);
    const n = i + 1;
    assert.equal(await page.locator('#contacts-list .ct-search').count(), n >= 8 ? 1 : 0, n + ' contacts: ' + (n >= 8 ? 'a search box' : 'no search box'));
    assert.equal(await page.locator('#ct-az').count(), n >= 15 ? 1 : 0, n + ' contacts: ' + (n >= 15 ? 'the A–Z' : 'no A–Z'));
    assert.deepEqual(await shownNames(page), CT6_ADDS.slice(0, n).map((x) => x.name).sort((p, q) => p.localeCompare(q)), n + ' contacts: A to Z');
    if (n === 7) { await page.locator('#contacts-list [data-contact-id]').last().scrollIntoViewIfNeeded(); await shot(page, 'after-ct6-rich-seven'); }
  }
  await J.openTab(page, 'home', '#home-menu-btn');   // leaving Mates closes the list, as it does for him

  await ct6List(rich, 'rich-390-dark');
  await ct6List(dana, 'dana-360-light');
  await ct6List(eli, 'eli-360-dark');
  await ct6List(fay, 'fay-390-light');

  // Rights: a bandmate's ⋮ has Edit but no Delete; the leader deletes the only K contact and K goes.
  const kaiRow = (p) => p.locator('#contacts-list [data-contact-id]', { hasText: F6('Kai Morgan') });
  await kaiRow(dana.page).locator('.ct-id').tap();
  await kaiRow(dana.page).locator('.oot-pop-kebab').tap();
  await dana.page.waitForSelector('.cal-ev-menu .oot-contact-edit', { state: 'visible' });
  assert.equal(await dana.page.locator('.cal-ev-menu .oot-contact-delete').count(), 0, 'a bandmate can\'t delete a contact');
  await dana.page.keyboard.press('Escape');
  await kaiRow(page).locator('.ct-id').tap();
  await kaiRow(page).locator('.oot-pop-kebab').tap();
  await page.click('.cal-ev-menu .oot-contact-delete');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.click('#app-confirm-ok');
  for (const p of [page, dana.page]) {
    await p.waitForFunction(() => !document.querySelector('#contacts-list [data-letter="K"]'), null, { timeout: 15000 });
    assert.equal(await p.locator('#ct-az button[data-l="K"]').isDisabled(), true, 'K is dimmed once nobody files under it');
    assert.equal((await shownNames(p)).length, CT6_SORTED.length - 1);
  }
  for (const s of [rich, dana, eli, fay]) await s.ctx.close();
});

// ADD-AT-TOP (the bandleader, Dec 26, his Galaxy: "When I added a contact the screen refreshed showed the contact but there
// was no more add contact button" ... "it was at the bottom of the page and you have to scroll and if I have a hundred
// contacts that would be ridiculous ... the add contacts button needs to be and remain at the top no matter how many
// contacts you have"). The leader adds contacts one at a time through the real button and never scrolls to find it:
// after every save it is on screen at the top of the opened list, the new contact is on screen too, and it stays put
// when he scrolls to the bottom of 20+. Bandmates at 360 and 390, dark and light, see one button, beside a usable
// search box, clear of the A–Z. Positions are read from bounding boxes; the scroll to the bottom is a mouse wheel.
const CT7_ADDS = 'Ava Bell,Ben Cole,Cara Dunn,Dev Eads,Eli Ford,Fay Gill,Gus Hale,Hal Ives,Ivy Jones,Jon Kent,Kai Lowe,Lia Moss,Max Nash,Nia Owens,Oli Park,Pam Quinn,Quin Ross,Ray Stone,Sam Tate,Tess Upton,Uma Vance,Val West'
  .split(',').map((n, i) => ({ name: F6(n), ph: '555-02' + String(10 + i) }));
async function addOnScreen(page, label) {
  const add = await page.locator('#contacts-add-btn button').boundingBox(), b = await bandBody(page).boundingBox(), pill = await page.locator('#contacts-pill').boundingBox();
  assert.ok(add && add.height > 0, label + ': + Add contact is shown');
  assert.ok(add.y >= pill.y + pill.height - 1 && add.y + add.height <= b.y + b.height + 0.5, label + ': + Add contact is on screen without scrolling ' + JSON.stringify({ add, pill, body: b }));
  assert.equal(await page.locator('#contacts-add-btn').count(), 1, label + ': one + Add contact, none at the bottom');
  const first = await page.locator('#contacts-list > *').first().locator('#contacts-add-btn').count();
  assert.equal(first, 1, label + ': + Add contact is in the strip at the top of the list');
  return add;
}
async function reopenContacts(page) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await openContacts(page);
  await page.waitForTimeout(500); await settled(page);   // the opening scroll settles (it runs twice)
}
test('CT7 + Add contact stays at the top of the opened list however many contacts there are (0, 3, 10, 20+; 390 and 360, dark and light)', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const SMALL = { viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const light = (s) => s.ctx.addInitScript(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });
  const rich = await J.phone('CT7-rich', [], null, CTX);
  const dana = await J.phone('CT7-dana', [], null, SMALL); await light(dana);
  const eli = await J.phone('CT7-eli', [], null, SMALL);
  const fay = await J.phone('CT7-fay', [], null, CTX); await light(fay);
  await J.startBand(rich, 'Rich', 'rich.ct7@example.test', BAND);
  for (const [s, n] of [[dana, 'Dana'], [eli, 'Eli'], [fay, 'Fay']]) await J.join(s, await J.inviteLink(rich.page), n, n.toLowerCase() + '.ct7@example.test', BAND);
  const page = rich.page;

  // 0 contacts: the button is the first thing in the opened list, the "No contacts yet" note under it.
  await openContacts(page);
  await page.waitForTimeout(500); await settled(page);   // the opening scroll settles (it runs twice)
  const add0 = await addOnScreen(page, '0 contacts');
  const empty = await page.locator('#contacts-list [data-contacts-state="empty"]').boundingBox();
  assert.ok(empty.y >= add0.y + add0.height, '0 contacts: the note sits under the button');
  assert.equal(await page.innerText('#contacts-add-btn button'), '+ Add contact');
  await shot(page, 'after-ct7-rich-0');

  // Add them one at a time with the button where it is: never scrolled to.
  for (const [i, c] of CT7_ADDS.entries()) {
    const n = i + 1;
    await addOnScreen(page, 'before adding #' + n);
    await page.locator('#contacts-add-btn button').tap();
    await page.waitForSelector('#contact-modal.on #ct-name');
    await page.fill('#ct-name', c.name);
    await page.fill('#ct-ph', c.ph);
    await page.click('#contact-save-btn');
    await row(page, c.name).waitFor();
    await page.waitForTimeout(250);
    await addOnScreen(page, n + ' contacts, just saved');
    const v = await visibleBand(page), r = await row(page, c.name).locator('[data-cid2]').boundingBox();
    assert.ok(inside(r, v), n + ' contacts: the new contact is on screen below the strip ' + JSON.stringify({ r, v }));
    assert.equal(await page.innerText('#contacts-add-btn button'), n >= 8 ? '+ Add' : '+ Add contact', n + ' contacts: the button\'s words');
    if (n === 3 || n === 10 || n === 20) { await reopenContacts(page); await addOnScreen(page, n + ' contacts, opened afresh'); await shot(page, 'after-ct7-rich-' + n); }
  }

  // 22: scroll to the very bottom; the button is still at the top of the screen, and it opens the form.
  const body = bandBody(page), bb = await body.boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  for (let k = 0; k < 30; k++) await page.mouse.wheel(0, 200);
  await settled(page);
  assert.ok(await body.evaluate((el) => el.scrollTop >= el.scrollHeight - el.clientHeight - 2), 'scrolled to the bottom of 22');
  await addOnScreen(page, '22 contacts, scrolled to the bottom');
  await shot(page, 'after-ct7-rich-22-bottom');
  await page.locator('#contacts-add-btn button').tap();
  await page.waitForSelector('#contact-modal.on #ct-name');
  assert.equal(await page.innerText('#contact-modal-title'), 'Add contact');
  await page.locator('#contact-modal.on .inv-close').click();
  await page.waitForFunction(() => !document.querySelector('#contact-modal.on'));

  // Edit and delete keep it at the top too.
  const tess = row(page, F6('Tess Upton'));
  await tess.locator('.ct-id').tap();
  await tess.locator('.oot-pop-kebab').tap();
  await page.click('.cal-ev-menu .oot-contact-edit');
  await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-ph', '555-0299');
  await page.click('#contact-save-btn');
  await page.waitForFunction(() => /555-0299/.test(document.getElementById('contacts-list').innerText), null, { timeout: 15000 });
  await addOnScreen(page, 'after an edit');
  await tess.locator('.oot-pop-kebab').tap();
  await page.click('.cal-ev-menu .oot-contact-delete');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.click('#app-confirm-ok');
  await tess.waitFor({ state: 'detached', timeout: 15000 });
  await addOnScreen(page, 'after a delete');

  // Bandmates: 360 and 390, dark and light. One button beside a search box with room to type, clear of the A–Z.
  for (const [s, label] of [[dana, 'dana-360-light'], [eli, 'eli-360-dark'], [fay, 'fay-390-light'], [rich, 'rich-390-dark']]) {
    const p = s.page;
    await reopenContacts(p);
    await p.waitForFunction((n) => document.querySelectorAll('#contacts-list [data-contact-id]').length === n, CT7_ADDS.length - 1, { timeout: 15000 });
    const add = await addOnScreen(p, label);
    const search = await p.locator('#contacts-list .ct-search').boundingBox(), input = await p.locator('#ct-search-input').boundingBox(), az = await p.locator('#ct-az').boundingBox();
    assert.ok(search.x + search.width <= add.x, label + ': the search box ends before + Add');
    assert.ok(Math.abs((search.y + search.height / 2) - (add.y + add.height / 2)) <= 2, label + ': + Add sits level with the search box');
    assert.ok(input.width >= 150, label + ': room to type a name (' + input.width + ' px)');
    assert.ok(az.y >= add.y + add.height, label + ': the A–Z starts below the button');
    assert.ok(add.x + add.width <= p.viewportSize().width - 8, label + ': + Add is whole on screen');
    await p.locator('#ct-search-input').fill('quin');
    assert.deepEqual(await shownNames(p), [F6('Pam Quinn'), F6('Quin Ross')], label + ': the search still finds');
    await addOnScreen(p, label + ', searching');
    await p.locator('#ct-search-input').press('Escape');
    await p.locator('#ct-search-input').blur();
    const b2 = await bandBody(p).boundingBox();
    await p.mouse.move(b2.x + b2.width / 2, b2.y + b2.height / 2);
    for (let k = 0; k < 6; k++) await p.mouse.wheel(0, 120);
    await settled(p);
    await addOnScreen(p, label + ', scrolled');
    const az2 = await p.locator('#ct-az').boundingBox(), add2 = await p.locator('#contacts-add-btn button').boundingBox();
    assert.ok(az2.y >= add2.y + add2.height - 0.5, label + ': scrolled, the A–Z stays below the button');
    await shot(p, 'after-ct7-' + label + '-scrolled');
  }
  for (const s of [rich, dana, eli, fay]) await s.ctx.close();
});

// CONTACT-EDIT-JUMP (Dec 30, found while filming the Contacts lesson): saving an edit to a contact far down the list sent
// Mates to the top, because the list was emptied and measured before it was drawn again. On this phone the edited card
// stays where it was (even renamed); closing a card stays put; and a bandmate reading further down keeps their place
// when someone else edits, adds or deletes a contact above. All through the app's own buttons.
test('CT8 the list keeps your place: after your own edit, a rename, closing a card, and a bandmate\'s edit, add and delete', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('CT8-rich', [], null, CTX), dana = await J.phone('CT8-dana', [], null, CTX);
  await J.startBand(rich, 'Rich', 'rich.ct8@example.test', BAND);
  await J.join(dana, await J.inviteLink(rich.page), 'Dana', 'dana.ct8@example.test', BAND);
  const page = rich.page, two = dana.page, all = CT7_ADDS.slice(0, 18);
  await openContacts(page);
  await page.waitForTimeout(500); await settled(page);
  for (const c of all) { await addContact(page, c); await page.waitForTimeout(150); }
  await openContacts(two);
  await two.waitForFunction((n) => document.querySelectorAll('#contacts-list [data-contact-id]').length === n, all.length, { timeout: 15000 });
  await two.waitForTimeout(500); await settled(two);

  const oli = F6('Oli Park'), nia = F6('Nia Owens');
  const y = async (p, name) => { await settled(p); return (await row(p, name).locator('[data-cid2]').boundingBox()).y; };
  const stays = async (p, name, was, label) => {
    const now = await y(p, name), v = await visibleBand(p);
    assert.ok(Math.abs(now - was) <= 2, label + ': the card stays where it was (was ' + was.toFixed(1) + ', now ' + now.toFixed(1) + ')');
    assert.ok(now >= v.top - 2 && now < v.bottom, label + ': and on screen');
  };
  const edit = async (p, name, field, value) => {
    await row(p, name).locator('.oot-pop-kebab').tap();
    await p.click('.cal-ev-menu .oot-contact-edit');
    await p.waitForSelector('#contact-modal.on #ct-name');
    await p.fill(field, value);
    await p.click('#contact-save-btn');
    await p.waitForFunction(() => !document.querySelector('#contact-modal.on'));
  };
  const has = (p, text) => p.waitForFunction((t) => document.getElementById('contacts-list').innerText.includes(t), text, { timeout: 15000 });

  // 1. My own edit, far down the list.
  await row(page, oli).locator('.ct-id').tap();
  await row(page, oli).locator('.oot-pop-kebab').waitFor();
  await page.waitForTimeout(600);
  let was = await y(page, oli);
  assert.ok(await scrollTopOf(page) > 200, 'the card is far down the page');
  await edit(page, oli, '#ct-note', 'Side door on Pier Road');
  await has(page, 'Side door on Pier Road'); await page.waitForTimeout(400);
  await stays(page, oli, was, 'own edit');
  await shot(page, 'after-ct8-own-edit');

  // 2. A bandmate reading further down: the edit above, a new contact above and a delete above all leave their place alone.
  await row(two, F6('Ray Stone')).scrollIntoViewIfNeeded(); await settled(two);
  const ray = await y(two, F6('Ray Stone'));
  await edit(page, oli, '#ct-note', 'Load in at five');
  await two.waitForTimeout(1500);
  await stays(two, F6('Ray Stone'), ray, 'a bandmate\'s phone, after the edit');

  // 3. Renamed so it sorts elsewhere: the card you just saved is still in front of you.
  was = await y(page, oli);
  await edit(page, oli, '#ct-name', F6('Bo Park'));
  await row(page, F6('Bo Park')).waitFor(); await page.waitForTimeout(400);
  const bo = await row(page, F6('Bo Park')).locator('[data-cid2]').boundingBox();
  assert.ok(inside(bo, await visibleBand(page)), 'renamed: the card is still on screen');
  await two.waitForTimeout(800);
  await stays(two, F6('Ray Stone'), ray, 'a bandmate\'s phone, after the rename');

  // 4. Opening then closing a card far down: closing leaves it under the thumb.
  await row(page, nia).locator('.ct-id').tap(); await page.waitForTimeout(700);
  was = await y(page, nia);
  await row(page, nia).locator('.ct-id').tap(); await page.waitForTimeout(400);
  await stays(page, nia, was, 'closing a card');

  // 5. A new contact, then a delete, above a bandmate's place.
  await addContact(page, { name: F6('Abe Ash'), ph: '555-0277' });
  await row(two, F6('Abe Ash')).waitFor({ state: 'attached' }); await two.waitForTimeout(400);
  await stays(two, F6('Ray Stone'), ray, 'a bandmate\'s phone, after an add above');
  await row(page, F6('Abe Ash')).locator('.ct-id').tap();
  await row(page, F6('Abe Ash')).locator('.oot-pop-kebab').tap();
  await page.click('.cal-ev-menu .oot-contact-delete');
  await page.waitForSelector('#app-confirm', { state: 'visible' }); await page.click('#app-confirm-ok');
  await row(two, F6('Abe Ash')).waitFor({ state: 'detached', timeout: 15000 }); await two.waitForTimeout(400);
  await stays(two, F6('Ray Stone'), ray, 'a bandmate\'s phone, after a delete above');
  await shot(two, 'after-ct8-bandmate');
  for (const s of [rich, dana]) await s.ctx.close();
});
