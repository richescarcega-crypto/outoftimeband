// LOOK-1 unit tests: the song lookup's choices, with demo stand-in answers (fixtures/lookup, made up in each provider's
// format; nothing leaves the machine).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const L = require('../../js/oot-song-lookup.js');
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'browser', 'fixtures', 'lookup');
const fx = (n) => JSON.parse(fs.readFileSync(path.join(FIX, n + '.json'), 'utf8'));
L._pace(0);

/** A stand-in fetch: answers by host and path, and records every request. */
function standIn(over = {}) {
  const seen = [];
  const fetch = async (url) => {
    seen.push(url);
    const u = new URL(url);
    const body = over[u.pathname] !== undefined ? over[u.pathname]
      : u.host === 'www.googleapis.com' ? fx(u.pathname.endsWith('/search') ? 'yt-search' : 'yt-videos')
      : u.host === 'musicbrainz.org' ? fx(u.pathname.endsWith('/recording') ? 'mb-search' : u.pathname.includes('/work/') ? 'mb-work' : 'mb-recording')
      : u.host === 'api.getsong.co' ? fx('bpm') : null;
    if (body === 'offline') throw new TypeError('Failed to fetch');
    if (typeof body === 'number') return { ok: false, status: body, json: async () => ({}) };
    return { ok: !!body, status: body ? 200 : 404, json: async () => body };
  };
  return { fetch, seen };
}

test('LOOK-U1 up to three versions, each with its video runtime; no key says so', async () => {
  const s = standIn();
  const v = await L.searchVersions(s.fetch, 'demo-key', 'Walk Like an Egyptian The Bangles', 3);
  assert.deepEqual(v.map((x) => [x.videoId, x.channel, x.runtime]), [['demoEgypt01', 'DemoBanglesVEVO', '3:31'], ['demoEgypt02', 'The Bangles - Topic', '3:24'], ['demoEgypt03', 'Demo Concert Archive', '4:02']]);
  assert.equal(s.seen.filter((u) => u.includes('/search')).length, 1, 'one search (100 quota units)');
  assert.match(s.seen[0], /maxResults=3/);
  await assert.rejects(L.searchVersions(s.fetch, '', 'x'), (e) => e.why === 'nokey');
});

test('LOOK-U2 the studio recording: live, remix and other artists left out; album and single the same version', () => {
  const r = L.pickRecording(fx('mb-search'), 'Walk Like an Egyptian', 'The Bangles', '');
  assert.equal(r.state, 'found');
  assert.equal(r.rec.id, 'demo-rec-album');
  assert.equal(L.mmss(r.rec.len), '3:24');
  assert.match(r.note, /Different Light \(album, 1986\)/);
});

test('LOOK-U3 two different studio versions: the band chooses, unless the chosen video\'s length settles it', () => {
  const j = fx('mb-search');
  j.recordings[2].disambiguation = '';   // the 5:34 version now counts as a studio recording
  const r = L.pickRecording(j, 'Walk Like an Egyptian', 'The Bangles', '');
  assert.equal(r.state, 'ambiguous');
  assert.deepEqual(r.options.map((o) => o.len), ['3:24', '5:34']);
  const near = L.pickRecording(j, 'Walk Like an Egyptian', 'The Bangles', '5:30');
  assert.equal(near.state, 'found'); assert.equal(L.mmss(near.rec.len), '5:34');
  assert.equal(L.pickRecording({ recordings: [] }, 'X', 'Y').state, 'unavailable');
});

test('LOOK-U4 BPM: one tempo found; versions that disagree leave it blank', () => {
  assert.deepEqual(L.pickBpm(fx('bpm'), 'Walk Like an Egyptian', 'The Bangles'), { state: 'found', bpm: 103, url: 'https://getsongbpm.com/song/walk-like-an-egyptian/demo1' });
  const two = fx('bpm'); two.search.push({ title: 'Walk Like an Egyptian', tempo: '128', artist: { name: 'The Bangles' } });
  assert.equal(L.pickBpm(two, 'Walk Like an Egyptian', 'The Bangles').state, 'ambiguous');
  assert.equal(L.pickBpm({ search: { error: 'no result' } }, 'Paper Moon Waltz', '').state, 'unavailable', 'GetSongBPM\'s "no result" answer');
});

test('LOOK-U5 the whole walkthrough: every suggestion with its source; video runtime kept apart from the setlist length', async () => {
  const s = standIn();
  const r = await L.suggest({ fetch: s.fetch, keys: { yt: 'demo-key', bpm: 'demo-bpm' }, title: 'walk like an egyptian', artist: 'bangles', videoId: 'demoEgypt01', videoTitle: 'The Bangles - Walk Like an Egyptian (Official Video)', channel: 'DemoBanglesVEVO' });
  const f = r.fields;
  assert.deepEqual([f.title.value, f.artist.value, f.dur.value, f.bpm.value, f.lyrics.value, f.yt.value],
    ['Walk Like an Egyptian', 'The Bangles', '3:24', '103', 'https://genius.com/The-bangles-walk-like-an-egyptian-lyrics', 'https://www.youtube.com/watch?v=demoEgypt01']);
  assert.deepEqual([f.title.source.name, f.dur.source.name, f.bpm.source.name, f.lyrics.source.name, f.yt.source.name], ['MusicBrainz', 'MusicBrainz', 'GetSongBPM', 'MusicBrainz', 'YouTube']);
  assert.equal(r.runtime.value, '3:31', 'the video runs 3:31 (an intro); the setlist length is the recording\'s 3:24');
  assert.equal(s.seen.filter((u) => u.includes('googleapis') && u.includes('/search')).length, 0, 'no search spent when the recording is chosen');
});

