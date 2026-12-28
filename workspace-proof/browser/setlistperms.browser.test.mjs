// SETLIST-MEMBER-EDIT (Dec 14): "Who can change setlists", a band setting. Rich: "Limit creation of setlist, deletion,
// reorder and all that stuff to the admin… in other bands maybe they do want that so can we have some kind of toggle
// that toggles between admin and all."
//
// Two phones, from nothing: Pat starts a band, adds two songs and makes a setlist; Sam joins by invitation. A new band
// keeps setlists to owners and admins: Sam opens, shares and uses Printable setlist, and nothing else is offered. Pat sets
// Setlists ⋮ → Who can change setlists → Everyone in the band: Sam's phone follows at once (no reload) and Sam changes
// the setlist and makes one of their own. Pat sets it back from Mates ⋮ while Sam is reordering: Sam's editor closes
// with one polite line, and the edit controls are gone again.
// (The rules side, every role and both settings, is R27 in test/band-workspace.rules.test.mjs.)
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1`, the emulator test build, and the harness's first-run flags (welcome and tutorials card seen);
//   - the invitation link is handed from Pat's phone to Sam's by the test (a person texts it);
//   - light mode for the screenshots is switched with the app's own toggleDarkMode through page.evaluate, which also
//     hides the toast for them. Nothing else is seeded, injected or called through page.evaluate: every setlist,
//     song, invitation and setting is made through the screens.
//
// OOT_SETLIST_PERMS_SHOTS=<dir> saves dark and light screenshots of the setting and of a musician's setlist menus.
// Run with: node scripts/run-browser.mjs browser/setlistperms.browser.test.mjs

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Crew';
const SHOTS = process.env.OOT_SETLIST_PERMS_SHOTS || '';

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

async function addSong(page, title, key) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-key', key);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
/** Setlists ⋮ → Add setlist → name → Create (→ Add songs → pick → Add). */
async function makeSetlist(page, name, songs) {
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  await page.click('#setlists-menu-btn');
  await page.locator('#setlists-action-sheet .songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await page.fill('#r636-setlist-name', name);
  await page.click('#r636-create-save');
  await waitForToast(page, (t) => t.text === 'Setlist created');
  if (songs && songs.length) {
    await page.click('#r639-empty-add-songs');
    await page.waitForSelector('#song-picker', { state: 'visible' });
    for (const t of songs) await page.locator('#picker-list > div', { hasText: t }).first().click();
    await page.click('#song-picker button[onclick="addPickedSongs()"]');
    await page.waitForFunction((n) => document.querySelectorAll('#ssl .sr').length === n, songs.length, { timeout: 15000 });
  }
  await page.click('.setlist-edit-x-r886');
  await page.waitForSelector('#sll .slc', { state: 'attached' });
}
/** Setlists: the card opened (expanded), as a person taps it. */
async function expand(page, name) {
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  // Another setlist open: ‹ Setlists first (an open setlist fills the screen).
  const other = page.locator('#sll .slc.expanded-setlist-header').filter({ hasNotText: name });
  if (await other.count()) { await other.first().locator('.setlist-back-pill-r888').click(); await page.waitForSelector('#sll .slc.expanded-setlist-header', { state: 'detached' }); }
  const card = page.locator('#sll .slc', { hasText: name }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await page.locator('#sll .slc.expanded-setlist-header', { hasText: name }).waitFor({ state: 'visible' });
}
const labels = (page, sheet) => page.locator(sheet + ' .songs-sheet-btn-label').allInnerTexts().then((a) => a.map((x) => x.trim()));
/** A setlist's ⋮ (Setlist actions): its items, and the note at its foot, then closed with ×. */
async function actions(page, name, keepOpen) {
  await expand(page, name);
  await page.locator('.setlist-expanded-kebab').first().click();
  await page.waitForSelector('#setlist-expanded-action-sheet', { state: 'visible' });
  const out = { items: await labels(page, '#setlist-expanded-action-sheet'), note: (await page.locator('#setlist-expanded-action-sheet .slp-sheet-note').allInnerTexts()).join('') };
  if (!keepOpen) await page.click('#setlist-expanded-action-sheet .songs-sheet-x');
  return out;
}
/** Setlists ⋮ (Setlist options): its items and note, then closed. */
async function setlistsMenu(page, keepOpen) {
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  await page.click('#setlists-menu-btn');
  await page.waitForSelector('#setlists-action-sheet', { state: 'visible' });
  const out = { items: await labels(page, '#setlists-action-sheet'), note: (await page.locator('#setlists-action-sheet .slp-sheet-note').allInnerTexts()).join(''), sub: (await page.locator('#setlists-action-sheet .songs-sheet-head .songs-sheet-sub').innerText()).trim() };
  if (!keepOpen) await page.click('#setlists-action-sheet .songs-sheet-x');
  return out;
}
/** The setting's sheet: the two choices and which one is chosen. */
async function settingSheet(page) {
  await page.waitForSelector('#oot-sl-perms .slp-opt', { state: 'visible' });
  return {
    title: (await page.locator('#oot-sl-perms #slp-title').innerText()).trim(),
    options: await page.locator('#oot-sl-perms .slp-opt b').allInnerTexts(),
    subs: await page.locator('#oot-sl-perms .slp-opt .slp-txt span').allInnerTexts(),
    chosen: await page.locator('#oot-sl-perms .slp-opt[aria-checked="true"] b').allInnerTexts(),
    help: (await page.locator('#oot-sl-perms .slp-help').innerText()).trim()
  };
}
async function themeShots(page, name, prepare) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const mode of ['dark', 'light']) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }, mode);
    if (prepare) await prepare();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = ''; } });
}

const MUSICIAN_READ_ONLY = ['Share setlist', 'Stage settings', 'Printable setlist'];   // STAGE-MODE (Dec 22): everyone plays from Stage mode (its own button on the setlist); Stage settings (Dec 24) for this phone
const EDIT_ITEMS = ['Add song to setlist', 'Reorder songs', 'Rename setlist', 'Remove song from setlist', 'Link to gig', 'Add set break', 'Add encore'];

test('SLP1 Who can change setlists: a new band keeps setlists to owners and admins; the owner switches it to Everyone and back, and a musician\'s phone follows live', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('SLP-pat'), p = pat.page;
  const sam = await J.phone('SLP-sam'), sp = sam.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@harbor.example.test', BAND);
  await J.openTab(p, 'songs', '#library-list');
  for (const [t, k] of [['Valerie', 'G'], ['Midnight Ferry', 'E'], ['Harbor Static', 'C']]) await addSong(p, t, k);
  await makeSetlist(p, 'Pier Set', ['Valerie', 'Midnight Ferry', 'Harbor Static']);
  await J.join(sam, await J.inviteLink(p), 'Sam Lee', 'sam@harbor.example.test', BAND);

  // 1. A new band: owners and admins. Pat (owner) has every edit, the Publish and Delete, and the setting.
  const patMenu = await setlistsMenu(p);
  assert.deepEqual(patMenu.items.slice(0, 2), ['Add setlist', 'Share all setlists'], 'Add setlist stays first (the build-setlist Show me taps it)');
  assert.ok(patMenu.items.includes('Who can change setlists'), 'owners see the setting: ' + patMenu.items);
  const patActs = await actions(p, 'Pier Set');
  for (const it of [...EDIT_ITEMS, 'Publish for the gig', 'Delete setlist…']) assert.ok(patActs.items.includes(it), 'Pat: ' + it + ' in ' + patActs.items);
  assert.equal(patActs.note, '');

  // The closed card's gig line (open, a setlist with no gig has no gig line; request 494). Leaves the setlist open.
  const noGig = async () => {
    await sp.click('#sll .slc.expanded-setlist-header .setlist-back-pill-r888');
    const card = sp.locator('#sll .slc:not(.expanded-setlist-header)', { hasText: 'Pier Set' }), said = await card.locator('.sl-nogig').innerText();
    await card.click(); await sp.locator('#sll .slc.expanded-setlist-header', { hasText: 'Pier Set' }).waitFor();
    return said;
  };
  // Sam (musician): only open, share and Printable setlist; one line says why. No Add setlist, no setting.
  const samMenu = await setlistsMenu(sp);
  assert.deepEqual(samMenu.items.filter((x) => !/feedback/i.test(x)), ['Share all setlists', 'Lessons for this tab'], 'Sam\'s Setlists ⋮: ' + samMenu.items);
  assert.equal(samMenu.sub, 'Share the band\'s setlists');
  assert.equal(samMenu.note, 'Only owners and admins can change setlists in ' + BAND + '.');
  const samActs = await actions(sp, 'Pier Set');
  assert.deepEqual(samActs.items, MUSICIAN_READ_ONLY, 'Sam\'s Setlist actions');
  assert.equal(samActs.note, 'Only owners and admins can change setlists in ' + BAND + '.');
  assert.equal(await noGig(), 'No gig linked', 'no "open to link" for someone who can\'t link');
  // Printable setlist still opens for Sam.
  await sp.locator('.setlist-expanded-kebab').first().click();
  await sp.locator('#setlist-expanded-action-sheet .songs-sheet-btn', { hasText: 'Printable setlist' }).click();
  await sp.waitForSelector('#oot-stage', { state: 'visible' });
  await J.closeOverlays(sp);
  // Song details: ＋ Rehearsal, no ＋ Setlist.
  await J.openTab(sp, 'songs', '#library-list .song-lib-card');
  await sp.locator('#library-list .song-lib-card', { hasText: 'Valerie' }).first().locator('.song-card-title').click();
  await sp.waitForSelector('.sd-adds .sd-add-reh', { state: 'visible' });
  assert.equal(await sp.locator('.sd-adds .sd-add-setlist').isVisible(), false, 'no ＋ Setlist on Song details');
  await sp.click('#song-info-modal .moh button[aria-label="Close song details"]');
  await sp.waitForSelector('#song-info-modal.on', { state: 'detached', timeout: 5000 }).catch(() => {});

  if (SHOTS) {
    await expand(sp, 'Pier Set');
    await sp.locator('.setlist-expanded-kebab').first().click();
    await sp.waitForSelector('#setlist-expanded-action-sheet', { state: 'visible' });
    await themeShots(sp, 'musician-setlist-actions-owners-and-admins');
    await sp.click('#setlist-expanded-action-sheet .songs-sheet-x');
    await sp.click('#sll .slc.expanded-setlist-header .setlist-back-pill-r888').catch(() => {});
    await expand(sp, 'Pier Set');
    await themeShots(sp, 'musician-setlist-view-owners-and-admins');
  }

  // 2. Pat: Setlists ⋮ → Who can change setlists → Everyone in the band.
  await setlistsMenu(p, true);
  assert.equal((await p.locator('#setlists-action-sheet [data-action="setlist-perms"] .songs-sheet-btn-sub').innerText()).trim(), 'Now: Owners and admins');
  await p.locator('#setlists-action-sheet [data-action="setlist-perms"]').click();
  const sheet = await settingSheet(p);
  assert.deepEqual(sheet, {
    title: 'Who can change setlists',
    options: ['Owners and admins', 'Everyone in the band'],
    subs: ['Musicians and guests can\'t change setlists', 'Musicians make and change setlists too (not guests)'],
    chosen: ['Owners and admins'],
    help: 'Everyone can always open setlists, share them and use Stage mode and the printable setlist.'
  });
  assert.equal(await p.locator('#oot-sl-perms [role="radiogroup"] [role="radio"]').count(), 2);
  await themeShots(p, 'setting-owners-and-admins');
  await p.locator('#oot-sl-perms .slp-opt[data-v="everyone"]').click();
  await waitForToast(p, (t) => t.text === 'Saved — everyone in the band can change setlists.');
  assert.deepEqual((await settingSheet(p)).chosen, ['Everyone in the band']);
  await themeShots(p, 'setting-everyone');
  await p.click('#oot-sl-perms .slp-close');

  // Sam's phone follows without a reload: a note, then the edit controls (no Delete: Pat made it; no Publish).
  await waitForToast(sp, (t) => t.text === 'You can now make and change setlists in ' + BAND + '.', 20000);
  const samActs2 = await actions(sp, 'Pier Set');
  assert.deepEqual(samActs2.items.slice().sort(), [...EDIT_ITEMS, ...MUSICIAN_READ_ONLY].sort(), 'Sam\'s Setlist actions with Everyone: ' + samActs2.items);
  assert.equal(samActs2.note, '');
  assert.equal(await noGig(), 'No gig linked · open to link');
  const samMenu2 = await setlistsMenu(sp);
  assert.ok(samMenu2.items.includes('Add setlist') && !samMenu2.items.includes('Who can change setlists'), 'Sam adds setlists, but doesn\'t change the setting: ' + samMenu2.items);
  if (SHOTS) {
    await expand(sp, 'Pier Set');
    await sp.locator('.setlist-expanded-kebab').first().click();
    await sp.waitForSelector('#setlist-expanded-action-sheet', { state: 'visible' });
    await themeShots(sp, 'musician-setlist-actions-everyone');
    await sp.click('#setlist-expanded-action-sheet .songs-sheet-x');
  }

  // Sam really changes it: Add encore reaches Pat's phone. Sam makes a setlist of their own, and may delete only that one.
  await actions(sp, 'Pier Set', true);
  await sp.locator('#setlist-expanded-action-sheet .songs-sheet-btn', { hasText: 'Add encore' }).click();
  await waitForToast(sp, (t) => t.text.startsWith('Encore added at the end'));
  await expand(p, 'Pier Set');
  await p.locator('#sll .setlist-expanded-break', { hasText: 'Encore' }).waitFor({ state: 'visible', timeout: 20000 });
  await makeSetlist(sp, 'Sam Ideas', ['Valerie']);
  assert.ok((await actions(sp, 'Sam Ideas')).items.includes('Delete setlist…'), 'Sam deletes the setlist they made');
  assert.ok(!(await actions(sp, 'Pier Set')).items.includes('Delete setlist…'), 'but not Pat\'s');

  // 3. Sam starts reordering Pier Set; Pat sets it back to Owners and admins from Mates ⋮.
  await actions(sp, 'Pier Set', true);
  await sp.locator('#setlist-expanded-action-sheet .songs-sheet-btn', { hasText: 'Reorder songs' }).click();
  await sp.waitForSelector('#sl-reorder-foot', { state: 'visible' });
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.click('#band-roster-menu-btn');
  const mates = await labels(p, '#band-roster-action-sheet');
  assert.ok(mates.indexOf('Who can change setlists') === mates.indexOf('My profile photo') + 1, 'Mates ⋮: first of the band settings: ' + mates);
  assert.equal((await p.locator('#band-roster-action-sheet [data-action="setlist-perms"] .songs-sheet-btn-sub').innerText()).trim(), 'Now: Everyone in the band');
  await p.locator('#band-roster-action-sheet [data-action="setlist-perms"]').click();
  assert.deepEqual((await settingSheet(p)).chosen, ['Everyone in the band']);
  await p.locator('#oot-sl-perms .slp-opt[data-v="admins"]').click();
  await waitForToast(p, (t) => t.text === 'Saved — only owners and admins can change setlists.');
  await p.click('#oot-sl-perms .slp-close');

  // Sam: one polite line; the editor closes back to the setlist (open, to read); the controls are gone again.
  await waitForToast(sp, (t) => t.text === 'Only owners and admins can change setlists in ' + BAND + '.', 20000);
  await sp.waitForSelector('#sl-reorder-foot', { state: 'detached', timeout: 10000 });
  await sp.locator('#sll .slc.expanded-setlist-header', { hasText: 'Pier Set' }).waitFor({ state: 'visible' });
  assert.equal(await sp.isVisible('#se'), false, 'the editor closed');
  assert.deepEqual((await actions(sp, 'Pier Set')).items, MUSICIAN_READ_ONLY);
  assert.deepEqual((await actions(sp, 'Sam Ideas')).items, MUSICIAN_READ_ONLY, 'not even the setlist Sam made');
  assert.ok(!(await setlistsMenu(sp)).items.includes('Add setlist'));
  // Pat is unaffected.
  assert.ok((await actions(p, 'Sam Ideas')).items.includes('Delete setlist…'));

  await pat.ctx.close(); await sam.ctx.close();
});
