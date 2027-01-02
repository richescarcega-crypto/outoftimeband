/**
 * Canceling a gig or a rehearsal, and what everyone sees afterwards (Rich, Dec 9: "a venue calls to cancel; I open the
 * app, tap Home's next-gig pill … there's no way to cancel there").
 *
 *   - The gig page (#oot-show) gets a leader-only ⋮ beside its ×: Edit gig, Send a gig change, Cancel gig, Share. The
 *     full-width gold Edit button is gone. The page's top is quieter: an "On" / "Canceled" chip beside the date, and the
 *     sync box only when the phone is offline, has changes waiting, or last heard from the band a while ago.
 *   - (Who needs to know, in all three sheets: js/oot-pickers.js.)
 *   - One Cancel rehearsal for every rehearsal (confirmed from a proposal or added by hand), owners and admins only,
 *     working like Cancel gig: the event stays on the calendar marked canceled, the chosen bandmates get the in-app notice
 *     (gigNotices, the same records and rules as a gig change) and a phone alert, and the person canceling can give a
 *     reason. A rehearsal confirmed from a proposal also marks its proposal Canceled (keeping the event).
 *   - Home never jumps to "No gig yet" right after a cancel: the pill shows "Canceled · <name> · <date>" (muted red)
 *     until that date passes, or the next live one with a "1 canceled" line. Same for rehearsals.
 *   - Calendar Month: a day whose only gig (or rehearsal) is canceled gets a muted, struck marker and no gold/blue day
 *     look; Agenda mutes a canceled row's type chip and an all-canceled day's header.
 *   - The bandmate's notice reads "<Name> is canceled" / "<date> · <reason>".
 *   - Calendar header "Next gig / Next rehearsal" badges in Gold Leaf with the shared event-type icons
 *     (js/oot-event-types.js: ticket = gig, microphone = rehearsal), and the calendar key as a labelled "Key" chip.
 *   - Rehearsal Details: the date once (in the header line), and an empty read view collapsed to one line,
 *     "No focus, songs or notes yet · Add" (Add for leaders only).
 *
 * The pure parts (top) are unit-tested in workspace-proof/test/event-cancel.unit.test.mjs; the rest runs in the app and
 * uses index.html's globals (events, gigDetails, members, ME, GC(), _ootPushGigChange, …).
 */
