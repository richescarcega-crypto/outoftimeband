// The tutorial kit's script lint (checkScript): the rules a lesson's script.json must follow before it is filmed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toastHeldProblem } from '../browser/tutorial-recut.mjs';
import { calendarUnqualified, checkScript, closeXWrong, splashProblems, SPLASH_PREROLL_MS , layCues, quietGaps, QUIET_WARN } from '../browser/tutorial-kit.mjs';

const script = (...texts) => ({ lines: texts.map((text, i) => ({ id: 'l' + i, who: 'pat', text })) });

test('TK-CAL "calendar" must say which: the tab by name passes, a bare lowercase calendar fails', () => {
  // The app's tab, capitalised and used as the tab.
  assert.equal(calendarUnqualified('Tap Calendar.'), false);
  assert.equal(calendarUnqualified('Calendar at the bottom shows every gig.'), false);
  assert.equal(calendarUnqualified('Open the Calendar tab.'), false);
  // Qualified.
  assert.equal(calendarUnqualified("The band app's Calendar has it."), false);
  assert.equal(calendarUnqualified("Save it to your phone's calendar app."), false);
  assert.equal(calendarUnqualified("It's on GigLine's Calendar."), false);
  assert.equal(calendarUnqualified('Add it to Google Calendar.'), false);
  // "personal calendar": the band app's Calendar used personally (Rich's phrase for Personal events).
  assert.equal(calendarUnqualified('Personal events turn it into your personal calendar too: doctor, day job, family.'), false);
  assert.equal(calendarUnqualified('Your personal calendar, then the calendar.'), true);
  // Not said which.
  assert.equal(calendarUnqualified('Check the calendar.'), true);
  assert.equal(calendarUnqualified('Tap Calendar, then add it to your calendar.'), true);
  assert.equal(calendarUnqualified('It shows on the Calendar.'), true);
  assert.doesNotThrow(() => checkScript(script('Tap Calendar.', 'Calendar at the bottom shows every gig.', 'Open the Calendar tab.')));
  assert.throws(() => checkScript(script('Check the calendar.')), /without saying which/);
});

test('TK-BARE on a phone that isn\'t the viewer\'s, a bare Tap/Type/Pick fails', () => {
  const s = { lines: [{ id: 'a', who: 'pat', text: 'Tap Mates.' }, { id: 'b', who: 'sam', text: 'Sam taps Mates.' }] };
  assert.doesNotThrow(() => checkScript(s));
  s.lines[1].text = 'On Sam\'s phone. Tap Mates.';
  assert.throws(() => checkScript(s), /bare instruction/);
});

test('TK-CLOSEX a "Tap the X" line says it closes or goes back; "to finish" and "to leave" fail', () => {
  assert.equal(closeXWrong('Tap the X at the top right to close this screen.'), '');
  assert.equal(closeXWrong('Tap the X to go back to the card.'), '');
  assert.equal(closeXWrong('Sam taps the X, back to Home.'), '');
  assert.match(closeXWrong('Tap the X at the top right to finish.'), /closes the screen/);
  assert.match(closeXWrong('Done. Tap the X to leave.'), /closes the screen/);
  assert.match(closeXWrong('Tap the X.'), /say what the X does/);
  assert.doesNotThrow(() => checkScript(script('Tap the X at the top right to close this screen.')));
  assert.throws(() => checkScript(script('Tap the X at the top right to finish.')), /to close this screen/);
});

// HARD RULE 1 (the bandleader, request 317; request 477, Dec 27: "For the menu line delete it."): open the menu, leave it
// on screen, and the next line taps the one item. Listing the options fails, and so does the retired menu line.
import { MENU_INTRO, MENU_LINE_PENDING, menuRuleProblems } from '../browser/tutorial-kit.mjs';
import fs from 'node:fs';
import path from 'node:path';
test('TK-MENU opening a menu: the next line taps one item; listing options or the old menu line fails', () => {
  assert.doesNotThrow(() => checkScript(script('To share it, tap the three dots.', 'From the menu, tap Share.')));
  assert.throws(() => checkScript(script('Tap the three dots.', 'It can rename, reorder, share or delete.', 'Tap Share.')), /taps the one item/);
  assert.throws(() => checkScript(script('Tap the three dots.', MENU_INTRO, 'Tap Share.')), /menu line is retired/);
  assert.throws(() => checkScript(script('Tap Share.', MENU_INTRO)), /menu line is retired/);
  // A lesson still waiting for its re-film keeps the line until then (the recorder passes its slug); no other lesson may.
  assert.doesNotThrow(() => checkScript(script('Tap the three dots.', MENU_INTRO, 'Tap Share.'), [...MENU_LINE_PENDING][0]));
  assert.throws(() => checkScript(script('Tap the three dots.', MENU_INTRO, 'Tap Share.'), 'add-song'), /menu line is retired/);
  assert.throws(() => checkScript(script('Tap the three dots.', 'Tap the X to close this screen.')), /not close the menu/);
  const s = script('Tap Mates options.', 'Tap Invite.'); s.lines[0].menu = true;
  assert.doesNotThrow(() => checkScript(s));
  const again = script('Tap the three dots.', 'Tap Help.', 'Tap the three dots.', 'Then tap Send feedback.');
  assert.doesNotThrow(() => checkScript(again));
  const one = script('Tap the three dots.', 'Musicians get Edit contact.', 'Tap Edit contact.'); one.lines[0].menuOneItem = true;
  assert.doesNotThrow(() => checkScript(one));
  const tour = script('Tap the three dots.', "Here's what the menu holds."); tour.lines[1].menuTour = true;
  assert.doesNotThrow(() => checkScript(tour));
});
const TUT_DIR = path.join(import.meta.dirname, '../../docs/audit/2026-11-29-app-audit/samples/tutorials');
const saysMenuLine = (id) => { const f = path.join(TUT_DIR, id, 'script.json'); return fs.existsSync(f) && /explore the other options/i.test(fs.readFileSync(f, 'utf8')); };
test('TK-MENU every lesson in Help & tutorials follows the menu rule (lessons still to be re-filmed excepted)', () => {
  const bad = [];
  for (const id of fs.readdirSync(TUT_DIR)) {
    const f = path.join(TUT_DIR, id, 'script.json');
    if (!fs.existsSync(f)) continue;
    const s = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!s.retired) for (const b of menuRuleProblems(s.lines || [])) if (!(MENU_LINE_PENDING.has(id) && /menu line is retired/.test(b))) bad.push(id + ' ' + b);
  }
  assert.deepEqual(bad, []);
});
test('TK-MENU-PENDING a lesson leaves the pending list once its re-film drops the menu line (request 477)', () => {
  assert.deepEqual([...MENU_LINE_PENDING].filter((id) => !saysMenuLine(id)), [], 're-filmed: take these ids out of MENU_LINE_PENDING');
  assert.deepEqual(fs.readdirSync(TUT_DIR).filter((id) => saysMenuLine(id) && !MENU_LINE_PENDING.has(id)), [], 'a script says the retired menu line');
});

