/**
 * OOT_BAND_FLYER — gig flyers for any band, drawn on a canvas from the gig's details.
 *
 * (Out of Time's own flyer editor and its 30 templates stay as they are for r968; their
 * artwork is baked in, so they aren't used for other bands.)
 *
 * Designs: 'band-photo' (the band's photo full-bleed), 'venue-art' (approved venue artwork
 *          on a band-colour background), 'custom' (any chosen image, e.g. AI artwork).
 * Formats: 'phone' 1080×1920 (Stories/WhatsApp/Messages), 'print' 2550×3300 (Letter, 300 dpi).
 * Every text line stays editable and is laid out by layoutFlyer(), which fits each line
 * to its box (smaller type, then wrapping, then an ellipsis with a warning) so nothing is
 * clipped. Crops are per format, normalised to the image.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_BAND_FLYER = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FORMATS = { phone: { w: 1080, h: 1920, label: 'Phone (1080×1920)' }, feed: { w: 1080, h: 1350, label: 'Feed post (4:5)' }, print: { w: 2550, h: 3300, label: 'Print (Letter, 8.5×11 in)' } };
  var DESIGNS = { 'band-photo': 'Band photo', 'venue-art': 'Venue artwork', custom: 'Custom design' };
  var FONT = '"Russo One","Arial Black",Arial,sans-serif';
  var BODY = '"Exo 2",Arial,sans-serif';

  function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function initials(name) { return str(name).split(' ').filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || '♪'; }

  /** Pure: wrap words into at most maxLines lines of width ≤ maxW at this size. */
  function wrap(text, size, maxW, maxLines, measure, weight) {
    var words = str(text).split(' ');
    var lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var tryLine = cur ? cur + ' ' + words[i] : words[i];
      if (measure(tryLine, size, weight) <= maxW) cur = tryLine;
      else {
        if (cur) lines.push(cur);
        cur = words[i];
        if (measure(cur, size, weight) > maxW) return null;        // a single word too wide
      }
    }
    if (cur) lines.push(cur);
    return lines.length <= maxLines ? lines : null;
  }
  /** Largest size (maxSize → minSize) at which text fits in maxLines; else ellipsis at minSize. */
  function fitText(text, maxW, maxSize, minSize, maxLines, measure, weight) {
    text = str(text);
    if (!text) return { lines: [], size: maxSize, truncated: false };
    // Prefer fewer lines while the type stays large (≥ 70% of max): "Saturday, January 16" on one
    // line rather than "Saturday, January / 16".
    var floor = Math.max(minSize, Math.round(maxSize * 0.7));
    for (var n = 1; n < maxLines; n++) {
      for (var s1 = maxSize; s1 >= floor; s1 = Math.floor(s1 * 0.96)) {
        var l1 = wrap(text, s1, maxW, n, measure, weight);
        if (l1) return { lines: l1, size: s1, truncated: false };
      }
    }
    for (var s = maxSize; s >= minSize; s = Math.floor(s * 0.94)) {
      var lines = wrap(text, s, maxW, maxLines, measure, weight);
      if (lines) return { lines: lines, size: s, truncated: false };
      if (s === minSize) break;
      if (Math.floor(s * 0.94) < minSize) s = Math.ceil(minSize / 0.94);
    }
    // Doesn't fit even at the minimum: keep the first lines and end with an ellipsis.
    var words = text.split(' '), out = [], cur = '';
    for (var i = 0; i < words.length && out.length < maxLines; i++) {
      var t = cur ? cur + ' ' + words[i] : words[i];
      if (measure(t + '…', minSize, weight) <= maxW) cur = t; else { out.push(cur || words[i]); cur = ''; if (out.length < maxLines) cur = words[i]; }
    }
    if (cur && out.length < maxLines) out.push(cur);
    var last = out.length - 1;
    while (last >= 0 && measure(out[last] + '…', minSize, weight) > maxW && out[last].length > 1) out[last] = out[last].slice(0, -1);
    if (last >= 0) out[last] = out[last].replace(/[ ,.;:]+$/, '') + '…';
    return { lines: out, size: minSize, truncated: true };
  }

  /**
   * Pure layout. model: { format, design, text:{band,date,time,venue,address,message}, hasLogo, hasImage }
   * measure(text, size, weight) -> width in px.
   * -> { W, H, items:[{key, lines, size, x, y, w, lineH, weight}], logoBox, imageBox, warnings:[] }
   */
  function layoutFlyer(model, measure) {
    var f = FORMATS[model.format] || FORMATS.phone;
    var W = f.w, H = f.h, k = W / 1080;               // scale from the phone design
    var m = Math.round(70 * k), maxW = W - 2 * m;
    var t = model.text || {};
    var warnings = [];
    var items = [];
    var spec = [
      ['band', t.band, 112, 56, 2, 'heavy'],
      ['date', t.date, 104, 52, 2, 'heavy'],
      ['time', t.time, 64, 36, 1, 'bold'],
      ['venue', t.venue, 72, 34, 3, 'heavy'],
      ['address', t.address, 44, 26, 2, 'normal'],
      ['message', t.message, 50, 28, 3, 'italic']
    ];
    var fitted = {};
    spec.forEach(function (sp) {
      var r = fitText(sp[1], maxW, Math.round(sp[2] * k), Math.round(sp[3] * k), sp[4], measure, sp[5]);
      fitted[sp[0]] = { lines: r.lines, size: r.size, weight: sp[5] };
      if (r.truncated) warnings.push(sp[0] + ' was shortened to fit — edit it to say it in fewer words');
    });
    // Bottom block: date, time, venue, address, message stacked upward from the bottom margin.
    var y = H - m;
    var order = ['message', 'address', 'venue', 'time', 'date'];
    var gap = Math.round(18 * k);
    order.forEach(function (key) {
      var it = fitted[key];
      if (!it.lines.length) return;
      var lineH = Math.round(it.size * 1.16);
      var h = lineH * it.lines.length;
      y -= h;
      items.unshift({ key: key, lines: it.lines, size: it.size, x: m, y: y, w: maxW, lineH: lineH, weight: it.weight });
      y -= gap + (key === 'venue' ? Math.round(6 * k) : 0);
    });
    var textTop = y;
    // Top block: logo (if any) then band name.
    var top = m + Math.round(model.format === 'print' ? 40 * k : 60 * k);
    var logoBox = null;
    if (model.hasLogo) {
      logoBox = { x: W / 2 - W * 0.3, y: top, w: W * 0.6, h: Math.round(H * 0.13) };
      top += logoBox.h + Math.round(24 * k);
    }
    var b = fitted.band;
    if (b.lines.length) {
      var bLineH = Math.round(b.size * 1.12);
      items.unshift({ key: 'band', lines: b.lines, size: b.size, x: m, y: top, w: maxW, lineH: bLineH, weight: b.weight });
      top += bLineH * b.lines.length;
    }
    // Venue artwork sits between the band name and the details.
    var imageBox = null;
    if (model.design === 'venue-art') {
      var avail = textTop - top - 2 * gap;
      imageBox = { x: m, y: top + gap, w: maxW, h: Math.max(0, avail) };
      if (avail < H * 0.15) warnings.push('Little room is left for the venue artwork — shorten the text');
    }
    if (textTop < top) warnings.push('The text overlaps the band name — shorten the message');
    return { W: W, H: H, margin: m, items: items, logoBox: logoBox, imageBox: imageBox, textTop: textTop, warnings: warnings };
  }

  function fontFor(item) {
    var fam = (item.weight === 'heavy' || item.weight === 'bold') ? FONT : BODY;
    var style = item.weight === 'italic' ? 'italic 600 ' : (item.weight === 'normal' ? '500 ' : '');
    return style + item.size + 'px ' + fam;
  }
  function canvasMeasure(ctx) {
    return function (text, size, weight) { ctx.font = fontFor({ size: size, weight: weight }); return ctx.measureText(text).width; };
  }
  /** Draw image into box with a normalised crop (cover) or whole (contain). */
  function drawImage(ctx, img, box, crop, contain) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    if (contain) {
      var s = Math.min(box.w / iw, box.h / ih), dw = iw * s, dh = ih * s;
      ctx.drawImage(img, box.x + (box.w - dw) / 2, box.y + (box.h - dh) / 2, dw, dh);
      return { sx: 0, sy: 0, sw: iw, sh: ih, scaleX: s, scaleY: s };
    }
    var aspect = box.w / box.h;
    var c = crop || null;
    if (!c) { var ia = iw / ih; c = ia > aspect ? { x: (1 - aspect / ia) / 2, y: 0, w: aspect / ia, h: 1 } : { x: 0, y: (1 - ia / aspect) / 2, w: 1, h: ia / aspect }; }
    // Keep the crop's pixel aspect equal to the box (no stretching).
    var sw = c.w * iw, sh = sw / aspect;
    if (sh > c.h * ih + 0.5) { sh = c.h * ih; sw = sh * aspect; }
    var sx = Math.max(0, Math.min(iw - sw, c.x * iw)), sy = Math.max(0, Math.min(ih - sh, c.y * ih));
    ctx.drawImage(img, sx, sy, sw, sh, box.x, box.y, box.w, box.h);
    return { sx: sx, sy: sy, sw: sw, sh: sh, scaleX: box.w / sw, scaleY: box.h / sh };
  }

  /**
   * Draw the flyer. canvas sized to the format. model as layoutFlyer plus
   * images: { background, logo, venueArt } (loaded Image elements or null), crop (for this format),
   * colors: { accent }. Returns { layout, drawn: { background:{scaleX,scaleY}|null } }.
   */
  function render(canvas, model) {
    var f = FORMATS[model.format] || FORMATS.phone;
    canvas.width = f.w; canvas.height = f.h;
    var ctx = canvas.getContext('2d');
    var imgs = model.images || {};
    var accent = (model.colors && model.colors.accent) || '#f5c518';
    var bg = model.design === 'venue-art' ? null : imgs.background;
    var lay = layoutFlyer(Object.assign({}, model, { hasLogo: !!imgs.logo, hasImage: !!bg }), canvasMeasure(ctx));
    var W = lay.W, H = lay.H;
    // Background.
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0b1633'); g.addColorStop(1, '#1d0b2e');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var drawnBg = null;
    if (bg) {
      drawnBg = drawImage(ctx, bg, { x: 0, y: 0, w: W, h: H }, model.crop, false);
    } else if (model.design !== 'venue-art' || !imgs.venueArt) {
      // No photo: an intentional monogram rather than an empty box.
      ctx.save();
      ctx.globalAlpha = 0.16; ctx.fillStyle = accent;
      ctx.font = Math.round(W * 0.62) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(initials((model.text || {}).band), W / 2, H * 0.42);
      ctx.restore();
      ctx.fillStyle = accent; ctx.fillRect(lay.margin, H * 0.55, W - 2 * lay.margin, Math.max(4, Math.round(W * 0.006)));
    }
    // Readability: darken behind the text block (and a little at the top).
    var shade = ctx.createLinearGradient(0, Math.max(0, lay.textTop - H * 0.12), 0, H);
    shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(0.35, 'rgba(0,0,0,0.55)'); shade.addColorStop(1, 'rgba(0,0,0,0.82)');
    ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
    var topShade = ctx.createLinearGradient(0, 0, 0, H * 0.3);
    topShade.addColorStop(0, 'rgba(0,0,0,0.55)'); topShade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = topShade; ctx.fillRect(0, 0, W, H * 0.3);
    if (lay.imageBox && imgs.venueArt && lay.imageBox.h > 0) drawImage(ctx, imgs.venueArt, lay.imageBox, null, true);
    if (lay.logoBox && imgs.logo) drawImage(ctx, imgs.logo, lay.logoBox, null, true);
    // Text.
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    lay.items.forEach(function (it) {
      ctx.font = fontFor(it);
      ctx.fillStyle = it.key === 'date' ? accent : '#ffffff';
      ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = Math.round(it.size * 0.18); ctx.shadowOffsetY = Math.round(it.size * 0.05);
      it.lines.forEach(function (line, i) { ctx.fillText(line, W / 2, it.y + i * it.lineH); });
    });
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // A cancellation (or other) stamp across the image, for a replacement post.
    if (model.stamp) {
      ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.rotate(-0.18);
      var sh = Math.round(H * 0.11);
      ctx.fillStyle = 'rgba(214,40,57,0.92)'; ctx.fillRect(-W, -sh / 2, 2 * W, sh);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = Math.round(sh * 0.62) + 'px ' + FONT; ctx.fillText(String(model.stamp), 0, 0);
      ctx.restore();
    }
    return { layout: lay, drawn: { background: drawnBg } };
  }

  /** "Sat, Dec 12" and "Show 8:00 PM" from a gig. */
  function gigText(ev, det, bandName, venue) {
    var date = '';
    if (ev && /^\d{4}-\d{2}-\d{2}$/.test(ev.date || '')) {
      var d = new Date(Number(ev.date.slice(0, 4)), Number(ev.date.slice(5, 7)) - 1, Number(ev.date.slice(8, 10)));
      date = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    }
    det = det || {};
    var v = venue || {};
    var addr = v.street || v.city ? [v.street, v.city].filter(Boolean).join(', ') : [det.street, det.city].filter(Boolean).join(', ') || det.address || '';
    return {
      band: str(bandName),
      date: date,
      time: det.settime ? 'Show ' + str(det.settime) : '',
      venue: str(v.name || det.venue || (ev && ev.note) || ''),
      address: str(addr),
      message: ''
    };
  }

  return { FORMATS: FORMATS, DESIGNS: DESIGNS, wrap: wrap, fitText: fitText, layoutFlyer: layoutFlyer, render: render, drawImage: drawImage, gigText: gigText, initials: initials, fontFor: fontFor };
});
