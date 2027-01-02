// LEAVE-DELETE-ERRORS (Dec 24): the pure parts of the automatic error reports (js/oot-error-log.js), the typed
// confirmation for deleting a band (js/oot-leave-band.js) and the sign-in kind that picks "Confirm it's you"
// (js/oot-delete-account.js). No emulator, no browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const EL = require('../../js/oot-error-log.js');
const LB = require('../../js/oot-leave-band.js');
const DA = require('../../js/oot-delete-account.js');
const O = 'https://app.example.test';

test('LDE-U1 reports carry no personal details: emails, phone numbers, long numbers, tokens, ids, quoted text and known names go', () => {
  const names = ['Jo Marsh', 'The Night Owls', 'pat@example.test'];
  const raw = 'Save failed for Jo Marsh (jo.marsh@example.test) in The Night Owls, call +1 (555) 014-2123, card 4111111111111111, ' +
    'token=abc.def Bearer ya29.secret uid Xk3pQ9zLm2Wn8Rt5Yv7Bc4Ds1Fg6 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig at https://app.example.test/x?oobCode=ZZZ&apiKey=K ' +
    'said "see you Friday Marsh" note \u201cprivate words\u201d reading \'name\' of \'Jo wrote this\'';
  const m = EL.clean(raw, names, 400);
  for (const bad of ['Jo', 'Marsh', 'jo.marsh', 'Night Owls', '555', '4111', 'abc.def', 'ya29', 'Xk3pQ9', 'eyJ', 'ZZZ', 'apiKey=K', 'see you Friday', 'private words', 'wrote this']) {
    assert.ok(!m.includes(bad), bad + ' left in: ' + m);
  }
  assert.match(m, /\[name\]/); assert.match(m, /\[email\]/); assert.match(m, /\[number\]/); assert.match(m, /\[token\]/);
  assert.match(m, /reading 'name'/, 'a property name stays: it says what broke');
  assert.ok(EL.clean('x'.repeat(500), [], 200).length <= 200);
});

test('LDE-U2 the stack keeps only the app\'s own file names and lines (no address, no query, no other sites), at most 6 frames', () => {
  const st = ['TypeError: Cannot read properties of undefined',
    '    at rBand (https://app.example.test/js/oot-app.js?v=abc:1200:5)',
    '    at https://ads.example.com/tag.js:1:1',
    '    at Object.onSnapshot (https://app.example.test/js/oot-band-access.js:300:9)',
    'chrome-extension://abcdef/content.js:4:4',
    ...Array.from({ length: 10 }, (_, i) => `    at f${i} (https://app.example.test/index.html:${i + 1}:1)`)].join('\n');
  const out = EL.stackOf(st, O, []);
  const lines = out.split('\n');
  assert.equal(lines.length, 6);
  assert.equal(lines[0], 'rBand (oot-app.js:1200)');
  assert.equal(lines[1], 'Object.onSnapshot (oot-band-access.js:300)');
  assert.ok(!/https?:|ads\.example|extension|\?v=/.test(out), out);
  assert.equal(EL.stackOf('', O, []), '');
});

