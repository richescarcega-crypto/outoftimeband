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
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.OOT_TEXT_CASE = api;
    root._ootTitleCaseText = api.titleCase;
    root._ootSentenceCaseText = api.sentenceCase;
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
  return { titleCase: titleCase, sentenceCase: sentenceCase, SMALL: SMALL };
});
