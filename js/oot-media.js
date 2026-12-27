/**
 * OOT_MEDIA — a band's own images (Home photo, logo, member portraits, flyer art).
 *
 * Storage (free plan; no Cloud Storage, which needs billing):
 *   bands/{b}/media/{assetId}        { kind, mime, width, height, hasAlpha, uploadedBy, createdAt,
 *                                      rights, credit, source, parts, crops:{slot:rect}, renditions:{slot:docId} }
 *   bands/{b}/mediaData/{assetId}__orig__{i}   the original (≤ 2400 px, metadata stripped), in ≤ 700 KB parts
 *   bands/{b}/mediaData/{assetId}__{slot}_{v}  display-sized version for one slot (crop applied)
 *   bands/{b}/branding/current       { homePhoto:{assetId}, logo:{assetId}, updatedBy, updatedAt }
 * Assets never change their original, so anything that saved an asset id (an approved
 * flyer) keeps the same picture even after the band's Home photo is replaced.
 * Only band members can read them (rules), so a band's media stays private.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_MEDIA = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var ORIGINAL_MAX = 2400;
  var PART_CHARS = 700000;
  var MAX_FILE_BYTES = 25 * 1024 * 1024;
  var ACCEPT = ['image/jpeg', 'image/png', 'image/webp'];
  /** Display versions per slot: aspect (w/h) or null = keep the whole image ("contain"). */
  var SLOTS = {
    home: { aspect: 4 / 3, width: 1200, label: 'Home photo' },
    logo: { aspect: null, width: 1200, label: 'Band logo' },   // ~400 CSS px on Home at 3x
    icon: { aspect: null, width: 256, label: 'Band bar icon' },
    portrait: { aspect: 1, width: 480, label: 'Portrait' }
  };

  function mediaError(code, message, help) { var e = new Error(message); e.code = code; e.help = help || ''; return e; }
  function str(v) { return v == null ? '' : String(v); }

  /** BAND-IMG-SIZE: smallest picture that still looks sharp in each place (long edge, pixels), and what to aim for. */
  var SHARP = { home: { min: 1000, aim: 'at least 1200 pixels wide, taken sideways (landscape)' },
    logo: { min: 600, aim: 'at least 1000 pixels across, ideally a PNG with a see-through background' },
    portrait: { min: 300, aim: 'at least 500 pixels across' } };
  /** A gentle note when a picture is small for where it goes ('' when it's fine). The picture can still be saved. */
  function sizeAdvice(slot, w, h) {
    var s = SHARP[slot]; w = Number(w) || 0; h = Number(h) || 0;
    if (!s || !w || !h) return '';
    var edge = slot === 'home' ? w : Math.max(w, h);
    if (edge >= s.min) return '';
    return 'This picture is small (' + w + ' × ' + h + ' pixels), so it may look blurry. For a sharp result use one ' + s.aim + '. You can still save this one.';
  }

  /** Is this file something we can use? -> { ok, message, help } */
  function checkFile(file) {
    var name = str(file && file.name).toLowerCase();
    var type = str(file && file.type).toLowerCase();
    if (!file) return { ok: false, message: 'Choose an image first.' };
    if (/\.(heic|heif)$/.test(name) || /heic|heif/.test(type)) {
      return { ok: false, message: 'This photo is in HEIC format, which the app can\'t read yet.',
        help: 'On iPhone, open the photo, tap Share → Save to Files, or set Settings → Camera → Formats → Most Compatible and take it again. Any JPEG, PNG or WebP works.' };
    }
    if (ACCEPT.indexOf(type) < 0 && !/\.(jpe?g|png|webp)$/.test(name)) {
      return { ok: false, message: 'That file type isn\'t supported' + (type ? ' (' + type + ')' : '') + '.',
        help: 'Use a JPEG, PNG or WebP image. From a design or AI tool, export or download the image as PNG (keeps a transparent background) or JPEG.' };
    }
    if (file.size > MAX_FILE_BYTES) return { ok: false, message: 'That image is larger than 25 MB.', help: 'Export a smaller version (2400 pixels on the long side is plenty) and try again.' };
    return { ok: true };
  }

  /** Clamp a normalised crop {x,y,w,h} to the image, keeping aspect if given. */
  function clampCrop(crop, aspectOfCrop, imgW, imgH) {
    var c = Object.assign({ x: 0, y: 0, w: 1, h: 1 }, crop || {});
    c.w = Math.min(1, Math.max(0.05, c.w));
    c.h = Math.min(1, Math.max(0.05, c.h));
    if (aspectOfCrop) {
      // crop aspect in pixels: (c.w*imgW)/(c.h*imgH) == aspect
      var hFromW = (c.w * imgW) / aspectOfCrop / imgH;
      if (hFromW <= 1) c.h = hFromW; else { c.h = 1; c.w = (aspectOfCrop * imgH) / imgW; }
    }
    c.x = Math.min(1 - c.w, Math.max(0, c.x));
    c.y = Math.min(1 - c.h, Math.max(0, c.y));
    return c;
  }
  /** Largest centred crop with this aspect (what "cover" would show). */
  function defaultCrop(aspect, imgW, imgH) {
    if (!aspect) return { x: 0, y: 0, w: 1, h: 1 };
    var imgAspect = imgW / imgH;
    if (imgAspect > aspect) { var w = aspect / imgAspect; return { x: (1 - w) / 2, y: 0, w: w, h: 1 }; }
    var h = imgAspect / aspect; return { x: 0, y: (1 - h) / 2, w: 1, h: h };
  }
  /** Zoom (1 = largest crop) and centre (0..1) -> crop rect. */
  function cropFromZoom(aspect, imgW, imgH, zoom, cx, cy) {
    var base = defaultCrop(aspect, imgW, imgH);
    var z = Math.max(1, Number(zoom) || 1);
    var w = base.w / z, h = base.h / z;
    return clampCrop({ x: (cx == null ? 0.5 : cx) - w / 2, y: (cy == null ? 0.5 : cy) - h / 2, w: w, h: h }, aspect, imgW, imgH);
  }
  /**
   * Where the artwork is, in an image that has a plain background around it: transparent, white,
   * light grey, or a checkerboard baked into the file (a "transparent" PNG that isn't). Pure: RGBA
   * pixel data in, shares of the image out. `round` = the artwork's bounding box is about square and
   * its corners are background (a round logo), so a circle fitted to the box holds all of it.
   */
  function findArtwork(d, w, h) {
    function clearAt(x, y) { return d[(y * w + x) * 4 + 3] < 24; }
    function lightAt(x, y) {
      var i = (y * w + x) * 4;
      if (d[i + 3] < 24) return true;
      var r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      return mn >= 175 && mx - mn <= 22;
    }
    // What the background is, read from the border: transparent (then white in the picture is artwork,
    // e.g. white lettering), or light and opaque (white, light grey, a baked-in checkerboard).
    var edge = 0, edgeClear = 0, edgeLight = 0, x, y, t;
    function tally(px, py) { edge++; if (clearAt(px, py)) edgeClear++; if (lightAt(px, py)) edgeLight++; }
    for (x = 0; x < w; x++) for (t = 0; t < 2; t++) { tally(x, t); tally(x, h - 1 - t); }
    for (y = 0; y < h; y++) for (t = 0; t < 2; t++) { tally(t, y); tally(w - 1 - t, y); }
    var bgAt;
    if (edgeClear / edge >= 0.8) bgAt = clearAt;
    else if (edgeLight / edge >= 0.8) bgAt = lightAt;
    else return { background: false };
    var cols = new Array(w), rows = new Array(h);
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
      // A round logo is a disc: points just inside its edge are artwork all the way round (text isn't).
      var rx = bw / 2, ry = bh / 2, ccx = minX + rx, ccy = minY + ry, ring = 0;
      for (var k = 0; k < 24; k++) {
        var ang = k / 24 * Math.PI * 2, px = Math.round(ccx + Math.cos(ang) * rx * 0.88), py = Math.round(ccy + Math.sin(ang) * ry * 0.88);
        if (px >= 0 && px < w && py >= 0 && py < h && !bgAt(px, py)) ring++;
      }
      round = corners >= 3 && ring >= 21;
    }
    return { background: true, round: round, x: minX / w, y: minY / h, w: bw / w, h: bh / h, cx: (minX + maxX + 1) / 2 / w, cy: (minY + maxY + 1) / 2 / h };
  }
  function splitParts(dataUrl) {
    var out = [];
    for (var i = 0; i < dataUrl.length; i += PART_CHARS) out.push(dataUrl.slice(i, i + PART_CHARS));
    return out;
  }

  // ── Browser-only: decode, draw, encode ──
  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(mediaError('decode-failed', 'That image couldn\'t be opened.', 'It may be damaged or in a format this browser can\'t read. Try exporting it again as JPEG or PNG.')); };
      img.src = src;
    });
  }
  function fileToImage(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { loadImage(r.result).then(resolve, reject); };
      r.onerror = function () { reject(mediaError('read-failed', 'That file couldn\'t be read.')); };
      r.readAsDataURL(file);
    });
  }
  function canvasFor(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function hasAlpha(img) {
    var s = 64, c = canvasFor(s, s), x = c.getContext('2d');
    x.drawImage(img, 0, 0, s, s);
    var d = x.getImageData(0, 0, s, s).data;
    for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    return false;
  }
  /** Encode; transparent images stay PNG, others JPEG, shrinking until under maxChars. */
  function encode(canvas, alpha, maxChars) {
    if (alpha) {
      var png = canvas.toDataURL('image/png');
      if (!maxChars || png.length <= maxChars) return png;
      var webp = canvas.toDataURL('image/webp', 0.9);
      if (webp.indexOf('data:image/webp') === 0 && webp.length <= maxChars) return webp;
      // Still too large for one stored part: step the size down (transparency kept) until it fits.
      var src = canvas;
      for (var i = 0; i < 6 && png.length > maxChars; i++) {
        var smaller = canvasFor(Math.round(src.width * 0.85), Math.round(src.height * 0.85));
        smaller.getContext('2d').drawImage(src, 0, 0, smaller.width, smaller.height);
        src = smaller; png = src.toDataURL('image/png');
        webp = src.toDataURL('image/webp', 0.9);
        if (webp.indexOf('data:image/webp') === 0 && webp.length <= maxChars) return webp;
      }
      return png;
    }
    var q = 0.88, out = canvas.toDataURL('image/jpeg', q);
    while (maxChars && out.length > maxChars && q > 0.5) { q -= 0.08; out = canvas.toDataURL('image/jpeg', q); }
    return out;
  }
  /** The kept original: ≤ 2400 px long edge, re-encoded (drops camera metadata such as GPS). */
  function prepareOriginal(img) {
    var scale = Math.min(1, ORIGINAL_MAX / Math.max(img.naturalWidth, img.naturalHeight));
    var c = canvasFor(img.naturalWidth * scale, img.naturalHeight * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    var alpha = hasAlpha(img);
    var dataUrl = encode(c, alpha, 0);
    return { dataUrl: dataUrl, width: c.width, height: c.height, hasAlpha: alpha, mime: dataUrl.slice(5, dataUrl.indexOf(';')) };
  }
  /** Display version for a slot from a crop (normalised to the image). */
  function renderSlot(img, slot, crop, alpha) {
    var spec = SLOTS[slot];
    var iw = img.naturalWidth, ih = img.naturalHeight;
    // A crop may carry the frame's own shape (crop.aspect: the Home panel on this phone) and
    // "show the whole photo" (crop.fit): then the whole image is kept and Home fills around it.
    // PHOTO-ZOOM-FROM-WHOLE (Dec 26): one Zoom from "Whole photo" to "Close-up". Between the two ends the photo is
    // wider (or taller) than the frame but not yet filling it: the part that shows (crop.w × crop.h, any shape) is kept,
    // and Home shows it whole over its blurred copy, as "Show the whole photo" did. Whole-photo framings saved before
    // carried the full rectangle (0, 0, 1, 1), so they come out the same.
    var aspect = crop && crop.aspect ? Number(crop.aspect) : spec.aspect;
    var c0 = crop && crop.fit ? (crop.w > 0 && crop.h > 0 ? clampCrop(crop, null, iw, ih) : { x: 0, y: 0, w: 1, h: 1 })
      : !aspect ? { x: 0, y: 0, w: 1, h: 1 } : clampCrop(crop || defaultCrop(aspect, iw, ih), aspect, iw, ih);
    if (crop) ['aspect', 'fit', 'zoom', 'cx', 'cy', 'separate', 'wz'].forEach(function (k) { if (crop[k] != null) c0[k] = crop[k]; });
    var sw = c0.w * iw, sh = c0.h * ih;
    var outW = Math.min(spec.width, sw), outH = outW * sh / sw;
    var c = canvasFor(outW, outH);
    var ctx = c.getContext('2d');
    // Circle (logos with a baked-in background): everything outside the circle is transparent.
    var circle = !!(crop && crop.shape === 'circle');
    if (circle) { ctx.beginPath(); ctx.arc(c.width / 2, c.height / 2, Math.min(c.width, c.height) / 2, 0, Math.PI * 2); ctx.closePath(); ctx.clip(); }
    ctx.drawImage(img, c0.x * iw, c0.y * ih, sw, sh, 0, 0, c.width, c.height);
    if (crop && crop.shape) c0.shape = crop.shape;
    return { dataUrl: encode(c, alpha || circle, 600000), crop: c0, width: c.width, height: c.height };
  }

  // ── Firestore ──
  var cache = {};
  function P(bandId) { return 'bands/' + bandId; }
  function newId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  /**
   * Save a new image: original parts + display versions in one batch.
   * opts: { db, bandId, memberId, kind ('photo'|'logo'|'portrait'|'artwork'), image (HTMLImageElement),
   *         slots: { home: crop, ... }, rights: true, credit, source }
   */
  function saveAsset(opts) {
    var db = opts.db, me = str(opts.memberId);
    if (opts.rights !== true) return Promise.reject(mediaError('rights', 'Confirm you have the right to use this image.'));
    var orig = prepareOriginal(opts.image);
    var assetId = newId();
    var parts = splitParts(orig.dataUrl);
    var batch = db.batch();
    var crops = {}, renditions = {};
    Object.keys(opts.slots || {}).forEach(function (slot) {
      var r = renderSlot(opts.image, slot, opts.slots[slot], orig.hasAlpha);
      var docId = assetId + '__' + slot + '_1';
      crops[slot] = r.crop; renditions[slot] = docId;
      batch.set(db.doc(P(opts.bandId) + '/mediaData/' + docId), { assetId: assetId, part: 0, data: r.dataUrl, mime: r.dataUrl.slice(5, r.dataUrl.indexOf(';')), createdBy: me });
      cache[opts.bandId + '/' + docId] = r.dataUrl;
    });
    batch.set(db.doc(P(opts.bandId) + '/media/' + assetId), {
      kind: str(opts.kind), mime: orig.mime, width: orig.width, height: orig.height, hasAlpha: orig.hasAlpha,
      uploadedBy: me, createdAt: Date.now(), rights: true, credit: str(opts.credit).slice(0, 120), source: opts.source === 'ai' || opts.source === 'sample' ? opts.source : 'upload',
      parts: parts.length, crops: crops, renditions: renditions, updatedBy: me, updatedAt: Date.now()
    });
    parts.forEach(function (part, i) {
      batch.set(db.doc(P(opts.bandId) + '/mediaData/' + assetId + '__orig__' + i), { assetId: assetId, part: i, data: part, mime: orig.mime, createdBy: me });
    });
    cache[opts.bandId + '/' + assetId + '__orig'] = orig.dataUrl;
    return batch.commit().then(function () { return { assetId: assetId, crops: crops, renditions: renditions, width: orig.width, height: orig.height, hasAlpha: orig.hasAlpha }; });
  }
  /** Re-crop one slot from the kept original (new display version; the original never changes). */
  function recrop(opts) {
    var db = opts.db;
    return loadAsset(db, opts.bandId, opts.assetId).then(function (a) {
      return loadOriginal(db, opts.bandId, opts.assetId).then(loadImage).then(function (img) {
        var r = renderSlot(img, opts.slot, opts.crop, a.hasAlpha);
        var v = Number(String(((a.renditions || {})[opts.slot] || '_0').split('_').pop())) + 1;
        var docId = opts.assetId + '__' + opts.slot + '_' + v;
        var batch = db.batch();
        batch.set(db.doc(P(opts.bandId) + '/mediaData/' + docId), { assetId: opts.assetId, part: 0, data: r.dataUrl, mime: r.dataUrl.slice(5, r.dataUrl.indexOf(';')), createdBy: str(opts.memberId) });
        var crops = Object.assign({}, a.crops || {}); crops[opts.slot] = r.crop;
        var rends = Object.assign({}, a.renditions || {}); rends[opts.slot] = docId;
        batch.update(db.doc(P(opts.bandId) + '/media/' + opts.assetId), { crops: crops, renditions: rends, updatedBy: str(opts.memberId), updatedAt: Date.now() });
        cache[opts.bandId + '/' + docId] = r.dataUrl;
        return batch.commit().then(function () { return docId; });
      });
    });
  }
  /** copyFirst (FAST-OPEN): this device's copy of the record when it has one; the caller asks the server afterwards. */
  function loadAsset(db, bandId, assetId, copyFirst) {
    var ref = db.doc(P(bandId) + '/media/' + assetId);
    return (copyFirst ? ref.get({ source: 'cache' }).then(function (s) { return s.exists ? s : ref.get(); }, function () { return ref.get(); }) : ref.get()).then(function (s) {
      if (!s.exists) throw mediaError('missing', 'That image is no longer available.');
      return Object.assign({ assetId: s.id }, s.data());
    });
  }
  function loadData(db, bandId, docId) {
    var k = bandId + '/' + docId;
    if (cache[k]) return Promise.resolve(cache[k]);
    // FAST-OPEN: a stored picture never changes (a new crop gets a new id), so this device's copy is as good as the
    // server's: no download each time the app opens.
    var ref = db.doc(P(bandId) + '/mediaData/' + docId);
    return ref.get({ source: 'cache' }).then(function (s) { return s.exists ? s : ref.get(); }, function () { return ref.get(); }).then(function (s) {
      if (!s.exists) throw mediaError('missing', 'That image is no longer available.');
      cache[k] = s.data().data; return cache[k];
    });
  }
  /** A slot's display version (dataUrl) for an asset. */
  function loadRendition(db, bandId, assetId, slot, copyFirst) {
    return loadAsset(db, bandId, assetId, copyFirst).then(function (a) {
      var docId = (a.renditions || {})[slot];
      if (!docId) return loadOriginal(db, bandId, assetId);
      return loadData(db, bandId, docId);
    });
  }
  /** The kept original, reassembled. */
  function loadOriginal(db, bandId, assetId) {
    var k = bandId + '/' + assetId + '__orig';
    if (cache[k]) return Promise.resolve(cache[k]);
    return loadAsset(db, bandId, assetId).then(function (a) {
      var ids = []; for (var i = 0; i < (a.parts || 1); i++) ids.push(assetId + '__orig__' + i);
      return Promise.all(ids.map(function (id) { return db.doc(P(bandId) + '/mediaData/' + id).get(); })).then(function (snaps) {
        if (snaps.some(function (s) { return !s.exists; })) throw mediaError('missing', 'Part of that image is missing.');
        cache[k] = snaps.map(function (s) { return s.data().data; }).join(''); return cache[k];
      });
    });
  }
  function listAssets(db, bandId) {
    return db.collection(P(bandId) + '/media').get().then(function (qs) {
      var rows = []; qs.forEach(function (d) { rows.push(Object.assign({ assetId: d.id }, d.data())); });
      return rows.sort(function (a, b) { return b.createdAt - a.createdAt; });
    });
  }
  function setBranding(db, bandId, patch, memberId) {
    return db.doc(P(bandId) + '/branding/current').set(Object.assign({}, patch, { updatedBy: str(memberId), updatedAt: Date.now() }), { merge: true });
  }
  function getBranding(db, bandId) {
    return db.doc(P(bandId) + '/branding/current').get().then(function (s) { return s.exists ? s.data() : {}; });
  }

  return {
    ACCEPT: ACCEPT.slice(), SLOTS: SLOTS, ORIGINAL_MAX: ORIGINAL_MAX, PART_CHARS: PART_CHARS,
    checkFile: checkFile, sizeAdvice: sizeAdvice, SHARP: SHARP, clampCrop: clampCrop, defaultCrop: defaultCrop, cropFromZoom: cropFromZoom, findArtwork: findArtwork, splitParts: splitParts,
    loadImage: loadImage, fileToImage: fileToImage, hasAlpha: hasAlpha, prepareOriginal: prepareOriginal, renderSlot: renderSlot,
    saveAsset: saveAsset, recrop: recrop, loadAsset: loadAsset, loadRendition: loadRendition, loadOriginal: loadOriginal,
    listAssets: listAssets, setBranding: setBranding, getBranding: getBranding
  };
});
