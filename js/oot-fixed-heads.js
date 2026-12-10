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
    R + '.oot-action-sheet > .songs-sheet-head{position:sticky !important;top:-12px !important;z-index:5 !important;background:var(--sh-bg, #1d3d73) !important;' +
      'margin:-12px -12px 0 !important;padding:12px 64px 10px 12px !important;border-radius:20px 20px 0 0 !important;}',
    R + '.oot-action-sheet > .songs-sheet-head > .songs-sheet-x{position:absolute !important;top:12px !important;right:12px !important;left:auto !important;bottom:auto !important;z-index:2 !important;}',
    // A field the keyboard brings into view lands below the pinned bar, not under it.
    R + ':is(.oot-sheet-card, .ov > .mo, .oot-action-sheet, #oot-show){scroll-padding-top:76px;scroll-padding-bottom:16px;}'
  ];

  // Sentence case: the shared label classes show the words as written. Weight, size and colour stay as they were.
  var LABELS = [
    '.onb-label', '.onb-label > span', '.r366-gig-label', '.r366-gig-kicker', '.sd-fact > span', '#oot-show .sv-grid span', '#oot-show .sv-sec > span',
    '.gc-kicker', '.sp-dest-label', '#si-edit-label', '#eex > div:first-child', '#evm .mo > div:not([class]):not([id])', '.si-flabel',
    '.gd-q-txt small', '#sc-pay #pf .pay-field-label', '#pay-balances .pb-title', '.oot-pay-sheet th', '.hlp-section-title',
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
  injectCss();
  adoptX(document.body);
  try {
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) for (var j = 0; j < muts[i].addedNodes.length; j++) adoptX(muts[i].addedNodes[j]);
    }).observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) {}
  window._ootFixedHeads = { css: css, labels: LABELS };
})();
