// Finding a gig on the Calendar, as every lesson that does it shows it (Rich, Dec 13):
//   1. the Calendar key, briefly: tap the key, ring the gold ticket (Gig) and the blue microphone (Rehearsal), close it;
//   2. both ways to the gig: the Next gig shortcut at the top, ringed, then the gig's date, ringed and tapped.
// Lines (ids in the lesson's script): key ("Let me show you the calendar key. Tap it."), keyinfo ("It shows how each
// kind of event looks on the calendar."), key2 ("The gold ticket is a gig, …"), key3 ("Tap the X to close it."), ways, nextway, dateway (see bothWays).
// Starts on the Calendar's month; ends with the gig's day open (#cal-drawer).
import assert from 'node:assert/strict';

const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();

export async function calendarKey(R, s) {
  const p = s.page;
  R.say(s, 'key');
  await R.quick(s, p.locator('#calendar-hero-menu-btn'));
  await p.waitForSelector('#cal-key-sheet #cal-legend-panel.cal-legend-open');
  assert.equal(flat(await p.innerText('#cal-key-sheet .songs-sheet-title')), 'Calendar key');
  const row = (k) => p.locator('#cal-legend-panel .cal-legend-item[data-evt="' + k + '"]').first();
  assert.equal(flat(await row('gig').innerText()), 'Gig');
  assert.equal(flat(await row('rehearsal').innerText()), 'Rehearsal');
  await R.settle();
  R.say(s, 'keyinfo');
  await R.showEach(s, [p.locator('#cal-key-sheet #cal-legend-panel')]);
  await R.settle();
  R.say(s, 'key2');
  await R.showEach(s, [row('gig'), row('rehearsal')]);
  await R.settle();
  R.say(s, 'key3');
  await R.quick(s, p.locator('#cal-key-sheet .songs-sheet-x'));
  await p.waitForSelector('#cal-key-backdrop', { state: 'detached' });
  await R.settle();
}

