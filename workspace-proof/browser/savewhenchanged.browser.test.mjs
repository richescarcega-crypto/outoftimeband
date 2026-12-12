// Browser story SAVE-WHEN-CHANGED (the bandleader, Dec 12): he opened a song and saw a bright gold Save before he had
// edited anything; it read as if something needed saving. Agreed: Save stays where it is, dimmed and disabled, until the
// form differs from what was loaded; it turns gold the moment something changes and dims again when the change is
// undone; closing with changes asks "Discard changes?" (Discard changes / Keep editing); closing with no changes just
// closes; after a save, reopening shows the saved values with Save dimmed.
//
// The whole task, from nothing, at Galaxy size (412 × 915): Pat signs up and starts a band through the app (no seeded
// users, roles or records), adds a song, a gig, a rehearsal and a contact the way a person does, then walks every
// editor of something that already exists — Song details, Edit gig, Edit rehearsal, Edit contact, Edit name &
// instrument and My phone & email (Mates), How to pay me (Pay ⋮), Band links and My notifications (Home ⋮) — and
// for each: opened → Save dimmed and disabled; a change → enabled and gold; changed back → dimmed; changed again and
// closed → Discard changes?; Keep editing keeps the change; Save → saved. Then she reloads the app and reopens each one: the saved value is there, Save is dimmed,
// and × closes it without asking. Song details also asks on the phone's Back and on a tap outside the sheet.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for staging; emulator accounts; a fictional band;
//   - the Save button's colour and opacity are read in the page with page.evaluate (getComputedStyle);
//   - the phone's Back is the browser's Back (history), as Android's Back reaches the page;
//   - light mode (screenshots only) is chosen through the app's saved preference (localStorage darkMode=0) before a
//     reload, instead of tapping Display mode → Light;
//   - the screenshots hide a passing toast (page.evaluate reads its style) — never during the checks;
//   - nothing is seeded and no app function is called through page.evaluate.
// Env: OOT_SWC_SHOTS=<dir> saves Song details before and after a change, and the Discard prompt, dark and light.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, homeMenuItem, editFromCard } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Lantern Alley Five';
const SHOTS = process.env.OOT_SWC_SHOTS || '';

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

const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };

/** The Save button as a person sees it (SHORTCUT: computed style read with page.evaluate). */
async function saveLook(page, sel) {
  return page.locator(sel).first().evaluate((b) => {
    const c = getComputedStyle(b);
    return { disabled: b.disabled, aria: b.getAttribute('aria-disabled'), bg: c.backgroundColor, opacity: parseFloat(c.opacity), text: b.innerText.trim() };
  });
}
const GOLD = 'rgb(245, 197, 24)';
async function expectDimmed(page, sel, why) {
  await page.waitForFunction((s) => { const b = document.querySelector(s); return b && b.disabled; }, sel, { timeout: 3000 }).catch(() => {});
  const l = await saveLook(page, sel);
  assert.equal(l.disabled, true, why + ': Save is disabled ' + JSON.stringify(l));
  assert.equal(l.aria, 'true', why + ': aria-disabled');
  assert.notEqual(l.bg, GOLD, why + ': Save is not gold ' + JSON.stringify(l));
  assert.ok(l.opacity <= 0.5 && l.opacity >= 0.4, why + ': Save is dimmed ' + JSON.stringify(l));
}
async function expectGold(page, sel, why) {
  await page.waitForFunction((s) => { const b = document.querySelector(s); return b && !b.disabled; }, sel, { timeout: 3000 }).catch(() => {});
  const l = await saveLook(page, sel);
  assert.equal(l.disabled, false, why + ': Save is enabled ' + JSON.stringify(l));
  assert.equal(l.aria, null, why + ': no aria-disabled');
  assert.equal(l.bg, GOLD, why + ': Save is gold ' + JSON.stringify(l));
  assert.equal(l.opacity, 1, why + ': Save is not dimmed');
}
async function discardPromptShows(page, why) {
  await page.waitForSelector('#app-confirm', { state: 'visible', timeout: 3000 });
  const t = await page.innerText('#app-confirm');
  assert.match(t, /Discard changes\?/, why + ': the prompt asks Discard changes?');
  assert.match(t, /discard changes/i, why + ': a Discard changes button');
  assert.match(t, /keep editing/i, why + ': a Keep editing button');
}
async function noPrompt(page) {
  await page.waitForTimeout(400);
  return !(await page.locator('#app-confirm').isVisible().catch(() => false));
}

/**
 * One editor's whole cycle. ed: { name, open(), save, field, value, close(), isOpen(), afterSave() }.
 * Leaves the value saved.
 */
