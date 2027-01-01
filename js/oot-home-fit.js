/**
 * Home's stack in a private band (Rich, Dec 8, HOME-GAPS): logo panel → twin pills → band photo, with only a thin
 * strip of the page's blue between them (2 px, the same as the screen-edge margins; it was 8 px above and below
 * the pills).
 *
 * The room that frees goes to the two panels:
 *   - the logo panel grows by GROW_BASE (6 px), and the logo keeps its width and its framing (branding.logo.place is a
 *     share of the panel's width and of its base height); the panel's extra height is split evenly above and below
 *     it, the catchphrase moving with it;
 *   - the photo panel takes the rest, but never more than the band photo's own height at the panel's width: a photo
 *     framed on another phone (or before this change) shows whole at its true shape, nothing cut off its left and
 *     right edges, and the height left over goes to the logo panel (again split evenly around the logo), up to
 *     EXTRA_MAX (48 px). A photo framed on a much shorter screen (a wide strip on a tall phone) leaves more than that:
 *     the photo panel then keeps the rest and shows the whole photo over a soft blurred copy of itself, as
 *     "Show the whole photo" does (data-room="whole"), rather than the logo panel taking half the screen.
 *     When the panel is shorter than the photo (a short phone, larger text), object-fit: cover trims the top and
 *     bottom equally and keeps the full width.
 *   - "Show the whole photo" (data-fit="whole") and the empty panel simply fill the room.
 *
 * The photo editor frames a new photo to the room the photo panel can have (window._ootHomePhotoRoom), so a photo
 * framed here fills its panel exactly.
 *
 * HOME-PILLS-FILL (Rich, Dec 8, later): the pills reach the 2 px strip on every side (4 px between them) and are
 * slimmer (64 px instead of 86 px, booked or empty; index.html's #oot-twin rules). The height they free
 * (PILL_REF less the row's height now) is added to the photo panel's room when Home decides what to grow, but not to
 * the room the photo editor frames to: so where the photo already shows whole, the logo panel takes it (more of the
 * logo artwork, the logo's width and centring unchanged); when an announcement or alert squeezes Home, the photo gets
 * it first (less trimmed). With no photo framed to fill the panel (none yet, or "Show the whole photo") the logo panel
 * takes it, so the empty panel has the shape the editor frames to. The photo editor's room stays what HOME-GAPS gave it, so photos framed before and after
 * this change behave the same.
 *
 * HOME-CROWDED (Dec 12, the bandleader approved): when Home is busy (an announcement, notices, New here, another band's
 * gig today…) the band photo kept getting squeezed, or on a small phone pushed under the tab bar, while the logo panel
 * stayed full height. Now the photo keeps at least MIN_PHOTO_SHARE of the screen (and MIN_PHOTO_OVERLAY px when New
 * here or "Also today" sit on it, so they clear the band's social buttons), and the logo panel gives up the height,
 * down to HERO_MIN px; the logo shrinks with it (--oot-logo-k) so it stays whole and centred.
 *
 * HOME-PHOTO-SHIFT (Dec 28): the first time a phone opens a band, the photo arrives after Home shows, and the cards
 * moved when it did. The photo's small record (its size and crop) comes first, so the panels take their final heights
 * from that (data-shape on the photo panel: height / width), and nothing moves when the picture itself is drawn.
 *
 * Only for private bands (body.oot-band-mode with the twin pills); the original app's Home is unchanged.
 */
