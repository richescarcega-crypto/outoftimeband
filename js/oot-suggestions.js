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
  // The shared ask rules (js/oot-asks.js): loaded first in the page, required in Node.
  var api = factory(typeof module === 'object' && module.exports ? require('./oot-asks.js') : root.OOT_ASKS);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_SUGGESTIONS = api;
})(typeof self !== 'undefined' ? self : this, function (ASKS) {
  'use strict';
  var POLICY = ASKS.POLICY.suggestion;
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

  // ── Who still has to vote, reminders, Nudge, Re-propose, the leader's decision (request 149) ──
  //  - Reminders to everyone who hasn't voted: 1 day after it's posted (or re-proposed), then 1 day later. No more.
  //  - The leader is needed (red dot; Accept, Decline or Re-propose) once everyone has voted, or 7 days on.
  //  - Re-propose asks everyone who hasn't voted again at once and starts the cycle over. It never expires.
  function isOpen(s) { return !!s && str(s.status || 'open') === 'open'; }
  function voted(s, mid) { var t = tally(s, mid); return !!t.mine; }
  /** Voters (active owners, admins, members) who haven't voted yet. */
  function owedIds(s, voterIds) { return isOpen(s) ? ASKS.owed(voterIds, function (id) { return voted(s, id); }) : []; }
  /** 'everyone-voted' | 'week-passed' | '' — the leader should decide now. */
  function leaderDue(s, now, voterIds) { return ASKS.leaderDue(POLICY, s, owedIds(s, voterIds), now); }
  /** When the leader will be asked (ms), for "Decision due …". */
  function leaderDueAt(s) { return ASKS.cycleBase(s) + POLICY.leaderAfterMs; }
  function reminderDue(s, mid, now, voterIds) {
    if (owedIds(s, voterIds).indexOf(str(mid)) < 0) return null;
    return ASKS.reminderDue(POLICY, s, mid, now);
  }
  /** [{memberId, dueAt}] for the next automatic reminders (dueAt 0: none left this cycle). */
  function nextReminders(s, voterIds) {
    var base = ASKS.cycleBase(s);
    return owedIds(s, voterIds).map(function (mid) { return { memberId: mid, dueAt: ASKS.nextDue(POLICY, base, (s.reminderState || {})[mid]) }; })
      .filter(function (r) { return r.dueAt; }).sort(function (a, b) { return a.dueAt - b.dueAt; });
  }
  function reminderText(s, mode) {
    var what = '“' + str(s.title) + '”' + (s.artist ? ' by ' + s.artist : '');
    return { title: mode === 'repropose' ? 'Song suggestion: please vote' : 'Song suggestion waiting for your vote', message: what + (s.byName ? ' · suggested by ' + s.byName : '') };
  }
  /**
   * One reminder, planned inside a transaction (pure). opts: { mode:'auto'|'manual'|'repropose', actionId, now, by, voterIds, outboxExists, note }.
   * A Re-propose notice is a manual reminder sent at the cycle's start.
   */
  function planReminder(fresh, mid, opts) {
    opts = opts || {};
    mid = str(mid);
    var now = Number(opts.now || Date.now());
    if (!fresh) return { send: false, reason: 'missing' };
    if (!isOpen(fresh)) return { send: false, reason: 'closed' };
    if (mid === str(opts.by)) return { send: false, reason: 'self' };
    if ((opts.voterIds || []).map(str).indexOf(mid) < 0) return { send: false, reason: 'cannot-vote' };
    if (voted(fresh, mid)) return { send: false, reason: 'already-voted' };
    var manual = opts.mode === 'manual' || opts.mode === 'repropose';
    var prior = (fresh.reminderState || {})[mid] || {};
    var n;
    if (manual) {
      if (opts.actionId && prior.lastActionId === opts.actionId) return { send: false, reason: 'duplicate' };
      n = Number(prior.count || 0) + 1;
    } else {
      var due = ASKS.reminderDue(POLICY, fresh, mid, now);
      if (!due) return { send: false, reason: 'not-due' };
      n = due.reminderNumber;
    }
    var nid = ASKS.reminderId(POLICY, fresh.id, mid, n, manual ? opts.actionId : '');
    if (opts.outboxExists) return { send: false, reason: 'duplicate' };
    var note = manual ? str(opts.note).trim().slice(0, 200) : '';
    var txt = reminderText(fresh, opts.mode);
    var outbox = { to: mid, suggestionId: str(fresh.id), reminderNumber: n, mode: manual ? 'manual' : 'auto', title: txt.title, message: txt.message,
      createdBy: str(opts.by), createdAt: now, push: 'disabled' };
    if (note) outbox.note = note;
    return { send: true, reminderNumber: n, notificationId: nid, outbox: outbox,
      reminderState: ASKS.nextState(POLICY, prior, { reminderNumber: n, now: now, by: opts.by, mode: manual ? 'manual' : 'auto', notificationId: nid, note: note, actionId: opts.actionId }) };
  }
  function freshDoc(tx, ref) {
    return tx.get(ref).then(function (snap) {
      if (!snap.exists) throw Object.assign(new Error('That suggestion was removed'), { code: 'gone' });
      return Object.assign({}, snap.data(), { id: snap.id });
    });
  }
  /**
   * Reminders to members (one transaction each, re-checked at send time; a reminder id already
   * written by another phone or the scheduler is skipped). opts: { mode:'auto'|'manual', actionId, by, voterIds, note, now }.
   * Resolves [{ memberId, sent, reason, notificationId }].
   */
  function remind(db, bandId, id, memberIds, opts) {
    opts = opts || {};
    var out = [];
    var chain = Promise.resolve();
    (memberIds || []).forEach(function (mid) {
      chain = chain.then(function () {
        var ref = db.doc(col(bandId) + '/' + id);
        return db.runTransaction(function (tx) {
          return freshDoc(tx, ref).then(function (fresh) {
            var o = Object.assign({}, opts, { now: opts.now || Date.now() });
            var pre = planReminder(fresh, mid, o);
            if (!pre.send) return pre;
            var outRef = db.doc('bands/' + bandId + '/reminders/' + pre.notificationId);
            return tx.get(outRef).then(function (snap) {
              var plan = planReminder(fresh, mid, Object.assign({}, o, { outboxExists: snap.exists }));
              if (!plan.send) return plan;
              var rs = Object.assign({}, fresh.reminderState || {});
              rs[str(mid)] = plan.reminderState;
              tx.update(ref, { reminderState: rs });
              tx.set(outRef, plan.outbox);
              return plan;
            });
          });
        }).then(function (r) { out.push({ memberId: str(mid), sent: !!r.send, reason: r.send ? 'sent' : r.reason, notificationId: r.notificationId || '' }); },
          function (err) { out.push({ memberId: str(mid), sent: false, reason: (err && err.code) || 'failed' }); });
      });
    });
    return chain.then(function () { return out; });
  }
  /** Automatic reminders due now on every open suggestion. Resolves [{ id, results }]. */
  function sweep(db, bandId, list, voterIds, me, now) {
    now = Number(now || Date.now());
    var all = [];
    var chain = Promise.resolve();
    (list || []).forEach(function (s) {
      var due = owedIds(s, voterIds).filter(function (mid) { return mid !== str(me) && ASKS.reminderDue(POLICY, s, mid, now); });
      if (!due.length) return;
      chain = chain.then(function () { return remind(db, bandId, s.id, due, { mode: 'auto', by: me, voterIds: voterIds, now: now }); })
        .then(function (r) { all.push({ id: s.id, results: r }); });
    });
    return chain.then(function () { return all; });
  }
  /**
   * Re-propose (a leader): one transaction starts a new cycle and asks everyone who hasn't voted, at once.
   * Resolves { asked:[memberId], reminderIds:[id] }.
   */
  function repropose(db, bandId, id, o) {
    var ref = db.doc(col(bandId) + '/' + id);
    var now = Number(o.now || Date.now());
    var actionId = 'rp' + now;
    return db.runTransaction(function (tx) {
      return freshDoc(tx, ref).then(function (fresh) {
        if (!isOpen(fresh)) throw Object.assign(new Error('That suggestion was already decided'), { code: 'closed' });
        var after = Object.assign({}, fresh, { reopenedAt: now, reopenedBy: str(o.by) });
        var plans = owedIds(after, o.voterIds).filter(function (m) { return m !== str(o.by); }).map(function (mid) {
          return planReminder(after, mid, { mode: 'repropose', actionId: actionId, now: now, by: o.by, voterIds: o.voterIds, note: o.note || 'Re-proposed: please vote' });
        }).filter(function (p) { return p.send; });
        return Promise.all(plans.map(function (p) { return tx.get(db.doc('bands/' + bandId + '/reminders/' + p.notificationId)); })).then(function (snaps) {
          var rs = Object.assign({}, fresh.reminderState || {});
          var asked = [], reminderIds = [];
          plans.forEach(function (p, i) {
            if (snaps[i].exists) return;
            rs[p.outbox.to] = p.reminderState;
            tx.set(db.doc('bands/' + bandId + '/reminders/' + p.notificationId), p.outbox);
            asked.push(p.outbox.to); reminderIds.push(p.notificationId);
          });
          tx.update(ref, { reopenedAt: now, reopenedBy: str(o.by), reminderState: rs });
          return { asked: asked, reminderIds: reminderIds };
        });
      });
    });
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
    tally: tally, sorted: sorted, pendingFor: pendingFor, suggest: suggest, vote: vote, accept: accept, decline: decline, songIdFor: songIdFor,
    POLICY: POLICY, isOpen: isOpen, owedIds: owedIds, leaderDue: leaderDue, leaderDueAt: leaderDueAt, reminderDue: reminderDue, nextReminders: nextReminders,
    planReminder: planReminder, remind: remind, sweep: sweep, repropose: repropose };
});
