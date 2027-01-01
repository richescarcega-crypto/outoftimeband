#!/usr/bin/env node
// Tablet timing test: the live app and the "faster tabs" version on the real tablet, tapped and turned over the cable.
// How to use it: TABLET-TEST.md.   test setup | check | run [--quick] [--rounds 3] | stop | clean | table
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.mjs';
import * as tab from './tablet.mjs';
import { summary, table } from './summary.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url)), REPO = path.resolve(HERE, '..', '..'), OUT = path.join(HERE, 'results'), STOP = path.join(OUT, 'stop');
export const COMMITS = { live: '4412c09b', faster: '99d0d4f5' }, VERSIONS = ['live', 'faster'];
const roots = Object.fromEntries(VERSIONS.map((v) => [v, path.join(HERE, 'work', v)]));
const ports = { screen: 8790, live: 8791, faster: 8792, chrome: 8793 }, origin = (v) => `http://localhost:${ports[v]}`;
const TABS = ['cal', 'songs', 'sets', 'chat', 'band', 'pay'], PAIRS = TABS.flatMap((t) => [['home', t], [t, 'home']]);
const { rest } = tab, say = (s) => console.log(new Date().toTimeString().slice(0, 8) + '  ' + s);
class Stopped extends Error {}

/** Both versions' own files, from the repository, into work/. Nothing is installed and nothing outside this folder changes. */
function setup() {
  const git = (...a) => execFileSync('git', ['-C', REPO, '-c', 'core.autocrlf=false', '-c', 'core.longpaths=true', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  fs.mkdirSync(path.join(HERE, 'work'), { recursive: true });
  for (const v of VERSIONS) {
    const to = roots[v];
    if (fs.existsSync(path.join(to, 'index.html'))) { say(`${v}: already here`); continue; }
    try { git('cat-file', '-e', COMMITS[v] + '^{tree}'); } catch (e) { throw new Error(`The copy of the app doesn't have version ${COMMITS[v]}. Run step 2 of TABLET-TEST.md again.`); }
    git('worktree', 'prune'); git('worktree', 'add', '--no-checkout', '--detach', to, COMMITS[v]);
    execFileSync('git', ['-C', to, 'sparse-checkout', 'set', '--no-cone', '/*.html', '/*.js', '/*.css', '/*.png', '/*.jpg', '/*.webp', '/manifest.json', '/js/', '/css/', '/brand/'], { stdio: 'pipe' });
    execFileSync('git', ['-C', to, '-c', 'core.autocrlf=false', 'checkout', '--detach', COMMITS[v]], { stdio: 'pipe' });
    say(`${v}: version ${COMMITS[v]} is ready`);
  }
}

async function check() {
  const not = await tab.found(); if (not) return { ok: false, lines: [not] };
  const h = await tab.health(), p = tab.problems(h), line = `Tablet found. Battery ${h.level}%, ${h.heat} °C, ${h.plugged ? 'charging' : 'not charging'}.`;
  return { ok: !p.length, lines: [line, ...p], h };
}

async function run({ rounds, quick }) {
  for (const v of VERSIONS) if (!fs.existsSync(path.join(roots[v], 'index.html'))) throw new Error('The two versions are not here yet: test setup');
  fs.mkdirSync(OUT, { recursive: true }); fs.rmSync(STOP, { force: true });
  const c = await check(); c.lines.forEach(say); if (!c.ok) throw new Error('Not started. Put that right, then start again.');
  const WAYS = quick ? ['sideways'] : ['sideways', 'upright'], t0 = Date.now(), file = path.join(OUT, `results-${new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-')}.json`);
  const D = { test: 'tablet-timing 1', started: new Date().toISOString(), commits: COMMITS, rounds, quick: !!quick, finished: false, tablet: {}, rows: [], missed: [], notes: [], health: [] };
  const plan = []; for (let n = 1; n <= rounds; n++) for (const way of WAYS) for (const v of n % 2 ? VERSIONS : [...VERSIONS].reverse()) plan.push([n, way, v, 'A'], [n, way, v, 'B']);
  let stop = false, step = 0, page = null, side = null, map = null, now = { title: 'Getting ready', line: '' }, h = c.h, over = false, began = Date.now();
  const save = () => fs.writeFileSync(file, JSON.stringify(D, null, 1));
  const left = () => { if (over) return ''; if (!step) return `${plan.length} parts to do.`; const each = (Date.now() - began) / step; return `About ${Math.max(1, Math.round(each * (plan.length - step) / 6e4))} minutes left.`; };
  const srv = await startServer({ roots, ports, onStop: () => { stop = true; }, status: () => ({ ...now, percent: Math.round(100 * step / plan.length), left: left(), tablet: h ? `Tablet: battery ${h.level}%, ${h.heat} °C` : '', over }) });
  const halt = () => { if (stop || fs.existsSync(STOP)) throw new Stopped(); }, onInt = () => { stop = true; say('Stopping after this tap, then putting the tablet back…'); };
  process.on('SIGINT', onInt); process.on('SIGTERM', onInt);
  const show = async (title, line) => { now = { title, line }; say(title + (line ? ': ' + line : '')); };

  const attach = async () => {
    if (page && !page.dead()) return; side = null; map = null;
    for (let i = 0; ; i++) { halt(); const not = await tab.found().catch((e) => e.message); if (!not) break; if (i === 0) await show('Waiting for the tablet', not); if (i > 60) throw new Error(not); await rest(3000); }
    await tab.stayAwake(); page = await tab.openPage(ports, VERSIONS); D.tablet.chrome = page.chrome;
  };
  const well = async () => {   // between parts: cool, charged and nobody else using it
    for (let i = 0; ; i++) { halt(); h = await tab.health(); const p = tab.problems(h).concat(await page.js('document.visibilityState') === 'visible' ? [] : ['Another app is in front on the tablet. Go back to Chrome.']);
      if (i === 0) D.health.push({ at: new Date().toISOString(), level: h.level, heat: h.heat }); if (!p.length) return; if (i % 10 === 0) await show('Paused', p.join(' ')); if (i > 180) throw new Error('Paused for half an hour: ' + p.join(' ')); await rest(10000); }
  };
  /** Turned this way, and where a touch on the glass lands in the page worked out again from two touches on a cover. */
  const hold = async (way) => {
    const wide = way === 'sideways'; if (!map) map = {};
    if (!side) { await tab.turnTo(0); await rest(2500); const w0 = await page.js('innerWidth>innerHeight'); side = { sideways: w0 ? 0 : 1, upright: w0 ? 1 : 0 }; }
    await tab.turnTo(side[way]); for (let i = 0; i < 40 && await page.js('innerWidth>innerHeight') !== wide; i++) await rest(250);
    if (await page.js('innerWidth>innerHeight') !== wide) throw new Error('the tablet did not turn ' + way);
    await rest(1500); await aim();
  };
  const aim = async () => {
    await page.ask('say', 'Timing test', 'Finding its place. Please leave the tablet alone.'); await rest(300);
    const size = [...(await tab.shell('wm size')).matchAll(/(\d+)x(\d+)/g)].pop().slice(1).map(Number), wide = await page.js('innerWidth>innerHeight'), long = Math.max(...size), short = Math.min(...size), W = wide ? long : short, H = wide ? short : long, pts = [];
    for (const [fx, fy] of [[.35, .45], [.65, .75]]) {
      const p = [Math.round(W * fx), Math.round(H * fy)]; let got = null;
      for (let i = 0; i < 4 && !got; i++) { await page.js('__t.last=null;__t.dn=0;1'); await tab.touch(...p); for (let k = 0; k < 20 && !got; k++) { await rest(100); got = await page.js('__t.last'); } }
      if (!got) throw new Error('a touch did not reach the page. Is something in front of Chrome on the tablet?'); pts.push([p, got]);
    }
    const [[p, a], [q, b]] = pts, kx = (q[0] - p[0]) / (b[0] - a[0]), ky = (q[1] - p[1]) / (b[1] - a[1]), dpr = await page.js('devicePixelRatio');
    if (Math.abs(kx / ky - 1) > .03) throw new Error('the page is zoomed or was moved while the test was finding its place');
    map = { k: kx, x: p[0] - a[0] * kx, y: p[1] - a[1] * ky }; if (Math.abs(kx / dpr - 1) > .05) D.notes.push(`page scale ${kx.toFixed(2)} against ${dpr}`);
    await page.ask('unsay'); await rest(300);
  };
  const press = async (sel) => { const p = await page.ask('at', sel); if (!p) throw new Error('not on the screen to tap: ' + sel); await tab.touch(map.x + p[0] * map.k, map.y + p[1] * map.k); };
  const tap = async (rows, m, from, to, first) => {
    for (let i = 0; ; i++) {
      halt(); await page.ask('quiet'); await page.ask('reset'); await press('#tb-' + to);
      const r = await page.ask('tab', to);
      if (!r.miss) { rows.push({ ...m, from, to, ...(first ? { first: true } : {}), ...r }); return; }
      D.missed.push({ ...m, from, to, why: r.miss }); if (r.slow) { rows.push({ ...m, from, to, over: 60000 }); return; }
      if (i >= 2) throw new Error(`three taps on ${to} did not land: ${r.miss}`); await aim();
    }
  };
  const walk = async (rows, m, title, first) => { await show(title.head, title.what); for (const [a, b] of PAIRS) await tap(rows, m, a, b, first); };
  const turns = async (rows, m, head) => {
    await show(head, 'turning the tablet on every tab');
    for (const t of ['home', ...TABS]) {
      if (t !== 'home') { await page.ask('quiet'); await page.ask('reset'); await press('#tb-' + t); const r = await page.ask('tab', t); if (r.miss) throw new Error('before turning, ' + r.miss); }   // Home is already open
      for (const to of ['upright', 'sideways']) { halt(); await page.ask('quiet'); await page.ask('reset'); const at = await tab.turnTo(side[to]); if (at === null) { D.notes.push('the tablet\'s clock could not be read: turning was not timed'); return hold('sideways'); }
        const x = await page.ask('turned', to === 'sideways', at); if (x.miss) D.missed.push({ ...m, state: 'turn', to: t, why: x.miss }); else rows.push({ ...m, state: 'turn', to: t, turn: to, ...x }); await rest(600); }
    }
    await press('#tb-home'); await rest(1500); await page.ask('quiet');
  };
  const gig = async () => {   // tonight's gig opened from its card on Home and closed with its own X, by touch
    const go = async (sel, want, gone) => { for (let i = 0; i < 3; i++) { halt(); await page.ask('quiet'); await press(sel); if (await page.ask('wait', want, !!gone, 15000)) return rest(700); } throw new Error('did not open or close: ' + want); };
    await go('#oot-twin .oot-pill-gig', '#oot-show .sv-close'); await rest(1500); await go('#oot-show .sv-close', '#oot-show', true);
  };
  const part = async ([n, way, v, half]) => {
    const rows = [], m = { round: n, version: v, way }, name = v === 'live' ? 'the live app' : 'the faster version', head = `Part ${step + 1} of ${plan.length}: ${name}, ${way}`, title = (what) => ({ head, what });
    try {
      await attach(); await well(); await show(head, 'opening'); await page.ask('say', 'Timing test', head).catch(() => {});
      await page.go(origin(v) + '/'); await page.ask('say', 'Timing test', head + '. Opening. Please leave the tablet alone.');
      const r = await page.ask('ready', srv.counts, srv.name); if (!r.ok) throw new Error('the made-up band did not open: ' + JSON.stringify(r));
      if (r.faster !== (v === 'faster')) throw new Error('this is not the version it should be');
      await rest(4000); await page.ask('pictures'); await hold(way); const s = await page.ask('ready', srv.counts, srv.name); if (!/oot-tablet/.test(s.layout)) throw new Error('the tablet layout is not on'); D.tablet[way] = { w: s.w, h: s.h, dpr: s.dpr, layout: s.layout };
      await rest(2000); await page.ask('quiet');
      await walk(rows, { ...m, state: 'first' }, title('every tab for the first time since opening'));
      if (half === 'A') {
        await walk(rows, { ...m, state: 'again' }, title('every tab again'));
        await show(head, 'showing a "Saved" note'); if (!await page.ask('note')) throw new Error('the note did not come and go'); await walk(rows, { ...m, state: 'after a note' }, title('every tab again, after the note'));
      } else {
        if (way === 'sideways') await turns(rows, m, head);
        await show(head, 'opening and closing a gig'); await gig(); await walk(rows, { ...m, state: 'after a gig' }, title('every tab again, after the gig page'));
      }
      D.rows.push(...rows);
    } catch (e) { if (e instanceof Stopped) D.rows.push(...rows); throw e; } finally { save(); }
  };

  let failed = null;
  try {
    await tab.remember();
    D.tablet.kind = await tab.shell('getprop ro.product.model'); D.tablet.android = await tab.shell('getprop ro.build.version.release');
    say(`Progress page on this computer: http://localhost:${ports.screen}`); began = Date.now();
    for (const p of plan) { for (let i = 0; ; i++) try { await part(p); break; } catch (e) { if (e instanceof Stopped) throw e; D.notes.push(`part ${step + 1}, try ${i + 1}: ${e.message}`); say('That part did not finish: ' + e.message); if (i >= 2) throw e; await rest(3000); if (page && !page.dead()) await page.close([]).catch(() => {}); page = null; } step++; }
    D.finished = true;
  } catch (e) { if (e instanceof Stopped) say('Stopped.'); else failed = e; }
  over = true; now = { title: D.finished ? 'Finished' : 'Stopped', line: 'Putting the tablet back as it was.' };
  D.minutes = Math.round((Date.now() - t0) / 6e4); D.turnedBy = tab.turnedBy(); if (page) D.pageErrors = [...new Set(page.errors)].slice(0, 10); D.stopped = D.finished ? '' : failed ? failed.message : 'by hand'; save();
  if (page && !page.dead()) await page.close(VERSIONS.map(origin)).catch(() => {});
  let back = false; try { back = await tab.putBack(); } catch (e) { say('NOT PUT BACK: ' + e.message + '. Plug the tablet in and run: test clean'); }
  await tab.letGo(ports, VERSIONS); if (back) say('The tablet is as it was: its turning and sleep settings are back, and the test page and its data are gone.');
  const text = summary(D); fs.writeFileSync(file.replace('.json', '.txt'), text); console.log('\n' + text); say('Results: ' + file); fs.rmSync(STOP, { force: true });
  await srv.close(); process.off('SIGINT', onInt); if (failed) throw failed;
}

const [cmd, ...args] = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args[i + 1]; };
try {
  if (Number(process.versions.node.split('.')[0]) < 22) throw new Error(`Node ${process.versions.node} is too old: version 22 or newer is needed.`);
  if (cmd === 'setup') setup();
  else if (cmd === 'check') { const c = await check(); c.lines.forEach((l) => console.log(l)); console.log(c.ok ? 'Ready.' : 'Not ready yet.'); process.exitCode = c.ok ? 0 : 1; }
  else if (cmd === 'run') { const quick = args.includes('--quick'), rounds = Number(opt('--rounds', quick ? 1 : 3)); if (!(rounds >= 1 && rounds <= 10)) throw new Error('--rounds is 1 to 10'); await run({ rounds, quick }); }
  else if (cmd === 'stop') { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(STOP, ''); console.log('It stops after the tap it is on and puts the tablet back.'); }
  else if (cmd === 'clean') { const not = await tab.found(); if (not) throw new Error(not); await tab.putBack(); const n = await tab.tidy(ports, VERSIONS.map(origin)); await tab.letGo(ports, VERSIONS); console.log('The tablet\'s settings are as they were.' + (n ? ' The test\'s page is closed.' : '')); }
  else if (cmd === 'table') { const f = args[0] || fs.readdirSync(OUT).filter((x) => /^results-.*\.json$/.test(x)).sort().map((x) => path.join(OUT, x)).pop(); console.log(table(JSON.parse(fs.readFileSync(f, 'utf8')))); }
  else console.log('test setup | check | run [--quick] [--rounds 3] | stop | clean | table      (TABLET-TEST.md)');
  process.exit(process.exitCode || 0);
} catch (e) { console.error('\n' + e.message); process.exit(1); }
