// RIFFLEY-EVERYWHERE (Dec 30): the word rules for the forms that had none, what stays when an open form is filled, and
// what may leave the phone. Fictional names. No AI: these are the phone's own rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const P = require('../../js/oot-assist-parse.js'), S = require('../../js/oot-assist-schema.js'), F = require('../../js/oot-assist-forms.js');

const TODAY = '2026-12-30';   // a Wednesday
const ctx = { today: TODAY, members: ['Lee Lantern', 'Mo Marigold', 'Sam Okafor'], venues: ['Harbor Lights Supper Club'] };
/** want: exactly these fields (a regex matches), nothing invented. */
function check(action, cases) {
  for (const [words, want, local = {}] of cases) {
    const r = P.parse(words, { ...ctx, action });
    assert.deepEqual(Object.keys(r.fields).sort(), Object.keys(want).sort(), words + ' → ' + JSON.stringify(r.fields));
    for (const k of Object.keys(want)) if (want[k] instanceof RegExp) assert.match(String(r.fields[k]), want[k], words + ' ' + k); else assert.deepEqual(r.fields[k], want[k], words + ' ' + k);
    assert.deepEqual(r.local, local, words + ' local');
    const v = S.validate(action, r.fields); assert.deepEqual(v.dropped, [], words + ' fits its form');
  }
}

