// RIFFLEY-EVERYWHERE (Dec 30): the word rules for the forms that had none, what stays when an open form is filled, and
// what may leave the phone. Fictional names. No AI: these are the phone's own rules.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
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
  assert.equal(S.sendable('personal'), false); assert.equal(S.sendable('busy'), false); assert.equal(S.sendable('gig'), true); assert.equal(S.sendable('nope'), false);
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

test('Waiting for a form to open: once, given up when told to stop, and a question on screen doesn\'t use up the time', async () => {
  const run = (over) => new Promise((done) => { let n = 0; F.waitFor(over.test || (() => null), over.stop || (() => false), over.hold || (() => false), over.ms, (x) => { n++; setTimeout(() => done([x, n]), 150); }); });
  let t = Date.now(); assert.deepEqual(await run({ ms: 1000, test: () => Date.now() - t > 100 && 'form' }), ['form', 1]);
  t = Date.now(); assert.deepEqual(await run({ ms: 1000, stop: () => Date.now() - t > 100, test: () => Date.now() - t > 100 && 'form' }), [null, 1], 'stopped: the form that opens then gets nothing');
  assert.deepEqual(await run({ ms: 200 }), [null, 1], 'time up');
  t = Date.now(); assert.deepEqual(await run({ ms: 200, hold: () => Date.now() - t < 500, test: () => Date.now() - t > 550 && 'form' }), ['form', 1], 'a question still being read');
});

test('The person\'s own business is recognised, and the Personal form comes first for it; with a gig in the words too, the person picks', () => {
  for (const w of ['colonoscopy Tuesday at 9', 'AA meeting Tuesday at 7', 'custody hearing', 'chemo', 'MRI', 'job interview', 'court date', 'couples counseling', 'therapy on Monday', 'dentist Tuesday at 9', 'meeting my lawyer at 3']) {
    assert.ok(P.isPrivate(w), w); assert.equal(P.rank(w, { today: TODAY })[0].action, 'personal', w);
  }
  for (const w of ['is my chemo on the same day as the gig?', 'can\'t make rehearsal Friday, I have court', 'I\'m out Feb 6, my wife\'s surgery', 'coffee with my sister']) assert.ok(P.isPrivate(w), w);
  for (const w of ['gig at the Hearing Room Friday 8 to 11', 'Court Street Tavern booked us Jan 16', 'radio interview Friday at 3', 'birthday party for Dana at the Elks, 8 to 11, $900', 'private event Saturday 8 to 11 $900', 'rehearsal Monday at 7', 'looking forward to hearing back from Maple Hall']) assert.ok(!P.isPrivate(w), w);
});

test('A song\'s title is never cut: a lead-in comes off only when one was said', () => {
  const T = [['New York, New York'], ['Do It Again'], ['Play That Funky Music'], ['Learn to Fly'], ['New Kid in Town'], ['Put a Ring on It'], ['The Weight', 'The Band'], ['Stand by Me'], ['Stand by Me', 'Ben E. King'], ['Add It Up', 'Violent Femmes'], ['Hey Jude', 'The Beatles'], ['So What', 'Miles Davis'], ['Maybe I\'m Amazed'], ['Another One Bites the Dust', 'Queen'], ['Let\'s Stay Together', 'Al Green'], ['The Song Is You'], ['Down by the River', 'Neil Young'], ['Girl from the North Country', 'Bob Dylan'], ['Cover Me', 'Bruce Springsteen']];
  for (const [title, artist] of T) for (const lead of ['', 'add the song ', 'let\'s learn ', 'we should do ', 'how about ', 'um, add a new song called ']) for (const action of ['addSong', 'suggestSong', 'addSongs']) {
    const words = lead + title + (artist ? ' by ' + artist : ''), f = P.combine(words, { ...ctx, action, form: true }, null).fields, got = action === 'addSongs' ? (f.songs || [])[0] || {} : f;
    if (action === 'addSongs' && title === 'New York, New York') assert.equal(f.songs.length, 1, words);
    assert.deepEqual([got.title, got.artist], [title, artist], action + ': ' + words + ' → ' + JSON.stringify(f));
  }
  assert.deepEqual(P.combine('learn Valerie by Amy Winehouse', { ...ctx, action: 'addSong' }, null).fields, { title: 'Valerie', artist: 'Amy Winehouse' });
  assert.deepEqual(P.combine('Add Brown Eyed Girl, Mustang Sally and Proud Mary', { ...ctx, action: 'addSongs', form: true }, null).fields.songs.map((x) => x.title), ['Brown Eyed Girl', 'Mustang Sally', 'Proud Mary']);
});

