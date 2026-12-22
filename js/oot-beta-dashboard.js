/**
 * OOT_BETA_DASH — the private Beta dashboard (beta administrator account only; Firestore rules enforce it).
 * Bands · People · Features, for the last 7 days, the last 30 days or the whole beta. Open a band, then a tester.
 * Reads: betaBands, each beta band's memberships / roster / invitations, each member's study answer and activity.
 * Writes: betaBands (Add a band; Remove from the beta / Restore), betaParticipants revoked (Revoke access / Restore).
 * Maths in js/oot-beta-study.js.
 */
(function (root) {
  'use strict';
  var B = root.OOT_BETA_STUDY, FB = root.OOT_BETA_FEEDBACK;
  var DAY = 24 * 3600 * 1000;
  var st = { db: null, data: null, view: 'bands', range: '7d', filter: 'all', band: '', person: null, loading: false, nowMs: 0,
    fb: [], fbF: { cat: 'all', area: 'all', band: 'all', status: 'open' }, fbSel: {}, fbDraft: {}, fbMsg: '', fbFocus: '' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function day(ms) { return ms ? new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'; }
  function when(ms) { return ms ? new Date(ms).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'; }
  function ago(ms) { if (!ms) return ''; var d = Math.floor((st.nowMs - ms) / DAY); return d <= 0 ? 'today' : (d === 1 ? 'yesterday' : d + ' days ago'); }
  var dur = B.fmtDuration;

  function css() {
    if (document.getElementById('oot-beta-dash-css')) return;
    var s = document.createElement('style'); s.id = 'oot-beta-dash-css';
    s.textContent = [
      '#oot-beta-dash{position:fixed;inset:0;z-index:9800;background:#07122b;color:#e8f0ff;display:flex;flex-direction:column;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:14px;line-height:1.4}',
      '#oot-beta-dash .bd-head{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid #1d3a73;background:#0b1d40}',
      '#oot-beta-dash .bd-title{flex:1;font-family:Russo One,sans-serif;color:#f5c518;font-size:17px;letter-spacing:.5px}',
      '#oot-beta-dash button{font:inherit;cursor:pointer}',
      '#oot-beta-dash .bd-x{background:none;border:none;color:#c9d8f5;font-size:22px;min-width:44px;min-height:44px}',
      '#oot-beta-dash .bd-back{background:none;border:none;color:#ffd84a;font-weight:600;min-height:44px;padding:0 6px}',
      '#oot-beta-dash .bd-body{flex:1;overflow:auto;padding:12px 14px 40px}',
      '#oot-beta-dash .bd-seg{display:flex;gap:6px;margin:0 0 10px;flex-wrap:wrap}',
      '#oot-beta-dash .bd-seg button{background:#10254f;border:1px solid #2b4f94;color:#dbe7ff;border-radius:999px;padding:7px 12px;min-height:36px}',
      '#oot-beta-dash .bd-seg button[aria-pressed="true"]{background:#f5c518;border-color:#f5c518;color:#0b1d40;font-weight:700}',
      '#oot-beta-dash .bd-card{background:#0e2149;border:1px solid #23447f;border-radius:12px;padding:12px;margin:0 0 10px}',
      '#oot-beta-dash .bd-card.bd-tap{cursor:pointer;display:block;width:100%;text-align:left;color:inherit}',
      '#oot-beta-dash .bd-name{font-weight:700;font-size:15.5px;color:#fff}',
      '#oot-beta-dash .bd-sub{color:#b9cbef;font-size:13px}',
      '#oot-beta-dash .bd-row{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:6px}',
      '#oot-beta-dash .bd-k{color:#b9cbef;font-size:12.5px}',
      '#oot-beta-dash .bd-v{color:#fff;font-weight:700}',
      '#oot-beta-dash .bd-pill{display:inline-block;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:700;margin-left:6px;vertical-align:1px}',
      '#oot-beta-dash .st-active{background:#0f5132;color:#b7f5d3}', '#oot-beta-dash .st-no-feature{background:#5a4200;color:#ffe08a}',
      '#oot-beta-dash .st-quiet7,#oot-beta-dash .st-quiet14,#oot-beta-dash .st-quiet30{background:#6b1f2a;color:#ffc9d0}',
      '#oot-beta-dash .st-outside{background:#2a3550;color:#d5def0}', '#oot-beta-dash .st-invited{background:#3d2a6b;color:#e2d6ff}',
      '#oot-beta-dash .bd-path{margin-top:4px;color:#e8f0ff}', '#oot-beta-dash .bd-path b{color:#ffd84a;font-weight:600}',
      '#oot-beta-dash table{width:100%;border-collapse:collapse;font-size:13px}', '#oot-beta-dash th{color:#b9cbef;text-align:left;font-weight:600;padding:4px 6px 4px 0}',
      '#oot-beta-dash td{padding:5px 6px 5px 0;border-top:1px solid #1d3a73}', '#oot-beta-dash td.n,#oot-beta-dash th.n{text-align:right}',
      '#oot-beta-dash .bd-bar{height:8px;border-radius:4px;background:#1d3a73;overflow:hidden;margin-top:3px}', '#oot-beta-dash .bd-bar i{display:block;height:100%;background:#f5c518}',
      '#oot-beta-dash .bd-note{color:#b9cbef;font-size:12.5px;margin:6px 0 12px}',
      '#oot-beta-dash h3{font-size:13px;letter-spacing:.8px;text-transform:uppercase;color:#ffd84a;margin:14px 0 8px}',
      '#oot-beta-dash input{background:#07122b;border:1px solid #2b4f94;color:#fff;border-radius:8px;padding:8px;min-height:40px;font:inherit;flex:1;min-width:0}',
      '#oot-beta-dash .bd-add{background:#f5c518;border:none;color:#0b1d40;border-radius:8px;font-weight:700;padding:0 14px;min-height:40px}',
      '#oot-beta-dash select{background:#07122b;border:1px solid #2b4f94;color:#fff;border-radius:8px;padding:6px 8px;min-height:40px;font:inherit}',
      '#oot-beta-dash .bd-fb-filters{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 10px}', '#oot-beta-dash .bd-fb-filters label{display:flex;flex-direction:column;font-size:12px;color:#b9cbef;gap:2px}',
      '#oot-beta-dash .bd-fb{border-top:1px solid #1d3a73;padding:8px 0 6px;display:flex;gap:10px}', '#oot-beta-dash .bd-fb:first-of-type{border-top:none}',
      '#oot-beta-dash .bd-fb input[type=checkbox]{width:22px;height:22px;min-height:0;flex:0 0 22px;margin-top:2px}',
      '#oot-beta-dash .bd-fb-text{color:#fff;margin:4px 0;white-space:pre-wrap}', '#oot-beta-dash .bd-fb-meta{color:#b9cbef;font-size:12.5px}',
      '#oot-beta-dash .bd-link{background:none;border:none;color:#ffd84a;text-decoration:underline;padding:4px 0;min-height:32px;margin-right:12px}',
      '#oot-beta-dash .cat-bug{background:#6b1f2a;color:#ffc9d0}', '#oot-beta-dash .cat-idea{background:#0f3d5c;color:#c5e6ff}', '#oot-beta-dash .cat-other{background:#2a3550;color:#d5def0}',
      '#oot-beta-dash .fs-new{background:#5a4200;color:#ffe08a}', '#oot-beta-dash .fs-review,#oot-beta-dash .fs-planned{background:#3d2a6b;color:#e2d6ff}', '#oot-beta-dash .fs-fixed{background:#0f5132;color:#b7f5d3}', '#oot-beta-dash .fs-closed{background:#2a3550;color:#d5def0}',
      '#oot-beta-dash .bd-fb-edit{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-top:8px;border-top:1px dashed #2b4f94;padding-top:8px}',
      '#oot-beta-dash .bd-fb-edit input{flex:1 1 140px}', '#oot-beta-dash .bd-fb-shotimg{max-width:100%;max-height:320px;border-radius:8px;border:1px solid #2b4f94;display:block;margin:6px 0}',
      '#oot-beta-dash .bd-fb-focus{outline:2px solid #f5c518;outline-offset:2px}'
    ].join('\n');
    document.head.appendChild(s);
  }

  // DASH-NO-LIVE-REFRESH (Dec 22): the dashboard follows what changes while it's open. It listens to the cheap things
  // (each beta band's memberships and the feedback inbox) and reloads when they change, and again when the app comes
  // back to the screen; "Refresh" reloads by hand. Activity minutes aren't followed live (that would read every
  // tester's log on every tap), so they update on those reloads.
  var live = { unsubs: [], key: '', timer: 0 };
  function stopLive() { live.unsubs.forEach(function (u) { try { u(); } catch (e) {} }); live.unsubs = []; live.key = ''; clearTimeout(live.timer); }
  function soon() { clearTimeout(live.timer); live.timer = setTimeout(function () {
    var ov = document.getElementById('oot-beta-dash'); if (!ov) return;
    var a = document.activeElement;   // never redraw under someone typing a note: try again shortly
    if (st.loading || (a && ov.contains(a) && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))) { soon(); return; }
    load();
  }, 1200); }
  function follow() {
    var codes = (st.data || []).map(function (b) { return b.id; }).sort(), key = codes.join(',');
    if (key === live.key && live.unsubs.length) return;
    stopLive(); live.key = key;
    var watch = function (q) { var first = true; try { live.unsubs.push(q.onSnapshot(function () { if (first) { first = false; return; } soon(); }, function () {})); } catch (e) {} };
    watch(st.db.collection('betaFeedback'));
    codes.forEach(function (c) { watch(st.db.collection('bands/' + c + '/memberships')); });
  }
  function onShow() { if (!document.hidden && document.getElementById('oot-beta-dash')) soon(); }
  function load() {
    var db = st.db; st.loading = true; if (!st.data) render();
    return db.collection('betaBands').get().then(function (qs) {
      var bands = []; qs.forEach(function (d) { var x = d.data() || {}; bands.push({ id: d.id, name: x.name || d.id, addedAt: ms(x.addedAt), removed: x.removed === true, removedAt: ms(x.removedAt) }); });
      return Promise.all(bands.map(function (b) {
        var base = 'bands/' + b.id;
        var rows = function (path) { return db.collection(path).get().then(function (q) { var out = []; q.forEach(function (d) { out.push(Object.assign({ _id: d.id }, d.data())); }); return out; }, function () { return []; }); };
        return Promise.all([rows(base + '/memberships'), rows(base + '/members'), rows(base + '/invites')]).then(function (r) {
          b.memberships = r[0].map(function (m) { return { uid: m.uid || m._id, memberId: m.memberId || m._id, displayName: m.displayName || '', role: m.role, status: m.status, joinedAt: ms(m.joinedAt), inviteToken: m.inviteToken || '' }; });
          b.roster = r[1].map(function (m) { return { id: m._id, name: m.name || '', uid: m.uid || '', sample: !!m.sample }; });
          b.invites = r[2].map(function (i) { return { token: i._id, forName: i.forName || '', createdAt: ms(i.createdAt), expiresAt: ms(i.expiresAt), status: i.status }; });
          b.participants = {}; b.events = {};
          return Promise.all(b.memberships.map(function (m) {
            return Promise.all([
              db.doc('betaParticipants/' + m.uid).get().then(function (s) { return s.exists ? s.data() : null; }, function () { return null; }),
              db.collection('betaActivity/' + m.uid + '/log').get().then(function (q) { var out = []; q.forEach(function (d) { var e = d.data() || {}; out.push({ id: d.id, k: e.k, n: e.n, sc: e.sc || '', b: e.b, ct: Number(e.ct) || 0, v: e.v || 0, a: e.a || 0 }); }); return out; }, function () { return []; })
            ]).then(function (x) { if (x[0]) b.participants[m.uid] = x[0]; b.events[m.uid] = x[1]; });
          }));
        }).then(function () { return b; });
      }));
    }).then(function (bands) {
      return db.collection('betaFeedback').get().then(function (q) { var out = []; q.forEach(function (d) { out.push(Object.assign({ id: d.id }, d.data())); }); return out; }, function () { return []; })
        .then(function (fb) { st.fb = fb; return bands; });
    }).then(function (bands) { st.data = bands; st.loading = false; st.error = ''; st.loadedAt = Date.now(); render(); follow(); },
      function (err) { st.loading = false; st.error = (err && err.code) === 'permission-denied' ? 'This account isn’t the beta administrator.' : 'Couldn’t load the dashboard.'; render(); });
  }
  function ms(v) { if (!v) return 0; if (typeof v === 'number') return v; if (v.toMillis) return v.toMillis(); return Number(v) || 0; }

  function seg(group, items, cur) {
    return '<div class="bd-seg" role="group" aria-label="' + esc(group) + '">' + items.map(function (it) {
      return '<button type="button" data-' + group + '="' + esc(it[0]) + '" aria-pressed="' + (it[0] === cur) + '">' + esc(it[1]) + '</button>';
    }).join('') + '</div>';
  }
  function pill(s) { return '<span class="bd-pill st-' + esc(s.key) + '">' + esc(s.label) + '</span>'; }
  function lastLine(p) {
    if (p.kind === 'invite') return 'Invitation sent ' + day(p.sentAt) + ' (' + ago(p.sentAt) + ')' + (p.expired ? ' · link expired' : '');
    if (p.coverage === 'no-account') return 'On the roster from the original app; no account yet';
    if (p.coverage !== 'in' && !p.hasEvents) return p.joinedAt ? 'Joined ' + day(p.joinedAt) + ' · no activity collected' : 'No activity collected';
    var l = p.lastMeaningful;
    return l ? 'Last: <b>' + esc(l.label) + '</b> · ' + day(l.at) + ' (' + ago(l.at) + ')' : 'Joined ' + day(p.joinedAt) + ' · only opened Home';
  }

  function viewBands(d) {
    if (!d.bands.length) return '<div class="bd-card">No bands in the beta yet. Add one below with the band code its bandleader sends you (Home ⋮ → About the beta).</div>' + addBand();
    return d.bands.map(function (b) {
      var raw = d.rawBands[b.id] || {};
      return '<button type="button" class="bd-card bd-tap bd-band" data-band="' + esc(b.id) + '"><div class="bd-name">' + esc(b.name) + (raw.removed ? ' <span class="bd-pill st-outside">Removed from the beta</span>' : '') + '</div>' +
        '<div class="bd-sub">' + b.members + ' with accounts · ' + b.inStudy + ' in the beta · ' + b.outside + ' not in the beta' + (b.rosterOnly ? ' (' + b.rosterOnly + ' without accounts)' : '') + '</div>' +
        '<div class="bd-row"><span class="bd-k">Used it in this period <span class="bd-v">' + b.usedInRange + '</span></span><span class="bd-k">Active this week <span class="bd-v">' + b.active + '</span></span>' +
        '<span class="bd-k">Quiet 7+ days <span class="bd-v">' + b.quiet + '</span></span><span class="bd-k">Haven’t used a feature <span class="bd-v">' + b.noFeature + '</span></span></div>' +
        '<div class="bd-row"><span class="bd-k">Invited by name, never joined <span class="bd-v">' + b.invitedNamed + '</span></span><span class="bd-k">Open invitation links unused <span class="bd-v">' + b.openLinks + '</span></span></div>' +
        '<div class="bd-row"><span class="bd-k">Sessions <span class="bd-v">' + b.sessions + '</span></span><span class="bd-k">Time on screen <span class="bd-v">' + dur(b.visible) + '</span></span><span class="bd-k">Actively using <span class="bd-v">' + dur(b.active2) + '</span></span></div></button>';
    }).join('') + addBand();
  }
  function addBand() {
    return '<h3>Add a band to the beta</h3><div class="bd-note">The bandleader finds the band code in Home ⋮ → About the beta. Once it’s added, each musician sees the beta terms (usage reporting included) and chooses Join beta or Decline; until they join, they can’t open the band.</div>' +
      '<div style="display:flex;gap:8px"><input class="bd-code" aria-label="Band code" placeholder="Band code" value="' + esc(st.codeDraft || '') + '"><button type="button" class="bd-add">Add</button></div><div class="bd-add-msg bd-note" role="status">' + esc(st.addMsg || '') + '</div>';
  }
  function viewPeople(d) {
    var bandName = st.band ? ((d.bands.filter(function (b) { return b.id === st.band; })[0] || {}).name || '') : '';
    var rows = d.people.filter(function (p) { return (!st.band || p.bandId === st.band) && B.matchesFilter(p, st.filter); });
    var order = { active: 0, 'no-feature': 1, quiet7: 2, quiet14: 3, quiet30: 4, invited: 5, outside: 6 };
    rows.sort(function (a, b) { return (order[a.status.key] - order[b.status.key]) || String(a.name).localeCompare(b.name); });
    return (bandName ? '<div class="bd-name" style="margin-bottom:6px">' + esc(bandName) + '</div>' + bandControl(d.rawBands[st.band] || {}) : '') +
      seg('filter', B.FILTERS, st.filter) +
      (rows.length ? rows.map(function (p, i) {
        var tap = p.kind === 'person' && p.uid;
        var inner = '<div class="bd-name">' + esc(p.name) + pill(p.status) + '</div><div class="bd-sub">' + esc(p.bandName) + (p.role && p.kind === 'person' && p.role !== 'roster' ? ' · ' + esc(p.role) : '') + '</div>' +
          '<div class="bd-path">' + lastLine(p) + '</div>' +
          (p.coverage === 'in' ? '<div class="bd-row"><span class="bd-k">Sessions <span class="bd-v">' + p.sessions + '</span></span><span class="bd-k">Days used <span class="bd-v">' + p.days + '</span></span><span class="bd-k">On screen <span class="bd-v">' + dur(p.visible) + '</span></span><span class="bd-k">Active <span class="bd-v">' + dur(p.active) + '</span></span></div>' : '');
        return tap ? '<button type="button" class="bd-card bd-tap bd-person" data-uid="' + esc(p.uid) + '" data-pband="' + esc(p.bandId) + '">' + inner + '</button>' : '<div class="bd-card bd-person-static">' + inner + '</div>';
      }).join('') : '<div class="bd-card">Nobody matches this filter.</div>');
  }
  /** Remove a band from the beta (each of its musicians is shut out of the band at once) or restore it. */
  function bandControl(b) {
    var c = st.confirm === 'band:' + b.id;
    if (b.removed) return '<div class="bd-card bd-band-ctl"><div class="bd-note">Removed from the beta ' + day(b.removedAt) + '. Its musicians can’t open the band; nothing is collected.</div><button type="button" class="bd-add bd-band-restore" data-band="' + esc(b.id) + '">Restore to the beta</button> <span class="bd-ctl-msg bd-note" role="status">' + esc(st.ctlMsg || '') + '</span></div>';
    return '<div class="bd-card bd-band-ctl">' + (c
      ? '<div class="bd-note">Remove <b>' + esc(b.name) + '</b> from the beta? Every musician in it is shut out of the band on all their phones until you restore it. Their information is kept.</div><button type="button" class="bd-add bd-band-remove-yes" data-band="' + esc(b.id) + '">Remove from the beta</button> <button type="button" class="bd-link bd-cancel">Cancel</button>'
      : '<button type="button" class="bd-link bd-band-remove" data-band="' + esc(b.id) + '">Remove this band from the beta…</button>') + ' <span class="bd-ctl-msg bd-note" role="status">' + esc(st.ctlMsg || '') + '</span></div>';
  }
  /** Revoke one tester's beta access (every beta band, every phone) or restore it. */
  function personControl(p, part) {
    var c = st.confirm === 'person:' + p.uid;
    if (part && part.revoked === true) return '<div class="bd-card bd-person-ctl"><div class="bd-note">Beta access revoked ' + day(ms(part.revokedAt)) + '.</div><button type="button" class="bd-add bd-restore" data-uid="' + esc(p.uid) + '">Restore access</button> <span class="bd-ctl-msg bd-note" role="status">' + esc(st.ctlMsg || '') + '</span></div>';
    return '<div class="bd-card bd-person-ctl">' + (c
      ? '<div class="bd-note">Revoke <b>' + esc(p.name) + '</b>’s beta access? They’re shut out of every beta band on all their phones until you restore it. Nothing more is collected.</div><button type="button" class="bd-add bd-revoke-yes" data-uid="' + esc(p.uid) + '">Revoke access</button> <button type="button" class="bd-link bd-cancel">Cancel</button>'
      : '<button type="button" class="bd-link bd-revoke" data-uid="' + esc(p.uid) + '">Revoke beta access…</button>') + ' <span class="bd-ctl-msg bd-note" role="status">' + esc(st.ctlMsg || '') + '</span></div>';
  }
  function viewPerson(d) {
    var p = d.people.filter(function (x) { return x.uid === st.person && x.bandId === st.band; })[0];
    if (!p) return '<div class="bd-card">Not found.</div>';
    var tl = B.timeline(p._all, 12);
    var scr = Object.keys(p.byScreen).map(function (k) { return [k, p.byScreen[k]]; }).sort(function (a, b) { return b[1].visible - a[1].visible; });
    var first = p._all.length ? p._all[0].ct : 0;
    var html = '<div class="bd-card"><div class="bd-name">' + esc(p.name) + pill(p.status) + '</div><div class="bd-sub">' + esc(p.bandName) + ' · ' + esc(p.role) + ' · joined ' + day(p.joinedAt) + '</div>' +
      '<div class="bd-path">' + lastLine(p) + '</div>' +
      '<div class="bd-row"><span class="bd-k">First used <span class="bd-v">' + day(first) + '</span></span><span class="bd-k">Days used, whole beta <span class="bd-v">' + (p.daysEver || 0) + '</span></span>' +
      '<span class="bd-k bd-cameback">Came back after first try <span class="bd-v">' + (p.cameBack ? 'Yes' : (first ? 'No' : '—')) + '</span></span></div>' +
      (p.coverage !== 'in' ? '<div class="bd-note">' + esc(p.status.label) + ' — nothing new is collected.</div>' : '') + '</div>' +
      personControl(p, (d.rawParts[p.bandId] || {})[p.uid]);
    html += '<h3>Recent sessions</h3>' + (tl.length ? tl.map(function (s) {
      return '<div class="bd-card bd-session"><div class="bd-sub">' + when(s.start) + ' · on screen ' + dur(s.visible) + ' · active ' + dur(s.active) + '</div><div class="bd-path">' + s.steps.map(esc).join(' <b>→</b> ') + '</div></div>';
    }).join('') : '<div class="bd-card">No activity yet.</div>');
    // TUTORIAL-TRACK: which lessons this person started and watched to the end (whole beta).
    var tu = p.tutorials || [];
    html += '<h3>Tutorials</h3>' + (tu.length ? '<div class="bd-card bd-tutorials"><table><tr><th>Lesson</th><th class="n">Plays</th><th class="n">First played</th><th class="n">Watched to the end</th></tr>' +
      tu.map(function (r) { return '<tr><td>' + esc(r.title) + '</td><td class="n">' + r.plays + '</td><td class="n">' + (r.firstStarted ? day(r.firstStarted) : '—') + '</td><td class="n">' + (r.finished ? '✓ ' + day(r.finished) : 'Not yet') + '</td></tr>'; }).join('') +
      '</table></div>' : '<div class="bd-card">No lessons watched yet.</div>');
    html += personFeedback(p);
    if (scr.length) html += '<h3>Time by screen (this period)</h3><div class="bd-card"><table><tr><th>Screen</th><th class="n">On screen</th><th class="n">Active</th></tr>' +
      scr.map(function (r) { return '<tr><td>' + esc(B.screenLabel(r[0])) + '</td><td class="n">' + dur(r[1].visible) + '</td><td class="n">' + dur(r[1].active) + '</td></tr>'; }).join('') + '</table></div>';
    return html;
  }
  function viewFeatures(d) {
    var html = '<div class="bd-note">' + d.testers + ' tester' + (d.testers === 1 ? '' : 's') + ' taking part. <b>People</b> counts each person once; <b>tries</b> counts every attempt, so one keen tester can’t make a feature look popular.</div>';
    html += d.features.map(function (f) {
      var top = Math.max(1, f.steps[0].people);
      return '<div class="bd-card bd-funnel" data-wf="' + esc(f.id) + '"><div class="bd-name">' + esc(f.label) + '</div><div class="bd-sub">Started ' + f.started + ' · finished ' + f.finished + ' · left part-way ' + f.left + '</div>' +
        '<table><tr><th>Step</th><th class="n">People</th><th class="n">Tries</th><th class="n">Left here</th></tr>' + f.steps.map(function (s) {
          return '<tr><td>' + esc(s.label) + '<div class="bd-bar"><i style="width:' + Math.round(100 * s.people / top) + '%"></i></div></td><td class="n">' + s.people + '</td><td class="n">' + s.tries + '</td><td class="n">' + (s.leftHere || '') + '</td></tr>';
        }).join('') + '</table></div>';
    }).join('');
    html += '<h3>Screens</h3><div class="bd-card"><table><tr><th>Screen</th><th class="n">People</th><th class="n">Visits</th><th class="n">On screen</th><th class="n">Active</th></tr>' +
      (d.screens.length ? d.screens.map(function (r) { return '<tr><td>' + esc(r.label) + '</td><td class="n">' + r.people + '</td><td class="n">' + r.visits + '</td><td class="n">' + dur(r.visible) + '</td><td class="n">' + dur(r.active) + '</td></tr>'; }).join('') : '<tr><td colspan="5">No activity in this period.</td></tr>') + '</table></div>';
    // TUTORIAL-TRACK: per lesson, who started it and who watched it to the end (this period).
    var tr = d.tutorials || [];
    html += '<h3>Tutorials</h3><div class="bd-card bd-tutorials"><table><tr><th>Lesson</th><th class="n">Started</th><th class="n">Watched to the end</th></tr>' +
      (tr.length ? tr.map(function (r) { return '<tr><td>' + esc(r.title) + '<div class="bd-sub">' + (r.started.length ? 'Started: ' + esc(r.started.join(', ')) : '') + (r.finished.length ? '<br>To the end: ' + esc(r.finished.join(', ')) : '') + '</div></td><td class="n">' + r.started.length + '</td><td class="n">' + r.finished.length + '</td></tr>'; }).join('')
        : '<tr><td colspan="3">No lessons watched in this period.</td></tr>') + '</table></div>';
    return html;
  }
  // ── Feedback inbox ──
  function fbPill(cls, label) { return '<span class="bd-pill ' + cls + '">' + esc(label) + '</span>'; }
  function personFor(d, uid, band) { return d.people.filter(function (p) { return p.uid === uid && p.bandId === band && p.kind === 'person'; })[0] || null; }
  function viewFeedback(d) {
    var F = st.fbF, all = st.fb || [], c = FB.counts(all);
    var bands = {}; all.forEach(function (r) { bands[r.b] = r.bn || r.b; });
    var opt = function (v, l, cur) { return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(l) + '</option>'; };
    var html = '<div class="bd-note">' + c.all + ' report' + (c.all === 1 ? '' : 's') + ' · ' + c.bug + ' bug' + (c.bug === 1 ? '' : 's') + ' · ' + c.idea + ' idea' + (c.idea === 1 ? '' : 's') + ' · ' + c.other + ' other · ' + c.open + ' open. Every band’s reports, in the tester’s own words.</div>' +
      seg('fbcat', [['all', 'All'], ['bug', 'Bugs'], ['idea', 'Ideas'], ['other', 'Other']], F.cat) +
      '<div class="bd-fb-filters"><label>Feature<select class="bd-fb-area">' + opt('all', 'Every feature', F.area) + FB.AREAS.map(function (a) { return opt(a, a, F.area); }).join('') + '</select></label>' +
      '<label>Band<select class="bd-fb-band">' + opt('all', 'Every band', F.band) + Object.keys(bands).map(function (b) { return opt(b, bands[b], F.band); }).join('') + '</select></label>' +
      '<label>Status<select class="bd-fb-st">' + opt('open', 'Open (not fixed or closed)', F.status) + opt('all', 'Any status', F.status) + FB.STATUSES.map(function (s) { return opt(s.id, s.label, F.status); }).join('') + '</select></label></div>';
    var rows = FB.filter(all, F);
    // A group shows when any of its reports matches; it always shows all of them.
    var keys = {}; rows.forEach(function (r) { keys[r.groupKey] = 1; });
    var gs = FB.groups(all).filter(function (g) { return keys[g.key]; });
    var nSel = Object.keys(st.fbSel).filter(function (k) { return st.fbSel[k]; }).length;
    html += '<div class="bd-note">Same issue from several testers? Check their reports, then <b>Group as one issue</b>. Each keeps the tester’s own words; a status you set applies to the whole group.</div>' +
      '<div style="margin:0 0 10px"><button type="button" class="bd-add bd-fb-group"' + (nSel < 2 ? ' disabled' : '') + '>Group as one issue' + (nSel ? ' (' + nSel + ')' : '') + '</button> <span class="bd-fb-msg bd-note" role="status">' + esc(st.fbMsg) + '</span></div>';
    if (!gs.length) return html + '<div class="bd-card">' + (all.length ? 'Nothing matches these filters.' : 'No feedback yet. Testers send it from ⋮ → Send feedback on any tab.') + '</div>';
    html += gs.map(function (g) {
      var s = FB.status(g.status), dr = st.fbDraft[g.key] || { status: s.id, build: g.lead.fixBuild || (root.OOT_APP_BUILD || ''), note: g.lead.fixNote || '' };
      var head = '<div class="bd-name">' + g.cats.map(function (k) { return fbPill('cat-' + k, FB.cat(k).short); }).join('') + fbPill('fs-' + s.id, s.label) + ' <span class="bd-sub">' + esc(g.lead.where || '') + '</span></div>' +
        (g.reports.length > 1 ? '<div class="bd-sub">' + g.reports.length + ' reports · ' + g.people + ' ' + (g.people === 1 ? 'person' : 'people') + ' · ' + esc(g.bands.join(', ')) + '</div>' : '');
      var items = g.reports.map(function (r) {
        var p = personFor(d, r.uid, r.b), canAct = p && p.coverage === 'in';
        return '<div class="bd-fb' + (st.fbFocus === r.id ? ' bd-fb-focus' : '') + '" data-id="' + esc(r.id) + '"><input type="checkbox" class="bd-fb-pick" data-id="' + esc(r.id) + '" aria-label="Select this report"' + (st.fbSel[r.id] ? ' checked' : '') + '>' +
          '<div style="flex:1;min-width:0"><div><b class="bd-fb-who">' + esc(r.name || 'A tester') + '</b> <span class="bd-sub">· ' + esc(r.bn || r.b) + '</span></div>' +
          '<div class="bd-fb-meta">' + esc(FB.cat(r.cat).label) + ' · ' + esc(r.where || '') + ' · build ' + esc(r.build || '?') + ' · ' + esc(FB.fmtWhen(r.atMs)) + '</div>' +
          '<div class="bd-fb-text">“' + esc(r.text) + '”</div>' +
          (r.shot ? '<button type="button" class="bd-link bd-fb-shot" data-id="' + esc(r.id) + '">' + (st.fbShot && st.fbShot.id === r.id ? 'Hide screenshot' : 'View screenshot') + '</button>' : '') +
          (canAct ? '<button type="button" class="bd-link bd-fb-activity" data-uid="' + esc(r.uid) + '" data-band="' + esc(r.b) + '" data-id="' + esc(r.id) + '">Their activity</button>' : '<div class="bd-fb-meta bd-fb-noact">Not in the beta now — no activity to show.</div>') +
          (r.group ? '<button type="button" class="bd-link bd-fb-ungroup" data-id="' + esc(r.id) + '">Ungroup</button>' : '') +
          (st.fbShot && st.fbShot.id === r.id ? (st.fbShot.data ? '<img class="bd-fb-shotimg" alt="Screenshot sent by ' + esc(r.name) + '" src="' + st.fbShot.data + '">' : '<div class="bd-note">Loading screenshot…</div>') : '') +
          '</div></div>';
      }).join('');
      var edit = '<div class="bd-fb-edit" data-group="' + esc(g.key) + '"><label class="bd-k" style="display:flex;flex-direction:column">Status<select class="bd-fb-status" data-group="' + esc(g.key) + '">' +
        FB.STATUSES.map(function (x) { return opt(x.id, x.label, dr.status); }).join('') + '</select></label>' +
        (dr.status === 'fixed' || dr.status === 'closed' ? '<input class="bd-fb-build" data-group="' + esc(g.key) + '" aria-label="Fixed in build" placeholder="Fixed in build" value="' + esc(dr.build) + '"' + (dr.status === 'closed' ? ' hidden' : '') + '>' +
          '<input class="bd-fb-note" data-group="' + esc(g.key) + '" maxlength="' + FB.MAX_NOTE + '" aria-label="Note for the tester" placeholder="' + (dr.status === 'fixed' ? 'What to retest, in a sentence' : 'Why it’s closed (optional)') + '" value="' + esc(dr.note) + '">' : '') +
        '<button type="button" class="bd-add bd-fb-save" data-group="' + esc(g.key) + '">Save</button></div>';
      return '<div class="bd-card bd-fb-card" data-group="' + esc(g.key) + '">' + head + items + edit + '</div>';
    }).join('');
    return html;
  }
  function fbSave(ov, key) {
    var g = FB.groups(st.fb).filter(function (x) { return x.key === key; })[0]; if (!g) return;
    var dr = st.fbDraft[key] || { status: g.status };
    var r = FB.statusChange(dr.status, dr.build, dr.note);
    if (dr.status === 'closed') r = { change: { status: 'closed', fixNote: String(dr.note || '').trim().slice(0, FB.MAX_NOTE) } };
    if (r.error) { st.fbMsg = r.error; render(); return; }
    var fv = root.firebase.firestore.FieldValue, b = st.db.batch();
    g.reports.forEach(function (x) { b.update(st.db.doc('betaFeedback/' + x.id), Object.assign({ statusAt: fv.serverTimestamp() }, r.change)); });
    st.fbMsg = 'Saving…'; render();
    b.commit().then(function () {
      g.reports.forEach(function (x) { var o = st.fb.filter(function (y) { return y.id === x.id; })[0]; if (o) Object.assign(o, r.change, { statusAt: Date.now() }); });
      delete st.fbDraft[key];
      st.fbMsg = 'Saved: ' + FB.status(r.change.status).label + (g.reports.length > 1 ? ' for all ' + g.reports.length + ' reports' : '') + '. ' + (g.people === 1 ? 'The tester sees' : 'Each tester sees') + ' it in My feedback.'; render();
    }, function () { st.fbMsg = 'Not saved — try again.'; render(); });
  }
  function fbGroup(ids, key) {
    var b = st.db.batch();
    ids.forEach(function (id) { b.update(st.db.doc('betaFeedback/' + id), { group: key }); });
    return b.commit().then(function () { st.fb.forEach(function (r) { if (ids.indexOf(r.id) >= 0) r.group = key; }); });
  }
  function personFeedback(p) {
    var mine = (st.fb || []).filter(function (r) { return r.uid === p.uid && r.b === p.bandId; }).map(FB.norm).sort(function (a, b) { return b.atMs - a.atMs; });
    if (!mine.length) return '';
    return '<h3>Their feedback</h3>' + mine.map(function (r) {
      return '<div class="bd-card bd-person-fb"><div class="bd-fb-meta">' + esc(FB.cat(r.cat).label) + ' · ' + esc(r.where || '') + ' · ' + esc(FB.fmtWhen(r.atMs)) + fbPill('fs-' + FB.status(r.status).id, FB.status(r.status).label) + '</div>' +
        '<div class="bd-fb-text">“' + esc(r.text) + '”</div><button type="button" class="bd-link bd-fb-goto" data-id="' + esc(r.id) + '">Open in Feedback</button></div>';
    }).join('');
  }
  var RULES = '<h3>How time is measured</h3><div class="bd-note"><b>On screen</b> counts while a screen is showing in the app, and pauses when the app goes to the background or the phone locks. ' +
    '<b>Active</b> counts only while the screen is showing and the tester touched, typed or scrolled in the last 60 seconds (opening the app counts as a touch), so a setlist left open on a music stand keeps adding on-screen time but not active time. ' +
    'A screen seen for under a second isn’t a visit; the same tap twice within 2 seconds is one action; a session ends after 30 minutes with nothing. Each stretch of time is saved once, so refreshes and reconnects don’t add time. ' +
    'Only screen and action names are collected: never typed text, chat, calendar details, pay amounts, location or screen recordings. Musicians outside the study are never counted as inactive.</div>';

  function render() {
    var ov = document.getElementById('oot-beta-dash'); if (!ov) return;
    var body = ov.querySelector('.bd-body'), back = ov.querySelector('.bd-back');
    // The band-code box itself survives the rebuild (its text, cursor and focus), so nothing typed while the list refreshes is lost.
    var liveCode = ov.querySelector('.bd-code'); if (liveCode) st.codeDraft = liveCode.value;
    var liveAdd = ov.querySelector('.bd-code + .bd-add');   // DASH-TAP-LOST: the Add button survives too, so a tap during a redraw still lands
    back.style.visibility = (st.person || (st.view === 'people' && st.band)) ? 'visible' : 'hidden';
    if (st.loading && !st.data) { body.innerHTML = '<div class="bd-card">Loading…</div>'; return; }
    if (st.error) { body.innerHTML = '<div class="bd-card">' + esc(st.error) + '</div>'; return; }
    st.nowMs = Date.now();
    var d = B.build(st.data || [], st.range, st.nowMs);
    d.rawBands = {}; d.rawParts = {};
    (st.data || []).forEach(function (b) { d.rawBands[b.id] = b; d.rawParts[b.id] = b.participants || {}; });
    var html = '<div class="bd-note bd-fresh">' + (st.loading ? 'Updating…' : 'Updated ' + (function (ms) { var m = Math.floor((st.nowMs - ms) / 60000); return m < 1 ? 'just now' : m === 1 ? '1 minute ago' : m < 60 ? m + ' minutes ago' : 'over an hour ago'; })(st.loadedAt || st.nowMs)) + ' · <button type="button" class="bd-link bd-refresh">Refresh</button></div>' +
      '<div class="bd-note">Visible only to this beta administrator account. Period: ' + (st.range === 'all' ? 'the whole beta, since ' + day(d.betaStart) : 'since ' + day(d.start)) + '.</div>' +
      seg('range', [['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['all', 'Full beta']], st.range) +
      (st.person ? '' : seg('view', [['bands', 'Bands'], ['people', 'People'], ['features', 'Features'], ['feedback', 'Feedback' + (function () { var n = (st.fb || []).filter(function (r) { return (r.status || 'new') === 'new'; }).length; return n ? ' (' + n + ' new)' : ''; })()]], st.view));
    html += st.person ? viewPerson(d) : (st.view === 'bands' ? viewBands(d) : (st.view === 'people' ? viewPeople(d) : (st.view === 'feedback' ? viewFeedback(d) : viewFeatures(d))));
    body.innerHTML = html + (st.view === 'feedback' && !st.person ? '' : RULES);
    var newCode = body.querySelector('.bd-code'); if (liveCode && newCode && liveCode !== newCode) newCode.replaceWith(liveCode);
    var newAdd = body.querySelector('.bd-code + .bd-add'); if (liveAdd && newAdd && liveAdd !== newAdd) newAdd.replaceWith(liveAdd);
    if (st.view === 'feedback' && st.fbFocus && !st.person) { var el = body.querySelector('.bd-fb[data-id="' + st.fbFocus.replace(/"/g, '') + '"]'); if (el) el.scrollIntoView({ block: 'center' }); }
  }

  /** opts.feedback: open on the Feedback inbox at that report (a new-feedback alert, request 325). */
  function open(db, opts) {
    opts = opts || {};
    css(); st.db = db; st.addMsg = ''; st.confirm = ''; st.ctlMsg = ''; st.view = 'bands'; st.band = ''; st.person = null; st.filter = 'all'; st.fbSel = {}; st.fbDraft = {}; st.fbMsg = ''; st.fbFocus = ''; st.fbShot = null; st.codeDraft = '';
    if (opts.feedback) { st.view = 'feedback'; st.fbFocus = String(opts.feedback); st.fbF = { cat: 'all', area: 'all', band: 'all', status: 'all' }; }
    var ov = document.getElementById('oot-beta-dash'); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'oot-beta-dash'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Beta dashboard');
    ov.innerHTML = '<div class="bd-head"><button type="button" class="bd-back">‹ Back</button><div class="bd-title">Beta dashboard</div><button type="button" class="bd-x" aria-label="Close">✕</button></div><div class="bd-body"></div>';
    document.body.appendChild(ov);
    ov.querySelector('.bd-x').onclick = close;
    ov.querySelector('.bd-back').onclick = function () { if (st.person) { st.person = null; if (st.view === 'feedback') st.band = ''; } else { st.band = ''; st.view = 'bands'; } render(); };
    ov.addEventListener('click', function (e) {
      var t = e.target.closest('button'); if (!t || !ov.contains(t)) return;
      if (t.hasAttribute('data-range')) { st.range = t.getAttribute('data-range'); render(); }
      else if (t.hasAttribute('data-view')) { st.view = t.getAttribute('data-view'); st.band = ''; render(); }
      else if (t.hasAttribute('data-filter')) { st.filter = t.getAttribute('data-filter'); render(); }
      else if (t.classList.contains('bd-band')) { st.band = t.getAttribute('data-band'); st.view = 'people'; st.filter = 'all'; render(); ov.querySelector('.bd-body').scrollTop = 0; }
      else if (t.classList.contains('bd-person')) { st.person = t.getAttribute('data-uid'); st.band = t.getAttribute('data-pband'); render(); ov.querySelector('.bd-body').scrollTop = 0; }
      else if (t.classList.contains('bd-refresh')) { if (!st.loading) { load(); render(); } }
      else if (t.hasAttribute('data-fbcat')) { st.fbF.cat = t.getAttribute('data-fbcat'); render(); }
      else if (t.classList.contains('bd-fb-activity')) { st.fbFocus = t.getAttribute('data-id'); st.person = t.getAttribute('data-uid'); st.band = t.getAttribute('data-band'); render(); ov.querySelector('.bd-body').scrollTop = 0; }
      else if (t.classList.contains('bd-fb-goto')) { st.fbFocus = t.getAttribute('data-id'); st.person = null; st.band = ''; st.view = 'feedback'; st.fbF = { cat: 'all', area: 'all', band: 'all', status: 'all' }; render(); }
      else if (t.classList.contains('bd-fb-shot')) {
        var id = t.getAttribute('data-id');
        if (st.fbShot && st.fbShot.id === id) { st.fbShot = null; render(); return; }
        st.fbShot = { id: id, data: '' }; render();
        st.db.doc('betaFeedback/' + id + '/shot/img').get().then(function (s) { if (st.fbShot && st.fbShot.id === id) { st.fbShot.data = s.exists ? String((s.data() || {}).data || '') : ''; render(); } });
      }
      else if (t.classList.contains('bd-fb-ungroup')) { fbGroup([t.getAttribute('data-id')], '').then(render); }
      else if (t.classList.contains('bd-fb-group')) {
        var ids = Object.keys(st.fbSel).filter(function (k) { return st.fbSel[k]; });
        var picked = FB.filter(st.fb.filter(function (r) { return ids.indexOf(r.id) >= 0; }), {}).sort(function (a, b) { return a.atMs - b.atMs; });
        if (picked.length < 2) return;
        var key = picked[0].group || picked[0].id, all = [];
        picked.forEach(function (r) { st.fb.forEach(function (x) { if ((x.group || x.id) === (r.group || r.id) && all.indexOf(x.id) < 0) all.push(x.id); }); });
        fbGroup(all, key).then(function () { st.fbSel = {}; st.fbMsg = all.length + ' reports grouped as one issue.'; render(); }, function () { st.fbMsg = 'Not grouped — try again.'; render(); });
      }
      else if (t.classList.contains('bd-fb-save')) fbSave(ov, t.getAttribute('data-group'));
      else if (t.classList.contains('bd-band-remove')) { st.confirm = 'band:' + t.getAttribute('data-band'); st.ctlMsg = ''; render(); }
      else if (t.classList.contains('bd-revoke')) { st.confirm = 'person:' + t.getAttribute('data-uid'); st.ctlMsg = ''; render(); }
      else if (t.classList.contains('bd-cancel')) { st.confirm = ''; render(); }
      else if (t.classList.contains('bd-band-remove-yes') || t.classList.contains('bd-band-restore')) control(st.db.doc('betaBands/' + t.getAttribute('data-band')), { removed: t.classList.contains('bd-band-remove-yes') }, t.classList.contains('bd-band-remove-yes') ? 'Removed from the beta.' : 'Restored to the beta.');
      else if (t.classList.contains('bd-revoke-yes') || t.classList.contains('bd-restore')) control(st.db.doc('betaParticipants/' + t.getAttribute('data-uid')), { revoked: t.classList.contains('bd-revoke-yes') }, t.classList.contains('bd-revoke-yes') ? 'Access revoked.' : 'Access restored.', true);
      else if (t.classList.contains('bd-add')) addBandNow(ov);
    });
    var draft = function (el) { var k = el.getAttribute('data-group'); var g = FB.groups(st.fb).filter(function (x) { return x.key === k; })[0]; return st.fbDraft[k] || (st.fbDraft[k] = { status: g ? g.status : 'new', build: (g && g.lead.fixBuild) || (root.OOT_APP_BUILD || ''), note: (g && g.lead.fixNote) || '' }); };
    ov.addEventListener('change', function (e) {
      var t = e.target;
      if (t.classList.contains('bd-fb-pick')) { st.fbSel[t.getAttribute('data-id')] = t.checked; render(); }
      else if (t.classList.contains('bd-fb-area')) { st.fbF.area = t.value; render(); }
      else if (t.classList.contains('bd-fb-band')) { st.fbF.band = t.value; render(); }
      else if (t.classList.contains('bd-fb-st')) { st.fbF.status = t.value; render(); }
      else if (t.classList.contains('bd-fb-status')) { draft(t).status = t.value; render(); }
    });
    ov.addEventListener('input', function (e) {
      var t = e.target;
      if (t.classList.contains('bd-code')) st.codeDraft = t.value;   // kept while the list refreshes underneath
      else if (t.classList.contains('bd-fb-build')) draft(t).build = t.value;
      else if (t.classList.contains('bd-fb-note')) draft(t).note = t.value;
    });
    document.removeEventListener('visibilitychange', onShow); document.addEventListener('visibilitychange', onShow);
    load();
  }
  function addBandNow(ov) {
    var code = String((ov.querySelector('.bd-code') || {}).value || st.codeDraft || '').trim().toLowerCase();
    var msg = { set textContent(t) { st.addMsg = t; var el = ov.querySelector('.bd-add-msg'); if (el) el.textContent = t; } };
    if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(code)) { msg.textContent = 'That doesn\u2019t look like a band code.'; return; }
    var fv = root.firebase.firestore.FieldValue, uid = root.firebase.auth().currentUser.uid, ref = st.db.doc('betaBands/' + code);
    msg.textContent = 'Adding…';
    ref.set({ name: code, addedAt: fv.serverTimestamp(), addedBy: uid }).then(function () {
      // Now that it's in the beta, this account may read the band's own name.
      return st.db.doc('bands/' + code).get().then(function (s) { return s.exists ? String((s.data() || {}).name || '') : ''; }, function () { return ''; });
    }).then(function (name) {
      if (!name) return ref.delete().then(function () { msg.textContent = 'No band has that code. Check it with the bandleader.'; });
      return ref.update({ name: name.slice(0, 60) }).then(function () { if (String(st.codeDraft || '').trim().toLowerCase() === code) { st.codeDraft = ''; var box = ov.querySelector('.bd-code'); if (box && box.value.trim().toLowerCase() === code) box.value = ''; } var own = typeof root._ootBandIdNow === 'function' && root._ootBandIdNow() === code;
        // BETA-JOIN-ORDER: say who is asked now. Musicians who already use the band can't open it until they join.
        return st.db.collection('bands/' + code + '/memberships').get().then(function (qs) { var n = 0; qs.forEach(function (d) { var m = d.data() || {}; if (m.status === 'active' && m.role !== 'owner') n++; }); return n; }, function () { return 0; }).then(function (n) {
          msg.textContent = name + ' is in the beta.' + (own ? ' Close the dashboard to join it yourself.' : '') +
            (n ? ' ' + n + (n === 1 ? ' musician already uses it and sees' : ' musicians already use it and see') + ' Join beta or Decline the next time they open it; until they join, the band stays closed to them.' : '');
          load();
        }); });
    }, function () { msg.textContent = 'Not added. Only the beta administrator can add bands.'; });
  }
  function control(ref, change, done, merge) {
    var fv = root.firebase.firestore.FieldValue;
    var k = Object.keys(change)[0], doc = {}; doc[k] = change[k]; doc[k === 'removed' ? 'removedAt' : 'revokedAt'] = fv.serverTimestamp();
    st.ctlMsg = 'Saving…'; render();
    (merge ? ref.set(doc, { merge: true }) : ref.update(doc)).then(function () { st.confirm = ''; st.ctlMsg = done; return load(); },
      function () { st.ctlMsg = 'Not saved — try again.'; render(); });
  }
  function close() { stopLive(); document.removeEventListener('visibilitychange', onShow); var ov = document.getElementById('oot-beta-dash'); if (ov) ov.remove(); st.data = null; st.loadedAt = 0; try { if (typeof root._ootBetaDashClosed === 'function') root._ootBetaDashClosed(); } catch (e) {} }

  root.OOT_BETA_DASH = { open: open, close: close, _state: st };
})(typeof self !== 'undefined' ? self : this);
