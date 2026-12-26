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
 *
 * DELETE-CONSISTENCY (the bandleader, Dec 26: "There should always be a delete button: a trash can… sometimes it says
 * Delete, sometimes it's a red trash can, sometimes both"; then DELETE-CENTRED: "Go with center, and in other instances
 * within the app where the delete button is the lowest on the screen by itself, it should also be centred, on every
 * other screen"). On a sheet or detail screen the delete is the round red trash can (40 px, the ×'s size, 44 px tap
 * ring, the ⋮ Delete row's glyph, --oot-danger), the last thing on the sheet, on its own, centred. No word, no divider,
 * never full width, never by the ×. It always asks first (appConfirm: "Delete <name>?" · Delete / Keep it).
 * The sheet's own buttons above it (.oot-acts) are balanced: a centred pair of equal 140 px buttons, or one centred
 * 290 px primary; a decline-type choice is solid grey (.oot-btn-grey): red is only for delete.
 * (Pay sheets lay out their own .ps-actions.oot-acts row, js/oot-pay.js; these rules skip it.)
 *
 *   _ootTrashBtn(label, onClick, cls) → a new <button class="oot-trash [cls]" aria-label="Delete …" title="Delete …">
 *   _ootTrashify(button, label)       → turns an existing button into the component (keeps its classes and handler)
 *   _ootTrashInFoot(box, button)      → the sheet's footer (.oot-sheet-foot, made last in box), the can centred in it
 *   _ootSheetFoot(box)                → that footer alone
 *   _ootTrashSvg                      → the glyph alone
 * In a list row or card (a day card, a chat selection, an announcement): the same 32 px can (oot-trash-sm) at the
 * row's edge. Show/hide a can with the hidden attribute, never style.display (the look's display wins).
 * Full inventory and the standard: docs/audit/2026-11-29-app-audit/DELETE-CONTROLS.md.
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

  /** DELETE-CONSISTENCY: the round red trash can (see the header). */
  var TRASH = '<svg class="oot-trash-ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor"/></svg>';
  function trashify(b, label) {
    if (!b) return b;
    b.innerHTML = TRASH;
    b.classList.add('oot-trash');
    if (!b.getAttribute('type')) b.setAttribute('type', 'button');
    var l = label || b.getAttribute('aria-label') || 'Delete';
    b.setAttribute('aria-label', l); b.setAttribute('title', l);
    return b;
  }
  function trashBtn(label, onClick, cls) {
    var b = document.createElement('button');
    b.type = 'button';
    if (cls) b.className = cls;
    trashify(b, label);
    if (onClick) b.onclick = function (e) { if (e) { e.preventDefault(); e.stopPropagation(); } onClick(e); };
    return b;
  }
  /** The sheet's footer: one .oot-sheet-foot (also .oot-trash-foot, the name js/oot-pay.js's fallback uses), kept as
   *  box's last child; the can centred in it, on its own. */
  function sheetFoot(box) {
    if (!box) return null;
    var f = null, k = box.children || [];
    for (var i = 0; i < k.length; i++) if (k[i].classList && k[i].classList.contains('oot-sheet-foot')) f = k[i];
    if (!f) { f = document.createElement('div'); f.className = 'oot-sheet-foot oot-trash-foot'; }
    box.appendChild(f);
    return f;
  }
  function trashInFoot(box, b) {
    if (!box || !b) return b;
    var f = sheetFoot(box), old = f.querySelectorAll ? f.querySelectorAll('.oot-trash') : [];
    for (var i = 0; i < old.length; i++) if (old[i] !== b) old[i].remove();
    b.classList.remove('oot-trash-sm', 'oot-trash-foot');
    f.insertBefore(b, f.firstChild);
    return b;
  }

  // Eight IDs: wins over css/oot-sheets.css (four, and seven for its exceptions) and index.html's per-sheet rules.
  var R = ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8) ';
  var T = ':root' + [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map(function (n) { return ':not(#_' + n + ')'; }).join('') + ' ';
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

    // Danger rows in the ⋮ menus (Delete, Remove, Cancel…): bold red words and a solid red icon, Delete with a divider
    // above it. Dec 12, the bandleader: the pale pink (#ffbcc0) "looks anemic"; of five side-by-side options he chose B
    // (bold red). Light mode takes a deeper red so it stays bold on white.
    ':root{--oot-danger:#ff4757;--oot-danger-bg:#e0283a;--oot-danger-line:rgba(255,71,87,.6);}',
    'body.light{--oot-danger:#c8102e;--oot-danger-bg:#d81f33;--oot-danger-line:#e3a1a8;}',
    R + '.oot-action-sheet .songs-sheet-btn.oot-danger .songs-sheet-btn-label{color:var(--oot-danger) !important;-webkit-text-fill-color:var(--oot-danger) !important;}',
    R + '.oot-action-sheet .songs-sheet-btn.oot-danger .songs-sheet-btn-icon{color:#fff !important;-webkit-text-fill-color:#fff !important;background:var(--oot-danger-bg) !important;}',
    R + '.oot-action-sheet .songs-sheet-btn.oot-danger-delete{border-top:1px solid var(--oot-danger-line) !important;margin-top:8px !important;}',
    R + '.oot-action-sheet .songs-sheet-btn:has(+ .oot-danger-delete){border-bottom:0 !important;}',

    // DELETE-CONSISTENCY: the round red trash can, the ×'s size, left of it in the header. Thirteen IDs (T): it wins over
    // the sheets' generic button looks (css/oot-menu-consistency.css uses up to twelve), so it reads the same everywhere.
    '.oot-trash{position:relative;}',
    T + 'button.oot-trash{box-sizing:border-box !important;width:40px !important;height:40px !important;min-width:40px !important;min-height:40px !important;max-width:40px !important;max-height:40px !important;' +
      'flex:0 0 40px !important;padding:0 !important;margin:0 !important;border:1.5px solid var(--oot-danger) !important;border-radius:50% !important;' +
      'background:rgba(255,71,87,.12) !important;background-image:none !important;box-shadow:none !important;text-shadow:none !important;outline-offset:2px;' +
      'color:var(--oot-danger) !important;-webkit-text-fill-color:var(--oot-danger) !important;' +
      'display:inline-flex !important;align-items:center !important;justify-content:center !important;align-self:center !important;font-size:0 !important;line-height:0 !important;letter-spacing:0 !important;' +
      'transform:none;opacity:1;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;overflow:visible !important;}',
    T + 'body.light button.oot-trash{background:rgba(200,16,46,.08) !important;}',
    T + 'button.oot-trash::before{content:"" !important;display:block !important;position:absolute !important;inset:-3px !important;border-radius:50% !important;background:none !important;border:0 !important;}',
    T + 'button.oot-trash::after{content:none !important;display:none !important;}',
    T + 'button.oot-trash > svg{display:block !important;width:18px !important;height:18px !important;flex:0 0 18px !important;pointer-events:none !important;}',
    T + 'button.oot-trash > svg path{fill:currentColor !important;stroke:none !important;}',
    T + 'button.oot-trash:focus-visible{outline:2px solid var(--sh-focus, #f5c518) !important;}',
    T + 'button.oot-trash:active{filter:brightness(1.25);transform:scale(.96);}',
    T + 'button.oot-trash:disabled{opacity:.5;cursor:default;}',
    T + 'button.oot-trash[hidden]{display:none !important;}',
    // The small can for list rows and cards (a day card, a chat selection, an announcement): 32 px, the tap ring 44 px.
    T + 'button.oot-trash.oot-trash-sm{width:32px !important;height:32px !important;min-width:32px !important;min-height:32px !important;max-width:32px !important;max-height:32px !important;flex:0 0 32px !important;}',
    T + 'button.oot-trash.oot-trash-sm::before{inset:-6px !important;}',
    T + 'button.oot-trash.oot-trash-sm > svg{width:16px !important;height:16px !important;flex:0 0 16px !important;}',
    // DELETE-CENTRED (the bandleader, Dec 26: "Go with center"): on a sheet the can is the last thing, on its own,
    // centred, the standard 40 px; no divider, no strip across the sheet.
    T + '.oot-sheet-foot{display:flex !important;align-items:center !important;justify-content:center !important;margin:16px auto 2px !important;padding:0 !important;border:0 !important;background:none !important;}',
    T + '.oot-sheet-foot:not(:has(> :not([hidden]))){display:none !important;}',
    T + '.oot-sheet-foot > button.oot-trash{margin:0 !important;}',
    // A small text link inside a card ("Change" beside "Your answer:").
    T + 'button.oot-link{width:auto !important;min-width:0 !important;max-width:none !important;height:auto !important;min-height:32px !important;margin:0 !important;padding:0 !important;' +
      'background:none !important;background-image:none !important;border:0 !important;border-radius:0 !important;box-shadow:none !important;text-shadow:none !important;color:#8ab4ff !important;-webkit-text-fill-color:#8ab4ff !important;' +
      'font-family:"Exo 2",sans-serif !important;font-size:15px !important;font-weight:600 !important;line-height:1 !important;letter-spacing:0 !important;text-transform:none !important;text-decoration:underline !important;text-underline-offset:3px;cursor:pointer;display:inline-flex !important;align-items:center !important;flex:0 0 auto !important;}',
    // The sheet's own buttons (balanced): a centred pair of equal 140 px buttons 10 px apart, or one centred 290 px
    // primary; never full width. A decline-type choice is solid grey: red is only for delete.
    T + '.oot-acts:not(.ps-actions){display:flex !important;flex-wrap:nowrap !important;justify-content:center !important;align-items:center !important;gap:10px !important;width:290px !important;max-width:100% !important;margin:14px auto 0 !important;box-sizing:border-box !important;}',
    T + '.oot-acts:not(.ps-actions) > button{box-sizing:border-box !important;width:140px !important;max-width:100% !important;flex:0 1 140px !important;min-width:0 !important;height:44px !important;min-height:44px !important;padding:0 12px !important;margin:0 !important;' +
      'border-radius:12px !important;font-family:"Exo 2",sans-serif !important;font-size:15px !important;font-weight:700 !important;line-height:1 !important;letter-spacing:0 !important;text-transform:none !important;' +
      'display:inline-flex !important;align-items:center !important;justify-content:center !important;white-space:nowrap !important;overflow:hidden;text-overflow:ellipsis;}',
    T + '.oot-acts:not(.ps-actions) > button:only-child{width:290px !important;flex:0 1 290px !important;}',
    T + '.oot-acts:not(.ps-actions) > button.oot-btn-grey{background:#4f6688 !important;background-image:none !important;border:1px solid #4f6688 !important;box-shadow:none !important;color:#ffffff !important;-webkit-text-fill-color:#ffffff !important;}',
    T + 'body.light .oot-acts:not(.ps-actions) > button.oot-btn-grey{background:#bfcbde !important;border-color:#bfcbde !important;color:#0b1830 !important;-webkit-text-fill-color:#0b1830 !important;}'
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
  window._ootTrashSvg = TRASH;
  window._ootTrashify = trashify;
  window._ootTrashBtn = trashBtn;
  window._ootTrashInFoot = trashInFoot;
  window._ootSheetFoot = sheetFoot;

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

/**
 * Save when changed (SAVE-WHEN-CHANGED, Dec 12, the bandleader: Song details opened with a bright gold Save before
 * anything was edited, so it read as if something needed saving). An editor's Save stays where it is, dimmed and
 * disabled, until the form differs from what it opened with; it turns gold the moment something changes, and dims
 * again when the change is undone or saved. Closing with changes asks Discard changes? (Discard changes / Keep editing),
 * the one prompt every editor uses; closing with no changes just closes.
 *
 *   _ootSaveWatch(root, opts) → watcher. root: the modal (.ov) or sheet (.oot-sheet-ov). opts:
 *     save   selector (in root) of the Save button(s); looked up each time, so a redrawn button is kept in step
 *     fields the element whose fields are compared (default root); skip: a selector of fields not compared
 *     read   function → extra state the fields don't hold (a toggle, a list), as a string
 *     snap   function → the whole state (instead of fields + read)
 *     changed function → true when the editor keeps its own "changed" flag (the flyer), instead of comparing
 *     close  selector (in root) of the sheet's close buttons: they and the backdrop ask first (an .ov asks in clM)
 *     what   'song' → "You changed this song but haven't saved it."
 *     guard  false: the caller asks itself (the gig and rehearsal editor, index.html _ootEditorClose)
 *     alive  function → false once the editor has gone (its view was replaced)
 *   w.dirty() · w.rebase() (after a save: now is the baseline) · w.update() · w.stop() · w.ask(proceed) → true while asking
 *   _ootSaveDone(rootOrId)     after a save: that editor's watcher takes the saved values as its baseline
 *   _ootSaveForget(rootOrId)   the editor closes for another reason (deleted, saved and closing): no prompt
 *   _ootDiscardPrompt(message) → Promise<boolean>: true = Discard changes
 */
(function () {
  if (window._ootSaveWatch) return;
  var FIELDS = 'input, textarea, select, [aria-pressed], [aria-checked]';
  function state(el, skip) {
    var out = [], list = el.querySelectorAll(FIELDS);
    for (var i = 0; i < list.length; i++) {
      var f = list[i], tag = f.tagName, t = String(f.type || '').toLowerCase();
      if (skip && f.matches(skip)) continue;
      if (f.closest('[data-save-ignore]')) continue;
      if (tag === 'INPUT' && /^(file|button|submit|reset|image)$/.test(t)) continue;
      var v = (tag === 'INPUT' && (t === 'checkbox' || t === 'radio')) ? String(f.checked) :
        (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') ? f.value : (f.getAttribute('aria-pressed') || f.getAttribute('aria-checked'));
      out.push((f.id || f.name || f.getAttribute('data-m') || f.getAttribute('data-v') || String(f.className || '')) + '=' + v);
    }
    return out.join('\u0001');
  }
  function confirmOpen() { var c = document.getElementById('app-confirm'); return !!(c && c.style.display === 'flex'); }
  function discardPrompt(message) {
    if (typeof window.appConfirm !== 'function') return Promise.resolve(window.confirm('Discard changes?'));
    return window.appConfirm({ title: 'Discard changes?', message: message || 'You changed this but haven\'t saved it.',
      okLabel: 'Discard changes', cancelLabel: 'Keep editing', destructive: true });
  }
  function apply(btn, idle) {
    // A button the screen drew disabled itself ("Can't save": no permission) stays the screen's to manage.
    if (btn._ootIdle === undefined && btn.disabled) btn._ootIdle = 'screen';
    if (btn._ootIdle === 'screen' || btn._ootIdle === idle) return;
    btn._ootIdle = idle;
    btn.disabled = idle;
    if (idle) btn.setAttribute('aria-disabled', 'true'); else btn.removeAttribute('aria-disabled');
    btn.classList.toggle('oot-save-idle', idle);
  }
  function watch(root, opts) {
    opts = opts || {};
    if (!root) return null;
    if (root._ootSave) root._ootSave.stop();
    var stopped = false, seen = false, base = '', timer = null;
    var snap = opts.snap || function () {
      var el = opts.fields || root;
      return state(el, opts.skip) + (opts.read ? '\u0002' + opts.read() : '');
    };
    var w = { root: root, opts: opts };
    var open = function () {
      if (!root.isConnected) return false;
      if (opts.alive && !opts.alive()) return false;
      if (root.classList.contains('ov')) return root.classList.contains('on');
      return getComputedStyle(root).display !== 'none';
    };
    w.dirty = function () { if (stopped || !open()) return false; try { return opts.changed ? !!opts.changed() : snap() !== base; } catch (e) { return false; } };
    w.update = function () {
      if (stopped) return;
      if (!open()) { if (seen || !root.isConnected) w.stop(); return; }   // closed (or not opened yet: the screen opens it next)
      seen = true;
      var idle = !w.dirty();
      var bs = opts.save ? root.querySelectorAll(opts.save) : [];
      for (var i = 0; i < bs.length; i++) apply(bs[i], idle);
    };
    w.rebase = function () { if (stopped) return; try { base = snap(); } catch (e) { base = ''; } w.update(); };
    var later = function () { setTimeout(w.update, 0); };
    w.stop = function () {
      if (stopped) return;
      stopped = true; clearInterval(timer);
      root.removeEventListener('input', w.update, true); root.removeEventListener('change', w.update, true);
      root.removeEventListener('click', later, true); root.removeEventListener('focusout', later, true);
      if (root._ootSave === w) root._ootSave = null;
      // The button goes back to how the screen drew it (Add song reuses Song details' Save).
      var bs = opts.save ? root.querySelectorAll(opts.save) : [];
      for (var i = 0; i < bs.length; i++) { if (bs[i]._ootIdle === true) apply(bs[i], false); bs[i]._ootIdle = undefined; }
    };
    w.message = function () { return opts.what ? 'You changed this ' + opts.what + ' but haven\'t saved it.' : 'You changed this but haven\'t saved it.'; };
    /** Closing: unchanged → false (go ahead); changed → ask, and run proceed after Discard changes. */
    w.ask = function (proceed) {
      if (!w.dirty()) return false;
      if (confirmOpen()) return true;
      discardPrompt(w.message()).then(function (ok) { if (!ok) return; w.stop(); if (proceed) proceed(); });
      return true;
    };
    root._ootSave = w;
    root.addEventListener('input', w.update, true); root.addEventListener('change', w.update, true);
    root.addEventListener('click', later, true); root.addEventListener('focusout', later, true);
    // Values the app sets itself (a looked-up length, a time formatted on leaving the field) raise no event.
    timer = setInterval(w.update, 400);
    // A sheet's × (and the phone's Back, which taps it) and its backdrop ask first.
    if (opts.guard !== false && opts.close) {
      Array.prototype.forEach.call(root.querySelectorAll(opts.close), function (b) {
        var orig = b.onclick; if (!orig || orig._ootGuarded) return;
        var g = function (e) { var self = this; if (!w.ask(function () { orig.call(self, e); })) return orig.call(self, e); };
        g._ootGuarded = true; b.onclick = g;
      });
      var bo = root.onclick;
      if (bo && !bo._ootGuarded) {
        var gb = function (e) { var self = this; if (e && e.target === root && w.ask(function () { bo.call(self, e); })) return; return bo.call(self, e); };
        gb._ootGuarded = true; root.onclick = gb;
      }
    }
    w.rebase();
    return w;
  }
  function done(r) {
    var el = typeof r === 'string' ? document.getElementById(r) : r;
    if (el && el._ootSave) el._ootSave.rebase();
  }
  function forget(r) {
    var el = typeof r === 'string' ? document.getElementById(r) : r;
    if (el && el._ootSave) el._ootSave.stop();
  }
  window._ootSaveWatch = watch;
  window._ootSaveDone = done;
  window._ootSaveForget = forget;
  window._ootDiscardPrompt = discardPrompt;

  // Dimmed: the same button, not gold (the quiet fill the × uses), faded. Twelve IDs: over every primary-button rule.
  var R = ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8):not(#_9):not(#_10):not(#_11):not(#_12) ';
  var css = R + 'button.oot-save-idle, ' + R + 'button.oot-save-idle:hover, ' + R + 'button.oot-save-idle:active{' +
    'background:var(--sh-quiet-bg, rgba(255,255,255,.13)) !important;background-image:none !important;' +
    'color:var(--sh-quiet-ink, #e6effc) !important;-webkit-text-fill-color:var(--sh-quiet-ink, #e6effc) !important;' +
    'box-shadow:none !important;text-shadow:none !important;filter:none !important;opacity:.45 !important;cursor:default !important;transform:none !important;}';
  var st = document.createElement('style'); st.id = 'oot-save-idle-css'; st.textContent = css;
  (document.head || document.documentElement).appendChild(st);
})();
