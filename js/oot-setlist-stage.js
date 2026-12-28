/**
 * OOT_SETLIST_STAGE — Stage mode, on the setlist itself (the bandleader, Dec 27: "did you set up a set list for a gig and
 * then on gig night you go to that setlist you bring it up and you select stage mode that's what makes sense to me").
 *
 *  - row(foot, setlist, songs): the small Stage button at the bottom right of an open setlist's header (.sl-foot), and under
 *    the song count, for whoever edits lyrics, how many songs still need their lyrics set to scroll (none left: no words).
 *    The button never waits for that.
 *  - Tapping the count lists those songs; each goes to its own setup (OOT_LYRICS.openTiming).
 *
 * What counts: a song that has words to sing and no timing, or a timing the words have since outgrown. A song with no lyrics,
 * or an instrumental, isn't counted. Unknown (still loading, no signal, one song that didn't answer): no count.
 *
 * Uses (globals): library, _ootOpenStageMode, _ootIsBandMode, _ootCan, _ootCloseBtn, OOT_LYRICS. Look: css/oot-song-page.css.
 */
(function () {
  'use strict';
  var W = window, D = document;
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function canSet() { try { return W._ootIsBandMode() && W._ootCan('library.create'); } catch (e) { return false; } }
  function libSong(id) { return (W.library || []).find(function (x) { return String(x.id) === String(id); }) || null; }
  function idsOf(songs) {
    var out = [];
    (songs || []).forEach(function (x) { if (x && !x.divider && x.libId != null && x.libId !== '' && libSong(x.libId) && out.indexOf(String(x.libId)) < 0) out.push(String(x.libId)); });
    return out;
  }
  function needs(doc) { var L = W.OOT_LYRICS; return !!(doc && L.summary(doc.parts).lines && !L.timingFor(doc)); }

  /** say(ids that need it, what each song has); never called when that isn't known. ask: see OOT_LYRICS.known. */
  function find(ids, ask, say) {
    var L = W.OOT_LYRICS;
    if (!L || !L.known || !ids.length || navigator.onLine === false) return;
    L.known(ids, ask).then(function (docs) { var by = {}; ids.forEach(function (id, i) { by[id] = docs[i]; }); say(ids.filter(function (id) { return needs(by[id]); }), by); }, function () {});
  }

  /** The songs Stage mode plays (_ootOpenStageMode): the version that was sent, or the working draft before the first one.
   *  known: false while the sent versions are still loading. */
  function plays(setlist, songs) {
    var pub = ((W._ootPubs || {})[String(setlist.id)] || [])[0] || null;
    return { songs: pub ? pub.songs || [] : songs || [], known: !!pub || !W._ootPubsLive || W._ootPubsLive.state === 'ready' };
  }
  var was = {};   // setlist id → its last count
  /** songs: what this phone shows of the setlist; null while the sent setlist is on its way: the button is in its place, dimmed, under
   *  the header's own "Loading…". */
  function row(foot, setlist, songs) {
    var wait = !songs, p = plays(setlist, songs || setlist.songs);
    if (!p.songs.some(function (x) { return x && !x.divider; })) return;   // an empty setlist has nothing to play
    var r = el('div', 'sl-stage'), go = el('button', 'sl-stage-go');
    go.type = 'button'; go.setAttribute('aria-label', 'Stage mode');
    go.innerHTML = '<svg width="8" height="10" viewBox="0 0 8 10" fill="currentColor" aria-hidden="true" focusable="false"><path d="M1 1.1v7.8c0 .5.5.7.9.5l5.7-3.9c.3-.2.3-.7 0-.9L1.9.6C1.5.4 1 .6 1 1.1z"/></svg><span>Stage</span>';
    go.onclick = function () { W._ootOpenStageMode(setlist); }; go.disabled = wait;
    r.onclick = function (e) { e.stopPropagation(); };   // the header around it closes the setlist
    r.appendChild(go); foot.appendChild(r);
    if (wait || !p.known || !canSet()) return;
    var ids = idsOf(p.songs);
    r._ootCheck = function () { find(ids, false, function (left, by) { was[setlist.id] = { ids: ids.join(), left: left, by: by }; count(r, left, ids, by); }); };
    r._ootIds = ids;
    // Drawn again (the list redraws often): the count it had, straight away, so the header doesn't shrink and grow.
    var w = was[setlist.id];
    if (w && w.ids === ids.join() && navigator.onLine !== false) count(r, w.left.filter(function (id) { var d = W.OOT_LYRICS.cached(id); return d === undefined || needs(d); }), ids, w.by);
    r._ootCheck();
  }
  /** The line under the song count, level with the button: how many songs are left. None left, or nobody knows: no words, and no element. */
  function count(r, left, ids, by) {
    var foot = r.parentNode, old = foot.querySelector('.sl-stage-say'), n = left.length;
    foot.classList.toggle('noted', n > 0);
    if (!n) { if (old) old.remove(); return; }
    var now = el('button', 'sl-stage-say sl-stage-need'); now.type = 'button';
    now.appendChild(el('b', '', n + (n === 1 ? ' song' : ' songs')));
    now.appendChild(D.createTextNode(' not set to scroll yet'));
    now.onclick = function (e) { e.stopPropagation(); list(left, ids, by); };
    if (old && old.className === now.className && old.textContent === now.textContent) { old.onclick = now.onclick; return; }
    if (old) old.replaceWith(now); else foot.querySelector('.sl-left').appendChild(now);
  }

  // ── The songs that still need it ──────────────────────────────────────────────────────────────────────────
  function list(left, ids, by) {
    var was = D.getElementById('oot-scrollset'); if (was) was.remove();
    var ov = el('div', 'oot-sheet-ov'), card = el('div', 'onb-card oot-sheet-card'), head = el('div'), body = el('div', 'ss-list');
    ov.id = 'oot-scrollset'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Set lyrics to scroll');
    head.appendChild(el('div', 'onb-brand', 'Set lyrics to scroll')); head.insertAdjacentHTML('beforeend', W._ootCloseBtn('ss-close', 'Close'));
    card.appendChild(head); card.appendChild(el('p', 'ss-say')); card.appendChild(body); ov.appendChild(card);
    var shut = function () { ov.remove(); };
    head.querySelector('.ss-close').onclick = shut; ov.onclick = function (e) { if (e.target === ov) shut(); };
    ov._ootDraw = function () {
      var L = W.OOT_LYRICS, open = 0; body.textContent = '';
      left.forEach(function (id) {
        var s = libSong(id); if (!s) return;
        var now = L.cached(id), doc = now !== undefined ? now : by[id], still = needs(doc); if (still) open++;
        var b = el('button', 'ss-song' + (still ? '' : ' done')), t = el('span', 'ss-t'); b.type = 'button'; b.setAttribute('data-id', id);
        t.appendChild(el('b', '', s.title)); if (s.artist) t.appendChild(el('small', '', s.artist));
        if (still && doc.timing) t.appendChild(el('small', 'ss-why', 'The lyrics changed. Tap along again'));
        b.appendChild(t); b.appendChild(el('span', 'ss-go', still ? '›' : '✓ Done'));
        b.onclick = function () { L.openTiming(s); };
        body.appendChild(b);
      });
      card.querySelector('.ss-say').textContent = open ? 'Tap a song, then tap along with it once. After that its lyrics scroll by themselves in Stage mode.' : 'All done. Every song with lyrics scrolls by itself in Stage mode.';
    };
    ov._ootDraw(); D.body.appendChild(ov);
    // A bandmate may have done one since this phone looked: check again, and show what is left.
    find(left, true, function () { if (!ov.isConnected) return; ov._ootDraw(); again(); });
  }
  function again() { Array.prototype.forEach.call(D.querySelectorAll('.sl-stage'), function (r) { if (r._ootCheck) r._ootCheck(); }); }
  /** A song's lyrics or timing were saved on this phone. */
  function changed() { again(); var ov = D.getElementById('oot-scrollset'); if (ov) ov._ootDraw(); }
  W.addEventListener('online', again);
  W.addEventListener('offline', function () { Array.prototype.forEach.call(D.querySelectorAll('.sl-stage'), function (r) { if (r._ootIds) count(r, [], r._ootIds); }); });

  W.OOT_SETLIST_STAGE = { row: row, changed: changed, needs: needs };
})();
