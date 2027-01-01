// The computer's side: gives the tablet both versions of the app with the made-up band, and shows the progress page.
// It only listens on this computer (127.0.0.1); the tablet reaches it through the cable. Every page carries a rule that
// stops the browser from contacting any other address, so the real app, its data and its alerts can't be reached.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeBand, BAND, BAND_NAME, UID } from './band.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), FONTS = path.join(HERE, '..', 'browser', 'appfonts');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const ONLY_HERE = "default-src 'self' data: blob: 'unsafe-inline' 'unsafe-eval'; form-action 'self'; frame-src 'self' about: data: blob:";

function once(html, a, b, what) { if (html.split(a).length !== 2) throw new Error('index.html is not as expected: ' + what); return html.replace(a, () => b); }

/** The app's page as it is in that version, talking to the stand-in instead of the live database. */
export function page(root) {
  let h = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const n of ['app', 'firestore', 'messaging']) h = once(h, `<script src="https://www.gstatic.com/firebasejs/10.7.1/firebase-${n}-compat.js"></script>`, n === 'app' ? '<script src="/__t/band.js"></script><script src="/__t/standin.js"></script>' : '', n);
  h = h.replace(/const firebaseConfig = \{[\s\S]*?\};/, 'const firebaseConfig = { apiKey: "made-up", projectId: "demo-tablet-timing", appId: "made-up" };');
  h = once(h, 'var db = firebase.firestore();', 'var db = firebase.firestore();\nwindow.OOT_ACCOUNTS = true;', 'database line');
  h = once(h, '<html>', '<html class="oot-accounts-on">', 'html tag');
  h = once(h, '<script src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" defer></script>', '', 'alerts');
  h = h.replace(/https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/, '/__t/fonts.css');
  const seen = (h.match(/var WHATS_NEW_VERSION\s*=\s*'([^']+)'/) || [])[1] || '';
  // First-run cards already seen, as on a tablet in daily use; no copy of the app kept on the tablet by this test.
  const first = { oot_repick_version: 'v2-rollout-2026-04', oot_welcome_seen: '1', oot_tut_welcome: '999', oot_push_prompted: '1', oot_ios_install_done: '1', oot_whats_new_seen: seen, oot_last_band: BAND };
  h = h.replace('<head>', () => `<head>\n<script>window.OOT_NO_OFFLINE_SHELL=true;window.OOT_VERIFY_FROM=4102444800000;try{var f=${JSON.stringify(first)};for(var k in f)localStorage.setItem(k,f[k])}catch(e){}</script><script src="/__t/probe.js"></script>`);
  if (/outoftimeband-27c19|AIzaSy|gstatic\.com\/firebasejs/.test(h)) throw new Error('the live database is still named in the page: stopped');
  return h;
}

