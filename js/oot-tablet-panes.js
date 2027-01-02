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
 *  Calendar   The month (or the Agenda) has the page to itself. A date that is tapped opens beside it (under it, held
 *             upright), until it is closed: its ✕, the device's Back, another month. A gig or rehearsal shows its details
 *             there, drawn by the functions that fill the Gig details window.
 *  Songs      Held sideways, a song is always open beside the list: Song details itself (#song-info-modal), docked. Held
 *             upright the list has the page, and a song that is tapped takes the page until it is closed (.song-page).
 *             Opened from anywhere else, or to add a song, it is the window it is on a phone. Changes that aren't saved
 *             wait when the page is needed elsewhere, and are put back when that song is shown here again.
 *
 *  Mates      Held sideways, Contacts (its own list and + Add contact, moved there) or a bandmate is always open beside
 *             the roster; a sub has no Contacts, so a bandmate is. Held upright the roster has the page, and the one that
 *             is tapped opens over it until it is closed.
 *
 *  Pay        The Pay log's heading is on the page, closed until it is tapped or someone arrives for a payout (PAY-LOG-SHUT:
 *             leaving the tab closes it). A payout that is tapped opens beside it (over it, held upright) until it is
 *             closed: the app's own payout sheet, set in the page.
 *
 * Nothing here runs on a phone: every caller asks _ootTab() first. Look: css/oot-tablet.css.
 */
