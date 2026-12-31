// Stand-ins for the song lookup in the lessons "Import your song list" and "Fill in missing song details" (named shortcut,
// per CLAUDE.md): the band's song helper and YouTube are answered by the test (context.route) with fictional songs by
// fictional artists, and the YouTube key and the helper's address are injected (addInitScript) as a build configures
// them. Nothing leaves the machine.
// Truth review of Dec 30 (add-song 709bf905): these stand-ins answered MusicBrainz and GetSongBPM, the old route; the live
// app always has the band's helper, whose /song (ver 3) gives the length and tempo from Deezer and the lyrics page from
// Genius, and asks MusicBrainz for nothing (LOOK10). The helper is answered here as it answers live; a call to
// MusicBrainz or GetSongBPM is refused and counted (oldRoute), and the lessons fail on any.
export const SONGS = [
  { title: 'Harbor Lights', artist: 'The Tidewaters', ms: 252000, bpm: '96', work: 'harbor-lights', vid: 'sws4H4ELXD3' },
  { title: 'Paper Moon Waltz', artist: 'The Tidewaters', ms: 198000, bpm: '84', work: 'paper-moon-waltz', vid: '4L2hbw8nuYL' },
  { title: 'Lighthouse Road', artist: 'June Calloway', ms: 224000, bpm: '118', work: 'lighthouse-road', vid: 'hdad4gVS54X' },
  { title: 'Saltwater Radio', artist: 'The Gulls', ms: 187000, bpm: '132', work: 'saltwater-radio', vid: 'nw6GcrXNeia' }
];
export const HELPER = 'https://lyrics-helper.example.test';
export const oldRoute = [];   // MusicBrainz / GetSongBPM calls, refused (a lesson that sees any fails)
export const lyricsOf = (s) => 'https://genius.com/' + (s.artist[0] + s.artist.slice(1).toLowerCase()).replace(/\s+/g, '-') + '-' + s.work + '-lyrics';
// opts.noTempo: titles Deezer lists with no tempo (a detail that isn't found, as for a real obscure song).
export async function songStandIns(ctx, opts = {}) {
  const noTempo = (opts.noTempo || []).map((t) => t.toLowerCase());
  await ctx.addInitScript((u) => { window.OOT_YT_SEARCH_KEY = 'demo-yt-key-0000000000'; window.OOT_LYRICS_URL = u; }, HELPER);
  // YouTube: a search finds the song's (fictional) video; the video's runtime is the recording's length.
  await ctx.route('https://www.googleapis.com/youtube/v3/**', (route) => {
    const u = new URL(route.request().url());
    if (u.pathname.endsWith('/search')) {
      const q = (u.searchParams.get('q') || '').toLowerCase();
      const s = SONGS.find((x) => q.startsWith(x.title.toLowerCase()) && !/official audio$/.test(q));
      return route.fulfill({ json: { items: s ? [{ id: { videoId: s.vid }, snippet: { title: s.title + ' (Official Audio)', channelTitle: s.artist + ' - Topic', thumbnails: {} } }] : [] } });
    }
    if (u.pathname.endsWith('/videos')) {
      const ids = (u.searchParams.get('id') || '').split(',');
      return route.fulfill({ json: { items: SONGS.filter((x) => ids.includes(x.vid)).map((x) => ({ id: x.vid, contentDetails: { duration: 'PT' + Math.floor(x.ms / 60000) + 'M' + Math.round(x.ms / 1000) % 60 + 'S' } })) } });
    }
    route.fulfill({ json: { items: [] } });
  });
  await ctx.route('https://www.youtube.com/oembed**', (route) => {
    const s = SONGS.find((x) => decodeURIComponent(route.request().url()).includes(x.vid));
    route.fulfill(s ? { json: { title: s.title + ' (Official Audio)', author_name: s.artist + ' - Topic' } } : { status: 404, body: '' });
  });
  await ctx.route('https://i.ytimg.com/**', (route) => route.fulfill({ status: 404, body: '' }));
  await ctx.route('https://www.wikidata.org/**', (route) => route.fulfill({ json: { entities: {} } }));
  // The band's helper, in its own format (as LOOK10 in songlookup.browser.test.mjs): one /song call per song.
  await ctx.route(HELPER + '/**', (route) => {
    const u = new URL(route.request().url()), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (!/^Bearer \S+/.test(route.request().headers().authorization || '')) return route.fulfill({ status: 401, headers: cors, json: { ok: false, error: 'sign-in' } });
    const t = (u.searchParams.get('title') || '').toLowerCase(), s = SONGS.find((x) => x.title.toLowerCase() === t);
    if (u.pathname === '/bpm') return route.fulfill({ headers: cors, json: s && !noTempo.includes(t) ? { ok: true, source: 'deezer', ver: 2, found: true, bpm: +s.bpm, url: 'https://www.deezer.com/track/' + s.vid } : { ok: true, source: 'deezer', ver: 2, found: false, why: s ? 'no-tempo' : 'no-match' } });
    if (u.pathname !== '/song') return route.fulfill({ headers: cors, json: { ok: true, found: false } });
    if (!s) return route.fulfill({ headers: cors, json: { ok: true, source: 'deezer', ver: 3, found: false, why: 'no-match', lyrics: { state: 'none', why: 'no-match' } } });
    route.fulfill({ headers: cors, json: { ok: true, source: 'deezer', ver: 3, found: true,
      match: { title: s.title, artist: s.artist, url: 'https://www.deezer.com/track/' + s.vid }, artist: { state: 'same', value: s.artist },
      dur: { state: 'found', value: Math.round(s.ms / 1000) },
      bpm: noTempo.includes(t) ? { state: 'none', why: 'no-tempo' } : { state: 'found', value: +s.bpm },
      lyrics: { state: 'found', url: lyricsOf(s) } } });
  });
  // The old route is refused, and counted.
  for (const host of ['https://musicbrainz.org/**', 'https://api.getsong.co/**']) await ctx.route(host, (route) => { oldRoute.push(route.request().url()); route.abort(); });
}
