/**
 * HOME-CROWDED (Dec 12, the bandleader: "go ahead and follow your advice"): when Home has two or more of the small
 * "something needs you" notices at once, they fold into one row, "NEEDS YOU · N", above the band photo. Tapping it opens
 * a short list; each line does exactly what its own notice does (the notice's own button is clicked).
 *
 * The notices it folds (each still drawn by its own code, only hidden while folded):
 *   #oot-home-notices        NEEDS MY ATTENTION (gig or rehearsal changed or canceled, pay items)   index.html
 *   #oot-cal-stale           CHANGED SINCE YOUR CALENDAR FILE                                         index.html
 *   #home-proposal-micro-cue "N rehearsal response(s) needed" (over the logo)                         oot_home_cue_renderer.js
 *                            (not while Home's REHEARSAL VOTE row asks for the same vote: HOME-VOTE-TWICE, Dec 25)
 *   #home-suggestion-notice  "N song suggestion(s) need your vote / to review"                        index.html
 *   #home-leaver-notice      "<name> is no longer in <band>" (leaders only, LEAVER-NOTICE Dec 21)     index.html
 * One notice on its own shows as before. Private bands only (body.oot-band-mode).
 */
(function () {
  var SRC = [
    { id: 'oot-home-notices', kind: 'Needs my attention', text: function (el) { var s = el.querySelector(':scope > span'); return s ? s.textContent : ''; } },
    { id: 'oot-cal-stale', kind: 'Your calendar file', text: function (el) { var s = el.querySelector('span'); return s ? s.textContent : ''; } },
    { id: 'home-proposal-micro-cue', kind: 'Rehearsal dates', text: function (el) { return el.textContent; } },
    { id: 'home-suggestion-notice', kind: 'Song suggestions', text: function (el) { var t = document.getElementById('home-suggestion-notice-text'); return t ? t.textContent : el.textContent; } },
    { id: 'home-verify-notice', kind: 'Your account', text: function (el) { var t = document.getElementById('home-verify-notice-text'); return t ? t.textContent : el.textContent; } },   // EMAIL-VERIFY (Dec 21)
    { id: 'home-leaver-notice', kind: 'Band members', text: function (el) { var t = document.getElementById('home-leaver-notice-text'); return t ? t.textContent : el.textContent; } }   // LEAVER-NOTICE (Dec 21)
  ];
  function clean(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  /** How many things one notice stands for: "· 3" in its heading, or the number it starts with; 1 otherwise. */
  function countOf(el) {
    var c = el.querySelector('.oot-count');   // ATTN-RED: the red count, where the notice has one
    if (c && /^\d+$/.test(clean(c.textContent))) return Math.max(1, parseInt(clean(c.textContent), 10));
    var t = clean(el.textContent), m = t.match(/·\s*(\d+)/) || t.match(/^\D{0,3}(\d+)\s/);
    return m ? Math.max(1, parseInt(m[1], 10)) : 1;
  }
  /** The notices showing now (their own code decides; folding only hides them with a body class). */
  function shown() {
    return SRC.map(function (s) {
      var el = document.getElementById(s.id);
      if (!el || el.hidden || el.style.display === 'none' || !clean(el.textContent)) return null;
      // RECEIPT-NOT-RED (Dec 27): a card of news only ("Pat marked you paid", NEW ON PAY) waits for nobody: it stays
      // its own card and isn't counted in NEEDS YOU.
      if (s.id === 'oot-home-notices' && el.hasAttribute('data-info')) return null;
      // HOME-VOTE-TWICE: the rehearsal cue steps aside while Home's REHEARSAL VOTE row asks for the same vote.
      if (s.id === 'home-proposal-micro-cue' && document.body.classList.contains('oot-vote-cue-aside')) return null;
      return { src: s, el: el, n: countOf(el), text: clean(s.text(el)) };
    }).filter(Boolean);
  }
  function on() { return document.body && document.body.classList.contains('oot-band-mode'); }

  var css =
    'body.oot-vote-cue-aside #home-proposal-micro-cue{display:none !important;}' +
    'body.oot-needs-fold #oot-home-notices:not([data-info]),body.oot-needs-fold #oot-cal-stale,body.oot-needs-fold #home-suggestion-notice,body.oot-needs-fold #home-leaver-notice,body.oot-needs-fold #home-verify-notice,body.oot-needs-fold #home-proposal-micro-cue{display:none !important;}' +
    '#oot-home-needs{display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;margin:2px 0;padding:9px 12px;border-radius:12px;border:1px solid #f5c518;background:linear-gradient(135deg,#3a2a06,#0a1628);color:#fff;text-align:left;cursor:pointer;font-family:"Exo 2",sans-serif;font-size:13px;}' +
    '#oot-home-needs .nd-tx{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px;}' +
    '#oot-home-needs b{font-family:"Russo One",sans-serif;font-size:10.5px;letter-spacing:1px;color:#f5c518;}' +
    '#oot-home-needs .nd-one{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '#oot-home-needs .nd-sub{font-size:11.5px;color:#b8c7e0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}' +
    '#oot-home-needs .nd-chev{flex:0 0 auto;font-size:20px;color:#f5c518;}' +
    'body.light #oot-home-needs{background:#fff6d6 !important;color:#3d2c00 !important;border-color:#c99a00 !important;}' +
    'body.light #oot-home-needs b,body.light #oot-home-needs .nd-chev{color:#8a6200 !important;-webkit-text-fill-color:#8a6200 !important;}' +
    'body.light #oot-home-needs .nd-one{color:#3d2c00 !important;-webkit-text-fill-color:#3d2c00 !important;}' +
    'body.light #oot-home-needs .nd-sub{color:#4a5a78 !important;-webkit-text-fill-color:#4a5a78 !important;}' +
    '#oot-needs-sheet .nd-list{display:flex;flex-direction:column;gap:8px;margin-top:10px;}' +
    '#oot-needs-sheet .nd-item{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;box-sizing:border-box;padding:9px 12px;border-radius:12px;border:1px solid rgba(245,197,24,.55);background:rgba(245,197,24,.08);color:inherit;text-align:left;cursor:pointer;font:500 14px/1.3 "Exo 2",sans-serif;}' +
    '#oot-needs-sheet .nd-item small{display:block;font:400 10.5px/1.3 "Russo One",sans-serif;letter-spacing:1px;text-transform:uppercase;color:#f5c518;margin-bottom:2px;}' +
    '#oot-needs-sheet .nd-item span{flex:1 1 auto;min-width:0;}' +
    '#oot-needs-sheet .nd-item i{font-style:normal;font-size:18px;color:#f5c518;}' +
    'body.light #oot-needs-sheet .nd-item{background:#fffbea;border-color:#c99a00;color:#1a2a4a;}' +
    'body.light #oot-needs-sheet .nd-item small,body.light #oot-needs-sheet .nd-item i{color:#8a6200;}';

  function inject() {
    if (document.getElementById('oot-home-needs-style')) return;
    var st = document.createElement('style'); st.id = 'oot-home-needs-style'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  function openSheet() {
    var items = shown(); if (!items.length) return;
    var old = document.getElementById('oot-needs-sheet'); if (old) old.remove();
    var ov = document.createElement('div'); ov.id = 'oot-needs-sheet'; ov.className = 'oot-sheet-ov';
    var close = typeof window._ootCloseBtn === 'function' ? window._ootCloseBtn('nd-close') : '<button type="button" class="oot-x oot-close nd-close" aria-label="Close">×</button>';
    ov.innerHTML = '<div class="onb-card oot-sheet-card" role="dialog" aria-label="Needs you"><div style="display:flex;align-items:center;gap:8px"><div class="onb-brand" style="flex:1;margin:0">Needs you</div>' + close + '</div>' +
      '<div class="nd-list">' + items.map(function (it, i) {
        return '<button type="button" class="nd-item" data-i="' + i + '"><span><small>' + esc(it.src.kind) + '</small>' + esc(it.text) + '</span><i aria-hidden="true">›</i></button>';
      }).join('') + '</div></div>';
    document.body.appendChild(ov);
    ov.querySelector('.nd-close').onclick = function () { ov.remove(); };
    ov.onclick = function (e) { if (e.target === ov) ov.remove(); };
    Array.prototype.forEach.call(ov.querySelectorAll('.nd-item'), function (b) {
      b.onclick = function () { var it = items[+b.getAttribute('data-i')]; ov.remove(); try { it.el.click(); } catch (e) {} };
    });
  }

  function render() {
    var row = document.getElementById('home-social-row');
    var mine = document.getElementById('oot-home-needs');
    var items = on() && row && row.parentNode ? shown() : [];
    var fold = items.length >= 2;
    document.body.classList.toggle('oot-needs-fold', fold);
    if (!fold) { if (mine) mine.remove(); return; }
    if (!mine) { mine = document.createElement('button'); mine.type = 'button'; mine.id = 'oot-home-needs'; mine.onclick = openSheet; }
    if (mine.nextSibling !== row || mine.parentNode !== row.parentNode) row.parentNode.insertBefore(mine, row);
    var total = items.reduce(function (a, it) { return a + it.n; }, 0);
    var rest = items.slice(1).map(function (it) { return it.src.kind.toLowerCase(); });
    var html = '<span class="nd-tx"><b>NEEDS YOU <span class="oot-count" style="margin-left:2px">' + total + '</span></b><span class="nd-one">' + esc(items[0].text) + '</span>' +
      '<span class="nd-sub">Also: ' + esc(rest.join(', ')) + '</span></span><span class="nd-chev" aria-hidden="true">›</span>';
    if (mine.innerHTML !== html) mine.innerHTML = html;
    var label = 'Needs you, ' + total + ': ' + items.map(function (it) { return it.text; }).join('; ');
    if (mine.getAttribute('aria-label') !== label) mine.setAttribute('aria-label', label);
    var sheet = document.getElementById('oot-needs-sheet'); if (sheet && !items.length) sheet.remove();
  }

  var queued = false;
  function soon() { if (queued) return; queued = true; setTimeout(function () { queued = false; try { render(); } catch (e) {} }, 60); }
  function watch() {
    inject();
    var sc = document.getElementById('sc-home');
    if (!sc) { setTimeout(watch, 300); return; }
    new MutationObserver(function (muts) {
      // Our own row changing is not news.
      if (muts.every(function (m) { var t = m.target; return t && t.closest && t.closest('#oot-home-needs'); })) return;
      soon();
    }).observe(sc, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'style', 'data-info'] });
    new MutationObserver(soon).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    soon();
  }
  window._ootHomeNeeds = { render: render, shown: shown, open: openSheet };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();
