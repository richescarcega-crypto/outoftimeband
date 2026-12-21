/**
 * OOT_ACCOUNT_LOGIN — CHANGE-LOGIN (Dec 21, beta plan): change your sign-in email or password from
 * Home ⋮ → Privacy & data → Sign-in.
 *
 * Both ask for your current password first (Firebase wants a recent sign-in for these, and it stops someone who picks
 * up an unlocked phone). A new email takes effect only when the link sent to it is tapped (verifyBeforeUpdateEmail):
 * a typo can't lock anyone out, and until then the old email still signs in. A password change takes effect at once.
 * Accounts that sign in another way (e.g. Google, later) are told so and offered nothing here.
 *
 * ctx: { auth, toast, closeBtn(cls) → html, btn(kind, label, cls) → html, continueUrl? }
 */
(function (root) {
  'use strict';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function hasPassword(user) { return !!(user && (user.providerData || []).some(function (p) { return p && p.providerId === 'password'; })); }

  /** Plain words for the errors a person can do something about. */
  function message(e) {
    var code = e && e.code;
    if (code === 'auth/wrong-password' || code === 'auth/invalid-credential' || code === 'auth/invalid-login-credentials') return 'That current password isn\u2019t right.';
    if (code === 'auth/too-many-requests') return 'Too many tries. Wait a few minutes, then try again.';
    if (code === 'auth/weak-password') return 'Use at least 6 characters for the new password.';
    if (code === 'auth/email-already-in-use') return 'Another account already uses that email.';
    if (code === 'auth/invalid-email' || code === 'auth/invalid-new-email') return 'That email doesn\u2019t look right.';
    if (code === 'auth/network-request-failed') return 'No connection. Nothing changed \u2014 try again when you\u2019re online.';
    if (code === 'auth/requires-recent-login') return 'For your safety, sign out, sign in again, then try once more.';
    return 'Nothing changed \u2014 something went wrong. Try again.';
  }

  function viaGoogle(user) {
    return (user.providerData || []).some(function (p) { return p && p.providerId === 'google.com'; });
  }

  function render(host, ctx) {
    var user = ctx && ctx.auth && ctx.auth.currentUser;
    if (!host || !user) return null;
    var box = document.createElement('div');
    box.className = 'oot-leave oot-login';
    if (!hasPassword(user)) {
      box.innerHTML = '<div class="ol-h">Sign-in</div><div class="ol-row"><div class="ol-txt"><b>' + esc(user.email || 'Your sign-in') + '</b>' +
        '<span>' + (viaGoogle(user)
          ? 'You sign in with Google, so there\u2019s no password here. To use a different email, change it in your Google account.'
          : 'You sign in with another service (not a password here), so your email and password are changed there.') + '</span></div></div>';
      host.appendChild(box);
      return box;
    }
    box.innerHTML = '<div class="ol-h">Sign-in</div>' +
      '<div class="ol-row"><div class="ol-txt"><b>Email</b><span class="ol-email">' + esc(user.email || '') + '</span></div>' +
      '<button type="button" class="ol-btn ol-quiet ol-chg-email">Change</button></div>' +
      '<div class="ol-row"><div class="ol-txt"><b>Password</b><span>Change it any time. You\u2019ll need your current one.</span></div>' +
      '<button type="button" class="ol-btn ol-quiet ol-chg-pw">Change</button></div>';
    box.querySelector('.ol-chg-email').onclick = function () { openSheet(ctx, 'email'); };
    box.querySelector('.ol-chg-pw').onclick = function () { openSheet(ctx, 'password'); };
    host.appendChild(box);
    return box;
  }

  function openSheet(ctx, kind) {
    var user = ctx.auth.currentUser;
    if (!user) return;
    var ov = document.getElementById('oot-login-sheet');
    if (!ov) { ov = document.createElement('div'); ov.id = 'oot-login-sheet'; document.body.appendChild(ov); }
    ov.className = 'oot-sheet-ov';
    ov.setAttribute('data-kind', kind);
    var isEmail = kind === 'email';
    ov.innerHTML = '<div class="onb-card oot-sheet-card"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">' +
      (isEmail ? 'Change your email' : 'Change your password') + '</div>' + ctx.closeBtn('inv-close lg-close') + '</div>' +
      '<div class="onb-muted" style="margin:4px 0 8px">' + (isEmail
        ? 'You sign in with ' + esc(user.email) + ' now. We\u2019ll send a link to the new email; it changes when you tap that link. Until then, keep using this one.'
        : 'You stay signed in on this phone. Other phones keep working until they sign in again.') + '</div>' +
      (isEmail
        ? '<label class="onb-label">New email<input class="onb-input lg-new-email" type="email" autocomplete="email" maxlength="120"></label>'
        : '<label class="onb-label">New password<input class="onb-input lg-new-pw" type="password" autocomplete="new-password" placeholder="At least 6 characters"></label>' +
          '<label class="onb-label">New password again<input class="onb-input lg-new-pw2" type="password" autocomplete="new-password"></label>') +
      '<label class="onb-label">Current password<input class="onb-input lg-cur-pw" type="password" autocomplete="current-password"></label>' +
      '<div class="onb-error lg-err" style="display:none"></div>' +
      ctx.btn('primary', isEmail ? 'Send the link' : 'Change password', 'lg-save') + '</div>';
    ov.style.display = 'flex';
    var close = function () { ov.remove(); };
    ov.querySelector('.lg-close').onclick = close;
    ov.onclick = function (e) { if (e.target === ov) close(); };
    var errBox = ov.querySelector('.lg-err');
    var fail = function (text) { errBox.textContent = text; errBox.style.display = text ? 'block' : 'none'; };
    var save = ov.querySelector('.lg-save');
    save.onclick = function () {
      var cur = ov.querySelector('.lg-cur-pw').value;
      var next, next2;
      if (isEmail) {
        next = ov.querySelector('.lg-new-email').value.trim();
        if (!next || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next)) return fail('Enter the new email.');
        if (next.toLowerCase() === String(user.email || '').toLowerCase()) return fail('That\u2019s the email you use now.');
      } else {
        next = ov.querySelector('.lg-new-pw').value; next2 = ov.querySelector('.lg-new-pw2').value;
        if (next.length < 6) return fail('Use at least 6 characters for the new password.');
        if (next !== next2) return fail('The two new passwords don\u2019t match.');
      }
      if (!cur) return fail('Enter your current password.');
      fail(''); save.disabled = true;
      var fb = root.firebase;
      var cred = fb.auth.EmailAuthProvider.credential(user.email, cur);
      user.reauthenticateWithCredential(cred).then(function () {
        if (isEmail) return user.verifyBeforeUpdateEmail(next, ctx.continueUrl ? { url: ctx.continueUrl } : undefined);
        return user.updatePassword(next);
      }).then(function () {
        close();
        ctx.toast(isEmail ? 'Link sent to ' + next + '. Your email changes when you tap it.' : 'Password changed.', { tone: 'success', duration: isEmail ? 8000 : 4000 });
      }, function (e) { save.disabled = false; fail(message(e)); });
    };
  }

  var api = { render: render, openSheet: openSheet, message: message, hasPassword: hasPassword };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.OOT_ACCOUNT_LOGIN = api;
})(typeof window !== 'undefined' ? window : globalThis);
