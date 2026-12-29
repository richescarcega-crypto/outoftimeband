// Tempo trial helper (Cloudflare Worker "oot-staging-tempo"), TEST SITE ONLY. SONG-SERVICES-TERMS, request 515 (Dec 29).
//
// Asks GetSongBPM for a recording's tempo and key. The key stays here, never on a phone or in the page.
// The live app has no address for this worker, and the app's own song lookup doesn't use it: only the trial page does.
//
// GET /tempo?title=<song>&artist=<artist>   Authorization: Bearer <Firebase ID token of a signed-in test-site user>
//   -> { ok: true, found: true, bpm, key, time, title, artist, album, url, others: [bpm…] }
//   -> { ok: true, found: false, why: 'no-match' | 'no-tempo', near?: { title, artist } }
//   -> { ok: false, error: 'sign-in' | 'origin' | 'request' | 'not-configured' | 'busy' | 'key' | 'getsongbpm' }
//
// Configuration: FIREBASE_PROJECT_IDS, ALLOWED_ORIGINS (plain); GETSONG_KEY (secret).
import { verifyIdToken, norm, looseKey, cleanTitle, sameArtist } from '../lyrics-worker/worker.mjs';

const API = 'https://api.getsong.co/search/';
const ODD = /\b(live|remix|mix|demo|acoustic|edit|instrumental|karaoke|remaster(ed)?|mono|session)\b/i;
export const LOOKUPS_PER_HOUR = 300;   // per account; GetSongBPM blocks the key for an hour past 3,000
const used = new Map();
const list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);

/** GetSongBPM's rows that are this song, best first. */
export function matches(json, title, artist) {
  const clean = cleanTitle(title, artist), t = norm(clean), lt = looseKey(clean), wantsOdd = ODD.test(String(title));
  return (Array.isArray(json && json.search) ? json.search : []).map((s, i) => {
    const st = String((s && s.title) || ''), n = norm(cleanTitle(st));
    const fit = n === t ? 0 : lt && looseKey(st) === lt ? 1 : 9;
    return { s, i, fit, odd: ODD.test(st) !== wantsOdd };
  }).filter((x) => x.s && x.fit < 9 && sameArtist(artist, (x.s.artist || {}).name))
    .sort((x, y) => x.fit - y.fit || x.odd - y.odd || x.i - y.i).map((x) => x.s);
}
export function answer(json, title, artist) {
  const hits = matches(json, title, artist);
  if (!hits.length) {
    const first = Array.isArray(json && json.search) && json.search[0];
    return Object.assign({ found: false, why: 'no-match' }, first ? { near: { title: String(first.title || ''), artist: String((first.artist || {}).name || '') } } : {});
  }
  const tempos = hits.map((h) => Math.round(+h.tempo)).filter((b) => b > 0);
  const h = hits.find((x) => Math.round(+x.tempo) > 0);
  if (!h) return { found: false, why: 'no-tempo' };
  const bpm = Math.round(+h.tempo), url = String(h.uri || '');
  return { found: true, bpm, key: String(h.key_of || ''), time: String(h.time_sig || ''), title: String(h.title || ''), artist: String((h.artist || {}).name || ''),
    album: String((h.album || {}).title || ''), url: /^https:\/\/getsongbpm\.com\//.test(url) ? url : 'https://getsongbpm.com',
    others: tempos.filter((b, i) => Math.abs(b - bpm) > 2 && tempos.indexOf(b) === i) };
}

export async function handle(request, env, deps) {
  deps = deps || { fetch: (...a) => fetch(...a), now: () => Date.now() };
  const origins = list(env.ALLOWED_ORIGINS), projects = list(env.FIREBASE_PROJECT_IDS), from = request.headers.get('Origin') || '';
  const cors = { 'Access-Control-Allow-Origin': origins.includes(from) ? from : (origins[0] || ''), 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization', Vary: 'Origin' };
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors) });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'GET') return reply(405, { ok: false, error: 'request' });
  if (!origins.length || !projects.length || !env.GETSONG_KEY) return reply(500, { ok: false, error: 'not-configured' });
  if (from && !origins.includes(from)) return reply(403, { ok: false, error: 'origin' });
  let who;
  try { who = await verifyIdToken((request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, ''), projects, deps); }
  catch (e) { return reply(401, { ok: false, error: 'sign-in' }); }
  const u = new URL(request.url), title = String(u.searchParams.get('title') || '').trim().slice(0, 150), artist = String(u.searchParams.get('artist') || '').trim().slice(0, 150);
  if (!/^\/tempo\/?$/.test(u.pathname) || !title || !artist) return reply(400, { ok: false, error: 'request' });
  const slot = who.sub + ':' + Math.floor(deps.now() / 3600e3);
  if (used.size > 5000) used.clear();
  if ((used.get(slot) || 0) >= LOOKUPS_PER_HOUR) return reply(503, { ok: false, error: 'busy' });
  used.set(slot, (used.get(slot) || 0) + 1);
  const q = API + '?api_key=' + encodeURIComponent(env.GETSONG_KEY) + '&type=both&lookup=' + encodeURIComponent('song:' + cleanTitle(title, artist) + ' artist:' + artist);
  let r, j;
  try { r = await deps.fetch(q); } catch (e) { return reply(502, { ok: false, error: 'getsongbpm' }); }
  if (r.status === 401 || r.status === 403) return reply(502, { ok: false, error: 'key' });
  if (r.status === 429) return reply(503, { ok: false, error: 'busy' });
  if (!r.ok) return reply(502, { ok: false, error: 'getsongbpm' });
  try { j = await r.json(); } catch (e) { return reply(502, { ok: false, error: 'getsongbpm' }); }
  return reply(200, Object.assign({ ok: true }, answer(j, title, artist)));
}
export default { fetch: (request, env) => handle(request, env) };
export const _test = { reset() { used.clear(); } };
