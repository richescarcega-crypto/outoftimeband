/**
 * INVITE-FOLLOWUP (the bandleader, Dec 25: "Zach and Rachel... neither has joined the band. I should get some sort of
 * notification and a choice of what to do about it: resend, cancel, etc."). For owners and admins only:
 *
 *   - Needs my attention (Home and the bell): "2 invitations not accepted yet" with the names, when a link has waited
 *     REMIND_DAYS without being used, or has expired unused (for EXPIRED_KEEP_DAYS after), and for musicians moved from
 *     the original app who haven't joined yet (no link, or theirs ended). Tapping it opens Invite a musician.
 *   - "Stop reminding me" on each one: kept in my own notification settings (bands/{b}/members/{me}/settings/
 *     notifications, inviteQuiet), which the rules already let only me read and write. No rules change.
 *   - Invite a musician (js/oot-app.js _ootOpenInviteSheet) asks this module which rows are being reminded about, and
 *     lists the not-joined musicians from the original app (forSheet / standIns).
 *
 * Only the newest link for a person counts (same r968 musician, or the same "Who is it for?" name), so a link sent
 * again replaces the old one in the reminder. Canceled links are never reminded about: the leader chose that. The app
 * doesn't know whether a link was opened (reading an invitation writes nothing), so nothing here says it was or wasn't.
 * No phone alerts. The pure part (top) is unit-tested in workspace-proof/test/invite-followup.unit.test.mjs.
 */
