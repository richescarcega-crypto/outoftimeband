/**
 * ASSIST-P2 (request 432, Dec 24): the band assistant's screens. Staging builds (window.OOT_STAGING === true), and the
 * live app only once its build names the live assistant worker (ASSIST-P4, production/LIVE-ASSIST-SETUP.md).
 *
 *   Home ⋮ → Assistant: one bar, "What do you want to do?", and a big mic (ASSIST-SEARCH-BAR, Dec 26). The words are
 *   ranked (Best match with "Open <form>", "Or did you mean", equal choices when vague, or the forms to
 *   pick from when it can't tell); "Show everything I can do ›" is the full list, which leads to the task as a chip, what to say with an
 *   example, one big box, and "Prepare <form>" (Prepare gig offer, Prepare blackout, …). Either way the words open
 *   that feature's own form filled in
 *   (js/oot-assist.js marks each filled field and lights up the empty ones). Nothing reaches the band until the person taps that form's
 *   own button (Add gig, Post proposal, Suggest song, Send, …), which also starts the band's answers and reminders.
 *   The link at the top of every form that adds something opens the same page, set to that form, and its words come
 *   back into the same open form (js/oot-assist-forms.js, RIFFLEY-EVERYWHERE).
 *
 * How the words are read (js/oot-assist-parse.js):
 *   1. nothing is sent until the person has picked a form (or asked to have a question answered). Then the words go with
 *      phone numbers, emails, birthdays and payment handles taken out HERE; names, venues, dates and money in them do go,
 *      with the band's saved venue names. Words about the person's own business are never sent, nor is anything for the
 *      Personal form (js/oot-assist-parse.js isPrivate; ask() below is the one place words leave from);
 *   2. the rules quick-fill reads dates, times, money, venues, "Title by Artist";
 *   3. the assistant worker (window.OOT_ASSIST_URL, staging/assist-worker) fills the rest, checking the person's
 *      sign-in, band and role itself; with no worker, used-up quota or no network, the rules alone fill the form
 *      and a one-line note says so;
 *   4. when unsure, ONE tappable question at a time ("Fri Jan 15 or Sat Jan 16?"), at most two, then the form.
 * Questions ("who hasn't answered for the 15th?", "when's our next gig?") are answered by OUR code from the band's
 * own data; the AI only picks which question it was. It never talks back by voice and isn't a chat.
 * Setlist from a description: the words become limits (length, opener, closer, energy); OUR code picks the songs
 * from the band's own library, adds up the time, and saves a DRAFT (never published); it says when tempo or energy
 * can't be judged.
 *
 * Band switching: everything is tied to the band open when the person tapped Fill. A reply that arrives after a
 * switch is dropped; an unfinished draft stays with its own band and never shows in another.
 *
 * RIFFLEY-TALK (request 546, Dec 30; window.OOT_RIFFLEY_TALK, staging builds only): questions are answered in a short
 * back-and-forth above the bar, follow-ups included, by js/oot-assist-talk.js on the phone. It answers only a question it
 * read whole; otherwise it says so and offers a few it can answer. No question is sent anywhere (whether the AI may help
 * read them is the bandleader's decision, still open).
 * The conversation is one object in memory for one band, person and role (M): it goes when any of them changes.
 *
 * Pure part (top) is unit-tested in workspace-proof/test/assist-ui.unit.test.mjs; the rest uses index.html's globals.
 */
