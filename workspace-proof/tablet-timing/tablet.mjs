// The tablet, over the cable: adb (Google's own tool) for real touches, turning and its state; Chrome's own remote
// debugging to ask the page what it timed. Only the one page this test opened is ever read or named.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const rest = (ms) => new Promise((r) => setTimeout(r, ms));

export function findAdb() {
  const exe = process.platform === 'win32' ? 'adb.exe' : 'adb', own = path.join(HERE, 'work', 'platform-tools', exe);
  return process.env.OOT_ADB || (fs.existsSync(own) ? own : exe);
}
export function adb(args, { timeout = 30000 } = {}) {
  const a = findAdb(), [cmd, pre] = a.endsWith('.mjs') ? [process.execPath, [a]] : [a, []];
  return new Promise((ok, no) => execFile(cmd, [...pre, ...args], { timeout, windowsHide: true, maxBuffer: 1 << 24 }, (e, out, err) => {
    if (!e) return ok(String(out).replace(/\r/g, '').trim());
    if (e.code === 'ENOENT') return no(new Error('adb is not here yet: do step 3 of TABLET-TEST.md'));
    no(new Error('adb ' + args[0] + ': ' + (String(err || out).trim().split('\n')[0] || e.message)));
  }));
}
export const shell = (line, o) => adb(['shell', line], o);

/** One tablet, allowed: '' when ready, or what to do about it in plain words. */
export async function found() {
  const rows = (await adb(['devices'])).split('\n').slice(1).map((l) => l.trim().split(/\s+/)).filter((r) => r.length > 1);
  if (!rows.length) return 'No tablet found. Check the cable is in at both ends (it must be a data cable, not charge-only), and that USB debugging is on.';
  if (rows.length > 1) return 'More than one Android device is plugged in. Unplug the others.';
  if (rows[0][1] === 'unauthorized') return 'The tablet is asking "Allow USB debugging?". Look at its screen and tap Allow.';
  return rows[0][1] === 'device' ? '' : 'The tablet is ' + rows[0][1] + '. Unplug the cable and plug it in again.';
}
export async function health() {
  const b = await shell('dumpsys battery'), num = (k) => Number((b.match(new RegExp('^\\s*' + k + ': (-?\\d+)', 'm')) || [])[1]);
  const power = await shell('dumpsys power | grep -m1 mWakefulness='), lock = await shell("dumpsys window | grep -E 'mDreamingLockscreen|isKeyguardShowing|mShowingLockscreen' | head -5; true");
  return { level: num('level'), heat: num('temperature') / 10, plugged: /(AC|USB|Wireless|Dock) powered: true/.test(b), saver: (await shell('settings get global low_power')) === '1', awake: /Awake/.test(power), locked: /(mDreamingLockscreen|isKeyguardShowing|mShowingLockscreen)=true/.test(lock) };
}
/** What stops the test from starting, in plain words; [] when nothing does. */
export function problems(h) {
  const p = [];
  if (!h.awake) p.push('The screen is off. Press the power button.');
  if (h.locked) p.push('The tablet is locked. Unlock it.');
  if (!h.plugged) p.push('The tablet is not charging. Check the cable.');
  if (h.saver) p.push('Battery saver is on, which slows the tablet. Turn it off: Settings, Battery and device care, Battery, Power saving.');
  if (!(h.level >= 30)) p.push(`The battery is at ${h.level}%. Let it charge to 30% first.`);
  if (!(h.heat < 40)) p.push(`The tablet is warm (${h.heat} °C). Let it rest until it is under 40 °C.`);
  return p;
}

// ── What is changed on the tablet, and putting it back ─────────────────────────────────────────────────────────────
const KEEP = path.join(HERE, 'results', 'put-back.json'), LIST = [['global', 'stay_on_while_plugged_in'], ['system', 'accelerometer_rotation'], ['system', 'user_rotation']];
export async function remember() {
  if (fs.existsSync(KEEP)) return;   // an earlier run was cut off: what it noted is the tablet's own setting
  const was = []; for (const [a, k] of LIST) was.push([a, k, await shell(`settings get ${a} ${k}`)]);
  if (was.some((w) => !/^(\d+|null)$/.test(w[2]))) throw new Error('could not read the tablet\'s own settings; nothing was changed');
  fs.mkdirSync(path.dirname(KEEP), { recursive: true }); fs.writeFileSync(KEEP, JSON.stringify(was));
}
export async function stayAwake() { await shell('svc power stayon true'); }
/** Puts the three settings back and checks them. -> true when nothing is left to do */
export async function putBack() {
  if (!fs.existsSync(KEEP)) return true;
  for (const [a, k, v] of JSON.parse(fs.readFileSync(KEEP, 'utf8'))) {
    await shell(v === 'null' ? `settings delete ${a} ${k}` : `settings put ${a} ${k} ${v}`);
    const is = await shell(`settings get ${a} ${k}`); if (is !== v) throw new Error(`${k} could not be put back to ${v}`);
  }
  fs.unlinkSync(KEEP); return true;
}

// Three ways to turn, newest Android first; the first that the tablet knows is used from then on.
const TURNS = [(n) => `cmd window user-rotation lock ${n}`, (n) => `cmd window set-user-rotation lock ${n}`, (n) => `settings put system accelerometer_rotation 0; settings put system user_rotation ${n}`];
let turner = -1;
/** Turns the tablet's picture as turning it in your hands does. -> the tablet's own clock (ms) just before, or null */
export async function turnTo(n) {
  for (const i of turner < 0 ? [0, 1, 2] : [turner]) {
    const [t, ...said] = (await shell(`date +%s%N; (${TURNS[i](n)}) 2>&1; true`)).split('\n');
    if (/unknown|error|exception|usage|not found/i.test(said.join(' '))) continue;
    turner = i; return /^\d{19}$/.test(t) ? Number(t.slice(0, 13)) : null;
  }
  throw new Error('the tablet would not turn');
}
export const turnedBy = () => ['window command', 'older window command', 'settings (slow: turning times include starting it)'][turner] || '';
/** A finger: down and up 60 ms later in the same place, through Android's own touch input. */
export const touch = (x, y) => shell(`input swipe ${Math.round(x)} ${Math.round(y)} ${Math.round(x)} ${Math.round(y)} 60`);