export async function bothWays(R, s, day, nextLabel, canDo) {
  const p = s.page;
  // Rich, Dec 13: "Let me show you two ways to open a gig from the calendar. One is the Next gig shortcut at the top.
  // The other is to tap the gig's date." Each ringed as it's named; the date is the one tapped (the month is in full
  // view then; the day's sheet covers it once open).
  R.say(s, 'ways');
  await R.settle();
  R.say(s, 'nextway');
  assert.equal(flat(await p.innerText('#cal-next-gig-widget')), nextLabel);
  await R.showEach(s, [p.locator('#cal-next-gig-widget')]);
  await R.settle();
  R.say(s, 'dateway');
  const date = p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first();
  await R.showEach(s, [date]);
  // No dead air (Dec 13 review: 4.7 s from the date tap to "Either way…"): the line starts ~1.2 s after the day's card opens.
  if (RECORD) R.afterNextTap(async () => { await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' }); await p.waitForTimeout(1200); });
  await R.quick(s, date);
  await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
  // "Either way, the shortcut or the date, you land here: the gig's details." The gig's card, ringed and held; then,
  // when the lesson passes canDo (selectors inside the card), what can be done from it, each ringed as it's named.
  const card = p.locator('#cal-drawer .cal-event-detail-card').first();
  R.say(s, 'landed');
  await R.showEach(s, [card]);
  await R.settle();
  if (canDo) {
    R.say(s, 'cando');
    await R.showEach(s, canDo.map((sel) => card.locator(sel + ':visible').first()), 1200);
    await R.settle();
  }
}

/** GIG-DETAILS (Rich, Dec 13): on Gig details, what's there is named before what to tap: every part in screen order, top
 *  to bottom (the Flyer and Setlist buttons, then each field's label, then the notes cards), each ringed quickly as it's
 *  named. `names` is what the lines name, asserted against the screen; `groups` splits it across lines: [[lineId, n], ...].
 *  Then the lesson says its action ("To change the gig, tap the three dots."). */
export async function gigDetails(R, s, names, groups, ms = 650, along = null, keep = false) {
  const det = s.page.locator('#gig-detail-modal.on');
  const parts = [];
  for (const [sel, name] of [['#r366-gig-flyer', 'Flyer'], ['#r366-gig-setlist', 'Setlist']]) {
    const l = det.locator(sel);
    if (await l.count() && await l.isVisible()) parts.push([name, l]);
  }
  const cards = det.locator('.r366-gig-field, .r366-gig-notes-card');
  for (let i = 0, n = await cards.count(); i < n; i++) {
    const c = cards.nth(i);
    if (await c.isVisible()) parts.push([flat(await c.locator('.r366-gig-label').first().textContent()), c]);
  }
  assert.deepEqual(parts.map(([n]) => n), names, 'Gig details shows these parts, in this order (the lines name them all)');
  assert.equal(groups.reduce((a, [, k]) => a + k, 0), names.length, 'the lines cover every part');
  let at = 0;
  for (const [id, k, words] of groups) {
    R.say(s, id);
    // Change-gig take-40 review: the kit's ring jumped the sheet 110-190 px in a frame to reach parts below the fold.
    // On film the sheet glides first (footage only, page code; a person would swipe) so this line's parts are in view.
    if (RECORD) await glide(s.page, parts[at + k - 1][1], { margin: 24, ms: 600 });
    // Change-gig review (Dec 23): a fixed pace ran ahead of a line that opens with words of its own ("Here are the
    // gig's details:"). With the spoken words given ([lineId, n, [word, …]]) and RR.along passed, each part is ringed
    // at its word.
    if (words && along) {
      // Parts named by one word ("times") are ringed together.
      const pairs = [];
      parts.slice(at, at + k).forEach(([, l], j) => { const p = pairs[pairs.length - 1]; if (p && p[1] === words[j]) p[0] = [].concat(p[0], l); else pairs.push([l, words[j]]); });
      // keep (sub-gig review, Dec 28: a 0.4 s blink before the next ring): the last ring and the dim stay up for the next.
      await along(s, id, pairs, 400, keep && at + k >= parts.length);
    }
    else await R.showEach(s, parts.slice(at, at + k).map(([, l]) => l), ms);
    at += k;
  }
  if (keep) await R.until(1, 0); else await R.settle();
}

/** A ⋮ menu (Rich, Dec 13): every option ringed, top to bottom, about a second each, under one line that names them. */
export async function walkMenu(R, s, items, id) {
  const n = await items.count();
  R.say(s, id);
  await R.showEach(s, [...Array(n).keys()].map((k) => items.nth(k)), 1000);
  await R.settle();
}

/** TOAST LINE (Rich, Dec 13), through the kit's shared helper (tutorial-recut.mjs toastTap, the same in every recut
 *  branch): the tap returns as soon as the app's toast matching `re` is up, line `id` is said at once with the toast
 *  ringed, and the take fails if it's gone 0.3 s after the line ends. `P` is the lesson's paced driver, if it has one. */
import { toastTap } from './tutorial-recut.mjs';
import { RECORD } from './tutorial-kit.mjs';
import { glide } from './tutorial-holddim.mjs';
import { paced } from './tutorial-paced.mjs';
export const tapToast = (R, s, sel, label, id, re, P = paced(R)) => toastTap(R, P, s, sel, label, id, re);

/** Request 88 (Rich, Dec 13): typing never trails the narration. Types `text` so the last key lands at least 0.4 s
 *  before the line now being said ends: 70 ms a key when that fits, faster when it doesn't (never under 12 ms). Two
 *  fields under one line split it: `share` is the part of what's left of the line this field may use (0.5, then 1).
 *  Recording only; the assertion fails the take if a field is still being typed when its words have ended. */
export async function typeInLine(R, L, s, sel, text, share = 1) {
  const loc = typeof sel === 'string' ? s.page.locator(sel) : sel;
  if (process.env.OOT_RECORD_TUTORIAL !== '1') return loc.pressSequentially(text);
  if (R.commit) R.commit();   // RING-THEN-SPEAK: fix the line's time (the moment it was said) before it's read
  const cue = R.cues[R.cues.length - 1];
  const now = () => (Date.now() - s.t0) / 1000;
  const end = cue.t + L.dur(cue.id);
  // Book-gig review (Dec 27): the name was typed in 0.3 s, the moment its ring went up. The box is ringed 0.5 s before
  // the first key, and keys come at least 45 ms apart (about 60 ms on film), so typing reads as typing.
  const ringAge = await s.page.evaluate(() => (window.__ringT == null ? null : performance.now() - window.__ringT)).catch(() => null);
  if (ringAge != null && ringAge < 500) await s.page.waitForTimeout(500 - ringAge);
  const budget = (end - 0.4 - now()) * share;
  // A key takes about 25 ms more than its delay on a loaded machine (chat, Dec 13: 18 ms a key still ran 0.35 s late).
  const delay = Math.max(45, Math.min(70, Math.floor(budget * 1000 / Math.max(1, text.length)) - 25));
  await R.type(s, loc, text, delay);   // kit 5aadbed: R.type's per-key delay
  const margin = end - now();
  console.log(`[TYPE-IN-LINE] ${cue.id}: "${text.slice(0, 30)}" at ${delay} ms a key, done ${margin.toFixed(2)} s before the line ends`);
  assert.ok(margin >= 0, `request 88: "${text}" was still being typed ${(-margin).toFixed(2)} s after line "${cue.id}" ended`);
  return margin;
}