(function (root) {
  'use strict';

  // ── Pure ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  function str(v) { return v == null ? '' : String(v); }
  function norm(s) { return str(s).toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
  /** Seconds from a song's length ("3:45", 225, "225"); 0 when unknown. */
  function secsOf(s) {
    var d = s && (s.dur != null ? s.dur : s.d);
    if (typeof d === 'number') return d > 0 ? Math.round(d) : 0;
    var m = str(d).match(/^(\d{1,2}):(\d{2})$/); if (m) return +m[1] * 60 + +m[2];
    return /^\d+$/.test(str(d)) ? +d : 0;
  }
  function clock(secs) { var h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60; return h ? h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') : m + ':' + String(s).padStart(2, '0'); }
  /** The library song a name means: exact title first, then a title that contains the words (or the reverse). */
  function matchSong(lib, name) {
    var n = norm(name); if (!n) return null;
    var exact = lib.filter(function (s) { return norm(s.title) === n; })[0]; if (exact) return exact;
    return lib.filter(function (s) { var t = norm(s.title); return t && (t.indexOf(n) >= 0 || (n.length >= 4 && n.indexOf(t) >= 0)); })[0] || null;
  }
  var GUESS = 240;   // a song with no length counts as 4:00, and the setlist says so
  /**
   * OUR pick of songs for a description's limits. lib: [{ id, title, artist, dur, bpm }]; c: { minutes, sets, opener,
   * closer, energy, include, exclude }. → { songs, total, guessed, notes: [plain sentences], missing: [names] }
   * Deterministic: the same library and words give the same draft.
   */
  function buildSetlist(lib, c) {
    lib = (lib || []).filter(function (s) { return s && str(s.title).trim(); });
    c = c || {};
    var notes = [], missing = [];
    var want = (c.minutes > 0 ? c.minutes : 60) * 60;
    if (!(c.minutes > 0)) notes.push('No length was said, so this aims for about an hour.');
    var used = {};
    function find(name) { var s = matchSong(lib, name); if (!s) { missing.push(str(name)); return null; } return s; }
    var opener = c.opener ? find(c.opener) : null, closer = c.closer ? find(c.closer) : null;
    if (opener && closer && opener === closer) closer = null;
    var excl = (c.exclude || []).map(function (n) { return matchSong(lib, n); }).filter(Boolean);
    var incl = (c.include || []).map(find).filter(Boolean);
    [opener, closer].concat(excl).forEach(function (s) { if (s) used[s.id] = 1; });
    var withBpm = lib.filter(function (s) { return Number(s.bpm) > 0; });
    var pool = lib.filter(function (s) { return !used[s.id]; });
    if (c.energy === 'high' || c.energy === 'low') {
      if (!withBpm.length) notes.push('Energy can\u2019t be judged: none of your songs has a BPM yet, so they\u2019re in library order.');
      else {
        var nb = pool.filter(function (s) { return !(Number(s.bpm) > 0); }).length;
        if (nb) notes.push('Tempo can\u2019t be judged for ' + nb + (nb === 1 ? ' song' : ' songs') + ' with no BPM; they come after the ones that have one.');
        var dir = c.energy === 'high' ? -1 : 1;
        pool = pool.map(function (s, i) { return { s: s, i: i, b: Number(s.bpm) > 0 ? Number(s.bpm) : null }; })
          .sort(function (a, b) { if ((a.b == null) !== (b.b == null)) return a.b == null ? 1 : -1; if (a.b == null) return a.i - b.i; return a.b === b.b ? a.i - b.i : dir * (a.b - b.b); })
          .map(function (x) { return x.s; });
      }
    } else if (c.energy === 'mixed' && !withBpm.length) notes.push('Energy can\u2019t be judged: none of your songs has a BPM yet.');
    // Included songs first in the pool order, then the rest.
    pool = incl.filter(function (s) { return !used[s.id]; }).concat(pool.filter(function (s) { return incl.indexOf(s) < 0; }));
    var picked = [], total = 0, guessed = 0;
    function len(s) { var x = secsOf(s); if (!x) { guessed++; return GUESS; } return x; }
    if (opener) { picked.push(opener); total += len(opener); }
    var closerLen = closer ? (secsOf(closer) || GUESS) : 0;
    for (var i = 0; i < pool.length; i++) {
      var s = pool[i]; if (used[s.id]) continue;
      var l = secsOf(s) || GUESS;
      if (total + l + closerLen > want + 90) continue;   // within a minute and a half over
      picked.push(s); used[s.id] = 1; total += len(s);
      if (total + closerLen >= want - 60) break;
    }
    if (closer) { picked.push(closer); total += len(closer); }
    if (guessed) notes.push(guessed + (guessed === 1 ? ' song has' : ' songs have') + ' no length yet; each is counted as 4:00.');
    if (total < want - 5 * 60) notes.push('Your library only fills ' + clock(total) + ' of the ' + clock(want) + ' asked for.');
    if (missing.length) notes.push(missing.map(function (m) { return '\u201C' + m + '\u201D'; }).join(', ') + (missing.length === 1 ? ' isn\u2019t' : ' aren\u2019t') + ' in your songs.');
    return { songs: picked, total: total, guessed: guessed, notes: notes, missing: missing, sets: c.sets > 1 ? c.sets : 1 };
  }

  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], WDS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function day(k) { var p = str(k).split('-').map(Number); if (p.length !== 3) return str(k); var d = new Date(Date.UTC(p[0], p[1] - 1, p[2])); return WDS[d.getUTCDay()] + ' ' + MON[p[1] - 1] + ' ' + p[2]; }
  function t12(t) { if (/[ap]\.?m\.?\s*$/i.test(str(t).trim())) return str(t).trim().replace(/\s*([ap])\.?m\.?$/i, function (x, a) { return ' ' + a.toUpperCase() + 'M'; }); var m = str(t).match(/^(\d{1,2}):(\d{2})/); if (!m) return str(t); var h = +m[1]; return (h % 12 || 12) + ':' + m[2] + ' ' + (h >= 12 ? 'PM' : 'AM'); }
  function names(ids, d) { return ids.map(function (id) { var m = (d.members || []).filter(function (x) { return String(x.id) === String(id); })[0]; return m ? str(m.name).split(' ')[0] || str(m.name) : ''; }).filter(Boolean); }
  function list(xs) { return xs.length <= 1 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1]; }
  /**
   * OUR answer to a question the AI picked. d: { kind, date, today, events, details: {gigId: det}, proposals,
   * members, me, owed(p) → [memberIds], sets }. → { text, open?: 'pay'|'calendar'|'setlist:<id>'|'gig:<id>' }
   * Read-only, from the band's own data on this phone (what the person can already see).
   */
  function answer(d) {
    var today = d.today, ev = d.events || [], det = d.details || {};
    var gigs = ev.filter(function (e) { return e && e.type === 'gig' && !e.canceled && !e.cancelled; });
    var gigOn = function (k) { return gigs.filter(function (g) { return g.date === k; })[0]; };
    var venueOf = function (g) { var x = det[String(g.id)] || {}; return str(x.venue || g.venue || g.title || 'Gig'); };
    switch (d.kind) {
      case 'nextGig': {
        var up = gigs.filter(function (g) { return g.date >= today; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
        if (!up) return { text: 'No gigs are on the calendar from today on.' };
        var x = det[String(up.id)] || {};
        return { text: 'Next gig: ' + day(up.date) + ' at ' + venueOf(up) + (x.settime ? ', set at ' + t12(x.settime) : '') + '.', open: 'gig:' + up.id };
      }
      case 'nextRehearsal': {
        var r = ev.filter(function (e) { return e && e.type === 'rehearsal' && !e.canceled && e.date >= today; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
        var open = (d.proposals || []).filter(function (p) { return p && p.status === 'open'; });
        if (r) return { text: 'Next rehearsal: ' + day(r.date) + (r.startTime ? ' at ' + t12(r.startTime) : '') + (r.location ? ', ' + r.location : '') + '.' + (open.length ? ' ' + open.length + (open.length === 1 ? ' proposal is' : ' proposals are') + ' also waiting for votes.' : '') };
        return { text: open.length ? 'No rehearsal is booked yet. ' + open.length + (open.length === 1 ? ' proposal is' : ' proposals are') + ' waiting for votes.' : 'No rehearsal is booked or proposed.' };
      }
      case 'whoNotAnswered': {
        var ps = (d.proposals || []).filter(function (p) { return p && p.status === 'open' && (!d.date || (p.options || []).some(function (o) { return o.date === d.date; })); });
        if (!ps.length) return { text: d.date ? 'Nothing for ' + day(d.date) + ' is waiting on answers.' : 'Nothing is waiting on answers right now.' };
        return { text: ps.map(function (p) {
          var who = names((d.owed ? d.owed(p) : []).filter(function (id) { return String(id) !== String(d.me); }), d);
          return (p.title || 'Rehearsal proposal') + ': ' + (who.length ? 'still waiting on ' + list(who) : 'everyone has answered') + '.';
        }).join(' ') };
      }
      case 'whoIsBusy': {
        if (!d.date) return { text: 'Which day? Try \u201Cwho\u2019s busy on the 16th?\u201D' };
        var bl = ev.filter(function (e) { return e && e.type === 'blackout' && e.date === d.date; });
        if (!bl.length) return { text: 'Nobody has marked ' + day(d.date) + ' as busy.' };
        if (bl.some(function (e) { return e.scope === 'band'; })) return { text: day(d.date) + ' is blacked out for the whole band.' };
        return { text: 'Busy on ' + day(d.date) + ': ' + list(names(bl.map(function (e) { return e.memberId; }), d)) + '.' };
      }
      case 'setlistFor': {
        var g = d.date ? gigOn(d.date) : gigs.filter(function (x) { return x.date >= today; }).sort(function (a, b) { return a.date < b.date ? -1 : 1; })[0];
        if (!g) return { text: d.date ? 'There\u2019s no gig on ' + day(d.date) + '.' : 'No gigs are coming up.' };
        var s = (d.sets || []).filter(function (x) { return String(x.linkedGigId || '') === String(g.id); })[0];
        if (!s) return { text: 'The ' + day(g.date) + ' gig at ' + venueOf(g) + ' has no setlist yet.' };
        var n = (s.songs || []).filter(function (x) { return !x.divider; }).length;
        return { text: 'The ' + day(g.date) + ' setlist is \u201C' + s.name + '\u201D, ' + n + (n === 1 ? ' song' : ' songs') + (s.published ? '' : ', not published yet') + '.', open: 'setlist:' + s.id };
      }
      case 'gigDetails': {
        var gg = d.date ? gigOn(d.date) : null;
        if (!gg) return { text: d.date ? 'There\u2019s no gig on ' + day(d.date) + '.' : 'Which gig? Try \u201Cload-in for the 16th\u201D.' };
        var y = det[String(gg.id)] || {};
        var parts = [venueOf(gg)];
        if (y.street || y.city) parts.push([y.street, y.city].filter(Boolean).join(', '));
        if (y.loadin) parts.push('load-in ' + t12(y.loadin)); if (y.sc) parts.push('sound check ' + t12(y.sc)); if (y.settime) parts.push('set ' + t12(y.settime));
        return { text: day(gg.date) + ': ' + parts.join(' \u00B7 ') + '.', open: 'gig:' + gg.id };
      }
      case 'myPay': return { text: 'Your own pay is on the Pay tab.', open: 'pay' };
    }
    return { text: 'I can answer: who hasn\u2019t answered, who\u2019s busy, the next gig or rehearsal, a gig\u2019s setlist or details.' };
  }
  /** The nearest form for something the assistant can't do ("email everyone" → an announcement, for a leader). */
  function nearest(text, allowed) {
    var t = norm(text), pick = function (a) { return allowed.indexOf(a) >= 0 ? a : ''; };
    if (/\b(email|text|message|tell|notify|remind|post)\b/.test(t)) return pick('announcement');
    if (/\b(cancel|delete|remove|reschedule)\b/.test(t)) return pick('gigChange');
    if (/\b(pay|paid|money|owe)\b/.test(t)) return pick('paySplit') || pick('reimbursement');
    if (/\b(song|play|learn)\b/.test(t)) return pick('suggestSong');
    return '';
  }
  /** A musician's gig, as words to the band (no fee: that's the leader's). */
  function gigIdea(f) {
    var bits = [];
    if (f.date) bits.push(day(f.date)); if (f.venue) bits.push(f.venue);
    if (f.settime) bits.push(t12(f.settime) + (f.endtime ? '\u2013' + t12(f.endtime) : ''));
    return 'Gig idea: ' + (bits.join(' \u00B7 ') || 'a gig') + '. Are we in? (For the bandleader to book.)';
  }

  var pure = { buildSetlist: buildSetlist, answer: answer, nearest: nearest, gigIdea: gigIdea, matchSong: matchSong, secsOf: secsOf, clock: clock };
  if (typeof module !== 'undefined' && module.exports) { module.exports = pure; return; }
  if (!root || !root.document) return;

  // ── In the app ───────────────────────────────────────────────────────────────────────────────────────────────────
  var W = root, doc = root.document;
  var PARSE = function () { return W.OOT_ASSIST_PARSE; }, SCHEMA = function () { return W.OOT_ASSIST_SCHEMA; }, A = function () { return W.OOT_ASSIST; };
  function call(name) { var f = W[name]; if (typeof f !== 'function') return undefined; try { return f.apply(null, [].slice.call(arguments, 1)); } catch (e) { try { console.warn('[assist] ' + name, e); } catch (_) {} return undefined; } }
  function esc(v) { return str(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function toast(t, tone) { call('toast', t, { tone: tone || 'info' }); }
  // ASSIST-P4: every staging build, and the live app only when its build names the live assistant worker
  // (production/assist.json → OOT_ASSIST_LIVE and OOT_ASSIST_URL). No address: no Assistant in the live app.
  function liveOn() { return W.OOT_ASSIST_LIVE === true && /^https:\/\/oot-assist-live\.[a-z0-9-]+\.workers\.dev\/?$/.test(str(W.OOT_ASSIST_URL)); }
  function on() { return (W.OOT_STAGING === true || liveOn()) && !!PARSE() && !!SCHEMA() && !!A(); }
  function bandId() { return str(call('_ootBandIdNow') || ''); }
  function inBand() { return !!call('_ootIsBandMode') && !!bandId(); }
  function role() { var a = A(); return a ? a.role() : null; }
  function band() { var v = W.OOT_SETLIST_PERMS && W.OOT_SETLIST_PERMS.value ? W.OOT_SETLIST_PERMS.value() : 'admins'; return { setlistEdit: v }; }
  function today() { return str(call('_ootLocalDateKey', new Date()) || new Date().toISOString().slice(0, 10)); }
  function g(name) { try { return W[name]; } catch (e) { return undefined; } }

  // The same raised specificity js/oot-assist.js uses (the sheets' own button styles go to 11 :not()s).
  var X = ':root' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(function (n) { return ':not(#_' + n + ')'; }).join('') + ' ';
  var NAME = (W.OOT_BRAND && W.OOT_BRAND.assistant) || 'Riffley';
  /** The bandleader's small mark (Riffley-small-dark.svg and -light.svg from the approved artwork), for Home ⋮: white on dark, navy on light, cyan wave. */
  var ICON = '<svg class="rif-ic" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M4.2 21 L6.5 3.3 H12.8 C17.4 3.3 20.2 5.7 20.2 9.3 C20.2 13 17.1 15 12.4 15 L20.5 21" stroke="currentColor" stroke-width="2.7"/><path d="M3.7 6.2 H5.8 M3.2 9.3 H5.4" stroke="currentColor" stroke-width="1.9"/><path d="M6.4 11.5 H9.4 L11.5 7.7 L13.8 14.9 L15.7 10.9 L17.5 11.5 H19.9" stroke="#00C7E6" stroke-width="1.8"/></g></svg>';
  /** RIFFLEY: the hello, on a phone's first two openings only; the words under the name always say what this is. */
  var HELLO_KEY = 'oot_riffley_hello';
  function hello() {
    var n = 0; try { n = Number(W.localStorage.getItem(HELLO_KEY)) || 0; W.localStorage.setItem(HELLO_KEY, String(Math.min(n + 1, 9))); } catch (e) {}
    return n >= 2 ? '' : '<div class="as-hello">Hi, I\u2019m ' + NAME + ', your ' + esc(W.OOT_BRAND.name) + ' AI Assistant. Tell me what you need, and I\u2019ll fill in the form.</div>';
  }
  var css = [
    X + '#oot-assist .as-head{display:flex;align-items:center;justify-content:space-between;gap:8px;}',
    // The logo is the size of the X, so it stays the junior of the app's own logo (56 px); the X centres on it. AI Assistant nestles right of the R's leg, under the rest of the name (the bandleader, Dec 30).
    X + '#oot-assist .as-logo{display:block;line-height:0;}',
    X + '#oot-assist .as-logo img{display:block;width:99px;height:40px;object-fit:contain;object-position:left center;}',
    X + '#oot-assist .as-logo .as-logo-l{display:none;}',
    X + 'body.light #oot-assist .as-logo .as-logo-l{display:block;}',
    X + 'body.light #oot-assist .as-logo .as-logo-d{display:none;}',
    X + '#oot-assist.as-from .as-task-chip:disabled{opacity:1 !important;cursor:default;}',
    X + '#oot-assist.as-from .as-task-chip:disabled .as-task-change{display:none !important;}',
    X + '#oot-assist .as-hello{margin:6px 0 4px;font:600 15px/1.4 "Exo 2",sans-serif;color:var(--sh-value,#fff);}',
    X + 'body.light #oot-assist .as-hello{color:#1c2f52;}',
    X + '#oot-assist .as-sub{margin:2px 0 10px;font:500 13px/1.4 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);}',
    X + '#oot-assist .as-text{width:100%;min-height:132px;resize:vertical;font:500 16px/1.45 "Exo 2",sans-serif;box-sizing:border-box;}',
    X + '#oot-assist .as-count{text-align:right;font:500 11px/1.2 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);margin:4px 2px 0;min-height:13px;}',
    X + '#oot-assist .as-chips{display:flex;flex-wrap:wrap;gap:8px;margin:4px 0 2px;}',
    X + '#oot-assist .as-group{margin:8px 0 0;}',
    X + '#oot-assist .as-gh{font:700 11px/1.3 "Exo 2",sans-serif;letter-spacing:.6px;text-transform:uppercase;color:var(--sh-muted,#d8e4f8);margin:0 2px 2px;}',
    X + 'body.light #oot-assist .as-gh{color:#4a5a78;}',
    X + '#oot-assist .as-opt-note{font-weight:500;text-transform:none;letter-spacing:0;color:var(--sh-muted,#d8e4f8);}',
    X + 'body.light #oot-assist .as-opt-note{color:#4a5a78;}',
    X + '#oot-assist .as-ring{animation:as-ring 1.6s ease-out 1;}',
    '@keyframes as-ring{0%,60%{box-shadow:0 0 0 3px #f5c518}100%{box-shadow:0 0 0 0 rgba(245,197,24,0)}}',
    '@media (prefers-reduced-motion: reduce){' + X + '#oot-assist .as-ring{animation:none;box-shadow:0 0 0 3px #f5c518;}}',
    X + '#oot-assist .as-chip{min-height:40px;padding:8px 14px !important;border-radius:999px !important;border:1px solid var(--sh-edge,rgba(160,200,255,.35)) !important;background:var(--sh-card,#1f51ab) !important;color:var(--sh-value,#fff) !important;-webkit-text-fill-color:currentColor !important;font:600 13.5px/1.2 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;width:auto !important;margin:0 !important;box-shadow:none !important;cursor:pointer;}',
    X + '#oot-assist .as-chip[aria-pressed="true"]{border-color:var(--sh-title,#f5c518) !important;box-shadow:inset 0 0 0 1px var(--sh-title,#f5c518) !important;}',
    X + 'body.light #oot-assist .as-chip{background:#fff !important;color:#1c2f52 !important;border-color:#9db4d8 !important;}',
    X + 'body.light #oot-assist .as-chip[aria-pressed="true"]{border-color:#b8860b !important;box-shadow:inset 0 0 0 1px #b8860b !important;}',
    // ASSIST-REDESIGN (Dec 26): step 1, "What are you looking to do?" and the list (the app's menu rows); step 2, the task
    // as a chip, what to say with an example, the box, and a small pill to finish (gold is kept for posting to the band).
    X + '#oot-assist .as-title{margin:4px 0 12px;font:800 20px/1.25 "Exo 2",sans-serif;color:var(--sh-value,#fff);letter-spacing:0;text-transform:none;}',
    X + 'body.light #oot-assist .as-title{color:#1c2f52;}',
    X + '#oot-assist .as-tasks{display:flex;flex-direction:column;flex-wrap:nowrap;gap:0;margin:0;border-radius:14px;overflow:hidden;background:var(--sh-card,#1f51ab);border:1px solid var(--sh-card-edge,rgba(160,200,255,.28));}',
    X + 'body.light #oot-assist .as-tasks{background:#fff;border-color:#d5deec;}',
    X + '#oot-assist .as-task{display:flex !important;align-items:center;justify-content:space-between;gap:10px;width:100% !important;min-height:50px;padding:12px 14px !important;margin:0 !important;border:0 !important;border-bottom:1px solid var(--sh-line,rgba(255,255,255,.14)) !important;border-radius:0 !important;background:transparent !important;box-shadow:none !important;text-align:left;font:600 15px/1.3 "Exo 2",sans-serif !important;color:var(--sh-value,#fff) !important;}',
    X + '#oot-assist .as-task:last-child{border-bottom:0 !important;}',
    X + 'body.light #oot-assist .as-task{color:#1c2f52 !important;border-bottom-color:#e3e9f3 !important;background:transparent !important;}',
    X + '#oot-assist .as-task[aria-pressed="true"]{box-shadow:inset 4px 0 0 var(--sh-title,#f5c518) !important;border-color:var(--sh-line,rgba(255,255,255,.14)) !important;}',
    X + 'body.light #oot-assist .as-task[aria-pressed="true"]{box-shadow:inset 4px 0 0 #b8860b !important;border-color:#e3e9f3 !important;}',
    X + '#oot-assist .as-task.as-picked,' + X + '#oot-assist .as-task:active{background:rgba(255,255,255,.12) !important;}',
    X + 'body.light #oot-assist .as-task.as-picked,' + X + 'body.light #oot-assist .as-task:active{background:#eef3fb !important;}',
    X + '#oot-assist .as-task-go{font:400 22px/1 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);opacity:.8;}',
    X + 'body.light #oot-assist .as-task-go{color:#6a7a96;}',
    X + '#oot-assist .as-free{display:block;width:auto !important;margin:14px auto 4px !important;padding:8px 4px !important;min-height:40px;background:none !important;border:0 !important;box-shadow:none !important;color:var(--sh-title,#f5c518) !important;-webkit-text-fill-color:currentColor !important;font:600 14px/1.2 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}',
    X + 'body.light #oot-assist .as-free{color:#8a6100 !important;}',
    X + '#oot-assist .as-taskbar{margin:2px 0 10px;}',
    X + '#oot-assist .as-task-chip{display:inline-flex !important;align-items:center;gap:10px;width:auto !important;min-height:38px;margin:0 !important;padding:6px 14px !important;border-radius:999px !important;border:0 !important;box-shadow:none !important;background:#bcd7ff !important;color:#0d2a5c !important;-webkit-text-fill-color:currentColor !important;font:700 14px/1.2 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;cursor:pointer;}',
    X + 'body.light #oot-assist .as-task-chip{background:#1c3a6e !important;color:#fff !important;}',
    X + '#oot-assist .as-task-change{font-weight:500;font-size:12.5px;text-decoration:underline;text-underline-offset:2px;opacity:.8;}',
    X + '#oot-assist .as-howto{display:block;margin:0 0 3px;font:600 15px/1.4 "Exo 2",sans-serif;color:var(--sh-value,#fff);letter-spacing:0;text-transform:none;}',
    X + 'body.light #oot-assist .as-howto{color:#1c2f52;}',
    X + '#oot-assist .as-example{margin:0 0 10px;font:italic 500 13.5px/1.4 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);}',
    X + 'body.light #oot-assist .as-example,' + X + 'body.light #oot-assist .as-safe{color:#4a5a78;}',
    X + '#oot-assist .as-safe{margin:4px 2px 0;font:500 12.5px/1.4 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);}',
    X + '#oot-assist .as-foot{display:flex;justify-content:flex-end;}',
    X + '#oot-assist .as-go{flex:0 0 auto !important;width:auto !important;min-width:0 !important;height:44px !important;min-height:44px !important;margin:0 !important;padding:0 20px !important;display:inline-flex !important;align-items:center;justify-content:center;border:0 !important;border-radius:999px !important;background:#bcd7ff !important;color:#0d2a5c !important;-webkit-text-fill-color:currentColor !important;box-shadow:0 2px 8px rgba(0,0,0,.22) !important;font:700 15px/1 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;cursor:pointer;}',
    X + 'body.light #oot-assist .as-go{background:#1c3a6e !important;color:#fff !important;box-shadow:0 2px 8px rgba(28,58,110,.25) !important;}',
    X + '#oot-assist .as-go:disabled:not([aria-busy="true"]){opacity:.5 !important;box-shadow:none !important;cursor:default;}',
    X + '#oot-assist .as-go:active:not(:disabled){transform:scale(.97);}',
    X + '#oot-assist .as-msg{margin:8px 0 0;font:500 14px/1.45 "Exo 2",sans-serif;color:var(--sh-value,#fff);min-height:1px;}',
    X + '#oot-assist .as-msg:empty{display:none;}',
    X + '#oot-assist .as-ask{margin:8px 0 0;padding:12px;border-radius:12px;background:var(--sh-card,#1f51ab);}',
    X + 'body.light #oot-assist .as-ask{background:#f3f7fd;}',
    X + '#oot-assist .as-ask[hidden]{display:none;}',
    X + '#oot-assist .as-q{font:700 15px/1.35 "Exo 2",sans-serif;color:var(--sh-value,#fff);margin:0 0 10px;}',
    X + 'body.light #oot-assist .as-q,' + X + 'body.light #oot-assist .as-msg{color:#1c2f52;}',
    X + '#oot-assist .as-opts{display:flex;flex-wrap:wrap;gap:8px;}',
    // ASSIST-CHOICE-OUT-OF-VIEW (Dec 26): what to do with a question, in one line between it and its buttons.
    X + '#oot-assist .as-hint{margin:-4px 0 10px;font:500 13px/1.35 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);}',
    X + 'body.light #oot-assist .as-hint{color:#4a5a78;}',
    X + '#oot-assist .as-ask{scroll-margin-top:10px;}',
    // RIFFLEY-QUESTION-SEEN (Dec 31, the bandleader: "it was asking for clarification below… needs to be more prominent, maybe another color"):
    // while a question waits it is the page: first, gold, big answers. The hello, how-to and Prepare step aside; the words stay under it.
    X + '#oot-assist.as-told .as-hello{display:none;}',
    X + '#oot-assist.as-asking .as-step-say:not([hidden]){display:flex;flex-direction:column;}',
    X + '#oot-assist.as-asking .as-step-say>*{order:2;}',
    X + '#oot-assist.as-asking .as-step-say>.as-taskbar{order:0;}',
    X + '#oot-assist.as-asking .as-step-say>.as-ask{order:1;margin:0 0 14px;}',
    X + '#oot-assist.as-asking :is(.as-howto,.as-example,.as-safe,.as-count,.as-foot){display:none !important;}',
    X + '#oot-assist.as-asking .as-text{min-height:84px;height:84px;}',
    X + '#oot-assist .as-you-said{display:none;margin:0 2px 6px;font:600 13px/1.3 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);}',
    X + 'body.light #oot-assist .as-you-said{color:#4a5a78;}',
    X + '#oot-assist.as-asking .as-you-said{display:block;}',
    X + '#oot-assist .as-ask.as-question,' + X + 'body.light #oot-assist .as-ask.as-question{padding:14px;background:#f5c518;border:0;}',
    X + '#oot-assist .as-question :is(.as-q,.as-hint,.as-needs,.as-working),' + X + 'body.light #oot-assist .as-question :is(.as-q,.as-hint,.as-needs,.as-working){color:#0b1f45;}',
    X + '#oot-assist .as-question .as-needs{display:flex;align-items:center;gap:8px;margin:0 0 6px;font:700 14px/1.3 "Exo 2",sans-serif;}',
    X + '#oot-assist .as-question .as-needs i{flex:0 0 auto;display:grid;place-items:center;width:22px;height:22px;border-radius:50%;background:#0b1f45;color:#f5c518;font:800 15px/1 "Exo 2",sans-serif;}',
    X + '#oot-assist .as-question .as-q{font-size:18px;margin:0 0 4px;}',
    X + '#oot-assist .as-question .as-hint{margin:0 0 12px;font-size:14px;}',
    X + '#oot-assist .as-question .as-opt,' + X + 'body.light #oot-assist .as-question .as-opt{flex:1 1 40%;min-height:48px;justify-content:center;text-align:center;border:0 !important;background:#0b1f45 !important;color:#fff !important;font-size:15px !important;}',
    X + '#oot-assist .as-question .as-opt.as-picked,' + X + 'body.light #oot-assist .as-question .as-opt.as-picked{box-shadow:0 0 0 3px #fff !important;}',
    X + '#oot-assist .as-ask.as-in{animation:as-in .18s ease-out 1;}',
    // The fade-in must not cancel the gold ring that points the eye at a question (both run together).
    X + '#oot-assist .as-ask.as-in.as-ring{animation:as-in .18s ease-out 1,as-ring 1.6s ease-out 1;}',
    '@keyframes as-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}',
    // ASSIST-TAP-FEEDBACK (Dec 26): the tapped answer stays pressed and says it's working; the others wait.
    X + '#oot-assist .as-opt.as-picked{border-color:var(--sh-title,#f5c518) !important;box-shadow:inset 0 0 0 1px var(--sh-title,#f5c518) !important;}',
    X + 'body.light #oot-assist .as-opt.as-picked{border-color:#b8860b !important;box-shadow:inset 0 0 0 1px #b8860b !important;}',
    X + '#oot-assist .as-opt:disabled:not(.as-picked){opacity:.55;}',
    X + '#oot-assist .as-spin{display:inline-block;width:13px;height:13px;margin:0 7px -2px 0;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:as-spin .7s linear infinite;}',
    '@keyframes as-spin{to{transform:rotate(360deg)}}',
    X + '#oot-assist .as-working{display:flex;align-items:center;margin:10px 0 0;font:600 13.5px/1.3 "Exo 2",sans-serif;color:var(--sh-value,#fff);}',
    X + 'body.light #oot-assist .as-working{color:#1c2f52;}',
    X + '#oot-assist :is(.as-open-form,.as-go)[aria-busy="true"]{opacity:1 !important;filter:none !important;}',
    '@media (prefers-reduced-motion: reduce){' + X + '#oot-assist .as-ask.as-in,' + X + '#oot-assist .as-ask.as-in.as-ring{animation:none;}' + X + '#oot-assist .as-spin{animation:none;border-right-color:currentColor;}}',
    X + '#oot-assist .as-preview{margin:10px 0 0;padding:0;list-style:none;max-height:220px;overflow:auto;font:500 14px/1.5 "Exo 2",sans-serif;color:var(--sh-value,#fff);}',
    X + 'body.light #oot-assist .as-preview{color:#1c2f52;}',
    X + '#oot-assist .as-preview li{display:flex;gap:8px;padding:3px 0;border-bottom:1px solid var(--sh-line,rgba(255,255,255,.17));}',
    X + '#oot-assist .as-preview li span:first-child{flex:1;min-width:0;}',
    X + '#oot-assist .as-card-title{font:800 17px/1.3 "Exo 2",sans-serif;color:var(--sh-value,#fff);margin:2px 0 6px;}',
    X + 'body.light #oot-assist .as-card-title,' + X + 'body.light #oot-assist .as-card-items{color:#1c2f52;}',
    X + '#oot-assist .as-card-items{margin:0 0 12px;padding:0;list-style:none;font:500 14px/1.5 "Exo 2",sans-serif;color:var(--sh-value,#fff);}',
    X + '#oot-assist .as-card-items li{padding:3px 0;border-bottom:1px solid var(--sh-line,rgba(255,255,255,.17));}',
    X + '#oot-assist .as-confirm .as-opts{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}',
    X + '#oot-assist .as-note{margin:6px 0 0;font:500 12.5px/1.4 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);}',
    X + 'body.light #oot-assist .as-note{color:#4a5a78;}',
    X + '#oot-assist .ps-actions{margin-top:14px;display:flex;gap:8px;flex-wrap:wrap;}',
    X + '#oot-assist .ps-actions .onb-primary{flex:1;}',
    // Fill the form is pinned to the sheet's bottom (the app's pinned editor footer, .oot-editor-foot): it always shows
    // on open and the box and chips scroll above it. Its own fade in the sheet's colour says there is more above, so
    // the sheet's generic bottom fade (which would sit over the button) is off here.
    X + '#oot-assist .as-foot{position:sticky;bottom:-12px;z-index:5;margin:10px -12px -12px;padding:18px 12px 12px;background:linear-gradient(180deg,transparent,var(--sh-bg,#17439a) 30%);border-radius:0 0 20px 20px;}',
    X + 'body.light #oot-assist .as-foot{background:linear-gradient(180deg,rgba(241,244,249,0),var(--sh-bg,#f1f4f9) 30%);}',
    X + '#oot-assist .oot-action-sheet.oot-more-below::after{display:none !important;}',
    // ASSIST-SEARCH-BAR (Dec 26, the bandleader: "a search pill or bar… tap and speak… then you can provide one or more
    // options"): one bar and a big gold mic; what it heard as a best match (gold edge) with its details, quiet near
    // matches, equal choices when the words are vague, a plain line when nothing fits. No red anywhere.
    X + '#oot-assist .as-bar{display:flex;align-items:center;gap:10px;margin:0;}',
    X + '#oot-assist .as-field{flex:1;min-width:0;display:flex;align-items:center;gap:10px;min-height:58px;padding:8px 16px;border-radius:29px;background:var(--sh-input,#2658b6);border:1.5px solid rgba(206,226,255,.62);box-sizing:border-box;transition:border-color .15s,box-shadow .15s;}',
    X + 'body.light #oot-assist .as-field{background:#fff;border-color:#9db4d8;}',
    X + '#oot-assist .as-field.as-on{border-color:#f5c518;box-shadow:0 0 0 3px rgba(245,197,24,.22);}',
    X + 'body.light #oot-assist .as-field.as-on{border-color:#b88a00;box-shadow:0 0 0 3px rgba(245,197,24,.3);}',
    X + '#oot-assist .as-s-ic{display:flex;flex:0 0 auto;color:#b3d0f7;}',
    X + 'body.light #oot-assist .as-s-ic{color:#4a5a78;}',
    X + '#oot-assist .as-find{flex:1;min-width:0;width:100% !important;height:auto;min-height:24px !important;max-height:120px;margin:0 !important;padding:0 !important;border:0 !important;outline:0 !important;box-shadow:none !important;background:transparent !important;resize:none;overflow:hidden;color:var(--sh-value,#fff) !important;-webkit-text-fill-color:currentColor !important;font:500 17px/1.35 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;}',
    X + '#oot-assist .as-find::placeholder{color:rgba(216,228,248,.75);-webkit-text-fill-color:rgba(216,228,248,.75);opacity:1;}',
    X + 'body.light #oot-assist .as-find{color:#0b1830 !important;}',
    X + 'body.light #oot-assist .as-find::placeholder{color:#6a7a96;-webkit-text-fill-color:#6a7a96;}',
    X + '#oot-assist .as-mic{flex:0 0 58px !important;width:58px !important;height:58px !important;min-height:58px !important;margin:0 !important;padding:0 !important;display:flex !important;align-items:center;justify-content:center;border:0 !important;border-radius:50% !important;background:#f5c518 !important;color:#0b1a36 !important;-webkit-text-fill-color:currentColor !important;box-shadow:0 6px 18px rgba(245,197,24,.28) !important;cursor:pointer;}',
    X + '#oot-assist .as-mic.as-quiet{background:rgba(255,255,255,.13) !important;color:#e6effc !important;box-shadow:none !important;}',
    X + 'body.light #oot-assist .as-mic.as-quiet{background:#dce7f6 !important;color:#1e3f74 !important;}',
    X + '#oot-assist .as-mic.as-listening{animation:as-listen 1.2s ease-in-out infinite;background:#f5c518 !important;color:#0b1a36 !important;}',
    '@keyframes as-listen{50%{box-shadow:0 0 0 10px rgba(245,197,24,.18)}}',
    '@media (prefers-reduced-motion: reduce){' + X + '#oot-assist .as-mic.as-listening{animation:none;box-shadow:0 0 0 6px rgba(245,197,24,.25) !important;}}',
    X + '#oot-assist .as-mic-hint{margin:8px 4px 0;text-align:center;font:500 13px/1.4 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);}',
    X + '#oot-assist .as-mic-hint.as-tip{color:var(--sh-value,#fff);font-weight:700;}',
    X + 'body.light #oot-assist .as-mic-hint{color:#4a5a78;}',
    X + 'body.light #oot-assist .as-mic-hint.as-tip{color:#1c2f52;}',
    // RIFFLEY-LISTEN: Done, Add more or Keep talking, and what the mic is doing.
    X + '#oot-assist .as-talk{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;margin:8px 0 0;}',
    X + '#oot-assist .as-step-find .as-talk{justify-content:center;}',
    X + '#oot-assist .as-talk:not(:has(> :not([hidden]))){display:none;}',
    X + '#oot-assist .as-talk-b{min-height:44px !important;margin:0 !important;}',
    X + '#oot-assist .as-talk-b:is(.as-live,.as-first),' + X + 'body.light #oot-assist .as-talk-b:is(.as-live,.as-first){background:#f5c518 !important;color:#0b1a36 !important;-webkit-text-fill-color:#0b1a36 !important;border-color:#f5c518 !important;font-size:15px !important;}',
    X + '#oot-assist .as-talk-b.as-live{animation:as-listen 1.2s ease-in-out infinite;}',
    '@media (prefers-reduced-motion: reduce){' + X + '#oot-assist .as-talk-b.as-live{animation:none;box-shadow:0 0 0 6px rgba(245,197,24,.25) !important;}}',
    X + '#oot-assist .as-talk-say{flex:1;min-width:150px;font:500 13px/1.4 "Exo 2",sans-serif;color:var(--sh-value,#fff);}',
    X + 'body.light #oot-assist .as-talk-say{color:#1c2f52;}',
    X + '#oot-assist .as-lbl{margin:18px 2px 8px;font:700 12.5px/1.2 "Exo 2",sans-serif;letter-spacing:.8px;text-transform:uppercase;color:var(--sh-title,#f5c518);}',
    X + 'body.light #oot-assist .as-lbl{color:#7a5800;}',
    X + '#oot-assist .as-ex{display:block;width:100% !important;margin:0 0 8px !important;padding:11px 14px !important;min-height:44px;border-radius:14px !important;border:1px dashed rgba(206,226,255,.35) !important;background:transparent !important;box-shadow:none !important;text-align:left;color:rgba(230,240,255,.78) !important;-webkit-text-fill-color:currentColor !important;font:italic 500 15px/1.3 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;cursor:pointer;}',
    X + 'body.light #oot-assist .as-ex{border-color:#9db4d8 !important;color:#3a4a66 !important;}',
    X + '#oot-assist .as-rcard{display:flex !important;gap:12px;align-items:flex-start;width:100% !important;margin:0 0 8px !important;padding:14px !important;border-radius:14px !important;border:0 !important;background:var(--sh-card,#1f51ab) !important;box-shadow:none !important;text-align:left;color:var(--sh-value,#fff) !important;-webkit-text-fill-color:currentColor !important;letter-spacing:0 !important;text-transform:none !important;height:auto !important;min-height:0 !important;cursor:pointer;}',
    X + 'body.light #oot-assist .as-rcard{background:#fff !important;color:#1c2f52 !important;border:1px solid #d5deec !important;}',
    X + '#oot-assist .as-rcard.as-best{border:1.5px solid #f5c518 !important;padding:16px 14px !important;cursor:default;}',
    X + 'body.light #oot-assist .as-rcard.as-best{border-color:#b88a00 !important;}',
    X + '#oot-assist .as-ric{width:38px;height:38px;flex:0 0 38px;border-radius:10px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.12);color:#b3d0f7;}',
    X + 'body.light #oot-assist .as-ric{background:#e8eef8;color:#1e3f74;}',
    X + '#oot-assist .as-best .as-ric,' + X + 'body.light #oot-assist .as-best .as-ric{background:#f5c518;color:#0b1a36;}',
    X + '#oot-assist .as-rb{flex:1;min-width:0;}',
    X + '#oot-assist .as-rn{display:block;font:700 16px/1.25 "Exo 2",sans-serif;}',
    X + '#oot-assist .as-rd{display:block;margin-top:3px;font:500 13px/1.4 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);}',
    X + 'body.light #oot-assist .as-rd{color:#4a5a78;}',
    X + '#oot-assist .as-rgo{align-self:center;font:400 22px/1 "Exo 2",sans-serif;color:#b3d0f7;}',
    X + 'body.light #oot-assist .as-rgo{color:#6a7a96;}',
    X + '#oot-assist .as-tags{display:flex;flex-wrap:wrap;gap:6px;margin-top:9px;}',
    X + '#oot-assist .as-tag{display:inline-flex;gap:4px;padding:4px 10px;border-radius:999px;background:rgba(6,214,160,.14);border:1px solid rgba(6,214,160,.55);color:#8ff5d6;font:600 12.5px/1.3 "Exo 2",sans-serif;}',
    X + '#oot-assist .as-tag i{font-style:normal;font-weight:500;color:#d8e4f8;}',
    X + 'body.light #oot-assist .as-tag{background:#e3f8f1;border-color:#5fbfa0;color:#0b5e47;}',
    X + 'body.light #oot-assist .as-tag i{color:#3a4a66;}',
    X + '#oot-assist .as-prim{display:flex;justify-content:center;margin:4px 0 0;}',
    X + '#oot-assist .as-open{display:inline-flex !important;align-items:center;justify-content:center;width:auto !important;height:44px !important;min-height:44px !important;margin:0 !important;padding:0 22px !important;border:0 !important;border-radius:12px !important;background:#f5c518 !important;color:#0b1a36 !important;-webkit-text-fill-color:currentColor !important;box-shadow:none !important;font:700 15px/1 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;cursor:pointer;}',
    X + '#oot-assist .as-none{text-align:center;padding:22px 10px 6px;}',
    X + '#oot-assist .as-lost{text-align:left;padding:0 2px 12px;}', X + '#oot-assist .as-lost .as-none-sm{margin-top:0;}',
    X + '#oot-assist .as-none-big{font:700 18px/1.35 "Exo 2",sans-serif;color:var(--sh-value,#fff);}',
    X + '#oot-assist .as-none-sm{margin-top:8px;font:500 14px/1.45 "Exo 2",sans-serif;color:var(--sh-muted,#d8e4f8);}',
    X + 'body.light #oot-assist .as-none-big{color:#1c2f52;}',
    X + 'body.light #oot-assist .as-none-sm{color:#4a5a78;}',
    X + '#oot-assist .as-all{display:block;width:auto !important;margin:16px auto 0 !important;padding:8px 4px !important;min-height:44px;background:none !important;border:0 !important;box-shadow:none !important;color:#b3d0f7 !important;-webkit-text-fill-color:currentColor !important;font:600 14px/1.2 "Exo 2",sans-serif !important;letter-spacing:0 !important;text-transform:none !important;text-decoration:underline;text-underline-offset:3px;cursor:pointer;}',
    X + 'body.light #oot-assist .as-all{color:#143c84 !important;}',
    // RIFFLEY-TALK: the person's words on the right, the answer on the left on the sheet's own card colour.
    X + '#oot-assist .as-log{display:flex;flex-direction:column;gap:14px;margin:4px 0 14px;}',
    X + '#oot-assist .as-log[hidden]{display:none;}',
    X + '#oot-assist .as-turn{display:flex;flex-direction:column;gap:8px;}',
    X + '#oot-assist .as-you{align-self:flex-end;max-width:84%;padding:9px 14px;border-radius:16px 16px 4px 16px;background:rgba(255,255,255,.13);color:var(--sh-value,#fff);font:600 15px/1.4 "Exo 2",sans-serif;overflow-wrap:anywhere;}',
    X + 'body.light #oot-assist .as-you{background:#dce7f6;color:#1c2f52;}',
    X + '#oot-assist .as-rif{align-self:flex-start;max-width:92%;padding:11px 14px;border-radius:16px 16px 16px 4px;background:var(--sh-card,#1f51ab);color:var(--sh-value,#fff);font:500 15px/1.5 "Exo 2",sans-serif;overflow-wrap:anywhere;box-sizing:border-box;}',
    X + 'body.light #oot-assist .as-rif{background:#fff;color:#1c2f52;border:1px solid #d5deec;}',
    X + '#oot-assist .as-show{margin-top:10px;}',
    X + '#oot-assist .as-picks{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;}',
    X + '#oot-assist .as-picks .as-chip{margin:0 !important;min-height:44px;}',
    X + '#oot-assist .as-over{display:block;width:auto !important;margin:0 auto !important;padding:8px 10px !important;min-height:44px;background:none !important;border:0 !important;box-shadow:none !important;color:#b3d0f7 !important;-webkit-text-fill-color:currentColor !important;font:600 14px/1.2 "Exo 2",sans-serif !important;}',
    X + '#oot-assist .as-over[hidden]{display:none !important;}',
    X + 'body.light #oot-assist .as-over{color:#143c84 !important;}'
  ].join('\n');
  function inject() { if (doc.getElementById('oot-as-style')) return; var st = doc.createElement('style'); st.id = 'oot-as-style'; st.textContent = css; (doc.head || doc.documentElement).appendChild(st); }

  // Drafts are kept per band (never shown in another band): { 'bandId|form': { text, chip } }.
  // One for Home and one for each form (its link's page), in each band: opening a form never touches Home's.
  var drafts = {};
  /** Words already used for a band's form that was then closed, by draft: unchanged, they are as good for the next band form. */
  var used = {};
  function draftKey(b, from) { return b + '|' + (!from ? '' : from.chooser ? 'chooser' : from.action); }
  function FORMS() { return W.OOT_ASSIST_FORMS; }   // js/oot-assist-forms.js: each form's link, and its words back into it
  function isNewForm(a) { return (PARSE().NEW_ACTIONS || []).indexOf(a) >= 0; }
  function mates() { return (g('members') || []).filter(function (m) { return m && m.name; }).map(function (m) { return str(m.name); }); }
  // ── RIFFLEY-TALK: the conversation, in memory only ──
  var M = null;         // { key, st, log: [{ me, reply }] }
  var KEEP = 12;        // exchanges kept on the screen
  function talkOn() { return W.OOT_RIFFLEY_TALK === true && !!W.OOT_ASSIST_TALK; }
  /** One band, one person, one role, one opening of the band (closing it moves the app's own counter on). */
  function talkKey() { return [bandId(), str(g('ME')), str(role()), str(g('_ootBandListenerGen'))].join('|'); }
  function talk() { var k = talkKey(); if (!M || M.key !== k) M = { key: k, st: W.OOT_ASSIST_TALK.fresh(), log: [] }; return M; }
  function dropTalk() { if (M && (!inBand() || M.key !== talkKey())) { M = null; if (S && S.redraw && bandId() === S.band) S.redraw(); } }
  /** When a gig ends: the app keeps it as "Plays 8:00 PM\u201311:00 PM" in the gig's notes; only that time is handed on. */
  function endIn(y) { var m = str(y.notes || y.note).match(/\bplays\s+\d{1,2}(?::\d{2})?\s*(?:[ap]m)?\s*(?:-|\u2013|to)\s*(\d{1,2}(?::\d{2})?\s*[ap]m)\b/i); return str(y.endtime) || (m ? m[1] : ''); }
  /** What this person's phone already shows them, in the shape js/oot-assist-talk.js reads. No fees, contacts, notes,
   *  lyrics or reasons are handed over at all. */
  function talkData() {
    var r = role(), may = function (a) { return !!r && call('_ootCan', a) === true; }, me = str(g('ME')), AV = W.OOT_AVAILABILITY;
    var all = (g('events') || []).filter(function (e) { return e && e.date; }), det = g('gigDetails') || {}, details = {};
    var events = all.filter(function (e) { return e.type === 'gig' || e.type === 'rehearsal'; }).map(function (e) {
      var o = { id: str(e.id), type: e.type, date: str(e.date), title: str(e.title), canceled: !!(e.canceled || e.cancelled || (det[str(e.id)] || {}).canceled) };
      if (e.type === 'rehearsal') { var x = call('_r382RehearsalData', e) || {}; o.startTime = str(x.startTime); o.endTime = str(x.endTime); o.location = str(x.location); }
      else { var y = det[str(e.id)] || {}; details[o.id] = { venue: str(y.venue || e.venue), street: str(y.street), city: str(y.city), loadin: str(y.loadin), sc: str(y.sc), settime: str(y.settime), endtime: endIn(y), booking: str(call('_ootBookingOf', e.id)) }; }
      return o;
    });
    var busy = all.filter(function (e) { return e.type === 'blackout'; }).map(function (e) {
      var o = { date: str(e.date), start: str(e.startTime), end: str(e.endTime) };
      if (AV && AV.scopeOf(e) === 'band') o.band = true; else o.memberId = str(e.memberId);
      return o;
    }).concat((call('_ootBusyNamed') || []).map(function (b) { return { date: str(b.date), memberId: str(b.memberId), start: str(b.start), end: str(b.end) }; }))
      .concat((g('_ootPersonal') || []).map(function (p) { return { date: str(p.date), memberId: me, start: str(p.start), end: str(p.end) }; }));
    var props = [];
    if (may('proposal.read')) try {
      var st = call('_ootRehStore'), voters = call('_ootRehVoterIds') || [];
      props = (st && st.list ? st.list() : []).filter(function (p) { return p && p.status === 'open'; }).map(function (p) { return { id: str(p.id), status: 'open', title: str(p.title), options: (p.options || []).map(function (o) { return { date: str(o.date) }; }), owed: W.OOT_REHEARSAL.owedIds(p, voters) }; });
    } catch (e) {}
    var pubs = g('_ootPubs') || {}, live = (g('_ootPubsLive') || {}).state, bare = function (xs) { return (xs || []).map(function (x) { return x.divider ? { divider: true, t: str(x.t) } : { t: str(x.t), d: x.d, k: str(x.k) }; }); };
    var sets = (g('sets') || []).filter(function (x) { return x && x.linkedGigId; }).map(function (x) {
      var v = call('_ootSetlistView', x) || { songs: null, state: 'loading' }, state = v.state;
      if (state === 'draft') { var pub = (pubs[str(x.id)] || [])[0]; state = pub ? (W.OOT_SETLIST_PUBLISH && W.OOT_SETLIST_PUBLISH.sameSongs(pub.songs, call('_ootPlaySongs', x.songs || []) || []) ? 'sent' : 'editing') : live === 'ready' ? 'unsent' : 'draft'; }
      return { id: str(x.id), name: str(x.name), linkedGigId: str(x.linkedGigId), state: state, songs: v.songs ? bare(v.songs) : null };
    });
    var name = str(call('_ootBandName')), other = ((g('OOT_ONB') || {}).bands || []).filter(function (b) { return b && str(b.bandId) !== bandId(); }).map(function (b) { return str(b.name || b.bandName); });
    return { band: bandId(), bandName: name, otherBands: other, me: me, role: r, can: { proposals: may('proposal.read'), pay: !!r && call('_ootCanPay') === true, contacts: may('contacts.read') }, today: today(),
      ready: g('_eventsHasInit') === true, members: (g('members') || []).filter(function (m) { return m && !m.sample; }).map(function (m) { var was = !m.inst && call('_ootLinkedStandIns', m.id) || [], w1 = was.filter(function (x) { return x && x.inst; })[0]; return { id: str(m.id), name: str(m.name), part: str(m.inst || w1 && w1.inst).trim(), sub: m.role === 'guest' }; }), events: events, details: details, busy: busy, sets: sets, proposals: props };
  }
  var S = null;   // the open sheet: { band, role, seq, ov, chip, rounds, pending }
  var seq = 0;

  /** AUTO-CAPS (Dec 26): names in Title Case and sentences with a capital first letter, by field, before the card shows
   *  them or any form gets them (js/oot-text-case.js; emails, web addresses, times and dates untouched). */
  function cased(f) { var C = W.OOT_TEXT_CASE; return C && C.caseFields && f ? C.caseFields(f) : f; }
  function labelOf(a) { var x = SCHEMA().ACTIONS[a]; return x ? x.label : a; }
  /** The venue names the band has used (saved venues and past gigs): read on the phone, sent only as names. */
  function venues() {
    var out = {}, det = g('gigDetails') || {};
    Object.keys(det).forEach(function (k) { var v = str(det[k] && det[k].venue).trim(); if (v) out[v.toLowerCase()] = v; });
    var cached = null;
    try { cached = W._ootVenueNotesCache && W._ootVenueNotesCache.venues; } catch (e) {}
    (Array.isArray(cached) ? cached : []).forEach(function (v) { var n = str(v && v.name).trim(); if (n) out[n.toLowerCase()] = n; });
    return Object.keys(out).map(function (k) { return out[k]; }).slice(0, 40);
  }

  /** ASSIST-REDESIGN (Dec 26, the bandleader's direction): the Assistant opens on "What are you looking to do?" and a
   *  list of everything it can do, most-used first; the person picks, then says the details. ONE array holds the order
   *  so it's easy to change after his review; anything the role allows that isn't listed goes at the end. */
  var ORDER = ['gigOffer', 'gig', 'rehearsal', 'busy', 'announcement', 'gigChange', 'addSongs', 'suggestSong', 'reimbursement', 'paySplit', 'setlistFromDescription', 'flyerWording', 'payTerms', 'question',
    'rehearsalNew', 'customDate', 'personal', 'addSong', 'addContact', 'otherIncome', 'reimburseMate'];   // RIFFLEY-EVERYWHERE
  /** One-line labels in plain words (the list only; the forms keep their own titles). */
  var TASK = {
    gigOffer: 'Gig offer', gig: 'Book a gig', rehearsal: 'Propose a rehearsal', busy: 'I\u2019m busy (a day I can\u2019t make)',
    announcement: 'Make an announcement', gigChange: 'Change a gig', addSongs: 'Add songs', suggestSong: 'Suggest a song',
    reimbursement: 'Get paid back', paySplit: 'Split gig pay', setlistFromDescription: 'Draft a setlist', flyerWording: 'Write flyer words',
    payTerms: 'Payment terms', question: 'Ask about the band',
    rehearsalNew: 'Add a rehearsal that\u2019s set', customDate: 'Add a custom date', personal: 'Add something personal', addSong: 'Add one song with its details',
    addContact: 'Add a contact', otherIncome: 'Log other income', reimburseMate: 'Record a bandmate\u2019s expense', venueDetails: 'Venue details'
  };
  /** What to say, for each task: an example under the instruction. */
  var EXAMPLE = {
    gigOffer: '\u201cCanyon Club, Fri Jan 8, $400, load-in 6:30, set at 8\u201d',
    gig: '\u201cBooked at the Elks Lodge, Sat Feb 6, 8 to 11, load-in 6, $600\u201d',
    rehearsal: '\u201cRehearse Tue or Wed next week, 7 to 10 at Sam\u2019s place\u201d',
    busy: '\u201cI\u2019m away Feb 12 to 15, family trip\u201d',
    announcement: '\u201cNew shirts are in, wear the black one Saturday\u201d',
    gigChange: '\u201cElks Lodge called, load-in Saturday moved to 5:30\u201d',
    addSongs: '\u201cAdd Brown Eyed Girl, Mustang Sally and Proud Mary\u201d',
    suggestSong: '\u201cLet\u2019s learn Valerie by Amy Winehouse, a good closer\u201d',
    reimbursement: '\u201cPay me back $35 for cables for Saturday\u2019s gig\u201d',
    paySplit: '\u201cSplit the $800 from the Elks Lodge evenly\u201d',
    setlistFromDescription: '\u201cA 45-minute dance set that ends with Proud Mary\u201d',
    flyerWording: '\u201cFlyer for Saturday at the Elks Lodge, no cover, dancing\u201d',
    payTerms: '\u201cElks Lodge pays $600, half up front, the rest in cash on the night\u201d',
    question: '\u201cWhen is our next gig?\u201d',
    rehearsalNew: '\u201cMonday 7 to 9:30, Sam\u2019s garage, work on harmonies\u201d',
    customDate: '\u201cBand anniversary, June 5\u201d',
    personal: '\u201cDentist Monday, 2 to 3\u201d',
    addSong: '\u201cHarbor Lights by Dana Cole, in G, 118 BPM\u201d',
    addContact: '\u201cDana Cole, books the Elks Lodge, 555-0142, prefers a text\u201d',
    otherIncome: '\u201c$120 in tips\u201d',
    reimburseMate: '\u201c$45 to a bandmate for strings on Friday\u201d',
    venueDetails: '\u201cCanyon Club, 12 Elm Row, Port Fiction, 555-0142\u201d',
    '': '\u201cCanyon Club offered us Fri Jan 8, $400\u201d or \u201cI can\u2019t make Saturday\u201d'
  };
  /** From the event list, a match is called what the form it opens is titled. */
  function formName(a) { var F = W.OOT_ASSIST_FORMS; return (S && S.from && S.from.chooser && F && F.nameOf(a)) || FORM[a]; }
  function taskLabel(a) { return TASK[a] || labelOf(a); }
  /** ASSIST-SEARCH-BAR: each action as a card names it, says what it does in one line, and the form it opens. */
  var FORM = { gig: 'New gig', gigOffer: 'Gig offer', gigChange: 'Change a gig', rehearsal: 'Rehearsal proposal', busy: 'Blackout days',
    announcement: 'Announcement', addSongs: 'Add songs', suggestSong: 'Song suggestion', reimbursement: 'Pay me back', paySplit: 'Split gig pay',
    setlistFromDescription: 'Draft setlist', flyerWording: 'Flyer words', payTerms: 'Payment terms', question: 'Ask about the band',
    rehearsalNew: 'New rehearsal', customDate: 'Custom date', personal: 'Personal', addSong: 'New song', addContact: 'New contact', otherIncome: 'Other income', reimburseMate: 'Reimbursement', venueDetails: 'Venue details' };
  var DESC = {
    gig: 'Puts it on the Calendar and alerts the band.',
    gigOffer: 'Ask the band In, Maybe or Out first. Nothing is booked yet.',
    gigChange: 'Edit a gig that\u2019s already on the Calendar and tell the band.',
    rehearsal: 'The band votes on the dates you offer.',
    busy: 'Marks the days you can\u2019t play, so nobody books you then.',
    announcement: 'Goes on every bandmate\u2019s Home and alerts their phones.',
    addSongs: 'Adds them to the band\u2019s Songs after a preview.',
    suggestSong: 'The band listens and votes; a leader adds it to Songs.',
    reimbursement: 'Asks the owners and admins to pay you back.',
    paySplit: 'Logs the payout; each musician sees only their own pay.',
    setlistFromDescription: 'I pick from your songs and save a draft. Nothing is published.',
    flyerWording: 'Words for the gig\u2019s flyer; Send to band chat posts it.',
    payTerms: 'What the venue pays and when, for owners and admins.',
    question: 'I answer from the band\u2019s own calendar and records.',
    rehearsalNew: 'Puts it on the Calendar and tells the band.',
    customDate: 'A birthday, anniversary or session on the band\u2019s Calendar.',
    personal: 'Your own plans. These words aren\u2019t sent to the AI.',
    addSong: 'One song with its key, BPM and who sings it.',
    addContact: 'Saves a booker, promoter or sound engineer for the band.',
    otherIncome: 'Tips, merch or other money that isn\u2019t gig pay.',
    reimburseMate: 'Money the band owes a bandmate.',
    venueDetails: 'The venue\u2019s address and phone for the flyer.'
  };
  var IC = {
    cal: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14v11z" fill="currentColor"/></svg>',
    ask: '<span style="display:inline-flex;width:20px;height:20px;border:2px dashed currentColor;border-radius:50%;align-items:center;justify-content:center;font:800 11px/1 \'Exo 2\',sans-serif">?</span>',
    mega: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 10v4h3l5 4V6L6 10H3zm13.5 2A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" fill="currentColor"/></svg>',
    list: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 6h2v2H4zm4 0h12v2H8zM4 11h2v2H4zm4 0h12v2H8zm-4 5h2v2H4zm4 0h12v2H8z" fill="currentColor"/></svg>',
    edit: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25zM20.7 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="currentColor"/></svg>',
    note: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z" fill="currentColor"/></svg>',
    money: '<span style="font:800 17px/1 \'Exo 2\',sans-serif">$</span>'
  };
  var ICON_OF = { gig: 'cal', gigOffer: 'ask', gigChange: 'edit', rehearsal: 'cal', busy: 'cal', announcement: 'mega', addSongs: 'note', suggestSong: 'note',
    reimbursement: 'money', paySplit: 'money', payTerms: 'money', setlistFromDescription: 'list', flyerWording: 'mega', question: 'ask',
    rehearsalNew: 'cal', customDate: 'cal', personal: 'cal', addSong: 'note', addContact: 'ask', otherIncome: 'money', reimburseMate: 'money', venueDetails: 'edit' };
  var MIC_SVG = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2z" fill="currentColor"/></svg>';
  var SRCH_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
  /** "Try saying": a few things to say, only for actions this person may use. */
  var TRY = [
    ['gig', '\u201cGig at the Blue Note Friday the 15th, load-in 6\u201d'],
    ['addSongs', '\u201cAdd Valerie and Superstition to our songs\u201d'],
    ['busy', '\u201cI can\u2019t make the 22nd\u201d'],
    ['gigOffer', '\u201cA venue offered us March 3rd. Ask the band\u201d'],
    ['rehearsal', '\u201cRehearse Tuesday or Wednesday next week, 7 to 10\u201d']
  ];
  /** What's offered when the words could be anything, likeliest first. */
  var UNPLACED = ['personal', 'busy', 'gig', 'gigOffer', 'rehearsal', 'customDate', 'announcement'];
  var TRY_ASK = ['When\u2019s our next gig?', 'What\u2019s the setlist?', 'Who\u2019s busy this weekend?'];
  /** A ranked list from the rules, kept to what this person may open (a musician's "gig" is a Gig offer). */
  function ranked(text) {
    var out = [];
    PARSE().rank(text, { today: today(), venues: venues() }, 5).forEach(function (r) {
      var a = r.action;
      if (S.from && S.from.chooser && FORMS()) a = FORMS().kind(a, text, S.allowed);
      if (S.allowed.indexOf(a) < 0) a = a === 'gig' && S.allowed.indexOf('gigOffer') >= 0 ? 'gigOffer' : '';
      if (!a || !FORM[a]) return;
      var have = out.filter(function (x) { return x.action === a; })[0];
      if (have) have.score = Math.max(have.score, r.score); else out.push({ action: a, score: r.score });
    });
    return out.sort(function (x, y) { return y.score - x.score; }).slice(0, 3);
  }
  function tasksFor(allowed) { allowed = allowed.filter(function (a) { return !(SCHEMA().ACTIONS[a] || {}).formOnly; }); return ORDER.filter(function (a) { return allowed.indexOf(a) >= 0; }).concat(allowed.filter(function (a) { return ORDER.indexOf(a) < 0; })); }
  /** ASSIST-PREPARE-BUTTON (Dec 26, the bandleader: "I don't like that [Done — fill it in]… prepare… generate form"):
   *  the button says what it will make, by each form's own name. */
  var PREPARE = {
    gigOffer: 'Prepare gig offer', gig: 'Prepare gig', rehearsal: 'Prepare rehearsal proposal', busy: 'Prepare blackout',
    announcement: 'Prepare announcement', gigChange: 'Prepare gig change', addSongs: 'Prepare songs', suggestSong: 'Prepare song',
    reimbursement: 'Prepare pay-back request', paySplit: 'Prepare pay split', setlistFromDescription: 'Prepare setlist',
    flyerWording: 'Prepare flyer words', payTerms: 'Prepare payment terms', suggestGig: 'Prepare gig idea',
    rehearsalNew: 'Prepare rehearsal', customDate: 'Prepare custom date', personal: 'Prepare personal event', addSong: 'Prepare song', addContact: 'Prepare contact',
    otherIncome: 'Prepare other income', reimburseMate: 'Prepare reimbursement', venueDetails: 'Prepare venue details'
  };
  // From an open form the button says what happens next: the words go back into that form.
  function goLabel() { if (S && S.from && !S.from.chooser && S.chip !== 'setlistFromDescription') return 'Fill in the form'; return S && S.chip === 'question' ? 'Ask' : (S && PREPARE[S.chip]) || 'Prepare form'; }
  function open(opts) {
    opts = opts || {};
    if (!on()) return;
    if (!inBand()) { toast('Open your band first, then try again.'); return; }
    inject();
    close(true);
    var b = bandId(), r = role(), allowed = SCHEMA().allowedFor(r, band());
    // RIFFLEY-EVERYWHERE: opened from a form's link (opts.from, js/oot-assist-forms.js formOffers()): this page is about
    // that form alone, and its words go back into it. From the calendar's chooser: only the kinds offered there.
    var from = opts.from || null;
    if (from && from.chooser) allowed = from.actions.slice();
    var dk = draftKey(b, from || (opts.action && opts.action !== 'question' ? { action: opts.action } : null)), d = drafts[dk] || { text: '', chip: '' };
    // PRIVATE-WORDS: a form's box opens only with words said for that form.
    if (opts.action && opts.action !== 'question' && d.chip !== opts.action) d = { text: '', chip: '' };
    var chat = talkOn() && !from;   // RIFFLEY-TALK's questions and answers belong to Home's page, never to a form's
    if (chat && d.chip === 'question') d = { text: d.text, chip: '' };
    var chip = from ? from.action : opts.action && allowed.indexOf(opts.action) >= 0 ? opts.action : (d.chip && allowed.indexOf(d.chip) >= 0 ? d.chip : '');
    var ov = doc.createElement('div'); ov.id = 'oot-assist'; ov.className = 'oot-sheet-ov oot-action-backdrop'; ov.style.display = 'flex';
    var closeBtn = typeof W._ootCloseBtn === 'function' ? W._ootCloseBtn('as-close') : '<button type="button" class="oot-x as-close" aria-label="Close">×</button>';
    ov.innerHTML = '<div class="onb-card oot-sheet-card oot-action-sheet as-card" role="dialog" aria-modal="true" aria-label="' + NAME + ', your ' + esc(W.OOT_BRAND.name) + ' AI Assistant">' +
      '<div class="as-head"><span class="as-logo" aria-hidden="true"><img class="as-logo-d" src="brand/Riffley-dark.svg" alt="" width="99" height="40"><img class="as-logo-l" src="brand/Riffley-light.svg" alt="" width="99" height="40"></span>' + closeBtn + '</div>' +
      hello() +
      '<div class="as-sub">For <b>' + esc(call('_ootBandName') || 'your band') + '</b></div>' +
      // Step 1 (ASSIST-SEARCH-BAR): one bar, a big mic, things to try; what it heard shows under the bar.
      '<div class="as-step-find">' + (chat ? '<div class="as-log" role="log" aria-live="polite" aria-label="Your questions and ' + NAME + '\u2019s answers" hidden></div>' : '') +
        '<div class="as-bar"><label class="as-field"><span class="as-s-ic">' + SRCH_SVG + '</span>' +
          '<textarea class="as-find" rows="1" maxlength="4000" enterkeyhint="search" autocomplete="off" aria-label="What do you want to do?" placeholder="What do you want to do?"></textarea></label>' +
          '<button type="button" class="as-mic" aria-label="Say it">' + MIC_SVG + '</button></div>' +
        '<div class="as-mic-hint" role="status" aria-live="polite">Tap the mic and say it, or type it.</div>' +
        '<div class="as-talk"><button type="button" class="as-chip as-talk-b" hidden></button></div>' +
        (chat ? '<button type="button" class="as-over" hidden>Start over</button>' : '') +
        '<div class="as-results" aria-live="polite"></div>' +
        '<div class="as-try"><div class="as-lbl">Try saying</div>' + (from && from.chooser && FORMS() ? FORMS().TRY : TRY).filter(function (t) { return allowed.indexOf(t[0]) >= 0; }).slice(0, 4).map(function (t) {
          return '<button type="button" class="as-ex">' + esc(t[1].replace(/^\u201c|\u201d$/g, '')) + '</button>'; }).join('') +
          // A sub has none of those forms, so "Try saying" was a heading over nothing: things to ask instead.
          (chat && !TRY.some(function (t) { return allowed.indexOf(t[0]) >= 0; }) ? TRY_ASK.map(function (t) { return '<button type="button" class="as-ex">' + esc(t) + '</button>'; }).join('') : '') + '</div>' +
        '<button type="button" class="as-all">Show everything I can do \u203a</button>' +
      '</div>' +
      // The fallback: everything it can do, as a list (today's screen 1).
      '<div class="as-step-pick" hidden>' +
        '<h2 class="as-title" id="as-pick-title">Everything I can do</h2>' +
        '<div class="as-chips as-tasks" role="list" aria-labelledby="as-pick-title">' + tasksFor(allowed).map(function (a) {
          return '<button type="button" class="as-chip as-task" role="listitem" data-a="' + a + '" aria-pressed="' + (a === chip) + '"><span>' + esc(taskLabel(a)) + '</span><span class="as-task-go" aria-hidden="true">\u203a</span></button>'; }).join('') + '</div>' +
        '<button type="button" class="as-free">Or just tell me what\u2019s happening</button>' +
      '</div>' +
      // Step 2: say the details.
      '<div class="as-step-say" hidden>' +
        '<div class="as-taskbar"><button type="button" class="as-task-chip" aria-label="Change what to do"><span class="as-task-name"></span><span class="as-task-change">Change</span></button></div>' +
        '<label class="as-howto" for="as-text">Tap the box below and say the details normally, like you\u2019d tell a bandmate.</label>' +
        '<div class="as-example"></div>' +
        '<div class="as-you-said">You said (change it here if you need to):</div>' +
        '<textarea id="as-text" class="onb-input as-text" maxlength="4000" rows="5" placeholder="Tap here, then tap the mic on your keyboard to talk"></textarea>' +
        '<div class="as-count" aria-hidden="true"></div>' +
        '<div class="as-talk"><button type="button" class="as-chip as-talk-b" hidden></button><span class="as-talk-say" role="status" aria-live="polite"></span></div>' +
        '<div class="as-safe">I fill in the app\u2019s own form. Nothing goes to the band until you post it.</div>' +
        // What the assistant says or asks goes right under the words, where the person is looking.
        '<div class="as-msg" role="status" aria-live="polite"></div><div class="as-ask" hidden></div>' +
        '<div class="ps-actions as-foot"><button type="button" class="as-go"></button></div>' +
      '</div></div>';
    doc.body.appendChild(ov);
    S = { band: b, role: r, allowed: allowed, ov: ov, chip: chip, rounds: 0, seq: ++seq, from: from, again: opts.again || null, dk: dk, own: opts.again ? !!opts.again.own : opts.text == null && !!(d.own || d.text && d.chip && !SCHEMA().sendable(d.chip)) };
    if (from) { ov.style.zIndex = '10030'; ov.classList.add('as-from'); }
    var ta = ov.querySelector('.as-text'), cnt = ov.querySelector('.as-count'), goBtn = ov.querySelector('.as-go');
    // PRIVATE-WORDS: words typed with no form chosen stay in the bar; a form's own link never opens with them.
    // Words said for no form, for Personal or for a blackout may be carried to a form picked after, so nothing has to be
    // said twice, but they stay the person's own (S.own): the phone fills that form, and nothing is sent until the box
    // has been emptied and new words are said.
    ta.value = chip ? d.text || '' : '';
    var ready = function () { if (!S || goBtn.getAttribute('aria-busy') === 'true') return; goBtn.disabled = !S.chip && !ta.value.trim(); };
    var count = function () { var n = ta.value.length; cnt.textContent = n > 3000 ? n + ' / 4000' : ''; drafts[dk] = { text: ta.value, chip: S && S.chip || '', own: !!(S && S.own) }; safe(); ready(); };
    var safe = function () { ov.querySelector('.as-safe').textContent = S && (S.own || S.chip && S.chip !== 'question' && !SCHEMA().sendable(S.chip)) ? 'I fill this one in on your phone. Your words aren\u2019t sent to the AI.' : 'I fill in the app\u2019s own form. Nothing goes to the band until you post it.'; };
    // The newest words typed are the ones that count: words left in the bar don't come back over them. An emptied box is a fresh start.
    ta.addEventListener('input', function () { if (S) { S.barWords = null; if (!ta.value.trim()) { S.own = false; delete used[dk]; } } count(); });
    // RIFFLEY-LISTEN: this page has the app's own mic too, so a pause doesn't end it as the keyboard's mic does.
    var sayMic = ov.querySelector('.as-talk-say');
    S.words = talker({ box: ta, btn: ov.querySelector('.as-step-say .as-talk-b'), first: 'Tap to talk', say: function (t) { sayMic.textContent = t; },
      live: function (on) { if (on) moreComing(); } });
    /** More words are on their way: an answer, a card or a question for the words before is out of date. Nothing is filled from it. */
    var moreComing = function () {
      var box = ov.querySelector('.as-ask');
      S.asked = (S.asked || 0) + 1; if (goBtn.getAttribute('aria-busy') === 'true') busy(false);
      if (!box.hidden) { box.hidden = true; asking(false); ov.querySelector('.as-foot').style.display = ''; }
      say(''); ready();
    };
    ta.addEventListener('input', function () { if (S && goBtn.getAttribute('aria-busy') === 'true' && ta.value.trim() !== S.going) moreComing(); });
    /** Step 2 for this task ('' = just tell me). */
    var sayStep = function (focus) {
      asking(false);
      ov.querySelector('.as-step-pick').hidden = true;
      ov.querySelector('.as-step-find').hidden = true;
      ov.querySelector('.as-step-say').hidden = false;
      ov.querySelector('.as-task-name').textContent = from && !from.chooser ? from.name : S.chip ? taskLabel(S.chip) : 'Just tell me';
      var mate = S.chip === 'reimburseMate' ? (g('members') || []).filter(function (m) { return m && m.name && String(m.id) !== String(g('ME')); })[0] : null;   // whose money it is matters: a real name
      ov.querySelector('.as-example').textContent = 'For example: ' + (EXAMPLE[S.chip] || EXAMPLE['']).replace('a bandmate', mate ? String(mate.name).split(' ')[0] : 'a bandmate');
      if (from && !from.chooser) {
        // The link on the form doesn't say how this works, so the page does, at a glance.
        ov.querySelector('.as-howto').textContent = 'Talk, type or paste it here. Say it like you\u2019d tell a bandmate.';
        ta.placeholder = 'Tap here, then type, paste, or tap the mic on your keyboard to talk';
      }
      ov.querySelector('.as-task-chip').disabled = !!(from && !from.chooser);
      if (S.words.can) {
        if (!from || from.chooser) ov.querySelector('.as-howto').textContent = 'Say it, type it or paste it, like you\u2019d tell a bandmate.';
        ta.placeholder = 'Tap to talk, or type here';
      }
      goBtn.textContent = goLabel(); count(); S.words.idle();
      if (S.words.can && from && !from.chooser) {   // the mic's button first; the keyboard would cover it
        focus = false; setTimeout(function () { try { ov.querySelector('.as-step-say .as-talk-b').focus({ preventScroll: true }); } catch (e) {} }, 60);
      }
      if (focus) setTimeout(function () { try { ta.focus(); } catch (e) {} }, 60);
    };
    var pickStep = function () {
      asking(false); S.words.drop(); sayMic.textContent = '';
      ov.querySelector('.as-step-say').hidden = true;
      ov.querySelector('.as-step-find').hidden = true;
      ov.querySelector('.as-step-pick').hidden = false;
      ov.querySelector('.as-ask').hidden = true; say('');
      ov.querySelectorAll('.as-task').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-a') === S.chip)); });
      var cur = ov.querySelector('.as-task[aria-pressed="true"]') || ov.querySelector('.as-task');
      try { cur.focus({ preventScroll: true }); } catch (e) {}
    };
    S.pickStep = pickStep; S.sayStep = sayStep;
    find(ov, dk, ta, sayStep, pickStep);
    ov.querySelectorAll('.as-task').forEach(function (c) {
      c.onclick = function () {
        if (talkOn() && c.getAttribute('data-a') === 'question') { S.chip = ''; S.fromFind = false; S.findStep(''); return; }   // questions are asked in the bar
        // The words come along to the form picked. After "None of these" they were said for a form whose words may be
        // sent; said before any form was chosen, or for one that's filled on the phone only, they stay on the phone.
        S.asked = (S.asked || 0) + 1; busy(false);   // an answer still on its way was for the form before
        if (S.barWords != null) { ta.value = S.barWords; S.barWords = null; S.keepWords = false; }
        if (!ta.value.trim()) S.own = false; else if (S.chip ? !SCHEMA().sendable(S.chip) : !S.keepWords && used[dk] !== ta.value) S.own = true;
        S.chip = c.getAttribute('data-a'); S.keepWords = false;
        drafts[dk] = { text: ta.value, chip: S.chip, own: S.own };
        // The tap shows at once (pressed), then the next step.
        c.setAttribute('aria-pressed', 'true'); c.classList.add('as-picked');
        setTimeout(function () { if (!S) return; c.classList.remove('as-picked'); sayStep(true); }, 120);
      };
    });
    ov.querySelector('.as-free').onclick = function () { S.chip = ''; S.keepWords = false; if (S.barWords != null) { ta.value = S.barWords; S.barWords = null; } drafts[dk] = { text: ta.value, chip: '', own: S.own }; sayStep(true); };
    ov.querySelector('.as-task-chip').onclick = function () { if (S.words.on()) { S.words.finish(function () { ov.querySelector('.as-task-chip').click(); }); return; } ownNow(); if (S.fromFind) S.findStep(ta.value); else pickStep(); };
    // Leaving Personal or a blackout: their words stay the person's own, wherever they're carried.
    var ownNow = function () { if (S.chip && !SCHEMA().sendable(S.chip) && ta.value.trim()) S.own = true; };
    ov.querySelector('.as-close').onclick = function () { close(); };
    ov.onclick = function (e) { if (e.target === ov && !S.words.on() && !S.bar.on()) close(); };   // never by a stray touch while it listens
    goBtn.onclick = function () { go(); };
    if (opts.text != null) ta.value = opts.text;
    // Opened from a form's link, with words, or with a draft: straight to the words.
    // Otherwise the bar (with an unsent draft's words back in it).
    if (chip || opts.text != null) sayStep(true); else { count(); S.findStep(d.text || ''); }
    // A band switch while the sheet is open (another tab, a link): close it; this band's words stay with this band.
    S.watch = setInterval(function () { if (!S) return; if (bandId() !== S.band || !doc.getElementById('oot-assist')) close(true); }, 400);
  }
  /**
   * RIFFLEY-LISTEN (request 561): the mic for one words box (js/oot-listen.js does the listening). It goes on through pauses
   * until the person taps Done; whatever ends it, the words stay in the box and nothing moves on by itself.
   * x: { box, btn, say(text, tip), rest, live(on), ended(why) }. btn is Done, Add more or Keep talking. can: whether the app
   * has a mic of its own here (never in an iPhone or iPad home-screen app, nor with no speech service).
   */
  var IOS_APP = function () {
    // RIFFLEY-MIC-IPAD (Dec 30): an iPad calls itself a Mac; its touch screen tells them apart (as in oot-ios-install.js).
    var ua = str(W.navigator && W.navigator.userAgent);
    return (/iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && W.navigator.maxTouchPoints > 1)) && (W.navigator.standalone === true || !!(W.matchMedia && W.matchMedia('(display-mode: standalone)').matches));
  };
  var MOST = 4000;
  var STOPPED = {
    quiet: 'I stopped listening. Your words are safe.', away: 'I stopped listening when you left this screen. Your words are safe.',
    lost: 'I stopped listening. Your words are safe.', offline: 'No signal, so I stopped listening. Your words are safe. You can type, too.',
    typed: 'The mic is off while you type.', done: '', long: 'That\u2019s five minutes, so I stopped listening. Your words are safe.',
    full: 'That\u2019s all I can take at once (4,000 characters). Anything after that isn\u2019t here.'
  };
  function talker(x) {
    var SR = W.SpeechRecognition || W.webkitSpeechRecognition, can = !!SR && !!W.OOT_LISTEN && !IOS_APP(), base = '', writing = false;
    var btn = function (t, live) { x.btn.hidden = !t; x.btn.textContent = t || ''; x.btn.classList.toggle('as-live', !!live); x.btn.classList.toggle('as-first', !!t && t === x.first); };   // gold: the thing to do here
    var idle = function () { btn(can && (x.first || x.box.value.trim()) ? x.box.value.trim() ? 'Add more' : x.first : ''); };
    var ear = can ? W.OOT_LISTEN.create({
      SR: SR, lang: (W.navigator && W.navigator.language) || 'en-US', phrase: W.OOT_LISTEN.isPhone(W.navigator), doc: doc,
      onText: function (t) {
        var all = W.OOT_LISTEN.join(base, t), full = all.length > MOST;
        x.box.value = full ? all.slice(0, MOST + 1).replace(/\s*\S*$/, '') : all;
        writing = true; try { x.box.dispatchEvent(new Event('input', { bubbles: true })); } finally { writing = false; }
        x.box.scrollTop = x.box.scrollHeight;
        if (full) ear.halt('full');
      },
      onState: function (s, why) {
        var on = s !== 'off'; if (x.live) x.live(on);
        if (on) {
          btn(s === 'finishing' ? 'One moment\u2026' : 'Done', true); x.btn.disabled = s === 'finishing';
          x.say(s === 'starting' ? 'Starting the mic\u2026 If your phone asks, allow it.' : s === 'quiet' ? 'Still listening. Tap Done when you\u2019re finished.' : s === 'finishing' ? '' : 'Listening. Take your time; pauses are fine.', true);
          return;
        }
        x.btn.disabled = false; idle();
        var has = !!x.box.value.trim();
        if (why === 'blocked' || why === 'nomic' || why === 'none') {
          try { x.box.focus(); } catch (e) {}
          x.say((why === 'blocked' ? 'The mic is turned off for this app. ' : why === 'nomic' ? 'I can\u2019t use the mic right now. ' : '') + 'Tap the mic on your keyboard, or type.', true);
        } else if (!has) x.say(why === 'done' || why === 'typed' ? x.rest || '' : 'I didn\u2019t hear anything. Tap to try again, or type it.', why !== 'done' && why !== 'typed');
        else {
          if (why !== 'done' && why !== 'typed' && why !== 'full') btn('Keep talking');
          x.say(STOPPED[why] || x.rest || '', !!STOPPED[why]);
        }
        if (x.ended) x.ended(why);
      }
    }) : null;
    // Typing while it listens turns the mic off: two writers in one box would lose somebody's words.
    x.box.addEventListener('input', function () { if (writing) return; if (ear && ear.on()) ear.halt('typed'); else idle(); if (x.box.value.length >= MOST) x.say(STOPPED.full, true); });
    var me = {
      can: can, writing: function () { return writing; }, on: function () { return !!ear && ear.on(); }, idle: idle,
      start: function () {
        if (!ear || ear.on()) return;
        try { x.box.blur(); } catch (e) {}   // the keyboard down, so the words have the screen
        base = x.box.value.trim(); ear.start();
      },
      finish: function (then) { if (ear) ear.finish(then); else if (then) then(); },
      /** Off at once, with nothing said about it: the page is going, or another step is on the screen. */
      drop: function () { if (!me.on()) return; ear.drop(); x.btn.disabled = false; if (x.live) x.live(false); x.say(x.rest || ''); idle(); }
    };
    x.btn.onclick = function () { if (me.on()) me.finish(); else me.start(); };
    idle();
    return me;
  }
  /**
   * ASSIST-SEARCH-BAR: the bar. Typing (or the mic, or a "Try saying" line) ranks what the words could mean with the
   * phone's rules (no AI, nothing sent); Search or the end of speech settles it. A clear
   * ask shows one best match with what it understood and "Open <form>", which fills that form from the same words
   * (spoken once); vague words show equal choices. Words the rules can't place could be the person's own business: the
   * forms are offered, Personal first. Nothing is sent before a form is picked, and never for Personal. Nothing reaches the band until that form's own button.
   */
  function find(ov, dk, ta, sayStep, pickStep) {
    var step = ov.querySelector('.as-step-find'), bar = ov.querySelector('.as-find'), field = ov.querySelector('.as-field');
    var out = ov.querySelector('.as-results'), tryBox = ov.querySelector('.as-try'), mic = ov.querySelector('.as-mic'), hint = ov.querySelector('.as-mic-hint');
    var timer = null, s0 = S.seq, chat = talkOn() && !S.from;
    var grow = function () { bar.style.height = 'auto'; bar.style.height = Math.min(120, bar.scrollHeight) + 'px'; };
    var HINT = 'Tap the mic and say it, or type it.';
    var setHint = function (t, tip) { hint.textContent = t; hint.classList.toggle('as-tip', !!tip); };
    var state = function () {
      var has = !!bar.value.trim();
      field.classList.toggle('as-on', has);
      mic.classList.toggle('as-quiet', has && !mic.classList.contains('as-listening'));
      tryBox.hidden = has || (chat && talk().log.length > 0);
      hint.hidden = has && !hint.classList.contains('as-tip') && !mic.classList.contains('as-listening');
      ov.querySelector('.as-all').hidden = has && !!out.querySelector('.as-best');
    };
    var card = function (a, best, ctx) {
      var name = formName(a), extra = [];
      var tags = '';
      if (best && ctx) {
        var f = ctx.fields || {};
        if (f.venue) extra.push(f.venue);
        var d0 = f.date || (f.dates && f.dates[0] && f.dates[0].date) || f.gigDate;
        if (d0) extra.push(day(d0));
        var items = PARSE().describe(a, f, { today: today() }).items.filter(function (x) { return x.keys.indexOf('venue') < 0 || a === 'gigChange'; }).slice(0, 4);
        var lab = function (x) { var k = x.keys[0]; return k === 'date' ? 'Date' : k === 'gigDate' ? '' : ''; };
        tags = items.length ? '<span class="as-tags">' + (f.venue ? '<span class="as-tag"><i>Venue</i> ' + esc(f.venue) + '</span>' : '') +
          items.map(function (x) { var l = lab(x); return '<span class="as-tag">' + (l ? '<i>' + l + '</i> ' : '') + esc(x.text) + '</span>'; }).join('') + '</span>' : '';
      }
      var title = esc(name + (extra.length ? ' \u00b7 ' + extra.join(' \u00b7 ') : ''));
      var body = '<span class="as-ric" aria-hidden="true">' + IC[ICON_OF[a] || 'cal'] + '</span><span class="as-rb"><span class="as-rn">' + title + '</span><span class="as-rd">' + esc(DESC[a] || '') + '</span>' + tags + '</span>';
      return best ? '<div class="as-rcard as-best" data-a="' + a + '">' + body + '</div>'
        : '<button type="button" class="as-rcard" data-a="' + a + '">' + body + '<span class="as-rgo" aria-hidden="true">\u203a</span></button>';
    };
    /** What the rules (or the assistant) read for one action, for the best match's details. */
    var read = function (a, words, ai) {
      var red = isNewForm(a) ? words.slice(0, 4000) : PARSE().redact(words.slice(0, 4000)).text;
      var r = PARSE().combine(red, { today: today(), venues: venues(), members: mates(), action: a }, ai && ai.action === a ? ai : null);
      r.fields = r.fields || {}; SCHEMA().forRole(a, r.fields, S.role); r.fields = cased(r.fields);
      return r;
    };
    var show = function (list, settled, ai, lost) {
      var words = bar.value;
      if (!words.trim()) { out.innerHTML = ''; state(); return; }
      var best = list[0], clear = best && best.score >= 0.9 && (!list[1] || list[1].score <= best.score - 0.3);
      var h = '';
      if (clear) {
        S.findRead = { a: best.action, words: words, ai: ai };
        h = '<div class="as-lbl">Best match</div>' + card(best.action, true, read(best.action, words, ai)) +
          '<div class="as-prim"><button type="button" class="as-open" data-a="' + best.action + '">' + esc(best.action === 'question' ? 'Ask' : 'Open ' + formName(best.action)) + '</button></div>';
        var near = list.slice(1).filter(function (x) { return x.score >= 0.3; }).slice(0, 2);
        if (near.length) h += '<div class="as-lbl">Or did you mean</div>' + near.map(function (x) { return card(x.action, false); }).join('');
      } else if (list.length) {
        h = '<div class="as-lbl">Which one?</div>' + (lost ? '<div class="as-none as-lost"><div class="as-none-sm">I couldn\u2019t tell which form that is, so your words weren\u2019t sent to the AI. Pick one and I\u2019ll fill it in.</div></div>' : '') + list.slice(0, lost || S.from ? 7 : 3).map(function (x) { return card(x.action, false); }).join('');
      } else if (settled) {
        h = '<div class="as-none"><div class="as-none-big">I can\u2019t help with that one yet.</div><div class="as-none-sm">I can set up gigs, rehearsals, songs, setlists, flyers, pay and announcements. Try saying it another way.</div></div>';
      }
      out.innerHTML = h;
      out.querySelectorAll('.as-rcard[data-a]:not(.as-best), .as-open').forEach(function (x) { x.onclick = function () { go2(x.getAttribute('data-a'), x); }; });
      state();
    };
    /** Open: the chosen form, filled from the same words (the Prepare flow carries on from there). */
    var go2 = function (a, btn) {
      if (!S || S.seq !== s0) return;
      if (T1.on()) { T1.finish(function () { go2(a, btn); }); return; }
      if (btn) { btn.classList.add('as-picked'); }
      S.chip = a; S.fromFind = true;
      ta.value = bar.value; drafts[dk] = { text: bar.value, chip: a, own: S.own };
      sayStep(false);
      var r = S.findRead;
      S.cachedAi = r && r.ai && r.words === bar.value ? r.ai : null;
      go();
    };
    // ── RIFFLEY-TALK: the back-and-forth above the bar ──
    var log = ov.querySelector('.as-log'), over = ov.querySelector('.as-over');
    var draw = function (scroll) {
      var L = talk().log, end = L.length - 1;
      log.hidden = over.hidden = end < 0;
      bar.placeholder = end < 0 ? 'What do you want to do?' : 'Ask something else';
      log.innerHTML = L.map(function (x, i) {
        var a = x.reply, last = i === end;
        return '<div class="as-turn"><div class="as-you">' + esc(x.me) + '</div>' +
          '<div class="as-rif">' + esc(a.text) +
            (last && a.options ? '<div class="as-picks" role="group" aria-label="Pick one">' + a.options.map(function (o, k) { return '<button type="button" class="as-chip as-pick" data-k="' + k + '">' + esc(o.label) + '</button>'; }).join('') + '</div>' : '') +
            (last && a.open ? '<div class="as-show"><button type="button" class="as-open as-goto">' + esc(a.open.label) + '</button></div>' : '') + '</div></div>';
      }).join('');
      var a = end >= 0 && L[end].reply, go1 = log.querySelector('.as-goto');
      if (go1) go1.onclick = function () { if (!alive(s0)) return; close(); goPlace(a.open.to); };
      log.querySelectorAll('.as-pick').forEach(function (x) { x.onclick = function () { var o = a.options[+x.getAttribute('data-k')]; say1(o.label, o.pick); }; });
      state();
      // The newest exchange under the sheet's head, with the bar below it.
      if (scroll && end >= 0) setTimeout(function () {
        var sh = log.closest('.oot-action-sheet'), t = log.lastElementChild, head = sh && sh.querySelector('.as-head'); if (!sh || !t) return;
        var to = sh.scrollTop + t.getBoundingClientRect().top - sh.getBoundingClientRect().top - (head ? head.offsetHeight : 0) - 14;
        var need = sh.scrollTop + hint.getBoundingClientRect().bottom - sh.getBoundingClientRect().bottom + 12;
        sh.scrollTo({ top: Math.max(0, Math.min(to, Math.max(need, 0))), behavior: W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }, 30);
    };
    /** What the phone's rules make of the words: a question for the conversation, or not (then today's forms). */
    var heard = function (words) {
      if (!chat || !words.trim()) return null;
      var T = W.OOT_ASSIST_TALK, d = talkData(), st = talk().st, out = T.turn(st, words, d);
      if (!out.reply.form) return out;
      var top = ranked(words)[0];   // "setlist for the 15th": no question word, but the rules know it's one
      if (!top || top.action !== 'question') return null;
      out = T.turn(st, 'tell me ' + words, d);
      return out.reply.form ? null : out;
    };
    /** One exchange: the person's words, then the answer. */
    var say1 = function (words, pick) {
      if (!S || S.seq !== s0) return false;
      words = words.trim(); if (!words) return false;
      var T = W.OOT_ASSIST_TALK, m = talk(), out = pick ? T.turn(m.st, words, talkData(), pick) : heard(words);
      if (!out || out.reply.form) return false;
      m.log = m.log.concat([{ me: words, reply: out.reply }]).slice(-KEEP);
      m.st = out.st;
      bar.value = ''; delete drafts[dk]; ta.value = ''; S.chip = ''; S.own = false; out1(); grow(); setHint(HINT); T1.idle();
      try { bar.blur(); } catch (e) {}
      draw(true);
      return true;
    };
    var out1 = function () { out.innerHTML = ''; };
    if (chat) S.redraw = draw;
    S.talkAsk = function (words) { if (!chat || !heard(words)) return false; S.findStep(''); setTimeout(function () { try { bar.blur(); } catch (e) {} }, 90); return say1(words); };
    if (chat) over.onclick = function () { M = null; draw(); setHint(HINT); try { bar.focus({ preventScroll: true }); } catch (e) {} };
    /** stay: listening just ended. What the words could be is shown under them; nothing is asked or opened. */
    var search = function (settled, stay) {
      if (!S || S.seq !== s0) return;
      var words = bar.value; drafts[dk] = { text: words, chip: '', own: S.own };
      if (chat && words.trim() && (settled && !stay ? say1(words) : heard(words))) {
        if (settled && !stay) return;
        // A question: one button, no form cards.
        out.innerHTML = '<div class="as-prim as-ask-now"><button type="button" class="as-open as-best">Ask</button></div>';
        out.querySelector('.as-open').onclick = function () { clearTimeout(timer); search(true); };
        state(); return;
      }
      var list = words.trim() ? ranked(words) : [];
      if (chat) list = list.filter(function (x) { return x.action !== 'question'; });
      // Words the rules can't place could be the person's own business, and no list of private words would ever be long
      // enough: nothing is sent, they pick the form (Personal is one). A band form's words may then go, for that form.
      var placed = list.length > 0;
      if (!placed && settled && words.trim()) list = UNPLACED.filter(function (a) { return S.allowed.indexOf(a) >= 0; }).map(function (a) { return { action: a, score: 0.5 }; });
      if (!list.length && settled && words.trim() && !chat && S.allowed.indexOf('question') >= 0) list = [{ action: 'question', score: 0.5 }];   // a sub, who has only questions
      show(list, settled, null, !placed);
    };
    bar.addEventListener('input', function () { if (!bar.value.trim()) { S.own = false; delete used[dk]; } drafts[dk] = { text: bar.value, chip: '', own: S.own }; grow(); state(); clearTimeout(timer); if (!T1.on()) timer = setTimeout(function () { search(false); }, 220); });
    bar.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (T1.on()) { T1.finish(); return; } clearTimeout(timer); search(true); } });
    ov.querySelectorAll('.as-ex').forEach(function (x) { x.onclick = function () { if (T1.on()) return; S.own = false; bar.value = x.textContent; grow(); clearTimeout(timer); search(true); }; });
    ov.querySelector('.as-all').onclick = function () { if (T1.on()) { T1.finish(function () { ov.querySelector('.as-all').click(); }); return; } S.fromFind = false; S.barWords = bar.value; pickStep(); };
    // The mic: the browser's own speech recognition where it works; elsewhere (an iPhone home-screen app, where it's
    // unreliable, or no speech API at all) it puts the cursor in the bar and says to use the keyboard's mic. Never
    // silently nothing.
    var T1 = talker({
      box: bar, btn: step.querySelector('.as-talk-b'), rest: HINT, say: setHint,
      live: function (on) { mic.classList.toggle('as-listening', on); mic.setAttribute('aria-label', on ? 'Done talking' : 'Say it'); if (on) out.innerHTML = ''; state(); },
      ended: function () { clearTimeout(timer); search(true, true); }
    });
    mic.onclick = function () {
      if (T1.on()) { T1.finish(); return; }
      if (T1.can) { T1.start(); return; }
      try { bar.focus(); } catch (e) {}
      setHint('Tap the mic on your keyboard', true);
    };
    S.bar = T1;
    S.settle = function (words) { S.findStep(words); clearTimeout(timer); search(true); };
    S.findStep = function (words) {
      S.barWords = null; S.chip = ''; S.keepWords = false;   // back in the bar, no form is chosen
      ov.querySelector('.as-step-say').hidden = true;
      ov.querySelector('.as-step-pick').hidden = true;
      step.hidden = false; S.words.drop();
      ov.querySelector('.as-ask').hidden = true; say('');
      if (words != null) bar.value = words;
      T1.idle();
      grow(); setHint(HINT); if (chat) draw(true); search(false);
      setTimeout(function () { try { bar.focus({ preventScroll: true }); } catch (e) {} }, 60);
    };
  }
  function close(quiet) {
    if (M && bandId() + '|' !== M.key.slice(0, bandId().length + 1)) M = null;
    if (S && S.watch) clearInterval(S.watch);
    if (S) { if (S.bar) S.bar.drop(); if (S.words) S.words.drop(); }
    var ov = doc.getElementById('oot-assist'); if (ov) ov.remove();
    if (S) seq++;   // any reply still on its way is for a sheet that's gone
    S = null;
  }
  function say(t, html) { if (!S) return; var m = S.ov.querySelector('.as-msg'); if (html) m.innerHTML = t; else m.textContent = t; if (t) reveal(m); }
  /** Bring what the assistant just said or asked into view (the box and chips can fill a small phone's sheet).
   *  ASSIST-CHOICE-OUT-OF-VIEW (Dec 26, the bandleader on Android: "I had to scroll to see it… I need to be able to see
   *  it"): a question or card goes to the top of the sheet's view, below its header, unless it's already wholly in
   *  view above the pinned footer ("nearest" counted the part behind the footer as seen). The words box stays above
   *  it, a swipe away, and the phone's keyboard goes down so the answers have the screen. */
  /** Where the sheet can stop with nothing cut through by the header's line: a little back when the whole of `el` still
   *  shows, else a little further (with the room for it below). Tried out and put back before anything is painted. */
  function clearOfHead(sh, to, el) {
    var head = sh.firstElementChild, was = sh.scrollTop, down = false, extra = 0, put = function (y) { sh.scrollTo({ top: y, behavior: 'instant' }); };
    if (!head) return to;
    var pad = parseFloat(W.getComputedStyle(sh).paddingBottom) || 0, foot = sh.querySelector('.as-foot');
    // The lowest a thing can stand and be read: the sheet's edge, or the solid part of the button bar over it.
    var floor = function () { var y = sh.getBoundingClientRect().bottom; return foot && foot.offsetParent ? Math.min(y, foot.getBoundingClientRect().top + 14) : y; };
    var bits = Array.prototype.filter.call(sh.querySelectorAll('*'), function (x) {
      return !head.contains(x) && !x.closest('.as-foot') && x.getClientRects().length && (/^(BUTTON|TEXTAREA|INPUT|IMG|svg)$/.test(x.nodeName) || Array.prototype.some.call(x.childNodes, function (n) { return n.nodeType === 3 && n.nodeValue.trim(); }));
    });
    for (var i = 0; i < 16; i++) {
      put(to); to = sh.scrollTop;
      var line = head.getBoundingClientRect().bottom, top = Infinity, bottom = -Infinity;
      bits.forEach(function (x) { var r = x.getBoundingClientRect(); if (r.height && r.top < line - 0.5 && r.bottom > line) { top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom); } });
      if (top === Infinity) break;
      var up = Math.ceil(line - top) + 6;
      if (!down && to - up >= 0 && el.getBoundingClientRect().bottom + up <= floor() - 8) { to -= up; continue; }
      down = true; to += Math.ceil(bottom - line) + 2;
      var most = sh.scrollHeight - sh.clientHeight;
      if (to > most) { extra += to - most; sh.style.setProperty('padding-bottom', pad + extra + 'px', 'important'); }
    }
    put(was); return to;
  }
  function reveal(el, where) {
    if (!el) return;
    var sh = el.closest('.oot-action-sheet');
    if (where === 'top') { var ta = S && S.ov.querySelector('.as-text'); if (ta && doc.activeElement === ta) try { ta.blur(); } catch (e) {} }
    try { setTimeout(function () {
      if (!sh) { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
      sh.style.removeProperty('padding-bottom');
      if (where === 'end') { sh.scrollTo({ top: sh.scrollHeight, behavior: 'smooth' }); return; }
      var r = sh.getBoundingClientRect(), b = el.getBoundingClientRect();
      var foot = sh.querySelector('.as-foot'), fr = foot && foot.style.display !== 'none' && foot.offsetParent ? foot.getBoundingClientRect() : null;
      var head = sh.firstElementChild ? sh.firstElementChild.getBoundingClientRect() : null;
      var topOk = r.top + (head ? head.height : 0), bottom = fr ? Math.min(r.bottom, fr.top + 14) : r.bottom;
      var to = b.top >= topOk && b.bottom <= bottom ? sh.scrollTop : sh.scrollTop + (b.top - r.top) - (where === 'top' && head ? head.height + 14 : 10);
      to = clearOfHead(sh, Math.max(0, to), el);
      if (Math.abs(to - sh.scrollTop) < 1) return;
      sh.scrollTo({ top: to, behavior: W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }, 30); } catch (e) {}
  }
  /** A question is waiting (true) or not. as-told: words have been given, so the hello has done its job. */
  function asking(on) {
    if (!S) return; var ov = S.ov, box = ov.querySelector('.as-ask');
    ov.classList.toggle('as-asking', !!on); box.classList.toggle('as-question', !!on);
    if (!on) { ov.querySelector('.as-foot').style.display = ''; return; }
    // Changing the words puts the button back. A phone's keyboard can finish the same words a moment later: that isn't a change.
    var ta = ov.querySelector('.as-text'), was = ta.value, s = S.seq;
    ta.addEventListener('input', function look() {
      if (!alive(s) || !ov.classList.contains('as-asking')) { ta.removeEventListener('input', look); return; }
      if (ta.value.trim() === was.trim()) return;
      ta.removeEventListener('input', look); box.hidden = true; asking(false);
    });
  }
  /** The ask box, shown fresh: a short fade so a new question reads as new (not the old one still there). */
  function showAsk(box) { box.hidden = false; box.classList.remove('as-in'); void box.offsetWidth; box.classList.add('as-in'); reveal(box, 'top'); }
  /** A brief gold ring on what needs an answer, so the eye finds it. */
  function ring(el) { if (!el) return; el.classList.remove('as-ring'); void el.offsetWidth; el.classList.add('as-ring'); setTimeout(function () { el.classList.remove('as-ring'); }, 1700); }
  function busy(b) {
    if (!S) return; var go = S.ov.querySelector('.as-go'); go.disabled = !!b;
    if (b) { go.setAttribute('aria-busy', 'true'); go.innerHTML = '<span class="as-spin" aria-hidden="true"></span>' + (S.chip === 'question' ? 'Looking\u2026' : 'Preparing\u2026'); }
    else { go.removeAttribute('aria-busy'); go.textContent = goLabel(); }
  }
  function alive(s) { return !!S && S.seq === s && bandId() === S.band; }

  /** POST to the assistant worker with the person's sign-in. → { ok, …answer } or { ok:false, why: 'quota'|'offline'|'role'|'off'|… } */
  function ask(text, action) {
    // RIFFLEY-EVERYWHERE: the person's own business is never sent to the AI, whichever form it's for, and nothing goes out with a phone number or an
    // email in it, however it was said ("five five five…", "dana at elks dot org"). The one place words are sent from.
    // No form chosen, a blackout (where people say why) or Personal, words carried over from one of those, or a birthday: nothing is sent.
    if (!action || !SCHEMA().sendable(action) || S && S.own || PARSE().isPrivate(text) || PARSE().aboutBirthday(text)) return Promise.resolve({ ok: false, why: 'private' });
    text = PARSE().forSending(text);
    var url = str(W.OOT_ASSIST_URL).replace(/\/+$/, '');
    if (!url) return Promise.resolve({ ok: false, why: 'off' });
    var user = null; try { user = W.firebase.auth().currentUser; } catch (e) {}
    var body = { bandId: bandId(), text: text, today: today(), venues: venues() };
    if (action) body.action = action;
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
    return Promise.resolve(user ? user.getIdToken() : '').then(function (tok) {
      return fetch(url + '/assist', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, tok ? { Authorization: 'Bearer ' + tok } : {}), body: JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined });
    }).then(function (r) {
      clearTimeout(timer);
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok && j.ok) return j;
        return { ok: false, why: r.status === 429 ? 'quota' : r.status === 403 ? (j.error || 'role') : r.status === 413 ? 'long' : r.status === 401 ? 'sign-in' : 'offline', status: r.status };
      });
    }, function () { clearTimeout(timer); return { ok: false, why: 'offline' }; });
  }

  var FALLBACK = {
    quota: NAME + ' has used up today\u2019s free allowance, so the app filled in what it could from your words. Check the form before you send it.',
    offline: 'The app couldn\u2019t reach ' + NAME + ', so it filled in what it could from your words. Check the form before you send it.',
    off: 'Filled from your words (' + NAME + ' isn\u2019t fully set up on this build yet). Check the form before you send it.',
    'sign-in': 'Your sign-in needs refreshing, so I filled what I could from your words.',
    'private': '',   // the phone's own rules are how it always works here: nothing to explain
    long: 'That\u2019s more than 4,000 characters. I used what I could.'
  };

  function go() {
    if (!S) return;
    if (S.words.on()) { S.words.finish(function () { go(); }); return; }   // the last words first
    var s = S.seq, b = S.band;
    var raw = S.ov.querySelector('.as-text').value;
    S.ov.querySelector('.as-ask').hidden = true; asking(false);
    if (raw.trim()) S.ov.classList.add('as-told');
    if (!raw.trim()) {
      if (S.chip && S.chip !== 'question' && !S.from) { var a0 = S.chip; close(); openAction(a0, {}, b); return; }
      say('Say or type what\u2019s happening first.'); return;
    }
    if (!S.from && talkOn() && !S.chip && S.talkAsk(raw)) return;
    // "Just tell me what's happening": back to the bar, which offers the form (or forms) it could be. Nothing is sent before
    // one is picked. A musician asking to book a gig is offered the idea to suggest, worked out on the phone.
    if (!S.chip) {
      if (PARSE().named(raw) === 'gig' && S.allowed.indexOf('gig') < 0 && S.allowed.indexOf('suggestSong') >= 0) {
        S.res = PARSE().combine(PARSE().redact(raw.slice(0, 4000)).text, { today: today(), venues: venues(), members: mates(), action: 'gig' }, null);
        say(''); suggestGigOffer(); return;
      }
      S.settle(raw); return;
    }
    if (!SCHEMA().sendable(S.chip)) S.own = true;   // said for Personal or a blackout: the person's own from here on, whatever is tapped next
    var red = PARSE().redact(raw.slice(0, 4000));
    var ctx = { today: today(), venues: venues(), action: S.chip || '', members: mates() };
    if (S.from) ctx.form = true;
    S.going = raw.trim(); busy(true); say('');
    var no = S.asked = (S.asked || 0) + 1, cached = S.cachedAi; S.cachedAi = null;
    (cached ? Promise.resolve(cached) : ask(red.text, S.chip)).then(function (ai) {
      if (!alive(s)) return;   // closed, or the band changed: nothing is filled in any band
      if (S.asked !== no) return;   // another form was picked while this was on its way
      busy(false);
      if (S.chip !== ctx.action) return;
      var note = '';
      if (!ai.ok) {
        if (ai.why === 'role' || ai.why === 'not-in-band') { say(ai.why === 'role' ? 'That isn\u2019t open to your role in this band.' : 'You\u2019re not an active member of this band.'); return; }
        note = ai.why in FALLBACK ? FALLBACK[ai.why] : FALLBACK.offline;
        if (note && isNewForm(S.chip) && ai.status === 400) note = '';   // an assistant that doesn't know this form yet: the phone filled it
        ai = null;
      }
      // The new forms' rules read the person's own words (they stay on the phone), so a phone number lands in its box.
      var act = S.chip || (ai && ai.ok !== false && ai.action) || PARSE().named(raw);
      var res = PARSE().combine(isNewForm(act) || (S.from && act === 'announcement') ? raw.slice(0, 4000) : red.text, ctx, ai);
      if (ai && ai.action === 'suggestGig') res.action = 'suggestGig';
      if (ai && ai.action === 'none' && ai.cannot === 'role') res.action = '';
      // A musician asking for a leader's form (the rules' guess, with no AI): the same offer.
      if (res.action && res.action !== 'suggestGig' && S.allowed.indexOf(res.action) < 0) {
        var fb = SCHEMA().fallback(res.action, S.role);
        if (fb) res.action = fb; else { cannot(raw, 'role', res.action); return; }
      }
      if (!res.action || res.action === 'none') { cannot(raw, ai && ai.cannot, ''); return; }
      // A musician's gig offer has no fee, on the card or the form (the rules may have read one from the words).
      SCHEMA().forRole(res.action, res.fields || {}, S.role);
      res.fields = cased(res.fields);
      var read = JSON.parse(JSON.stringify({ fields: res.fields, local: res.local || {}, unsure: res.unsure || [] })), mine = isNewForm(act) || (S.from && act === 'announcement');
      S.read = read;
      if (S.again) {   // RIFFLEY-LISTEN: only what the new words change goes into the form
        var G = S.again, added = FORMS().addedWords(G.words, raw), rules = function (w) { var x = PARSE().combine(mine ? w.slice(0, 4000) : PARSE().redact(w.slice(0, 4000)).text, ctx, null); return cased(x.fields || {}); }, same = {};
        if (res.fields.songs && added != null) res.fields.songs = FORMS().songsAdded(added, rules, G.read.fields.songs, ai && ai.fields && ai.fields.songs ? res.fields.songs : null);
        res.fields = FORMS().newOnly(G.read.fields, res.fields, rules(G.words), rules(raw), added);
        Object.keys(res.local || {}).forEach(function (k) { if (str(res.local[k]) === str(G.read.local[k])) delete res.local[k]; });
        G.read.unsure.forEach(function (u) { same[u.key + '|' + u.question] = 1; });   // asked and answered already
        res.unsure = (res.unsure || []).filter(function (u) { return !same[u.key + '|' + u.question]; });
        if (!Object.keys(res.fields).length && !Object.keys(res.local || {}).length && !res.unsure.length) { say('I couldn\u2019t tell what to change. Close this and change it in the form: everything there is as you left it.'); return; }
      }
      S.res = res; S.note = note; S.raw = raw; S.red = red.text; S.ctx = ctx; S.ai = ai; S.confirmed = false;
      clarify();
    });
  }
  function cannot(raw, why, asked) {
    var near = nearest(raw, S.allowed);
    var line = why === 'role' ? (asked ? labelOf(asked) + ' is for the bandleader (owner or admin) in this band.' : 'That isn\u2019t open to your role in this band.')
      : PARSE().injected(raw) ? 'I can only fill in the app\u2019s own forms; I can\u2019t send, email or change anything myself.'
      : 'I couldn\u2019t tell which form that is. Pick it from the list and I\u2019ll fill it.';
    say(esc(line) + (near ? ' <button type="button" class="as-chip as-near" data-a="' + near + '">Open ' + esc(labelOf(near)) + '</button>' : '') +
      ' <button type="button" class="as-chip as-to-list">Show the list</button>', true);
    var tl = S.ov.querySelector('.as-to-list'); if (tl) tl.onclick = function () { S.pickStep(); };
    var nb = S.ov.querySelector('.as-near');
    if (nb) nb.onclick = function () { var b = S.band; close(); openAction(near, {}, b); };
  }
  /** One question at a time, at most two rounds; then the form. */
  function clarify() {
    var res = S.res;
    if (res.action === 'suggestGig') return suggestGigOffer();
    if (res.action === 'flyerWording' && res.fields.catchOptions && res.fields.catchOptions.length && !res.catchPicked) {
      return choose('Pick the flyer\u2019s catchphrase', res.fields.catchOptions.map(function (c) { return { label: c, value: c }; }).concat([{ label: 'None', value: '' }]), function (v) { res.catchPicked = true; res.fields['catch'] = v; clarify(); }, 'Tap one to put it on the flyer:');
    }
    var u = (res.unsure || []).shift();
    if (u && S.rounds < 2) {
      S.rounds++;
      return choose(u.question, u.options, function (v) { PARSE().setPath(res.fields, u.key, v); clarify(); }, 'Your words could mean either. Tap the right one:');
    }
    finish();
  }
  /** One question with its answers as buttons. hint: one line on what to do ("Pick one to fill in:").
   *  ASSIST-TAP-FEEDBACK (Dec 26: "it didn't provide any kind of visual cue that it got it"): the tapped answer stays
   *  pressed with a "Filling in…" line, the others wait (disabled), and the next step comes a beat later, faded in. */
  function choose(q, options, then, hint) {
    var box = S.ov.querySelector('.as-ask');
    box.innerHTML = '<div class="as-needs"><i aria-hidden="true">?</i>' + NAME + ' needs your answer</div><div class="as-q">' + esc(q) + '</div><div class="as-hint">' + esc(hint || 'Tap one:') + '</div><div class="as-opts" role="group" aria-label="' + esc(q) + '">' +
      options.map(function (o, i) { return '<button type="button" class="as-chip as-opt" data-i="' + i + '">' + esc(o.label) + '</button>'; }).join('') + '</div>';
    asking(true); showAsk(box);
    var s = S.seq;
    box.querySelectorAll('.as-opt').forEach(function (b) {
      b.onclick = function () {
        if (!alive(s) || b.disabled) return;
        box.querySelectorAll('.as-opt').forEach(function (x) { x.disabled = true; });
        b.classList.add('as-picked'); b.setAttribute('aria-pressed', 'true');
        var w = doc.createElement('div'); w.className = 'as-working'; w.setAttribute('role', 'status');
        w.innerHTML = '<span class="as-spin" aria-hidden="true"></span>' + (options[+b.getAttribute('data-i')].value === '' ? 'One moment\u2026' : 'Filling in\u2026');
        box.appendChild(w);
        setTimeout(function () { if (!alive(s)) return; box.hidden = true; asking(false); then(options[+b.getAttribute('data-i')].value); }, 260);
      };
    });
    var first = box.querySelector('.as-opt'); if (first) try { first.focus({ preventScroll: true }); } catch (e) {}
  }
  function suggestGigOffer() {
    var f = S.res.fields;
    say(esc('Only the bandleader (owner or admin) can book gigs. Suggest it to the band instead?') + ' <button type="button" class="as-chip as-suggest-gig">Suggest it to the band</button>', true);
    S.ov.querySelector('.as-suggest-gig').onclick = function () { var b = S.band; close(); openAction('suggestGig', { text: gigIdea(f) }, b); };
  }
  function finish() {
    var res = S.res, b = S.band, note = S.note;
    if (res.action === 'question') {
      if (!S.from && talkOn() && S.talkAsk(S.raw)) return;
      var a = answer(Object.assign({ kind: res.fields.kind, date: res.fields.date }, data()));
      say(esc(a.text) + (a.open ? ' <button type="button" class="as-chip as-open">Show me</button>' : ''), true);
      var ob = S.ov.querySelector('.as-open');
      if (ob) ob.onclick = function () { close(); show(a.open); };
      return;
    }
    if (S.from && !S.from.chooser && !Object.keys(res.fields || {}).length && !Object.keys(res.local || {}).length) {
      say('I couldn\u2019t find anything for this form in that. Try saying it another way.'); return;   // the words stay here
    }
    var sf = res.fields || {};   // from New setlist, just a name (and a gig) fills its two boxes; a described set is the draft
    if (res.action === 'setlistFromDescription' && !(S.from && !sf.minutes && !sf.sets && !sf.opener && !sf.closer && (!sf.energy || sf.energy === 'mixed') && !(sf.include || []).length && !(sf.exclude || []).length)) return setlistPreview(res.fields);
    var other = S.from && !S.sameGig && FORMS().otherGig(res.action, res.fields);
    if (other) return choose('You said ' + other.said + ', but this is ' + other.open + '.', [{ label: 'Change this gig anyway', value: 'this' }, { label: 'Go back', value: '' }], function (v) { if (v) { S.sameGig = true; clarify(); } }, 'Nothing has changed yet. Which is it?');
    // ASSIST-P4: show what was understood before any form is filled.
    if (!S.confirmed && W.OOT_ASSIST_CONFIRM === true && S.red != null) return confirmCard();   // a build switch until chosen
    // Done reading: these words are used, so the draft goes.
    delete drafts[S.dk];
    var said = kept(res.action);
    if (S.from) {
      var from = S.from, raw = S.raw, S0again = S.again ? { dates: S.again.read.fields.dates || [], terms: S.read.fields.terms } : null;
      close();
      if (note) toast(note, 'info');
      FORMS().land(from, res.action, res.fields, { local: res.local || {}, raw: raw, band: b, said: said, again: S0again });
      return;
    }
    var more = { local: res.local || {}, raw: S.raw, said: said };
    // ASSIST-TAP-FEEDBACK (Dec 26): the form opens in the same moment the Assistant closes (no blank or frozen gap
    // between them), and its fill says it was the Assistant's (js/oot-assist.js: "The Assistant filled in …").
    var O = A(); if (O && O.fromAssistant) O.fromAssistant(said);
    close();
    if (note) toast(note, 'info');
    openAction(res.action, res.fields, b, more);
  }
  /**
   * RIFFLEY-LISTEN: the words stay with the form they filled, on this phone, until it's sent. "Add more" brings them back
   * to add to. The form closed without being sent (its ×): they wait on Riffley's page, as unsent words always have.
   */
  function kept(action) {
    var b = S.band, words = S.raw, own = S.own || !SCHEMA().sendable(action), read = S.read, keys = [S.again ? S.again.home : S.dk, draftKey(b, { action: action })];
    var said = {
      home: keys[0],   // the page the words were first said on: Add more, then closing the form, brings them back there
      words: words, own: own, read: read,
      can: function () { return bandId() === b && !!FORMS() && !!FORMS().find(action); },
      more: function () {
        var at = said.can() && FORMS().find(action), d = drafts[keys[1]]; if (!at) return;
        at.anchor = at.host;
        open({ action: action, from: at, text: d && d.text.indexOf(words) === 0 ? d.text : words, again: said });
      },
      gone: function (closed) {
        if (closed) {
          var k = keys[0], x = drafts[keys[1]], t = words;
          if (x && k !== keys[1] && x.text.indexOf(words) === 0) { t = x.text; delete drafts[keys[1]]; }   // more was said, not used yet
          if (!drafts[k] || !drafts[k].text) { drafts[k] = { text: t, chip: k === b + '|' ? '' : action, own: own }; if (!own && t === words) used[k] = t; else delete used[k]; }
        } else keys.forEach(function (x) { delete used[x]; if (drafts[x] && drafts[x].text.indexOf(words) === 0) delete drafts[x]; });
      }
    };
    return said;
  }
  /** ASSIST-P4 "Here's what I understood": the form and every value it would get, in plain words. A wrong form or a
   *  wrong value is seen here, before anything is filled; nothing is saved until the form's own button, as before. */
  function confirmCard() {
    var own = !!(S.from && !S.from.chooser);   // the form is already open under this page
    var res = S.res, P = PARSE(), d = P.describe(res.action, own ? FORMS().given(res.action, res.fields, S.raw) : res.fields, { today: today() });
    var box = S.ov.querySelector('.as-ask');
    asking(false);
    var title = own ? S.from.name : S.from ? formName(res.action) : d.title, L = res.local || {};
    // A phone number or email was read here and never sent: shown with the rest of what the form gets.
    [['ph', 'Phone '], ['phone', 'Phone '], ['em', 'Email ']].forEach(function (k) { var v = str(L[k[0]]); if (v) d.items.push({ keys: [k[0]], text: k[1] + (k[0] !== 'em' && FORMS() ? FORMS()._.phoneText(v) : v) }); });
    box.innerHTML = '<div class="as-confirm"><div class="as-q">' + (S.again ? 'Here\u2019s what I\u2019ll add or change' : 'Here\u2019s what I understood') + '</div>' +
      '<div class="as-card-title">' + esc(title) + '</div>' +
      (d.items.length ? '<ul class="as-card-items">' + d.items.map(function (x) { return '<li>' + esc(x.text) + '</li>'; }).join('') + '</ul>'
        : '<div class="as-note">Nothing to fill in from your words; the form opens empty.</div>') +
      '<div class="as-hint">Check it, then tap ' + (own ? 'Fill in the form' : 'Open the form') + '. You can change anything there.</div>' +
      '<div class="as-opts"><button type="button" class="onb-primary as-open-form">' + (own ? 'Fill in the form' : 'Open the form') + '</button>' +
      '<button type="button" class="as-chip as-notquite">' + (own ? 'Not quite: change the words' : 'Not quite: change type') + '</button></div></div>';
    showAsk(box);
    // One main button at a time: the card's "Open the form" stands in for "Fill the form" until the words change.
    var foot = S.ov.querySelector('.as-foot'), back = function () { foot.style.display = ''; };
    foot.style.display = 'none';
    var ta = S.ov.querySelector('.as-text'), had = ta.value.trim();
    ta.addEventListener('input', function once() { if (ta.value.trim() === had) return; ta.removeEventListener('input', once); box.hidden = true; back(); var sh = box.closest('.oot-action-sheet'); if (sh) sh.style.removeProperty('padding-bottom'); });
    var s0 = S.seq;
    box.querySelector('.as-open-form').onclick = function () {
      var bt = this;
      if (!alive(s0) || bt.disabled) return;
      // ASSIST-TAP-FEEDBACK: the tap shows at once ("Opening the form…"), then the form takes over a beat later.
      bt.disabled = true; bt.setAttribute('aria-busy', 'true'); bt.innerHTML = '<span class="as-spin" aria-hidden="true"></span>' + (own ? 'Filling in' : 'Opening') + ' the form\u2026';
      var nq = box.querySelector('.as-notquite'); if (nq) nq.disabled = true;
      setTimeout(function () { if (!alive(s0)) return; S.confirmed = true; finish(); }, 180);
    };
    box.querySelector('.as-notquite').onclick = function () {
      if (!alive(s0)) return;
      if (own) { box.hidden = true; back(); var sh = box.closest('.oot-action-sheet'); if (sh) { sh.style.removeProperty('padding-bottom'); sh.scrollTo({ top: 0 }); } ta.focus({ preventScroll: true }); return; }
      var opts = P.likely(S.red, S.ctx, S.ai, res.action, S.allowed).map(function (a) { return { label: labelOf(a), value: a }; });
      choose('Which form is it?', opts.concat([{ label: 'None of these', value: '' }]), function (v) {
        if (!v) { back(); S.keepWords = SCHEMA().sendable(S.chip); if (!S.keepWords) S.own = true; S.chip = ''; S.sayStep(false); cannot(S.raw, '', ''); return; }   // none of them: no form is chosen any more
        // PRIVATE-WORDS: the form picked here is the form now: words changed after this are that form's (for Personal or a
        // blackout they aren't sent), and the button and the draft name it.
        if (S.chip && !SCHEMA().sendable(S.chip)) S.own = true;
        S.chip = v; drafts[S.dk] = { text: ta.value, chip: v, own: S.own }; S.sayStep(false);
        // The rules read the words again for the form picked (no second AI request). ASSIST-VENUE-MISSED (Dec 26): the
        // AI's answer goes with them, so a gig's venue, times and pay it read carry over to a Gig offer (PARSE.combine).
        var r = P.combine(S.red, Object.assign({}, S.ctx, { action: v }), S.ai);
        r.action = v; SCHEMA().forRole(v, r.fields || {}, S.role); r.fields = cased(r.fields); S.res = r; S.read = JSON.parse(JSON.stringify({ fields: r.fields, local: r.local || {}, unsure: r.unsure || [] })); S.rounds = 0; clarify();
      }, 'Pick one to fill in:');
    };
    try { box.querySelector('.as-open-form').focus({ preventScroll: true }); } catch (e) {}
  }
  function data() {
    var R = W.OOT_REHEARSAL, st = null; try { st = call('_ootRehStore'); } catch (e) {}
    var voters = []; try { voters = call('_ootRehVoterIds') || []; } catch (e) {}
    return { today: today(), events: g('events') || [], details: g('gigDetails') || {}, proposals: st && st.list ? st.list() : [], members: g('members') || [], me: g('ME'),
      owed: function (p) { try { return R.owedIds(p, voters); } catch (e) { return []; } }, sets: g('sets') || [] };
  }
  function goPlace(w) { show(w); }   // find() has a show() of its own
  function show(where) {
    var w = str(where);
    var evOf = function (id) { return (g('events') || []).filter(function (e) { return String(e.id) === id; })[0]; };
    if (w === 'pay') { call('_gotoTab', 'pay'); return; }
    var TAB = { mates: 'band', songs: 'songs', chat: 'chat', calendar: 'cal' }[w];
    if (TAB) { call('_gotoTab', TAB); return; }
    if (w === 'bands') { call('_ootOpenBandChooser'); return; }
    if (w === 'proposals') { call('_gotoTab', 'cal'); setTimeout(function () { call('_ootOpenProposals'); }, 200); return; }
    if (w.indexOf('rehearsal:') === 0) { var re = evOf(w.slice(10)); if (re) call('_r382OpenRehearsalDetails', re); return; }
    if (w.indexOf('calendar:') === 0) {
      var p = w.slice(9).split('-'), sel = w.slice(9);
      W.CY = +p[0]; W.CM = +p[1] - 1; W._calendarSkipTopResetOnce = true;
      call('_gotoTab', 'cal'); call('rCal');
      setTimeout(function () {
        if (g('_ootCalView') === 'agenda') { W._ootCalSelDate = sel; call('_ootRenderAgenda', { toSelected: true }); return; }
        W._drawerDay = null; call('oDy', +p[2]);
      }, 120);
      return;
    }
    if (w.indexOf('gig:') === 0) { var ev = (g('events') || []).filter(function (e) { return String(e.id) === w.slice(4); })[0]; if (ev) call('_r366OpenGigReadOnly', ev); return; }
    if (w.indexOf('setlist:') === 0) { call('_gotoTab', 'sets'); setTimeout(function () { call('opSL', isNaN(+w.slice(8)) ? w.slice(8) : +w.slice(8)); }, 200); }
  }

  // ── Setlist from a description: OUR pick, a draft only ──
  function setlistPreview(c) {
    if (W.OOT_SETLIST_PERMS && W.OOT_SETLIST_PERMS.blocked && W.OOT_SETLIST_PERMS.blocked()) { say('Only owners and admins make setlists in this band.'); return; }
    var lib = (g('library') || []).filter(function (s) { return s && !s.archived; });
    if (!lib.length) { say('Your band has no songs yet. Add songs first, then I can build a setlist from them.'); return; }
    var r = buildSetlist(lib, c);
    if (!r.songs.length) { say('None of your songs fit that. ' + r.notes.join(' ')); return; }
    var nf = S.from && doc.getElementById('r636-setlist-name'), gf = S.from && doc.getElementById('r636-setlist-gig');   // what the form already says
    var gig = !c.gigDate && gf && gf.value ? (g('events') || []).filter(function (e) { return e && String(e.id) === gf.value; })[0] : c.gigDate ? (g('events') || []).filter(function (e) { return e && e.type === 'gig' && e.date === c.gigDate && !e.canceled; })[0] : null;
    var det = gig ? ((g('gigDetails') || {})[String(gig.id)] || {}) : {};
    var name = c.name || (nf && nf.value.trim()) || (gig ? (det.venue || gig.title || 'Gig') + ' \u00B7 ' + day(gig.date) : 'From ' + NAME + ' \u00B7 ' + day(today()));
    say(esc('Draft: \u201C' + name + '\u201D, ' + r.songs.length + ' songs, ' + clock(r.total) + (r.guessed ? ' (about)' : '') + '. I picked these from your songs; nothing is published.'), true);
    var box = S.ov.querySelector('.as-ask');
    box.innerHTML = '<ol class="as-preview">' + r.songs.map(function (s) { return '<li><span>' + esc(s.title) + (s.artist ? ' \u2014 ' + esc(s.artist) : '') + '</span><span>' + (secsOf(s) ? clock(secsOf(s)) : '\u2013') + '</span></li>'; }).join('') + '</ol>' +
      r.notes.map(function (n) { return '<div class="as-note">' + esc(n) + '</div>'; }).join('') +
      '<div class="ps-actions"><button type="button" class="onb-primary as-save-draft">Save as a draft setlist</button></div>';
    box.hidden = false;
    S.ov.querySelector('.as-foot').style.display = 'none';   // the draft's own Save takes over
    reveal(S.ov.querySelector('.as-msg'));
    var s0 = S.seq, b = S.band;
    box.querySelector('.as-save-draft').onclick = function () {
      if (!alive(s0)) return;
      var linked = gig && !(g('sets') || []).some(function (x) { return String(x.linkedGigId || '') === String(gig.id); }) ? String(gig.id) : '';
      var songs = [];
      r.songs.forEach(function (x, i) {
        if (r.sets > 1 && i > 0 && i % Math.ceil(r.songs.length / r.sets) === 0) songs.push({ id: 'div-' + Date.now().toString(36) + i, t: 'Set ' + (songs.filter(function (y) { return y.divider; }).length + 2), divider: true, d: '', k: '', n: '', libId: null });
        songs.push({ id: Date.now() + Math.random(), t: x.title, d: x.dur ? (typeof x.dur === 'number' ? clock(x.dur) : str(x.dur)) : '', k: x.key || '', n: '', libId: x.id });
      });
      var n = { id: Date.now(), name: name, gd: '', songs: songs, created: Date.now() };
      if (linked) n.linkedGigId = linked;
      if (S) delete drafts[S.dk];
      close();
      if (nf) call('closeR636SetlistCreateModal');
      Promise.resolve(call('saveSet', n)).then(function (ok) {
        if (ok === false) return;
        toast('Draft setlist saved. It isn\u2019t published: publish it from Setlists when it\u2019s ready.', 'success');
        call('_gotoTab', 'sets');
        setTimeout(function () { if (bandId() === b) call('opSL', n.id); }, 700);
      });
    };
  }

  /** A gig's (or an offer's) fields as the forms take them; and a change's. */
  function gigFields(f) {
      var P = PARSE(), gigTime = function (t) { return t ? P.timeLabel(t) : ''; };
      var p = { date: f.date, title: f.title, venue: f.venue, street: f.street, city: f.city, loadin: gigTime(f.loadin), sc: gigTime(f.sc), settime: gigTime(f.settime), booking: f.booking, terms: f.terms };
      var notes = [f.notes, f.endtime && f.settime ? 'Plays ' + P.timeLabel(f.settime) + '\u2013' + P.timeLabel(f.endtime) : ''].filter(Boolean).join('\n');
      if (notes) p.notes = notes;
      return p;
  }
  function changeFields(f) {
    var P = PARSE(), gigTime = function (t) { return t ? P.timeLabel(t) : ''; };
    return { date: f.gigDate, loadin: gigTime(f.loadin), settime: gigTime(f.settime), venue: f.venue, street: f.street, city: f.city, note: [f.note, f.sc ? 'Sound check ' + P.timeLabel(f.sc) : ''].filter(Boolean).join('. ') };
  }

  /** Every action lands on its own form (js/oot-assist.js does the filling and the role check). */
  function openAction(action, f, b, more) {
    if (b && bandId() !== b) return;   // never into another band's form
    var O = A();
    f = f || {};
    var gigP = function () { return gigFields(f); };
    switch (action) {
      case 'gig': return O.open('gig', gigP());
      case 'gigOffer': {
        // GIG-OFFER (request 426): the offer form (js/oot-gig-offer-ui.js), filled in; its Post to the band asks the band
        // In / Maybe / Out. Nothing is sent before that tap. (A build without it: a gig On hold, as before.)
        var p = gigP(); delete p.booking;
        if (O.get('gigOffer')) return O.open('gigOffer', p);
        p.booking = 'hold';
        return O.open('gig', p);
      }
      case 'payTerms': return O.open('payTerms', { date: f.gigDate, terms: f.terms || {} });
      case 'gigChange': return O.open('gigChange', changeFields(f));
      case 'rehearsal': return O.open('rehearsal', { title: f.title, location: f.location, notes: f.notes, dates: f.dates || [] });
      case 'suggestSong': return O.open('suggestSong', { title: f.title, artist: f.artist, note: f.note });
      case 'addSongs': return O.open('addSongs', { songs: f.songs || [] });
      case 'busy': return O.open('busy', { date: f.date, until: f.until, from: f.from, to: f.to, note: f.note });
      case 'announcement': return O.open('announcement', { text: f.text, until: f.until });
      case 'flyerWording': return O.open('flyer', { date: f.gigDate, 'catch': f['catch'], doors: f.doors, cover: f.cover, tickets: f.tickets });
      case 'paySplit': return O.open('paySplit', f);
      case 'reimbursement': return O.open('reimbursement', f);
      case 'suggestGig': return O.open('suggestGig', f);
      case 'setlistFromDescription': call('_gotoTab', 'sets'); return;
      case 'question': open({ action: 'question' }); return;
      default: if (FORMS()) FORMS().openNew(action, f, more);
    }
  }

  // ── The forms js/oot-assist.js doesn't register yet: pay split, pay me back, a musician's gig idea ──
  var fillers = {};   // the open Pay forms, filled
  function registerMore() {
    var O = A(); if (!O || O.get('paySplit')) return;
    var $ = function (sel, r) { return (r || doc).querySelector(sel); };
    var M = function () { return W.OOT_MONEY; };
    var cents = function (c) { c = Math.round(Number(c) || 0); return c ? (Math.floor(c / 100) + (c % 100 ? '.' + String(c % 100).padStart(2, '0') : '')) : ''; };
    O.register('paySplit', {
      label: 'Split gig pay', button: 'Add', sends: 'Logs the payout; each musician sees only their own pay.', roles: ['owner', 'admin'], deny: 'Only the bandleader (owner or admin) can split gig pay.',
      open: function (f) {
        call('_gotoTab', 'pay'); call('_ootPayOpenForm');
        fillers.paySplit(f);
      }
    });
    fillers.paySplit = function (f) {
        var sel = doc.getElementById('pgig');
        var fields = [];
        if (sel && f.gigDate) {
          var evs = (g('events') || []).filter(function (e) { return e && e.type === 'gig' && e.date === f.gigDate; });
          var opt = Array.prototype.filter.call(sel.options, function (o) { return evs.some(function (e) { return String(e.id) === o.value; }); })[0];
          if (opt) fields.push({ key: 'gig', value: opt.value, find: function () { return doc.getElementById('pgig'); }, set: function (v) { var s2 = doc.getElementById('pgig'); s2.value = v; call('_ootPayPickGig'); s2.dispatchEvent(new Event('change', { bubbles: true })); } });
        }
        if (sel && !fields.length && f.venue) {
          var want = String(f.venue).toLowerCase();
          var byName = Array.prototype.filter.call(sel.options, function (o) { return o.value && o.textContent.toLowerCase().indexOf(want) === 0 && !/\(pay logged\)/.test(o.textContent); })[0];
          if (byName) fields.push({ key: 'gig', value: byName.value, find: function () { return doc.getElementById('pgig'); }, set: function (v) { var s2 = doc.getElementById('pgig'); s2.value = v; call('_ootPayPickGig'); s2.dispatchEvent(new Event('change', { bubbles: true })); } });
        }
        if (f.venue && !fields.length) fields.push({ key: 'venue', value: f.venue, find: function () { return doc.getElementById('pv'); } });
        if (f.totalCents) fields.push({ key: 'gross', value: cents(f.totalCents), find: function () { return doc.getElementById('pg'); } });
        var exp = (f.expenses || []).reduce(function (a, e) { return a + (Number(e.cents) || 0); }, 0);
        if (exp) fields.push({ key: 'expenses', value: cents(exp), find: function () { return doc.getElementById('pe'); } });
        var pf = doc.getElementById('pf');
        return O.fill({ fields: fields, note: function () { return pf && pf.style.display !== 'none' ? pf : null; }, alive: function () { return !!pf && pf.isConnected && pf.style.display !== 'none' && !!pf.offsetParent; } });
    };
    O.register('reimbursement', {
      label: 'Pay me back', button: 'Send request', sends: 'Sends the request to the owners and admins to approve.', roles: ['owner', 'admin', 'member'], deny: 'Only band members can ask to be paid back.',
      open: function (f) {
        call('_gotoTab', 'pay');
        if (!W.OOT_PAY_UI || !W.OOT_PAY_UI.askSheet) return;
        W.OOT_PAY_UI.askSheet();
        fillers.reimbursement(f);
      }
    });
    fillers.reimbursement = function (f) {
        var ov = doc.getElementById('oot-pay-ask'); if (!ov) return;
        var inp = function (cls) { return function () { return ov.querySelector('.' + cls); }; };
        return O.fill({ fields: [{ key: 'label', value: f.label, find: inp('rq-label') }, { key: 'amount', value: cents(f.cents), find: inp('rq-amt') }, { key: 'date', value: f.date, find: inp('rq-date') }, { key: 'note', value: f.note, find: inp('rq-note') }],
          required: [{ key: 'label', find: inp('rq-label') }, { key: 'amount', find: inp('rq-amt') }],
          note: function () { var lab = ov.querySelector('.rq-label'); var l = lab && lab.closest('label'); return l ? { parent: l.parentNode, before: ov.querySelector('.onb-muted') || l } : null; },
          intro: function () { return ov.querySelector('.onb-muted'); },
          alive: function () { return ov.isConnected; } });
    };
    O.register('suggestGig', {
      label: 'Suggest a gig', button: 'Send', sends: 'Posts your gig idea in Band chat for everyone, so the bandleader can book it.', roles: ['owner', 'admin', 'member'], deny: 'Only band members can post in Band chat.',
      open: function (f) {
        call('_gotoTab', 'chat'); call('openThread', 'band');
        var text = f.text || gigIdea(f);
        O.fill({ fields: [{ key: 'text', value: text, find: function () { return doc.getElementById('cin'); } }],
          note: function () { var c = doc.getElementById('cin'); return c && c.parentNode ? { parent: c.parentNode.parentNode || c.parentNode, before: c.parentNode } : null; },
          alive: function () { var t = doc.getElementById('chat-thread-screen'); return !!t && t.style.display !== 'none'; } });
      }
    });
  }

  // ── RIFFLEY-EVERYWHERE: the one link to this page at the top of each form (js/oot-assist-forms.js) ──
  function decorate() { dropTalk(); if (FORMS()) FORMS().place(); }
  // Before the next paint, so the link is there with the form and never moves a button under a finger.
  var decoT = null, soon = W.requestAnimationFrame ? function (f) { W.requestAnimationFrame(f); } : function (f) { setTimeout(f, 16); };
  function watchForms() {
    new MutationObserver(function () { if (decoT) return; decoT = 1; soon(function () { decoT = null; decorate(); }); }).observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
  }

  function boot() {
    if (!on()) return;
    registerMore();
    watchForms();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else setTimeout(boot, 0);

  W.OOT_ASSIST_UI = {
    ICON: ICON,
    /** Home ⋮ shows "Ask Riffley" when this is true: the staging build, in a band. */
    offered: function () { return on() && inBand(); },
    open: open, close: close, openAction: openAction, decorate: decorate,
    /** RIFFLEY-EVERYWHERE: the form now on screen that this can fill: { host, before, action, … } or null. */
    formOffers: function () { return FORMS() ? FORMS().offer() : null; },
    band: band, bandId: bandId,
    _: { gigFields: gigFields, changeFields: changeFields, fillers: fillers, buildSetlist: buildSetlist },
    buildSetlist: buildSetlist, answer: answer,
    _talk: function () { return M ? { key: M.key, n: M.log.length } : null; },
    _drafts: function () { return JSON.parse(JSON.stringify(drafts)); }
  };
})(typeof window !== 'undefined' ? window : null);
