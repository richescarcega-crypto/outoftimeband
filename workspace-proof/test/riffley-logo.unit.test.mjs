// RIFFLEY'S LOGO IS LOCKED (Dec 30): "lock it in so it never changes." Don't update these fingerprints to make this pass;
// put the files back. Only the bandleader can ask for a different logo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const LOCKED = {
  'Riffley-dark.svg': '0cc1b0fbdf0681161942bf0cc1ae94923e68cceda38e599ccb800dde5fa6318b',
  'Riffley-light.svg': 'bd899649c98f6a32b5b0cf88689b2dbbb47725fdd8973192f1c60d0858cdae75',
  'Riffley-name-dark.svg': '828579ab534f5066771ed772c381d872dd0c3f81325fecd659be755d834af7d9',
  'Riffley-name-light.svg': '970277770f172e44e4d8f5a216e0c4b7764519b2cc82175e47a82807507ae981',
};
test('RL1 the locked Riffley logo files have not changed', () => {
  for (const [f, want] of Object.entries(LOCKED)) {
    const got = createHash('sha256').update(readFileSync(new URL('../../brand/' + f, import.meta.url))).digest('hex');
    assert.equal(got, want, 'brand/' + f + ' is locked: restore it from git');
  }
});
test('RL2 the assistant screen shows the locked logo at its own shape', () => {
  const ui = readFileSync(new URL('../../js/oot-assist-ui.js', import.meta.url), 'utf8');
  for (const t of ['dark', 'light']) assert.ok(ui.includes('src="brand/Riffley-' + t + '.svg" alt="" width="99" height="40"'), t);
});
