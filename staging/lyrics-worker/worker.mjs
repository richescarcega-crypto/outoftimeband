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
//   -> { ok: true, source: 'deezer', ver: 2, found: true, bpm, title, artist, url }   bpm rounded; url a deezer.com/track page
//   -> { ok: true, source: 'deezer', ver: 2, found: false, why: 'no-match' | 'no-tempo' | 'several' }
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

// BPM-SEARCH (Rich, Dec 8): a title saved from a YouTube video ("Since U Been Gone ( 4K | 60 Fps )") found no tempo.
// The video's extra words are dropped before searching. Conservative: a bracket or a " - …" tail goes only when every
// word in it is video or reissue talk (official, video, lyrics, audio, HD, 4K, 60 fps, remastered 2011…), so
// "(I Can't Get No) Satisfaction" and "(Live at …)" stay. Same rules as cleanTitle in the app's js/oot-song-lookup.js.
const JUNK_WORD = /^(official|officiel|oficial|video|videoclip|clip|music|lyric|lyrics|audio|hd|hq|4k|8k|uhd|\d{3,4}p|\d+|fps|visuali[sz]er|remaster|remastered|version|explicit|with|full|mv|in|high|quality|definition)$/;
const JUNK_STRONG = /\b(official|oficial|video|lyrics?|audio|hd|hq|4k|8k|uhd|fps|\d{3,4}p|visuali[sz]er|remaster(ed)?|mv|quality)\b/i;
function junk(s) {
  s = String(s || '').trim();
  if (/^(ft|feat|featuring)\b/i.test(s)) return true;
  const words = s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return words.length > 0 && JUNK_STRONG.test(s) && words.every((w) => JUNK_WORD.test(w));
}
/** "Since U Been Gone ( 4K | 60 Fps )" -> "Since U Been Gone"; "Now - Remastered 2011" -> "Now"; "Kelly Clarkson - X" -> "X"
 *  when the part before the dash is the artist; "X ft. Y" -> "X". Anything else is left as it is. */
export function cleanTitle(title, artist) {
  const orig = String(title == null ? '' : title).replace(/\s+/g, ' ').trim();
  let t = orig;
  if (artist) { const m = t.match(/^(.+?)\s+[-–—]\s+(.+)$/); if (m && norm(m[1]) && norm(m[1]) === norm(artist)) t = m[2]; }
  for (let i = 0; i < 4; i++) {
    const before = t;
    t = t.replace(/\s*[([]([^)\]]*)[)\]]\s*/g, (all, inner) => (junk(inner) ? ' ' : all));
    t = t.replace(/\s+(?:[-–—|]|\/\/)\s+([^-–—|]+)$/, (all, tail) => (junk(tail) ? '' : all));
    t = t.replace(/\s+(?:ft\.?|feat\.?|featuring)\s+.+$/i, '');
    t = t.replace(/\s+/g, ' ').trim();
    if (t === before) break;
  }
  return t || orig;
}

/** Deezer search hits for this song, best first: same title (title_short or title, both cleaned as above), the artist's
 *  name contained either way; the plain studio track before live, remix, demo, acoustic, edit and remaster versions.
 *  -> [{ id, title, artist, rank }] */
