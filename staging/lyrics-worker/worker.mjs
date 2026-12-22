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
// GET /song?title=<song>&artist=<artist>   same sign-in and origin rules (FIND-REDESIGN, request 337): the whole song at once
//   -> { ok: true, source: 'deezer', ver: 3, found: true, match: { title, artist, url },
//        artist: { state: 'same'|'found'|'review', value }, dur: { state: 'found'|'review'|'none', value (seconds), others? },
//        bpm: { state: 'found'|'none', value?, why?: 'no-tempo'|'several'|'versions'|'busy' },
//        lyrics: { state: 'found'|'none', url?, why? } }
//   -> { ok: true, source: 'deezer', ver: 3, found: false, why: 'no-match', lyrics }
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
    // FIND-POLISH (request 343): the same looser spelling and artist match as Deezer ("Lovin" / "Loving", "Doobies").
    return (rt === t || (t && looseKey(rt) === looseKey(t))) && (!a || sameArtist(artist, (r.primary_artist || {}).name)) && /^https:\/\/genius\.com\/[A-Za-z0-9-]+-lyrics$/.test(url) && r.lyrics_state !== 'unreleased';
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

// ── FIND-REDESIGN step 1 (request 337): the whole song in one call ──
// The app used to ask MusicBrainz (about one request a second, often "busy" to phones), YouTube and Wikidata in turn
// for every song, one song at a time: an 88-song library ran all night. Deezer's search already carries each copy's
// artist and length, so one search answers artist and length, its track pages answer the tempo, and Genius answers
// the lyrics page at the same time. MusicBrainz stays in the app as the backup for songs Deezer doesn't know.
// A different recording of the song (never a remaster or a mono mix of the same one): left out of length and tempo.
const ODD = /\b(live|concert|remix|mix|demo|acoustic|edit|instrumental|karaoke|session|re-?recorded|rerecorded|christmas|santa|backing|unplugged|rehearsal|take \d+|reprise|cover|tribute|in the style of|made popular|originally performed|extended|sped up|slowed)\b/i;
/** The words of a title in order of the alphabet: "Jenny/867-5309" and "867-5309 / Jenny" are the same song. */
const wordSet = (s) => norm(s).split(' ').filter(Boolean).sort().join(' ');
/** A few sure words of the title (Rich's idea): the longest three, so "Any Way You Want It" searches "want any way". */
function keyWords(title) {
  const w = norm(title).split(' ').filter((x) => x.length > 2 && !/^(the|and|you|your|for|with|from|that|this|its)$/.test(x));
  return w.sort((a, b) => b.length - a.length).slice(0, 3).join(' ');
}
// FIND-FUZZY (request 341): the band's artist spelling can be a letter off ("Bill Hailey and the Comets" for Deezer's
// "Bill Haley & His Comets"). Small words (and, the, his, her) don't count and vowels don't count; else at most one
// letter in eight may differ.
const SMALL = /^(and|n|the|his|her|their|band|group)$/;
const artistKey = (s) => norm(s).split(' ').filter((w) => w && !SMALL.test(w)).map((w) => w.replace(/[aeiouy]/g, '') || w).join(' ');
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 3) return 9;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}
export function sameArtist(mine, theirs) {
  const a = norm(mine), r = norm(theirs);
  if (!a) return true;
  if (!r) return false;
  if (r.indexOf(a) >= 0 || a.indexOf(r) >= 0) return true;
  const ka = artistKey(mine), kr = artistKey(theirs);
  if (ka && ka === kr && ka.replace(/ /g, "").length >= 6) return true;   // short names (Heart, Hart) must match closely
  // FIND-POLISH (request 343): a one-word nickname the band uses ("Doobies") starts a word of the full name ("Doobie Brothers").
  const one = a.split(' ');
  if (one.length === 1 && a.length >= 5) { const stem = a.replace(/s$/, ''); if (r.split(' ').some((w) => w.length >= stem.length && w.indexOf(stem) === 0)) return true; }
  return Math.min(a.length, r.length) >= 6 && lev(a, r) <= Math.floor(Math.min(a.length, r.length) / 8);
}
/** Deezer hits that are this song, best first, each with its length. A blank artist accepts any artist. */
export function songHits(json, title, artist) {
  const clean = cleanTitle(title), t = norm(clean), a = norm(artist), lt = looseKey(clean), ws = wordSet(clean), words = t.split(' ').length;
  const fit = (d) => {
    const ds = [norm(cleanTitle(d.title_short)), norm(cleanTitle(d.title))];
    if (ds.indexOf(t) >= 0) return 0;
    if (lt && ds.some((x) => looseKey(x) === lt)) return 1;
    if (ws.indexOf(' ') > 0 && ds.some((x) => wordSet(x) === ws)) return 1;
    if (words >= 3 && ds.some((x) => x.indexOf(t + ' ') === 0)) return 2;
    return 9;
  };
  return (((json || {}).data) || []).filter((d) => {
    if (!d || !d.id) return false;
    return fit(d) < 9 && sameArtist(artist, (d.artist || {}).name);
  }).map((d, i) => ({ id: d.id, i, fit: fit(d), odd: ODD.test(String(d.title || '')) || /\blive\b|karaoke|tribute/i.test(String((d.album || {}).title || '')),
    title: String(d.title || ''), artist: String((d.artist || {}).name || ''), dur: Math.round(+d.duration || 0), pop: +d.rank || 0 }))
    .sort((x, y) => (x.fit - y.fit) || (x.odd - y.odd) || (x.i - y.i));
}
/** Groups of values: lengths within 3 seconds, tempos within 3 BPM or at half or double time (75 and 150 are one feel).
 *  -> [{ value, n }] biggest first; the value is the most common one in the group at its own speed. */
