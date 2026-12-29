// The tempo trial helper (TT1-TT4). GetSongBPM and Google's signing keys are stand-ins; the key is made up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handle, answer, _test } from './worker.mjs';
import { _test as keys } from '../lyrics-worker/worker.mjs';

const P = 'oot-staging-test', ORIGIN = 'https://oot-staging-test.web.app', NOW = Date.UTC(2026, 11, 29, 18);
const ENV = { FIREBASE_PROJECT_IDS: P, ALLOWED_ORIGINS: ORIGIN, GETSONG_KEY: 'made-up-key-0123456789' };
const song = (title, artist, tempo, more = {}) => Object.assign({ title, tempo, artist: { name: artist }, uri: 'https://getsongbpm.com/song/x/1', key_of: 'Em', time_sig: '4/4' }, more);
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
let pair, jwk;
async function token(over = {}) {
  if (!pair) { pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']); jwk = Object.assign(await crypto.subtle.exportKey('jwk', pair.publicKey), { kid: 'k1', alg: 'RS256' }); }
  const t = NOW / 1000, aud = over.aud || P, body = enc({ alg: 'RS256', kid: 'k1' }) + '.' + enc(Object.assign({ aud, iss: 'https://securetoken.google.com/' + aud, sub: 'dana', iat: t - 60, exp: t + 3000 }, over));
  return body + '.' + Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(body))).toString('base64url');
}
function world(json, status = 200) {
  const calls = [];
  return { calls, now: () => NOW, fetch: async (u) => { if (/googleapis/.test(u)) return { ok: true, json: async () => ({ keys: [jwk] }) }; calls.push(String(u)); return { ok: status < 300, status, json: async () => json }; } };
}
const ask = (tok, q = '/tempo?title=Quiet%20Pier&artist=Demo%20Band', origin = ORIGIN) => new Request('https://t.example' + q, { headers: Object.assign({ Origin: origin }, tok ? { Authorization: 'Bearer ' + tok } : {}) });

test('TT1 the song’s tempo, key and matched name come back; the key never does', async () => {
  keys.resetKeys(); _test.reset(); const tok = await token(), w = world({ search: [song('Quiet Pier (Live)', 'Demo Band', '96'), song('Quiet Pier', 'Someone Else', '70'), song('Quiet Pier', 'The Demo Band', '84')] });
  const r = await handle(ask(tok), ENV, w), text = await r.text();
  assert.deepEqual(JSON.parse(text), { ok: true, found: true, bpm: 84, key: 'Em', time: '4/4', title: 'Quiet Pier', artist: 'The Demo Band', album: '', url: 'https://getsongbpm.com/song/x/1', others: [96] });
  assert.ok(!text.includes(ENV.GETSONG_KEY)); assert.equal(w.calls.length, 1); assert.equal(new URL(w.calls[0]).searchParams.get('lookup'), 'song:Quiet Pier artist:Demo Band');
});
test('TT2 no sign-in, another project or another site: refused before GetSongBPM is asked', async () => {
  keys.resetKeys(); _test.reset(); const good = await token(), w = world({});
  assert.equal((await handle(ask(''), ENV, w)).status, 401);
  assert.equal((await handle(ask(await token({ aud: 'someone-else' })), ENV, w)).status, 401);
  assert.equal((await handle(ask(good, undefined, 'https://elsewhere.example'), ENV, w)).status, 403);
  assert.equal((await handle(ask(good), Object.assign({}, ENV, { GETSONG_KEY: '' }), w)).status, 500);
  assert.equal(w.calls.length, 0);
});
test('TT3 nothing found, no tempo, a live version asked for, and a wrong artist', () => {
  assert.deepEqual(answer({ search: { error: 'no result' } }, 'Quiet Pier', 'Demo Band'), { found: false, why: 'no-match' });
  assert.equal(answer({ search: [song('Quiet Pier', 'Demo Band', null)] }, 'Quiet Pier', 'Demo Band').why, 'no-tempo');
  assert.deepEqual(answer({ search: [song('Quiet Pier', 'Other People', '70')] }, 'Quiet Pier', 'Demo Band'), { found: false, why: 'no-match', near: { title: 'Quiet Pier', artist: 'Other People' } });
  assert.equal(answer({ search: [song('Quiet Pier', 'Demo Band', '84'), song('Quiet Pier (Live)', 'Demo Band', '96')] }, 'Quiet Pier (Live)', 'Demo Band').bpm, 96);
});
test('TT4 a refused key, a busy answer and a dead one are told apart; the key stays out of the page and the live build', async () => {
  const tok = await token();
  for (const [status, error] of [[401, 'key'], [429, 'busy'], [500, 'getsongbpm']]) { keys.resetKeys(); _test.reset(); assert.equal((await (await handle(ask(tok), ENV, world({}, status))).json()).error, error); }
  const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8');
  assert.doesNotMatch(read('../build-staging.mjs'), /OOT_BPM_KEY|bpm\.json/, 'the key is never built into the test page');
  assert.doesNotMatch(read('../../production/build-live.mjs'), /tempo-trial|oot-staging-tempo/);
  assert.equal(JSON.parse(read('songs.json')).length, 50);
});
