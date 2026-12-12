/**
 * One close button everywhere (Rich, Dec 9: "every X the same size… when you scroll… the close button should stay
 * visible so I don't have to scroll back up").
 *
 * The component: a 16 px SVG X drawn with a 2 px stroke, centred in a 40 px quiet circle, with a 44 px tap area
 * (an invisible ring 2 px wider than the circle), at the top right of the sheet's header. It takes the sheet
 * system's quiet colours (css/oot-sheets.css: --sh-quiet-bg / --sh-quiet-ink), so it reads the same in dark and light.
 *
 *   _ootCloseBtn(cls, label)                   → the button's HTML (index.html's shared helper, now drawing this X)
 *   _ootCloseHtml({ cls, label, onclick, id }) → the same, with an onclick or id
 *   _ootCloseify(button, label)                → turns an existing button into the component
 *   _ootCloseSvg                               → the X alone
 *
 * index.html still writes its closes as text (×, ✕, &times;, &#10005; — four characters that draw at four sizes).
 * Rather than edit ~130 lines that four builders share, every close button is swapped for the component as it
 * reaches the page: once at load, then by a MutationObserver, before the browser paints it. A button is a close
 * when its whole text is one of those characters and it says so (an aria-label "Close…"/"Keep editing", a close
 * handler, a close class, or it sits in a sheet header). "Remove…" / "Delete…" × buttons (a chip, a date, a set
 * break) are not closes and keep their glyph. The button's own classes, id and handler are kept, so the code and
 * tests that find it by class (.gc-close, .sv-close, [onclick="clM('…')"]) still do.
 *
 * Sticky headers: the header of a sheet that scrolls stays at the top while its body scrolls under it (the gig page
 * from Home, the module sheets .oot-sheet-card, the original app's modals, Help, Send feedback, the Calendar day
 * panel), so its × is always in reach.
 *
 * Danger rows in the ⋮ menus (_ootDangerRow): Cancel… and Delete… are drawn red, Cancel with a ⊘, Delete with a
 * trash can and a divider above it.
 */
