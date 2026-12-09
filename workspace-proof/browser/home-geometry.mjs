// Home's stack as drawn (HOME-GAPS): logo panel → event row (twin pills, or r968's gig / no-gig card) → photo panel.
// Read in the page with page.evaluate (a named shortcut: a customer only sees the screen).
//   margin      the panels' side margin (screen edge to panel), the thin strip Rich compares the gaps with
//   gapAbove    logo panel's bottom → the event row's top;  gapBelow  the event row's bottom → the next panel's top
//   logo        the logo image: its box, natural size, ratio as drawn vs its own, width share of the panel,
//               centre offset from the panel's centre (x), and the room above and below it inside the panel
//   ann         the announcement card on Home (private bands), if one shows
//   pillText    each twin pill's lines: font size, height, overflow, ellipsis, inside the pill
//   photo       the band photo: its box, natural size, object-fit, the picture as drawn (contain or cover maths) and
//               how much of it is cut off left/right and top/bottom by its box
export async function homeGeometry(page) {
  return page.evaluate(() => {
    const rect = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return b.height > 0 && b.width > 0 ? { left: b.left, top: b.top, right: b.right, bottom: b.bottom, w: b.width, h: b.height } : null; };
    const shown = (e) => e && getComputedStyle(e).display !== 'none' && getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().height > 0;
    const sc = document.getElementById('sc-home');
    const hero = sc.querySelector('.hero');
    const mid = ['oot-twin', 'next-gig-countdown', 'no-gigs-card'].map((id) => document.getElementById(id)).find(shown) || null;
    let next = mid && mid.nextElementSibling; while (next && !shown(next)) next = next.nextElementSibling;
    const H = rect(hero), M = rect(mid), N = rect(next), row = rect(document.getElementById('home-social-row'));
    const r1 = (x) => Math.round(x * 10) / 10;
    const drawn = (img) => {
      const b = rect(img); if (!b || !img.naturalWidth) return null;
      const fit = getComputedStyle(img).objectFit, nr = img.naturalWidth / img.naturalHeight;
      const s = fit === 'cover' ? Math.max(b.w / img.naturalWidth, b.h / img.naturalHeight) : fit === 'contain' ? Math.min(b.w / img.naturalWidth, b.h / img.naturalHeight) : null;
      const dw = s ? img.naturalWidth * s : b.w, dh = s ? img.naturalHeight * s : b.h;
      return { box: [r1(b.left), r1(b.top), r1(b.w), r1(b.h)], natural: [img.naturalWidth, img.naturalHeight], fit,
        boxRatio: b.w / b.h, naturalRatio: nr, drawnRatio: dw / dh, drawn: [r1(dw), r1(dh)],
        cutX: r1(Math.max(0, dw - b.w)), cutY: r1(Math.max(0, dh - b.h)), clip: img.style.clipPath || '' };
    };
    const logoImg = document.getElementById('oot-band-logo') || (shown(sc.querySelector('.hero-l img')) ? sc.querySelector('.hero-l img') : null);
    const L = logoImg && rect(logoImg);
    const logo = L && H ? Object.assign(drawn(logoImg), { widthShare: L.w / H.w, centreX: r1((L.left + L.right) / 2 - (H.left + H.right) / 2), centreY: r1((L.top + L.bottom) / 2 - (H.top + H.bottom) / 2), roomAbove: r1(L.top - H.top), roomBelow: r1(H.bottom - L.bottom) }) : null;
    const photoImg = Array.from(document.querySelectorAll('#oot-home-photo img.oot-home-photo-img, #home-social-row .home-band-backdrop')).find(shown) || null;
    const vw = document.documentElement.clientWidth;
    return {
      vw, mode: document.body.classList.contains('oot-band-mode') ? 'band' : 'r968', theme: document.body.classList.contains('light') ? 'light' : 'dark',
      margin: H ? r1(Math.min(H.left, vw - H.right)) : null,
      gapAbove: H && M ? r1(M.top - H.bottom) : null, gapBelow: M && N ? r1(N.top - M.bottom) : null,
      mid: mid ? mid.id : null, next: next ? (next.id || next.className) : null,
      hero: H && [r1(H.left), r1(H.top), r1(H.w), r1(H.h)], event: M && [r1(M.left), r1(M.top), r1(M.w), r1(M.h)], photoPanel: row && [r1(row.left), r1(row.top), r1(row.w), r1(row.h)],
      pills: Array.from(document.querySelectorAll('#oot-twin .oot-pill')).map((p) => { const b = p.getBoundingClientRect(); return [r1(b.left), r1(b.top), r1(b.width), r1(b.height)]; }),
      logo, photo: photoImg ? Object.assign(drawn(photoImg), { state: (document.getElementById('oot-home-photo') || {}).getAttribute?.('data-fit') || 'r968' }) : null,
      ann: rect(Array.from(document.querySelectorAll('#announce-card .ann-b-card')).find(shown) || null),
      pillText: Array.from(document.querySelectorAll('#oot-twin .oot-pill')).map((p) => Array.from(p.querySelectorAll('span')).map((s) => { const cs = getComputedStyle(s), b = s.getBoundingClientRect(), pb = p.getBoundingClientRect();
        return { cls: s.className, font: parseFloat(cs.fontSize), h: r1(b.height), overY: s.scrollHeight > s.clientHeight + 1, overX: s.scrollWidth > s.clientWidth + 1, ellipsis: cs.textOverflow === 'ellipsis' && cs.whiteSpace === 'nowrap', inside: b.top >= pb.top - 0.5 && b.bottom <= pb.bottom + 0.5 }; })),
      // HOME-PHOTO-BOTTOM: the photo panel's bottom → the tab bar's top (the same thin gap as the others).
      gapTabs: (() => { const t = rect(document.getElementById('tabs')); return row && t ? r1(t.top - row.bottom) : null; })(),
      photoBackdrop: !!document.querySelector('#oot-home-photo .oot-home-photo-backdrop'),
      photoState: (document.getElementById('oot-home-photo') || { getAttribute: () => null }).getAttribute('data-state')
    };
  });
}
