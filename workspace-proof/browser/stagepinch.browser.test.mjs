// The size of the words, the first-line countdown and what Gig mode does to a slow tablet (Dec 31: "there's so much lag I
// couldn't tell"; "have the size in pinch applied to all songs until I pinch and change again"; "the first line count down is
// too big").
//   SP1: two real touches resize the words at Ready, in the count-in and while lines move, on a tablet upright and sideways
//        and a phone, also with a finger on Start or on empty space or one landing late. Nothing is tapped, swiped or zoomed,
//        the gold line stays the line, and the one size is there after the next song, another setlist and a restart.
//   SP2: while the fingers move the page is laid out at most a few times (it was 60 times a second and more).
//   SP3: the countdown to the first line is one slim line: more lyrics than before, and nothing moves when line 1 starts.
//   SP4: while a song plays with nothing changing, Gig mode lays out nothing.
// Shortcuts: Gig mode on a bare page (stage-bare.mjs); touches come through the browser's DevTools input; the slowdown is
// simulated.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startStage } from './stage-bare.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let srv, browser;
before(async () => { srv = await startStage(); browser = await chromium.launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });
const SM = '#oot-stagemode', SCREENS = { 'tablet upright': [800, 1280], 'tablet sideways': [1280, 800], phone: [412, 915] };
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function open(name, o) {
  const [w, h] = SCREENS[name], ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), p = await ctx.newPage(), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(srv.origin); await p.evaluate((x) => window.stage(x), o || {}); await wait(250);
  const cdp = await ctx.newCDPSession(p);
  return { ctx, p, cdp, errs, w, h, touch: (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: q[0], y: q[1], id: i + 1 })) }) };
}
/** Two fingers, one first and the other `gap` ms later, from a to b, `f` times as far apart. */
async function pinch(v, a, b, f, gap) {
  const at = (k) => { const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; return [a, b].map((q) => [mx + (q[0] - mx) * k, my + (q[1] - my) * k]); };
  await v.touch('touchStart', [a]); if (gap) await wait(gap); await v.touch('touchStart', [a, b]);
  for (let i = 1; i <= 15; i++) { await v.touch('touchMove', at(1 + (f - 1) * i / 15)); await wait(16); }
  await v.touch('touchEnd', []); await wait(120);
}
const now = (v) => v.p.evaluate(() => { const s = window.OOT_STAGE_MODE._state(), q = s.lyr && s.lyr.state(), l = document.querySelector('#oot-stagemode .sl-line[data-i="1"]'); return { i: s.i, phase: q && q.phase, cur: q && q.cur, size: l ? parseFloat(getComputedStyle(l).fontSize) : 0, zoom: window.visualViewport.scale, say: document.querySelector('#oot-stagemode .sm-toast').innerText }; });

