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
  // Typed without apostrophes: still the same song.
  assert.equal(pickHit({ response: { hits: [song("Ain't Talkin' 'Bout Love", 'Van Halen', 'https://genius.com/Van-halen-aint-talkin-bout-love-lyrics')] } }, 'Aint Talkin Bout Love', 'Van Halen').title, "Ain't Talkin' 'Bout Love");
});

// ── BPM-DEEZER: GET /bpm (Deezer's public API, no key; answered here in Deezer's own format) ──
const dz = (id, title, title_short, artist, extra = {}) => Object.assign({ id, title, title_short, duration: 200, artist: { id: 1, name: artist } }, extra);
function deezer(search, tracks, status = 200) {
  const calls = [];
  const fetch = async (url) => {
    url = String(url);
    if (url.startsWith('https://www.googleapis.com/')) return { ok: true, status: 200, json: async () => ({ keys: [jwk] }) };
    calls.push(url);
    if (status !== 200) return { ok: false, status, json: async () => ({}) };
    const m = url.match(/^https:\/\/api\.deezer\.com\/track\/(\d+)$/);
    if (m) return { ok: true, status: 200, json: async () => (tracks[m[1]] !== undefined ? { id: +m[1], bpm: tracks[m[1]] } : { error: { type: 'DataException', message: 'no data', code: 800 } }) };
    return { ok: true, status: 200, json: async () => search };
  };
  return { deps: { fetch, now: () => NOW }, calls };
}
const bpmReq = (tok, q, origin = ORIGIN) => new Request('https://lyrics.example.workers.dev/bpm' + q, { headers: Object.assign({ Origin: origin }, tok ? { Authorization: 'Bearer ' + tok } : {}) });

test('LW5 /bpm: the matching studio track\'s tempo, rounded, with its deezer.com page; "0" (unknown) tries the next match', async () => {
  _test.resetKeys();
  let w = deezer({ data: [dz(3135556, "Ain't Talkin' 'Bout Love (2015 Remaster)", "Ain't Talkin' 'Bout Love", 'Van Halen'), dz(3135557, "Ain't Talkin' 'Bout Love", "Ain't Talkin' 'Bout Love", 'Van Halen'), dz(9, "Ain't Talkin' 'Bout Love", "Ain't Talkin' 'Bout Love", 'Tribute Players')] }, { 3135557: 139.7, 3135556: 139.6 });
  // Typed without apostrophes, as Rich did.
  let r = await handle(bpmReq(await token(), '?title=Aint%20Talkin%20Bout%20Love&artist=Van%20Halen'), Object.assign({}, ENV, { GENIUS_TOKEN: '' }), w.deps);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, source: 'deezer', found: true, bpm: 140, title: "Ain't Talkin' 'Bout Love", artist: 'Van Halen', url: 'https://www.deezer.com/track/3135557' });
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(w.calls[0], 'https://api.deezer.com/search?q=' + encodeURIComponent('artist:"Van Halen" track:"Aint Talkin Bout Love"') + '&limit=5', 'Deezer search, no key');
  assert.equal(w.calls[1], 'https://api.deezer.com/track/3135557', 'the plain studio track before the remaster');
  assert.equal(w.calls.length, 2, 'the remaster is a lesser match: not asked once the plain track has a tempo');
  // "Any Way You Want It (2024 Remaster)" answers 0: the next match.
  w = deezer({ data: [dz(11, 'Any Way You Want It (2024 Remaster)', 'Any Way You Want It', 'Journey'), dz(12, 'Any Way You Want It', 'Any Way You Want It', 'Journey'), dz(13, 'Any Way You Want It (Live)', 'Any Way You Want It', 'Journey')] }, { 11: 0, 12: 0, 13: 138.2 });
  r = await handle(bpmReq(await token(), '?title=Any%20Way%20You%20Want%20It&artist=Journey'), ENV, w.deps);
  assert.deepEqual(await r.json(), { ok: true, source: 'deezer', found: true, bpm: 138, title: 'Any Way You Want It (Live)', artist: 'Journey', url: 'https://www.deezer.com/track/13' });
  assert.deepEqual(w.calls.slice(1), ['https://api.deezer.com/track/12', 'https://api.deezer.com/track/11', 'https://api.deezer.com/track/13']);
});

