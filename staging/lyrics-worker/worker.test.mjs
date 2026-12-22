// Unit tests for the lyrics-page finder (node --test staging/lyrics-worker/worker.test.mjs).
// Google's signing keys and Genius are stand-ins (a fetch stub); the sign-in token is signed with a key made here.
// Songs and bands are fictional or public song titles; no real member data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, pickHit, cleanTitle, _test, LOOKUPS_PER_HOUR } from './worker.mjs';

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
  assert.deepEqual(await r.json(), { ok: true, source: 'deezer', ver: 2, found: true, bpm: 140, title: "Ain't Talkin' 'Bout Love", artist: 'Van Halen', url: 'https://www.deezer.com/track/3135557' });
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ORIGIN);
  assert.equal(w.calls[0], 'https://api.deezer.com/search?q=' + encodeURIComponent('artist:"Van Halen" track:"Aint Talkin Bout Love"') + '&limit=5', 'Deezer search, no key');
  assert.equal(w.calls[1], 'https://api.deezer.com/track/3135557', 'the plain studio track before the remaster');
  assert.equal(w.calls.length, 2, 'the remaster is a lesser match: not asked once the plain track has a tempo');
  // "Any Way You Want It (2024 Remaster)" answers 0: the next match.
  w = deezer({ data: [dz(11, 'Any Way You Want It (2024 Remaster)', 'Any Way You Want It', 'Journey'), dz(12, 'Any Way You Want It', 'Any Way You Want It', 'Journey'), dz(13, 'Any Way You Want It (Live)', 'Any Way You Want It', 'Journey')] }, { 11: 0, 12: 0, 13: 138.2 });
  r = await handle(bpmReq(await token(), '?title=Any%20Way%20You%20Want%20It&artist=Journey'), ENV, w.deps);
  assert.deepEqual(await r.json(), { ok: true, source: 'deezer', ver: 2, found: true, bpm: 138, title: 'Any Way You Want It (Live)', artist: 'Journey', url: 'https://www.deezer.com/track/13' });
  assert.deepEqual(w.calls.slice(1), ['https://api.deezer.com/track/12', 'https://api.deezer.com/track/11', 'https://api.deezer.com/track/13']);
});

