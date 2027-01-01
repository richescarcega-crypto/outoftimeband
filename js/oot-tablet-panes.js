/**
 * OOT_TABLET_PANES — what a tablet shows beside a list (TABLET-APP): the open setlist beside Setlists, the open
 * conversation beside Chat. The screens themselves are the app's own: rSets, rEd, openThread and rChat (js/oot-app.js)
 * draw them, with the same buttons and the same permissions. This file only says where they go and what is open.
 *
 *  Setlists   Something is always open: the setlist that was tapped, else the first in the list (the next gig's). The one
 *             shown without a tap isn't recorded as opened (window._expandedSetlistId stays empty) until it is touched, so
 *             a window made narrow goes to the list, as a phone does, unless the person was in that setlist.
 *             The editor (#se) takes the pane's place; the list stays beside it.
 *  Chat       Something is always open: the last conversation, else Band chat. One that was only passed by isn't marked
 *             read until it has been in front for a moment.
 *  Calendar   A day is always open beside the month (under it, held upright): the one tapped, else the next with something
 *             on. A gig or rehearsal shows its details there, drawn by the functions that fill the Gig details window.
 *  Songs      A song is always open beside the list: Song details itself (#song-info-modal), docked. Opened from anywhere
 *             else, or to add a song, it is the window it is on a phone. Changes that aren't saved wait when the page is
 *             needed elsewhere, and are put back when that song is shown here again.
 *
 *  Mates      Contacts is always open beside the roster: its own card, list and + Add contact, moved there. A sub, who
 *             has no Contacts, keeps the one column.
 *
 *  Pay        The Pay log is on the page, and a payout is always open beside it: the one tapped, else the newest. It is the
 *             app's own payout sheet, set in the page. A band with no payouts keeps one column.
 *
 * Nothing here runs on a phone: every caller asks _ootTab() first. Look: css/oot-tablet.css.
 */
