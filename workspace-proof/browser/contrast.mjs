// Shared contrast measurement for the design audits (DA1, PA1): every visible label (and empty form field's hint) with
// the colour it is drawn in, measured against the pixels actually behind it. Runs in the page (page.evaluate).
/** Every visible label on screen with the colour it is drawn in and the colour actually behind it. */
export async function measure(page) {
  // The opening screen (request 279) covers the app for its first 1.8 s; a person reads the app once it has gone.
  await page.waitForSelector('#oot-splash', { state: 'detached', timeout: 8000 }).catch(() => {});
  // Let sliding banners and fading sheets finish first: the two screenshots must show the same frame.
  await page.evaluate(() => Promise.race([
    Promise.all(document.getAnimations().filter((a) => a.playState === 'running' && a.effect && isFinite(a.effect.getComputedTiming().endTime)).map((a) => a.finished.catch(() => {}))),
    new Promise((r) => setTimeout(r, 2500)),
  ])).catch(() => {});
  const items = await page.evaluate(() => {
    const out = [];
    const vw = innerWidth, vh = innerHeight;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    let n;
    while ((n = walker.nextNode())) {
      const txt = n.textContent.replace(/\s+/g, ' ').trim();
      if (!txt || !/[\p{L}\p{N}]/u.test(txt)) continue;
      const el = n.parentElement; if (!el || seen.has(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      // A disabled control (a Save dimmed until something changes, SAVE-WHEN-CHANGED) is exempt: WCAG 1.4.3 leaves
      // inactive user interface components out of the contrast minimum. Its enabled look is measured when enabled.
      if (el.closest('button:disabled, button[aria-disabled="true"]')) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 4 || r.height < 6 || r.bottom <= 0 || r.right <= 0 || r.top >= vh || r.left >= vw) continue;
      // What is on top at the label's centre must be the label (or inside it): skip text under a sheet or overlay.
      const top = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
      if (!top || !(top === el || el.contains(top) || top.contains(el))) continue;
      // A label cut off by the edge of a scrolling sheet isn't read there; it is measured once scrolled into view.
      const mine = (y) => { const t = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, y))); return t && (t === el || el.contains(t) || t.contains(el)); };
      if (!mine(r.top + 1) || !mine(r.bottom - 1)) continue;
      let clipped = false;
      for (let a = el.parentElement, fixedSeen = false; a && a !== document.body && !fixedSeen; a = a.parentElement) {
        // A fixed overlay (a full-screen picker) is not cut off by the page sections it is written inside.
        const o = getComputedStyle(a); fixedSeen = o.position === 'fixed'; if (o.overflowY === 'visible' && o.overflowX === 'visible') continue;
        const c = a.getBoundingClientRect(); if (r.top < c.top - 1 || r.bottom > c.bottom + 1) { clipped = true; break; }
      }
      if (clipped) continue;
      let op = 1; for (let a = el; a; a = a.parentElement) op *= parseFloat(getComputedStyle(a).opacity || '1');
      if (op < 0.05) continue;
      if (/text/.test(cs.backgroundClip || cs.webkitBackgroundClip || '')) continue;   // gradient text: judged by eye
      seen.add(el); el.setAttribute('data-ctr', String(out.length));
      const fill = cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color;
      const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
      const id = (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
      let ctx = ''; for (let a = el.parentElement, i = 0; a && i < 4; a = a.parentElement) { if (a.id) { ctx = '#' + a.id; break; } if (typeof a.className === 'string' && a.className.trim()) { ctx = ctx || '.' + a.className.trim().split(/\s+/)[0]; } i++; }
      out.push({ text: txt.slice(0, 60), sel: el.tagName.toLowerCase() + id, ctx, color: fill, op, size, weight, upper: cs.textTransform === 'uppercase', box: { x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(vw, r.right) - Math.max(0, r.left), h: Math.min(vh, r.bottom) - Math.max(0, r.top) } });
    }
    // Form fields: the hint text (placeholder) of an empty field is read like a label.
    for (const el of document.querySelectorAll('input[placeholder],textarea[placeholder]')) {
      if (el.value || !el.placeholder.trim() || el.type === 'hidden') continue;
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if (cs.visibility === 'hidden' || cs.display === 'none' || r.width < 20 || r.height < 12 || r.bottom <= 0 || r.top >= vh || r.left >= vw || r.right <= 0) continue;
      const top = document.elementFromPoint(Math.min(vw - 1, r.left + Math.min(r.width / 2, 30)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
      if (!top || !(top === el || el.contains(top))) continue;
      let op = 1; for (let a = el; a; a = a.parentElement) op *= parseFloat(getComputedStyle(a).opacity || '1');
      if (op < 0.05) continue;
      const ph = getComputedStyle(el, '::placeholder');
      const pl = parseFloat(cs.paddingLeft) || 0, pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
      const id = (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
      const size = parseFloat(ph.fontSize || cs.fontSize);
      el.setAttribute('data-ctr', String(out.length));
      out.push({ text: '[hint] ' + el.placeholder.slice(0, 50), sel: el.tagName.toLowerCase() + id, ctx: 'placeholder', color: ph.webkitTextFillColor && ph.webkitTextFillColor !== ph.color ? ph.webkitTextFillColor : ph.color, op, size, weight: parseInt(ph.fontWeight, 10) || 400, upper: false,
        box: { x: Math.max(0, r.left + pl), y: Math.max(0, r.top + pt), w: Math.max(8, Math.min(vw, r.right) - Math.max(0, r.left + pl) - pl), h: Math.max(8, r.height - pt - pb) } });
    }
    // Typed text in a field (what a musician writes): drawn in the field's own colour. A field with no colour set
    // would be black on a dark field in Safari, so the colour itself is checked, not just this browser's drawing.
    for (const el of document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=range]):not([type=color]),textarea,select')) {
      const val = el.tagName === 'SELECT' ? ((el.selectedOptions && el.selectedOptions[0] && el.selectedOptions[0].text) || '') : el.value;
      if (!String(val).trim()) continue;
      const cs = getComputedStyle(el), r = el.getBoundingClientRect();
      if (cs.visibility === 'hidden' || cs.display === 'none' || r.width < 20 || r.height < 12 || r.bottom <= 0 || r.top >= vh || r.left >= vw || r.right <= 0) continue;
      const top = document.elementFromPoint(Math.min(vw - 1, r.left + Math.min(r.width / 2, 30)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
      if (!top || !(top === el || el.contains(top))) continue;
      let op = 1; for (let a = el; a; a = a.parentElement) op *= parseFloat(getComputedStyle(a).opacity || '1');
      if (op < 0.05) continue;
      const pl = parseFloat(cs.paddingLeft) || 0, pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
      const id = (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
      el.setAttribute('data-ctr', String(out.length));
      out.push({ text: '[typed] ' + String(val).slice(0, 50), sel: el.tagName.toLowerCase() + id, ctx: 'field', color: cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color, op, size: parseFloat(cs.fontSize), weight: parseInt(cs.fontWeight, 10) || 400, upper: false,
        box: { x: Math.max(0, r.left + pl), y: Math.max(0, r.top + pt), w: Math.max(8, Math.min(vw, r.right) - Math.max(0, r.left + pl) - pl), h: Math.max(8, r.height - pt - pb) } });
    }
    return out;
  });
  const at = (n) => page.evaluate((k) => Array.from({ length: k }, (_, i) => {
    const e = document.querySelector('[data-ctr="' + i + '"]'); if (!e) return null;
    const cs = getComputedStyle(e), r = e.getBoundingClientRect();
    return cs.display === 'none' || cs.visibility === 'hidden' ? null : { top: r.top, left: r.left };
  }), n);
  const posA = await at(items.length);
  const shotA = await page.screenshot();
  await page.addStyleTag({ content: '*,*::before,*::after{color:transparent !important;-webkit-text-fill-color:transparent !important;text-shadow:none !important;caret-color:transparent !important;text-decoration-color:transparent !important}*::placeholder{color:transparent !important;-webkit-text-fill-color:transparent !important}' }).then((h) => h.evaluate((s) => { s.id = '__noText'; }));
  await page.waitForTimeout(120);
  const shotB = await page.screenshot();
  await page.evaluate(() => { const s = document.getElementById('__noText'); if (s) s.remove(); });
  // A label that left or moved between the two screenshots (a banner closing itself) can't be measured this time.
  const posB = await at(items.length);
  const still = posA.map((a, i) => !!(a && posB[i] && Math.abs(a.top - posB[i].top) < 2 && Math.abs(a.left - posB[i].left) < 2));
  await page.evaluate(() => { for (const e of document.querySelectorAll('[data-ctr]')) e.removeAttribute('data-ctr'); });
  return { items: items.filter((_, i) => still[i]), shotA, shotB };
}

/** Ratios computed in a blank page that decodes the background screenshot. */
export async function ratios(dec, m, dpr) {
  return dec.evaluate(async ({ b64, items, dpr }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const parse = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return [0, 0, 0, 1]; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (r, g2, b) => 0.2126 * lin(r) + 0.7152 * lin(g2) + 0.0722 * lin(b);
    return items.map((it) => {
      const x = Math.round(it.box.x * dpr), y = Math.round(it.box.y * dpr), w = Math.max(1, Math.round(it.box.w * dpr)), h = Math.max(1, Math.round(it.box.h * dpr));
      const d = g.getImageData(Math.min(x, c.width - 1), Math.min(y, c.height - 1), Math.min(w, c.width - x), Math.min(h, c.height - y)).data;
      // The background: each pixel's luminance; the label must read against the lightest and darkest fifth of it.
      const px = []; for (let i = 0; i < d.length; i += 4 * 3) px.push([d[i], d[i + 1], d[i + 2]]);
      px.sort((a, b) => L(...a) - L(...b));
      const q = (f) => px[Math.min(px.length - 1, Math.floor(px.length * f))];
      const [tr, tg, tb, ta] = parse(it.color); const a = ta * it.op;
      const over = (bg) => [tr * a + bg[0] * (1 - a), tg * a + bg[1] * (1 - a), tb * a + bg[2] * (1 - a)];
      const cr = (bg) => { const l1 = L(...over(bg)), l2 = L(...bg); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
      const bgMid = q(0.5);
      const worst = Math.min(cr(q(0.1)), cr(bgMid), cr(q(0.9)));
      const large = it.size >= 24 || (it.size >= 18.66 && it.weight >= 700);
      const hex = (v) => '#' + v.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
      return Object.assign({}, it, { bg: hex(bgMid), fg: hex(over(bgMid)), ratio: Math.round(cr(bgMid) * 100) / 100, worst: Math.round(worst * 100) / 100, need: large ? 3 : 4.5 });
    });
  }, { b64: m.shotB.toString('base64'), items: m.items, dpr });
}

