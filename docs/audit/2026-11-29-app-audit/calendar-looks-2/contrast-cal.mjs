// Contrast for the Calendar month panel, built for these mockups (round 1's script, plus the shim's labels). The shared DA1/PA1 helper hides text with a
// low-specificity rule, which the concepts' `!important` rules outrank, and it skips gradient (background-clip:text)
// lettering; here each label is hidden with an inline `!important` style instead, and gradient lettering is judged
// stop by stop (its darkest and lightest gradient colours against the pixels behind it).
// Groups: month name, weekday labels, plain day numbers, gig-day numbers, today's number, unavailable-day number,
// and the event marks (non-text: WCAG 1.4.11 needs 3:1).

const L = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const cr = (a, b) => { const x = L(...a), y = L(...b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

export async function calContrast(page, dpr = 2) {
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
      if (!colors.length) return; // inherits a parent's gradient lettering (judged with the parent)
      const size = parseFloat(cs.fontSize), weight = parseInt(cs.fontWeight, 10) || 400;
      const need = kind === 'icon' ? 3 : (size >= 24 || (size >= 18.66 && weight >= 700) ? 3 : 4.5);
      el.setAttribute('data-cc', String(out.length));
      out.push({ group, text: (el.textContent || '').trim().slice(0, 20), clip, colors, need, box: { x: r.left, y: r.top, w: r.width, h: r.height } });
    };
    const g = document.getElementById('cgrid');
    add('month name', document.getElementById('mlbl'));
    // round 2: the mockup shim's extra labels (only when a concept shows them)
    document.querySelectorAll('#mlbl .mock-yr').forEach((e) => add('month year', e));
    document.querySelectorAll('#calendar-hero-date-nav .mock-sum').forEach((e) => add('month summary', e));
    g.querySelectorAll('.mock-ini').forEach((e) => add('venue initials', e));
    g.querySelectorAll('.mock-wd').forEach((e) => add('weekday in day', e));
    g.querySelectorAll('.dhdr').forEach((e) => add('weekday labels', e));
    g.querySelectorAll('.dc').forEach((dc) => {
      const dn = dc.querySelector('.dn');
      const gig = !!dc.querySelector('.oot-evt-gig');
      add(dc.classList.contains('td') ? 'today number' : dc.classList.contains('has-blackout') ? 'unavailable-day number' : gig ? 'gig-day number' : 'day numbers', dn);
      dc.querySelectorAll('.cal-marker svg, .cal-pip-personal svg').forEach((s) => add('icon: ' + ((s.getAttribute('class') || '').match(/oot-evt-(gig|rehearsal|blackout|personal)/) || [, 'personal'])[1], s, 'icon'));
    });
    return out;
  });
  const shotA = await page.screenshot();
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
  const shotB = await page.screenshot();
  await page.evaluate(() => { document.querySelectorAll('[data-cc]').forEach((el) => { el.style.cssText = el.__cc || ''; el.removeAttribute('data-cc'); }); });
  // Decode the background screenshot in the page itself (a canvas), so no image library is needed.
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
  }, { b64: shotB.toString('base64'), boxes: items.map((i) => i.box), dpr });
  void shotA;
  const rows = items.map((it, i) => {
    const bg = px[i].sort((a, b) => L(...a) - L(...b));
    const q = (f) => bg[Math.min(bg.length - 1, Math.floor(bg.length * f))];
    let worst = Infinity, typical = Infinity;
    for (const c of it.colors) {
      if (!c) continue;
      const a = c[3]; const over = (b) => [c[0] * a + b[0] * (1 - a), c[1] * a + b[1] * (1 - a), c[2] * a + b[2] * (1 - a)];
      typical = Math.min(typical, cr(over(q(0.5)), q(0.5)));
      worst = Math.min(worst, cr(over(q(0.1)), q(0.1)), cr(over(q(0.9)), q(0.9)), cr(over(q(0.5)), q(0.5)));
    }
    return { group: it.group, text: it.text, gradient: it.clip, ratio: Math.round(typical * 100) / 100, worst: Math.round(worst * 100) / 100, need: it.need };
  });
  const groups = {};
  for (const r of rows) {
    const g = groups[r.group] || (groups[r.group] = { n: 0, min: Infinity, minWorst: Infinity, need: r.need, gradient: r.gradient });
    g.n++; g.min = Math.min(g.min, r.ratio); g.minWorst = Math.min(g.minWorst, r.worst); g.need = Math.max(g.need, r.need);
  }
  return { groups, rows };
}
