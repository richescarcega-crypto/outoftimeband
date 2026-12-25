// Shared by the setlist lessons of the TUT-RECUT (Dec 12): "Send the setlist to the band", "Change the order and send it
// again" and "Printable setlist and other ways to share". Off camera, through the app's own screens: Harbor Street Band with
// its five people, logo and band photo; four songs with their keys and lengths (Songs ⋮ → Add new song); the gig Pier Street Social on Saturday
// Dec 19 with its address, load-in, sound check, set time and notes (Calendar, PIER in tutorial-kit.mjs); and its setlist Pier Street Set with the four songs (Setlists ⋮ → Add setlist → Add songs)
// and its set break after Midnight Ferry (⋮ → Add set break): one story with "Build a timed setlist" (Dec 14), which builds the same setlist on camera.
// publishOff() and gotItOff() do the lessons' own steps off camera, for the lessons that start after them.
//
// Shortcuts a musician can't take (named, per CLAUDE.md): the invitation links are handed between phones by the test
// (harborStreet); the logo and photo go to the pickers with setInputFiles (tutorial-paced.mjs); the gig's option is
// chosen with selectOption (a phone shows its own list).
import assert from 'node:assert/strict';
import { waitForToast } from './app-page.mjs';
import { harborStreet, PIER } from './tutorial-kit.mjs';
import { bandArt } from './tutorial-paced.mjs';

export const GIG = PIER.name;
export const SET = 'Pier Street Set';
export const BREAK_AFTER = 'Midnight Ferry';
export const SONGS = [['Harbor Lights', 'G', '4:12'], ['Midnight Ferry', 'E', '3:48'], ['Salt Road', 'C', '3:35'], ['Last Call', 'D', '4:20']];

async function addSong(page, title, key, dur) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-key', key);
  await page.fill('#si-dur', dur);   // the band types each song's length (Duration) as they add it
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}

/** The band, its songs, the gig and its setlist, off camera. Sam is on the phone passed in. `gig` (optional) overrides
 *  PIER's fields for this lesson's gig (e.g. { city: 'Harbor City' }); without it, the gig is PIER as before. */
export async function setlistBand(J, pat, sam, init, gig = {}) {
  const p = pat.page;
  await harborStreet(J, pat, sam, { init });
  await bandArt(J, p);
  await J.openTab(p, 'songs', '#library-list');
  for (const [t, k, d] of SONGS) await addSong(p, t, k, d);
  await J.addGig(p, { months: 0, ...PIER, ...gig });   // every detail filled (PIER): no "Not set" on Gig details or the show view
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', SET);
  const opt = await p.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Street Social/.test(x[1])));
  await p.selectOption('#r636-setlist-gig', opt[0]);
  await p.click('#r636-create-save');
  await waitForToast(p, (t) => t.text === 'Linked setlist created');
  await p.click('#r639-empty-add-songs');
  await p.waitForSelector('#song-picker', { state: 'visible' });
  for (const [t] of SONGS) await p.locator('#picker-list > div', { hasText: new RegExp('^\\s*' + t + '\\b') }).first().click();
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 4, null, { timeout: 15000 });
  if (await p.locator('.setlist-edit-x-r886').isVisible()) await p.click('.setlist-edit-x-r886');
  await J.closeOverlays(p);
  // The set break, as "Build a timed setlist" ends: ⋮ → Add set break → After Midnight Ferry.
  await J.openTab(p, 'sets', '#sll');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Add set break' }).first().click();
  await p.locator('#oot-breakpick .bp-song', { hasText: 'After ' + BREAK_AFTER }).first().click();
  await waitForToast(p, (t) => t.text === 'Set 2 starts after ' + BREAK_AFTER);
  await J.closeOverlays(p);
}

/** Off camera: Setlists → the setlist → ⋮ → Reorder songs → Last Call to the top → Save order (as "Change the order
 *  and send it again" shows). Shortcut a musician can't take (named, per CLAUDE.md): Playwright's drag on the grip. */
