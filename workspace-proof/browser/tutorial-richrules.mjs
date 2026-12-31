// The bandleader's rules of Dec 13 for every lesson, on top of tutorial-kit.mjs and tutorial-paced.mjs.
//
//   1. A finished entry is seen: after anything is typed or picked in a field, the finished value is ringed and held
//      about 1.7 s before the lesson scrolls or moves on (done, type, fill).
//   2. A ⋮ menu that's toured names every option, in on-screen order, each ringed as it's named, across as many
//      lines as it takes (menu; Rich, Dec 13). A menu that isn't toured rings and names only the option tapped.
//
// Shortcuts a musician can't take (named, per CLAUDE.md): fill() stands in for a phone's own date and time pickers;
// the ring is a footage helper (page.evaluate), as in tutorial-kit.mjs.
import assert from 'node:assert/strict';
import { RECORD, calendarUnqualified } from './tutorial-kit.mjs';

/** The bandleader's wording rules, checked on the script before anything is filmed (Dec 13): a notice on Home is
 *  "a banner shows up on Home", never "Home says / shows / has" or the sheet's own title; a phone switch has no role
 *  aside (the whose-phone banner shows the role). */
const LAST_RING = new WeakMap();   // RR.along: when each phone's last ring went up
const MIN_GAP = new WeakMap();   // RR.minRing: a longer least time a ring stays up on a phone (ms), for one passage
export function checkWording(lines) {
  const bad = [];
  for (const l of lines) {
    if (/\bHome (says|shows|has)\b/i.test(l.text)) bad.push(`${l.id}: "Home says/shows/has" (say "a banner shows up on Home")`);
    if (/needs my attention/i.test(l.text)) bad.push(`${l.id}: "Needs my attention" (say "a banner shows up on Home")`);
    if (/, (a band member|the admin|the bandleader),/i.test(l.text)) bad.push(`${l.id}: a role aside after the phone`);
    // Which calendar (Dec 13; names from request 477, Dec 27): GigLine's Calendar, or your phone's calendar app (the
    // iPhone's Calendar app or Google Calendar, said once as a plain sentence, never in brackets). A bare "calendar"
    // leaves the viewer guessing; the tab by name ("Tap Calendar") names itself (calendarUnqualified, the kit's own rule).
    if (calendarUnqualified(l.text)) bad.push(`${l.id}: "calendar" without saying which (GigLine's Calendar, or your phone's calendar app)`);
    if (/\bnative calendar\b/i.test(l.text)) bad.push(`${l.id}: "native calendar" (request 477: say "your phone's calendar app")`);
    if (/\(([^)]*\b(iPhone|Google)\b[^)]*)\)/.test(l.text)) bad.push(`${l.id}: the phone's calendar apps in brackets (say them as a plain sentence)`);
  }
  // The first "calendar file" says what it's for (your phone's calendar app), in that line or an earlier one.
  const cf = lines.findIndex((l) => /calendar file/i.test(l.text));
  if (cf >= 0 && !lines.slice(0, cf + 1).some((l) => /calendar file.*(calendar app|iPhone|Google)|calendar file for your phone/i.test(l.text))) bad.push(`${lines[cf].id}: the first "calendar file" doesn't say it's for your phone's calendar app`);
  assert.deepEqual(bad, [], 'the narration follows the bandleader\'s wording rules');
}

