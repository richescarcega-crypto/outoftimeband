// Lays the screenshots from shots.mjs side by side with a label over each panel, for the owner to compare:
//   1-overview-dark.png   Today's calendar, then concepts 1–5 (dark)
//   2-closeups-dark.png   month heading + first two weeks of each
//   3-overview-light.png  the same in light mode
//   4-september-360.png   the heading at 360 px with "SEPTEMBER 2026"
// Usage (no emulators needed): node compose.mjs <shots-dir> [out-dir]   (OOT_WP as in shots.mjs, for Playwright)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WP = process.env.OOT_WP ? path.resolve(process.env.OOT_WP) : path.resolve(HERE, '../../../../workspace-proof/browser');
const require = createRequire(path.join(WP, 'x.js'));
const { chromium } = require('playwright');
const IN = path.resolve(process.argv[2]);
const OUT = path.resolve(process.argv[3] || IN);
const PANELS = [
  ['before', 'Today', 'the current app'],
  ['1-gold-leaf', '1 · Gold Leaf', 'refined: raised gold month'],
  ['2-midnight-gold', '2 · Midnight & Gold', 'refined: deep blue, satin gold'],
  ['3-gold-nights', '3 · Gold Nights', 'fresh: gig nights are gold tiles'],
  ['4-headline', '4 · Headline', 'fresh: the month as a poster headline'],
  ['5-horizon', '5 · Horizon', 'fresh: this week up close'],
];
const SHEETS = [
  ['1-overview-dark.png', 'dark-', 390, 'Calendar, Month view: dark mode, 390 px'],
  ['2-closeups-dark.png', 'close-', 390, 'Close-up: month heading and first two weeks (dark)'],
  ['3-overview-light.png', 'light-', 390, 'Calendar, Month view: light mode, 390 px'],
  ['4-september-360.png', 'sept360-', 360, 'Longest month name at 360 px ("SEPTEMBER 2026")'],
];
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1300, height: 800 }, deviceScaleFactor: 2 });
  for (const [file, prefix, w, title] of SHEETS) {
    const cells = PANELS.filter(([c]) => fs.existsSync(path.join(IN, prefix + c + '.png'))).map(([c, name, sub]) => {
      const b64 = fs.readFileSync(path.join(IN, prefix + c + '.png')).toString('base64');
      return `<figure><figcaption><b>${name}</b><span>${sub}</span></figcaption><img src="data:image/png;base64,${b64}" style="width:${w}px"></figure>`;
    }).join('');
    const html = `<!doctype html><meta charset="utf-8"><style>
      body{margin:0;background:#1b1f2a;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#fff;padding:24px;width:max-content}
      h1{font-size:22px;margin:0 0 4px} p{margin:0 0 18px;color:#c9d2e3;font-size:14px}
      .g{display:grid;grid-template-columns:repeat(3,${w}px);gap:28px 24px}
      figure{margin:0} figcaption{display:flex;flex-direction:column;margin:0 0 8px;padding:8px 12px;border-radius:10px;background:#f5c518;color:#0a1a3f}
      figure:first-child figcaption{background:#e6e9f0}
      figcaption b{font-size:20px} figcaption span{font-size:13px;font-weight:600}
      img{display:block;border-radius:12px;box-shadow:0 4px 14px rgba(0,0,0,.45)}
    </style><h1>Out of Time · Calendar looks, round 2</h1><p>${title}. Fictional band "Velvet Static (fictional)"; today is the gold-marked day.</p><div class="g">${cells}</div>`;
    await page.setContent(html);
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
    const size = await page.evaluate(() => ({ w: document.body.scrollWidth, h: document.body.scrollHeight }));
    await page.setViewportSize({ width: size.w, height: size.h });
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
    console.log('sheet', path.join(OUT, file));
  }
} finally { await browser.close(); }