test('LOOK-U6 a provider without a key or unreachable says so; the rest still answer', async () => {
  const noBpm = await L.suggest({ fetch: standIn().fetch, keys: { yt: 'k' }, title: 'Walk Like an Egyptian', artist: 'The Bangles', videoId: 'demoEgypt02' });
  assert.equal(noBpm.fields.bpm, undefined, 'no tempo source (no helper, no GetSongBPM key): no BPM row and no "not set up" note (BPM-DEEZER)');
  assert.equal(noBpm.fields.dur.value, '3:24');
  // MusicBrainz offline, but the official audio is on YouTube: its length (LOOK-ORIGINAL).
  const oa = await L.suggest({ fetch: standIn({ '/ws/2/recording': 'offline' }).fetch, keys: { yt: 'k' }, title: 'Walk Like an Egyptian', artist: 'The Bangles', videoId: 'demoEgypt01' });
  assert.deepEqual([oa.fields.dur.state, oa.fields.dur.value, oa.fields.dur.source.name], ['found', '3:24', 'YouTube']);
  assert.match(oa.fields.dur.note, /official audio on YouTube \(The Bangles\)/);
  // No official audio either: only the video's runtime.
  const off = await L.suggest({ fetch: standIn({ '/ws/2/recording': 'offline', '/youtube/v3/search': { items: [] } }).fetch, keys: { yt: 'k' }, title: 'Walk Like an Egyptian', artist: 'The Bangles', videoId: 'demoEgypt01' });
  assert.equal(off.fields.dur.state, 'review', 'only the video\'s runtime: offered, not ticked');
  assert.equal(off.fields.dur.value, '3:31'); assert.match(off.fields.dur.note, /intro or credits/);
  // DUR-VIDEO: only the video's runtime fills a blank length, marked "from video"; the band's own length is kept.
  const offRows = L.propose({ title: 'Walk Like an Egyptian' }, off.fields), offDur = offRows.find((r) => r.field === 'dur');
  assert.deepEqual([offDur.action, offDur.fromVideo, offDur.proposed], ['fill', true, '3:31']);
  assert.equal(L.propose({ dur: '3:20' }, off.fields).find((r) => r.field === 'dur').action, 'replace?', 'a length the band entered is kept');
  const lim = await L.suggest({ fetch: standIn({ '/youtube/v3/videos': 403 }).fetch, keys: { yt: 'k', bpm: 'b' }, title: 'Walk Like an Egyptian', artist: 'The Bangles', videoId: 'demoEgypt01' });
  assert.equal(lim.runtime, null);
  assert.equal(lim.fields.dur.value, '3:24');
});

test('LOOK-U7 what changes: blanks filled and ticked; the band\'s own values kept unless Replace; ambiguous to choose', () => {
  const fields = { title: { state: 'found', value: 'Walk Like an Egyptian', source: { name: 'MusicBrainz' } }, artist: { state: 'found', value: 'The Bangles', source: { name: 'MusicBrainz' } },
    dur: { state: 'found', value: '3:24', source: { name: 'MusicBrainz' } }, bpm: { state: 'found', value: '103', source: { name: 'GetSongBPM' } },
    lyrics: { state: 'unavailable', value: '' }, yt: { state: 'found', value: 'https://www.youtube.com/watch?v=demoEgypt02', source: { name: 'YouTube' } } };
  // Out of Time plays it at 112 with a longer ending; the link they practise with is youtu.be form.
  const rows = L.propose({ title: 'Walk like an Egyptian', artist: '', dur: '3:50', bpm: 112, lyrics: '', yt: 'https://youtu.be/demoEgypt02?si=abc' }, fields);
  const act = Object.fromEntries(rows.map((r) => [r.field, r.action]));
  assert.deepEqual(act, { title: 'same', artist: 'fill', dur: 'replace?', bpm: 'replace?', lyrics: 'none', yt: 'same' });
  assert.deepEqual(L.clearRows(rows).map((r) => r.field), ['artist']);
  const { patch, sources } = L.apply([{ field: 'artist', value: 'The Bangles', source: { name: 'MusicBrainz' } }]);
  assert.deepEqual(patch, { artist: 'The Bangles' }); assert.deepEqual(sources, { artist: 'MusicBrainz' });
  assert.equal(L.propose({}, { dur: { state: 'ambiguous', options: [] } })[0].action, 'choose');
});

test('LOOK-U9 lyrics pages linked to the song: one fills a blank; several are offered ("Use this link"); Genius via Wikidata; the band\'s own link kept', async () => {
  const work = (rels) => ({ id: 'demo-work', relations: rels });
  const mbLyr = (u) => ({ type: 'lyrics', url: { resource: u } });
  const wd = { type: 'wikidata', url: { resource: 'https://www.wikidata.org/wiki/Q999001' } };
  const wdAnswer = { entities: { Q999001: { claims: { P6218: [{ mainsnak: { datavalue: { value: 'The-bangles-walk-like-an-egyptian-lyrics' } } }] } } } };
  const run = async (rels, wdBody) => {
    const s = standIn({ '/ws/2/work/demo-work-a': undefined });
    const fetch = async (url) => {
      const u = new URL(url);
      if (u.host === 'musicbrainz.org' && u.pathname.includes('/work/')) return { ok: true, status: 200, json: async () => work(rels) };
      if (u.host === 'www.wikidata.org') { s.seen.push(url); return wdBody === 'offline' ? Promise.reject(new TypeError('Failed to fetch')) : { ok: true, status: 200, json: async () => wdBody }; }
      return s.fetch(url);
    };
    return { r: await L.suggest({ fetch, keys: {}, title: 'Walk Like an Egyptian', artist: 'The Bangles' }), seen: s.seen };
  };
  // Genius, found only through Wikidata: one page, so it fills a blank.
  let { r, seen } = await run([wd], wdAnswer);
  assert.deepEqual([r.fields.lyrics.state, r.fields.lyrics.value, r.fields.lyrics.source.name], ['found', 'https://genius.com/The-bangles-walk-like-an-egyptian-lyrics', 'Wikidata']);
  assert.ok(seen.some((u) => /wbgetentities&ids=Q999001/.test(u) && /origin=\*/.test(u)), 'Wikidata asked for that item only');
  assert.equal(L.propose({}, r.fields).find((x) => x.field === 'lyrics').action, 'fill');
  // The same Genius page from both MusicBrainz and Wikidata is one page.
  ({ r } = await run([mbLyr('https://genius.com/The-bangles-walk-like-an-egyptian-lyrics/'), wd], wdAnswer));
  assert.equal(r.fields.lyrics.state, 'found');
  // Two different pages: offered to choose, nothing filled; the band's own link is kept.
  ({ r } = await run([mbLyr('https://www.lyricsdemo.example/bangles/egypt'), wd], wdAnswer));
  assert.equal(r.fields.lyrics.state, 'ambiguous');
  assert.deepEqual(r.fields.lyrics.options.map((o) => o.value), ['https://www.lyricsdemo.example/bangles/egypt', 'https://genius.com/The-bangles-walk-like-an-egyptian-lyrics']);
  assert.equal(L.propose({}, r.fields).find((x) => x.field === 'lyrics').action, 'choose');
  assert.equal(L.propose({ lyrics: 'https://my.example/egypt' }, r.fields).find((x) => x.field === 'lyrics').action, 'same', 'a link already entered stays');
  // Wikidata unreachable: MusicBrainz's page still counts; not a web search.
  ({ r } = await run([mbLyr('https://www.lyricsdemo.example/bangles/egypt'), wd], 'offline'));
  assert.deepEqual([r.fields.lyrics.state, r.fields.lyrics.value], ['found', 'https://www.lyricsdemo.example/bangles/egypt']);
  // A Wikidata value that isn't a Genius song page name is ignored; http links aren't taken.
  ({ r } = await run([mbLyr('http://insecure.example/x'), wd], { entities: { Q999001: { claims: { P6218: [{ mainsnak: { datavalue: { value: '../evil' } } }] } } } }));
  assert.equal(r.fields.lyrics.state, 'unavailable');
});

