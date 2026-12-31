/**
 * RIFFLEY-LISTEN (request 561, Dec 31, the bandleader: "it stops recording when I pause … it needs to allow the user to
 * speak naturally, with pauses"): one listening, from the tap that starts it to the person's own Done.
 *
 *   var L = OOT_LISTEN.create({ SR, lang, touch, onText(text), onState(state, why) });
 *   L.start()        L.finish(then)  Done: the last words are waited for        L.halt(why)  stop now, keep the words
 *   L.drop()         the page is going: the mic off, nothing more is said        L.on()       starting, listening or finishing
 *
 * The browser's speech service ends by itself after a pause (on Android whatever `continuous` says). While the person hasn't
 * said Done, the next session starts quietly and the pieces are joined. onText gives everything heard since start(), so
 * a word is never added twice by a repeated event. onState: 'starting' (the phone may be asking to allow the mic),
 * 'listening', 'quiet' (nothing for a few seconds, still on), 'finishing', then 'off' with why:
 *   done     the person's own tap
 *   quiet    nothing heard for a minute         away     the page was hidden: another app, a call's screen, a locked phone
 *   lost     the service kept ending or wouldn't start again (a call or another app has the mic)
 *   offline  it needs signal    blocked  the mic isn't allowed    nomic  no mic to use    none  no speech here at all
 *   typed    they started typing
 * It never starts by itself: only start(), from a tap.
 */
