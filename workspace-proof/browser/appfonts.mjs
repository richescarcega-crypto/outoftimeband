// REAL-FONTS (the bandleader's app in its own lettering, Dec 30: every lesson film showed a plain fallback font, because
// the film's browser is kept off the internet and index.html's Google fonts never loaded; no check noticed).
// appfonts/ holds the stylesheet and font files Google serves for index.html's own link (SIL Open Font License); phones
// opened with `appFonts: true` (the kit's CTX and CTX2) get them from there, so nothing is fetched while filming.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'appfonts');
export const FONT_CSS = fs.readFileSync(path.join(DIR, 'google.css'), 'utf8');
/** The faces the stylesheet declares, as CSS font shorthands: "600 16px 'Cinzel'". */
export const FACES = [...new Set([...FONT_CSS.matchAll(/font-family: '([^']+)';[\s\S]*?font-weight: (\d+);/g)].map((m) => `${m[2]} 16px '${m[1]}'`))];
const fileOf = (url) => path.join(DIR, new URL(url).pathname.slice(1).replace(/\//g, '_'));
/** The saved answer to a request for the app's fonts, or null when it isn't one (or isn't saved: it is then blocked, and the check fails). */
export function fontAnswer(url) {
  const u = new URL(url), headers = { 'access-control-allow-origin': '*' };
  if (u.hostname === 'fonts.googleapis.com' && u.pathname === '/css2') return { status: 200, headers, contentType: 'text/css; charset=utf-8', body: FONT_CSS };
  if (u.hostname === 'fonts.gstatic.com' && fs.existsSync(fileOf(url))) return { status: 200, headers, contentType: 'font/woff2', body: fs.readFileSync(fileOf(url)) };
  return null;
}
/** Page function: loads every face the app uses, waits for the page to settle in them, → the faces still missing. */
export const loadFaces = async (faces) => {
  if (!document.getElementById('sc-home')) return [];   // not the app's page
  const css = document.querySelector('link[href*="fonts.googleapis.com"]');
  if (css && !css.sheet) await new Promise((r) => { css.addEventListener('load', r); css.addEventListener('error', r); setTimeout(r, 5000); });
  const got = await Promise.all(faces.map((f) => Promise.race([document.fonts.load(f, 'Aa1'), new Promise((r) => setTimeout(() => r([]), 8000))]).catch(() => [])));
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 8000))]);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));   // laid out in them before anything is measured
  return faces.filter((f, i) => !got[i].length || got[i].some((x) => x.status !== 'loaded'));
};
/** Page function, loads nothing: the faces this page can't draw right now. A face the browser knows but never fetched is one no
 *  text here uses (a page the app opened itself, by a link, fetches only what it draws), so it isn't missing. */
export const missingFaces = (faces) => faces.filter((f) => {
  const [, w, n] = /^(\d+) \S+ '(.+)'$/.exec(f), known = [...document.fonts].filter((x) => x.family.replace(/["']/g, '') === n && x.weight === w);
  return !known.length || known.some((x) => x.status === 'loading' || x.status === 'error');
});
/** The check's words, one for each phone's scene that lacks a face. */
export const fontProblems = (seen) => seen.filter((x) => !x.missing || x.missing.length).map((x) => `REAL-FONTS ${x.who} scene ${x.n}: ` + (x.missing ? `not in the app's own lettering (${x.missing.join(', ')})` : "the page's fonts couldn't be read"));
/** One scene's reading. A page that is just reloading or moving on can't be read: it is read again once it has loaded. → the
 *  missing faces, or null when it never could be (a fault: see fontProblems). */
export async function readScene(page, tries = 5) {
  for (let i = 0; i < tries; i++) {
    try { return i ? await page.evaluate(loadFaces, FACES) : await page.evaluate(missingFaces, FACES); } catch (e) { if (page.isClosed()) return null; await new Promise((r) => setTimeout(r, 400)); }
  }
  return null;
}
export async function realFonts(page, where = '') {
  const missing = await page.evaluate(loadFaces, FACES);
  if (missing.length) throw new Error(`REAL-FONTS ${where}: the app's own lettering didn't load (${missing.join(', ')}); a lesson never shows a fallback font`);
}
/** FONT-FIT (a report, plain runs with OOT_TAPS_AUDIT): page function. Lays the screen out in its own lettering and in the plain
 *  one, → the labels on screen that are cut off or run past the screen's edge only in its own, and the buttons, tabs and
 *  headings it breaks onto more lines: { n: labels looked at, out: [{ kind, text }] }. */
export const fitChanges = () => {
  const look = () => {
    const out = new Map(), walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) {
      const text = n.data.replace(/\s+/g, ' ').trim(), el = n.parentElement; if (!text || !el || /^(SCRIPT|STYLE|OPTION)$/.test(el.tagName)) continue;
      const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); if (!b.width || b.bottom < 0 || b.top > innerHeight || b.right < 0 || b.left > innerWidth) continue;
      if (!el.checkVisibility || !el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const lines = new Set([...r.getClientRects()].map((x) => Math.round(x.top / 6))).size;
      let cut = b.right > innerWidth + 1;
      for (let e = el, i = 0; e && e !== document.body && i < 4; e = e.parentElement, i++) { const c = getComputedStyle(e), q = e.getBoundingClientRect(); if (/hidden|clip/.test(c.overflowX) && (b.right > q.right + 1 || b.left < q.left - 1)) cut = true; if (/hidden|clip/.test(c.overflowY) && b.bottom > q.bottom + 3) cut = true; if (/auto|scroll/.test(c.overflowX)) break; }
      out.set(n, { text, lines, cut, label: !!el.closest('button,[role=button],[role=tab],a,h1,h2,h3,h4,.nav-item') });
    }
    return out;
  };
  const real = look(), st = document.createElement('style');
  st.textContent = ':is(#a#b#c#d#e,*){font-family:sans-serif!important}'; document.head.appendChild(st);
  const plain = look(); st.remove(); void document.body.offsetHeight;
  const out = [];
  for (const [n, x] of real) { const p = plain.get(n); if (x.cut && !(p && p.cut)) out.push({ kind: 'cut off', text: x.text.slice(0, 60) }); else if (p && x.label && x.lines > p.lines) out.push({ kind: `${x.lines} lines, was ${p.lines}`, text: x.text.slice(0, 60) }); }
  return { n: real.size, out };
};
