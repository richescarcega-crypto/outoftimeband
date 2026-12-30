// Is anything lying over anything else, past an edge, or squeezed? (TABLET-APP: a section photographed closed proves nothing.)
// Read-only, run in the page: looks at the screen that is in front (a window over the tabs, else the app) as it is now.
//   over    two controls, or two pieces of text, in the same place
//   edge    a control or text that runs past the side of its card, or of the window
//   thin    words squeezed into a narrow strip
//   grab    a tap here is taken by a button that isn't here: its unseen tap area is spread too wide
// A box to type in counts as the space its words can take, so a button drawn in its margin is fine and one over the words isn't.
// Not faults: words only a screen reader gets, a heading or a button that stays put while the page scrolls under it, a count on an icon, a name that ends in "…".
export const lies = (only) => {
  const FRONT = '.ov.on:not(.oot-docked), .oot-sheet-ov, .oot-action-backdrop, #reh-sheet, #app-confirm, #oot-find, #oot-onboard, .oot-pop';
  const hit = document.elementFromPoint(innerWidth / 2, innerHeight / 2), cover = (e) => { for (; e && e !== document.body; e = e.parentElement) { const r = e.getBoundingClientRect(); if (getComputedStyle(e).position === 'fixed' && r.width > innerWidth * 0.9 && r.height > innerHeight * 0.9 && !e.querySelector('#tb-cal')) return e; } return null; },
    front = hit && (hit.closest(FRONT) || cover(hit)), root = only ? document.querySelector(only) : front || document.getElementById('app') || document.body;
  if (!root) return [];
  const shown = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }), px = (n) => Math.round(n), CTL = 'button, input:not([type="hidden"]), select, textarea, [role="button"], [role="switch"]';
  const layer = (e) => { for (let p = e; p && p !== root.parentElement; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return p; return root; };
  // What of it can be seen: cut by every box above it that hides what runs over. past: it runs over the side of one that doesn't scroll sideways.
  const cut = (e, r, own) => {
    let l = r.left, t = r.top, R = r.right, b = r.bottom, past = R > innerWidth + 1 || l < -1 ? 'the window' : '';
    for (let p = own ? e : e.parentElement; p && p !== document.documentElement; p = p.parentElement) {
      const c = getComputedStyle(p); if (c.overflowX === 'visible' && c.overflowY === 'visible') continue;
      const q = p.getBoundingClientRect(); if (!past && c.overflowX !== 'auto' && c.overflowX !== 'scroll' && (R > q.right + 1.5 || l < q.left - 1.5) && b > q.top && t < q.bottom) past = p.id || String(p.className).split(' ')[0];
      l = Math.max(l, q.left); t = Math.max(t, q.top); R = Math.min(R, q.right); b = Math.min(b, q.bottom);
    }
    return { l, t, r: R, b, past };
  };
  const items = [], out = new Set();
  for (const e of root.querySelectorAll('*')) {
    if (e.closest('svg, canvas, video, option, .sr-only') || !e.getClientRects().length || !shown(e)) continue;
    const name = (e.getAttribute('aria-label') || e.textContent || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 34), who = (e.id || String(e.className).split(' ').slice(0, 2).join('.') || e.tagName.toLowerCase()) + ' "' + name + '"';
    if (e.matches(CTL)) { const r = cut(e, e.getBoundingClientRect()); if (r.r - r.l > 3 && r.b - r.t > 3) { const c = getComputedStyle(e), box = e.matches('input, textarea') ? { l: r.l + parseFloat(c.paddingLeft), t: r.t, r: r.r - parseFloat(c.paddingRight), b: r.b } : r; const bare = e.type === 'range' || !e.matches('input, textarea, select') && /^rgba\(.*, 0\)$/.test(c.backgroundColor) && c.backgroundImage === 'none' && parseFloat(c.borderTopWidth) === 0;
      items.push({ e, who, ctl: true, bare, r: box, on: layer(e) }); if (r.past) out.add('edge: ' + who + ' runs past ' + r.past); } }
    const words = Array.from(e.childNodes).filter((n) => n.nodeType === 3 && n.textContent.trim());
    if (!words.length) continue;
    const c = getComputedStyle(e), lines = [];
    for (const n of words) { const g = document.createRange(); g.selectNodeContents(n); for (const r of g.getClientRects()) if (r.width > 1 && r.height > 1) lines.push(r); }
    const dots = [e, e.parentElement].some((x) => getComputedStyle(x).textOverflow === 'ellipsis' || getComputedStyle(x).webkitLineClamp !== 'none');
    for (const r0 of lines) { const r = cut(e, r0, c.display !== 'inline'); if (r.r - r.l < 3 || r.b - r.t < 3) continue; items.push({ e, who, r: { l: r.l + 1, t: r.t + (r.b - r.t) * 0.18, r: r.r - 1, b: r.b - (r.b - r.t) * 0.18 }, on: layer(e) }); if (r.past && !dots) out.add('edge: ' + who + ' runs past ' + r.past); }
    const w = e.getBoundingClientRect().width; if (lines.length > 4 && w < 90 && c.display !== 'inline' && !dots) out.add('thin: ' + who + ' has ' + px(w) + ' px for ' + lines.length + ' lines');
  }
  for (const it of items) {
    const x = (it.r.l + it.r.r) / 2, y = (it.r.t + it.r.b) / 2, top = document.elementFromPoint(x, y), c = top && top.closest('button, a[href], [role="button"], [role="switch"]'); if (!c || c.contains(it.e) || it.e.contains(c)) continue;
    const r = c.getBoundingClientRect(); if (x < r.left - 12 || x > r.right + 12 || y < r.top - 12 || y > r.bottom + 12) out.add('grab: a tap on ' + it.who + ' goes to ' + (c.id || String(c.className).split(' ').slice(0, 2).join('.')) + ' "' + (c.getAttribute('aria-label') || c.textContent || '').trim().slice(0, 24) + '"');
  }
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j]; if (a.on !== b.on || a.e === b.e || a.e.contains(b.e) || b.e.contains(a.e)) continue;
    const w = Math.min(a.r.r, b.r.r) - Math.max(a.r.l, b.r.l), h = Math.min(a.r.b, b.r.b) - Math.max(a.r.t, b.r.t); if (w <= 2 || h <= 2) continue;
    if ((a.bare && !b.ctl) || (b.bare && !a.ctl)) continue;   // the unseen room to tap round a bare icon; two such rooms over each other still count
    const small = [a, b].some((x) => x.r.r - x.r.l < 26 && x.r.b - x.r.t < 26 && getComputedStyle(x.e).position === 'absolute' && /^\d*\+?$/.test(x.e.textContent.trim())); if (small) continue;   // a count on an icon
    out.add('over: ' + a.who + ' and ' + b.who + ' by ' + px(w) + ' x ' + px(h));
  }
  return Array.from(out);
};
