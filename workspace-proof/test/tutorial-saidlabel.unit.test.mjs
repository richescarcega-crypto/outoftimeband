// Unit tests TAP-SAID: a tapped control's label is said in its line (HARD RULE 3), read from the control itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tapSaid, saidReport } from '../browser/tutorial-saidlabel.mjs';
const c = (shown, name = '', x = {}) => ({ shown, name, ...x });
test('TAP-SAID the three the overview missed are found', () => {
  assert.equal(tapSaid(c(['📅', 'Calendar']), 'A venue wants them on Saturday, December 19.').ok, false);
  assert.equal(tapSaid(c(['Post to the band']), 'Pat sends the whole band one gig offer.').ok, false);
  assert.equal(tapSaid(c(['Publish revision 1']), 'Pat sends the finished setlist.').ok, false);
});
test('TAP-SAID a label said in the line passes, whatever its case, icon or ending', () => {
  for (const [k, t] of [[c(['📅', 'Calendar']), 'On the Calendar, Pat opens the date.'], [c(['+ Add gig']), 'Then Pat taps Add gig, and the band has it.'],
    [c(['Help & tutorials', 'A quick overview']), 'Next, open Help & tutorials.'], [c(['TONIGHT', 'Pier Street Social']), 'Sam taps Tonight.'],
    [c(['Share…']), 'Tap Share.'], [c(['▶ Start']), 'Pat taps Start, and it counts in.'], [c(['Don’t send']), "Tap Don't send."]]) assert.equal(tapSaid(k, t).ok, true, t);
});
test('TAP-SAID a part of another word does not count', () => {
  assert.equal(tapSaid(c(['Play']), 'Sam plays the recording.').ok, false);
  assert.equal(tapSaid(c(['In']), 'Inside the offer, Sam answers.').ok, false);
});
test('TAP-SAID an X, a Back and three dots need no name; a button that only mentions one does', () => {
  for (const k of [c(['×'], 'Close song details'), c([], 'Close'), c(['‹ Back']), c(['⋮'], 'Song options'), c([], 'Menu')]) assert.equal(tapSaid(k, 'Now look here.').ok, true, JSON.stringify(k));
  assert.equal(tapSaid(c(['Close the offer', 'It goes from every phone']), 'Now look here.').ok, false);
});
test('TAP-SAID a row named in the line before is still listed, and says so', () => {
  const r = tapSaid(c(['Harbor Lights', 'The Tidewaters', '4:12']), 'Sam opens the song.', 'Sam brushes up on Harbor Lights.');
  assert.equal(r.ok, false); assert.match(r.why, /line before/);
  assert.equal(saidReport('x', [{ line: 'a', text: 'Tap Save.', ctl: c(['Save']) }]).length, 1);
});
