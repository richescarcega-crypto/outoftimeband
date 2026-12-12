// Shared by the lessons added Dec 12 (sub-gig, settle-up, band-look, import-songs, announcement): the bandleader's
// rules for every new lesson, on top of tutorial-kit.mjs (template 2).
//
//   1. Every band on camera has its logo and band photo. Harbor Street Band gets the bandleader's art
//      (docs/.../tutorials/overview/art), set off camera through
//      the app's own pickers: Home ⋮ → Change logo / Change band photo (the file is handed to the picker: setInputFiles).
//   2. Pacing (recording only): a new phone's screen is up 1.2 s before its first line (P.hold after seg.start), so
//      narration about a screen starts only once it shows; before every tap the target is ringed and held at least 1.8 s, and not before its line
//      has been said; after the tap the new screen holds 2 s before the next line starts, so a line never plays over a
//      screen it isn't about (the kit's tap does both: tutorial-action.mjs). A choice from a list (pick) and a pointer
//      (show) hold 1.5 s and 2 s here.
//   3. Every tap has its own line, said as it happens (a ⋮, a row, a tab, a choice from a list too): taps() counts the
//      taps and the lines they were said in, and the recorder asserts the two match (no line carries two taps).
//
// Shortcuts a musician can't take (named, per CLAUDE.md): setInputFiles stands in for picking a file; Size on Home is
// set with fill() when not recorded (the footage drags it); the footage helpers of tutorial-kit.mjs (ring, dim, toasts
// hidden before a tap, page.evaluate).
import path from 'node:path';
import { REPO_ROOT } from './test-app-server.mjs';
import { RECORD } from './tutorial-kit.mjs';
import { waitForToast } from './app-page.mjs';

export const ART = path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials', 'overview', 'art');
export const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), 'fixtures', 'media');
export const HARBOR_ART = { logo: path.join(ART, 'harbor-street-logo.png'), photo: path.join(ART, 'harbor-street-stage.jpg'), size: '0.7' };

/** Off camera: the band's logo (Circle when the app picks it, Size on Home) and its whole band photo, through Home ⋮. */
export async function bandArt(J, page, art = HARBOR_ART) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup .hm-change-logo').click();
  await page.waitForSelector('#oot-media[data-slot="logo"]');
  await page.setInputFiles('#oot-media .med-file', art.logo);   // SHORTCUT: setInputFiles
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.locator('#oot-media .med-place-size').fill(art.size);   // SHORTCUT: a person drags the slider
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text === 'Band logo saved');
  await page.waitForSelector('#oot-media', { state: 'detached' });
  await page.click('#home-menu-btn');
  await page.locator('#home-menu-popup .hm-change-photo').click();
  await page.waitForSelector('#oot-media[data-slot="home"]');
  await page.setInputFiles('#oot-media .med-file', art.photo);   // SHORTCUT: setInputFiles
  await page.waitForSelector('#oot-media .med-stage', { state: 'visible' });
  await page.click('#oot-media .med-fit[data-v="' + (art.fit || 'fit') + '"]');
  await page.click('#oot-media .med-save');
  await waitForToast(page, (t) => t.text.startsWith('Band photo saved'));
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img');
}

/** Home has its art (a bandmate's phone after the leader saved it). */
export async function artShows(page) {
  await page.waitForSelector('#oot-band-logo', { timeout: 20000 });
  await page.waitForSelector('#oot-home-photo img.oot-home-photo-img', { timeout: 20000 });
}

/** The paced taps (rule 2), built on the kit's recorder. */
export function paced(R) {
  const HOLD_BEFORE = 1500, HOLD_AFTER = 2000;
  const ring = async (s, el) => {
    if (!RECORD) return;
    await s.page.evaluate(() => window.__clearToasts && window.__clearToasts());
    await R.spot(s, el);
    await Promise.all([R.until(1, 0), s.page.waitForTimeout(HOLD_BEFORE)]);
  };
  const after = (s) => (RECORD ? s.page.waitForTimeout(HOLD_AFTER) : Promise.resolve());
  /** A tap the line names: ringed ≥1.5 s (and until the line is said), tapped, the new screen held. */
  const log = [];
  const note = () => { const c = R.cues[R.cues.length - 1]; log.push(c ? c.id : null); };
  const tap = async (s, sel, label, labelSel) => {
    const el = typeof sel === 'string' ? s.page.locator(sel).first() : sel;
    note();
    await el.waitFor({ state: 'visible', timeout: 15000 });
    if (label) await R.sameLabel(s, labelSel || el, label);
    // The kit's tap (tutorial-action.mjs) already rings the target until the line is said and at least 1.8 s, and
    // holds the new screen 2 s after it; adding this file's own holds on top doubled them (4 s after every tap).
    if (RECORD) await s.page.evaluate(() => window.__clearToasts && window.__clearToasts());
    await R.tap(s, el, null);
  };
  /** A choice from a list (a phone shows its own list; the test chooses with selectOption): ringed like a tap. */
  const pick = async (s, loc, value) => {
    note();
    await loc.waitFor({ state: 'visible', timeout: 15000 });
    await ring(s, loc);
    await loc.selectOption(value);   // SHORTCUT: selectOption
    await R.unspot(s);
    await after(s);
  };
  /** Rule 3: one line for each tap. → { taps, narrated } */
  const taps = () => {
    const per = {}; for (const id of log) per[id] = (per[id] || 0) + 1;
    const bad = Object.entries(per).filter(([id, n]) => id === 'null' || n > 1);
    if (bad.length) throw new Error('taps without their own line: ' + JSON.stringify(bad));
    return { taps: log.length, narrated: Object.keys(per).length };
  };
  /** A tap the line doesn't name (a ⋮, a row): the same ring and holds. */
  const quick = (s, loc) => tap(s, loc, null);
  /** Point at something without tapping it: ringed until the line is said and at least 1.5 s. */
  const show = async (s, loc, min = HOLD_BEFORE) => {
    await loc.waitFor({ state: 'visible', timeout: 15000 });
    if (!RECORD) return;
    await s.page.evaluate(() => window.__clearToasts && window.__clearToasts());
    await R.spot(s, loc);
    await Promise.all([R.until(1, 0), s.page.waitForTimeout(min)]);
    await R.unspot(s);
    await s.page.waitForTimeout(300);
  };
  /** The line is said in full, then the screen holds before the next one. */
  const settle = async (s) => { await R.until(1, 0); await after(s); };
  return { tap, quick, pick, taps, show, settle, after, hold: (s, ms) => (RECORD ? s.page.waitForTimeout(ms) : Promise.resolve()) };
}
