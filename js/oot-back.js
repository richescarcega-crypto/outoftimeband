/**
 * CLOSE-BACK-ALL (the bandleader, Dec 25: "swiping was fragile, glitched, then closed the app on 2nd or 3rd swipe").
 * One history model for the phone's Back button and edge swipe, shared by every screen, sheet, menu and dialog.
 *
 * Why the old trap failed. It pushed three copies of the page at start-up and, on every Back, pushed one more from
 * inside the popstate handler. Chrome on Android skips history entries a page adds without a tap ("history
 * manipulation intervention": the entry the page leaves is marked skippable when pushState runs without user
 * activation). The start-up pushes and every push made during a Back gesture had no tap, so each Back marked one
 * more entry skippable; by the 2nd or 3rd swipe in a row the browser skipped all of them and left the app. Screens
 * the trap didn't know about (Create another band, the band chooser) also did nothing on Back, so a person swiped
 * again, and again, straight out of the app. Chrome also restored the scroll position on each same-page Back
 * (scrollRestoration "auto"), which made the page jump under the sheet: the "glitch".
 *
 * The model now: one history entry per open level, pushed at the tap that opened it (so Chrome keeps it), plus
 * one guard entry under them, armed at a tap. Every Back pops exactly one entry and closes exactly one level (the
 * app's _ootBackOne). A level closed with its own × gives its entry back (history.go(-n), ignored when it lands).
 * A Back never pushes unless a level is still open with no entry left for it (a screen that replaced the one
 * closed), so Back can't run out of entries while something is open.
 *
 * Return to where you came from (the bandleader, Dec 25: "when i tap an item, and then close that item ... i
 * should be taken back to the open menu where i navigated from"): a row tapped in a ⋮ menu (.oot-action-sheet)
 * remembers the menu. When the screen it opened is closed (×, Cancel, Back, a tap outside, Escape), the menu comes
 * back, scrolled where it was; the menu's own × or Back then closes it. Not when the row went somewhere instead
 * (another tab, another band) or opened nothing, nor after a Save, Send or Done finished the job. The same for a screen
 * opened from Find anything (back to the results, same words and scroll) and Help's search. Stage mode is the one
 * exception: it closes onto the setlist it played.
 *
 *   OOT_BACK.install({ levels, back, extra })  levels(): how many Backs it takes to reach Home with nothing open;
 *                                       back(): close the top level, return a name for it ('stay' when none);
 *                                       extra(): any other layers on screen (for the return to a menu)
 *   OOT_BACK.sync()                     reconcile now (after a programmatic open or close)
 *   OOT_BACK.depth()                    the history depth the app is at (0 = the entry the app opened on)
 *   OOT_BACK.closing(el)                mark a layer as on its way out (its close animates): not counted again
 */