test('Phone numbers and emails are taken out however they\'re written or said; dates, times, money and tempo stay', () => {
  const cut = ['5550142', '555–0142', '555‑0142', '555−0142', '(555) 555–0142', '555/555-0142', '+44 20 7946 0958', '+44 7700 900123', '+44 (0)20 7946 0958', '07700 900123', '07700 900 123', '020 7946 0958', '(01632) 960 001', 'five five five oh one four two', 'five fifty five oh one forty two', 'oh seven seven double oh nine hundred one two three', 'five five five dash oh one four two',
    'pat (at) maple.com', 'pat at maple dot studio', 'pat [at] maple [dot] com', 'pat at maple.studio', 'pat dot lee at maple dot co dot uk', 'pat.lee(at)maple.co.uk'];
  for (const t of cut) assert.match(P.forSending('Dana, ' + t + ', Friday'), /^Dana, \[(phone|email)\], Friday$/, t);
  for (const t of ['Feb 6 2027 8 to 11 $1,200 118 BPM', '2027-02-06 at 19:00', 'load-in 6, 8-11 pm, Jan 15-17', '$5550142', 'at 7 30 to 10 30 jan 16', 'ten thirty nine fifty', 'seven thirty, eight thirty and nine', '15.01.2027 at 20.00', '09-01-2027 10-00', '1250000 streams', 'doors 1900 show 2000', 'at five oh five to seven oh five']) assert.equal(P.forSending(t), t);
  assert.equal(P.parse('Dana Cole, +44 7700 900123', { ...ctx, action: 'addContact' }).local.ph, '+447700900123'); assert.equal(F.phoneText('+447700900123'), '+447700900123'); assert.equal(F.phoneText('+15555550142'), '(555) 555-0142');
});

test('A blackout with hours keeps them; an open-ended time asks, and the whole day stands until then', () => {
  for (const form of [true, false]) for (const [w, from, to] of [['Friday after 6'], ['I\'m out Friday after six thirty'], ['can\'t do Friday before noon'], ['busy Friday until 3'], ['can\'t make Friday from 6 on'], ['busy Friday 2 to 5', '14:00', '17:00'], ['I\'m away from Jan 3 until Jan 6'], ['out from Feb 12 to 15']]) {
    const r = P.combine(w, { ...ctx, action: 'busy', form }, null), f = r.fields; assert.deepEqual([f.from, f.to], [from, to], w + ' ' + JSON.stringify(f)); assert.equal(r.unsure.some((u) => /^Busy all day, or only/.test(u.question)), !from && !/Jan|Feb/.test(w), w);
  }
});

test('A gig named only to say when isn\'t where the rehearsal is; a day isn\'t what the money was for', () => {
  const venues = ['Elks Lodge', 'Maple Hall'];
  for (const [w, loc] of [['Monday at 7 before the Elks gig'], ['Monday at 7 for Saturday\'s Elks gig'], ['Monday at 7 for the show at Maple Hall'], ['Monday at 7 at Elks Lodge', 'Elks Lodge'], ['Monday at 7 at the Elks Lodge before the Maple Hall gig', 'Elks Lodge'], ['Monday at 7, Sam\'s garage, for the Elks gig', 'Sam\'s garage']]) {
    for (const action of ['rehearsalNew', 'rehearsal']) { const f = P.combine(w, { ...ctx, venues, action, form: true }, null).fields; assert.equal(f.location, loc, action + ' ' + w); assert.deepEqual(action === 'rehearsal' ? f.dates.map((d) => d.date) : [f.date], ['2027-01-04'], w); }
  }
  for (const [w, label] of [['strings $18 on Dec 28', 'strings'], ['$18 for strings on Dec 28', 'strings'], ['drum heads, $45, yesterday', 'drum heads'], ['paid $40 on Monday']]) assert.equal(P.combine(w, { ...ctx, action: 'reimbursement', form: true }, null).fields.label, label, w);
});

