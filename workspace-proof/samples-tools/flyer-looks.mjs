#!/usr/bin/env node
// Renders the December 7 flyer samples with the app's own renderer (js/oot-band-flyer.js) in headless Chromium, so Rich
// can judge the three looks side by side before the template library grows. Same gig facts on every sample.
//   node workspace-proof/samples-tools/flyer-looks.mjs [--out <folder>] [--before <old oot-band-flyer.js>]
// Output: one PNG per look × format, logo checks (round, wide wordmark, none), and contact sheets.
// The gig facts are Rich's staging test gig (December 7, The Test Venue); the address, doors and cover are FICTIONAL
// placeholders. Nothing here reads or writes any database.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { isPrivateBandImage, privateImagesDir } from '../migration/band-images.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const arg = (n, d) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(arg('--out', path.join(ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'flyer-looks')));
const BEFORE = arg('--before', '');
fs.mkdirSync(OUT, { recursive: true });

export const GIG = {
  band: 'Out of Time', catch: 'Where Rock & Roll Meets the Dance Floor', date: 'Monday, December 7', time: 'Show 8:00 PM',
  venue: 'The Test Venue', address: '418 Marigold Street, Fairview, CA', details: 'Doors 7 PM · $10 cover · 21+', message: 'The November Party'
};
const ART = { story: 'oot_flyer_story_05_r464.png', square: 'oot_flyer_square_05_r473.png', panelTop: { story: 0.705, square: 0.735 }, ruleAt: { story: 0.826 } };

const server = await new Promise((resolve) => {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg' };
  const s = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (u === '/') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Russo+One&family=Exo+2:ital,wght@0,400;0,500;0,600;0,700;1,600&display=swap"><body style="margin:0;background:#222">'); }
    if (u === '/before.js' && BEFORE) { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end(fs.readFileSync(BEFORE)); }
    // PHOTOS-PRIVATE: the band's poster art isn't in the repository; it comes from the private folder (band-images.mjs).
    const priv = isPrivateBandImage(u) ? privateImagesDir() : null;
    const p = priv ? path.join(priv, path.basename(u)) : path.join(ROOT, u);
    if (!(priv || p.startsWith(ROOT)) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
  });
  s.listen(0, '127.0.0.1', () => resolve(s));
});
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(origin + '/');
await page.addScriptTag({ url: '/js/oot-band-flyer.js' });
await page.evaluate(() => Promise.all(['700 40px "Russo One"', '500 40px "Exo 2"', 'italic 600 40px "Exo 2"'].map((f) => document.fonts.load(f))));

/** A wide wordmark with a transparent background (a second, fictional band's logo). */
await page.evaluate(() => {
  const c = document.createElement('canvas'); c.width = 1400; c.height = 420; const x = c.getContext('2d');
  x.font = '220px "Russo One"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffd34d'; x.shadowColor = '#b3541e'; x.shadowOffsetY = 10; x.fillText('NIGHT OWLS', 700, 200);
  x.shadowOffsetY = 0; x.font = '64px "Exo 2"'; x.fillStyle = '#ffffff'; x.fillText('★ SOUL REVUE ★', 700, 360);
  window.__wide = c.toDataURL('image/png');
});

async function render(name, spec, impl = 'OOT_BAND_FLYER') {
  const data = await page.evaluate(async ({ spec, impl, GIG }) => {
    const load = (src) => new Promise((ok, no) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
    const F = window[impl];
    const images = { background: await load(spec.background), logo: await load(spec.logo === 'wide' ? window.__wide : spec.logo), venueArt: await load(spec.venueArt) };
    const c = document.createElement('canvas');
    const res = F.render(c, { format: spec.format, design: spec.design, text: Object.assign({}, GIG, spec.text || {}), images, art: spec.art, logoShape: spec.logoShape, hideBand: spec.hideBand });
    return { url: c.toDataURL('image/png'), warnings: res.layout.warnings, logo: res.layout.logoBox ? { w: Math.round(res.layout.logoBox.w), h: Math.round(res.layout.logoBox.h), round: res.layout.logoRound } : null, W: res.layout.W };
  }, { spec, impl, GIG });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data.url.split(',')[1], 'base64'));
  return { name, ...data, url: undefined };
}

