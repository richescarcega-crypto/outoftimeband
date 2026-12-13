/**
 * OOT_TOAST_TIME — how long a confirmation note (toast) stays up (TOAST-READ-TIME).
 *
 * Notes used to vanish after 2.5 s, before a musician could read "Blue Note logged. Tap it to mark people paid."
 * Every note now gets reading time from its length: 1.5 s plus 60 ms a character, at least 4 s and at most 8 s.
 * A caller's own duration is kept when it is longer; a shorter one is raised to the reading time, unless the caller
 * says { exact: true } (a deliberately brief "One moment…" note).
 * While a finger or pointer rests on the note it stays; when it lifts, the note gets HOLD_AFTER_MS more.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_TOAST_TIME = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var MIN_MS = 4000, MAX_MS = 8000, BASE_MS = 1500, PER_CHAR_MS = 60, HOLD_AFTER_MS = 1500;
  function readingMs(message) {
    var n = String(message == null ? '' : message).length;
    return Math.min(MAX_MS, Math.max(MIN_MS, BASE_MS + PER_CHAR_MS * n));
  }
  function ms(message, opts) {
    opts = opts || {};
    var asked = Number(opts.duration);
    var has = isFinite(asked) && asked > 0;
    if (has && opts.exact === true) return asked;
    var read = readingMs(message);
    return has ? Math.max(asked, read) : read;
  }
  return { ms: ms, readingMs: readingMs, MIN_MS: MIN_MS, MAX_MS: MAX_MS, BASE_MS: BASE_MS, PER_CHAR_MS: PER_CHAR_MS, HOLD_AFTER_MS: HOLD_AFTER_MS };
});