test('Propose rehearsal: another day goes in the next empty row, and never over one already picked', () => {
  const W = { date: '2027-01-06', start: '19:00' }, M = { date: '2027-01-04', start: '19:00' }, none = { date: '', start: '' };
  assert.deepEqual(F.rowsFor([W], [{ ...M, start: '' }], 'or Wednesday at 7').map((d) => d.row), [1]);
  assert.deepEqual(F.rowsFor([W], [M], 'Wednesday at 7').map((d) => d.row), [1], 'the first has its day and time');
  assert.deepEqual(F.rowsFor([W], [M, none, none], 'and Wednesday at 7').map((d) => d.row), [1]);
  assert.deepEqual(F.rowsFor([W, { date: '2027-01-08' }], [M, { date: '2027-01-05', start: '' }], 'or Wednesday or Friday').map((d) => d.row), [2, 3]);
  assert.deepEqual(F.rowsFor([{ ...M, start: '20:00' }], [M], 'or Monday at 8').map((d) => d.row), [0], 'a day already there is updated');
  assert.deepEqual(F.rowsFor([W], [{ ...M, start: '' }], 'Wednesday at 7')[0].row, undefined, 'only the tapped day is there: the words\' day takes its place');
  assert.deepEqual(F.rowsFor([W], [none], 'or Wednesday at 7')[0].row, undefined);
});

test('Change the gig: "load-in for the February 27 gig moved to 5:30" is the load-in, not the public show time', () => {
  const f = (w) => P.combine(w, { ...ctx, action: 'gigChange', form: true }, null).fields;
  assert.deepEqual(f('load-in for the February 27 gig moved to 5:30'), { gigDate: '2027-02-27', loadin: '17:30' });
  assert.deepEqual(f('sound check for the gig is now 6 pm'), { sc: '18:00' });
  assert.equal(f('we start at 9 now, load-in stays the same').settime, '21:00');
});

test('"in a" inside a title is the title\'s, whatever its capitals; a key is a key only where the words stop or move on', () => {
  const TITLES = ['Message in a Bottle', 'Once in a Lifetime', 'Man in a Box', 'In a Sentimental Mood', 'Man In A Box', 'Message In A Bottle', 'In A Silent Way', 'Life in a Northern Town', 'Party in the USA', 'Dust in the Wind', 'Back in Black', '4 Minutes', 'Two Minutes to Midnight', '7 Minutes in Heaven', 'One', 'Umbrella', 'In C', '1979'];
  for (const title of TITLES) for (const action of ['addSong', 'suggestSong', 'addSongs']) for (const [tail, more] of [['', {}], [' in G', { key: 'G' }], [', in B flat minor, 120 bpm', { key: 'Bbm', bpm: 120 }]]) {
    const f = P.combine(title + ' by Eric Fields' + tail, { ...ctx, action, form: true }, null).fields;
    assert.deepEqual(action === 'addSongs' ? f.songs[0] : f, { title, artist: 'Eric Fields', ...(action === 'addSong' ? more : {}) }, action + ': ' + title + tail);
  }
  for (const title of TITLES.slice(0, 11)) assert.equal(P.combine(title, { ...ctx, action: 'addSong', form: true }, null).fields.title, title);
  const key = (w) => P.combine(w, { ...ctx, action: 'addSong', form: true }, null).fields.key;
  for (const [w, k] of [['Wagon Wheel in A', 'A'], ['Wagon Wheel in A 148 bpm', 'A'], ['Wagon Wheel in A Sam sings it', 'A'], ['Wagon Wheel in E flat not D', 'Eb'], ['Boogie in D shuffle', 'D'], ['Wagon Wheel in the key of a', 'A'], ['Love in a minor', 'Am'], ['in G', 'G'], ['Living in a Major City', undefined]]) assert.equal(key(w), k, w);
  // The AI can't put back a title the phone cut, so the phone's has to be whole.
  assert.equal(P.combine('Message in a Bottle by The Police', { ...ctx, action: 'addSong', form: true }, { action: 'addSong', fields: { title: 'Message in a Bottle', artist: 'The Police' }, unsure: [] }).fields.title, 'Message in a Bottle');
});

test('Fillers are taken out as whole words only: "Eric", "Ernie" and "Umbrella" keep their letters', () => {
  assert.equal(P.prep('um, Layla by, er, Eric Clapton').spoken.replace(/[\s,]+/g, ' ').trim(), 'Layla by Eric Clapton');
  assert.equal(P.prep('Ernie booked Umbrella Hall').spoken, 'Ernie booked Umbrella Hall');
});