(function () {
  var GROW_BASE = 6;        // px the logo panel always gains (the space freed above the pills)
  var EXTRA_MAX = 48;       // px more it may take from a photo panel taller than the photo needs (plus the pills' freed height)
  var PILL_REF = 86;        // px: the pill row's height before HOME-PILLS-FILL
  var VAR = '--oot-hero-grow';
  var HERO_BASE = 277;            // px: the logo panel's base height (318 less the 41 px band bar)
  var HERO_MIN = 130;             // px: the logo panel never gets shorter than this
  var MIN_PHOTO_SHARE = 0.22;     // the band photo keeps at least this share of the screen's height on a busy Home
  var MIN_PHOTO_OVERLAY = 196;    // px, with New here or "Also today" on the photo (room for them and the social buttons)

  var css =
    // Thin strips around the pills: 2 px above and below; left and right they line up with the panels, whose own
    // 2 px edge strip comes from Home's padding (HOME-PILLS-FILL; index.html's #oot-twin has the same).
    'html body.oot-band-mode #oot-twin{margin:2px 0;}' +
    // HOME-CROWDED: Home's cards keep their own height; the logo panel and the photo are what give way.
    'html body.oot-band-mode #sc-home > #announce-card,html body.oot-band-mode #sc-home > #birthday-banner,html body.oot-band-mode #sc-home > #oot-home-needs,html body.oot-band-mode #sc-home > #oot-home-notices,html body.oot-band-mode #sc-home > #oot-cal-stale,html body.oot-band-mode #sc-home > #home-suggestion-notice,html body.oot-band-mode #sc-home > #home-leaver-notice,html body.oot-band-mode #sc-home > #home-verify-notice{flex-shrink:0 !important;}' +
    // The logo panel: its base height (318 px less the band bar) plus what Home gives it.
    'html body.oot-band-mode.oot-twin #sc-home#sc-home .hero.home-hero-with-controls{height:calc(318px - var(--oot-bar-h, 41px) + var(' + VAR + ', 0px)) !important;max-height:calc(318px - var(--oot-bar-h, 41px) + var(' + VAR + ', 0px)) !important;}' +
    // The logo: same width; its saved centre is a share of the base height, and the extra height is split evenly.
    'html body.oot-band-mode #sc-home .hero.oot-has-logo #oot-band-logo{top:calc(var(--lg-y, .5) * (100% - var(' + VAR + ', 0px)) + var(' + VAR + ', 0px) / 2);}' +
    // HOME-CROWDED: a shorter panel shrinks the logo by the same share (1 when the panel is its usual height).
    'html body.oot-band-mode #sc-home .hero.oot-has-logo #oot-band-logo{width:calc(min(calc(var(--lg-s, .9) * 100%), calc(var(--lg-s, .9) * 412px)) * var(--oot-logo-k, 1));}' +
    'html body.oot-band-mode #sc-home .hero #oot-home-tagline{bottom:max(6px, calc(30px + var(' + VAR + ', 0px) / 2));}' +
    'html body.oot-band-mode #sc-home .hero:not(.oot-has-logo) #oot-home-logo{bottom:calc(112px + var(' + VAR + ', 0px) / 2);}' +
    // The "1 rehearsal response needed" cue sits over the logo artwork, which now shows further down the taller panel
    // (a bright part of a round logo can sit behind it): a soft dark backing keeps it readable (WCAG AA, DA1).
    'html body.oot-band-mode #home-proposal-micro-cue > span:last-child{background:rgba(6,14,28,.62);border-radius:10px;padding:2px 8px;}' +
    // A photo with more room than its shape needs: whole, centred, over a blurred copy of itself.
    'html body.oot-band-mode #oot-home-photo[data-room="whole"] .oot-home-photo-img{object-fit:contain;}';

  function inject() {
    if (document.getElementById('oot-home-fit-style')) return;
    var st = document.createElement('style'); st.id = 'oot-home-fit-style'; st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  }

  function on() { return document.body && document.body.classList.contains('oot-band-mode') && document.body.classList.contains('oot-twin'); }
  function px(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function grown(sc) { return px(sc.style.getPropertyValue(VAR)); }

  /** The height the slimmer pills free (0 when they are as tall as before, e.g. two rows at large text). */
  function freed() {
    var t = document.getElementById('oot-twin');
    if (!t || !t.offsetParent) return 0;
    return Math.max(0, PILL_REF - t.getBoundingClientRect().height);
  }

  /** The photo panel's height if the logo panel gained GROW_BASE plus the pills' freed height: the room the photo
   *  editor frames to (the same as before HOME-PILLS-FILL). fit() adds the freed height back when it shares out. */
  function room() {
    var sc = document.getElementById('sc-home'), row = document.getElementById('home-social-row');
    if (!sc || !row) return null;
    if (window._ootTab && window._ootTab()) return { w: 386, h: 384 };   // framed on a tablet: a phone's shape, as most bandmates see it
    var r = row.getBoundingClientRect();
    if (!(r.width > 40 && r.height > 0)) return null;
    var g = grown(sc);
    return { w: r.width, h: r.height + g - GROW_BASE - freed() };
  }

  /** TABLET-APP: css/oot-tablet.css sizes the panels. A photo the panel would cut by more than a quarter shows whole, over
   *  a blurred copy of itself. */
  function tablet() {
    var slot = document.getElementById('oot-home-photo'); if (!slot) return;
    var img = slot.getAttribute('data-fit') === 'fill' ? slot.querySelector('img.oot-home-photo-img') : null, bd = slot.querySelector('.oot-home-photo-backdrop[data-home-fit]');
    var w = slot.clientWidth, h = slot.clientHeight, k = img && img.complete && img.naturalWidth && w && h ? (img.naturalWidth / img.naturalHeight) / (w / h) : 1;
    showWhole(slot, bd, img, Math.min(k, 1 / k) < 0.75);
  }
  function showWhole(slot, bd, img, yes) {
    if (!yes) { if (slot.hasAttribute('data-room')) slot.removeAttribute('data-room'); if (bd) bd.remove(); return; }
    if (slot.getAttribute('data-room') !== 'whole') slot.setAttribute('data-room', 'whole');
    if (!bd) { bd = document.createElement('div'); bd.className = 'oot-home-photo-backdrop'; bd.setAttribute('data-home-fit', '1'); slot.insertBefore(bd, slot.firstChild); }
    var bg = 'url("' + img.getAttribute('src') + '")';
    if (bd.style.backgroundImage !== bg) bd.style.backgroundImage = bg;
  }

  function fit() {
    if (!on()) return;
    var sc = document.getElementById('sc-home'), row = document.getElementById('home-social-row');
    if (!sc || !row) return;
    due = !!sc.classList && !sc.classList.contains('on'); if (due) return;   // TAP-SPEED: behind another tab nothing is measured; it is fitted as Home comes back, before that is drawn
    if (window._ootTab && window._ootTab()) { tablet(); return; }
    var rm = room(); if (!rm) return;
    var fr = freed(), full = rm.h + fr, extraMax = EXTRA_MAX + fr;
    var grow = GROW_BASE, roomy = false, wholeH = 0;
    var slot = document.getElementById('oot-home-photo');
    var img = slot && slot.getAttribute('data-fit') === 'fill' ? slot.querySelector('img.oot-home-photo-img') : null;
    var drawn = !!(img && img.complete && img.naturalWidth && img.naturalHeight);
    var shape = drawn ? img.naturalHeight / img.naturalWidth : slot ? px(slot.getAttribute('data-shape')) : 0;   // on its way: its record's shape
    if (shape > 0) {
      var rb = row.getBoundingClientRect(), ib = drawn ? img.getBoundingClientRect() : { width: slot.clientWidth, height: slot.clientHeight };
      var frameX = rb.width - ib.width, frameY = rb.height - ib.height;     // the panel's border around the photo
      var whole = (rm.w - frameX) * shape + frameY;
      wholeH = whole;
      var spare = full - whole;
      if (spare > 0) grow += Math.min(spare, extraMax);
      if (drawn && spare > extraMax + 0.5) roomy = true;
    } else grow += fr;   // no photo framed to fill (empty panel, "Show the whole photo"): the logo panel takes the freed height
    if (slot) {
      showWhole(slot, slot.querySelector('.oot-home-photo-backdrop[data-home-fit]'), img, roomy);
    }
    // HOME-CROWDED: keep the photo a fair share of the screen; the logo panel gives up the height.
    var vh = window.innerHeight || document.documentElement.clientHeight || 800;
    var overlay = !!(document.getElementById('oot-newhere') || document.getElementById('oot-setup') || document.getElementById('oot-tonight-other'));
    var minPhoto = Math.max(Math.round(vh * MIN_PHOTO_SHARE), overlay ? MIN_PHOTO_OVERLAY : 0);
    if (wholeH) minPhoto = Math.min(minPhoto, wholeH);                               // never taller than the whole photo
    var over = Math.max(0, sc.scrollHeight - sc.clientHeight);                       // Home runs past the screen
    var slack = row.getBoundingClientRect().height + grown(sc) - over;              // the photo's height if the logo panel gained nothing
    if (slack - grow < minPhoto) {
      grow = Math.max(slack - minPhoto, HERO_MIN - HERO_BASE);
      if (slot) { slot.removeAttribute('data-room'); var bd2 = slot.querySelector('.oot-home-photo-backdrop[data-home-fit]'); if (bd2) bd2.remove(); }
    }
    grow = Math.round(grow * 100) / 100;
    var k = grow < GROW_BASE ? Math.max(0.4, (HERO_BASE + grow) / (HERO_BASE + GROW_BASE)) : 1;
    k = Math.round(k * 1000) / 1000;
    if (Math.abs(k - (px(sc.style.getPropertyValue('--oot-logo-k')) || 1)) > 0.002) sc.style.setProperty('--oot-logo-k', String(k));
    if (Math.abs(grow - grown(sc)) > 0.05) sc.style.setProperty(VAR, grow + 'px');
  }

  var queued = false, due = false;
  function soon() {
    if (queued) return; queued = true;
    (window.requestAnimationFrame || setTimeout)(function () { queued = false; try { fit(); window._ootHomeFitDone = 1; } catch (e) { window._ootHomeFitError = e; } });   // both only for the tests: an error here must not pass unseen
  }

  function watch() {
    inject();
    var sc = document.getElementById('sc-home'), row = document.getElementById('home-social-row');
    if (!sc || !row) { setTimeout(watch, 300); return; }
    // The logo panel starts with its base gain so the first frame already has the thin strips.
    if (!sc.style.getPropertyValue(VAR)) sc.style.setProperty(VAR, GROW_BASE + 'px');
    if (window.ResizeObserver) { var ro = new ResizeObserver(soon); ro.observe(sc); ro.observe(row); var tw = document.getElementById('oot-twin'); if (tw) ro.observe(tw); }
    new MutationObserver(soon).observe(sc, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-fit', 'data-state', 'data-shape', 'src'] });
    new MutationObserver(function () { if (due) soon(); }).observe(sc, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(soon).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    // A photo that finishes loading changes nothing in the layout by itself: catch its load.
    document.addEventListener('load', function (e) { if (e.target && e.target.classList && e.target.classList.contains('oot-home-photo-img')) soon(); }, true);
    window.addEventListener('resize', soon);
    soon();
  }

  window._ootHomePhotoRoom = function () { try { return room(); } catch (e) { return null; } };
  window._ootHomeFit = fit;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();
