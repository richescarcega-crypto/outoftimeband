// Renders the end-of-lesson "Up next" card as a transparent PNG (Rich, Dec 12: option B, a gold gradient card).
// Usage: node upnext-card.cjs "<title, \n for line breaks>" <out.png> <width>
// Russo One (SIL Open Font License) is the app's display face; the latin subset sits beside this file.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [title, out, w] = [process.argv[2], process.argv[3], Number(process.argv[4] || 724)];
const font = 'data:font/woff2;base64,' + fs.readFileSync(path.join(__dirname, 'fonts', 'RussoOne-latin.woff2')).toString('base64');
// Phone-calendar take 54 (Dec 25): the caller's 22-character breaks were then broken again by the card's own width
// ("See when a bandmate / is / busy"). The title is laid out once, here, by the browser, with balanced lines.
const esc = (s) => s.replace(/\s*\n\s*/g, ' ').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: w + 60, height: 600 } });
  await p.setContent(`<style>@font-face{font-family:R;src:url(${font});font-display:block}
html,body{margin:0;background:transparent}
.wrap{padding:10px 30px 50px}
.card{width:${w}px;box-sizing:border-box;border-radius:28px;padding:38px 30px 44px;text-align:center;font-family:R;
background:linear-gradient(160deg,#fff3b0 0%,#f5c518 40%,#d49a06 100%);border:3px solid #fff3b0;box-shadow:0 18px 44px rgba(0,0,0,.6)}
.k{font-size:28px;letter-spacing:.22em;color:#0d2050cc}.t{font-size:54px;line-height:1.12;margin-top:14px;color:#0d2050;text-wrap:balance}</style>
<div class=wrap><div class=card><div class=k>UP NEXT</div><div class=t>${esc(title)}</div></div></div>`);
  await p.evaluate(() => document.fonts.ready);
  await p.locator('.wrap').screenshot({ path: out, omitBackground: true });
  await b.close();
})();