test('LDE-U3 the browser family only, never the full user-agent; a report has exactly the fields the rules allow', () => {
  assert.equal(EL.browserOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1'), 'Safari 17 \u00b7 iOS');
  assert.equal(EL.browserOf('Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/23.0 Chrome/115.0.0.0 Mobile Safari/537.36'), 'Samsung 23 \u00b7 Android');
  assert.equal(EL.browserOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 Edg/120.0'), 'Edge 120 \u00b7 Windows');
  assert.equal(EL.browserOf(''), 'Other \u00b7 Other');
  const e = EL.entry({ message: 'Boom for Sam Ruiz', source: O + '/js/oot-app.js', line: 9, screen: 'songs', at: 1, build: 'band-1' }, O);
  const r = EL.reportOf(Object.assign({}, e, { n: 3 }), { stack: '', origin: O, ua: 'Chrome/120 Android', names: ['Sam Ruiz'] });
  assert.deepEqual(Object.keys(r).sort(), ['b', 'br', 'f', 'm', 'n', 's', 'st']);
  assert.equal(r.m, 'Boom for [name]'); assert.equal(r.f, 'oot-app.js:9'); assert.equal(r.n, 3);
  assert.equal(EL.reportOf({ m: '', f: '', n: 0 }, {}).m, 'Error');
  assert.equal(EL.reportOf({ m: 'a', n: 99999 }, {}).n, 9999);
});

test('LDE-U4 the UTC day matches the rules\' utcDay() (no leading zeros)', () => {
  assert.equal(EL.utcDay(Date.UTC(2026, 11, 24, 23, 59)), '2026-12-24');
  assert.equal(EL.utcDay(Date.UTC(2027, 0, 5, 0, 1)), '2027-1-5');
});

test('LDE-U5 the send stops at 20 a day without writing, and starts again the next day', async () => {
  const writes = [];
  const fake = (gate) => ({
    doc: () => ({ get: async () => ({ exists: !!gate, data: () => gate }) }),
    collection: () => ({ doc: () => ({ id: 'A'.repeat(20) }) }),
    batch: () => ({ set: (ref, v) => writes.push(v), commit: async () => {} })
  });
  const now = Date.UTC(2026, 11, 24, 12);
  assert.equal(await EL.send(fake({ d: '2026-12-24', c: 20 }), 'u', { m: 'x' }, 'TS', now), false);
  assert.equal(writes.length, 0);
  assert.equal(await EL.send(fake({ d: '2026-12-24', c: 4 }), 'u', { m: 'x' }, 'TS', now), true);
  assert.deepEqual(writes[1], { d: '2026-12-24', c: 5, last: 'A'.repeat(20) });
  assert.equal(writes[0].at, 'TS');
  writes.length = 0;
  assert.equal(await EL.send(fake({ d: '2026-12-23', c: 20 }), 'u', { m: 'x' }, 'TS', now), true);
  assert.equal(writes[1].c, 1);
});

test('LDE-U6 deleting a band asks for its name: case, extra spaces and curly quotes don\'t matter; anything else does', () => {
  assert.equal(LB.namesBand('the night owls', 'The Night Owls'), true);
  assert.equal(LB.namesBand('  The   Night Owls ', 'The Night Owls'), true);
  assert.equal(LB.namesBand('Pat\u2019s Band', "Pat's Band"), true);
  assert.equal(LB.namesBand('Night Owls', 'The Night Owls'), false);
  assert.equal(LB.namesBand('', ''), false);
});

test('LDE-U7 "Confirm it\'s you" follows how the account signs in', () => {
  assert.equal(DA.providerOf({ providerData: [{ providerId: 'password' }] }), 'password');
  assert.equal(DA.providerOf({ providerData: [{ providerId: 'google.com' }] }), 'google');
  assert.equal(DA.providerOf({ providerData: [{ providerId: 'google.com' }, { providerId: 'password' }] }), 'password');
  assert.equal(DA.providerOf({ providerData: [] }), 'other');
});

test('LDE-U8 a deletion cut off part-way is said once as the app opens, only to that account; Keep my account ends it, and finishing asks for the password again', async () => {
  const kept = {}; globalThis.localStorage = { getItem: (k) => (k in kept ? kept[k] : null), setItem: (k, v) => { kept[k] = v; }, removeItem: (k) => { delete kept[k]; } };
  try {
    const fresh = () => { const at = require.resolve('../../js/oot-delete-account.js'); delete require.cache[at]; return require(at); };
    const asked = [], ctx = (yes) => () => ({ uid: 'u1', db: {}, auth: { currentUser: null }, confirm: (o) => { asked.push(o); return Promise.resolve(yes); }, toast() {}, myBands: () => Promise.resolve([]) });
    assert.equal(await fresh().unfinished('u1', ctx(false)), false); assert.equal(asked.length, 0, 'nothing was under way');
    kept[DA.HALF_KEY] = 'u1';
    await fresh().unfinished('someone-else', ctx(false)); assert.equal(asked.length, 0, 'another account on this phone');
    const one = fresh();
    await assert.rejects(one.unfinished('u1', ctx(true)), /signed-out/, 'on to "Confirm it\'s you" (here: no one signed in)');
    assert.equal(asked[0].title, 'Your account isn\u2019t deleted yet'); assert.match(asked[0].message, /Delete it again to finish\./);
    await one.unfinished('u1', ctx(true)); assert.equal(asked.length, 1, 'once each time the app opens');
    assert.equal(kept[DA.HALF_KEY], 'u1', 'not finished: asked again next time');
    await fresh().unfinished('u1', ctx(false)); assert.equal(asked.length, 2); assert.equal(kept[DA.HALF_KEY], undefined);
    await fresh().unfinished('u1', ctx(true)); assert.equal(asked.length, 2, 'they kept it: never asked again');
  } finally { delete globalThis.localStorage; }
});