test('Payment names never leave the phone, however they\'re given; the app\'s name and ordinary words stay', () => {
  for (const [t, gone] of [['pay me on venmo, samlee99', /samlee/], ['pay me on venmo, samlee', /samlee/], ['Sam-L on venmo', /Sam-L/], ['send it to samlee on venmo', /samlee/], ['samlee via zelle', /samlee/], ['99samlee on venmo', /samlee/], ['on cash app, samlee, by Friday', /samlee/], ['I\'m samlee on venmo', /samlee/], ['find me on venmo as samlee', /samlee/], ['cash tag saml', /saml/], ['venmo account samlee99', /samlee/], ['venmo user samlee99', /samlee/], ['venmo handle is sam underscore l', /sam|\bl\b/], ['my handle is sam underscore l', /sam|\bl\b/], ['my cash app is dollar sign saml', /saml/], ['he uses venmo, name samlee99', /samlee/], ['venmo (samlee99)', /samlee/], ['zelle: sam.lee', /sam/]]) {
    const out = P.forSending(t); assert.doesNotMatch(out, gone, t); assert.match(out, /\[(?:payment|handle)\]/, t);
  }
  for (const t of ['we\'ll pay by venmo, thanks', 'venmo, cash or check', 'pay me on venmo, Friday', '$500 on venmo', 'half-up-front on venmo', 'they pay by venmo by 8pm', 'the client will venmo us', 'paid on venmo Saturday', 'cash app, load-in at 6', 'cash app is best', 'the deposit on venmo', 'the rest on zelle, half via paypal', 'tips on cash app', 'paid on venmo', 'pay me on venmo', 'send it on venmo', 'my username is fine']) assert.equal(P.forSending(t), t);
  assert.equal(P.redact('Elks Lodge on venmo').text, 'Elks Lodge on venmo', 'the phone\'s own rules still read the whole sentence');
});

test('Phone numbers and emails with commas, slashes, dots between, "period" and "g mail"', () => {
  for (const t of ['555, 201, 3344', '555/201/3344', '555·201·3344', '555 / 201 / 3344', '(555), 201, 3344', '5, 5, 5, 2, 0, 1, 3, 3, 4, 4', 'dana at g mail dot com', 'dana at elks period org', 'dana at g mail period com']) assert.match(P.forSending('Dana, ' + t + ' please'), /^Dana, \[(phone|email)\] please$/, t);
  for (const t of ['look at the point club', 'meet at High Point', 'fee 500, 250, 2000 dollars', '1, 2, 3, 4 songs', 'Jan 15, 16, 17']) assert.equal(P.forSending(t), t);
  assert.equal(P.parse('Dana Cole, 555, 201, 3344, dana at g mail dot com', { ...ctx, action: 'addContact' }).local.ph, '5552013344'); assert.equal(P.parse('Dana Cole, dana at g mail dot com', { ...ctx, action: 'addContact' }).local.em, 'dana@gmail.com');
});

test('A mark left where something was taken out never lands in a box', () => {
  for (const w of ['payment', 'phone', 'email', 'handle', 'birthday']) assert.deepEqual(F.unstrip({ note: 'Pay by venmo [' + w + ']' }), { note: 'Pay by venmo' });
});

test('Change the gig: "moved from 5 to 6" is 6; a set said as "8 to 11" is still from 8', () => {
  const f = (w) => P.combine(w, { ...ctx, action: 'gigChange', form: true }, null).fields;
  for (const [w, want] of [['the gig moved from 5 to 6', { settime: '18:00' }], ['load-in changed from 5 to 6', { loadin: '18:00' }], ['start time changed from 8 to 9', { settime: '21:00' }], ['moved from 9 to 8', { settime: '20:00' }], ['sound check moved from 5:30 to 6', { sc: '18:00' }], ['load-in was 5, now 6', { loadin: '18:00' }], ['the show was at 8 and is now at 9', { settime: '21:00' }], ['set moved to 9 from 8', { settime: '21:00' }], ['changed from 8 pm to 9 pm', { settime: '21:00' }],
    ['sound check changed from 5 to 5:30 and load-in from 4 to 4:30', { sc: '17:30', loadin: '16:00' }], ['now we play from 8 to 11', { settime: '20:00' }], ['changed the set to 8 to 11', { settime: '20:00' }]]) assert.deepEqual(f(w), want, w);
});

