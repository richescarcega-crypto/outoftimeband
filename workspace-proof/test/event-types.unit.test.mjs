// EVT-U: the one table of event types (js/oot-event-types.js): a name, a plural, colours and a drawn icon for each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('../../js/oot-event-types.js');

test('EVT-U1 five types, in the filter and key order, each with one name, a plural and an icon', () => {
  assert.deepEqual(E.TYPES.map((t) => [t.key, t.name, t.plural]), [
    ['gig', 'Gig', 'Gigs'], ['rehearsal', 'Rehearsal', 'Rehearsals'], ['blackout', 'Unavailable', 'Unavailable'],
    ['custom', 'Important date', 'Important dates'], ['personal', 'Personal', 'Personal']]);
  for (const t of E.TYPES) {
    assert.match(E.SYMBOLS[t.key], /currentColor/, t.key + ' draws in its own colour');
    assert.match(t.color + t.light + t.ink + t.lightInk, /^(#[0-9a-f]{6}){4}$/i);
    assert.notEqual(t.color.toLowerCase(), t.light.toLowerCase(), t.key + ' has a light-mode colour');
  }
  assert.equal(new Set(E.TYPES.map((t) => t.color)).size, 5, 'no two types share a colour');
});

test('EVT-U2 icon() points at the shared symbol; decorative unless labelled; chip() pairs it with the name', () => {
  const ico = E.icon('custom', 20, 'x');
  assert.match(ico, /^<svg class="oot-evt-ico oot-evt-custom x" data-evt="custom" width="20" height="20"/);
  assert.match(ico, /<use href="#oot-evt-custom"><\/use>/);
  assert.match(ico, /aria-hidden="true"/);
  assert.match(E.icon('personal', 16, '', true), /role="img" aria-label="Personal"><title>Personal<\/title>/);
  assert.equal(E.icon('nope'), '');
  assert.match(E.chip('custom', 'ag-type'), /^<span class="oot-evt-chip ag-type" data-evt="custom"><svg[^>]*>.*<\/svg><span class="oot-evt-name">Important date<\/span><\/span>$/);
  assert.equal(E.name('blackout'), 'Unavailable');
  assert.equal(E.name('other'), 'Event');
});
