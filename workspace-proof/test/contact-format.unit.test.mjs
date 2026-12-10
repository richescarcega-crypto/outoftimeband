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
    ['8185236952', '(818) 523-6952'], ['818-523-6952', '(818) 523-6952'], ['818.523.6952', '(818) 523-6952'],
    ['(818)523-6952', '(818) 523-6952'], ['18185236952', '(818) 523-6952'], ['1 (818) 523-6952', '(818) 523-6952'],
    ['555-0100', '555-0100'], ['5550100', '555-0100'],
    ['+44 20 7946 0000', '+44 20 7946 0000'], ['818-523-6952 ext 4', '818-523-6952 ext 4'],
    ['28185236952', '28185236952'], ['12345', '12345'], ['(818) 52', '81852'], ['', ''], [null, ''], ['  8185236952 ', '(818) 523-6952']
  ];
  for (const [inp, out] of table) assert.equal(F.formatPhone(inp), out, String(inp));
});

test('CF-U2 formatting as you type, and the cursor after the same digit', () => {
  const typed = '8185236952';
  const steps = [];
  let v = '';
  for (const ch of typed) { v = F.phoneAsYouType(v + ch); steps.push(v); }
  assert.deepEqual(steps, ['8', '81', '(818)', '(818) 5', '(818) 52', '(818) 523', '(818) 523-6', '(818) 523-69', '(818) 523-695', '(818) 523-6952']);
  assert.equal(F.phoneAsYouType('18185236952'), '1 (818) 523-6952');
  assert.equal(F.phoneAsYouType('1'), '1');
  assert.equal(F.phoneAsYouType('+4420'), '+4420');
  assert.equal(F.phoneAsYouType('(818) 523-69521'), '81852369521', 'more than 10 digits without a leading 1: no US format');
  assert.equal(F.phoneAsYouType('555 ext'), '555 ext');
  assert.equal(F.caretAfterDigits('(818) 523-6952', 3), 4);
  assert.equal(F.caretAfterDigits('(818) 523-6952', 6), 9);
  assert.equal(F.caretAfterDigits('(818) 523-6952', 10), 14);
  assert.equal(F.caretAfterDigits('(818) 523-6952', 0), 1);
});

test('CF-U3 tel: and sms: use digits (a leading + kept)', () => {
  assert.equal(F.telDigits('(818) 523-6952'), '8185236952');
  assert.equal(F.telDigits('+44 20 7946 0000'), '+442079460000');
  assert.equal(F.telDigits(''), '');
});

test('CF-U4 a dictated email cleaned back into an address', () => {
  const table = [
    ['Marcus Dot aurelius@gmail.com', 'marcus.aurelius@gmail.com'],
    ['marcus dot aurelius at gmail dot com', 'marcus.aurelius@gmail.com'],
    ['Pat underscore Lee at example dot test', 'pat_lee@example.test'],
    ['pat dash lee@example.test', 'pat-lee@example.test'], ['pat hyphen lee@example.test', 'pat-lee@example.test'],
    ['  Pat@Example.TEST. ', 'pat@example.test'], ['mailto:pat@example.test', 'pat@example.test'],
    ['matt at home@example.test', 'mattathome@example.test'], // an @ already there: " at " is part of what was said
    ['', '']
  ];
  for (const [inp, out] of table) assert.equal(F.cleanEmail(inp), out, inp);
});

test('CF-U5 clearly not an address (blocks Save) vs only unusual (a note)', () => {
  assert.equal(F.emailProblem('marcus.aurelius@gmail.com'), '');
  assert.equal(F.emailProblem(''), '');
  for (const bad of ['marcusaurelius', 'a@b@c.com', '@gmail.com', 'marcus@']) assert.equal(F.emailProblem(bad), 'invalid', bad);
  for (const odd of ['marcus@gmail', 'marcus@gmail..com', 'marcus@gmail.c']) assert.equal(F.emailProblem(odd), 'odd', odd);
  assert.equal(F.EMAIL_NOTE, "That doesn't look like an email address");
});

test('CF-U6 numbers inside a gig\'s contact line', () => {
  assert.equal(F.formatPhonesInText('Pat · 8185236952 · pat@example.test'), 'Pat · (818) 523-6952 · pat@example.test');
  assert.equal(F.formatPhonesInText('Pat 1-818-523-6952'), 'Pat (818) 523-6952');
  assert.equal(F.formatPhonesInText('Pat +44 20 7946 0000, door code 12345'), 'Pat +44 20 7946 0000, door code 12345');
  assert.equal(F.formatPhonesInText('Room 2 · (818) 523-6952'), 'Room 2 · (818) 523-6952');
});
