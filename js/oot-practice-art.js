/**
 * OOT_PRACTICE_ART — original sample artwork for a staging PRACTICE band, drawn in code.
 *
 * Every picture here is generated on a canvas (no photos, fonts or artwork from anyone else),
 * so it is cleared for the beta tutorial videos. Used only by "Fill practice band" (staging).
 *
 *   logo(bandName)               transparent PNG wordmark (1200×520)
 *   groupPhoto(names)            wide stage illustration with the band (2400×1000)
 *   venuePhoto(venueName)        a fictional venue front at night (1600×1200)
 *   background('neon'|'sunset')  two distinct flyer backgrounds (1080×1920)
 *   portrait(name, inst, color)  a square portrait for a sample mate (800×800)
 * Each returns a canvas. KEYS lists the sample keys "Fill practice band" uses to skip what exists.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_PRACTICE_ART = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VENUE = { name: 'The Lantern Room at Harbor & Vine', street: '418 Marigold Street', city: 'Fairview' };
  var KEYS = ['logo', 'group', 'venue', 'bg-neon', 'bg-sunset'];
  var CREDIT = 'Practice sample · ';

  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function initials(name) {
    var w = String(name || '').replace(/^sample\s+/i, '').split(/\s+/).filter(Boolean);
    return (w.length ? w.slice(0, 2).map(function (x) { return x[0]; }).join('') : '?').toUpperCase();
  }
  function fitFont(x, text, weight, family, maxW, start) {
    var s = start; x.font = weight + ' ' + s + 'px ' + family;
    while (s > 12 && x.measureText(text).width > maxW) { s -= 2; x.font = weight + ' ' + s + 'px ' + family; }
    return s;
  }
  var SANS = '"Arial Black", "Helvetica Neue", Arial, sans-serif';

  /** Transparent wordmark: a gold record badge, the band name in two weights, nothing behind it. */
  function logo(bandName) {
    var W = 1200, H = 520, c = cv(W, H), x = c.getContext('2d');
    var name = String(bandName || 'Practice Band').replace(/\s+/g, ' ').trim();
    var words = name.split(' ');
    var top = words.length > 1 ? words.slice(0, Math.ceil(words.length / 2)).join(' ') : name;
    var bottom = words.length > 1 ? words.slice(Math.ceil(words.length / 2)).join(' ') : '';
    // Badge: a record with a gold label and a lightning stroke.
    var cx = 230, cy = 260, r = 200;
    x.fillStyle = '#111827'; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(255,255,255,.10)'; x.lineWidth = 3;
    for (var g = 70; g < r - 8; g += 16) { x.beginPath(); x.arc(cx, cy, g, 0, Math.PI * 2); x.stroke(); }
    var lg = x.createLinearGradient(cx - 80, cy - 80, cx + 80, cy + 80); lg.addColorStop(0, '#ffd75e'); lg.addColorStop(1, '#f59e0b');
    x.fillStyle = lg; x.beginPath(); x.arc(cx, cy, 78, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#111827';
    x.beginPath(); x.moveTo(cx + 14, cy - 60); x.lineTo(cx - 30, cy + 8); x.lineTo(cx - 2, cy + 8); x.lineTo(cx - 16, cy + 60); x.lineTo(cx + 34, cy - 12); x.lineTo(cx + 6, cy - 12); x.closePath(); x.fill();
    x.strokeStyle = '#ffd75e'; x.lineWidth = 8; x.beginPath(); x.arc(cx, cy, r - 4, 0, Math.PI * 2); x.stroke();
    // Lettering, white with a dark outline so it reads on photos and on light flyers.
    var tx = 470, maxW = W - tx - 24;
    x.textBaseline = 'alphabetic'; x.lineJoin = 'round';
    var s1 = fitFont(x, top.toUpperCase(), '900', SANS, maxW, 150);
    x.lineWidth = Math.max(6, s1 / 9); x.strokeStyle = '#111827'; x.strokeText(top.toUpperCase(), tx, bottom ? 240 : 300);
    x.fillStyle = '#ffffff'; x.fillText(top.toUpperCase(), tx, bottom ? 240 : 300);
    if (bottom) {
      var s2 = fitFont(x, bottom.toUpperCase(), '900', SANS, maxW, Math.min(120, s1));
      x.lineWidth = Math.max(5, s2 / 9); x.strokeText(bottom.toUpperCase(), tx, 240 + s2 + 20);
      var g2 = x.createLinearGradient(0, 260, 0, 260 + s2); g2.addColorStop(0, '#ffd75e'); g2.addColorStop(1, '#f59e0b');
      x.fillStyle = g2; x.fillText(bottom.toUpperCase(), tx, 240 + s2 + 20);
    }
    return c;
  }

  function musician(x, px, base, scale, color, inst, R) {
    var h = 360 * scale;
    x.save(); x.translate(px, base);
    // Body (a soft silhouette with a rim light in the player's colour).
    x.shadowColor = color; x.shadowBlur = 30 * scale;
    x.fillStyle = '#0b1020';
    x.beginPath(); x.ellipse(0, -h * 0.86, 34 * scale, 40 * scale, 0, 0, Math.PI * 2); x.fill();          // head
    x.beginPath(); x.moveTo(-70 * scale, 0); x.quadraticCurveTo(-78 * scale, -h * 0.66, 0, -h * 0.72);
    x.quadraticCurveTo(78 * scale, -h * 0.66, 70 * scale, 0); x.closePath(); x.fill();                      // torso
    x.shadowBlur = 0;
    x.strokeStyle = color; x.lineWidth = 5 * scale; x.globalAlpha = 0.85;
    x.beginPath(); x.ellipse(0, -h * 0.86, 34 * scale, 40 * scale, 0, Math.PI * 1.1, Math.PI * 1.9); x.stroke();
    x.beginPath(); x.moveTo(-70 * scale, -4); x.quadraticCurveTo(-78 * scale, -h * 0.66, 0, -h * 0.72); x.stroke();
    x.globalAlpha = 1;
    // Instrument.
    x.lineWidth = 8 * scale; x.strokeStyle = color; x.fillStyle = color;
    if (inst === 'bass' || inst === 'guitar') {
      x.save(); x.rotate(-0.5);
      x.beginPath(); x.ellipse(-10 * scale, -h * 0.28, 52 * scale, 40 * scale, 0, 0, Math.PI * 2); x.fill();
      x.fillRect(30 * scale, -h * 0.3 - 6 * scale, (inst === 'bass' ? 210 : 170) * scale, 12 * scale);
      x.restore();
    } else if (inst === 'keys') {
      x.fillStyle = '#e5e7eb'; x.fillRect(-120 * scale, -h * 0.36, 240 * scale, 34 * scale);
      x.fillStyle = '#111827'; for (var k = 0; k < 9; k++) x.fillRect((-112 + k * 26) * scale, -h * 0.36, 12 * scale, 20 * scale);
      x.fillStyle = color; x.fillRect(-110 * scale, -h * 0.36 + 34 * scale, 10 * scale, h * 0.36 - 34 * scale); x.fillRect(100 * scale, -h * 0.36 + 34 * scale, 10 * scale, h * 0.36 - 34 * scale);
    } else if (inst === 'sax') {
      x.beginPath(); x.moveTo(-10 * scale, -h * 0.7); x.quadraticCurveTo(30 * scale, -h * 0.4, 10 * scale, -h * 0.2);
      x.quadraticCurveTo(-10 * scale, -h * 0.05, 50 * scale, -h * 0.12); x.stroke();
      x.beginPath(); x.arc(56 * scale, -h * 0.14, 16 * scale, 0, Math.PI * 2); x.fill();
    } else if (inst === 'drums') {
      x.fillStyle = '#1f2937'; x.beginPath(); x.ellipse(0, -60 * scale, 110 * scale, 70 * scale, 0, 0, Math.PI * 2); x.fill();
      x.lineWidth = 6 * scale; x.beginPath(); x.ellipse(0, -60 * scale, 110 * scale, 70 * scale, 0, 0, Math.PI * 2); x.stroke();
      x.beginPath(); x.moveTo(-150 * scale, -h * 0.55); x.lineTo(-90 * scale, -h * 0.55); x.stroke();
      x.beginPath(); x.moveTo(150 * scale, -h * 0.6); x.lineTo(90 * scale, -h * 0.6); x.stroke();
    } else {   // vocals
      x.beginPath(); x.moveTo(60 * scale, 0); x.lineTo(60 * scale, -h * 0.68); x.stroke();
      x.beginPath(); x.arc(60 * scale, -h * 0.72, 14 * scale, 0, Math.PI * 2); x.fill();
    }
    x.restore();
    void R;
  }

  /** Wide stage illustration: lights, haze and the band in a row (a whole-band "group photo"). */
  function groupPhoto(names) {
    var W = 2400, H = 1000, c = cv(W, H), x = c.getContext('2d'), R = rng(7);
    var bg = x.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#120a2a'); bg.addColorStop(0.65, '#2a1240'); bg.addColorStop(1, '#0a0614');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    // Light beams.
    var beams = ['#4a9eff', '#f59e0b', '#c47dff', '#06d6a0', '#ff5c8a'];
    beams.forEach(function (col, i) {
      var sx = 240 + i * 480, g = x.createLinearGradient(sx, 0, sx, H);
      g.addColorStop(0, col + 'aa'); g.addColorStop(1, col + '00');
      x.fillStyle = g; x.beginPath(); x.moveTo(sx - 18, 0); x.lineTo(sx + 18, 0); x.lineTo(sx + 260, H * 0.82); x.lineTo(sx - 260, H * 0.82); x.closePath(); x.fill();
      x.fillStyle = col; x.beginPath(); x.arc(sx, 14, 22, 0, Math.PI * 2); x.fill();
    });
    // Haze specks.
    for (var i = 0; i < 260; i++) { x.fillStyle = 'rgba(255,255,255,' + (R() * 0.18) + ')'; x.beginPath(); x.arc(R() * W, R() * H * 0.8, R() * 3 + 0.5, 0, Math.PI * 2); x.fill(); }
    // Stage floor.
    var fl = x.createLinearGradient(0, H * 0.8, 0, H); fl.addColorStop(0, '#3b2a14'); fl.addColorStop(1, '#120c06');
    x.fillStyle = fl; x.fillRect(0, H * 0.8, W, H * 0.2);
    x.fillStyle = 'rgba(255,215,94,.35)'; x.fillRect(0, H * 0.8, W, 6);
    // The band: five players across the whole width (so a tight crop loses someone — a good reframing test).
    var cast = [['drums', '#ff5c8a', 0.95], ['bass', '#4a9eff', 1.05], ['vocals', '#f5c518', 1.12], ['keys', '#06d6a0', 1.0], ['sax', '#c47dff', 1.02]];
    cast.forEach(function (p, k) { musician(x, 260 + k * 470, H * 0.84, p[2], p[1], p[0], R); });
    // Names on the floor monitor strip (fictional sample mates), small, like a stage plot.
    x.font = '700 30px ' + SANS; x.textAlign = 'center'; x.fillStyle = 'rgba(255,255,255,.55)';
    (names || []).slice(0, 5).forEach(function (n, k) { x.fillText(String(n).replace(/^Sample\s+/i, '').toUpperCase(), 260 + k * 470, H * 0.95); });
    return c;
  }

  /** A fictional venue front at night: brick, a lit marquee with the venue name, lanterns, door. */
  function venuePhoto(venueName) {
    var W = 1600, H = 1200, c = cv(W, H), x = c.getContext('2d'), R = rng(hash(venueName || VENUE.name));
    var sky = x.createLinearGradient(0, 0, 0, H * 0.4); sky.addColorStop(0, '#0b1a3a'); sky.addColorStop(1, '#1e3a6a');
    x.fillStyle = sky; x.fillRect(0, 0, W, H);
    for (var s = 0; s < 80; s++) { x.fillStyle = 'rgba(255,255,255,' + (0.3 + R() * 0.6) + ')'; x.fillRect(R() * W, R() * H * 0.18, 2, 2); }
    // Brick wall.
    x.fillStyle = '#6b2d1f'; x.fillRect(0, H * 0.18, W, H * 0.82);
    for (var row = 0; row < 40; row++) {
      var y = H * 0.18 + row * 26, off = (row % 2) * 40;
      for (var col = -1; col < W / 80 + 1; col++) {
        x.fillStyle = 'hsl(' + (10 + R() * 8) + ',' + (45 + R() * 15) + '%,' + (24 + R() * 10) + '%)';
        x.fillRect(col * 80 + off + 2, y + 2, 76, 22);
      }
    }
    // Marquee.
    var mx = 160, my = 300, mw = W - 320, mh = 230;
    x.fillStyle = '#111'; x.fillRect(mx - 10, my - 10, mw + 20, mh + 20);
    x.fillStyle = '#fff7d6'; x.fillRect(mx, my, mw, mh);
    for (var b = 0; b < 34; b++) {
      var bx = mx + (b / 33) * mw;
      [my - 22, my + mh + 22].forEach(function (by) { x.fillStyle = '#ffd75e'; x.shadowColor = '#ffb703'; x.shadowBlur = 16; x.beginPath(); x.arc(bx, by, 9, 0, Math.PI * 2); x.fill(); });
    }
    x.shadowBlur = 0;
    var nm = String(venueName || VENUE.name).toUpperCase();
    var words = nm.split(' '), cut = Math.ceil(words.length / 2);
    var l1 = words.slice(0, cut).join(' '), l2 = words.slice(cut).join(' ');
    x.textAlign = 'center'; x.fillStyle = '#7f1d1d';
    fitFont(x, l1, '900', SANS, mw - 60, 96); x.fillText(l1, W / 2, my + 100);
    if (l2) { fitFont(x, l2, '900', SANS, mw - 60, 72); x.fillText(l2, W / 2, my + 190); }
    // Door and windows with warm light.
    var warm = x.createLinearGradient(0, H * 0.62, 0, H); warm.addColorStop(0, '#ffcf70'); warm.addColorStop(1, '#ff8a3d');
    x.fillStyle = '#1b0f08'; x.fillRect(W / 2 - 150, H * 0.62, 300, H * 0.38);
    x.fillStyle = warm; x.fillRect(W / 2 - 126, H * 0.645, 252, H * 0.33);
    [[220, 0.64], [W - 520, 0.64]].forEach(function (p) { x.fillStyle = '#1b0f08'; x.fillRect(p[0], H * p[1], 300, 220); x.fillStyle = warm; x.fillRect(p[0] + 16, H * p[1] + 16, 268, 188); x.fillStyle = 'rgba(40,20,10,.65)'; x.fillRect(p[0] + 146, H * p[1] + 16, 8, 188); });
    // Lanterns.
    [W / 2 - 260, W / 2 + 260].forEach(function (lx) {
      x.strokeStyle = '#111'; x.lineWidth = 6; x.beginPath(); x.moveTo(lx, H * 0.56); x.lineTo(lx, H * 0.6); x.stroke();
      x.fillStyle = '#ffd75e'; x.shadowColor = '#ffb703'; x.shadowBlur = 50; x.fillRect(lx - 26, H * 0.6, 52, 74); x.shadowBlur = 0;
      x.strokeStyle = '#111'; x.strokeRect(lx - 26, H * 0.6, 52, 74);
    });
    // Sidewalk.
    x.fillStyle = '#2b2b30'; x.fillRect(0, H * 0.965, W, H * 0.035);
    return c;
  }

  /** Two flyer backgrounds with different moods: 'neon' (night grid) and 'sunset' (warm stripes). */
  function background(kind) {
    var W = 1080, H = 1920, c = cv(W, H), x = c.getContext('2d');
    if (kind === 'sunset') {
      var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#2b1055'); g.addColorStop(0.45, '#d53369'); g.addColorStop(0.7, '#ff9a44'); g.addColorStop(1, '#ffd56b');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
      var cy = H * 0.62, r = 360;
      var sg = x.createLinearGradient(0, cy - r, 0, cy + r); sg.addColorStop(0, '#fff3a8'); sg.addColorStop(1, '#ff6a3d');
      x.fillStyle = sg; x.beginPath(); x.arc(W / 2, cy, r, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#d53369';
      for (var i = 0; i < 8; i++) { var y = cy + 20 + i * 42; x.fillRect(W / 2 - r, y, 2 * r, 8 + i * 3); }
      x.fillStyle = '#2b1055';
      x.beginPath(); x.moveTo(0, H * 0.78); for (var k = 0; k <= 12; k++) x.lineTo(k * W / 12, H * 0.78 - (k % 2 ? 120 : 40)); x.lineTo(W, H); x.lineTo(0, H); x.closePath(); x.fill();
      x.fillStyle = '#1a0933'; x.fillRect(0, H * 0.86, W, H * 0.14);
      x.strokeStyle = 'rgba(255,213,107,.5)'; x.lineWidth = 4;
      for (var w = 0; w < 6; w++) { x.beginPath(); x.moveTo(W * 0.1 + w * 20, H * 0.88 + w * 34); x.lineTo(W * 0.9 - w * 20, H * 0.88 + w * 34); x.stroke(); }
    } else {
      var n = x.createLinearGradient(0, 0, 0, H); n.addColorStop(0, '#05010f'); n.addColorStop(0.55, '#1b0638'); n.addColorStop(1, '#3a0a5c');
      x.fillStyle = n; x.fillRect(0, 0, W, H);
      var hz = H * 0.58;
      x.shadowColor = '#ff2bd6'; x.shadowBlur = 40; x.strokeStyle = '#ff2bd6'; x.lineWidth = 10;
      x.beginPath(); x.arc(W / 2, hz - 40, 300, Math.PI, 0); x.stroke();
      x.shadowColor = '#22d3ee'; x.strokeStyle = 'rgba(34,211,238,.85)'; x.lineWidth = 3; x.shadowBlur = 18;
      for (var v = -12; v <= 12; v++) { x.beginPath(); x.moveTo(W / 2 + v * 30, hz); x.lineTo(W / 2 + v * 190, H); x.stroke(); }
      for (var h = 0; h < 14; h++) { var yy = hz + Math.pow(h / 13, 1.8) * (H - hz); x.beginPath(); x.moveTo(0, yy); x.lineTo(W, yy); x.stroke(); }
      x.shadowBlur = 0;
      for (var st = 0; st < 120; st++) { x.fillStyle = 'rgba(255,255,255,' + (0.2 + (st % 5) / 8) + ')'; x.fillRect((st * 389) % W, (st * 251) % (hz - 380), 3, 3); }
    }
    return c;
  }

  /** A square portrait: the mate's colour, a stylised head and shoulders, their initials and instrument. */
  function portrait(name, inst, color) {
    var W = 800, c = cv(W, W), x = c.getContext('2d');
    var col = color || '#4a9eff';
    var g = x.createLinearGradient(0, 0, W, W); g.addColorStop(0, col); g.addColorStop(1, '#0b1020');
    x.fillStyle = g; x.fillRect(0, 0, W, W);
    x.fillStyle = 'rgba(255,255,255,.08)';
    for (var i = 0; i < 6; i++) { x.beginPath(); x.arc(W * 0.85, W * 0.15, 80 + i * 70, 0, Math.PI * 2); x.fill(); }
    x.fillStyle = '#0b1020';
    x.beginPath(); x.ellipse(W / 2, W * 0.42, 150, 170, 0, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.moveTo(W * 0.12, W); x.quadraticCurveTo(W * 0.14, W * 0.66, W / 2, W * 0.64); x.quadraticCurveTo(W * 0.86, W * 0.66, W * 0.88, W); x.closePath(); x.fill();
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '900 150px ' + SANS; x.fillText(initials(name), W / 2, W * 0.42);
    x.font = '700 54px ' + SANS; x.fillStyle = 'rgba(255,255,255,.9)'; x.fillText(String(inst || '').toUpperCase(), W / 2, W * 0.86);
    return c;
  }

  return { VENUE: VENUE, KEYS: KEYS, CREDIT: CREDIT, initials: initials, logo: logo, groupPhoto: groupPhoto, venuePhoto: venuePhoto, background: background, portrait: portrait };
});
