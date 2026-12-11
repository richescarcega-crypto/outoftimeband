/* Out of Time — MENU-CONSISTENCY (Dec 11): the Calendar key opens as the standard ⋮ sheet.
 * It was a small dropdown under the key (a navy box of pills with spaced-out capitals), unlike every other menu.
 * The key's own panel (#cal-legend-panel, built and filled by index.html) is moved into
 * .oot-action-backdrop > .oot-action-sheet#cal-key-sheet while it is open (.cal-legend-open) and put back when it
 * closes, so everything that fills or reads it keeps working. ×, a tap on the backdrop, or the key again close it
 * (closeCalLegend). Look: css/oot-menu-consistency.css section 7 and css/oot-sheets.css section 13. */
(function () {
  'use strict';
  var home = null, next = null;
  function panel() { return document.getElementById('cal-legend-panel'); }
  function close() { try { if (typeof closeCalLegend === 'function') closeCalLegend(); } catch (e) {} sync(); }
  function sync() {
    var p = panel(); if (!p) return;
    var open = p.classList.contains('cal-legend-open');
    var wrap = document.getElementById('cal-key-backdrop');
    if (open && !wrap) {
      home = p.parentNode; next = p.nextSibling;
      wrap = document.createElement('div'); wrap.id = 'cal-key-backdrop'; wrap.className = 'oot-action-backdrop';
      var sheet = document.createElement('div'); sheet.id = 'cal-key-sheet'; sheet.className = 'oot-action-sheet';
      sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Calendar key');
      sheet.innerHTML = '<button type="button" class="songs-sheet-x" aria-label="Close calendar key">×</button>' +
        '<div class="songs-sheet-head"><div style="flex:1;min-width:0;"><div class="songs-sheet-title">Calendar key</div>' +
        '<div class="songs-sheet-sub">What each mark on the calendar means</div></div></div>';
      sheet.querySelector('.songs-sheet-x').onclick = function (e) { e.stopPropagation(); close(); };
      wrap.onclick = function (e) { if (e.target === wrap) close(); };
      // Taps inside the sheet stay in it (index.html closes the key on a tap outside the panel).
      ['click', 'pointerup', 'touchend', 'mousedown', 'pointerdown'].forEach(function (t) { sheet.addEventListener(t, function (e) { if (!e.target.closest('.songs-sheet-x')) e.stopPropagation(); }); });
      sheet.appendChild(p);
      wrap.appendChild(sheet);
      document.body.appendChild(wrap);
      ['position', 'top', 'left', 'right', 'width', 'z-index'].forEach(function (k) { p.style.removeProperty(k); });
    } else if (!open && wrap) {
      if (home) home.insertBefore(p, next && next.parentNode === home ? next : null);
      wrap.remove();
    }
  }
  function watch() {
    var p = panel(); if (!p) { setTimeout(watch, 500); return; }
    new MutationObserver(sync).observe(p, { attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  window._ootCalKeySync = sync;
})();
