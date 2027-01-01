// For trying the whole test with no tablet: a Chromium on this computer that looks like one, and a stand-in for adb.
//   node pretend-tablet.mjs serve [slowdown 6]     then, in another window:   OOT_ADB=<this file> node run.mjs run --quick
// Run by run.mjs as adb (OOT_ADB), it passes what it is asked to the one that is serving. Touches, turning and the page
// then go the same way as on a real tablet: asked of adb, done to the browser, timed over Chrome's remote debugging.
// It is not a tablet: its touches come from Chromium, its turn has no animation, and its battery is made up.
import http from 'node:http';
import net from 'node:net';
const PORT = 8799, args = process.argv.slice(2);

if (args[0] !== 'serve') {
  const r = await fetch(`http://127.0.0.1:${PORT}/`, { method: 'POST', body: JSON.stringify(args) }).catch(() => null);
  if (!r) { console.error('the pretend tablet is not running'); process.exit(1); }
  const a = await r.json(); process.stdout.write(a.out || ''); if (a.err) { process.stderr.write(a.err); process.exit(1); } process.exit(0);
}

const { spawn } = await import('node:child_process'), { createRequire } = await import('node:module'), os = await import('node:os'), fs = await import('node:fs'), path = await import('node:path');
const { chromium } = createRequire(import.meta.url)('playwright');
const SLOW = Number(args[1] || 6), DPR = 1.5, LONG = 1333, SHORT = 800, TOP = 80, BOTTOM = 48, CHROME = 9777;   // a 2000 x 1200 screen; Chrome's bars above, Android's below
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pretend-')), bin = chromium.executablePath();
const br = spawn(bin, ['--headless=new', '--disable-background-networking', '--disable-component-update', '--no-first-run', '--no-sandbox', '--touch-events=enabled', '--enable-features=ElementTiming', `--remote-debugging-port=${CHROME}`, `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
const sets = { global: { stay_on_while_plugged_in: '0', low_power: '0' }, system: { accelerometer_rotation: '1', user_rotation: '0' } }, outside = new Set(), blocked = {};
const lines = new Set(); let wide = false, cdp = null, proxy = null, serial = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), shape = () => { const w = wide ? LONG : SHORT, H = wide ? SHORT : LONG; return { w, H, h: H - TOP - BOTTOM }; };
async function metrics() { const { w, H, h } = shape(); await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, screenWidth: w, screenHeight: H, deviceScaleFactor: DPR, mobile: true, screenOrientation: wide ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } }); }
async function open(url) {
  for (let i = 0; i < 40; i++) try { await fetch(`http://127.0.0.1:${CHROME}/json/version`); break; } catch (e) { await sleep(250); }
  const t = await (await fetch(`http://127.0.0.1:${CHROME}/json/new?about:blank`, { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl), w = new Map(); let n = 0;
  await new Promise((ok) => { ws.onopen = ok; }); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Network.requestWillBeSent' && /^(https?|wss?):/.test(d.params.request.url) && !/^https?:\/\/(localhost|127\.0\.0\.1):/.test(d.params.request.url)) outside.add(d.params.request.url.slice(0, 90)); if (d.method === 'Network.loadingFailed' && d.params.blockedReason) blocked[d.params.blockedReason] = (blocked[d.params.blockedReason] || 0) + 1; if (w.has(d.id)) { w.get(d.id)(d.error ? Promise.reject(new Error(d.error.message)) : d.result); w.delete(d.id); } };
  cdp = (method, params = {}) => new Promise((ok) => { w.set(++n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await cdp('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' });
  if (process.env.WATCH) await cdp('Network.enable'); await metrics(); await cdp('Emulation.setCPUThrottlingRate', { rate: SLOW }); await cdp('Page.navigate', { url });
}
async function one(line) {   // one Android command
  let m;
  if (/^date /.test(line)) return String(Date.now()) + '000000';
  if (/^dumpsys battery/.test(line)) return 'Current Battery Service state:\n  AC powered: false\n  USB powered: true\n  level: 81\n  temperature: 291';
  if (/^dumpsys power/.test(line)) return '  mWakefulness=Awake';
  if (/^dumpsys window/.test(line)) return '    mDreamingLockscreen=false';
  if (/^getprop/.test(line)) return /model/.test(line) ? 'pretend' : '12';
  if (/^wm size/.test(line)) return 'Physical size: 1200x2000';
  if (/^svc power stayon/.test(line)) { sets.global.stay_on_while_plugged_in = '7'; return ''; }
  if ((m = line.match(/^settings (get|put|delete) (\w+) (\w+) ?(\w*)/))) { if (m[1] === 'get') return sets[m[2]][m[3]] ?? 'null'; if (m[1] === 'delete') delete sets[m[2]][m[3]]; else sets[m[2]][m[3]] = m[4]; return ''; }
  if (/^\(?cmd window user-rotation/.test(line)) return 'Unknown command: user-rotation';   // as on Android 11
  if ((m = line.match(/^\(?cmd window set-user-rotation lock (\d)/))) { sets.system.accelerometer_rotation = '0'; sets.system.user_rotation = m[1]; wide = m[1] === '1'; metrics(); return ''; }
  if ((m = line.match(/^am start .*'(http[^']+)'/))) { await open(m[1]); return 'Starting: Intent'; }
  if ((m = line.match(/^input swipe (\d+) (\d+) (\d+) (\d+) (\d+)/))) { const p = [{ x: m[1] / DPR, y: m[2] / DPR - TOP }]; cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p }).catch(() => {}); await sleep(Number(m[5])); cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {}); return ''; }
  if (/^true$/.test(line)) return '';
  throw new Error('the pretend tablet does not know: ' + line);
}
async function adb(a) {
  if (a[0] === 'devices') return 'List of devices attached\npretend\tdevice';
  if (a[0] === 'reverse') return '';
  if (a[0] === 'unplug') { for (const s of lines) s.destroy(); lines.clear(); return 'unplugged for a moment'; }   // not adb's: to try a cable that was pulled
  if (a[0] === 'forward') { if (proxy) { proxy.close(); proxy = null; } if (a[1] !== '--remove') { proxy = net.createServer((s) => { lines.add(s); const o = net.connect(CHROME, '127.0.0.1'); s.pipe(o).pipe(s); s.on('error', () => o.destroy()); o.on('error', () => s.destroy()); }); await new Promise((ok) => proxy.listen(Number(a[1].slice(4)), '127.0.0.1', ok)); } return ''; }
  if (a[0] === 'shell') { const out = []; for (const l of /^dumpsys/.test(a[1]) ? [a[1]] : a[1].split(';')) { const r = await one(l.trim().replace(/^\((.*)\) 2>&1$/, '$1')); if (r) out.push(r); } return out.join('\n'); }
  throw new Error('the pretend adb does not know: ' + a[0]);
}
http.createServer((q, r) => { const b = []; q.on('data', (x) => b.push(x)); q.on('end', async () => { let o; try { o = { out: await adb(JSON.parse(Buffer.concat(b))) }; } catch (e) { o = { err: e.message }; } r.end(JSON.stringify(o)); }); }).listen(PORT, '127.0.0.1', () => console.log('The pretend tablet is ready, slowed ' + SLOW + ' times.'));
const end = () => { br.kill(); setTimeout(() => { fs.rmSync(dir, { recursive: true, force: true }); console.log('settings at the end: ' + JSON.stringify(sets)); if (process.env.WATCH) console.log('asked for from outside: ' + JSON.stringify([...outside]) + ', stopped: ' + JSON.stringify(blocked)); process.exit(0); }, 500); };
process.on('SIGINT', end); process.on('SIGTERM', end);