test('Find missing details skips lyrics requests for a song that already has a link', async () => {
  const { fetch, seen } = standIn();
  const result = await L.suggest({ fetch, keys: { bpm: 'demo' }, title: 'Walk Like an Egyptian', artist: 'The Bangles', skipLyrics: true });
  assert.equal(result.fields.lyrics, undefined);
  assert.equal(result.fields.bpm.value, '103');
  assert.ok(seen.every(url => !/\/recording\/|\/work\/|wikidata/.test(url)));
});

test('LOOK-U10 Genius through the lyrics helper: asked only when MusicBrainz links no page, with the sign-in; only genius.com pages kept', async () => {
  const calls = [];
  const helperFetch = async (url, init) => {
    calls.push({ url: String(url), auth: init && init.headers && init.headers.Authorization });
    return { ok: true, status: 200, json: async () => ({ ok: true, found: true, url: 'https://genius.com/The-bangles-manic-monday-lyrics', title: 'Manic Monday', artist: 'The Bangles' }) };
  };
  const helper = { url: 'https://lyrics.example.workers.dev/', token: async () => 'id-token-test' };
  const g = await L.findGenius(helperFetch, helper, 'Manic Monday', 'The Bangles');
  assert.deepEqual(g, { state: 'found', value: 'https://genius.com/The-bangles-manic-monday-lyrics', source: { name: 'Genius', url: 'https://genius.com/The-bangles-manic-monday-lyrics' }, note: 'Matched by title and artist on Genius' });
  assert.equal(calls[0].url, 'https://lyrics.example.workers.dev/?title=Manic%20Monday&artist=The%20Bangles');
  assert.equal(calls[0].auth, 'Bearer id-token-test');
  // Not signed in: nothing asked. A page that isn't on genius.com: ignored.
  assert.equal(await L.findGenius(helperFetch, { url: helper.url, token: async () => '' }, 'Manic Monday', 'The Bangles'), null);
  assert.equal(calls.length, 1);
  const odd = async () => ({ ok: true, status: 200, json: async () => ({ ok: true, found: true, url: 'https://lyrics.example/x' }) });
  assert.equal(await L.findGenius(odd, helper, 'Manic Monday', 'The Bangles'), null);

  // In suggest(): MusicBrainz's work has no lyrics link, so the helper fills it; with a link, the helper isn't asked.
  const s = standIn({ '/ws/2/work/0f2d8f6e-0000-4000-8000-000000000001': { relations: [] } });
  const both = async (url, init) => (String(url).startsWith(helper.url) ? helperFetch(url, init) : s.fetch(url, init));
  calls.length = 0;
  const work = fx('mb-work'); const noLinks = Object.assign({}, work, { relations: [] });
  const s2 = standIn(Object.fromEntries([[new URL('https://musicbrainz.org/ws/2/work/' + (fx('mb-recording').relations || []).find((r) => r.work).work.id).pathname, noLinks]]));
  const both2 = async (url, init) => (String(url).startsWith(helper.url) ? helperFetch(url, init) : s2.fetch(url, init));
  const out = await L.suggest({ fetch: both2, keys: {}, title: 'Walk Like an Egyptian', artist: 'The Bangles', lyricsHelper: helper });
  assert.equal(out.fields.lyrics.source.name, 'Genius');
  assert.equal(calls.filter((c) => !c.url.includes('/bpm?') && !c.url.includes('/song?')).length, 1, 'Genius asked once (the helper is also asked for the tempo: BPM-DEEZER, and first for the whole song: a helper from before /song answers like this one, so the careful lookup runs)');
  calls.length = 0;
  const withLink = await L.suggest({ fetch: both, keys: {}, title: 'Walk Like an Egyptian', artist: 'The Bangles', lyricsHelper: helper });
  assert.notEqual(withLink.fields.lyrics.source.name, 'Genius');
  assert.equal(calls.filter((c) => !c.url.includes('/bpm?') && !c.url.includes('/song?')).length, 0, 'a page linked in MusicBrainz wins; Genius isn\'t asked');
});