async function cycle(page, ed) {
  await ed.open();
  await expectDimmed(page, ed.save, ed.name + ' as opened');
  const orig = await page.inputValue(ed.field);
  await page.fill(ed.field, ed.value);
  await expectGold(page, ed.save, ed.name + ' after a change');
  await page.fill(ed.field, orig);
  await expectDimmed(page, ed.save, ed.name + ' changed back');
  await page.fill(ed.field, ed.value);
  await expectGold(page, ed.save, ed.name + ' changed again');
  await ed.close();
  await discardPromptShows(page, ed.name);
  await page.click('#app-confirm-cancel');   // Keep editing
  await page.waitForSelector('#app-confirm', { state: 'hidden' });
  assert.ok(await ed.isOpen(), ed.name + ': Keep editing leaves the editor open');
  assert.equal(await page.inputValue(ed.field), ed.value, ed.name + ': the change is kept');
  await expectGold(page, ed.save, ed.name + ' after Keep editing');
  await page.click(ed.save);
  await ed.afterSave();
}
/** After the reload: the saved value is there, Save is dimmed, and × closes without asking. */
async function reopened(page, ed) {
  await ed.open();
  assert.equal(await page.inputValue(ed.field), ed.value, ed.name + ': the saved value after a reload');
  await expectDimmed(page, ed.save, ed.name + ' reopened after saving');
  await ed.close();
  assert.ok(await noPrompt(page), ed.name + ': closing with no changes does not ask');
  assert.equal(await ed.isOpen(), false, ed.name + ': closed silently');
}

