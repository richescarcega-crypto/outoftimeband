/**
 * OOT_TEXT_CASE — capitals in song titles and artists (CAPS-APOS, moved out of index.html).
 *
 * Title case: the first letter of each word becomes a capital. A word starts at the beginning, after a space, a hyphen,
 * a slash or an opening bracket, or after an opening quote that starts a word ('Bout, "Heroes"). Never after an apostrophe
 * inside or at the end of a word: "Don't Stop Believin'" (it used to become "Don'T Stop Believin'"), "Sweet Child O' Mine".
 * Small words (a, an, the, and, of, on, in, to, 'n', …) inside a title keep what the musician typed: "Livin' on a Prayer",
 * "Rock 'n' Roll", "Walk Like an Egyptian". Capitals the musician typed are never lowered (AC/DC, ABBA, "Heroes").
 * Sentence case (notes, "why this song"): the first letter only.
 *
 * Voice dictation (Samsung, r750): a field must not be rewritten while it has focus, so the song editor and Suggest a
 * Song apply this when the field is left (or a moment after typing stops, if it no longer has focus).
 *
 * AUTO-CAPS (Dec 26, the bandleader dictating by voice: "they all went in as lowercase… it takes too much time to go
 * in and change all these fields"). The same rules, for every field:
 *   caseFor(kind, v)   'title' (names: venue, gig title, song, artist, person, city, street) → Title Case; 'sentence'
 *                      (notes, "what it was for", announcements) → the first letter only; anything else unchanged.
 *                      Never touched: emails, web addresses, and values that are only numbers, times or dates. A short
 *                      run of letters joined by / or & said in lower case ("ac/dc", "r&b") becomes capitals.
 *   kindOfKey(key)     the kind of an Assistant field by its key ('venue' → title, 'notes' → sentence)
 *   caseFields(obj)    every field of an Assistant answer, by key (nested lists and objects too), before it is shown
 *                      or put in a form
 *   In the app: every free-text field gets autocapitalize ("words" for names, "sentences" for the rest, "off" for
 *   emails, web addresses, handles, passwords and searches) when it's first focused, so the phone's keyboard and
 *   dictation capitalise as you go; and a name field left all in lower case is title-cased when you leave it (never
 *   while it has focus, never when you typed capitals yourself).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OOT_TEXT_CASE = api;
    root._ootTitleCaseText = api.titleCase;
    root._ootSentenceCaseText = api.sentenceCase;
    if (root.document) api.install(root.document);
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SMALL = { a: 1, an: 1, the: 1, and: 1, but: 1, or: 1, nor: 1, of: 1, on: 1, 'in': 1, at: 1, to: 1, by: 1, 'for': 1, as: 1, vs: 1, via: 1, n: 1 };
  /** "don't stop believin'" -> "Don't Stop Believin'"; "livin' on a prayer" -> "Livin' on a Prayer". */
  function titleCase(v) {
    var s = String(v == null ? '' : v);
    var out = s.replace(/(^|[\s\-\/(\[{])(["'“‘«]?)([a-z])/g, function (m, before, quote, letter, at) {
      var start = at + before.length + quote.length;
      var word = /^[A-Za-z'’]*/.exec(s.slice(start))[0].replace(/['’]+$/, '').toLowerCase();
      var first = !s.slice(0, at + before.length).trim();
      var last = !/[A-Za-z0-9]/.test(s.slice(start + word.length).replace(/^['’]+/, ''));
      if (!first && !last && SMALL[word] && /\s/.test(before)) return m;   // a small word inside a title: as typed
      return before + quote + letter.toUpperCase();
    });
    return lowerContractions(out);
  }
  // CAPS-PASTE (Dec 17): a capital after an apostrophe at a contraction's end (Don'T, I'M) is never wanted, so pasted
  // or carried-over text loses it too. Names (O'Brien) and titles typed all in capitals (DON'T STOP) stay as they are.
  var CONTRACTION = /([A-Za-z])(['’])(t|s|m|d|ll|re|ve)(?![A-Za-z0-9])/gi;
  function lowerContractions(s) {
    if (!/[a-z]/.test(s.replace(CONTRACTION, '$1$2'))) return s;
    return s.replace(CONTRACTION, function (m, a, q, end) { return a + q + end.toLowerCase(); });
  }
  function sentenceCase(v) {
    return String(v == null ? '' : v).replace(/^(\s*["'“‘]?)([a-z])/, function (m, p1, p2) { return p1 + p2.toUpperCase(); });
  }
  // ── AUTO-CAPS ──
  var LEAVE = /^\s*(?:\S+@\S+\.\S+|(?:https?:\/\/|www\.)\S*|[\d\s:.,\/$%+\-–()#apmAPM]*)\s*$/;
  function shortCaps(s) { return s.replace(/(^|[\s(])([a-z]{1,2}(?:[\/&][a-z]{1,2})+)(?=$|[\s),.!?])/g, function (m, b, w) { return b + w.toUpperCase(); }); }
  function caseFor(kind, v) {
    if (typeof v !== 'string' || !v || LEAVE.test(v)) return v;
    if (kind === 'title') {
      // A value holding an email or a web address: only its first letter, the rest as said.
      if (/\S+@\S+\.\S+|https?:\/\/|www\./i.test(v)) return /^(?:https?:|www\.)|^\S+@/i.test(v) ? v : sentenceCase(v);
      return titleCase(shortCaps(v));
    }
    if (kind === 'sentence') return /^(?:https?:|www\.)|^\S+@\S+\.\S+/i.test(v.trim()) ? v : sentenceCase(v);
    return v;
  }
  var TITLE_KEYS = { venue: 1, title: 1, artist: 1, name: 1, city: 1, street: 1, location: 1, opener: 1, closer: 1, include: 1, exclude: 1, who: 0 };
  var SENTENCE_KEYS = { notes: 1, note: 1, text: 1, label: 1, message: 1, 'catch': 1, catchOptions: 1, tickets: 1, cover: 1, doors: 1, why: 1, description: 1 };
  function kindOfKey(key) { return TITLE_KEYS[key] ? 'title' : SENTENCE_KEYS[key] ? 'sentence' : ''; }
  /** An Assistant answer's fields, cased by key; returns a new object (lists and nested objects too). */
  function caseFields(o, kind) {
    if (Array.isArray(o)) return o.map(function (x) { return caseFields(x, kind); });
    if (o && typeof o === 'object') { var r = {}; Object.keys(o).forEach(function (k) { r[k] = caseFields(o[k], kindOfKey(k) || (typeof o[k] === 'object' ? '' : kind)); }); return r; }
    return kind ? caseFor(kind, o) : o;
  }
  /** What a form field holds, from its own attributes and its label: 'title', 'sentence' or 'off'. */
  var OFF_RE = /\b(?:e-?mail|url|link|web ?site|https?|handle|venmo|zelle|cash ?app|paypal|user ?name|password|search|find|code|phone|tel)\b/i;
  var TITLE_RE = /\b(?:venue|title|name|artist|city|town|street|location)\b/i;
  function fieldKind(el) {
    if (!el || !el.tagName) return '';
    var tag = el.tagName.toLowerCase(), type = String(el.type || '').toLowerCase();
    if (tag !== 'textarea' && !(tag === 'input' && (type === 'text' || type === '' || type === 'search' || type === 'email' || type === 'url' || type === 'tel' || type === 'password'))) return '';
    if (/^(?:email|url|tel|password|search)$/.test(type)) return 'off';
    var lab = '';
    try { var l = el.labels && el.labels[0]; lab = l ? l.textContent : ''; } catch (e) {}
    var words = [el.id, el.name, el.className, el.getAttribute('placeholder'), el.getAttribute('aria-label'), lab].join(' ').replace(/[-_]/g, ' ');
    if (OFF_RE.test(words) || el.getAttribute('inputmode') === 'email' || el.getAttribute('inputmode') === 'url' || el.getAttribute('inputmode') === 'decimal' || el.getAttribute('inputmode') === 'numeric') return 'off';
    if (tag === 'input' && TITLE_RE.test(words) && !/\b(?:note|notes|why|message|description|about)\b/i.test(words)) return 'title';
    return 'sentence';
  }
  /** Leaving a name field all in lower case: title case (and tell the form, as typing would). */
  function onLeave(el) {
    if (fieldKind(el) !== 'title' || el.getAttribute('data-caps') === 'off' || /^(?:off|none)$/i.test(el.getAttribute('autocapitalize') || '')) return;
    var v = el.value;
    if (!v || v !== v.toLowerCase() || !/[a-z]/.test(v)) return;   // capitals typed on purpose stay
    var c = caseFor('title', v);
    if (c === v) return;
    el.value = c;
    try { el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
  }
  /** After the field is left: a moment later, so a tap on a suggestion under the field (which also leaves it) lands
   *  first; if the value changed meanwhile, or the field has focus again, nothing happens. */
  function leaveLater(el) {
    if (fieldKind(el) !== 'title') return;
    var v = el.value;
    setTimeout(function () { try { if (el.value === v && el.ownerDocument.activeElement !== el && el.isConnected !== false) onLeave(el); } catch (e) {} }, 300);
  }
  function install(doc) {
    if (!doc || doc._ootAutoCaps) return; doc._ootAutoCaps = true;
    doc.addEventListener('focusin', function (e) {
      var el = e.target, k = fieldKind(el);
      if (!k || el.hasAttribute('autocapitalize')) return;   // a field that already says (the app's own choice) is left alone
      el.setAttribute('autocapitalize', k === 'title' ? 'words' : k === 'sentence' ? 'sentences' : 'off');
    }, true);
    doc.addEventListener('blur', function (e) { try { leaveLater(e.target); } catch (x) {} }, true);
  }
  return { titleCase: titleCase, sentenceCase: sentenceCase, SMALL: SMALL, caseFor: caseFor, kindOfKey: kindOfKey, caseFields: caseFields, fieldKind: fieldKind, onLeave: onLeave, install: install };
});