test('New rehearsal', () => check('rehearsalNew', [
  ['Monday 7 to 9:30, Sam\'s garage', { date: '2027-01-04', start: '19:00', end: '21:30', location: 'Sam\'s garage' }],
  ['um so rehearsal next tuesday at seven thirty at mo\'s place we\'re gonna go over the new wedding set', { date: '2027-01-05', start: '19:30', location: 'Mo\'s place', focus: /new wedding set/i }],
  ['practice at the usual spot, work on harmonies, bring your in-ears', { location: /usual spot/i, focus: 'Harmonies', notes: 'Bring your in-ears' }],
  ['Sunday January 10th from 2 to 5 at Harbor Lights Supper Club', { date: '2027-01-10', start: '14:00', end: '17:00', location: 'Harbor Lights Supper Club' }],
  ['dress rehearsal the 15th 6pm to 9pm', { date: '2027-01-15', start: '18:00', end: '21:00', title: /dress rehearsal/i }],
  ['sunday ten to one at sams garage', { date: '2027-01-03', start: '10:00', end: '13:00', location: 'Sam\'s garage' }],
  ['lets do seven to ten and run through set two', { start: '19:00', end: '22:00', focus: /set 2/i }]
]));
test('Custom date', () => check('customDate', [
  ['Band anniversary, June 5', { title: 'Band anniversary', date: '2027-06-05' }],
  ['sam\'s birthday june fifth every year', { title: /sam's birthday/i, date: '2027-06-05', yearly: true }],
  ['recording session saturday 10 to 4 at Studio 6', { title: 'Recording session', date: '2027-01-02', start: '10:00', end: '16:00', note: 'Studio 6' }],
  ['um photo shoot next friday at two, wear black', { title: 'Photo shoot', date: '2027-01-01', start: '14:00', note: 'Wear black' }],
  ['album release march 12 all day', { title: 'Album release', date: '2027-03-12', allDay: true }],
  ['mark the lease on the van runs out feb 28', { title: 'Lease on the van runs out', date: '2027-02-28' }],
  ['put in our anniversary party at 8', { title: 'Anniversary party', start: '20:00' }]
]));
test('Personal', () => check('personal', [
  ['Dentist Monday, 2 to 3', { title: 'Dentist', date: '2027-01-04', start: '14:00', end: '15:00' }],
  ['i have a doctor\'s appointment on the twelfth at nine thirty', { title: 'Doctor\'s appointment', date: '2027-01-12', start: '09:30' }],
  ['haircut tomorrow at 4', { title: 'Haircut', date: '2026-12-31', start: '16:00' }],
  ['pick up my daughter from school at three', { title: 'Pick up my daughter from school', start: '15:00' }],
  ['um remind me to renew the van insurance january 20', { title: 'Renew the van insurance', date: '2027-01-20' }],
  ['dinner with my folks saturday at 7, bring the wine', { title: 'Dinner with my folks', date: '2027-01-02', start: '19:00', note: 'Bring the wine' }],
  ['dentist at 9', { title: 'Dentist', start: '09:00' }]
]));
test('One song', () => check('addSong', [
  ['Harbor Lights by Dana Cole, in G', { title: 'Harbor Lights', artist: 'Dana Cole', key: 'G' }],
  ['stand by me by ben e king in a 118 bpm mo sings it', { title: 'stand by me', artist: 'ben e king', bpm: 118, vocal: 'Mo Marigold' }],
  ['add valerie by amy winehouse in e flat one oh eight bpm three forty five long', { title: 'valerie', artist: 'amy winehouse', key: 'Eb', bpm: 108, dur: '3:45' }],
  ['new song called Midnight Pier, capo 2', { title: 'Midnight Pier', note: 'Capo 2' }],
  ['Lantern Road - The Copper Kettles, key of F sharp minor, 4 minutes', { title: 'Lantern Road', artist: 'The Copper Kettles', key: 'F#m', dur: '4:00' }],
  ['brown eyed girl', { title: 'brown eyed girl' }],
  ['um lets add mustang sally by wilson pickett everybody sings', { title: 'mustang sally', artist: 'wilson pickett', vocal: 'All' }]
]));
test('Contact: the phone and email go in their boxes and in no field that could be sent', () => check('addContact', [
  ['Dana Cole, books the Elks Lodge', { name: 'Dana Cole', role: 'Booker / agent', org: 'Elks Lodge' }],
  ['add joe park the sound guy at maple hall his number is 555-201-3344 text him', { name: /joe park/i, role: 'Sound engineer', org: 'Maple Hall', pref: 'text' }, { ph: '5552013344' }],
  ['pat rivera promoter five five five oh one four two', { name: /pat rivera/i, role: 'Promoter' }, { ph: '5550142' }],
  ['Rosa Lane from Harbor Lights Supper Club rosa@harbor.example prefers email', { name: 'Rosa Lane', org: 'Harbor Lights Supper Club', pref: 'email' }, { em: 'rosa@harbor.example' }],
  ['new contact kim at kim dot lane at copperpot dot com she\'s the owner', { name: /kim/i, role: 'Venue / talent buyer' }, { em: 'kim.lane@copperpot.com' }],
  ['the booker at the Blue Door is Lena Hart, 555 0142', { name: 'Lena Hart', role: 'Booker / agent', org: 'Blue Door' }, { ph: '5550142' }]
]));
test('Other income', () => check('otherIncome', [
  ['$120 in tips on Saturday', { what: 'tips', cents: 12000 }],
  ['sold $85 of shirts at the winter fair', { what: /shirts/, cents: 8500 }],
  ['merch forty five dollars minus ten for printing', { what: 'merch', cents: 4500, costs: 1000 }],
  ['we got 40 from streaming', { what: 'streaming', cents: 4000 }],
  ['um made two hundred in tips', { what: 'tips', cents: 20000 }],
  ['T-shirts $300, cost us $90', { what: 'T-shirts', cents: 30000, costs: 9000 }]
]));
test('Paid back for a bandmate: a day said is never ahead', () => check('reimburseMate', [
  ['$45 to Mo for strings on Friday', { who: 'Mo Marigold', label: 'strings', cents: 4500, date: '2026-12-25' }],
  ['pay sam back 60 bucks for gas', { who: 'Sam Okafor', kind: 'reimb', label: 'gas', cents: 6000 }],
  ['mo bought a new mic cable for 24.99 yesterday', { who: 'Mo Marigold', kind: 'reimb', label: 'mic cable', cents: 2499, date: '2026-12-29' }],
  ['owe lee thirty five dollars for parking', { who: 'Lee Lantern', kind: 'reimb', label: 'parking', cents: 3500 }],
  ['extra 50 to Sam for driving the van', { who: 'Sam Okafor', kind: 'pay', label: 'driving the van', cents: 5000 }],
  ['reimburse Mo $18 for batteries december 20', { who: 'Mo Marigold', kind: 'reimb', label: 'batteries', cents: 1800, date: '2026-12-20' }]
]));
test('A venue\'s details', () => check('venueDetails', [
  ['Canyon Club, 12 Elm Row, Port Fiction, 555-0142, canyonclub.example', { name: 'Canyon Club', street: '12 Elm Row', city: 'Port Fiction', website: 'canyonclub.example' }, { phone: '5550142' }],
  ['the canyon club at 200 pier road in port fiction', { name: 'The Canyon Club', street: '200 Pier Road', city: 'Port Fiction' }],
  ['Maple Hall, 14 Elm Street, Riverton', { name: 'Maple Hall', street: '14 Elm Street', city: 'Riverton' }],
  ['um it\'s the blue door 9 main street port fiction phone 555 201 3344', { name: 'The Blue Door', street: '9 Main Street', city: 'Port Fiction' }, { phone: '5552013344' }],
  ['Harbor Lights Supper Club', { name: 'Harbor Lights Supper Club' }],
  ['Old Mill Tavern 77 Mill Rd, Fairview, www.oldmill.example', { name: 'Old Mill Tavern', street: '77 Mill Rd', city: 'Fairview', website: 'www.oldmill.example' }]
]));

test('what leaves the phone: no phone number or email, however it was said; dates, times and money stay', () => {
  for (const [w, gone] of [['call Pat at 555-201-3344', '3344'], ['his cell is 555 0142', '0142'], ['five five five oh one four two is her number', 'four two'], ['write dana at elks dot org', 'elks'], ['pat@maple.example', 'maple']]) {
    const out = P.forSending(w); assert.ok(!out.includes(gone), out);
  }
  const keep = 'Elks Lodge, Sat Jan 16 2027, 8 to 11, $900, load in 6 30';
  assert.equal(P.forSending(keep), keep);
});
test('personal words are known as personal; band words aren\'t; the worker can\'t be asked for Personal', () => {
  for (const w of ['dentist monday at 2', 'doctor\'s appointment on the 5th', 'haircut tomorrow', 'pick up my kids at 3']) assert.equal(P.isPersonal(w), true, w);
  for (const w of ['rehearsal monday at 7', 'gig at the Elks Lodge friday', 'band photo shoot june 5', 'I can\'t make Saturday', 'pay me back $20 for cables']) assert.equal(P.isPersonal(w), false, w);
  assert.equal(S.sendable('personal'), false); assert.equal(S.sendable('gig'), true); assert.equal(S.sendable('nope'), false);
});
test('who may use the new forms is who may today; a guest has none; the AI still chooses among the same forms as before', () => {
  assert.ok(S.allowedFor('member').includes('customDate') && !S.allowedFor('member').includes('rehearsalNew') && !S.allowedFor('member').includes('otherIncome'));
  assert.deepEqual(S.allowedFor('guest'), ['question']);
  assert.ok(!S.guessable('owner').some((a) => P.NEW_ACTIONS.includes(a)));
});
test('filling an open form: typed text stays unless the words say otherwise; notes add up', () => {
  const k = F.keepValue;
  assert.equal(k('venue', '', 'Elks Lodge', 'elks lodge friday'), 'Elks Lodge');
  assert.equal(k('venue', 'Maple Hall', 'Elks Lodge', 'elks lodge friday'), 'Elks Lodge', 'the words name another');
  assert.equal(k('city', 'Port Fiction', 'Riverton', 'elks lodge friday'), 'Port Fiction', 'not in the words');
  assert.equal(k('title', 'Winter Party', 'Elks Lodge', 'elks lodge friday', true), 'Winter Party', 'a name made from the venue never replaces a typed one');
  assert.equal(k('notes', 'Bring the banner', 'Park in back', ''), 'Bring the banner\nPark in back');
  assert.equal(k('notes', 'Park in back please', 'Park in back', ''), 'Park in back please');
  assert.equal(k('date', '2027-01-12', '2027-01-16', 'saturday'), '2027-01-16');
  assert.equal(k('date', '2027-01-12', '', 'x'), '2027-01-12');
  assert.equal(F.phoneText('5552013344'), '(555) 201-3344'); assert.equal(F.phoneText('5550142'), '555-0142');
  assert.deepEqual(F.unstrip({ note: 'Call Pat [phone]', a: ['x [email]'] }), { note: 'Call Pat', a: ['x'] });
});
test('from the chooser: a leader\'s rehearsal is booked, unless the band is to vote', () => {
  const al = ['gig', 'rehearsalNew', 'rehearsal', 'busy'];
  assert.equal(F.kind('rehearsal', 'rehearsal monday at 7', al), 'rehearsalNew');
  assert.equal(F.kind('rehearsal', 'rehearse tuesday or wednesday at 7', al), 'rehearsal');
  assert.equal(F.kind('rehearsal', 'let the band vote on tuesday', al), 'rehearsal');
  assert.equal(F.kind('rehearsal', 'rehearsal monday', ['rehearsal', 'busy']), 'rehearsal');
});

test('a venue never keeps "on Sat" from the words after it', () => {
  for (const [t, v] of [['Gig at the Rusty Anchor on Sat Jan 16, 8 to 11, $500', 'Rusty Anchor'], ['Booked at the Elks Lodge on Fri Jan 15', 'Elks Lodge'], ['Gig at the Rising Sun on Jan 16 at 8', 'Rising Sun']])
    assert.equal(P.combine(t, { today: '2026-12-30', venues: [], action: 'gig' }, null).fields.venue, v, t);
});
