/**
 * Song suggestions and votes for a private band (bands/{b}/suggestions/{id}).
 *
 *  - A musician suggests a song with a reference recording (a link) and a note; they vote yes on it.
 *  - Bandmates vote yes or no (each changes only their own vote; two people voting at once both count).
 *  - A leader (owner/admin) accepts it into Songs ONCE: one transaction writes the song
 *    (library/sug-<id>) and marks the suggestion accepted; a second tap, or a second leader at the same
 *    moment, finds it already accepted and opens the same song. The rules refuse a second accept too.
 *  - Moved from r968: suggestions keep their title, artist, link, note, who suggested and who voted.
 * Browser global window.OOT_SUGGESTIONS; also a CommonJS module for tests.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_SUGGESTIONS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  function str(v) { return v == null ? '' : String(v); }
  function col(bandId) { return 'bands/' + bandId + '/suggestions'; }
  function songIdFor(id) { return 'sug-' + id; }

  /** { yes, no, mine: 'yes'|'no'|'' } for a suggestion and a member id. */
  function tally(s, memberId) {
    var yes = (s && s.yes) || [], no = (s && s.no) || [], me = str(memberId);
    return { yes: yes.length, no: no.length, mine: yes.map(str).indexOf(me) >= 0 ? 'yes' : no.map(str).indexOf(me) >= 0 ? 'no' : '' };
  }
  /** Open first (most yes votes, then newest), then accepted, then declined. */
  function sorted(list) {
    var rank = { open: 0, accepted: 1, declined: 2 };
    return (list || []).slice().sort(function (a, b) {
      return (rank[a.status || 'open'] - rank[b.status || 'open']) || (((b.yes || []).length - (b.no || []).length) - ((a.yes || []).length - (a.no || []).length)) || (Number(b.createdAt || 0) - Number(a.createdAt || 0));
    });
  }
  /** Votes still needed from this member (open suggestions they haven't voted on). */
  function pendingFor(list, memberId) {
    return (list || []).filter(function (s) { return (s.status || 'open') === 'open' && !tally(s, memberId).mine; });
  }

  function suggest(db, bandId, o) {
    var title = str(o.title).trim().slice(0, 120);
    if (!title) return Promise.reject(Object.assign(new Error('Give the song a title'), { code: 'no-title' }));
    var vid = youtubeId(o.ref);
    var doc = { title: title, artist: str(o.artist).trim().slice(0, 120), note: str(o.note).trim().slice(0, 300), ref: vid ? watchUrl(vid) : str(o.ref).trim().slice(0, 500),
      by: str(o.by), byName: str(o.byName).slice(0, 60), createdAt: Number(o.now || Date.now()), yes: [str(o.by)], no: [], status: 'open' };
    // The exact recording the band votes on (and later rehearses): its video, title, channel and version.
    if (vid) { doc.videoId = vid; doc.refTitle = str(o.refTitle).slice(0, 200); doc.refChannel = str(o.refChannel).slice(0, 120); }
    if (str(o.version).trim()) doc.version = str(o.version).trim().slice(0, 80);
    // The song lookup's details (and the musician's corrections), so nobody searches or types them again.
    var extra = details(o), full = Object.assign({}, doc, extra);
    var ref = db.collection(col(bandId)).doc();
    return ref.set(full).then(function () { return Object.assign({ id: ref.id }, full); }, function (err) {
      // A database whose rules predate the details refuses them: the suggestion still goes, with the recording.
      if (!Object.keys(extra).length || !/permission/i.test(String((err && (err.code || err.message)) || ''))) throw err;
      return ref.set(doc).then(function () { return Object.assign({ id: ref.id, detailsDropped: true }, doc); });
    });
  }
  var SRC_FIELDS = ['title', 'artist', 'dur', 'bpm', 'lyrics'], SRC_NAMES = ['MusicBrainz', 'Deezer', 'GetSongBPM', 'Genius', 'Wikidata', 'YouTube'];
  function mmssOk(v) { return /^\d{1,3}:[0-5]\d$/.test(str(v).trim()); }
  /** The details a suggestion may carry, checked: { dur, bpm, lyrics, ytLen, src } (blank or malformed ones left out). */
  function details(o) {
    var out = {}, bpm = Math.round(+str(o.bpm).trim());
    if (mmssOk(o.dur)) out.dur = str(o.dur).trim();
    if (bpm >= 20 && bpm <= 400) out.bpm = bpm;
    if (/^https:\/\/[^\s]{4,490}$/.test(str(o.lyrics).trim())) out.lyrics = str(o.lyrics).trim();
    if (mmssOk(o.ytLen)) out.ytLen = str(o.ytLen).trim();
    var src = {};
    Object.keys(o.src || {}).forEach(function (k) { if (SRC_FIELDS.indexOf(k) >= 0 && SRC_NAMES.indexOf(o.src[k]) >= 0 && (k === 'title' || k === 'artist' || out[k] != null)) src[k] = o.src[k]; });
    if (Object.keys(src).length) out.src = src;
    return out;
  }
  /** choice: 'yes' | 'no' | '' (take my vote back). Only this member's id moves (arrayUnion/arrayRemove). */
  function vote(db, FieldValue, bandId, id, memberId, choice) {
    var me = str(memberId), patch = {};
    patch.yes = choice === 'yes' ? FieldValue.arrayUnion(me) : FieldValue.arrayRemove(me);
    patch.no = choice === 'no' ? FieldValue.arrayUnion(me) : FieldValue.arrayRemove(me);
    return db.doc(col(bandId) + '/' + id).update(patch);
  }
  /** Leaders: into Songs, once. -> { songId, already } */
  function accept(db, bandId, id, o) {
    var sref = db.doc(col(bandId) + '/' + id), songId = songIdFor(id);
    var lref = db.doc('bands/' + bandId + '/library/' + songId);
    return db.runTransaction(function (tx) {
      return tx.get(sref).then(function (snap) {
        if (!snap.exists) throw Object.assign(new Error('That suggestion was removed'), { code: 'gone' });
        var s = snap.data();
        if (s.status === 'accepted') return { songId: s.songId || songId, already: true };
        if (s.status === 'declined') throw Object.assign(new Error('That suggestion was declined'), { code: 'declined' });
        var now = Number(o.now || Date.now());
        tx.set(lref, { id: songId, title: s.title, artist: s.artist || '', yt: s.ref || '', key: '', bpm: +s.bpm || 0, dur: s.dur || '', vocal: '', keys: false, notes: s.note || '',
          addedBy: str(o.memberId), fromSuggestion: id, suggestedBy: s.byName || '', createdAt: now });
        // The version the band voted for becomes the song's Practice recording, with the details the suggester
        // looked up or corrected (length for setlists, BPM, lyrics page, the video's own runtime, their sources).
        var det = { notes: s.note || '' };
        if (s.ref) { det.yt = s.ref; det.practice = s.ref; }
        if (s.dur) det.dur = s.dur;
        if (s.bpm) det.bpm = +s.bpm;
        if (s.lyrics) det.lyrics = s.lyrics;
        if (s.ytLen) det.ytLen = s.ytLen;
        if (s.src) det.sources = s.src;
        if (s.ref || s.dur || s.bpm || s.lyrics) tx.set(db.doc('bands/' + bandId + '/songdetails/' + songId), det);
        tx.update(sref, { status: 'accepted', songId: songId, decidedBy: str(o.memberId), decidedAt: now });
        return { songId: songId, already: false };
      });
    }).catch(function (err) {
      // Lost a race with another leader (or this leader's other device): the rules refuse the second accept
      // rather than retrying it. If it's accepted now, that's the same outcome: open the same song.
      return sref.get().then(function (snap) {
        var s = snap.exists ? snap.data() : null;
        if (s && s.status === 'accepted') return { songId: s.songId || songId, already: true };
        throw err;
      }, function () { throw err; });
    });
  }
  function decline(db, bandId, id, memberId, now) {
    return db.doc(col(bandId) + '/' + id).update({ status: 'declined', decidedBy: str(memberId), decidedAt: Number(now || Date.now()) });
  }
  // ── The recording: "Search YouTube or paste a link" ──
  /** The YouTube video id in a pasted link (watch, youtu.be share links with ?si=, m., shorts, live, embed), or ''. */
  function youtubeId(text) {
    var t = str(text).trim();
    var m = /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#\s]*&)?v=|shorts\/|live\/|embed\/|v\/))([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i.exec(t);
    return m ? m[1] : '';
  }
  function watchUrl(id) { return id ? 'https://www.youtube.com/watch?v=' + id : ''; }
  function thumbUrl(id) { return id ? 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' : ''; }
  var VERSION_RE = /\b(live(?: at [^)\]]+| in [^)\]]+| from [^)\]]+| session)?|acoustic|unplugged|radio edit|extended(?: mix| version)?|remix|demo|cover|instrumental|remaster(?:ed)?(?: \d{4})?|single version|album version)\b/i;
  var NOISE_RE = /[\(\[](?:official\s*)?(?:music\s*|lyric\s*)?(?:video|audio|visuali[sz]er|lyrics?|hd|4k|hq)[^\)\]]*[\)\]]|\bofficial (?:music )?video\b|\bofficial audio\b/gi;
  function cleanup(x) { return str(x).replace(/\s{2,}/g, ' ').replace(/^[\s\-–—|:·]+|[\s\-–—|:·]+$/g, '').trim(); }
  /**
   * What a video's title and channel say: { title, artist, version, artistSure }.
   * The channel is the uploader (a label, a festival, a fan), so the artist is offered only when the title names
   * them ("Artist - Song") or the channel is the artist's own ("Artist - Topic", "ArtistVEVO" matching the title).
   * Version words (Live, Acoustic, Radio Edit, …) are kept with the recording, not thrown away.
   */
  function fromVideo(videoTitle, channel) {
    var raw = str(videoTitle).replace(NOISE_RE, ' ');
    var version = '';
    var vm = /[\(\[]([^\)\]]*)[\)\]]/g, part, keep = raw;
    while ((part = vm.exec(raw))) { if (VERSION_RE.test(part[1])) { version = version || cleanup(part[1]); keep = keep.replace(part[0], ' '); } }
    var song = cleanup(keep), artist = '', sure = false;
    var dash = /^(.+?)\s+[-–—|]\s+(.+)$/.exec(song);
    var ch = str(channel).trim();
    var topic = /^(.+?)\s+-\s+Topic$/i.exec(ch);
    if (dash) {
      var a = cleanup(dash[1]), b = cleanup(dash[2]);
      // "Song - live cover at …": the right side is a version, not a song.
      if (VERSION_RE.test(b) && !VERSION_RE.test(a)) { song = a; version = version || cleanup(b); }
      else { artist = a; song = b; sure = true; }
    }
    if (!sure && topic) { artist = cleanup(topic[1]); sure = true; }
    var tail = VERSION_RE.exec(song);
    if (tail && !version && /\b(live|acoustic|cover)\b/i.test(tail[0]) && tail.index > 0) { version = cleanup(song.slice(tail.index)); song = cleanup(song.slice(0, tail.index)); }
    return { title: song, artist: sure ? artist : '', version: version, artistSure: sure };
  }
  /** An open (or decided) suggestion of this exact recording, if any. */
  function sameRecording(list, videoId) {
    if (!videoId) return null;
    return (list || []).find(function (s) { return s.videoId === videoId || youtubeId(s.ref) === videoId; }) || null;
  }

  return { youtubeId: youtubeId, watchUrl: watchUrl, thumbUrl: thumbUrl, fromVideo: fromVideo, sameRecording: sameRecording,
    tally: tally, sorted: sorted, pendingFor: pendingFor, suggest: suggest, vote: vote, accept: accept, decline: decline, songIdFor: songIdFor };
});
