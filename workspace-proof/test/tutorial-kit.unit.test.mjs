// The tutorial kit's script lint (checkScript): the rules a lesson's script.json must follow before it is filmed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarUnqualified, checkScript, closeXWrong, splashProblems, SPLASH_PREROLL_MS } from '../browser/tutorial-kit.mjs';

const script = (...texts) => ({ lines: texts.map((text, i) => ({ id: 'l' + i, who: 'pat', text })) });

test('TK-CAL "calendar" must say which: the tab by name passes, a bare lowercase calendar fails', () => {
  // The app's tab, capitalised and used as the tab.
  assert.equal(calendarUnqualified('Tap Calendar.'), false);
  assert.equal(calendarUnqualified('Calendar at the bottom shows every gig.'), false);
  assert.equal(calendarUnqualified('Open the Calendar tab.'), false);
  // Qualified.
  assert.equal(calendarUnqualified("The band app's Calendar has it."), false);
  assert.equal(calendarUnqualified("Save it to your phone's native calendar."), false);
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

// HARD RULE (the bandleader, request 317): open the menu, say MENU_INTRO over it (never list the options), then tap one item.
import { MENU_INTRO, menuRuleProblems } from '../browser/tutorial-kit.mjs';
import fs from 'node:fs';
import path from 'node:path';
test('TK-MENU opening a menu: the next line is the menu line, then one tap; listing options fails', () => {
  assert.doesNotThrow(() => checkScript(script('To share it, tap the three dots.', MENU_INTRO, 'Tap Share.')));
  assert.throws(() => checkScript(script('Tap the three dots.', 'It can rename, reorder, share or delete.', 'Tap Share.')), /must be exactly/);
  assert.throws(() => checkScript(script('Tap the three dots.', MENU_INTRO, 'Share sends it.')), /taps the one item/);
  assert.throws(() => checkScript(script('Tap Share.', MENU_INTRO)), /right after the line that opens/);
  const s = script('Tap Mates options.', MENU_INTRO, 'Tap Invite.'); s.lines[0].menu = true;
  assert.doesNotThrow(() => checkScript(s));
});
test('TK-MENU-ONCE the menu line is said once per video; a menu opened again goes straight to the tap (request 345)', () => {
  const twice = script('Tap the three dots.', MENU_INTRO, 'Tap Help.', 'Tap the three dots.', MENU_INTRO, 'Tap Send feedback.');
  twice.lines[3].menuAgain = true;
  assert.throws(() => checkScript(twice), /already said in this video/);
  const once = script('Tap the three dots.', MENU_INTRO, 'Tap Help.', 'Tap the three dots.', 'Then tap Send feedback.');
  once.lines[3].menuAgain = true;
  assert.doesNotThrow(() => checkScript(once));
  const first = script('Tap the three dots.', 'Then tap Send feedback.'); first.lines[0].menuAgain = true;
  assert.throws(() => checkScript(first), /only for a menu opened after/);
});
test('TK-MENU every lesson in Help & tutorials follows the menu rule', () => {
  const dir = path.join(import.meta.dirname, '../../docs/audit/2026-11-29-app-audit/samples/tutorials');
  const bad = [];
  for (const id of fs.readdirSync(dir)) {
    const f = path.join(dir, id, 'script.json');
    if (!fs.existsSync(f)) continue;
    const s = JSON.parse(fs.readFileSync(f, 'utf8'));
    if (!s.retired) for (const b of menuRuleProblems(s.lines || [])) bad.push(id + ' ' + b);
  }
  assert.deepEqual(bad, []);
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
    try { checkScript(JSON.parse(fs.readFileSync(f, 'utf8'))); } catch (e) { bad.push(id + ': ' + (e.actual ? JSON.stringify(e.actual) : e.message)); }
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