test('An assistant (or an older worker) that puts a named load-in or sound check in another slot doesn\'t move it', () => {
  const c = (w, fields) => P.combine(w, { ...ctx, action: 'gigChange', form: true }, { action: 'gigChange', fields, unsure: [] }).fields;
  assert.deepEqual(c('load-in for the February 27 gig moved to 5:30', { gigDate: '2027-02-27', settime: '17:30' }), { gigDate: '2027-02-27', loadin: '17:30' });
  assert.deepEqual(c('sound check is now 6 pm', { settime: '18:00' }), { sc: '18:00' });
  assert.deepEqual(c('they moved our show up to 7:30', { settime: '19:30' }), { settime: '19:30' }, 'no slot named: the AI\'s stands');
});

// ── The third fresh review (Dec 30): each one failed before its fix. ──
const R3 = { today: '2026-12-30', venues: ['Elks Lodge', 'Blue Moon Saloon', 'Copper Pot'], members: ['Sam Lee', 'Dana Cruz'] };
const read3 = (action, said, ai) => { const r = P.combine(said, { ...R3, action }, ai || null); return { ...r.fields, ...(r.unsure.length ? { ask: r.unsure.map((u) => u.question).join(' | ') } : {}) }; };

test('Changing a gig: a new start never lands in a load-in or sound check that stays, is off, or only follows it', () => {
  const G = { gigDate: '2027-01-16' };
  for (const w of ['The Jan 16 gig moved to 9, load-in stays the same', 'The Jan 16 show is now at 9, no sound check', 'The Jan 16 gig moved to 9 so load in is an hour later', 'Load-in\'s the same but the Jan 16 gig is at 9 now', 'Skip sound check, Jan 16 gig moved to 9', 'The gig on Jan 16 is pushed to 9, sound check is cancelled', 'Time changed to 9 for Jan 16, load-in unchanged']) {
    assert.deepEqual(read3('gigChange', w), { ...G, settime: '21:00' }, w);
    // The AI says the same: it isn't argued out of the start.
    assert.deepEqual(read3('gigChange', w, { ok: true, action: 'gigChange', fields: { ...G, settime: '21:00' } }), { ...G, settime: '21:00' }, 'with the AI: ' + w);
  }
  assert.deepEqual(read3('gigChange', 'Load-in for the Jan 16 gig moved to 5:30'), { ...G, loadin: '17:30' });
  assert.deepEqual(read3('gigChange', 'Load-in for the Jan 16 gig moved to 5:30', { ok: true, action: 'gigChange', fields: { ...G, settime: '17:30' } }), { ...G, loadin: '17:30' });
  assert.deepEqual(read3('gigChange', 'Sound check for Jan 16 was 5, now 5:30'), { ...G, sc: '17:30' });
});

test('Changing a gig: "7 to 10" is when it runs; only "moved from 8 to 9" is a move, and what could be either is asked', () => {
  const G = { gigDate: '2027-01-16' };
  assert.deepEqual(read3('gigChange', 'Change the Jan 16 gig 7 to 10'), { ...G, settime: '19:00' });
  for (const w of ['Jan 16 changed: we play from 7 to 8', 'The venue moved the Jan 16 show and we play from 7 to 8', 'Jan 16 runs from 7 to 8 now']) assert.deepEqual(read3('gigChange', w), { ...G, settime: '19:00' }, w);
  assert.deepEqual(read3('gigChange', 'Jan 16: load in 4 to 5, set 8 to 11'), { ...G, loadin: '16:00', settime: '20:00' });
  assert.deepEqual(read3('gigChange', 'Push the Jan 16 set from 8 to 9'), { ...G, settime: '21:00' });
  assert.deepEqual(read3('gigChange', 'The Jan 16 set moved from 8 to 11'), { ...G, settime: '20:00', ask: '8:00 PM or 11:00 PM?' });
  assert.deepEqual(read3('gigChange', 'Set time changed from 8 to 11 to 9 to 12 on January 16'), { ...G, settime: '21:00' });
  assert.deepEqual(read3('gigChange', 'Load in is not at 5, it\'s at 6 Jan 16'), { ...G, loadin: '17:00', ask: '5:00 PM or 6:00 PM?' });
});

test('Changing a gig: a time said with load-in or sound check stays with it, whatever else is said about it', () => {
  const G = { gigDate: '2027-01-16' };
  for (const [w, f] of [['Load-in is an hour later at 6 on Jan 16', { loadin: '18:00' }], ['Load-in stays the same at 5, show at 9 Jan 16', { loadin: '17:00', settime: '21:00' }], ['Sound check is 30 minutes later, 5:30, Jan 16', { sc: '17:30' }], ['Load in moves an hour earlier to 4 on Jan 16', { loadin: '16:00' }], ['Load in is an hour later at 6 and the show is at 9 Jan 16', { loadin: '18:00', settime: '21:00' }], ['Load in at the usual time. Show is now at 9 on Jan 16', { settime: '21:00' }]]) {
    assert.deepEqual(read3('gigChange', w), { ...G, ...f }, w);
    assert.deepEqual(read3('gigChange', w, { ok: true, action: 'gigChange', fields: { ...G, ...f } }), { ...G, ...f }, 'with the AI: ' + w);
  }
});

