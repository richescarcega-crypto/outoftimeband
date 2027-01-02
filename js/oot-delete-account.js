/**
 * OOT_DELETE_ACCOUNT — ACCOUNT-DELETE (Dec 21, beta plan T1): a musician deletes their own account from
 * Home ⋮ → Privacy & data.
 *
 * LEAVE-DELETE-ERRORS (Dec 24): every step is in the app (sheets, never a browser dialog), in this order:
 *   1. Bands they run. Each one is handled first, their choice, band by band: hand it to a bandmate (any active
 *      musician or admin; a musician is made an admin, then the owner, in two steps the rules already allow), or
 *      delete it for everyone (OOT_LEAVE_BAND.closeSheet: the band's name typed to confirm).
 *   2. "Delete your account?" — what goes and what stays with the bands.
 *   3. "Confirm it's you" — the current password (or Google, for a Google account). Firebase deletes a sign-in only
 *      after a recent sign-in, and it stops someone who picks up an unlocked phone. Nothing is removed before this.
 *   4. The work: in each band their own details are removed (OOT_BAND_ACCESS forgetMe: phone, email, address,
 *      birthday, payment handles, private song notes, photo, busy times, alert settings), then they leave
 *      (leaveBand). Messages, votes, setlists and pay records stay with the band, under their name, marked
 *      "(left the band)". Then their Only-me calendar entries, beta activity log and account record (users/{uid}:
 *      the Terms agreement) are deleted, a beta answer becomes "out", and the sign-in itself is deleted.
 *      If Firebase still says the sign-in is too old, step 3 is asked again and only the last part repeats
 *      (every part is safe to repeat).
 */
