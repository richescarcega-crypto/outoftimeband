// Shared by the TUT-RECUT lessons (Dec 12, docs/.../TUT-RECUT.md): the off-camera setup each recut lesson starts from,
// done through the app's own screens, on top of tutorial-kit.mjs (template 2) and tutorial-paced.mjs.
//
// Shortcuts a musician can't take (named, per CLAUDE.md): invitation links are handed from Pat's phone to the
// bandmate's by the test; the band's logo and photo are handed to the app's pickers (setInputFiles, tutorial-paced.mjs);
// the profile photos are handed to the picker the same way (myPhoto);
// the songs are typed into Import or paste songs with fill(); the rest is done by clicking through the app's own screens.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CAST, BAND, CTX2, clockScript, CLOCK, setInstruments, myPhoto, PORTRAITS, toastsGone, anchors } from './tutorial-kit.mjs';
import { bandArt, artShows } from './tutorial-paced.mjs';
import { waitForToast } from './app-page.mjs';

/** Harbor Street Band, off camera: Pat starts it and gives it its logo and band photo (Home ⋮) and adds a profile
 *  photo; then each of `who` joins by their own link and adds their profile photo on their own phone
 *  (Mates ⋮ → My profile photo: myPhoto). A phone passed in `keep` (by cast key) stays open, signed in; the others are
 *  closed. `opts.noPhoto` lists cast keys who don't add a photo off camera (the lesson where they add it on camera). */
export async function band(J, pat, who = ['sam', 'ed', 'jo', 'dana'], keep = {}, opts = {}) {
  const skip = opts.noPhoto || [];
  await J.startBand(pat, CAST.pat.name, CAST.pat.email, BAND);
  await bandArt(J, pat.page);
  if (!skip.includes('pat')) await myPhoto(J, pat.page, 'pat');
  for (const k of who) {
    const link = await J.inviteLink(pat.page);
    const s = keep[k] || await J.phone('cast-' + k, [], clockScript(CLOCK), CTX2);
    await J.join(s, link, CAST[k].name, CAST[k].email, BAND);
    if (PORTRAITS[k] && !skip.includes(k)) await myPhoto(J, s.page, k);
    if (!keep[k]) await s.ctx.close();
  }
  if (who.length) await setInstruments(J, pat.page);
  else await J.openTab(pat.page, 'home', '#home-menu-btn');
}

/** Pat's next gig (Friday Dec 18 on the phones' clock) with a setlist of four songs, off camera through Calendar,
 *  Songs ⋮ → Import or paste songs and Setlists → Add setlist. */