test('A blackout with an open-ended time stands as the whole day, and asks', () => {
  for (const [w, q] of [['Can\'t do Friday after 6', 'from 6:00 PM'], ['Can\'t do Friday, text me after 6', 'from 6:00 PM'], ['Can\'t do Friday, but after 8 is doable', 'from 8:00 PM'], ['I\'m around Friday after 8 but not before', 'from 8:00 PM'], ['Not working Friday after 7', 'from 7:00 PM'], ['Friday any time after 6', 'from 6:00 PM'], ['Busy Friday until 3', 'until 3:00 PM'], ['Can\'t do Friday before noon', 'until 12:00 PM']]) assert.deepEqual(read3('busy', w), { date: '2027-01-01', ask: 'Busy all day, or only ' + q + '?' }, w);
  for (const w of ['Busy Friday until 6 and after 9', 'Busy Friday until midnight']) assert.deepEqual(read3('busy', w), { date: '2027-01-01' }, w);
  assert.deepEqual(read3('busy', 'Out Jan 8 through Jan 12, back after 5'), { date: '2027-01-08', until: '2027-01-12' });
  for (const w of ['Busy Friday 6 to 9', 'I\'m only busy Friday 6 to 9', 'Can you mark me busy Friday 6 to 9']) assert.deepEqual(read3('busy', w), { date: '2027-01-01', from: '18:00', to: '21:00' }, w);
});

test('Songs: "Add these:", band names with commas, and "Learn The Weight"', () => {
  const T = { title: 'Africa', artist: 'Toto' }, U = { title: 'Rosanna', artist: 'Toto' };
  for (const w of ['Add these: Africa by Toto, Rosanna by Toto', 'Please add the following: Africa by Toto, Rosanna by Toto', 'Add these two: Africa by Toto and Rosanna by Toto', 'Import songs: Africa by Toto, Rosanna by Toto', 'Add these Africa by Toto, Rosanna by Toto']) assert.deepEqual(read3('addSongs', w).songs, [T, U], w);
  assert.deepEqual(read3('addSongs', 'Import songs: Mustang Sally, Brown Sugar').songs, [{ title: 'Mustang Sally' }, { title: 'Brown Sugar' }]);
  for (const [t, a] of [['September', 'Earth, Wind & Fire'], ['Spinning Wheel', 'Blood, Sweat & Tears'], ['Ohio', 'Crosby, Stills, Nash & Young'], ['These Are Days', '10,000 Maniacs']]) for (const action of ['addSong', 'suggestSong']) for (const tail of ['', ' in A', ', Sam sings it']) {
    const r = P.combine(`We should learn ${t} by ${a}${tail}`, { ...R3, action, form: true }, null).fields; assert.deepEqual([r.title, r.artist], [t, a], action + ' ' + t + tail);
  }
  assert.equal(read3('addSong', 'Valerie by Amy Winehouse, Dana and Sam').artist, 'Amy Winehouse');
  for (const [w, t] of [['Learn The Weight by The Band', 'The Weight'], ['Cover Hurt by Nine Inch Nails', 'Hurt'], ['Learn To Fly by Foo Fighters', 'Learn To Fly'], ['Cover Me by Bruce Springsteen', 'Cover Me']]) assert.equal(read3('suggestSong', w).title, t);
});

test('A show with hours, a fee or a saved venue is a gig, whatever it is in aid of; an appointment near one is not', () => {
  const top = (w) => (P.rank(w, R3)[0] || {}).action;
  for (const w of ['Cancer benefit show at Elks Lodge Saturday 7 to 10', 'Hospital fundraiser show Jan 9, 6 to 9', 'Benefit concert for cancer research Feb 20 at Copper Pot', 'Clinic event Jan 9, $900']) assert.equal(top(w), 'gig', w);
  // Both said: they tie, the gig first, and the person picks.
  for (const w of ['Dentist Friday 2 to 3 before the gig', 'doctor appointment Tuesday at 9 during the show', 'Therapy Monday 4 to 5, then the show', 'Cancer benefit show Saturday', 'Hospital gig Friday', 'Therapy Bar gig Friday at 8']) assert.deepEqual(P.rank(w, R3).slice(0, 2), [{ action: 'gig', score: 1 }, { action: 'personal', score: 1 }], w);
  assert.equal(top('private event for me 2 to 5'), 'personal');
  for (const w of ['Family event Saturday 2 to 5', 'Clinic event Jan 9, tickets $40']) assert.notEqual(top(w), 'gig', w);
});