test('LOOK-U11 well-known songs: studio search and the plain one together; "feat." credits kept; remixes named in the title left out; "busy" asked again', async () => {
  const rel = (title, type, date) => ({ title, status: 'Official', date, 'release-group': { 'primary-type': type, 'secondary-types': [] } });
  const rec = (id, title, credit, ms, release, score = 100) => ({ id, score, title, length: ms, 'artist-credit': [{ name: credit }], releases: [release] });
  const studio = { recordings: [rec('a', 'Get Lucky', 'Fictional Duo', 237000, rel('Cover Sampler', 'EP', ''))] };
  const plain = { recordings: [
    rec('b', 'Get Lucky', 'Fictional Duo feat. A Singer & A Guitarist', 369000, rel('Random Access Album', 'Album', '2013'), 72),
    rec('c', 'Get Lucky (Club remix)', 'Fictional Duo', 634000, rel('Remixes', 'Album', '2013')),
    rec('d', 'Get Lucky [live]', 'Fictional Duo', 400000, rel('Tour', 'Album', '2014')),
  ] };
  let calls = 0; const urls = [];
  const fetch = async (url) => {
    urls.push(decodeURIComponent(url)); calls++;
    if (calls === 1) return { ok: false, status: 503, json: async () => ({}) };   // busy once: asked again
    return { ok: true, status: 200, json: async () => (/primarytype/.test(decodeURIComponent(url)) ? studio : plain) };
  };
  const r = await L.findRecording(fetch, 'Get Lucky', 'Fictional Duo', '');
  assert.equal(calls, 3, 'busy, then the studio search again, then the plain search');
  assert.match(urls[1], /status:official AND \(primarytype:album OR primarytype:single OR primarytype:ep\) AND NOT secondarytype:\*/);
  assert.match(urls[2], /limit=100/);
  assert.equal(r.state, 'ambiguous');
  assert.deepEqual(r.options.map((o) => o.len), ['6:09', '3:57'], 'the album version (feat. credit, score 72) is offered; the remix and the live one are not');
  // Busy three times in a row: it says so (after two more tries).
  let n = 0;
  await assert.rejects(L.findRecording(async () => { n++; return { ok: false, status: 503, json: async () => ({}) }; }, 'X', 'Y', ''), (e) => e.why === 'busy');
  assert.equal(n, 3);
});

test('LOOK-U12 the official audio settles a song MusicBrainz can\'t: a matching studio version, or its own length; live, other artists and covers left out', async () => {
  const yt = (items, lens) => ({ '/youtube/v3/search': { items: items.map(([id, title, ch]) => ({ id: { videoId: id }, snippet: { title, channelTitle: ch } })) },
    '/youtube/v3/videos': { items: Object.entries(lens).map(([id, d]) => ({ id, contentDetails: { duration: d } })) } });
  const two = { recordings: [
    { id: 'r1', score: 100, title: 'Harbor Song', length: 245000, 'artist-credit': [{ name: 'Demo Lanterns' }], releases: [{ title: 'Harbor Song', status: 'Official', date: '1979', 'release-group': { 'primary-type': 'Single' } }] },
    { id: 'r2', score: 100, title: 'Harbor Song', length: 340000, 'artist-credit': [{ name: 'Demo Lanterns' }], releases: [{ title: 'Night Tide', status: 'Official', date: '1981', 'release-group': { 'primary-type': 'Album' } }] }] };
  // Two studio versions; the Topic track runs 5:41: the album version (within 3 s), credited to MusicBrainz.
  let s = standIn({ '/ws/2/recording': two, ...yt([['vLive', 'Harbor Song (Live at the Pier)', 'Demo Lanterns - Topic'], ['vTopic', 'Harbor Song', 'Demo Lanterns - Topic']], { vLive: 'PT6M2S', vTopic: 'PT5M41S' }) });
  let r = await L.suggest({ fetch: s.fetch, keys: { yt: 'k' }, title: 'Harbor Song', artist: 'Demo Lanterns', skipLyrics: true });
  assert.deepEqual([r.fields.dur.state, r.fields.dur.value, r.fields.dur.source.name], ['found', '5:40', 'MusicBrainz']);
  assert.match(r.fields.dur.note, /Night Tide \(album, 1981\), the same length as the official audio/);
  assert.equal(s.seen.filter((u) => u.includes('/youtube/v3/search')).length, 1, 'one search (100 units)');
  assert.match(s.seen.find((u) => u.includes('/search')), /q=Demo%20Lanterns%20Harbor%20Song%20official%20audio/);
  assert.deepEqual(new URL(s.seen.find((u) => u.includes('/videos'))).searchParams.get('id'), 'vTopic', 'the live track never measured');
  // Nothing in MusicBrainz: the label's Official Audio upload; a cover channel and a karaoke track left out.
  s = standIn({ '/ws/2/recording': { recordings: [] }, ...yt([['vCover', 'Harbor Song (Official Audio)', 'Someone Else Covers'], ['vKar', 'Demo Lanterns - Harbor Song (Karaoke) Official Audio', 'Demo Lanterns'], ['vOff', 'Demo Lanterns - Harbor Song (Official Audio)', 'Demo Records']], { vOff: 'PT4M7S' }) });
  r = await L.suggest({ fetch: s.fetch, keys: { yt: 'k' }, title: 'Harbor Song', artist: 'Demo Lanterns', skipLyrics: true });
  assert.deepEqual([r.fields.dur.state, r.fields.dur.value, r.fields.dur.source.url], ['found', '4:07', 'https://www.youtube.com/watch?v=vOff']);
  // MusicBrainz sure of itself: no search spent.
  s = standIn();
  await L.suggest({ fetch: s.fetch, keys: { yt: 'k' }, title: 'Walk Like an Egyptian', artist: 'The Bangles', skipLyrics: true });
  assert.equal(s.seen.filter((u) => u.includes('/search')).length, 0);
  // The daily limit: the musician is told; no key: nothing asked.
  s = standIn({ '/ws/2/recording': { recordings: [] }, '/youtube/v3/search': 403 });
  r = await L.suggest({ fetch: s.fetch, keys: { yt: 'k' }, title: 'Harbor Song', artist: 'Demo Lanterns', skipLyrics: true });
  assert.equal(r.fields.dur.state, 'unavailable'); assert.match(r.fields.dur.note, /YouTube daily limit reached/);
  s = standIn({ '/ws/2/recording': { recordings: [] } });
  await L.suggest({ fetch: s.fetch, keys: {}, title: 'Harbor Song', artist: 'Demo Lanterns', skipLyrics: true });
  assert.equal(s.seen.filter((u) => u.includes('googleapis')).length, 0);
});

