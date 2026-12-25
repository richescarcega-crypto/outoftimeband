/**
 * OOT_SETLIST_PERMS — "Who can change setlists", a band setting (SETLIST-MEMBER-EDIT, Dec 14).
 *
 * Rich: "Limit creation of setlist, deletion, reorder and all that stuff to the admin… in other bands maybe they do want
 * that so can we have some kind of toggle that toggles between admin and all."
 *
 *   bands/{bandId}.setlistEdit   'admins'   (or missing: every new and existing band) — owners and admins make, rename,
 *                                           reorder, add and remove songs and breaks, link a gig and delete setlists.
 *                                'everyone' — musicians do too (deleting only the setlists they made). Guests never.
 *
 * Everyone can always open a setlist, share it and use the printable setlist. Only owners and admins publish (unchanged).
 * Enforced by firestore.rules (setlistsOpenToAll); js/oot-band-access.js can(…, band) mirrors it for the screens.
 *
 * Here: the live listener on the band record (so a musician's phone follows a change at once), the setting's sheet
 * (Setlists ⋮ and Mates ⋮ → Who can change setlists, owners and admins), the menu row for it, and the polite note when
 * someone who can't change setlists reaches an edit path. Uses index.html's globals (db, ME, _ootSetlistStore, _ootCan,
 * _ootApplyCan, toast, …). Look: css/oot-setlist-perms.css.
 */
