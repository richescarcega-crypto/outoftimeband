/**
 * OOT_DRAFTS — unfinished chat messages, one per signed-in account, band and conversation.
 *
 * Kept on this phone only (localStorage), never in the database. Keys carry the account's
 * uid, so another account on the same phone never sees them, and signing out removes that
 * account's drafts. A composer is "bound" to the conversation it was opened for; sending
 * checks the binding against the band and conversation on screen (destination check).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_DRAFTS = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var PREFIX = 'oot-draft:v1:';
  var MAX_CHARS = 20000;

  function enc(v) { return encodeURIComponent(String(v == null ? '' : v)); }
  /** Conversation key: 'band' or 'dm:<memberId>'. */
  function thread(to) { return (to == null || String(to) === 'band') ? 'band' : 'dm:' + String(to); }
  function key(uid, bandId, to) {
    if (!uid || !bandId) return '';
    return PREFIX + enc(uid) + ':' + enc(bandId) + ':' + enc(thread(to));
  }
  function safe(storage, fn, fallback) { try { return fn(); } catch (e) { return fallback; } }

  function save(storage, uid, bandId, to, text) {
    var k = key(uid, bandId, to); if (!k || !storage) return false;
    text = String(text == null ? '' : text).slice(0, MAX_CHARS);
    return safe(storage, function () {
      if (text.trim()) storage.setItem(k, JSON.stringify({ text: text, at: Date.now() }));
      else storage.removeItem(k);
      return true;
    }, false);
  }
  function load(storage, uid, bandId, to) {
    var k = key(uid, bandId, to); if (!k || !storage) return '';
    return safe(storage, function () { var v = storage.getItem(k); return v ? String(JSON.parse(v).text || '') : ''; }, '');
  }
  function clear(storage, uid, bandId, to) { return save(storage, uid, bandId, to, ''); }
  function keysWhere(storage, test) {
    return safe(storage, function () {
      var out = [];
      for (var i = 0; i < storage.length; i++) { var k = storage.key(i); if (k && k.indexOf(PREFIX) === 0 && test(k)) out.push(k); }
      return out;
    }, []);
  }
  /** How many unfinished messages this account has on this device, in all its bands. */
  function count(storage, uid) {
    var p = PREFIX + enc(uid) + ':';
    return uid ? keysWhere(storage, function (k) { return k.indexOf(p) === 0; }).length : 0;
  }
  /** Sign-out: remove every draft of this account on this phone. */
  function clearAccount(storage, uid) {
    var p = PREFIX + enc(uid) + ':';
    var ks = keysWhere(storage, function (k) { return k.indexOf(p) === 0; });
    ks.forEach(function (k) { safe(storage, function () { storage.removeItem(k); }); });
    return ks.length;
  }
  /** Lost access: remove this account's drafts for bands it is no longer in. */
  function keepOnlyBands(storage, uid, bandIds) {
    var p = PREFIX + enc(uid) + ':';
    var keep = {}; (bandIds || []).forEach(function (b) { keep[enc(b)] = true; });
    var ks = keysWhere(storage, function (k) { if (k.indexOf(p) !== 0) return false; var band = k.slice(p.length).split(':')[0]; return !keep[band]; });
    ks.forEach(function (k) { safe(storage, function () { storage.removeItem(k); }); });
    return ks.length;
  }
  /** Destination check: may something prepared for `bound` be sent while `current` is on screen? */
  function sameDestination(bound, current) {
    return !!bound && !!current && String(bound.bandId) === String(current.bandId) && thread(bound.to) === thread(current.to);
  }
  return { PREFIX: PREFIX, thread: thread, key: key, save: save, load: load, clear: clear, count: count, clearAccount: clearAccount, keepOnlyBands: keepOnlyBands, sameDestination: sameDestination };
});
