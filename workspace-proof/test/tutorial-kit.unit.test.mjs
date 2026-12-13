// The tutorial kit's script lint (checkScript): the rules a lesson's script.json must follow before it is filmed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarUnqualified, checkScript } from '../browser/tutorial-kit.mjs';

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
