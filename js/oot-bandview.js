/**
 * "How your bandmates see you" (private bands). CHECKLIST BANDVIEW.
 *
 * A musician who sets a profile photo can't check Chat himself: his own messages don't carry his picture (as in most
 * messaging apps) and, early on, nobody else in the band has written yet. So after Save, Mates shows a small card
 * with his Mates row and a sample Chat message from him exactly as a bandmate's phone draws them, and the portrait
 * editor offers the same view any time ("See how bandmates see you").
 *
 * Nothing here draws its own copy of a card or a message: the Mates row comes from index.html's _ootMatesCardShell
 * (the function Mates itself uses) and the Chat row from _ootChatMsgAvatar / _ootChatSenderLabel / _ootChatBubbleCss
 * (the functions rChat uses), so the preview can't drift from what bandmates see.
 *
 * It also gives Chat's "Read by" list small faces (faceList), so a musician's photo shows wherever Chat lists people.
 * Browser global window.OOT_BANDVIEW; the pure helpers are also a CommonJS module for tests.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_BANDVIEW = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var SAMPLE = 'See you at rehearsal!';
  var pending = null;   // { bandId, assetId, scrolled } after Save, until Done (this session only)

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function initials(name) {
    var p = String(name || '').trim().split(/\s+/).filter(Boolean);
    return ((p[0] || '').charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : '')).toUpperCase() || '?';
  }
  /** A list of musicians as small faces with names: photo when there is one, initials otherwise. `srcOf(m)` gives the
   *  photo (the same one Mates and Chat show). Used by Chat's Read by list. */
  function faceList(list, srcOf) {
    style();
    return (list || []).map(function (m) {
      var src = srcOf ? srcOf(m) : '';
      var face = src ? '<img class="oot-bv-face" alt="" width="22" height="22" src="' + esc(src) + '">'
        : '<span class="oot-bv-face oot-bv-ini" aria-hidden="true" data-i="' + esc((g('_ootInitials') || initials)(m.name)) + '" style="background:' + esc(m.color || '#4a9eff') + '"></span>';   // initials drawn by CSS: the list reads as names
      return '<span class="oot-bv-chip">' + face + esc(m.name) + '</span>';
    }).join(', ');
  }

  var CSS = '' +
    '.oot-bv{border:1px solid rgba(245,197,24,.34);border-radius:14px;padding:12px;margin-bottom:10px;background:rgba(6,14,28,.6);color:#e8f0ff;}' +
    'body.light .oot-bv{background:#fff;border-color:#e6d192;color:#1a2a4a;}' +
    '.oot-bv-head{display:flex;align-items:center;gap:8px;}.oot-bv-head b{flex:1;font-size:15px;}' +
    '.oot-bv-sub{font-size:13px;margin-top:4px;opacity:.88;}' +
    '.oot-bv-label{font-size:12px;font-weight:700;margin:12px 0 6px;opacity:.85;}' +
    '.oot-bv .oot-bv-mc{margin-bottom:0 !important;border-radius:14px;}' +
    '.oot-bv .oot-bv-mc .bv-photo{cursor:default !important;}' +
    '.oot-bv-chat{border-radius:12px;padding:12px 10px;background:linear-gradient(180deg,#203b72 0%,#172b55 48%,#101f3f 100%);}' +
    'body.light .oot-bv-chat{background:linear-gradient(180deg,#f7f9ff 0%,#eef3ff 100%);border:1px solid #d8e0ee;}' +
    '.oot-bv-note{font-size:12.5px;margin-top:10px;opacity:.85;}' +
    '.oot-bv-actions{display:flex;gap:8px;margin-top:12px;}.oot-bv-actions button{margin:0 !important;flex:1;}' +
    '.oot-bv-chip{display:inline-flex;align-items:center;gap:6px;vertical-align:middle;margin:2px 0;}' +
    '.oot-bv-face{width:22px;height:22px;border-radius:50%;object-fit:cover;flex:0 0 auto;border:1px solid rgba(245,197,24,.3);}' +
    '.oot-bv-ini{display:inline-flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;color:#060e1c;}.oot-bv-ini::before{content:attr(data-i);}';
  function style() {
    if (typeof document === 'undefined' || document.getElementById('oot-bv-css')) return;
    var st = document.createElement('style'); st.id = 'oot-bv-css'; st.textContent = CSS; document.head.appendChild(st);
  }
  function g(name) { return typeof window !== 'undefined' ? window[name] : undefined; }
  /** Me, as the band's roster has me, and my place in it (the Mates card colour follows the place). */
  function meNow() {
    var shown = (g('_ootRosterShown') ? g('_ootRosterShown')() : []) || [];
    var uid = String(g('ME'));
    for (var i = 0; i < shown.length; i++) if (String(shown[i].id) === uid) return { m: shown[i], idx: i };
    return null;
  }
  function srcOf(m) { var f = g('_chatPortraitSrc'); return f ? f(m) : ''; }

  /** The preview's content: the real Mates row and a real Chat row for me. `kind` is 'card' (Mates, after Save) or
   *  'sheet' (from the portrait editor). */
  function build(kind) {
    style();
    var me = meNow(); if (!me) return null;
    var m = me.m, band = g('_ootBandName') ? g('_ootBandName')() : 'your band';
    var box = document.createElement('div');
    box.className = 'oot-bv'; box.id = kind === 'sheet' ? 'oot-bv-view' : 'oot-bv-card';
    box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'How your bandmates see you');
    var has = !!srcOf(m);
    box.innerHTML = '<div class="oot-bv-head"><b>How your bandmates see you</b>' + (kind === 'card' ? '<button type="button" class="oot-invite-dismiss oot-bv-done">Done</button>' : '') + '</div>' +
      '<div class="oot-bv-sub">This is how you look on their phones in ' + esc(band) + '.</div>' +
      '<div class="oot-bv-label">On Mates</div><div class="oot-bv-mates"></div>' +
      '<div class="oot-bv-label">In Chat, beside your messages</div><div class="oot-bv-chat"></div>' +
      '<div class="oot-bv-note">' + (has || !m.portraitAssetId ? '' : 'Loading your photo… ') +
        (!m.portraitAssetId && !has ? 'No profile photo yet: your initials show until you add one. ' : '') +
        'On your own phone, your messages don\'t show your photo, as in most messaging apps.</div>';
    // Mates: the same shell Mates draws, made a picture (no taps, not counted as a Mates card).
    var shell = g('_ootMatesCardShell')(m, me.idx);
    shell.card.className = 'oot-bv-mc'; shell.header.style.cursor = 'default';
    var ph = shell.header.querySelector('.band-member-photo-tap');
    if (ph) { ph.className = 'bv-photo'; ph.removeAttribute('title'); ph.setAttribute('tabindex', '-1'); ph.setAttribute('aria-hidden', 'true'); }
    shell.card.appendChild(shell.header);
    box.querySelector('.oot-bv-mates').appendChild(shell.card);
    // Chat: a band-chat message from me, drawn as a bandmate's phone draws it.
    var row = document.createElement('div');
    row.className = 'oot-bv-msg'; row.style.cssText = 'display:flex;align-items:flex-end;gap:6px;';
    var av = g('_ootChatMsgAvatar')(m);
    av.classList.remove('chat-pv-tap'); av.removeAttribute('role'); av.removeAttribute('tabindex'); av.removeAttribute('aria-label'); av.onclick = null; av.onkeydown = null;
    row.appendChild(av);
    var wrap = document.createElement('div');
    wrap.style.cssText = 'display:flex;flex-direction:column;max-width:72%;align-items:flex-start;';
    wrap.appendChild(g('_ootChatSenderLabel')(m));
    var bub = document.createElement('div');
    bub.style.cssText = g('_ootChatBubbleCss')(false) + 'cursor:default;';
    var txt = document.createElement('div');
    txt.style.cssText = 'font-size:14px;color:#fff;line-height:1.4;';
    txt.textContent = SAMPLE;
    bub.appendChild(txt); wrap.appendChild(bub); row.appendChild(wrap);
    box.querySelector('.oot-bv-chat').appendChild(row);
    if (kind === 'card') box.querySelector('.oot-bv-done').onclick = function () { pending = null; box.remove(); };
    // The photo may still be loading (just saved, or first open): draw again once it's there.
    if (m.portraitAssetId && !has) setTimeout(function () { refresh(box, kind, 0); }, 300);
    return box;
  }
  function refresh(box, kind, n) {
    if (!box.isConnected || n > 40) return;
    var me = meNow();
    if (!me || !srcOf(me.m)) { setTimeout(function () { refresh(box, kind, n + 1); }, 300); return; }
    var nb = build(kind); if (!nb) return;
    var acts = box.querySelector('.oot-bv-actions'); if (acts) nb.appendChild(acts);
    box.replaceWith(nb);
  }

  /** After Save of my own profile photo: Mates shows the card until Done. */
  function saved(bandId, assetId) {
    pending = { bandId: String(bandId), assetId: assetId || null, scrolled: false };
    try { if (document.getElementById('sc-band').classList.contains('on') && g('rBand')) g('rBand')(); } catch (e) {}
  }
  /** Called by Mates (rBand) after the cards are drawn: puts the card at the top while it's pending. */
  function mount(list, bandId) {
    if (!pending || !list) return null;
    if (pending.bandId !== String(bandId)) { pending = null; return null; }
    var card = build('card'); if (!card) return null;
    list.insertBefore(card, list.firstChild);
    if (!pending.scrolled) { pending.scrolled = true; try { card.scrollIntoView({ block: 'nearest' }); } catch (e) {} }
    return card;
  }
  /** From the portrait editor: the same view as a sheet. `onChange` reopens the editor. */
  function open(onChange) {
    var old = document.getElementById('oot-bv-sheet'); if (old) old.remove();
    var body = build('sheet'); if (!body) return;
    var ov = document.createElement('div'); ov.id = 'oot-bv-sheet'; ov.className = 'oot-sheet-ov';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'How your bandmates see you');
    var card = document.createElement('div'); card.className = 'onb-card oot-sheet-card';
    var closeBtn = g('_ootCloseBtn') ? g('_ootCloseBtn')('inv-close bv-close') : '<button type="button" class="inv-close bv-close" aria-label="Close">×</button>';
    card.innerHTML = '<div style="display:flex;align-items:center;gap:8px;"><div class="onb-brand" style="flex:1;margin:0">My profile photo</div>' + closeBtn + '</div>';
    card.appendChild(body);
    var acts = document.createElement('div'); acts.className = 'oot-bv-actions';
    acts.innerHTML = '<button type="button" class="onb-secondary bv-change">Change my profile photo</button><button type="button" class="onb-primary bv-done">Done</button>';
    body.appendChild(acts);
    ov.appendChild(card);
    var close = function () { ov.remove(); document.removeEventListener('keydown', onKey, true); };
    var onKey = function (e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    ov.onclick = function (e) {
      var t = e.target;
      if (t === ov || (t.closest && t.closest('.bv-close,.bv-done'))) close();
      else if (t.closest && t.closest('.bv-change')) { close(); if (onChange) onChange(); }
    };
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(ov);
    try { ov.querySelector('.bv-close').focus(); } catch (e) {}
  }
  function clear() { pending = null; }
  return { SAMPLE: SAMPLE, faceList: faceList, initials: initials, saved: saved, mount: mount, open: open, clear: clear, build: build, isPending: function () { return !!pending; } };
});