// TK-ALL (Dec 23): every lesson's saved script passes the kit's lint now, not only when it is next filmed (a reworded
// line at 18 words went unnoticed until the language review caught it).
test('TK-ALL every lesson in Help has a script.json that passes checkScript', async () => {
  const fs = await import('node:fs'), path = await import('node:path');
  const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..');
  const dir = path.join(root, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials');
  const help = fs.readFileSync(path.join(root, 'js', 'oot-help.js'), 'utf8');   // old drafts not in Help are skipped
  const bad = [];
  for (const id of fs.readdirSync(dir)) {
    const f = path.join(dir, id, 'script.json'); if (!fs.existsSync(f) || !help.includes("id: '" + id + "'")) continue;
    try { checkScript(JSON.parse(fs.readFileSync(f, 'utf8'))); } catch (e) {
      // Request 477: a lesson still to be re-filmed keeps the retired menu line until then (TK-MENU-PENDING).
      const left = Array.isArray(e.actual) ? e.actual.filter((x) => !(MENU_LINE_PENDING.has(id) && /menu line is retired/.test(x))) : null;
      if (!left || left.length) bad.push(id + ': ' + (left ? JSON.stringify(left) : e.message));
    }
  }
  assert.deepEqual(bad, []);
});

// SLOW-LINE (pay review, Dec 23): a short line said slowly must not lose its last words' caption at the 6 s cue cap.
import { captionCues, checkCaptions, T2 } from '../browser/tutorial-kit.mjs';
test('captionCues re-cuts a short but slowly said line by its measured word ends', () => {
  const text = 'Each share comes to $200. Sam gets $300, and Rosa gets $150 flat.';   // pay "sum": 66 characters
  // Measured word ends (pay af_bella words.json): "$150 flat" is said at 6.87–7.24 s.
  const ends = [0.33, 0.634, 0.892, 1.024, 1.809, 2.614, 2.839, 4.139, 4.495, 4.954, 5.269, 6.873, 7.24];
  const at = 10, end = at + 8.1;
  // Without word times: one cue, which the cut's cap ends at 6 s, before "$150 flat" is said.
  assert.equal(captionCues(text, at, end).length, 1);
  const cues = captionCues(text, at, end, ends);
  for (const c of cues) if (c.end - c.at > T2.CUE_MAX) c.end = c.at + T2.CUE_MAX;   // as cut2 does
  checkCaptions(cues);   // at most 2 rows of 42 characters, 1.5–6 s each
  assert.deepEqual(cues.map((c) => c.text), ['Each share comes to $200. Sam gets $300,', 'and Rosa gets $150 flat.']);
  assert.equal(cues[0].at, at); assert.equal(cues[1].at, cues[0].end);   // back to back, no gap
  // Every word is on screen while it is said: each word ends inside the cue that shows it.
  const words = text.split(' '); let k = 0;
  for (const c of cues) for (const w of c.text.split(/\s+/)) { assert.equal(w, words[k]); const t = at + ends[k++]; assert.ok(t > c.at && t <= c.end + 1e-9, `"${w}" said at ${t} s, cue ${c.at}–${c.end} s`); }
  assert.equal(k, words.length);
});
test('captionCues cuts a very slow line at word boundaries, every cue within the cap', () => {
  // A very slow line: no two consecutive rows fit in 6 s, so cues fall back to word boundaries inside a row.
  const text = 'Tap the gold plus, then wait for the whole band to answer.';
  const words = text.split(' '), ends = words.map((_, i) => 1.4 * (i + 1));   // 1.4 s a word, 15.4 s in all
  const cues = captionCues(text, 0, 16, ends);
  for (const c of cues) if (c.end - c.at > T2.CUE_MAX) c.end = c.at + T2.CUE_MAX;
  checkCaptions(cues);
  assert.equal(cues.map((c) => c.text.replace(/\n/g, ' ')).join(' '), text);
  let k = 0;
  for (const c of cues) for (const _ of c.text.split(/\s+/)) { const t = ends[k++]; assert.ok(t > c.at && t <= c.end + 1e-9); }
});
test('captionCues leaves a line that fits exactly as before', () => {
  const text = 'Each share comes to $200. Sam gets $300, and Rosa gets $150 flat.';
  const fast = [0.2, 0.4, 0.6, 0.7, 1.2, 1.6, 1.8, 2.6, 2.8, 3.1, 3.3, 4.2, 4.6];   // all said within 6 s
  assert.deepEqual(captionCues(text, 3, 10, fast), captionCues(text, 3, 10));
  // A long pause after the words (cue capped at 6 s) is not a lost word either.
  assert.deepEqual(captionCues(text, 3, 12, fast), captionCues(text, 3, 12));
  // Missing or mismatched word times: unchanged.
  assert.deepEqual(captionCues(text, 3, 12, [1, 2]), captionCues(text, 3, 12));
});

test('TK-SPLASH a section may not start with the app\'s opening screen up, or with its fade inside the 0.5 s pre-roll', () => {
  // Cancel-invite take-2 frame review (Dec 24): the gold opening screen showed at the start of Lee's section.
  assert.deepEqual(splashProblems([{ who: 'pat' }, { who: 'lee', splash: { up: false, ago: null } }, { who: 'pat', splash: { up: false, ago: 30000 } }]), []);
  assert.match(splashProblems([{ who: 'lee', splash: { up: true, ago: null } }])[0], /still up/);
  assert.match(splashProblems([{ who: 'lee', splash: { up: false, ago: 120 } }])[0], /only 120 ms/);
  assert.equal(splashProblems([{ who: 'lee', splash: { up: false, ago: SPLASH_PREROLL_MS } }]).length, 0);
  // A phone's first segment has no pre-roll in the cut (it starts once its start marker has gone): only "still up" counts.
  assert.deepEqual(splashProblems([{ who: 'lee', startMark: { kind: 'start' }, splash: { up: false, ago: 120 } }]), []);
  assert.equal(splashProblems([{ who: 'lee', startMark: { kind: 'start' }, splash: { up: true, ago: null } }]).length, 1);
});

// TAKE-QA (request 480): the take checks' rules, on made-up logs (the page side runs only while filming).
import { qaProblems, tapProblems, endHoldProblem, ringLateProblems } from '../browser/tutorial-qa.mjs';
test('TK-QA a fault fails a take only where the kept footage shows it, past its limit', () => {
  const s = {}, qa = { items: new Map(), whoOf: new WeakMap([[s, 'pat']]) };
  const plan = [{ who: 'pat', s: 10, e: 20 }, { who: 'sam', s: 5, e: 9 }, { who: 'pat', s: 30, e: 40 }];
  qa.items.set('1', { k: 'ring', a: 21, b: 29, s, info: 'off camera, between segments' });
  qa.items.set('2', { k: 'ring', a: 12, b: 12.05, s, info: 'a flicker under the limit' });
  qa.items.set('3', { k: 'clip', a: 31, b: 32, s, info: 'clipped' });
  qa.items.set('4', { k: 'dim', a: 33, b: 33.3, s, info: 'a short dim (a ring\'s own 0.26 s fade)' });
  qa.items.set('5', { k: 'swap', a: 19.9, b: 20.5, s, info: 'initials at the very end' });
  const got = qaProblems(qa, plan);
  assert.equal(got.length, 2, got.join('\n'));
  assert.match(got[0], /^D RING-CLIPPED pat at film 15\.0–16\.0 s/);   // second pat segment starts at film 10 + 4 = 14
  assert.match(got[1], /^C NOT-LOADED pat at film 9\.9–10\.0 s/);
});
test('TK-QA K a scene never opens with an off-camera tap\'s mark; M a one-frame jump fails a take', async () => {
  const { markProblems } = await import('../browser/tutorial-qa.mjs');
  const s = {}, qa = { items: new Map(), whoOf: new WeakMap([[s, 'sam']]) }, plan = [{ who: 'sam', s: 10, e: 20 }, { who: 'sam', s: 30, e: 40 }];
  qa.items.set('1', { k: 'mark', a: 15, b: 15.9, s, info: '' });      // a tap on camera
  qa.items.set('2', { k: 'mark', a: 25, b: 25.9, s, info: '' });      // off camera, long gone
  assert.deepEqual(markProblems(qa, plan), []);
  qa.items.set('3', { k: 'mark', a: 29.6, b: 30.5, s, info: '' });    // off camera, still up as the scene starts
  assert.equal(markProblems(qa, plan).length, 1); assert.match(markProblems(qa, plan)[0], /^K MARK-AT-START sam at film 10\.0 s/);
  const one = { items: new Map([['1', { k: 'jump', a: 31, b: 31.1, s, info: 'the page moves 140 px in one frame' }]]), whoOf: qa.whoOf };
  assert.match(qaProblems(one, plan)[0], /^M JUMP sam at film 11\.0/);
});
test('TK-QA K the picture check finds a gold tap ring round the last tap, and not a plain or gold-lit tab', async () => {
  const { tapMarkIn } = await import('../browser/tutorial-kit.mjs');
  const w = 412, h = 850, pic = (f) => { const a = Buffer.alloc(w * h * 3); for (let y = 700; y < h; y++) for (let x = 0; x < 120; x++) { const c = f(Math.hypot(x - 29, y - 815)); a.set(c, 3 * (y * w + x)); } return a; };
  const dark = [6, 14, 36];
  assert.equal(tapMarkIn(pic(() => dark), w, h, 29, 815), 0);
  assert.equal(tapMarkIn(pic((d) => (d < 20 ? [245, 197, 24] : dark)), w, h, 29, 815), 0, 'the tab lit gold');
  assert.ok(tapMarkIn(pic((d) => (d > 30 && d < 35 ? [170, 140, 40] : d <= 30 ? [80, 70, 34] : dark)), w, h, 29, 815) > 0, 'a fading mark, its left side off the screen');
});
test('TK-QA M the page part tells a lone jump from a glide and from a new screen after a tap', async () => {
  const { QA_PAGE } = await import('../browser/tutorial-qa.mjs');
  const from = QA_PAGE.indexOf('  var jp = new Map();'), to = QA_PAGE.indexOf('  requestAnimationFrame(jumpFrame);\n  var tick');
  assert.ok(from > 0 && to > from);
  const run = (ys, { ring = false, tapAt = null } = {}) => {
    const el = { scrollHeight: 900, clientHeight: 500, scrollTop: 0, parentElement: null }, log = []; let t = 0;
    const doc = { body: {}, getElementById: () => (ring ? { style: { borderColor: 'gold' } } : null), elementFromPoint: () => el };
    const step = new Function('document', 'window', 'log', 'now', 'innerWidth', 'innerHeight', 'requestAnimationFrame', 'JUMP', 'var seq = 0;' + QA_PAGE.slice(from, to) + 'return jumpFrame;')(doc, { __qaDownAt: tapAt }, log, () => t, 400, 800, () => {}, 20);
    for (const y of ys) { t += 1000; el.scrollTop = y; step(); }
    return log.length;
  };
  assert.equal(run([300, 300, 0, 0, 0]), 1, 'the overview\'s menu: foot to top in one frame');
  assert.equal(run([0, 0, 140, 140], { ring: true }), 1, 'the musicians\' song page, under a ring');
  assert.equal(run([0, 5, 30, 70, 105, 118, 120, 120]), 0, 'a glide');
  assert.equal(run([0, 1, 12, 40, 41]), 0, 'a short glide');
  assert.equal(run([300, 300, 0, 0], { tapAt: 2900 }), 0, 'a new screen just after a tap');
});
test('TK-QA F a tap named inside a line is judged against its own words', async () => {
  const { ownTapProblems, ownTapWarnings } = await import('../browser/tutorial-qa.mjs');
  assert.deepEqual(ownTapProblems([{ line: 'a', own: 0.18, word: 'the banner' }, { line: 'b', own: null, free: true }, { line: 'c', d: 0.1 }]), []);
  const late = ownTapProblems([{ line: 'gotit', own: 1.11, word: 'Got it' }]);
  assert.equal(ownTapWarnings([{ line: 'a', own: 0.18, word: 'x' }, { line: 'view', own: 0.39, word: 'tap a song' }, { line: 'gotit', own: 1.11, word: 'Got it' }]).length, 1, 'from 0.3 s a warning, from 0.5 s a fault');
  assert.equal(late.length, 1); assert.match(late[0], /^F TAP-OWN gotit: the tap on "Got it" lands 1\.11 s after/);
});
test('TK-QA taps land within 0.15 s of the last word; the hold after the words is 1.5–3 s', () => {
  assert.deepEqual(tapProblems([{ line: 'a', d: 0.1, ringUp: 2 }, { line: 'b', d: -0.15, ringUp: 2 }, { line: 'c', d: 0.9, ringUp: 2, free: true }]), []);
  const late = tapProblems([{ line: 'gig', d: 0.95, ringUp: 0.05 }]);
  assert.equal(late.length, 1); assert.match(late[0], /0\.95 s after.*ring it earlier/);
  assert.match(tapProblems([{ line: 'x', d: -0.4, ringUp: 2 }])[0], /0\.40 s before/);
  assert.equal(endHoldProblem(2.1), null);
  assert.match(endHoldProblem(0.93), /0\.93 s/);
  assert.match(endHoldProblem(3.2), /3\.20 s/);
  assert.match(endHoldProblem(null), /no speech/);
});

test('TK-QA G a line that rings something has its ring up by 0.5 s; S a stale frame after a save fails the take', () => {
  const s = {}, qa = { items: new Map(), whoOf: new WeakMap([[s, 'sam']]) };
  const dur = () => 3;
  // Book-gig review (Dec 27): Sam's Next gig card was ringed 2.4 s into the line about it.
  qa.items.set('1', { k: 'lit', a: 12.4, b: 16, s });
  const late = ringLateProblems(qa, [{ id: 'sees', who: 'sam', t: 10 }], dur);
  assert.equal(late.length, 1); assert.match(late[0], /G RING-LATE sees: .*2\.40 s into the line/);
  // Ringed as it starts (or carried on from the line before): fine. A line with no ring at all: fine.
  assert.deepEqual(ringLateProblems(qa, [{ id: 'a', who: 'sam', t: 12.2 }, { id: 'b', who: 'sam', t: 20 }], dur), []);
  qa.items.set('2', { k: 'stale', a: 30.15, b: 30.4, s, info: 'the screen from before the save still shows' });
  const st = qaProblems(qa, [{ who: 'sam', s: 25, e: 35 }]);
  assert.equal(st.length, 1); assert.match(st[0], /^S STALE-AFTER-SAVE/);
  assert.deepEqual(qaProblems(qa, [{ who: 'sam', s: 25, e: 30.12 }, { who: 'sam', s: 31, e: 35 }]), [], 'cut from the tap to the updated screen: nothing stale kept');
});

import { tapShifts, lateTapProblems, tellsTap, untimedTaps } from '../browser/tutorial-align.mjs';
import { noRingProblems } from '../browser/tutorial-qa.mjs';
test('TAP-ALIGN moves a tap line so its last word ends as the mark shows, never into the line beside it', () => {
  const timed = [{ id: 'a', at: 1 }, { id: 'b', at: 5 }, { id: 'c', at: 9 }], len = { a: 3, b: 3.9, c: 2 };
  const end = (c) => c.at + len[c.id];
  assert.deepEqual(tapShifts(timed, [{ line: 'a', mark: 4.2, word: 4, d: 0.2 }], end), { a: 0.2 });
  assert.deepEqual(tapShifts(timed, [{ line: 'b', mark: 9.1, word: 8.9, d: 0.2 }], end), { b: 0.05 });   // c starts at 9
  assert.deepEqual(tapShifts(timed, [{ line: 'c', mark: 10, word: 11, d: -1 }], end), {});   // too far to be a clock's drift
  assert.equal(lateTapProblems([{ line: 'open', mark: 97.27, word: 97.08, d: 0.18 }, { line: 'x', mark: 2, word: 1.9, d: 0.1 }]).length, 1);
});
test('Y LATE-TAP also judges a line whose tap the recorder did not time (fill-details, eight taps on a beat)', () => {
  const text = { type: 'Type the tempo, or tap the Tap button along with the beat.', tapping: 'Keep tapping on the beat. The number updates with each tap.', check: 'To watch it before you save, you can tap Check it.' };
  assert.deepEqual(Object.keys(text).filter((k) => tellsTap(text[k])), ['type', 'check']);
  assert.ok(tellsTap('To check the tempo, Sam taps Harbor Lights.') && !tellsTap('Tap Songs. The list opens.'));
  const len = { type: 3.14, tapping: 2.9, check: 3 }, film = (at) => [{ id: 'type', at }, { id: 'tapping', at: 48.26 }, { id: 'check', at: 60 }];
  const end = (c) => c.at + len[c.id], presses = [47.85, 48.47, 49.1, 49.72];
  const judge = (timed, pr) => { const got = untimedTaps(timed, new Set(), pr, (id) => text[id], end); return { got, bad: lateTapProblems(got.filter((x) => x.line === 'type').map((x) => { const word = end(timed[0]); return { line: x.line, mark: 47.73, word, d: 47.73 - word }; })) }; };
  const before = judge(film(44.949), presses), after = judge(film(44.649), presses);
  assert.deepEqual(before.got, [{ line: 'type', t: 47.85, untimed: true }]);   // check: nothing was pressed
  assert.equal(before.bad.length, 1); assert.match(before.bad[0], /type at film 47.73 s: its mark shows 0.36 s before/);
  assert.equal(after.bad.length, 0);
  assert.deepEqual(untimedTaps(film(44.949), new Set(['type']), presses, (id) => text[id], end), []);   // already timed
  assert.deepEqual(judge(film(44.949), null).got.map((x) => x.line), ['type', 'check']);   // no press log: the film is looked at
});
test('Z NO-RING lists a line said for over 3 s with nothing ringed, not the opening line, Next or an excused one', () => {
  const s = {}, qa = { whoOf: new Map([[s, 'pat']]), items: new Map([[1, { k: 'lit', s, a: 5, b: 8.5 }], [2, { k: 'lit', s, a: 20.2, b: 24 }]]) };
  const cues = [['hook', 0], ['ringed', 5], ['bare', 10], ['late', 20], ['next', 30]].map(([id, t]) => ({ id, t, who: 'pat' }));
  const got = (ok) => noRingProblems(qa, cues, () => 4, (id) => (id === 'next' ? 'Next: X.' : id), ok);
  assert.deepEqual(got({}).map((x) => x.split(':')[0]), ['Z NO-RING bare']);
  assert.deepEqual(got({ bare: 'on purpose' }), []);
});
test('NAME-BREAK a caption never breaks inside a name or "but can\'t"', () => {
  for (const [t, whole] of [['Say Jo is leaving Harbor Street Band. From Home, tap Mates.', /From Home/], ["Pat can still read this chat with Jo, but can't send new messages.", /but can't/], ["To open the band's messages, tap Band Chat.", /Band Chat/]]) assert.ok(captionCues(t, 0, 5).some((c) => c.text.split('\n').some((l) => whole.test(l))), t);
  for (const [t, lb] of [["To make Sam's invitation link, tap Create invitation link.", 'Create invitation link'], ['New to the app, Sam taps Create an account and join.', 'Create an account and join']]) assert.ok(captionCues(t, 0, 5, null, [lb]).some((c) => c.text.split('\n').some((l) => l.includes(lb))), t);
  assert.ok(captionCues("To open the band's messages, tap Band Chat.", 0, 5).every((c) => !/\u00a0/.test(c.text)));
});

import { ringBriefWarnings } from '../browser/tutorial-qa.mjs';
test('W RING-BRIEF counts a ring that follows its field as one ring, and still lists one that jumps elsewhere', () => {
  const s = {}, sp = (a, b, box) => ({ k: 'span', s, a, b, info: `the ring at ${box} px)` });
  const of = (...xs) => ringBriefWarnings({ whoOf: new Map([[s, 'pat']]), items: new Map(xs.map((x, i) => [i, x])) }, [{ who: 'pat', s: 0, e: 20 }]);
  assert.equal(of(sp(1, 1.4, '27,258 (358×68'), sp(1.42, 4, '27,250 (358×60')).length, 0);
  assert.equal(of(sp(1, 1.4, '27,258 (358×68'), sp(1.42, 4, '27,500 (358×60')).length, 1);
});

test('ROW-BALANCE a caption shares its words out evenly, with no lone short word on a row', () => {
  const rows = (t, labels) => captionCues(t, 0, 5.4, null, labels).map((c) => c.text.split('\n'));
  const got = rows("A canceled gig stays on the band's calendar, marked Canceled, and the band is told.", ['Cancel gig']);
  assert.deepEqual(got, [['A canceled gig stays', "on the band's calendar,"], ['marked Canceled, and', 'the band is told.']]);
  assert.deepEqual(rows('Next: Find a rehearsal date everyone can make.'), [['Next:', 'Find a rehearsal date everyone can make.']]);
  assert.deepEqual(rows("Pending means the musician hasn't joined yet."), [['Pending means the musician', "hasn't joined yet."]]);
  assert.ok(rows('Load-in is 6:00 PM and the show is 8:00 PM, at the Lantern Room.').flat().some((r) => /8:00 PM,/.test(r)));
  for (const c of [...got, ...rows('New to the app, Sam taps Create an account and join.', ['Create an account and join'])]) assert.ok(c.length <= 2 && c.every((r) => r.length <= 42 && /\s/.test(r)), c.join(' / '));
});

test('CUE-SENTENCE a caption cue ends at the full stop, not a few words into the next sentence', () => {
  const cues = (t, labels) => captionCues(t, 0, 5.4, null, labels).map((c) => c.text.replace(/\n/g, ' '));
  assert.deepEqual(cues("Published revision 2 is chosen. Working draft shows changes you haven't sent.", ['Published revision 2', 'Working draft']),
    ['Published revision 2 is chosen.', "Working draft shows changes you haven't sent."]);
  assert.deepEqual(cues('Every musician sets their own profile photo. Song art arrives by itself, and Chat shows the flyers your band shares.')[0], 'Every musician sets their own profile photo.');
});

// FAILED-KEEP (Dec 29): a take stopped by a fault in allQuotedChecked (here F, tap timing) still fails, and first leaves
// a cut.json a re-cut can use, marked failed, with the cues, segments, taps and the pages' ring log.
test('FAILED-KEEP a failing F still fails the run and leaves a usable cut.json marked failed', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const { keepOnFault, keepFailed, restoreFailed } = await import('../browser/tutorial-kit.mjs');
  const { qaProblems, tapProblems } = await import('../browser/tutorial-qa.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-failkeep-'));
  const vid = path.join(dir, 'raw-pat.webm'); fs.writeFileSync(vid, 'footage');
  const phone = { t0: 0 }, whoOf = new WeakMap([[phone, 'pat']]);
  const items = new Map([['1', { k: 'lit', s: phone, a: 1, b: 3, x: 10, y: 10, w: 50, h: 20 }]]);
  const L = { slug: 'demo-lesson', __qaC: { items, whoOf }, __noRing: { n1: 'why' }, __tapRaw: [{ who: 'pat', t: 2.5, line: 'l1', free: false }] };
  const tapTimes = [{ line: 'l1', d: 0.21, ringUp: 1, free: false }];
  const cues = [{ id: 'l1', who: 'pat', t: 1 }], segs = [{ who: 'pat', s: 0.5, e: 4 }];
  const F = () => assert.deepEqual(tapProblems(tapTimes).length ? ['F TAP-TIME l1'] : [], [], "TAKE-QA F: every narrated tap lands within 0.15 s of its line's last word");
  assert.throws(() => keepOnFault(F, (e) => keepFailed(L, { pat: vid }, { cues, segs, tapRaw: L.__tapRaw, tapTimes }, e, dir)), /^AssertionError|TAKE-QA F:/);
  const kept = JSON.parse(fs.readFileSync(path.join(dir, 'demo-lesson', 'cut.json'), 'utf8'));
  assert.equal(kept.failed, true);
  assert.match(kept.fault, /^TAKE-QA F:/);
  assert.deepEqual(kept.cues, cues); assert.deepEqual(kept.segs, segs); assert.deepEqual(kept.tapTimes, tapTimes);
  assert.equal(kept.src.pat, vid);
  assert.equal(kept.qa.length, 1); assert.equal(kept.qa[0].who, 'pat');
  // Put back for a re-cut: the ring log reads as it did (the same checks find the same things).
  const L2 = { slug: 'demo-lesson' }; restoreFailed(L2, kept);
  assert.deepEqual(qaProblems(L2.__qaC, segs.map((g) => ({ ...g, off: 0 }))), qaProblems(L.__qaC, segs.map((g) => ({ ...g, off: 0 }))));
  assert.deepEqual(L2.__refTaps, tapTimes); assert.deepEqual(L2.__noRing, { n1: 'why' });
  // A run that passes keeps nothing.
  const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-failkeep-')); let kept2 = false;
  assert.equal(keepOnFault(() => 7, () => { kept2 = true; }), 7); assert.equal(kept2, false);
  fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(d2, { recursive: true, force: true });
});

import { lateAnswersIn, phoneAnswered, PHONE_ANSWERS, withNext } from '../browser/tutorial-flash.mjs';
test('L TAP-NO-ANSWER times the first answer, a redrawn part of the screen too, and still lists a tap left unanswered', () => {
  // Made-up films, 32 × 66 grey, 30 frames a second, a tap at 1 s. A "screen" is fixed blocks from a seed.
  const W = 32, H = 66, noise = (s) => { let x = s; return () => (x = (x * 1103515245 + 12345) % 2147483648) / 2147483648; };
  const screen = (seed) => { const r = noise(seed), o = new Uint8Array(W * H); for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const v = 40 + Math.floor(r() * 60); for (const k of [0, 1, W, W + 1]) o[y * W + x + k] = v; } return o; };
  const from = (a, b, y0) => a.map((v, k) => (Math.floor(k / W) >= y0 ? b[k] : v));   // b from row y0 down
  const mark = (a) => a.map((v, k) => { const x = k % W, y = Math.floor(k / W); return x >= 20 && x < 25 && y >= 22 && y < 27 ? 200 : Math.round(v * 1.3); });   // the tap's mark, the dim lifting
  const A = screen(7), B = screen(99), part = from(A, B, 44);
  const film = (steps) => ({ fps: 30, fr: (i) => { let f = A; for (const [t, x] of steps) if (i / 30 >= t) f = x; return f; } });
  const got = (...steps) => lateAnswersIn(film(steps), [{ t: 1, line: 'phone' }]);
  assert.deepEqual(got([1, mark(A)], [1.4, part], [2.43, B]), []);   // a third of the screen answers at 0.4 s, the rest scrolls later
  assert.match(got([1, mark(A)], [2.43, B]).join(), /phone at 1.00 s: the screen only answers the tap 1.43 s later/);   // only the mark until then
  assert.match(got([1, mark(A)], [2.43, part]).join(), /1.43 s later/);   // a late answer in part of the screen is late too
  assert.deepEqual(got([1, mark(A)], [1.4, B]), []);
  assert.deepEqual(got([1, mark(A)]), []);   // nothing big ever changes (a toggle): not judged, as before
  // Whose change it is (lyrics-timing, Dec 29): the next ring redraws parts of a screen, and the next tap answers itself.
  const at = (next, ring, ...steps) => lateAnswersIn(film(steps), [{ t: 1, line: 'pause', next, ring }]);
  // A ring on faint buttons: their parts change (a quarter of the screen's), the whole screen's figure stays low.
  const faint = (a) => a.map((v, k) => (Math.floor(k / W) >= 48 ? 40 + Math.round((v - 40) / 2) : v)), F = faint(A), ringed = from(F, faint(B), 48);
  const onF = (ring, t) => lateAnswersIn({ fps: 30, fr: (i) => (i / 30 >= t ? ringed : i / 30 >= 1 ? mark(F) : F) }, [{ t: 1, line: 'pause', ring }]);
  assert.match(onF(undefined, 3.36).join(), /2.3[67] s later/);   // as listed before the ring was known
  assert.deepEqual(onF(3.36, 3.36), []);   // Pause: only the next ring's own parts, 2.36 s on
  assert.deepEqual(at(3.2, undefined, [1, mark(A)], [3.3, B]), []);   // Play: the next tap's own answer
  assert.match(at(undefined, 2.6, [1, mark(A)], [2.43, part]).join(), /pause at 1.00 s: .* 1.43 s later/);   // late, before the next ring
  assert.match(at(undefined, 2.43, [1, mark(A)], [2.43, B]).join(), /1.43 s later/);   // a whole new screen as the ring goes up is still late
  assert.match(at(3.2, undefined, [1, mark(A)], [2.43, B]).join(), /1.43 s later/);   // late, before the next tap
  assert.deepEqual(withNext([{ t: 1, line: 'a' }], [1.02, 0.5, 3.2, 4], [0.4, 3.36]), [{ t: 1, line: 'a', next: 3.2, ring: 3.36 }]);
  // PHONE_ANSWERS (Dec 30): stage-mode's "Choose a file" alone, and only up to 1 s after "pick the lyrics file" ends.
  assert.deepEqual(Object.entries(PHONE_ANSWERS).map(([k, v]) => [k, Object.keys(v)]), [['stage-mode', ['file']]]);
  const said = (id, w) => (id === 'pick' && w === 'pick the lyrics file' ? 2.6 : null), ph = (slug, line, ...steps) => lateAnswersIn(film(steps), phoneAnswered(slug, [{ t: 1, line }], said));
  assert.deepEqual(ph('stage-mode', 'file', [1, mark(A)], [3.5, B]), []);   // 2.5 s after the tap, 0.9 s after the words
  assert.match(ph('stage-mode', 'file', [1, mark(A)], [3.8, B]).join(), /file at 1.00 s: the screen only answers the tap 2.80 s later/);   // past its ceiling
  assert.match(ph('stage-mode', 'file', [1, mark(A)]).join(), /nothing answers it by its ceiling, 3.60 s/);
  assert.match(ph('stage-mode', 'import', [1, mark(A)], [3.5, B]).join(), /import at 1.00 s: .* 2.50 s later/);   // any other tap of the lesson
  assert.match(ph('play-along', 'file', [1, mark(A)], [3.5, B]).join(), /2.50 s later/);   // any other lesson
  assert.match(lateAnswersIn(film([[1, mark(A)], [3.5, B]]), phoneAnswered('stage-mode', [{ t: 1, line: 'file' }], () => null)).join(), /2.50 s later/);   // the words gone from the line: no exception
});

// ROLL-LENGTH (notifications take, Dec 29): a recording closed without its length written is measured from its frames.
test('ROLL-LENGTH a recording with no length in its header is measured, and a short one still fails', async () => {
  const { videoSeconds } = await import('../browser/tutorial-roll.mjs');
  const { execFileSync } = await import('node:child_process'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-roll-')), f = path.join(d, 'live.webm'), whole = path.join(d, 'whole.webm');
  try {
    const src = ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=gray:s=64x64:r=10:d=4', '-c:v', 'libvpx'];
    execFileSync('ffmpeg', [...src, whole]); fs.writeFileSync(f, execFileSync('ffmpeg', [...src, '-f', 'webm', '-'], { maxBuffer: 1 << 26 }));   // to a pipe: no length can be written back
    assert.match(String(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])), /N\/A/);
    for (const x of [f, whole]) assert.ok(Math.abs(videoSeconds(x) - 4) < 0.25, x + ' ' + videoSeconds(x));
    assert.ok(!(videoSeconds(f) > 6 - 1.5), 'a phone open 6 s would still be found short');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});

// SOFT-FRAMES (find-your-way timing review, Dec 29): the recorder's coarse whole pictures are left out of the cut.
test('TK-SOFT a blurred frame between two sharp ones is left out; a real change of screen stays', async () => {
  const { softIn, withoutSoft } = await import('../browser/tutorial-soft.mjs');
  assert.deepEqual(softIn([9, 9, 9, 6, 6.5, 9, 9, 9, 9], [3]), [3, 4], 'both soft frames after a whole new picture');
  assert.deepEqual(softIn([9, 9, 9, 8.9, 9, 9, 9], [3]), [], 'a whole new picture as sharp as the one before stays');
  assert.deepEqual(softIn([9, 9, 9, 3, 3, 3, 3, 3, 3, 3, 3, 3], [3]), [], 'a plainer screen that stays is a change, not a blur');
  assert.equal(withoutSoft([5.12, 40], 0, 10), "select='not(between(t,5.101,5.139))',");
  assert.equal(withoutSoft([5.12], 5.1, 10), '', 'a section keeps its first frame');
});
test('SECTION-TIME sections add up to the clock: none starts more than half a frame off, however many there are', async () => {
  const { sectionFrames } = await import('../browser/tutorial-kit.mjs');
  let off = 0, frames = 0;
  for (let i = 0; i < 40; i++) { const len = 1.7 + (i * 0.413) % 9; frames += sectionFrames(off, len); off += len; assert.ok(Math.abs(frames / 30 - off) <= 0.5 / 30 + 1e-9, `section ${i}`); }
});
test('NOTE-CLEAR a tap may be made while the app\'s note shows only when its target is well clear of it', async () => {
  const { clearOfNote, NOTE_GAP } = await import('../browser/tutorial-kit.mjs'), note = { y: 8, height: 60 };
  assert.ok(clearOfNote({ y: 68 + NOTE_GAP, height: 40 }, note));
  assert.ok(!clearOfNote({ y: 67 + NOTE_GAP, height: 40 }, note), 'too near under it');
  assert.ok(!clearOfNote({ y: 20, height: 20 }, note), 'behind it');
  assert.ok(clearOfNote({ y: 700, height: 20 }, { y: 744, height: 60 }), 'above a note at the bottom');
  assert.ok(!clearOfNote({ y: 730, height: 20 }, { y: 744, height: 60 }));
  assert.ok(!clearOfNote(null, note));
});
test('TK-SOFT the cut keeps its length, and every other picture its place, so the sound stays in step', async () => {
  const { withoutSoft } = await import('../browser/tutorial-soft.mjs');
  const { execFileSync } = await import('node:child_process'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tk-soft-')), src = path.join(dir, 'src.mp4');
  try {
    // 8 s at the recorder's 25 frames a second; each frame's brightness says which frame it is (a white flash at 6 s).
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', "color=black:s=16x16:r=25:d=8,format=gray,geq=lum='if(between(N,150,152),255,mod(N,100))'", '-c:v', 'libx264', '-qp', '0', src]);
    // As the kit cuts a section: the narration is laid on afterwards by the clock, so a picture that kept its place is in step.
    const cut = (soft) => [...execFileSync('ffmpeg', ['-v', 'error', '-ss', '1.3', '-to', '7.1', '-i', src, '-vf', `${withoutSoft(soft, 1.3, 7.1)}fps=30,scale=1:1,format=gray`, '-f', 'rawvideo', '-'], { maxBuffer: 1 << 24 })];
    const plain = cut([]), kept = cut([5.12, 5.16]);
    assert.equal(kept.length, plain.length, 'not a frame longer or shorter');
    const moved = plain.map((x, i) => (kept[i] === x ? null : i)).filter((i) => i != null);
    assert.ok(moved.length >= 2 && moved.length <= 4, 'only the blurred moment differs: ' + moved.join(' '));
    assert.ok(moved.every((i) => Math.abs(i / 30 + 1.3 - 5.15) < 0.08), 'and it is at 5.12 s');
    assert.ok(kept.findIndex((x) => x > 200) > 0 && kept.findIndex((x) => x > 200) === plain.findIndex((x) => x > 200), 'the flash after it is on the same frame');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

// QUIET-PLAN (Dec 29): the report finds, from line times and word ends alone, the quiet that TS-QUIET-AUDIO later
// measured in the sound of pay-me take 5 (ff974f1a): 3.69 s at 57.4–61.1 s and 3.54 s at 75.4–79.0 s.
test('QUIET-PLAN finds pay-me take 5\'s two quiet stretches from its line times', () => {
  const take5 = [['hook', 0.752, 3.977], ['hook2', 5.675, 1.364], ['dots', 9.502, 2.934], ['open', 15.727, 0.911], ['type', 18.997, 3.319],
    ['type2', 23.454, 2.806], ['prefer', 27.311, 3.73], ['prefer3', 33.281, 1.054], ['save', 35.145, 4.829], ['saved', 41.515, 2.429],
    ['pat', 47.064, 4.732], ['patsam', 54.263, 3.122], ['patsettle', 61.097, 1.061], ['patvenmo', 64.85, 4.795], ['patyes', 72.493, 2.979],
    ['patnever', 78.921, 3.808], ['next', 84.7, 1.878]];
  const ends = Object.fromEntries(take5.map(([id, , e]) => [id, e]));
  const timed = take5.map(([id, at]) => ({ id, at })), sp = (id) => ends[id];
  // The two the sound measured, within 0.1 s of their measured lengths (the estimate ran 0.07 s long and 0.04 s short).
  const g = Object.fromEntries(quietGaps(timed, sp, 88.633).gaps.map((x) => [x.after, x.len]));
  assert.ok(Math.abs(g.patsam - 3.69) < 0.1 && Math.abs(g.patyes - 3.54) < 0.1, JSON.stringify(g));
  // Flagged at 3.2 s: those two, and the near miss after "dots" (3.3 s: under the limit in the sound, inside the margin).
  assert.deepEqual(quietGaps(timed, sp, 88.633).over.map((g) => `${g.after}>${g.before}`), ['dots>open', 'patsam>patsettle', 'patyes>patnever']);
  assert.equal(QUIET_WARN, 3.2);
});
test('QUIET-PLAN lays lines onto film time as the cut does (segments in order, each phone\'s own clock)', () => {
  const segs = [{ who: 'sam', s: 10, e: 20 }, { who: 'pat', s: 50, e: 60 }];
  const cues = [{ id: 'a', who: 'sam', t: 12 }, { id: 'b', who: 'pat', t: 51 }, { id: 'x', who: 'pat', t: 40 }, { id: 'y', who: 'sam', t: null }];
  assert.deepEqual(layCues(segs, cues), { timed: [{ id: 'a', at: 2 }, { id: 'b', at: 11 }], end: 20 });
  const { gaps } = quietGaps([{ id: 'a', at: 2 }, { id: 'b', at: 11 }], () => 1, 20);
  assert.deepEqual(gaps.map((g) => +g.len.toFixed(2)), [8.05, 8]);   // a's end to b, and b's end to the video's end
});

// HAND-SHIFT (Dec 29): the kit refuses R.earlyNextTap without a note that the shift was measured with TAP_EARLY on.
// This finds such calls before a take starts. Recorders of other lanes not yet checked wait here by file and count;
// the list only shrinks.
const SHIFT_PENDING = { 'tutorial-bandlook.browser.test.mjs': 2, 'tutorial-bookgig.browser.test.mjs': 1, 'tutorial-chat.browser.test.mjs': 1,
  'tutorial-overview.browser.test.mjs': 2, 'tutorial-removemember.browser.test.mjs': 1 };
test('HAND-SHIFT every earlyNextTap says it was measured with TAP_EARLY on', async () => {
  const fs = await import('node:fs'), path = await import('node:path'), url = await import('node:url');
  const dir = path.join(path.dirname(url.fileURLToPath(import.meta.url)), '..', 'browser'), bad = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.browser.test.mjs')).sort()) {
    const n = [...fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/earlyNextTap\(([^)]*)\)/g)].filter((m) => !/TAP_EARLY/.test(m[1])).length;
    if (n && SHIFT_PENDING[f] !== n) bad.push(`${f}: ${n} untagged`);
  }
  assert.deepEqual(bad, []);
});

import { ringLostProblems } from '../browser/tutorial-qa.mjs';
// Z RING-LOST (timing review of add-song 709bf905, Dec 30): "It's in Songs now…" asked for a ring on its song, none
// showed, and every check passed (Z NO-RING allows 3 s unringed; the line was 2.9 s).
test('Z RING-LOST: a ring asked for and never shown fails; one up to its words end, or taken away, passes', () => {
  const pat = {}, qa = (lit) => ({ whoOf: new Map([[pat, 'pat']]), items: new Map(lit.map(([a, b], i) => ['k' + i, { k: 'lit', a, b, s: pat }])) });
  const cues = [{ id: 'result', who: 'pat', t: 10 }], spoken = () => 2.9;
  assert.equal(ringLostProblems(qa([]), [{ s: pat, t: 10.05 }], cues, spoken).length, 1, 'never shown: fails');
  assert.match(ringLostProblems(qa([]), [{ s: pat, t: 10.05 }], cues, spoken)[0], /^Z RING-LOST pat result: the ring asked at 10\.1 s is up 0\.0 of 2\.5 s/);
  assert.deepEqual(ringLostProblems(qa([[10.1, 13]]), [{ s: pat, t: 10.05 }], cues, spoken), [], 'up to the words end: passes');
  assert.equal(ringLostProblems(qa([[10.1, 11]]), [{ s: pat, t: 10.05 }], cues, spoken).length, 1, 'gone 1.9 s before the words end: fails');
  assert.deepEqual(ringLostProblems(qa([[10.1, 11]]), [{ s: pat, t: 10.05 }, { s: pat, t: 11, off: true }], cues, spoken), [], 'taken away on purpose: passes');
  assert.deepEqual(ringLostProblems(qa([[9.6, 13]]), [{ s: pat, t: 9.5 }], cues, spoken), [], 'put up just before its line: passes');
});

test('TAP-UNDER a tap under a screen that flashes along its top is timed by its own mark, only where a lesson asks', async (t) => {
  const { tapMark } = await import('../browser/tutorial-align.mjs');
  const { execFileSync } = await import('node:child_process');
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tapunder-')), f = path.join(dir, 'a.mp4');
  // A box at the top lights at 0.7 s; the tap's own change, lower down, is at 1.0 s.
  try { execFileSync('ffmpeg', ['-loglevel', 'error', '-f', 'lavfi', '-i', "color=c=black:s=824x1780:r=30:d=2,drawbox=x=20:y=95:w=70:h=70:color=white:t=fill:enable='gte(t,0.7)',drawbox=x=100:y=900:w=600:h=120:color=white:t=fill:enable='gte(t,1)'", '-pix_fmt', 'yuv420p', f]); }
  catch (e) { if (e.code === 'ENOENT') { t.skip('no ffmpeg here'); return; } throw e; }
  try {
    assert.ok(Math.abs(tapMark(f, 1) - 0.7) < 0.05, 'as before, any change counts');
    assert.ok(Math.abs(tapMark(f, 1, { under: 190 }) - 1) < 0.05, 'below the boxes: the tap');
  } finally { fs.rmSync(dir, { recursive: true }); }
});

// Z RING-ON-FILM (Dec 30): a ring on film is gold on all four sides; a list card's gold underline alone is not a ring.
test('RING-ON-FILM: edgeLit sees a gold ring and not a card underline; filmBox maps page px to the film', async () => {
  const { edgeLit, filmBox } = await import('../browser/tutorial-ringfilm.mjs');
  const W = 200, H = 120, px = new Uint8Array(W * H * 3).fill(20);
  const put = (x, y) => { const k = (y * W + x) * 3; px[k] = 245; px[k + 1] = 197; px[k + 2] = 24; };
  const box = { x: 40, y: 30, w: 120, h: 60 };
  for (let x = 30; x < 170; x++) for (let d = 0; d < 6; d++) put(x, 22 + d);   // top, drawn 8 px out (the ring's padding)
  for (let x = 30; x < 170; x++) for (let d = 0; d < 6; d++) put(x, 94 + d);   // bottom
  assert.equal(edgeLit(px, W, H, box) < 0.5, true, 'top and bottom only: not a ring');
  for (let y = 22; y < 100; y++) for (let d = 0; d < 6; d++) { put(32 + d, y); put(162 + d, y); }
  assert.equal(edgeLit(px, W, H, box), 1, 'all four sides: a ring');
  assert.deepEqual(filmBox('the ring at 4,622 (404×52 px)'), { x: 8, y: 1324, w: 808, h: 104 });
});

test('TK-TOAST-HELD the note must stay 0.3 s past its words, judged on the clock, not on when the check looks', () => {
  const wordsEnd = 100000;
  // A late look (the check ran 0.9 s after the words) at a note that stayed 0.47 s: held (it used to fail, take of Dec 30).
  assert.equal(toastHeldProblem({ leftAt: wordsEnd + 470, wordsEnd }), null);
  // Still up when the check looked: held.
  assert.equal(toastHeldProblem({ leftAt: null, wordsEnd }), null);
  // Exactly 0.3 s: held.
  assert.equal(toastHeldProblem({ leftAt: wordsEnd + 300, wordsEnd }), null);
  // Left 0.2 s after the words: fails, however soon the check runs.
  assert.match(toastHeldProblem({ leftAt: wordsEnd + 200, wordsEnd }), /^left 0\.20 s after the words ended/);
  // Left before the words ended: fails.
  assert.match(toastHeldProblem({ leftAt: wordsEnd - 400, wordsEnd }), /^left -0\.40 s/);
});
