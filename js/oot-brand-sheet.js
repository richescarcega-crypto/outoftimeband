/**
 * OOT_BRAND_SHEET — the Band logo and Band photo sheets (MEDIA-SHEET-SIMPLE, the bandleader approved Dec 26: "much
 * simpler and much easier to understand", then "Just add the adjustment icon now").
 *
 * Each sheet is one large preview in Home's own shape, one Zoom slider and a footer pair: Change picture · Save.
 *
 *   Band logo   The preview is Home's logo panel. Zoom (Smaller → Bigger) is the logo's size on Home (branding.logo.place.s,
 *               the old "Size on Home"); drag moves it (place.x, place.y). The picture's own crop (crops.logo) is kept
 *               as saved, so a logo framed before this change looks the same. A round logo on a white or checkerboard
 *               square is cut to a circle silently (the existing detection); Change picture → Undo round cut-out takes
 *               it back. The small top-bar icon follows the Home crop, unless Change picture → Adjust small icon frames
 *               it on its own (a round crop; Match Home again goes back).
 *   Band photo  The preview is Home's photo panel on this phone. A new photo opens WHOLE (the smallest zoom, over its
 *               soft blurred copy: PHOTO-ZOOM-FROM-WHOLE). Zoom (Whole photo → Close-up) grows it until it fills the
 *               frame, then crops further. Saved as crops.home {x, y, w, h, aspect, fit, zoom, cx, cy, wz: 1}: below
 *               the fill point fit is true and the rectangle is the part that shows (js/oot-media.js renderSlot keeps
 *               it, and Home shows it whole over the blur); from the fill point it is the usual Home-shaped crop.
 *               Framings saved before (fit: whole photo; fill: zoom ≥ 1) open as they were.
 *
 * Change picture opens a short menu: the three ways to add a picture (js/oot-photo-choices.js), the band's saved
 * pictures, and per sheet the extras (logo: the band's original logo, Undo round cut-out, Adjust small icon; photo:
 * Photo credit). The rights line sits at the menu's foot.
 *
 * Touch (PHOTO-SCROLL-TRAP): the sheet is sized to fit the screen, so the preview takes every drag. When a short
 * screen or large text makes the sheet scroll, the preview lets vertical swipes scroll it (touch-action: pan-y) and
 * moves the picture with sideways drags and pinches.
 * Opening (REFRAME-LAG): the sheet shows at once with the saved picture as Home shows it; its original loads behind.
 *
 * The pure framing sums are exported for the unit tests (test/brand-sheet.unit.test.mjs).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_BRAND_SHEET = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var PHOTO_MAX = 4;                 // Close-up: four times the zoom that fills the frame
  var LOGO_MIN = 0.25, LOGO_MAX = 2.5; // the logo's width on Home, as a share of the panel's width
  var ICON_MAX = 4;
  var STEPS = 1000;

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  /** The largest centred crop with the frame's shape (what fills the frame), as shares of the image. */
  function coverCrop(A, iw, ih) {
    var ia = iw / ih;
    if (ia > A) return { w: A / ia, h: 1 };
    return { w: 1, h: ia / A };
  }
  /** The smallest photo zoom: the whole photo inside the frame (1 when the photo has the frame's shape). */
  function photoMinZoom(A, iw, ih) { var b = coverCrop(A, iw, ih); return Math.min(1, b.w, b.h); }
  /** Zoom 1 fills the frame; below it the whole of one side shows. Returns the part of the photo that shows. */
  function photoCrop(A, iw, ih, z, cx, cy) {
    var b = coverCrop(A, iw, ih);
    var w = Math.min(1, b.w / z), h = Math.min(1, b.h / z);
    cx = cx == null ? 0.5 : cx; cy = cy == null ? 0.5 : cy;
    return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w: w, h: h };
  }
  /** Whether a zoom shows the photo whole over its blur (below the fill point). */
  function photoIsWhole(z) { return z < 0.999; }
  function snapZoom(z, lo) { if (Math.abs(z - 1) < 0.012 && lo < 0.999) return 1; return z; }
  /** What is saved for Home: the rectangle, and how to show it again. At the Whole photo end it is saved as the whole
   *  photo (fit) even when the photo has this phone's shape, so a phone with a taller or wider Home shows it whole too
   *  (over its blur) rather than cutting its sides. */
  function photoRecord(A, iw, ih, z, cx, cy) {
    var c = photoCrop(A, iw, ih, z, cx, cy);
    c.aspect = A; c.fit = photoIsWhole(z) || z <= photoMinZoom(A, iw, ih) * 1.002; c.zoom = Math.round(z * 10000) / 10000; c.cx = cx; c.cy = cy; c.wz = 1;
    return c;
  }
  /** The zoom a saved framing opens at: new framings carry it; an old whole-photo framing is the whole photo; an old
   *  fill framing kept its zoom (1 and up). */
  function photoZoomFromRecord(c, A, iw, ih) {
    var lo = photoMinZoom(A, iw, ih);
    if (!c) return lo;
    if (c.wz && c.zoom) return clamp(Number(c.zoom), lo, PHOTO_MAX);
    if (c.fit) return lo;
    return clamp(Number(c.zoom) || 1, Math.max(1, lo), PHOTO_MAX);
  }
  /** Slider position (0–1000) ↔ zoom, on a log scale so each step feels the same. */
  function sliderToZoom(v, lo, hi) { return hi <= lo ? lo : lo * Math.pow(hi / lo, clamp(Number(v) || 0, 0, STEPS) / STEPS); }
  function zoomToSlider(z, lo, hi) { return hi <= lo ? 0 : Math.round(clamp(STEPS * Math.log(z / lo) / Math.log(hi / lo), 0, STEPS)); }

  var api = { coverCrop: coverCrop, photoMinZoom: photoMinZoom, photoCrop: photoCrop, photoIsWhole: photoIsWhole, photoRecord: photoRecord,
    photoZoomFromRecord: photoZoomFromRecord, sliderToZoom: sliderToZoom, zoomToSlider: zoomToSlider, PHOTO_MAX: PHOTO_MAX, LOGO_MIN: LOGO_MIN, LOGO_MAX: LOGO_MAX };
  if (typeof document === 'undefined') return api;

  // ── Looks ──────────────────────────────────────────────────────────────────────────────────────────────────────
  var R = ':root:not(#_1):not(#_2):not(#_3):not(#_4):not(#_5):not(#_6):not(#_7):not(#_8):not(#_9):not(#_10):not(#_11):not(#_12) ';
  var C = R + '#oot-media[data-v2] ';
  var CSS = [
    C + '.med2-card{display:flex !important;flex-direction:column !important;overflow:hidden !important;max-height:calc(100dvh - 24px) !important;padding:16px 18px 0 !important;position:relative !important;}',
    C + '.med2-card > .med2-head{border-bottom:0 !important;padding-bottom:0 !important;margin-bottom:12px !important;position:relative !important;top:auto !important;flex:0 0 auto;}',
    C + '.med2-view{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:2px 0 4px;}',
    C + '.med2-view[hidden]{display:none !important;}',
    C + '.med2-frame{position:relative;margin:0 auto;border-radius:20px;overflow:hidden;border:2px solid var(--sh-line-strong,rgba(255,255,255,.4));background:#0a1028;box-shadow:0 8px 24px rgba(0,0,0,.35);box-sizing:content-box;touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;}',
    C + '.med2-frame.med2-grab{cursor:grabbing;}',
    C + '.med2-frame canvas.med-preview{position:absolute;inset:0;width:100% !important;height:100% !important;max-height:none !important;max-width:none !important;display:block;margin:0;}',
    C + '.med2-hero{position:absolute;left:0;top:0;transform-origin:0 0;overflow:hidden;pointer-events:none;}',
    C + '.med2-lbd{position:absolute;inset:-24px;background-size:cover;background-position:center;filter:blur(14px) saturate(1.06) brightness(.78);opacity:.98;}',
    C + '.med2-limg{position:absolute;z-index:1;height:auto;max-width:none;max-height:none;transform:translate(-50%,-50%);display:block;}',
    C + '.med2-tag{position:absolute;left:0;right:0;z-index:2;padding:0 10px;text-align:center;font-family:"Russo One",sans-serif;font-size:10px;font-style:italic;letter-spacing:1.5px;color:#f5c518;text-shadow:0 1px 3px rgba(0,0,0,.78),0 0 5px rgba(0,0,0,.45);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    C + '.med2-chip{position:absolute;z-index:4;display:inline-flex;align-items:center;white-space:nowrap;font:700 13px/1 "Exo 2",system-ui,sans-serif;color:#fff !important;-webkit-text-fill-color:#fff !important;background:rgba(0,0,0,.62) !important;border-radius:12px;padding:6px 11px;pointer-events:none;}',
    C + '.med2-hint{left:50%;bottom:12px;transform:translateX(-50%);}',
    C + 'button.med2-whole{right:10px;top:10px;min-height:36px;padding:0 13px;border-radius:18px;border:1px solid rgba(255,255,255,.45) !important;pointer-events:auto;cursor:pointer;font-weight:800;font-size:14px;margin:0;width:auto;}',
    C + '.med2-chip[hidden]{display:none !important;}',
    C + 'button.med2-empty{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);margin:0 !important;width:auto !important;height:auto;max-width:80%;white-space:nowrap;min-height:48px;padding:12px 20px;border-radius:24px;display:flex;align-items:center;justify-content:center;gap:8px;' +
      'background:rgba(255,255,255,.1) !important;border:2px dashed rgba(255,255,255,.55) !important;color:#fff !important;-webkit-text-fill-color:#fff !important;font:800 16px "Exo 2",system-ui,sans-serif;cursor:pointer;z-index:3;}',
    C + '.med2-empty[hidden]{display:none !important;}',
    C + '.med2-zoomrow{display:flex;align-items:center;gap:12px;margin:14px 2px 0;}',
    C + '.med2-zl{font:800 15px "Exo 2",system-ui,sans-serif;color:var(--sh-value,#fff) !important;-webkit-text-fill-color:var(--sh-value,#fff) !important;margin:0 !important;min-width:44px;}',
    C + 'input.med2-range{flex:1;min-width:0;height:44px;margin:0;background:transparent;-webkit-appearance:none;appearance:none;--v:0%;cursor:pointer;touch-action:pan-y;}',
    C + 'input.med2-range:disabled{opacity:.45;cursor:default;}',
    C + 'input.med2-range::-webkit-slider-runnable-track{height:6px;border-radius:3px;background:linear-gradient(90deg,var(--sh-primary-bg,#f5c518) var(--v),var(--sh-line-strong,rgba(255,255,255,.35)) var(--v));}',
    C + 'input.med2-range::-moz-range-track{height:6px;border-radius:3px;background:linear-gradient(90deg,var(--sh-primary-bg,#f5c518) var(--v),var(--sh-line-strong,rgba(255,255,255,.35)) var(--v));}',
    C + 'input.med2-range::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;margin-top:-10px;border-radius:50%;background:#fff;border:0;box-shadow:0 1px 5px rgba(0,0,0,.45);}',
    C + 'input.med2-range::-moz-range-thumb{width:26px;height:26px;border-radius:50%;background:#fff;border:0;box-shadow:0 1px 5px rgba(0,0,0,.45);}',
    C + 'input.med2-range:focus-visible{outline:2px solid var(--sh-focus,#f5c518);outline-offset:2px;border-radius:8px;}',
    C + '.med2-ends{display:flex;justify-content:space-between;margin:-6px 0 0 58px;font:700 13.5px "Exo 2",system-ui,sans-serif;color:var(--sh-muted,#d8e4f8) !important;-webkit-text-fill-color:var(--sh-muted,#d8e4f8) !important;}',
    C + '.med2-msg{margin:10px 2px 0;font-size:14px;line-height:1.4;}',
    C + '.med2-msg[hidden]{display:none !important;}',
    C + '.med2-foot{flex:0 0 auto;display:flex;justify-content:center;align-items:center;gap:12px;padding:14px 18px calc(16px + env(safe-area-inset-bottom,0px));margin:10px -18px 0;border-top:1px solid var(--sh-line,rgba(255,255,255,.17));background:var(--sh-bg,#17439a);}',
    C + 'button.med2-btn{display:inline-flex !important;align-items:center;justify-content:center;width:auto !important;min-width:96px;height:46px;min-height:46px;margin:0 !important;padding:0 22px !important;border-radius:23px !important;font:800 16px "Exo 2",system-ui,sans-serif !important;cursor:pointer;flex:0 0 auto !important;' +
      'background:var(--sh-secondary-bg,transparent) !important;border:2px solid var(--sh-secondary-line,rgba(206,226,255,.82)) !important;color:var(--sh-secondary-ink,#e6f0ff) !important;-webkit-text-fill-color:var(--sh-secondary-ink,#e6f0ff) !important;box-shadow:none !important;}',
    C + 'button.med2-btn.med2-gold{background:var(--sh-primary-bg,#f5c518) !important;border-color:var(--sh-primary-bg,#f5c518) !important;color:var(--sh-primary-ink,#0b1a36) !important;-webkit-text-fill-color:var(--sh-primary-ink,#0b1a36) !important;}',
    C + 'button.med2-btn:disabled{opacity:.5 !important;cursor:default;}',
    C + 'button.med2-btn[hidden]{display:none !important;}',
    // Change picture: a short ⋮-style menu over the sheet, just above the footer.
    C + '.med2-scrim{position:absolute;inset:0;z-index:20;background:rgba(2,6,16,.45);}',
    C + '.med2-menu{position:absolute;left:18px;right:18px;z-index:21;max-height:calc(100% - 90px);overflow-y:auto;border-radius:16px;background:var(--sh-card,#1f51ab);border:1px solid var(--sh-edge,rgba(160,200,255,.35));box-shadow:0 12px 32px rgba(0,0,0,.55);padding:6px 0;}',
    C + '.med2-menu[hidden],' + C + '.med2-scrim[hidden]{display:none !important;}',
    C + '.med2-menu .pc-rows{display:block;margin:0;}',
    C + '.med2-menu :is(label.med2-mrow, button.med2-mrow){display:flex !important;flex-direction:column !important;align-items:flex-start !important;justify-content:center;width:100% !important;min-height:52px;margin:0 !important;padding:8px 18px !important;border:0 !important;border-radius:0 !important;' +
      'background:transparent !important;box-shadow:none !important;text-align:left !important;cursor:pointer;font:700 16px "Exo 2",system-ui,sans-serif !important;color:var(--sh-value,#fff) !important;-webkit-text-fill-color:var(--sh-value,#fff) !important;box-sizing:border-box;}',
    C + '.med2-menu .med2-mrow[hidden]{display:none !important;}',
    C + '.med2-menu :is(label.med2-mrow, button.med2-mrow) + :is(label.med2-mrow, button.med2-mrow, .pc-hint){border-top:1px solid var(--sh-line,rgba(255,255,255,.17)) !important;}',
    C + '.med2-menu .pc-rows + button.med2-mrow{border-top:1px solid var(--sh-line,rgba(255,255,255,.17)) !important;}',
    C + '.med2-menu :is(label.med2-mrow, button.med2-mrow):active{background:var(--sh-quiet-bg,rgba(255,255,255,.13)) !important;}',
    C + '.med2-menu .med-pick-t{font:700 16px "Exo 2",system-ui,sans-serif;}',
    C + '.med2-menu .med-pick-s{font:400 13px/1.35 "Exo 2",system-ui,sans-serif;color:var(--sh-muted,#d8e4f8) !important;-webkit-text-fill-color:var(--sh-muted,#d8e4f8) !important;margin-top:2px;}',
    C + '.med2-menu .pc-hint{margin:0 14px 6px !important;}',
    C + '.med2-menu .med2-rights{padding:10px 18px 6px;font-size:13px;line-height:1.4;color:var(--sh-muted,#d8e4f8) !important;-webkit-text-fill-color:var(--sh-muted,#d8e4f8) !important;border-top:1px solid var(--sh-line,rgba(255,255,255,.17));}',
    // Sub-views: band images, the credit, the small icon.
    C + '.med2-sub .med-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;}',
    C + '.med2-sub .med2-subnote{margin:0 0 10px;font-size:14px;line-height:1.4;}',
    C + '.med2-iconwrap{position:relative;width:min(240px,64vw);aspect-ratio:1;margin:4px auto 0;border-radius:16px;overflow:hidden;background:repeating-conic-gradient(#33416a 0 25%,#27325a 0 50%) 0 0/20px 20px;touch-action:none;cursor:grab;}',
    C + '.med2-iconwrap canvas{position:absolute;inset:0;width:100%;height:100%;display:block;}',
    C + '.med2-bar{display:flex;align-items:center;gap:10px;height:44px;margin:14px 0 0;padding:0 12px;border-radius:12px;background:#081428;color:#fff;font:400 15px "Russo One",Arial,sans-serif;overflow:hidden;white-space:nowrap;}',
    C + '.med2-bar canvas{width:28px;height:28px;flex:0 0 auto;display:block;}',
    C + '.med2-barcap{margin:6px 0 0;text-align:center;font-size:13px;}',
    C + 'button.med2-match{display:block;margin:10px auto 0 !important;width:auto !important;min-height:44px;padding:8px 12px !important;background:none !important;border:0 !important;box-shadow:none !important;font:700 15px "Exo 2",system-ui,sans-serif !important;text-decoration:underline;color:var(--sh-quiet-ink,#e6effc) !important;-webkit-text-fill-color:var(--sh-quiet-ink,#e6effc) !important;cursor:pointer;}',
    C + 'button.med2-match[hidden]{display:none !important;}',
    C + '.med2-credit-ro{font-size:15px;line-height:1.45;}',
    'body.light #oot-media[data-v2] .med2-bar{background:#081428;}'
  ].join('\n');
  function injectCss() {
    if (document.getElementById('oot-brand-sheet-css')) return;
    var st = document.createElement('style'); st.id = 'oot-brand-sheet-css'; st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  // ── Where things are on Home (measured when Home is on screen; kept for when the sheet opens from another tab) ──
  var lastHero = null;
  function heroGeom() {
    // A tablet's Home always shows the whole logo: the place chosen here is for phones, so it is shown as on a phone.
    if (window._ootTab && window._ootTab()) return { W: 386, H: 283, G: 6, K: 1, bgImage: 'linear-gradient(160deg,#2b8cf0 0%,#1258c9 55%,#0b3a8c 100%)', bgColor: '#0b3a8c' };
    try {
      var hero = document.querySelector('#sc-home .hero'), sc = document.getElementById('sc-home');
      if (hero && hero.clientWidth > 40 && hero.clientHeight > 40) {
        var cs = getComputedStyle(hero);
        var G = sc ? (parseFloat(sc.style.getPropertyValue('--oot-hero-grow')) || 0) : 0;
        var K = sc ? (parseFloat(sc.style.getPropertyValue('--oot-logo-k')) || 1) : 1;   // HOME-CROWDED: a busy Home shrinks the logo
        lastHero = { W: hero.clientWidth, H: hero.clientHeight, G: G, K: K, bgImage: cs.backgroundImage, bgColor: cs.backgroundColor };
      }
    } catch (e) {}
    return lastHero || { W: Math.max(300, (window.innerWidth || 390) - 4), H: 283, G: 6, K: 1, bgImage: 'linear-gradient(180deg,#2b8cf0,#0b3a8c)', bgColor: '#0b3a8c' };
  }
  function bandIdNow() { try { return String(window._ootBandIdNow()); } catch (e) { return ''; } }
  function esc(s) { return typeof window._ootE === 'function' ? window._ootE(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function toastMsg(text, o) { if (typeof window.toast === 'function') window.toast(text, o || {}); }
  function decoded(img) { return img && img.decode ? img.decode().then(function () { return img; }, function () { return img; }) : img; }

  /**
   * Open the Band logo ('logo') or Band photo ('home') sheet. opts.onSaved(assetId) after a save.
   */
  function open(slot, opts) {
    opts = opts || {};
    injectCss();
    var M = window.OOT_MEDIA, B = window._ootBrand || {}, br = B.branding || {};
    var isLogo = slot === 'logo';
    var cur = isLogo ? (br.logo && br.logo.assetId ? br.logo : null) : (br.homePhoto && br.homePhoto.assetId ? br.homePhoto : null);
    var curSrc = isLogo ? B.logoSrc : B.homeSrc;
    var hasCur = !!(cur && curSrc);
    var hg = heroGeom();
    var m = window._ootMedia = {
      slot: slot, kind: isLogo ? 'logo' : 'photo', bandId: bandIdNow(), img: null, source: null, onSaved: opts.onSaved || null, v2: true,
      dirty: false, busy: false,
      A: isLogo ? hg.W / hg.H : (typeof window._ootHomeFrameAspect === 'function' ? window._ootHomeFrameAspect() : 4 / 3),
      z: 1, cx: 0.5, cy: 0.5,                                   // photo
      frames: { logo: null, icon: null }, iconSeparate: false, autoCut: false, logoUrl: '', alpha: false,
      place: isLogo && cur && cur.place ? Object.assign({}, cur.place) : null, credit: ''
    };
    var ov = document.getElementById('oot-media');
    if (!ov) { ov = document.createElement('div'); ov.id = 'oot-media'; document.body.appendChild(ov); }
    ov.className = ''; ov.setAttribute('data-slot', slot); ov.setAttribute('data-v2', '1'); ov.style.visibility = ''; ov.style.opacity = ''; ov.removeAttribute('data-wait'); ov.removeAttribute('data-asset');
    if (hasCur) ov.setAttribute('data-has-cur', '1'); else ov.removeAttribute('data-has-cur');
    var title = isLogo ? 'Band logo' : 'Band photo';
    var ends = isLogo ? ['Smaller', 'Bigger'] : ['Whole photo', 'Close-up'];
    var oot = isLogo && typeof window._ootIsOutOfTimeBand === 'function' && window._ootIsOutOfTimeBand();
    var mrow = function (cls, ico, label) { return '<button type="button" class="med2-mrow ' + cls + '" role="menuitem"><span class="med-pick-t">' + ico + ' ' + esc(label) + '</span></button>'; };
    ov.innerHTML = '<div class="onb-card oot-sheet-card med2-card" role="dialog" aria-modal="true" aria-label="' + title + '">' +
      '<div class="med2-head"><div class="onb-brand" style="flex:1;margin:0">' + title + '</div>' + (typeof window._ootCloseBtn === 'function' ? window._ootCloseBtn('inv-close med-close') : '<button type="button" class="med-close" aria-label="Close">×</button>') + '</div>' +
      '<div class="med2-view med2-main">' +
        '<div class="med2-frame" aria-label="' + (isLogo ? 'Logo preview: drag to move' : 'Photo preview: drag to move') + '">' +
          (isLogo ? '<div class="med2-hero"><div class="med2-lbd" hidden></div><img class="med2-limg" alt="" hidden><div class="med2-tag" hidden></div></div>' : '<canvas class="med-preview"></canvas>') +
          '<button type="button" class="med2-empty"' + (hasCur ? ' hidden' : '') + '>＋ ' + (isLogo ? 'Add your logo' : 'Add a band photo') + '</button>' +
          '<span class="med2-chip med2-hint" aria-live="polite" hidden></span>' +
          (isLogo ? '' : '<button type="button" class="med2-chip med2-whole" hidden>Whole photo</button>') +
        '</div>' +
        '<div class="med2-zoomrow"><label class="med2-zl" for="med2-zoom-' + slot + '">Zoom</label><input id="med2-zoom-' + slot + '" type="range" class="med2-range med-zoom" min="0" max="' + STEPS + '" step="1" value="0" disabled aria-valuetext=""></div>' +
        '<div class="med2-ends" aria-hidden="true"><span>' + ends[0] + '</span><span>' + ends[1] + '</span></div>' +
        '<div class="onb-error med-error med2-msg" role="alert" hidden></div><div class="onb-muted med-help-format med2-msg" hidden></div><div class="onb-muted med-lowres med2-msg" role="status" hidden></div>' +
      '</div>' +
      '<div class="med2-view med2-sub" hidden></div>' +
      '<div class="med2-foot"><button type="button" class="med2-btn med2-change" aria-haspopup="menu">' + (hasCur ? 'Change photo' : 'Add photo') + '</button><button type="button" class="med2-btn med2-gold med-save" disabled>Save</button></div>' +
      '<div class="med2-scrim" hidden></div>' +
      '<div class="med2-menu" role="menu" aria-label="Change photo" hidden>' +
        window.OOT_PHOTO_CHOICES.html({ rowClass: 'med-pick-row', labelClass: 'med2-mrow', chooseClass: 'med-file med-file-any', capture: 'environment', order: ['camera', 'choose', 'recent'],
          titles: { camera: '📷 Take a photo', choose: '🖼️ Choose from phone', recent: '⚡ Recent photos' }, subsFor: ['choose'] }) +
        (isLogo ? mrow('med2-m-library med-logo-library', '🗂️', 'Band logos saved before') : mrow('med2-m-library med-library', '🗂️', 'Band images')) +
        (oot ? mrow('med2-m-original med-oot-original', '⭐', 'Out of Time\'s original logo') : '') +
        (isLogo ? mrow('med2-m-uncut', '↺', 'Undo round cut-out') + mrow('med2-m-icon', '◎', 'Adjust small icon') : mrow('med2-m-credit', '✎', 'Photo credit')) +
        '<div class="med2-rights">Use photos the band is allowed to share, like your own or artwork made for you.</div>' +
      '</div>' +
    '</div>';
    ov.style.display = 'flex';
    ov.removeAttribute('data-touched');
    ov.onpointerdown = ov.onchange = ov.oninput = function () { ov.setAttribute('data-touched', '1'); };

    var q = function (s) { return ov.querySelector(s); };
    var card = q('.med2-card'), main = q('.med2-main'), sub = q('.med2-sub'), frame = q('.med2-frame'), zoom = q('.med-zoom');
    var hint = q('.med2-hint'), whole = q('.med2-whole'), empty = q('.med2-empty'), save = q('.med-save'), change = q('.med2-change');
    var menu = q('.med2-menu'), scrim = q('.med2-scrim'), foot = q('.med2-foot');
    var err = q('.med-error'), fmt = q('.med-help-format'), lowres = q('.med-lowres');
    var view = 'main', choices = null, alive = true, ro = null;

    var close = function () {
      alive = false; ov.remove(); if (window._ootMedia === m) window._ootMedia = null;
      if (choices) choices.stop();
      if (ro) ro.disconnect(); window.removeEventListener('resize', layout);
    };
    // PHOTO-DISCARD (Dec 28): the X, the phone's Back (which taps it) and a tap outside ask first when something the
    // leader changed isn't saved. A cut-out the sheet made by itself on opening is not their change.
    var askClose = function () {
      if (!(m.edited && m.img && m.dirty) || m.busy || typeof window._ootDiscardPrompt !== 'function') return close();
      window._ootDiscardPrompt('You changed this ' + m.kind + ' but haven\'t saved it.').then(function (ok) { if (ok && alive) close(); });
    };
    q('.med-close').onclick = askClose;
    ov.onclick = function (e) { if (e.target === ov) askClose(); };

    var showErr = function (msg, help) { lowres.hidden = true; err.textContent = msg; err.hidden = false; fmt.textContent = help || ''; fmt.hidden = !help; layout(); };
    var clearErr = function () { err.hidden = true; fmt.hidden = true; };
    var setDirty = function () { m.dirty = true; m.edited = true; updateSave(); };
    var updateSave = function () { save.disabled = !(m.img && m.dirty) || m.busy; };

    // ── Sizing: the whole sheet fits the screen; the preview takes what is left, in Home's shape ──
    function layout() {
      if (!alive) return;
      if (view !== 'main') return;
      var avail = (window.innerHeight || 700) - 24;   // the overlay's 12 px padding above and below
      var A = m.A;
      var fh0 = frame.offsetHeight || 0;
      // Everything but the preview: the header and footer, and the rest of the body (zoom, its ends, any message).
      var other = (card.offsetHeight - main.clientHeight) + (main.scrollHeight - fh0);
      var maxW = Math.max(120, main.clientWidth - 8);
      var h = Math.min(maxW / A, Math.max(avail - other - 4, 150));   // 4: the frame's border
      var w = Math.min(maxW, h * A); h = w / A;
      w = Math.floor(w); h = Math.floor(h);
      if (frame.style.width !== w + 'px' || frame.style.height !== h + 'px') { frame.style.width = w + 'px'; frame.style.height = h + 'px'; }
      draw();
      // PHOTO-SCROLL-TRAP: the sheet scrolls only on a short screen or with large text; then vertical swipes that start
      // on the preview scroll it, and the picture moves with sideways drags and pinches.
      var scrolls = main.scrollHeight > main.clientHeight + 1;
      frame.style.touchAction = scrolls ? 'pan-y' : 'none';
      frame.setAttribute('data-scrolls', scrolls ? '1' : '0');
    }

    // ── Drawing ──
    var quick = null;   // the saved picture as Home shows it, while its original loads
    function draw() {
      if (isLogo) drawLogo(); else drawPhoto();
      chips();
    }
    function drawPhoto() {
      var cv = q('.med-preview'); if (!cv) return;
      var dpr = Math.min(3, window.devicePixelRatio || 1);
      var fw = parseFloat(frame.style.width) || frame.clientWidth, fh = parseFloat(frame.style.height) || frame.clientHeight;
      var W = Math.max(1, Math.round(fw * dpr)), H = Math.max(1, Math.round(fh * dpr));
      if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H;
      var x = cv.getContext('2d'); x.clearRect(0, 0, W, H);
      var row = document.getElementById('home-social-row'), homeW = row && row.clientWidth > 40 ? row.clientWidth : fw;
      var k = (fw / homeW) * dpr;   // Home's blur and spill, at the preview's scale
      var src, sx, sy, sw, sh, isWhole;
      if (m.img) {
        var iw = m.img.naturalWidth, ih = m.img.naturalHeight, c = photoCrop(m.A, iw, ih, m.z, m.cx, m.cy);
        src = m.img; sx = c.x * iw; sy = c.y * ih; sw = c.w * iw; sh = c.h * ih; isWhole = photoIsWhole(m.z);
      } else if (quick) {
        src = quick; sx = 0; sy = 0; sw = quick.naturalWidth; sh = quick.naturalHeight; isWhole = !!(cur && cur.fit);
      } else return;
      if (isWhole) {
        var spill = 24 * k, bw = W + spill * 2, bh = H + spill * 2, cov = Math.max(bw / sw, bh / sh);
        x.save(); try { x.filter = 'blur(' + (16 * k).toFixed(1) + 'px) brightness(0.55)'; } catch (e) {}
        x.drawImage(src, sx, sy, sw, sh, (W - sw * cov) / 2, (H - sh * cov) / 2, sw * cov, sh * cov);
        x.restore();
        var con = Math.min(W / sw, H / sh);
        x.drawImage(src, sx, sy, sw, sh, (W - sw * con) / 2, (H - sh * con) / 2, sw * con, sh * con);
      } else {
        var cv2 = Math.max(W / sw, H / sh);   // a saved fill framing is already Home's shape; cover keeps it so on any phone
        x.drawImage(src, sx, sy, sw, sh, (W - sw * cv2) / 2, (H - sh * cv2) / 2, sw * cv2, sh * cv2);
      }
    }
    function logoPlace() {
      if (m.place) return m.place;
      var a = 1;
      if (m.img && m.frames.logo) a = m.frames.logo.shape === 'circle' ? 1 : m.img.naturalWidth / m.img.naturalHeight;
      else if (quick) a = quick.naturalWidth / quick.naturalHeight;
      return window._ootLogoPlaceDefault(a);
    }
    function drawLogo() {
      var g = heroGeom(), hero = q('.med2-hero'), li = q('.med2-limg'), bd = q('.med2-lbd'), tg = q('.med2-tag');
      var fw = parseFloat(frame.style.width) || frame.clientWidth, k = fw / g.W;
      hero.style.width = g.W + 'px'; hero.style.height = g.H + 'px'; hero.style.transform = 'scale(' + k + ')';
      hero.style.backgroundImage = g.bgImage || ''; hero.style.backgroundColor = g.bgColor || '';
      var url = m.img ? m.logoUrl : (quick ? quick.src : '');
      if (!url) { li.hidden = true; bd.hidden = true; tg.hidden = true; return; }
      if (li.getAttribute('src') !== url) {
        li.setAttribute('src', url); li.style.clipPath = '';
        li.onload = function () { clipCircle(li); };
        bd.style.backgroundImage = 'url("' + url + '")';
      }
      li.hidden = false;
      var p = logoPlace();
      li.style.width = Math.min(p.s * g.W, p.s * 412) * (g.K || 1) + 'px';
      li.style.left = (p.x * g.W) + 'px';
      li.style.top = (p.y * (g.H - g.G) + g.G / 2) + 'px';
      var shape = m.img ? (m.frames.logo && m.frames.logo.shape) : (cur && cur.shape);
      var jpeg = m.img ? !m.alpha : /^data:image\/jpe?g/.test(url);
      bd.hidden = !(shape === 'circle' || jpeg);
      var tagText = String((br && br.tagline) || '').trim();
      tg.hidden = !tagText; tg.textContent = tagText; tg.style.bottom = 'max(6px, ' + (30 + g.G / 2) + 'px)';
    }
    function clipCircle(li) {
      var shape = m.img ? (m.frames.logo && m.frames.logo.shape) : (cur && cur.shape);
      li.style.clipPath = '';
      if (shape === 'circle' && li.naturalWidth && Math.abs(li.naturalWidth / li.naturalHeight - 1) < 0.02 && typeof window._ootCleanRadius === 'function') {
        var rc = window._ootCleanRadius(li, 0.5, 0.5, 0.5);
        if (rc && rc < 0.4995) li.style.clipPath = 'circle(' + (rc * 100).toFixed(3) + '% at 50% 50%)';
      }
    }
    function chips() {
      var ready = !!m.img;
      empty.hidden = ready || !!quick || hasCur;
      if (!ready) { hint.hidden = true; if (whole) whole.hidden = true; return; }
      // DRAG-HINT-COVERS: the label sits on the picture, so it goes once they've moved it (a logo: or resized it).
      if (isLogo) { hint.hidden = !!m.moved; hint.textContent = 'Drag to move'; return; }
      var lo = photoMinZoom(m.A, m.img.naturalWidth, m.img.naturalHeight);
      var atWhole = m.z <= lo * 1.002;
      hint.hidden = !atWhole && !!m.moved;
      // A photo already the frame's shape fills it at the whole photo: nothing to fill and nothing to move yet.
      hint.textContent = !atWhole ? 'Drag to move' : lo < 0.99 ? 'Slide Zoom to fill' : 'Slide Zoom for a close-up';
      whole.hidden = atWhole;
    }
    function syncZoom() {
      if (!m.img) { zoom.disabled = true; zoom.value = 0; zoom.style.setProperty('--v', '0%'); return; }
      zoom.disabled = false;
      var v;
      if (isLogo) v = zoomToSlider(clamp(logoPlace().s, LOGO_MIN, LOGO_MAX), LOGO_MIN, LOGO_MAX);
      else {
        var lo = photoMinZoom(m.A, m.img.naturalWidth, m.img.naturalHeight);
        v = zoomToSlider(m.z, lo, PHOTO_MAX);
        zoom.setAttribute('data-fill', lo < 0.999 ? zoomToSlider(1, lo, PHOTO_MAX) : 0);   // where the photo just fills the frame
      }
      zoom.value = v; zoom.style.setProperty('--v', (v / STEPS * 100) + '%');
      zoom.setAttribute('aria-valuetext', isLogo ? Math.round(logoPlace().s * 100) + '% of the panel width' : (photoIsWhole(m.z) ? 'Whole photo' : 'Zoom ' + m.z.toFixed(1) + '×'));
    }
    function logoFrameUrl() {
      m.logoUrl = window._ootLogoCanvas(m.img, m.frames.logo).toDataURL('image/png');
    }

    // ── Zoom and drag ──
    zoom.oninput = function () {
      if (!m.img) return;
      var v = Number(zoom.value);
      if (isLogo) { if (!m.place) m.place = Object.assign({}, logoPlace()); m.place.s = sliderToZoom(v, LOGO_MIN, LOGO_MAX); m.moved = true; }
      else { var lo = photoMinZoom(m.A, m.img.naturalWidth, m.img.naturalHeight); m.z = snapZoom(sliderToZoom(v, lo, PHOTO_MAX), lo); if (v === 0) m.z = lo; }
      zoom.style.setProperty('--v', (v / STEPS * 100) + '%');
      setDirty(); draw();
    };
    if (whole) whole.onclick = function (e) {
      e.stopPropagation(); if (!m.img) return;
      m.z = photoMinZoom(m.A, m.img.naturalWidth, m.img.naturalHeight); m.cx = 0.5; m.cy = 0.5;
      setDirty(); syncZoom(); draw();
    };
    function pan(dx, dy) {   // shares of the preview's width and height
      if (!m.img) return;
      if (isLogo) {
        var g = heroGeom(); if (!m.place) m.place = Object.assign({}, logoPlace());
        m.place.x = clamp(m.place.x + dx, 0, 1);
        m.place.y = clamp(m.place.y + dy * g.H / (g.H - g.G), 0, 1);
      } else {
        // The cropped side fills the frame (in the whole-photo range the other side shows whole: nothing to move).
        var c = photoCrop(m.A, m.img.naturalWidth, m.img.naturalHeight, m.z, m.cx, m.cy);
        if (c.w >= 1 && c.h >= 1) return;
        if (c.w < 1) m.cx = clamp(c.x + c.w / 2 - dx * c.w, c.w / 2, 1 - c.w / 2);
        if (c.h < 1) m.cy = clamp(c.y + c.h / 2 - dy * c.h, c.h / 2, 1 - c.h / 2);
      }
      m.moved = true;
      setDirty(); draw();
    }
    function pinch(ratio) {
      if (!m.img) return;
      if (isLogo) { if (!m.place) m.place = Object.assign({}, logoPlace()); m.place.s = clamp(m.place.s * ratio, LOGO_MIN, LOGO_MAX); m.moved = true; }
      else { var lo = photoMinZoom(m.A, m.img.naturalWidth, m.img.naturalHeight); m.z = snapZoom(clamp(m.z * ratio, lo, PHOTO_MAX), lo); }
      setDirty(); syncZoom(); draw();
    }
    gestures(frame, pan, pinch, function () { return frame.getAttribute('data-scrolls') === '1'; });

    // ── Loading pictures ──
    function ready() {
      if (!alive) return;
      empty.hidden = true; m.moved = false;
      ov.setAttribute('data-ready', '1');
      if (ov.hasAttribute('data-wait')) { ov.removeAttribute('data-wait'); ov.style.opacity = ''; }
      frame.classList.add('med-stage');
      change.textContent = 'Change photo';
      if (isLogo) logoFrameUrl();
      syncZoom(); layout(); updateSave(); menuState();
    }
    function autoCircle() {
      var art = typeof window._ootArtworkOf === 'function' ? window._ootArtworkOf(m.img) : null;
      if (!(art && art.background && art.round)) return false;
      var iw = m.img.naturalWidth, ih = m.img.naturalHeight;
      var base = M.defaultCrop(1, iw, ih);
      var dW = Math.max(art.w, art.h * ih / iw);
      m.frames.logo = { shape: 'circle', zoom: Math.max(1, (base.w / dW) * 1.008), cx: art.cx, cy: art.cy };
      return true;
    }
    // The latest pick wins: a saved picture still loading when a new one is picked (or one picked from the band's
    // images) never replaces it when it arrives late.
    var loadSeq = 0;
    function loadFile(f, after) {
      var chk = M.checkFile(f);
      if (!chk.ok) { showErr(chk.message, chk.help); return; }
      var seq = ++loadSeq;
      ov.setAttribute('data-loading', '1');   // until the picked picture shows (tests and screen readers wait on it)
      M.fileToImage(f).then(decoded).then(function (img) {
        if (!alive || seq !== loadSeq) return;
        ov.removeAttribute('data-loading');
        clearErr();
        m.img = img; m.source = { kind: 'file' }; ov.removeAttribute('data-asset');
        var adv = M.sizeAdvice ? M.sizeAdvice(slot, img.naturalWidth, img.naturalHeight) : '';
        lowres.textContent = adv; lowres.hidden = !adv;
        if (isLogo) {
          m.alpha = M.hasAlpha(img);
          m.frames = { logo: { shape: 'original', zoom: 1, cx: 0.5, cy: 0.5 }, icon: null }; m.iconSeparate = false;
          m.autoCut = autoCircle(); m.logoChanged = true;
          var a = m.frames.logo.shape === 'circle' ? 1 : img.naturalWidth / img.naturalHeight;
          m.place = window._ootLogoPlaceDefault(a);
        } else {
          m.z = photoMinZoom(m.A, img.naturalWidth, img.naturalHeight); m.cx = 0.5; m.cy = 0.5;   // PHOTO-ZOOM-FROM-WHOLE: a new photo opens whole
        }
        m.dirty = true; m.edited = true;
        ready();
        if (after) after();
      }, function (e) { if (seq === loadSeq) ov.removeAttribute('data-loading'); showErr(e.message, e.help); });
    }
    function useAsset(assetId, placeFor) {
      var seq = ++loadSeq;
      return Promise.all([M.loadAsset(window.db, m.bandId, assetId), M.loadOriginal(window.db, m.bandId, assetId).then(M.loadImage).then(decoded)]).then(function (r) {
        if (!alive || seq !== loadSeq) return;
        clearErr(); lowres.hidden = true;
        var a = r[0], img = r[1], c = (a.crops || {})[slot] || null;
        m.img = img; m.source = { kind: 'asset', assetId: assetId, uploadedBy: a.uploadedBy != null ? String(a.uploadedBy) : null, credit: a.credit || '' };
        ov.setAttribute('data-asset', assetId);
        if (isLogo) {
          var fr = function (x) { return x ? { shape: x.shape === 'circle' ? 'circle' : 'original', zoom: x.zoom || 1, cx: x.cx != null ? x.cx : 0.5, cy: x.cy != null ? x.cy : 0.5 } : null; };
          var ic = (a.crops || {}).icon;
          m.alpha = !!a.hasAlpha;
          m.frames = { logo: fr(c) || { shape: 'original', zoom: 1, cx: 0.5, cy: 0.5 }, icon: fr(ic) };
          m.iconSeparate = !!(ic && ic.separate);
          m.place = placeFor ? Object.assign({}, placeFor) : null;
          m.autoCut = false; m.logoChanged = false;
          if (!(c && c.shape === 'circle') && !m.place && autoCircle()) { m.autoCut = true; m.logoChanged = true; }   // a logo saved before the Home framing
        } else {
          m.z = photoZoomFromRecord(c, m.A, img.naturalWidth, img.naturalHeight);
          m.cx = c && c.cx != null ? c.cx : 0.5; m.cy = c && c.cy != null ? c.cy : 0.5;
        }
        m.edited = !(cur && assetId === cur.assetId);
        m.dirty = m.edited || !!(isLogo && m.logoChanged);   // a logo saved before the Home framing: its cut-out is ready to save
        ready();
      }, function () { if (alive && seq === loadSeq) showErr('That image couldn\'t be loaded. Check your connection and try again.'); });
    }
    choices = window.OOT_PHOTO_CHOICES.wire(ov, {
      onFile: function (f) { menuClose(); toMain(); loadFile(f); },
      onError: function (msg, help) { menuClose(); toMain(); showErr(msg, help); },
      onCancel: function () { clearErr(); }
    });

    // ── Change picture: the menu ──
    function menuState() {
      var un = q('.med2-m-uncut'), ic = q('.med2-m-icon'), cr = q('.med2-m-credit');
      if (un) {
        // A round logo on a background: Undo round cut-out while it's cut; Cut out round to put it back.
        var isCut = !!(m.img && m.frames.logo && m.frames.logo.shape === 'circle');
        if (m.img && m.roundImg !== m.img) { m.roundImg = m.img; var art = typeof window._ootArtworkOf === 'function' ? window._ootArtworkOf(m.img) : null; m.roundable = !!(art && art.background && art.round); }
        un.hidden = !(isCut || (m.img && m.roundable));
        un.querySelector('.med-pick-t').textContent = isCut ? '↺ Undo round cut-out' : '◯ Cut out round';
        un.setAttribute('data-cut', isCut ? '1' : '0');
      }
      if (ic) ic.hidden = !m.img;
      if (cr) cr.hidden = false;
    }
    function menuOpen() {
      menuState();
      var fb = foot.getBoundingClientRect(), cb = card.getBoundingClientRect();
      menu.style.bottom = (cb.bottom - fb.top + 8) + 'px';
      menu.hidden = false; scrim.hidden = false; change.setAttribute('aria-expanded', 'true');
      var first = menu.querySelector('.med2-mrow'); try { if (first) first.focus({ preventScroll: true }); } catch (e) {}
    }
    function menuClose() { menu.hidden = true; scrim.hidden = true; change.setAttribute('aria-expanded', 'false'); }
    change.onclick = function () { if (view !== 'main') return; if (menu.hidden) menuOpen(); else menuClose(); };
    empty.onclick = function () { menuOpen(); };
    scrim.onclick = menuClose;
    menu.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); menuClose(); change.focus(); } });
    // A row that opens the phone's picker: the menu steps aside at once (the picker comes over the sheet). On Android,
    // Choose from phone keeps the menu up while Files is open, for its short "Files → ☰ → Gallery" hint (PICKER-HINT);
    // the menu closes when the picture arrives, and stays (with the hint gone) if Files is left without one.
    menu.querySelectorAll('label.med2-mrow').forEach(function (l) {
      var hinted = l.classList.contains('pc-pick-choose') && menu.querySelector('.pc-hint');
      if (!hinted) l.addEventListener('click', function () { setTimeout(menuClose, 0); });
    });

    // ── Sub-views (band pictures, credit, small icon): the sheet's body and footer, with Back ──
    function toSub(name, titleText, html, footBtns) {
      menuClose();
      view = name;
      sub.innerHTML = html; sub.hidden = false; main.hidden = true;
      card.querySelector('.med2-head .onb-brand').textContent = titleText;
      foot.innerHTML = footBtns;
      sub.scrollTop = 0;
      var back = foot.querySelector('.med2-back'); if (back) back.onclick = toMain;
    }
    function toMain() {
      if (view === 'main') return;
      view = 'main'; sub.hidden = true; sub.innerHTML = ''; main.hidden = false;
      card.querySelector('.med2-head .onb-brand').textContent = title;
      foot.innerHTML = ''; foot.appendChild(change); foot.appendChild(save);
      layout();
    }
    var BACK = '<button type="button" class="med2-btn med2-back">Back</button>';
    var DONE = '<button type="button" class="med2-btn med2-gold med2-done">Done</button>';

    // Band images / Band logos saved before
    var lib = q('.med2-m-library');
    lib.onclick = function () {
      toSub('library', isLogo ? 'Band logos' : 'Band images', '<div class="med-lib" aria-live="polite"><div class="onb-muted med-lib-loading">Loading…</div></div>', BACK);
      var box = sub.querySelector('.med-lib');
      M.listAssets(window.db, m.bandId).then(function (list) {
        if (view !== 'library') return;
        list = list.filter(function (a) { return isLogo ? a.kind === 'logo' : (a.kind === 'photo' || a.kind === 'artwork'); });
        var curId = cur && cur.assetId, openId = m.source && m.source.assetId;
        list.sort(function (a, b) { return (b.assetId === curId) - (a.assetId === curId); });
        if (!list.length) { box.innerHTML = '<div class="onb-muted med-lib-empty med2-subnote">' + (isLogo ? 'No band logos saved yet.' : 'No band images yet.') + ' Add one with Change photo.</div>'; return; }
        box.innerHTML = '<div class="med-grid">' + list.map(function (a) {
          var isCur = a.assetId === curId;
          var cap = isLogo ? (a.credit || 'Band logo') : (({ photo: 'Band photo', artwork: 'Artwork' })[a.kind] + (a.source === 'ai' ? ' · AI' : '') + (a.credit ? ' · ' + a.credit : ''));
          return '<button type="button" class="med-asset' + (isCur ? ' med-asset-current' : '') + '" data-asset="' + esc(a.assetId) + '" aria-pressed="' + (a.assetId === openId) + '" aria-label="' + (isCur ? 'Current ' + (isLogo ? 'band logo' : 'band photo') : (isLogo ? 'Band logo' : 'Band image')) + (a.width ? ', ' + a.width + ' by ' + a.height : '') + '">' +
            '<span class="med-thumb' + (isLogo ? ' med-thumb-logo' : '') + '"></span>' + (isCur ? '<span class="med-badge">Current</span>' : '') + '<span class="med-cap">' + esc(cap) + '</span></button>';
        }).join('') + '</div>' + (list.length === 1 && list[0].assetId === curId ? '<div class="onb-muted med-lib-only med2-subnote">' + (isLogo ? 'This is the band\'s only logo so far.' : 'This is the band\'s only image so far.') + ' To add another, go Back and tap Change photo.</div>' : '');
        box.querySelectorAll('.med-asset').forEach(function (b) {
          var id = b.getAttribute('data-asset'), th = b.querySelector('.med-thumb');
          (isLogo ? M.loadRendition(window.db, m.bandId, id, 'logo') : M.loadRendition(window.db, m.bandId, id, 'home').catch(function () { return M.loadOriginal(window.db, m.bandId, id); }))
            .then(function (u) { if (u) th.style.backgroundImage = 'url(\'' + u + '\')'; }, function () {});
          b.onclick = function () {
            var places = (br.logo && br.logo.places) || {};
            var pl = isLogo ? (places[id] || (cur && id === cur.assetId && cur.place) || null) : null;
            toMain(); m.img = null; quick = null; ov.removeAttribute('data-ready'); frame.classList.remove('med-stage'); updateSave();
            useAsset(id, pl);
          };
        });
      }, function () { if (view === 'library') box.innerHTML = '<div class="onb-error">' + (isLogo ? 'Band logos' : 'Band images') + ' couldn\'t be loaded. Check your connection and try again.</div>'; });
    };

    // The band's original logo (Out of Time: r968's own file, with its blue rim)
    var orig = q('.med2-m-original');
    if (orig) orig.onclick = function () {
      menuClose();
      fetch('logo.jpg', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('missing'); return r.blob(); }).then(function (b) {
        loadFile(new File([b], 'out-of-time-original-logo.jpg', { type: 'image/jpeg' }), function () { m.credit = 'Out of Time original logo (r968)'; });
      }, function () { showErr('The original logo couldn\'t be loaded.'); });
    };

    // Undo round cut-out / Cut out round
    var uncut = q('.med2-m-uncut');
    if (uncut) uncut.onclick = function () {
      menuClose(); if (!m.img) return;
      var wasCut = m.frames.logo && m.frames.logo.shape === 'circle';
      if (wasCut) { m.frames.logo = { shape: 'original', zoom: 1, cx: 0.5, cy: 0.5 }; m.autoCut = false; }
      else if (!autoCircle()) return;
      m.logoChanged = true;
      logoFrameUrl(); setDirty(); draw(); menuState();
      toastMsg(wasCut ? 'Round cut-out undone: the whole logo shows' : 'Cut out round', { tone: 'info', duration: 3000 });
    };

    // Photo credit (saved with a new photo; a saved photo keeps the credit it was saved with)
    var credit = q('.med2-m-credit');
    if (credit) credit.onclick = function () {
      var saved = m.source && m.source.kind === 'asset';
      if (saved || (!m.img && hasCur)) {
        var c0 = saved ? m.source.credit : '';
        toSub('credit', 'Photo credit', '<div class="med2-credit-ro">' + (c0 ? 'This photo\'s credit: <b>' + esc(c0) + '</b>' : 'This photo has no credit.') + '</div>' +
          '<div class="onb-muted med2-subnote" style="margin-top:10px">A credit is added when you choose a new photo.</div>', BACK);
        return;
      }
      toSub('credit', 'Photo credit', '<label class="onb-label">Photographer or artist (optional)<input class="onb-input med-credit" maxlength="120" autocomplete="off" placeholder="e.g. Sam Lee Photography" aria-label="Photo credit" value="' + esc(m.credit) + '"></label>' +
        '<div class="onb-muted med-rights-note med2-subnote" style="margin-top:10px">Use photos the band is allowed to share, like your own or artwork made for you.</div>', BACK + DONE);
      var inp = sub.querySelector('.med-credit');
      foot.querySelector('.med2-done').onclick = function () { m.credit = String(inp.value || '').trim().slice(0, 120); if (m.img) setDirty(); toMain(); };
      try { inp.focus(); } catch (e) {}
    };

    // Adjust small icon: a round crop of the picture, at the band bar's real size
    var iconBtn = q('.med2-m-icon');
    if (iconBtn) iconBtn.onclick = function () {
      if (!m.img) return;
      var lf = m.frames.logo;
      var f = m.iconSeparate && m.frames.icon ? Object.assign({}, m.frames.icon) : { shape: 'circle', zoom: lf.shape === 'circle' ? lf.zoom : 1, cx: lf.cx, cy: lf.cy };
      f.shape = 'circle';
      var separate = m.iconSeparate;
      toSub('icon', 'Small icon', '<div class="onb-muted med2-subnote">The small icon at the top of every tab. Drag and zoom to frame it.</div>' +
        '<div class="med2-iconwrap" aria-label="Small icon: drag to move"><canvas class="med2-icon-canvas"></canvas></div>' +
        '<div class="med2-zoomrow"><label class="med2-zl" for="med2-icon-zoom">Zoom</label><input id="med2-icon-zoom" type="range" class="med2-range med2-icon-zoom" min="0" max="' + STEPS + '" step="1"></div>' +
        '<div class="med2-ends" aria-hidden="true"><span>Smaller</span><span>Bigger</span></div>' +
        '<div class="med2-bar" aria-label="How the small icon looks at the top of the app"><canvas class="med2-bar-ic" width="84" height="84"></canvas><span>' + esc(typeof window._ootBandName === 'function' ? window._ootBandName() : '') + '</span></div>' +
        '<div class="onb-muted med2-barcap">Actual size</div>' +
        '<button type="button" class="med2-match"' + (separate ? '' : ' hidden') + '>Match Home again</button>', BACK + DONE);
      var wrap = sub.querySelector('.med2-iconwrap'), cv = sub.querySelector('.med2-icon-canvas'), iz = sub.querySelector('.med2-icon-zoom'), bar = sub.querySelector('.med2-bar-ic'), match = sub.querySelector('.med2-match');
      var drawIcon = function () {
        var img = m.img, iw = img.naturalWidth, ih = img.naturalHeight;
        var dpr = Math.min(3, window.devicePixelRatio || 1), S = Math.round((wrap.clientWidth || 240) * dpr);
        cv.width = S; cv.height = S; var x = cv.getContext('2d');
        // The whole picture around the circle, dimmed, so it's clear what drag and zoom move.
        var c = M.cropFromZoom(1, iw, ih, f.zoom, f.cx, f.cy), sc = S / (c.w * iw);
        x.globalAlpha = 0.35; x.drawImage(img, -c.x * iw * sc, -c.y * ih * sc, iw * sc, ih * sc); x.globalAlpha = 1;
        x.save(); x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2 * dpr, 0, Math.PI * 2); x.clip();
        x.drawImage(img, c.x * iw, c.y * ih, c.w * iw, c.h * ih, 0, 0, S, S); x.restore();
        x.beginPath(); x.arc(S / 2, S / 2, S / 2 - 2 * dpr, 0, Math.PI * 2); x.lineWidth = 2 * dpr; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke();
        var b2 = bar.getContext('2d'); b2.clearRect(0, 0, 84, 84); b2.drawImage(window._ootLogoCanvas(img, f), 0, 0, 84, 84);
        syncIconZoom();
      };
      // ICON-ZOOM-AT-OPEN: the slider shows the icon's own zoom the moment the page opens; only the pictures wait for
      // layout (a frame later). Left to that frame, a quick tap or a slow phone met the slider at its middle (2x).
      function syncIconZoom() { var v = zoomToSlider(f.zoom, 1, ICON_MAX); iz.value = v; iz.style.setProperty('--v', (v / STEPS * 100) + '%'); match.hidden = !separate; }
      syncIconZoom();
      iz.oninput = function () { f.zoom = sliderToZoom(iz.value, 1, ICON_MAX); separate = true; drawIcon(); };
      gestures(wrap, function (dx, dy) {
        var iw = m.img.naturalWidth, ih = m.img.naturalHeight, c = M.cropFromZoom(1, iw, ih, f.zoom, f.cx, f.cy);
        f.cx = clamp(f.cx - dx * c.w, c.w / 2, 1 - c.w / 2); f.cy = clamp(f.cy - dy * c.h, c.h / 2, 1 - c.h / 2);
        separate = true; drawIcon();
      }, function (ratio) { f.zoom = clamp(f.zoom * ratio, 1, ICON_MAX); separate = true; drawIcon(); }, function () { return false; });
      match.onclick = function () { separate = false; var l2 = m.frames.logo; f = { shape: 'circle', zoom: l2.shape === 'circle' ? l2.zoom : 1, cx: l2.cx, cy: l2.cy }; drawIcon(); match.hidden = true; };
      foot.querySelector('.med2-done').onclick = function () {
        if (separate) { m.frames.icon = Object.assign({}, f); m.iconSeparate = true; }
        else { m.frames.icon = null; m.iconSeparate = false; }
        setDirty(); toMain();
      };
      requestAnimationFrame(drawIcon);
    };

    // ── Save ──
    save.onclick = function () {
      if (!m.img || m.busy) return;
      if (String(m.bandId) !== bandIdNow()) { close(); toastMsg('Not saved — you switched bands. Open the photo again in this band.', { tone: 'error', duration: 5000 }); return; }
      m.busy = true; updateSave(); save.textContent = 'Saving…';
      var db = window.db, me = window.ME, bandId = m.bandId, saved, crop, icRec;
      var slots = {};
      if (isLogo) {
        var lf = m.frames.logo, icf = m.iconSeparate && m.frames.icon ? m.frames.icon : lf;
        crop = window._ootLogoCropRecord(m.img, lf);
        icRec = Object.assign(window._ootLogoCropRecord(m.img, icf), { separate: !!(m.iconSeparate && m.frames.icon) });
        slots.logo = crop; slots.icon = icRec;
      } else {
        crop = photoRecord(m.A, m.img.naturalWidth, m.img.naturalHeight, m.z, m.cx, m.cy);
        slots.home = crop;
      }
      if (m.source && m.source.kind === 'asset') {
        var id = m.source.assetId;
        // A saved logo whose own crop didn't change (moved, resized, or only its small icon framed) keeps its Home
        // picture as it is: only what changed is drawn again.
        saved = (isLogo && !m.logoChanged ? Promise.resolve() : M.recrop({ db: db, bandId: bandId, assetId: id, slot: isLogo ? 'logo' : 'home', crop: crop, memberId: me }))
          .then(function () { return isLogo ? M.recrop({ db: db, bandId: bandId, assetId: id, slot: 'icon', crop: icRec, memberId: me }) : null; })
          .then(function () { return { assetId: id }; });
      } else {
        saved = M.saveAsset({ db: db, bandId: bandId, memberId: me, kind: m.kind, image: m.img, slots: slots, rights: true, credit: m.credit || '', source: 'upload' });
      }
      var savedAt = 0;
      // SAVE-SHOWS-FIRST: the sheet closes once Home has drawn the new picture (js/oot-app.js _ootBrandDrawn).
      var drawn = function (kind) { return typeof window._ootBrandDrawn === 'function' ? window._ootBrandDrawn(kind, savedAt) : null; };
      saved.then(function (res) {
        savedAt = Date.now();
        if (!isLogo) return M.setBranding(db, bandId, { homePhoto: { assetId: res.assetId, fit: !!crop.fit, at: savedAt } }, me).then(function () { return drawn('homePhoto'); }).then(function () { return res; });
        var p = logoPlace();
        var pl = { s: Math.round(p.s * 1000) / 1000, x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 };
        var places = Object.assign({}, (br.logo && br.logo.places) || {});
        var prev = (window._ootBrand && window._ootBrand.branding && window._ootBrand.branding.logo) || null;
        if (prev && prev.assetId && prev.place && !places[prev.assetId]) places[prev.assetId] = prev.place;
        places[res.assetId] = pl;
        var patch = { logo: { assetId: res.assetId, shape: crop.shape || 'original', place: pl, places: places, at: savedAt } };
        // Out of Time's first logo save keeps r968's catchphrase under it, as the old sheet's prefilled tagline did;
        // a band that has set (or cleared) its words keeps them. They're edited in Home ⋮ → Words under the logo.
        var brNow = (window._ootBrand && window._ootBrand.branding) || {};
        if (typeof brNow.tagline !== 'string' && typeof window._ootBandTaglineForEditor === 'function') { var tg = window._ootBandTaglineForEditor(); if (tg) patch.tagline = tg; }
        return M.setBranding(db, bandId, patch, me).then(function () { return drawn('logo'); }).then(function () { return res; });
      }).then(function (res) {
        close();
        toastMsg(isLogo ? 'Band logo saved' : 'Band photo saved — it\'s on everyone\'s Home', { tone: 'success' });
        if (m.onSaved) m.onSaved(res.assetId);
      }, function (e) {
        m.busy = false; save.textContent = 'Save'; updateSave();
        if (typeof window._ootBandWriteFailed === 'function') window._ootBandWriteFailed(e, 'image'); else showErr('Couldn\'t save. Check your connection and try again.');
      });
    };

    // ── Open: at once, with the saved picture as Home shows it; its original loads behind (REFRAME-LAG) ──
    if (window.ResizeObserver) { ro = new ResizeObserver(function () { layout(); }); ro.observe(card); }
    window.addEventListener('resize', layout);
    layout();
    if (hasCur) {
      // MEDIA-OPEN-FULL: the sheet comes up with its picture in it (Home's own copy decodes in a frame or two; never
      // more than 0.4 s of waiting), not as an empty frame that fills a moment later.
      ov.style.opacity = '0'; ov.setAttribute('data-wait', '1');
      var reveal = function () { clearTimeout(revealT); if (!ov.hasAttribute('data-wait')) return; ov.removeAttribute('data-wait'); ov.style.opacity = ''; }, revealT = setTimeout(reveal, 400);
      var qi = new Image();
      qi.onload = function () { if (!alive) return; if (!m.img) { quick = qi; draw(); } reveal(); };
      qi.onerror = reveal;
      qi.src = curSrc;
      useAsset(cur.assetId, isLogo ? (cur.place || null) : null);
    }
    try { (hasCur ? zoom : empty).focus({ preventScroll: true }); } catch (e) {}
    return ov;
  }

  /**
   * One-finger drag → pan(dx, dy) as shares of the element's size; two fingers → pinch(ratio). When scrollsNow() is
   * true the element is touch-action: pan-y, so vertical swipes scroll the sheet: a drag then moves the picture only
   * once it is clearly sideways (the browser keeps the vertical ones).
   */
  function gestures(el, pan, pinch, scrollsNow) {
    var pts = {}, n = 0, dist = 0, lastX = 0, lastY = 0, startX = 0, startY = 0, sideways = false;
    var count = function () { return Object.keys(pts).length; };
    var spread = function () { var k = Object.keys(pts); if (k.length < 2) return 0; var a = pts[k[0]], b = pts[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y); };
    el.addEventListener('pointerdown', function (e) {
      if (e.target && e.target.closest && e.target.closest('button')) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY }; n = count();
      lastX = startX = e.clientX; lastY = startY = e.clientY; sideways = !scrollsNow() || e.pointerType === 'mouse';
      if (n === 2) dist = spread();
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      el.classList.add('med2-grab');
    });
    el.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (count() >= 2) { var d = spread(); if (dist > 10 && d > 10) pinch(d / dist); dist = d; return; }
      if (!sideways) {
        if (Math.abs(e.clientX - startX) > 8 && Math.abs(e.clientX - startX) > Math.abs(e.clientY - startY)) sideways = true; else return;
      }
      var r = el.getBoundingClientRect();
      var dx = (e.clientX - lastX) / r.width, dy = scrollsNow() && e.pointerType !== 'mouse' ? 0 : (e.clientY - lastY) / r.height;
      lastX = e.clientX; lastY = e.clientY;
      pan(dx, dy);
    });
    var up = function (e) { delete pts[e.pointerId]; if (count() < 2) dist = 0; if (!count()) el.classList.remove('med2-grab'); var k = Object.keys(pts); if (k.length === 1) { lastX = pts[k[0]].x; lastY = pts[k[0]].y; } };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }

  api.open = open;
  api.heroGeom = heroGeom;
  return api;
});