(function () {
  'use strict';
  var W = window, D = document;
  function id(x) { return D.getElementById(x); }
  function on(tab) { var s = id('sc-' + tab); return !!(s && s.classList.contains('on')); }
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function mayEdit() { return !W._ootIsBandMode() || W._ootCan('setlist.update'); }

  // ── Setlists ─────────────────────────────────────────────────────────────────────────────────────────────────
  function pane() {
    var p = id('sl-pane'); if (p) return p;
    p = el('section'); p.id = 'sl-pane'; p.setAttribute('aria-label', 'Open setlist');
    // Touched: from now on this is the setlist the person has open.
    p.addEventListener('pointerdown', function () { var s = p.getAttribute('data-id'); if (s && !W._expandedSetlistId) W._expandedSetlistId = s; }, true);
    id('sc-sets').insertBefore(p, id('se'));
    if (W.ResizeObserver) new ResizeObserver(fit).observe(p);
    return p;
  }
  /** A name too long for its line gets two smaller lines instead of "…". */
  function fit() {
    var n = Array.prototype.slice.call(D.querySelectorAll('#sl-pane .setlist-expanded-title, #sl-pane .setlist-expanded-artist'));
    n.forEach(function (e) { e.classList.remove('long'); });
    n.map(function (e) { return e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 2; }).forEach(function (over, i) { if (over) n[i].classList.add('long'); });
  }
  /** One drawing of the Setlists tab (rSets). listOnly: the editor is open in the pane's place. */
  function sets(listOnly) {
    var sc = id('sc-sets'), p = pane(), shown = false;
    var was = p.getAttribute('data-id') || '', old = p.querySelector('.setlist-expanded-panel'), at = old ? old.scrollTop : 0, listAt = id('sll').scrollTop;
    sc.classList.toggle('sl-editing', !!listOnly);
    function fill(key, nodes) { p.textContent = ''; p.className = ''; p.setAttribute('data-id', key); nodes.forEach(function (n) { p.appendChild(n); }); shown = true; }
    return {
      /** Which one is open: tapped, being edited, or the first there is. */
      pick: function (list) {
        var want = String((listOnly ? W.aSL : W._expandedSetlistId) || '');
        if (want && list.some(function (s) { return String(s.id) === want; })) return want;
        return list.length && !listOnly ? String(list[0].id) : '';
      },
      show: function (s, view, head, panel) {
        var key = String(s.id);
        if (view.state !== 'loading' && mayEdit()) panel.appendChild(addSong(s));
        if (!panel.querySelector('.sl-key:not(:empty)')) panel.classList.add('no-key');
        if (!panel.querySelector('.sl-bpm:not(:empty)')) panel.classList.add('no-bpm');
        fill(key, [head, panel]);
        fit();
        if (key === was) panel.scrollTop = at;
      },
      /** No setlists at all (or still loading, or an error): the app's own words, in the pane. */
      none: function (words) { if (listOnly) return; fill('', [words]); p.className = 'sl-none'; },
      done: function () {
        if (listOnly) {
          id('sll').scrollTop = listAt;
          // The editor's title in the colour the setlist has in the list beside it.
          var c = id('sll').querySelector('.sl-sel'), t = c && c.querySelector(':scope > div > div');
          if (t) { id('se').style.setProperty('--sl-title', t.style.backgroundImage); id('se').style.setProperty('--sl-stripe', c.style.borderLeftColor); }
          return;
        }
        if (!shown) { fill('', []); p.className = 'sl-none'; }
        id('sll').scrollTop = listAt;
        var card = id('sll').querySelector('.sl-sel');
        if (card && p.getAttribute('data-id') !== was) { var l = id('sll').getBoundingClientRect(), c = card.getBoundingClientRect(); if (c.top < l.top || c.bottom > l.bottom) card.scrollIntoView({ block: 'nearest' }); }
      }
    };
  }
  /** The last row: the ⋮ menu's "Add song to setlist", where the eye is when the songs run out. */
  function addSong(s) {
    var b = el('button', 'sl-add-song'); b.type = 'button';
    b.appendChild(el('span', 'sl-add-plus', '+')); b.appendChild(el('span', '', 'Add song to setlist'));
    b.onclick = function (e) { e.stopPropagation(); W.aSL = s.id; W.showPicker(); };
    return b;
  }
  /** A card was tapped. Leaving the editor asks about an unsaved order first, as its Done does. */
  function openSet(sid) {
    var go = function () { W._expandedSetlistId = String(sid); W.rSets(); };
    if (W.setsViewState !== 'edit') { go(); return; }
    if (String(W.aSL) === String(sid)) return;
    W._ootSetlistEditorClose(go);
  }
  function timeOf(songs) { var t = W._ootSetlistTime(songs); return t.secs ? ' · ' + (t.untimed ? 'at least ' : '') + W.formatDuration(t.secs) : ''; }
  /** " · 22:50": the playing time from the break at i to the next one. */
  function setTime(songs, i) { var out = []; for (var k = i + 1; k < songs.length && !W._ootIsBreak(songs[k]); k++) out.push(songs[k]); return timeOf(out); }
  /** The words over the columns; with set breaks, the first set's name and time too. */
  function songHeads(songs) {
    var sets = songs.some(W._ootIsBreak);
    return '<div class="sl-cols"><span class="sl-set1">' + (sets && !W._ootIsBreak(songs[0]) ? W._r366Esc('SET 1' + setTime(songs, -1)) : '') + '</span>' +
      '<span class="sl-c-artist" aria-hidden="true">Artist</span><span class="sl-key" aria-hidden="true">Key</span><span class="sl-bpm" aria-hidden="true">BPM</span><span class="sl-c-len" aria-hidden="true">Length</span></div>';
  }
  function keyBpm(sg, det, lib) {
    var k = String(det.key || (lib && lib.key) || sg.k || '').trim(), b = String(det.bpm || (lib && lib.bpm) || '').trim(), E = W._r366Esc;
    return '<span class="sl-key"' + (k ? ' aria-label="Key ' + E(k) + '"' : '') + '>' + E(k) + '</span><span class="sl-bpm"' + (b ? ' aria-label="' + E(b) + ' beats a minute"' : '') + '>' + E(b) + '</span>';
  }

  // ── Chat ─────────────────────────────────────────────────────────────────────────────────────────────────────
  var LOOKED = 900, pass = null, picked = false;
  /** The Chat tab opened: its list, and beside it the last conversation. */
  function chat() {
    var to = W.chatTo || 'band';
    if (to !== 'band' && !(W.members || []).concat(W._ootFormerMembers || []).some(function (m) { return String(m.id) === String(to); })) to = 'band';
    W.openThread(to, { passing: true });
  }
  /** openThread is about to show this one. */
  function thread(to, passing, was) {
    if (pass) { clearTimeout(pass.timer); pass = null; }
    picked = !passing;
    if (String(to) !== was) { var m = id('cmsgs'); if (m) m.scrollTop = m.scrollHeight; }   // another conversation opens at its newest message
    if (!passing) return;
    var mine = pass = { to: to };
    mine.timer = setTimeout(function look() {
      if (pass !== mine) return;
      if (D.visibilityState === 'hidden') { mine.timer = setTimeout(look, LOOKED); return; }
      pass = null;
      if (W._ootViewingConversation() == null || String(W.chatTo) !== String(to)) return;
      W._ootConversationThreadIds(to).forEach(function (t) { W.markThreadRead(t); });
      W.calcUnread(); W.rChatThreads();
      W._markThreadSeen(to);
      if (to !== 'band') W._ootLinkedStandIns(to).forEach(function (x) { W._markThreadSeen(x.id); });
    }, LOOKED);
  }

  // ── Calendar ─────────────────────────────────────────────────────────────────────────────────────────────────
  // The day beside the month is the app's own day drawer (#cal-drawer, openDayDrawer), always open. tapped: a day the
  // person chose; otherwise it is the next date with something on, and it moves along when that changes.
  var tapped = false, gigs = {}, shown = '';
  function q(s) { return D.querySelector(s); }
  function dayOf(ds) { return parseInt(ds.slice(8), 10); }
  function all() { return (W.events || []).concat(W._customEntriesAsRows()); }
  function dayItems(ds) { return W._ootDayItems(all().filter(function (e) { return e.date === ds; }), ds); }
  function whichDay() {
    var ym = W.fD(W.CY, W.CM, 1).slice(0, 8), sel = W._ootCalSelDate, today = W._ootTodayIso();
    if (tapped && sel && sel.indexOf(ym) === 0) return sel;
    var days = all().map(function (e) { return e.date; }).concat((W._ootPersonal || []).map(function (e) { return e.date; })).filter(function (d) { return String(d).indexOf(ym) === 0; }).sort();
    if (today.indexOf(ym) !== 0) return days[0] || ym + '01';
    return days.filter(function (d) { return d >= today; })[0] || today;
  }
  function calFill() { if (on('cal') && W._ootCalPane()) W.openDayDrawer(dayOf(whichDay()), null, { passive: true }); }
  function openDay(ds, evId) {
    var p = ds.split('-'), was = W.CY + '-' + W.CM;
    tapped = true; W._ootCalSelDate = ds; W.CY = +p[0]; W.CM = +p[1] - 1; W.sDay = +p[2];
    if (was !== W.CY + '-' + W.CM) { W.rCal(); if (W._refreshLeftIcon) W._refreshLeftIcon(); } else W.openDayDrawer(+p[2], null, {});
    if (evId == null) return;
    var h = gigHost(evId), body = h && h.parentNode; if (h && h !== body.firstElementChild) body.scrollTop += h.getBoundingClientRect().top - body.getBoundingClientRect().top;
  }
  /** A gig or rehearsal opened while the Calendar is in front (an alert, a link, Find, the editor's way back): its day, not a window over it. */
  function openEvent(ev) {
    if (!on('cal') || !ev.date) return false;
    var m = id('gig-detail-modal'); if (m.classList.contains('on')) { m.classList.remove('on'); W._r368SetDetailFit(null); }
    W._ootEditorCtx = null;
    openDay(ev.date, ev.id); return true;
  }
  /** An Agenda row: its day beside the list, where everything of that day is. */
  function openRow(r) { openDay(r.date, r.id); }
  function markAgenda() { D.querySelectorAll('#cal-agenda .ag-day').forEach(function (g) { g.classList.toggle('sel', g.getAttribute('data-date') === shown); }); }
  function gigHost(evId) { return Array.prototype.find.call(D.querySelectorAll('#cal-drawer .cal-gd'), function (h) { return h.getAttribute('data-ev') === String(evId); }) || null; }
  function dropGigs(keep) { Object.keys(gigs).forEach(function (k) { if (keep && keep[k]) return; if (gigs[k].unsub) gigs[k].unsub(); delete gigs[k]; }); }
  /** openDayDrawer is drawing this day. */
  function dayOpen(ds, opts) {
    if (!opts.passive) { tapped = true; W._ootCalSelDate = ds; }
    var old = q('#cal-drawer .cal-body'), at = old && shown === ds ? old.scrollTop : 0, items = dayItems(ds), p = ds.split('-');
    shown = ds; id('cal-drawer').toggleAttribute('data-tapped', tapped);
    return {
      items: items,
      weekday: new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('en-US', { weekday: 'long' }),
      body: function (d) { var b = el('div', 'cal-body'); d.appendChild(b); return b; },
      event: function (e, into) {
        var h = el('section', 'cal-gd cal-gd-' + e.type); h.setAttribute('data-ev', String(e.id)); h.setAttribute('aria-label', (e.type === 'gig' ? 'Gig: ' : 'Rehearsal: ') + (e.title || ''));
        into.appendChild(h);
        if (e.type === 'gig') W._r366OpenGigReadOnly(e, h); else W._r382OpenRehearsalDetails(e, h);
        var hero = h.querySelector('.r366-gig-hero'), k = el('button', 'oot-detail-kebab', '⋮'); k.type = 'button';
        if (e.type === 'rehearsal' && !hero.querySelector('.r366-gig-kicker')) hero.classList.add('plain');   // "Rehearsal" once
        k.setAttribute('aria-label', (e.type === 'gig' ? 'Gig' : 'Rehearsal') + ' options: ' + (e.title || ''));
        k.onclick = function (x) { x.stopPropagation(); W._r379OpenDetailOptions(e, e.type, 'pane'); };
        hero.appendChild(k);
      },
      done: function (b) {
        if (!items.length) {
          var c = el('div', 'cal-kinds'); W._renderEventTypeChooser(c); b.appendChild(c);
          c.addEventListener('click', function () { W.sDay = dayOf(ds); }, true);   // what is added goes on this day
        }
        var keep = {}; items.forEach(function (e) { if (e.type === 'gig') keep[String(e.id)] = 1; }); dropGigs(keep);
        b.scrollTop = at;
        D.querySelectorAll('#cgrid .dc').forEach(function (c) { var n = c.querySelector('.dn'), is = !!n && +n.textContent === dayOf(ds); c.classList.toggle('sel', is); if (is) c.setAttribute('aria-current', 'date'); else c.removeAttribute('aria-current'); });
        markAgenda();
      }
    };
  }
  /** Gig details' own parts, in the pane's order: the times in one row, the venue with its map button, then what changed. */
  function gigLaid(b) {
    var f = function (n) { return b.querySelector('[data-f="' + n + '"]'); }, grid = b.querySelector('.r366-gig-grid');
    var times = el('div', 'gd-times'), venue = el('div', 'gd-venue r366-gig-field'), box = el('div'), left = el('div', 'gd-a'), right = el('div', 'gd-b');
    ['loadin', 'sc', 'settime'].forEach(function (n) { times.appendChild(f(n)); });
    var where = el('div', 'gd-where'); ['venue', 'street', 'city'].forEach(function (n) { where.appendChild(f(n)); });
    venue.appendChild(where); venue.appendChild(b.querySelector('#r366-gig-map')); b.querySelector('.r366-gig-actions').remove();
    box.id = 'oot-gc-box';
    b.querySelector('.r366-gig-hero').appendChild(b.querySelector('.gd-quick'));
    b.insertBefore(times, grid); b.insertBefore(left, grid); b.insertBefore(right, grid);
    left.appendChild(venue); left.appendChild(grid);
    var pay = b.querySelector('.oot-pt-card'); if (pay) left.appendChild(pay);
    right.appendChild(box);
    var cal = b.querySelector('.oot-cal'); if (cal) right.appendChild(cal);
    right.appendChild(b.querySelector(':scope > .r366-gig-notes-card'));
  }
  /** Shown beside the month isn't the same as read: a change counts as opened once it has been in front for a moment. */
  function looked(h, fn) {
    setTimeout(function look() {
      if (!h.isConnected) return;
      if (D.visibilityState === 'hidden' || !on('cal') || q('.ov.on:not(.oot-docked), .oot-sheet-ov, .oot-action-backdrop')) { setTimeout(look, LOOKED); return; }
      fn();
    }, LOOKED);
  }
  /** Someone acknowledged, or a notice arrived: only the change boxes are drawn again. */
  function refreshGigs() { D.querySelectorAll('#cal-drawer .cal-gd-gig').forEach(function (h) { var e = (W.events || []).find(function (x) { return String(x.id) === h.getAttribute('data-ev'); }); if (e) W._ootGigChangeDecorate(e, h); }); if (q('#cal-drawer .cal-gd-rehearsal')) calFill(); }
  function first(n) { return String(n || '').trim().split(/\s+/)[0] || 'A bandmate'; }
  /** One day of the month, in words: what is on, and who is away. */
  function dayNames(ds, de, dates, mine, holiday, born) {
    var E = W._r366Esc, l = [], add = function (k, t, off) { l.push('<span class="cn cn-' + k + (off ? ' cn-off' : '') + '">' + E(t) + '</span>'); }, seen = {};
    var away = function (mid) { var k = String(mid); if (seen[k]) return; seen[k] = 1; add('away', k === String(W.ME) ? 'You’re away' : first(W._ootRehName(mid)) + ' away'); };
    ['gig', 'rehearsal'].forEach(function (t) { de.forEach(function (e) { if (e.type === t) add(t, e.title || (t === 'gig' ? 'Gig' : 'Rehearsal'), W.OOT_EVENT_CANCEL && W.OOT_EVENT_CANCEL.evCanceled(e)); }); });
    if (W.OOT_ALL_BANDS_UI) W.OOT_ALL_BANDS_UI.dayItems(ds).forEach(function (x) { add('other', x.title); });
    (dates || []).forEach(function (x) { add('custom', x.title || x.name || 'Custom'); });
    mine.forEach(function (x) { add('mine', x.title || 'Personal'); });
    de.forEach(function (e) { if (e.type === 'blackout') { if (e.memberId) away(e.memberId); else add('away', e.title || 'Blackout'); } });
    if (W._ootBusyOn) W._ootBusyOn(ds).forEach(function (x) { var k = String(x.memberId); if (seen[k]) return; seen[k] = 1; add('busy', first(W._ootRehName(x.memberId)) + ' busy'); });
    if (holiday) add('day', holiday.name);
    (born || []).forEach(function (m) { add('day', first(m.name) + '’s birthday'); });
    if (!l.length) return '';
    return '<div class="cal-names n' + Math.min(l.length, 4) + '">' + l.join('') + (l.length > 2 ? '<span class="cn cn-more cn-more2">+' + (l.length - 1) + ' more</span>' : '') + (l.length > 3 ? '<span class="cn cn-more cn-more3">+' + (l.length - 2) + ' more</span>' : '') + '</div>';
  }
  /** The way back to this month and the Calendar's key sit beside the ⋮: the header's corner has the next dates there. */
  function keyButton(tablet) {
    var now = id('calendar-hero-today'), key = id('calendar-hero-menu-btn'), bar = id('cal-viewbar'), hero = id('calendar-hero'), m = bar && bar.querySelector('.cal-more');
    if (!now || !key || !hero) return;
    if (tablet && m) { if (key.nextSibling !== m) { bar.insertBefore(now, m); bar.insertBefore(key, m); } }
    else if (!tablet && key.parentNode !== homes[1][0]) { homes[1][0].insertBefore(key, homes[1][1]); homes[0][0].insertBefore(now, homes[0][1]); }
  }
  var homes = ['calendar-hero-today', 'calendar-hero-menu-btn'].map(function (x) { var e = id(x); return e ? [e.parentNode, e.nextSibling] : [null, null]; });
  // Touching the day on show makes it the chosen one: it no longer moves along to a nearer date.
  id('cal-drawer').addEventListener('pointerdown', function () { if (W._ootCalPane() && shown) { tapped = true; W._ootCalSelDate = shown; } }, true);

  // ── Songs ──────────────────────────────────────────────────────────────────────────────────────────────────────
  var song = { id: '', sig: '', was: null, touched: false }, waiting = {}, before = {};   // waiting: band|song → the changed boxes only; before: every box as it was then
  var BOXES = ['si-title-edit', 'si-artist-edit', 'si-key', 'si-bpm', 'si-vocal', 'si-dur', 'si-ts', 'si-ts-other', 'si-yt', 'si-lyrics', 'si-practice'];
  function page() { return id('song-info-modal'); }
  function docked() { return page().classList.contains('oot-docked'); }
  function libSong(sid) { return (W.library || []).find(function (s) { return String(s.id) === String(sid); }) || null; }
  function unsaved() { var w = page()._ootSave; return !!(docked() && w && w.dirty()); }
  function songSig(sid) { var k = String(sid); return JSON.stringify([libSong(k), (W.songDetails || {})[k], (W.personalNotes || {})[k], W._ootMyBandRole()]); }
  function songKey(sid) { return W._ootBandIdNow() + '|' + sid; }
  function boxes() {
    var o = {}; BOXES.forEach(function (x) { var e = id(x); if (e) o[x] = e.value; });
    o.keys = !!W.editingSongKeys; o.band = W._siNotesDraft.band || ''; o.mine = W._siNotesDraft.mine || ''; o[W.notesMode] = id('si-notes').value;
    return o;
  }
  /** May it sit beside the list now? Songs is in front, with nothing over it. */
  function roomForSong() { return on('songs') && !Array.prototype.some.call(D.querySelectorAll('.ov.on, .oot-sheet-ov'), function (e) { return e !== page() && W._ootBackVis(e); }); }
  function songPane() {
    var p = id('song-pane'); if (p) return p;
    p = el('section'); p.id = 'song-pane'; p.setAttribute('aria-label', 'Open song');
    ['pointerdown', 'input'].forEach(function (t) { p.addEventListener(t, function () { song.touched = true; }, true); });
    id('sc-songs').appendChild(p); return p;
  }
  var mark = null;   // where Song details lives as a window
  function move(into) {
    var m = page(), sb = id('song-info-scroll-body'), at = sb ? sb.scrollTop : 0, a = D.activeElement, typing = a && m.contains(a) ? a : null;
    if (into) { if (!mark) { mark = D.createComment('song details'); m.parentNode.insertBefore(mark, m); } m.classList.add('oot-docked'); songPane().appendChild(m); }
    else { m.classList.remove('oot-docked'); if (mark) mark.parentNode.insertBefore(m, mark); }
    if (sb) sb.scrollTop = at;
    if (typing) try { typing.focus({ preventScroll: true }); } catch (e) {}
  }
  function songKeep() {
    if (!unsaved() || !song.was) return;
    var now = boxes(), diff = {}, n = 0; Object.keys(now).forEach(function (k) { if (now[k] !== song.was[k] || W._ootSiOver[W.SI_BOX[k]]) { diff[k] = now[k]; n++; } });
    if (n) { waiting[songKey(song.id)] = diff; before[songKey(song.id)] = song.was; }
  }
  function putBack(sid) {
    var k = songKey(sid), d = waiting[k]; if (!d || !W._ootSiCanSave()) return; delete waiting[k];
    BOXES.forEach(function (x) { var e = id(x); if (!e || !(x in d)) return; e.value = d[x]; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
    if ('keys' in d && d.keys !== !!W.editingSongKeys) W.toggleSongKeys();
    ['band', 'mine'].forEach(function (m) { if (m in d) { W._siNotesDraft[m] = d[m]; if (W.notesMode === m) id('si-notes').value = d[m]; } });
    if ('si-title-edit' in d || 'si-artist-edit' in d) W.OOT_SONG_PAGE.names(true, true);
    var old = before[k]; if (old && song.was) Object.keys(d).forEach(function (x) { if (W.SI_BOX[x] && x !== 'band' && x !== 'mine' && old[x] !== song.was[x] && d[x] !== song.was[x]) W._ootSiOver[W.SI_BOX[x]] = true; });   // a bandmate changed it since
    if (old && song.was) Object.keys(d).forEach(function (x) { song.was[x] = old[x]; });   // kept again later against the same words
    if (old && W._ootSiWas) Object.keys(d).forEach(function (x) { if (W.SI_BOX[x]) W._ootSiWas[W.SI_BOX[x]] = x === 'si-bpm' ? parseInt(old[x]) || 0 : typeof old[x] === 'string' && x !== 'band' && x !== 'mine' ? old[x].trim() : old[x]; });   // typed over what was there then: Save says so if a bandmate changed it since
    if (page()._ootSave) page()._ootSave.update();
  }
  /** showSongInfo is about to fill the page. True: not now (the same song is open as it is, or it asks first). */
  function songHeld(sid, again) {
    var asked = song.asked; song.asked = false;
    if (!docked()) return false;
    var beside = roomForSong();
    if (!beside && !asked && !on('songs') && String(sid) === song.id && page().classList.contains('on')) { song.sig = ''; return true; }   // news for the song beside the list, not a tap on it: drawn anew when Songs is opened
    if (!beside) { songKeep(); W._ootSaveForget('song-info-modal'); return false; }   // the window needs the page: what was typed waits
    if (String(sid) === song.id) { song.touched = true; return unsaved() || (page().classList.contains('on') && songSig(sid) === song.sig); }
    if (!unsaved()) return false;
    page()._ootSave.ask(function () { again(); });
    return true;
  }
  /** Someone tapped a song (js/oot-app.js _ootOpenSong): it opens where they are. */
  function songAsked() { song.asked = true; }
  /** Saved in a window over another tab: what was typed beside the list still waits, but not in a box this save changed. */
  function songSaved(sid, ch) {   // ch: what this save changed. A box a bandmate changed still waits, and Save says so
    var k = songKey(sid), d = waiting[k]; if (!d) return;
    Object.keys(d).forEach(function (x) { if (ch[W.SI_BOX[x] || x]) delete d[x]; });
    if (!Object.keys(d).length) delete waiting[k];
  }
  function songPlace(sid) { var b = roomForSong(); if (docked() !== b) move(b); if (b) { if (song.id && song.id !== String(sid)) song.touched = true; song.id = String(sid); id('sc-songs').classList.remove('song-none'); } }
  function songShown(sid) { if (!docked()) return; song.sig = songSig(sid); song.was = boxes(); putBack(sid); markSong(true); }
  /** The open page took the band's news in these boxes (js/oot-app.js _ootSiNews). left: one has the cursor in it, and waits. */
  function songAway() { return docked() && !on('songs'); }
  function songNews(did, left) {
    if (!docked() || !song.was) return;
    var now = boxes(); Object.keys(did).forEach(function (x) { song.was[x] = now[x]; });
    if (!left) song.sig = songSig(song.id);
  }
  function songFloat() { if (!docked()) return; songKeep(); W._ootSaveForget('song-info-modal'); move(false); page().classList.remove('on'); }
  function songClosed() { if (on('songs')) setTimeout(function () { if (on('songs') && W._ootTab()) songFill(); }, 0); }
  function markSong(show) {
    D.querySelectorAll('#library-list .song-lib-card').forEach(function (r) {
      var me = docked() && r.getAttribute('data-song') === song.id; r.classList.toggle('sel', me);
      if (me) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current');
      if (me && show) { var l = id('library-list'), a = l.getBoundingClientRect(), b = r.getBoundingClientRect(); if (b.top < a.top || b.bottom > a.bottom) l.scrollTop += b.top - a.top - (a.height - b.height) / 2; }
    });
  }
  /** Typed for a song, then a window took the page, and a bandmate removed that song: said, not dropped in silence. */
  function songOrphans() {
    if (!Object.keys(waiting).length || W._ootSongStore().status() !== 'ready') return;
    Object.keys(waiting).forEach(function (k) {
      var at = k.indexOf('|'), sid = k.slice(at + 1); if (k.slice(0, at) !== String(W._ootBandIdNow()) || libSong(sid)) return;
      delete waiting[k]; if (!W._ootSongsOff[sid]) W.toast('Someone removed ' + (before[k] || {})['si-title-edit'] + ' from Songs. What you typed for it isn\'t saved.', { tone: 'info', duration: 9000 });
    });
  }
  /** After the list is drawn: the song that is open stays open; else the first in the list. */
  function songFill() {
    if (!on('songs') || !W._ootIsBandMode()) return;
    var m = page(); songPane(); songOrphans();
    if (m.classList.contains('on') && !docked()) { markSong(); return; }   // Add new song, or a window over the tab
    var s = libSong(song.id), first = !s && (W.library || []).slice().sort(function (a, b) { return String(a.title || '').localeCompare(String(b.title || '')); })[0];
    if (!s && docked() && unsaved()) { W._ootSiGone(); if (page()._ootGone) return; }   // a bandmate removed it, with something typed here
    if (!s && docked()) { W._ootSaveForget('song-info-modal'); m.classList.remove('on'); song.touched = false; }   // deleted
    id('sc-songs').classList.toggle('song-none', !s && !first);
    if (!s && !first) { song.id = ''; if (docked()) move(false); return; }
    if (s && docked() && m.classList.contains('on')) {
      if (songSig(song.id) !== song.sig && !unsaved() && !(m.contains(D.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(D.activeElement.tagName))) {   // a bandmate changed it: the same place, the new facts
        var sb = id('song-info-scroll-body'), at = sb ? sb.scrollTop : 0, mode = W.notesMode, names = !id('si-names').hidden, t = song.touched;
        W.showSongInfo(s.id); if (mode !== 'band') W.setNotesMode(mode); if (names) W.OOT_SONG_PAGE.names(true, true); if (sb) sb.scrollTop = at; song.touched = t;
      }
      markSong(); return;
    }
    if (roomForSong()) W.showSongInfo((s || first).id);
  }
  /** Closing Song details beside the list leaves it there (saved, or deleted: songFill opens another). The keyboard goes. */
  function songStays() { if (!docked()) return false; if (page().contains(D.activeElement)) D.activeElement.blur(); return true; }
  function songBand() { if (docked()) { move(false); page().classList.remove('on'); } song = { id: '', sig: '', was: null, touched: false }; }
  function songLayout(tablet) {
    var m = page();
    if (tablet) {
      if (m.classList.contains('on') && !docked() && W.editingSongId != null && roomForSong()) { move(true); song.id = String(W.editingSongId); song.touched = true; song.sig = songSig(song.id); song.was = boxes(); }
      if (on('songs')) W.rLib();
      return;
    }
    if (docked()) { var stay = unsaved() || (song.touched && on('songs')); move(false); if (!stay) { W._ootSaveForget('song-info-modal'); m.classList.remove('on'); } }
    var p = id('song-pane'); if (p) p.remove(); id('sc-songs').classList.remove('song-none');
    D.querySelectorAll('#library-list .sel').forEach(function (r) { r.classList.remove('sel'); r.removeAttribute('aria-current'); });
  }

  // ── Mates ────────────────────────────────────────────────────────────────────────────────────
  /* Beside the roster: Contacts, or the bandmate whose card is open. Which one is the phone's own note (cardStates.mem_…),
     so a bandmate opened from Chat or Find opens here too; here only one is open at a time. A sub has no Contacts: the first
     bandmate is open until another is tapped. */
  var mate = { id: '', tapped: false, was: '' };
  var MATE_ICO = {
    ph: '<path d="M6.500 3.500h3l1.500 4.500-2 1.500a12 12 0 0 0 5.500 5.500l1.500-2 4.500 1.500v3a2 2 0 0 1-2 2A15.500 15.500 0 0 1 4.500 5.500a2 2 0 0 1 2-2z"/>',
    em: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 6.500 12 13l8.500-6.500"/>',
    addr: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    bday: '<path d="M4 20h16v-8H4zM4 15.500c2 1.500 3.300 1.500 5.300 0s3.300-1.500 5.400 0 3.300 1.500 5.300 0M8 12V9m4 3V9m4 3V9M8 6v.1M12 6v.1M16 6v.1"/>' };
  function pickMate() {
    var cs = W.cardStates, rows = W._ootMatesRows(), open = rows.map(function (m) { return String(m.id); }).filter(function (i) { return cs['mem_' + i] === false; });
    var fresh = open.filter(function (i) { return i !== mate.id; })[0];
    if (fresh) { mate.id = fresh; mate.tapped = true; } else if (!open.length) { mate.id = ''; mate.tapped = false; }
    if (!mate.id && !W._ootCan('contacts.read') && rows.length) { mate.id = String(rows[0].id); mate.tapped = false; }
    rows.forEach(function (m) { cs['mem_' + m.id] = String(m.id) !== mate.id; });
  }
  function openMate(mid) {
    if (D.activeElement && id('contacts-pane') && id('contacts-pane').contains(D.activeElement)) D.activeElement.blur();
    W._ootMatesRows().forEach(function (m) { W.cardStates['mem_' + m.id] = String(m.id) !== String(mid); });
    mate.id = String(mid); mate.tapped = true; W.rBand();
  }
  function openContacts() {
    W._ootMatesRows().forEach(function (m) { W.cardStates['mem_' + m.id] = true; });
    mate.id = ''; mate.tapped = false; W.rBand();
  }
  W._ootShowContacts = function () { if (!on('band')) W.go('band', id('tb-band')); openContacts(); };
  /** The roster is about to be drawn: the two panes are there, Contacts holds the app's list and + Add contact, and one shows. */
  function mates() {
    var sc = id('sc-band'), pill = id('contacts-pill'), list = id('contacts-list'), add = id('contacts-add-btn'), p = id('contacts-pane'), fresh = !p;
    if (fresh) {
      p = el('section'); p.id = 'contacts-pane'; p.setAttribute('aria-label', 'Contacts');
      var head = el('div', 'cp-head'); head.appendChild(el('h2', '', 'Contacts')); head.appendChild(add); p.appendChild(head); p.appendChild(list);
      var mp = el('section'); mp.id = 'mate-pane'; sc.appendChild(mp); sc.appendChild(p);
      pill.setAttribute('aria-controls', 'contacts-pane');
    }
    pickMate();
    sc.classList.toggle('mate-open', !!mate.id); pill.classList.toggle('sel', !mate.id);
    if (mate.id) pill.removeAttribute('aria-current'); else pill.setAttribute('aria-current', 'true');
    if (!mate.id) { id('mate-pane').textContent = ''; mate.was = ''; }
    if (!fresh && !W.cardStates['contacts-list'] && list.style.display === 'block') return;
    W.cardStates['contacts-list'] = false; list.style.display = add.style.display = 'block'; sc.classList.add('contacts-open');
    W.rContacts();
  }
  /** The open bandmate, from the same facts a phone's open card has (js/oot-app.js rBand made them). */
  function mateInto(m, card, detail, how) {
    var p = id('mate-pane'), self = String(m.id) === String(W.ME), old = p.querySelector('.mp-body'), at = old && mate.was === String(m.id) ? old.scrollTop : 0;
    card.classList.add('sel'); card.setAttribute('aria-current', 'true');
    p.textContent = ''; p.setAttribute('aria-label', m.name);
    var head = el('div', 'mp-head'), t = el('div', 'mp-t'), inst = card.querySelector('span.mbr-inst'); t.appendChild(el('h2', '', m.name));
    if (inst) t.appendChild(el('p', '', inst.textContent)); head.appendChild(t);
    var acts = self ? '' : W._ootContactActs(m.name, how.ph, how.em);
    if (acts) { var a = el('div', 'mp-acts'); a.innerHTML = acts; head.appendChild(a); }
    var body = el('div', 'mp-body'), ph = el('button', 'mp-photo'), src = W._ootPortraitSrc(m) || W._chatPortraitSrc(m);
    ph.type = 'button'; ph.setAttribute('aria-label', 'View ' + m.name + '\'s profile photo'); ph.onclick = function () { W._ootPortraitTap(m.id); };
    if (src) { var im = el('img'); im.alt = ''; im.src = src; ph.appendChild(im); }
    else { ph.classList.add('none'); var f = el('span', '', W._ootPortraitAssetOf(m) ? '' : W._ootInitials(m.name)); f.style.setProperty('--tab-face', m.color || '#4a9eff'); ph.appendChild(f); }
    var rows = [].slice.call(detail.querySelectorAll('.mbr-row')), has = function (r) { return !!r.children[1].textContent && r.children[1].textContent !== 'Not set'; };
    if (!self && !W._ootIsBandAdmin() && rows.some(has)) rows = rows.filter(has);   // a bandmate can't fill in what is missing
    var facts = el('div', 'mp-facts n' + rows.length);
    rows.forEach(function (r) { r.firstElementChild.textContent = r.firstElementChild.textContent.replace(':', ''); r.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + MATE_ICO[r.getAttribute('data-f')] + '</svg>'); facts.appendChild(r); });
    var more = detail.querySelector('.mbr-nj'), no = detail.querySelector('.mbr-noread');
    if (more) body.appendChild(more); body.appendChild(ph); if (rows.length) body.appendChild(facts); if (no) body.appendChild(no);
    p.appendChild(head); p.appendChild(body); body.scrollTop = at; mate.was = String(m.id);
  }
  function matesLayout(tablet) {
    if (!tablet) {
      var p = id('contacts-pane'); if (!p) return;
      var body = id('band-body'), pill = id('contacts-pill'), q = id('ct-search-input');
      var using = on('band') && !mate.tapped && (!!(q && q.value) || Object.keys(W.cardStates).some(function (k) { return /^ct_/.test(k) && W.cardStates[k] === false; }));
      if (mate.id && !mate.tapped) W.cardStates['mem_' + mate.id] = true;   // it was only on show
      [id('contacts-list'), id('contacts-add-btn')].forEach(function (n) { body.appendChild(n); }); p.remove(); id('mate-pane').remove();
      id('sc-band').classList.remove('mate-open'); pill.classList.remove('sel'); pill.removeAttribute('aria-current'); pill.setAttribute('aria-controls', 'contacts-list'); mate.was = '';
      if (using) W.rContacts(); else W._collapseBandContactsForReset('tablet-off');   // looking something up: it stays open, under the roster
    }
    W.rBand();
  }

  // ── Pay ──────────────────────────────────────────────────────────────────────────────────────
  var paid = { id: '', tapped: false, sig: '', at: 0, was: '' };   // the payout open beside the log
  function payHere() { return W._ootTab() && on('pay'); }
  function payDock() { var o = id('oot-pay-split'); return o && o.classList.contains('oot-docked') ? o : null; }
  function payPane() {
    var p = id('pay-pane'); if (p) return p;
    p = el('section'); p.id = 'pay-pane'; p.setAttribute('aria-label', 'Open payout');
    p.addEventListener('pointerdown', function () { paid.tapped = true; }, true);
    p.addEventListener('scroll', function (e) { paid.at = e.target.scrollTop; }, true);
    // The row tapped is the payout this one becomes (its own tap opens it).
    id('pl').addEventListener('click', function (e) { var r = e.target.closest && e.target.closest('.pay-log-row[data-pay-id]'); if (r && payHere()) { payPick(r.getAttribute('data-pay-id')); paid.tapped = true; } }, true);
    id('sc-pay').appendChild(p); return p;
  }
  function payPick(x) { x = String(x); if (x === paid.id && payDock()) return; paid.id = x; paid.tapped = true; }
  /** The top of a payout beside the log: its date, and the three sums the sheet has in one line. */
  function paySums(line, gross, exp, net) {
    var e = W._ootE;
    return '<div class="onb-muted pp-line">' + e(line) + '</div><div class="pp-sums"><div><span>Gross</span><b>' + e(gross) + '</b></div><div><span>Expenses</span><b>' + (/[1-9]/.test(exp) ? '\u2212 ' : '') + e(exp) + '</b></div><div><span>To split</span><b>' + e(net) + '</b></div></div>';
  }
  /** The payout sheet was just drawn: set it in the page, with its own buttons in its heading. Nothing to close. */
  function payPlace(ov) {
    if (!payHere()) return;
    var card = ov.querySelector('.oot-sheet-card'), top = card.firstElementChild, x = ov.querySelector('.ps-close'), body = el('div', 'pp-body'), t = el('div', 'pp-t'), acts = el('div', 'pp-acts');
    ov.classList.remove('oot-sheet-ov', 'oot-action-backdrop'); ov.classList.add('oot-docked'); ov.onclick = null; ov.style.zIndex = '';
    card.classList.remove('oot-action-sheet'); card.setAttribute('role', 'group'); card.removeAttribute('aria-modal');
    if (x) x.remove();
    top.removeAttribute('style'); top.classList.add('pp-head');
    var name = top.querySelector('.onb-brand'), line = card.querySelector(':scope > .onb-muted');
    name.removeAttribute('style'); name.setAttribute('role', 'heading'); name.setAttribute('aria-level', '2'); t.appendChild(name);
    if (line) { line.removeAttribute('style'); t.appendChild(line); }
    ['.ps-share', '.ps-edit'].forEach(function (q) { var b = ov.querySelector(q); if (b) { b.removeAttribute('style'); acts.appendChild(b); } });
    while (top.firstChild) top.firstChild.remove();
    top.appendChild(t); top.appendChild(acts);
    while (top.nextSibling) body.appendChild(top.nextSibling);
    card.appendChild(body);
    [].forEach.call(ov.querySelectorAll('.ps-row[data-member]'), function (r) { r.insertBefore(face(r), r.firstChild); });
    var p = payPane(); p.textContent = ''; p.appendChild(ov);
    if (paid.was === paid.id) body.scrollTop = paid.at; else paid.at = 0;
    paid.was = paid.id; paid.sig = paySig(paid.id); ov.setAttribute('data-pay-id', paid.id); payMark();
  }
  function face(row) {
    var m = (W.members || []).find(function (q) { return String(q.id) === row.getAttribute('data-member'); }), who = row.querySelector('.ps-who') || row.querySelector('span');
    var f = el('span', 'pp-face'), src = m ? W._chatPortraitSrc(m) : ''; f.setAttribute('aria-hidden', 'true');
    if (src) { var i = el('img'); i.src = src; i.alt = ''; f.appendChild(i); }
    else { f.textContent = W._ootInitials(m ? m.name : String((who && who.textContent) || '').replace(/\s*\(.*$/, '')); if (m && m.color) f.style.setProperty('--tab-face', m.color); }
    return f;
  }
  function payOpen(x) {
    var ui = W.OOT_PAY_UI;
    if (ui.privateView()) ui.partSheet(x);
    else {
      var ros = W._ootPayRoster(), r = W.OOT_MONEY.payout(W.pay, ros).entries.find(function (q) { return String(q.entry.id) === String(x); });
      if (r) W._ootPayBreakdown(r, ros);
    }
    var o = id('oot-pay-split'); if (o) o.setAttribute('data-pay-id', String(x));
  }
  /** Everything the open payout shows: unchanged, it isn't drawn again (a finger may be on it). */
  function paySig(x) {
    return JSON.stringify([x, (W.pay || []).filter(function (e) { return e && (String(e.id) === x || String(e.forPay || '') === x); }), W._ootPayRoster().map(function (m) { return [m.id, m.name, m.role]; }),
      (W.members || []).map(function (m) { return W._chatPortraitSrc(m).length; }), W.OOT_PAY_UI.privateView(), W._ootIsBandAdmin()]);
  }
  /** After every drawing of Pay: the log's heading, the payout that is open, and its row marked. */
  function payFill() {
    if (!payHere() || !W._ootIsBandMode()) return;
    var pl = id('pl'), rows = [].slice.call(pl.querySelectorAll('.pay-log-row[data-pay-id]')), h = id('pay-log-head');
    if (!h) { h = el('div', 'oot-gold-word'); h.id = 'pay-log-head'; h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2'); h.innerHTML = '<i aria-hidden="true"></i><b>Pay log</b><i aria-hidden="true"></i>'; }
    if (h.nextSibling !== pl) pl.parentNode.insertBefore(h, pl);
    id('sc-pay').classList.toggle('pay-none', !rows.length);
    if (!rows.length) { payDrop(); return; }
    var ids = rows.map(function (r) { return r.getAttribute('data-pay-id'); });
    if (ids.indexOf(paid.id) < 0) { paid.id = ids[0]; paid.tapped = false; } else if (!paid.tapped) paid.id = ids[0];
    var sig = paySig(paid.id), o = payDock();
    if (!o || sig !== paid.sig || o.getAttribute('data-pay-id') !== paid.id) payOpen(paid.id);
    payMark();
  }
  function payMark() {
    [].forEach.call(D.querySelectorAll('#pl .pay-log-row[data-pay-id]'), function (r) { var s = r.getAttribute('data-pay-id') === paid.id; r.classList.toggle('sel', s); if (s) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current'); });
  }
  function payDrop() { var o = payDock(), p = id('pay-pane'); if (o) o.remove(); if (p) p.textContent = ''; paid.sig = ''; }
  /** News for the payout beside the log while another tab is showing: it isn't drawn over that tab, it is drawn anew when Pay is opened. */
  function payAway() { if (!payDock() || payHere()) return false; payDrop(); return true; }
  /** "Pay log" from anywhere else: the page, at the log. */
  function payLog() { if (!on('pay')) W.go('pay', id('tb-pay')); var h = id('pay-log-head'); if (h) h.scrollIntoView({ block: 'start' }); }
  function payLayout(tablet) {
    if (tablet) {
      var log = id('oot-pay-log'), o = id('oot-pay-split');
      if (log) { log.remove(); W.OOT_PAY_UI.restoreLog(); }
      if (o && on('pay')) { payPick(o.getAttribute('data-pay-id')); o.remove(); }
      if (on('pay')) W.rPay();
      return;
    }
    var keep = payDock() && paid.tapped && on('pay') ? paid.id : '';
    payDrop(); ['pay-pane', 'pay-log-head'].forEach(function (q) { var n = id(q); if (n) n.remove(); }); id('sc-pay').classList.remove('pay-none');
    if (on('pay')) W.rPay();
    [].forEach.call(D.querySelectorAll('#pl .sel'), function (r) { r.classList.remove('sel'); r.removeAttribute('aria-current'); });
    if (keep) payOpen(keep); else paid.tapped = false;
  }

  // ── The window became a phone's, or a tablet's ───────────────────────────────────────────────────────────────
  function changed(tablet) {
    var si = id('si'), se = id('se'), sc = id('sc-sets'), edit = W.setsViewState === 'edit' && W.aSL;
    if (!tablet) { var p = id('sl-pane'); if (p) p.remove(); sc.classList.remove('sl-editing'); }
    if (edit) { si.style.display = tablet ? 'flex' : 'none'; se.style.display = 'flex'; if (tablet && on('sets')) W.rSets({ listOnly: true }); }
    else if (on('sets')) W.rSets();
    songLayout(tablet); matesLayout(tablet); payLayout(tablet);
    // The Calendar: a day the person chose stays open as a phone shows it; one that was only on show closes.
    if (W._ootTrailOn()) { var ds = !tablet && on('cal') && tapped && shown && dayItems(shown).length ? shown : ''; W.closeDayDrawer(); if (on('cal')) { W.rCal(); if (ds) W.oDy(dayOf(ds)); } keyButton(tablet); }
    var list = id('chat-list-screen'), th = id('chat-thread-screen'), box = id('cin');
    if (tablet) {
      if (th.style.display !== 'none') { picked = true; list.style.display = 'flex'; W.rChatThreads(); }   // a conversation was open: exactly as it is, with the list beside it
      else if (on('chat')) W.showChatList();
    } else {
      var stay = on('chat') && th.style.display !== 'none' && (picked || D.activeElement === box || !!(box && box.value.trim()));
      list.style.display = stay ? 'none' : 'flex'; th.style.display = stay ? 'flex' : 'none';
      if (pass) { clearTimeout(pass.timer); pass = null; }
      if (on('chat')) W.rChatThreads();
    }
  }
  /** At the newest message when the keyboard comes up or the tablet turns: still at the newest message. */
  (function () {
    var m = id('cmsgs'), end = true; if (!m || !W.ResizeObserver) return;
    m.addEventListener('scroll', function () { end = m.scrollHeight - m.scrollTop - m.clientHeight < 40; }, { passive: true });
    new ResizeObserver(function () { if (end && m.clientHeight && W._ootTab()) m.scrollTop = m.scrollHeight; }).observe(m);
  })();
  if (W.OOT_TABLET) W.OOT_TABLET.changed(changed);

  W.OOT_TABLET_PANES = { sets: sets, openSet: openSet, setTime: setTime, songHeads: songHeads, keyBpm: keyBpm, chat: chat, thread: thread, passing: function () { return !!pass; },
    gigs: gigs, calFill: calFill, openDay: openDay, openEvent: openEvent, openRow: openRow, markAgenda: markAgenda, gigHost: gigHost, dropGigs: dropGigs, dayOpen: dayOpen, gigLaid: gigLaid, looked: looked, refreshGigs: refreshGigs, dayNames: dayNames, keyButton: keyButton,
    unpick: function () { tapped = false; calFill(); },   // a walkthrough: wait for a day to be tapped
    songHeld: songHeld, songAsked: songAsked, songSaved: songSaved, songPlace: songPlace, songShown: songShown, songNews: songNews, songAway: songAway, songFill: songFill, songFloat: songFloat, songClosed: songClosed, songStays: songStays, songKeep: songKeep,
    mates: mates, openMate: openMate, openContacts: openContacts, mateInto: mateInto,
    payHere: payHere, payAway: payAway, payPlace: payPlace, paySums: paySums, payPick: payPick, payFill: payFill, payLog: payLog, payPassing: function (ov) { return ov.classList.contains('oot-docked') && !paid.tapped; },
    songPick: function (sid) { song.id = String(sid); song.touched = true; },
    newBand: function () { tapped = false; shown = ''; mate.id = ''; mate.tapped = false; if (W._ootTab()) Object.keys(W.cardStates).forEach(function (k) { if (/^mem_/.test(k)) W.cardStates[k] = true; }); W._ootCalSelDate = null; songBand(); payDrop(); paid.id = ''; paid.tapped = false; } };
})();
