// Browser story SHEETFADE (SETLIST-ACTIONS-OFFSCREEN, Dec 23), dark and light, phone size 390×844.
//
// The Setlist actions sheet (a setlist's ⋮) is taller than a phone: "Delete setlist…" sat under the bottom edge with
// no sign the sheet scrolls. Now every ⋮ sheet (.oot-action-sheet) that has rows below its visible part shows a soft
// fade in the sheet's own colour with a small chevron on its bottom edge; it goes once the last row is scrolled into
// view, and a sheet that fits never shows it. The fade takes no room and no taps.
//
// Pat starts a band from nothing, adds two songs, makes a setlist with them, and opens the setlist's ⋮:
//   - Delete setlist is below the sheet's bottom edge and the fade is shown (pointer-events none, no added height);
//   - Pat scrolls the sheet with the wheel / a swipe to its end: Delete setlist is in view, the fade is gone, and the
//     sheet's scroll height is what it was (nothing moved);
//   - the Setlists tab's own ⋮, which fits on the phone, shows no fade.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the account, band, songs and setlist are made through the app's own screens in the emulator, with fill();
//   - light mode is set in localStorage before the app loads (a person uses the menu's Light mode switch);
//   - the sheet's sizes, its class and its ::after style are read with page.evaluate / evaluate (getComputedStyle);
//   - the sheet is scrolled with the mouse wheel (a finger swipe on a phone).
// OOT_SHEETFADE_SHOTS=<dir> saves <mode>-top.png (the sheet open at the top) at 390×844, scale 2, before anything is
// asserted. OOT_SHEETFADE_BEFORE=<git rev> serves js/oot-fixed-heads.js from that revision instead (the "before"
// pictures) and skips the assertions.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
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
const OUT = process.env.OOT_SHEETFADE_SHOTS || '';
const BEFORE = process.env.OOT_SHEETFADE_BEFORE || '';
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const OLD_JS = BEFORE ? execFileSync('git', ['show', BEFORE + ':js/oot-fixed-heads.js'], { cwd: path.resolve(import.meta.dirname, '../..') }).toString() : '';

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

/** The sheet's state: sizes, the more-below class, its ::after, and where Delete setlist sits against its bottom edge. */
const state = (sheet) => {   // shortcut (named above)
  const r = sheet.getBoundingClientRect(), a = getComputedStyle(sheet, '::after');
  const del = Array.from(sheet.querySelectorAll('.songs-sheet-btn')).find((b) => /Delete setlist/.test(b.textContent));
  return {
    more: sheet.classList.contains('oot-more-below'), scrollH: sheet.scrollHeight, clientH: sheet.clientHeight, top: sheet.scrollTop,
    after: { content: a.content, display: a.display, position: a.position, pe: a.pointerEvents, bg: a.backgroundImage, h: a.height },
    delBottom: del ? del.getBoundingClientRect().bottom : null, sheetBottom: r.bottom
  };
};