export function richRules(R, L) {
  if (L) checkWording(L.SCRIPT.lines);
  const loc = (s, sel) => (typeof sel === 'string' ? s.page.locator(sel) : sel);
  /** The finished value, ringed and held. */
  const done = async (s, sel) => {
    if (!RECORD) return;
    await R.spot(s, loc(s, sel)); await s.page.waitForTimeout(1700); await R.unspot(s);
  };
  /** Typed key by key, then held. */
  const type = async (s, sel, text) => { await R.type(s, loc(s, sel), text); await done(s, sel); };
  /** Set directly (a phone's own picker stands behind it), then held. */
  const fill = async (s, sel, v) => { await loc(s, sel).fill(v); await done(s, sel); };
  /** The open ⋮ sheet's options, top to bottom (Rich, Dec 13: name every option in on-screen order, ringing each as
   *  it's named; never ring one that isn't named). `parts` is [[lineId, count], …]: each line names the next `count`
   *  options, which are ringed in turn while it's said (its spoken length shared among them). `expect` must be every
   *  label, in order; the counts must add up to all of them. */
  const menu = async (s, sheet, parts, expect) => {
    const btns = sheet.locator('.songs-sheet-btn');
    await btns.first().waitFor({ state: 'visible', timeout: 10000 });
    const all = [], labels = [];
    for (let i = 0, n = await btns.count(); i < n; i++) {
      const b = btns.nth(i);
      if (!(await b.isVisible())) continue;
      all.push(b);
      const lb = b.locator('.songs-sheet-btn-label');
      labels.push((await ((await lb.count()) ? lb.first() : b).innerText()).replace(/\s+/g, ' ').trim());
    }
    console.log('[menu ' + parts.map((p) => p[0]).join('+') + ']', JSON.stringify(labels));
    assert.equal(labels.length, expect.length, `every option is named: ${JSON.stringify(labels)}`);
    expect.forEach((e, i) => assert.ok(labels[i].startsWith(e), `option ${i + 1} is ${e}: ${JSON.stringify(labels)}`));
    assert.equal(parts.reduce((a, p) => a + p[1], 0), all.length, 'the lines name every option');
    for (const p of parts) for (const id of [p[0]]) assert.ok(L.LINE[id], 'menu line ' + id);
    let k = 0;
    for (const [id, n] of parts) {
      R.say(s, id);
      const items = all.slice(k, k + n); k += n;
      await R.showEach(s, items, Math.max(600, Math.round(L.dur(id) * 1000 / n)));
    }
    return labels;
  };
  /** A note the app pops up (#app-toast): the line about it starts while it's up, it's ringed, and it must still be on
   *  screen when the line ends (Rich, Dec 13: nothing is described after it's gone). The kit never holds a toast longer
   *  than the app does. */
  const note = async (s, id, re) => {
    const up = (src) => { const el = document.getElementById('app-toast'); return !!el && el.style.display !== 'none' && getComputedStyle(el).opacity !== '0' && new RegExp(src).test(el.textContent); };
    await s.page.waitForFunction(up, re.source, { timeout: 10000 });
    R.say(s, id);
    if (!RECORD) return;
    await R.spot(s, s.page.locator('#app-toast'));
    await R.until(1, 0);
    assert.ok(await s.page.evaluate(up, re.source), `the note is still on screen when "${id}" ends`);
    await s.page.waitForTimeout(800);
    await R.unspot(s);
  };
  /** NAMED-RINGS (lesson reviews, Dec 14: "named but not ringed", "ringed a line late"): a line that names several things
   *  on screen rings each one as its word comes. Call right after R.say(s, id). `pairs` is [[locator, word], …] in the
   *  order said; each word must be in the line. The voice starts with the first ring (the kit's RING-THEN-SPEAK); each
   *  later ring goes up at its word's place in the line (by characters, a quarter second early), and the last stays
   *  until the line ends. */
  // keep: the ring stays up for the next line, which rings the same thing (timing review, Dec 28: the dim and ring
  // dropped out for a few frames between two lines about the same day).
  const along = async (s, id, pairs, tail = 400, keep = false) => {
    // A pair's locator may be a list: one word that names several things ("times": load-in, sound check, set time)
    // rings them together, one ring around all of them.
    // A pair's locator may also be a function that draws its own ring (band-look review, Dec 28: the Home logo's whole
    // panel, stopped above the cards under it, rather than a square on the logo's rim).
    for (const [l] of pairs) if (typeof l !== 'function') for (const x of [].concat(l)) await x.waitFor({ state: 'visible', timeout: 15000 });
    const ring = async (l, room = Infinity) => {
      // TAKE-QA W (Dec 28): every ring is up 0.7 s at least; a word that follows sooner ("times and notes") waits for it.
      // The last ring's time is kept per phone across calls (sub-gig take, Dec 28: gigDetails' groups, one call each, put
      // the date block's ring up 0.65 s): a ring that follows within 0.85 s waits.
      const lastRing = LAST_RING.get(s.page) || 0;
      const gap = MIN_GAP.get(s.page) || 850;
      // sub-gig timing review (Dec 28, 1:58): a thing is ringed while it's said first; the least hold comes second. The
      // wait never runs past `room` (ms left before the word ends, less 0.2 s).
      if (RECORD && lastRing && Date.now() - lastRing < gap) await s.page.waitForTimeout(Math.max(0, Math.min(gap - (Date.now() - lastRing), room)));
      // Timed from when the ring is drawn (the next take: a union ring's measuring took 0.2 s after the mark, 0.69 s up).
      if (typeof l === 'function') await l();
      else if (!Array.isArray(l)) await R.spot(s, l);
      else {
        await l[0].scrollIntoViewIfNeeded();
        const bs = await Promise.all(l.map(async (x) => (await x.evaluate((el) => window.__ringBox && window.__fieldLabel(el) ? window.__ringBox(el) : null)) || x.boundingBox()));   // RING-FIELD: a field with its label
        const x0 = Math.min(...bs.map((b) => b.x)), y0 = Math.min(...bs.map((b) => b.y));
        const box = { x: x0, y: y0, width: Math.max(...bs.map((b) => b.x + b.width)) - x0, height: Math.max(...bs.map((b) => b.y + b.height)) - y0 };
        await s.page.evaluate((b) => window.__spot(b), box); R.commit(true); if (R.ringAsked) R.ringAsked(s);
      }
      LAST_RING.set(s.page, Date.now());
    };
    const text = L.LINE[id].text;
    let from = 0;
    const at = pairs.map(([, w]) => { const i = text.indexOf(w, from); assert.ok(i >= 0, `"${id}" says "${w}" (after the last named word)`); from = i + w.length; return i; });
    // A pair's third item is part of the lesson (a field filled as it's named, a glide): a plain run does it too, in order
    // (the gig-offer lesson's fills were skipped without a camera, Dec 25).
    if (!RECORD) { for (const p of pairs) if (p[2]) await p[2](); return; }
    // Take-3 review (republish, Dec 23): by characters alone, a list of names ("Sam, Ed, Jo and Dana") ran the later
    // rings ahead of the voice, as the voice pauses at each comma. A comma or dash counts as 6 characters, a full stop
    // or colon as 12.
    const pause = (i) => { const t = text.slice(0, i); return (t.match(/[,;—–]/g) || []).length * 6 + (t.match(/[.:!?](\s|$)/g) || []).length * 12; };
    const span = text.length + pause(text.length);
    const d = L.dur(id); let t0 = 0;
    // Change-gig take-2 review (Dec 23): rings handed on at the end of the last thing's word ran early ("Here are the
    // gig's details: its flyer…" had Flyer ringed 1.8 s before "flyer") and dropped mid-phrase ("booking contact, for
    // leaders only"). With measured word times each ring starts as its own word starts and stays until the next one's.
    if (L.wordStart && L.wordStart(id, at[0]) != null) {
      // A pair's optional third item runs just before its word (e.g. a glide to a part below the fold, chat take-41
      // review: the kit's ring jumped the sheet 272 px in a frame), so the ring still starts as the word starts.
      for (let k = 0; k < pairs.length; k++) {
        // TAKE-QA G (book-gig review, Dec 27): the first thing is ringed as the line starts, not at its word, so no line
        // about something on screen runs unringed (a line's opening words lead into what it rings).
        const ws = k === 0 ? 0 : Math.max(0, L.wordStart(id, at[k]) - 0.05);
        if (pairs[k][2]) { await R.until(Math.max(0, ws - (pairs[k][3] || 0.8)) / d); await pairs[k][2](); }
        await R.until(ws / d);
        const tw = Date.now(), we = k && L.wordEnd ? L.wordEnd(id, at[k] + pairs[k][1].length) : null;
        await ring(pairs[k][0], we != null ? Math.max(0, (we - ws - 0.2) * 1000) : Infinity);
        // RING-AFTER-WORD (Dec 28): every ring starts before its word ends.
        if (we != null) { const late = ws + (Date.now() - tw) / 1000; assert.ok(late <= we + 0.05, `"${id}": "${pairs[k][1]}" is ringed at ${late.toFixed(2)} s, after its word ends (${we.toFixed(2)} s)`); }
      }
      await R.until(1, 0); if (keep) return; await s.page.waitForTimeout(tail); await R.unspot(s);
      return;
    }
    for (let k = 0; k < pairs.length; k++) {
      // Take-1 reviews (share-rehearsal, change-gig, Dec 23): when the clip's word times are measured, the ring stays on
      // each thing until its word has been said, then moves on (0.05 s after); by characters otherwise.
      const prevEnd = k && L.wordEnd ? L.wordEnd(id, at[k - 1] + pairs[k - 1][1].length) : null;
      if (k) { const wait = t0 + (prevEnd != null ? prevEnd + 0.05 : d * (at[k] + pause(at[k])) / span - 0.25) * 1000 - Date.now(); if (wait > 0) await s.page.waitForTimeout(wait); }
      if (pairs[k][2]) await pairs[k][2]();
      await ring(pairs[k][0]);
      if (!k) t0 = Date.now();
    }
    await R.until(1, 0); if (keep) return; await s.page.waitForTimeout(tail); await R.unspot(s);
  };
  /** Waits until the words before `before` in line `id` have been said (measured word times, else by characters). */
  const untilWord = async (s, id, before) => {
    const text = L.LINE[id].text, i = text.indexOf(before); assert.ok(i > 0, `"${id}" says "${before}"`);
    const t = L.wordEnd ? L.wordEnd(id, i) : null;
    await R.until((t != null ? t : L.dur(id) * i / text.length) / L.dur(id), 0);
  };
  /** sub-gig timing review (Dec 28, 1:53.5): "times" then "notes" left the times ring up under a second; hold each
   *  ring at least `ms` until minRing(s, 0) again. */
  const minRing = (s, ms) => { if (ms) MIN_GAP.set(s.page, ms); else MIN_GAP.delete(s.page); };
  return { done, type, fill, menu, note, along, untilWord, minRing };
}
