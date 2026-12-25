/**
 * Fixed headers and sentence case (Rich's phone review, Dec 10: "on Mates → Contacts the header scrolls away; on Songs
 * it stays put and only the list moves — make every tab and every pop-up like Songs", and "no more ALL CAPS labels").
 *
 * 1. Tabs. Every tab is a column: its header (the band banner above the tabs, then the tab's own title card with its
 *    ⋮ and buttons) stays where it is and only the body under it scrolls — the model Songs (r665) and Setlists (r735)
 *    already use, and Chat's list and thread. Mates and Pay were the two tabs whose whole screen scrolled; their
 *    content now sits in a body (#band-body, #pay-body, class .oot-tab-body) that scrolls on its own. Home and the
 *    Calendar fit the screen (the Agenda list scrolls inside itself).
 *
 * 2. Sheets. A sheet's title bar (title, ✕, ⋮, Save) stays at the top of the sheet while its body scrolls under it.
 *    js/oot-close.js already pins the headers of the module sheets (.oot-sheet-card), the original modals (.ov > .mo),
 *    the gig page, Help and Feedback. The rest get the one shared rule here (.oot-sheet-head): Add / edit contact
 *    (.ct-top), the band photo and logo chooser (#oot-media), Add <song> to a rehearsal / setlist (#oot-song-pick),
 *    the Pay sheets (.oot-pay-sheet), a mate's phone & email, and any sheet that marks its header with the class.
 *    Keyboard: the body keeps scrolling with the page's own focus handling, and scroll-padding keeps a focused field
 *    clear of the pinned bar, so a field near the bottom still scrolls into view above the keyboard.
 *
 * 3. Sentence case. Field labels, section labels and sheet titles were drawn in capitals by text-transform on shared
 *    label classes (css/oot-sheets.css, index.html, js/oot-pay.js). They now show the words as written, in sentence
 *    case ("Venue · public", "Note (optional)", "Load-in"), keeping their weight, size and colour so a label still
 *    reads as a label. Tags designed as tags keep their capitals: the STAGING tag, CANCELED / status pills, the Home
 *    pills and count badges.
 */