(function (root) {
  'use strict';
  var QUIET = 60000, HINT = 8000, LAST = 1500, STUCK = 6000, TRIES = 4;

  function str(v) { return v == null ? '' : String(v); }
  function words(t) { return str(t).toLowerCase().replace(/['\u2019]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean); }
  function join(a, b) { a = str(a).trim(); b = str(b).trim(); return a && b ? a + ' ' + b : a || b; }
  /**
   * What one session heard. On a phone (touch) Android gives its partial results as finished ones, each repeating the
   * last with a word more ("I", "I can't", "I can't play"); joined as they stand, every word doubles. A result that
   * begins with the one before stands in for it; so does a reworded one, when the one before was marked as no more than a
   * guess (confidence 0).
   */
  function sessionText(results, touch) {
    var out = '', last = '', guess = false;
    for (var i = 0; i < results.length; i++) {
      var alt = results[i] && results[i][0], t = str(alt && alt.transcript).trim();
      if (!t) continue;
      var a = words(last), b = words(t), same = 0;
      while (same < a.length && same < b.length && a[same] === b[same]) same++;
      if (touch && a.length && (same === a.length || (guess && same >= Math.ceil(a.length * 0.6) && b.length >= a.length))) out = out.slice(0, out.length - last.length);
      out = join(out, t); last = t; guess = results[i].isFinal === true && alt.confidence === 0;
    }
    return out;
  }
  // What the service's own errors mean here. The rest ('no-speech', 'aborted') are only an ended session: it starts again.
  var FATAL = { 'not-allowed': 'blocked', 'service-not-allowed': 'blocked', 'audio-capture': 'nomic', network: 'offline', 'language-not-supported': 'none' };

  function create(o) {
    var set = o.setTimeout || function (f, ms) { return setTimeout(f, ms); }, clear = o.clearTimeout || function (t) { clearTimeout(t); };
    var now = o.now || Date.now, doc = o.doc || null;
    var rec = null, want = false, state = 'off', kept = '', piece = '', began = 0, ever = false, fails = 0, fatal = '', cut = false, then = null, told = '';
    var tQuiet = null, tHint = null, tNext = null, tLast = null, tStuck = null;

    function to(s, why) { if (s === state && s !== 'off') return; state = s; if (o.onState) o.onState(s, why || ''); }
    function text() { return join(kept, piece); }
    function tell() { var t = text(); if (t === told) return; told = t; if (o.onText) o.onText(t); }
    function still() {   // words were just heard, or listening just began: the quiet is counted from here
      clear(tQuiet); clear(tHint);
      tQuiet = set(function () { if (want) halt('quiet'); }, o.quiet || QUIET);
      tHint = set(function () { if (want && state === 'listening') to('quiet'); }, o.hint || HINT);
    }
    function calm() { clear(tQuiet); clear(tHint); clear(tNext); clear(tLast); clear(tStuck); }
    function off(why) {
      calm(); want = false; kept = text(); piece = ''; rec = null;
      if (doc) doc.removeEventListener('visibilitychange', hidden);
      var f = then; then = null;
      to('off', why); if (f) f();
    }
    function hidden() { if (doc.hidden) halt('away'); }
    function session() {
      var r; clear(tStuck); fatal = ''; cut = false; piece = ''; began = 0;
      var up = function () { if (began) return; began = now(); clear(tStuck); if (!ever) { ever = true; still(); } if (want && state === 'starting') to('listening'); };
      try {
        r = new o.SR(); r.lang = o.lang || 'en-US'; r.interimResults = true; r.continuous = true;
        r.onstart = function () { if (r === rec) up(); };
        r.onresult = function (e) {
          if (r !== rec) return;   // a session that's over: its words were already counted
          up();
          var t = sessionText(e.results, o.touch); if (t === piece) return;
          piece = t; fails = 0; if (want) { still(); to('listening'); } tell();
        };
        r.onerror = function (e) { if (r === rec) fatal = FATAL[e && e.error] || ''; cut = !!e && e.error === 'aborted'; };
        r.onend = function () { if (r === rec) ended(); };
        rec = r; r.start();
      } catch (e) { rec = null; retry(!ever && fails >= TRIES - 1 ? 'none' : ''); return; }
      // Only when it's starting again: the first time, the phone may be asking the person to allow the mic.
      if (ever) tStuck = set(function () { if (r === rec && !began) { try { r.abort(); } catch (e) {} rec = null; if (want) halt('lost'); } }, STUCK);
    }
    function ended() {
      var had = !!piece, quick = cut || !began || now() - began < 400;   // cut: something else took the mic
      kept = text(); piece = ''; rec = null; clear(tStuck);
      if (!want) { off('done'); return; }
      // Refused part way through isn't a refusal: some phones only start the mic from a tap.
      if (fatal) { off(fatal === 'blocked' && ever ? 'lost' : fatal); return; }
      if (had || !quick) { fails = 0; tNext = set(session, 60); return; }
      retry('');
    }
    function retry(why) {
      if (!want) return;
      if (++fails >= TRIES) { off(why || 'lost'); return; }
      tNext = set(session, 250 * Math.pow(2, fails - 1));
    }
    function start() {
      if (state !== 'off') return;
      if (!o.SR) { to('off', 'none'); return; }
      want = true; kept = piece = told = ''; ever = false; fails = 0; then = null;
      if (doc) doc.addEventListener('visibilitychange', hidden);
      to('starting'); session();
    }
    function finish(f) {
      if (state === 'off') { if (f) f(); return; }
      if (f) then = f;
      if (state === 'finishing') return;
      want = false; calm();
      if (!rec) { off('done'); return; }   // between two sessions: nothing more is coming
      to('finishing');
      tLast = set(function () { var r = rec; rec = null; try { r.abort(); } catch (e) {} off('done'); }, LAST);
      try { rec.stop(); } catch (e) { clear(tLast); off('done'); }
    }
    function halt(why) {
      if (state === 'off') return;
      var r = rec; rec = null; if (r) try { r.abort(); } catch (e) {}
      off(why);
    }
    function drop() { var r = rec; rec = null; want = false; then = null; calm(); state = 'off'; if (doc) doc.removeEventListener('visibilitychange', hidden); if (r) try { r.abort(); } catch (e) {} }
    return { start: start, finish: finish, halt: halt, drop: drop, on: function () { return state !== 'off'; }, state: function () { return state; } };
  }

  var api = { create: create, sessionText: sessionText, join: join };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  if (root) root.OOT_LISTEN = api;
})(typeof window !== 'undefined' ? window : null);
