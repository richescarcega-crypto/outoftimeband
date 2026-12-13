// Browser story SE-DONE (request 134): the setlist editor closes with a gold Done at the top right (it was an × at the
// top left), and adding songs says so: a green note "Saved to <setlist name>". Pat starts a band, adds two songs,
// makes a setlist, adds both songs to it and sees the note, taps Done (back on Setlists), reloads the app and finds
// both songs still in the setlist. Sam's own phone shows the setlist with its two songs. Run in dark and light.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account and band are made through the app's own sign-up in the emulator; the invitation link is handed from
//     Pat's phone to Sam's by the test (a person would text it);
//   - the two songs are typed in by the test through the app's own Add new song (fill(), not key by key);
//   - light mode is set in localStorage before the app loads (a person uses the menu's Light mode switch);
//   - page.reload() stands in for closing and reopening the app; the note's green is read with page.evaluate.
// OOT_SE_SHOTS=<dir> saves the editor header (and the note) at 390×844 into <dir>, named <mode>-<step>.png. The shots
// are taken before the Done is asserted, so the same file run on the old app gives the "before" pictures.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band';
const SET = 'Friday at the Pier';
const SONGS = [['Harbor Lights', '4:12'], ['Neon Tide', '4:14']];
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_SE_SHOTS || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });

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

const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const shot = async (page, name, clip) => {
  if (!OUT) return;
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(OUT, name + '.png'), ...(clip ? { clip } : {}) });
};

async function addSong(page, title, len) {
  await page.click('#songs-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', 'The Tidewaters');
  await page.fill('#si-dur', len);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}

for (const mode of ['dark', 'light']) {
  test('SE-DONE ' + mode + ': Add selected songs says "Saved to ' + SET + '" and they stay after a reload; Done (top right) closes the editor; Sam sees them', { timeout: 300000 }, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const light = mode === 'light' ? () => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} } : null;   // shortcut (named above)
    const pat = await J.phone('SED-pat-' + mode, [], light, PHONE), p = pat.page;
    p.on('dialog', (x) => x.dismiss().catch(() => {}));
    await J.startBand(pat, 'Pat Rivera', 'pat.' + mode + '@example.test', BAND);
    const link = await J.inviteLink(p);
    const sam = await J.phone('SED-sam-' + mode, [], light, PHONE), sp = sam.page;
    await J.join(sam, link, 'Sam Rivers', 'sam.' + mode + '@example.test', BAND);
    await J.openTab(p, 'songs', '#songs-menu-btn');
    for (const [t, l] of SONGS) await addSong(p, t, l);

    // Setlists ⋮ → Add setlist → a name → Create setlist → Add songs → both → Add selected songs.
    await J.openTab(p, 'sets', '#setlists-menu-btn');
    await p.click('#setlists-menu-btn');
    await p.locator('#setlists-action-sheet .songs-sheet-btn', { hasText: 'Add setlist' }).click();
    await p.fill('#r636-setlist-name', SET);
    await p.click('#r636-create-save');
    await p.waitForSelector('#eh .setlist-edit-hero-r886', { state: 'visible' });
    await shot(p, mode + '-1-editor-empty', { x: 0, y: 0, width: 390, height: 260 });
    await p.click('#r639-empty-add-songs');
    for (const [t] of SONGS) await p.locator('#picker-list > div', { hasText: t }).first().click();
    await p.click('#song-picker button[onclick="addPickedSongs()"]');
    await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2, null, { timeout: 10000 });
    await shot(p, mode + '-2-songs-added');   // the whole screen: the header and, after the change, the green note
    await shot(p, mode + '-3-editor-header', { x: 0, y: 0, width: 390, height: 260 });

    // The green note names the setlist.
    const t = p.locator('#app-toast');
    await t.waitFor({ state: 'visible', timeout: 10000 });
    // "Setlist created" from the step before can still be up for a moment; the save's own note replaces it.
    await p.waitForFunction((want) => ((document.getElementById('app-toast') || {}).innerText || '').replace(/\s+/g, ' ').trim() === want, 'Saved to ' + SET, { timeout: 10000 }).catch(() => {});
    assert.equal(flat(await t.innerText()), 'Saved to ' + SET, 'the green note names the setlist');
    assert.equal(await t.evaluate((el) => el.style.borderColor), 'rgb(6, 214, 160)', 'the note is the green (success) one');   // read with page.evaluate (named above)

    // Done, gold, at the top right; no × left; it closes the editor.
    const done = p.locator('#eh .se-done');
    assert.equal(flat(await done.innerText()), 'Done');
    const box = await done.boundingBox(), hero = await p.locator('#eh .setlist-edit-hero-r886').boundingBox();
    assert.ok(box.x + box.width > hero.x + hero.width - 24 && box.y < hero.y + 24, 'Done sits at the top right');
    assert.ok(box.width >= 44 && box.height >= 40, 'Done is a comfortable tap: ' + JSON.stringify(box));
    assert.equal(await p.locator('#eh .setlist-edit-x-r886:not(.se-done)').count(), 0, 'no × left in the editor');
    await done.click();
    await p.waitForSelector('#eh .setlist-edit-hero-r886', { state: 'hidden', timeout: 10000 });

    // The songs are still in the setlist after the app is reopened.
    await p.reload();
    await J.openTab(p, 'sets', '#sll');
    await p.waitForFunction((n) => { const c = Array.from(document.querySelectorAll('#sll .slc')).find((x) => x.innerText.includes(n)); return c && /\b2 songs\b/.test(c.innerText); }, SET, { timeout: 20000 });

    // Sam's own phone.
    await J.openTab(sp, 'sets', '#sll');
    await sp.waitForFunction((n) => { const c = Array.from(document.querySelectorAll('#sll .slc')).find((x) => x.innerText.includes(n)); return c && /\b2 songs\b/.test(c.innerText); }, SET, { timeout: 20000 });
  });
}