const FORMATS = { phone: 'story', feed: 'feed', print: 'letter' };
const results = [];
for (const [fmt, label] of Object.entries(FORMATS)) {
  const square = fmt !== 'phone';
  results.push(await render(`1-spotlight-${label}`, { format: fmt, design: 'band-photo', background: '/' + (square ? ART.square : ART.story), art: { poster: true, panelTop: square ? ART.panelTop.square : ART.panelTop.story, ruleAt: square ? 0 : ART.ruleAt.story } }));
  results.push(await render(`2-venue-marquee-${label}`, { format: fmt, design: 'venue-art', logo: '/Logo.png', hideBand: false }));
  results.push(await render(`3-club-stage-${label}`, { format: fmt, design: 'club', logo: '/Logo.png' }));
}
// Logo checks: Rich's round emblem (Logo.png, white corners; logo.jpg, dark corners), a wide wordmark, no logo.
for (const [tag, logo, band] of [['round-white-corners', '/Logo.png', 'Out of Time'], ['round-dark-corners', '/logo.jpg', 'Out of Time'], ['wide-wordmark', 'wide', 'Night Owls'], ['no-logo', null, 'Night Owls']]) {
  for (const design of ['venue-art', 'club']) results.push(await render(`logo-${tag}-${design}`, { format: 'phone', design, logo, text: { band, catch: band === 'Night Owls' ? 'Soul, Motown & Funk' : GIG.catch } }));
}
results.push(await render('logo-round-original-shape-venue-art', { format: 'phone', design: 'venue-art', logo: '/Logo.png', logoShape: 'original' }));
if (BEFORE) {
  await page.addScriptTag({ url: '/before.js' });
  await page.evaluate(() => { window.OLD_FLYER = window.OOT_BAND_FLYER; });
  results.push(await render('0-before-venue-marquee-story', { format: 'phone', design: 'venue-art', logo: '/Logo.png' }, 'OLD_FLYER'));
}

/** Contact sheets: the three looks side by side (Story), and Feed / Letter, labelled. */
async function sheet(file, names, labels, h) {
  const url = await page.evaluate(async ({ names, labels, h, origin }) => {
    const imgs = await Promise.all(names.map((n) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = origin + '/__out/' + n + '.png'; })));
    const gap = 30, head = 60, ws = imgs.map((i) => Math.round(i.width * h / i.height));
    const c = document.createElement('canvas'); c.width = ws.reduce((a, b) => a + b, 0) + gap * (imgs.length + 1); c.height = h + head + gap;
    const x = c.getContext('2d'); x.fillStyle = '#e9e6df'; x.fillRect(0, 0, c.width, c.height);
    let cx = gap; imgs.forEach((im, i) => { x.fillStyle = '#222'; x.font = '600 28px "Exo 2"'; x.textAlign = 'left'; x.fillText(labels[i], cx, 42); x.drawImage(im, cx, head, ws[i], h); cx += ws[i] + gap; });
    return c.toDataURL('image/jpeg', 0.9);
  }, { names, labels, h, origin });
  fs.writeFileSync(path.join(OUT, file), Buffer.from(url.split(',')[1], 'base64'));
}
// Serve the outputs for the sheets.
server.removeAllListeners('request');
server.on('request', (req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const p = u.startsWith('/__out/') ? path.join(OUT, u.slice(7)) : path.join(ROOT, u);
  if (!fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'image/png', 'Access-Control-Allow-Origin': '*' }); fs.createReadStream(p).pipe(res);
});
await sheet('sheet-story-three-looks.jpg', ['1-spotlight-story', '2-venue-marquee-story', '3-club-stage-story'], ['1 · Band spotlight', '2 · Venue marquee', '3 · Club stage'], 1280);
await sheet('sheet-feed-three-looks.jpg', ['1-spotlight-feed', '2-venue-marquee-feed', '3-club-stage-feed'], ['1 · Band spotlight (Feed)', '2 · Venue marquee (Feed)', '3 · Club stage (Feed)'], 1000);
await sheet('sheet-letter-three-looks.jpg', ['1-spotlight-letter', '2-venue-marquee-letter', '3-club-stage-letter'], ['1 · Band spotlight (Letter)', '2 · Venue marquee (Letter)', '3 · Club stage (Letter)'], 1100);
await sheet('sheet-logos.jpg', ['logo-round-white-corners-venue-art', 'logo-round-dark-corners-club', 'logo-wide-wordmark-venue-art', 'logo-wide-wordmark-club', 'logo-no-logo-venue-art', 'logo-no-logo-club'],
  ['Round (white corners)', 'Round (dark corners)', 'Wide wordmark', 'Wide wordmark', 'No logo', 'No logo'], 900);
if (BEFORE) await sheet('sheet-before-after.jpg', ['0-before-venue-marquee-story', '2-venue-marquee-story'], ['Before (as saved on staging)', 'After'], 1200);
fs.writeFileSync(path.join(OUT, 'samples.json'), JSON.stringify(results, null, 1));
for (const r of results) console.log(r.name.padEnd(42), r.W, r.logo ? `logo ${r.logo.w}×${r.logo.h}${r.logo.round ? ' round' : ''}` : 'no logo', r.warnings.length ? 'WARN ' + r.warnings.join('; ') : '');
await browser.close(); server.close();
