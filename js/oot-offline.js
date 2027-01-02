/**
 * OOT_OFFLINE (OFFLINE-SHOW: SHOW-1, COM-4; phase 0 of the on-stage lyrics plan). The gig works with no signal.
 *
 *  - start(db), called right after Firestore is created and before any read: turns on Firestore's copy on this device
 *    (every tab shares it), so a reload with no signal opens what was last loaded: gigs, setlists, songs, notes. Edits
 *    made with no signal wait on the device and are sent when the signal is back, even after a reload.
 *  - It first clears that copy when this device signed out, or left, was removed from or deleted a band, or deleted
 *    its account, so nothing of a band stays for someone no longer in it (the flags those paths already leave behind).
 *  - registerShell(): the app's one service worker (OneSignalSDKWorker.js, which imports oot-offline-sw.js) keeps
 *    the app's own files so the page itself opens with no signal. Network first, so an update is never held back.
 *  - status(): what the device has saved for the next gig, for the plain lines in Stage mode and the show view.
 *  - Offline note: a slim line at the top while there's no signal, "No signal · showing what's saved on this
 *    phone"; it goes when the signal is back.
 */
(function (root) {
  'use strict';
  var WIPE = 'oot_offline_wipe';
  var READY = 'oot_offline_ready';     // { uid, bandId, gigId, at }: the next gig's setlist and details were saved
  var SYNCED = 'oot_synced_';          // + bandId: when this band's data last came from the server
  var GONE_FLAGS = ['oot-left-band', 'oot-account-deleted', 'oot-band-gone'];   // sessionStorage, set before those reloads
  var state = { persist: 'off' };      // off | on | memory (this browser can't keep a copy) | wiped

  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function ss(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }

  /** Device word for the plain lines: tablets read "tablet", everything else "phone". */
  function device() {
    try {
      var w = Math.max(Math.min(screen.width || 0, screen.height || 0), Math.min(root.innerWidth || 0, root.innerHeight || 0));
      if (w >= 600 || /iPad|Tablet/i.test(navigator.userAgent || '') || (/Macintosh/.test(navigator.userAgent || '') && navigator.maxTouchPoints > 1)) return 'tablet';
    } catch (e) {}
    return 'phone';
  }

  /** Signed out (flag), or a band left / removed / deleted, or the account deleted (each leaves a note for the next
   *  start). A note is acted on once: it can stay in this tab until its message is shown. */
  function goneNote() { return GONE_FLAGS.map(function (k) { return ss(k) ? k + '=' + ss(k) : ''; }).join('|').replace(/^\|+$/, ''); }
  function needsWipe() {
    if (ls(WIPE)) return true;
    var g = goneNote();
    return !!g.replace(/\|/g, '') && ss('oot_offline_wiped_for') !== g;
  }
  /** Deletes Firestore's copy on this device (before Firestore opens it: the open waits for the delete). */
  function wipe(projectId) {
    ls(WIPE, null); ls(READY, null);
    try { sessionStorage.setItem('oot_offline_wiped_for', goneNote()); } catch (e) {}
    try { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(SYNCED) === 0) localStorage.removeItem(k); }); } catch (e) {}
    try { if (root.indexedDB && projectId) root.indexedDB.deleteDatabase('firestore/[DEFAULT]/' + projectId + '/main'); } catch (e) {}
    try { if (root.caches) { root.caches.delete('oot-shell-v1'); root.caches.delete('oot-home-v1'); } } catch (e) {}
    state.persist = 'wiped';
  }

  function start(db) {
    if (!db) return;
    var projectId = '';
    try { projectId = db.app.options.projectId; } catch (e) {}
    if (needsWipe()) wipe(projectId);
    // DB-CRASH: this copy just lost the phone's saved data to another open copy of the app. Taking it back would stop that
    // one in turn, and so on. This one runs from the network until it's next opened.
    if (root.OOT_DB_GUARD && root.OOT_DB_GUARD.noCopy) state.persist = 'memory';
    else try {
      // One tab keeps the copy (no tab sharing). Shared tabs made a reopened app wait 3 to 5 seconds for the closed
      // one's turn before anything came from the server. A second open tab of the app can't have the copy: it carries
      // on from the network only, as private browsing or an old browser does.
      db.enablePersistence({ synchronizeTabs: false }).then(function () { state.persist = 'on'; }, function (err) {
        state.persist = 'memory';
        try { console.warn('[offline] no copy on this device' + (err && err.code === 'failed-precondition' ? ' (the app is open in another tab)' : '') + ':', err && err.code); } catch (e) {}
      });
      state.persist = 'on';
    } catch (e) { state.persist = 'memory'; }
    note();
    root.addEventListener('online', note);
    root.addEventListener('offline', note);
    if (root.document && document.readyState === 'loading') document.addEventListener('DOMContentLoaded', note);
    registerShell();
  }

  /** The service worker that keeps the app's own files. Leaves OneSignal's registration (the same file) as it is. */
  function registerShell() {
    var sw = root.navigator && navigator.serviceWorker;
    if (!sw || !/^https?:$/.test(location.protocol) || root.OOT_NO_OFFLINE_SHELL) return;
    var go = function () {
      var scope = new URL('./', location.href).href;   // the app's folder (e.g. /outoftimeband/)
      sw.getRegistration().then(function (reg) {
        // OneSignal's registration of this same file at the app's folder already keeps the app's files: leave it. One
        // anywhere else (e.g. the site root) keeps only pushes, so the app's folder gets its own (pushes stay there).
        var url = reg && ((reg.active || reg.waiting || reg.installing) || {}).scriptURL;
        if (url && reg.scope === scope && /OneSignalSDKWorker\.js/.test(url)) return reg;
        return sw.register('OneSignalSDKWorker.js', { scope: scope });
      }).catch(function (e) { try { console.warn('[offline] app copy not kept:', e && e.message); } catch (x) {} });
    };
    if (document.readyState === 'complete') setTimeout(go, 0); else root.addEventListener('load', function () { setTimeout(go, 0); });
  }

  /** Called by the sign-out path just before it reloads: the next start clears this device's copy. */
  function forgetOnNextStart() { ls(WIPE, '1'); ls(READY, null); }

  function markSynced(bandId) { if (bandId && navigator.onLine !== false) ls(SYNCED + bandId, String(Date.now())); }
  function syncedAt(bandId) { var v = Number(ls(SYNCED + bandId)); return v > 0 ? v : 0; }

  /** Records that the next gig's setlist and details came from the server and are kept on this device. */
  function markReady(o) { if (o && o.bandId && o.gigId && state.persist === 'on') ls(READY, JSON.stringify({ uid: String(o.uid || ''), bandId: String(o.bandId), gigId: String(o.gigId), at: Date.now() })); }
  function ready(o) {
    var r = null; try { r = JSON.parse(ls(READY) || 'null'); } catch (e) {}
    if (!r || !o || String(r.bandId) !== String(o.bandId) || (o.gigId && String(r.gigId) !== String(o.gigId)) || (o.uid != null && String(r.uid) !== String(o.uid))) return null;
    return r;
  }
  function clock(ms) { try { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } }

  /** The plain status line: { online, text, saved } for a gig (bandId, gigId, uid, when: 'tonight' | 'tomorrow' | '').
   *  words (STAGE-TABLET-3): { state, missing } for the setlist's lyrics: 'saved' (every song's current words are here),
   *  'saving', 'gap' (some couldn't be fetched) or 'lost' (the server can't be reached, whatever the phone says). */
  function status(o) {
    var w = (o || {}).words || null, n = (w && w.missing) || 0, songs = n + (n === 1 ? ' song' : ' songs');
    var online = navigator.onLine !== false && !(w && w.state === 'lost');
    var r = ready(o || {});
    var at = syncedAt((o || {}).bandId);
    if (!online && n) return { online: false, saved: false, text: 'No signal \u00b7 the words for ' + songs + ' aren\'t saved on this ' + device() };
    if (!online) return { online: false, saved: !!r, text: 'No signal · ' + (r || at ? 'showing what\'s saved on this ' + device() + (at ? ' (last updated ' + clock(at) + ')' : '') : 'showing what this ' + device() + ' last loaded') };
    if (state.persist !== 'on') return { online: true, saved: false, text: '' };
    var when = (o && o.when) || 'the gig';
    if (w && w.state !== 'saved') return { online: true, saved: false, text: w.state === 'gap' ? 'Not all saved for ' + when + ' \u00b7 ' + songs + (n === 1 ? ' still needs' : ' still need') + ' a signal' : 'Saving for ' + when + '\u2026' };
    if (r && o.gigId) return { online: true, saved: true, text: 'Saved for ' + when + ' · no signal needed' };
    return { online: true, saved: false, text: '' };
  }

  function css() {
    if (document.getElementById('oot-offline-css')) return;
    var s = document.createElement('style'); s.id = 'oot-offline-css';
    // Just above the tab bar (the screen's headers stay readable), one line wide.
    s.textContent = '#oot-offline-note{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(var(--oot-tabs-h,58px) + 8px);z-index:100001;' +
      'width:max-content;max-width:calc(100vw - 24px);box-sizing:border-box;padding:4px 12px;border-radius:999px;background:#3a2a00;color:#ffe08a;border:1px solid #6b5200;' +
      'font:600 12.5px/1.3 "Exo 2",system-ui,sans-serif;text-align:center;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.35)}\n' +
      // The show view's "Saved for tonight · no signal needed" line.
      '#oot-show .sv-saved{margin-top:10px;font-size:12px;line-height:1.4;color:#7fe3bd}body.light #oot-show .sv-saved{color:#04724f}\n' +
      '#oot-show .sv-saved[data-saved="false"]{color:#ffe08a}body.light #oot-show .sv-saved[data-saved="false"]{color:#7a4b00}\n' +
      // Stage mode and the show view say it themselves.
      'body #oot-offline-note:is(:has(~ #oot-stagemode),#oot-stagemode ~ *),body #oot-offline-note:is(:has(~ #oot-show .sv-card),#oot-show:has(.sv-card) ~ *){display:none}';
    document.head.appendChild(s);
  }
  /** On a tablet the line sits under the list in Chat and Setlists, never over the message box (css/oot-tablet.css): it is told which tab is open. */
  var tabEye = null;
  function overList() {
    var el = document.getElementById('oot-offline-note'), on = function (id) { var s = document.getElementById(id); return !!s && s.classList.contains('on'); };
    if (!el) return;
    el.classList.toggle('on-list', on('sc-chat') || on('sc-sets')); el.classList.toggle('on-chat', on('sc-chat'));
    if (tabEye || !root.MutationObserver) return;
    tabEye = new MutationObserver(overList);
    ['sc-chat', 'sc-sets'].forEach(function (id) { var s = document.getElementById(id); if (s) tabEye.observe(s, { attributes: true, attributeFilter: ['class'] }); });
  }
  /** The slim line at the top while there's no signal. */
  function note() {
    if (!root.document || !document.body) return;
    css();
    var el = document.getElementById('oot-offline-note');
    if (navigator.onLine !== false) { if (el) el.remove(); if (tabEye) { tabEye.disconnect(); tabEye = null; } return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'oot-offline-note'; el.setAttribute('role', 'status');
      document.body.appendChild(el); overList();
    }
    try { var tabs = document.getElementById('tabs'); var h = tabs && tabs.offsetParent !== null && !(root.OOT_TABLET && root.OOT_TABLET.side()) ? tabs.getBoundingClientRect().height : 0; el.style.setProperty('--oot-tabs-h', Math.round(h) + 'px'); } catch (e) {}
    el.textContent = 'No signal · showing what\'s saved on this ' + device();
  }

  root.OOT_OFFLINE = { start: start, registerShell: registerShell, forgetOnNextStart: forgetOnNextStart, markSynced: markSynced, syncedAt: syncedAt,
    markReady: markReady, ready: ready, status: status, device: device, _state: state, _needsWipe: needsWipe };
})(typeof self !== 'undefined' ? self : this);