export async function startServer({ roots, ports, status, onStop }) {
  const band = await makeBand(); let pictures = null, cover = null; const servers = [];
  const listen = (port, handler) => new Promise((ok, no) => { const s = http.createServer(handler); s.on('error', (e) => no(e.code === 'EADDRINUSE' ? new Error(`port ${port} is in use: is the test already running? (test stop)`) : e)); s.listen(port, '127.0.0.1', () => { servers.push(s); ok(); }); });
  for (const v of Object.keys(roots)) {
    const root = path.resolve(roots[v]), html = page(root), terms = (fs.readFileSync(path.join(root, 'js', 'oot-legal.js'), 'utf8').match(/version: '(\d{4}-\d\d-\d\d)'/) || [])[1];
    const docs = { ...band.docs, ['users/' + UID]: { ...band.docs['users/' + UID], termsV: terms } }, bandJs = 'window.__OOT_BAND = ' + JSON.stringify({ uid: UID, docs }) + ';';
    await listen(ports[v], (q, r) => {
      const send = (code, body, type, keep) => { r.writeHead(code, { 'Content-Type': type || 'text/plain', 'Cache-Control': keep ? 'max-age=3600' : 'no-store', 'Content-Security-Policy': ONLY_HERE, 'Referrer-Policy': 'no-referrer' }); r.end(body); };
      const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
      if (p === '/') return send(200, html, TYPES['.html']);
      if (p === '/__t/hello') return send(200, '<!doctype html><meta name="viewport" content="width=device-width"><title>Timing test</title><body style="margin:0;height:100vh;display:grid;place-items:center;background:#0b1526;color:#fff;font:20px/1.5 system-ui;text-align:center"><div><b style="font-size:32px">Timing test</b><br>Starting. Please leave the tablet alone.</div>', TYPES['.html']);
      if (p === '/__t/band.js') return send(200, bandJs, TYPES['.js']);
      if (p === '/__t/standin.js' || p === '/__t/probe.js') return send(200, fs.readFileSync(path.join(HERE, p.slice(5))), TYPES['.js']);
      if (p === '/__t/fonts.css') return send(200, fs.readFileSync(path.join(FONTS, 'google.css'), 'utf8').replace(/https:\/\/fonts\.gstatic\.com\/([^)'"]+)/g, (m, f) => '/__t/font/' + f.replace(/\//g, '_')), TYPES['.css'], true);
      if (p.startsWith('/__t/font/')) { const f = path.join(FONTS, path.basename(p)); return fs.existsSync(f) ? send(200, fs.readFileSync(f), TYPES['.woff2'], true) : send(404, ''); }
      if (p.startsWith('/__t/cover/')) return cover ? send(200, cover, TYPES['.jpg'], true) : send(404, '');
      if (p === '/__t/pictures') {
        if (q.method !== 'POST') return pictures ? send(200, pictures, TYPES['.json']) : send(404, '');
        const b = []; q.on('data', (x) => b.push(x)); q.on('end', () => { pictures = Buffer.concat(b); cover = Buffer.from(JSON.parse(pictures).cover.split(',')[1], 'base64'); send(200, 'kept'); }); return;
      }
      const f = path.resolve(root, '.' + p), rel = path.relative(root, f);
      if (rel.startsWith('..') || path.isAbsolute(rel) || rel.split(path.sep).some((s) => s.startsWith('.')) || !fs.existsSync(f) || !fs.statSync(f).isFile()) return send(404, 'not here');
      send(200, fs.readFileSync(f), TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream', true);
    });
  }
  const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  await listen(ports.screen, (q, r) => {
    if (q.method === 'POST' && q.url === '/stop') { if (q.headers.origin && q.headers.origin !== 'http://localhost:' + ports.screen && q.headers.origin !== 'http://127.0.0.1:' + ports.screen) { r.writeHead(403); return r.end(); } onStop(); r.writeHead(303, { Location: '/' }); return r.end(); }
    const s = status(); r.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' });
    r.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="3"><title>${s.percent}% Tablet timing test</title>
<style>body{margin:0;background:#0b1526;color:#fff;font:18px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh}main{width:min(640px,90vw)}h1{font-size:26px;margin:0 0 4px}.bar{height:14px;border-radius:9px;background:#22324d;margin:18px 0}.bar i{display:block;height:100%;border-radius:9px;background:#06d6a0;width:${s.percent}%}p{margin:6px 0;color:#c9d5e6}button{font:600 18px system-ui;padding:12px 26px;border-radius:10px;border:0;margin-top:20px;cursor:pointer}</style>
<main><h1>${esc(s.title)}</h1><p>${esc(s.line)}</p><div class="bar"><i></i></div><p>${esc(s.left)}</p><p>${esc(s.tablet)}</p>${s.over ? '' : '<form method="post" action="/stop"><button>Stop the test</button></form><p>Leave the tablet alone while it runs: it is being tapped and turned by this computer.</p>'}</main>`);
  });
  return { counts: band.counts, name: BAND_NAME, close: () => Promise.all(servers.map((s) => new Promise((ok) => { s.close(ok); s.closeAllConnections(); }))) };
}