// LOOK-APOS (Rich, Dec 8): "Aint Talkin Bout Love" by Van Halen found nothing; the real title is "Ain't Talkin' 'Bout Love".
// MusicBrainz is answered in its own search format: the typed title's phrase search finds nothing, the restored one finds it.
test('LOOK-U13 titles typed without apostrophes: compared with apostrophes ignored; a search that finds nothing is asked again with them restored', async () => {
  assert.equal(L.restoreApostrophes('Aint Talkin Bout Love'), "Ain't Talkin' 'Bout Love");
  assert.equal(L.restoreApostrophes('Dont Stop Believin'), "Don't Stop Believin'");
  assert.equal(L.restoreApostrophes('Im Yours'), "I'm Yours");
  assert.equal(L.restoreApostrophes('Sweet Child O Mine'), "Sweet Child O' Mine");
  assert.equal(L.restoreApostrophes('youre so vain'), "you're so vain");
  assert.equal(L.restoreApostrophes('Begin Again'), 'Begin Again', '"begin", "rain" and other -in words are left alone');
  assert.equal(L.restoreApostrophes("Ain't Talkin' 'Bout Love"), "Ain't Talkin' 'Bout Love", 'already right: unchanged');
  assert.equal(L.norm('Aint Talkin Bout Love'), L.norm("Ain't Talkin' 'Bout Love"));
  assert.equal(L.norm('Dont Stop Believin'), L.norm('Don’t Stop Believin’'), 'typographic apostrophes too');

  const vh = { recordings: [
    { id: 'demo-rec-vh', score: 100, title: "Ain't Talkin' 'Bout Love", length: 229000, 'artist-credit': [{ name: 'Van Halen', artist: { name: 'Van Halen' } }],
      releases: [{ title: 'Van Halen', status: 'Official', date: '1978-02-10', 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } }] },
    { id: 'demo-rec-vh-live', score: 96, title: "Ain't Talkin' 'Bout Love", length: 251000, disambiguation: 'live', 'artist-credit': [{ name: 'Van Halen' }],
      releases: [{ title: 'Live: Right Here, Right Now', status: 'Official', date: '1993', 'release-group': { 'primary-type': 'Album', 'secondary-types': ['Live'] } }] }
  ] };
  const queries = [];
  const fetch = async (url) => {
    const u = new URL(url), q = u.searchParams.get('query') || '';
    queries.push(q);
    return { ok: true, status: 200, json: async () => (u.pathname === '/ws/2/recording' && q.includes("Ain't Talkin' 'Bout Love") ? vh : { recordings: [] }) };
  };
  const r = await L.findRecording(fetch, 'Aint Talkin Bout Love', 'Van Halen', '');
  assert.equal(r.state, 'found');
  assert.equal(r.rec.title, "Ain't Talkin' 'Bout Love", 'the title as MusicBrainz has it fills the song');
  assert.equal(L.mmss(r.rec.len), '3:49');
  assert.equal(queries.length, 3, 'the studio search and the plain one as typed, then once with apostrophes restored');
  assert.match(queries[2], /^recording:"Ain't Talkin' 'Bout Love" AND artist:"Van Halen"$/);
  // A title that needs nothing restored isn't asked again.
  queries.length = 0;
  assert.equal((await L.findRecording(fetch, 'Paper Moon Waltz', '', '')).state, 'unavailable');
  assert.equal(queries.length, 2);
  // MusicBrainz already matching the typed title (its index ignores the apostrophe): no extra request.
  queries.length = 0;
  const loose = async (url) => { queries.push(url); return { ok: true, status: 200, json: async () => vh }; };
  assert.equal((await L.findRecording(loose, 'aint talkin bout love', 'van halen', '')).rec.id, 'demo-rec-vh');
  assert.equal(queries.length, 2);
});