for (const mode of ['dark', 'light']) {
  test('SHEETFADE ' + mode + ': Setlist actions shows a bottom fade while Delete setlist is below the edge; gone at the end; a sheet that fits has none', { timeout: 300000 }, async () => {
    await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
    const pat = await J.phone('SHEETFADE-pat-' + mode, [], lightInit(mode), PHONE), p = pat.page;
    if (OLD_JS) await p.route('**/js/oot-fixed-heads.js*', (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: OLD_JS }));
    p.on('dialog', (x) => x.dismiss().catch(() => {}));
    await J.startBand(pat, 'Pat Rivera', 'pat.fade.' + mode + '@example.test', BAND);
    await J.openTab(p, 'songs', '#songs-menu-btn');
    for (const [t, l] of SONGS) await addSong(p, t, l);
    await J.openTab(p, 'sets', '#setlists-menu-btn');

    // A sheet that fits: the Setlists tab's ⋮.
    await p.click('#setlists-menu-btn');
    const short = p.locator('#setlists-action-sheet');
    await short.waitFor({ state: 'visible', timeout: 10000 });
    await p.waitForTimeout(300);
    const s0 = await short.evaluate(state);
    if (!BEFORE) {
      assert.ok(s0.scrollH <= s0.clientH + 4, 'the Setlists ⋮ fits the phone: ' + JSON.stringify(s0));
      assert.equal(s0.more, false, 'a sheet that fits has no more-below class');
      assert.equal(s0.after.content, 'none', 'and no fade: ' + JSON.stringify(s0.after));
    }

    await p.locator('#setlists-action-sheet .songs-sheet-btn', { hasText: 'Add setlist' }).click();
    await p.fill('#r636-setlist-name', SET);
    await p.click('#r636-create-save');
    await p.click('#r639-empty-add-songs');
    for (const [t] of SONGS) await p.locator('#picker-list > div', { hasText: t }).first().click();
    await p.click('#song-picker button[onclick="addPickedSongs()"]');
    await p.waitForFunction((n) => document.querySelectorAll('#ssl .sr').length === n, SONGS.length, { timeout: 10000 });
    await p.click('#se .setlist-edit-x-r886');

    // The setlist's own ⋮: Setlist actions.
    await J.openTab(p, 'sets', '#sll');
    const card = p.locator('#sll .slc', { hasText: SET }).first();
    await card.waitFor({ state: 'visible', timeout: 15000 });
    if (!(await p.locator('.setlist-expanded-kebab').first().isVisible())) await card.click();
    await p.locator('.setlist-expanded-kebab').first().click();
    const sheet = p.locator('#setlist-expanded-action-sheet');
    await sheet.waitFor({ state: 'visible', timeout: 10000 });
    await p.waitForTimeout(400);
    if (OUT) await p.screenshot({ path: path.join(OUT, (BEFORE ? 'before' : 'after') + '-' + mode + '-top.png') });
    if (BEFORE) return;

    const s1 = await sheet.evaluate(state);
    assert.ok(s1.delBottom > s1.sheetBottom, 'Delete setlist starts below the sheet\'s bottom edge at 390×844: ' + JSON.stringify(s1));
    assert.equal(s1.more, true, 'the sheet is marked as having more below');
    assert.equal(s1.after.display, 'block', 'the fade is drawn: ' + JSON.stringify(s1.after));
    assert.equal(s1.after.position, 'sticky', 'pinned to the bottom edge');
    assert.equal(s1.after.pe, 'none', 'the fade takes no taps');
    assert.match(s1.after.bg, /linear-gradient/, 'a gradient fade');
    assert.match(s1.after.bg, /url\(/, 'with the chevron');

    // Pat swipes the sheet up to its end.
    const box = await sheet.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    for (let i = 0; i < 8; i++) { await p.mouse.wheel(0, 400); await p.waitForTimeout(80); }
    await p.waitForFunction(() => { const s = document.getElementById('setlist-expanded-action-sheet'); return s && s.scrollTop + s.clientHeight >= s.scrollHeight - 1; }, null, { timeout: 5000 });
    await p.waitForTimeout(200);
    const s2 = await sheet.evaluate(state);
    assert.ok(s2.delBottom <= s2.sheetBottom + 1, 'Delete setlist is in view at the end: ' + JSON.stringify(s2));
    assert.equal(s2.more, false, 'no more-below at the end');
    assert.equal(s2.after.content, 'none', 'the fade is gone at the end');
    assert.equal(s2.scrollH, s1.scrollH, 'the fade added no height (nothing moves when it goes)');
    await p.locator('#setlist-expanded-action-sheet .songs-sheet-btn', { hasText: 'Delete setlist' }).click({ trial: true });

    // SHEET-SCROLL-ABOVE-HEADER / MENU-SCROLL-TOP-CLIP: scrolled to its end, nothing of the rows shows above the pinned
    // title bar: the bar starts on the sheet's top edge (inside its border), and the strip just under the edge is the bar.
    const top = await sheet.evaluate((sh) => {   // shortcut (named above): read with evaluate
      const r = sh.getBoundingClientRect(), head = sh.querySelector(':scope > .songs-sheet-head'), h = head.getBoundingClientRect();
      const bw = parseFloat(getComputedStyle(sh).borderTopWidth) || 0, x = r.left + r.width / 2;
      const hits = [1, 2, 3].map((d) => { const e = document.elementFromPoint(x, r.top + bw + d - 0.5); return !!e && (e === head || head.contains(e)); });
      return { gap: Math.round((h.top - r.top - bw) * 10) / 10, hits, scrollTop: sh.scrollTop };
    });
    assert.ok(top.scrollTop > 0 && top.gap <= 0.5, 'the title bar sits on the sheet\'s top edge while scrolled: ' + JSON.stringify(top));
    assert.deepEqual(top.hits, [true, true, true], 'the strip under the sheet\'s top edge is the title bar, not a row: ' + JSON.stringify(top));

    // Back up a little: the fade comes back.
    await p.mouse.wheel(0, -200);
    await p.waitForFunction(() => document.getElementById('setlist-expanded-action-sheet').classList.contains('oot-more-below'), null, { timeout: 3000 });
  });
}
