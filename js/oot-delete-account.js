/**
 * OOT_DELETE_ACCOUNT — ACCOUNT-DELETE (Dec 21, beta plan T1): a musician deletes their own account from
 * Home ⋮ → Privacy & data.
 *
 * Someone who runs a band can't delete their account until they hand it to one of its admins (OWNER-HANDOVER):
 * they are told which band and where the handover is (Mates ⋮ → Roles → Hand over the band).
 *
 * For everyone else, in this order:
 *   1. In each band: their own details are removed (OOT_BAND_ACCESS forgetMe: phone, email, address, birthday,
 *      payment handles, private song notes, photo, busy times, alert settings), then they leave the band
 *      (leaveBand). Messages, votes and setlists stay with the band, marked "(left the band)", as when leaving.
 *   2. Their Only-me calendar entries, their beta activity log and their account record (users/{uid}: the Terms
 *      agreement) are deleted; a beta answer becomes "out".
 *   3. The sign-in itself is deleted. Firebase asks for a recent sign-in; if it is too old the person is asked
 *      to sign in again and repeat (steps 1–2 are safe to repeat).
 */
(function (root) {
  'use strict';
  var NOTE_KEY = 'oot-account-deleted';

  function brand() { return (root.OOT_BRAND && root.OOT_BRAND.name) || 'the app'; }
  function err(code) { var e = new Error(code); e.code = code; return e; }

  /** ctx: { uid, db, auth, myBands(db, uid), open(db, {bandId, uid}), confirm, toast, reload? } */
  function render(host, ctx) {
    if (!host || !ctx || !ctx.uid) return null;
    var box = document.createElement('div');
    box.className = 'oot-leave oot-delacct';
    box.innerHTML = '<div class="ol-h">Your account</div>' +
      '<div class="ol-row"><div class="ol-txt"><b>Delete my account</b>' +
      '<span>Removes your phone, email, payment handles, private notes, photo and busy times from every band, takes you out of each band, then deletes your sign-in.</span></div>' +
      '<button type="button" class="ol-btn">Delete account</button></div>';
    box.querySelector('.ol-btn').onclick = function () { start(ctx); };
    host.appendChild(box);
    return box;
  }

  /** Bands this account started that are still running: they block deletion. */
  function ownedBands(bands) { return (bands || []).filter(function (b) { return b.role === 'owner'; }); }

  function start(ctx) {
    return ctx.myBands(ctx.db, ctx.uid).then(function (bands) {
      var owned = ownedBands(bands);
      if (owned.length) {
        var names = owned.map(function (b) { return b.name || 'your band'; }).join(', ');
        return ctx.confirm({
          title: 'You run ' + names,
          message: 'Before you delete your account, hand ' + (owned.length > 1 ? 'each band' : names) + ' to one of its admins: open the band, then Mates \u22ee \u2192 Roles \u2192 Hand over the band.\n' +
            'You stay in as an admin, and then you can delete your account.',
          okLabel: 'OK', cancelLabel: 'Close'
        }).then(function () { return false; });
      }
      var list = bands.length ? bands.map(function (b) { return b.name; }).join(', ') : '';
      return ctx.confirm({
        title: 'Delete your account?',
        message: (list ? 'You leave ' + list + '. ' : '') + 'Your phone, email, address, birthday, payment handles, private song notes, photo and busy times are removed. Your own calendar entries are deleted.\n' +
          'Messages, votes and setlists you added stay with the band, marked \u201c(left the band)\u201d.\n' +
          'This can\u2019t be undone. To use ' + brand() + ' again you\u2019d sign up again and need new invitations.',
        okLabel: 'Delete account', cancelLabel: 'Keep account', destructive: true
      }).then(function (ok) {
        if (!ok) return false;
        return run(ctx, bands).then(function () {
          try { sessionStorage.setItem(NOTE_KEY, '1'); } catch (e) {}
          try { localStorage.removeItem('oot_last_band'); } catch (e) {}
          var go = ctx.reload || function () {
            var u = new URL(root.location.href); u.searchParams.delete('band'); u.searchParams.delete('join');
            root.location.replace(u.toString());
          };
          go();
          return true;
        }, function (e) {
          var code = e && e.code;
          var msg = code === 'auth/requires-recent-login'
            ? 'For your safety, sign out, sign in again, then delete your account. Your details are already removed from your bands.'
            : code === 'owner-cannot-leave' ? 'You run one of your bands: hand it to an admin first (Mates \u22ee \u2192 Roles).'
            : code === 'unavailable' ? 'Your account isn\u2019t deleted \u2014 no connection. Try again when you\u2019re online.'
            : 'Your account isn\u2019t deleted \u2014 something went wrong. Try again.';
          ctx.toast(msg, { tone: 'error', duration: 8000 });
          return false;
        });
      });
    });
  }

  /** The work, band by band, then the account's own records, then the sign-in. Safe to run again. */
  function run(ctx, bands) {
    var db = ctx.db, uid = ctx.uid;
    if (ownedBands(bands).length) return Promise.reject(err('owner-cannot-leave'));
    var chain = Promise.resolve();
    bands.forEach(function (b) {
      chain = chain.then(function () {
        return ctx.open(db, { bandId: b.bandId, uid: uid }).then(function (acc) {
          return acc.forgetMe().then(function () { return acc.leaveBand(); });
        });
      });
    });
    return chain.then(function () { return deleteAll(db.collection('users/' + uid + '/personal')); })
      .then(function () { return deleteAll(db.collection('betaActivity/' + uid + '/log')).catch(function () {}); })
      .then(function () { return db.doc('users/' + uid).delete().catch(function () {}); })   // TERMS-AT-SIGNUP: the agreement record
      .then(function () {
        var ref = db.doc('betaParticipants/' + uid);
        return ref.get().then(function (s) {
          if (!s.exists || (s.data() || {}).state !== 'in') return;
          return ref.update({ state: 'out', at: root.firebase.firestore.FieldValue.serverTimestamp() });
        }).catch(function () {});
      })
      .then(function () {
        var user = ctx.auth && ctx.auth.currentUser;
        if (!user || user.uid !== uid) throw err('signed-out');
        return user.delete();
      });
  }

  function deleteAll(col) {
    return col.get().then(function (qs) {
      var refs = []; qs.forEach(function (d) { refs.push(d.ref); });
      var out = Promise.resolve();
      for (var i = 0; i < refs.length; i += 400) {
        (function (part) {
          out = out.then(function () { var batch = col.firestore.batch(); part.forEach(function (r) { batch.delete(r); }); return batch.commit(); });
        })(refs.slice(i, i + 400));
      }
      return out;
    });
  }

  /** Once the app is back: "Your account is deleted." */
  function noteAfterReload(toast) {
    var hit = null;
    try { hit = sessionStorage.getItem(NOTE_KEY); sessionStorage.removeItem(NOTE_KEY); } catch (e) {}
    if (hit && typeof toast === 'function') toast('Your account is deleted. Thanks for playing with ' + brand() + '.', { tone: 'success', duration: 6000 });
    return !!hit;
  }

  root.OOT_DELETE_ACCOUNT = { render: render, start: start, run: run, noteAfterReload: noteAfterReload, NOTE_KEY: NOTE_KEY };
})(typeof window !== 'undefined' ? window : this);