// BPM-DEEZER: the tempo comes from Deezer through the lyrics helper's /bpm (Deezer sends no CORS headers). The helper's
// answers here are in the worker's format (staging/lyrics-worker/worker.mjs; its own tests answer Deezer in Deezer's).
test('LOOK-U14 BPM from Deezer through the helper: signed in, rounded, credited; 0 or several tempos leave it blank with a reason; an older helper says not set up', async () => {
  const calls = [];
  const helperAnswer = { current: { ok: true, source: 'deezer', ver: 2, found: true, bpm: 140, title: "Ain't Talkin' 'Bout Love", artist: 'Van Halen', url: 'https://www.deezer.com/track/3135557' } };
  const helper = { url: 'https://lyrics.example.workers.dev', token: async () => 'id-token-test' };
  const s = standIn();
  const fetch = async (url, init) => {
    if (String(url).startsWith(helper.url)) { calls.push({ url: String(url), auth: init && init.headers && init.headers.Authorization }); return { ok: true, status: 200, json: async () => (String(url).includes('/bpm?') ? helperAnswer.current : { ok: true, found: false }) }; }
    return s.fetch(url, init);
  };
  assert.deepEqual(await L.findDeezerBpm(fetch, helper, "Ain't Talkin' 'Bout Love", 'Van Halen'), { state: 'found', bpm: 140, url: 'https://www.deezer.com/track/3135557', title: "Ain't Talkin' 'Bout Love" });
  assert.equal(calls[0].url, 'https://lyrics.example.workers.dev/bpm?title=Ain\'t%20Talkin\'%20\'Bout%20Love&artist=Van%20Halen');
  assert.equal(calls[0].auth, 'Bearer id-token-test');
  // In suggest(): Deezer wins over a GetSongBPM key; the note says the band's own tempo wins; never asked for GetSongBPM.
  helperAnswer.current = { ok: true, source: 'deezer', ver: 2, found: true, bpm: 103, title: 'Walk Like an Egyptian', artist: 'The Bangles', url: 'https://www.deezer.com/track/7001' };
  const r = await L.suggest({ fetch, keys: { bpm: 'old-key' }, lyricsHelper: helper, title: 'Walk Like an Egyptian', artist: 'The Bangles', skipLyrics: true });
  assert.deepEqual([r.fields.bpm.state, r.fields.bpm.value, r.fields.bpm.source.name, r.fields.bpm.source.url, r.fields.bpm.note], ['found', '103', 'Deezer', 'https://www.deezer.com/track/7001', 'Tempo of the recording (Deezer); your band\'s own tempo wins']);
  assert.equal(s.seen.filter((u) => u.includes('getsong')).length, 0);
  assert.equal(L.propose({ bpm: '112' }, r.fields).find((x) => x.field === 'bpm').action, 'replace?', 'a BPM the band entered is never replaced unless they tick it');
  // Unknown (0) or several tempos: blank, with a short reason.
  helperAnswer.current = { ok: true, source: 'deezer', ver: 2, found: false, why: 'no-tempo' };
  let b = (await L.suggest({ fetch, keys: {}, lyricsHelper: helper, title: 'Walk Like an Egyptian', artist: 'The Bangles', skipLyrics: true })).fields.bpm;
  assert.deepEqual([b.state, b.value, b.note], ['unavailable', '', 'Deezer has no tempo for this recording']);
  helperAnswer.current = { ok: true, source: 'deezer', ver: 2, found: false, why: 'several' };
  b = (await L.suggest({ fetch, keys: {}, lyricsHelper: helper, title: 'Walk Like an Egyptian', artist: 'The Bangles', skipLyrics: true })).fields.bpm;
  assert.match(b.note, /different tempos/);
  // A helper deployed before /bpm answers like the lyrics route: "not set up", nothing filled.
  helperAnswer.current = { ok: true, found: true, url: 'https://genius.com/x-lyrics' };
  b = (await L.suggest({ fetch, keys: {}, lyricsHelper: helper, title: 'Walk Like an Egyptian', artist: 'The Bangles', skipLyrics: true })).fields.bpm;
  assert.deepEqual([b.state, b.note], ['unavailable', 'Tempo lookup not set up']);
  // BPM-RECHECK (request 331): a helper from before BPM-SEARCH (no ver) searched strictly and missed songs Deezer has:
  // its tempo is still used, but its "not found" isn't trusted (says not set up, so the song is asked again later).
  helperAnswer.current = { ok: true, source: 'deezer', found: false, why: 'no-match' };
  b = (await L.suggest({ fetch, keys: {}, lyricsHelper: helper, title: 'Love Shack', artist: "The B-52's", skipLyrics: true })).fields.bpm;
  assert.deepEqual([b.state, b.note], ['unavailable', 'Tempo lookup not set up: the lyrics helper needs its update']);
  helperAnswer.current = { ok: true, source: 'deezer', found: true, bpm: 133, title: 'Love Shack', artist: "The B-52's", url: 'https://www.deezer.com/track/3929350' };
  b = (await L.suggest({ fetch, keys: {}, lyricsHelper: helper, title: 'Love Shack', artist: "The B-52's", skipLyrics: true })).fields.bpm;
  assert.deepEqual([b.state, b.value], ['found', '133']);
  // Find lyrics (lyricsOnly): no tempo asked, no official-audio search.
  calls.length = 0;
  const lo = await L.suggest({ fetch, keys: { yt: 'k' }, lyricsHelper: helper, title: 'Walk Like an Egyptian', artist: 'The Bangles', lyricsOnly: true });
  assert.equal(lo.fields.bpm, undefined);
  assert.equal(calls.filter((c) => c.url.includes('/bpm')).length, 0);
  assert.equal(lo.fields.lyrics.value, 'https://genius.com/The-bangles-walk-like-an-egyptian-lyrics');
});

// LYR-GENIUS-BTN: Find lyrics runs the same lookup as Find missing details, so a song MusicBrainz can't place (or links
// no page for) gets the Genius page through the helper.
test('LOOK-U15 Find lyrics (lyricsOnly): MusicBrainz finds no recording, so the helper\'s Genius page is the answer; no YouTube search spent', async () => {
  const s = standIn({ '/ws/2/recording': { recordings: [] } });
  const helper = { url: 'https://lyrics.example.workers.dev/', token: async () => 'id-token-test' };
  const asked = [];
  const fetch = async (url, init) => {
    if (String(url).startsWith(helper.url)) { asked.push(String(url)); return { ok: true, status: 200, json: async () => ({ ok: true, found: true, url: 'https://genius.com/Demo-lanterns-harbor-song-lyrics', title: 'Harbor Song', artist: 'Demo Lanterns' }) }; }
    return s.fetch(url, init);
  };
  const r = await L.suggest({ fetch, keys: { yt: 'k' }, lyricsHelper: helper, title: 'Harbor Song', artist: 'Demo Lanterns', lyricsOnly: true });
  assert.deepEqual([r.fields.lyrics.state, r.fields.lyrics.value, r.fields.lyrics.source.name], ['found', 'https://genius.com/Demo-lanterns-harbor-song-lyrics', 'Genius']);
  assert.deepEqual(asked, ['https://lyrics.example.workers.dev/?title=Harbor%20Song&artist=Demo%20Lanterns']);
  assert.equal(s.seen.filter((u) => u.includes('googleapis')).length, 0, 'no official-audio search for lyrics');
});

