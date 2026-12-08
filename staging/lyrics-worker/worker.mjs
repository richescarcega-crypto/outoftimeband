// Out of Time — lyrics-page and tempo finder (Cloudflare Worker), the app's "lyrics helper".
//
// The app's song lookup asks this worker for a song's lyrics PAGE on Genius when MusicBrainz has none linked.
// Genius refuses requests from web pages and its token must stay secret, so the token lives here, never on a phone.
// It also asks Deezer for a recording's tempo (BPM): Deezer is free and needs no key, but sends no CORS headers, so a
// phone's browser can't ask it directly.
//
// GET /?title=<song>&artist=<artist>   Authorization: Bearer <Firebase ID token of a signed-in app user>
//   -> { ok: true, found: true, url, title, artist }   a Genius song page whose title and artist both match
//   -> { ok: true, found: false }                        nothing that matches well enough
//   -> { ok: false, error }                              not signed in, bad request, not set up, Genius down
// It returns only the page link and names, never lyrics text (the band opens the page on Genius).
//
// GET /bpm?title=<song>&artist=<artist>   same sign-in and origin rules; GENIUS_TOKEN not needed
//   -> { ok: true, source: 'deezer', found: true, bpm, title, artist, url }   bpm rounded; url a deezer.com/track page
//   -> { ok: true, source: 'deezer', found: false, why: 'no-match' | 'no-tempo' | 'several' }
//   -> { ok: false, error }
//
// Configuration (Cloudflare dashboard → the worker → Settings → Variables and Secrets), never in the repository:
//   FIREBASE_PROJECT_IDS  comma-separated Firebase project ids whose sign-ins are accepted   plain variable
//   ALLOWED_ORIGINS       comma-separated app addresses, e.g. https://oot-staging.web.app    plain variable
//   GENIUS_TOKEN          the Genius API "Client Access Token"                              SECRET (encrypt)

const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const GENIUS = 'https://api.genius.com/search?q=';
const DEEZER = 'https://api.deezer.com/';
let jwksCache = { at: 0, keys: [] };