(function (root) {
  if (root.OOT_BACK) return;
  var H = root.history, doc = root.document;
  var cfg = null, lastHref = '', cur = 0, ignore = 0, lowSince = 0, timer = null, lastIntent = 0, intentOn = null, heldUntil = 0, stats = { pushes: 0, gestureFree: 0, pops: 0, ignored: 0, gone: 0 };

  function now() { return Date.now(); }
  function levels() { try { return Math.max(0, cfg.levels() | 0); } catch (e) { return 0; } }
  function activeTap() { try { var u = root.navigator && root.navigator.userActivation; return u ? !!u.isActive : true; } catch (e) { return true; } }
  function push() {
    cur += 1;
    stats.pushes += 1; if (!activeTap()) stats.gestureFree += 1;
    try { H.pushState({ ootD: cur }, '', root.location.href); } catch (e) {}
  }
  function held() { return heldUntil > now(); }
  /** Bring the history depth to (levels + 1 guard). Up at once (a tap is in progress); down only once the lower
      count has held for a moment, so a sheet that hands over to the next one doesn't give its entry away. */
  function sync(fromTap) {
    if (!cfg || held()) return;
    lastHref = root.location.href;
    watchReturn();
    var want = levels() + 1;
    if (cur < want) {
      // Outside a tap, a push is made only for an open level (never for the guard alone): Chrome would mark the
      // entry under it skippable, and that is how the old trap ran out.
      if (!fromTap && !activeTap() && want - 1 <= cur) { lowSince = 0; return; }
      while (cur < want) push();
      lowSince = 0;
    } else if (cur > want && ignore === 0) {
      if (!lowSince) { lowSince = now(); later(260); return; }
      if (now() - lowSince < 240) { later(260 - (now() - lowSince)); return; }
      var n = cur - want; lowSince = 0;
      ignore += 1; cur = want; stats.gone += n;
      try { H.go(-n); } catch (e) { ignore -= 1; }
    } else lowSince = 0;
  }
  // Throttled, not debounced: a screen that animates for seconds must not hold the count back.
  function later(ms) { if (timer) return; timer = setTimeout(function () { timer = null; sync(false); }, Math.max(20, ms | 0)); }

  function onPop(e) {
    if (held()) return;
    var d = e && e.state && typeof e.state.ootD === 'number' ? e.state.ootD : 0;
    // Every entry is the same page: the address stays what the app last made it. An entry pushed while an invitation
    // or a notice link was in the address must not bring it back (BACK-URL: after joining, the invitation reappeared
    // in the address bar when the join screen's entries were given back, and a reload showed the invitation again).
    if (lastHref && root.location.href !== lastHref) { try { H.replaceState(e && e.state ? e.state : { ootD: d }, '', lastHref); } catch (x) {} }
    if (ignore > 0) { ignore -= 1; stats.ignored += 1; cur = d; later(30); return; }
    // Note what is open before Back closes it (a Back pressed the moment a screen came up, before any count ran).
    watchReturn();
    stats.pops += 1; cur = d; lastIntent = now(); intentOn = topLayer(null);
    var what = 'stay';
    if (backToLanded()) what = 'find-return';
    else try { what = cfg.back(); } catch (err) { try { console.warn('[back]', err); } catch (x) {} }
    root.__ootLastBack = what;
    watchReturn();
    // A level still open with no entry left for it (a screen that replaced the one closed): give it one now.
    var want = levels() + 1;
    if (cur < want - 1 || (cur === 0 && want > 1)) { while (cur < want) push(); }
    later(300);
  }

  // ── Return to the menu a screen was opened from ──
  var ROW = '.oot-action-sheet .songs-sheet-btn, .oot-action-sheet .cal-ev-item, .oot-action-sheet .oot-find-entry';
  var INTENT = '.oot-close, .songs-sheet-x, [aria-label^="Close"], [aria-label^="close"], [class*="-close"], [class*="-x "], [class$="-x"], .onb-back, .cancel, [data-close]';
  function shown(el) {
    if (!el || !el.isConnected) return false;
    if (closingNow(el)) return false;
    var cs = root.getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && el.getClientRects().length > 0;
  }
  /** Marked on its way out by a Back, and still showing what it showed then (a layer that went back a step inside
      itself, Help from a lesson to its list, has changed and is open). */
  function closingNow(el) { return !!(el && el._ootClosingAt && now() - el._ootClosingAt < 700 && el.innerHTML.length === el._ootClosingLen); }
  function tabNow() { var on = doc.querySelector('.sc.on'); return on ? on.id : ''; }
  function bandNow() { try { return typeof root._ootBandIdNow === 'function' ? String(root._ootBandIdNow() || '') : ''; } catch (e) { return ''; } }
  /** The layers on screen, bottom to top (what the person sees over the tab). */
  function layers() {
    var sel = '.oot-action-backdrop, .oot-sheet-ov, .ov.on:not(.oot-docked), #oot-help, #oot-find, #oot-fb, #oot-onboard, #oot-stage, #oot-stagemode, #oot-stageset, #oot-show, #oot-gc, #oot-flyer, #oot-flyer-view, #oot-pub, #oot-social, #oot-invite, #oot-media, #oot-links, #oot-prefs, #oot-roles, #oot-tonight, #oot-notice-sheet, #reh-sheet, #song-picker, #share-chooser-overlay, #app-confirm, #app-prompt, #oot-legal, [data-oot-layer]';
    var found = Array.prototype.slice.call(doc.querySelectorAll(sel));
    try { if (cfg && cfg.extra) cfg.extra().forEach(function (el) { if (found.indexOf(el) < 0) found.push(el); }); } catch (e) {}
    var list = found.filter(function (el) {
      if (!shown(el)) return false;
      if (el.hasAttribute && el.hasAttribute('data-oot-transit')) return false;   // a ⋮ Find tapped through, unseen (FIND-RETURN)
      for (var p = el.parentElement; p; p = p.parentElement) if (found.indexOf(p) >= 0 && shown(p)) return false;   // count the outer one only
      return true;
    });
    var z = function (el) { return parseInt(root.getComputedStyle(el).zIndex, 10) || 0; };
    list.sort(function (a, b) { var d = z(a) - z(b); return d || ((a.compareDocumentPosition(b) & 4) ? -1 : 1); });
    return list;
  }
  function topLayer(except) { var l = layers().filter(function (x) { return x !== except; }); return l.length ? l[l.length - 1] : null; }
  function scrollTopOf(el) { return el ? el.scrollTop : 0; }
  function setScroll(el, y) { if (!el) return; el.scrollTop = y; if (root.requestAnimationFrame) root.requestAnimationFrame(function () { el.scrollTop = y; }); }
  function scrollerIn(box, sel) {
    var c = sel ? box.querySelector(sel) : null; if (c) return c;
    var all = [box].concat(Array.prototype.slice.call(box.querySelectorAll('*')));
    for (var i = 0; i < all.length; i++) { var cs = root.getComputedStyle(all[i]); if (/(auto|scroll)/.test(cs.overflowY) && all[i].scrollHeight > all[i].clientHeight + 4) return all[i]; }
    return box;
  }
  /**
   * Where a screen was opened from, newest last: a ⋮ menu (from its row), Find anything (from Take me there or a
   * result), Help's search (from its Take me there). Closing the screen reopens the newest one, as it was (the same
   * query, scrolled where it was), even on another tab (Take me there moves tabs: the place it came from comes back
   * with it); the one under it then waits for that one to close in turn. A tap on a tab or another band starts over.
   */
  var rets = [], reopening = false;
  function pushRet(box, reopen, scrollSel, wait) {
    var sc = scrollerIn(box, scrollSel);
    var r = { bd: box, reopen: reopen, scrollSel: scrollSel, scroll: scrollTopOf(sc), at: now(), wait: wait || 1500, tab: tabNow(), band: bandNow(), under: topLayer(box), child: null, goneAt: 0 };
    rets.push(r);
    if (rets.length > 6) rets.shift();
    return r;
  }
  /** A walkthrough started from Find anything is still running: what the person taps inside it (a tab, a Save) is a step
      of the walkthrough, not leaving Find behind; its Exit brings Find back (FIND-RETURN). */
  function guideRunning() { for (var i = 0; i < rets.length; i++) if (rets[i].guide && rets[i].child && shown(rets[i].child)) return i; return -1; }
  /** Start over (the person went somewhere, or finished a job): everything above a running walkthrough goes. */
  function dropAll() { var g = guideRunning(); rets = g >= 0 ? rets.slice(0, g + 1) : []; }

  // Each press of a finger, mouse button or key: a click from a new press is a new tap, however soon it comes.
  var presses = 0;
  ['pointerdown', 'mousedown', 'touchstart', 'keydown'].forEach(function (k) { doc.addEventListener(k, function (e) { if (e.isTrusted) presses += 1; }, true); });
  doc.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    // Only a person's tap counts (Find's Take me there taps a hidden ⋮ row from code: that is not where they came from).
    if (!e.isTrusted) return;
    // Note what is open before this tap changes it (a × tapped the moment its screen came up).
    if (!reopening) watchReturn();
    // A tap on the page in the moment between a screen closing and its menu coming back: the person carried on from
    // the tab, so the menu stays closed (it must never pop up over what they tapped next).
    var pend = rets[rets.length - 1];
    if (!reopening && pend && pend.child && !shown(pend.child) && !(pend.child.isConnected && pend.child.contains(t))) dropAll();
    // FIND-RETURN: Take me there landed on a tab with nothing open over it (a hint: "Tap the date…"); the phone's Back
    // brings Find back until the person taps anything, which means they carried on from there.
    if (!reopening && pend && pend.landed) rets = [];
    // A tab in the tab bar, or the trail's ‹ Back to …: the person went somewhere; nothing to come back to.
    if (!reopening && t.closest('[id^="tb-"], #oot-trail-back')) dropAll();
    // A tap elsewhere before the row's screen came up (the row opened a panel in the tab, and the person carried on
    // from there): that row isn't where the next screen came from. Any later press counts, however quick (MENU-RETURN-
    // FAST: it waited 50 ms, so a tap that soon kept the row, and a ⋮ menu opened in the panel then brought the
    // Calendar ⋮ back over the list when it closed); only a click from the row's own press is passed over.
    var lastR = rets[rets.length - 1];
    if (lastR && !lastR.child && lastR.press !== presses && !(lastR.bd.isConnected && lastR.bd.contains(t))) rets.pop();
    var row = t.closest(ROW), bd = row && !row.hasAttribute('data-stay') && row.closest('.oot-action-backdrop');   // data-stay: the row works in its menu, and opens nothing
    if (bd) {
      var nr = pushRet(bd, bd._ootReopen ? function () { bd._ootReopen(); var all = doc.querySelectorAll('.oot-action-backdrop'); return all.length ? all[all.length - 1] : null; } : function () { doc.body.appendChild(bd); return bd; }, '.oot-action-sheet');
      nr.press = presses;
    }
    // FIND-BACK: Find anything → Take me there (or a song, gig, mate or lesson it found) → close it → Find, same words.
    var fgo = t.closest('#oot-find .fnd-go, #oot-find .fnd-body [data-l], #oot-find .fnd-body [data-k]');
    if (fgo && root.OOT_FIND) {
      var fb = doc.getElementById('oot-find'), fi = fb.querySelector('#fnd-input'), fq = fi ? fi.value : '';
      // The list scrolls in .fnd-card (FIND-RETURN: .fnd-body never scrolls, so the place was always lost).
      var fr = pushRet(fb, function () { return root.OOT_FIND.open({ q: fq, back: true }); }, '.fnd-card', 2500);
      fr.find = true;
      if (fgo.hasAttribute('data-guide')) fr.guide = true;   // ☝ Show me: a walkthrough, on the screen itself
    }
    // …and the same from Help's search (its Take me there).
    var hgo = t.closest('#oot-help .hlp-ff-go');
    if (hgo && typeof root._ootOpenHelp === 'function') {
      var hb = doc.getElementById('oot-help'), hi = hb.querySelector('#hlp-find-input'), hq = hi ? hi.value : '';
      pushRet(hb, function () {
        root._ootOpenHelp();
        var nb = doc.getElementById('oot-help'), ni = nb && nb.querySelector('#hlp-find-input');
        if (ni && hq) { ni.value = hq; ni.dispatchEvent(new Event('input', { bubbles: true })); }
        return nb;
      }, null, 2500);
    }
    // A close: the ×, Cancel or Back, or a tap on a layer’s own backdrop.
    var b = t.closest('button, a, [role="button"]');
    // Done is the end of the job, not a step back (the flyer's Words panel: "Done, back to the flyer"; Done after
    // feedback is sent or an invitation made): the person goes on from the screen under it, so the menu stays closed.
    if (b && /^\s*done\b/i.test(b.getAttribute('aria-label') || b.textContent || '')) {
      var rd = rets[rets.length - 1]; if (rd && rd.child && rd.child.contains(b)) rd.done = true;
      intentOn = null;
    } else if ((b && (b.matches(INTENT) || /^\s*(‹\s*)?(cancel|close|back|not now)\s*$/i.test(b.textContent || ''))) || (t.matches && t.matches('.oot-action-backdrop, .oot-sheet-ov, .ov'))) {
      lastIntent = now();
      // Which screen the close was for: only closing the screen the menu opened brings the menu back (a "Not now" on
      // a dialog that follows a Send is the end of that job, not a step back).
      intentOn = null; var ls = layers(); for (var i = ls.length - 1; i >= 0; i--) if (ls[i] === t || ls[i].contains(t)) { intentOn = ls[i]; break; }
      var gd = t.closest('#oot-guide'); if (gd) intentOn = gd;   // a walkthrough's ✕ Exit (it sits over every layer)
    }
  }, true);
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { lastIntent = now(); intentOn = topLayer(null); } }, true);

  // Stage mode is the one exception: after a song or a set the band is back on the setlist it played, not on a menu.
  // From Find anything only Stage mode itself is the exception: its printable setlist and Stage settings come back to the
  // results like any other screen (FIND-RETURN).
  function STAGE(el, r) { return !!(el && el.id && (r && r.find ? el.id === 'oot-stagemode' : /^oot-stage/.test(el.id))); }
  function watchReturn() {
    var r = rets[rets.length - 1]; if (!r) return;
    if (r.bd.isConnected && shown(r.bd)) { if (!r.child && now() - r.at > r.wait) rets.pop(); return; }   // the row kept its menu open
    var top = topLayer(null);
    if (!r.child) {
      if (r.guide) { var gd = doc.getElementById('oot-guide'); if (gd) { r.child = gd; return; } }
      // The same screen back by itself (Take me there found nothing to open, so Find stayed on its results): it is the
      // return already; the place under it now waits for it to close.
      if (top && r.bd.id && top.id === r.bd.id && top !== r.bd) { rets.pop(); var bl = rets[rets.length - 1]; if (bl) { bl.child = top; bl.goneAt = 0; } return; }
      if (top && top !== r.under) { r.child = top; if (STAGE(top, r)) r.done = true; return; }
      if (now() - r.at > r.wait) {
        // FIND-RETURN: Take me there went to a tab and opened nothing over it: the phone's Back brings the results back
        // (until the person taps anything there).
        if (r.find && !r.guide && !top) { r.landed = true; return; }
        rets.pop(); later(30);   // it opened nothing (a setting, a tab): nothing to come back to
      }
      return;
    }
    if (r.landed) return;
    if (shown(r.child)) { r.goneAt = 0; return; }
    if (top && top !== r.under) {   // one screen handed over to the next: follow it
      if (now() - lastIntent > 1200 || lastIntent < r.at) r.done = true;   // …after a Save or Send (a "Tell the band?" that follows): the job is done
      r.child = top; r.goneAt = 0; if (STAGE(top, r)) r.done = true; return;
    }
    // MENU-RETURN-FLASH (Dec 26: "it first flashes the tab I'm on … then the menu comes up"): a screen the person
    // closed themselves (its ×, Cancel, a tap outside, Escape or Back, made after the row was tapped) puts its menu
    // back in the same moment it goes, before the next frame is drawn: the menu is simply there, as if the screen was
    // lifted off it. Anything else that took a screen away (a Save, a Send, a redraw) is looked at again a moment later
    // before it is called closed: it may be gone for a moment only.
    var meant = !r.done && top === r.under && intentOn === r.child && lastIntent >= r.at && now() - lastIntent <= 1200;
    if (!meant) {
      if (!r.goneAt) { r.goneAt = now(); setTimeout(watchReturn, 200); return; }
      if (now() - r.goneAt < 180) return;
    }
    rets.pop();
    if (bandNow() !== r.band) { rets = []; return; }   // another band
    // Finished (saved, sent) or went elsewhere. The close must be one made after the row was tapped: a × tapped on the
    // screen before (then the menu, the row and a Send, all within a second) is not this screen's close.
    if (r.done || top !== r.under || now() - lastIntent > 1200 || lastIntent < r.at || intentOn !== r.child) { dropAll(); return; }
    var el = reopen(r);
    var below = rets[rets.length - 1];
    // The place under this one now waits for it to close (a running walkthrough keeps waiting for its Exit).
    if (el && below && !(below.guide && below.child && shown(below.child))) { below.child = el; below.goneAt = 0; }
  }
  /** The phone's Back on the tab Take me there landed on: Find comes back with its words (FIND-RETURN). */
  function backToLanded() {
    var r = rets[rets.length - 1];
    // Landed, or about to be: Take me there has had its moment to open something, and nothing is open.
    var going = false; try { going = !!(root.OOT_FIND && root.OOT_FIND.going && root.OOT_FIND.going()); } catch (e) {}
    if (!r || !(r.landed || (r.find && !r.guide && !r.child && !going)) || topLayer(null) || bandNow() !== r.band) return false;
    rets.pop();
    var el = reopen(r);
    if (!el) { rets = []; return false; }
    var below = rets[rets.length - 1];
    if (below) { below.child = el; below.goneAt = 0; }
    return true;
  }
  function usable(el) {
    if (!el.isConnected || !shown(el)) return false;
    var x = el.querySelector('.songs-sheet-x, .oot-close, [aria-label^="Close"]') || el.querySelector('.oot-action-sheet') || el;
    var b = x.getBoundingClientRect(); if (!b.width || !b.height) return false;
    var hit = doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return !!hit && el.contains(hit);
  }
  function reopen(r) {
    if (tabNow() !== r.tab) { var tb = doc.getElementById(r.tab.replace(/^sc-/, 'tb-')); if (tb) { reopening = true; try { tb.click(); } finally { reopening = false; } } }
    var el = null;
    try { el = r.reopen(); } catch (e) {}
    if (!el) return null;
    // A menu put back as it was can carry the hand-off's "not tappable" state (MENU-DIM-FLASH): clear it. And it must be
    // a menu a person can use, on top: otherwise take it away, never leave a sheet sitting in the page.
    try { el.style.pointerEvents = ''; var sh = el.querySelector('.oot-action-sheet') || el; sh.style.pointerEvents = ''; } catch (e) {}
    if (!usable(el)) { try { el.remove(); } catch (e) {} return null; }
    el.setAttribute('data-oot-returned', '1');
    setScroll(scrollerIn(el, r.scrollSel), r.scroll);
    return el;
  }

  function install(o) {
    if (cfg) return;
    cfg = o;
    try { if ('scrollRestoration' in H) H.scrollRestoration = 'manual'; } catch (e) {}
    // An app reopened on an entry it pushed before (a reload): count from here; older entries are passed over.
    var st = H.state; cur = st && typeof st.ootD === 'number' ? st.ootD : 0;
    root.addEventListener('popstate', onPop);
    // Entries are armed at a tap (Chrome keeps those). The click runs first, then whatever it opened is counted.
    ['click', 'touchend', 'keydown'].forEach(function (t) {
      root.addEventListener(t, function (e) {
        // TAP-LIGHT: a tab lights first and is drawn after that, so there is nothing to count yet (and counting measures the page, which would hold the light back).
        if (e.target && e.target.closest && e.target.closest('#tabs')) { setTimeout(function () { sync(true); }, 350); return; }
        sync(true); setTimeout(function () { sync(true); }, 0); setTimeout(function () { sync(false); }, 350); }, false);
    });
    // A level opened or closed without a tap (a notice, a deep link, a timer, a Save that closes its sheet).
    // MENU-RETURN-FLASH: a screen opened from a menu that has just been taken away is looked at in the same moment
    // (the observer runs before the next frame is drawn), not on the next count a moment later.
    var mo = new MutationObserver(function () { var r = rets[rets.length - 1]; if (r && r.child && !reopening && !shown(r.child)) watchReturn(); later(60); });
    var start = function () { mo.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] }); later(60); };
    if (doc.body) start(); else doc.addEventListener('DOMContentLoaded', start);
    // UPD-STUCK: a page load started here (location.replace, reload, a link to another page): leave the history alone
    // until it arrives. Phone, mail and download links don't count; a load that never leaves frees it after 15 s, a page
    // restored from the back-forward cache at once.
    var navSeenAt = 0;
    try {
      if (root.navigation && root.navigation.addEventListener) {
        root.navigation.addEventListener('navigate', function (e) {
          if (e && e.destination && !e.destination.sameDocument) navSeenAt = now();
          if (e && e.destination && !e.destination.sameDocument && e.navigationType !== 'traverse' && !e.downloadRequest && /^https?:/.test(e.destination.url || '')) hold(15000);
        });
      }
    } catch (e) {}
    // RELOAD-RACE (Dec 27): a load the browser starts itself (pull down to refresh, the reload button) sends no navigate
    // event, only beforeunload. Closing a card and pulling down at once lost the refresh: the card's entry was given back
    // with history.go(-1) 0.26 s later, which cancels the load still on its way. A navigate event just before (a page
    // load, or a phone, mail or text link that leaves the page here) has already decided. Coming back to the page still
    // here (a link another app opened, where the browser has no navigate event) frees it at once.
    var unloadHold = 0;
    root.addEventListener('beforeunload', function () { if (!navSeenAt || now() - navSeenAt > 1000) { hold(15000); unloadHold = heldUntil; } });
    doc.addEventListener('visibilitychange', function () { if (doc.hidden || !unloadHold) return; if (heldUntil === unloadHold) heldUntil = 0; unloadHold = 0; });
    root.addEventListener('pageshow', function (e) { if (e && e.persisted && heldUntil !== Infinity) heldUntil = 0; });
  }
  /** Leave the history alone: for good (no ms: the page is leaving), or for ms. */
  function hold(ms) {
    heldUntil = ms ? Math.max(heldUntil, now() + ms) : Infinity;
    if (timer) { clearTimeout(timer); timer = null; }
    lowSince = 0;
  }

  root.OOT_BACK = {
    install: install, sync: function () { sync(false); }, depth: function () { return cur; }, hold: function () { hold(0); },
    /** The app said a job finished (its note: Posted, Saved, Sent, Copied…) on a screen opened from a menu: closing
        that screen afterwards goes on from the tab, not back to the menu (the job is done, as after a Save). */
    finished: function (msg) {
      msg = String(msg == null ? '' : msg);
      if (/\b(not|couldn.t|could not|failed|unable|can.t)\b/i.test(msg) || !/\b(posted|saved|sent|shared|copied|published|created|booked|added|invited)\b/i.test(msg)) return;
      var r = rets[rets.length - 1]; if (r && r.child && shown(r.child)) r.done = true;
    },
    /** A screen opened from a menu has just closed and its menu is about to come back (read-only). */
    returning: function () { var r = rets[rets.length - 1]; return !!(r && r.child && !shown(r.child)); },
    closing: function (el) { if (el) { el._ootClosingAt = now(); el._ootClosingLen = el.innerHTML.length; } }, closingNow: closingNow, shown: shown, layers: layers,
    _stats: function () { return Object.assign({ depth: cur, levels: cfg ? levels() : 0, ignore: ignore, ret: rets.length, child: rets.length && rets[rets.length - 1].child ? (rets[rets.length - 1].child.id || String(rets[rets.length - 1].child.className)) : null }, stats); }
  };
})(typeof window !== 'undefined' ? window : this);
