// Visual inventory of the shared controls, at Galaxy width (412×770), as a leader and as a musician.
// Captures the same screens before and after the consistency work, so they can be put side by side:
// each editor's primary button (label, size, shape, type, colour, where it sits), each ⋮ menu, the
// Close/Back controls, both themes and larger text (Chrome 130 % zoom, emulated as a 317×592 viewport).
//
// Shortcuts (named, per CLAUDE.md): `?accounts=1`, the emulator test build and `samples=1` (stands for the staging
// build's flag that offers Fill practice band); phones emulated with Playwright; computed styles are read with
// page.evaluate to measure what is drawn. Every record is made through the app's own screens.
import fs from 'node:fs';
import path from 'node:path';

export const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
export const BIG = { width: 317, height: 592 };
export const BAND = 'Fictional Fridays Practice';

/** What the primary control (and the close / ⋮ around it) looks like. */
export const measure = (page, sel) => page.evaluate((s) => {
  const el = Array.from(document.querySelectorAll(s)).find((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed');
  if (!el) return null;
  const cs = getComputedStyle(el), b = el.getBoundingClientRect();
  return { text: el.innerText.replace(/\s+/g, ' ').trim(), w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top), left: Math.round(b.left),
    bg: cs.backgroundColor, bgImage: cs.backgroundImage === 'none' ? '' : cs.backgroundImage.slice(0, 60), color: cs.color, radius: cs.borderRadius, font: cs.fontFamily.split(',')[0].replace(/"/g, ''),
    size: cs.fontSize, weight: cs.fontWeight, transform: cs.textTransform, letter: cs.letterSpacing, border: cs.borderTopWidth + ' ' + cs.borderTopColor, cls: el.className };
}, sel);

export function capture(OUT, tag) {
  fs.mkdirSync(OUT, { recursive: true });
  const rec = {};
  const hide = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  /** A full-screen shot, and a crop around the primary button (for the side-by-side sheet). */
  async function shot(page, name, primarySel, extra) {
    await hide(page); await page.waitForTimeout(400);
    const m = primarySel ? await measure(page, primarySel) : null;
    if (primarySel && m) {
      await page.evaluate((s) => { const el = Array.from(document.querySelectorAll(s)).find((e) => e.offsetParent !== null); if (el) el.scrollIntoView({ block: 'center' }); }, primarySel);
      await page.waitForTimeout(350);
    }
    const m2 = primarySel ? await measure(page, primarySel) : null;
    await page.screenshot({ path: path.join(OUT, tag + '-' + name + '.png') });
    if (m2) {
      const vp = page.viewportSize();
      const y = Math.max(0, Math.min(vp.height - 260, m2.top + m2.h / 2 - 150));
      await page.screenshot({ path: path.join(OUT, tag + '-' + name + '-crop.png'), clip: { x: 0, y, width: vp.width, height: 260 } });
    }
    rec[name] = Object.assign({ primary: m2 }, extra || {});
  }
  function save() { fs.writeFileSync(path.join(OUT, tag + '-controls.json'), JSON.stringify(rec, null, 2)); }
  return { shot, rec, save };
}

/** Every ⋮ on screen: glyph, size, shape, colours (comparable cards and headers should match). */
export const kebabs = (page) => page.evaluate(() => {
  const sel = '#home-menu-btn, #songs-menu-btn, #setlists-menu-btn, #band-roster-menu-btn, #pay-menu-btn, #cal-viewbar .cal-more, .cal-ev-kebab, .oot-pop-kebab, .setlist-expanded-kebab, .oot-detail-kebab, #si-more';
  return Array.from(document.querySelectorAll(sel)).filter((e) => e.getClientRects().length && e.offsetParent !== null).map((e) => {
    const cs = getComputedStyle(e), b = e.getBoundingClientRect();
    return { id: e.id || e.className.split(' ')[0], glyph: e.textContent.trim(), w: Math.round(b.width), h: Math.round(b.height), radius: cs.borderRadius, color: cs.color, bg: cs.backgroundColor, border: cs.borderTopWidth + ' ' + cs.borderTopColor, size: cs.fontSize };
  });
});
/** Phone Back. */
export const phoneBack = async (page) => { await page.goBack({ waitUntil: 'commit' }).catch(() => {}); await page.waitForTimeout(700); };

/** Items in the open ⋮ / action sheet, in order. */
export const menuItems = (page) => page.evaluate(() => {
  const pop = document.querySelector('.cal-ev-menu:not(.oot-action-sheet)');   // the event ⋮ is a sheet (read below)
  if (pop) return Array.from(pop.querySelectorAll('.cal-ev-item, button')).map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const sheet = Array.from(document.querySelectorAll('.songs-sheet-btn')).filter((b) => b.offsetParent !== null);
  return sheet.map((e) => e.innerText.replace(/\s+/g, ' ').trim());
});