test('SWC1: every editor of something that exists keeps Save dimmed until a change, gold on a change, dimmed when undone; closing with changes asks Discard changes?; the saved value comes back after a reload', { timeout: 900000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('SWC1-pat', [], null, GALAXY);
  const page = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.swc@example.test', BAND);

  // ── What she makes first, as a person would ──
  // A song: Songs ⋮ → Add new song.
  await J.openTab(page, 'songs', '#songs-menu-btn');
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit');
  await page.fill('#si-title-edit', 'Paper Lantern'); await page.fill('#si-artist-edit', 'The Fictionals');
  await page.click('#si-save-btn');
  await waitForToast(page, (t) => /^Paper Lantern added/.test(t.text));
  // A gig and a rehearsal: Calendar → a day → Show / Practice.
  const g = plus(6), r = plus(8);
  await J.addGig(page, { months: monthsFrom(g), day: g.getDate(), name: 'Lantern Night', venue: 'The Test Hall' });
  await J.addRehearsal(page, { months: monthsFrom(r), day: r.getDate(), title: 'Run-through', loc: 'Garage' });
  // A contact: Mates → Contacts → + Add contact.
  const openContacts = async () => {
    await J.openTab(page, 'band', '#band-roster-menu-btn');
    if (!(await page.locator('#contacts-add-btn button').isVisible())) await page.click('#contacts-pill');
    await page.waitForSelector('#contacts-add-btn button', { state: 'visible' });
  };
  await openContacts();
  await page.locator('#contacts-add-btn button').click();
  await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', 'Lee Lights');
  await page.click('#contact-save-btn');
  await page.locator('#contacts-list [data-contact-id]', { hasText: 'Lee Lights' }).first().waitFor();

  // ── The editors ──
  const songX = '#song-info-modal button[aria-label="Close song details"]';
  const song = {
    name: 'Song details', save: '#si-save-btn', field: '#si-key', value: 'Am',
    open: async () => {
      await J.openTab(page, 'songs', '#song-search');
      await page.fill('#song-search', 'Paper Lantern'); await page.waitForTimeout(400);
      await page.locator('#library-list .song-lib-card', { hasText: 'Paper Lantern' }).first().locator('.song-card-title').click();
      await page.waitForSelector('#song-info-modal.on .sd-add-setlist');
    },
    close: () => page.click(songX),
    isOpen: async () => (await page.locator('#song-info-modal.on').count()) > 0,
    afterSave: () => page.waitForSelector('#song-info-modal.on', { state: 'detached', timeout: 5000 }).catch(() => page.waitForFunction(() => !document.querySelector('#song-info-modal.on'))),
  };
  const calCard = async (d, title) => {
    await J.openTab(page, 'cal', '#sc-cal .dc');
    await J.toMonth(page, monthsFrom(d));
    await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first().click();
    await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
    return page.locator('#cal-drawer .cal-event-detail-card', { hasText: title }).first();
  };
  const evX = '#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]';
  const editorOpen = async () => (await page.locator('#gig-detail-modal.on #gd-body .oot-save-changes').count()) > 0;
  const gig = {
    name: 'Edit gig', save: '#r366-gig-save', field: '#gd-venue', value: 'The Lantern Room',
    open: async () => { await editFromCard(page, await calCard(g, 'Lantern Night')); await page.waitForSelector('#gig-detail-modal.on #r366-gig-save'); await page.waitForTimeout(500); },
    close: () => page.locator(evX).first().click(),
    isOpen: editorOpen,
    afterSave: async () => {
      // A leader's changed venue: "Save changes to Lantern Night?" lists the change first (no bandmates yet: Save).
      await page.waitForSelector('#oot-edit-review .er-save', { timeout: 5000 });
      assert.match(await page.innerText('#oot-edit-review'), /The Lantern Room/);
      await page.click('#oot-edit-review .er-save');
      await page.waitForFunction(() => !document.querySelector('#gig-detail-modal.on #r366-gig-save'), null, { timeout: 10000 });
    },
  };
  const reh = {
    name: 'Edit rehearsal', save: '.oot-rh-save', field: '#rh-loc', value: 'Studio B',
    open: async () => { await editFromCard(page, await calCard(r, 'Run-through')); await page.waitForSelector('#gig-detail-modal.on .oot-rh-save'); await page.waitForTimeout(500); },
    close: () => page.locator(evX).first().click(),
    isOpen: editorOpen,
    afterSave: () => page.waitForFunction(() => !document.querySelector('#gig-detail-modal.on .oot-rh-save'), null, { timeout: 10000 }),
  };
  const contact = {
    name: 'Edit contact', save: '#contact-save-btn', field: '#ct-note', value: 'Brings the haze machine',
    open: async () => {
      await openContacts();
      const row = page.locator('#contacts-list [data-contact-id]', { hasText: 'Lee Lights' }).first();
      if (!(await row.locator('.oot-pop-kebab').isVisible().catch(() => false))) await row.locator('[data-cid2]').click();   // open the card
      await row.locator('.oot-pop-kebab').click();
      await page.click('.cal-ev-menu .oot-contact-edit');
      await page.waitForSelector('#contact-modal.on #ct-name');
    },
    close: () => page.click('#contact-modal .inv-close'),
    isOpen: async () => (await page.locator('#contact-modal.on').count()) > 0,
    afterSave: () => page.waitForFunction(() => !document.querySelector('#contact-modal.on'), null, { timeout: 5000 }),
  };
  const mate = {
    name: 'Edit name & instrument', save: '#oot-mbr-edit .me-save', field: '#oot-mbr-edit .me-inst', value: 'Keys',
    open: async () => {
      await J.openTab(page, 'band', '#band-roster-menu-btn');
      await page.locator('#ml [data-mid]', { hasText: 'Pat' }).first().locator('.oot-pop-kebab').click();
      await page.click('.cal-ev-menu .mbr-edit');
      await page.waitForSelector('#oot-mbr-edit .me-save');
    },
    close: () => page.click('#oot-mbr-edit .me-close'),
    isOpen: async () => (await page.locator('#oot-mbr-edit').count()) > 0 && await page.locator('#oot-mbr-edit').isVisible(),
    afterSave: () => waitForToast(page, (t) => /^Saved — Pat Rivera · Keys/.test(t.text)),
  };
  const myContact = {
    name: 'My phone & email', save: '#oot-mbr-contact .mc-save', field: '#oot-mbr-contact .mc-addr', value: '12 Lantern Alley',
    open: async () => {
      await J.openTab(page, 'band', '#band-roster-menu-btn');
      await page.locator('#ml [data-mid]', { hasText: 'Pat' }).first().locator('.oot-pop-kebab').click();
      await page.click('.cal-ev-menu .mbr-contact');
      await page.waitForSelector('#oot-mbr-contact .mc-save');
    },
    close: () => page.click('#oot-mbr-contact .mc-close'),
    isOpen: async () => (await page.locator('#oot-mbr-contact').count()) > 0,
    afterSave: () => waitForToast(page, (t) => t.text === 'Phone & email saved'),
  };
  const prefs = {
    name: 'My notifications', save: '#oot-prefs .np-save', field: '#oot-prefs .np-from', value: '23:00',
    open: async () => {
      await J.openTab(page, 'home', '#home-menu-btn');
      await page.click('#home-menu-btn');
      await (await homeMenuItem(page, 'My notifications')).click();
      await page.waitForSelector('#oot-prefs .np-save');
    },
    close: () => page.click('#oot-prefs .np-close'),
    isOpen: async () => (await page.locator('#oot-prefs').count()) > 0,
    afterSave: () => waitForToast(page, (t) => t.text === 'Notification settings saved for ' + BAND),
  };
  const handles = {
    name: 'How to pay me', save: '#oot-pay-handles .hp-save', field: '#oot-pay-handles .hp-venmo', value: 'pat-fictional',
    open: async () => {
      await J.openTab(page, 'pay', '#pay-menu-btn');
      await page.click('#pay-menu-btn');
      await page.locator('#pay-action-sheet .songs-sheet-btn', { hasText: 'How to pay me' }).first().click();
      await page.waitForSelector('#oot-pay-handles .hp-venmo');
    },
    close: () => page.click('#oot-pay-handles .ps-close'),
    isOpen: async () => (await page.locator('#oot-pay-handles').count()) > 0,
    afterSave: () => waitForToast(page, (t) => /Saved: how to pay you/.test(t.text)),
  };
  const links = {
    name: 'Band links', save: '#oot-links .links-save', field: '#oot-links .links-ig', value: 'https://www.instagram.com/lanternalleyfive/',
    open: async () => {
      await J.openTab(page, 'home', '#home-menu-btn');
      await page.click('#home-menu-btn');
      await (await homeMenuItem(page, /social links|Band links/)).click();
      await page.waitForSelector('#oot-links .links-save');
    },
    close: () => page.click('#oot-links .links-close'),
    isOpen: async () => (await page.locator('#oot-links').count()) > 0,
    afterSave: () => waitForToast(page, (t) => t.text === 'Band links saved'),
  };

  // Song details also asks on the phone's Back and on a tap outside the sheet.
  await song.open();
  await expectDimmed(page, song.save, 'Song details as opened');
  if (SHOTS) await swcShot(page, 'song-dark-1-opened');
  await page.fill('#si-bpm', '96');
  await expectGold(page, song.save, 'Song details after typing a BPM');
  await page.goBack();
  await discardPromptShows(page, 'Back on Song details');
  if (SHOTS) await swcShot(page, 'song-dark-3-discard');
  await page.click('#app-confirm-cancel');
  await page.waitForSelector('#app-confirm', { state: 'hidden' });
  assert.ok(await song.isOpen(), 'Keep editing (after Back) leaves Song details open');
  await page.mouse.click(6, 6);   // the dimmed page above the sheet
  await discardPromptShows(page, 'a tap outside Song details');
  await page.click('#app-confirm-ok');   // Discard changes
  await page.waitForFunction(() => !document.querySelector('#song-info-modal.on'));
  // The Keyboards switch and the notes count too; their undo dims Save again.
  await song.open();
  await page.click('#si-keys-toggle'); await expectGold(page, song.save, 'Keyboards switched on');
  await page.click('#si-keys-toggle'); await expectDimmed(page, song.save, 'Keyboards switched back');
  await page.click('#si-notes-tab-mine'); await expectDimmed(page, song.save, 'only looking at My notes');
  await page.fill('#si-notes', 'Count in slow'); await expectGold(page, song.save, 'a private note typed');
  if (SHOTS) await swcShot(page, 'song-dark-2-changed');
  await page.fill('#si-notes', ''); await expectDimmed(page, song.save, 'the private note cleared');
  await page.click(songX);
  assert.ok(await noPrompt(page), 'Song details with nothing changed closes without asking');
  assert.equal(await song.isOpen(), false);

  const eds = [song, gig, reh, contact, mate, myContact, handles, links, prefs];
  for (const ed of eds) await cycle(page, ed);
  await page.waitForTimeout(1500);   // the writes reach the emulator

  // ── Reloaded: every saved value is there, Save dimmed, × closes without asking ──
  await page.reload(); await J.homeShows(page, BAND);
  for (const ed of eds) await reopened(page, ed);

  // ── Screenshots for the bandleader: Song details, light mode ──
  if (SHOTS) {
    await page.evaluate(() => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} });   // SHORTCUT: the saved preference
    await page.reload(); await J.homeShows(page, BAND);
    await song.open(); await swcShot(page, 'song-light-1-opened');
    await page.fill('#si-bpm', '104'); await expectGold(page, song.save, 'light: a change'); await swcShot(page, 'song-light-2-changed');
    await page.click(songX); await discardPromptShows(page, 'light'); await swcShot(page, 'song-light-3-discard');
    await page.click('#app-confirm-ok');
  }
});

async function swcShot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.waitForFunction(() => { const t = document.getElementById('app-toast'); return !t || t.style.display === 'none' || t.style.opacity === '0'; }, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