export function groups(values, kind) {
  const near = kind === 'bpm'
    ? (x, y) => [1, 2, 0.5].some((k) => Math.abs(x * k - y) <= 3)
    : (x, y) => Math.abs(x - y) <= 3;
  const out = [];
  values.forEach((v, idx) => { const g = out.find((gr) => near(gr.seed, v)); if (g) g.all.push(v); else out.push({ seed: v, all: [v], first: idx }); });
  return out.map((g) => {
    const count = {}; g.all.forEach((v) => { count[v] = (count[v] || 0) + 1; });
    const value = +Object.keys(count).sort((x, y) => count[y] - count[x] || Math.abs(x - g.seed) - Math.abs(y - g.seed))[0];
    return { value, n: g.all.length, first: g.first };
  }).sort((x, y) => y.n - x.n || x.first - y.first);
}
/** -> { found, match: { title, artist, url }, artist: { state, value }, dur: { state, value (seconds), others? }, bpm: { state, value, why } } */
export async function findSong(title, artist, deps) {
  const clean = cleanTitle(title, artist), by = artist ? artist + ' ' : '';
  const strict = (artist ? 'artist:"' + artist.replace(/"/g, ' ') + '" ' : '') + 'track:"' + clean.replace(/"/g, ' ') + '"';
  const bare = clean.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
  const kw = keyWords(bare);
  const queries = [strict, (by + clean).trim()];
  if (bare && bare !== clean) queries.push((by + bare).trim());
  // "Jenny/867-5309": Deezer lists it as "867-5309 / Jenny", so each half is searched too.
  const halves = bare.split(/\s*\/\s*/).filter((x) => norm(x));
  if (halves.length === 2) halves.forEach((h) => queries.push((by + h).trim()));
  if (kw && kw !== norm(bare)) queries.push((by + kw).trim());
  // A misspelled artist can hide the song from every search above: the title alone, last (the artist still checked).
  if (artist) queries.push(bare || clean);
  // The strict and the plain search together (the strict one misses other spellings); the looser ones only when
  // neither found a plain copy of the song.
  let hits = [];
  for (let qi = 0; qi < queries.length; qi++) {
    const q = queries[qi];
    const s = await deezerJson(deps, DEEZER + 'search?q=' + encodeURIComponent(q) + '&limit=25');
    if (s.error) { if (qi === 0) return s; break; }
    const seen = {}; hits.forEach((h) => { seen[h.id] = 1; });
    hits = hits.concat(songHits(s.j, clean, artist).filter((h) => !seen[h.id]));
    if (qi >= 1 && hits.some((h) => !h.odd && h.fit <= 1)) break;
  }
  if (!hits.length) return { body: { found: false, why: 'no-match' } };
  const plain = hits.filter((h) => !h.odd);
  if (!plain.length) return { body: { found: true, match: { title: hits[0].title, artist: hits[0].artist, url: 'https://www.deezer.com/track/' + hits[0].id }, artist: { state: artist ? 'same' : 'review', value: artist || hits[0].artist }, dur: { state: 'none', why: 'versions' }, bpm: { state: 'none', why: 'versions' } } };
  const bestFit = Math.min.apply(null, plain.map((h) => h.fit));
  // The artist: the band's own; or (blank) the artist whose copies of this exact title are played most on Deezer.
  // It fills on its own only when that artist has most of the plays; otherwise it's offered for a look.
  let art = { state: 'same', value: artist };
  if (!artist) {
    const by = {};
    plain.filter((h) => h.fit === bestFit).forEach((h) => { const k = norm(h.artist); by[k] = by[k] || { name: h.artist, pop: 0, n: 0 }; by[k].pop += h.pop; by[k].n++; });
    const ranked = Object.values(by).sort((x, y) => y.pop - x.pop);
    const total = ranked.reduce((t, x) => t + x.pop, 0) || 1;
    art = { state: ranked[0].pop / total >= 0.6 ? 'found' : 'review', value: ranked[0].name };
  }
  const who = norm(art.value);
  const mine = plain.filter((h) => !who || sameArtist(art.value, h.artist))
    .sort((x, y) => (x.fit - y.fit) || (y.pop - x.pop));
  const top = mine[0] || plain[0];
  // The length: the most common among the studio copies; a lone copy that disagrees with the rest is offered, not filled.
  const lens = mine.map((h) => h.dur).filter((d) => d >= 30 && d <= 1200);
  const lg = groups(lens, 'dur');
  const dur = !lg.length ? { state: 'none' }
    : (lg[0].n >= 2 || lg.length === 1) && !(lg[1] && lg[1].n === lg[0].n) ? { state: 'found', value: lg[0].value }
      : { state: 'review', value: lg[0].value, others: lg.slice(1, 3).map((g) => g.value) };
  // The tempo: Deezer's track pages (up to 8 studio copies, asked together); the biggest group wins; a tie is "several".
  const ask = mine.slice(0, 8);
  const pages = await Promise.all(ask.map((h) => deezerJson(deps, DEEZER + 'track/' + encodeURIComponent(h.id))));
  const tempos = pages.map((p) => Math.round(+(((p || {}).j || {}).bpm) || 0)).filter((b) => b > 0);
  const tg = groups(tempos, 'bpm');
  const busy = pages.length && pages.every((p) => p.error);
  const bpm = busy ? { state: 'none', why: 'busy' } : !tg.length ? { state: 'none', why: 'no-tempo' }
    : (tg[1] && tg[1].n === tg[0].n) ? { state: 'none', why: 'several', values: tg.slice(0, 2).map((g) => g.value) }
      : { state: 'found', value: tg[0].value, votes: tg[0].n, of: tempos.length };
  return { body: { found: true, match: { title: top.title, artist: top.artist, url: 'https://www.deezer.com/track/' + top.id }, artist: art, dur, bpm } };
}

const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);