(function (root) {
  'use strict';
  var W = root;
  function g(name) { return W[name]; }
  function A() { return W.OOT_BAND_ACCESS; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var ADMINS = 'admins', EVERYONE = 'everyone';
  var LABEL = { admins: 'Owners and admins', everyone: 'Everyone in the band' };
  var SUB = {
    admins: 'Musicians and guests can\'t change setlists',
    everyone: 'Musicians make and change setlists too (not guests)'
  };
  var HELP = 'Everyone can always open setlists, share them and use Stage mode and the printable setlist.';

  // The band on screen: its setting, and which band and listener generation it belongs to.
  var state = { value: ADMINS, loaded: false, gen: -1, bandId: '' };

  function value() { return state.value; }
  function band() { return { setlistEdit: state.value }; }
  function bandName() { try { return g('_ootBandName')(); } catch (e) { return 'this band'; } }
  function isBandMode() { try { return !!g('_ootIsBandMode')(); } catch (e) { return false; } }
  function isLeader() { try { return !!g('_ootIsBandAdmin')(); } catch (e) { return false; } }

  /** May I change setlists in the band on screen? (Outside a band, r968: yes; the rules decide.) */
  function canEdit() {
    if (!isBandMode()) return true;
    try { return !!g('_ootCan')('setlist.update'); } catch (e) { return true; }
  }
  /** The one line someone sees when they reach an edit path they can't use. */
  function note() { return 'Only owners and admins can change setlists in ' + bandName() + '.'; }
  /** Call first in every setlist edit path: true (and the note) when I can't change setlists. */
  function blocked() {
    if (canEdit()) return false;
    try { g('toast')(note(), { tone: 'info', duration: 5000 }); } catch (e) {}
    return true;
  }

  function session() { try { return g('_ootSetlistStore')().session(); } catch (e) { return null; } }

  // ── Live: the band record ─────────────────────────────────────────────────────────────────────────────────────
  /** Listen to bands/{bandId} for the setting; called with the band's other listeners (after a band switch too). */
  function listen() {
    if (!isBandMode()) return;
    var gen = g('_ootBandListenerGen');
    if (state.gen === gen) return;
    state.gen = gen; state.value = ADMINS; state.loaded = false; state.bandId = '';
    var st; try { st = g('_ootSetlistStore')(); } catch (e) { return; }
    st.ready.then(function (s) {
      if (gen !== g('_ootBandListenerGen')) return;
      state.bandId = st.bandId;
      if (s && s.band) apply(A().setlistEditOf(s.band), true);
      var unsub = g('db').doc('bands/' + st.bandId).onSnapshot(function (snap) {
        if (gen !== g('_ootBandListenerGen')) return;
        var d = snap.exists ? (snap.data() || {}) : {};
        apply(A().setlistEditOf(d), !state.loaded);
        state.loaded = true;
      }, function () {});
      try { g('_ootBandListenerUnsubs').push(unsub); } catch (e) {}
    }, function () {});
  }

  /** A new value from the band record: the screens follow at once. `quiet`: the first read, no note. */
  function apply(v, quiet) {
    var before = state.value, couldEdit = canEdit();
    state.value = v === EVERYONE ? EVERYONE : ADMINS;
    var s = session(); if (s && s.setBand) s.setBand(band());
    if (before === state.value && !quiet) return;
    try { g('_ootApplyCan')(); } catch (e) {}
    var can = canEdit();
    if (can !== couldEdit) {
      // A ⋮ sheet, the song picker or the new-setlist form opened under the old setting would offer the wrong things.
      ['setlist-expanded-action-backdrop', 'setlists-action-backdrop', 'setlist-remove-song-backdrop'].forEach(function (id) { var e = document.getElementById(id); if (e) e.remove(); });
      if (!can) {
        try { if (document.getElementById('song-picker').style.display === 'flex') g('hidePicker')(); } catch (e) {}
        try { g('closeR636SetlistCreateModal')(); } catch (e) {}
        var pick = document.querySelector('#oot-song-pick[data-kind="setlist"]'); if (pick) pick.remove();
        // In the setlist editor: back to the list, where the setlist stays open to read.
        try { if (W.setsViewState === 'edit' && W.aSL != null) { var id = W.aSL; g('clEd')(); W._expandedSetlistId = String(id); g('rSets')(); } } catch (e) {}
      }
      if (!quiet && !isLeader()) {
        try { g('toast')(can ? 'You can now make and change setlists in ' + bandName() + '.' : note(), { tone: 'info', duration: 6000 }); } catch (e) {}
      }
    }
    try { g('_ootRerenderSetlists')(); } catch (e) {}
    var open = document.getElementById('oot-sl-perms'); if (open) draw(open);
  }

  // ── The setting's sheet ───────────────────────────────────────────────────────────────────────────────────────
  function draw(ov) {
    var v = state.value, leader = isLeader();
    var closeBtn = g('_ootCloseBtn') ? g('_ootCloseBtn')('slp-close', 'Close Who can change setlists') : '<button type="button" class="oot-x slp-close" aria-label="Close">×</button>';
    ov.innerHTML = '<div class="onb-card oot-sheet-card slp-card" role="dialog" aria-modal="true" aria-labelledby="slp-title">' +
      '<div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" id="slp-title" style="flex:1;margin:0">Who can change setlists</div>' + closeBtn + '</div>' +
      '<div class="slp-band">' + esc(bandName()) + '</div>' +
      '<div class="slp-list" role="radiogroup" aria-labelledby="slp-title">' + [ADMINS, EVERYONE].map(function (k) {
        var on = k === v;
        return '<button type="button" role="radio" class="slp-opt" data-v="' + k + '" aria-checked="' + on + '"' + (leader ? '' : ' disabled') + '>' +
          '<span class="slp-mark" aria-hidden="true">✓</span><span class="slp-txt"><b>' + esc(LABEL[k]) + '</b><span>' + esc(SUB[k]) + '</span></span></button>';
      }).join('') + '</div>' +
      '<div class="slp-help">' + esc(HELP) + '</div></div>';
    ov.querySelector('.slp-close').onclick = function () { ov.remove(); };
    ov.querySelectorAll('.slp-opt').forEach(function (b) {
      b.onclick = function () {
        var next = b.getAttribute('data-v');
        if (!leader || next === state.value || ov.getAttribute('data-saving') === '1') return;
        save(ov, next);
      };
    });
  }
  function save(ov, next) {
    var s = session();
    ov.setAttribute('data-saving', '1');
    ov.querySelectorAll('.slp-opt').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-v') === next)); });
    var done = function () { ov.removeAttribute('data-saving'); };
    var write = s && s.setSetlistEdit ? s.setSetlistEdit(next) : Promise.reject(Object.assign(new Error('no band'), { code: 'unavailable' }));
    write.then(function () {
      done(); apply(next);
      g('toast')(next === EVERYONE ? 'Saved — everyone in the band can change setlists.' : 'Saved — only owners and admins can change setlists.', { tone: 'success' });
    }, function (err) {
      done(); draw(ov);
      try { g('_ootBandWriteFailed')(err, 'setting'); } catch (e) {}
    });
  }
  /** Open the sheet (owners and admins; anyone else gets the note). */
  function open() {
    if (!isLeader()) { blocked(); return; }
    var ov = document.getElementById('oot-sl-perms');
    if (!ov) { ov = document.createElement('div'); ov.id = 'oot-sl-perms'; ov.className = 'oot-sheet-ov'; document.body.appendChild(ov); }
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    draw(ov); ov.style.display = 'flex';
    // A fresh read: the sheet shows the band's setting even before the listener's first answer.
    var s = session();
    if (s && s.band && !state.loaded) { state.value = A().setlistEditOf(s.band); draw(ov); }
  }

  /** The ⋮ row's sub-line: what it's set to now. */
  function rowSub() { return 'Now: ' + LABEL[state.value]; }

  /** A muted line at the foot of a setlist ⋮ sheet for someone who can't change setlists. */
  function sheetNote() {
    var d = document.createElement('div'); d.className = 'slp-sheet-note'; d.setAttribute('role', 'note');
    d.textContent = note();
    return d;
  }

  W.OOT_SETLIST_PERMS = {
    ADMINS: ADMINS, EVERYONE: EVERYONE, LABEL: LABEL, SUB: SUB, HELP: HELP,
    value: value, band: band, canEdit: canEdit, blocked: blocked, note: note,
    listen: listen, apply: apply, open: open, rowSub: rowSub, sheetNote: sheetNote
  };
})(typeof self !== 'undefined' ? self : this);