test('Emails, phones and payment names: taken whole, and never sent', () => {
  for (const [w, e] of [['info@club.com.mx', 'info@club.com.mx'], ['dana@elks.org.au', 'dana@elks.org.au'], ['dana dot cruz@gmail.com', 'dana.cruz@gmail.com'], ['dana at gmail com', 'dana@gmail.com'], ['dana at elks dot org', 'dana@elks.org'], ['x@web.de.', 'x@web.de']]) { assert.deepEqual(P.findEmails('Pat Quinn ' + w).map((x) => x.email), [e], w); assert.doesNotMatch(P.forSending('Reach ' + w + ' now'), /dana|gmail|elks|club|web/i, w); }
  for (const w of ['venmo $200 to samlee99', 'venmo the deposit to samlee99', 'venmo half to samlee', 'my venmo\'s samlee99', 'venmo $900, samlee99 is the account', 'venmo sam lee', 'send it on venmo sam_lee']) assert.doesNotMatch(P.forSending(w), /sam|lee/i, w);
  for (const w of ['0044 7700 900123', '00447700900123', '011 44 7700 900123', '5 5 5 dash 201 dash 3344']) assert.match(P.forSending('call ' + w), /^call \[phone\]$/, w);
  for (const w of ['Venmo the deposit by Jan 16, $900', 'They pay $900 by venmo, net 30', 'venmo half now and half after the gig, 8 to 11', 'venmo or cash 900', 'Balance on Venmo at 8pm Feb 6th']) assert.equal(P.forSending(w), w);
});

test('Words about a birthday are never sent, however it is put', () => {
  for (const w of ['Sam Lee March 5 1990 birthday', '3/5/90 bday', 'Sam turns 40 on March 5', 'Sam is turning forty', 'born March 5', 'his dob is 3/5', 'Sam\'s b\'day is March 5', 'Sam\'s 40th is March 5', 'Sam birth: 3/5/1990']) assert.ok(P.aboutBirthday(w), w);
  for (const w of ['Turn it up at 8', 'our turn to play at 9', 'he turns up at 7:30', 'Booked Elks Lodge Jan 16 at 8', 'turnaround 30 minutes', 'Gig at 120 W 44th St Jan 16 at 8']) assert.ok(!P.aboutBirthday(w), w);
  assert.match(fs.readFileSync(new URL('../../js/oot-assist-ui.js', import.meta.url), 'utf8'), /PARSE\(\)\.isPrivate\(text\) \|\| PARSE\(\)\.aboutBirthday\(text\)\) return Promise\.resolve\(\{ ok: false, why: 'private' \}\)/);
});

test('Rehearsals: "next week" goes with both days only when they\'re said in order; otherwise it asks, as live', () => {
  const d = (w) => read3('rehearsal', w);
  assert.deepEqual(d('Rehearse Tuesday or Wednesday next week at 7').dates.map((x) => x.date), ['2027-01-05', '2027-01-06']);
  assert.match(d('Rehearse Wednesday, or Tuesday next week, at 7').ask, /Wed Dec 30 or Wed Jan 6/);
});