export const GIG = 'Pier Street Social', SETLIST = 'Friday at the Pier';
export const TITLES = ['Harbor Lights', 'Saltwater Shuffle', 'Last Ferry Home', 'Neon Tide'];
export async function gigWithSetlist(J, p) {
  await J.addGig(p, { months: 0, day: 18, name: GIG, venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  await J.openTab(p, 'songs', '#songs-menu-btn');
  await p.click('#songs-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Import or paste songs' }).first().click();
  await p.fill('#import-songs-textarea', TITLES.map((t) => t + ' - The Tidewaters').join('\n'));
  await p.click('#import-songs-preview-btn');
  await p.click('#import-songs-commit-btn');
  // eslint-disable-next-line no-undef
  await p.waitForFunction((t) => (typeof library !== 'undefined' ? library : []).some((x) => x.title === t), TITLES[3], { timeout: 20000 });
  await J.openTab(p, 'sets', '#sll');
  await p.locator('#sll .oot-needsl .nsl-row', { hasText: GIG }).locator('.nsl-add').click();
  await p.waitForSelector('.nsl-new, #r636-setlist-name');
  if (await p.locator('.nsl-new').count()) await p.locator('.nsl-new').first().click();
  await p.fill('#r636-setlist-name', SETLIST);
  await p.click('#r636-create-save');
  await p.click('#r639-empty-add-songs');
  for (const t of TITLES) {
    await p.fill('#picker-search', t);
    await p.locator('#picker-list > div', { hasText: t }).first().click();
  }
  await p.click('#song-picker button.sb');
  await p.waitForFunction((n) => document.querySelectorAll('#ssl .sr').length === n, TITLES.length);
  await p.click('.setlist-edit-x-r886');
  await J.openTab(p, 'home', '#home-menu-btn');
}

/** Rule 7 (TUT-RECUT): a Home about to be filmed shows the band's logo and its band photo. */
export async function homeHasArt(page) {
  await artShows(page);
  assert.ok(await page.locator('#oot-band-logo').isVisible(), 'the band logo is on Home');
  assert.ok(await page.locator('#oot-home-photo img.oot-home-photo-img').isVisible(), 'the band photo is on Home');
}

/** Waits out the toasts left by off-camera setup, so the first filmed frame is clean. */
export async function quiet(page, ms = 6500) {
  await page.waitForTimeout(ms);
  await toastsGone(page);
}
export { waitForToast };

/** OOT_TUTORIAL_KEEP=<dir>: keep a recording's raw footage and its cut plan (<dir>/<slug>/), so a change to the cut
 *  alone (a new Up next card, a badge) is re-cut from the same footage instead of re-recorded. Call before cut2. */
export function keepCut(L, src, R) {
  const dir = process.env.OOT_TUTORIAL_KEEP;
  if (!dir) return;
  const d = path.join(dir, L.slug);
  fs.mkdirSync(d, { recursive: true });
  const kept = {};
  for (const [who, f] of Object.entries(src)) { kept[who] = path.join(d, who + path.extname(f)); fs.copyFileSync(f, kept[who]); }
  // Each phone's whose-phone badge too, so a cast member a test adds at run time (Maya, Lee Chen) re-cuts the same.
  const cast = Object.fromEntries(Object.keys(src).map((who) => [who, CAST[who]]));
  fs.writeFileSync(path.join(d, 'cut.json'), JSON.stringify({ src: kept, cues: R.cues, segs: R.segs, anchors: anchors(), cast }, null, 1));
}

/** Rich, Dec 13: after anything is typed or picked in a field, the finished value stays on screen, ringed, ~1.8 s
 *  before the lesson moves on (recording only). */
export async function held(R, s, loc, ms = 1800) {
  const el = typeof loc === 'string' ? s.page.locator(loc).first() : loc;
  if (!process.env.OOT_RECORD_TUTORIAL) return;
  await R.spot(s, el);
  await s.page.waitForTimeout(ms);
  await R.unspot(s);
}

/** Rich, Dec 13: when a ⋮ menu opens, ring each option top to bottom (~1 s each) while one short line names them;
 *  the next line lands on the one the lesson uses ("In our example, let's …"). `sheet` is the open menu; its options
 *  are its visible .songs-sheet-btn rows. Returns their labels, for the test to check against what the line says. */
export async function menuTour(R, s, sheet, ms = 1000, rows = '.songs-sheet-btn') {
  const all = sheet.locator(rows);
  await all.first().waitFor({ state: 'visible', timeout: 10000 });
  const items = [];
  for (let i = 0; i < await all.count(); i++) if (await all.nth(i).isVisible()) items.push(all.nth(i));
  const labels = [];
  for (const it of items) { const lab = it.locator('.songs-sheet-btn-label'); labels.push((await ((await lab.count()) ? lab.first() : it).innerText()).replace(/\s+/g, ' ').trim()); }
  await R.showEach(s, items, ms);
  return labels;
}

/** Rich, Dec 13: a toast is spoken about while it's up, ringed, and still on screen when its line ends. Nothing here
 *  lengthens the toast: its duration is the app's.
 *  toastTap: the tap that brings the toast (named by the line already said) returns as soon as the toast appears
 *  (not after the usual 2 s hold), its line `id` starts at once, the toast is ringed, and it must still be up
 *  0.3 s after the line ends. The hold after (settle) comes after that check. */
export async function toastTap(R, P, s, sel, label, id, re, labelSel) {
  const t = s.page.locator('#app-toast').filter({ hasText: re });
  R.afterNextTap(() => t.waitFor({ state: 'visible', timeout: 10000 }));
  await P.tap(s, sel, label, labelSel);
  await toastLine(R, P, s, id, re);
}
/** The same for a toast that comes without a tap of its own (or after one already made): its line starts the moment
 *  it's visible. */
export async function toastLine(R, P, s, id, re) {
  const t = s.page.locator('#app-toast').filter({ hasText: re });
  await t.waitFor({ state: 'visible', timeout: 10000 });
  R.say(s, id);
  if (!process.env.OOT_RECORD_TUTORIAL) return;
  // Flyer re-film review (Dec 26): "Flyer saved" was ringed while it still slid into place, so the ring sat on empty
  // space under it. The ring waits (at most 0.8 s, the line already playing) until the note stops moving.
  for (let i = 0, prev = null; i < 8; i++) {
    const b = await t.boundingBox();
    if (b && prev && Math.abs(b.x - prev.x) < 1 && Math.abs(b.y - prev.y) < 1 && Math.abs(b.height - prev.height) < 1) break;
    prev = b; await s.page.waitForTimeout(100);
  }
  await R.spot(s, t);
  // Propose-rehearsal film (Dec 23): timed from the clip's length, its quiet tail counted as speech and the check failed
  // on a note that was still up when the words ended. The words' measured end is what counts.
  await R.untilWords();
  // Invite take-6 review: the note starts sliding away as its words end; the ring comes off at that moment, then the
  // note is checked still up 0.3 s later.
  await R.unspot(s);
  await s.page.waitForTimeout(300);
  if (!(await t.isVisible())) {
    // Say what replaced it, so a failed take shows the cause (another note, or the note hidden).
    const now = await s.page.evaluate(() => { const e = document.getElementById('app-toast'); return e ? [e.innerText, e.style.display, getComputedStyle(e).opacity].join(' | ') : 'no toast'; });
    assert.fail(`TOAST-HELD: the toast is still up 0.3 s after "${id}" ends (now: ${now})`);
  }
  await R.until(1, 0);
  await P.settle(s);
}

/** MENU-SEEN (frame review, Dec 23, HARD RULE 1): a sheet taller than the phone hides its last options. While the menu
 *  line is said, scroll it down once and back (as a finger would: SHORTCUT, the mouse wheel) so every option is seen;
 *  nothing is ringed. `anyItem` is a visible option to put the pointer on; `lastItem` must come into view. */
/*  opts.quick (request 477): with the menu line gone, the scroll runs under a short tap line, so the pauses before and
 *  at the bottom are shorter (0.2 s and 0.5 s, not 0.9 s and 1.6 s) and no gap passes 3.5 s (TS-QUIET). */
export async function scrollMenuThrough(p, anyItem, lastItem, record, opts = {}) {
  lastItem = lastItem || anyItem.locator('xpath=../*[contains(@class,"songs-sheet-btn")][last()]');
  const vh0 = p.viewportSize().height, lb0 = await lastItem.boundingBox();
  if (lb0 && lb0.y + lb0.height <= vh0 + 1) { if (record) await p.waitForTimeout(400); return false; }   // it fits: nothing to do
  const bb = await anyItem.boundingBox();
  await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2);
  if (record) await p.waitForTimeout(opts.quick ? 200 : 900);
  for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, 40); await p.waitForTimeout(record ? 60 : 10); }
  if (record) await p.waitForTimeout(opts.quick ? 500 : 1600);
  const lb = await lastItem.boundingBox(), vh = p.viewportSize().height;
  if (!(lb && lb.y + lb.height <= vh + 1)) throw new Error('the menu\'s last option did not come into view');
  for (let i = 0; i < 12; i++) { await p.mouse.wheel(0, -40); await p.waitForTimeout(record ? 60 : 10); }
  return true;
}