/** The Genius page for this song. -> { hit } (hit null when nothing matches) | { error, status } */
async function genius(title, artist, env, deps) {
  let r;
  try { r = await deps.fetch(GENIUS + encodeURIComponent((title + ' ' + artist).trim()), { headers: { Authorization: 'Bearer ' + env.GENIUS_TOKEN } }); }
  catch (e) { return { error: 'genius', status: 502 }; }
  if (r.status === 429) return { error: 'busy', status: 503 };
  if (!r.ok) return { error: 'genius', status: 502, code: r.status };
  let j = {};
  try { j = await r.json(); } catch (e) { return { error: 'genius', status: 502 }; }
  return { hit: pickHit(j, title, artist) };
}

// ── Per-account limit: LOOKUPS_PER_HOUR per signed-in account. With a RATE KV binding it holds across the worker's
// instances; without one, per instance (best effort). ──
export const LOOKUPS_PER_HOUR = 400;
const memRate = new Map();
async function overLimit(env, uid, now) {
  const key = 'look:' + uid + ':' + Math.floor(now / 3600e3);
  if (env.RATE && env.RATE.get) {
    const used = Number(await env.RATE.get(key)) || 0;
    if (used >= LOOKUPS_PER_HOUR) return true;
    await env.RATE.put(key, String(used + 1), { expirationTtl: 7200 });
    return false;
  }
  if (memRate.size > 5000) memRate.clear();
  const used = memRate.get(key) || 0;
  if (used >= LOOKUPS_PER_HOUR) return true;
  memRate.set(key, used + 1);
  return false;
}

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
  const bpmRoute = /^\/bpm\/?$/.test(u.pathname), songRoute = /^\/song\/?$/.test(u.pathname);
  if (!projects.length || !origins.length || (!bpmRoute && !songRoute && !env.GENIUS_TOKEN)) return reply(500, { ok: false, error: 'not-configured' });
  if (reqOrigin && origins.indexOf(reqOrigin) < 0) return reply(403, { ok: false, error: 'origin' });
  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  let claims;
  try { claims = await verifyIdToken(token, projects, deps); } catch (e) { return reply(401, { ok: false, error: 'sign-in' }); }
  // A fair share per account: enough for "Find missing details" on a large library, so one account can't use up the
  // lookups every band shares. Answered like a busy service, which the app already handles (try again later).
  if (await overLimit(env, claims.sub, deps.now())) return reply(503, { ok: false, error: 'busy', why: 'limit' });

  const title = String(u.searchParams.get('title') || '').trim().slice(0, 150);
  const artist = String(u.searchParams.get('artist') || '').trim().slice(0, 150);
  if (!title) return reply(400, { ok: false, error: 'request' });
  if (bpmRoute) {
    const b = await findBpm(title, artist, deps);
    if (b.error) return reply(b.status, { ok: false, source: 'deezer', error: b.error });
    return reply(200, Object.assign({ ok: true, source: 'deezer', ver: 2 }, b.body));   // ver 2: strict, then plain search (BPM-SEARCH); the app trusts a "not found" only from 2 on
  }
  if (songRoute) {
    // FIND-REDESIGN: Deezer (artist, length, tempo) and Genius (lyrics page) at the same time, one answer.
    let [d, g] = await Promise.all([findSong(title, artist, deps), env.GENIUS_TOKEN ? genius(cleanTitle(title, artist), artist, env, deps) : Promise.resolve({ error: 'not-set-up' })]);
    if (d.error) return reply(d.status, { ok: false, source: 'deezer', ver: 3, error: d.error });
    // FIND-POLISH (request 343): Genius missed with the band's spelling ("Bad Case of Lovin You", "Doobies"): asked once
    // more with the record's title and artist as Deezer lists them.
    const m = d.body && d.body.found && d.body.match;
    if (m && !g.error && !g.hit && env.GENIUS_TOKEN) {
      const mt = cleanTitle(m.title, m.artist);
      if (norm(mt) !== norm(cleanTitle(title, artist)) || norm(m.artist) !== norm(artist)) { const g2 = await genius(mt, m.artist, env, deps); if (g2.hit) g = g2; }
    }
    const lyrics = g.error ? { state: 'none', why: g.error === 'busy' ? 'busy' : g.error === 'not-set-up' ? 'not-set-up' : 'fail' }
      : g.hit ? { state: 'found', url: g.hit.url, title: g.hit.title, artist: g.hit.artist } : { state: 'none', why: 'no-match' };
    return reply(200, Object.assign({ ok: true, source: 'deezer', ver: 3 }, d.body, { lyrics }));
  }
  const g = await genius(title, artist, env, deps);
  if (g.error) return reply(g.status, Object.assign({ ok: false, error: g.error }, g.code ? { status: g.code } : {}));
  return reply(200, g.hit ? Object.assign({ ok: true, found: true }, g.hit) : { ok: true, found: false });
}

export default { fetch: (request, env) => handle(request, env) };
export const _test = { resetKeys() { jwksCache = { at: 0, keys: [] }; } };