test('A meeting "at 8", a contact\'s "number is", and twelve shirts "at $20"', () => {
  assert.deepEqual(read3('customDate', 'Band meeting tomorrow at 8'), { date: '2026-12-31', start: '08:00', title: 'Band meeting', ask: '8:00 AM or 8:00 PM?' });
  assert.ok(!read3('customDate', 'Band meeting tomorrow at 8 pm').ask);
  assert.equal(read3('addContact', 'Pat\'s number is 555-201-3344').name, 'Pat');
  assert.deepEqual(read3('otherIncome', 'Sold 12 shirts at $20'), { cents: 24000, what: '12 shirts', ask: '$240 or $20?' });
});
// RIFFLEY-LISTEN (request 561): more said about a form already filled.
test('Add more: only what the new words change goes into the form', () => {
  const was = { date: '2027-01-16', venue: 'Elks Lodge', settime: '20:00', notes: 'Bring the PA', terms: { fee: 'flat', cents: 60000 } };
  const N = (now, rw, rn, added) => F.newOnly(was, { ...was, ...now }, { ...was, ...rw }, { ...was, ...rn }, added);
  assert.deepEqual(N({}, {}, {}, 'um'), {});
  assert.deepEqual(N({ loadin: '18:00' }, {}, { loadin: '18:00' }, 'load-in at 6'), { loadin: '18:00' });
  assert.deepEqual(N({ settime: '21:00' }, {}, { settime: '21:00' }, 'actually 9'), { settime: '21:00' }, 'a new time');
  assert.deepEqual(N({ venue: 'The Elks Lodge Hall' }, {}, {}, 'load-in at 6'), {}, 'the AI worded it afresh: not new');
  assert.deepEqual(N({ venue: 'Moose Hall' }, {}, {}, 'sorry it\'s Moose Hall'), { venue: 'Moose Hall' }, 'the AI heard it in the new words');
  assert.deepEqual(N({ notes: 'Bring the PA. Park in back' }, {}, {}, 'park in back'), { notes: 'Park in back' });
  assert.deepEqual(N({ terms: { fee: 'flat', cents: 60000, depCents: 10000 } }, {}, { terms: { fee: 'flat', cents: 60000, depCents: 10000 } }, '$100 deposit'), { terms: { depCents: 10000, fee: 'flat' } });
  assert.equal(F.addedWords('Elks Lodge at 8', 'Elks Lodge at 8 load-in at 6 '), 'load-in at 6'); assert.equal(F.addedWords('Elks Lodge at 8', 'Moose Hall at 8'), null);
});
test('Add more on Import songs: only the songs just said, so one corrected or taken off stays that way', () => {
  const read = (w) => read3('addSongs', w), was = 'Add songs Brown Eyed Girl, Mustang Sally and Proud Mary', again = (more) => {
    const now = was + ' ' + more, f = read(now), a = read(was); f.songs = F.songsAdded(F.addedWords(was, now), read); return (F.newOnly(a, f, a, read(now), more).songs || []).map((x) => x.title); };
  assert.deepEqual(again('Wagon Wheel'), ['Wagon Wheel'], 'not run into the last one'); assert.deepEqual(again('and Hey Ya, Wagon Wheel'), ['Hey Ya', 'Wagon Wheel']);
  assert.deepEqual(again('Mustang Sally'), [], 'there already'); assert.deepEqual(again('actually take off Proud Mary'), [], 'taken off in the list, not read as a song');
  const S = (...t) => t.map((title) => ({ title }));
  // With the AI: its songs whose names are in the new words; the phone's rules only when it ran two together, or gave none.
  const had = S('Mustang Sally', 'Proud Mary'), africa = { title: 'Africa', artist: 'Toto' };
  assert.deepEqual(F.songsAdded('oh and also Africa by Toto', read, had, [...had, africa]), [africa]);
  assert.deepEqual(F.songsAdded('sorry it is by Creedence', read, had, [had[0], { title: 'Proud Mary', artist: 'Creedence' }]), [], 'it heard no new song');
  assert.deepEqual(F.songsAdded('Wagon Wheel', read, had, S('Mustang Sally', 'Proud Mary Wagon Wheel')), S('Wagon Wheel')); assert.deepEqual(F.songsAdded('Wagon Wheel', read, had, null), S('Wagon Wheel'));
  assert.deepEqual(F.newOnly({ songs: S('Proud Mary') }, { songs: S('Proud Mary', 'Rosanna') }, {}, {}, null).songs, S('Rosanna'), 'the old words changed too');
});
test('Add more: days for a rehearsal proposal', () => {
  const T = { date: '2027-01-05', start: '19:00' }, W = { date: '2027-01-06', start: '19:00' };
  assert.deepEqual(F.rowsAgain([T, W], [T], [{ date: T.date, start: '19:30' }]), [{ ...W, row: 1 }], 'Tuesday\'s corrected time stays');
  assert.deepEqual(F.rowsAgain([W], [T], [{ date: T.date, start: '19:00' }]), [{ ...W, row: 0 }], 'Wednesday instead');
  assert.deepEqual(F.rowsAgain([{ ...T, end: '21:00' }], [T], [{ date: T.date, start: '19:00' }]), [{ ...T, end: '21:00', row: 0 }]);
});
