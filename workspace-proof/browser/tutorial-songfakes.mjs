// Stand-ins for the song lookup in the lesson "Import your song list" (named shortcut, per CLAUDE.md): MusicBrainz,
// GetSongBPM and YouTube are answered by the test (context.route) with fictional songs by fictional artists, and the
// lookup keys are injected (addInitScript) as a build configures them. Nothing leaves the machine.
// Request 480 (F4): each length is the lesson band's own (lesson-band.mjs ORIGINALS: Harbor Lights 4:12), so no lesson shows another.
export const SONGS = [
  { title: 'Harbor Lights', artist: 'The Tidewaters', ms: 252000, bpm: '96', work: 'harbor-lights', vid: 'sws4H4ELXD3' },
  { title: 'Paper Moon Waltz', artist: 'The Tidewaters', ms: 198000, bpm: '84', work: 'paper-moon-waltz', vid: '4L2hbw8nuYL' },
  { title: 'Lighthouse Road', artist: 'June Calloway', ms: 224000, bpm: '118', work: 'lighthouse-road', vid: 'hdad4gVS54X' },
  { title: 'Saltwater Radio', artist: 'The Gulls', ms: 187000, bpm: '132', work: 'saltwater-radio', vid: 'nw6GcrXNeia' }
];
const rel = { title: 'Fictional Album', status: 'Official', date: '2019-05-03', 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } };
// opts.noTempo: titles GetSongBPM has no tempo for (a detail that isn't found, as for a real obscure song).
export async function songStandIns(ctx, opts = {}) {
  const noTempo = (opts.noTempo || []).map((t) => t.toLowerCase());
  await ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'demo-yt-key-0000000000'; window.OOT_BPM_KEY = 'demo-bpm-key-00000000'; });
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
  await ctx.route('https://musicbrainz.org/ws/2/**', (route) => {
    const u = new URL(route.request().url());
    const m = u.pathname.match(/\/ws\/2\/(recording|work)(?:\/([^/]+))?$/);
    if (m && m[1] === 'recording' && !m[2]) {
      const q = (u.searchParams.get('query') || '').toLowerCase();
      const s = SONGS.find((x) => q.includes('"' + x.title.toLowerCase() + '"'));
      return route.fulfill({ json: { recordings: s ? [{ id: 'demo-rec-' + s.work, score: 100, title: s.title, length: s.ms, 'artist-credit': [{ name: s.artist, artist: { name: s.artist } }], releases: [rel] }] : [] } });
    }
    if (m && m[1] === 'recording') return route.fulfill({ json: { relations: [{ work: { id: 'demo-work-' + m[2].replace(/^demo-rec-/, '') } }] } });
    if (m && m[1] === 'work') { const k = m[2].replace(/^demo-work-/, ''), s = SONGS.find((x) => x.work === k); return route.fulfill({ json: { relations: s ? [{ type: 'lyrics', url: { resource: 'https://genius.com/' + (s.artist[0] + s.artist.slice(1).toLowerCase()).replace(/\s+/g, '-') + '-' + s.work + '-lyrics' } }] : [] } }); }
    route.fulfill({ json: { relations: [] } });
  });
  await ctx.route('https://api.getsong.co/**', (route) => {
    const look = (new URL(route.request().url()).searchParams.get('lookup') || '').toLowerCase();
    const s = SONGS.find((x) => look.includes('song:' + x.title.toLowerCase()) && !noTempo.includes(x.title.toLowerCase()));
    route.fulfill({ json: s ? { search: [{ title: s.title, tempo: s.bpm, uri: 'https://getsongbpm.com/song/' + s.work + '/demo', artist: { name: s.artist } }] } : { search: { error: 'no result' } } });
  });
}
