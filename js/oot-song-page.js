/**
 * OOT_SONG_PAGE — a song's own page (Song details). The bandleader, Dec 27: "when you open up the song detail you see
 * the song detail first ... the song detail would be song name artist length of the song then the other information like
 * beats per minute key then the notes then the links ... everything else should move to the menu" (requests 484, 487).
 *
 * The page: the name and artist in the header, the facts, ＋ Setlist and ＋ Rehearsal ("put that back on the detail page
 * above notes but make the buttons a little smaller"), the notes, then the three links, each with its open button.
 * The ⋮: the band's lyrics and setting them to scroll, practice this song, how lyrics work, find missing details, edit its name or artist, send feedback,
 * delete. Title and Artist boxes show only after "Edit name or artist" (Add new song
 * shows them from the start). The page itself is in index.html (#song-info-modal), its look in css/oot-song-page.css.
 *
 * Uses (globals): library, songDetails, editingSongId, _ootPopMenu, _ootPopRow, _openExternalUrl, _ootSongInfoReturn,
 * _ootAddSongToSetlist, _ootAddSongToRehearsal, _ootSiFindLyrics, _ootSiFindMissing, OOT_LYRICS, OOT_SONG_FIXES.
 */
(function () {
  'use strict';
  var W = window, D = document;

  // ── Every word in the menu, in one place ──────────────────────────────────────────────────────────────────
  // [name, the plain line under it]. "Practice this song" was "Play along" (the bandleader: "play along sounds like if I'm
  // going to be at a gig playing live ... but that's what stage mode is"). The names are still the bandleader's to choose (request 487).
  var WORDS = {
    play:        ['Practice this song', 'Lyrics scroll with the recording'],
    playNoWords: ['Practice this song', 'Needs the lyrics first'],
    playNoLink:  ['Practice this song', 'Add a YouTube link first. Tap to add it'],
    playUnsaved: ['Practice this song', 'You added a link. Tap Save first'],
    playNoLinkView: ['Practice this song', 'This song has no YouTube link yet'],
    edit:        ['Edit lyrics', 'Change the words the band sees'],
    see:         ['See the lyrics', 'The words the band has on stage'],
    seeNone:     ['See the lyrics', 'Nobody has added them yet'],
    add:         ['Add lyrics', 'Paste them in once for everyone'],
    importFile:  ['Import a chord file', 'ChordPro, from Songbook and others'],
    time:        ['Set lyrics to scroll', 'Tap along once, ready for the gig'],
    timeDone:    ['Set lyrics to scroll', 'Done. Tap to redo it'],
    timeStage:   ['Set lyrics to scroll', 'Done for Stage mode only. Tap to redo it'],
    timeAgain:   ['Set lyrics to scroll', 'The lyrics changed. Tap along again'],
    timeNoWords: ['Set lyrics to scroll', 'Needs the lyrics first'],
    checking:    ['Checking for lyrics…', 'This can take a moment on a weak signal'],
    failed:      ['Couldn’t check for lyrics', 'No signal? Tap to try again'],
    how:         ['How lyrics work', ''],
    missing:     ['Find missing details', ''],
    names:       ['Edit name or artist', ''],
    remove:      ['Delete song…', ''],
    lyricsGroup: ['Lyrics', ''], songGroup: ['This song', ''],   // the two groups' headings
    addTo: ['Add to', ''],
    // The two buttons above Notes: [on the button, read aloud].
    setlist: ['+ Setlist', 'Add to setlist'], rehearsal: ['+ Rehearsal', 'Add to rehearsal'],
    recAdd: ['Add another recording', 'Like your own, in Google Drive or Dropbox'],
    recUsed: 'Practice this song plays this one, because the YouTube link is empty.',
    recHint: ['Just for listening.', 'Your own recording? Put it in Google Drive or Dropbox, share it as "Anyone with the link", and paste the link here.'],
    // The link buttons on the page (read aloud, and shown on a long press).
    ytOpen: ['Play on YouTube', ''], ytSearch: ['Look for it on YouTube', ''],
    lyricsOpen: ['Open the lyrics page', ''], lyricsFind: ['Find a lyrics page', ''], practiceOpen: ['Play the other recording', '']
  };

  function svg(d) { return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + d + '</svg>'; }
  var ICON = {
    play: svg('<path d="M4 6h9M4 11h7M4 16h5"/><path d="M14.5 11.5v8l6-4z" fill="currentColor"/>'),
    mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>'),
    clock: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>'),
    file: svg('<path d="M14 3H6v18h12V7zM14 3v4h4M12 11v6M9.5 14.5 12 17l2.5-2.5"/>'),
    look: svg('<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>'),
    pen: svg('<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17z"/>'),
    chat: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
    bin: svg('<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>'),
    out: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'),
    help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.3a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.1-2.5 3.8M12 17v.1"/>'),
    back: svg('<path d="M15 5l-7 7 7 7"/>'), tick: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), home: svg('<path d="M4 11l8-7 8 7v9H4z"/>'),
    listen: svg('<circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z" fill="currentColor"/>')
  };

  function $(id) { return D.getElementById(id); }
  function val(id) { var el = $(id); return el ? String(el.value || '').trim() : ''; }
  function band() { try { return W._ootIsBandMode(); } catch (e) { return false; } }
  function song() { var id = W.editingSongId; return id == null ? null : (W.library || []).find(function (x) { return String(x.id) === String(id); }) || null; }
  function details(s) { return (W.songDetails || {})[String(s.id)] || {}; }
  function canChange() { try { return W._ootSiCanSave(); } catch (e) { return false; } }
  function row(key, icon, cls, fn, o) {
    var w = WORDS[key], it = { label: w[0], sub: w[1], svg: ICON[icon], cls: cls, fn: fn || function () {}, off: !fn };
    Object.keys(o || {}).forEach(function (k) { it[k] = o[k]; });
    return it;
  }

  // ── The band's lyrics for the open song: looked up as the song opens, so ⋮ already knows ───────────────────
  var lyr = { id: null, state: 'checking', doc: null };
  function look(s) {
    var mine = lyr = { id: String(s.id), state: 'checking', doc: null };
    if (!W.OOT_LYRICS || !OOT_LYRICS.look) { mine.state = 'none'; return; }
    OOT_LYRICS.look(s, function (state, doc) { if (lyr !== mine) return; mine.state = state; mine.doc = doc || null; redraw(); });
  }
  /** The lyrics rows: always the same number for one person, so the menu never moves when the answer comes. */
  function lyricRows(s) {
    var rows = answerRows(s);
    return rows.length ? rows.concat([row('how', 'help', 'sd-lyr-item sd-lyr-how', howLyricsWork)]) : rows;
  }
  function answerRows(s) {
    if (lyr.id !== String(s.id)) look(s);
    var L = W.OOT_LYRICS; if (!L || lyr.state === 'none') return [];
    var edit = false; try { edit = W._ootCan ? W._ootCan('library.create') : true; } catch (e) {}
    var c = ' sd-lyr-item', again = function () { var o = song(); if (o) { look(o); redraw(); } };
    if (lyr.state === 'checking') return edit
      ? [row('checking', 'mic', 'sd-lyr-wait' + c), row('playNoWords', 'play', c, null, { sub: ' ' }), row('timeNoWords', 'clock', c, null, { sub: ' ' })]
      : [row('checking', 'mic', 'sd-lyr-wait' + c), row('playNoWords', 'play', c, null, { sub: ' ' })];
    if (lyr.state === 'failed') return edit
      ? [row('failed', 'mic', 'sd-lyr-again' + c, again, { stay: true }), row('playNoWords', 'play', c), row('timeNoWords', 'clock', c)]
      : [row('failed', 'mic', 'sd-lyr-again' + c, again, { stay: true }), row('playNoWords', 'play', c)];
    var doc = lyr.doc;
    if (!doc) return edit
      ? [row('add', 'mic', 'sd-lyr-add' + c, function () { L.openEditor(s); }), W.OOT_CHORDPRO ? row('importFile', 'file', 'sd-lyr-imp' + c, function () { L.openImport(s); }) : null, row('playNoWords', 'play', c)]
      : [row('seeNone', 'mic', c), row('playNoWords', 'play', c)];
    var play = !L.openPlayAlong ? null
      : linkWaits(s) ? row('playUnsaved', 'play', 'sd-lyr-save' + c)
      : L.hasRecording(s) ? row('play', 'play', 'sd-lyr-play' + c, function () { L.openPlayAlong(s); })
      : canChange() ? row('playNoLink', 'play', 'sd-lyr-nolink' + c, function () { toField('si-yt'); })
      : row('playNoLinkView', 'play', c);
    if (!edit) return [play, row('see', 'mic', 'sd-lyr-edit' + c, function () { L.openEditor(s); })];
    var time = row(L.timingFor(doc) ? (forPractice(s, doc) ? 'timeDone' : 'timeStage') : doc.timing ? 'timeAgain' : 'time', 'clock', 'sd-lyr-time' + c, function () { L.openTiming(s); });
    return [row('edit', 'mic', 'sd-lyr-edit' + c, function () { L.openEditor(s); }), time, play];
  }

  function ytOf(u) { try { return W._ootYtIdOf(u) || ''; } catch (e) { return ''; } }
  /** A YouTube link in the boxes that isn't saved yet, and isn't the one Practice plays now. */
  function linkWaits(s) { var id = ytOf(val('si-yt')) || ytOf(val('si-practice')); return !!id && canChange() && id !== W.OOT_LYRICS._ytIdFor(s); }
  /** Were the lyrics tapped along to the recording Practice plays? (Tapped live, or to another recording: Stage mode only.) */
  function forPractice(s, doc) { return !!W.OOT_LYRICS.tappedTo(doc, W.OOT_LYRICS._ytIdFor(s)); }

  // ── How lyrics work ("I don't even understand the difference between stage mode and play along and fix timing") ──────────
  // The four things in the order a band does them. Whoever only reads the lyrics gets the first two said their way.
  var HOW = [
    { head: 'For each song, one time' },
    { n: '1', name: 'Add lyrics', edit: 'Paste in the words.', view: 'Whoever edits the songs pastes in the words.', done: 'lyrics' },
    { n: '2', name: 'Set lyrics to scroll', edit: 'Play the song and tap when each line starts. After that, the lyrics scroll by themselves in every setlist.',
      view: 'Whoever edits the songs taps along once. After that, the lyrics scroll by themselves in every setlist.', done: 'timing', lesson: 'lyrics-timing' },
    { head: 'To learn it' },
    { icon: 'home', name: 'Practice this song', edit: 'Hear the recording while the lyrics scroll. Words off? You can move them all earlier or later.', view: 'Hear the recording while the lyrics scroll.', lesson: 'play-along' },
    { head: 'On gig night' },
    { icon: 'mic', name: 'Stage mode', edit: 'Open your setlist and tap Stage. The lyrics scroll, song after song, while the band plays.', lesson: 'stage-mode' }
  ];
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  /** The lesson, once it is filmed (Help's own list): no button before that. */
  function lesson(id) { var H = W.OOT_HELP, l = null; try { l = H && id ? H.byId(H.TUTORIALS, id) : null; } catch (e) {} return l && l.file ? l : null; }
  function howLyricsWork() {
    var s = song(), old = $('oot-lyrhow'); if (old) old.remove();
    var edit = true; try { edit = W._ootCan ? W._ootCan('library.create') : true; } catch (e) {}
    var doc = s && lyr.id === String(s.id) ? lyr.doc : null, done = { lyrics: !!doc, timing: !!(doc && W.OOT_LYRICS.timingFor(doc)) };
    var ov = el('div', 'oot-sheet-ov'), card = el('div', 'onb-card oot-sheet-card'), top = el('div', 'lh-top'), back = el('button', 'lh-back onb-back');
    ov.id = 'oot-lyrhow'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', WORDS.how[0]);
    back.type = 'button'; back.setAttribute('aria-label', 'Back'); back.innerHTML = ICON.back; back.onclick = function () { ov.remove(); };
    top.appendChild(back); top.appendChild(el('div', 'onb-brand', WORDS.how[0])); card.appendChild(top);
    HOW.forEach(function (x) {
      if (x.head) { card.appendChild(el('h3', 'lh-head', x.head)); return; }
      var r = el('div', 'lh-step'), dot = el('div', 'lh-dot', x.n || ''), t = el('div', 'lh-text'), l = lesson(x.lesson);
      if (x.icon) dot.innerHTML = ICON[x.icon];
      t.appendChild(el('b', '', x.name)); t.appendChild(el('p', '', (!edit && x.view) || x.edit));
      if (x.done && done[x.done]) { var d = el('p', 'lh-done'); d.innerHTML = ICON.tick; d.appendChild(D.createTextNode(x.done === 'timing' && !forPractice(s, doc) ? 'Done for Stage mode, not for Practice' : 'Done for this song')); t.appendChild(d); }
      if (l) {
        var w = el('button', 'lh-watch onb-secondary'); w.type = 'button'; w.setAttribute('data-l', x.lesson); w.innerHTML = '<span aria-hidden="true">▶</span> ';
        w.appendChild(D.createTextNode('Watch the lesson' + (l.len ? ' · ' + l.len : ''))); w.setAttribute('aria-label', 'Watch the lesson: ' + x.name);
        w.onclick = function () { W._ootOpenHelp({ play: x.lesson }); };
        t.appendChild(w);
      }
      r.appendChild(dot); r.appendChild(t); card.appendChild(r);
    });
    ov.appendChild(card); ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    D.body.appendChild(ov); try { back.focus({ preventScroll: true }); } catch (e) {}
  }

  // ── The ⋮ ─────────────────────────────────────────────────────────────────────────────────────────────────
  function sheet() { return D.querySelector('.cal-ev-menu[data-for="song-editor"].song-menu'); }
  function blankLeft() {
    if ($('si-lkone')) return true;   // a lookup already open stays reachable
    try { return W.OOT_SONG_FIXES.blanks({ artist: val('si-artist-edit'), dur: val('si-dur'), bpm: val('si-bpm') === '0' ? '' : val('si-bpm'), lyrics: val('si-lyrics') }).length > 0; } catch (e) { return true; }
  }
  function group(key) { var h = D.createElement('div'); h.className = 'sm-group'; h.setAttribute('role', 'presentation'); h.textContent = WORDS[key][0]; return h; }
  function menu(btn) {
    var s = song(); if (!s) return;
    var leader = false; try { leader = W._ootIsBandAdmin(); } catch (e) {}
    var fb = W._ootFbPopItem ? W._ootFbPopItem() : null;
    if (fb) { fb.svg = ICON.chat; fb.sub = ''; }
    var change = canChange();
    W._ootPopMenu(btn, 'song-editor', lyricRows(s).concat([
      change && blankLeft() && row('missing', 'look', 'sd-findmissing', function () { W._ootSiFindMissing(); }),
      change && row('names', 'pen', 'sd-names', function () { names(true); }),
      fb,
      leader && row('remove', 'bin', 'si-delete-item', function () { var d = $('si-delete-btn'); if (d && d.onclick) d.onclick(); }, { danger: true })
    ]), { title: 'Song options', sub: val('si-title-edit') || s.title, cls: 'song-menu' });
    var m = sheet(); if (!m) return;   // the dots closed it
    var ly = m.querySelector('.sd-lyr-item'), rest = Array.prototype.find.call(m.querySelectorAll('.songs-sheet-btn'), function (b) { return !b.classList.contains('sd-lyr-item'); });
    if (ly) m.insertBefore(group('lyricsGroup'), ly);
    if (rest) m.insertBefore(group('songGroup'), rest);
    var bd = m.closest('.oot-action-backdrop'); if (bd) bd._ootReopen = function () { menu(btn); };   // a screen opened from it closed: built fresh
  }
  /** The answer came while the menu is open: only the lyrics rows change, in place. */
  function redraw() {
    var m = sheet(), s = song(); if (!m || !s) return;
    var old = m.querySelectorAll('.sd-lyr-item'); if (!old.length) return;
    var fresh = lyricRows(s).filter(Boolean).map(function (it) { return W._ootPopRow(it); });
    var bare = function (b) { return b.className.replace(/\s*\boot-find-spot\b/, ''); };
    var same = fresh.length === old.length && fresh.every(function (b, i) { return b.className === bare(old[i]) && b.textContent === old[i].textContent; });
    if (same) return;
    // The row Help is pointing at (Take me there) keeps its ring when the answer redraws it.
    var ringed = Array.prototype.findIndex.call(old, function (b) { return b.classList.contains('oot-find-spot'); });
    if (fresh[ringed]) { fresh[ringed].classList.add('oot-find-spot'); setTimeout(function () { fresh[ringed].classList.remove('oot-find-spot'); }, 2600); }
    fresh.forEach(function (b) { m.insertBefore(b, old[0]); });
    Array.prototype.forEach.call(old, function (b) { b.remove(); });
  }

  // ── The page ──────────────────────────────────────────────────────────────────────────────────────────────
  function toField(id) {
    var el = $(id); if (!el) return;
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (x) {} }
  }
  /** The Title and Artist boxes: there for a new song, and for a saved one after Edit name or artist. */
  function names(show, quiet) {
    var n = $('si-names'); if (!n) return;
    n.hidden = !show;
    if (show && !quiet) { var sb = $('song-info-scroll-body'); if (sb) sb.scrollTop = 0; toField('si-title-edit'); }
  }
  /** ＋ Setlist and ＋ Rehearsal, for whoever may change songs (the setlist one also needs setlist rights: oot-setlist-perms.css). */
  function adds(s) {
    var box = $('si-adds'); if (!box) return;
    box.hidden = !(s && band() && canChange());
    box.querySelector('.si-flabel').textContent = WORDS.addTo[0];
    [['setlist', '.sd-add-setlist', '_ootAddSongToSetlist'], ['rehearsal', '.sd-add-reh', '_ootAddSongToRehearsal']].forEach(function (x) {
      var b = box.querySelector(x[1]);
      b.textContent = WORDS[x[0]][0]; b.setAttribute('aria-label', WORDS[x[0]][1]);
      b.onclick = function () { var o = song(); if (o) W[x[2]](o); };
    });
  }
  function say(b, key) { b.setAttribute('aria-label', WORDS[key][0]); b.title = WORDS[key][0]; }
  /**
   * The second link (songdetails.practice) shows only when there is one: "I could get confused about that I think that's
   * supposed to be our version ... but how does that differ from the YouTube version cuz that's what I do with the YouTube
   * link". Songs saved before hold the same link in both boxes: that is one recording, so it shows once, under YouTube
   * link, its second box stays empty, and what is saved stays until the YouTube link is changed (_ootSiLinksOut, js/oot-app.js).
   */
  var recOpen = false;
  function sameLink(a, b) { if (!a || !b) return false; var x = '', y = ''; try { x = W._ootYtIdOf(a); y = W._ootYtIdOf(b); } catch (e) {} return x ? x === y : a === b; }
  /** Where a link opens, for the line under the box. */
  function place(u) { return /drive\.google\.|docs\.google\./i.test(u) ? 'Google Drive' : /dropbox\./i.test(u) ? 'Dropbox' : /youtu\.?be/i.test(u) ? 'YouTube' : ''; }
  function recording() {
    var f = $('si-rec'), add = $('si-rec-add'), p = $('si-practice'); if (!f || !add || !p) return;
    if (!band()) { f.hidden = false; add.hidden = true; return; }
    f.hidden = !(recOpen || (val('si-practice') && !sameLink(val('si-yt'), val('si-practice'))));
    add.hidden = !f.hidden || !canChange();
    var at = place(val('si-practice'));
    var used = !ytOf(val('si-yt')) && ytOf(val('si-practice'));
    $('si-practice-hint').textContent = val('si-practice') ? (used ? WORDS.recUsed : WORDS.recHint[0]) + (at ? ' Opens in ' + at + '.' : '') : WORDS.recHint[1];
    add.querySelector('b').textContent = WORDS.recAdd[0]; add.querySelector('small').textContent = WORDS.recAdd[1];
  }
  /** Each link's button, from what its box holds now: open it, or (lyrics) look for one. */
  function links(typing) {
    if (typing !== true) recording();   // while a link is being typed, the second box doesn't come and go
    var s = band() ? song() : null, yt = $('si-yt-icon'), ly = D.querySelector('#si-links .sd-lyrics'), pr = D.querySelector('#si-links .sd-practice');
    if (!yt || !ly || !pr) return;
    if (!s) { yt.hidden = ly.hidden = pr.hidden = true; return; }
    var hasYt = !!val('si-yt'), hasLy = !!val('si-lyrics');
    yt.hidden = false; say(yt, hasYt ? 'ytOpen' : 'ytSearch'); yt.setAttribute('data-has', hasYt ? '1' : '0');
    ly.hidden = false; say(ly, hasLy ? 'lyricsOpen' : 'lyricsFind'); ly.setAttribute('data-has', hasLy ? '1' : '0'); ly.innerHTML = hasLy ? ICON.out : ICON.look;
    pr.hidden = !val('si-practice'); say(pr, 'practiceOpen'); if (!pr.firstChild) pr.innerHTML = ICON.listen;
  }
  /** Find missing details filled a box: its link button follows, and a filled name or artist is shown to be checked. */
  function filled(f) { if ((f === 'title' || f === 'artist') && song()) names(true, true); links(); }
  function wire() {
    var yt = $('si-yt-icon'); if (!yt || yt._ootWired) return; yt._ootWired = 1;
    var open = function (url) { var s = song(); if (s) W._openExternalUrl(url, W._ootSongInfoReturn(s)); };
    yt.onclick = function () { var s = song(); if (s) open(val('si-yt') || 'https://www.youtube.com/results?search_query=' + encodeURIComponent(s.title + ' ' + (s.artist || ''))); };
    D.querySelector('#si-links .sd-practice').onclick = function () { open(val('si-practice')); };
    D.querySelector('#si-links .sd-lyrics').onclick = function () {
      var s = song(); if (!s) return;
      if (val('si-lyrics')) open(val('si-lyrics')); else W._ootSiFindLyrics(s, details(s), W._ootSongInfoReturn(s));
    };
    $('si-rec-add').onclick = function () { recOpen = true; links(); toField('si-practice'); };
    ['si-yt', 'si-lyrics', 'si-practice'].forEach(function (id) { $(id).addEventListener('input', function () { links(true); }); $(id).addEventListener('change', function () { recording(); }); });
  }
  /** Add new song, or a saved song: called before the page shows. */
  function mode(add) { names(add || !band(), true); wire(); recOpen = false; links(); adds(add ? null : song()); }
  function opened(s) { recOpen = false; links(); adds(s); look(s); }
  function lyricsChanged(id) { var s = song(); if (s && String(s.id) === String(id)) look(s); }

  W.OOT_SONG_PAGE = { WORDS: WORDS, menu: menu, mode: mode, opened: opened, links: links, names: names, filled: filled, sameLink: sameLink, howLyricsWork: howLyricsWork, lyricsChanged: lyricsChanged };
})();