(function () {
  'use strict';
  var W = window, D = document;
  function id(x) { return D.getElementById(x); }
  function side() { return !!(W.OOT_TABLET && W.OOT_TABLET.side()); }
  /** Closed: the row it came from, marked for a moment so the eye finds its place. */
  function flash(r) { if (!r) return; r.classList.add('was-open'); setTimeout(function () { r.classList.remove('was-open'); }, 1600); }
  /** Just opened under a finger that may tap twice: the second tap does nothing there. */
  function fresh(p) { p.classList.add('oot-fresh'); setTimeout(function () { p.classList.remove('oot-fresh'); }, 350); }
  function on(tab) { var s = id('sc-' + tab); return !!(s && s.classList.contains('on')); }
  function el(tag, cls, text) { var e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function mayEdit() { return !W._ootIsBandMode() || W._ootCan('setlist.update'); }

  // ── Setlists ─────────────────────────────────────────────────────────────────────────────────────────────────
  var spot = { list: 0, pane: 0 };
  function pane() {
    var p = id('sl-pane'); if (p) return p;
    p = el('section'); p.id = 'sl-pane'; p.setAttribute('aria-label', 'Open setlist');
    // Touched: from now on this is the setlist the person has open.
    p.addEventListener('pointerdown', function () { var s = p.getAttribute('data-id'); if (s && !W._expandedSetlistId) W._expandedSetlistId = s; }, true);
    id('sc-sets').insertBefore(p, id('se'));
    if (W.ResizeObserver) new ResizeObserver(fit).observe(p);
    // Where each side is, noted as it scrolls: reading it as the tab opens would lay out what is about to be drawn again.
    id('sc-sets').addEventListener('scroll', function (e) { var t = e.target; if (t.id === 'sll') spot.list = t.scrollTop; else if (t.classList && t.classList.contains('setlist-expanded-panel')) spot.pane = t.scrollTop; }, { capture: true, passive: true });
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
    var sc = id('sc-sets'), p = pane(), shown = false, end = null;
    var was = p.getAttribute('data-id') || '', at = spot.pane, listAt = spot.list;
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
        if (key !== was) spot.pane = 0;
        end = function () { fit(); if (key === was && at) panel.scrollTop = at; };
      },
      /** No setlists at all (or still loading, or an error): the app's own words, in the pane. */
      none: function (words) { if (listOnly) return; fill('', [words]); p.className = 'sl-none'; },
      done: function () {
        if (listOnly) {
          if (listAt) id('sll').scrollTop = listAt;
          // The editor's title in the colour the setlist has in the list beside it.
          var c = id('sll').querySelector('.sl-sel'), t = c && c.querySelector(':scope > div > div');
          if (t) { id('se').style.setProperty('--sl-title', t.style.backgroundImage); id('se').style.setProperty('--sl-stripe', c.style.borderLeftColor); }
          return;
        }
        if (!shown) { fill('', []); p.className = 'sl-none'; }
        if (end) end();   // measured once, when all of the tab is drawn
        if (listAt) id('sll').scrollTop = listAt;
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
  // The day beside the month is the app's own day drawer (#cal-drawer, openDayDrawer). tapped: one is open.
  var tapped = false, gigs = {}, shown = '';
  function q(s) { return D.querySelector(s); }
  function dayOf(ds) { return parseInt(ds.slice(8), 10); }
  function all() { return (W.events || []).concat(W._customEntriesAsRows()); }
  function dayItems(ds) { return W._ootDayItems(all().filter(function (e) { return e.date === ds; }), ds); }
  /** After the Calendar is drawn: the day that is open is drawn again; in another month it closes. */
  function calFill() {
    if (!on('cal') || !W._ootCalPane()) return;
    var sel = W._ootCalSelDate;
    if (tapped && sel && sel.indexOf(W.fD(W.CY, W.CM, 1).slice(0, 8)) === 0) W.openDayDrawer(dayOf(sel), null, { passive: true });
    else if (tapped || id('cal-drawer').firstChild) W.closeDayDrawer();
    else unmark();
  }
  function unmark() { D.querySelectorAll('#cgrid .dc.sel').forEach(function (c) { c.classList.remove('sel'); c.removeAttribute('aria-current'); }); markAgenda(); }
  /** closeDayDrawer: the month has the page to itself again. */
  function dayShut() {
    dropGigs(); if (!W._ootCalPane()) return;
    tapped = false; shown = ''; id('sc-cal').classList.remove('day-open'); id('cal-drawer').removeAttribute('data-tapped'); unmark();
  }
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
    var sc = id('sc-cal'); if (!sc.classList.contains('day-open')) { sc.classList.add('day-open'); fresh(id('cal-drawer')); }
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

  // ── Songs ──────────────────────────────────────────────────────────────────────────────────────────────────────
  var song = { id: '', sig: '', was: null, of: '', touched: false, turning: false }, waiting = {}, before = {};   // was: every box as the song (of) opened; waiting: band|song → the changed boxes only; before: every box as it was then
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
  /** May it sit beside the list now? Held sideways, Songs is in front, with nothing over it (as the tablet turns, a window over both stays over both). */
  function roomForSong() { return side() && on('songs') && (song.turning || !Array.prototype.some.call(D.querySelectorAll('.ov.on, .oot-sheet-ov'), function (e) { return e !== page() && W._ootBackVis(e); })); }
  function songPane() {
    var p = id('song-pane'); if (p) return p;
    p = el('section'); p.id = 'song-pane'; p.setAttribute('aria-label', 'Open song');
    ['pointerdown', 'input'].forEach(function (t) { p.addEventListener(t, function () { song.touched = true; }, true); });
    id('sc-songs').appendChild(p); return p;
  }
  var mark = null;   // where Song details lives as a window
  /* A turn is one arrangement of the page: everything is written first, and what needs the page measured waits in `after`. */
  var after = null, was = 0, pads = {};
  function measured(f) { if (after) after.push(f); else f(); }
  function move(into) {
    var m = page(), sb = id('song-info-scroll-body'), at = after ? was : sb ? sb.scrollTop : 0, a = D.activeElement, typing = a && m.contains(a) ? a : null;
    if (into) { if (!mark) { mark = D.createComment('song details'); m.parentNode.insertBefore(mark, m); } m.classList.add('oot-docked'); songPane().appendChild(m); }
    else { m.classList.remove('oot-docked'); if (mark) mark.parentNode.insertBefore(m, mark); }
    if (at) measured(function () { sb.scrollTop = at; });
    // The sheet's own top padding (js/oot-close.js reads it as the sheet arrives): known from last time, or the page is styled twice.
    var mo = m.querySelector('.mo'), p = '--oot-card-pad'; pads[!into] = mo.style.getPropertyValue(p); if (pads[!!into]) mo.style.setProperty(p, pads[!!into]);
    if (typing) try { typing.focus({ preventScroll: true }); } catch (e) {}
  }
  function songKeep() {
    if (!unsaved() || !song.was) return;
    var now = boxes(), diff = {}, n = 0; Object.keys(now).forEach(function (k) { if (now[k] !== song.was[k] || W._ootSiOver[W.SI_BOX[k]]) { diff[k] = now[k]; n++; } });
    if (n) { waiting[songKey(song.id)] = diff; before[songKey(song.id)] = Object.assign({}, song.was); }   // its own copy: news for the open page must not change what waits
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
  /** Held upright, a song opened in Songs has the page to itself. Not one opened over another tab, nor Add new song. */
  function songPage(is) { page().classList.toggle('song-page', !!is && !side() && on('songs')); }
  /** Notes grows with what is typed: the stylesheet does it (field-sizing), or here for a browser without that. */
  function growNotes() {
    if (W.CSS.supports('field-sizing', 'content')) return;
    var n = id('si-notes'); n.style.setProperty('--tab-notes', '0px'); n.style.setProperty('--tab-notes', (n.scrollHeight + 2) + 'px');
  }
  ['input', 'click'].forEach(function (t) { page().addEventListener(t, function (e) { if (W._ootTab() && e.target.closest && e.target.closest('.si-notes-sec')) setTimeout(growNotes, 0); }); });
  function songPlace(sid) { if (!W.CSS.supports('field-sizing', 'content')) setTimeout(growNotes, 0); var b = roomForSong(); songPage(!b); if (!b) song.last = on('songs') ? String(sid) : ''; if (docked() !== b) move(b); if (b) { if (song.id && song.id !== String(sid)) song.touched = true; song.id = String(sid); id('sc-songs').classList.remove('song-none'); } }
  function songShown(sid) {
    if (!docked() && !on('songs')) return;
    song.sig = songSig(sid); song.was = boxes(); song.of = String(sid);   // on a phone's page and held upright too: it may turn, or its window grow, with words typed since
    if (!W._ootTab()) return;
    putBack(sid); if (docked()) markSong(true);
  }
  function songAway() { return docked() && !on('songs'); }
  /** The open page took the band's news in these boxes (js/oot-app.js _ootSiNews), beside the list or on its own page (it may turn). left: one has the cursor in it, and waits. */
  function songNews(did, left) {
    if (!song.was || song.of !== String(W.editingSongId)) return;
    var now = boxes(); Object.keys(did).forEach(function (x) { song.was[x] = now[x]; });
    if (!left) song.sig = songSig(song.of);
  }
  function songFloat() { songPage(false); song.last = ''; if (!docked()) return; songKeep(); W._ootSaveForget('song-info-modal'); move(false); page().classList.remove('on'); }
  function songClosed() {
    songPage(false); if (!on('songs')) return;
    song.touched = false;   // closed: turned sideways one is only on show again
    var last = song.last; song.last = '';
    setTimeout(function () { if (!on('songs') || !W._ootTab()) return; songFill(); if (last && !side()) wasOpen(last); }, 0);
  }
  /** Back on the list: the song that was open, marked for a moment so the eye finds its place. */
  function wasOpen(sid) {
    var r = Array.prototype.find.call(D.querySelectorAll('#library-list .song-lib-card'), function (x) { return x.getAttribute('data-song') === sid; }); if (!r) return;
    var a = id('library-list').getBoundingClientRect(), b = r.getBoundingClientRect(); if (b.top < a.top || b.bottom > a.bottom) r.scrollIntoView({ block: 'nearest' });
    flash(r);
  }
  function markSong(show) {
    D.querySelectorAll('#library-list .song-lib-card').forEach(function (r) {
      var me = docked() && r.getAttribute('data-song') === song.id; r.classList.toggle('sel', me);
      if (me) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current');
      if (me && show) measured(function () { var l = id('library-list'), a = l.getBoundingClientRect(), b = r.getBoundingClientRect(); if (b.top < a.top || b.bottom > a.bottom) l.scrollTop += b.top - a.top - (a.height - b.height) / 2; });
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
  /** After the list is drawn: the song that is open stays open; else, held sideways, the first in the list. */
  function songFill() {
    if (!on('songs') || !W._ootIsBandMode()) return;
    if (docked() && !side()) undock(true);   // turned upright while another tab was open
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
    if (roomForSong()) W.showSongInfo((s || first).id); else markSong();
  }
  /** Closing Song details beside the list leaves it there (saved, or deleted: songFill opens another). The keyboard goes. */
  function songStays() { if (!docked()) return false; if (page().contains(D.activeElement)) D.activeElement.blur(); return true; }
  function songBand() { if (docked()) { move(false); page().classList.remove('on'); } song = { id: '', sig: '', was: null, touched: false }; }
  /** There is no room beside the list any more: a song the person was in stays open, over it; one that was only on show closes. */
  function undock(away) {
    var m = page(), stay = unsaved() || (song.touched && on('songs') && !away); move(false);
    if (stay) { songPage(true); song.last = song.id; } else { W._ootSaveForget('song-info-modal'); m.classList.remove('on'); song.id = ''; }
    markSong();
  }
  function songLayout(tablet, turn) {
    var m = page();
    if (turn && !on('songs')) return;   // out of sight: arranged when Songs is opened
    if (tablet) {
      songPage(m.classList.contains('on') && !docked() && W.editingSongId != null);
      if (!side() && docked()) { undock(); return; }
      if (m.classList.contains('on') && !docked() && W.editingSongId != null && roomForSong()) { move(true); song.id = String(W.editingSongId); song.touched = true; if (song.of !== song.id) { song.sig = songSig(song.id); song.was = boxes(); song.of = song.id; } }
      if (on('songs')) { if (turn) songFill(); else W.rLib(); }
      return;
    }
    songPage(false); if (docked()) undock();
    var p = id('song-pane'); if (p) p.remove(); id('sc-songs').classList.remove('song-none');
    D.querySelectorAll('#library-list .sel').forEach(function (r) { r.classList.remove('sel'); r.removeAttribute('aria-current'); });
  }

  // ── Mates ────────────────────────────────────────────────────────────────────────────────────
  /* Beside the roster: Contacts, or the bandmate whose card is open. Which one is the phone's own note (cardStates.mem_…),
     so a bandmate opened from Chat or Find opens here too; here only one is open at a time. A sub has no Contacts: the first
     bandmate is open until another is tapped. */
  var mate = { id: '', tapped: false, was: '', over: false, touched: false };   // over: held upright, the pane is open over the roster; touched: the person is in it, so it stays when the tablet turns
  var MATE_ICO = {
    ph: '<path d="M6.500 3.500h3l1.500 4.500-2 1.500a12 12 0 0 0 5.500 5.500l1.500-2 4.500 1.500v3a2 2 0 0 1-2 2A15.500 15.500 0 0 1 4.500 5.500a2 2 0 0 1 2-2z"/>',
    em: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 6.500 12 13l8.500-6.500"/>',
    addr: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    bday: '<path d="M4 20h16v-8H4zM4 15.500c2 1.500 3.300 1.500 5.300 0s3.300-1.500 5.400 0 3.300 1.500 5.300 0M8 12V9m4 3V9m4 3V9M8 6v.1M12 6v.1M16 6v.1"/>' };
  function pickMate() {
    var cs = W.cardStates, rows = W._ootMatesRows(), open = rows.map(function (m) { return String(m.id); }).filter(function (i) { return cs['mem_' + i] === false; });
    var fresh = open.filter(function (i) { return i !== mate.id; })[0];
    if (fresh) { mate.id = fresh; mate.tapped = true; } else if (!open.length) { mate.id = ''; mate.tapped = false; }
    if (!mate.id && side() && !W._ootCan('contacts.read') && rows.length) { mate.id = String(rows[0].id); mate.tapped = false; }
    rows.forEach(function (m) { cs['mem_' + m.id] = String(m.id) !== mate.id; });
  }
  function openMate(mid) {
    if (D.activeElement && id('contacts-pane') && id('contacts-pane').contains(D.activeElement)) D.activeElement.blur();
    W._ootMatesRows().forEach(function (m) { W.cardStates['mem_' + m.id] = String(m.id) !== String(mid); });
    if (!side() && !mate.over) fresh(id('mate-pane'));
    mate.id = String(mid); mate.tapped = mate.over = mate.touched = true; matesDraw();
  }
  function openContacts() {
    W._ootMatesRows().forEach(function (m) { W.cardStates['mem_' + m.id] = true; });
    if (!side() && !mate.over) fresh(id('contacts-pane'));
    mate.id = ''; mate.tapped = false; mate.over = mate.touched = true; matesDraw();
  }
  /** Drawn again, the roster where it was. */
  function matesDraw() { var b = id('band-body'), at = b.scrollTop; W.rBand(); if (b.scrollTop !== at) b.scrollTop = at; }
  /** Held upright: its ✕, the device's Back or a tap beside it. The roster has the page again. */
  function matesShut(quiet) {
    var was = mate.id, a = D.activeElement; if (a && a.closest && a.closest('#contacts-pane,#mate-pane')) a.blur();
    W._ootMatesRows().forEach(function (m) { W.cardStates['mem_' + m.id] = true; });
    mate.id = ''; mate.tapped = mate.over = mate.touched = false; matesDraw(); if (quiet === true) return;
    var r = was ? D.querySelector('#ml [data-mid="' + CSS.escape(was) + '"]') : id('contacts-pill'); flash(was ? r && r.closest('.mc') : r);
  }
  /** Another tab: held upright, one that was over the roster is closed when they come back. */
  function matesLeft() { if (W._ootTab() && on('band') && !side() && mate.over) matesShut(true); }
  function matesOpen() { return W._ootTab() && on('band') && !side() && mate.over; }
  /** What shows: held sideways one pane always; upright only one that was opened. */
  function matesShow() {
    var sc = id('sc-band'), pill = id('contacts-pill'), show = side() || mate.over, me = show && !mate.id;
    sc.classList.toggle('mate-open', !!mate.id); sc.classList.toggle('mates-over', !side() && mate.over); pill.classList.toggle('sel', me);
    if (me) pill.setAttribute('aria-current', 'true'); else pill.removeAttribute('aria-current');
  }
  /** Turned. Upright, one that was only on show closes; one the person was in stays, over the roster. */
  function matesTurn() {
    if (!id('contacts-pane')) return;
    if (!side()) {
      mate.over = mate.touched && on('band');
      if (!mate.over) { mate.touched = false; if (mate.id) { W.cardStates['mem_' + mate.id] = true; mate.id = ''; mate.tapped = false; mate.was = ''; id('mate-pane').textContent = ''; [].forEach.call(D.querySelectorAll('#ml>.mc.sel'), function (c) { c.classList.remove('sel'); c.removeAttribute('aria-current'); }); } }
    } else mate.over = false;
    matesShow();
    if (on('band') && side() && !mate.id && !W._ootCan('contacts.read')) W.rBand();   // a sub has no Contacts: the first bandmate
  }
  W._ootShowContacts = function () { if (!on('band')) W.go('band', id('tb-band')); openContacts(); };
  /** The roster is about to be drawn: the two panes are there, Contacts holds the app's list and + Add contact, and one shows. */
  function mates() {
    var sc = id('sc-band'), pill = id('contacts-pill'), list = id('contacts-list'), add = id('contacts-add-btn'), p = id('contacts-pane'), first = !p;
    if (first) {
      p = el('section'); p.id = 'contacts-pane'; p.setAttribute('aria-label', 'Contacts');
      var head = el('div', 'cp-head'); head.appendChild(el('h2', '', 'Contacts')); head.appendChild(add); head.appendChild(mateX('Close Contacts')); p.appendChild(head); p.appendChild(list);
      var mp = el('section'), scrim = el('div'); mp.id = 'mate-pane'; scrim.id = 'mates-scrim'; scrim.onclick = matesShut; sc.appendChild(scrim); sc.appendChild(mp); sc.appendChild(p);
      [mp, p].forEach(function (x) { ['pointerdown', 'input'].forEach(function (t) { x.addEventListener(t, function () { mate.touched = true; }, true); }); });
      pill.setAttribute('aria-controls', 'contacts-pane');
    }
    pickMate();
    matesShow();
    if (!mate.id) { id('mate-pane').textContent = ''; mate.was = ''; }
    if (!first && !W.cardStates['contacts-list'] && list.style.display === 'block') return;
    W.cardStates['contacts-list'] = false; list.style.display = add.style.display = 'block'; sc.classList.add('contacts-open');
    W.rContacts();
  }
  function mateX(label) { var b = el('div'); b.innerHTML = W._ootCloseHtml({ cls: 'mates-x', label: label }); b = b.firstChild; b.onclick = matesShut; return b; }
  /** The open bandmate, from the same facts a phone's open card has (js/oot-app.js rBand made them). */
  function mateInto(m, card, detail, how) {
    var p = id('mate-pane'), self = String(m.id) === String(W.ME), old = p.querySelector('.mp-body'), at = old && mate.was === String(m.id) ? old.scrollTop : 0;
    card.classList.add('sel'); card.setAttribute('aria-current', 'true');
    p.textContent = ''; p.setAttribute('aria-label', m.name);
    var head = el('div', 'mp-head'), t = el('div', 'mp-t'), inst = card.querySelector('span.mbr-inst'); t.appendChild(el('h2', '', m.name));
    if (inst) t.appendChild(el('p', '', inst.textContent)); head.appendChild(t);
    var acts = self ? '' : W._ootContactActs(m.name, how.ph, how.em);
    if (acts) { var a = el('div', 'mp-acts'); a.innerHTML = acts; head.appendChild(a); }
    head.appendChild(mateX('Close ' + m.name));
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
      [id('contacts-list'), id('contacts-add-btn')].forEach(function (n) { body.appendChild(n); }); p.remove(); id('mate-pane').remove(); id('mates-scrim').remove();
      mate.over = mate.touched = false; id('sc-band').classList.remove('mate-open', 'mates-over'); pill.classList.remove('sel'); pill.removeAttribute('aria-current'); pill.setAttribute('aria-controls', 'contacts-list'); mate.was = '';
      if (using) W.rContacts(); else W._collapseBandContactsForReset('tablet-off');   // looking something up: it stays open, under the roster
    } else if (!id('contacts-pane')) {   // a card or Contacts open on the phone's page stays open
      mate.over = mate.touched = on('band') && (id('sc-band').classList.contains('contacts-open') || W._ootMatesRows().some(function (m) { return W.cardStates['mem_' + m.id] === false; }));
    }
    W.rBand();
  }

  // ── Pay ──────────────────────────────────────────────────────────────────────────────────────
  var CHEV = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><polyline points="6 9.5 12 15.5 18 9.5"/></svg>';   // the arrow on Mates' Contacts
  var paid = { id: '', tapped: false, sig: '', at: 0, was: '', log: false, seek: false };   // the payout open beside the log; the log open; a row to bring into sight
  function payHere() { return W._ootTab() && on('pay'); }
  function payDock() { var o = id('oot-pay-split'); return o && o.classList.contains('oot-docked') ? o : null; }
  function payPane() {
    var p = id('pay-pane'); if (p) return p;
    p = el('section'); p.id = 'pay-pane'; p.setAttribute('aria-label', 'Open payout');
    p.addEventListener('pointerdown', function () { paid.tapped = true; }, true);
    p.addEventListener('scroll', function (e) { paid.at = e.target.scrollTop; }, true);
    // The row tapped is the payout this one becomes (its own tap opens it).
    id('pl').addEventListener('click', function (e) { var r = e.target.closest && e.target.closest('.pay-log-row[data-pay-id]'); if (r && payHere()) payPick(r.getAttribute('data-pay-id')); }, true);
    p.onclick = function (e) { if (e.target === p) payShut(); };   // held upright: a tap beside it
    id('sc-pay').appendChild(p); return p;
  }
  function payPick(x) { x = String(x); if (x === paid.id && payDock()) return; paid.id = x; paid.tapped = true; payLogOpen(true); }
  /** Sent to a payout from anywhere but its row (an alert, Home, a gig, one just logged): the log opens with that row in sight. */
  function paySent(x) { if (String(x) !== paid.id || !payDock()) paid.seek = true; payPick(x); }
  function payLogOpen(v) {
    var b = id('pay-log-btn'); paid.log = !!v; id('sc-pay').classList.toggle('pay-log-shut', !v && W._ootTab());
    if (b) b.setAttribute('aria-expanded', String(!!v));
  }
  /** The heading was tapped. Closing the log closes the payout that is open beside it. */
  function payLogTap() { if (paid.log && paid.id) payShut(); payLogOpen(!paid.log); }
  /** Another tab: Pay is as it was the first time when they come back, its log closed. */
  function payLeft() { paid.id = ''; paid.tapped = paid.seek = false; payDrop(); payMark(); payLogOpen(false); }
  /** The top of a payout beside the log: its date, and the three sums the sheet has in one line. */
  function paySums(line, gross, exp, net) {
    var e = W._ootE;
    return '<div class="onb-muted pp-line">' + e(line) + '</div><div class="pp-sums"><div><span>Gross</span><b>' + e(gross) + '</b></div><div><span>Expenses</span><b>' + (/[1-9]/.test(exp) ? '\u2212 ' : '') + e(exp) + '</b></div><div><span>To split</span><b>' + e(net) + '</b></div></div>';
  }
  /** The payout sheet was just drawn: set it in the page, with its own buttons in its heading. */
  function payPlace(ov) {
    if (!payHere()) return;
    var card = ov.querySelector('.oot-sheet-card'), top = card.firstElementChild, x = ov.querySelector('.ps-close'), body = el('div', 'pp-body'), t = el('div', 'pp-t'), acts = el('div', 'pp-acts');
    ov.classList.remove('oot-sheet-ov', 'oot-action-backdrop'); ov.classList.add('oot-docked'); ov.onclick = null; ov.style.zIndex = '';
    card.classList.remove('oot-action-sheet'); card.setAttribute('role', 'group'); card.removeAttribute('aria-modal');
    if (x) x.onclick = payShut;
    top.removeAttribute('style'); top.classList.add('pp-head');
    var name = top.querySelector('.onb-brand'), line = card.querySelector(':scope > .onb-muted');
    name.removeAttribute('style'); name.setAttribute('role', 'heading'); name.setAttribute('aria-level', '2'); t.appendChild(name);
    if (line) { line.removeAttribute('style'); t.appendChild(line); }
    ['.ps-share', '.ps-edit'].forEach(function (q) { var b = ov.querySelector(q); if (b) { b.removeAttribute('style'); acts.appendChild(b); } });
    while (top.firstChild) top.firstChild.remove();
    top.appendChild(t); if (x) top.appendChild(x); top.appendChild(acts);
    while (top.nextSibling) body.appendChild(top.nextSibling);
    card.appendChild(body);
    [].forEach.call(ov.querySelectorAll('.ps-row[data-member]'), function (r) { r.insertBefore(face(r), r.firstChild); });
    var p = payPane(); p.textContent = ''; p.appendChild(ov);
    if (!id('sc-pay').classList.contains('pay-open')) { id('sc-pay').classList.add('pay-open'); fresh(p); }
    if (paid.was !== paid.id) paid.at = 0; else if (paid.at) { var at = paid.at; measured(function () { body.scrollTop = at; }); }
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
    if (!h) { h = el('div'); h.id = 'pay-log-head'; h.setAttribute('role', 'heading'); h.setAttribute('aria-level', '2');
      h.innerHTML = '<button type="button" id="pay-log-btn" class="oot-gold-word" aria-controls="pl"><i aria-hidden="true"></i><b>Pay log' + CHEV + '</b><i aria-hidden="true"></i></button>'; h.firstChild.onclick = payLogTap; }
    if (h.nextSibling !== pl) pl.parentNode.insertBefore(h, pl);
    id('sc-pay').classList.toggle('pay-none', !rows.length); payLogOpen(paid.log);
    if (!rows.length) { payDrop(); return; }
    payPane();
    var ids = rows.map(function (r) { return r.getAttribute('data-pay-id'); });
    if (!paid.id || ids.indexOf(paid.id) < 0) { payShut(); return; }
    var sig = paySig(paid.id), o = payDock();
    if (!o || sig !== paid.sig || o.getAttribute('data-pay-id') !== paid.id) payOpen(paid.id);
    payMark();
  }
  /** Its ✕, or the device's Back: the log has the page to itself again. */
  function payShut() {
    var was = paid.id; paid.id = ''; paid.tapped = false; payDrop(); payMark();
    if (was && !side()) flash(Array.prototype.find.call(D.querySelectorAll('#pl .pay-log-row'), function (r) { return r.getAttribute('data-pay-id') === was; }));
  }
  function payMark() {
    [].forEach.call(D.querySelectorAll('#pl .pay-log-row[data-pay-id]'), function (r) { var s = r.getAttribute('data-pay-id') === paid.id; r.classList.toggle('sel', s); if (s) r.setAttribute('aria-current', 'true'); else r.removeAttribute('aria-current');
      if (s && paid.seek && r.getClientRects().length) { paid.seek = false; r.scrollIntoView({ block: 'nearest' }); } });
  }
  function payDrop() { var o = payDock(), p = id('pay-pane'); if (o) o.remove(); if (p) p.textContent = ''; paid.sig = ''; id('sc-pay').classList.remove('pay-open'); }
  /** News for the payout beside the log while another tab is showing: it isn't drawn over that tab, it is drawn anew when Pay is opened. */
  function payAway() { if (!payDock() || payHere()) return false; payDrop(); return true; }
  /** "Pay log" from anywhere else: the page, at the log, open. */
  function payLog() { if (!on('pay')) W.go('pay', id('tb-pay')); payLogOpen(true); var h = id('pay-log-head'); if (h) h.scrollIntoView({ block: 'start' }); }
  function payLayout(tablet) {
    if (tablet) {
      var log = id('oot-pay-log'), o = id('oot-pay-split');
      payLogOpen(!!log && on('pay'));   // a phone's window had the log up: it is open here
      if (log) { log.remove(); W.OOT_PAY_UI.restoreLog(); }
      if (o && !payDock() && on('pay')) { payPick(o.getAttribute('data-pay-id')); o.remove(); } else if (!payDock()) paid.id = '';
      if (on('pay')) W.rPay();
      return;
    }
    var keep = payDock() && paid.tapped && on('pay') ? paid.id : '';
    payDrop(); ['pay-pane', 'pay-log-head'].forEach(function (q) { var n = id(q); if (n) n.remove(); }); id('sc-pay').classList.remove('pay-none', 'pay-log-shut');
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
    if (W._ootTrailOn()) {
      var now = W._ootDrawerNow, ds = !on('cal') ? '' : tablet ? (now ? W.fD(now.CY, now.CM, now.day) : '') : tapped && shown && dayItems(shown).length ? shown : '';
      W.closeDayDrawer(); if (!tablet) { tapped = false; shown = ''; id('sc-cal').classList.remove('day-open'); }
      if (on('cal')) { W.rCal(); if (ds) W.oDy(dayOf(ds)); }
    }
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
    var m = id('cmsgs'), end = true, box = ''; if (!m || !W.ResizeObserver) return;
    var size = function () { return m.clientWidth + 'x' + m.clientHeight; };
    var look = function () { end = m.scrollHeight - m.scrollTop - m.clientHeight < 40; m._endAt = end ? m.scrollTop : null; };
    // Turned, the words wrap differently and the browser moves the talk to suit, before it says the box has a new size. That
    // isn't someone scrolling up: taken for it, the newest message stayed below the screen.
    m.addEventListener('scroll', function () { if (!box || box === size()) look(); }, { passive: true });
    new ResizeObserver(function () { if (!m.clientHeight) return; box = size(); if (end && W._ootTab()) m.scrollTop = m.scrollHeight; look(); }).observe(m);
  })();
  /** Turned: Song details moves (beside the list sideways, over it upright); a payout, a bandmate and Contacts are placed by the stylesheet. */
  function turned(at) {
    after = []; was = at || 0;
    var m = page(); song.turning = m.classList.contains('song-page') || !m.classList.contains('on');
    try { songLayout(true, true); song.turning = false; matesTurn(); if (!side() && !on('pay') && paid.id) payShut(); }
    finally { song.turning = false; var fs = after; after = null; fs.forEach(function (f) { f(); }); }
  }
  if (W.OOT_TABLET) { W.OOT_TABLET.changed(changed); W.OOT_TABLET.turned(turned, function () { var sb = docked() || page().classList.contains('song-page') ? id('song-info-scroll-body') : null; return on('songs') && sb ? sb.scrollTop : 0; }); }

  W.OOT_TABLET_PANES = { sets: sets, openSet: openSet, setTime: setTime, songHeads: songHeads, keyBpm: keyBpm, chat: chat, thread: thread, passing: function () { return !!pass; },
    gigs: gigs, calFill: calFill, openDay: openDay, openEvent: openEvent, openRow: openRow, markAgenda: markAgenda, gigHost: gigHost, dayShut: dayShut, dayOpen: dayOpen, gigLaid: gigLaid, looked: looked, refreshGigs: refreshGigs, dayNames: dayNames,
    unpick: function () { W.closeDayDrawer(); },   // a walkthrough: wait for a day to be tapped
    songHeld: songHeld, songAsked: songAsked, songSaved: songSaved, songPlace: songPlace, songShown: songShown, songNews: songNews, songAway: songAway, songFill: songFill, songFloat: songFloat, songClosed: songClosed, songStays: songStays, songKeep: songKeep,
    matesIsOpen: matesOpen, matesShut: matesShut, matesLeft: matesLeft, mates: mates, openMate: openMate, openContacts: openContacts, mateInto: mateInto,
    payHere: payHere, payIsOpen: function () { return payHere() && !!payDock(); }, payShut: payShut, payAway: payAway, payPlace: payPlace, paySums: paySums, payPick: paySent, payLeft: payLeft, payFill: payFill, payLog: payLog, payPassing: function (ov) { return ov.classList.contains('oot-docked') && !paid.tapped; },
    songPick: function (sid) { song.id = String(sid); song.touched = true; },
    newBand: function () { tapped = false; shown = ''; mate.id = ''; mate.tapped = mate.over = mate.touched = false; if (W._ootTab()) Object.keys(W.cardStates).forEach(function (k) { if (/^mem_/.test(k)) W.cardStates[k] = true; }); W._ootCalSelDate = null; songBand(); payLeft(); } };
})();
