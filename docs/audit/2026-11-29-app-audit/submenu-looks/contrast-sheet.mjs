// Contrast and colour consistency for one open sheet, built for these mockups (after calendar-looks/contrast-cal.mjs).
// Every visible piece of text inside the sheet is measured: its colour against the pixels behind it, with the text
// hidden by an inline `!important` style for the background screenshot (the concepts' `!important` rules outrank the
// shared DA1/PA1 helper's hiding rule). Gradient lettering (background-clip:text) is judged stop by stop.
// Text is sorted into the roles the sheet system defines (ROLES below, the same selectors sheet-system.css styles):
// title, field label, value, empty value, primary / secondary / quiet button, status, other text.
// It also returns labelColors: the distinct computed colours of the field labels. One colour = consistent.

const L = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const cr = (a, b) => { const x = L(...a), y = L(...b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** Role → selectors (matched with closest(), first role wins). Kept in step with sheet-system.css. */
export const ROLES = [
  ['empty value', '[data-empty="1"]'],
  ['title', '.ov .mot, .songs-sheet-title, .oot-sheet-card > div:first-child > .onb-brand, #oot-show .sv-band'],
  ['record name', '.r366-gig-title, #oot-show .sv-title'],
  ['primary button', '.ov .sb, .si-head-save, .oot-save-changes, .r460-rehearsal-save, .onb-primary, .oot-btn-primary, .oot-edit-inline, .sp-add, .sg-save'],
  ['quiet button', '.ov .moh button[onclick*="clM"], .oot-detail-kebab, #si-more, .oot-x, .inv-close, .sv-close, .songs-sheet-x, .sp-close, .si-clear-link, .oot-cal-link, .onb-help summary'],
  ['field label', '.r366-gig-label, .r366-gig-kicker, #oot-show .sv-grid span, #oot-show .sv-sec > span, .sd-fact > span, .onb-label, #si-edit-label, #eex > div:first-child, #evm .mo > div:not([class]):not([id]), '
    + '#song-info-scroll-body > div:not([id]):not(.mdi) > div:first-child:not([id]):not(:has(*)), #song-info-scroll-body > div:not([id]):not(.mdi) > span:first-child, '
    + '#song-info-scroll-body > div:not([id]):not(.mdi) > div:first-child > div:first-child:not([id]), .gd-q-txt small, .gc-kicker, .sp-dest-label'],
  ['secondary button', '.gc-btn, .onb-secondary, .r366-gig-action-btn, .sd-practice, .sd-lyrics, .sd-add-setlist, .sd-add-reh, .sd-findmissing, .gd-q, #si-yt-btn, #evm .etb'],
  ['list choice', '.songs-sheet-btn-label, .evt-pick-l, .sp-row b'],
  ['status', '#oot-show .sv-on, .oot-cal-ok, .gc-acked, #oot-show .sv-sync, .oot-cal-warn, .gc-canceled'],
  ['muted', '.onb-muted, .oot-cal-sub, #si-notes-hint, .sv-rev, .r366-gig-sub, #oot-show .sv-date, #oot-show .sv-count, .songs-sheet-btn-sub, .songs-sheet-sub, #si-artist-display, #eex > button > div > div, .sp-note, .sp-row span'],
  ['value', '.r366-gig-value, .r366-gig-notes, #oot-show .sv-grid b, #oot-show .sv-sec, .sv-note, .sd-fact > b, #si-keys-lbl'],
];

export async function sheetContrast(page, rootSel, dpr = 2) {
  const items = await page.evaluate(({ rootSel, ROLES }) => {
    const root = document.querySelector(rootSel);
    const parse = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
    const stops = (bg) => (bg.match(/rgba?\([^)]+\)/g) || []).map(parse).filter((c) => c && c[3] > 0.5);
    const out = [], labelColors = {};
    if (!root) return { out, labelColors };
    const vis = (el) => { const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.2; };
    const els = [root, ...root.querySelectorAll('*')].filter((el) => {
      if (/^(SCRIPT|STYLE|SVG|PATH|OPTION)$/i.test(el.tagName)) return false;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return el.type !== 'hidden' && el.type !== 'checkbox' && el.type !== 'radio' && el.type !== 'file' && (el.value || el.placeholder || el.tagName === 'SELECT');
      return Array.from(el.childNodes).some((n) => n.nodeType === 3 && /[A-Za-z0-9]/.test(n.textContent));
    });
    for (const el of els) {
      if (!vis(el)) continue;
      let r;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) { const b = el.getBoundingClientRect(); r = { left: b.left + 8, top: b.top + b.height * 0.25, width: Math.max(4, Math.min(b.width - 16, 120)), height: b.height * 0.5 }; }
      else { const rg = document.createRange(); rg.selectNodeContents(el); r = rg.getBoundingClientRect(); }
      if (r.width < 2 || r.height < 2 || r.top > innerHeight || r.top + r.height < 0 || r.left > innerWidth) continue;
      // Text scrolled under a sticky header (or covered by another layer) isn't what anyone reads: skip it.
      const hit = document.elementFromPoint(Math.min(innerWidth - 1, r.left + Math.min(r.width, 40) / 2), r.top + r.height / 2);
      if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) continue;
      // …and text cut off at the bottom edge of a scrolling sheet: only text wholly inside every clipping box counts.
      let clipped = false;
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const ac = getComputedStyle(a);
        if (ac.overflowY === 'visible' && ac.overflowX === 'visible') continue;
        const b = a.getBoundingClientRect();
        if (r.top < b.top - 1 || r.top + r.height > b.bottom + 1) { clipped = true; break; }
      }
      if (clipped) continue;
      const cs = getComputedStyle(el);
      let role = 'other text';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) role = (el.value || el.tagName === 'SELECT') ? 'input value' : 'input placeholder';
      else for (const [k, sel] of ROLES) { try { if (el.closest(sel) && root.contains(el.closest(sel))) { role = k; break; } } catch (e) {} }
      if (role === 'value' && /^(—|–|-|Not set)$/.test((el.textContent || el.value || '').trim())) role = 'empty value';
      const clip = /text/.test(cs.webkitBackgroundClip || cs.backgroundClip || '');
      let fill = cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color;
      if (role === 'input placeholder') { const ps = getComputedStyle(el, '::placeholder'); fill = ps.webkitTextFillColor && ps.webkitTextFillColor !== ps.color ? ps.webkitTextFillColor : ps.color; }
      const colors = clip ? stops(cs.backgroundImage) : [parse(fill)];
      const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
      const need = size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5;
      if (role === 'field label') labelColors[fill] = (labelColors[fill] || 0) + 1;
      el.setAttribute('data-cc', String(out.length));
      out.push({ group: role, text: (el.textContent || el.value || el.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 28), clip, colors, need, size, weight, color: fill, box: { x: r.left, y: r.top, w: r.width, h: r.height } });
    }
    return { out, labelColors };
  }, { rootSel, ROLES });
  const list = items.out;
  await page.evaluate(() => {
    document.querySelectorAll('[data-cc]').forEach((el) => {
      const s = el.style, cs = getComputedStyle(el);
      el.__cc = s.cssText;
      for (const [k, v] of [['color', 'transparent'], ['-webkit-text-fill-color', 'transparent'], ['text-shadow', 'none'], ['-webkit-text-stroke-color', 'transparent'], ['caret-color', 'transparent']]) s.setProperty(k, v, 'important');
      if (/text/.test(cs.webkitBackgroundClip || cs.backgroundClip || '')) s.setProperty('background-image', 'none', 'important');
      // A <select>'s text ignores color:transparent: push the text of form fields out of their box instead.
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) s.setProperty('text-indent', '2000px', 'important');
    });
    // Placeholders and emoji/SVG icons inside text would otherwise stay on the background picture.
    const st = document.createElement('style'); st.id = 'cc-hide'; st.textContent = ':root:not(#c1):not(#c2):not(#c3):not(#c4):not(#c5):not(#c6):not(#c7):not(#c8) [data-cc]::placeholder{color:transparent!important;-webkit-text-fill-color:transparent!important}[data-cc] svg,[data-cc] img{visibility:hidden!important}'; document.head.appendChild(st);
  });
  await page.waitForTimeout(150);
  const shotB = await page.screenshot();
  await page.evaluate(() => { document.querySelectorAll('[data-cc]').forEach((el) => { el.style.cssText = el.__cc || ''; el.removeAttribute('data-cc'); }); const st = document.getElementById('cc-hide'); if (st) st.remove(); });
  const px = await page.evaluate(async ({ b64, boxes, dpr }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return boxes.map((b) => {
      const x = Math.max(0, Math.round(b.x * dpr)), y = Math.max(0, Math.round(b.y * dpr)), w = Math.max(1, Math.round(b.w * dpr)), h = Math.max(1, Math.round(b.h * dpr));
      const d = g.getImageData(x, y, Math.max(1, Math.min(w, c.width - x)), Math.max(1, Math.min(h, c.height - y))).data; const out = [];
      for (let i = 0; i < d.length; i += 4 * 3) out.push([d[i], d[i + 1], d[i + 2]]);
      return out;
    });
  }, { b64: shotB.toString('base64'), boxes: list.map((i) => i.box), dpr });
  const rows = list.map((it, i) => {
    const bg = px[i].sort((a, b) => L(...a) - L(...b));
    const q = (f) => bg[Math.min(bg.length - 1, Math.floor(bg.length * f))];
    let typical = Infinity;
    for (const c of it.colors) {
      if (!c) continue;
      const a = c[3]; const over = (b) => [c[0] * a + b[0] * (1 - a), c[1] * a + b[1] * (1 - a), c[2] * a + b[2] * (1 - a)];
      // The median background pixel, and the 90th percentile (a lighter patch of a gradient or glow behind the text).
      typical = Math.min(typical, cr(over(q(0.5)), q(0.5)), cr(over(q(0.9)), q(0.9)), cr(over(q(0.1)), q(0.1)));
    }
    return { group: it.group, text: it.text, color: it.color, size: it.size, weight: it.weight, gradient: it.clip, ratio: Math.round(typical * 100) / 100, need: it.need, pass: typical >= it.need };
  });
  const groups = {};
  for (const r of rows) {
    const g = groups[r.group] || (groups[r.group] = { n: 0, min: Infinity, need: r.need, fails: [] , colors: {} });
    g.n++; g.min = Math.min(g.min, r.ratio); g.need = Math.min(g.need, r.need); g.colors[r.color] = 1;
    if (!r.pass) g.fails.push(r.text + ' ' + r.ratio + '/' + r.need);
  }
  for (const g of Object.values(groups)) { g.min = Math.round(g.min * 100) / 100; g.colors = Object.keys(g.colors); }
  return { groups, labelColors: Object.keys(items.labelColors), rows };
}
