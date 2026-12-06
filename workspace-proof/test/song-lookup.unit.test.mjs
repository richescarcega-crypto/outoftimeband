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
  assert.equal(noBpm.fields.bpm.state, 'unavailable'); assert.match(noBpm.fields.bpm.note, /not set up/);
  assert.equal(noBpm.fields.dur.value, '3:24');
  const off = await L.suggest({ fetch: standIn({ '/ws/2/recording': 'offline' }).fetch, keys: { yt: 'k' }, title: 'Walk Like an Egyptian', artist: 'The Bangles', videoId: 'demoEgypt01' });
  assert.equal(off.fields.dur.state, 'review', 'only the video\'s runtime: offered, not ticked');
  assert.equal(off.fields.dur.value, '3:31'); assert.match(off.fields.dur.note, /intro or credits/);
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