// ── The page ──────────────────────────────────────────────────────────────────────────────────────────────────────
export async function openPage(ports, versions) {
  for (const v of versions) await adb(['reverse', 'tcp:' + ports[v], 'tcp:' + ports[v]]);
  const key = 'r' + Date.now().toString(36), at = `http://localhost:${ports[versions[0]]}/__t/hello?${key}`;
  await shell(`am start -a android.intent.action.VIEW -d '${at}' -n com.android.chrome/com.google.android.apps.chrome.Main`);
  await adb(['forward', 'tcp:' + ports.chrome, 'localabstract:chrome_devtools_remote']);
  let mine = null, ver = '';
  for (let i = 0; i < 40 && !mine; i++) {
    await rest(500);
    try {
      ver = (await (await fetch(`http://127.0.0.1:${ports.chrome}/json/version`)).json()).Browser;
      mine = (await (await fetch(`http://127.0.0.1:${ports.chrome}/json/list`)).json()).find((t) => t.type === 'page' && String(t.url).includes(key));   // the other tabs are not looked at, kept or shown
    } catch (e) {}
  }
  if (!mine) throw new Error(ver ? 'Chrome on the tablet did not open the test page. Look at the tablet: if Chrome shows a welcome page or a question, answer it, then start again.' : 'Could not reach Chrome on the tablet. Open Chrome there once, then start again.');
  const ws = new WebSocket(`ws://127.0.0.1:${ports.chrome}/devtools/page/${mine.id}`), waits = new Map(), errors = []; let n = 0, dead = false;
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('Chrome on the tablet refused the connection')); });
  ws.onclose = () => { dead = true; for (const w of waits.values()) w.no(new Error('the connection to the tablet was lost')); waits.clear(); };
  ws.onmessage = (m) => { const d = JSON.parse(m.data), w = waits.get(d.id); if (d.method === 'Runtime.exceptionThrown') errors.push(String(((d.params.exceptionDetails.exception || {}).description || d.params.exceptionDetails.text)).split('\n')[0].slice(0, 200)); if (!w) return; waits.delete(d.id); clearTimeout(w.late); if (d.error) w.no(new Error(d.error.message)); else w.ok(d.result); };
  const send = (method, params = {}, ms = 120000) => new Promise((ok, no) => { if (dead) return no(new Error('the connection to the tablet was lost')); const id = ++n; waits.set(id, { ok, no, late: setTimeout(() => { waits.delete(id); no(new Error('the tablet did not answer in time')); }, ms) }); ws.send(JSON.stringify({ id, method, params })); });
  /** ask('tab', 'songs') -> what __t.tab('songs') in the page answers */
  const ask = async (f, ...a) => { const r = await send('Runtime.evaluate', { expression: `__t.${f}(...${JSON.stringify(a)})`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`in the page, ${f}: ` + ((r.exceptionDetails.exception || {}).description || r.exceptionDetails.text).split('\n')[0]); return r.result.value; };
  const js = async (x) => (await send('Runtime.evaluate', { expression: x, returnByValue: true })).result.value;
  await send('Page.enable'); await send('Runtime.enable');
  return { chrome: ver, send, ask, js, errors, dead: () => dead,
    go: async (url) => { await send('Page.navigate', { url }); for (let i = 0; i < 240; i++) { await rest(250); if (await js(`location.href===${JSON.stringify(url)}&&document.readyState==='complete'&&!!window.__t`).catch(() => false)) return; } throw new Error('the app did not open on the tablet'); },
    async close(origins) { for (const o of origins) await send('Storage.clearDataForOrigin', { origin: o, storageTypes: 'all' }, 10000).catch(() => {}); await fetch(`http://127.0.0.1:${ports.chrome}/json/close/${mine.id}`).catch(() => {}); ws.close(); } };
}
export async function letGo(ports, versions) {
  for (const v of versions) await adb(['reverse', '--remove', 'tcp:' + ports[v]]).catch(() => {});
  await adb(['forward', '--remove', 'tcp:' + ports.chrome]).catch(() => {});
}
/** After a crash: the test's own page on the tablet (and only that), its data cleared and closed. */
export async function tidy(ports, origins) {
  try {
    await adb(['forward', 'tcp:' + ports.chrome, 'localabstract:chrome_devtools_remote']);
    const own = (await (await fetch(`http://127.0.0.1:${ports.chrome}/json/list`)).json()).filter((t) => t.type === 'page' && origins.some((o) => String(t.url).startsWith(o + '/')));
    for (const t of own) {
      const ws = new WebSocket(`ws://127.0.0.1:${ports.chrome}/devtools/page/${t.id}`); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
      for (const [i, origin] of origins.entries()) { const done = new Promise((ok) => { ws.onmessage = ok; }); ws.send(JSON.stringify({ id: i + 1, method: 'Storage.clearDataForOrigin', params: { origin, storageTypes: 'all' } })); await Promise.race([done, rest(5000)]); }
      ws.close(); await fetch(`http://127.0.0.1:${ports.chrome}/json/close/${t.id}`);
    }
    return own.length;
  } catch (e) { return 0; }
}