(function (root) {
  'use strict';

  var DAY = 24 * 3600 * 1000;
  var REMIND_DAYS = 3;
  var EXPIRED_KEEP_DAYS = 30;
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function str(v) { return v == null ? '' : String(v); }
  function day(ms) { var d = new Date(Number(ms) || 0); return MONTHS[d.getMonth()] + ' ' + d.getDate(); }
  /** "Dana (drums)" → "Dana"; "Lee Park, keys" → "Lee Park"; "" when nothing was typed. */
  function shortName(forName) { return str(forName).split(/[(,]/)[0].replace(/\s+/g, ' ').trim(); }
  function norm(s) { return shortName(s).toLowerCase(); }
  /** pending · accepted · canceled · expired (as js/oot-band-setup.js invitationStatus, with acceptedBy from a join). */
  function statusOf(i, now) {
    if (!i) return 'expired';
    if ((Array.isArray(i.acceptedBy) && i.acceptedBy.length) || i.status === 'accepted') return 'accepted';
    if (i.status === 'revoked') return 'canceled';
    if (Number(i.expiresAt || 0) <= Number(now)) return 'expired';
    return 'pending';
  }
  function r968Of(i) { var n = Number(i && i.forR968); return n >= 1 && n <= 99 && Math.floor(n) === n ? n : 0; }
  /** Who a link is for: the same musician from the original app, or the same typed name; '' for a link with no name. */
  function identity(i) { var n = r968Of(i); if (n) return 'r' + n; var k = norm(i && i.forName); return k ? 'n' + k : ''; }
  /** The key "Stop reminding me" stores: one per musician from the original app, one per link otherwise. */
  function keyOf(i) { var n = r968Of(i); return n ? 'r:' + n : 'i:' + str(i && i.token); }

  /** Musicians from the original app who already have an account here, or someone said "that's me". */
  function settledR968(roster, links) {
    var done = {};
    (roster || []).forEach(function (m) {
      if (!m || m.sample) return;
      if (m.r968Id != null) done[Number(m.r968Id)] = true;
      if (m.mergedR968 != null) done[Number(m.mergedR968)] = true;
    });
    (links || []).forEach(function (l) { if (l && l.r968Id != null) done[Number(l.r968Id)] = true; });
    return done;
  }
  /** Stand-ins still waiting for their musician: [{ r968Id, name, inst }]. */
  function waitingStandIns(roster, links) {
    var done = settledR968(roster, links), seen = {};
    return (roster || []).filter(function (m) {
      if (!m || !m.sample || m.r968Id == null || (m.status || 'active') !== 'active') return false;
      var n = Number(m.r968Id);
      if (done[n] || seen[n]) return false;
      seen[n] = true; return true;
    }).map(function (m) { return { r968Id: Number(m.r968Id), name: str(m.name), inst: str(m.inst) }; });
  }
  /** The newest link for each person (links with no name each stand alone). */
  function newestEach(invites) {
    var best = {}, out = [];
    (invites || []).forEach(function (i) {
      var id = identity(i);
      if (!id) { out.push(i); return; }
      if (!best[id] || Number(i.createdAt || 0) > Number(best[id].createdAt || 0)) best[id] = i;
    });
    Object.keys(best).forEach(function (k) { out.push(best[k]); });
    return out;
  }

  /**
   * Everything to remind a leader about, oldest first:
   * [{ key, kind: 'invite'|'standin', name, token, r968Id, status: 'pending'|'expired'|'not-invited', sentAt, expiresAt, role, forName }]
   * opts: { invites (with acceptedBy as listInvitesWithJoins gives it), roster, links (r968Links), now, quiet ({ key: ms }) }
   */
  function followups(opts) {
    opts = opts || {};
    var now = Number(opts.now || Date.now()), quiet = opts.quiet || {}, sent = opts.sent || {};
    var done = settledR968(opts.roster, opts.links);
    var out = [], covered = {};
    newestEach(opts.invites).forEach(function (i) {
      var n = r968Of(i);
      if (n) covered[n] = i;
      if (n && done[n]) return;
      var st = statusOf(i, now);
      var due = (st === 'pending' && now - lastSent(i, sent) >= REMIND_DAYS * DAY) ||
        (st === 'expired' && now - Number(i.expiresAt || 0) <= EXPIRED_KEEP_DAYS * DAY);
      if (!due) return;
      out.push({ key: keyOf(i), kind: 'invite', name: shortName(i.forName), token: str(i.token), r968Id: n || null, status: st,
        sentAt: Number(i.createdAt || 0), expiresAt: Number(i.expiresAt || 0), role: i.role === 'guest' ? 'guest' : 'member', forName: str(i.forName) });
    });
    waitingStandIns(opts.roster, opts.links).forEach(function (s) {
      var i = covered[s.r968Id];
      if (i) {
        var st = statusOf(i, now);
        // Their own link is waiting (and reminded once it's a few days old), or ended recently (reminded above).
        if (st === 'pending') return;
        if (st === 'expired' && now - Number(i.expiresAt || 0) <= EXPIRED_KEEP_DAYS * DAY) return;
      }
      out.push({ key: 'r:' + s.r968Id, kind: 'standin', name: s.name, token: '', r968Id: s.r968Id, status: 'not-invited', sentAt: 0, expiresAt: 0, role: 'member', forName: s.name });
    });
    return out.filter(function (x) { return !quiet[x.key]; }).sort(function (a, b) { return (a.sentAt || 0) - (b.sentAt || 0); });
  }

  /** Needs my attention: { title, names } for a list from followups(). */
  function summary(items) {
    items = items || [];
    var n = items.length;
    if (!n) return { title: '', names: '' };
    var allInvites = items.every(function (x) { return x.kind === 'invite'; });
    var title = allInvites ? n + (n === 1 ? ' invitation' : ' invitations') + ' not accepted yet'
      : n + (n === 1 ? ' bandmate hasn\'t' : ' bandmates haven\'t') + ' joined yet';
    var named = items.filter(function (x) { return x.name; }).map(function (x) { return x.name.split(' ')[0]; });
    var unnamed = n - named.length;
    if (unnamed) named.push(unnamed === 1 ? 'a link with no name' : unnamed + ' links with no name');
    return { title: title, names: named.join(', ') };
  }
  /** When a link last went out: made, or sent again since (INVITE-SENT-AGAIN; sent = { token: ms }). */
  function lastSent(i, sent) { return Math.max(Number(i && i.createdAt || 0), Number(i && sent && sent[str(i.token)] || 0)); }
  /** The short line under an invitation: "Sent Dec 12", then "Sent Dec 12 · sent again Dec 16". */
  function sentLine(i, sent) {
    if (!i || !i.createdAt) return '';
    var again = Number(sent && sent[str(i.token)] || 0);   // the same day counts too: the row answers the tap
    return 'Sent ' + day(i.createdAt) + (again > Number(i.createdAt) ? ' · sent again ' + day(again) : '');
  }
  /** An expired link that a newer one for the same person replaced: nothing to do with it, so it isn't listed. */
  function replaced(i, all, now) {
    var id = identity(i);
    return !!id && statusOf(i, now) === 'expired' && (all || []).some(function (j) { return j !== i && identity(j) === id && Number(j.createdAt || 0) > Number(i.createdAt || 0); });
  }

  var api = { REMIND_DAYS: REMIND_DAYS, EXPIRED_KEEP_DAYS: EXPIRED_KEEP_DAYS, followups: followups, summary: summary, shortName: shortName,
    statusOf: statusOf, identity: identity, keyOf: keyOf, waitingStandIns: waitingStandIns, sentLine: sentLine, lastSent: lastSent, replaced: replaced, day: day };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (!root || !root.document) return;
  root.OOT_INVITE_FOLLOWUP = api;

  // ── In the app ───────────────────────────────────────────────────────────────────────────────────────────────────
  var W = root;
  function call(name) { var f = W[name]; if (typeof f !== 'function') return undefined; return f.apply(null, [].slice.call(arguments, 1)); }
  function on() { try { return !!call('_ootIsBandMode'); } catch (e) { return false; } }
  function leader() { try { return on() && !!call('_ootIsBandAdmin'); } catch (e) { return false; } }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function me() { return String(typeof ME !== 'undefined' ? ME : ''); }
  function bandId() { try { return String(call('_ootBandIdNow') || ''); } catch (e) { return ''; } }
  function roster() { return (typeof members !== 'undefined' && Array.isArray(members)) ? members : []; }
  function redraw() {
    try { call('_ootRenderNoticeBadges'); } catch (e) {}
  }

  var S = { key: '', unsub: null, invites: [], links: [], quiet: {}, sent: {}, prefs: null, ready: false, seq: 0 };
  function settingsRef(b) { return db.doc('bands/' + b + '/members/' + me() + '/settings/notifications'); }
  /** Keep the band's invitations (leaders may list them), who joined with each, and my "Stop reminding me" choices. */
  function watch() {
    var b = bandId(), k = leader() && b && me() ? b + '/' + me() : '';
    if (k === S.key) return;
    if (S.unsub) { try { S.unsub(); } catch (e) {} }
    S = { key: k, unsub: null, invites: [], links: [], quiet: {}, sent: {}, prefs: null, ready: false, seq: S.seq + 1 };
    if (!k || typeof db === 'undefined' || !W.OOT_BAND_SETUP) return;
    var mine = S;
    mine.prefs = settingsRef(b).get().then(function (s) {
      if (S !== mine) return;
      var d = s.exists ? (s.data() || {}) : {}, obj = function (v) { return v && typeof v === 'object' ? v : {}; };
      S.quiet = Object.assign({}, obj(d.inviteQuiet), S.quiet); S.sent = Object.assign({}, obj(d.inviteSent), S.sent); redraw();
    }, function () {});
    try {
      S.unsub = db.collection('bands/' + b + '/invites').onSnapshot(function () {
        // Who joined with each link (the memberships carry the token), and the original-app claims: read again on each change.
        Promise.all([W.OOT_BAND_SETUP.listInvitesWithJoins(db, b), W.OOT_BAND_SETUP.listR968Links(db, b).catch(function () { return []; })]).then(function (r) {
          if (S !== mine) return;
          S.invites = r[0]; S.links = r[1]; S.ready = true; redraw();
        }, function () {});
      }, function () {});
    } catch (e) {}
  }
  /** Read again now (after Send an invitation, Invite again, or a claim confirmed elsewhere). */
  function refresh() {
    var mine = S, b = bandId();
    if (!S.key || !W.OOT_BAND_SETUP) return Promise.resolve();
    return Promise.all([W.OOT_BAND_SETUP.listInvitesWithJoins(db, b), W.OOT_BAND_SETUP.listR968Links(db, b).catch(function () { return []; })]).then(function (r) {
      if (S !== mine) return;
      S.invites = r[0]; S.links = r[1]; S.ready = true; redraw();
    }, function () {});
  }
  function items() {
    watch();
    if (!S.ready || !leader()) return [];
    return followups({ invites: S.invites, roster: roster(), links: S.links, now: Date.now(), quiet: S.quiet, sent: S.sent });
  }
  /** For Invite a musician: { byKey: { key: item }, standIns: [items for not-joined musicians with no reminded link] }. */
  function forSheet(list, links) {
    watch();
    var now = Date.now();
    var all = followups({ invites: list, roster: roster(), links: links || S.links, now: now, quiet: S.quiet, sent: S.sent });
    var byKey = {}; all.forEach(function (x) { byKey[x.key] = x; });
    // Not-joined musicians from the original app with no link waiting: listed in the sheet whether reminded or not.
    var everyone = followups({ invites: list, roster: roster(), links: links || S.links, now: now, quiet: {} });
    var standIns = everyone.filter(function (x) { return x.kind === 'standin'; }).map(function (x) { return Object.assign({ reminded: !!byKey[x.key] }, x); });
    return { byKey: byKey, standIns: standIns };
  }
  /** "Stop reminding me" (one person or link). Saved with my notification settings, so every phone of mine agrees. */
  function quiet(key, on_) {
    var b = bandId(); if (!b || !key) return Promise.resolve();
    var next = Object.assign({}, S.quiet);
    if (on_ === false) delete next[key]; else next[key] = Date.now();
    S.quiet = next;
    try { if (W._ootPrefs && W._ootPrefs.v && W._ootPrefs.bandId === b) W._ootPrefs.v.inviteQuiet = next; } catch (e) {}
    redraw();
    var ref = settingsRef(b);
    if (on_ === false) return ref.update(new firebase.firestore.FieldPath('inviteQuiet', key), firebase.firestore.FieldValue.delete());
    var add = {}; add[key] = next[key];
    return ref.set({ inviteQuiet: add }, { merge: true });
  }
  function isQuiet(key) { return !!S.quiet[key]; }
  /** A save that failed: what the screen shows goes back to how it was (quiet or not). */
  function unsaved(key, wasQuiet) {
    var next = Object.assign({}, S.quiet); if (wasQuiet) next[key] = Date.now(); else delete next[key];
    S.quiet = next;
    try { if (W._ootPrefs && W._ootPrefs.v && W._ootPrefs.bandId === bandId()) W._ootPrefs.v.inviteQuiet = next; } catch (e) {}
    redraw();
  }
  /** My own settings are read (the sheet waits for this, so its dates are right the first time it opens). */
  function loaded() { watch(); return S.prefs || Promise.resolve(); }
  /** INVITE-SENT-AGAIN: the same link went out again (copied, texted or shared). Kept with my own notification settings,
   *  since the rules let a leader only cancel an invitation, not change it. Home's reminder starts afresh. */
  /** From the original-app list, where Copy and Share also send a link the first time: only a later day is "again". */
  function markSentLater(i) { if (i && i.token && day(i.createdAt) !== day(Date.now())) markSent(i.token); }
  function markSent(token) {
    var b = bandId(), t = str(token); if (!b || !t) return;
    var add = {}; add[t] = Date.now();
    S.sent = Object.assign({}, S.sent, add);
    try { if (W._ootPrefs && W._ootPrefs.v && W._ootPrefs.bandId === b) W._ootPrefs.v.inviteSent = S.sent; } catch (e) {}
    redraw();
    settingsRef(b).set({ inviteSent: add }, { merge: true }).catch(function () {});
  }

  // ── Needs my attention (leaders) ──
  /** LEADER-CLAIM-CUE: a musician from the original app joined and said it's them; their history waits for a leader's Yes on
   *  Mates (js/oot-app.js _ootMatesLinkStrip). [{ n, name }] */
  function waiting() {
    call('_ootR968Refresh');   // follows the claims live (once per band)
    return roster().filter(function (m) { return m && m.sample && m.r968Id != null && call('_ootClaimWaitingFor', m); }).map(function (m) { return { n: m.r968Id, name: String(m.name || '') }; });
  }
  function openClaim(n) {
    var ns = document.getElementById('oot-notice-sheet'); if (ns) ns.remove();
    var sc = document.getElementById('sc-band'), tb = document.getElementById('tb-band'); if (tb && !(sc && sc.classList.contains('on'))) tb.click();
    var tries = 0, find = function () {
      var c = document.querySelector('#ml .mbr-claim[data-n="' + n + '"]');
      if (c) { try { c.scrollIntoView({ block: 'center' }); c.classList.add('oot-find-spot'); setTimeout(function () { c.classList.remove('oot-find-spot'); }, 2600); } catch (e) {} } else if (tries++ < 20) setTimeout(find, 150);
    };
    setTimeout(find, 50);
  }
  function attentionItems() {
    if (!leader()) return [];
    var band = ''; try { band = call('_ootBandName') || ''; } catch (e) {}
    var claims = waiting().map(function (w) { return { id: 'claim' + w.n, claim: w.n, bandName: band, title: w.name + ' joined', gigTitle: 'Confirm it\u2019s them, so they get their history', gigDate: '', at: 0, open: function () { openClaim(w.n); } }; });
    var list = items(); if (!list.length) return claims;
    var s = summary(list);
    return claims.concat([{ id: 'invfu', bandName: band, title: s.title, gigTitle: s.names, gigDate: '', at: 0, count: list.length, inviteFollowup: true, open: openList }]);
  }
  function openList() {
    var ns = document.getElementById('oot-notice-sheet'); if (ns) ns.remove();
    call('_ootOpenInviteSheet');
  }
  function attentionHtml() {
    return attentionItems().map(function (n) {
      if (n.claim != null) return '<div class="ns-item ns-claim" data-claim="' + esc(n.claim) + '"><div class="ns-band">' + esc(n.bandName) + ' · Mates</div><b>' + esc(n.title) + '</b><div class="onb-muted" style="margin:2px 0">' + esc(n.gigTitle) + '</div>' +
        '<button type="button" class="onb-secondary" style="margin-top:6px">Open Mates</button></div>';
      return '<div class="ns-item ns-invfu" data-invfu="1"><div class="ns-band">' + esc(n.bandName) + ' · Invitations</div><b>' + esc(n.title) + '</b><div class="onb-muted" style="margin:2px 0">' + esc(n.gigTitle) + '</div>' +
        '<button type="button" class="onb-secondary ns-invfu-open" style="margin-top:6px">See invitations</button></div>';
    }).join('');
  }
  function wireAttention(ov) {
    ov.querySelectorAll('.ns-claim').forEach(function (row) {
      row.style.cursor = 'pointer';
      row.onclick = function (e) { e.stopPropagation(); openClaim(row.getAttribute('data-claim')); };
    });
    ov.querySelectorAll('.ns-invfu').forEach(function (row) {
      row.style.cursor = 'pointer';
      row.onclick = function (e) { e.stopPropagation(); openList(); };
    });
  }

  Object.assign(api, { attention: attentionItems, attentionHtml: attentionHtml, wireAttention: wireAttention, forSheet: forSheet, quiet: quiet, isQuiet: isQuiet, unsaved: unsaved, loaded: loaded, markSent: markSent, markSentLater: markSentLater, sentLineFor: function (i) { return sentLine(i, S.sent); }, refresh: refresh, open: openList });
})(typeof self !== 'undefined' ? self : this);
