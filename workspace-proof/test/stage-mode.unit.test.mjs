// STAGE-MODE: the cards stage mode shows, in playing order (pure; js/oot-stage-mode.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../../js/oot-stage-mode.js');
const div = (s) => !!(s && s.divider);

test('songs and set breaks in order; no break card before the first song; numbering runs through the whole show', () => {
  const it = S.items([{ divider: true, t: 'Set 1' }, { t: 'A', k: 'G' }, { t: 'B' }, { divider: true, t: 'Set 2' }, { t: 'C', d: '3:00' }, { divider: true, t: 'Encore' }, { t: 'D' }], () => ({}), div);
  assert.deepEqual(it.map((x) => x.kind === 'song' ? [x.num, x.set, x.title, x.next, x.total] : ['break', x.title, x.next]), [
    [1, 'Set 1', 'A', 'B', 4], [2, 'Set 1', 'B', 'C', 4], ['break', 'Set 2', 'C'], [3, 'Set 2', 'C', 'D', 4], ['break', 'Encore', 'D'], [4, 'Encore', 'D', '', 4]]);
});
test('a setlist with no breaks has no set name; details come from the song, then Songs', () => {
  const it = S.items([{ t: 'A', k: 'G', libId: '1' }, { t: 'B', libId: '2' }], (s) => s.libId === '2' ? { artist: 'Mira Holt', key: 'Em', bpm: 120, dur: '4:05', bandNote: 'Kit counts in', myCue: 'Capo 2' } : { key: 'D' }, div);
  assert.equal(it[0].set, ''); assert.equal(it[0].key, 'G', "the setlist's own key wins");
  assert.deepEqual([it[1].artist, it[1].key, it[1].bpm, it[1].dur, it[1].note, it[1].cue], ['Mira Holt', 'Em', '120', '4:05', 'Kit counts in', 'Capo 2']);
});
test('only breaks: no songs, nothing to show', () => {
  assert.equal(S.items([{ divider: true, t: 'Set 2' }], null, div).filter((x) => x.kind === 'song').length, 0);
});

test('STAGE-TIP: the lesson is offered twice, then never; once watched, never again', () => {
  assert.deepEqual([null, '', '1', '2', '3', 'done'].map(S.tipDue), [true, true, true, false, false, false]);
});

test('STAGE-FULL: the browser\'s own full screen is used on Android and computers, never on an iPad or iPhone; those are told about the Home Screen', () => {
  const f = (api, apple, standalone) => S.nativeFull({ api, apple, standalone });
  assert.equal(f(true, false, false), 'use'); assert.equal(f(true, false, true), 'use', 'an Android Home Screen app: its status bar goes');
  assert.equal(f(false, false, false), 'none', 'a browser without it');
  assert.equal(f(true, true, false), 'home', 'an iPad has it, but a downward drag would end it'); assert.equal(f(false, true, false), 'home', 'an iPhone has none');
  assert.equal(f(true, true, true), 'none', 'opened from the Home Screen: no browser bars to lose');
});
test('STAGE-FULL: off until chosen, then kept with the other choices for this device', () => {
  const mem = {}; globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };
  try {
    const P = require('../../js/oot-stage-settings.js');
    assert.equal(P.prefs().full, false); P.setPrefs({ songInfo: true }); P.setPrefs({ full: true });
    assert.deepEqual(P.prefs(), { songInfo: true, lineButtons: false, full: true, awake: true });
  } finally { delete globalThis.localStorage; }
});
