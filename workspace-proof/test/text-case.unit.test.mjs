// CAPS-APOS unit test: song titles and artists in title case, never a capital after an apostrophe (js/oot-text-case.js).
// No shortcuts: the module is the one the app loads.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const C = require('../../js/oot-text-case.js');

test('CAPS-U1 a table of titles: typed in lower case, and typed the way the record has it', () => {
  const table = [
    // [typed, saved]
    ["don't stop believin'", "Don't Stop Believin'"],
    ["Don't Stop Believin'", "Don't Stop Believin'"],       // was "Don'T Stop Believin'" (staging 7529a9f)
    ["i'm yours", "I'm Yours"],
    ["rock 'n' roll", "Rock 'n' Roll"],
    ["Rock 'n' Roll", "Rock 'n' Roll"],
    ['"heroes"', '"Heroes"'],
    ['AC/DC', 'AC/DC'],                                      // capitals typed are never lowered
    ["sweet child o' mine", "Sweet Child O' Mine"],
    ["Sweet Child O' Mine", "Sweet Child O' Mine"],
    ["livin' on a prayer", "Livin' on a Prayer"],            // small words keep what was typed
    ["Livin' On A Prayer", "Livin' On A Prayer"],
    ["ain't talkin' 'bout love", "Ain't Talkin' 'Bout Love"], // an opening quote that starts a word
    ['Don’t Stop Believin’', 'Don’t Stop Believin’'],        // typographic apostrophes
    ["jessie's girl", "Jessie's Girl"],
    ['walk like an egyptian', 'Walk Like an Egyptian'],
    ['the bangles', 'The Bangles'],                         // first word always
    ['something to believe in', 'Something to Believe In'], // last word always
    ['(i can\'t get no) satisfaction', '(I Can\'t Get No) Satisfaction'],
    ['kool & the gang', 'Kool & the Gang'],
    ['earth, wind & fire', 'Earth, Wind & Fire'],
    ['ABBA', 'ABBA'],
    ["Don'T Stop Believin'", "Don't Stop Believin'"],       // CAPS-PASTE (Dec 17): a pasted old-app capital is lowered
    ["I'M Yours", "I'm Yours"],
    ["O'Brien", "O'Brien"],                                  // a name keeps its capital
    ["DON'T STOP", "DON'T STOP"],                            // typed all in capitals: as typed
    ['', '']
  ];
  for (const [typed, saved] of table) assert.equal(C.titleCase(typed), saved, JSON.stringify(typed));
  assert.equal(C.titleCase(C.titleCase("don't stop believin'")), "Don't Stop Believin'", 'applying it twice changes nothing');
});

test('CAPS-U2 sentence case (notes, "why this song"): the first letter only; links are never passed through either', () => {
  assert.equal(C.sentenceCase('our ending runs long'), 'Our ending runs long');
  assert.equal(C.sentenceCase("  it's a crowd pleaser"), "  It's a crowd pleaser");
  assert.equal(C.sentenceCase('Already Fine'), 'Already Fine');
});

// AUTO-CAPS (Dec 26, the bandleader dictating by voice: fields kept landing in lower case). One set of rules for the
// Assistant's fills and for typing: names in Title Case, sentences with a capital first letter, the rest untouched.
test('AUTO-CAPS caseFor: names, sentences, and what is never changed', () => {
  const table = [
    ['title', 'the canyon club', 'The Canyon Club'],
    ['title', 'The canyon Club', 'The Canyon Club'],
    ['title', 'ac/dc tribute', 'AC/DC Tribute'],
    ['title', 'AC/DC tribute', 'AC/DC Tribute'],
    ['title', "joe's bar & grill", "Joe's Bar & Grill"],
    ['title', 'VFW post 12', 'VFW Post 12'],
    ['title', 'house of blues', 'House of Blues'],
    ['title', '12 main street', '12 Main Street'],
    ['sentence', 'cables that I bought', 'Cables that I bought'],
    ['sentence', 'bought for our last gig', 'Bought for our last gig'],
    ['sentence', 'Already fine. keep the rest', 'Already fine. keep the rest'],
    ['sentence', 'pat@venue.example.com', 'pat@venue.example.com'],
    ['title', 'pat@venue.example.com', 'pat@venue.example.com'],
    ['sentence', 'https://tickets.example.com/x', 'https://tickets.example.com/x'],
    ['title', 'www.example.com', 'www.example.com'],
    ['title', '8:00 PM', '8:00 PM'],
    ['sentence', '2027-01-09', '2027-01-09'],
    ['sentence', '$35', '$35'],
    ['', 'left as said', 'left as said']
  ];
  for (const [k, v, want] of table) assert.equal(C.caseFor(k, v), want, k + ' ' + JSON.stringify(v));
  assert.equal(C.caseFor('title', 42), 42);
});

test('AUTO-CAPS caseFields: an Assistant answer cased by field, nested too; dates, times and money untouched', () => {
  const f = { venue: 'the canyon club', title: 'the canyon club', city: 'port fiction', notes: 'bring the pa', date: '2027-01-09', settime: '20:00',
    terms: { cents: 50000, notes: 'cash at the door', how: 'cash' }, songs: [{ title: 'brown eyed girl', artist: 'van morrison' }], label: 'cables that I bought', note: 'bought for our last gig' };
  assert.deepEqual(C.caseFields(f), { venue: 'The Canyon Club', title: 'The Canyon Club', city: 'Port Fiction', notes: 'Bring the pa', date: '2027-01-09', settime: '20:00',
    terms: { cents: 50000, notes: 'Cash at the door', how: 'cash' }, songs: [{ title: 'Brown Eyed Girl', artist: 'Van Morrison' }], label: 'Cables that I bought', note: 'Bought for our last gig' });
  assert.equal(C.kindOfKey('venue'), 'title'); assert.equal(C.kindOfKey('notes'), 'sentence'); assert.equal(C.kindOfKey('date'), '');
});

test('AUTO-CAPS fieldKind: names get words, notes get sentences, emails, links, handles and searches get none', () => {
  const el = (tag, attrs = {}, label = '') => ({ tagName: tag.toUpperCase(), type: attrs.type || (tag === 'input' ? 'text' : ''), id: attrs.id || '', name: attrs.name || '', className: attrs.class || '',
    getAttribute: (k) => (attrs[k] == null ? null : attrs[k]), labels: label ? [{ textContent: label }] : [] });
  assert.equal(C.fieldKind(el('input', { class: 'fi2 gof-f-venue', placeholder: 'e.g. Elks Lodge' }, 'Venue')), 'title');
  assert.equal(C.fieldKind(el('input', { id: 'gd-city' }, 'City')), 'title');
  assert.equal(C.fieldKind(el('input', { class: 'rq-label' }, 'What it was for')), 'sentence');
  assert.equal(C.fieldKind(el('textarea', { class: 'fi2 gof-f-notes' }, 'Notes')), 'sentence');
  assert.equal(C.fieldKind(el('input', { type: 'email' }, 'Email')), 'off');
  assert.equal(C.fieldKind(el('input', { id: 'pay-venmo' }, 'Venmo handle')), 'off');
  assert.equal(C.fieldKind(el('input', { id: 'song-search', placeholder: 'Search songs' })), 'off');
  assert.equal(C.fieldKind(el('input', { class: 'gof-f-fee', inputmode: 'decimal' }, 'Offered fee')), 'off');
  assert.equal(C.fieldKind(el('input', { type: 'date' })), '');
  assert.equal(C.fieldKind(el('select')), '');
});