// BPM-SEARCH (Rich, Dec 8): "Since U Been Gone ( 4K | 60 Fps )" was saved from a YouTube video's title. The lookup searches
// without the video's words (the same rules as the helper's cleanTitle), and offers the clean title, never applies it.
// Shortcut: MusicBrainz and the helper are answered by a stand-in fetch in their formats.
test('LOOK-U16 a title with a video\'s extra words: searched clean everywhere; the clean title offered (not ticked) from MusicBrainz or Deezer', async () => {
  assert.equal(L.cleanTitle('Since U Been Gone ( 4K | 60 Fps )'), 'Since U Been Gone');
  assert.equal(L.cleanTitle('Kelly Clarkson - Since U Been Gone (Official Video)', 'Kelly Clarkson'), 'Since U Been Gone');
  assert.equal(L.cleanTitle('(I Can\'t Get No) Satisfaction'), '(I Can\'t Get No) Satisfaction');
  assert.equal(L.cleanTitle('Now (Live at the Roxy)'), 'Now (Live at the Roxy)');
  const saved = 'Since U Been Gone ( 4K | 60 Fps )';
  const helper = { url: 'https://lyrics.example.workers.dev', token: async () => 'id-token-test' };
  const asked = [];
  const mk = (recordings) => {
    const s = standIn({ '/ws/2/recording': { recordings } });
    return { s, fetch: async (url, init) => {
      if (String(url).startsWith(helper.url)) { asked.push(decodeURIComponent(String(url))); return { ok: true, status: 200, json: async () => (String(url).includes('/bpm?') ? { ok: true, source: 'deezer', ver: 2, found: true, bpm: 131, title: 'Since U Been Gone', artist: 'Kelly Clarkson', url: 'https://www.deezer.com/track/15392707' } : { ok: true, found: false }) }; }
      return s.fetch(url, init);
    } };
  };
  // MusicBrainz doesn't place it: Deezer's title is offered.
  let w = mk([]);
  let r = await L.suggest({ fetch: w.fetch, keys: {}, lyricsHelper: helper, title: saved, artist: 'Kelly Clarkson', skipLyrics: true });
  assert.ok(asked.includes('https://lyrics.example.workers.dev/bpm?title=Since U Been Gone&artist=Kelly Clarkson'), 'the helper is asked with the clean title');
  assert.ok(w.s.seen.filter((u) => u.includes('/recording?')).every((u) => /recording:"Since U Been Gone"/.test(decodeURIComponent(u))), 'MusicBrainz too');
  assert.deepEqual([r.fields.bpm.value, r.fields.title.value, r.fields.title.source.name], ['131', 'Since U Been Gone', 'Deezer']);
  let rows = L.propose({ title: saved, artist: 'Kelly Clarkson' }, r.fields);
  let t = rows.find((x) => x.field === 'title');
  assert.deepEqual([t.action, t.tidy, t.proposed], ['replace?', true, 'Since U Been Gone'], 'offered, not ticked');
  assert.deepEqual(L.clearRows(rows).map((x) => x.field), ['bpm']);
  // MusicBrainz places it: its title is offered the same way (a clean saved title just matches).
  const rec = { id: 'demo-rec-subg', score: 100, title: 'Since U Been Gone', length: 189000, 'artist-credit': [{ name: 'Kelly Clarkson', artist: { name: 'Kelly Clarkson' } }], releases: [{ title: 'Breakaway', status: 'Official', date: '2004-11-30', 'release-group': { 'primary-type': 'Album', 'secondary-types': [] } }] };
  w = mk([rec]);
  r = await L.suggest({ fetch: w.fetch, keys: {}, lyricsHelper: helper, title: saved, artist: 'Kelly Clarkson', skipLyrics: true });
  assert.equal(r.fields.title.source.name, 'MusicBrainz');
  assert.equal(L.propose({ title: saved }, r.fields).find((x) => x.field === 'title').action, 'replace?');
  assert.equal(L.propose({ title: 'Since U Been Gone' }, r.fields).find((x) => x.field === 'title').action, 'same');
  // A clean title typed by the band: no title offered from Deezer.
  r = await L.suggest({ fetch: mk([]).fetch, keys: {}, lyricsHelper: helper, title: 'Since U Been Gone', artist: 'Kelly Clarkson', skipLyrics: true });
  assert.equal(r.fields.title, undefined);
});

