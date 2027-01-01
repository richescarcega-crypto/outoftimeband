// PK-U: the two pickers (js/oot-pickers.js): who can be told about a canceled or changed gig or rehearsal, what its
// button says, and the Add to rehearsals / setlists button and toast wording.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const P = require('../../js/oot-pickers.js');

test('PK-U1 who can be told: active bandmates with an account, never me, a former member or a sample mate', () => {
  const roster = [
    { id: 'me', name: 'Rory', role: 'owner' },
    { id: 'm2', name: 'Sam', role: 'member' },
    { id: 'm3', name: 'Dee', role: 'guest' },
    { id: 'm4', name: 'Old Pat', status: 'removed' },
    { id: 'sample-1', name: 'Sample Jordan', sample: true },
    { id: 'm2', name: 'Sam', role: 'member' },
  ];
  assert.deepEqual(P.whoList(roster, 'me'), { people: [{ id: 'm2', name: 'Sam', guest: false }, { id: 'm3', name: 'Dee', guest: true }], samples: ['Sample Jordan'] });
  assert.deepEqual(P.whoList([{ id: 'me', name: 'Rory' }], 'me'), { people: [], samples: [] }, 'owner only: nobody to tell');
  assert.deepEqual(P.whoList(null, 'me'), { people: [], samples: [] }, 'roster not loaded yet');
});

test('PK-U2 the button: a count when someone is ticked; plain when there is nobody to tell; "(no one notified)" only when bandmates were left out', () => {
  assert.equal(P.whoButton('cancel-gig', 2, true), 'Cancel gig and notify 2');
  assert.equal(P.whoButton('cancel-gig', 0, true), 'Cancel gig (no one notified)');
  assert.equal(P.whoButton('cancel-gig', 0, false), 'Cancel gig');
  assert.equal(P.whoButton('change', 1, true), 'Save and notify 1');
  assert.equal(P.whoButton('change', 0, false), 'Save change');
  assert.equal(P.whoButton('cancel-rehearsal', 3, true), 'Cancel rehearsal and notify 3');
  assert.equal(P.whoButton('cancel-rehearsal', 0, false), 'Cancel rehearsal');
});

test('PK-U3 Add to rehearsals / setlists: "Choose a …" until one is ticked, then a count; the toast joins the places', () => {
  assert.equal(P.addButton('rehearsal', 0), 'Choose a rehearsal');
  assert.equal(P.addButton('rehearsal', 1), 'Add to 1 rehearsal');
  assert.equal(P.addButton('rehearsal', 2), 'Add to 2 rehearsals');
  assert.equal(P.addButton('setlist', 0), 'Choose a setlist');
  assert.equal(P.addButton('setlist', 3), 'Add to 3 setlists');
  assert.equal(P.addButton('rehearsal', 1, true), 'Save cue on 1 rehearsal', 'only a cue changes where the song already is');
  assert.equal(P.addButton('rehearsal', 0, true), 'Choose a rehearsal');
  assert.equal(P.joinPlaces(['Thu, Jan 7']), 'Thu, Jan 7');
  assert.equal(P.joinPlaces(['Thu, Jan 7', 'Sat, Jan 30']), 'Thu, Jan 7 and Sat, Jan 30');
  assert.equal(P.joinPlaces(['A', 'B', 'C']), 'A, B and C');
  assert.equal(P.joinPlaces([]), '');
});

test('PK-U4 SUB-NOT-TOLD the line for the subs who are not ticked: one sentence and a tap for one sub, a button each for more', () => {
  const one = P.subWords(['Rosa Vega']);
  assert.equal([one.say, one.ask, one.act].join(' '), 'Rosa Vega is a sub and won\u2019t get this notice. Playing this gig? Tap to tell them too.');
  const more = P.subWords(['Rosa Vega', 'Theo Marsh']);
  assert.equal([more.say, more.ask].join(' '), 'These subs won\u2019t get this notice. Tap anyone who\u2019s playing this gig:');
  assert.equal(more.act, '');
});
