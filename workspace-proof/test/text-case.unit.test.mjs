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