(function () {
  if (window._ootFixedHeads) return;
  // Nine IDs: wins over css/oot-sheets.css (four / seven) and js/oot-close.js (eight).
  var R = ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8):not(#_9) ';

  // The more-below chevron (a small down arrow in the sheets' icon colour, --sh-icon) as an image the fade can carry.
  function chevron(ink) {
    return 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="10" viewBox="0 0 16 10">' +
      '<path d="M2 2l6 6 6-6" fill="none" stroke="' + ink + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  }

  var tabs = [
    // A tab with a body: the tab itself no longer scrolls; the header keeps its size; the body takes the rest.
    R + '.sc:has(> .oot-tab-body){display:flex !important;flex-direction:column !important;overflow:hidden !important;-webkit-overflow-scrolling:auto !important;padding-bottom:0 !important;}',
    R + '.sc:has(> .oot-tab-body) > .oot-hero-tab{flex:0 0 auto !important;position:relative !important;}',
    R + '.sc > .oot-tab-body{flex:1 1 auto !important;min-height:0 !important;overflow-y:auto !important;overflow-x:hidden !important;-webkit-overflow-scrolling:touch !important;' +
      'overscroll-behavior-y:contain !important;position:relative !important;padding-bottom:calc(12px + env(safe-area-inset-bottom, 0px)) !important;scroll-padding-top:12px;scroll-padding-bottom:24px;}',
    // Mates' header had a large bottom margin (r268) that pushed its content down: the body starts under it as before.
    R + '#sc-band > #band-hero{margin-bottom:12px !important;}'
  ];

  var sheets = [
    // One shared title bar: anything marked .oot-sheet-head stays at the top of the sheet that scrolls it.
    R + '.oot-sheet-head{position:sticky !important;top:var(--oot-head-top, 0px) !important;z-index:5 !important;background:var(--sh-bg, #1d3d73) !important;}',
    // The ⋮ menus (.oot-action-sheet scrolls when a menu is longer than the phone): the title row stays, with its ×,
    // which moves into the row (below) so it stays with it. The sheet's 12 px padding is pulled under the bar.
    // SHEET-SCROLL-ABOVE-HEADER / MENU-SCROLL-TOP-CLIP (Dec 23-24): the sheet's top padding is 14 px (css/oot-sheets.css),
    // so a bar pinned at -12px left a 2 px strip above it where scrolled rows showed over the sheet's rounded top. The
    // bar now sits on the sheet's top edge (-14px), square-cornered (the sheet's own rounded edge clips it), and a
    // band of its colour above it covers any gap if a sheet's padding differs. Text stays where it was.
    R + '.oot-action-sheet > .songs-sheet-head{position:sticky !important;top:-14px !important;z-index:5 !important;background:var(--sh-bg, #1d3d73) !important;' +
      'margin:-14px -12px 0 !important;padding:14px 64px 10px 12px !important;border-radius:0 !important;box-shadow:0 -14px 0 0 var(--sh-bg, #1d3d73) !important;}',
    // HOMEMENU-HEADER-CLIP (Rich, Dec 25: "the logo at the top is cut off"): in Home ⋮ the product-name logo row sits above the
    // title bar, so the bar's -14px pull-up and its 14 px band above covered the logo's bottom edge. There the bar starts
    // under the row instead; once the row scrolls away the bar pins at the sheet's top edge as before.
    R + '.oot-action-sheet > .hm-glrow + .songs-sheet-head{margin-top:0 !important;box-shadow:none !important;}',
    R + '.oot-action-sheet > .songs-sheet-head > .songs-sheet-x{position:absolute !important;top:14px !important;right:12px !important;left:auto !important;bottom:auto !important;z-index:2 !important;}',
    // A field the keyboard brings into view lands below the pinned bar, not under it.
    R + ':is(.oot-sheet-card, .ov > .mo, .oot-action-sheet, #oot-show){scroll-padding-top:76px;scroll-padding-bottom:16px;}',
    // More below (SETLIST-ACTIONS-OFFSCREEN, Dec 23): a ⋮ menu taller than the phone hid its last rows ("Delete setlist…")
    // with no sign that it scrolls. While there is more under the visible part (.oot-more-below, set by moreBelow()
    // below), a soft fade in the sheet's own colour and a small chevron sit on the sheet's bottom edge. They take no room
    // (the negative margin cancels the height) and no taps (pointer-events:none), and go when the last row is in view.
    // Sticky insets count from inside the sheet's 12 px padding, so -12px puts the fade on the sheet's edge, as the head.
    R + '.oot-action-sheet.oot-more-below::after{content:"" !important;display:block !important;position:sticky !important;bottom:-12px !important;' +
      'z-index:4 !important;height:52px !important;margin:-52px -12px 0 !important;pointer-events:none !important;border-radius:0 0 20px 20px !important;' +
      'background:url("' + chevron('#b3d0f7') + '") center bottom 10px / 16px 10px no-repeat, linear-gradient(to bottom, transparent, var(--sh-bg, #17439a) 78%) !important;' +
      'animation:oot-more-in .18s ease-out both;}',
    R + 'body.light .oot-action-sheet.oot-more-below::after{background:url("' + chevron('#41639a') + '") center bottom 10px / 16px 10px no-repeat, linear-gradient(to bottom, transparent, var(--sh-bg, #f1f4f9) 78%) !important;}',
    '@keyframes oot-more-in{from{opacity:0}to{opacity:1}}',
    '@media (prefers-reduced-motion: reduce){' + R + '.oot-action-sheet.oot-more-below::after{animation:none !important;}}'
  ];

  // Sentence case: the shared label classes show the words as written. Weight, size and colour stay as they were.
  var LABELS = [
    '.onb-label', '.onb-label > span', '.r366-gig-label', '.r366-gig-kicker', '.sd-fact > span', '#oot-show .sv-grid span', '#oot-show .sv-sec > span',
    '.gc-kicker', '.sp-dest-label', '#si-edit-label', '#eex > div:first-child', '#evm .mo > div:not([class]):not([id])', '.si-flabel',
    '.gd-q-txt small', '#pf .pay-field-label', '#pay-balances .pb-title', '.oot-pay-sheet th', '.hlp-section-title',
    '.onb-brand', '.songs-sheet-title', '.ov .mot', '.fr .fr-side small', '.fr .fr-yours small', '#sc-pay .fcl', '#sc-pay .sh span'
  ];
  var caseCss = [
    R + ':is(' + LABELS.join(', ') + '){text-transform:none !important;letter-spacing:.02em !important;}'
  ];

  // The keyboard. index.html's viewport asks Android to make room for the keyboard (interactive-widget=resizes-content)
  // instead of sliding the whole page up under it, which is what pushed a sheet's title bar off the top of the screen.
  // The screen gets shorter; the tab's body or the sheet scrolls the field into view. While the keyboard is up the
  // bottom tab bar steps aside so the field has the room (body.oot-kb).
  var kb = [
    'body.oot-kb #tabs{display:none !important;}'
  ];

  var css = tabs.concat(sheets, caseCss, kb).join('\n');

  var tallest = 0, lastH = window.innerHeight || 0;
  function editable(e) { return !!e && (e.isContentEditable || /^(TEXTAREA|SELECT)$/.test(e.tagName) || (e.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|range|color|file|image|reset|hidden)$/i.test(e.type || ''))); }
  function kbCheck() {
    var h = window.innerHeight || 0;
    if (!editable(document.activeElement)) tallest = h; else if (h > tallest) tallest = h;   // the screen's height without a keyboard (follows rotation)
    var up = editable(document.activeElement) && tallest > 0 && h < tallest * 0.8;
    if (document.body) document.body.classList.toggle('oot-kb', up);
    // The screen just got shorter under a field: bring the field into view in its own sheet or tab body (above the
    // keyboard, below the pinned title bar: scroll-padding), as Chrome does on a phone; desktop-size windows don't.
    if (up && h < lastH) { try { document.activeElement.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) {} }
    lastH = h;
  }
  window.addEventListener('resize', kbCheck);
  document.addEventListener('focusin', function () { setTimeout(kbCheck, 0); });
  document.addEventListener('focusout', function () { setTimeout(kbCheck, 60); });

  // The ⋮ menus draw their × as the sheet's first child, positioned over the title: it goes into the title row so the
  // pinned row carries it (the button, its classes and its handler are the same element).
  function adoptX(root) {
    if (!root || root.nodeType !== 1) return;
    var list = root.matches && root.matches('.oot-action-sheet') ? [root] : root.querySelectorAll ? root.querySelectorAll('.oot-action-sheet') : [];
    for (var i = 0; i < list.length; i++) {
      var x = list[i].querySelector(':scope > .songs-sheet-x'), head = list[i].querySelector(':scope > .songs-sheet-head');
      if (x && head) head.appendChild(x);
    }
  }
  function injectCss() {
    if (document.getElementById('oot-fixed-heads-css')) return;
    var st = document.createElement('style'); st.id = 'oot-fixed-heads-css'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }
  // More below: one class on a ⋮ menu while rows are hidden under its bottom edge. Kept current by one capture-phase
  // scroll listener for every sheet, a ResizeObserver per open sheet (opening, fonts, rotating the phone) and the
  // MutationObserver below (rows added or taken away while it is open). Nothing is wired per sheet.
  var ro = null;
  try { if (window.ResizeObserver) ro = new ResizeObserver(function (es) { for (var i = 0; i < es.length; i++) moreBelow(es[i].target); }); } catch (e) {}
  function moreBelow(sh) {
    if (!sh || !sh.isConnected) { if (ro && sh) ro.unobserve(sh); return; }
    var oy = getComputedStyle(sh).overflowY;
    var more = (oy === 'auto' || oy === 'scroll') && sh.scrollHeight - sh.clientHeight - sh.scrollTop > 4;
    if (sh.classList.contains('oot-more-below') !== more) sh.classList.toggle('oot-more-below', more);
  }
  var pending = false;
  function moreBelowAll() {
    if (pending) return; pending = true;
    requestAnimationFrame(function () { pending = false; var l = document.querySelectorAll('.oot-action-sheet'); for (var i = 0; i < l.length; i++) moreBelow(l[i]); });
  }
  function watchSheets(root) {
    if (!root || root.nodeType !== 1) return;
    var list = root.matches && root.matches('.oot-action-sheet') ? [root] : root.querySelectorAll ? root.querySelectorAll('.oot-action-sheet') : [];
    for (var i = 0; i < list.length; i++) { if (ro) ro.observe(list[i]); }
    if (list.length) moreBelowAll();
  }
  document.addEventListener('scroll', function (e) { var t = e.target; if (t && t.nodeType === 1 && t.classList.contains('oot-action-sheet')) moreBelow(t); }, { capture: true, passive: true });
  window.addEventListener('resize', moreBelowAll);

  injectCss();
  adoptX(document.body);
  watchSheets(document.body);
  try {
    new MutationObserver(function (muts) {
      var inSheet = false;
      for (var i = 0; i < muts.length; i++) {
        for (var j = 0; j < muts[i].addedNodes.length; j++) { adoptX(muts[i].addedNodes[j]); watchSheets(muts[i].addedNodes[j]); }
        var t = muts[i].target;
        if (!inSheet && t && t.nodeType === 1 && t.closest && t.closest('.oot-action-sheet')) inSheet = true;
      }
      if (inSheet) moreBelowAll();
    }).observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}
  window._ootFixedHeads = { css: css, labels: LABELS, moreBelow: moreBelow };
})();
