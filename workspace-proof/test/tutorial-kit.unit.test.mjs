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
