/**
 * Profile photo prompt (private bands). CHECKLIST PROFILE-PHOTO.
 *
 * A musician in a band who has no profile photo of their own sees a small card at the top of Mates:
 * "Add a profile photo so the band knows it's you" with Add photo and Not now. Not now hides it for good for that
 * musician in that band (kept on this phone: the member doc only takes name, instrument, colour and photo). A
 * musician whose photo came over from the original app (theirs, or the stand-in linked to their account) never sees
 * it. The picture itself is the member's `portraitAssetId` (slot "portrait"); only the words say "profile photo".
 * Browser global window.OOT_PROFILE_PHOTO; also a CommonJS module for tests.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_PROFILE_PHOTO = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var PREFIX = 'oot_profile_photo_prompt:';
  function key(bandId, uid) { return PREFIX + String(bandId || '') + ':' + String(uid || ''); }
  function isDismissed(store, bandId, uid) {
    try { return !!(store && store.getItem(key(bandId, uid))); } catch (e) { return false; }
  }
  function dismiss(store, bandId, uid) {
    try { if (store) store.setItem(key(bandId, uid), String(Date.now())); } catch (e) {}
  }
  /** Whether to show the card: a signed-in musician (not a sample mate) with no photo, who hasn't said Not now. */
  function shouldPrompt(o) {
    o = o || {};
    var me = o.me;
    if (!o.bandMode || !o.bandId || !o.uid || !me || me.sample || me.status === 'removed') return false;
    if (me.portraitAssetId) return false;
    if ((o.linked || []).some(function (m) { return m && m.portraitAssetId; })) return false;   // from the original app
    // A band copied from the original app that still has musicians waiting to be linked: their old photo arrives
    // when the leader reruns the copy, and the copy never replaces a photo someone already set. Don't ask yet.
    if ((o.members || []).some(function (m) { return m && m.sample && m.r968Id != null && m.status !== 'removed'; })) return false;
    return !o.dismissed;
  }
  /** Puts the card at the top of `list` (Mates) when shouldPrompt says so. Returns the card or null. */
  function mount(list, o) {
    if (!list || typeof document === 'undefined') return null;
    var store = null; try { store = o.storage || window.localStorage; } catch (e) {}
    if (!shouldPrompt({ bandMode: o.bandMode, bandId: o.bandId, uid: o.uid, me: o.me, linked: o.linked, members: o.members, dismissed: isDismissed(store, o.bandId, o.uid) })) return null;
    var card = document.createElement('div');
    card.className = 'oot-first oot-pphoto-prompt'; card.id = 'oot-pphoto-prompt';
    card.setAttribute('role', 'region'); card.setAttribute('aria-label', 'Add a profile photo');
    card.innerHTML = '<b>Add a profile photo so the band knows it\'s you</b>' +
      '<div style="margin-top:4px">It shows next to your name on Mates and beside your messages in Chat. Pick one from your phone or take a new one.</div>' +
      '<div style="display:flex;gap:8px;align-items:center;margin-top:10px"><button type="button" class="onb-primary oot-pphoto-add" style="margin:0;flex:1">Add photo</button>' +
      '<button type="button" class="oot-invite-dismiss oot-pphoto-later">Not now</button></div>';
    card.querySelector('.oot-pphoto-add').onclick = function () { if (o.onAdd) o.onAdd(); };
    card.querySelector('.oot-pphoto-later').onclick = function () {
      dismiss(store, o.bandId, o.uid);
      card.remove();
      if (o.onLater) o.onLater();
    };
    list.insertBefore(card, list.firstChild);
    return card;
  }
  return { key: key, isDismissed: isDismissed, dismiss: dismiss, shouldPrompt: shouldPrompt, mount: mount };
});