test('LW6 /bpm: no match, every tempo 0, or two equal matches far apart: found false with the reason; Deezer busy or down says so', async () => {
  _test.resetKeys();
  const tok = await token();
  const ask = async (w, q = '?title=Back%20on%20the%20Chain%20Gang&artist=Pretenders') => handle(bpmReq(tok, q), ENV, w.deps);
  const gang = (id) => dz(id, 'Back on the Chain Gang', 'Back on the Chain Gang', 'Pretenders');
  assert.deepEqual(await (await ask(deezer({ data: [dz(1, 'Chain Gang', 'Chain Gang', 'Sam Cooke')] }, {}))).json(), { ok: true, source: 'deezer', ver: 2, found: false, why: 'no-match' });
  assert.deepEqual(await (await ask(deezer({ data: [] }, {}))).json(), { ok: true, source: 'deezer', ver: 2, found: false, why: 'no-match' });
  assert.deepEqual(await (await ask(deezer({ data: [gang(2)] }, { 2: 0 }))).json(), { ok: true, source: 'deezer', ver: 2, found: false, why: 'no-tempo' });
  assert.deepEqual(await (await ask(deezer({ data: [gang(2), gang(3)] }, { 2: 153.1, 3: 76.5 }))).json(), { ok: true, source: 'deezer', ver: 2, found: false, why: 'several' });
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

// ── BPM-SEARCH (Rich, Dec 8): two songs Deezer has that the strict search missed. The search answers below follow what
// Deezer gave on Dec 9 for these searches (track ids and tempos as api.deezer.com listed them), trimmed to the fields the
// worker reads. Shortcut: Deezer and Google's keys are answered by a fetch stub; no request leaves the machine.
function deezerBy(searches, tracks) {
  const calls = [];
  const fetch = async (url) => {
    url = String(url);
    if (url.startsWith('https://www.googleapis.com/')) return { ok: true, status: 200, json: async () => ({ keys: [jwk] }) };
    calls.push(url);
    const m = url.match(/^https:\/\/api\.deezer\.com\/track\/(\d+)$/);
    if (m) return { ok: true, status: 200, json: async () => ({ id: +m[1], bpm: tracks[m[1]] }) };
    const q = new URL(url).searchParams.get('q');
    return { ok: true, status: 200, json: async () => ({ data: searches[q] || [] }) };
  };
  return { deps: { fetch, now: () => NOW }, calls };
}
const qOf = (u) => new URL(u).searchParams.get('q');
const plim = async (w) => (await handle(bpmReq(await token(), '?title=Now&artist=The%20Plimsouls'), ENV, w.deps)).json();

test('LW8 /bpm: the strict search finds nothing ("Now" by The Plimsouls): the plain search does; a first match with tempo 0 is skipped', async () => {
  _test.resetKeys();
  const w = deezerBy({ 'The Plimsouls Now': [dz(2199511277, 'Now', 'Now', 'The Plimsouls'), dz(64844357, 'Now', 'Now', 'The Plimsouls'), dz(64844358, 'A Million Miles Away', 'A Million Miles Away', 'The Plimsouls')] },
    { 2199511277: 0, 64844357: 140.6 });
  assert.deepEqual(await plim(w), { ok: true, source: 'deezer', ver: 2, found: true, bpm: 141, title: 'Now', artist: 'The Plimsouls', url: 'https://www.deezer.com/track/64844357' });
  assert.deepEqual(w.calls.map((u) => (/\/search\?/.test(u) ? 'search ' + qOf(u) : u.replace('https://api.deezer.com/', ''))),
    ['search artist:"The Plimsouls" track:"Now"', 'search The Plimsouls Now', 'track/2199511277', 'track/64844357']);
  // Up to five matches are tried: four with tempo 0, then the fifth has it; a sixth is never asked.
  const zeros = [1, 2, 3, 4, 5, 6].map((i) => dz(i, 'Now', 'Now', 'The Plimsouls'));
  const w2 = deezerBy({ 'The Plimsouls Now': zeros }, { 1: 0, 2: 0, 3: 0, 4: 0, 5: 99.6, 6: 120 });
  assert.equal((await plim(w2)).bpm, 100);
  assert.equal(w2.calls.filter((u) => /\/track\//.test(u)).length, 5);
  // Two real tempos that disagree still mean "several".
  assert.deepEqual(await plim(deezerBy({ 'The Plimsouls Now': zeros.slice(0, 3) }, { 1: 0, 2: 140.6, 3: 70.3 })), { ok: true, source: 'deezer', ver: 2, found: false, why: 'several' });
  // Nothing in either search: no-match; a match with no tempo: no-tempo.
  assert.equal((await plim(deezerBy({}, {}))).why, 'no-match');
  assert.equal((await plim(deezerBy({ 'The Plimsouls Now': zeros.slice(0, 1) }, { 1: 0 }))).why, 'no-tempo');
});

test('LW9 /bpm: a title saved from a YouTube video ("Since U Been Gone ( 4K | 60 Fps )") is cleaned before searching', async () => {
  _test.resetKeys();
  const w = deezerBy({ 'artist:"Kelly Clarkson" track:"Since U Been Gone"': [dz(15392707, 'Since U Been Gone', 'Since U Been Gone', 'Kelly Clarkson')] }, { 15392707: 130.8 });
  const r = await handle(bpmReq(await token(), '?title=' + encodeURIComponent('Since U Been Gone ( 4K | 60 Fps )') + '&artist=Kelly%20Clarkson'), ENV, w.deps);
  assert.deepEqual(await r.json(), { ok: true, source: 'deezer', ver: 2, found: true, bpm: 131, title: 'Since U Been Gone', artist: 'Kelly Clarkson', url: 'https://www.deezer.com/track/15392707' });
  assert.equal(qOf(w.calls[0]), 'artist:"Kelly Clarkson" track:"Since U Been Gone"', 'the video\'s words are not sent to Deezer');
  assert.equal(w.calls.length, 2, 'found by the strict search: no plain search');
  // "(Live at …)" is kept at first; when nothing has it, the bracket is dropped as a last try.
  const w2 = deezerBy({ 'Pretenders Back on the Chain Gang': [dz(7, 'Back on the Chain Gang', 'Back on the Chain Gang', 'Pretenders')] }, { 7: 153.1 });
  const r2 = await (await handle(bpmReq(await token(), '?title=' + encodeURIComponent('Back on the Chain Gang (Live at the Paradiso)') + '&artist=Pretenders'), ENV, w2.deps)).json();
  assert.equal(r2.bpm, 153);
  assert.deepEqual(w2.calls.filter((u) => /search/.test(u)).map(qOf), ['artist:"Pretenders" track:"Back on the Chain Gang (Live at the Paradiso)"', 'Pretenders Back on the Chain Gang (Live at the Paradiso)', 'Pretenders Back on the Chain Gang']);
});

test('LW10 cleanTitle: video and reissue words go; song words, live and other brackets stay', () => {
  const cases = [
    ['Since U Been Gone ( 4K | 60 Fps )', 'Since U Been Gone'],
    ['Now (Official Video)', 'Now'], ['Now (Official Music Video)', 'Now'], ['Now (Lyric Video)', 'Now'], ['Now (Lyrics)', 'Now'],
    ['Now (Audio)', 'Now'], ['Now (HD)', 'Now'], ['Now [HD]', 'Now'], ['Now (Official Video) [4K]', 'Now'], ['Now (Remastered 2011)', 'Now'],
    ['Now - Remastered 2011', 'Now'], ['Now - 2011 Remaster', 'Now'], ['Now | Official Audio', 'Now'], ['Now ft. Somebody Else', 'Now'],
    ['Now (feat. Somebody)', 'Now'], ['Now featuring Somebody', 'Now'], ['Now (1080p HD)', 'Now'], ['Now (Official Visualizer)', 'Now'],
    ['(I Can\'t Get No) Satisfaction', '(I Can\'t Get No) Satisfaction'], ['Now (Live at the Roxy)', 'Now (Live at the Roxy)'], ['Now - Live', 'Now - Live'],
    ['Video Killed the Radio Star', 'Video Killed the Radio Star'], ['Radio (2011)', 'Radio (2011)'], ['Love Song (Acoustic)', 'Love Song (Acoustic)'], ['(Official Video)', '(Official Video)']
  ];
  for (const [inp, out] of cases) assert.equal(cleanTitle(inp), out, inp);
  assert.equal(cleanTitle('Kelly Clarkson - Since U Been Gone (Official Video)', 'Kelly Clarkson'), 'Since U Been Gone');
  assert.equal(cleanTitle('Mr. Blue Sky - Electric Light Orchestra', 'Kelly Clarkson'), 'Mr. Blue Sky - Electric Light Orchestra', 'a dash tail that isn\'t video talk stays');
});

// BPM-SPELLING (request 334): the band's spelling and Deezer's differ; the looser key matches after an exact match, and a
// shortened title of three words or more matches the start of Deezer's, last. The artist must still match.
test('LW11 Deezer spellings: Jumpin\' / Jumping, Rock \'N Roll / Rock and Roll, Ex\'s & Oh\'s / Exes and Ohs, a shortened title', async () => {
  const { rankDeezer, looseKey } = await import('./worker.mjs');
  assert.equal(looseKey("Jumpin' Jack Flash"), looseKey('Jumping Jack Flash'));
  assert.equal(looseKey("I Love Rock 'N Roll"), looseKey('I Love Rock and Roll'));
  assert.equal(looseKey("Ex's & Oh's"), looseKey('Exes and Ohs'));
  assert.notEqual(looseKey('Love Shack'), looseKey('Love Shock Treatment'));
  const dz = (id, title, artist) => ({ id, title, title_short: title, artist: { name: artist } });
  const j = { data: [dz(1, 'Crazy Little Thing Called Love', 'Queen'), dz(2, "Jumpin' Jack Flash", 'The Rolling Stones'), dz(3, 'Jumping Jack Flash', 'The Rolling Stones'), dz(4, "Jumpin' Jack Flash", 'Someone Else')] };
  assert.deepEqual(rankDeezer(j, 'Jumping Jack Flash', 'The Rolling Stones').map((h) => h.id), [3, 2], 'exact first, then the looser spelling; another artist never');
  assert.deepEqual(rankDeezer(j, 'Crazy Little Thing', 'Queen').map((h) => h.id), [1]);
  assert.deepEqual(rankDeezer(j, 'Crazy Little', 'Queen').map((h) => h.id), [], 'two words are too short to match a longer title');
});

// FIND-REDESIGN step 1 (request 337): /song answers artist, length, tempo and lyrics page in one call. Deezer and Genius are
// stand-ins shaped like their real answers for public song titles seen Dec 20 2026 (no band data).
const songReq = (tok, q, origin = ORIGIN) => new Request('https://lyrics.example.workers.dev/song' + q, { headers: Object.assign({ Origin: origin }, tok ? { Authorization: 'Bearer ' + tok } : {}) });
function songWorld(searches, tracks, geniusBody = { response: { hits: [] } }, geniusStatus = 200) {
  const calls = [];
  const fetch = async (url) => {
    url = String(url);
    if (url.startsWith('https://www.googleapis.com/')) return { ok: true, status: 200, json: async () => ({ keys: [jwk] }) };
    calls.push(url);
    if (url.startsWith('https://api.genius.com/')) return { ok: geniusStatus < 300, status: geniusStatus, json: async () => geniusBody };
    const m = url.match(/^https:\/\/api\.deezer\.com\/track\/(\d+)$/);
    if (m) return { ok: true, status: 200, json: async () => ({ id: +m[1], bpm: tracks[m[1]] || 0 }) };
    return { ok: true, status: 200, json: async () => ({ data: searches[new URL(url).searchParams.get('q')] || [] }) };
  };
  return { deps: { fetch, now: () => NOW }, calls };
}
const t = (id, title, artist, duration, extra = {}) => Object.assign({ id, title, title_short: title.replace(/\s*\([^)]*\)$/, ''), duration, rank: 500000, artist: { name: artist }, album: { title: 'Album' } }, extra);
const askSong = async (w, title, artist) => (await handle(songReq(await token(), '?title=' + encodeURIComponent(title) + '&artist=' + encodeURIComponent(artist)), ENV, w.deps)).json();

test('LW12 /song: one call gives length, tempo and the lyrics page; live, karaoke and Christmas copies never count ("Jenny/867-5309")', async () => {
  _test.resetKeys();
  const w = songWorld({
    'Tommy Tutone Jenny/867-5309': [t(1, 'Jenny / 867-5309 (In Concert)', 'Tommy Tutone', 476), t(2, '867-5309/Jenny (Made Popular By Tommy Tutone) [Vocal Version]', 'Party Tyme Karaoke', 223), t(3, '867-5309 / Jenny (Christmas Version)', 'Tommy Tutone', 238)],
    'Tommy Tutone 867-5309': [t(4, '867-5309 / Jenny', 'Tommy Tutone', 225), t(5, '867-5309 / Jenny', 'Tommy Tutone', 226), t(6, '867-5309 / Jenny (Live)', 'Tommy Tutone', 476)]
  }, { 1: 140, 3: 120, 4: 138.2, 5: 138 }, { response: { hits: [song('867-5309/Jenny', 'Tommy Tutone', 'https://genius.com/Tommy-tutone-867-5309-jenny-lyrics')] } });
  const r = await askSong(w, 'Jenny/867-5309', 'Tommy Tutone');
  assert.equal(r.ok, true); assert.equal(r.ver, 3); assert.equal(r.found, true);
  assert.deepEqual(r.dur, { state: 'found', value: 225 }, 'the studio length, not the 7:56 concert one');
  assert.equal(r.bpm.state, 'found'); assert.equal(r.bpm.value, 138);
  assert.equal(r.match.url, 'https://www.deezer.com/track/4');
  assert.deepEqual(r.artist, { state: 'same', value: 'Tommy Tutone' });
  // FIND-POLISH (request 343): Genius lists "867-5309/Jenny", which the band's "Jenny/867-5309" misses; asked again with
  // Deezer's title, the page is found.
  assert.deepEqual([r.lyrics.state, r.lyrics.url], ['found', 'https://genius.com/Tommy-tutone-867-5309-jenny-lyrics']);
  assert.ok(w.calls.some((u) => qOf(u) === 'Tommy Tutone 867-5309'), 'each half of a slash title is searched');
  assert.ok(!w.calls.some((u) => /track\/(1|2|3|6)$/.test(u)), 'no tempo is asked for a live, karaoke or Christmas copy');
});

test('LW13 /song: the most common tempo wins (138 over one 150); half time counts as the same feel; an even split is "several"', async () => {
  _test.resetKeys();
  const { groups } = await import('./worker.mjs');
  assert.equal(groups([150, 138, 138, 138], 'bpm')[0].value, 138);
  assert.equal(groups([75, 150, 151], 'bpm')[0].n, 3, '75 and 150 are one feel');
  assert.equal(groups([150, 151, 75], 'bpm')[0].value, 150, 'the value at its usual speed');
  const j = [t(11, 'Any Way You Want It', 'Journey', 201), t(12, 'Any Way You Want It', 'Journey', 202), t(13, 'Any Way You Want It', 'Journey', 201), t(14, 'Any Way You Want It (Live at The Summit)', 'Journey', 240)];
  const w = songWorld({ 'artist:"Journey" track:"Any Way You Want It"': j, 'Journey Any Way You Want It': j }, { 11: 149.8, 12: 138.3, 13: 138.3, 14: 155 }, { response: { hits: [song('Any Way You Want It', 'Journey', 'https://genius.com/Journey-any-way-you-want-it-lyrics')] } });
  const r = await askSong(w, 'Any Way You Want It', 'Journey');
  assert.deepEqual([r.bpm.state, r.bpm.value, r.bpm.votes, r.bpm.of], ['found', 138, 2, 3]);
  assert.deepEqual(r.lyrics, { state: 'found', url: 'https://genius.com/Journey-any-way-you-want-it-lyrics', title: 'Any Way You Want It', artist: 'Journey' });
  const w2 = songWorld({ 'Brown Eyed Girl': [t(21, 'Brown Eyed Girl', 'Van Morrison', 183), t(22, 'Brown Eyed Girl', 'Van Morrison', 183)] }, { 21: 150, 22: 158 });
  const r2 = await askSong(w2, 'Brown Eyed Girl', '');
  assert.deepEqual([r2.bpm.state, r2.bpm.why], ['none', 'several'], 'two copies far apart: left for the band');
});

test('LW14 /song: lengths that disagree are offered, not filled; a blank artist is the most played one, offered when it isn\'t clear', async () => {
  _test.resetKeys();
  const w = songWorld({ 'Modern English I Melt With You': [t(31, 'I Melt With You', 'Modern English', 251), t(32, 'I Melt With You', 'Modern English', 277)] }, { 31: 153 });
  const r = await askSong(w, 'I Melt With You', 'Modern English');
  assert.deepEqual(r.dur, { state: 'review', value: 251, others: [277] });
  const many = (id, a, rank) => t(id, 'Valerie', a, 219, { rank });
  const w2 = songWorld({ 'Valerie': [many(41, 'Mark Ronson', 900000), many(42, 'Mark Ronson', 800000), many(43, 'The Zutons', 300000), many(44, 'A Tribute Band', 1000)] }, { 41: 106 });
  const r2 = await askSong(w2, 'Valerie', '');
  assert.deepEqual(r2.artist, { state: 'found', value: 'Mark Ronson' }, '1.7M of 2M plays');
  const w3 = songWorld({ 'Valerie': [many(51, 'Mark Ronson', 500000), many(52, 'The Zutons', 450000)] }, {});
  assert.equal((await askSong(w3, 'Valerie', '')).artist.state, 'review', 'close: offered for a look');
});

test('LW15 /song: nothing on Deezer is "no-match"; Deezer busy refuses; Genius busy still answers the rest; sign-in comes first', async () => {
  _test.resetKeys();
  const w = songWorld({}, {});
  const r = await askSong(w, 'Our Own Original Song', 'Fictional Practice Band');
  assert.equal(r.found, false); assert.equal(r.why, 'no-match'); assert.equal(r.ver, 3);
  const busy = { deps: { now: () => NOW, fetch: async (url) => (String(url).startsWith('https://www.googleapis.com/') ? { ok: true, status: 200, json: async () => ({ keys: [jwk] }) } : { ok: false, status: 429, json: async () => ({}) }) } };
  const rb = await handle(songReq(await token(), '?title=Love%20Shack&artist=The%20B-52%27s'), ENV, busy.deps);
  assert.equal(rb.status, 503); assert.deepEqual(await rb.json(), { ok: false, source: 'deezer', ver: 3, error: 'busy' });
  const j = [t(61, 'Love Shack', "The B-52's", 320), t(62, 'Love Shack', "The B-52's", 321)];
  const wg = songWorld({ 'artist:"The B-52\'s" track:"Love Shack"': j, "The B-52's Love Shack": j }, { 61: 133, 62: 133 }, {}, 429);
  const rg = await askSong(wg, 'Love Shack', "The B-52's");
  assert.equal(rg.bpm.value, 133); assert.deepEqual(rg.lyrics, { state: 'none', why: 'busy' });
  const w4 = songWorld({}, {});
  const rn = await handle(songReq(null, '?title=Love%20Shack&artist=x'), ENV, w4.deps);
  assert.equal(rn.status, 401); assert.equal(w4.calls.length, 0, 'nothing asked without a sign-in');
  const noGenius = Object.assign({}, ENV, { GENIUS_TOKEN: '' });
  const r5 = await (await handle(songReq(await token(), '?title=Love%20Shack&artist=The%20B-52%27s'), noGenius, wg.deps)).json();
  assert.deepEqual(r5.lyrics, { state: 'none', why: 'not-set-up' }, 'works without a Genius token');
});

test('LW16 /song: an artist a letter off still matches ("Bill Hailey and the Comets"); a bracketed lead-in title still matches; Heart is not Hart', async () => {
  _test.resetKeys();
  const { sameArtist } = await import('./worker.mjs');
  assert.equal(sameArtist('Bill Hailey and the Comets', 'Bill Haley & His Comets'), true);
  assert.equal(sameArtist('Neil Diamon', 'Neil Diamond'), true);
  assert.equal(sameArtist('Heart', 'Hart'), false, 'short names must match closely');
  assert.equal(sameArtist('Eagles', 'Beatles'), false);
  assert.equal(sameArtist('ZZ Top', 'ZZ Ward'), false);
  // Deezer's real listing (Dec 20 2026): "(We're Gonna) Rock Around The Clock" by Bill Haley & His Comets, 2:10.
  const rc = [t(61, "(We're Gonna) Rock Around The Clock", 'Bill Haley & His Comets', 130), t(62, "(We're Gonna) Rock Around The Clock", 'Bill Haley & His Comets', 131), t(63, 'Rock Around The Clock', 'Rock Tribute Band', 150)];
  const w = songWorld({ 'Rock Around the Clock': rc }, { 61: 181, 62: 181 });
  const r = await askSong(w, 'Rock Around the Clock', 'Bill Hailey and the Comets');
  assert.equal(r.found, true);
  assert.deepEqual(r.dur, { state: 'found', value: 130 });
  assert.equal(r.bpm.value, 181);
  assert.equal(r.match.artist, 'Bill Haley & His Comets');
  assert.ok(w.calls.some((u) => qOf(u) === 'Rock Around the Clock'), 'the title alone is searched last when the artist spelling hides it');
  assert.ok(!w.calls.some((u) => /track\/63$/.test(u)), 'another artist\'s copy never counts');
});

test('LW17 /song: a nickname matches ("Doobies"); Genius is asked again with Deezer\'s spelling ("Lovin" finds "Loving You (Doctor, Doctor)")', async () => {
  _test.resetKeys();
  const { sameArtist } = await import('./worker.mjs');
  assert.equal(sameArtist('Doobies', 'The Doobie Brothers'), true);
  assert.equal(sameArtist('Eagles', 'Beatles'), false);
  const cg = [t(71, 'China Grove', 'The Doobie Brothers', 196), t(72, 'China Grove', 'The Doobie Brothers', 196)];
  const w = songWorld({ 'China Grove': cg }, { 71: 147, 72: 147 }, { response: { hits: [song('China Grove', 'The Doobie Brothers', 'https://genius.com/The-doobie-brothers-china-grove-lyrics')] } });
  const r = await askSong(w, 'China Grove', 'Doobies');
  assert.deepEqual([r.found, r.dur.value, r.bpm.value, r.match.artist], [true, 196, 147, 'The Doobie Brothers']);
  assert.equal(r.lyrics.state, 'found');
  const bc = [t(81, 'Bad Case of Loving You (Doctor, Doctor)', 'Robert Palmer', 192), t(82, 'Bad Case of Loving You (Doctor, Doctor)', 'Robert Palmer', 191)];
  const w2 = songWorld({ 'Robert Palmer Bad Case of Lovin You': bc }, { 81: 148, 82: 148 }, { response: { hits: [song('Bad Case of Loving You (Doctor, Doctor)', 'Robert Palmer', 'https://genius.com/Robert-palmer-bad-case-of-loving-you-doctor-doctor-lyrics')] } });
  const r2 = await askSong(w2, 'Bad Case of Lovin You', 'Robert Palmer');
  assert.deepEqual([r2.lyrics.state, r2.lyrics.url], ['found', 'https://genius.com/Robert-palmer-bad-case-of-loving-you-doctor-doctor-lyrics']);
});

test('LW-LIMIT one account gets a fair share of lookups per hour, counted in the shared store; another account is not affected', async () => {
  _test.resetKeys();
  const store = new Map();
  const RATE = { get: async (k) => store.get(k) ?? null, put: async (k, v) => { store.set(k, v); } };
  const env = Object.assign({}, ENV, { RATE });
  const w = world();
  const dana = await token(), lee = await token({ sub: 'lee' });
  for (let i = 0; i < LOOKUPS_PER_HOUR; i++) assert.equal((await handle(req(dana), env, w.deps)).status, 200, 'lookup ' + (i + 1));
  const over = await handle(req(dana), env, w.deps);
  assert.equal(over.status, 503);
  assert.deepEqual(await over.json(), { ok: false, error: 'busy', why: 'limit' });
  assert.equal(w.calls.length, LOOKUPS_PER_HOUR, 'the over-limit request never reached Genius');
  assert.equal((await handle(req(lee), env, w.deps)).status, 200, 'a bandmate still gets answers');
});
