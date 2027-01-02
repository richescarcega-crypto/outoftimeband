/**
 * Two pickers the bandleader reported broken on his Galaxy (Dec 10 review).
 *
 * 1. "Who needs to know" — one list for Cancel gig, Change the gig and Cancel rehearsal.
 *    It showed only "Choose who to tell." with nothing to tick. The roster filter was right (yourself, former members and
 *    sample mates with no account can't get a notice), but the sheet drew that filtered list once, from `members`, which
 *    the band's chat store only fills when the whole chat is ready (band chat plus every direct-message thread, or a
 *    6-second wait). A band with only its owner, or a sheet opened before the roster arrived, got an empty heading with
 *    no way out. Now:
 *      - the list reads the roster as soon as it arrives and redraws while the sheet is open (someone who joins from the
 *        invite link shows up, ticked);
 *      - each bandmate has a tick box, ticked by default, with Select all / Select none; the button count follows the ticks;
 *      - SUB-NOT-TOLD (Dec 31): for a gig, a line under the names says which subs (guests) won't get the notice, and a tap
 *        ticks them. Cancel gig starts with everyone ticked, subs too (a sub playing it needs to hear it's off), and so
 *        does a gig's first change. Publish starts a sub ticked only when the gig's latest notice went to them;
 *      - with nobody to tell: "No bandmates to tell yet" and an Invite bandmates button (the existing Invite a musician
 *        sheet opens over this one; close it and you're back here). The button then reads plainly "Cancel gig" /
 *        "Save change" / "Cancel rehearsal".
 *
 * 2. Add <song> to a rehearsal / a setlist — tick one or more. Tapping a row looked like it did nothing: the sheet
 *    system's outline rule (css/oot-sheets.css, four IDs and !important) painted over the row's gold "selected" border.
 *    Now each row is a tick box (role=checkbox, aria-checked); a ticked row turns gold with ✓; the button reads
 *    "Choose a rehearsal" (disabled) until one is ticked, then "Add to 1 rehearsal" / "Add to 2 rehearsals"; the
 *    optional cue goes on every ticked rehearsal; a toast says where it went ("Added to Thu, Jan 7 and Sat, Jan 30").
 *    A rehearsal or setlist that already has the song shows "Already in" and can't be ticked (no double entries);
 *    on a rehearsal, typing a cue makes those rows tickable to change the song's cue there (the old drawer's Save cue,
 *    the only place a cue is edited).
 *
 * The pure parts (top) are unit-tested in workspace-proof/test/pickers.unit.test.mjs; the rest runs in the app and uses
 * index.html's globals (members, ME, sets, events, songDetails, _ootChatStore, _ootOpenInviteSheet, …).
 */
