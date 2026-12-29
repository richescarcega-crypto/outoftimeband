/**
 * OOT_LEAVE_BAND — LEAVE-BAND-SELF (Dec 21, beta plan T1): a musician leaves a band on their own, from
 * Home ⋮ → Privacy & data. The person who runs the band can't leave until they hand it to an admin (OWNER-HANDOVER).
 *
 * Leaving sets this account's membership and roster entry to 'removed' in one batch (OOT_BAND_ACCESS.leaveBand;
 * the rules allow only that change). Past messages and setlists stay with the band, marked "(left the band)",
 * exactly as when a leader removes someone. Coming back needs a new invitation.
 *
 * Afterwards the app reloads without the band, so nothing of the band stays on screen or listening, and opens the
 * account's other band (or Create / Choose a band). "You left <band>" is shown once it is back.
 *
 * BAND-CLOSE (Dec 24): the person who runs the band has two ways out, side by side: hand it to a bandmate
 * (OWNER-HANDOVER), or delete the band for everyone (closeSheet: they type the band's name to confirm). Deleting
 * takes every member out at once (OOT_BAND_ACCESS closeBand); nobody can open or join it again, and its records are
 * purged within 30 days (workspace-proof/migration/purge-closed.mjs, run by Rich). Bandmates' phones say so.
 */