(function (root) {
  'use strict';

  // ── Pure ─────────────────────────────────────────────────────────────────────────────────────────────────────────

  /** How long the gig page waits before saying the phone hasn't heard from the band (ms). */
  var STALE_MS = 15 * 60 * 1000;
  /** TONIGHT-SYNC-JUMP: a change from this phone is only worth a note once it has waited this long (ms) online. */
  var PENDING_MS = 1500;

  /** Say "N changes from you waiting to sync"? Offline, at once; online, only once the oldest has waited PENDING_MS
   *  (a Got it normally lands in well under a second, and a note that flashes for it makes the screen jump).
   *  Once said (o.shown), it stays until the change lands: back online, it doesn't vanish and come back. */
  function pendingShown(o) {
    o = o || {};
    if (!(o.pending > 0)) return false;
    if (o.shown || o.online === false || o.pendingSince == null) return true;
    return (o.now || Date.now()) - o.pendingSince >= PENDING_MS;
  }

  /** Show the gig page's sync box? Only when offline, with changes waiting (see pendingShown), or not checked for a while. */
  function syncShown(o) {
    o = o || {};
    if (o.online === false) return true;
    if (pendingShown(o)) return true;
    if (o.syncedAt && (o.now || Date.now()) - o.syncedAt > STALE_MS) return true;
    return false;
  }

  /**
   * Home's pill for one event type, given its items from today on ({ id, date, title, canceled, over }; today's
   * rehearsal that has ended is `over`):
   *   { mode: 'canceled', item, more }  no live one: show the soonest canceled one until its date passes
   *   { mode: 'extra', count }          a live one comes later: it shows, with "N canceled" for the canceled ones before it
   *   null                              nothing canceled to mention
   */
  function twinState(items, today) {
    var live = [], cx = [];
    (items || []).forEach(function (x) {
      if (!x || !x.date || x.date < today) return;
      if (x.canceled) cx.push(x); else if (!(x.date === today && x.over)) live.push(x);
    });
    cx.sort(function (a, b) { return a.date.localeCompare(b.date); });
    if (live.length) {
      var next = live.map(function (x) { return x.date; }).sort()[0];
      var before = cx.filter(function (x) { return x.date < next; }).length;
      return before ? { mode: 'extra', count: before } : null;
    }
    if (cx.length) return { mode: 'canceled', item: cx[0], more: cx.length - 1 };
    return null;
  }

  /** One day in Month: which types still happen (live) and which only have canceled events (canceled). */
  function dayTypes(dayEvents, isCanceled) {
    var live = [], canceled = [];
    ['gig', 'rehearsal', 'blackout'].forEach(function (t) {
      var of = (dayEvents || []).filter(function (e) { return e && e.type === t; });
      if (!of.length) return;
      if (t !== 'blackout' && of.every(function (e) { return isCanceled ? isCanceled(e) : !!e.canceled; })) canceled.push(t);
      else live.push(t);
    });
    return { live: live, canceled: canceled };
  }

  /**
   * A notice as the bandmate reads it. Cancellations: "<Name> is canceled" over "<date> · <reason>" (the band's name only
   * when it's another band than the one on screen). Changes keep their headline over "<gig> · <date>".
   */
  function noticeText(n, opts) {
    n = n || {}; opts = opts || {};
    var date = opts.date || '';
    var other = opts.bandName && opts.otherBand ? opts.bandName + ': ' : '';
    if (n.kind === 'cancel') {
      var name = n.gigTitle || (n.eventType === 'rehearsal' ? 'Rehearsal' : 'Gig');
      return { head: other + name + ' is canceled', sub: [date, n.note].filter(Boolean).join(' · '), cancel: true };
    }
    return { head: (opts.bandName ? opts.bandName + ': ' : '') + (n.title || ''), sub: [n.gigTitle, date].filter(Boolean).join(' · '), cancel: false };
  }

  var api = { syncShown: syncShown, pendingShown: pendingShown, PENDING_MS: PENDING_MS, twinState: twinState, dayTypes: dayTypes, noticeText: noticeText, STALE_MS: STALE_MS };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (!root || !root.document) return;
  root.OOT_EVENT_CANCEL = api;

  // ── In the app ───────────────────────────────────────────────────────────────────────────────────────────────────
  var W = root;
  function g(name) { return W[name]; }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function isLeader() { try { return g('_ootIsBandMode')() && g('_ootIsBandAdmin')(); } catch (e) { return false; } }
  function evCanceled(ev) { var d = (g('gigDetails') || {})[String(ev && ev.id)] || {}; return !!(ev && (ev.canceled || d.canceled)); }
  function icon(key, size) { try { return W.OOT_EVT ? W.OOT_EVT.icon(key, size || 14) : ''; } catch (e) { return ''; } }
  api.evCanceled = evCanceled;

  // Home's twin pills ─────────────────────────────────────────────────────────────────────────────────────────────
  function twinItems(type) {
    var today = g('_ootTodayIso')();
    return (g('events') || []).filter(function (e) { return e && e.type === type && e.date && e.date >= today; }).map(g('_ootTwinItem'));
  }
  /** The pill's HTML when only canceled events are left (index.html's _ootRenderTwin asks before "No gig yet"). */
  api.twinPill = function (type) {
    var st = twinState(twinItems(type), g('_ootTodayIso')());
    if (!st || st.mode !== 'canceled') return null;
    var x = st.item, gig = type === 'gig';
    var when = g('_ootTwinWhen')(x.date, type);
    return '<button type="button" class="oot-pill ' + (gig ? 'oot-pill-gig' : 'oot-pill-reh') + ' oot-pill-cx" data-type="' + type + '" data-state="canceled" data-event="' + esc(x.id) + '"' +
      ' aria-label="Canceled: ' + esc(x.title) + ', ' + esc(when) + '">' +
      '<span class="op-k">CANCELED</span><span class="op-m">' + esc(x.title) + '</span>' +
      '<span class="op-s">' + esc(when) + (st.more ? ' · ' + st.more + ' more canceled' : '') + '</span></button>';
  };
  /** A live pill with canceled ones before it: "1 canceled" (index.html already writes it for the same day). */
  api.twinExtra = function (el) {
    ['gig', 'rehearsal'].forEach(function (type) {
      var b = el && el.querySelector('.oot-pill[data-type="' + type + '"]');
      if (!b || b.querySelector('.op-x') || /none|canceled/.test(b.getAttribute('data-state') || '')) return;
      var st = twinState(twinItems(type), g('_ootTodayIso')());
      if (!st || st.mode !== 'extra') return;
      var s = document.createElement('span'); s.className = 'op-x'; s.textContent = st.count + ' canceled before it';
      b.appendChild(s);
    });
  };

  // The gig page (#oot-show) ───────────────────────────────────────────────────────────────────────────────────────
  /** The leader's ⋮ beside the ×; index.html's _ootRenderShow calls this after each render. */
  api.decorateShow = function (ov, ev) {
    if (!ov || !ev || !isLeader()) return;
    var top = ov.querySelector('.sv-top'), close = ov.querySelector('.sv-close');
    if (!top || top.querySelector('.sv-kebab')) return;
    var kb = g('_ootPopKebab')('Gig options', function (btn) {
      var canceled = evCanceled(ev);
      g('_ootPopMenu')(btn, 'show-' + ev.id, [
        { label: '✎ Edit gig', cls: 'sv-m-edit', fn: function () { W._ootEditReturn = { id: ev.id, to: 'show' }; W._ootEditFollow = null; g('_r366OpenGigEdit')(ev); } },
        canceled ? null : { label: '⇄ Send a gig change…', cls: 'sv-m-change', fn: function () { g('_ootOpenGigChange')(ev, {}); } },
        canceled ? null : { label: '⊘ Cancel gig…', sub: 'Stays on the calendar as canceled; tells the band', cls: 'sv-m-cancel oot-danger-row', danger: true, fn: function () { g('_ootOpenGigChange')(ev, { cancel: true }); } },
        { label: '⇧ Share gig', cls: 'sv-m-share', fn: function () { g('_ootShareEvent')(ev); } }
      ], { title: 'Gig options', sub: (ev.title || 'Gig') + (ev.date && g('_ootEventWhen') ? ' · ' + g('_ootEventWhen')(ev) : '') });
    });
    kb.classList.add('sv-kebab');
    if (close && close.parentNode) close.parentNode.insertBefore(kb, close); else top.appendChild(kb);
  };
  /** The status chip beside the date. */
  api.statusChip = function (canceled) {
    return canceled ? '<span class="sv-status" data-status="canceled">Canceled</span>' : '<span class="sv-status" data-status="on">On</span>';
  };

  // Cancel rehearsal ───────────────────────────────────────────────────────────────────────────────────────────────
  /** The sheet: what's canceled, an optional reason, who to tell (default: every active non-guest bandmate), a red button. */
  api.openRehearsalCancel = function (ev, after) {
    if (!ev) return;
    if (!isLeader()) { g('toast')('Only an owner or admin can cancel a rehearsal.', { tone: 'error' }); return; }
    if (evCanceled(ev)) { g('toast')('This rehearsal is already canceled.', { tone: 'info' }); return; }
    var ag = typeof g('_getAgenda') === 'function' ? (g('_getAgenda')(ev.id) || {}) : {};
    var clock = g('_ootClock') || function (t) { return t; };
    var st = ag.startTime || ev.startTime || '', en = ag.endTime || ev.endTime || '';
    var when = g('_ootNoticeDate')(ev.date) + (st ? ' · ' + clock(st) + (en ? '–' + clock(en) : '') : '');
    var ov = document.getElementById('oot-rc'); if (ov) ov.remove();
    ov = document.createElement('div'); ov.id = 'oot-rc'; ov.className = 'oot-sheet-ov'; document.body.appendChild(ov);
    ov.innerHTML = '<div class="onb-card oot-sheet-card"><div style="display:flex;align-items:center;gap:8px;"><div class="onb-brand" style="flex:1;margin:0">Cancel rehearsal</div>' + g('_ootCloseBtn')('inv-close rc-close') + '</div>' +
      '<div class="gc-gig"><b>' + esc(ev.title || 'Rehearsal') + '</b> · ' + esc(when) + (ev.note ? ' · ' + esc(ev.note) : '') + '<br><span class="onb-muted">' + esc(g('_ootBandName')()) + '</span></div>' +
      '<div class="onb-muted">It stays on the calendar marked <b>Canceled</b>. The people below get a notice in the app and a phone alert where they have them turned on.</div>' +
      '<label class="onb-label">Reason (optional)<input class="onb-input rc-note" maxlength="300" placeholder="e.g. Drummer is sick"></label>' +
      '<div class="rc-who-box"></div>' +
      '<div class="onb-error rc-err" style="display:none"></div>' +
      '<button type="button" class="onb-primary oot-danger-btn rc-save"></button></div>';
    var q = function (s) { return ov.querySelector(s); };
    // Who needs to know: the shared list (js/oot-pickers.js), the same as Cancel gig and Change the gig.
    var who = null;
    var recipients = function () { return who ? who.recipients() : []; };
    var upd = function () { q('.rc-save').textContent = W.OOT_PICKERS.whoButton('cancel-rehearsal', recipients().length, !!(who && who.havePeople())); };
    who = W.OOT_PICKERS.who(q('.rc-who-box'), { cls: 'rc-r', onChange: upd });
    upd();
    q('.rc-close').onclick = function () { ov.remove(); };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    q('.rc-save').onclick = function () {
      var btn = q('.rc-save'); btn.disabled = true;
      var res = api.cancelRehearsal(ev, { recipients: recipients(), note: q('.rc-note').value });
      res.then(function (r) {
        ov.remove();
        if (r.already) { g('toast')('This rehearsal was already canceled — nothing more to do.', { tone: 'info', duration: 5000 }); return; }
        if (r.conflict) { g('toast')('Someone changed this rehearsal a moment ago. Nothing was saved — open it again.', { tone: 'error', duration: 6000 }); return; }
        if (typeof after === 'function') { try { after(); } catch (e) {} }
        r.push.then(function (push) {
          var n = r.notified;
          g('toast')('Rehearsal canceled' + (n ? ' — notice sent to ' + n + g('_ootToldSuffix')(push) : ''), { tone: 'success', duration: 5000 });
        });
      }, function (err) { btn.disabled = false; g('_ootBandWriteFailed')(err, 'rehearsal'); });
    };
  };

  /**
   * The cancellation itself: one transaction marks the event and its details canceled and writes one notice per chosen
   * bandmate (js/oot-gig-change.js apply(); a second phone canceling at the same moment finds it already canceled).
   * Then, for a rehearsal confirmed from a proposal, the proposal is marked Canceled (the event is kept), and the phone
   * alerts go out. Resolves { already } | { conflict } | { notified, push }.
   */
  api.cancelRehearsal = function (ev, o) {
    var GC = W.OOT_GIG_CHANGE, db = g('db'), bandId = g('_ootBandIdNow')();
    var det = (g('gigDetails') || {})[String(ev.id)] || {};
    var built = GC.build({ kind: 'cancel', gigId: ev.id, gig: { title: ev.title || 'Rehearsal', date: ev.date }, recipients: o.recipients || [], note: o.note || '',
      by: g('ME'), byName: g('myName'), lines: [], eventType: 'rehearsal' });
    var gigUpdate = { canceled: true, canceledAt: Date.now(), canceledBy: String(g('ME')), cancelNote: built.change.note, eventType: 'rehearsal' };
    return GC.apply({ db: db, bandId: bandId, gigId: String(ev.id), expectLastChangeId: det.lastChange ? det.lastChange.id : null, built: built,
      gigUpdate: gigUpdate, eventUpdate: { canceled: true }, guard: function (c) { return c.canceled ? { alreadyCanceled: true } : null; } }).then(function (res) {
      if (res.alreadyCanceled || res.already) return { already: true };
      if (res.conflict) return { conflict: res.conflict };
      var n = built.change.recipients.length;
      if (ev.proposalId) {
        try { g('_ootRehStore')().cancelRehearsal(ev.proposalId, [], { keepEvent: true, notified: n }).catch(function (e) { try { console.warn('[rehearsal] proposal not marked canceled', e && e.code); } catch (_) {} }); } catch (e) {}
      }
      return { notified: n, push: g('_ootPushGigChange')(ev, built, { venue: ev.note || '' }) };
    });
  };

  // Rehearsal Details ──────────────────────────────────────────────────────────────────────────────────────────────
  /** After index.html's _r382OpenRehearsalDetails: the date once, the empty read view in one line, canceled + Got it. */
  api.decorateRehearsal = function (ev, into) {   // into: a tablet's day pane
    var body = into || document.getElementById('gd-body'); if (!body || !ev) return;
    var d = typeof g('_r382RehearsalData') === 'function' ? g('_r382RehearsalData')(ev) : {};
    var fieldOf = function (label) { var l = Array.prototype.find.call(body.querySelectorAll('.r366-gig-label'), function (x) { return x.textContent.trim().toLowerCase() === label; }); return l ? l.parentNode : null; };
    // The date is in the header line already.
    var df = fieldOf('date'); if (df) df.remove();
    var empty = !String(d.focus || '').trim() && !(d.songs || []).length && !String(d.notes || '').trim();
    if (empty) {
      ['focus / goals', 'songs', 'notes'].forEach(function (k) { var f = fieldOf(k); if (f) f.remove(); });
      var line = document.createElement('div'); line.className = 'rc-empty';
      line.innerHTML = '<span>No focus, songs or notes yet</span>' + (isLeader() ? ' · <button type="button" class="rc-add">Add</button>' : '');
      var grid = body.querySelector('.r366-gig-grid'); if (grid && grid.nextSibling) body.insertBefore(line, grid.nextSibling); else body.appendChild(line);
      var add = line.querySelector('.rc-add');
      if (add) add.onclick = function () { if (into) { g('_ootEditEvent')(ev); return; } W._ootEditReturn = { id: ev.id, to: 'details' }; W._ootEditFollow = null; g('openRehearsalSheet')(ev); };
    }
    api.decorateRehearsalNotice(ev, into);
  };
  /** Canceled box and my notice's Got it (refreshed when my notices change). */
  api.decorateRehearsalNotice = function (ev, into) {
    var body = into || document.getElementById('gd-body'); if (!body || !ev) return;
    var old = body.querySelector('#oot-rc-box'); if (old) old.remove();
    var det = (g('gigDetails') || {})[String(ev.id)] || {};
    var bandId = g('_ootBandIdNow')();
    var notices = ((g('_ootNotices') || {}).byBand || {})[bandId] || [];
    var mine = notices.filter(function (n) { return String(n.gigId) === String(ev.id) && !n.supersededBy; }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); })[0];
    if (!evCanceled(ev) && !mine) return;
    var box = document.createElement('div'); box.id = 'oot-rc-box';
    var html = '';
    if (evCanceled(ev)) html += '<div class="gc-canceled"><b>Canceled</b>' + (det.canceledBy ? ' by ' + esc(g('_ootRehName')(det.canceledBy)) : '') + (det.cancelNote ? ' · ' + esc(det.cancelNote) : '') + '</div>';
    if (mine) {
      html += '<div class="gc-mine" data-state="' + W.OOT_GIG_CHANGE.state(mine) + '"><div class="gc-kicker">REHEARSAL CANCELED · FROM ' + esc(String(g('_ootRehName')(mine.by)).toUpperCase()) + '</div>' +
        (mine.note ? '<div class="ns-note">“' + esc(mine.note) + '”</div>' : '') +
        (mine.ackAt ? '<div class="gc-acked">✓ You acknowledged this</div>' : '<button type="button" class="onb-primary gc-ack rc-ack" style="margin-top:8px">Got it</button>') + '</div>';
      var opened = function () { if (!mine.readAt) g('db').doc('bands/' + bandId + '/gigNotices/' + mine.id).update({ readAt: Date.now() }).catch(function () {}); };
      if (into) W.OOT_TABLET_PANES.looked(into, opened); else opened();
    }
    box.innerHTML = html;
    var hero = body.querySelector('.r366-gig-hero');
    if (hero && hero.nextSibling) body.insertBefore(box, hero.nextSibling); else body.insertBefore(box, body.firstChild);
    var ack = box.querySelector('.rc-ack');
    if (ack) ack.onclick = function () { ack.disabled = true; g('_ootAckNotice')(bandId, mine); };
  };
  /** My notices changed: refresh an open Rehearsal Details. */
  api.refreshOpen = function () {
    var m = document.getElementById('gig-detail-modal'), body = document.getElementById('gd-body');
    if (!m || !m.classList.contains('on') || !body || !body.classList.contains('r382-rh-detail-body')) return;
    var id = api._openReh; if (!id) return;
    var ev = (g('events') || []).find(function (e) { return String(e.id) === String(id); });
    if (ev) api.decorateRehearsalNotice(ev);
  };

  // Calendar header badges ─────────────────────────────────────────────────────────────────────────────────────────
  api.decorateHeader = function () {
    [['cal-next-gig-widget', 'gig'], ['cal-next-rehearsal', 'rehearsal']].forEach(function (p) {
      var b = document.getElementById(p[0]); if (!b || b.querySelector('.cnx-ico')) return;
      var s = document.createElement('span'); s.className = 'cnx-ico'; s.setAttribute('aria-hidden', 'true'); s.innerHTML = icon(p[1], 13);
      b.insertBefore(s, b.firstChild);
    });
  };

  // ── Styles ───────────────────────────────────────────────────────────────────────────────────────────────────────
  var X5 = ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5)';
  var G = '#sc-cal #cgrid-wrap #cgrid';
  var HB = X5 + ' body.oot-band-mode #sc-cal #calendar-hero';
  var CSS = [
    // Gig page: ⋮ beside ×, the status chip by the date.
    '#oot-show .sv-top>div:first-child{flex:1 1 auto;min-width:0}',
    '#oot-show .sv-kebab{width:34px;height:34px;border-radius:50%;flex-shrink:0;background:var(--sh-quiet-bg,rgba(255,255,255,.10));border:0;color:var(--sh-quiet-ink,#d6e4f7);font-size:20px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}',
    '#oot-show .sv-status{display:inline-flex;align-items:center;gap:5px;margin-left:8px;padding:1px 9px;border-radius:999px;font-family:"Exo 2",sans-serif;font-size:12px;font-weight:700;letter-spacing:.02em;vertical-align:1px;border:1px solid currentColor}',
    '#oot-show .sv-status::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor}',
    '#oot-show .sv-status[data-status="on"]{color:var(--sh-ok,#6fe3b8)}',
    '#oot-show .sv-status[data-status="canceled"]{color:var(--sh-bad,#ffb0b6)}',
    '#oot-show .sv-cxnote{margin-top:8px}',
    // Sheets and menus opened from the gig page sit above it.
    'body :is(#oot-gc,#oot-rc):is(:has(~ #oot-show),#oot-show ~ *){z-index:9996}',
    // Red confirm (Cancel gig, Cancel rehearsal): the Stage Blue danger red the white word can be read on.
    X5 + ' .oot-sheet-card .onb-primary.oot-danger-btn{background:#c8202f !important;color:#fff !important;-webkit-text-fill-color:#fff !important}',
    // Home: the canceled pill, muted red.
    X5 + ' #oot-twin .oot-pill.oot-pill-cx{background:linear-gradient(135deg,#3a141b,#1c0b10) !important;border:1.5px dashed rgba(255,122,138,.75) !important;color:#ffd6db !important}',
    X5 + ' #oot-twin .oot-pill.oot-pill-cx .op-k{color:#ff9aa8 !important;-webkit-text-fill-color:#ff9aa8 !important}',
    X5 + ' #oot-twin .oot-pill.oot-pill-cx .op-m{text-decoration:line-through;text-decoration-thickness:1.5px;opacity:.9}',
    X5 + ' body.light #oot-twin .oot-pill.oot-pill-cx{background:#fff0f2 !important;border-color:#c43a52 !important;color:#4d0d18 !important}',
    X5 + ' body.light #oot-twin .oot-pill.oot-pill-cx .op-k{color:#a8241c !important;-webkit-text-fill-color:#a8241c !important}',
    // Month: a canceled-only day keeps its marker, muted and struck through.
    X5 + ' ' + G + ' .cal-marker.cal-marker-cx{position:relative;color:#8796b6 !important;opacity:.85}',
    X5 + ' ' + G + ' .cal-marker.cal-marker-cx::after{content:"";position:absolute;left:-3px;right:-3px;top:50%;height:2px;border-radius:1px;background:#ff7a8a;transform:rotate(-28deg);pointer-events:none}',
    X5 + ' ' + G + ' .dc.has-canceled{border-style:dashed}',
    X5 + ' body.light ' + G + ' .cal-marker.cal-marker-cx{color:#6b7891 !important}',
    X5 + ' body.light ' + G + ' .cal-marker.cal-marker-cx::after{background:#c8102e}',
    // Agenda: a canceled row's type chip and an all-canceled day's header are muted.
    '#cal-agenda .ag-row[data-canceled] .ag-type{filter:grayscale(1);opacity:.6}',
    '#cal-agenda .ag-day[data-canceled] .ag-dhead{background:#3a3f4d !important;color:#d5dae4 !important}',
    'body.light #cal-agenda .ag-day[data-canceled] .ag-dhead{background:#dfe3ea !important;color:#3a4458 !important}',
    // Rehearsal Details: the collapsed empty line.
    '#gd-body .rc-empty{margin:8px 0;padding:10px 12px;border-radius:12px;background:var(--sh-field-bg,#244a85);color:var(--sh-muted,#c3d3ec);font-size:14px}',
    '#gd-body .rc-empty .rc-add{background:none;border:0;padding:0 2px;font:inherit;font-weight:700;color:var(--sh-value,#fff);text-decoration:underline;text-underline-offset:3px;cursor:pointer;min-height:32px}',
    // Calendar header badges, Gold Leaf: deep blue with a gold (gig) or blue (rehearsal) edge, the shared icons.
    HB + ' :is(#cal-next-gig-widget,#cal-next-rehearsal).cal-next-compact{background:linear-gradient(180deg,#0f3a8f 0%,#0a2766 100%) !important;border:1px solid #f5c518 !important;box-shadow:inset 0 1px 0 rgba(160,200,255,.35),0 2px 6px rgba(0,8,30,.45) !important}',
    HB + ' #cal-next-rehearsal.cal-next-compact{border-color:#4a9eff !important}',
    HB + ' :is(#cal-next-gig-widget,#cal-next-rehearsal).cal-next-compact::before{display:none !important}',
    HB + ' :is(#cal-next-gig-widget,#cal-next-rehearsal).cal-next-compact .cal-next-gig-venue{color:#c9dcff !important}',
    HB + ' #cal-next-gig-widget.cal-next-compact .cal-next-gig-time{color:#ffd84a !important}',
    HB + ' #cal-next-rehearsal.cal-next-compact .cal-next-gig-time{color:#a9d0ff !important}',
    HB + ' .cal-next-compact .cnx-ico{position:absolute;left:6px;bottom:1px;display:block;line-height:0;pointer-events:none}',
    HB + ' .cal-next-compact .cnx-ico .oot-evt-ico{width:12px;height:12px}',
    X5 + ' body.light.oot-band-mode #sc-cal #calendar-hero :is(#cal-next-gig-widget,#cal-next-rehearsal).cal-next-compact{background:linear-gradient(180deg,#ffffff,#eaf1ff) !important;border-color:#c99700 !important;box-shadow:0 1px 3px rgba(20,40,90,.18) !important}',
    X5 + ' body.light.oot-band-mode #sc-cal #calendar-hero #cal-next-rehearsal.cal-next-compact{border-color:#1a56b0 !important}',
    X5 + ' body.light.oot-band-mode #sc-cal #calendar-hero :is(#cal-next-gig-widget,#cal-next-rehearsal).cal-next-compact .cal-next-gig-venue{color:#14336e !important}',
    X5 + ' body.light.oot-band-mode #sc-cal #calendar-hero #cal-next-gig-widget.cal-next-compact .cal-next-gig-time{color:#6b4c00 !important}',
    X5 + ' body.light.oot-band-mode #sc-cal #calendar-hero #cal-next-rehearsal.cal-next-compact .cal-next-gig-time{color:#14468f !important}',
    // The calendar key (Rich, Dec 10): the key drawing, no word chip, on the left under the logo so the right keeps only the two pills.
    // CAL-KEY-OVER-LOGO (Dec 26): only while the two pills show (that is when the key drops below the logo). With no next gig
    // or rehearsal the key stays top right, where it sat before Dec 10: on the left at the top it covered the band's logo.
    HB + ':has(.cal-next-compact:not([hidden])) .oot-hero-actions{left:12px !important;right:auto !important}',
    // With the key top right, the return-to-this-month button (shown on other months) sits just under it, not under its corner.
    // CAL-KEY-ONE-SPOT (Dec 27, the bandleader: the key "moved", the overview shows it on the left): upright the key is
    // always bottom left, under the logo, with or without the pills, so it never jumps. The return button takes the top right.
    '@media (orientation:portrait){' + HB + ':not(:has(.cal-next-compact:not([hidden]))) .oot-hero-actions{left:12px !important;right:auto !important;top:auto !important;bottom:3px !important}}',
    // CAL-LOGO-STILL (Jan 2, the bandleader: the logo jumped on this tab): the logo keeps the exact size and spot it has on
    // every other tab, nothing under it. CAL-KEY-CORNER (Jan 2: "Use bottom right corner"): upright on a phone the key sits in
    // the corner, its drawing in line with the pills' right edge, and never moves; the return button goes to its left.
    '@media (orientation:portrait){' + X5 + ':not(.oot-tablet) body.oot-band-mode #sc-cal#sc-cal #calendar-hero#calendar-hero .oot-hero-actions{left:auto !important;right:0 !important;top:auto !important;bottom:0 !important;width:48px !important;height:44px !important;pointer-events:none !important}' +   // the key itself takes taps; its empty box lay over the × of Rehearsal proposals
      X5 + ':not(.oot-tablet) body.oot-band-mode #sc-cal#sc-cal #calendar-hero#calendar-hero #calendar-hero-menu-btn{width:100% !important;height:100% !important}' +
      X5 + ':not(.oot-tablet) body.oot-band-mode #sc-cal#sc-cal #calendar-hero#calendar-hero:has(.cal-next-compact:not([hidden])) #calendar-hero-today{right:56px !important}}',
    HB + ':not(:has(.cal-next-compact:not([hidden]))) #calendar-hero-today{top:6px !important;transform:none !important}',
    HB + ':not(:has(.cal-next-compact:not([hidden]))) #calendar-hero-today:active{transform:scale(.96) !important}',
    // …and on a phone held sideways (one 72 px band, no room under the logo) it sits just left of the two pills, centred.
    // With no pills there, the return button sits just left of the key (it sat under the key's top-right corner).
    '@media (orientation:landscape) and (max-height:500px) and (min-width:600px){' + HB + ':not(:has(.cal-next-compact:not([hidden]))) #calendar-hero-today{right:60px !important;top:12px !important}' +
      HB + ':has(.cal-next-compact:not([hidden])) .oot-hero-actions{left:auto !important;right:104px !important;top:14px !important;bottom:auto !important}' +
      // the return-to-this-month button, shown on other months, sat on the Next rehearsal pill there: left of the key.
      HB + ':has(.cal-next-compact:not([hidden])) #calendar-hero-today{right:152px !important;top:12px !important;bottom:auto !important}}',
    X5 + ' body.oot-band-mode #sc-cal #calendar-hero-menu-btn{justify-content:center !important;align-items:center !important}',
    X5 + ' body.oot-band-mode #sc-cal #calendar-hero-menu-btn .calendar-key-img{display:block !important;width:24px !important;height:24px !important}'
  ].join('\n');
  function install() {
    if (document.getElementById('oot-event-cancel-css')) return;
    var st = document.createElement('style'); st.id = 'oot-event-cancel-css'; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }
  api.CSS = CSS;
  if (document.head) install(); else document.addEventListener('DOMContentLoaded', install);
})(typeof window !== 'undefined' ? window : null);
