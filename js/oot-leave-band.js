/**
 * OOT_LEAVE_BAND — LEAVE-BAND-SELF (Dec 21, beta plan T1): a musician leaves a band on their own, from
 * Home ⋮ → Privacy & data. The person who runs the band can't leave until they hand it to an admin (OWNER-HANDOVER).
 *
 * Leaving sets this account's membership and roster entry to 'removed' in one batch (OOT_BAND_ACCESS.leaveBand;
 * the rules allow only that change). Past messages, votes and setlists stay with the band, marked "(left the band)",
 * exactly as when a leader removes someone. Coming back needs a new invitation.
 *
 * Afterwards the app reloads without the band, so nothing of the band stays on screen or listening, and opens the
 * account's other band (or Create / Choose a band). "You left <band>" is shown once it is back.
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
      box.innerHTML = '<div class="ol-h">This band</div>' +
        '<div class="ol-row"><div class="ol-txt"><b>Leave ' + name + '</b>' +
        '<span>You run ' + name + '. To leave, first hand it to one of its admins; you stay in as an admin, then you can leave.</span></div>' +
        (ctx.handover ? '<button type="button" class="ol-btn ol-quiet ol-handover">Hand over</button>' : '') + '</div>';
      var hb = box.querySelector('.ol-handover'); if (hb) hb.onclick = function () { ctx.handover(); };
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
        'Your messages, votes and setlists stay with the band, marked \u201c(left the band)\u201d. Your account and other bands are not affected. To come back, you need a new invitation.',
      okLabel: 'Leave band', cancelLabel: 'Stay', destructive: true
    }).then(function (ok) {
      if (!ok) return false;
      return ctx.open(ctx.db, { bandId: ctx.bandId, uid: ctx.uid }).then(function (acc) { return acc.leaveBand(); }).then(function () {
        try { sessionStorage.setItem(NOTE_KEY, String(bn)); } catch (e) {}
        try { if (localStorage.getItem('oot_last_band') === ctx.bandId) localStorage.removeItem('oot_last_band'); } catch (e) {}
        var go = ctx.reload || function () {
          var u = new URL(root.location.href); u.searchParams.delete('band'); u.searchParams.delete('join');
          root.location.replace(u.toString());
        };
        go();
        return true;
      }, function (err) {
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
    if (bn && typeof toast === 'function') toast('You left ' + bn + '.', { tone: 'success', duration: 5000 });
    return bn;
  }

  root.OOT_LEAVE_BAND = { render: render, leave: leave, noteAfterReload: noteAfterReload, NOTE_KEY: NOTE_KEY };
})(typeof window !== 'undefined' ? window : this);
