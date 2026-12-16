// Contrast in the Calendar's Month panel (CGL1; from docs/audit/2026-11-29-app-audit/calendar-looks-2/contrast-cal.mjs).
// The shared DA1/PA1 helper (contrast.mjs) skips gradient (background-clip:text) lettering, and the month name is
// gold gradient lettering: here each label is hidden with an inline `!important` style for the background picture,
// and gradient lettering is judged stop by stop (every gradient colour against the pixels behind it).
// Groups: month name, weekday labels, day numbers, gig-day / today / unavailable-day numbers, and the event marks
// (non-text: WCAG 1.4.11 needs 3:1). Text needs 4.5:1, or 3:1 when large (24 px, or 18.66 px bold).
// Shortcut a customer can't take: it reads styles and hides labels through page.evaluate.

const L = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const cr = (a, b) => { const x = L(...a), y = L(...b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** { groups: { name: { n, min, minWorst, need } }, rows } for the Month panel on screen. */
export async function calContrast(page, dpr = 2) {
  // The opening screen (request 279) covers the app for its first 1.8 s; measure the calendar a person reads after it.
  await page.waitForSelector('#oot-splash', { state: 'detached', timeout: 8000 }).catch(() => {});
  const items = await page.evaluate(() => {
    const parse = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
    const stops = (bg) => (bg.match(/rgba?\([^)]+\)/g) || []).map(parse).filter((c) => c && c[3] > 0.5);
    const out = [];
    const add = (group, el, kind) => {
      if (!el) return;
      const cs = getComputedStyle(el);
      let r;
      if (kind === 'icon') r = el.getBoundingClientRect();
      else { const rg = document.createRange(); rg.selectNodeContents(el); r = rg.getBoundingClientRect(); }
      if (r.width < 2 || r.height < 2) return;
      const clip = /text/.test(cs.webkitBackgroundClip || cs.backgroundClip || '');
      const fill = cs.webkitTextFillColor && cs.webkitTextFillColor !== cs.color ? cs.webkitTextFillColor : cs.color;
      const colors = (clip ? stops(cs.backgroundImage) : [parse(kind === 'icon' ? cs.color : fill)]).filter((c) => c && c[3] > 0.5);
      if (!colors.length) return;
      const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
      const need = kind === 'icon' ? 3 : (size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5);
      el.setAttribute('data-cc', String(out.length));
      out.push({ group, text: (el.textContent || '').trim().slice(0, 20), clip, colors, need, box: { x: r.left, y: r.top, w: r.width, h: r.height } });
    };
    const g = document.getElementById('cgrid');
    add('month name', document.getElementById('mlbl'));
    g.querySelectorAll('.dhdr').forEach((e) => add('weekday labels', e));
    g.querySelectorAll('.dc').forEach((dc) => {
      const dn = dc.querySelector('.dn');
      const gig = !!dc.querySelector('.oot-evt-gig');
      add(dc.classList.contains('td') ? 'today number' : dc.classList.contains('has-blackout') ? 'unavailable-day number' : gig ? 'gig-day number' : 'day numbers', dn);
      dc.querySelectorAll('.cal-marker svg, .cal-pip-personal svg').forEach((s) => add('icon: ' + ((s.getAttribute('class') || '').match(/oot-evt-(gig|rehearsal|blackout|personal)/) || [, 'personal'])[1], s, 'icon'));
    });
    return out;
  });
  await page.evaluate(() => {
    document.querySelectorAll('[data-cc]').forEach((el) => {
      const s = el.style, cs = getComputedStyle(el);
      el.__cc = s.cssText;
      if (el.tagName.toLowerCase() === 'svg') { s.setProperty('visibility', 'hidden', 'important'); return; }
      for (const [k, v] of [['color', 'transparent'], ['-webkit-text-fill-color', 'transparent'], ['text-shadow', 'none'], ['-webkit-text-stroke-color', 'transparent'], ['filter', 'none']]) s.setProperty(k, v, 'important');
      if (/text/.test(cs.webkitBackgroundClip || cs.backgroundClip || '')) s.setProperty('background-image', 'none', 'important');
    });
  });
  await page.waitForTimeout(150);
  const shot = await page.screenshot();
  await page.evaluate(() => { document.querySelectorAll('[data-cc]').forEach((el) => { el.style.cssText = el.__cc || ''; el.removeAttribute('data-cc'); }); });
  // Decode the background picture in the page itself (a canvas), so no image library is needed.
  const px = await page.evaluate(async ({ b64, boxes, dpr }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    return boxes.map((b) => {
      const x = Math.max(0, Math.round(b.x * dpr)), y = Math.max(0, Math.round(b.y * dpr)), w = Math.max(1, Math.round(b.w * dpr)), h = Math.max(1, Math.round(b.h * dpr));
      const d = g.getImageData(x, y, Math.min(w, c.width - x), Math.min(h, c.height - y)).data; const out = [];
      for (let i = 0; i < d.length; i += 4 * 2) out.push([d[i], d[i + 1], d[i + 2]]);
      return out;
    });
  }, { b64: shot.toString('base64'), boxes: items.map((i) => i.box), dpr });
  const rows = items.map((it, i) => {
    const bg = px[i].sort((a, b) => L(...a) - L(...b));
    const q = (f) => bg[Math.min(bg.length - 1, Math.floor(bg.length * f))];
    let worst = Infinity, typical = Infinity;
    for (const c of it.colors) {
      const a = c[3]; const over = (b) => [c[0] * a + b[0] * (1 - a), c[1] * a + b[1] * (1 - a), c[2] * a + b[2] * (1 - a)];
      typical = Math.min(typical, cr(over(q(0.5)), q(0.5)));
      worst = Math.min(worst, cr(over(q(0.1)), q(0.1)), cr(over(q(0.9)), q(0.9)), cr(over(q(0.5)), q(0.5)));
    }
    return { group: it.group, text: it.text, gradient: it.clip, ratio: Math.round(typical * 100) / 100, worst: Math.round(worst * 100) / 100, need: it.need };
  });
  const groups = {};
  for (const r of rows) {
    const g = groups[r.group] || (groups[r.group] = { n: 0, min: Infinity, minWorst: Infinity, need: r.need });
    g.n++; g.min = Math.min(g.min, r.ratio); g.minWorst = Math.min(g.minWorst, r.worst); g.need = Math.max(g.need, r.need);
  }
  return { groups, rows };
}
