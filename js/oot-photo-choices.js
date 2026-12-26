/**
 * OOT_PHOTO_CHOICES — the three ways to add a picture, the same in every image sheet (band photo, band logo, profile
 * photo, flyer photo / finished poster). Bandleader's Galaxy review, Dec 10, and a reviewer's check of Chrome on Android:
 *
 *   A web page can't open Samsung Gallery or Dropbox itself. What Chrome offers depends only on the file input's accept:
 *   - accept="image/*" alone opens Google's Photo Picker (a quick list of recent photos, no close button: swipe back);
 *   - accept="image/*,application/pdf" makes Chrome ask Android, which shows Camera / Files; in Files, ☰ (top left)
 *     lists Gallery, Drive, My Files, OneDrive and Dropbox. Tested on his phone. A PDF picked there is turned away here
 *     ("Please pick a photo (JPG, PNG or WebP).") — the band-image and flyer flows read JPEG, PNG and WebP only;
 *   - capture opens the camera straight away ("environment" = the back camera; a profile photo uses the front one).
 *
 * So the rows are, in this order: "Choose a photo" (Files: Gallery, Dropbox), "Take a new photo", "Recent photos".
 * Tapping "Choose a photo" shows "Files → ☰ → Gallery" and "To leave without picking: ☰ → Recent, then swipe back." for
 * 5 s under it (Files reopens in the last folder used, e.g. deep in Dropbox, and each back swipe goes up one folder:
 * the app can't change that). Coming back without a file resets the sheet (hint gone, input cleared, onCancel): on the
 * input's `cancel` event, or, where Chrome doesn't fire it, when the page is visible / focused again and no `change`
 * came within 1 s.
 *
 * html(opts) returns the rows; wire(root, handlers) connects them. The first input keeps the class names the sheets
 * used before (opts.chooseClass), so existing code and tests that hand a file to it keep working.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_PHOTO_CHOICES = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ACCEPT_CHOOSE = 'image/*,application/pdf', ACCEPT_PHOTO = 'image/*';
  var HINT = 'Files → ☰ → Gallery', HINT_LEAVE = 'To leave without picking: ☰ → Recent, then swipe back.', HINT_MS = 5000, SHOW_MS = 600;
  var RETURN_MS = 1000;   // back in the app with no file within this long: treated as a cancel
  var NOT_PHOTO = 'Please pick a photo (JPG, PNG or WebP).';
  var ROWS = [
    { k: 'choose', title: '🖼️ Choose a photo', sub: 'Tap Files, then ☰ at the top left, then Gallery. Dropbox shows with its blue icon.' },
    { k: 'camera', title: '📷 Take a new photo', sub: 'Use the camera now.' },
    { k: 'recent', title: '⚡ Recent photos', sub: 'Quick list of your latest photos. Swipe back to close.' }
  ];
  // PICKER-PLATFORM (content audit, Dec 24): the steps above are Android's (Chrome → Files → ☰ → Gallery). An iPhone
  // offers Photo Library / Take Photo / Choose File, and a computer opens its file window, so each gets its own words
  // (and the Files → ☰ hint only shows on Android).
  var SUBS = {
    ios: { choose: 'Tap Photo Library, or Choose File for iCloud Drive and Dropbox.', recent: 'Your photo library.' },
    other: { choose: 'Pick one from your photos or files.', recent: 'Pick from your pictures.' }
  };
  /** 'android' | 'ios' | 'other', from the browser (an iPad says Macintosh but has touch). */
  function platform(nav) {
    nav = nav || (typeof navigator !== 'undefined' ? navigator : {});
    var ua = String(nav.userAgent || '');
    var touch = Number(nav.maxTouchPoints || 0) > 0;
    if (/Android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && touch)) return 'ios';
    // A touch screen on Linux that isn't a Chromebook is, in practice, an Android phone in desktop mode (and the
    // emulated phones the lessons are filmed on); a computer without touch gets the neutral words.
    if (touch && /Linux/.test(ua) && !/CrOS/.test(ua)) return 'android';
    return 'other';
  }
  function rowSub(r, plat) { return ((SUBS[plat] || {})[r.k]) || r.sub; }
  var CSS = '.pc-rows{display:flex;flex-direction:column;gap:8px;margin-top:10px;}' +
    '.pc-rows > label{margin:0;display:flex;flex-direction:column;align-items:flex-start;text-align:left;padding:12px 14px;min-height:56px;cursor:pointer;}' +
    '.pc-rows .pc-hint{margin:-2px 0 0;padding:6px 10px;border-radius:8px;background:rgba(245,197,24,.16);border:1px solid rgba(245,197,24,.6);font:700 14px/1.3 "Exo 2",system-ui,sans-serif;}' +
    '.pc-rows .pc-hint > span{display:block;}.pc-rows .pc-hint .pc-hint-2{font-weight:400;font-size:12.5px;margin-top:2px;}' +
    'body.light .pc-rows .pc-hint{background:#fff6d6;border-color:#a87a00;color:#4a3500;}';

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

  /** A file that isn't a picture (a PDF, a document): turned away before the image checks. HEIC counts as a picture. */
  function notPhoto(file) {
    if (!file) return false;
    var type = String(file.type || '').toLowerCase(), name = String(file.name || '').toLowerCase();
    if (/^image\//.test(type)) return false;
    return !/\.(jpe?g|png|webp|gif|heic|heif)$/.test(name);
  }

  /**
   * The rows. opts: rowClass (the wrapper's extra classes), labelClass (each row's button look), chooseClass (extra
   * classes for the first input), capture ('environment' or 'user'), chooseTitle (to say "the poster image").
   */
  function html(opts) {
    opts = opts || {};
    var plat = opts.platform || platform();
    // MEDIA-SHEET-SIMPLE: the band logo and photo sheets list the three ways in their Change picture menu, in their own
    // order and words (opts.order, opts.titles), with a sub-line only where it helps (opts.subsFor: the row keys).
    var rows = opts.order ? opts.order.map(function (k) { return ROWS.filter(function (r) { return r.k === k; })[0]; }).filter(Boolean) : ROWS;
    return '<div class="pc-rows ' + esc(opts.rowClass || '') + '">' + rows.map(function (r) {
      var cls = 'pc-file pc-file-' + r.k + (r.k === 'choose' && opts.chooseClass ? ' ' + opts.chooseClass : '');
      var accept = r.k === 'choose' ? ACCEPT_CHOOSE : ACCEPT_PHOTO;
      var cap = r.k === 'camera' ? ' capture="' + esc(opts.capture || 'environment') + '"' : '';
      var title = opts.titles && opts.titles[r.k] ? opts.titles[r.k] : (r.k === 'choose' && opts.chooseTitle ? opts.chooseTitle : r.title);
      var sub = !opts.subsFor || opts.subsFor.indexOf(r.k) >= 0 ? '<span class="med-pick-s">' + esc(rowSub(r, plat)) + '</span>' : '';
      return '<label class="' + esc(opts.labelClass || 'onb-secondary') + ' med-pick pc-pick pc-pick-' + r.k + '"><span class="med-pick-t">' + esc(title) + '</span>' +
        sub + '<input type="file" class="' + cls + '" accept="' + accept + '"' + cap + ' style="display:none"></label>' +
        (r.k === 'choose' && plat === 'android' ? '<div class="pc-hint" role="status" hidden><span class="pc-hint-1">' + esc(HINT) + '</span><span class="pc-hint-2">' + esc(HINT_LEAVE) + '</span></div>' : '');
    }).join('') + '</div>';
  }

  /** Connect the rows inside `root`: handlers.onFile(file), handlers.onError(message, help), handlers.onCancel(). */
  function wire(root, handlers) {
    handlers = handlers || {};
    var doc = root.ownerDocument || document;
    if (!doc.getElementById('oot-photo-choices-css')) {
      var st = doc.createElement('style'); st.id = 'oot-photo-choices-css'; st.textContent = CSS;
      (doc.head || doc.documentElement).appendChild(st);
    }
    var hint = root.querySelector('.pc-hint'), timer = null;
    var hideHint = function () { if (timer) clearTimeout(timer); timer = null; if (hint) hint.hidden = true; };
    var choose = root.querySelector('.pc-pick-choose');
    if (choose && hint) choose.addEventListener('click', function () {
      // PICKER-HINT-BLIP: the hint waits SHOW_MS, so a quick pick never flashes it (and the sheet doesn't grow then shrink).
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () { hint.hidden = false; timer = setTimeout(hideHint, HINT_MS); }, SHOW_MS);
    });
    // Which input has a picker open: set when its row is tapped, cleared by change or cancel.
    var open = null, backTimer = null, win = doc.defaultView || window;
    var cancelled = function (input) {
      if (backTimer) clearTimeout(backTimer); backTimer = null;
      open = null; hideHint();
      try { input.value = ''; } catch (e) {}
      if (handlers.onCancel) handlers.onCancel();
    };
    var back = function () {
      if (!root.isConnected) { stop(); return; }   // the sheet is gone
      if (!open || doc.visibilityState === 'hidden') return;
      var input = open;
      if (backTimer) clearTimeout(backTimer);
      backTimer = setTimeout(function () { backTimer = null; if (open === input) cancelled(input); }, RETURN_MS);
    };
    win.addEventListener('focus', back);
    doc.addEventListener('visibilitychange', back);
    root.querySelectorAll('input.pc-file').forEach(function (input) {
      input.addEventListener('click', function () { open = input; });
      input.addEventListener('cancel', function () { cancelled(input); });
      input.addEventListener('change', function () {
        var file = input.files && input.files[0];
        open = null; if (backTimer) clearTimeout(backTimer); backTimer = null;
        hideHint();
        if (!file) return;
        if (notPhoto(file)) {
          input.value = '';
          if (handlers.onError) handlers.onError(NOT_PHOTO, /pdf/i.test(String(file.type) + String(file.name)) ? 'That was a PDF. Pick the photo itself, or save the page as a picture first.' : '');
          return;
        }
        if (handlers.onFile) handlers.onFile(file, input);
        try { input.value = ''; } catch (e) {}   // picking the same photo again still counts
      });
    });
    // The sheet goes away: stop listening for the return.
    var stop = function () { win.removeEventListener('focus', back); doc.removeEventListener('visibilitychange', back); };
    if (root._ootPcStop) root._ootPcStop();   // a sheet re-filled in place: the earlier rows' listeners go
    root._ootPcStop = stop;
    return { hideHint: hideHint, stop: stop };
  }

  return { ROWS: ROWS, SUBS: SUBS, platform: platform, rowSub: rowSub, HINT: HINT, HINT_LEAVE: HINT_LEAVE, RETURN_MS: RETURN_MS, HINT_MS: HINT_MS, SHOW_MS: SHOW_MS, NOT_PHOTO: NOT_PHOTO, ACCEPT_CHOOSE: ACCEPT_CHOOSE, notPhoto: notPhoto, html: html, wire: wire };
});