for (const name of Object.keys(SCREENS)) test('SP1: pinch on a ' + name + ', wherever the fingers land', { timeout: 120000 }, async () => {
  const v = await open(name, { bpm: 120, bars: 2, gap: 2 }), { p } = v, mid = v.w / 2, low = v.h * 0.7;
  const base = await now(v); let size = base.size;
  const grew = async (f, what, opt) => { const b = await now(v), k = Math.min(size * f, base.size * 2); assert.ok(Math.abs(b.size - k) < size * 0.03, what + ': ' + size + ' px became ' + b.size + ', wanted ' + k.toFixed(1)); assert.equal(b.zoom, 1, 'the page itself never zooms'); size = b.size; if (opt) opt(b); return b; };
  await pinch(v, [mid - 70, low], [mid + 70, low + 30], 1.2);
  assert.equal((await grew(1.2, 'on the words')).phase, 'ready', 'nothing started');
  assert.match((await now(v)).say, /^Text 120%\s+all songs$/);
  const clear = await p.evaluate(() => { const t = document.querySelector('#oot-stagemode .sm-toast').getBoundingClientRect(), b = document.querySelector('#oot-stagemode .sm-body').getBoundingClientRect(); return t.bottom <= b.top + 1; });
  assert.ok(clear, 'the size shows in the top bar, on no lyrics');
  const go = await p.locator(SM + ' .sl-start').boundingBox();
  await pinch(v, [go.x + go.width / 2, go.y + go.height / 2], [go.x + go.width / 2 + 20, low], 1.15);
  assert.equal((await grew(1.15, 'one finger on Start')).phase, 'ready', 'Start not pressed');
  const nx = await p.locator(SM + ' .sm-fwd').boundingBox();
  await pinch(v, [nx.x + nx.width / 2, nx.y + 20], [mid, v.h * 0.55], 0.85, 250);
  assert.equal((await grew(0.85, 'one finger on Next song, the other late')).i, 0, 'still this song');
  await wait(400);   // a finger of a pinch never presses a button: taps count again a third of a second after it
  await p.locator(SM + ' .sl-start').tap(); await wait(1200); assert.notEqual((await now(v)).phase, 'ready', 'started');
  await pinch(v, [mid - 60, low], [mid + 60, low], 1.1); await grew(1.1, 'in the count-in');
  await p.waitForFunction(() => window.OOT_STAGE_MODE._state().lyr.state().cur >= 2, null, { timeout: 20000 });
  const was = (await now(v)).cur; await pinch(v, [2, v.h * 0.5], [mid, v.h * 0.62], 0.9);
  const a = await grew(0.9, 'mid-song, one finger at the edge'); assert.ok(a.cur - was <= 1, 'the line only moved by itself'); assert.equal(a.phase, 'run');
  const spot = await p.evaluate(() => { const r = document.querySelector('#oot-stagemode .sl-line.cur'), q = r.getBoundingClientRect(), b = document.querySelector('#oot-stagemode .sl-view').getBoundingClientRect(); return (q.top - b.top) / b.height; });
  await wait(600); assert.ok(spot > -0.1 && spot < 0.75, 'the gold line in sight as the words wrap: ' + spot);
  await p.keyboard.press('End');
  await p.locator(SM + ' .sm-fwd').tap(); await wait(100); assert.equal((await now(v)).i, 1); await grew(1, 'the next song');
  await p.locator(SM + ' .sm-x').tap(); await p.evaluate(() => window.stage({ bpm: 90 })); await wait(150); await grew(1, 'another setlist');
  await p.reload(); await p.evaluate(() => window.stage({ bpm: 90 })); await wait(150); await grew(1, 'after a restart');
  assert.deepEqual(v.errs, []); await v.ctx.close();
});

const layouts = async (v) => Object.fromEntries((await v.cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value])).LayoutCount;
test('SP2, SP4: pinching an 80-line song lays the page out only when the fingers let go; a song playing between lines, not at all', { timeout: 60000 }, async () => {
  const v = await open('tablet upright', { bpm: 120, bars: 1, settle: 0, gap: 6 }); await v.cdp.send('Performance.enable'); await v.cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  await v.touch('touchStart', [[300, 800], [500, 830]]); await wait(300);
  const a = await layouts(v); let moves = 0;
  for (const t0 = Date.now(); Date.now() - t0 < 2000; moves++) { const d = 100 + 40 * Math.sin(moves / 9); await v.touch('touchMove', [[400 - d, 800], [400 + d, 830]]); await wait(8); }
  const b = await layouts(v); await v.touch('touchEnd', []);
  console.log('  ' + (b - a) + ' layouts in 2 s of pinching (' + moves + ' moves)');
  const size = await v.p.evaluate(() => getComputedStyle(document.querySelector('#oot-stagemode .sl-line[data-i="1"]')).fontSize); assert.ok(size);
  // The number in the top bar is its own small layout; the 80 lines are never wrapped again.
  const wraps = await v.p.evaluate(() => new Promise((ok) => { let n = 0; const o = new ResizeObserver(() => n++); o.observe(document.querySelector('#oot-stagemode .sl-col')); setTimeout(() => { n = 0; window.__wraps = () => n; ok(); }, 200); }));
  await v.touch('touchStart', [[300, 800], [500, 830]]);
  for (let i = 0; i < 40; i++) { await v.touch('touchMove', [[300 - i, 800], [500 + i, 830]]); await wait(16); }
  assert.equal(await v.p.evaluate(() => window.__wraps()), 0, 'the words aren\'t wrapped again while the fingers move'); await v.touch('touchEnd', []); await wait(300);
  assert.ok(await v.p.evaluate(() => window.__wraps()) > 0, 'once they let go, they are');
  await v.p.locator(SM + ' .sl-start').tap(); await v.p.waitForFunction(() => window.OOT_STAGE_MODE._state().lyr.state().cur === 0, null, { timeout: 15000 }); await wait(1500);
  const c = await layouts(v); await wait(2000); const d = await layouts(v);
  console.log('  ' + (d - c) + ' layouts in 2 s of a song playing, no line change'); assert.ok(d - c <= 2, (d - c) + ' layouts');
  await v.ctx.close(); assert.equal(wraps, undefined);
});

