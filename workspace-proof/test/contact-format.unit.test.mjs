// CONTACT-FORMAT unit test (bandleader's Galaxy review, Dec 10): US phone numbers formatted as typed and when saved,
// other numbers left alone, tel:/sms: digits, and a dictated email cleaned back into an address (js/oot-contact-format.js).
// No shortcuts: the module the app loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const F = require('../../js/oot-contact-format.js');

test('CF-U1 the saved and shown form of a phone number', () => {
  const table = [
    ['5555550142', '(555) 555-0142'], ['555-555-0142', '(555) 555-0142'], ['555.555.0142', '(555) 555-0142'],
    ['(555)555-0142', '(555) 555-0142'], ['15555550142', '(555) 555-0142'], ['1 (555) 555-0142', '(555) 555-0142'],
    ['555-0100', '555-0100'], ['5550100', '555-0100'],
    ['+44 20 7946 0000', '+44 20 7946 0000'], ['555-555-0142 ext 4', '555-555-0142 ext 4'],
    ['25555550142', '25555550142'], ['12345', '12345'], ['(555) 55', '55555'], ['', ''], [null, ''], ['  5555550142 ', '(555) 555-0142']
  ];
  for (const [inp, out] of table) assert.equal(F.formatPhone(inp), out, String(inp));
});

test('CF-U2 formatting as you type, and the cursor after the same digit', () => {
  const typed = '5555550142';
  const steps = [];
  let v = '';
  for (const ch of typed) { v = F.phoneAsYouType(v + ch); steps.push(v); }
  assert.deepEqual(steps, ['5', '55', '555', '(555) 5', '(555) 55', '(555) 555', '(555) 555-0', '(555) 555-01', '(555) 555-014', '(555) 555-0142']);
  assert.equal(F.phoneAsYouType('15555550142'), '1 (555) 555-0142');
  // PHONE-FORMAT-FLIP (contacts take-2 review): a 7-digit local number typed with its dash never shows as an area code.
  { let v = ''; const seen = []; for (const ch of '555-0142') { v = F.phoneAsYouType(v + ch); seen.push(v); }
    assert.deepEqual(seen, ['5', '55', '555', '555-', '555-0', '555-01', '555-014', '555-0142']); }
  assert.equal(F.phoneAsYouType('1'), '1');
  assert.equal(F.phoneAsYouType('+4420'), '+4420');
  assert.equal(F.phoneAsYouType('(555) 555-01421'), '55555501421', 'more than 10 digits without a leading 1: no US format');
  assert.equal(F.phoneAsYouType('555 ext'), '555 ext');
  assert.equal(F.caretAfterDigits('(555) 555-0142', 3), 4);
  assert.equal(F.caretAfterDigits('(555) 555-0142', 6), 9);
  assert.equal(F.caretAfterDigits('(555) 555-0142', 10), 14);
  assert.equal(F.caretAfterDigits('(555) 555-0142', 0), 1);
});

test('CF-U3 tel: and sms: use digits (a leading + kept)', () => {
  assert.equal(F.telDigits('(555) 555-0142'), '5555550142');
  assert.equal(F.telDigits('+44 20 7946 0000'), '+442079460000');
  assert.equal(F.telDigits(''), '');
});

test('CF-U4 a dictated email cleaned back into an address', () => {
  const table = [
    ['Marcus Dot sample@example.test', 'marcus.sample@example.test'],
    ['marcus dot sample at example dot test', 'marcus.sample@example.test'],
    ['Pat underscore Lee at example dot test', 'pat_lee@example.test'],
    ['pat dash lee@example.test', 'pat-lee@example.test'], ['pat hyphen lee@example.test', 'pat-lee@example.test'],
    ['  Pat@Example.TEST. ', 'pat@example.test'], ['mailto:pat@example.test', 'pat@example.test'],
    ['matt at home@example.test', 'mattathome@example.test'], // an @ already there: " at " is part of what was said
    ['', '']
  ];
  for (const [inp, out] of table) assert.equal(F.cleanEmail(inp), out, inp);
});

test('CF-U5 clearly not an address (blocks Save) vs only unusual (a note)', () => {
  assert.equal(F.emailProblem('marcus.sample@example.test'), '');
  assert.equal(F.emailProblem(''), '');
  for (const bad of ['marcussample', 'a@b@c.com', '@gmail.com', 'marcus@']) assert.equal(F.emailProblem(bad), 'invalid', bad);
  for (const odd of ['marcus@gmail', 'marcus@gmail..com', 'marcus@gmail.c']) assert.equal(F.emailProblem(odd), 'odd', odd);
  assert.equal(F.EMAIL_NOTE, "That doesn't look like an email address");
});

test('CF-U6 numbers inside a gig\'s contact line', () => {
  assert.equal(F.formatPhonesInText('Pat · 5555550142 · pat@example.test'), 'Pat · (555) 555-0142 · pat@example.test');
  assert.equal(F.formatPhonesInText('Pat 1-555-555-0142'), 'Pat (555) 555-0142');
  assert.equal(F.formatPhonesInText('Pat +44 20 7946 0000, door code 12345'), 'Pat +44 20 7946 0000, door code 12345');
  assert.equal(F.formatPhonesInText('Room 2 · (555) 555-0142'), 'Room 2 · (555) 555-0142');
});
