// Unit tests for the lyrics-page finder (node --test staging/lyrics-worker/worker.test.mjs).
// Google's signing keys and Genius are stand-ins (a fetch stub); the sign-in token is signed with a key made here.
// Songs and bands are fictional or public song titles; no real member data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, pickHit, _test } from './worker.mjs';

const P = 'oot-staging-test';
const ORIGIN = 'https://oot-staging-test.web.app';
const ENV = { FIREBASE_PROJECT_IDS: P + ', other-test-project', ALLOWED_ORIGINS: ORIGIN, GENIUS_TOKEN: 'genius-test-not-real' };
const NOW = Date.UTC(2026, 11, 8, 18, 0, 0);
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
let keyPair, jwk;
async function token(over = {}) {
  if (!keyPair) {
    keyPair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
    jwk = Object.assign(await crypto.subtle.exportKey('jwk', keyPair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
  }
  const t = Math.floor(NOW / 1000);
  const aud = over.aud || P;
  const h = enc({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
  const c = enc(Object.assign({ aud, iss: 'https://securetoken.google.com/' + aud, sub: 'dana', iat: t - 60, exp: t + 3000 }, over));
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(h + '.' + c))).toString('base64url');
  return h + '.' + c + '.' + sig;
}
const song = (title, artist, url, extra = {}) => ({ type: 'song', result: Object.assign({ title, url, primary_artist: { name: artist }, lyrics_state: 'complete' }, extra) });
const GENIUS = { response: { hits: [
  song('Manic Monday (Live)', 'The Bangles', 'https://genius.com/The-bangles-manic-monday-live-lyrics'),
  song('Manic Monday', 'Prince', 'https://genius.com/Prince-manic-monday-lyrics'),
  song('Manic Monday', 'The Bangles', 'https://genius.com/The-bangles-manic-monday-lyrics')
] } };
function world(geniusStatus = 200, body = GENIUS) {
  const calls = [];
  const fetch = async (url, opt) => {
    url = String(url);
    if (url.startsWith('https://www.googleapis.com/')) return { ok: true, status: 200, json: async () => ({ keys: [jwk] }) };
    calls.push({ url, auth: opt && opt.headers && opt.headers.Authorization });
    return { ok: geniusStatus < 300, status: geniusStatus, json: async () => body };
  };
  return { deps: { fetch, now: () => NOW }, calls };
}
const req = (tok, q = '?title=Manic%20Monday&artist=The%20Bangles', origin = ORIGIN) => new Request('https://lyrics.example.workers.dev/' + q, { headers: Object.assign({ Origin: origin }, tok ? { Authorization: 'Bearer ' + tok } : {}) });

test('LW1 a signed-in user gets the matching Genius page: same title and artist, not a live or cover version', async () => {
  _test.resetKeys();
  const w = world();
  const r = await handle(req(await token()), ENV, w.deps);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, found: true, url: 'https://genius.com/The-bangles-manic-monday-lyrics', title: 'Manic Monday', artist: 'The Bangles' });
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(w.calls.length, 1);
  assert.equal(w.calls[0].auth, 'Bearer genius-test-not-real', 'the Genius token is sent by the worker, never by the phone');
  assert.match(w.calls[0].url, /^https:\/\/api\.genius\.com\/search\?q=Manic%20Monday%20The%20Bangles$/);
});

test('LW2 no sign-in, another project\'s sign-in, an expired one or another site: refused before Genius is asked', async () => {
  _test.resetKeys();
  const w = world();
  assert.equal((await handle(req(''), ENV, w.deps)).status, 401);
  assert.equal((await handle(req(await token({ aud: 'someone-else' })), ENV, w.deps)).status, 401);
  assert.equal((await handle(req(await token({ exp: Math.floor(NOW / 1000) - 10 })), ENV, w.deps)).status, 401);
  assert.equal((await handle(req(await token(), undefined, 'https://evil.example'), ENV, w.deps)).status, 403);
  assert.equal(w.calls.length, 0);
  // A second accepted project (e.g. the live app later) works with the same worker.
  assert.equal((await handle(req(await token({ aud: 'other-test-project' })), ENV, w.deps)).status, 200);
});

test('LW3 nothing close enough: found false; Genius busy or down and missing setup say so', async () => {
  _test.resetKeys();
  assert.deepEqual(await (await handle(req(await token(), '?title=Harbor%20Night%20Blues&artist=Fictional%20Fridays'), ENV, world().deps)).json(), { ok: true, found: false });
  assert.equal((await handle(req(await token()), ENV, world(429).deps)).status, 503);
  assert.equal((await handle(req(await token()), ENV, world(500).deps)).status, 502);
  assert.equal((await handle(req(await token()), Object.assign({}, ENV, { GENIUS_TOKEN: '' }), world().deps)).status, 500);
  assert.equal((await handle(req(await token(), '?artist=x'), ENV, world().deps)).status, 400);
  assert.equal((await handle(new Request('https://lyrics.example.workers.dev/', { method: 'POST', headers: { Origin: ORIGIN } }), ENV, world().deps)).status, 405);
});

test('LW4 pickHit: "The", brackets and "&" are ignored; only genius.com song pages; artist may be blank', () => {
  const j = { response: { hits: [song('Brown Eyed Girl', 'Van Morrison', 'https://genius.com/Van-morrison-brown-eyed-girl-lyrics')] } };
  assert.equal(pickHit(j, 'Brown Eyed Girl', '').url, 'https://genius.com/Van-morrison-brown-eyed-girl-lyrics');
  assert.equal(pickHit(j, 'brown eyed girl (remastered)', 'Van Morrison').artist, 'Van Morrison');
  assert.equal(pickHit({ response: { hits: [song('September', 'Earth, Wind & Fire', 'https://evil.example/x-lyrics')] } }, 'September', 'Earth, Wind & Fire'), null);
  assert.equal(pickHit({ response: { hits: [song('Valerie', 'Amy Winehouse', 'https://genius.com/Amy-winehouse-valerie-lyrics', { lyrics_state: 'unreleased' })] } }, 'Valerie', 'Amy Winehouse'), null);
  assert.equal(pickHit(null, 'x', 'y'), null);
});