(function (root) {
  'use strict';
  var NOTE_KEY = 'oot-account-deleted';
  var HALF_KEY = 'oot_account_deleting';   // this phone, the account's uid: from the first removal until the account is gone
  function half(v) { try { if (v === undefined) return localStorage.getItem(HALF_KEY); if (v) localStorage.setItem(HALF_KEY, v); else localStorage.removeItem(HALF_KEY); } catch (e) {} return null; }

  function brand() { return (root.OOT_BRAND && root.OOT_BRAND.name) || 'the app'; }
  function err(code) { var e = new Error(code); e.code = code; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function providerOf(user) {
    var ids = ((user && user.providerData) || []).map(function (p) { return p && p.providerId; });
    return ids.indexOf('password') >= 0 ? 'password' : ids.indexOf('google.com') >= 0 ? 'google' : 'other';
  }
  function closeBtn(ctx, cls) { return ctx.closeBtn ? ctx.closeBtn(cls) : '<button type="button" class="oot-x oot-close ' + cls + '" aria-label="Close">\u00d7</button>'; }
  function btn(ctx, kind, label, cls, attrs) { return ctx.btn ? ctx.btn(kind, label, cls, attrs) : '<button type="button" class="oot-btn-' + kind + ' ' + cls + '"' + (attrs || '') + '>' + label + '</button>'; }
  function sheet(id) {
    var ov = document.getElementById(id);
    if (!ov) { ov = document.createElement('div'); ov.id = id; document.body.appendChild(ov); }
    ov.className = 'oot-sheet-ov';
    return ov;
  }

  /** ctx: { uid, db, auth, myBands(db, uid), open(db, {bandId, uid}), confirm, toast, closeBtn, btn, serverTime(),
   *  currentBandId (the band on screen), reload? } */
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

  /** Bands this account runs: each is handed on or deleted before the account goes. */
  function ownedBands(bands) { return (bands || []).filter(function (b) { return b.role === 'owner'; }); }

  function start(ctx) {
    ctx = Object.assign({}, ctx, { deletedOpen: false });
    // If the band on screen was deleted along the way and they then keep their account, the app starts again without it.
    var after = function (done) {
      if (!done && ctx.deletedOpen) {
        var u = new URL(root.location.href); u.searchParams.delete('band'); u.searchParams.delete('join');
        (ctx.reload || function () { root.location.replace(u.toString()); })();
      }
      return done;
    };
    return ctx.myBands(ctx.db, ctx.uid).then(function (bands) {
      if (ownedBands(bands).length) return ownedStep(ctx).then(function (go) { return go ? ctx.myBands(ctx.db, ctx.uid).then(function (b) { return confirmStep(ctx, b); }) : false; }).then(after);
      return confirmStep(ctx, bands).then(after);
    }, function () { ctx.toast('Your account isn\u2019t deleted \u2014 your bands couldn\u2019t be loaded. Try again when you\u2019re online.', { tone: 'error', duration: 6000 }); return false; });
  }

  /**
   * Step 1: "First, the bands you run". Resolves true when none are left (go on), false if they close the sheet.
   */
  function ownedStep(ctx) {
    return new Promise(function (resolve) {
      var ov = sheet('oot-del-owned');
      var settled = false;
      var done = function (v) { if (settled) return; settled = true; ov.remove(); resolve(v); };
      var draw = function () {
        return ctx.myBands(ctx.db, ctx.uid).then(function (bands) {
          var owned = ownedBands(bands);
          if (!owned.length) { done(true); return; }
          ov.innerHTML = '<div class="onb-card oot-sheet-card"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">First, the band' + (owned.length > 1 ? 's' : '') + ' you run</div>' + closeBtn(ctx, 'inv-close do-close') + '</div>' +
            '<div class="onb-muted" style="margin:4px 0 6px">Nobody else could run ' + (owned.length > 1 ? 'these bands' : esc(owned[0].name)) + ' after your account goes. For each one, choose: hand it to a bandmate, or delete it for everyone. Then your account is next.</div>' +
            owned.map(function (b) {
              return '<div class="do-band" data-band="' + esc(b.bandId) + '" data-name="' + esc(b.name) + '" style="padding:12px 0 4px">' +
                '<div class="do-name" style="font-weight:700;font-size:16px;margin-bottom:6px">' + esc(b.name) + '</div>' +
                btn(ctx, 'primary', 'Hand it to a bandmate', 'do-hand') +
                btn(ctx, 'danger', 'Delete ' + esc(b.name), 'do-delete') + '</div>';
            }).join('') +
            btn(ctx, 'secondary', 'Keep my account', 'do-keep', ' style="width:100%;margin-top:12px"') + '</div>';
          ov.style.display = 'flex';
          ov.querySelector('.do-close').onclick = function () { done(false); };
          ov.querySelector('.do-keep').onclick = function () { done(false); };
          ov.onclick = function (e) { if (e.target === ov) done(false); };
          ov.querySelectorAll('.do-band').forEach(function (row) {
            var bandId = row.getAttribute('data-band'), name = row.getAttribute('data-name');
            row.querySelector('.do-hand').onclick = function () { handOnStep(ctx, bandId, name).then(function (ok) { if (ok) draw(); }); };
            row.querySelector('.do-delete').onclick = function () {
              root.OOT_LEAVE_BAND.closeSheet(Object.assign({}, ctx, { bandId: bandId, bandName: name })).then(function (ok) {
                if (!ok) return;
                if (bandId === ctx.currentBandId) ctx.deletedOpen = true; else root.OOT_SELF_LEAVING = false;
                try { if (localStorage.getItem('oot_last_band') === bandId) localStorage.removeItem('oot_last_band'); } catch (e) {}
                if (window._ootFastForget) window._ootFastForget();   // FAST-OPEN: nothing of that band kept on this phone
                ctx.toast(name + ' is deleted.', { tone: 'success' });
                draw();
              });
            };
          });
        }, function () { ctx.toast('Your bands couldn\u2019t be loaded. Try again when you\u2019re online.', { tone: 'error', duration: 6000 }); done(false); });
      };
      draw();
    });
  }

  /** Hand one band on: its active musicians and admins (not subs), one tap each, then a named confirm. */
  function handOnStep(ctx, bandId, bandName) {
    return ctx.open(ctx.db, { bandId: bandId, uid: ctx.uid }).then(function (acc) {
      return ctx.db.collection('bands/' + bandId + '/memberships').get().then(function (qs) {
        var people = [];
        qs.forEach(function (d) {
          var m = d.data() || {};
          if (d.id !== String(ctx.uid) && m.status === 'active' && (m.role === 'admin' || m.role === 'member')) people.push({ uid: d.id, name: m.displayName || 'Bandmate', role: m.role });
        });
        people.sort(function (a, b) { return (a.role === 'admin' ? 0 : 1) - (b.role === 'admin' ? 0 : 1) || a.name.localeCompare(b.name); });
        return new Promise(function (resolve) {
          var ov = sheet('oot-del-hand');
          var settled = false;
          var done = function (v) { if (settled) return; settled = true; ov.remove(); resolve(v); };
          ov.innerHTML = '<div class="onb-card oot-sheet-card"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">Hand over ' + esc(bandName) + '</div>' + closeBtn(ctx, 'inv-close dh-close') + '</div>' +
            (people.length
              ? '<div class="onb-muted" style="margin:4px 0 6px">The new owner runs the band and can hand it on. You leave it when your account is deleted.</div>' +
                people.map(function (p) {
                  return '<div class="dh-row" style="padding:10px 0 4px" data-uid="' + esc(p.uid) + '" data-name="' + esc(p.name) + '" data-role="' + esc(p.role) + '">' +
                    '<div class="dh-name" style="font-weight:700;font-size:16px;margin-bottom:8px">' + esc(p.name) + ' <span class="onb-muted" style="font-weight:400">\u00b7 ' + (p.role === 'admin' ? 'Admin' : 'Musician') + '</span></div>' +
                    btn(ctx, 'primary', 'Hand to ' + esc(String(p.name).split(/\s+/)[0]), 'dh-pick') + '</div>';
                }).join('')
              : '<div class="onb-muted dh-none" style="margin:4px 0 6px">Nobody else in ' + esc(bandName) + ' can take over: only musicians and admins can (subs can\u2019t). Invite a bandmate first, or delete the band.</div>') +
            '</div>';
          ov.style.display = 'flex';
          ov.querySelector('.dh-close').onclick = function () { done(false); };
          ov.onclick = function (e) { if (e.target === ov) done(false); };
          ov.querySelectorAll('.dh-pick').forEach(function (b) {
            b.onclick = function () {
              var row = b.closest('.dh-row'), uid = row.getAttribute('data-uid'), name = row.getAttribute('data-name'), role = row.getAttribute('data-role');
              ctx.confirm({ title: 'Hand ' + bandName + ' to ' + name + '?',
                message: name + ' becomes the owner of ' + bandName + '.\nYou leave it when your account is deleted.',
                okLabel: 'Hand over', cancelLabel: 'Keep it' }).then(function (ok) {
                if (!ok) return;
                b.disabled = true;
                (role === 'admin' ? Promise.resolve() : acc.setMemberRole(uid, 'admin')).then(function () { return acc.handOver(uid); }).then(function () {
                  ctx.toast(name + ' now runs ' + bandName + '.', { tone: 'success' });
                  done(true);
                }, function (e) {
                  b.disabled = false;
                  ctx.toast(bandName + ' isn\u2019t handed over \u2014 ' + (e && e.code === 'unavailable' ? 'no connection. Try again when you\u2019re online.' : 'something went wrong. Try again.'), { tone: 'error', duration: 6000 });
                });
              });
            };
          });
        });
      });
    }, function () { ctx.toast('You\u2019re no longer running ' + bandName + '.', { tone: 'info' }); return true; });
  }

  /** Step 2: what goes and what stays. */
  function confirmStep(ctx, bands) {
    if (ownedBands(bands).length) return Promise.resolve(false);
    var list = bands.length ? bands.map(function (b) { return b.name; }).join(', ') : '';
    return ctx.confirm({
      title: 'Delete your account?',
      message: (list ? 'You leave ' + list + '. ' : '') + 'Your phone, email, address, birthday, payment handles, private song notes, photo and busy times are removed. Your own calendar entries are deleted.\n' +
        'Messages, votes, setlists and pay records you were part of stay with the band, marked \u201c(left the band)\u201d.\n' +
        'This can\u2019t be undone. To use ' + brand() + ' again you\u2019d sign up again and need new invitations.',
      okLabel: 'Delete account', cancelLabel: 'Keep account', destructive: true
    }).then(function (ok) {
      if (!ok) return false;
      return confirmIdentity(ctx, 'first').then(function (who) {
        if (!who) return false;
        return go(ctx, bands);
      });
    });
  }

  function go(ctx, bands) {
    half(ctx.uid);
    if (!kept && root.OOT_DB_GUARD) { kept = true; root.OOT_DB_GUARD.keep('delete-account', function () { return root.OOT_SELF_LEAVING && half() ? 1 : null; }); }   // then it is said here, not as "check your last change"
    root.OOT_SELF_LEAVING = true;   // this phone's own leaving: the membership watch doesn't reload mid-way
    return run(ctx, bands).then(finished, function (e) {
      if (e && e.code === 'auth/requires-recent-login') {
        // Firebase still wants a fresher sign-in: ask once more, then repeat only the last step.
        return confirmIdentity(ctx, 'again').then(function (who) {
          if (!who) { root.OOT_SELF_LEAVING = false; return false; }
          return deleteSignIn(ctx).then(finished, failed);
        });
      }
      return failed(e);
    });
    function finished() {
      half(null);
      try { sessionStorage.setItem(NOTE_KEY, '1'); } catch (e) {}
      try { localStorage.removeItem('oot_last_band'); } catch (e) {}
      if (window._ootFastForget) window._ootFastForget();   // FAST-OPEN: nothing of that band kept on this phone
      var reload = ctx.reload || function () {
        var u = new URL(root.location.href); u.searchParams.delete('band'); u.searchParams.delete('join');
        root.location.replace(u.toString());
      };
      reload();
      return true;
    }
    function failed(e) {
      root.OOT_SELF_LEAVING = false;
      var code = e && e.code;
      var msg = code === 'auth/requires-recent-login'
        ? 'Your details are removed from your bands, but your sign-in isn\u2019t deleted yet. Tap Delete account again and confirm it\u2019s you.'
        : code === 'owner-cannot-leave' ? 'You still run one of your bands: hand it on or delete it first.'
        : code === 'unavailable' || code === 'auth/network-request-failed' ? 'Your account isn\u2019t deleted \u2014 no connection. Try again when you\u2019re online.'
        : 'Your account isn\u2019t deleted \u2014 something went wrong. Try again.';
      ctx.toast(msg, { tone: 'error', duration: 8000 });
      return false;
    }
  }

  /**
   * DELETE-ACCOUNT-CUT-OFF: the work stopped part-way (the database library died, the signal went, the app was closed).
   * They may be in no band by now, with no Privacy & data to go back to, so it is said as the app opens, and finished from
   * there. Keep my account: not asked again.
   */
  var told = false, kept = false;
  function unfinished(uid, ctxNow, opened) {
    if (told || !uid || half() !== uid) return Promise.resolve(false);
    told = true;
    var ctx = null;
    return Promise.resolve(opened && opened()).then(function () { ctx = ctxNow(); return ctx.confirm({ title: 'Your account isn\u2019t deleted yet', message: 'Something stopped it part-way. Delete it again to finish.\nIf you keep your account, what was already removed stays removed.',
      okLabel: 'Delete account', cancelLabel: 'Keep my account', destructive: true }); }).then(function (ok) {
      if (!ok) { half(null); return false; }
      return ctx.myBands(ctx.db, ctx.uid).then(function (bands) {
        if (ownedBands(bands).length) return start(ctx);
        return confirmIdentity(ctx, 'first').then(function (who) { return who ? go(ctx, bands) : false; });
      }, function () { ctx.toast('Your account isn\u2019t deleted \u2014 your bands couldn\u2019t be loaded. Try again when you\u2019re online.', { tone: 'error', duration: 6000 }); return false; });
    });
  }

  /**
   * Step 3: "Confirm it's you". A password account types its current password; a Google account confirms in the
   * Google window. Resolves true once Firebase has a fresh sign-in for this same account, false if they back out.
   */
  function confirmIdentity(ctx, when) {
    var user = ctx.auth && ctx.auth.currentUser;
    if (!user || user.uid !== ctx.uid) return Promise.reject(err('signed-out'));
    var kind = providerOf(user);
    return new Promise(function (resolve) {
      var ov = sheet('oot-del-reauth');
      var settled = false;
      var done = function (v) { if (settled) return; settled = true; ov.remove(); resolve(v); };
      ov.innerHTML = '<div class="onb-card oot-sheet-card"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">Confirm it\u2019s you</div>' + closeBtn(ctx, 'inv-close ra-close') + '</div>' +
        '<div class="onb-muted" style="margin:4px 0 8px">' + (when === 'again' ? 'One more check: it\u2019s been a while since you signed in. ' : '') +
        (kind === 'password' ? 'Type the password you sign in with (' + esc(user.email || '') + '). Then your account is deleted.'
          : kind === 'google' ? 'Confirm with the Google account you sign in with (' + esc(user.email || '') + '). Then your account is deleted.'
          : 'Sign in again with the service you use for ' + esc(brand()) + ', then delete your account.') + '</div>' +
        (kind === 'password' ? '<label class="onb-label">Password<input class="onb-input ra-pw" type="password" autocomplete="current-password"></label>' : '') +
        '<div class="onb-error ra-err" style="display:none"></div>' +
        (kind === 'other' ? '' : btn(ctx, 'danger', kind === 'google' ? 'Confirm with Google and delete' : 'Delete my account', 'ra-go')) +
        btn(ctx, 'secondary', 'Keep my account', 'ra-keep', ' style="width:100%;margin-top:8px"') + '</div>';
      ov.style.display = 'flex';
      ov.querySelector('.ra-close').onclick = function () { done(false); };
      ov.querySelector('.ra-keep').onclick = function () { done(false); };
      ov.onclick = function (e) { if (e.target === ov) done(false); };
      var errBox = ov.querySelector('.ra-err'), goBtn = ov.querySelector('.ra-go'), pw = ov.querySelector('.ra-pw');
      var fail = function (t) { errBox.textContent = t; errBox.style.display = t ? 'block' : 'none'; };
      if (pw) { pw.oninput = function () { fail(''); }; pw.onkeydown = function (e) { if (e.key === 'Enter' && goBtn) goBtn.click(); }; try { pw.focus(); } catch (e) {} }
      if (!goBtn) return;
      goBtn.onclick = function () {
        var fb = root.firebase, p;
        if (kind === 'password') {
          if (!pw.value) return fail('Type your password.');
          p = user.reauthenticateWithCredential(fb.auth.EmailAuthProvider.credential(user.email, pw.value));
        } else {
          var prov = new fb.auth.GoogleAuthProvider();
          prov.setCustomParameters({ prompt: 'select_account', login_hint: user.email || '' });
          p = user.reauthenticateWithPopup(prov);
        }
        goBtn.disabled = true; fail('');
        p.then(function () { done(true); }, function (e) {
          goBtn.disabled = false;
          var code = e && e.code || '';
          if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || code === 'auth/user-cancelled') return;
          fail(code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials' ? 'That password isn\u2019t right. Nothing is deleted.'
            : code === 'auth/user-mismatch' ? 'That\u2019s a different Google account. Choose ' + (user.email || 'the one you sign in with') + '.'
            : code === 'auth/too-many-requests' ? 'Too many tries. Wait a few minutes, then try again.'
            : code === 'auth/network-request-failed' ? 'No connection. Nothing is deleted \u2014 try again when you\u2019re online.'
            : code === 'auth/popup-blocked' ? 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.'
            : 'That didn\u2019t work. Nothing is deleted \u2014 try again.');
        });
      };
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
        }, function (e) { if (e && (e.code === 'membership-inactive' || e.code === 'not-a-member')) return; throw e; });   // already out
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
      .then(function () { return deleteSignIn(ctx); });
  }

  function deleteSignIn(ctx) {
    var user = ctx.auth && ctx.auth.currentUser;
    if (!user || user.uid !== ctx.uid) return Promise.reject(err('signed-out'));
    return user.delete();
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

  root.OOT_DELETE_ACCOUNT = { render: render, start: start, unfinished: unfinished, HALF_KEY: HALF_KEY, run: run, confirmIdentity: confirmIdentity, providerOf: providerOf, noteAfterReload: noteAfterReload, NOTE_KEY: NOTE_KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.OOT_DELETE_ACCOUNT;
})(typeof window !== 'undefined' ? window : this);
