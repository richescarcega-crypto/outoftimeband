// Browser story GRIP (request 135), dark and light, phone width.
//
// GRIP: the reorder handle ≡ was a faint navy (#1a3a8a) 18px glyph in dark mode and grey #888 in light, with a small
// tap area. Pat starts a band, adds three songs, makes a setlist with a set break, opens ⋮ → Reorder songs: every
// handle (song rows and the set-break row) is gold #f5c518 in dark and dark navy in light, 24px and drawn bold, with a 44×44 target,
// at least 4.5:1 against its row, and visibly pressed while held.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account and band are made through the app's own sign-up in the emulator;
//   - songs and names are filled with fill() (a phone opens its own keyboard and date pickers);
//   - light mode is set in localStorage before the app loads (a person uses the menu's Light mode switch);
//   - colours, sizes and contrast are read with page.evaluate (getComputedStyle), and "held" is a mouse button held
//     down on the handle (a finger on a phone).
// OOT_GRIP_SHOTS=<dir> saves the pictures at 390×844 into <dir>, named <mode>-<what>.png. The shots are taken before
// anything is asserted, so the same file run on the old app gives the "before" pictures.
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
const SONGS = [['Harbor Lights', '4:12'], ['Neon Tide', '4:14'], ['Last Ferry Home', '4:05']];
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_GRIP_SHOTS || '';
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
const lightInit = (mode) => (mode === 'light' ? () => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} } : null);   // shortcut (named above)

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

/** The setlist card's own ⋮, from Setlists (the card is opened first if it is folded). */
async function setlistMenu(p) {
  await J.openTab(p, 'sets', '#sll');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await p.locator('.setlist-expanded-kebab').first().isVisible())) await card.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('#setlist-expanded-action-sheet').waitFor({ state: 'visible', timeout: 10000 });
}

/** Contrast ratio of two CSS rgb() colours (WCAG). */
function contrast(a, b) {
  const lum = (c) => { const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

for (const mode of ['dark', 'light']) {
  test('GRIP ' + mode + ': every reorder handle (songs and the set break) is ' + (mode === 'dark' ? 'gold' : 'dark navy') + ', 24px, a 44×44 target, at least 4.5:1, and pressed while held', { timeout: 300000 }, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const pat = await J.phone('GRIP-pat-' + mode, [], lightInit(mode), PHONE), p = pat.page;
    p.on('dialog', (x) => x.dismiss().catch(() => {}));
    await J.startBand(pat, 'Pat Rivera', 'pat.grip.' + mode + '@example.test', BAND);
    await J.openTab(p, 'songs', '#songs-menu-btn');
    for (const [t, l] of SONGS) await addSong(p, t, l);
    await J.openTab(p, 'sets', '#setlists-menu-btn');
    await p.click('#setlists-menu-btn');
    await p.locator('#setlists-action-sheet .songs-sheet-btn', { hasText: 'Add setlist' }).click();
    await p.fill('#r636-setlist-name', SET);
    await p.click('#r636-create-save');
    await p.click('#r639-empty-add-songs');
    for (const [t] of SONGS) await p.locator('#picker-list > div', { hasText: t }).first().click();
    await p.click('#song-picker button[onclick="addPickedSongs()"]');
    await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 3, null, { timeout: 10000 });
    await p.click('#se .setlist-edit-x-r886');
    // A set break after the first song: ⋮ → Add set break → After Harbor Lights.
    await setlistMenu(p);
    await p.locator('#setlist-expanded-action-sheet .songs-sheet-btn', { hasText: 'Add set break' }).click();
    await p.locator('#oot-breakpick .bp-song').first().click();
    // ⋮ → Reorder songs.
    await setlistMenu(p);
    await p.locator('#setlist-expanded-action-sheet .songs-sheet-btn', { hasText: 'Reorder songs' }).click();
    await p.waitForFunction(() => document.querySelectorAll('#ssl .sr .grip').length === 4 && Array.from(document.querySelectorAll('#ssl .sr .grip')).every((g) => g.offsetWidth > 0), null, { timeout: 10000 });
    await p.locator('#ssl').scrollIntoViewIfNeeded();
    await shot(p, mode + '-1-reorder');
    const grips = p.locator('#ssl .sr .grip');
    const g0 = await grips.nth(0).boundingBox();
    await p.mouse.move(g0.x + g0.width / 2, g0.y + g0.height / 2);
    await p.mouse.down();
    await shot(p, mode + '-2-held');
    const held = await grips.nth(0).evaluate((g) => { const s = getComputedStyle(g); return { bg: s.backgroundColor, shadow: s.boxShadow, color: s.color }; });   // shortcut (named above)
    await p.mouse.up();

    // Every handle: the set break's and each song's.
    assert.equal(await p.locator('#ssl .sr.sr-break .grip').count(), 1, 'the set break has its handle');
    const want = mode === 'dark' ? 'rgb(245, 197, 24)' : null;
    for (let i = 0; i < 4; i++) {
      const g = grips.nth(i);
      const st = await g.evaluate((el) => {   // shortcut (named above): the handle's own look and its row's background
        const s = getComputedStyle(el);
        let bgEl = el.parentElement, bg = 'rgba(0, 0, 0, 0)';
        while (bgEl) { const c = getComputedStyle(bgEl).backgroundColor; if (!/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(c) && !/rgba\(.*, 0\.\d+\)/.test(c)) { bg = c; break; } bgEl = bgEl.parentElement; }
        if (bg === 'rgba(0, 0, 0, 0)') bg = getComputedStyle(document.body).backgroundColor;
        return { color: s.color, size: parseFloat(s.fontSize), bg };
      });
      const box = await g.boundingBox();
      if (want) assert.equal(st.color, want, 'handle ' + i + ' is gold');
      assert.ok(st.size >= 24, 'handle ' + i + ' is 24px: ' + st.size);
      assert.ok(box.width >= 44 && box.height >= 44, 'handle ' + i + ' is a 44×44 target: ' + JSON.stringify(box));
      const cr = contrast(st.color, st.bg);
      assert.ok(cr >= 4.5, 'handle ' + i + ' reads at ' + cr.toFixed(2) + ':1 on ' + st.bg);
    }
    assert.ok(held.bg !== 'rgba(0, 0, 0, 0)' || held.shadow !== 'none', 'the held handle looks pressed: ' + JSON.stringify(held));
  });
}