(function (root) {
  'use strict';

  // ── Pure ─────────────────────────────────────────────────────────────────────────────────────────────────────────

  /** Who can be told: every active bandmate but me, with an account (sample mates have none). Also the sample mates'
   *  names, so the sheet can say why they aren't listed. */
  function whoList(roster, me) {
    var people = [], samples = [];
    (roster || []).forEach(function (m) {
      if (!m || m.id == null || String(m.id) === String(me)) return;
      if ((m.status || 'active') !== 'active') return;
      if (m.sample === true) { samples.push(String(m.name || '')); return; }
      if (people.some(function (p) { return p.id === String(m.id); })) return;
      people.push({ id: String(m.id), name: String(m.name || m.id), guest: m.role === 'guest' });
    });
    return { people: people, samples: samples };
  }

  /** The red/gold button under the list. kind: 'cancel-gig' | 'change' | 'cancel-rehearsal'. */
  function whoButton(kind, n, havePeople) {
    var base = kind === 'cancel-gig' ? 'Cancel gig' : kind === 'cancel-rehearsal' ? 'Cancel rehearsal' : 'Save change';
    if (n > 0) return (kind === 'change' ? 'Save and notify ' : base + ' and notify ') + n;
    return havePeople ? base + ' (no one notified)' : base;
  }

  /** The Add button: "Choose a rehearsal" until one is ticked, then "Add to 2 rehearsals"; "Save cue on 1 rehearsal"
   *  when every ticked one already has the song (only its cue changes). */
  function addButton(kind, n, cueOnly) {
    var noun = kind === 'setlist' ? 'setlist' : 'rehearsal';
    if (!(n > 0)) return 'Choose a ' + noun;
    return (cueOnly ? 'Save cue on ' : 'Add to ') + n + ' ' + noun + (n === 1 ? '' : 's');
  }

  /** "A", "A and B", "A, B and C". */
  function joinPlaces(names) {
    var a = (names || []).filter(Boolean);
    if (a.length <= 1) return a.join('');
    return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  }

  /** SUB-NOT-TOLD: the line under the names for the subs who aren't ticked. One sub: the whole line is the button. More:
   *  one sentence, and a button for each. */
  function subWords(names) {
    if (names.length === 1) return { say: names[0] + ' is a sub and won’t get this notice.', ask: 'Playing this gig?', act: 'Tap to tell them too.' };
    return { say: 'These subs won’t get this notice.', ask: 'Tap anyone who’s playing this gig:', act: '' };
  }

  var api = { subWords: subWords, whoList: whoList, whoButton: whoButton, addButton: addButton, joinPlaces: joinPlaces };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (!root || !root.document) return;
  root.OOT_PICKERS = api;

  // ── In the app ───────────────────────────────────────────────────────────────────────────────────────────────────
  var W = root;
  function g(name) { return W[name]; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // Eight IDs: wins over css/oot-sheets.css (four; seven for its exceptions) and index.html's per-sheet rules.
  var R = ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8) ';
  var GOLD = '#f5c518';
  var css = [
    // Who needs to know
    R + '.ow-who{margin-top:4px;}',
    R + '.ow-bar{display:flex;align-items:center;gap:8px;margin:2px 0 4px;}',
    R + '.ow-bar .ow-count{flex:1;font-size:13px;color:var(--sh-muted) !important;-webkit-text-fill-color:var(--sh-muted) !important;}',
    R + 'button.ow-all{background:none !important;border:0 !important;box-shadow:none !important;padding:8px 4px !important;min-height:40px;font:600 14px/1.2 system-ui,-apple-system,Roboto,sans-serif !important;color:var(--sh-quiet-ink) !important;-webkit-text-fill-color:var(--sh-quiet-ink) !important;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}',
    R + 'label.ow-row{display:flex !important;align-items:center !important;gap:10px !important;min-height:44px;margin:0 !important;padding:6px 4px !important;border-bottom:1px solid var(--sh-line) !important;font-size:15px !important;color:var(--sh-value) !important;-webkit-text-fill-color:var(--sh-value) !important;cursor:pointer;}',
    R + 'label.ow-row:last-of-type{border-bottom:0 !important;}',
    R + 'label.ow-row input{width:22px;height:22px;margin:0 !important;accent-color:' + GOLD + ';flex:0 0 22px;}',
    R + '.ow-empty{margin:4px 0 2px;padding:12px;border-radius:12px;background:var(--sh-field-bg) !important;}',
    R + '.ow-empty b{display:block;font-size:15px;color:var(--sh-value) !important;-webkit-text-fill-color:var(--sh-value) !important;}',
    R + '.ow-empty span{display:block;margin-top:4px;font-size:13px;color:var(--sh-muted) !important;-webkit-text-fill-color:var(--sh-muted) !important;}',
    R + '.ow-empty button.ow-invite{margin-top:10px !important;width:100%;min-height:44px;}',
    // A very long name wraps in its row (Edit gig's list too) and never pushes "(sub)" off the sheet.
    R + ':is(label.ow-row > span, .er-who label, .er-who label > span){min-width:0;max-width:100%;overflow-wrap:anywhere;}',
    R + ':is(.ow-row, .er-who label) .onb-muted{white-space:nowrap;}',
    // SUB-NOT-TOLD: the subs who aren't ticked, under the names
    R + '.ow-sub-ask{display:block !important;white-space:normal !important;overflow-wrap:anywhere;width:100%;box-sizing:border-box;min-height:44px;margin:8px 0 4px !important;padding:10px 12px !important;text-align:left !important;border-radius:12px !important;border:1px solid var(--sh-line-strong) !important;background:var(--sh-field-bg) !important;box-shadow:none !important;font-family:inherit !important;font-size:14.5px !important;font-weight:400 !important;line-height:1.4 !important;letter-spacing:0 !important;text-transform:none !important;color:var(--sh-value) !important;-webkit-text-fill-color:var(--sh-value) !important;}',
    R + 'button.ow-sub-ask{cursor:pointer;touch-action:manipulation;}',
    R + '.ow-sub-ask b{font-weight:700;color:var(--sh-quiet-ink) !important;-webkit-text-fill-color:var(--sh-quiet-ink) !important;text-decoration:underline;text-underline-offset:3px;}',
    R + '.ow-sub-names{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px;}',
    R + '.ow-sub-names button{min-height:44px;max-width:100%;padding:8px 14px !important;border-radius:22px !important;border:1px solid var(--sh-secondary-line) !important;background:transparent !important;box-shadow:none !important;font-family:inherit !important;font-size:14.5px !important;font-weight:600 !important;line-height:1.2 !important;letter-spacing:0 !important;text-transform:none !important;color:var(--sh-secondary-ink) !important;-webkit-text-fill-color:var(--sh-secondary-ink) !important;cursor:pointer;touch-action:manipulation;}',
    // The gig's name line in these sheets was hard-coded white (index.html .gc-gig): unreadable on the light sheet.
    R + '.oot-sheet-card .gc-gig{color:var(--sh-value) !important;-webkit-text-fill-color:var(--sh-value) !important;}',
    // Invite bandmates opens the invite sheet over Cancel gig / Change the gig / Cancel rehearsal (9996 over the gig page).
    'body #oot-invite:is(:has(~ :is(#oot-gc,#oot-rc)),:is(#oot-gc,#oot-rc) ~ *){z-index:9998 !important;}',
    R + '.ow-samples{margin-top:6px;font-size:12px;color:var(--sh-muted) !important;-webkit-text-fill-color:var(--sh-muted) !important;}',
    // Tick rows (Add to rehearsals / setlists)
    R + '#oot-song-pick .sp-list{gap:8px;}',
    R + '#oot-song-pick button.sp-tick{display:flex !important;flex-direction:row !important;align-items:center !important;gap:12px !important;width:100%;min-height:56px;padding:10px 12px !important;text-align:left;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;}',
    R + '#oot-song-pick button.sp-tick .sp-box{flex:0 0 26px;width:26px;height:26px;border-radius:7px;border:2px solid var(--sh-secondary-line);display:inline-flex;align-items:center;justify-content:center;font:800 16px/1 system-ui,sans-serif !important;color:transparent !important;-webkit-text-fill-color:transparent !important;background:transparent;}',
    R + '#oot-song-pick button.sp-tick .sp-txt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;}',
    R + '#oot-song-pick button.sp-tick .sp-txt span{font-size:13px;}',
    R + '#oot-song-pick button.sp-tick[aria-checked="true"]{border-color:' + GOLD + ' !important;background:rgba(245,197,24,.22) !important;box-shadow:0 0 0 1px ' + GOLD + ' inset !important;}',
    R + '#oot-song-pick button.sp-tick[aria-checked="true"] .sp-box{background:' + GOLD + ';border-color:' + GOLD + ';color:#0b1a36 !important;-webkit-text-fill-color:#0b1a36 !important;}',
    R + '#oot-song-pick button.sp-tick[disabled]{opacity:.6 !important;cursor:default;}',
    R + '#oot-song-pick button.sp-tick .sp-in{flex:0 0 auto;font-size:12px !important;font-weight:700 !important;padding:2px 8px;border-radius:10px;border:1px solid var(--sh-line-strong);color:var(--sh-muted) !important;-webkit-text-fill-color:var(--sh-muted) !important;}',
    // Nothing ticked yet: an outlined button whose words still read at WCAG AA (a faded gold one didn't).
    R + '#oot-song-pick button.sp-add:disabled{opacity:1 !important;background:transparent !important;border:1.5px dashed var(--sh-secondary-line) !important;color:var(--sh-secondary-ink) !important;-webkit-text-fill-color:var(--sh-secondary-ink) !important;cursor:default;}',
    R + '#oot-song-pick .sp-hint{margin-top:10px;font-size:13px;color:var(--sh-muted) !important;-webkit-text-fill-color:var(--sh-muted) !important;font-weight:600;}',
    'body.light ' + R.trim() + ' #oot-song-pick button.sp-tick[aria-checked="true"]{background:#fff6d1 !important;}'
  ].join('\n');
  function addCss() {
    if (document.getElementById('oot-pickers-css')) return;
    var st = document.createElement('style'); st.id = 'oot-pickers-css'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addCss); else addCss();

  // Who needs to know ──────────────────────────────────────────────────────────────────────────────────────────────
  /** The band's active roster now: the chat store's as soon as it has loaded (it fills `members` only once the whole
   *  chat is ready), else `members`. */
  function rosterNow() {
    var m = g('members') || [];
    try { var st = g('_ootChatStore') && g('_ootChatStore')(); var r = st && st.roster ? st.roster() : []; if (r && r.length) return r; } catch (e) {}
    return m;
  }
  api.rosterNow = rosterNow;

  /**
   * SUB-NOT-TOLD: who an earlier notice on this gig went to, read once as a sheet opens (OOT_GIG_CHANGE.startsTicked uses it).
   * o: { last: gigDetails.lastChange, got({ recipients, joined }), ready() } reads the latest notice of any kind.
   * With copy and gigId (Change the gig) it reads who the gig's last change and any later setlist went to (a setlist sent
   * to one player adds that player and drops nobody: OOT_GIG_CHANGE.toldSoFar), and who joined the band since. An answer from the phone's saved
   * copy, or one that comes after ready(), isn't used there: it could untick someone who needs to know.
   * ready() is always called, 3 seconds at the latest, so a weak signal never holds a sheet up.
   */
  api.recall = function (o) {
    var done = false, ready = function () { if (!done) { done = true; o.ready(); } };
    if (!o.last || !o.last.id) { ready(); return; }
    setTimeout(ready, 3000);
    var notices = g('_ootBandScopedCollection')('gigChanges');
    if (!o.copy) {
      notices.doc(String(o.last.id)).get().then(function (s) {
        if (s.exists) o.got({ recipients: s.data().recipients || [], joined: [] });
        ready();
      }).catch(ready);
      return;
    }
    var live = function (qs) { if (qs.metadata.fromCache) throw new Error('no signal'); return qs; };
    notices.where('gigId', '==', String(o.gigId)).get().then(live).then(function (all) {
      var told = W.OOT_GIG_CHANGE.toldSoFar(all.docs.map(function (x) { return x.data(); }));
      if (!told) return null;
      told.joined = [];
      return g('db').collection('bands/' + g('_ootBandIdNow')() + '/memberships').where('joinedAt', '>', told.at).get().then(live).then(function (qs) {
        qs.forEach(function (m) { told.joined.push(String(m.data().memberId)); });
        return told;
      });
    }).then(function (told) { if (told && !done) o.got(told); ready(); }).catch(ready);
  };
  /**
   * SUB-NOT-TOLD: the line for the subs who aren't ticked, in `host`. o: { subs(): [{ id, name }] unticked now, tell(id) }.
   * Returns draw(). After a tap the space stays for a moment and a second tap is ignored: the button below (Publish)
   * must not slide up under a double tap. A screen reader hears the line when it appears or changes, not on every tick.
   */
  api.subAsk = function (host, o) {
    var tapped = 0, hold = null, shown = '';
    host.setAttribute('aria-live', 'polite');
    return function draw() {
      var subs = o.subs(), w = subs.length ? subWords(subs.map(function (s) { return s.name; })) : null;
      var html = !w ? '' : subs.length === 1
        ? '<button type="button" class="ow-sub-ask ow-sub-tell" data-id="' + esc(subs[0].id) + '">' + esc(w.say) + ' ' + esc(w.ask) + ' <b>' + esc(w.act) + '</b></button>'
        : '<div class="ow-sub-ask" role="group" aria-label="Subs">' + esc(w.say) + ' ' + esc(w.ask) + '<div class="ow-sub-names">' + subs.map(function (s) {
          return '<button type="button" class="ow-sub-tell" data-id="' + esc(s.id) + '" aria-label="' + esc('Tell ' + s.name + ' too') + '">＋ ' + esc(s.name) + '</button>'; }).join('') + '</div></div>';
      if (html === shown) return;
      shown = html;
      if (Date.now() - tapped < 400) {
        host.style.minHeight = host.offsetHeight + 'px';
        clearTimeout(hold); hold = setTimeout(function () { host.style.minHeight = ''; }, 700);
      }
      host.innerHTML = html;
      host.querySelectorAll('.ow-sub-tell').forEach(function (b) { b.onclick = function () {
        if (Date.now() - tapped < 400) return;
        tapped = Date.now(); o.tell(b.getAttribute('data-id'));
      }; });
    };
  };

  /**
   * Draw "Who needs to know" into `host` (an empty element in the sheet). o: { cls: the tick boxes' class (gc-r, rc-r),
   * onChange(), gig: the gig's id (SUB-NOT-TOLD), last: its lastChange, copy: start with the gig's last change's people,
   * or everyone when there is none (a cancellation passes copy and no last: everyone) }.
   * Returns { recipients(), havePeople(), waiting() (still reading who the last change went to) }. Keeps itself current
   * while the sheet is open.
   */
  api.who = function (host, o) {
    o = o || {};
    var cls = o.cls || 'ow-r';
    var ticked = {}, touched = {};    // id -> bool; touched: the leader chose, so nothing read later changes it
    var told = null, waiting = false, subsEl = document.createElement('div'); subsEl.className = 'ow-subs';
    function start(p, joinedNow) { if (joinedNow && o.copy) return true; return !o.gig || W.OOT_GIG_CHANGE.startsTicked(p, told, o.copy); }   // a canceled rehearsal: everyone
    function pick(id, on) { ticked[id] = on; touched[id] = true; }
    function sync() { host.querySelectorAll('input.' + cls).forEach(function (c) { c.checked = !!ticked[c.value]; }); count(); changed(); }
    var list = { people: [], samples: [] }, sig = null;
    function changed() { if (host.isConnected && typeof o.onChange === 'function') { try { o.onChange(); } catch (e) {} } }
    function draw() {
      var drawn = list.people.length > 0;
      list = whoList(rosterNow(), g('ME'));
      var s = list.people.map(function (p) { return p.id + ':' + p.name; }).join('|') + '#' + list.samples.join('|');
      if (s === sig) return false;
      sig = s;
      list.people.forEach(function (p) { if (!(p.id in ticked)) ticked[p.id] = start(p, drawn); });   // not there a moment ago: just joined
      var samples = list.samples.length ? '<div class="ow-samples">' + esc(joinPlaces(list.samples)) + (list.samples.length === 1 ? ' is a sample mate' : ' are sample mates') + ' with no account, so ' + (list.samples.length === 1 ? 'it isn\'t' : 'they aren\'t') + ' told.</div>' : '';
      if (!list.people.length) {
        host.innerHTML = '<div class="onb-label">Who needs to know</div>' +
          '<div class="ow-empty" data-state="empty"><b>No bandmates to tell yet</b><span>Invite your bandmates and they\'ll get notices like this one in the app.</span>' +
          '<button type="button" class="onb-secondary ow-invite">Invite bandmates</button></div>' + samples;
        host.querySelector('.ow-invite').onclick = function () { try { g('_ootOpenInviteSheet')(); } catch (e) {} };
        return true;
      }
      host.innerHTML = '<div class="onb-label">Who needs to know</div>' +
        '<div class="ow-bar"><span class="ow-count"></span><button type="button" class="ow-all" data-all="1">Select all</button><button type="button" class="ow-all" data-all="0">Select none</button></div>' +
        '<div class="ow-list" role="group" aria-label="Who needs to know">' + list.people.map(function (p) {
          return '<label class="med-check gc-who ow-row"><input type="checkbox" class="' + esc(cls) + '" value="' + esc(p.id) + '"' + (ticked[p.id] ? ' checked' : '') + '> <span>' + esc(p.name) + (p.guest ? ' <span class="onb-muted">' + (o.gig ? '(sub)' : '(guest)') + '</span>' : '') + '</span></label>';
        }).join('') + '</div>' + samples;
      host.querySelector('.ow-list').insertAdjacentElement('afterend', subsEl);
      host.querySelectorAll('input.' + cls).forEach(function (c) { c.onchange = function () { pick(c.value, c.checked); count(); changed(); }; });
      host.querySelectorAll('.ow-all').forEach(function (b) { b.onclick = function () {
        var on = b.getAttribute('data-all') === '1';
        list.people.forEach(function (p) { pick(p.id, on); });
        sync();
      }; });
      count();
      return true;
    }
    function count() {
      var c = host.querySelector('.ow-count'); if (!c) return;
      var n = res.recipients().length, all = list.people.length;
      c.textContent = n === all ? (all === 1 ? '1 bandmate' : 'All ' + all + ' bandmates') : n + ' of ' + all;
      askSubs();
    }
    var askSubs = api.subAsk(subsEl, {
      subs: function () { return o.gig && !waiting ? list.people.filter(function (p) { return p.guest && !ticked[p.id]; }) : []; },
      tell: function (id) {
        pick(id, true); sync();
        var box = Array.prototype.find.call(host.querySelectorAll('input.' + cls), function (c) { return c.value === id; });
        if (box) box.focus({ preventScroll: true });   // the tapped button is gone: a screen reader lands on the ticked name
      }
    });
    var res = {
      waiting: function () { return waiting && list.people.some(function (p) { return p.guest; }); },
      recipients: function () { return Array.prototype.map.call(host.querySelectorAll('input.' + cls + ':checked'), function (c) { return c.value; }); },
      havePeople: function () { return list.people.length > 0; }
    };
    waiting = !!(o.gig && o.last && o.last.id);
    draw();
    if (waiting) api.recall({ last: o.last, copy: o.copy, gigId: o.gig,
      got: function (t) { told = t; list.people.forEach(function (p) { if (!touched[p.id]) ticked[p.id] = start(p); }); sync(); },
      ready: function () { waiting = false; count(); changed(); } });
    // Redraw when the roster changes while the sheet is open (it arrives late, or someone joins from the invite).
    try {
      var st = g('_ootChatStore') && g('_ootChatStore')();
      if (st && st.listen) {
        var off = st.listen(function () {
          if (!host.isConnected) { try { off(); } catch (e) {} return; }
          if (draw()) changed();
        });
      }
    } catch (e) {}
    return res;
  };

  // Add to rehearsals / setlists ───────────────────────────────────────────────────────────────────────────────────
  /**
   * The tick-one-or-more sheet over Song details. Nothing is written until the button; ×, Back and tapping outside
   * cancel. o: { kind: 'setlist' | 'rehearsal', title, rows: [{ label, sub, has }], none, extraHtml, hint, note(n), allIn,
   * cueSel (an input in extraHtml: while it has text, "Already in" rows can be ticked to change only the cue), add(rows, sheet) }.
   */
  api.multiAdd = function (o) {
    var old = document.getElementById('oot-song-pick'); if (old) old.remove();
    var ov = document.createElement('div'); ov.id = 'oot-song-pick'; ov.className = 'oot-sheet-ov'; ov.setAttribute('data-kind', o.kind);
    var rows = o.rows || [];
    var on = rows.map(function () { return false; });
    var closeBtn = g('_ootCloseBtn') ? g('_ootCloseBtn')('sp-close') : '<button type="button" class="sp-close" aria-label="Close">×</button>';
    var list = !rows.length ? '<div class="onb-muted" style="margin:10px 0">' + esc(o.none) + '</div>'
      : '<div class="sp-hint">' + esc(o.hint || (o.kind === 'setlist' ? 'Check one or more setlists' : 'Check one or more rehearsals')) + '</div>' +
        '<div class="sp-list" role="group" aria-label="' + (o.kind === 'setlist' ? 'Setlists' : 'Rehearsals') + '">' + rows.map(function (r, i) {
          return '<button type="button" role="checkbox" aria-checked="false" class="sp-row sp-tick" data-i="' + i + '"' + (r.has ? ' disabled aria-disabled="true"' : '') + '>' +
            '<span class="sp-box" aria-hidden="true">✓</span><span class="sp-txt"><b>' + esc(r.label) + '</b>' + (r.sub ? '<span>' + esc(r.sub) + '</span>' : '') + '</span>' +
            (r.has ? '<span class="sp-in">Already in</span>' : '') + '</button>';
        }).join('') + '</div>';
    ov.innerHTML = '<div class="onb-card oot-sheet-card"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">' + esc(o.title) + '</div>' + closeBtn + '</div>' +
      list + (rows.length ? (o.extraHtml || '') + '<div class="sp-note onb-muted"></div><button type="button" class="onb-btn sp-add" disabled>' + esc(addButton(o.kind, 0)) + '</button>' : '') + '</div>';
    document.body.appendChild(ov); ov.style.display = 'flex';
    var close = function () { ov.remove(); };
    ov.querySelector('.sp-close').onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    if (!rows.length) return ov;
    var add = ov.querySelector('.sp-add'), note = ov.querySelector('.sp-note');
    var chosen = function () { return rows.filter(function (r, i) { return on[i]; }); };
    var cueEl = o.cueSel ? ov.querySelector(o.cueSel) : null;
    var cueTyped = function () { return !!(cueEl && String(cueEl.value || '').trim()); };
    var refresh = function () {
      // "Already in" rows: tickable only while a cue is typed (then ticking one changes its cue).
      var cue = cueTyped();
      ov.querySelectorAll('button.sp-tick').forEach(function (btn) {
        var i = +btn.getAttribute('data-i'); if (!rows[i].has) return;
        if (!cue && on[i]) { on[i] = false; btn.setAttribute('aria-checked', 'false'); btn.classList.remove('sel'); }
        btn.disabled = !cue; if (cue) btn.removeAttribute('aria-disabled'); else btn.setAttribute('aria-disabled', 'true');
        var tag = btn.querySelector('.sp-in'); if (tag) tag.textContent = cue ? 'Already in · cue' : 'Already in';
      });
      var picked = chosen(), n = picked.length;
      add.textContent = addButton(o.kind, n, n > 0 && picked.every(function (r) { return r.has; })); add.disabled = !n;
      var free = rows.filter(function (r) { return !r.has; }).length;
      note.textContent = !free && !n ? (o.allIn || '') : (n && o.note ? o.note(n) : '');
    };
    if (cueEl) cueEl.addEventListener('input', refresh);
    ov.querySelectorAll('button.sp-tick').forEach(function (btn) {
      btn.onclick = function () {
        if (btn.disabled) return;
        var i = +btn.getAttribute('data-i'); on[i] = !on[i];
        btn.setAttribute('aria-checked', String(on[i])); btn.classList.toggle('sel', on[i]);
        refresh();
      };
    });
    refresh();
    var done = false;
    add.onclick = function () {
      if (done || add.disabled) return;
      var picked = chosen(); if (!picked.length) return;
      done = true; add.disabled = true;
      close(); o.add(picked, ov);
    };
    return ov;
  };

  /** Song details → ＋ Setlist. */
  api.addSongToSetlist = function (s) {
    var today = g('_ootTodayIso')(), events = g('events') || [];
    var gigOf = function (sl) { return sl.linkedGigId ? events.find(function (e) { return String(e.id) === String(sl.linkedGigId); }) : null; };
    var list = (g('sets') || []).slice().sort(function (a, b) {
      var ga = gigOf(a), gb = gigOf(b);
      var da = ga && ga.date >= today ? ga.date : '9999', db = gb && gb.date >= today ? gb.date : '9999';
      return da.localeCompare(db) || String(a.name).localeCompare(String(b.name));
    });
    var rows = list.map(function (sl) {
      var gg = gigOf(sl), has = (sl.songs || []).some(function (r) { return r && !r.divider && (String(r.libId) === String(s.id) || String(r.t).toLowerCase() === String(s.title).toLowerCase()); });
      return { sl: sl, label: sl.name, sub: gg ? (gg.title || 'Gig') + ' · ' + g('_ootNoticeDate')(gg.date) : 'Not linked to a gig', has: has };
    });
    return api.multiAdd({ kind: 'setlist', title: 'Add ' + s.title + ' to a setlist', rows: rows, none: 'No setlists yet. Make one in Setlists first.',
      allIn: s.title + ' is already in every setlist.',
      note: function (n) { return n === 1 ? 'Goes at the end of the setlist.' : 'Goes at the end of each setlist.'; },
      add: function (picked) {
        var det = (g('songDetails') || {})[String(s.id)] || {};
        var names = [], writes = picked.map(function (r, i) {
          var sl = JSON.parse(JSON.stringify(r.sl));
          sl.songs = (sl.songs || []).concat([{ id: 'r' + Date.now().toString(36) + i, t: s.title, d: det.dur || s.dur || '', k: det.key || s.key || '', n: '', libId: String(s.id) }]);
          var setName = g('_ootLastSetName')(sl);
          names.push(sl.name + (setName ? ' · ' + setName : ''));
          return g('saveSet')(sl);
        });
        g('_ootAfterWrite')(Promise.all(writes), function () { g('toast')('Added to ' + joinPlaces(names), { tone: 'success' }); });
      } });
  };

  /** Song details → ＋ Rehearsal (upcoming rehearsals; the cue goes on every ticked one). */
  api.addSongToRehearsal = function (s) {
    var today = g('_ootTodayIso')(), nd = g('_ootNoticeDate'), getAgenda = g('_getAgenda');
    var canceled = function (e) { try { return W.OOT_EVENT_CANCEL ? W.OOT_EVENT_CANCEL.evCanceled(e) : !!e.canceled; } catch (x) { return !!e.canceled; } };
    var rehs = (g('events') || []).filter(function (e) { return e.type === 'rehearsal' && e.date >= today && !canceled(e); }).sort(function (a, b) { return a.date.localeCompare(b.date); });
    var place = function (e) { var t = String(e.title || '').trim(); return (t && t.toLowerCase() !== 'rehearsal' ? t + ' · ' : '') + nd(e.date); };
    var rows = rehs.map(function (e) {
      var ag = getAgenda(e.id) || {};
      var has = (ag.songs || []).some(function (t) { return String(t).toLowerCase() === String(s.title).toLowerCase(); });
      return { ev: e, label: (e.title || 'Rehearsal') + ' · ' + nd(e.date), sub: e.note || '', has: has };
    });
    return api.multiAdd({ kind: 'rehearsal', title: 'Add ' + s.title + ' to a rehearsal', rows: rows, none: 'No rehearsal coming up. Book one on the Calendar first.',
      allIn: s.title + ' is already on every upcoming rehearsal. Type a cue to change it there.',
      cueSel: '.sp-cue',
      extraHtml: '<label class="onb-label">Cue for ' + (rows.length === 1 ? 'this rehearsal' : 'these rehearsals') + ' (optional)<input class="onb-input sp-cue" maxlength="140" placeholder="e.g. Work on the ending"></label>',
      add: function (picked, sheet) {
        var c = sheet.querySelector('.sp-cue'), cue = c ? String(c.value || '').trim() : '';
        var writes = picked.map(function (r) {
          var ag = JSON.parse(JSON.stringify(getAgenda(r.ev.id) || {})); ag.cues = ag.cues || {}; ag.songs = ag.songs || [];
          if (!r.has) ag.songs.push(s.title);
          if (cue) ag.cues[s.title] = cue;
          return g('_ootBandWrite')(function () { return g('_ootBandScopedCollection')('agendas').doc(String(r.ev.id)).set(ag, { merge: true }); }, 'rehearsal');
        });
        var added = picked.filter(function (r) { return !r.has; }).map(function (r) { return place(r.ev); });
        var cued = picked.filter(function (r) { return r.has; }).map(function (r) { return place(r.ev); });
        var msg = (added.length ? 'Added to ' + joinPlaces(added) : '') + (cued.length ? (added.length ? '; cue updated on ' : 'Cue updated on ') + joinPlaces(cued) : '') + (cue ? ' — “' + cue + '”' : '');
        g('_ootAfterWrite')(Promise.all(writes), function () { g('toast')(msg, { tone: 'success' }); });
      } });
  };
})(typeof window !== 'undefined' ? window : this);