for (const [name, before] of [['tablet upright', 6], ['tablet sideways', 5], ['phone', 8]]) test('SP3: the countdown to the first line on a ' + name + ' leaves room for more lyrics, and line 1 starts without a move', { timeout: 60000 }, async () => {
  for (const size of [1, 1.6]) {
    const v = await open(name, { bpm: 180, bars: 1, settle: 0, first: 5, gap: 3 }), { p } = v;
    await p.evaluate((s) => { window.OOT_STAGE_SETTINGS.size.set ? window.OOT_STAGE_SETTINGS.size.set(s) : window.OOT_STAGE_SETTINGS.size.setDefault(s); window.stage({ bpm: 180, bars: 1, settle: 0, first: 5, gap: 3 }); }, size); await wait(200);
    await p.locator(SM + ' .sl-start').tap();
    await p.waitForFunction(() => { const s = window.OOT_STAGE_MODE._state().lyr.state(); return s.phase === 'run' && window.OOT_STAGE_CLICK.now() - s.songAt > 1500; }, null, { timeout: 15000 });
    const see = () => p.evaluate(() => { const v2 = document.querySelector('#oot-stagemode .sl-view').getBoundingClientRect(), o = document.querySelector('#oot-stagemode .sl-over'), ob = o.hidden ? 0 : o.getBoundingClientRect(), s = document.querySelector('#oot-stagemode .sl-slim'), sr = s && s.getBoundingClientRect(), l1 = document.querySelector('#oot-stagemode .sl-line');
      return { text: s ? s.innerText.replace(/\s+/g, ' ') : '', slim: sr ? [sr.top - v2.top, sr.height] : null, over: ob ? ob.bottom : 0, line: l1.getBoundingClientRect().top, gold: l1.classList.contains('cur'), px: parseFloat(getComputedStyle(document.querySelector('#oot-stagemode .sl-line[data-i="1"]')).fontSize),
        lines: [...document.querySelectorAll('#oot-stagemode .sl-line')].filter((x) => { const r = x.getBoundingClientRect(); return r.top >= (ob ? ob.bottom : 0) - 6 && r.bottom <= v2.bottom - 10; }).length }; });
    const a = await see(); assert.match(a.text, /^First line in ?\d$/); assert.equal(a.gold, false, 'not gold before it is sung');
    assert.ok(a.slim[0] >= -1 && a.slim[1] <= a.px * 1.7, 'slim and whole: ' + JSON.stringify(a)); assert.ok(a.line >= a.over, 'never over line 1');
    if (size === 1) { console.log('  ' + name + ': ' + a.lines + ' whole lines (it was ' + before + ')'); assert.ok(a.lines > before, a.lines + ' lines, more than ' + before); }
    await p.waitForFunction(() => window.OOT_STAGE_MODE._state().lyr.state().cur === 0, null, { timeout: 10000 }); await wait(300);
    const b = await see(); assert.equal(b.gold, true); assert.ok(Math.abs(b.line - a.line) <= 1, 'line 1 stays where it is: ' + a.line + ' then ' + b.line);
    assert.deepEqual(v.errs, []); await v.ctx.close();
  }
});
