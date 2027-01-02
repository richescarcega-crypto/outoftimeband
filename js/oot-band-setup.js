/**
 * OOT_BAND_SETUP — create a band, invite musicians, join with an invitation, and find
 * the bands a signed-in account belongs to. Firestore compat API; no Firebase import.
 *
 * Every write is checked by the security rules (workspace-proof/firestore.rules):
 *   - bands/{b} can be created only together with the creator's own owner membership;
 *   - a member's membership can be created only by that account, with a valid, active,
 *     unexpired invitation (bands/{b}/invites/{token});
 *   - the membership id is the account uid and the roster member id is the same uid, so
 *     a retried join can't create a second membership.
 * The invitation token is the secret in the link; an invitation shows only the band
 * name, who sent it and when it expires.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_BAND_SETUP = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var INVITE_DAYS = 7;
  var NAME_MAX = 60;
  var BAND_START_CAP = 3;   // bands one account may start (firestore.rules mayStartBand); bandStarters/<uid> lifts it
  var COLORS = ['#4a9eff', '#06d6a0', '#f5c518', '#c47dff', '#ff8a5c', '#ff6b9a', '#5ce1e6', '#a3e635'];
  // A joining musician's colour. (Was COLORS[(now >> 3) % 8]: `>>` makes the time a signed 32-bit number, negative
  // for ~25 of every ~50 days, so the colour was undefined and every join failed in those weeks.)
  function joinColor(now) { var n = Math.floor(Math.abs(Number(now) || 0) / 8); return COLORS[n % COLORS.length]; }
  /**
   * MEMBER-COLOR-DISTINCT (Dec 24): the first colour in COLORS that no other active member of the band uses; the clock's
   * pick (joinColor) only when all 8 are taken. (Two bandmates both blue made Chat and Mates read flat.)
   */
  function distinctColor(usedColors, now) {
    var used = {};
    (usedColors || []).forEach(function (c) { used[str(c).toLowerCase()] = true; });
    for (var i = 0; i < COLORS.length; i++) if (!used[COLORS[i]]) return COLORS[i];
    return joinColor(now);
  }
  /**
   * After joining (now a member, so the roster can be read): if my colour is already someone else's, take the first
   * free one. A joiner can't read the roster before the join commits, and the rules let a member change their own
   * colour, so no rule changes. Best effort: a failure keeps the clock's colour.
   */
  function settleJoinColor(db, bandId, uid, now) {
    return db.collection(bandPath(bandId) + '/members').get().then(function (qs) {
      var mine = '', others = [];
      qs.forEach(function (d) {
        var m = d.data() || {};
        if (d.id === uid) { mine = str(m.color).toLowerCase(); return; }
        if (m.status === 'removed') return;
        others.push(m.color);
      });
      var taken = others.map(function (c) { return str(c).toLowerCase(); });
      if (mine && taken.indexOf(mine) < 0) return mine;
      var pick = distinctColor(others, now);
      if (pick === mine) return mine;
      return db.doc(bandPath(bandId) + '/members/' + uid).update({ color: pick }).then(function () { return pick; });
    }).catch(function () { return null; });
  }

  function setupError(code, message, cause) {
    var e = new Error(message || code);
    e.code = code;
    if (cause) e.cause = cause;
    return e;
  }
  function str(v) { return v == null ? '' : String(v); }
  function cleanName(v, what) {
    var s = str(v).replace(/\s+/g, ' ').trim();
    if (!s) throw setupError('invalid-name', 'Enter ' + (what || 'a name'));
    if (s.length > NAME_MAX) throw setupError('invalid-name', (what || 'The name') + ' is too long');
    return s;
  }
  function randomToken(n, rand) {
    var chars = 'abcdefghijkmnopqrstuvwxyz23456789';
    var out = '';
    var buf = null;
    if (!rand && typeof crypto !== 'undefined' && crypto.getRandomValues) { buf = new Uint32Array(n); crypto.getRandomValues(buf); }
    for (var i = 0; i < n; i++) out += chars.charAt((buf ? buf[i] : Math.floor((rand || Math.random)() * 1e9)) % chars.length);
    return out;
  }
  /** "Night Owls!" -> "night-owls-k3x9" (lowercase, 2–40 chars, unique suffix). */
  function newBandId(name, rand) {
    var slug = str(name).toLowerCase().normalize ? str(name).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '') : str(name).toLowerCase();
    slug = slug.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'band';
    if (!/^[a-z0-9]/.test(slug)) slug = 'b' + slug;
    return slug + '-' + randomToken(4, rand);
  }
  /** "<bandId>.<token>" from a link's ?join= value. */
  function parseJoin(value) {
    var m = /^([a-z0-9][a-z0-9-]{1,39})\.([a-z0-9]{20,64})$/.exec(str(value).trim());
    return m ? { bandId: m[1], token: m[2] } : null;
  }
  /** Invitation link: the current address with ?join=, keeping other parameters (e.g. the test build's). */
  function inviteLink(href, bandId, token) {
    var u = new URL(href);
    u.searchParams.delete('band');
    u.searchParams.set('join', bandId + '.' + token);
    u.hash = '';
    return u.toString();
  }
  function inviteState(invite, nowMs) {
    if (!invite) return 'not-found';
    if (invite.status === 'revoked') return 'revoked';
    if (invite.status === 'accepted') return 'used';   // INVITE-ONCE: a link joins one person
    if (Number(invite.expiresAt || 0) <= Number(nowMs)) return 'expired';
    return 'active';
  }

  function bandPath(b) { return 'bands/' + b; }
  /** What a link that can't be used says (the join screen and joinBand's error). */
  var INVITE_ENDED = {
    used: 'This invitation has already been used. Ask your bandleader for a new link.',
    expired: 'This invitation has expired. Ask your bandleader for a new link.',
    revoked: 'This invitation was canceled. Ask your bandleader for a new link.',
    'not-found': 'This invitation link is not valid. Ask your bandleader for a new link.'
  };

  /**
   * Create a band and become its owner (one batch: band, owner membership, roster profile).
   * opts: { uid, bandName, displayName, now, rand, timeZone? (default: this device's), payOpen? (default off) }  -> { bandId, name }
   */
  /** BAND-TIMEZONE (Dec 24): the creator's device zone, an IANA name ("America/Los_Angeles"), or ''. */
  function deviceZone() { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } }
  /** A plausible IANA zone name (the shape the rules accept). */
  function zoneName(tz) { return typeof tz === 'string' && tz.length > 0 && tz.length <= 64 && /^[A-Za-z0-9_+\-\/]+$/.test(tz); }
  function createBand(db, opts) {
    opts = opts || {};
    if (!opts.uid) return Promise.reject(setupError('not-signed-in', 'Sign in to create a band'));
    var name, display;
    try { name = cleanName(opts.bandName, 'a band name'); display = cleanName(opts.displayName, 'your name'); } catch (e) { return Promise.reject(e); }
    var bandId = opts.bandId || newBandId(name, opts.rand);   // DB-CRASH: a creation started again after a reconnect is the same band, never a second
    var now = Number(opts.now || Date.now());
    var uid = str(opts.uid);
    // How many bands this account has started (bandStarts/<uid>), and whether Rich lifted its cap (bandStarters/<uid>,
    // Firebase console). The count moves up by one in the same batch as the band; the rules check both.
    var ok = function (s) { return s; }, none = function () { return null; };
    return Promise.all([db.doc('bandStarts/' + uid).get().then(ok, none), db.doc('bandStarters/' + uid).get().then(ok, none)]).then(function (r) {
      var n = r[0] && r[0].exists ? Number((r[0].data() || {}).n) || 0 : 0;
      var lifted = !!(r[1] && r[1].exists);
      if (n >= BAND_START_CAP && !lifted) throw setupError('band-cap', 'Each account can start up to ' + BAND_START_CAP + ' bands for now');
      var tz = opts.timeZone !== undefined ? opts.timeZone : deviceZone();
      // CREATE-BAND-SILENT: handed back with the band, so the app opens it without asking the server again.
      var mine = { uid: uid, memberId: uid, role: 'owner', status: 'active', displayName: display, joinedAt: now };
      function commit(withZone, withPay) {
        var batch = db.batch();
        var band = { bandId: bandId, name: name, ownerUid: uid, createdAt: now, createdBy: uid };
        if (withZone) band.timeZone = str(tz);   // BAND-TIMEZONE: the band's clock for reminders' waking hours
        // PAY-OPEN-SETTING (request 433): "Bandmates see the band's money", chosen at setup. Off (left out) by default.
        if (opts.payOpen === true && withPay) band.payOpen = true;
        batch.set(db.doc(bandPath(bandId)), band);
        batch.set(db.doc(bandPath(bandId) + '/memberships/' + uid), Object.assign({}, mine));
        batch.set(db.doc(bandPath(bandId) + '/members/' + uid), { name: display, inst: '', color: COLORS[0], status: 'active', order: 0, role: 'owner', uid: uid });
        batch.set(db.doc('bandStarts/' + uid), { n: n + 1, last: bandId, at: now });
        return batch.commit();
      }
      var withZone = zoneName(tz), denied = function (e) { return e && /permission/i.test(String(e.code || e.message || '')); };
      return commit(withZone, true).catch(function (e) {
        // Rules from before BAND-TIMEZONE (or PAY-OPEN-SETTING) refuse the extra field: start the band without it (the
        // owner's next open fills the zone in, js/oot-app.js _ootBandZoneSeen), so the app never depends on the rules
        // being published first. The money setting then stays off; the owner can turn it on in Pay ⋮.
        if ((withZone || opts.payOpen === true) && denied(e)) return commit(withZone, false).catch(function (e2) { if (withZone && denied(e2)) return commit(false, false); throw e2; });
        throw e;
      }).then(function () { return { bandId: bandId, name: name, membership: mine }; });
    });
  }

  /** The role a joiner gets from an invitation: a sub joins as a Guest; everyone else as a musician ('member').
   *  Nothing else can come from an invitation (owner and admin are given only by a leader, after joining). */
  function inviteRole(invite) { return invite && invite.role === 'guest' ? 'guest' : 'member'; }

  /** Owner/admin: create an invitation. opts.role 'guest' invites a sub. -> { token, link, expiresAt, role } */
  function createInvite(db, opts) {
    opts = opts || {};
    var now = Number(opts.now || Date.now());
    var token = randomToken(24, opts.rand);
    var expiresAt = now + (opts.days || INVITE_DAYS) * 24 * 3600 * 1000;
    var doc = { bandId: str(opts.bandId), bandName: str(opts.bandName), invitedByName: str(opts.inviterName), createdBy: str(opts.memberId),
      createdAt: now, expiresAt: expiresAt, status: 'active', role: inviteRole(opts) };
    var forName = str(opts.forName).trim().slice(0, 60);
    if (forName) doc.forName = forName;   // who the leader sent it to (shown in Invitations: pending / accepted)
    // Sent to a musician from the original Out of Time app (r968 number): after joining they're asked "Is this you?".
    var forR968 = Number(opts.forR968);
    if (forR968 >= 1 && forR968 <= 99 && Math.floor(forR968) === forR968) doc.forR968 = forR968;
    return db.doc(bandPath(opts.bandId) + '/invites/' + token).set(doc).then(function () {
      try { window.dispatchEvent(new CustomEvent('oot-invited', { detail: str(opts.bandId) })); } catch (e) {}   // NL-NEXT-STEP: Home's setup line
      return { token: token, expiresAt: expiresAt, role: doc.role, link: opts.href ? inviteLink(opts.href, opts.bandId, token) : '' };
    });
  }
  function revokeInvite(db, bandId, token, memberId, now) {
    return db.doc(bandPath(bandId) + '/invites/' + token).update({ status: 'revoked', revokedBy: str(memberId), revokedAt: Number(now || Date.now()) });
  }
  function listInvites(db, bandId) {
    return db.collection(bandPath(bandId) + '/invites').get().then(function (qs) {
      var rows = [];
      qs.forEach(function (d) { rows.push(Object.assign({ token: d.id }, d.data())); });
      return rows.sort(function (a, b) { return b.createdAt - a.createdAt; });
    });
  }
  /**
   * Invitations with who joined through each (owners/admins can list the band's memberships):
   * [{ ...invite, token, acceptedBy: [{ memberId, name, joinedAt, status }] }].
   */
  function listInvitesWithJoins(db, bandId) {
    return Promise.all([listInvites(db, bandId), db.collection(bandPath(bandId) + '/memberships').get().then(function (qs) {
      var rows = []; qs.forEach(function (d) { rows.push(d.data() || {}); }); return rows;
    }, function () { return []; })]).then(function (r) {
      return r[0].map(function (i) {
        // Who joined with it: their membership carries the token, or (INVITE-ONCE) the invitation names them, which still
        // holds after a rejoin moved their membership to a newer link.
        var by = typeof i.acceptedBy === 'string' ? i.acceptedBy : '';
        i.acceptedBy = r[1].filter(function (m) { return (m.inviteToken && m.inviteToken === i.token) || (by && m.uid === by); })
          .map(function (m) { return { memberId: str(m.memberId), name: str(m.displayName), joinedAt: Number(m.joinedAt || 0), status: str(m.status || 'active') }; });
        return i;
      });
    });
  }
  /** pending (active, nobody joined yet) · accepted · canceled · expired */
  function invitationStatus(invite, nowMs) {
    if (invite && ((Array.isArray(invite.acceptedBy) && invite.acceptedBy.length) || invite.status === 'accepted')) return 'accepted';
    var s = inviteState(invite, nowMs);
    return s === 'active' ? 'pending' : (s === 'revoked' ? 'canceled' : s);
  }
  /** Anyone holding the link can read the invitation (band name, sender, expiry). */
  function readInvite(db, bandId, token) {
    return db.doc(bandPath(bandId) + '/invites/' + token).get().then(function (s) { return s.exists ? s.data() : null; });
  }

  function getMembership(db, bandId, uid) {
    return db.doc(bandPath(bandId) + '/memberships/' + uid).get().then(function (s) { return s.exists ? s.data() : null; },
      function (err) { if (err && err.code === 'permission-denied') return null; throw err; });
  }

  /**
   * Join with an invitation. Safe to retry: if this account already has an active
   * membership it returns { already: true } and writes nothing.
   * opts: { bandId, token, uid, displayName, now }
   */
  function joinBand(db, opts) {
    opts = opts || {};
    var uid = str(opts.uid);
    if (!uid) return Promise.reject(setupError('not-signed-in', 'Sign in to join'));
    var display;
    try { display = cleanName(opts.displayName, 'your name'); } catch (e) { return Promise.reject(e); }
    var now = Number(opts.now || Date.now());
    return getMembership(db, opts.bandId, uid).then(function (m) {
      var active = m && m.status === 'active';
      // REJOIN-REMOVED (Dec 13): an invitation brings a removed member back, or raises a sub (Guest) to a musician.
      // Anyone else already in the band is simply in (the link is left unused).
      if (active && m.role !== 'guest') return { already: true, bandId: opts.bandId, role: m.role, membership: m };
      if (m && !active && m.status !== 'removed') throw setupError('membership-inactive', 'Your membership in this band is not active. Ask your bandleader.');
      return readInvite(db, opts.bandId, opts.token).then(function (inv) {
        var role = inviteRole(inv);
        if (active && role !== 'member') return { already: true, bandId: opts.bandId, role: m.role, membership: m };   // a sub opening a sub's link
        var state = inviteState(inv, now);
        if (state !== 'active') throw setupError('invite-' + state, INVITE_ENDED[state] || INVITE_ENDED['not-found']);
        var batch = db.batch();
        var mRef = db.doc(bandPath(opts.bandId) + '/memberships/' + uid), rRef = db.doc(bandPath(opts.bandId) + '/members/' + uid);
        var back = !!m;
        var mine = back ? Object.assign({}, m, { role: role, status: 'active', inviteToken: str(opts.token), displayName: display, joinedAt: now })
          : { uid: uid, memberId: uid, role: role, status: 'active', displayName: display, joinedAt: now, inviteToken: str(opts.token) };
        if (back) {
          // The invitation's role, the new token, active again; the roster entry keeps its color, order and instrument.
          batch.update(mRef, { role: role, status: 'active', inviteToken: str(opts.token), displayName: display, joinedAt: now });
          batch.set(rRef, { name: display, status: 'active', role: role, uid: uid }, { merge: true });
        } else {
          // The invitation's role, never anything else (a sub's link joins as a Guest).
          batch.set(mRef, Object.assign({}, mine));
          batch.set(rRef, { name: display, inst: '', color: joinColor(now), status: 'active', order: now, role: role, uid: uid });
        }
        // INVITE-ONCE (Rich, Dec 13): the same batch marks the link used, so nobody else can join with it.
        batch.update(db.doc(bandPath(opts.bandId) + '/invites/' + str(opts.token)), { status: 'accepted', acceptedBy: uid, acceptedAt: now });
        return batch.commit().then(function () { return back ? null : settleJoinColor(db, opts.bandId, uid, now); }).then(function () {
          var out = { already: false, bandId: opts.bandId, role: role, bandName: inv.bandName, membership: mine };
          if (back) out[active ? 'raised' : 'rejoined'] = true;
          return out;
        });
      });
    });
  }

  /** Active bands for this account, with names: [{ bandId, name, role }] sorted by name. */
  function myBands(db, uid) {
    return db.collectionGroup('memberships').where('uid', '==', str(uid)).get().then(function (qs) {
      var rows = [];
      qs.forEach(function (d) {
        var m = d.data() || {};
        var bandId = d.ref.parent.parent ? d.ref.parent.parent.id : '';
        if (bandId && m.status === 'active') rows.push({ bandId: bandId, role: m.role, memberId: m.memberId, joinedAt: Number(m.joinedAt || 0) });
      });
      return Promise.all(rows.map(function (r) {
        return db.doc(bandPath(r.bandId)).get().then(function (s) { r.name = s.exists ? str(s.data().name) : r.bandId; return r; }, function () { r.name = r.bandId; return r; });
      }));
    }).then(function (rows) { return rows.sort(function (a, b) { return String(a.name || "").localeCompare(String(b.name || "")); }); });
  }

  // ── Musicians from the original app (r968): "that's me" (the musician) → confirmed (the owner) ──
  // bands/{b}/r968Links/{n}: one claim per r968 musician. A claim grants nothing by itself: the musician's
  // earlier direct messages and private notes stay under the r968 stand-in (r968-n), which no account can
  // read, until the owner confirms AND the band's copy runs again with the confirmed links.
  function r968LinkPath(bandId, n) { return bandPath(bandId) + '/r968Links/' + Number(n); }
  function claimR968(db, opts) {
    opts = opts || {};
    var n = Number(opts.r968Id);
    var doc = { r968Id: n, r968Name: str(opts.r968Name).slice(0, 60), uid: str(opts.uid), name: str(opts.name).slice(0, 60) || 'Musician',
      status: 'claimed', claimedAt: Number(opts.now || Date.now()) };
    if (opts.inviteToken) doc.inviteToken = str(opts.inviteToken);
    // Create only: a second claim on the same musician is refused by the rules (it would be an update).
    return db.doc(r968LinkPath(opts.bandId, n)).set(doc).then(function () { return doc; }, function (err) {
      if (err && err.code === 'permission-denied') throw setupError('r968-taken', 'Someone already said they are ' + (doc.r968Name || 'this musician') + '. The bandleader will sort it out.');
      throw err;
    });
  }
  function myR968Link(db, bandId, n, uid) {
    return db.doc(r968LinkPath(bandId, n)).get().then(function (s) { return s.exists ? s.data() : null; }, function () { return null; })
      .then(function (d) { return d && d.uid === uid ? d : null; });
  }
  function listR968Links(db, bandId) {
    return db.collection(bandPath(bandId) + '/r968Links').get().then(function (qs) { var rows = []; qs.forEach(function (d) { rows.push(d.data()); }); return rows; });
  }
  function confirmR968Link(db, bandId, n, memberId, now) {
    return db.doc(r968LinkPath(bandId, n)).update({ status: 'confirmed', decidedBy: str(memberId), decidedAt: Number(now || Date.now()) });
  }
  /** "Not them" (owner) or "not me" (the musician, before it's confirmed): the claim goes; nothing else changes. */
  function dropR968Link(db, bandId, n) { return db.doc(r968LinkPath(bandId, n)).delete(); }

  /**
   * The owner's view: for each musician from r968, where linking stands.
   * roster: the band's members (stand-ins have sample + r968Id; linked accounts have r968Id and a uid);
   * links: r968Links docs; invites: listInvitesWithJoins rows. ->
   * [{ r968Id, name, inst, state, detail, attention, claim, invite }] — state is one of
   * linked · confirmed · claimed · invited · not-invited · former.
   */
  function r968LinkReport(roster, links, invites, nowMs) {
    roster = roster || []; links = links || []; invites = invites || [];
    var byN = {};
    roster.forEach(function (m) {
      if (m.r968Id == null) return;
      var k = String(m.r968Id), cur = byN[k];
      // A musician's account (linked) wins over their stand-in.
      if (!cur || (cur.sample && !m.sample)) byN[k] = m;
    });
    var claimsByUid = {};
    links.forEach(function (l) { claimsByUid[l.uid] = (claimsByUid[l.uid] || 0) + 1; });
    var nameOf = function (uid) { var m = roster.find(function (x) { return String(x.id) === String(uid); }); return m ? m.name : ''; };
    return Object.keys(byN).sort(function (a, b) { return Number(a) - Number(b); }).map(function (k) {
      var m = byN[k], n = Number(k);
      var link = links.find(function (l) { return Number(l.r968Id) === n; }) || null;
      var mine = invites.filter(function (i) { return Number(i.forR968) === n; });
      var live = mine.filter(function (i) { return inviteState(i, nowMs) === 'active'; });
      var joined = []; mine.forEach(function (i) { (i.acceptedBy || []).forEach(function (a) { if (joined.indexOf(a.name) < 0) joined.push(a.name); }); });
      var row = { r968Id: n, name: str(m.name), inst: str(m.inst), state: '', detail: '', attention: [], claim: link, invite: live[0] || null };
      if (!m.sample) { row.state = 'linked'; row.detail = 'Linked — their account has their history'; }
      else if ((m.status || 'active') !== 'active') { row.state = 'former'; row.detail = 'Former member — history kept under their name'; }
      else if (link && link.status === 'confirmed') { row.state = 'confirmed'; row.detail = 'Confirmed as ' + (link.name || nameOf(link.uid)) + ' — their messages and notes move at the next copy'; }
      else if (link) { row.state = 'claimed'; row.detail = (link.name || nameOf(link.uid) || 'A musician') + ' says this is them'; }
      else if (live.length) { row.state = 'invited'; row.detail = 'Invited · not joined yet'; }
      // INVITE-ONCE: after "Not them", their link is used up (by the wrong person); say so, so the leader sends a new one.
      else if (joined.length) { row.state = 'not-invited'; row.detail = 'Their link was used by ' + joined.join(', ') + ' · send a new one'; }
      // INVITE-SENT-AGAIN: a link that ran out was still an invitation; it used to read "Not invited yet".
      else {
        var ended = mine.filter(function (i) { return inviteState(i, nowMs) === 'expired'; }).sort(function (a, b) { return Number(b.expiresAt || 0) - Number(a.expiresAt || 0); })[0];
        row.state = 'not-invited';
        row.detail = ended ? 'Their link expired ' + new Date(Number(ended.expiresAt)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' · send a new one' : 'Not invited yet';
      }
      if (link && claimsByUid[link.uid] > 1) row.attention.push('The same account says it is ' + claimsByUid[link.uid] + ' different musicians');
      if (joined.length > 1) row.attention.push('Their invitation was used by ' + joined.length + ' accounts: ' + joined.join(', '));
      if (row.state === 'claimed' && link && link.name && m.name && link.name.split(' ')[0].toLowerCase() !== m.name.split(' ')[0].toLowerCase()) row.attention.push('Names differ: ' + link.name + ' / ' + m.name);
      return row;
    });
  }

  return {
    claimR968: claimR968, myR968Link: myR968Link, listR968Links: listR968Links, confirmR968Link: confirmR968Link, dropR968Link: dropR968Link, r968LinkReport: r968LinkReport,
    INVITE_DAYS: INVITE_DAYS, BAND_START_CAP: BAND_START_CAP, newBandId: newBandId, parseJoin: parseJoin, inviteLink: inviteLink, inviteState: inviteState, INVITE_ENDED: INVITE_ENDED,
    createBand: createBand, createInvite: createInvite, inviteRole: inviteRole, revokeInvite: revokeInvite, listInvites: listInvites, listInvitesWithJoins: listInvitesWithJoins, invitationStatus: invitationStatus,
    readInvite: readInvite, getMembership: getMembership, joinBand: joinBand, joinColor: joinColor, distinctColor: distinctColor, settleJoinColor: settleJoinColor, myBands: myBands, randomToken: randomToken
  };
});
