/**
 * OOT_BAND_FLYER — gig flyers for any band, drawn on a canvas from the gig's details.
 *
 * (Out of Time's own flyer editor and its 30 templates stay as they are for r968; their
 * artwork is baked in, so they aren't used for other bands.)
 *
 * Designs (what a band picks from, as thumbnails of its own gig):
 *   'band-photo'  Band spotlight — the group photo full-bleed, the band's logo and name lead.
 *   'venue-art'   Venue marquee  — the venue's name in lights over its artwork; the band lettering below.
 *   'club'        Club stage     — a Southern California show night: lights, palms, a crowd, the band's name in neon.
 *                                   Unbranded (no venue's sign) unless the booked venue's own picture is used.
 *   'type'        Type-led       — big lettering and colour; a strong poster with no photo at all.
 * Band spotlight on the band's own poster artwork (model.art.poster: its logo and name are part of the art) puts the
 * gig's details in the art's text panel instead of drawing the logo and name again.
 * Logos: a round emblem on a plain square (white, grey, black or transparent) is cut out as a clean circle with a ring;
 * a wordmark is trimmed of its plain margin and keeps its shape; logoShape 'original' draws the file as it is.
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

  // The one Format control's names (the export sizes are unchanged): a 4:5 social post, a 9:16 full-screen story, US Letter print.
  var FORMATS = { phone: { w: 1080, h: 1920, label: 'Full-screen story', shape: '9:16', long: 'Full-screen story · 9:16 (1080×1920)' }, feed: { w: 1080, h: 1350, label: 'Social post', shape: '4:5', long: 'Social post · 4:5 (1080×1350)' }, print: { w: 2550, h: 3300, label: 'Print poster', sub: '8½ × 11', shape: '8½ × 11 in', long: 'Print poster · 8½ × 11 in (2550×3300)' } };
  /** The order the Format control shows them in. */
  var FORMAT_ORDER = ['feed', 'phone', 'print'];
  var DESIGNS = { 'band-photo': 'Band spotlight', 'venue-art': 'Venue marquee', club: 'Club stage', type: 'Type-led' };
  var FONT = '"Russo One","Arial Black",Arial,sans-serif';
  var BODY = '"Exo 2",Arial,sans-serif';

  function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }
  /**
   * A band's two-letter mark (BAND-MARK-THE, Dec 24): "The Low Tide Trio" is LT, not TL; "Mary and the Mavericks" is
   * MM, not MA. A leading The/A/An and the small joining words after the first word (and, the, of, &, 'n') are
   * skipped; a one-word name keeps its word ("The" is T). Used for every band mark: band bar, tab headers, Choose a band, flyer logo art.
   */
  var MARK_LEAD = { the: 1, a: 1, an: 1 };
  var MARK_JOIN = { and: 1, the: 1, of: 1, '&': 1, '+': 1, 'n': 1, "'n'": 1, "n'": 1, "'n": 1 };
  function initials(name) {
    var all = str(name).split(/\s+/).filter(Boolean);
    var w = all.slice();
    if (w.length > 1 && MARK_LEAD[w[0].toLowerCase()]) w.shift();
    w = w.filter(function (x, i) { return i === 0 || !MARK_JOIN[x.toLowerCase()]; });
    if (!w.length) w = all;
    return w.slice(0, 2).map(function (x) { var c = x.replace(/^[^0-9A-Za-z\u00C0-\uFFFF]+/, '').charAt(0) || x.charAt(0); return c.toUpperCase(); }).join('') || '♪';
  }
  /** 'finished': a poster the band already made, used as it is (nothing drawn over it); not one of the four looks. */
  function designOf(d) { return d === 'finished' ? 'finished' : (d === 'custom' ? 'band-photo' : (DESIGNS[d] ? d : 'band-photo')); }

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
    // Band spotlight on the band's own poster artwork (its logo and name are in the art): the details fill its text panel.
    poster: { date: [100, 50, 1, 'heavy'], time: [58, 34, 1, 'bold'], venue: [74, 36, 2, 'heavy'], address: [42, 26, 2, 'normal'], details: [40, 26, 2, 'bold'], message: [44, 28, 2, 'italic'] },
    'venue-art': { kicker: [34, 24, 1, 'bold'], venue: [76, 40, 2, 'heavy'], band: [96, 48, 2, 'heavy'], catch: [42, 26, 2, 'italic'], date: [96, 50, 2, 'heavy'], time: [60, 34, 1, 'bold'], address: [42, 26, 2, 'normal'], details: [40, 26, 2, 'bold'], message: [46, 28, 3, 'italic'] },
    club: { band: [118, 56, 2, 'heavy'], catch: [44, 26, 2, 'italic'], date: [96, 50, 2, 'heavy'], time: [60, 34, 1, 'bold'], venue: [70, 34, 2, 'heavy'], address: [42, 26, 2, 'normal'], details: [40, 26, 2, 'bold'], message: [46, 28, 3, 'italic'] },
    type: { band: [196, 64, 3, 'heavy'], catch: [52, 30, 2, 'italic'], date: [108, 54, 2, 'heavy'], time: [70, 38, 1, 'bold'], venue: [76, 36, 3, 'heavy'], address: [44, 26, 2, 'normal'], details: [44, 26, 2, 'bold'], message: [50, 28, 3, 'italic'] }
  };

  /**
   * Pure layout. model: { format, design, text:{band,catch,date,time,venue,address,details,message}, hideBand, hasLogo,
   *   logo: { round, aspect } (what the logo's artwork is: a disc, or a shape w/h), art: { poster, panelTop } (Band spotlight
   *   on poster artwork that already carries the band's logo and name; panelTop = where its text panel starts, as a share
   *   of the artwork's height) }
   * measure(text, size, weight) -> width in px.
   * -> { W, H, margin, design, poster, items:[{key, lines, size, x, y, w, lineH, weight}], logoBox, logoRound, imageBox, marqueeBox,
   *      panelBox, artBox, neonBox, floorY, textTop, warnings:[] }
   */
  function layoutFlyer(model, measure) {
    var f = FORMATS[model.format] || FORMATS.phone;
    var W = f.w, H = f.h, k = W / 1080;               // scale from the Story design
    var short = H / W < 1.4;                           // feed (4:5) and print (Letter) are shorter than Story
    var feed = H / W < 1.3;
    var ks = feed ? k * 0.84 : k;
    var m = Math.round(70 * k), maxW = W - 2 * m;
    var design = designOf(model.design);
    // A finished poster: the band's own artwork carries every word, so nothing is laid out over it.
    if (design === 'finished') return { W: W, H: H, margin: m, design: design, poster: false, finished: true, items: [], logoBox: null, logoRound: false, imageBox: null, marqueeBox: null,
      panelBox: null, artBox: null, neonBox: null, floorY: null, textTop: H, warnings: [] };
    var poster = design === 'band-photo' && !!(model.art && model.art.poster);
    var spec = SPECS[poster ? 'poster' : design];
    var t = Object.assign({}, model.text || {});
    if (model.hideBand) t.band = '';
    if (design === 'venue-art') t.kicker = t.venue ? 'LIVE AT' : '';
    var lg = model.logo || {};
    var logoRound = !!(model.hasLogo && lg.round);
    var warnings = [];
    var fitted = {};
    var fit = function (scale) {
      fitted = {};
      Object.keys(spec).forEach(function (key) {
        var sp = spec[key];
        var w = (design === 'venue-art' && (key === 'venue' || key === 'kicker')) ? maxW - Math.round(90 * k) : (design === 'club' && (key === 'band' || key === 'catch') ? maxW - Math.round(60 * k) : maxW);
        var big = feed && design === 'type' && key === 'band' ? 0.8 : 1;   // Feed is shorter: the lettering steps down so the details keep their room
        var r = fitText(key === 'kicker' ? t.kicker : t[key], w, Math.round(sp[0] * ks * big * scale), Math.round(sp[1] * ks), sp[2], measure, sp[3]);
        fitted[key] = { lines: r.lines, size: r.size, weight: sp[3], w: w, truncated: r.truncated };
      });
    };
    var gap = Math.round((feed ? 12 : 18) * k);
    var items = [];
    // The widest line as drawn (a piece's box hugs its words, so a moved piece can go right up to the page's edge).
    var twOf = function (it) { var w = 0; it.lines.forEach(function (l) { w = Math.max(w, measure(l, it.size, it.weight)); }); return Math.min(it.w, Math.ceil(w)); };
    var lineHOf = function (it) { return Math.round(it.size * (it.weight === 'heavy' ? 1.12 : 1.18)); };
    var heightOf = function (keys) { var h = 0, n = 0; keys.forEach(function (key) { var it = fitted[key]; if (it && it.lines.length) { h += lineHOf(it) * it.lines.length; n++; } }); return h + Math.max(0, n - 1) * gap; };
    var add = function (key, y, x) {
      var it = fitted[key]; if (!it || !it.lines.length) return y;
      var lineH = lineHOf(it);
      items.push({ key: key, lines: it.lines, size: it.size, x: x || m, y: y, w: it.w, tw: twOf(it), lineH: lineH, weight: it.weight });
      return y + lineH * it.lines.length;
    };
    var stackDown = function (keys, y) { keys.forEach(function (key) { var it = fitted[key]; if (!it || !it.lines.length) return; y = add(key, y) + gap; }); return y - gap; };
    var stackUp = function (keys, bottom) {
      var y = bottom;
      keys.forEach(function (key) {
        var it = fitted[key]; if (!it || !it.lines.length) return;
        var lineH = lineHOf(it);
        y -= lineH * it.lines.length;
        items.push({ key: key, lines: it.lines, size: it.size, x: m, y: y, w: it.w, tw: twOf(it), lineH: lineH, weight: it.weight });
        y -= gap + (key === 'venue' ? Math.round(6 * k) : 0);
      });
      return y;
    };
    /** A logo box of about `d` across: a disc stays square; a wordmark keeps its shape within the width. */
    var logoBoxOf = function (d, y, maxWidth) {
      if (logoRound) return { x: W / 2 - d / 2, y: y, w: d, h: d };
      var a = Math.max(0.3, Math.min(6, Number(lg.aspect) || 1));
      var w = Math.min(maxWidth || maxW * 0.86, d * Math.sqrt(a) * 1.15), h = w / a;
      if (h > d) { h = d; w = h * a; }
      return { x: W / 2 - w / 2, y: y, w: w, h: h };
    };
    // FLYER-B-STORY-TOP (Dec 23): a Story starts below the top 250 px, where Instagram and Facebook lay their name bar
    // over every story (and where the editor's Undo and ⋮ float). Post and Print are unchanged.
    var top = m + Math.round(model.format === 'print' ? 40 * k : (feed ? 30 * k : 180 * k));
    var safeTop = top;   // (top moves down as the words are laid out; the QR card uses the page's own top edge)
    var bot = short ? m : m + Math.round(100 * k);   // and its words end above the bottom 170 px (the reply bar), without pushing a photo's logo up over faces
    var logoBox = null, imageBox = null, marqueeBox = null, panelBox = null, artBox = null, neonBox = null, floorY = null, textTop;
    var bottomKeys = ['message', 'details', 'address', 'venue', 'time', 'date'];

    if (poster) {
      // The artwork fills the page (Story) or the top square (Feed, Print); the details sit in its text panel.
      fit(1);
      var artH = feed || short ? W : H;
      artBox = { x: 0, y: 0, w: W, h: artH };
      var pTop = Math.round(artH * (Number(model.art.panelTop) || 0.72));
      if (artH < H) panelBox = { x: Math.round(m * 0.45), y: pTop, w: W - Math.round(m * 0.9), h: H - pTop - Math.round(m * 0.45) };
      var keys = ['date', 'time', 'venue', 'address', 'details', 'message'];
      var pBottom = H - Math.round(m * 0.8), pStart = pTop + Math.round(24 * k);
      var rule = artH === H && model.art.ruleAt ? Math.round(artH * model.art.ruleAt) : 0;   // the artwork's own divider line
      if (rule > pStart && rule < pBottom) {
        // Date and show time above the art's divider; where and the rest below it — never text across the line.
        var up = ['date', 'time'], down = ['venue', 'address', 'details', 'message'], ruleGap = Math.round(22 * k);
        var roomUp = rule - ruleGap - pStart, roomDown = pBottom - (rule + ruleGap);
        for (var sc0 = 1; sc0 >= 0.6 && (heightOf(up) > roomUp || heightOf(down) > roomDown); sc0 -= 0.04) fit(sc0);
        if (heightOf(up) > roomUp || heightOf(down) > roomDown) warnings.push('The details don\'t fit the artwork\'s panel — shorten the message or the address');
        stackDown(up, Math.round(pStart + Math.max(0, (roomUp - heightOf(up)) / 2)));
        stackDown(down, Math.round(rule + ruleGap + Math.max(0, (roomDown - heightOf(down)) / 2)));
      } else {
        var room = pBottom - pStart;
        for (var sc = 1; sc >= 0.6 && heightOf(keys) > room; sc -= 0.04) fit(sc);
        var hh = heightOf(keys);
        if (hh > room) warnings.push('The details don\'t fit the artwork\'s panel — shorten the message or the address');
        stackDown(keys, Math.round(pStart + Math.max(0, (room - hh) / 2)));
      }
      textTop = pTop;
    } else if (design === 'venue-art') {
      // The venue's picture across the top; LIVE AT + the venue on a lit sign across its lower edge; the band's logo
      // (a clear size) and name below; the date and details at the foot.
      var imgH = Math.round(H * (feed ? 0.36 : (short ? 0.38 : 0.42)));
      var done = false;
      for (var s2 = 1; s2 >= 0.62 && !done; s2 -= 0.08) {
        items = []; fit(s2 > 0.86 ? 1 : s2);
        var inner = heightOf(['kicker', 'venue']);
        var mqH = inner + Math.round(56 * k);
        var mqTop = imgH - Math.round(mqH * 0.5);
        marqueeBox = { x: m, y: mqTop, w: maxW, h: mqH };
        var yy = add('kicker', mqTop + Math.round(28 * k), m);
        add('venue', yy + Math.round(4 * k), m);
        var cur = mqTop + mqH + Math.round(26 * k);
        logoBox = null;
        if (model.hasLogo) { logoBox = logoBoxOf(Math.round(W * (feed ? 0.22 : 0.3) * s2), cur); cur += logoBox.h + Math.round(14 * k); }
        cur = add('band', cur);
        if (fitted.catch && fitted.catch.lines.length) cur = add('catch', cur + Math.round(6 * k));
        textTop = stackUp(['message', 'details', 'address', 'time', 'date'], H - bot);
        done = textTop >= cur;
      }
      imageBox = { x: 0, y: 0, w: W, h: imgH };
      if (!done) warnings.push('The text overlaps the band name — shorten the message');
    } else if (design === 'club') {
      // Club stage: the logo up in the lights, the band's name in neon, a crowd at the stage's edge, details below.
      var ok = false;
      for (var s3 = 1; s3 >= 0.62 && !ok; s3 -= 0.08) {
        items = []; fit(s3 > 0.86 ? 1 : s3);
        var c = top;
        logoBox = null;
        if (model.hasLogo) { logoBox = logoBoxOf(Math.round(W * (feed ? 0.24 : 0.34) * s3), c); c += logoBox.h + Math.round(30 * k); }
        var nb0 = c;
        c = add('band', c + Math.round(22 * k));
        if (fitted.catch && fitted.catch.lines.length) c = add('catch', c + Math.round(8 * k));
        neonBox = { x: m - Math.round(6 * k), y: nb0, w: maxW + Math.round(12 * k), h: c - nb0 + Math.round(26 * k) };
        if (!fitted.band.lines.length && !(fitted.catch && fitted.catch.lines.length)) neonBox = null;
        c = (neonBox ? neonBox.y + neonBox.h : c) + Math.round(20 * k);
        textTop = stackUp(bottomKeys, H - bot);
        floorY = Math.round(textTop - Math.round((feed ? 40 : 70) * k));
        ok = floorY - Math.round(60 * k) >= c;
      }
      if (!ok) warnings.push('The text overlaps the band name — shorten the message');
    } else if (design === 'band-photo' && model.photoFull) {
      // Band spotlight over a full-bleed photo: faces sit in the upper and middle of a group photo, so the logo and name
      // join the details at the foot instead of covering anyone.
      fit(1);
      textTop = stackUp(['catch', 'band'], stackUp(bottomKeys, H - bot) - Math.round(8 * k));
      if (model.hasLogo) {
        var ld = logoRound ? Math.round(W * (feed ? 0.17 : 0.22)) : Math.round(H * (feed ? 0.075 : 0.085));
        logoBox = logoRound ? logoBoxOf(ld, 0) : logoBoxOf(ld, 0, W * 0.5);
        logoBox.y = Math.round(textTop - logoBox.h + gap);
        textTop = logoBox.y;
      }
      if (textTop < m) warnings.push('The text covers the whole photo — shorten the message');
    } else {
      fit(1);
      if (model.hasLogo) {
        logoBox = logoRound ? logoBoxOf(Math.round(W * (design === 'type' ? 0.26 : (feed ? 0.26 : 0.36))), top)
          : logoBoxOf(Math.round(H * (design === 'type' ? 0.09 : (feed ? 0.1 : 0.13))), top, W * 0.6);
        top += logoBox.h + Math.round(24 * k);
      }
      top = add('band', top);
      top = add('catch', top + (fitted.catch && fitted.catch.lines.length ? Math.round(10 * k) : 0));
      textTop = stackUp(bottomKeys, H - bot);
      if (textTop < top) warnings.push('The text overlaps the band name — shorten the message');
    }
    Object.keys(fitted).forEach(function (key) { if (fitted[key].truncated && items.some(function (i) { return i.key === key; })) warnings.push(key + ' was shortened to fit — edit it to say it in fewer words'); });
    items.sort(function (a, b) { return a.y - b.y; });
    var lay = { W: W, H: H, margin: m, design: design, poster: poster, items: items, logoBox: logoBox, logoRound: logoRound, imageBox: imageBox, marqueeBox: marqueeBox,
      panelBox: panelBox, artBox: artBox, neonBox: neonBox, floorY: floorY, textTop: textTop, warnings: warnings, qrBox: null };
    // FLYER-B-QR: the ticket link as a QR code on a white card ("Scan for tickets" under it), in the first corner no other
    // piece uses, inside the Story's safe area. It is a piece like the logo: it can be dragged and resized.
    if (model.qr && model.qr.n) {
      var qs = Math.round(Math.min(W, H) * (model.format === 'print' ? 0.2 : 0.22)), qh = qs + Math.round(qs * 0.12);
      var taken = pieceBoxes(lay), free = function (b) { return Object.keys(taken).every(function (p) { var o = taken[p]; return b.x + b.w <= o.x || o.x + o.w <= b.x || b.y + b.h <= o.y || o.y + o.h <= b.y; }); };
      var spots = [[W - m - qs, safeTop], [m, safeTop], [W - m - qs, H - bot - qh], [m, H - bot - qh]].map(function (c) { return { x: c[0], y: c[1], w: qs, h: qh }; });
      var spot = spots.filter(free)[0];
      if (!spot) {   // words fill the corners (the type design): centre it in the tallest gap between pieces
        var ys = Object.keys(taken).map(function (p) { return taken[p]; }).sort(function (a, b) { return a.y - b.y; }), prev = safeTop, best = null;
        ys.concat([{ y: H - bot, h: 0 }]).forEach(function (o) { var g = o.y - prev; if (g >= qh + 2 * Math.round(12 * k) && (!best || g > best.g)) best = { g: g, y: prev }; prev = Math.max(prev, o.y + o.h); });
        if (best) spot = { x: Math.round((W - qs) / 2), y: Math.round(best.y + (best.g - qh) / 2), w: qs, h: qh };
        if (spot && !free(spot)) spot = null;
      }
      if (!spot) { spot = spots[2]; warnings.push('No free corner for the ticket QR code — drag a piece, or turn the code off in ⋮'); }
      lay.qrBox = spot;
    }
    return movePieces(lay, (model.pieces || {})[model.format in FORMATS ? model.format : 'phone']);
  }

  // ── Movable pieces (FLYER-B step 1) ──
  // The poster is four pieces a band can drag and resize: the logo, the band's name (with the catchphrase), the gig's
  // details (date, time, venue, address, doors/cover/tickets) and the special message. Each format keeps its own
  // placement (model.pieces[format][piece] = { dx, dy, s }: a move as a share of the page's width and height, and a size
  // from 0.5 to 2). A flyer with no placement saved is laid out exactly as before.
  var PIECES = { logo: [], name: ['band', 'catch', 'kicker'], details: ['date', 'time', 'venue', 'address', 'details'], message: ['message'], qr: [] };
  var PIECE_ORDER = ['logo', 'name', 'details', 'message', 'qr'];
  var QR_MIN = 0.85;
  function pieceOf(key) { for (var p in PIECES) if (PIECES[p].indexOf(key) >= 0) return p; return null; }
  function clampNum(v, lo, hi, dflt) { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt; }
  /** A saved placement, cleaned: unknown pieces and bad numbers are dropped (it comes from the band's saved flyer). */
  function cleanPlacement(pl) {
    var out = {};
    PIECE_ORDER.forEach(function (p) {
      var v = pl && pl[p]; if (!v || typeof v !== 'object') return;
      var c = { dx: clampNum(v.dx, -1, 1, 0), dy: clampNum(v.dy, -1, 1, 0), s: clampNum(v.s, 0.5, 2, 1) };
      if (c.dx || c.dy || c.s !== 1) out[p] = c;
    });
    return out;
  }
  /** Where each piece sits on the page now: { logo: {x, y, w, h}, ... } (only pieces on the poster). */
  function pieceBoxes(lay) {
    var boxes = {};
    if (lay.logoBox) boxes.logo = { x: lay.logoBox.x, y: lay.logoBox.y, w: lay.logoBox.w, h: lay.logoBox.h };
    if (lay.qrBox) boxes.qr = { x: lay.qrBox.x, y: lay.qrBox.y, w: lay.qrBox.w, h: lay.qrBox.h };
    lay.items.forEach(function (it) {
      var p = pieceOf(it.key); if (!p) return;
      var cx = it.cx != null ? it.cx : lay.W / 2, wMax = it.tw || it.w;
      var b = { x: cx - wMax / 2, y: it.y, w: wMax, h: it.lineH * it.lines.length };
      var o = boxes[p];
      if (!o) boxes[p] = b;
      else { var x2 = Math.max(o.x + o.w, b.x + b.w), y2 = Math.max(o.y + o.h, b.y + b.h); o.x = Math.min(o.x, b.x); o.y = Math.min(o.y, b.y); o.w = x2 - o.x; o.h = y2 - o.y; }
    });
    return boxes;
  }
  function movePieces(lay, placement) {
    var pl = cleanPlacement(placement);
    var before = pieceBoxes(lay);
    lay.pieces = before; lay.base = before; lay.moved = {};   // base: where each piece sits unmoved (the editor drags from it)
    if (!Object.keys(pl).length) return lay;
    Object.keys(pl).forEach(function (p) {
      var b = before[p]; if (!b) return;
      // The ticket QR code never goes below QR_MIN of its size: smaller, it stops scanning from across a room.
      var v = pl[p], s = p === 'qr' ? Math.max(QR_MIN, v.s) : v.s;
      // Scale about the piece's centre, then move; keep it on the page.
      var cx0 = b.x + b.w / 2, cy0 = b.y + b.h / 2;
      var w = b.w * s, h = b.h * s;
      var cx = Math.max(w / 2, Math.min(lay.W - w / 2, cx0 + v.dx * lay.W)), cy = Math.max(h / 2, Math.min(lay.H - h / 2, cy0 + v.dy * lay.H));
      var map = function (x, y) { return { x: cx + (x - cx0) * s, y: cy + (y - cy0) * s }; };
      if (p === 'logo' && lay.logoBox) { var o = map(b.x, b.y); lay.logoBox = { x: o.x, y: o.y, w: w, h: h }; }
      if (p === 'qr' && lay.qrBox) { var oq = map(b.x, b.y); lay.qrBox = { x: oq.x, y: oq.y, w: w, h: h }; }
      lay.items.forEach(function (it) {
        if (pieceOf(it.key) !== p) return;
        var c = map(it.cx != null ? it.cx : lay.W / 2, it.y);
        it.cx = c.x; it.y = c.y; it.size = Math.round(it.size * s); it.lineH = Math.round(it.lineH * s); it.w = Math.round(it.w * s); if (it.tw) it.tw = Math.round(it.tw * s);
      });
      if (p === 'name' && lay.neonBox) { var n = map(lay.neonBox.x, lay.neonBox.y); lay.neonBox = { x: n.x, y: n.y, w: lay.neonBox.w * s, h: lay.neonBox.h * s }; }
      if (p === 'name' && lay.marqueeBox && lay.design === 'venue-art') { var q = map(lay.marqueeBox.x, lay.marqueeBox.y); lay.marqueeBox = { x: q.x, y: q.y, w: lay.marqueeBox.w * s, h: lay.marqueeBox.h * s }; }
      lay.moved[p] = true;
    });
    lay.items.sort(function (a, b) { return a.y - b.y; });
    lay.pieces = pieceBoxes(lay);
    return lay;
  }

  // ── Layouts (FLYER-B-LAYOUTS) ──
  // Ready-made placements of the pieces, worked out from where this flyer's own pieces sit unmoved (lay.base). A layout
  // is offered only when, with these words and this logo, every piece stays on the page (below a Story's top 250 px and
  // above its bottom 170 px) and no two pieces overlap. Over a band photo, the layouts that would put lettering or a big
  // logo across the middle of the picture (where faces are) aren't offered.
  var LAYOUTS = [
    { id: 'standard', label: 'As designed' },
    { id: 'big-logo', label: 'Big logo' },
    { id: 'corner', label: 'Logo in the corner' },
    { id: 'foot', label: 'Everything at the foot' },
    { id: 'name-top', label: 'Name on top' }
  ];
  function layoutPresets(base, W, H, opts) {
    opts = opts || {};
    base = base || {};
    var k = W / 1080, tall = H / W > 1.4;
    var m = Math.round(70 * k), gap = Math.round(28 * k);
    var top = Math.round((tall ? 250 : 70) * k), bot = H - Math.round((tall ? 170 : 70) * k);
    var L = base.logo, N = base.name, D = base.details, Mg = base.message;
    var clampS = function (s) { return Math.max(0.5, Math.min(2, s)); };
    var put = function (b, x, y, s) {
      return { dx: Math.max(-1, Math.min(1, ((x + b.w * s / 2) - (b.x + b.w / 2)) / W)), dy: Math.max(-1, Math.min(1, ((y + b.h * s / 2) - (b.y + b.h / 2)) / H)), s: s };
    };
    var boxOf = function (b, v) {
      if (!v) return b;
      var w = b.w * v.s, h = b.h * v.s, cx = b.x + b.w / 2 + v.dx * W, cy = b.y + b.h / 2 + v.dy * H;
      return { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
    };
    var fits = function (pl) {
      var boxes = [];
      for (var p in base) {
        var b = boxOf(base[p], pl[p]);
        if (pl[p] && (b.x < m / 2 - 1 || b.x + b.w > W - m / 2 + 1 || b.y < top - 1 || b.y + b.h > bot + 1)) return false;
        boxes.push(b);
      }
      for (var i = 0; i < boxes.length; i++) for (var j = i + 1; j < boxes.length; j++) {
        var a = boxes[i], c = boxes[j];
        if (a.x < c.x + c.w && c.x < a.x + a.w && a.y < c.y + c.h && c.y < a.y + a.h) return false;
      }
      return true;
    };
    // A layout that barely moves or resizes anything isn't a different layout (a band photo already keeps everything low).
    var same = function (pl) { return Object.keys(pl).every(function (p) { var v = pl[p]; return Math.abs(v.dx) < 0.04 && Math.abs(v.dy) < 0.04 && Math.abs(v.s - 1) < 0.25; }); };
    var textTop = [N, D, Mg].filter(Boolean).reduce(function (t, b) { return Math.min(t, b.y); }, bot);
    var make = {
      standard: function () { return {}; },
      'big-logo': function () {
        if (!L || opts.photo) return null;
        var room = textTop - gap - top;
        var s = clampS(Math.min(room / L.h, (W - 2 * m) / L.w, 2));
        if (s * L.w < L.w * 1.15 && s * L.w < W * 0.6) return null;
        return { logo: put(L, W / 2 - L.w * s / 2, top + Math.max(0, (room - L.h * s) / 2), s) };
      },
      corner: function () {
        if (!L) return null;
        var s = clampS(Math.min(1, (W * 0.24) / L.w, (W * 0.24) / L.h));
        // opts.corner: 'right' when the photo is quieter there (the editor measures it); left otherwise. If a piece (the
        // ticket QR code) already has that corner, the other top corner.
        var xs = opts.corner === 'right' ? [W - m - L.w * s, m] : [m, W - m - L.w * s];
        var tries = xs.map(function (x) { return { logo: put(L, x, top, s) }; });
        return tries.filter(fits)[0] || tries[0];
      },
      foot: function () {
        if (!L || !N) return null;
        var pl = {}, y = D ? D.y - gap - N.h : N.y;
        if (Mg && Mg.y < (D ? D.y : bot) && Mg.y > N.y) y = Mg.y - gap - N.h;
        pl.name = put(N, N.x, y, 1);
        var s = clampS(Math.min(1, (W * 0.3) / L.w, (W * 0.3) / L.h));
        pl.logo = put(L, W / 2 - L.w * s / 2, y - gap - L.h * s, s);
        return pl;
      },
      'name-top': function () {
        if (!N || opts.photo) return null;
        var pl = { name: put(N, N.x, top, 1) };
        if (L) {
          var below = top + N.h + gap, room = (D ? D.y : (Mg ? Mg.y : bot)) - gap - below;
          var s = clampS(Math.min(1.4, room / L.h, (W - 2 * m) / L.w));
          pl.logo = put(L, W / 2 - L.w * s / 2, below + Math.max(0, (room - L.h * s) / 2), s);
        }
        return pl;
      }
    };
    var out = [];
    LAYOUTS.forEach(function (o) {
      var pl = make[o.id]();
      if (!pl) return;
      if (o.id !== 'standard' && (same(pl) || !fits(pl))) return;
      out.push({ id: o.id, label: o.label, placement: cleanPlacement(pl) });
    });
    return out;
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
  function drawStamp(ctx, W, H, stamp) {
    ctx.save(); ctx.translate(W / 2, H * 0.42); ctx.rotate(-0.18);
    var sh = Math.round(H * 0.11);
    ctx.fillStyle = 'rgba(214,40,57,0.92)'; ctx.fillRect(-W, -sh / 2, 2 * W, sh);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = Math.round(sh * 0.62) + 'px ' + FONT; ctx.fillText(String(stamp), 0, 0);
    ctx.restore();
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  /**
   * Pure: where a logo's artwork is, from RGBA pixels. The background is whatever plain colour runs round the border —
   * transparent, white, a light checkerboard, grey or black (r968's logo.jpg sits on dark grey) — so a round emblem
   * on any plain square is found and drawn as a circle, never as a square "sticker". -> { background, round, x, y, w, h,
   * cx, cy } as shares of the image, or { background:false } (artwork to the edges: drawn as it is).
   */
  /**
   * A round emblem cropped so tightly that the circle runs off the edges (a reframed or trimmed upload): the border
   * isn't mostly background, but all four corners are plain white or clear and a ring just inside the edges is
   * artwork. It is the image's inscribed circle.
   */
  function roundCropped(px, w, h) {
    if (Math.abs(w / h - 1) > 0.06) return null;
    var plain = function (p) { var mn = Math.min(p[0], p[1], p[2]), mx = Math.max(p[0], p[1], p[2]); return p[3] < 24 || (mn >= 175 && mx - mn <= 22); };
    var at = function (fx, fy) { return px(Math.min(w - 1, Math.max(0, Math.round(fx * (w - 1)))), Math.min(h - 1, Math.max(0, Math.round(fy * (h - 1))))); };
    var corners = [[0.02, 0.02], [0.98, 0.02], [0.02, 0.98], [0.98, 0.98], [0.06, 0.06], [0.94, 0.06], [0.06, 0.94], [0.94, 0.94]];
    if (!corners.every(function (c) { return plain(at(c[0], c[1])); })) return null;
    var ring = 0;
    for (var a = 0; a < 24; a++) { var ang = a / 24 * Math.PI * 2; if (!plain(at(0.5 + Math.cos(ang) * 0.44, 0.5 + Math.sin(ang) * 0.44))) ring++; }
    return ring >= 21 ? { background: true, round: true, x: 0, y: 0, w: 1, h: 1, cx: 0.5, cy: 0.5 } : null;
  }
  function logoArtwork(d, w, h) {
    var px = function (x, y) { var i = (y * w + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
    var border = [], x, y;
    for (x = 0; x < w; x++) { border.push(px(x, 0), px(x, h - 1)); }
    for (y = 1; y < h - 1; y++) { border.push(px(0, y), px(w - 1, y)); }
    var clear = border.filter(function (p) { return p[3] < 24; }).length;
    var bgAt;
    if (clear / border.length >= 0.8) bgAt = function (x, y) { return d[(y * w + x) * 4 + 3] < 24; };
    else {
      var med = [0, 1, 2].map(function (c) { var v = border.map(function (p) { return p[c]; }).sort(function (a, b) { return a - b; }); return v[v.length >> 1]; });
      var light = Math.min(med[0], med[1], med[2]) >= 175;
      var near = function (p) {
        if (p[3] < 24) return true;
        if (light) { var mn = Math.min(p[0], p[1], p[2]), mx = Math.max(p[0], p[1], p[2]); return mn >= 175 && mx - mn <= 22; }   // white / light grey / checkerboard
        var lo = Math.min(p[0], p[1], p[2]), hi = Math.max(p[0], p[1], p[2]), lum = (p[0] + p[1] + p[2]) / 3, mlum = (med[0] + med[1] + med[2]) / 3;
        if (hi - lo <= 14 && Math.abs(lum - mlum) <= 40) return true;   // a plain or checkered grey/black square
        return Math.abs(p[0] - med[0]) + Math.abs(p[1] - med[1]) + Math.abs(p[2] - med[2]) <= 36;
      };
      if (border.filter(near).length / border.length < 0.8) return roundCropped(px, w, h) || { background: false };
      bgAt = function (x, y) { return near(px(x, y)); };
    }
    var cols = [], rows = [];
    for (x = 0; x < w; x++) cols[x] = 0;
    for (y = 0; y < h; y++) rows[y] = 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (!bgAt(x, y)) { cols[x]++; rows[y]++; }
    var minX = -1, maxX = -1, minY = -1, maxY = -1;
    for (x = 0; x < w; x++) if (cols[x] >= 2) { if (minX < 0) minX = x; maxX = x; }
    for (y = 0; y < h; y++) if (rows[y] >= 2) { if (minY < 0) minY = y; maxY = y; }
    if (minX < 0 || minY < 0) return { background: true, empty: true };
    var bw = maxX - minX + 1, bh = maxY - minY + 1, ar = bw / bh, round = false;
    if (ar > 0.85 && ar < 1.18) {
      var ix = Math.max(1, Math.round(bw * 0.07)), iy = Math.max(1, Math.round(bh * 0.07)), corners = 0;
      [[minX + ix, minY + iy], [maxX - ix, minY + iy], [minX + ix, maxY - iy], [maxX - ix, maxY - iy]].forEach(function (p) { if (bgAt(p[0], p[1])) corners++; });
      var rx = bw / 2, ry = bh / 2, ccx = minX + rx, ccy = minY + ry, ring = 0;
      for (var a = 0; a < 24; a++) {
        var ang = a / 24 * Math.PI * 2, qx = Math.round(ccx + Math.cos(ang) * rx * 0.88), qy = Math.round(ccy + Math.sin(ang) * ry * 0.88);
        if (qx >= 0 && qx < w && qy >= 0 && qy < h && !bgAt(qx, qy)) ring++;
      }
      round = corners >= 3 && ring >= 21;
    }
    return { background: true, round: round, x: minX / w, y: minY / h, w: bw / w, h: bh / h, cx: (minX + maxX + 1) / 2 / w, cy: (minY + maxY + 1) / 2 / h };
  }
  /** Browser: logoArtwork for a loaded image, plus its shape for the layout: { round, aspect, art }. shape 'original' keeps it as it is. */
  function logoInfo(img, shape) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var art = { background: false };
    try {
      var sw = 160, sh = Math.max(1, Math.round(160 * ih / iw));
      var c = document.createElement('canvas'); c.width = sw; c.height = sh; var x = c.getContext('2d');
      x.drawImage(img, 0, 0, sw, sh); art = logoArtwork(x.getImageData(0, 0, sw, sh).data, sw, sh);
    } catch (e) {}
    if (shape === 'original' || !art.background || art.empty) return { round: false, aspect: iw / ih, art: shape === 'original' ? null : (art.background && !art.empty ? art : null), shape: 'original' };
    if (art.round && shape !== 'trim') return { round: true, aspect: 1, art: art, shape: 'circle' };
    return { round: false, aspect: (art.w * iw) / (art.h * ih), art: art, shape: 'trim' };
  }
  /** The logo in its box: a disc cut cleanly from its square (ring and shadow); a wordmark trimmed of its plain margin. */
  /** The ticket QR code on its white card: black modules with a quiet zone, and "Scan for tickets" under it. */
  function drawQr(ctx, qr, box) {
    var n = qr.n, pad = Math.round(box.w * 0.07);
    var cell = Math.floor((box.w - 2 * pad) / n), side = cell * n, ox = Math.round(box.x + (box.w - side) / 2), oy = Math.round(box.y + pad);
    ctx.save();
    ctx.fillStyle = '#ffffff'; roundRect(ctx, box.x, box.y, box.w, box.h, Math.round(box.w * 0.06)); ctx.fill();
    ctx.fillStyle = '#000000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qr.dark.charAt(r * n + c) === '1') ctx.fillRect(ox + c * cell, oy + r * cell, cell, cell);
    ctx.fillStyle = '#111111'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    var fs = Math.round(box.w * 0.105); ctx.font = '700 ' + fs + 'px ' + BODY;
    while (fs > 8 && ctx.measureText('Scan for tickets').width > box.w - 2 * pad) { fs--; ctx.font = '700 ' + fs + 'px ' + BODY; }
    ctx.fillText('Scan for tickets', box.x + box.w / 2, oy + side + (box.y + box.h - oy - side) / 2);
    ctx.restore();
  }
  function drawLogo(ctx, img, box, info, accent, k) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    info = info || { round: false };
    if (info.round && info.art) {
      var D = Math.min(box.w, box.h), X = box.x + box.w / 2, Y = box.y + box.h / 2;
      var a = info.art, r = Math.max(a.w * iw, a.h * ih) / 2, scx = a.cx * iw, scy = a.cy * ih;
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = Math.round(D * 0.09); ctx.shadowOffsetY = Math.round(D * 0.02);
      ctx.fillStyle = '#07112a'; ctx.beginPath(); ctx.arc(X, Y, D / 2, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      ctx.save(); ctx.beginPath(); ctx.arc(X, Y, D / 2 * 0.985, 0, Math.PI * 2); ctx.clip();
      ctx.drawImage(img, scx - r * 0.99, scy - r * 0.99, r * 1.98, r * 1.98, X - D / 2, Y - D / 2, D, D);
      ctx.restore();
      ctx.save(); ctx.strokeStyle = accent; ctx.lineWidth = Math.max(2, Math.round(D * 0.022)); ctx.beginPath(); ctx.arc(X, Y, D / 2, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      return { circle: { x: X, y: Y, r: D / 2 } };
    }
    if (info.art && info.shape === 'trim') {
      var b = info.art, pad = 0.02;
      var sx = Math.max(0, (b.x - pad) * iw), sy = Math.max(0, (b.y - pad) * ih), sw2 = Math.min(iw - sx, (b.w + 2 * pad) * iw), sh2 = Math.min(ih - sy, (b.h + 2 * pad) * ih);
      var s = Math.min(box.w / sw2, box.h / sh2), dw = sw2 * s, dh = sh2 * s;
      ctx.drawImage(img, sx, sy, sw2, sh2, box.x + (box.w - dw) / 2, box.y + (box.h - dh) / 2, dw, dh);
      return { rect: true };
    }
    drawImage(ctx, img, box, null, true);
    return { rect: true };
  }

  /** A seeded random sequence (the club scene is the same every time it's drawn). */
  function rnd(seed) { var s = seed >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function palm(ctx, x, baseY, h, lean, k) {
    ctx.save(); ctx.fillStyle = '#05010d'; ctx.strokeStyle = '#05010d';
    var topX = x + lean * h * 0.18, topY = baseY - h;
    ctx.lineWidth = Math.max(4, h * 0.035); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, baseY); ctx.quadraticCurveTo(x + lean * h * 0.02, baseY - h * 0.55, topX, topY); ctx.stroke();
    for (var i = 0; i < 9; i++) {
      var ang = -Math.PI / 2 + (i - 4) * 0.36 + lean * 0.1, len = h * (0.32 + (i % 3) * 0.05);
      var ex = topX + Math.cos(ang) * len, ey = topY + Math.sin(ang) * len * 0.55 + len * 0.28;
      var mx = topX + Math.cos(ang) * len * 0.5, my = topY + Math.sin(ang) * len * 0.55 - len * 0.05;
      ctx.beginPath(); ctx.moveTo(topX, topY); ctx.quadraticCurveTo(mx, my - len * 0.08, ex, ey); ctx.quadraticCurveTo(mx, my + len * 0.06, topX, topY); ctx.fill();
    }
    ctx.restore();
  }
  /**
   * An unbranded Southern California show night: a club stage under moving lights, palms against the sky, haze, a
   * crowd at the stage's edge and a glossy floor. No venue's name or sign, so it never advertises the wrong place.
   */
  function drawClubScene(ctx, W, H, opts) {
    var k = W / 1080, floorY = opts.floorY || H * 0.7, R = rnd(opts.seed || 7);
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b0326'); sky.addColorStop(0.45, '#2a0a4a'); sky.addColorStop(Math.min(0.95, floorY / H), '#3d0b3f'); sky.addColorStop(1, '#07020f');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    // Stars and a low warm horizon glow (an outdoor show after sunset).
    ctx.save(); for (var i = 0; i < 60; i++) { ctx.globalAlpha = 0.25 + R() * 0.5; ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(R() * W, R() * floorY * 0.55, (0.8 + R() * 1.6) * k, 0, Math.PI * 2); ctx.fill(); } ctx.restore();
    var hz = ctx.createRadialGradient(W / 2, floorY, 0, W / 2, floorY, W * 0.9);
    hz.addColorStop(0, 'rgba(255,120,60,0.45)'); hz.addColorStop(0.4, 'rgba(255,43,140,0.18)'); hz.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = hz; ctx.fillRect(0, 0, W, H);
    // Lighting truss and beams.
    var trussY = Math.round(H * 0.035);
    ctx.fillStyle = '#1a1424'; ctx.fillRect(0, trussY - 6 * k, W, 12 * k);
    var cols = ['255,43,214', '25,227,255', '255,183,3', '140,82,255'];
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var b = 0; b < 7; b++) {
      var fx = W * (0.08 + b * 0.14), col = cols[b % cols.length], aim = (b - 3) * 0.11 + (R() - 0.5) * 0.12;
      var tx = fx + Math.tan(aim) * (floorY - trussY), spread = (floorY - trussY) * 0.16;
      var g = ctx.createLinearGradient(fx, trussY, tx, floorY);
      g.addColorStop(0, 'rgba(' + col + ',0.55)'); g.addColorStop(0.6, 'rgba(' + col + ',0.12)'); g.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(fx - 8 * k, trussY); ctx.lineTo(fx + 8 * k, trussY); ctx.lineTo(tx + spread, floorY); ctx.lineTo(tx - spread, floorY); ctx.closePath(); ctx.fill();
      var lamp = ctx.createRadialGradient(fx, trussY + 6 * k, 0, fx, trussY + 6 * k, 34 * k);
      lamp.addColorStop(0, 'rgba(255,255,255,0.95)'); lamp.addColorStop(0.3, 'rgba(' + col + ',0.8)'); lamp.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = lamp; ctx.beginPath(); ctx.arc(fx, trussY + 6 * k, 34 * k, 0, Math.PI * 2); ctx.fill();
    }
    // Haze.
    for (var hzI = 0; hzI < 5; hzI++) { var hx = R() * W, hy = floorY * (0.35 + R() * 0.5), hr = W * (0.25 + R() * 0.3); var hg = ctx.createRadialGradient(hx, hy, 0, hx, hy, hr); hg.addColorStop(0, 'rgba(' + cols[hzI % 4] + ',0.10)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = hg; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
    // Palms at the edges.
    palm(ctx, W * 0.04, floorY, floorY * 0.62, 0.6, k); palm(ctx, W * 0.15, floorY, floorY * 0.44, 0.9, k);
    palm(ctx, W * 0.96, floorY, floorY * 0.58, -0.6, k); palm(ctx, W * 0.86, floorY, floorY * 0.40, -0.9, k);
    // Glossy floor with the lights' reflections.
    var fl = ctx.createLinearGradient(0, floorY, 0, H);
    fl.addColorStop(0, '#1b0828'); fl.addColorStop(1, '#030106');
    ctx.fillStyle = fl; ctx.fillRect(0, floorY, W, H - floorY);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (var rI = 0; rI < 7; rI++) { var rx = W * (0.08 + rI * 0.14); var rg = ctx.createLinearGradient(0, floorY, 0, Math.min(H, floorY + H * 0.18)); rg.addColorStop(0, 'rgba(' + cols[rI % 4] + ',0.28)'); rg.addColorStop(1, 'rgba(' + cols[rI % 4] + ',0)'); ctx.fillStyle = rg; ctx.fillRect(rx - 26 * k, floorY, 52 * k, H * 0.18); }
    ctx.restore();
    // The crowd at the stage's edge: heads, shoulders and a few raised hands.
    ctx.save(); ctx.fillStyle = '#040108';
    var cy = floorY + 10 * k;
    for (var p = -1; p < 30; p++) {
      var px0 = (p + R() * 0.6) * W / 26, hr2 = (24 + R() * 10) * k, py = cy - (R() * 26) * k;
      ctx.beginPath(); ctx.arc(px0, py - hr2 * 1.9, hr2, 0, Math.PI * 2); ctx.fill();
      roundRect(ctx, px0 - hr2 * 1.9, py - hr2 * 1.05, hr2 * 3.8, hr2 * 4.5, hr2 * 1.2); ctx.fill();
      if (R() < 0.22) { ctx.save(); ctx.translate(px0 + hr2 * 1.2, py - hr2 * 1.6); ctx.rotate(-0.3 + R() * 0.6); roundRect(ctx, -6 * k, -hr2 * 3.4, 12 * k, hr2 * 3.4, 6 * k); ctx.fill(); ctx.restore(); }
    }
    ctx.restore();
  }
  /**
   * An unbranded venue front at night (Venue marquee before a band adds the venue's own picture): a club's facade, a
   * blank lit canopy, "LIVE MUSIC" in neon, palms and a wet street. No venue's name, so it never names the wrong place.
   */
  function drawVenueScene(ctx, W, H, opts) {
    var k = W / 1080, R = rnd((opts && opts.seed) || 3), street = H * 0.8;
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#060c26'); sky.addColorStop(0.6, '#24124a'); sky.addColorStop(1, '#3a1636');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    ctx.save(); for (var i = 0; i < 40; i++) { ctx.globalAlpha = 0.3 + R() * 0.5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(R() * W, R() * H * 0.3, (0.8 + R() * 1.4) * k, 0, Math.PI * 2); ctx.fill(); } ctx.restore();
    // The building.
    var bx = W * 0.12, bw = W * 0.76, top = H * 0.16;
    var wall = ctx.createLinearGradient(0, top, 0, street); wall.addColorStop(0, '#1d1530'); wall.addColorStop(1, '#2b1a2c');
    ctx.fillStyle = wall; ctx.fillRect(bx, top, bw, street - top);
    ctx.fillStyle = '#120b1e'; ctx.fillRect(bx - 10 * k, top - 14 * k, bw + 20 * k, 18 * k);
    // Warm upper windows.
    for (var wx = 0; wx < 5; wx++) { var x0 = bx + bw * (0.08 + wx * 0.18), y0 = top + H * 0.05; var wg = ctx.createLinearGradient(0, y0, 0, y0 + H * 0.1); wg.addColorStop(0, '#ffcf7a'); wg.addColorStop(1, '#b8572a'); ctx.globalAlpha = 0.55 + R() * 0.35; ctx.fillStyle = wg; ctx.fillRect(x0, y0, bw * 0.1, H * 0.1); ctx.globalAlpha = 1; }
    // Neon LIVE MUSIC (no venue name).
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = Math.round(H * 0.075) + 'px ' + FONT;
    [['#ff2bd6', 26], ['#ff2bd6', 10], ['#ffe6fb', 0]].forEach(function (s2) { ctx.shadowColor = s2[0]; ctx.shadowBlur = s2[1] * k * 1.6; ctx.fillStyle = s2[2] ? s2[0] : '#ffe6fb'; ctx.fillText('LIVE MUSIC', W / 2, top + H * 0.235); });
    ctx.restore();
    // The canopy: a blank marquee with chaser lights.
    var cy = H * 0.42, ch = H * 0.12, cx0 = bx + bw * 0.06, cw = bw * 0.88;
    ctx.fillStyle = '#0d0a14'; ctx.beginPath(); ctx.moveTo(cx0 - 30 * k, cy + ch); ctx.lineTo(cx0 + cw + 30 * k, cy + ch); ctx.lineTo(cx0 + cw, cy); ctx.lineTo(cx0, cy); ctx.closePath(); ctx.fill();
    var pnl = ctx.createLinearGradient(0, cy + ch * 0.18, 0, cy + ch * 0.82); pnl.addColorStop(0, '#fff6dc'); pnl.addColorStop(1, '#f2d9a0');
    ctx.fillStyle = pnl; ctx.fillRect(cx0 + cw * 0.06, cy + ch * 0.2, cw * 0.88, ch * 0.6);
    ctx.fillStyle = 'rgba(40,20,0,0.25)'; for (var ln = 0; ln < 3; ln++) ctx.fillRect(cx0 + cw * 0.12, cy + ch * (0.32 + ln * 0.15), cw * 0.76, ch * 0.03);
    ctx.save(); ctx.fillStyle = '#ffd75e'; ctx.shadowColor = '#ffb703'; ctx.shadowBlur = 10 * k;
    for (var lx = cx0 - 20 * k; lx <= cx0 + cw + 20 * k; lx += 26 * k) { ctx.beginPath(); ctx.arc(lx, cy + ch + 6 * k, 5 * k, 0, Math.PI * 2); ctx.fill(); }
    for (var lx2 = cx0; lx2 <= cx0 + cw; lx2 += 26 * k) { ctx.beginPath(); ctx.arc(lx2, cy + 6 * k, 4 * k, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    // Doors glowing under the canopy.
    var dg = ctx.createLinearGradient(0, cy + ch, 0, street); dg.addColorStop(0, '#ffb35c'); dg.addColorStop(1, '#7a2a1a');
    ctx.fillStyle = dg; ctx.fillRect(W / 2 - bw * 0.14, cy + ch + 20 * k, bw * 0.28, street - cy - ch - 20 * k);
    ctx.fillStyle = '#1a0f18'; ctx.fillRect(W / 2 - 3 * k, cy + ch + 20 * k, 6 * k, street - cy - ch - 20 * k);
    var spill = ctx.createRadialGradient(W / 2, street, 0, W / 2, street, W * 0.5); spill.addColorStop(0, 'rgba(255,170,80,0.45)'); spill.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = spill; ctx.fillRect(0, cy, W, H - cy);
    // Palms and the wet street.
    palm(ctx, W * 0.05, street, H * 0.62, 0.5, k); palm(ctx, W * 0.95, street, H * 0.58, -0.5, k);
    var st = ctx.createLinearGradient(0, street, 0, H); st.addColorStop(0, '#1a1020'); st.addColorStop(1, '#07040c');
    ctx.fillStyle = st; ctx.fillRect(0, street, W, H - street);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35;
    var rf = ctx.createLinearGradient(0, street, 0, H); rf.addColorStop(0, '#ff9a4a'); rf.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rf; ctx.fillRect(W / 2 - bw * 0.16, street, bw * 0.32, H - street); ctx.restore();
  }
  /** Neon outline (two glows and a bright core) around a box. */
  function neonFrame(ctx, box, color, k) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineJoin = 'round';
    [[18, 0.55, 10], [8, 0.9, 5], [0, 1, 2.5]].forEach(function (s) { ctx.shadowColor = color; ctx.shadowBlur = s[0] * k * 2; ctx.globalAlpha = s[1]; ctx.lineWidth = Math.max(1.5, s[2] * k); roundRect(ctx, box.x, box.y, box.w, box.h, Math.round(26 * k)); ctx.stroke(); });
    ctx.restore();
  }

  /**
   * Draw the flyer. canvas sized to the format. model as layoutFlyer plus
   * images: { background, logo, venueArt } (loaded Image elements or null), crop (for this format),
   * logoShape ('original' keeps the logo as it is; otherwise a round emblem on a plain square is drawn as a circle),
   * colors: { accent }. Returns { layout, drawn: { background:{scaleX,scaleY}|null, logo } }.
   */
  function render(canvas, model) {
    var f = FORMATS[model.format] || FORMATS.phone;
    canvas.width = f.w; canvas.height = f.h;
    var ctx = canvas.getContext('2d');
    var imgs = model.images || {};
    var accent = (model.colors && model.colors.accent) || '#f5c518';
    var design = designOf(model.design);
    var info = imgs.logo ? (model.logoInfo || (typeof document !== 'undefined' ? logoInfo(imgs.logo, model.logoShape) : { round: false, aspect: 1 })) : null;
    var photoFull = design === 'band-photo' && !!imgs.background && !(model.art && model.art.poster) && !(model.crop && model.crop.fit);
    var lay = layoutFlyer(Object.assign({}, model, { hasLogo: design !== 'finished' && !!imgs.logo, logo: info, photoFull: photoFull }), canvasMeasure(ctx));
    var W = lay.W, H = lay.H, k = W / 1080;
    var drawnBg = null, drawnLogo = null;
    if (lay.finished) {
      drawnBg = renderFinished(ctx, W, H, imgs.background, model.crop, null, k);
      if (model.stamp) drawStamp(ctx, W, H, model.stamp);
      return { layout: lay, drawn: { background: drawnBg, logo: null } };
    }
    // Background.
    var g = ctx.createLinearGradient(0, 0, W, H);
    if (design === 'type') { g.addColorStop(0, '#101a3d'); g.addColorStop(0.55, '#2a0f45'); g.addColorStop(1, '#4a0f2e'); }
    else { g.addColorStop(0, '#0b1633'); g.addColorStop(1, '#1d0b2e'); }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (lay.poster && imgs.background) {
      // The band's poster artwork; on Feed and Print, its square version over a matching panel for the details.
      if (lay.panelBox) { var nv = ctx.createLinearGradient(0, 0, 0, H); nv.addColorStop(0, '#06102b'); nv.addColorStop(1, '#030714'); ctx.fillStyle = nv; ctx.fillRect(0, 0, W, H); }
      drawnBg = drawImage(ctx, imgs.background, lay.artBox, null, false);
      if (lay.panelBox) {
        var pb = lay.panelBox, pg = ctx.createLinearGradient(0, pb.y, 0, pb.y + pb.h);
        pg.addColorStop(0, '#0a1a44'); pg.addColorStop(1, '#040a1f');
        ctx.fillStyle = pg; roundRect(ctx, pb.x, pb.y, pb.w, pb.h, Math.round(22 * k)); ctx.fill();
        ctx.strokeStyle = '#c9a24a'; ctx.lineWidth = Math.max(2, Math.round(3 * k)); roundRect(ctx, pb.x, pb.y, pb.w, pb.h, Math.round(22 * k)); ctx.stroke();
      }
    } else if (design === 'band-photo') {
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
    } else if (design === 'club') {
      if (imgs.venueArt) {
        // The booked venue's own picture, pushed into night and neon.
        drawImage(ctx, imgs.venueArt, { x: 0, y: 0, w: W, h: H }, null, false);
        ctx.save(); ctx.globalCompositeOperation = 'multiply'; var tint = ctx.createLinearGradient(0, 0, 0, H); tint.addColorStop(0, '#3a1a8a'); tint.addColorStop(1, '#5a1050'); ctx.fillStyle = tint; ctx.fillRect(0, 0, W, H); ctx.restore();
      } else drawClubScene(ctx, W, H, { floorY: lay.floorY, seed: 11 });
      var cs = ctx.createLinearGradient(0, Math.max(0, lay.textTop - H * 0.08), 0, H);
      cs.addColorStop(0, 'rgba(3,1,8,0)'); cs.addColorStop(0.3, 'rgba(3,1,8,0.72)'); cs.addColorStop(1, 'rgba(3,1,8,0.92)');
      ctx.fillStyle = cs; ctx.fillRect(0, 0, W, H);
      if (lay.neonBox) {
        ctx.save(); ctx.fillStyle = imgs.venueArt ? 'rgba(8,2,20,0.82)' : 'rgba(8,2,20,0.55)'; roundRect(ctx, lay.neonBox.x, lay.neonBox.y, lay.neonBox.w, lay.neonBox.h, Math.round(26 * k)); ctx.fill(); ctx.restore();
        neonFrame(ctx, lay.neonBox, '#19e3ff', k);
      }
    } else {
      // Marquee: the venue's picture across the top, fading into the night; LIVE AT + the venue on a lit sign.
      var ib = lay.imageBox;
      if (ib && ib.h > 0) {
        if (imgs.venueArt) drawImage(ctx, imgs.venueArt, ib, null, false);
        else if (imgs.background) drawnBg = drawImage(ctx, imgs.background, ib, model.crop, false);
        else { ctx.save(); ctx.beginPath(); ctx.rect(ib.x, ib.y, ib.w, ib.h); ctx.clip(); drawVenueScene(ctx, W, ib.h, { seed: 5 }); ctx.restore(); }
        var fade = ctx.createLinearGradient(0, ib.y + ib.h * 0.55, 0, ib.y + ib.h);
        fade.addColorStop(0, 'rgba(11,22,51,0)'); fade.addColorStop(1, 'rgba(11,22,51,1)');
        ctx.fillStyle = fade; ctx.fillRect(ib.x, ib.y + ib.h * 0.55, ib.w, ib.h * 0.45 + 1);
      }
      var mq = lay.marqueeBox;
      if (mq) {
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = Math.round(24 * k);
        ctx.fillStyle = '#140b03'; roundRect(ctx, mq.x, mq.y, mq.w, mq.h, Math.round(16 * k)); ctx.fill(); ctx.restore();
        ctx.strokeStyle = accent; ctx.lineWidth = Math.max(3, Math.round(5 * k)); roundRect(ctx, mq.x, mq.y, mq.w, mq.h, Math.round(16 * k)); ctx.stroke();
        var r = Math.max(2, Math.round(5 * k)), step = Math.round(30 * k);
        ctx.fillStyle = '#ffd75e'; ctx.shadowColor = '#ffb703'; ctx.shadowBlur = Math.round(10 * k);
        for (var bx = mq.x + step / 2; bx < mq.x + mq.w; bx += step) { [mq.y + Math.round(11 * k), mq.y + mq.h - Math.round(11 * k)].forEach(function (yb) { ctx.beginPath(); ctx.arc(bx, yb, r, 0, Math.PI * 2); ctx.fill(); }); }
        ctx.shadowBlur = 0;
      }
    }
    if (lay.logoBox && imgs.logo) drawnLogo = drawLogo(ctx, imgs.logo, lay.logoBox, info, accent, k);
    if (lay.qrBox && model.qr && model.qr.n) drawQr(ctx, model.qr, lay.qrBox);
    // Text.
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    // A text piece moved off the shaded foot gets a soft dark panel, so it stays readable on any photo.
    if (lay.moved && design !== 'type') ['name', 'details', 'message'].forEach(function (p) {
      var b = lay.moved[p] && lay.pieces && lay.pieces[p]; if (!b) return;
      var pad = Math.round(22 * k);
      ctx.save(); ctx.fillStyle = 'rgba(6,10,24,0.58)'; roundRect(ctx, b.x - pad, b.y - pad * 0.7, b.w + pad * 2, b.h + pad * 1.4, Math.round(24 * k)); ctx.fill(); ctx.restore();
    });
    lay.items.forEach(function (it) {
      ctx.font = fontFor(it);
      var col = '#ffffff';
      if (it.key === 'date') col = accent;
      if (it.key === 'kicker') col = accent;
      if (it.key === 'venue' && design === 'venue-art') col = '#fff3c4';
      if (it.key === 'details') col = design === 'type' ? '#ffffff' : '#ffe9a8';
      if (it.key === 'band' && design === 'club') col = '#ffe6fb';
      ctx.fillStyle = col;
      ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = Math.round(it.size * 0.18); ctx.shadowOffsetY = Math.round(it.size * 0.05);
      if (it.key === 'venue' && design === 'venue-art') { ctx.shadowColor = 'rgba(255,183,3,0.7)'; ctx.shadowBlur = Math.round(it.size * 0.3); ctx.shadowOffsetY = 0; }
      if (it.key === 'band' && design === 'club') { ctx.shadowColor = '#ff2bd6'; ctx.shadowBlur = Math.round(it.size * 0.45); ctx.shadowOffsetY = 0; }
      it.lines.forEach(function (line, i) {
        var tx = it.cx != null ? it.cx : W / 2;   // a moved piece keeps its own centre
        ctx.fillText(line, tx, it.y + i * it.lineH);
        if (it.key === 'band' && design === 'club') ctx.fillText(line, tx, it.y + i * it.lineH);   // a second pass: brighter neon
      });
    });
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    // A cancellation (or other) stamp across the image, for a replacement post.
    if (model.stamp) drawStamp(ctx, W, H, model.stamp);
    return { layout: lay, drawn: { background: drawnBg, logo: drawnLogo } };
  }
  /** A finished poster: the whole image (fit, over a soft copy of itself) or filled and repositioned (crop). */
  function renderFinished(ctx, W, H, img, crop, stamp, k) {
    ctx.fillStyle = '#0b1633'; ctx.fillRect(0, 0, W, H);
    var drawn = null;
    if (img) {
      if (crop && !crop.fit && crop.w) drawn = drawImage(ctx, img, { x: 0, y: 0, w: W, h: H }, crop, false);
      else {
        ctx.save(); try { ctx.filter = 'blur(' + Math.round(28 * k) + 'px) brightness(0.55)'; } catch (e) {}
        drawImage(ctx, img, { x: 0, y: 0, w: W, h: H }, null, false); ctx.restore();
        drawn = drawImage(ctx, img, { x: 0, y: 0, w: W, h: H }, null, true);
      }
    }
    return drawn;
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
  /** qrOn: the ticket link is on the poster as a QR code, so the line points to it instead of printing the address. */
  function detailsLine(x, qrOn) {
    x = x || {};
    return [x.doors ? 'Doors ' + str(x.doors) : '', x.cover ? str(x.cover) : '', x.tickets ? 'Tickets: ' + (qrOn ? 'scan the code' : str(x.tickets)) : ''].filter(Boolean).join(' · ');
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

  return { FORMATS: FORMATS, FORMAT_ORDER: FORMAT_ORDER, DESIGNS: DESIGNS, designOf: designOf, wrap: wrap, fitText: fitText, layoutFlyer: layoutFlyer, render: render, drawImage: drawImage,
    logoArtwork: logoArtwork, logoInfo: logoInfo, drawLogo: drawLogo, drawClubScene: drawClubScene, drawVenueScene: drawVenueScene, gigText: gigText, detailsLine: detailsLine, caption: caption, PIECES: PIECES, PIECE_ORDER: PIECE_ORDER, QR_MIN: QR_MIN, cleanPlacement: cleanPlacement, pieceBoxes: pieceBoxes, LAYOUTS: LAYOUTS, layoutPresets: layoutPresets, initials: initials, fontFor: fontFor };
});