(function (root) {
  'use strict';
  var NOTE_KEY = 'oot-left-band';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  /**
   * The "This band" part of Privacy & data. ctx: { bandId, bandName, isOwner, uid, db, confirm, toast, open }.
   * open(db, {bandId, uid}) resolves a band session with leaveBand().
   */
  function render(host, ctx) {
    if (!host || !ctx || !ctx.bandId) return null;
    var box = document.createElement('div');
    box.className = 'oot-leave';
    var name = esc(ctx.bandName || 'this band');
    if (ctx.isOwner) {
      box.classList.add('ol-owner');
      box.innerHTML = '<div class="ol-h">This band</div>' +
        '<div class="ol-note">You run ' + name + ', so you can\u2019t just leave it. Hand it to a bandmate, or delete the band.</div>' +
        '<div class="ol-row"><div class="ol-txt"><b>Hand over ' + name + '</b>' +
        '<span>A bandmate runs it from now on. You stay in as an admin, then you can leave.</span></div>' +
        (ctx.handover ? '<button type="button" class="ol-btn ol-quiet ol-handover">Hand over</button>' : '') + '</div>' +
        (ctx.serverTime ? '<div class="ol-row"><div class="ol-txt"><b>Delete ' + name + '</b>' +
        '<span>For everyone: its gigs, songs, setlists, chat and pay are gone from every phone. This can\u2019t be undone.</span></div>' +
        '<button type="button" class="ol-btn ol-close-band">Delete band</button></div>' : '');
      var hb = box.querySelector('.ol-handover'); if (hb) hb.onclick = function () { ctx.handover(); };
      var cb = box.querySelector('.ol-close-band'); if (cb) cb.onclick = function () {
        closeSheet(ctx).then(function (done) { if (done) afterClose(ctx); });
      };
    } else {
      box.innerHTML = '<div class="ol-h">This band</div>' +
        '<div class="ol-row"><div class="ol-txt"><b>Leave ' + name + '</b>' +
        '<span>You stop seeing its gigs, songs and chat on every phone. What you added stays with the band. A bandleader can invite you back.</span></div>' +
        '<button type="button" class="ol-btn">Leave band</button></div>';
      box.querySelector('.ol-btn').onclick = function () { leave(ctx); };
    }
    host.appendChild(box);
    return box;
  }

  function leave(ctx) {
    var bn = ctx.bandName || 'this band';
    return ctx.confirm({
      title: 'Leave ' + bn + '?',
      message: 'You stop seeing ' + bn + '\u2019s gigs, songs, setlists and chat, and stop getting its alerts.\n' +
        'Your messages and setlists stay with the band, marked \u201c(left the band)\u201d. Your votes on rehearsal and gig dates no longer count. Your account and other bands are not affected. To come back, you need a new invitation.',
      okLabel: 'Leave band', cancelLabel: 'Stay', destructive: true
    }).then(function (ok) {
      if (!ok) return false;
      root.OOT_SELF_LEAVING = true;   // this phone's own leave: the membership watch doesn't reload first
      return ctx.open(ctx.db, { bandId: ctx.bandId, uid: ctx.uid }).then(function (acc) { return acc.leaveBand(); }).then(function () {
        try { sessionStorage.setItem(NOTE_KEY, String(bn)); } catch (e) {}
        try { if (localStorage.getItem('oot_last_band') === ctx.bandId) localStorage.removeItem('oot_last_band'); } catch (e) {}
        if (window._ootFastForget) window._ootFastForget();   // FAST-OPEN: nothing of that band kept on this phone
        var go = ctx.reload || function () {
          var u = new URL(root.location.href); u.searchParams.delete('band'); u.searchParams.delete('join');
          root.location.replace(u.toString());
        };
        go();
        return true;
      }, function (err) {
        root.OOT_SELF_LEAVING = false;
        var code = err && err.code;
        ctx.toast(code === 'owner-cannot-leave' ? 'You run ' + bn + ': hand it to an admin first (Mates \u22ee \u2192 Roles).'
          : 'You haven\u2019t left ' + bn + ' \u2014 ' + (code === 'unavailable' ? 'no connection. Try again when you\u2019re online.' : 'something went wrong. Try again.'),
          { tone: 'error', duration: 6000 });
        return false;
      });
    });
  }

  /** Once the app is back after leaving: "You left <band>". */
  function noteAfterReload(toast) {
    var bn = null;
    try { bn = sessionStorage.getItem(NOTE_KEY); sessionStorage.removeItem(NOTE_KEY); } catch (e) {}
    if (bn && bn.charAt(0) === '\u0001') { bn = bn.slice(1); if (typeof toast === 'function') toast('You deleted ' + bn + '. Your bandmates no longer see it.', { tone: 'success', duration: 6000 }); return bn; }
    if (bn && typeof toast === 'function') toast('You left ' + bn + '.', { tone: 'success', duration: 5000 });
    return bn;
  }

  /** Pure: does what was typed name the band? (case, extra spaces and curly quotes don't matter) */
  function namesBand(typed, bandName) {
    var n = function (x) { return String(x == null ? '' : x).replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/\s+/g, ' ').trim().toLowerCase(); };
    return !!n(bandName) && n(typed) === n(bandName);
  }

  /**
   * BAND-CLOSE: "Delete <band>?" as a sheet: what goes, for whom, and the band's name typed to confirm.
   * ctx: { bandId, bandName, uid, db, open, serverTime(), toast, closeBtn(cls), btn(kind, label, cls) }.
   * Resolves true once the band is deleted (the caller decides what happens next), false if they keep it.
   */
  function closeSheet(ctx) {
    var bn = ctx.bandName || 'this band';
    return new Promise(function (resolve) {
      var ov = document.getElementById('oot-close-band');
      if (!ov) { ov = document.createElement('div'); ov.id = 'oot-close-band'; document.body.appendChild(ov); }
      ov.className = 'oot-sheet-ov';
      var x = ctx.closeBtn ? ctx.closeBtn('inv-close cb-close') : '<button type="button" class="oot-x oot-close inv-close cb-close" aria-label="Close">\u00d7</button>';
      var btn = ctx.btn || function (k, l, c) { return '<button type="button" class="oot-btn-' + k + ' ' + c + '">' + l + '</button>'; };
      ov.innerHTML = '<div class="onb-card oot-sheet-card"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">Delete ' + esc(bn) + '?</div>' + x + '</div>' +
        '<div class="onb-muted" style="margin:4px 0 8px">Everyone in ' + esc(bn) + ' loses it at once: its gigs, rehearsals, songs, setlists, chat, photos and pay records. ' +
        'Bandmates keep their accounts and their other bands. Nobody can open or join it again, and its records are deleted within 30 days.</div>' +
        '<div class="onb-muted" style="margin:0 0 8px">To hand it on instead, close this and tap Hand over.</div>' +
        '<label class="onb-label">Type the band\u2019s name to confirm<input class="onb-input cb-name" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" placeholder="' + esc(bn) + '"></label>' +
        '<div class="onb-error cb-err" style="display:none"></div>' +
        btn('danger', 'Delete ' + esc(bn) + ' for everyone', 'cb-go') +
        btn('secondary', 'Keep the band', 'cb-keep', ' style="width:100%;margin-top:8px"') + '</div>';
      ov.style.display = 'flex';
      var settled = false;
      var close = function (v) { if (settled) return; settled = true; ov.remove(); resolve(v); };
      ov.querySelector('.cb-close').onclick = function () { close(false); };
      ov.querySelector('.cb-keep').onclick = function () { close(false); };
      ov.onclick = function (e) { if (e.target === ov) close(false); };
      var input = ov.querySelector('.cb-name'), go = ov.querySelector('.cb-go'), errBox = ov.querySelector('.cb-err');
      var fail = function (t) { errBox.textContent = t; errBox.style.display = t ? 'block' : 'none'; };
      var sync = function () { go.disabled = !namesBand(input.value, bn); };
      input.oninput = function () { fail(''); sync(); }; sync();
      go.onclick = function () {
        if (!namesBand(input.value, bn)) return fail('Type ' + bn + ' exactly to confirm.');
        go.disabled = true; fail('');
        root.OOT_SELF_LEAVING = true;
        ctx.open(ctx.db, { bandId: ctx.bandId, uid: ctx.uid }).then(function (acc) { return acc.closeBand(ctx.serverTime()); }).then(function () {
          close(true);
        }, function (err) {
          root.OOT_SELF_LEAVING = false;
          var code = err && err.code;
          go.disabled = false;
          fail(code === 'unavailable' ? 'No connection. ' + bn + ' isn\u2019t deleted \u2014 try again when you\u2019re online.'
            : code === 'not-owner' ? 'Only the person who runs ' + bn + ' can delete it.'
            : bn + ' isn\u2019t deleted \u2014 something went wrong. Try again.');
        });
      };
      try { input.focus(); } catch (e) {}
    });
  }

  /** After deleting the band that is open: the app starts again without it and says so. */
  function afterClose(ctx) {
    try { sessionStorage.setItem(NOTE_KEY, '\u0001' + String(ctx.bandName || 'the band')); } catch (e) {}
    try { if (localStorage.getItem('oot_last_band') === ctx.bandId) localStorage.removeItem('oot_last_band'); } catch (e) {}
    if (window._ootFastForget) window._ootFastForget();   // FAST-OPEN: nothing of that band kept on this phone
    var go = ctx.reload || function () {
      var u = new URL(root.location.href); u.searchParams.delete('band'); u.searchParams.delete('join');
      root.location.replace(u.toString());
    };
    go();
  }

  root.OOT_LEAVE_BAND = { render: render, leave: leave, noteAfterReload: noteAfterReload, closeSheet: closeSheet, namesBand: namesBand, NOTE_KEY: NOTE_KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.OOT_LEAVE_BAND;
})(typeof window !== 'undefined' ? window : this);
