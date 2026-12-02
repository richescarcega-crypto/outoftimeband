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
    var doc = { title: title, artist: str(o.artist).trim().slice(0, 120), note: str(o.note).trim().slice(0, 300), ref: str(o.ref).trim().slice(0, 500),
      by: str(o.by), byName: str(o.byName).slice(0, 60), createdAt: Number(o.now || Date.now()), yes: [str(o.by)], no: [], status: 'open' };
    var ref = db.collection(col(bandId)).doc();
    return ref.set(doc).then(function () { return Object.assign({ id: ref.id }, doc); });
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
        tx.set(lref, { id: songId, title: s.title, artist: s.artist || '', yt: s.ref || '', key: '', bpm: 0, dur: '', vocal: '', keys: false, notes: s.note || '',
          addedBy: str(o.memberId), fromSuggestion: id, suggestedBy: s.byName || '', createdAt: now });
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
  return { tally: tally, sorted: sorted, pendingFor: pendingFor, suggest: suggest, vote: vote, accept: accept, decline: decline, songIdFor: songIdFor };
});