function b64urlBytes(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

async function googleKeys(fetchImpl, now) {
  if (jwksCache.keys.length && now - jwksCache.at < 3600e3) return jwksCache.keys;
  const r = await fetchImpl(JWKS_URL);
  if (!r.ok) throw new Error('jwks ' + r.status);
  const j = await r.json();
  jwksCache = { at: now, keys: j.keys || [] };
  return jwksCache.keys;
}

/** A Firebase ID token for one of the accepted projects, or throws. Returns its claims. */
export async function verifyIdToken(token, projectIds, deps) {
  const now = deps.now();
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('not-a-token');
  const header = b64urlJson(parts[0]);
  const claims = b64urlJson(parts[1]);
  if (header.alg !== 'RS256') throw new Error('bad-alg');
  const jwk = (await googleKeys(deps.fetch, now)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('unknown-key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('bad-signature');
  const t = Math.floor(now / 1000);
  if (projectIds.indexOf(claims.aud) < 0 || claims.iss !== 'https://securetoken.google.com/' + claims.aud) throw new Error('wrong-project');
  if (!(claims.exp > t) || !(claims.iat <= t + 300) || !claims.sub) throw new Error('expired');
  return claims;
}

/** Same normalising as the app's song lookup: lower case, no brackets, "&" = "and", no leading "the". */
export function norm(s) { return String(s == null ? '' : s).toLowerCase().replace(/['’‘`]/g, '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim(); }

/** The Genius hit for this song: same title, the artist's name contained either way, a genius.com song page with lyrics. */
export function pickHit(json, title, artist) {
  const t = norm(title), a = norm(artist);
  const hits = (((json || {}).response || {}).hits || []).filter((h) => h && h.type === 'song' && h.result).map((h) => h.result);
  const ok = hits.filter((r) => {
    const rt = norm(r.title), ra = norm((r.primary_artist || {}).name);
    const url = String(r.url || '');
    return rt === t && (!a || (ra && (ra.indexOf(a) >= 0 || a.indexOf(ra) >= 0))) && /^https:\/\/genius\.com\/[A-Za-z0-9-]+-lyrics$/.test(url) && r.lyrics_state !== 'unreleased';
  });
  if (!ok.length) return null;
  // Prefer the exact title, then anything that isn't a live, demo, remix or acoustic version.
  const raw = String(title || '').trim().toLowerCase();
  const rank = (r) => (String(r.title || '').trim().toLowerCase() === raw ? 0 : 2) + (/\b(live|demo|remix|acoustic|version|edit)\b/i.test(String(r.title || '') + ' ' + String(r.url || '')) ? 1 : 0);
  ok.sort((x, y) => rank(x) - rank(y));
  return { url: ok[0].url, title: String(ok[0].title || ''), artist: String((ok[0].primary_artist || {}).name || '') };
}

/** Deezer search hits for this song, best first: same title (title_short or title), the artist's name contained either
 *  way; the plain studio track before live, remix, demo, acoustic, edit and remaster versions. -> [{ id, title, artist }] */
export function rankDeezer(json, title, artist) {
  const t = norm(title), a = norm(artist);
  const odd = /\b(live|remix|mix|demo|acoustic|edit|version|instrumental|karaoke|remaster(ed)?|mono|session)\b/i;
  const raw = String(title || '').trim().toLowerCase();
  return (((json || {}).data) || []).filter((d) => {
    if (!d || !d.id) return false;
    const ra = norm((d.artist || {}).name);
    return (norm(d.title_short) === t || norm(d.title) === t) && (!a || (ra && (ra.indexOf(a) >= 0 || a.indexOf(ra) >= 0)));
  }).map((d, i) => ({ d, i, rank: (odd.test(String(d.title || '')) ? 2 : 0) + (String(d.title_short || d.title || '').trim().toLowerCase() === raw ? 0 : 1) }))
    .sort((x, y) => x.rank - y.rank || x.i - y.i)
    .map(({ d, rank }) => ({ id: d.id, rank, title: String(d.title || ''), artist: String((d.artist || {}).name || '') }));
}

async function deezerJson(deps, url) {
  let r;
  try { r = await deps.fetch(url); } catch (e) { return { error: 'deezer', status: 502 }; }
  if (r.status === 429) return { error: 'busy', status: 503 };
  if (!r.ok) return { error: 'deezer', status: 502 };
  let j;
  try { j = await r.json(); } catch (e) { return { error: 'deezer', status: 502 }; }
  // Deezer reports errors inside a 200 answer; code 4 is its rate limit.
  if (j && j.error) return j.error.code === 4 ? { error: 'busy', status: 503 } : { error: 'deezer', status: 502 };
  return { j };
}

/** The tempo of this song's recording on Deezer: the best matches in turn (at most 3) until one has a tempo above 0
 *  ("0" is Deezer's "unknown"). When the next match is just as good and Deezer gives it a different tempo (more than 3
 *  BPM apart, e.g. half time), nothing is suggested: the band types its own. */
export async function findBpm(title, artist, deps) {
  const q = (artist ? 'artist:"' + artist.replace(/"/g, ' ') + '" ' : '') + 'track:"' + title.replace(/"/g, ' ') + '"';
  const s = await deezerJson(deps, DEEZER + 'search?q=' + encodeURIComponent(q) + '&limit=5');
  if (s.error) return s;
  const hits = rankDeezer(s.j, title, artist);
  if (!hits.length) return { body: { found: false, why: 'no-match' } };
  let got = null;
  for (const h of hits.slice(0, 3)) {
    if (got && h.rank !== got.h.rank) break;
    const t = await deezerJson(deps, DEEZER + 'track/' + encodeURIComponent(h.id));
    if (t.error) { if (got) break; return t; }
    const bpm = Math.round(+((t.j || {}).bpm) || 0);
    if (!(bpm > 0)) continue;
    if (!got) { got = { h, bpm }; continue; }
    if (Math.abs(bpm - got.bpm) > 3) return { body: { found: false, why: 'several' } };
    break;
  }
  if (got) return { body: { found: true, bpm: got.bpm, title: got.h.title, artist: got.h.artist, url: 'https://www.deezer.com/track/' + got.h.id } };
  return { body: { found: false, why: 'no-tempo' } };
}

const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);

/** The whole request. deps: { fetch, now } (injected in tests). */
export async function handle(request, env, deps) {
  deps = deps || { fetch: (...a) => fetch(...a), now: () => Date.now() };
  const origins = list(env.ALLOWED_ORIGINS);
  const reqOrigin = request.headers.get('Origin') || '';
  const cors = { 'Access-Control-Allow-Origin': origins.indexOf(reqOrigin) >= 0 ? reqOrigin : (origins[0] || ''), 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization', 'Vary': 'Origin' };
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors) });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'GET') return reply(405, { ok: false, error: 'method' });
  const projects = list(env.FIREBASE_PROJECT_IDS);
  const u = new URL(request.url);
  const bpmRoute = /^\/bpm\/?$/.test(u.pathname);
  if (!projects.length || !origins.length || (!bpmRoute && !env.GENIUS_TOKEN)) return reply(500, { ok: false, error: 'not-configured' });
  if (reqOrigin && origins.indexOf(reqOrigin) < 0) return reply(403, { ok: false, error: 'origin' });
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  try { await verifyIdToken(token, projects, deps); } catch (e) { return reply(401, { ok: false, error: 'sign-in' }); }

  const title = String(u.searchParams.get('title') || '').trim().slice(0, 150);
  const artist = String(u.searchParams.get('artist') || '').trim().slice(0, 150);
  if (!title) return reply(400, { ok: false, error: 'request' });
  if (bpmRoute) {
    const b = await findBpm(title, artist, deps);
    if (b.error) return reply(b.status, { ok: false, source: 'deezer', error: b.error });
    return reply(200, Object.assign({ ok: true, source: 'deezer' }, b.body));
  }
  let r;
  try { r = await deps.fetch(GENIUS + encodeURIComponent((title + ' ' + artist).trim()), { headers: { Authorization: 'Bearer ' + env.GENIUS_TOKEN } }); }
  catch (e) { return reply(502, { ok: false, error: 'genius' }); }
  if (r.status === 429) return reply(503, { ok: false, error: 'busy' });
  if (!r.ok) return reply(502, { ok: false, error: 'genius', status: r.status });
  let j = {};
  try { j = await r.json(); } catch (e) { return reply(502, { ok: false, error: 'genius' }); }
  const hit = pickHit(j, title, artist);
  return reply(200, hit ? Object.assign({ ok: true, found: true }, hit) : { ok: true, found: false });
}

export default { fetch: (request, env) => handle(request, env) };
export const _test = { resetKeys() { jwksCache = { at: 0, keys: [] }; } };