(function () {
  if (window._ootCloseify) return;
  var SVG = '<svg class="oot-close-ico" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">' +
    '<path d="M3 3L13 13M13 3L3 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var GLYPH = /^[×✕✖⨯╳]$/;   // × ✕ ✖ ⨯ ╳
  var HEADS = '.moh, .ct-top, .sv-top, .oot-sheet-card > div:first-child, .songs-sheet-head, .hlp-head, .fb-head, .cal-drawer-head, .fly-head';
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }

  function closeBtn(o) {
    o = o || {};
    return '<button type="button" class="oot-close' + (o.cls ? ' ' + esc(o.cls) : '') + '"' + (o.id ? ' id="' + esc(o.id) + '"' : '') +
      ' aria-label="' + esc(o.label || 'Close') + '"' + (o.onclick ? ' onclick="' + esc(o.onclick) + '"' : '') + '>' + SVG + '</button>';
  }
  function closeify(b, label) {
    if (!b) return b;
    b.innerHTML = SVG;
    b.classList.add('oot-close');
    if (label || !b.getAttribute('aria-label')) b.setAttribute('aria-label', label || 'Close');
    if (!b.getAttribute('type')) b.setAttribute('type', 'button');
    return b;
  }
  function isClose(b) {
    if (!b || b.nodeType !== 1 || b.tagName !== 'BUTTON' || b.children.length) return false;
    var t = b.textContent; if (!t || t.length > 6) return false;
    if (!GLYPH.test(t.trim())) return false;
    var al = b.getAttribute('aria-label') || '', cls = String(b.className || ''), oc = b.getAttribute('onclick') || '';
    if (/remove|delete|clear/i.test(al + ' ' + cls)) return false;
    return /^(close|keep editing)/i.test(al) || /\bclM\(|close|hide|dismiss/i.test(oc) || /close|(^|[\s_-])x($|\s)|-x\b/i.test(cls) ||
      !!(b.parentElement && b.parentElement.closest(HEADS));
  }
  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.tagName === 'BUTTON') { if (isClose(root)) closeify(root); return; }
    var bs = root.getElementsByTagName('button');
    for (var i = 0; i < bs.length; i++) if (isClose(bs[i])) closeify(bs[i]);
  }

  /** A ⋮ menu row that cancels or deletes: red, its own icon (⊘ / trash), Delete with a divider above it. */
  var ICONS = {
    cancel: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    'delete': '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor"/></svg>'
  };
  function dangerRow(b, kind) {
    if (!b) return b;
    kind = kind === 'cancel' ? 'cancel' : 'delete';
    b.classList.add('oot-danger', 'oot-danger-' + kind);
    var ico = b.querySelector('.songs-sheet-btn-icon');
    if (ico) { ico.innerHTML = ICONS[kind]; ico.style.color = ''; ico.style.borderColor = ''; }
    var lbl = b.querySelector('.songs-sheet-btn-label'); if (lbl) lbl.style.color = '';
    return b;
  }

  // Eight IDs: wins over css/oot-sheets.css (four, and seven for its exceptions) and index.html's per-sheet rules.
  var R = ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8) ';
  var css = [
    // The component. No position here (some closes sit absolutely on a menu or over a photo); a static one becomes
    // relative below so its tap ring has a box to sit in.
    '.oot-close{position:relative;}',
    R + 'button.oot-close{box-sizing:border-box !important;width:40px !important;height:40px !important;min-width:40px !important;min-height:40px !important;max-width:40px !important;max-height:40px !important;' +
      'flex:0 0 40px !important;padding:0 !important;border:0 !important;border-radius:50% !important;' +
      'background:var(--sh-quiet-bg, rgba(255,255,255,.10)) !important;background-image:none !important;box-shadow:none !important;text-shadow:none !important;outline-offset:2px;' +
      'color:var(--sh-quiet-ink, #d6e4f7) !important;-webkit-text-fill-color:var(--sh-quiet-ink, #d6e4f7) !important;' +
      'display:inline-flex !important;align-items:center !important;justify-content:center !important;font-size:0 !important;line-height:0 !important;letter-spacing:0 !important;' +
      'transform:none !important;opacity:1 !important;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;overflow:visible !important;}',
    R + 'button.oot-close::before{content:"" !important;display:block !important;position:absolute !important;inset:-2px !important;border-radius:50% !important;background:none !important;border:0 !important;}',
    R + 'button.oot-close::after{content:none !important;display:none !important;}',
    R + 'button.oot-close > svg{display:block !important;width:16px !important;height:16px !important;flex:0 0 16px !important;pointer-events:none !important;stroke:none;}',
    R + 'button.oot-close > svg path{stroke:currentColor !important;stroke-width:2px !important;}',
    R + 'button.oot-close:focus-visible{outline:2px solid var(--sh-focus, #f5c518) !important;}',
    R + 'button.oot-close:active{filter:brightness(1.25);}',
    // Top right of its header: the last thing on the row.
    R + ':is(.moh, .sv-top, .oot-sheet-card > div:first-child, .hlp-head, .fb-head, .cal-drawer-head) > button.oot-close{margin:0 !important;align-self:center !important;}',
    // The Calendar day panel's header keeps its tap-to-close, and its × sits with the date, top right.
    R + '#cal-drawer .cal-drawer-head{align-items:center !important;}',

    // Sticky headers. A sticky header sits on the sheet's colour, with the hairline under it, over the body that scrolls.
    // The module sheets (.oot-sheet-card: Cancel gig, Find missing details, Needs my attention, Suggest a song, …).
    R + '.oot-sheet-card > div:first-child:has(> .oot-close, > .onb-brand){position:sticky !important;top:calc(-1 * var(--oot-card-pad, 0px)) !important;z-index:4 !important;' +
      'background:var(--sh-bg, #1d3d73) !important;margin-top:calc(-1 * var(--oot-card-pad, 0px)) !important;padding-top:var(--oot-card-pad, 0px) !important;}',
    // The gig page from Home: #oot-show scrolls, .sv-card is its padded content.
    R + '#oot-show .sv-top{position:sticky !important;top:0 !important;z-index:4 !important;background:var(--sh-bg, #1d3d73) !important;' +
      'margin:-14px -16px 12px !important;padding:14px 16px 12px !important;align-items:center !important;}',
    R + '#oot-show .sv-card{padding-top:14px !important;}',
    // The original app's modals (.ov > .mo scrolls): the header row.
    // (Gig details pulls its header up over the padding itself; the others slide up by the padding, then stay.)
    R + '.ov > .mo > .moh:first-child{position:sticky !important;top:calc(-1 * var(--oot-card-pad, 0px)) !important;z-index:5 !important;background:var(--sh-bg, #1d3d73) !important;}',
    R + '#oot-help .hlp-head{position:sticky !important;top:0 !important;z-index:3 !important;}',

    // Danger rows in the ⋮ menus (Delete, Remove, Cancel…): a solid bold red row with white words and icon, the same
    // red as a confirm's Delete. Dec 12, the bandleader: the pale pink (#ffbcc0) "looks anemic"; he chose the solid
    // red row (option C). White on #c8202f reads at 5.6:1 in dark and light.
    ':root{--oot-danger:#c8202f;--oot-danger-ink:#ffffff;--oot-danger-bg:rgba(255,255,255,.2);--oot-danger-line:transparent;}',
    'body.light{--oot-danger:#c8202f;--oot-danger-ink:#ffffff;--oot-danger-bg:rgba(255,255,255,.22);--oot-danger-line:transparent;}',
    R + '.oot-action-sheet .songs-sheet-btn.oot-danger{background:var(--oot-danger) !important;border-radius:12px !important;border-color:transparent !important;}',
    R + '.oot-action-sheet .songs-sheet-btn.oot-danger, ' + R + '.oot-action-sheet .songs-sheet-btn.oot-danger *{color:var(--oot-danger-ink) !important;-webkit-text-fill-color:var(--oot-danger-ink) !important;}',
    R + '.oot-action-sheet .songs-sheet-btn.oot-danger .songs-sheet-btn-icon{background:var(--oot-danger-bg) !important;}',
    R + '.oot-action-sheet .songs-sheet-btn.oot-danger-delete{margin-top:10px !important;}',
    R + '.oot-action-sheet .songs-sheet-btn:has(+ .oot-danger-delete){border-bottom:0 !important;}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('oot-close-css')) return;
    var st = document.createElement('style'); st.id = 'oot-close-css'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  // A sheet's own top padding decides how far its sticky header reaches up: read as the sheet opens (a module sheet
  // is added to the page; an original-app modal gets .on, and some change their padding with a class as they open).
  function padVar(el) {
    if (!el || el.nodeType !== 1) return;
    var p = (parseFloat(getComputedStyle(el).paddingTop) || 0) + 'px';
    if (el.style.getPropertyValue('--oot-card-pad') !== p) el.style.setProperty('--oot-card-pad', p);
  }
  function pads(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches('.oot-sheet-card, .ov > .mo')) padVar(root);
    var list = root.querySelectorAll('.oot-sheet-card, .ov > .mo');
    for (var i = 0; i < list.length; i++) padVar(list[i]);
  }

  window._ootCloseSvg = SVG;
  window._ootCloseHtml = closeBtn;
  window._ootCloseify = closeify;
  window._ootIsCloseBtn = isClose;
  window._ootDangerRow = dangerRow;

  injectCss();
  function start() {
    scan(document.body); pads(document.body);
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'childList') {
          if (m.target.tagName === 'BUTTON') { if (isClose(m.target)) closeify(m.target); continue; }
          for (var j = 0; j < m.addedNodes.length; j++) { scan(m.addedNodes[j]); pads(m.addedNodes[j]); }
        } else if (m.type === 'characterData') {
          var p = m.target.parentNode; if (p && isClose(p)) closeify(p);
        } else if (m.type === 'attributes' && m.target.classList && m.target.classList.contains('ov')) pads(m.target);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
