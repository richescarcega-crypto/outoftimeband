/**
 * OOT_BAND_FLYER — gig flyers for any band, drawn on a canvas from the gig's details.
 *
 * (Out of Time's own flyer editor and its 30 templates stay as they are for r968; their
 * artwork is baked in, so they aren't used for other bands.)
 *
 * Designs (what a band picks from, as thumbnails of its own gig):
 *   'band-photo'  Band spotlight — the group photo full-bleed, the band's logo and name lead.
 *   'venue-art'   Venue marquee  — the venue's name in lights over its artwork; the band lettering below.
 *   'type'        Type-led       — big lettering and colour; a strong poster with no photo at all.
 *   'custom'      (older saved flyers: a chosen image, drawn as Band spotlight)
 * Formats: 'phone' (Story 1080×1920), 'feed' (1080×1350), 'print' (Letter 2550×3300). Each keeps its own framing.
 * Every text line stays editable and is laid out by layoutFlyer(), which fits each line to its box (smaller type,
 * then wrapping, then an ellipsis with a warning) so nothing is clipped.
 * Text keys: band, catch (catchphrase), date, time, venue, address, details (doors · cover · tickets), message.
 * Only public details: the gig's load-in, sound check, booking contact and private notes are never passed in.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_BAND_FLYER = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FORMATS = { phone: { w: 1080, h: 1920, label: 'Story', long: 'Story (1080×1920)' }, feed: { w: 1080, h: 1350, label: 'Feed', long: 'Feed post (1080×1350)' }, print: { w: 2550, h: 3300, label: 'Print', long: 'Print (Letter, 8.5×11 in)' } };
  var DESIGNS = { 'band-photo': 'Band spotlight', 'venue-art': 'Venue marquee', type: 'Type-led' };
  var FONT = '"Russo One","Arial Black",Arial,sans-serif';
  var BODY = '"Exo 2",Arial,sans-serif';

  function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  function initials(name) { return str(name).split(' ').filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join('') || '♪'; }
  function designOf(d) { return d === 'custom' ? 'band-photo' : (DESIGNS[d] ? d : 'band-photo'); }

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

  // Type sizes per design (on the 1080-wide Story; scaled for other formats): [max, min, lines, weight].
  var SPECS = {
    'band-photo': { band: [112, 56, 2, 'heavy'], catch: [46, 28, 2, 'italic'], date: [104, 52, 2, 'heavy'], time: [64, 36, 1, 'bold'], venue: [72, 34, 3, 'heavy'], address: [44, 26, 2, 'normal'], details: [42, 26, 2, 'bold'], message: [50, 28, 3, 'italic'] },
    'venue-art': { kicker: [44, 30, 1, 'bold'], venue: [104, 44, 3, 'heavy'], band: [92, 48, 2, 'heavy'], catch: [42, 26, 2, 'italic'], date: [96, 50, 2, 'heavy'], time: [60, 34, 1, 'bold'], address: [42, 26, 2, 'normal'], details: [40, 26, 2, 'bold'], message: [46, 28, 3, 'italic'] },
    type: { band: [196, 64, 3, 'heavy'], catch: [52, 30, 2, 'italic'], date: [108, 54, 2, 'heavy'], time: [70, 38, 1, 'bold'], venue: [76, 36, 3, 'heavy'], address: [44, 26, 2, 'normal'], details: [44, 26, 2, 'bold'], message: [50, 28, 3, 'italic'] }
  };

  /**
   * Pure layout. model: { format, design, text:{band,catch,date,time,venue,address,details,message}, hideBand, hasLogo }
   * measure(text, size, weight) -> width in px.
   * -> { W, H, margin, design, items:[{key, lines, size, x, y, w, lineH, weight}], logoBox, imageBox, marqueeBox, textTop, warnings:[] }
   */
  function layoutFlyer(model, measure) {
    var f = FORMATS[model.format] || FORMATS.phone;
    var W = f.w, H = f.h, k = W / 1080;               // scale from the Story design
    var short = H / W < 1.4;                           // feed (4:5) is short: smaller type, tighter gaps
    var ks = short ? k * 0.84 : k;
    var m = Math.round(70 * k), maxW = W - 2 * m;
    var design = designOf(model.design);
    var spec = SPECS[design];
    var t = Object.assign({}, model.text || {});
    if (model.hideBand) t.band = '';
    if (design === 'venue-art') t.kicker = t.venue ? 'LIVE AT' : '';
    var warnings = [];
    var fitted = {};
    Object.keys(spec).forEach(function (key) {
      var sp = spec[key];
      var w = design === 'venue-art' && key === 'venue' ? maxW - Math.round(60 * k) : maxW;
      var big = short && design === 'type' && key === 'band' ? 0.8 : 1;   // Feed and Print are shorter: the lettering steps down so the details keep their room
      var r = fitText(key === 'kicker' ? t.kicker : t[key], w, Math.round(sp[0] * ks * big), Math.round(sp[1] * ks), sp[2], measure, sp[3]);
      fitted[key] = { lines: r.lines, size: r.size, weight: sp[3], w: w };
      if (r.truncated) warnings.push(key + ' was shortened to fit — edit it to say it in fewer words');
    });
    var items = [];
    var gap = Math.round((short ? 12 : 18) * k);
    var add = function (key, y, x) {
      var it = fitted[key]; if (!it || !it.lines.length) return y;
      var lineH = Math.round(it.size * (it.weight === 'heavy' ? 1.12 : 1.18));
      items.push({ key: key, lines: it.lines, size: it.size, x: x || m, y: y, w: it.w, lineH: lineH, weight: it.weight });
      return y + lineH * it.lines.length;
    };
    var stackUp = function (keys, bottom) {
      var y = bottom;
      keys.forEach(function (key) {
        var it = fitted[key]; if (!it || !it.lines.length) return;
        var lineH = Math.round(it.size * (it.weight === 'heavy' ? 1.12 : 1.18));
        y -= lineH * it.lines.length;
        items.push({ key: key, lines: it.lines, size: it.size, x: m, y: y, w: it.w, lineH: lineH, weight: it.weight });
        y -= gap + (key === 'venue' ? Math.round(6 * k) : 0);
      });
      return y;
    };
    var top = m + Math.round(model.format === 'print' ? 40 * k : (short ? 30 * k : 60 * k));
    var logoBox = null, imageBox = null, marqueeBox = null, textTop;

    if (design === 'venue-art') {
      // Marquee: LIVE AT / the venue's name in a lit frame, its artwork, then the band lettering and the details.
      var mq0 = top;
      top = add('kicker', top + Math.round(24 * k), m) + Math.round(6 * k);
      top = add('venue', top, m + Math.round(30 * k));
      marqueeBox = { x: m - Math.round(10 * k), y: mq0, w: maxW + Math.round(20 * k), h: top - mq0 + Math.round(24 * k) };
      top = marqueeBox.y + marqueeBox.h + gap;
      textTop = stackUp(['message', 'details', 'address', 'time', 'date'], H - m);
      // Band lettering just above the date: logo (small), band name, catchphrase.
      var bandTop = textTop;
      ['catch', 'band'].forEach(function (key) {
        var it = fitted[key]; if (!it || !it.lines.length) return;
        var lineH = Math.round(it.size * (it.weight === 'heavy' ? 1.12 : 1.18));
        bandTop -= lineH * it.lines.length;
        items.push({ key: key, lines: it.lines, size: it.size, x: m, y: bandTop, w: it.w, lineH: lineH, weight: it.weight });
        bandTop -= gap;
      });
      if (model.hasLogo) { var lh0 = Math.round(H * (short ? 0.07 : 0.08)); bandTop -= lh0; logoBox = { x: W / 2 - W * 0.25, y: bandTop, w: W * 0.5, h: lh0 }; bandTop -= gap; }
      textTop = bandTop;
      var avail = textTop - top - gap;
      imageBox = { x: m, y: top, w: maxW, h: Math.max(0, avail) };
      if (avail < H * 0.12) warnings.push('Little room is left for the venue artwork — shorten the text');
    } else {
      if (model.hasLogo) {
        logoBox = { x: W / 2 - W * 0.3, y: top, w: W * 0.6, h: Math.round(H * (design === 'type' ? 0.09 : (short ? 0.1 : 0.13))) };
        top += logoBox.h + Math.round(24 * k);
      }
      top = add('band', top);
      top = add('catch', top + (fitted.catch && fitted.catch.lines.length ? Math.round(10 * k) : 0));
      textTop = stackUp(['message', 'details', 'address', 'venue', 'time', 'date'], H - m);
    }
    items.sort(function (a, b) { return a.y - b.y; });
    if (textTop < top) warnings.push('The text overlaps the band name — shorten the message');
    return { W: W, H: H, margin: m, design: design, items: items, logoBox: logoBox, imageBox: imageBox, marqueeBox: marqueeBox, textTop: textTop, warnings: warnings };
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
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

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
    var design = designOf(model.design);
    var lay = layoutFlyer(Object.assign({}, model, { hasLogo: !!imgs.logo }), canvasMeasure(ctx));
    var W = lay.W, H = lay.H, k = W / 1080;
    var drawnBg = null;
    // Background.
    var g = ctx.createLinearGradient(0, 0, W, H);
    if (design === 'type') { g.addColorStop(0, '#101a3d'); g.addColorStop(0.55, '#2a0f45'); g.addColorStop(1, '#4a0f2e'); }
    else { g.addColorStop(0, '#0b1633'); g.addColorStop(1, '#1d0b2e'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (design === 'band-photo') {
      if (imgs.background && model.crop && model.crop.fit) {
        // "Show the whole photo": a wide group photo keeps everyone in, over a soft, darkened copy of itself.
        ctx.save(); try { ctx.filter = 'blur(' + Math.round(24 * k) + 'px) brightness(0.5)'; } catch (e) {}
        drawImage(ctx, imgs.background, { x: 0, y: 0, w: W, h: H }, null, false); ctx.restore();
        var iw = imgs.background.naturalWidth || imgs.background.width, ih = imgs.background.naturalHeight || imgs.background.height;
        var bw = W, bh = Math.min(H * 0.62, W * ih / iw); bw = bh * iw / ih;
        var by = Math.max(lay.logoBox ? lay.logoBox.y + lay.logoBox.h * 0.6 : H * 0.18, (lay.textTop - bh) / 2 + H * 0.04);
        drawnBg = drawImage(ctx, imgs.background, { x: (W - bw) / 2, y: Math.min(by, lay.textTop - bh * 0.85), w: bw, h: bh }, null, true);
      } else if (imgs.background) drawnBg = drawImage(ctx, imgs.background, { x: 0, y: 0, w: W, h: H }, model.crop, false);
      else {
        ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = accent;
        ctx.font = Math.round(W * 0.62) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(initials((model.text || {}).band), W / 2, H * 0.42); ctx.restore();
      }
      // Readability: darken behind the text block (and a little at the top).
      var shade = ctx.createLinearGradient(0, Math.max(0, lay.textTop - H * 0.12), 0, H);
      shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(0.35, 'rgba(0,0,0,0.55)'); shade.addColorStop(1, 'rgba(0,0,0,0.82)');
      ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
      var topShade = ctx.createLinearGradient(0, 0, 0, H * 0.32);
      topShade.addColorStop(0, 'rgba(0,0,0,0.6)'); topShade.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topShade; ctx.fillRect(0, 0, W, H * 0.32);
    } else if (design === 'type') {
      // Bold stripes in the band's accent, and the monogram as texture.
      ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = accent;
      ctx.translate(W / 2, H * 0.52); ctx.rotate(-0.22);
      ctx.fillRect(-W, -Math.round(14 * k), 2 * W, Math.round(28 * k));
      ctx.globalAlpha = 0.35; ctx.fillRect(-W, Math.round(40 * k), 2 * W, Math.round(10 * k));
      ctx.restore();
      ctx.save(); ctx.globalAlpha = 0.07; ctx.fillStyle = '#ffffff';
      ctx.font = Math.round(W * 0.7) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(initials((model.text || {}).band), W / 2, H * 0.52); ctx.restore();
    } else {
      // Marquee: the venue's artwork (or the band's photo, dimmed) in a framed window; the name in lights.
      var ib = lay.imageBox;
      if (ib && ib.h > 0) {
        ctx.save(); roundRect(ctx, ib.x, ib.y, ib.w, ib.h, Math.round(24 * k)); ctx.clip();
        ctx.fillStyle = '#05070f'; ctx.fillRect(ib.x, ib.y, ib.w, ib.h);
        if (imgs.venueArt) drawImage(ctx, imgs.venueArt, ib, null, true);
        else if (imgs.background) { drawnBg = drawImage(ctx, imgs.background, ib, model.crop, false); }
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = Math.max(2, Math.round(3 * k)); roundRect(ctx, ib.x, ib.y, ib.w, ib.h, Math.round(24 * k)); ctx.stroke();
      }
      var mq = lay.marqueeBox;
      if (mq) {
        ctx.fillStyle = '#140b03'; roundRect(ctx, mq.x, mq.y, mq.w, mq.h, Math.round(18 * k)); ctx.fill();
        ctx.strokeStyle = accent; ctx.lineWidth = Math.max(3, Math.round(6 * k)); roundRect(ctx, mq.x, mq.y, mq.w, mq.h, Math.round(18 * k)); ctx.stroke();
        var r = Math.max(3, Math.round(7 * k)), step = Math.round(34 * k);
        ctx.fillStyle = '#ffd75e'; ctx.shadowColor = '#ffb703'; ctx.shadowBlur = Math.round(14 * k);
        for (var bx = mq.x + step / 2; bx < mq.x + mq.w; bx += step) { [mq.y + Math.round(12 * k), mq.y + mq.h - Math.round(12 * k)].forEach(function (by) { ctx.beginPath(); ctx.arc(bx, by, r, 0, Math.PI * 2); ctx.fill(); }); }
        ctx.shadowBlur = 0;
      }
    }
    if (lay.logoBox && imgs.logo) drawImage(ctx, imgs.logo, lay.logoBox, null, true);
    // Text.
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    lay.items.forEach(function (it) {
      ctx.font = fontFor(it);
      var col = '#ffffff';
      if (it.key === 'date') col = accent;
      if (it.key === 'kicker') col = accent;
      if (it.key === 'venue' && design === 'venue-art') col = '#fff3c4';
      if (it.key === 'details') col = design === 'type' ? '#ffffff' : '#ffe9a8';
      ctx.fillStyle = col;
      ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = Math.round(it.size * 0.18); ctx.shadowOffsetY = Math.round(it.size * 0.05);
      if (it.key === 'venue' && design === 'venue-art') { ctx.shadowColor = 'rgba(255,183,3,0.7)'; ctx.shadowBlur = Math.round(it.size * 0.3); ctx.shadowOffsetY = 0; }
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

  /** "Saturday, January 16" and "Show 8:00 PM" from a gig. */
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
  /** Public details line: "Doors 7 PM · $10 cover · Tickets at lanternroom.example". */
  function detailsLine(x) {
    x = x || {};
    return [x.doors ? 'Doors ' + str(x.doors) : '', x.cover ? str(x.cover) : '', x.tickets ? 'Tickets: ' + str(x.tickets) : ''].filter(Boolean).join(' · ');
  }
  /** A caption to post with the image: public show details only. */
  function caption(text, extras) {
    var t = text || {};
    var lines = [];
    lines.push([str(t.band), str(t.venue)].filter(Boolean).join(' at ') + (t.catch ? ' — ' + str(t.catch) : ''));
    lines.push([str(t.date), str(t.time)].filter(Boolean).join(' · '));
    if (t.address) lines.push(str(t.address));
    var d = detailsLine(extras);
    if (d) lines.push(d);
    if (t.message) lines.push(str(t.message));
    return lines.filter(Boolean).join('\n');
  }

  return { FORMATS: FORMATS, DESIGNS: DESIGNS, designOf: designOf, wrap: wrap, fitText: fitText, layoutFlyer: layoutFlyer, render: render, drawImage: drawImage, gigText: gigText, detailsLine: detailsLine, caption: caption, initials: initials, fontFor: fontFor };
});
