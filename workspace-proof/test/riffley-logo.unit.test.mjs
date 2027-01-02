// RIFFLEY'S LOGO IS LOCKED (Dec 30): "lock it in so it never changes." Don't update these fingerprints to make this pass;
// put the files back. Only the bandleader can ask for a different logo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
// Jan 2: the bandleader picked new colours ("I like number one", 5A). Same shapes: RL3 holds them to the locked ones.
const LOCKED = {
  'Riffley.svg': '31a554f20aae1934f9098daeb9244327c208b0efd0d7aa9bad79787ff9784a94',
  'Riffley-dark.svg': '0cc1b0fbdf0681161942bf0cc1ae94923e68cceda38e599ccb800dde5fa6318b',
  'Riffley-light.svg': 'bd899649c98f6a32b5b0cf88689b2dbbb47725fdd8973192f1c60d0858cdae75',
};
test('RL1 the locked Riffley logo files have not changed', () => {
  for (const [f, want] of Object.entries(LOCKED)) {
    const got = createHash('sha256').update(readFileSync(new URL('../../brand/' + f, import.meta.url))).digest('hex');
    assert.equal(got, want, 'brand/' + f + ' is locked: restore it from git');
  }
});
test('RL2 the assistant screen shows the locked logo at its own shape', () => {
  const ui = readFileSync(new URL('../../js/oot-assist-ui.js', import.meta.url), 'utf8');
  assert.ok(ui.includes('src="brand/Riffley.svg" alt="" width="99" height="40"'));
});
test('RL3 the new colours are on the locked shapes, and are the picked ones', () => {
  const read = (f) => readFileSync(new URL('../../brand/' + f, import.meta.url), 'utf8'), shapes = (s) => [...s.matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(shapes(read('Riffley.svg')), shapes(read('Riffley-dark.svg')));
  assert.deepEqual([...read('Riffley.svg').matchAll(/fill="(#[^"]+)"/g)].map((m) => m[1]), ['#B8007E', '#2414D8', '#2A0650', '#2A0650']);
});
// "Don't miss any riffley logo replacements" (Jan 2). 
test('RL4 nothing in the app uses an old Riffley logo', () => {
  const root = new URL('../../', import.meta.url), list = (d) => readdirSync(new URL(d, root)).filter((f) => /\.(js|css|html|json|webmanifest)$/.test(f)).map((f) => d + f);
  const old = [...list('./'), ...list('js/'), ...list('css/')].filter((f) => /Riffley-(?:dark|light)|rif-ic/.test(readFileSync(new URL(f, root), 'utf8')));
  assert.deepEqual(old, [], 'these still show an old one');
});