// BPM-SPELLING (request 334): the band's spelling and Deezer's often differ: "Jumping Jack Flash" / "Jumpin' Jack Flash",
// "I Love Rock and Roll" / "I Love Rock 'N Roll", "Exes and Ohs" / "Ex's & Oh's". A looser key (and = n, -ing = -in, no
// vowels, no spaces) matches them, after an exact match. A short title the band shortened ("Crazy Little Thing", three
// words or more) matches the start of Deezer's ("Crazy Little Thing Called Love"), last. The artist must still match.
export function looseKey(s) {
  return norm(s).split(' ').map((w) => (w === 'and' || w === 'n' ? 'n' : w.replace(/ing$/, 'in'))).join('').replace(/[aeiouy]/g, '');
}
export function rankDeezer(json, title, artist) {
  const clean = cleanTitle(title), t = norm(clean), a = norm(artist), lt = looseKey(clean), words = t.split(' ').length;
  const odd = /\b(live|remix|mix|demo|acoustic|edit|version|instrumental|karaoke|remaster(ed)?|mono|session)\b/i;
  const raw = clean.toLowerCase();
  // 0 the same title, 1 the same in the looser spelling, 2 the band's shortened title starts Deezer's; 9 no match.
  const fit = (d) => {
    const ds = [norm(cleanTitle(d.title_short)), norm(cleanTitle(d.title))];
    if (ds.indexOf(t) >= 0) return 0;
    if (lt && ds.some((x) => looseKey(x) === lt)) return 1;
    if (words >= 3 && ds.some((x) => x.indexOf(t + ' ') === 0)) return 2;
    return 9;
  };
  return (((json || {}).data) || []).filter((d) => {
    if (!d || !d.id) return false;
    const ra = norm((d.artist || {}).name);
    return fit(d) < 9 && (!a || (ra && (ra.indexOf(a) >= 0 || a.indexOf(ra) >= 0)));
  }).map((d, i) => ({ d, i, rank: fit(d) * 4 + (odd.test(String(d.title || '')) ? 2 : 0) + (String(d.title_short || d.title || '').trim().toLowerCase() === raw ? 0 : 1) }))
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

/** The tempo of this song's recording on Deezer. The title is cleaned first (cleanTitle). Deezer's strict search
 *  (artist:"…" track:"…") is asked first; when it gives no tempo, the plain search ("artist title"), which finds songs the
 *  strict one misses ("Now" by The Plimsouls); a bracket still left (e.g. "(Live at …)") is dropped as a last try. The
 *  best matches are tried in turn, at most 5 tracks in all, until one has a tempo above 0 ("0" is Deezer's "unknown").
 *  When the next equally good match has a different tempo (more than 3 BPM apart, e.g. half time), nothing is
 *  suggested: the band types its own. */
export async function findBpm(title, artist, deps) {
  const clean = cleanTitle(title, artist), by = artist ? artist + ' ' : '';
  const strict = (artist ? 'artist:"' + artist.replace(/"/g, ' ') + '" ' : '') + 'track:"' + clean.replace(/"/g, ' ') + '"';
  const queries = [strict, (by + clean).trim()];
  const bare = clean.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  if (bare && bare !== clean) queries.push((by + bare).trim());
  const asked = {};
  let got = null, tried = 0, matched = false;
  for (const q of queries) {
    const s = await deezerJson(deps, DEEZER + 'search?q=' + encodeURIComponent(q) + '&limit=' + (q === strict ? 5 : 10));
    if (s.error) { if (q === strict) return s; break; }
    const hits = rankDeezer(s.j, clean, artist).filter((h) => !asked[h.id]);
    if (hits.length) matched = true;
    for (const h of hits) {
      if (tried >= 5 || (got && h.rank !== got.h.rank)) break;
      asked[h.id] = 1; tried++;
      const t = await deezerJson(deps, DEEZER + 'track/' + encodeURIComponent(h.id));
      if (t.error) { if (got || tried > 1) break; return t; }
      const bpm = Math.round(+((t.j || {}).bpm) || 0);
      if (!(bpm > 0)) continue;
      if (!got) { got = { h, bpm }; continue; }
      if (Math.abs(bpm - got.bpm) > 3) return { body: { found: false, why: 'several' } };
      break;
    }
    if (got || tried >= 5) break;
  }
  if (got) return { body: { found: true, bpm: got.bpm, title: got.h.title, artist: got.h.artist, url: 'https://www.deezer.com/track/' + got.h.id } };
  return { body: { found: false, why: matched ? 'no-tempo' : 'no-match' } };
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
    return reply(200, Object.assign({ ok: true, source: 'deezer', ver: 2 }, b.body));   // ver 2: strict, then plain search (BPM-SEARCH); the app trusts a "not found" only from 2 on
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