// BPM-FAST (request 334: "lets stop, save and the rewrite code that makes it go faster"). A song missing only its tempo
// asks the helper straight away: no MusicBrainz, no YouTube, no lyrics search. FIND-REDESIGN (request 337): an updated
// helper answers in one /song call; a helper from before /song (it answers that address like a lyrics lookup) gets the
// /bpm call as before.
test('BPM-FAST a song missing only its tempo asks only the helper: one /song call, or /bpm on a helper from before /song', async () => {
  const helper = { url: 'https://lyrics.example.workers.dev', token: async () => 'id-token-test' };
  const run = async (newHelper) => {
    const urls = [];
    const fetch = async (url) => {
      urls.push(String(url));
      if (String(url).startsWith(helper.url + '/song?')) return { ok: true, status: 200, json: async () => (newHelper
        ? { ok: true, source: 'deezer', ver: 3, found: true, match: { title: 'Love Shack', artist: "The B-52's", url: 'https://www.deezer.com/track/3929350' }, artist: { state: 'same', value: "The B-52's" }, dur: { state: 'found', value: 320 }, bpm: { state: 'found', value: 133 }, lyrics: { state: 'none', why: 'no-match' } }
        : { ok: true, found: false }) };
      if (String(url).startsWith(helper.url + '/bpm?')) return { ok: true, status: 200, json: async () => ({ ok: true, source: 'deezer', ver: 2, found: true, bpm: 133, title: 'Love Shack', artist: "The B-52's", url: 'https://www.deezer.com/track/3929350' }) };
      throw new Error('should not be asked: ' + url);
    };
    const r = await L.suggest({ fetch, keys: { yt: 'k' }, lyricsHelper: helper, title: 'Love Shack', artist: "The B-52's", videoId: 'demoShack01', skipLyrics: true, bpmOnly: true });
    return { urls, r };
  };
  const a = await run(true);
  assert.deepEqual(a.urls.map((u) => u.split('?')[0]), [helper.url + '/song'], 'one call, no YouTube');
  assert.match(a.urls[0], /title=Love%20Shack&artist=The%20B-52's/);
  assert.deepEqual([a.r.fields.bpm.state, a.r.fields.bpm.value], ['found', '133']);
  assert.equal(a.r.fields.lyrics, undefined, 'the lyrics page is already there');
  const b = await run(false);
  assert.deepEqual(b.urls.map((u) => u.split('?')[0]), [helper.url + '/song', helper.url + '/bpm']);
  assert.deepEqual([b.r.fields.bpm.state, b.r.fields.bpm.value], ['found', '133']);
  assert.equal(b.r.fields.dur, undefined, 'length isn\'t looked at');
});

// FIND-REDESIGN step 1 (request 337): with an updated helper, one /song call gives every field; a length Deezer can't
// settle is a choice; a song Deezer doesn't know gets the careful lookup; a busy helper says so (so the song is retried).
test('FIND-ONE the helper\'s /song answer fills artist, length, tempo and lyrics page in one call; odd cases are honest', async () => {
  const helper = { url: 'https://lyrics.example.workers.dev', token: async () => 'id-token-test' };
  const answer = (over) => Object.assign({ ok: true, source: 'deezer', ver: 3, found: true, match: { title: 'Valerie', artist: 'Mark Ronson', url: 'https://www.deezer.com/track/41' }, artist: { state: 'found', value: 'Mark Ronson' }, dur: { state: 'found', value: 219 }, bpm: { state: 'found', value: 106 }, lyrics: { state: 'found', url: 'https://genius.com/Mark-ronson-valerie-lyrics' } }, over);
  const ask = async (body, o = {}) => {
    const urls = [];
    const fetch = async (url) => { urls.push(String(url)); if (String(url).startsWith(helper.url + '/song?')) return body === 'down' ? { ok: false, status: 503, json: async () => ({ ok: false, error: 'busy' }) } : { ok: true, status: 200, json: async () => body }; throw new Error('not asked here: ' + url); };
    const r = await L.suggest(Object.assign({ fetch, keys: {}, lyricsHelper: helper, title: 'Valerie', artist: '' }, o));
    return { r, urls };
  };
  const a = await ask(answer({}));
  assert.equal(a.urls.length, 1);
  assert.deepEqual(['artist', 'dur', 'bpm', 'lyrics'].map((k) => [a.r.fields[k].state, a.r.fields[k].value]), [['found', 'Mark Ronson'], ['found', '3:39'], ['found', '106'], ['found', 'https://genius.com/Mark-ronson-valerie-lyrics']]);
  const rows = L.propose({ title: 'Valerie', artist: '', dur: '', bpm: '', lyrics: '' }, a.r.fields);
  assert.deepEqual(rows.filter((x) => x.action === 'fill').map((x) => x.field).sort(), ['artist', 'bpm', 'dur', 'lyrics']);
  // Lengths that disagree: a choice, never filled. The artist when unclear: offered.
  const b = await ask(answer({ artist: { state: 'review', value: 'Mark Ronson' }, dur: { state: 'review', value: 251, others: [277] }, bpm: { state: 'none', why: 'several' }, lyrics: { state: 'none', why: 'no-match' } }));
  assert.equal(b.r.fields.dur.state, 'ambiguous'); assert.deepEqual(b.r.fields.dur.options.map((x) => x.value), ['4:11', '4:37']);
  assert.equal(b.r.fields.artist.state, 'review');
  assert.match(b.r.fields.bpm.note, /different tempos; tap it in/);
  const rb = L.propose({ title: 'Valerie', artist: '', dur: '', bpm: '', lyrics: '' }, b.r.fields);
  assert.deepEqual(rb.filter((x) => x.action === 'fill'), [], 'nothing unsure is filled');
  // The chosen video's length far from the studio one: a choice between the two.
  const c = await ask(answer({}), { artist: 'Mark Ronson', runtime: '4:05', videoId: 'vidValerie1' });
  assert.deepEqual(c.r.fields.dur.options.map((x) => x.value), ['3:39', '4:05']);
  assert.equal(c.r.fields.artist, undefined, 'the band\'s artist is kept');
  // The helper busy: each blank says so (the check tries those songs again).
  const d = await ask('down');
  assert.match(d.r.fields.dur.note, /didn't answer|busy/); assert.match(d.r.fields.bpm.note, /didn't answer|busy/);
  // FIND-NO-LOOP (request 341): a song Deezer doesn't list is "not listed" at once: no MusicBrainz, nothing "busy" to
  // retry; Genius's lyrics page from the same call still counts.
  const e = await ask({ ok: true, source: 'deezer', ver: 3, found: false, why: 'no-match', lyrics: { state: 'found', url: 'https://genius.com/Harbor-nobody-harbor-song-lyrics' } }, { title: 'Harbor Song', artist: 'Harbor Nobody' });
  assert.equal(e.urls.length, 1, 'one call, nothing else asked');
  assert.match(e.r.fields.dur.note, /Not listed on Deezer/); assert.match(e.r.fields.bpm.note, /Not found on Deezer/);
  assert.ok(!/busy|try again/i.test(e.r.fields.dur.note + e.r.fields.bpm.note), 'never "busy"');
  assert.equal(e.r.fields.lyrics.state, 'found');
  // FIND-POLISH (request 343): a length 5 s or less from the record's is the same; a nickname gets the full name offered.
  const f = await ask(answer({ match: { title: 'China Grove', artist: 'The Doobie Brothers', url: 'https://www.deezer.com/track/71' }, dur: { state: 'found', value: 183 } }), { title: 'China Grove', artist: 'Doobies' });
  const rf = L.propose({ title: 'China Grove', artist: 'Doobies', dur: '3:05', bpm: '', lyrics: '' }, f.r.fields);
  assert.equal(rf.find((x) => x.field === 'dur').action, 'same', '3:05 and 3:03: nothing to replace');
  assert.deepEqual([rf.find((x) => x.field === 'artist').action, rf.find((x) => x.field === 'artist').proposed], ['replace?', 'The Doobie Brothers'], 'offered, not ticked');
  const far = L.propose({ title: 'China Grove', artist: 'Doobies', dur: '3:12' }, f.r.fields);
  assert.equal(far.find((x) => x.field === 'dur').action, 'replace?', '9 s apart: still offered');
});
