// The tutorial kit's script lint (checkScript): the rules a lesson's script.json must follow before it is filmed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarUnqualified, checkScript, closeXWrong } from '../browser/tutorial-kit.mjs';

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
