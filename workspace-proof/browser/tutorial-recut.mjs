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
import { CAST, BAND, CTX2, clockScript, CLOCK, setInstruments, myPhoto, PORTRAITS, toastsGone, saveCut, anchors } from './tutorial-kit.mjs';
import { bandArt, artShows, HARBOR_ART } from './tutorial-paced.mjs';
import { waitForToast } from './app-page.mjs';

/** Harbor Street Band, off camera: Pat starts it and gives it its logo and band photo (Home ⋮) and adds a profile
 *  photo; then each of `who` joins by their own link and adds their profile photo on their own phone
 *  (Mates ⋮ → My profile photo: myPhoto). A phone passed in `keep` (by cast key) stays open, signed in; the others are
 *  closed. `opts.noPhoto` lists cast keys who don't add a photo off camera (the lesson where they add it on camera). */
export async function band(J, pat, who = ['sam', 'ed', 'jo', 'dana'], keep = {}, opts = {}) {
  const skip = opts.noPhoto || [];
  await J.startBand(pat, CAST.pat.name, CAST.pat.email, BAND);
  await bandArt(J, pat.page, { ...HARBOR_ART, fit: 'fill' });   // HARD RULE 17: the band photo fills its frame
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
export async function toastTap(R, P, s, sel, label, id, re, labelSel, opts = {}) {
  const t = s.page.locator('#app-toast').filter({ hasText: re });
  R.afterNextTap(() => t.waitFor({ state: 'visible', timeout: 10000 }));
  await P.tap(s, sel, label, labelSel);
  await toastLine(R, P, s, id, re, null, opts);
}
/** TOAST-HELD (the rule: a note stays up at least `hold` ms past its line's words). Decided on times, not on a look at
 *  the screen: `leftAt` is when the note left (ms on the recorder's clock; null while it's still up), `wordsEnd` when
 *  the line's words ended. A check that runs late on a busy machine no longer fails a note that stayed long enough,
 *  and a note that left early still fails however soon the check runs. Returns null when held, else the reason. */
export function toastHeldProblem({ leftAt, wordsEnd, hold = 300 }) {
  if (leftAt == null || wordsEnd == null) return null;
  const past = leftAt - wordsEnd;
  return past >= hold ? null : `left ${(past / 1000).toFixed(2)} s after the words ended (at least ${(hold / 1000).toFixed(1)} s asked)`;
}
/** toastTap for a tap that saves (TAKE-QA S): the film cuts from the press to the updated screen with the app's note up,
 *  then the note's line. `fresh` is a page function with no closure, true once the screen shows the change. `holder.g`
 *  is the segment (saveCut starts a new one). */
export async function saveToast(R, P, s, holder, sel, label, id, re, fresh, arg = null, labelSel, opts = {}) {
  saveCut(R, s, holder, `(a) => { const t = document.getElementById('app-toast'); return !!t && t.getClientRects().length > 0 && +getComputedStyle(t).opacity > 0.99 && new RegExp(a[1]).test(t.textContent.trim()) && !!(${fresh.toString()})(a[0]); }`, [arg, re.source]);
  await P.tap(s, sel, label, labelSel);
  await toastLine(R, P, s, id, re, null, { inside: true, ...opts });
}
/** The same for a toast that comes without a tap of its own (or after one already made): its line starts the moment
 *  it's visible. */
/** `result` (Dec 28, check R): what changed on screen, ringed instead when the note is over the tab bar and so isn't. */
export async function toastLine(R, P, s, id, re, result = null, opts = {}) {
  const t = s.page.locator('#app-toast').filter({ hasText: re });
  await t.waitFor({ state: 'visible', timeout: 10000 });
  R.say(s, id);
  // TOAST-HELD on the page's clock (Dec 31): the page notes the frame the note leaves (hidden, gone, or another note in
  // its place); the page clock is tied to the recorder's by a round trip, so the check compares times.
  const tie = await (async () => { if (!process.env.OOT_RECORD_TUTORIAL) return null;
    const a0 = Date.now(), pg = await s.page.evaluate(([src, fl]) => { const rx = new RegExp(src, fl), W = window;
      W.__toastLeft = null; const mine = W.__toastWatch = {};
      (function f() { if (W.__toastWatch !== mine) return; const e = document.getElementById('app-toast');
        const up = !!e && e.isConnected && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden' && +getComputedStyle(e).opacity > 0.05 && rx.test(e.textContent.trim());   // the note may grow (import: "… Now looking up their details"); another note is not it
        if (!up) { W.__toastLeft = performance.now(); return; } requestAnimationFrame(f); })();
      return performance.now(); }, [re.source, re.flags]), a1 = Date.now();
    return (a0 + a1) / 2 - pg; })();
  // Timing review (Dec 28): a ring round a note floating over the tab bar crossed the bar's words ("Home", "Pay"). The
  // note is bright green and its line names it, so it isn't ringed there (TAKE-QA T). The note isn't moved: the app
  // shows it there.
  // opts.settled (add-song trial, Dec 29): the note has been up over a second already (a save cut off camera), so it
  // is ringed and its line starts at once; the slide wait and the stillness check below are for a note just shown.
  if (!opts.settled) await s.page.waitForTimeout(250);   // its slide up (translateY) is over
  const overTabs = await t.evaluate((el) => { const tb = document.getElementById('tabs'); if (!tb || !tb.getClientRects().length) return false; return el.getBoundingClientRect().bottom > tb.getBoundingClientRect().top + 1; });
  if (overTabs) console.log(`# NOTE-OVER-TABS ${id}: not ringed${result ? '; the change is ringed instead' : ''}`);
  if (!process.env.OOT_RECORD_TUTORIAL) return;
  // Flyer re-film review (Dec 26): "Flyer saved" was ringed while it still slid into place, so the ring sat on empty
  // space under it. The ring waits (at most 0.8 s, the line already playing) until the note stops moving.
  for (let i = 0, prev = null; !opts.settled && i < 8; i++) {
    const b = await t.boundingBox();
    if (b && prev && Math.abs(b.x - prev.x) < 1 && Math.abs(b.y - prev.y) < 1 && Math.abs(b.height - prev.height) < 1) break;
    prev = b; await s.page.waitForTimeout(100);
  }
  // OOT_TUTORIAL_RING_NOTES=1 rings it anyway: the trial that proves check T fails on the old way (Dec 28).
  // band-look review (Dec 28, sixth): the saved note itself is ringed while its line is said. Over the tab bar the ring
  // goes just inside the note's edge (opts.inside), so it crosses none of the bar's words (check T looks along its edge).
  // The note slides away on its own clock: a ring round it goes the frame the note starts to move or fade (take of
  // Dec 28: left behind over the tab bar for 0.2 s, checks A and T; band-look review: round empty space for 0.4 s after
  // "Band photo saved" slid away, check O). Every ringed note gets this, over the tabs or not.
  const dropWithNote = () => t.evaluate((el) => { const r0 = el.getBoundingClientRect().top, mine = window.__ringT;
    (function f() { if (window.__ringT !== mine) return;   // another ring has gone up since: not this note's
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if (!el.isConnected || cs.display === 'none' || +cs.opacity < 0.99 || Math.abs(r.top - r0) > 0.5) { if (window.__spot) window.__spot(null); return; }
      requestAnimationFrame(f); })(); });
  // opts.within: the same inside ring for a note floating over a card, whose edge an outside ring would cross.
  // opts.bare (why): the note isn't ringed, as over the tab bar (TAKE-QA T), when a ring round it, inside or out, would
  // cross another screen's words lying under it (import-songs, Dec 30: Find missing details opens under the note at
  // once, its title under the note's edge). The note is bright green and its line names it; the reason is logged, and
  // the line is excused from Z NO-RING by the test (L.__noRing).
  // opts.edge (stage-mode timing review, Dec 29): the ring follows the note's own edge, in its own shape, so it goes round
  // the whole note (it ran through a two-line note). 2 px in, its dark outline ends on that edge and touches nothing beside it (check A).
  if (opts.bare) console.log(`# NOTE-NOT-RINGED ${id}: ${opts.bare}`);
  else if (opts.edge) {
    await t.evaluate((el) => {
      const pad = window.__ringPad, st = document.createElement('style'); st.id = '__ringEdge';
      st.textContent = `#__spot{border-radius:${Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 12, el.offsetHeight / 2) - 2}px!important}`;
      document.head.appendChild(st);
      window.__ringPad = () => ({ l: -2, t: -2, r: -2, b: -2 });
      window.__edgeOff = () => { window.__ringPad = pad; st.remove(); window.__edgeOff = null; };
    });
    await R.spot(s, t);
    // Ring and dim go together the frame the note starts to leave (a dim screen was left with nothing lit).
    await t.evaluate((el) => { const top = el.getBoundingClientRect().top, mine = window.__ringT;
      (function f() { if (window.__ringT !== mine) return;
        const cs = getComputedStyle(el), r = el.getBoundingClientRect();
        if (!el.isConnected || cs.display === 'none' || +cs.opacity < 0.99 || Math.abs(r.top - top) > 0.5) { window.__spot(null, true); return; }
        requestAnimationFrame(f); })(); });
  }
  else if ((overTabs && opts.inside) || opts.within) {
    // A number says how far inside (stage-mode, Dec 29: at 6 the ring lay right on a one-line note's edge, a hair outside it).
    await t.evaluate((el, n) => el.setAttribute('data-tut-ring-pad', [-n, -n, -n, -n].join(',')), typeof opts.within === 'number' ? opts.within : 6); await R.spot(s, t); await dropWithNote();
  }
  else if (!overTabs || process.env.OOT_TUTORIAL_RING_NOTES === '1') { await R.spot(s, t); await dropWithNote(); }
  else if (typeof result === 'function') await result();   // a ring of its own (e.g. a union box)
  else if (result) await R.spot(s, result);
  // Propose-rehearsal film (Dec 23): timed from the clip's length, its quiet tail counted as speech and the check failed
  // on a note that was still up when the words ended. The words' measured end is what counts.
  // pay-me review (Dec 29, 42.4 s): the ring's fade-out ran into the note's own fade. opts.offEarly (s) takes the ring
  // down that long before the words end, so it is gone before the note starts to go; the 0.3 s check is unchanged.
  const early = Math.max(0, +opts.offEarly || 0);
  await R.untilWords(-early);
  // Invite take-6 review: the note starts sliding away as its words end; the ring comes off at that moment, then the
  // note is checked still up 0.3 s later.
  if (opts.edge) await s.page.evaluate(() => { window.__spot(null, true); if (window.__edgeOff) window.__edgeOff(); });
  else await R.unspot(s);
  if (early) await R.untilWords();
  await s.page.waitForTimeout(300);
  const leftPg = await s.page.evaluate(() => window.__toastLeft);
  const wordsEnd = R.wordsEndMs(), leftAt = leftPg == null || tie == null ? null : leftPg + tie;
  const why = tie == null ? (await t.isVisible() ? null : 'gone at the check (no page clock tie)') : toastHeldProblem({ leftAt, wordsEnd });
  console.log(`# TOAST-HELD ${id}: ${leftAt == null ? 'still up at the check' : 'left ' + ((leftAt - wordsEnd) / 1000).toFixed(2) + ' s after the words'}${why ? ' (FAIL)' : ''}`);
  if (why) {
    // Say what replaced it, so a failed take shows the cause (another note, or the note hidden).
    const now = await s.page.evaluate(() => { const e = document.getElementById('app-toast'); return e ? [e.innerText, e.style.display, getComputedStyle(e).opacity].join(' | ') : 'no toast'; });
    assert.fail(`TOAST-HELD: the toast is still up 0.3 s after "${id}" ends: it ${why} (now: ${now})`);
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

/** Leaves a..b (phone-clock seconds) of one phone's footage out of the cut: its section becomes two, joined there. For a
 *  wait with nothing moving on screen; the test picks a and b, and the frames on each side are compared by eye. */
export function dropPart(segs, who, a, b) {
  const i = segs.findIndex((g) => g.who === who && g.s < a && g.e > b);
  if (i < 0 || !(b > a)) throw new Error(`dropPart ${who}: ${a}-${b} s isn't inside one section`);
  const { startMark, splash, endMark, ...g } = segs[i];
  const lead = { startMark, splash }, tail = { endMark };
  segs.splice(i, 1, { ...g, ...(startMark ? lead : { splash }), e: a }, { ...g, s: b, ...(endMark ? tail : {}) });
  return segs;
}