export async function reorderOff(J, p) {
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#sll');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Reorder songs' }).first().click();
  await p.waitForSelector('#ssl .sr .grip', { state: 'visible' });
  await fingerDrag(p, p.locator('#ssl .sr .grip').nth(4), p.locator('#ssl .sr').nth(0), 400);
  await p.click('#sl-save-order-icon');
  await waitForToast(p, (t) => t.text === 'Setlist order saved');
  await J.closeOverlays(p);
}

/** A finger drag: touch down on `from`, move to the top half of `to` over `ms`, lift. Sent as touch input through the
 *  browser's DevTools protocol (Input.dispatchTouchEvent), so the app sees the same pointer events a finger makes and
 *  shows the row lifting and sliding, as on a phone. Shortcut a musician can't take (named, per CLAUDE.md). */
export async function fingerDrag(page, from, to, ms = 1500) {
  const a = await from.boundingBox(), b = await to.boundingBox();
  const x = a.x + a.width / 2, y0 = a.y + a.height / 2, y1 = b.y + Math.min(12, b.height / 4);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await touch('touchStart', y0);
  await page.waitForTimeout(150);
  const steps = Math.max(8, Math.round(ms / 40));
  for (let i = 1; i <= steps; i++) { await touch('touchMove', y0 + (y1 - y0) * (i / steps)); await page.waitForTimeout(ms / steps); }
  await page.waitForTimeout(250);
  await touch('touchEnd', y1);
  await cdp.detach();
}

/** Off camera: the band's roster order is its join order (Sam, Ed, Jo, Dana: harborStreet's invite order). The app stamps
 *  each member with the joining phone's clock, and the test clock (clockScript) starts when that phone's page loads, so
 *  in a test the stamps come out in a random order; a real band's never do. Shortcut a musician can't take (named, per
 *  CLAUDE.md): the stamps are rewritten in join order with an admin write to the emulator. */
export const JOIN_ORDER = ['Sam', 'Ed', 'Jo', 'Dana'];
export async function joinOrder(testEnv) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const bands = await db.collection('bands').get();
    for (const b of bands.docs) {
      const ms = await db.collection('bands/' + b.id + '/members').get();
      for (const m of ms.docs) {
        const i = JOIN_ORDER.indexOf(String(m.data().name || '').split(' ')[0]);
        if (i >= 0) await m.ref.update({ order: 1000 + i });
      }
    }
  });
}

/** Off camera: Setlists → the setlist → ⋮ → Publish for the gig → Publish revision N. */
export async function publishOff(J, p, rev) {
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#sll');
  const card = p.locator('#sll .slc', { hasText: SET }).first();
  await card.waitFor({ state: 'visible', timeout: 15000 });
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first().click();
  await p.waitForSelector('#oot-pub .pub-save');
  assert.equal((await p.innerText('#oot-pub .pub-save')).trim(), 'Publish revision ' + rev);
  await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => t.text.startsWith('Published revision ' + rev));
  await J.closeOverlays(p);
}

/** Off camera: Home → the notice → Open the gig → Got it, then back to Home. */
export async function gotItOff(J, page, rev) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.waitForFunction((r) => new RegExp((r === 1 ? 'New setlist' : 'Setlist updated') + ': Pier Street Set \\(revision ' + r + '\\)').test((document.getElementById('oot-home-notices') || {}).innerText || ''), rev, { timeout: 20000 });
  await page.click('#oot-home-notices');
  const it = page.locator('#oot-notice-sheet .ns-item', { hasText: '(revision ' + rev + ')' }).first();
  await it.locator('.ns-open').click();
  await page.click('#oot-gc-box .gc-ack');
  await page.waitForSelector('#oot-gc-box .gc-acked');
  await J.closeOverlays(page);
  if (await page.locator('#gig-detail-modal.on').count()) await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  await J.openTab(page, 'home', '#home-menu-btn');
}