test('LW6 /bpm: no match, every tempo 0, or two equal matches far apart: found false with the reason; Deezer busy or down says so', async () => {
  _test.resetKeys();
  const tok = await token();
  const ask = async (w, q = '?title=Back%20on%20the%20Chain%20Gang&artist=Pretenders') => handle(bpmReq(tok, q), ENV, w.deps);
  const gang = (id) => dz(id, 'Back on the Chain Gang', 'Back on the Chain Gang', 'Pretenders');
  assert.deepEqual(await (await ask(deezer({ data: [dz(1, 'Chain Gang', 'Chain Gang', 'Sam Cooke')] }, {}))).json(), { ok: true, source: 'deezer', found: false, why: 'no-match' });
  assert.deepEqual(await (await ask(deezer({ data: [] }, {}))).json(), { ok: true, source: 'deezer', found: false, why: 'no-match' });
  assert.deepEqual(await (await ask(deezer({ data: [gang(2)] }, { 2: 0 }))).json(), { ok: true, source: 'deezer', found: false, why: 'no-tempo' });
  assert.deepEqual(await (await ask(deezer({ data: [gang(2), gang(3)] }, { 2: 153.1, 3: 76.5 }))).json(), { ok: true, source: 'deezer', found: false, why: 'several' });
  const same = await (await ask(deezer({ data: [gang(2), gang(3)] }, { 2: 153.1, 3: 153.4 }))).json();
  assert.deepEqual([same.found, same.bpm, same.url], [true, 153, 'https://www.deezer.com/track/2'], 'two copies of one recording agree');
  // "The" and "&" are ignored, as for lyrics; the artist may be blank.
  const girl = () => deezer({ data: [dz(4, 'American Girl', 'American Girl', 'Tom Petty and the Heartbreakers')] }, { 4: 113.89 });
  assert.equal((await (await ask(girl(), '?title=American%20Girl&artist=Tom%20Petty%20%26%20The%20Heartbreakers')).json()).bpm, 114);
  assert.equal((await (await ask(girl(), '?title=American%20Girl')).json()).bpm, 114);
  assert.equal((await ask(deezer({ error: { type: 'Exception', message: 'Quota limit exceeded', code: 4 } }, {}))).status, 503);
  assert.equal((await ask(deezer({}, {}, 500))).status, 502);
});

test('LW7 /bpm keeps the lyrics route\'s rules: sign-in and origin checked before Deezer is asked; works without a Genius token', async () => {
  _test.resetKeys();
  const w = deezer({ data: [] }, {});
  assert.equal((await handle(bpmReq('', '?title=x'), ENV, w.deps)).status, 401);
  assert.equal((await handle(bpmReq(await token({ aud: 'someone-else' }), '?title=x'), ENV, w.deps)).status, 401);
  assert.equal((await handle(bpmReq(await token(), '?title=x', 'https://evil.example'), ENV, w.deps)).status, 403);
  assert.equal((await handle(bpmReq(await token(), '?artist=x'), ENV, w.deps)).status, 400);
  assert.equal(w.calls.length, 0);
  assert.equal((await handle(bpmReq(await token(), '?title=x'), { FIREBASE_PROJECT_IDS: P, ALLOWED_ORIGINS: ORIGIN }, w.deps)).status, 200, 'no GENIUS_TOKEN needed for tempo');
  assert.equal((await handle(req(await token()), { FIREBASE_PROJECT_IDS: P, ALLOWED_ORIGINS: ORIGIN }, world().deps)).status, 500, 'lyrics still need it');
});
