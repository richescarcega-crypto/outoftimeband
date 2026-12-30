/**
 * OOT_SONG_LOOKUP — one song lookup for Add new song, Suggest a Song and the Songs library (CHECKLIST LOOK-1).
 *
 * Choose the recording (up to three YouTube versions, or the link already saved / pasted), then suggest, each with
 * where it came from:
 *   title, artist, length for setlists — MusicBrainz, the matching studio recording (album or single, never live);
 *   video runtime                      — YouTube, kept apart: a video can carry an intro or credits;
 *   BPM                                — Deezer, through the band's lyrics helper (Deezer sends no CORS headers);
 *                                        GetSongBPM only when a build has its key; left blank when uncertain;
 *   lyrics page                        — only pages linked to the song itself (MusicBrainz, and Genius via Wikidata), else
 *                                        Genius through the helper when title and artist both match; never a guess.
 * Titles typed without apostrophes ("Aint Talkin Bout Love") match: apostrophes are ignored when comparing, and a
 * search that finds nothing is asked again with the common contractions restored ("Ain't Talkin' 'Bout Love").
 * What a musician already entered is kept: blanks are filled; a different value is offered, never applied, unless the
 * musician ticks Replace. Nothing here writes to the band: the screens apply what the musician approves.
 *
 * Every call takes `fetch` (the browser's, or a stand-in in tests) and the keys the build put in the page
 * (window.OOT_YT_SEARCH_KEY, window.OOT_BPM_KEY). A provider without a key, or unreachable, says so and the rest work.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_SONG_LOOKUP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FIELDS = ['title', 'artist', 'dur', 'bpm', 'lyrics', 'yt'];
  var LABEL = { title: 'Title', artist: 'Artist', dur: 'Length', bpm: 'BPM', lyrics: 'Lyrics page', yt: 'Recording' };
  var MB = 'https://musicbrainz.org/ws/2/';
  var YT = 'https://www.googleapis.com/youtube/v3/';
  var BPM = 'https://api.getsong.co/';
  var BPM_CREDIT = { name: 'GetSongBPM', url: 'https://getsongbpm.com' };
  var DEEZER = { name: 'Deezer', url: 'https://www.deezer.com' };
  var BPM_NOTE = 'Tempo of the recording (Deezer); your band\'s own tempo wins';

  function str(v) { return v == null ? '' : String(v); }
  // Apostrophes are dropped (not turned into spaces): "Ain't", "Aint" and "Ain’t" are the same word.
  function norm(s) { return str(s).toLowerCase().replace(/['’‘`]/g, '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim(); }
  // BPM-SEARCH (Rich, Dec 8): a title saved from a YouTube video ("Since U Been Gone ( 4K | 60 Fps )"). The video's
  // words are dropped before searching; the same rules as the lyrics helper's cleanTitle (staging/lyrics-worker/worker.mjs).
  var JUNK_WORD = /^(official|officiel|oficial|video|videoclip|clip|music|lyric|lyrics|audio|hd|hq|4k|8k|uhd|\d{3,4}p|\d+|fps|visuali[sz]er|remaster|remastered|version|explicit|with|full|mv|in|high|quality|definition)$/;
  var JUNK_STRONG = /\b(official|oficial|video|lyrics?|audio|hd|hq|4k|8k|uhd|fps|\d{3,4}p|visuali[sz]er|remaster(ed)?|mv|quality)\b/i;
  function junk(s) {
    s = str(s).trim();
    if (/^(ft|feat|featuring)\b/i.test(s)) return true;
    var words = s.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    return words.length > 0 && JUNK_STRONG.test(s) && words.every(function (w) { return JUNK_WORD.test(w); });
  }
  /** "Since U Been Gone ( 4K | 60 Fps )" -> "Since U Been Gone"; "Now - Remastered 2011" -> "Now"; "Artist - Song" -> "Song"
   *  when the part before the dash is the artist; "Song ft. X" -> "Song". "(Live at …)" and song words stay. */
  function cleanTitle(title, artist) {
    var orig = str(title).replace(/\s+/g, ' ').trim(), t = orig;
    if (artist) { var m = t.match(/^(.+?)\s+[-–—]\s+(.+)$/); if (m && norm(m[1]) && norm(m[1]) === norm(artist)) t = m[2]; }
    for (var i = 0; i < 4; i++) {
      var before = t;
      t = t.replace(/\s*[([]([^)\]]*)[)\]]\s*/g, function (all, inner) { return junk(inner) ? ' ' : all; });
      t = t.replace(/\s+(?:[-–—|]|\/\/)\s+([^-–—|]+)$/, function (all, tail) { return junk(tail) ? '' : all; });
      t = t.replace(/\s+(?:ft\.?|feat\.?|featuring)\s+.+$/i, '');
      t = t.replace(/\s+/g, ' ').trim();
      if (t === before) break;
    }
    return t || orig;
  }
  function secs(d) { var m = str(d).trim().match(/^(\d{1,3}):([0-5]\d)$/); return m ? (+m[1]) * 60 + (+m[2]) : 0; }
  function mmss(s) { s = Math.round(+s || 0); return s > 0 ? Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') : ''; }
  function isoDur(iso) { var m = str(iso).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/); return m ? mmss((+(m[1] || 0)) * 3600 + (+(m[2] || 0)) * 60 + (+(m[3] || 0))) : ''; }
  function ytId(text) { var m = str(text).trim().match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/); return m ? m[1] : ''; }
  function watchUrl(id) { return id ? 'https://www.youtube.com/watch?v=' + id : ''; }
  function decode(s) { return str(s).replace(/&amp;/g, '&').replace(/&#39;|&#039;/g, '\'').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>'); }
  // A request that gets no answer (a weak signal, or the phone asleep mid-request) gives up after 20 seconds instead of
  // waiting for ever (request 329: the band's overnight check sat on one song all night).
  var WAIT_MS = 20000;
  function getJson(fetchFn, url, init) {
    var ctl = typeof AbortController === 'function' ? new AbortController() : null, timer;
    if (ctl) { init = Object.assign({}, init || {}, { signal: ctl.signal }); timer = setTimeout(function () { ctl.abort(); }, WAIT_MS); }
    var done = function (v) { clearTimeout(timer); return v; }, failed = function (e) { clearTimeout(timer); throw e; };
    return getJson1(fetchFn, url, init).then(done, failed);
  }
  function getJson1(fetchFn, url, init) {
    return fetchFn(url, init).then(function (r) {
      if (r.status === 403 || r.status === 429) throw Object.assign(new Error('limit'), { why: 'limit' });
      if (r.status === 503) throw Object.assign(new Error('busy'), { why: 'busy' });
      if (!r.ok) throw Object.assign(new Error('http ' + r.status), { why: 'fail' });
      return r.json();
    }, function () { throw Object.assign(new Error('offline'), { why: 'offline' }); });
  }

  // MusicBrainz asks for about one request a second: requests from this phone wait their turn.
  var mbNext = 0, mbGap = 1100;
  // When MusicBrainz says it is busy (it often does at peak times), wait and ask again: twice, about 3 and 6 seconds later.
  function mbGet(fetchFn, path, tries) {
    tries = tries || 0;
    var now = Date.now(), at = Math.max(now, mbNext);
    mbNext = at + mbGap;
    return new Promise(function (res) { setTimeout(res, at - now); }).then(function () {
      return getJson(fetchFn, MB + path + (path.indexOf('?') < 0 ? '?' : '&') + 'fmt=json', { headers: { Accept: 'application/json' } });
    }).then(function (j) { mbGap = Math.max(1100, mbGap - 100); return j; }, function (e) {
      // Busy: ask more slowly from now on (up to one request every 3 seconds), easing back as answers come (request 331).
      if (e && e.why === 'busy') mbGap = Math.min(3000, mbGap + 500);
      throw e;
    }).catch(function (e) {
      if (!e || e.why !== 'busy' || tries >= 2) throw e;
      mbNext = Math.max(mbNext, Date.now() + mbGap * 3 * (tries + 1));
      return mbGet(fetchFn, path, tries + 1);
    });
  }

  // ── 1. The recording: up to three YouTube versions, each with its runtime ──
  /** -> [{ videoId, url, title, channel, thumb, runtime }] (at most n). Rejects { why: 'nokey' | 'limit' | 'offline' | 'fail' }. */
  function searchVersions(fetchFn, key, text, n) {
    if (!key) return Promise.reject({ why: 'nokey' });
    n = n || 3;
    return getJson(fetchFn, YT + 'search?part=snippet&type=video&videoCategoryId=10&maxResults=' + n + '&q=' + encodeURIComponent(text) + '&key=' + encodeURIComponent(key)).then(function (j) {
      var list = ((j && j.items) || []).filter(function (it) { return it && it.id && it.id.videoId; }).slice(0, n).map(function (it) {
        var sn = it.snippet || {}, th = (sn.thumbnails || {}).medium || (sn.thumbnails || {})['default'] || {};
        return { videoId: it.id.videoId, url: watchUrl(it.id.videoId), title: decode(sn.title), channel: decode(sn.channelTitle), thumb: th.url || ('https://i.ytimg.com/vi/' + it.id.videoId + '/mqdefault.jpg'), runtime: '' };
      });
      return runtimes(fetchFn, key, list.map(function (v) { return v.videoId; })).then(function (m) { list.forEach(function (v) { v.runtime = m[v.videoId] || ''; }); return list; }, function () { return list; });
    });
  }
  /** Video runtimes for up to 50 videos per request (1 quota unit each request): { id: 'm:ss' }. */
  function runtimes(fetchFn, key, ids) {
    ids = (ids || []).filter(Boolean);
    if (!ids.length) return Promise.resolve({});
    if (!key) return Promise.reject({ why: 'nokey' });
    var chunks = []; for (var i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));
    var out = {};
    return Promise.all(chunks.map(function (ch) {
      return getJson(fetchFn, YT + 'videos?part=contentDetails,snippet&id=' + encodeURIComponent(ch.join(',')) + '&key=' + encodeURIComponent(key)).then(function (j) {
        ((j && j.items) || []).forEach(function (it) { var d = isoDur(it.contentDetails && it.contentDetails.duration); if (d && d !== '0:00') out[it.id] = d; });
      });
    })).then(function () { return out; });
  }

  // ── 2. The matching studio recording (MusicBrainz) ──
  var NOT_STUDIO = /\b(live|demo|remix|mix|acoustic|instrumental|karaoke|session|rehearsal|cover|edit|a cappella|acappella|dub|teaser|medley|megamix)\b/i;
  function extras(t) { return (str(t).match(/\([^)]*\)|\[[^\]]*\]|\s[-–]\s.*$/g) || []).join(' '); }   // "(… remix)", "[live]", " - 2011 remaster"
  function credit(rec) { return ((rec['artist-credit'] || []).map(function (c) { return str(c.name || (c.artist || {}).name) + str(c.joinphrase); }).join('')).trim(); }
  function studioReleases(rec) {
    return (rec.releases || []).filter(function (r) {
      var g = r['release-group'] || {};
      return /^(album|single|ep)$/i.test(str(g['primary-type'])) && !(g['secondary-types'] || []).length && (r.status || 'Official') === 'Official';
    });
  }
  /** From a recording search, the studio recording of this song by this artist.
   *  -> { state: 'found', rec: {...}, note } | { state: 'ambiguous', options: [{ len, release, rec }] } | { state: 'unavailable', note } */
  function pickRecording(json, title, artist, runtime) {
    var t = norm(title), a = norm(artist), rt = secs(runtime);
    var cands = ((json && json.recordings) || []).filter(function (r) {
      return (+r.score || 0) >= 60 && norm(r.title) === t && (!a || norm(credit(r)).indexOf(a) >= 0) && !r.video && !NOT_STUDIO.test(str(r.disambiguation)) && !NOT_STUDIO.test(extras(r.title)) && studioReleases(r).length;
    }).map(function (r) {
      var rel = studioReleases(r).slice().sort(function (x, y) { return str(x.date || '9999').localeCompare(str(y.date || '9999')); })[0];
      return { id: r.id, title: str(r.title), artist: credit(r), len: Math.round((+r.length || 0) / 1000), release: str(rel.title), type: str((rel['release-group'] || {})['primary-type']), date: str(rel.date).slice(0, 4) };
    }).filter(function (c) { return c.len > 0; });
    if (!cands.length) return { state: 'unavailable', note: 'No studio recording of this song found in MusicBrainz' };
    // Recordings within 3 seconds of each other are the same version (masters and reissues differ by a second or two).
    var groups = [];
    cands.forEach(function (c) { var g = groups.find(function (x) { return Math.abs(x[0].len - c.len) <= 3; }); if (g) g.push(c); else groups.push([c]); });
    groups.forEach(function (g) { g.sort(function (x, y) { return str(x.date || '9999').localeCompare(str(y.date || '9999')); }); });
    groups.sort(function (x, y) { return y.length - x.length || str(x[0].date || '9999').localeCompare(str(y[0].date || '9999')); });
    var opt = function (g) { var c = g[0]; return { len: mmss(c.len), release: c.release + (c.type ? ' (' + c.type.toLowerCase() + (c.date ? ', ' + c.date : '') + ')' : ''), rec: c }; };
    if (groups.length === 1) return { state: 'found', rec: groups[0][0], note: 'Studio recording on ' + opt(groups[0]).release };
    // Several versions: the one matching the chosen video's runtime (within 6 s) decides; otherwise the band chooses.
    if (rt) { var near = groups.filter(function (g) { return Math.abs(g[0].len - rt) <= 6; }); if (near.length === 1) return { state: 'found', rec: near[0][0], note: 'Studio recording on ' + opt(near[0]).release + ', the same length as the chosen video' }; }
    return { state: 'ambiguous', options: groups.slice(0, 4).map(opt) };
  }
  // ── 2b. The official audio on YouTube (LOOK-ORIGINAL, Rich Dec 8): the label's "Official Audio" upload or the artist's
  // auto-generated "- Topic" track is the studio recording itself, so its length is the one a setlist wants. Used only
  // when MusicBrainz has no single answer: a search costs 100 of the key's 10,000 daily units (about 100 songs a day).
  /** -> { len: 'm:ss', videoId, channel, videoTitle } | null. Rejects { why } like the other YouTube calls. */
  function officialAudio(fetchFn, key, title, artist) {
    if (!key) return Promise.reject({ why: 'nokey' });
    var t = norm(title), a = norm(artist);
    if (!t) return Promise.resolve(null);
    return getJson(fetchFn, YT + 'search?part=snippet&type=video&videoCategoryId=10&maxResults=5&q=' + encodeURIComponent((artist ? artist + ' ' : '') + title + ' official audio') + '&key=' + encodeURIComponent(key)).then(function (j) {
      var c = ((j && j.items) || []).filter(function (it) { return it && it.id && it.id.videoId; }).map(function (it) {
        var sn = it.snippet || {}, vt = decode(sn.title), ch = decode(sn.channelTitle);
        return { videoId: it.id.videoId, videoTitle: vt, channel: ch, topic: /\s-\sTopic$/.test(ch), official: /official\s+audio/i.test(vt) };
      }).filter(function (v) {
        var nt = norm(v.videoTitle), raw = function (x) { return str(x).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim(); }, rest = (' ' + raw(v.videoTitle) + ' ').replace(' ' + raw(title) + ' ', ' ').replace(' ' + raw(artist) + ' ', ' ');   // "(Live at …)" counts; a band called Live doesn't
        return (v.topic || v.official) && (' ' + nt + ' ').indexOf(' ' + t + ' ') >= 0 && !NOT_STUDIO.test(rest)
          && (a ? (norm(v.channel) + ' ' + nt).indexOf(a) >= 0 : v.topic);
      }).sort(function (x, y) { return (y.topic ? 1 : 0) - (x.topic ? 1 : 0); });
      if (!c.length) return null;
      return runtimes(fetchFn, key, c.map(function (v) { return v.videoId; })).then(function (m) {
        var hit = c.find(function (v) { var s = secs(m[v.videoId]); return s >= 45 && s <= 900; });
        return hit ? Object.assign(hit, { len: m[hit.videoId] }) : null;
      });
    });
  }

  // LOOK-APOS (Rich, Dec 8): "Aint Talkin Bout Love" found nothing. The common contractions, with their apostrophes.
  var APOS = { aint: 'ain\'t', dont: 'don\'t', cant: 'can\'t', wont: 'won\'t', im: 'I\'m', ive: 'I\'ve', youre: 'you\'re', youve: 'you\'ve', youll: 'you\'ll',
    isnt: 'isn\'t', doesnt: 'doesn\'t', didnt: 'didn\'t', wasnt: 'wasn\'t', werent: 'weren\'t', couldnt: 'couldn\'t', wouldnt: 'wouldn\'t', shouldnt: 'shouldn\'t',
    havent: 'haven\'t', hasnt: 'hasn\'t', theyre: 'they\'re', thats: 'that\'s', whats: 'what\'s', lets: 'let\'s', shes: 'she\'s', theres: 'there\'s',
    bout: '\'bout', til: '\'til', em: '\'em', n: '\'n\'', o: 'o\'', ol: 'ol\'', yall: 'y\'all' };
  // Words sung with the g dropped ("talkin'", "livin'"): a list, so "begin", "within" and "rain" stay as they are.
  var DROPPED_G = /^(talk|walk|rock|roll|lov|liv|believ|noth|someth|go|com|runn|feel|dream|mov|cry|danc|work|mak|tak|shak|look|rambl|gambl|miss|wait|sing|rid|driv|burn|stay|play|say|try|fall|call|think|drink|smok|cruis|groov|jump|knock|kick|pick|truck|keep|sleep|hang|swing|slipp|tripp|wish|fish|push|rush|chas|bring|stand|lead|leav|ly|dy|mean|ach|break|fly|hold|turn|shin|kiss|lay|sett|gett|lett|sitt|beat|tell|ring|cheat|pray|fight|help|hurt|cook|chang|do)in$/i;
  function caseLike(model, w) { return /^[A-Z]/.test(model) ? w.replace(/[a-z]/, function (c) { return c.toUpperCase(); }) : w; }
  /** "Aint Talkin Bout Love" -> "Ain't Talkin' 'Bout Love" (the same text when there is nothing to restore). */
  function restoreApostrophes(title) {
    return str(title).replace(/[A-Za-z]+/g, function (w, at, all) {
      if (/['’]/.test(all.charAt(at + w.length)) || /['’]/.test(all.charAt(at - 1))) return w;   // already has one
      var low = w.toLowerCase();
      if (APOS[low]) return low === 'im' || low === 'ive' ? APOS[low] : caseLike(w, APOS[low]);
      if (DROPPED_G.test(w)) return w + '\'';
      return w;
    });
  }

  // Well-known songs have hundreds of recordings (compilations, live, DJ mixes), so the plain search's first 25 can miss
  // the studio one. Ask for official studio albums, singles and EPs first; then the plain search (100), together.
  var STUDIO_Q = ' AND status:official AND (primarytype:album OR primarytype:single OR primarytype:ep) AND NOT secondarytype:*';
  function findRecording(fetchFn, title, artist, runtime) {
    var q = 'recording:"' + str(title).replace(/["\\]/g, ' ') + '"' + (artist ? ' AND artist:"' + str(artist).replace(/["\\]/g, ' ') + '"' : '');
    var ask = function (query, n) { return mbGet(fetchFn, 'recording?limit=' + n + '&query=' + encodeURIComponent(query)).then(function (j) { return (j && j.recordings) || []; }); };
    return ask(q + STUDIO_Q, 25).then(function (a) {
      return ask(q, 100).then(function (b) { var seen = {}; return a.concat(b).filter(function (r) { return r && !seen[r.id] && (seen[r.id] = 1); }); });
    }).then(function (all) {
      // Nothing matched and the title reads like it lost its apostrophes: ask once more with them put back.
      var r = pickRecording({ recordings: all }, title, artist, runtime), fixed = restoreApostrophes(title);
      if (r.state !== 'unavailable' || fixed === str(title)) return r;
      var q2 = 'recording:"' + fixed.replace(/["\\]/g, ' ') + '"' + (artist ? ' AND artist:"' + str(artist).replace(/["\\]/g, ' ') + '"' : '');
      return ask(q2, 100).then(function (more) { var r2 = pickRecording({ recordings: more }, title, artist, runtime); return r2.state === 'unavailable' ? r : r2; });
    });
  }
  /** Lyrics pages linked to this exact song (never a guess from a search):
   *   - MusicBrainz: the recording's work → its "lyrics" URLs;
   *   - Wikidata: the work's Wikidata item (MusicBrainz links it) → its Genius song ID (P6218) → the Genius page.
   *  -> [{ url, site, source: { name, url } }] without duplicates. */
  var WD = 'https://www.wikidata.org/w/api.php';
  function site(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
  function key(u) { return str(u).trim().replace(/^http:/, 'https:').replace(/\/+$/, '').toLowerCase(); }
  function findLyricsPages(fetchFn, recordingId) {
    return mbGet(fetchFn, 'recording/' + recordingId + '?inc=work-rels').then(function (j) {
      var w = ((j && j.relations) || []).find(function (r) { return r.work && r.work.id; });
      if (!w) return [];
      var workUrl = 'https://musicbrainz.org/work/' + w.work.id;
      return mbGet(fetchFn, 'work/' + w.work.id + '?inc=url-rels').then(function (wj) {
        var rels = (wj && wj.relations) || [], out = [], seen = {};
        var add = function (u, src) { var k = key(u); if (!/^https:\/\//i.test(str(u).trim()) || seen[k]) return; seen[k] = 1; out.push({ url: str(u).trim(), site: site(u), source: src }); };
        rels.forEach(function (r) { if (/lyrics/i.test(str(r.type)) && r.url) add(str(r.url.resource), { name: 'MusicBrainz', url: workUrl }); });
        var wdRel = rels.find(function (r) { return /wikidata/i.test(str(r.type)) && r.url && /wikidata\.org\/wiki\/Q\d+/.test(str(r.url.resource)); });
        if (!wdRel) return out;
        var q = /Q\d+/.exec(str(wdRel.url.resource))[0];
        return getJson(fetchFn, WD + '?action=wbgetentities&ids=' + q + '&props=claims&format=json&origin=*').then(function (e) {
          var cl = (((e && e.entities) || {})[q] || {}).claims || {};
          (cl.P6218 || []).forEach(function (c) {
            var v = ((c.mainsnak || {}).datavalue || {}).value;
            if (typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9-]*-lyrics$/.test(v)) add('https://genius.com/' + v, { name: 'Wikidata', url: 'https://www.wikidata.org/wiki/' + q });
          });
          return out;
        }, function () { return out; });
      });
    });
  }
  /** The first verified lyrics page (kept for callers that want one). -> url | '' */
  function findLyrics(fetchFn, recordingId) {
    return findLyricsPages(fetchFn, recordingId).then(function (l) { return l.length ? l[0].url : ''; });
  }
  /** Lyrics field from the pages found: one → found (fills a blank); several → ambiguous ("Use this link" on each). */
  function lyricsField(pages, recordingId) {
    var rec = { name: 'MusicBrainz', url: 'https://musicbrainz.org/recording/' + recordingId };
    if (!pages.length) return { state: 'unavailable', value: '', source: { name: 'MusicBrainz', url: '' }, note: 'No verified lyrics page for this song' };
    if (pages.length === 1) return { state: 'found', value: pages[0].url, source: pages[0].source || rec, note: 'Linked to this song in ' + ((pages[0].source || rec).name) };
    return { state: 'ambiguous', value: '', source: rec, note: pages.length + ' lyrics pages are linked to this song', options: pages.map(function (pg) { return { value: pg.url, label: pg.site + ' · ' + pg.url.replace(/^https:\/\/(www\.)?/, ''), source: pg.source }; }) };
  }

  // ── 3. BPM (GetSongBPM) ──
  /** -> { state: 'found', bpm, url } | { state: 'ambiguous', note } | { state: 'unavailable', note } */
  function pickBpm(json, title, artist) {
    var t = norm(title), a = norm(artist);
    // GetSongBPM answers { search: { error: 'no result' } } when it has nothing.
    var hits = (Array.isArray(json && json.search) ? json.search : []).filter(function (s) { return s && norm(s.title) === t && (!a || norm((s.artist || {}).name).indexOf(a) >= 0) && +s.tempo > 0; });
    if (!hits.length) return { state: 'unavailable', note: 'No tempo listed for this recording' };
    var tempos = hits.map(function (h) { return Math.round(+h.tempo); });
    var lo = Math.min.apply(null, tempos), hi = Math.max.apply(null, tempos);
    if (hi - lo > 2) return { state: 'ambiguous', note: 'Listed at ' + tempos.filter(function (x, i) { return tempos.indexOf(x) === i; }).join(' and ') + ' BPM for different versions' };
    return { state: 'found', bpm: tempos[0], url: str(hits[0].uri) };
  }
  function findBpm(fetchFn, key, title, artist) {
    if (!key) return Promise.reject({ why: 'nokey' });
    return getJson(fetchFn, BPM + 'search/?api_key=' + encodeURIComponent(key) + '&type=both&lookup=' + encodeURIComponent('song:' + title + ' artist:' + artist)).then(function (j) { return pickBpm(j, title, artist); });
  }
  /** BPM-DEEZER (Rich, Dec 8: the GetSongBPM key never arrived): Deezer's tempo through the lyrics helper's /bpm (Deezer
   *  is free and needs no key, but sends no CORS headers, so a phone can't ask it). helper: { url, token }.
   *  -> { state: 'found', bpm, url } | { state: 'unavailable', note }. Rejects { why } (an older helper without /bpm: 'nokey'). */
  function findDeezerBpm(fetchFn, helper, title, artist) {
    if (!str(title).trim()) return Promise.resolve({ state: 'unavailable', note: 'Type the title first' });
    return Promise.resolve(helper.token ? helper.token() : '').then(function (tok) {
      if (!tok) throw { why: 'fail' };
      return getJson(fetchFn, str(helper.url).replace(/\/+$/, '') + '/bpm?title=' + encodeURIComponent(title) + '&artist=' + encodeURIComponent(artist || ''), { headers: { Authorization: 'Bearer ' + tok } });
    }).then(function (j) {
      if (!j || j.source !== 'deezer') throw { why: 'nokey' };   // a helper from before /bpm answers with lyrics
      if (j.found && Math.round(+j.bpm) > 0 && /^https:\/\/www\.deezer\.com\/track\/\d+$/.test(str(j.url))) return { state: 'found', bpm: Math.round(+j.bpm), url: j.url, title: str(j.title) };
      // A helper older than BPM-SEARCH (no ver) searched strictly and missed songs Deezer has ("Love Shack", request 331):
      // its "not found" isn't trusted, so the song is asked again once the helper is updated.
      if (!(+j.ver >= 2)) return { state: 'unavailable', note: 'Tempo lookup not set up: the lyrics helper needs its update' };
      return { state: 'unavailable', note: j.why === 'no-tempo' ? 'Deezer has no tempo for this recording' : j.why === 'several' ? 'Deezer lists different tempos for this song; left blank' : 'Not found on Deezer' };
    });
  }

  // ── 4. All suggestions for one chosen recording ──
  var WHY = { nokey: 'not set up', limit: 'daily limit reached; try tomorrow', busy: 'busy; try again in a minute', offline: 'no connection', fail: 'didn\'t answer' };
  /** o: { fetch, keys: { yt, bpm }, lyricsHelper: { url, token }, title, artist, videoId, videoTitle, channel, runtime,
   *       skipLyrics, lyricsOnly (Song details → Find lyrics: no official-audio search, no BPM) }
   *  -> { fields: { title, artist, dur, bpm, lyrics, yt }: { state, value, source: { name, url }, note, options? }, runtime: { value, source } } */
  // ── FIND-REDESIGN step 1 (request 337): the helper's /song answers artist, length, tempo and lyrics page in one call ──
  /** -> the helper's answer ({ ver: 3, found, … }) | null (a helper from before /song). Rejects { why } when it can't ask. */
  function findSongAll(fetchFn, helper, title, artist) {
    return Promise.resolve(helper.token ? helper.token() : '').then(function (tok) {
      if (!tok) throw { why: 'fail' };
      return getJson(fetchFn, str(helper.url).replace(/\/+$/, '') + '/song?title=' + encodeURIComponent(title) + '&artist=' + encodeURIComponent(artist || ''), { headers: { Authorization: 'Bearer ' + tok } });
    }).then(function (j) { return j && +j.ver >= 3 && j.source === 'deezer' ? j : null; });
  }
  var DZ_WHY = { 'no-tempo': 'No tempo listed for this song; tap it in', several: 'Copies of this song list different tempos; tap it in', versions: 'Only live or other versions are listed; tap it in', busy: 'Tempo lookup busy; try again in a minute' };
  /** The fields from the helper's /song answer (Deezer + Genius). runtime: the chosen video's length, if any. */
  function songFields(j, o, title, runtime) {
    var fields = {}, track = { name: 'Deezer', url: str(j.match && j.match.url) || DEEZER.url };
    if (!str(o.artist).trim() && j.artist && j.artist.state !== 'same' && j.artist.value) fields.artist = { state: j.artist.state === 'found' ? 'found' : 'review', value: str(j.artist.value), source: track, note: j.artist.state === 'found' ? 'The artist most played for this title on Deezer' : 'Several artists recorded this title; check it\'s the one you play' };
    // FIND-POLISH: the band's artist is a nickname or a misspelling of Deezer's ("Doobies" / The Doobie Brothers): the
    // full name is offered (never applied on its own).
    var mA = str(j.match && j.match.artist).trim(), bA = str(o.artist).trim();
    if (bA && mA && norm(mA).indexOf(norm(bA)) < 0 && norm(bA).indexOf(norm(mA)) < 0) fields.artist = { state: 'review', value: mA, source: track, note: 'The artist as Deezer lists it' };
    var dz = j.match && j.match.title ? cleanTitle(j.match.title) : '';
    if (dz && norm(dz) === norm(title) && str(o.title).trim() !== title) fields.title = { state: 'found', value: dz, source: track, note: 'The title as Deezer lists it' };
    var d = j.dur || {};
    if (d.state === 'found' && runtime && Math.abs(secs(runtime) - d.value) > 8) {
      fields.dur = { state: 'ambiguous', value: '', source: track, note: 'The studio recording and your video differ', options: [{ value: mmss(d.value), label: mmss(d.value) + ' · studio recording (Deezer)', source: track }, { value: runtime, label: runtime + ' · your video', source: { name: 'YouTube', url: watchUrl(o.videoId) } }] };
    } else if (d.state === 'found') fields.dur = { state: 'found', value: mmss(d.value), source: track, note: 'Length of the studio recording' };
    else if (d.state === 'review') fields.dur = { state: 'ambiguous', value: '', source: track, note: 'Deezer lists more than one length', options: [d.value].concat(d.others || []).map(function (v) { return { value: mmss(v), label: mmss(v) + ' · Deezer', source: track }; }) };
    var b = j.bpm || {};
    fields.bpm = b.state === 'found' ? { state: 'found', value: String(Math.round(+b.value)), source: track, note: BPM_NOTE }
      : { state: 'unavailable', value: '', source: DEEZER, note: DZ_WHY[b.why] || 'No tempo listed for this song; tap it in' };
    var l = j.lyrics || {};
    if (!o.skipLyrics) fields.lyrics = l.state === 'found' && /^https:\/\/genius\.com\/[A-Za-z0-9-]+-lyrics$/.test(str(l.url)) ? { state: 'found', value: l.url, source: { name: 'Genius', url: l.url }, note: 'Matched by title and artist on Genius' }
      : { state: 'unavailable', value: '', source: { name: 'Genius', url: '' }, note: l.why === 'busy' ? 'Genius busy; try again in a minute' : 'No lyrics page found for this title and artist' };
    return fields;
  }
  function suggest(o) {
    var helperOn = !!(o.lyricsHelper && o.lyricsHelper.url);
    if (!helperOn || o.lyricsOnly || o.noFast) return slowSuggest(o);
    var artist = str(o.artist).trim(), title = cleanTitle(str(o.title).trim(), artist), f = o.fetch;
    if (!title) return slowSuggest(o);
    var rt = o.runtime ? Promise.resolve(o.runtime) : (o.videoId && o.keys && o.keys.yt && !o.bpmOnly ? runtimes(f, o.keys.yt, [o.videoId]).then(function (m) { return m[o.videoId] || ''; }, function () { return ''; }) : Promise.resolve(''));
    return Promise.all([findSongAll(f, o.lyricsHelper, title, artist).then(function (j) { return j; }, function (e) { return { failed: e && e.why || 'fail' }; }), rt]).then(function (x) {
      var j = x[0], runtime = x[1];
      // A helper from before /song: the careful lookup (MusicBrainz first).
      if (!j) return slowSuggest(Object.assign({}, o, { runtime: runtime || o.runtime }));
      // FIND-NO-LOOP (request 341): a song Deezer doesn't list (an original, a rare B-side) is answered "not listed"
      // straight away. It used to fall back to MusicBrainz, which phones often find busy, so a whole check waited and
      // retried for songs no service lists. The lyrics page still comes from Genius (asked in the same call).
      if (!j.failed && !j.found) {
        var miss = { quick: true, fields: {}, runtime: runtime ? { value: runtime, source: { name: 'YouTube', url: watchUrl(o.videoId) } } : null };
        if (o.videoId) miss.fields.yt = { state: 'found', value: watchUrl(o.videoId), source: { name: 'YouTube', url: watchUrl(o.videoId) }, note: o.videoTitle ? '“' + o.videoTitle + '”' + (o.channel ? ' · ' + o.channel : '') : '' };
        var lf = songFields(Object.assign({}, j, { dur: {}, bpm: {} }), Object.assign({}, o, { artist: artist || 'x' }), title, '');
        if (lf.lyrics) miss.fields.lyrics = lf.lyrics;
        if (!artist) miss.fields.artist = { state: 'unavailable', value: '', source: DEEZER, note: 'Not listed on Deezer; type the artist' };
        miss.fields.dur = runtime ? { state: 'review', value: runtime, source: miss.runtime.source, note: 'From the video; it may include an intro or credits you don\'t play.' }
          : { state: 'unavailable', value: '', source: DEEZER, note: 'Not listed on Deezer; type the length' };
        miss.fields.bpm = { state: 'unavailable', value: '', source: DEEZER, note: 'Not found on Deezer; tap it in' };
        return miss;
      }
      // quick: the helper answered, so MusicBrainz wasn't asked (LK-NOT-ASKED: the panel then doesn't say "Not found" there).
      var out = { quick: true, fields: {}, runtime: runtime ? { value: runtime, source: { name: 'YouTube', url: watchUrl(o.videoId) } } : null };
      if (o.videoId) out.fields.yt = { state: 'found', value: watchUrl(o.videoId), source: { name: 'YouTube', url: watchUrl(o.videoId) }, note: o.videoTitle ? '“' + o.videoTitle + '”' + (o.channel ? ' · ' + o.channel : '') : '' };
      if (j.failed) {
        var why = 'Song lookup ' + (WHY[j.failed] || WHY.fail);
        ['dur', 'bpm'].concat(o.skipLyrics ? [] : ['lyrics']).forEach(function (k) { out.fields[k] = { state: 'unavailable', value: '', source: DEEZER, note: why }; });
        if (!artist) out.fields.artist = { state: 'unavailable', value: '', source: DEEZER, note: why };
        return out;
      }
      Object.assign(out.fields, songFields(j, o, title, runtime));
      if (!artist && !out.fields.artist) out.fields.artist = { state: 'unavailable', value: '', source: DEEZER, note: 'No artist listed for this title' };
      if (!out.fields.dur && runtime) out.fields.dur = { state: 'review', value: runtime, source: out.runtime.source, note: 'From the video; it may include an intro or credits you don\'t play.' };
      if (!out.fields.dur) out.fields.dur = { state: 'unavailable', value: '', source: DEEZER, note: 'No studio length listed; add the song\'s recording or type it' };
      return out;
    });
  }
  function slowSuggest(o) {
    var f = o.fetch, out = { fields: {}, runtime: null };
    var artist = str(o.artist).trim(), typed = str(o.title).trim(), title = cleanTitle(typed, artist);   // searched without a video's extra words
    if (o.videoId) out.fields.yt = { state: 'found', value: watchUrl(o.videoId), source: { name: 'YouTube', url: watchUrl(o.videoId) }, note: o.videoTitle ? '“' + o.videoTitle + '”' + (o.channel ? ' · ' + o.channel : '') : '' };
    // BPM-FAST (request 334): a song missing only its tempo goes straight to the tempo lookup, without MusicBrainz (about
    // one request a second, several per song) or YouTube. Its title and artist are the band's own.
    var bpmOnly = !!o.bpmOnly;
    var rt = bpmOnly ? Promise.resolve('') : o.runtime ? Promise.resolve(o.runtime) : (o.videoId && o.keys && o.keys.yt ? runtimes(f, o.keys.yt, [o.videoId]).then(function (m) { return m[o.videoId] || ''; }, function () { return ''; }) : Promise.resolve(''));
    return rt.then(function (runtime) {
      if (runtime) out.runtime = { value: runtime, source: { name: 'YouTube', url: watchUrl(o.videoId) } };
      var rec = bpmOnly ? Promise.resolve({ state: 'skipped' }) : title ? findRecording(f, title, artist, runtime).catch(function (e) { return { state: 'unavailable', note: 'MusicBrainz ' + (WHY[e && e.why] || WHY.fail) }; }) : Promise.resolve({ state: 'unavailable', note: 'Type the title first' });
      return rec.then(function (r) {
        var mbSrc = function (rc) { return { name: 'MusicBrainz', url: 'https://musicbrainz.org/recording/' + rc.id }; };
        if (r.state === 'found') {
          out.fields.title = { state: 'found', value: r.rec.title, source: mbSrc(r.rec), note: r.note };
          out.fields.artist = { state: 'found', value: r.rec.artist, source: mbSrc(r.rec), note: '' };
          out.fields.dur = { state: 'found', value: mmss(r.rec.len), source: mbSrc(r.rec), note: r.note };
        } else if (r.state === 'ambiguous') {
          out.fields.dur = { state: 'ambiguous', value: '', source: { name: 'MusicBrainz', url: '' }, note: 'More than one studio version', options: r.options.map(function (x) { return { value: x.len, label: x.len + ' · ' + x.release, source: mbSrc(x.rec) }; }) };
        } else if (r.state !== 'skipped') {
          out.fields.dur = runtime
            ? { state: 'review', value: runtime, source: out.runtime.source, note: 'From the video; it may include an intro or credits you don\'t play. ' + r.note + '.' }
            : { state: 'unavailable', value: '', source: { name: 'MusicBrainz', url: '' }, note: r.note };
        }
        // MusicBrainz without one answer: the official audio on YouTube settles it (a matching studio version, or its own length).
        var oa = (bpmOnly || r.state === 'found' || !title || o.lyricsOnly || !(o.keys && o.keys.yt)) ? Promise.resolve() : officialAudio(f, o.keys.yt, title, artist).then(function (v) {
          if (!v) return;
          var src = { name: 'YouTube', url: watchUrl(v.videoId) }, by = v.topic ? v.channel.replace(/\s-\sTopic$/, '') : v.channel;
          var opt = r.state === 'ambiguous' && r.options.find(function (x) { return Math.abs(secs(x.len) - secs(v.len)) <= 3; });
          out.fields.dur = opt
            ? { state: 'found', value: opt.len, source: mbSrc(opt.rec), note: 'Studio recording on ' + opt.release + ', the same length as the official audio on YouTube' }
            : { state: 'found', value: v.len, source: src, note: 'Length of the official audio on YouTube (' + by + ')' };
        }, function (e) { if (out.fields.dur && out.fields.dur.state === 'unavailable' && e && e.why === 'limit') out.fields.dur.note += '; YouTube ' + WHY.limit; });
        return oa.then(function () {
        var named = out.fields.title ? out.fields.title.value : title, by = out.fields.artist ? out.fields.artist.value : artist;
        var lyr = (o.skipLyrics || bpmOnly) ? Promise.resolve(null) : r.state === 'found'
          ? findLyricsPages(f, r.rec.id).then(function (pages) { return lyricsField(pages, r.rec.id); }, function (e) { return { state: 'unavailable', value: '', source: { name: 'MusicBrainz', url: '' }, note: 'MusicBrainz ' + (WHY[e && e.why] || WHY.fail) }; })
          : Promise.resolve({ state: 'unavailable', value: '', source: { name: 'MusicBrainz', url: '' }, note: 'No verified lyrics page without a matching recording' });
        // BPM: Deezer through the helper when the build has one; GetSongBPM only with its key; neither: no BPM row at all.
        var helperOn = !!(o.lyricsHelper && o.lyricsHelper.url), bpmKey = o.keys && o.keys.bpm, bsrc = helperOn ? DEEZER : BPM_CREDIT;
        var bpm = (o.lyricsOnly || (!helperOn && !bpmKey)) ? Promise.resolve(null) : o.deezerMiss ? Promise.resolve({ state: 'unavailable', value: '', source: bsrc, note: 'Not found on Deezer; tap it in' }) : (r.state === 'ambiguous')
          ? Promise.resolve({ state: 'unavailable', value: '', source: bsrc, note: 'Left blank until the version is chosen' })
          : (helperOn ? findDeezerBpm(f, o.lyricsHelper, named, by) : findBpm(f, bpmKey, named, by)).then(function (b) {
              // A title saved from a video, which MusicBrainz didn't place: Deezer's spelling of it is offered (never applied).
              var dt = b.state === 'found' && b.title ? cleanTitle(b.title) : '';
              if (dt && !out.fields.title && typed !== title && norm(dt) === norm(title)) out.fields.title = { state: 'found', value: dt, source: { name: 'Deezer', url: b.url }, note: 'The title as Deezer lists it' };
              return b.state === 'found' ? { state: 'found', value: String(b.bpm), source: { name: bsrc.name, url: b.url || bsrc.url }, note: helperOn ? BPM_NOTE : 'Tempo of the recording; your band\'s own tempo wins' }
                : { state: b.state === 'ambiguous' ? 'ambiguous' : 'unavailable', value: '', source: bsrc, note: b.note + (b.state === 'ambiguous' ? '; left blank' : '') };
            }, function (e) { return { state: 'unavailable', value: '', source: bsrc, note: (helperOn ? 'Tempo lookup ' : 'BPM lookup ') + (WHY[e && e.why] || WHY.fail) }; });
        // No lyrics page linked in MusicBrainz: ask Genius through the band's lyrics helper (it holds the Genius token and
        // checks the sign-in), which answers only a genius.com page whose title and artist both match.
        if (o.lyricsHelper && o.lyricsHelper.url) lyr = lyr.then(function (l) {
          if (!l || l.state !== 'unavailable') return l;
          return findGenius(f, o.lyricsHelper, named, by).then(function (g) { return g || l; }, function (e) { return Object.assign({}, l, { note: l.note + '; Genius ' + (WHY[e && e.why] || WHY.fail) }); });
        });
        return Promise.all([lyr, bpm]).then(function (x) {
          if (x[0]) out.fields.lyrics = x[0];
          if (x[1]) out.fields.bpm = x[1];
          return out;
        });
        });
      });
    });
  }

  /** Genius through the lyrics helper. helper: { url, token: () => Promise<Firebase ID token> }. -> lyrics field | null */
  function findGenius(fetchFn, helper, title, artist) {
    if (!str(title).trim()) return Promise.resolve(null);
    return Promise.resolve(helper.token ? helper.token() : '').then(function (tok) {
      if (!tok) return null;
      return getJson(fetchFn, str(helper.url).replace(/\/+$/, '') + '/?title=' + encodeURIComponent(title) + '&artist=' + encodeURIComponent(artist || ''), { headers: { Authorization: 'Bearer ' + tok } });
    }).then(function (j) {
      if (!j || !j.found || !/^https:\/\/genius\.com\/[A-Za-z0-9-]+-lyrics$/.test(str(j.url))) return null;
      return { state: 'found', value: j.url, source: { name: 'Genius', url: j.url }, note: 'Matched by title and artist on Genius' };
    });
  }

  // ── 5. What changes: fill blanks; keep what's there unless Replace is chosen ──
  // FIND-POLISH (request 343): a length 5 seconds or less from the record's (3:05 / 3:03) is the same recording, and a tempo
  // within 2 BPM the same feel: nothing is offered to replace them.
  function same(field, a, b) { return field === 'dur' ? Math.abs(secs(a) - secs(b)) <= 5 : field === 'bpm' ? Math.abs(Math.round(+a) - Math.round(+b)) <= 2 : field === 'yt' ? (ytId(a) || str(a).trim()) === (ytId(b) || str(b).trim()) : norm(a) === norm(b); }
  /** current: { title, artist, dur, bpm, lyrics, yt } (what the band has). -> [{ field, label, current, proposed, source, state, note, options, action }]
   *  action: 'fill' (blank → found; ticked by default) | 'replace?' (different; not ticked) | 'same' | 'choose' (ambiguous) | 'review' (a weaker suggestion; not ticked) | 'none' (nothing found) */
  function propose(current, fields) {
    current = current || {};
    return FIELDS.filter(function (k) { return fields[k]; }).map(function (k) {
      var s = fields[k], cur = str(current[k]).trim(), row = { field: k, label: LABEL[k], current: cur, proposed: s.value || '', source: s.source || null, state: s.state, note: s.note || '', options: s.options || null };
      if (s.state === 'ambiguous') row.action = cur ? 'same' : 'choose';
      else if (s.state === 'unavailable' || !s.value) row.action = 'none';
      // A title typed without its apostrophes ("Aint" for "Ain't") is the same song, but the record's spelling is offered (not ticked).
      // A title saved with a video's extra words ("Since U Been Gone ( 4K | 60 Fps )"): the clean one is offered, not ticked.
      else if (k === 'title' && cur && cleanTitle(cur) !== cur && same(k, cleanTitle(cur), s.value)) { row.action = 'replace?'; row.tidy = true; }
      else if (cur && same(k, cur, s.value)) row.action = (k === 'title' && (str(s.value).match(/['’]/g) || []).length > (cur.match(/['’]/g) || []).length) ? 'replace?' : 'same';
      else if (cur) row.action = 'replace?';
      // A length known only from the video fills a blank too (DUR-VIDEO, Rich Dec 6), labelled "from video" so the band
      // can adjust it for an intro, an outro or its own arrangement; other weaker suggestions wait for a tap.
      else if (s.state === 'review' && k === 'dur' && s.source && s.source.name === 'YouTube') { row.action = 'fill'; row.fromVideo = true; }
      else row.action = s.state === 'review' ? 'review' : 'fill';
      return row;
    });
  }
  /** The rows ticked by default: blanks with a clear match. */
  function clearRows(rows) { return rows.filter(function (r) { return r.action === 'fill'; }); }
  /** Apply the ticked rows (each { field, value }) to the band's values. -> { patch, sources } */
  function apply(rows) {
    var patch = {}, sources = {};
    (rows || []).forEach(function (r) {
      if (!r || !r.field || r.value === '' || r.value == null) return;
      patch[r.field] = r.field === 'bpm' ? Math.round(+r.value) : str(r.value);
      if (r.source && r.source.name) sources[r.field] = r.source.name;
    });
    return { patch: patch, sources: sources };
  }
  /** Which providers this build can use. */
  function status(keys) {
    keys = keys || {};
    return { youtube: !!keys.yt, musicbrainz: true, bpm: !!(keys.bpm || keys.lyrics), deezer: !!keys.lyrics, genius: !!keys.lyrics };
  }

  return { FIELDS: FIELDS, LABEL: LABEL, BPM_CREDIT: BPM_CREDIT, DEEZER: DEEZER, BPM_NOTE: BPM_NOTE, norm: norm, cleanTitle: cleanTitle, restoreApostrophes: restoreApostrophes, findDeezerBpm: findDeezerBpm, secs: secs, mmss: mmss, isoDur: isoDur, watchUrl: watchUrl,
    searchVersions: searchVersions, runtimes: runtimes, officialAudio: officialAudio, pickRecording: pickRecording, findRecording: findRecording, findLyrics: findLyrics, findLyricsPages: findLyricsPages, lyricsField: lyricsField,
    pickBpm: pickBpm, findBpm: findBpm, findGenius: findGenius, suggest: suggest, findSongAll: findSongAll, songFields: songFields, propose: propose, clearRows: clearRows, apply: apply, status: status, ytId: ytId,
    /** Tests: the MusicBrainz pace in ms (the app keeps 1100). */ _pace: function (ms) { mbNext = 0; mbGap = ms; } };
});
