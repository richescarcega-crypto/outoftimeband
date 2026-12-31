// STAGE-FLASH (Dec 31, a real Android tablet: "the flashing click is not alternating sides properly... sometimes one side
// keeps flashing. One side flashed blue, then flashes again, only gold"). A page busy for a quarter of a second skipped a
// whole flash. Here the page is held up for 300 ms at random, again and again, while the pictures the screen really shows
// are recorded (the browser's own screen recording, which goes on while the page can't).
//   FL1: every beat from Start into the song flashes, left, right, left, right, gold on beat 1 of each bar and green in the
//        count-in's last bar: 60, 120 and 180 BPM, 3/4, 4/4, 5/4 and 6/8, a tablet upright and sideways, slowed 4 and 6
//        times, an 80-line song scrolling; and Get ready skipped with the pedal on an odd beat.
//   FL3: 114 BPM, the song he saw it on, a minute upright and sideways, with no sound and with the click sounding.
//   FL4: the pedal skips Get ready just before a beat: no flash turns from blue to gold halfway.
//   FL2: Stop, the Click setting, the accent off, and less motion asked for.
// Shortcuts: Gig mode on a bare page (stage-bare.mjs); the slowdown and the hold-ups are the browser's and the test's, not
// a real tablet's; the pedal is a key press. What only a real tablet can show: its own screen's delay, and heat or low power.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startStage, pixels } from './stage-bare.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
let srv, browser;
before(async () => { srv = await startStage(); browser = await chromium.launch(); });
after(async () => { if (browser) await browser.close(); if (srv) await srv.close(); });

const LOOKS = { B: [74, 158, 255], G: [255, 216, 74], L: [47, 185, 138], g: [127, 227, 189], '.': [11, 20, 36] };
const look = (c) => Object.keys(LOOKS).map((k) => [k, Math.hypot(...LOOKS[k].map((v, i) => v - c[i]))]).sort((a, b) => a[1] - b[1])[0][0];

async function open(w, h, o, reducedMotion) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, reducedMotion: reducedMotion || 'no-preference' }), p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(srv.origin); await p.evaluate((x) => window.stage(x), o); await p.waitForTimeout(300);
  return { ctx, p, errs, at: await p.$$eval('#oot-stagemode .sc-box', (e) => e.map((x) => { const r = x.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })) };
}
/** Records the screen while fn runs: [{ t (ms, the phone's clock), s ("G.") }], one per change; v.raw has every picture. */
async function record(v, w, fn, together) {
  const cdp = await v.ctx.newCDPSession(v.p), fr = [];
  cdp.on('Page.screencastFrame', (f) => { fr.push([f.metadata.timestamp * 1000, f.data]); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  // A white block crosses the bottom of the screen once a second, run by the browser alone like the flashes. It keeps the
  // recording going (a picture is only sent when something changes), and its place says at what time each picture was drawn:
  // the recording can hand pictures over late, in the wrong order or twice, and that must not pass for a flash.
  await v.p.evaluate(() => { const d = document.createElement('div'), b = document.createElement('i'); d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:20px;background:#000;z-index:200000;overflow:hidden'; b.style.cssText = 'position:absolute;left:0;top:0;width:24px;height:20px;background:#fff;will-change:transform'; d.appendChild(b); document.body.appendChild(d);
    b.animate([{ transform: 'none' }, { transform: 'translateX(' + (innerWidth - 24) + 'px)' }], { duration: 1000, iterations: Infinity }).startTime = 0; });
  await cdp.send('Page.startScreencast', { format: 'png', maxWidth: 240, maxHeight: 240, everyNthFrame: 1 });
  await fn(cdp); await cdp.send('Page.stopScreencast');
  // Three clocks: the phone's (the pictures' stamps), the click's, and the page's timeline (the block's).
  const k3 = await v.p.evaluate(() => { const C = window.OOT_STAGE_CLICK, n = C.now ? C.now() : Date.now(); return { off: Date.now() - n, ep: n - performance.now() }; });
  if (together) await together();   // reading the pictures holds up the test: not while the other screen is still being recorded
  v.raw = fr.map(([t, d]) => {
    const im = pixels(Buffer.from(d, 'base64')), k = im.w / w, st = v.at.map(([x, y]) => look(im.at(x * k, y * k))).join('');
    let sum = 0, at = 0; for (let x = 0; x < im.w; x++) { const b = im.at(x, im.h - 2)[1]; if (b > 60) { sum += b; at += b * (x + 0.5); } }
    const phase = sum ? (at / sum / k - 12) / (w - 24) * 1000 : NaN, near = t - k3.off - k3.ep;   // where the page's timeline should be, about
    const drawn = near - ((((near - phase + 500) % 1000) + 1000) % 1000 - 500);
    return { t, s: st, own: drawn + k3.ep + k3.off };   // both on the phone's clock
  });
  v.late = v.raw.map((f) => f.t - f.own); v.swaps = v.raw.filter((f, i) => i && f.own < v.raw[i - 1].own - 12).length;
  const out = [];
  for (const f of v.raw.slice().sort((a, b) => a.own - b.own)) if (!out.length || out[out.length - 1].s !== f.s) out.push({ t: f.t, own: f.own, s: f.s });
  v.shots = fr.map((f) => f[0]); v.gap = Math.max(...fr.slice(1).map((f, i) => f[0] - fr[i][0])); v.fps = Math.round(fr.length / ((fr[fr.length - 1][0] - fr[0][0]) / 1000));
  return out;
}

const CASES = [
  { bpm: 120, ts: '4/4', w: 800, h: 1280, rate: 4 }, { bpm: 120, ts: '4/4', w: 1280, h: 800, rate: 6, skip: true }, { bpm: 180, ts: '4/4', w: 800, h: 1280, rate: 6 },
  { bpm: 60, ts: '4/4', w: 1280, h: 800, rate: 4, skip: true }, { bpm: 120, ts: '3/4', w: 1280, h: 800, rate: 6, skip: true }, { bpm: 120, ts: '5/4', w: 800, h: 1280, rate: 4, skip: true },
  { bpm: 60, ts: '6/8', w: 800, h: 1280, rate: 6 }, { bpm: 180, ts: '3/4', w: 1280, h: 800, rate: 4 }];
async function check(c) {
  const v = await open(c.w, c.h, { bpm: c.bpm, ts: c.ts, gap: 1.5, bars: 2, mode: c.mode || 'visual' });
  try { await judge(c, v); } finally { await v.ctx.close(); }   // a failed one left playing would slow the next
}
async function judge(c, v) {
  const { p } = v, beat = 60000 / c.bpm;
  const per = await p.evaluate((ts) => window.OOT_STAGE_CLICK.meter(ts).clicks, c.ts), secs = c.secs || Math.min(16, (per * 6 * beat) / 1000 + 1.5);
  let plan;
  const seen = await record(v, c.w, async (cdp) => {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: c.rate });
    await p.evaluate(() => { const hold = () => { const e = performance.now() + 300; while (performance.now() < e); setTimeout(hold, 120 + Math.random() * 500); }; setTimeout(hold, 200); });
    await p.locator('#oot-stagemode .sl-start').click();
    await p.evaluate(() => { const s = window.OOT_STAGE_MODE._state(); window.__start = s.clocks[s.i].origin() - (s.lyr.phase() === 'settle' ? s.lyr.state().count.clicks * s.lyr.state().count.beatMs : 0); });   // the cue bar's beat 1, less one bar: Start
    if (c.skip) { await p.waitForTimeout(beat * 0.2); await p.keyboard.press('PageDown'); }   // in Get ready: the cue bar starts on the click's next beat, often the right box
    await p.waitForTimeout(secs * 1000);
    plan = await p.evaluate(() => { const s = window.OOT_STAGE_MODE._state(), q = s.lyr.state(), k = s.clocks[s.i]; return { start: window.__start, end: window.OOT_STAGE_CLICK.now ? window.OOT_STAGE_CLICK.now() : Date.now(), cueAt: q.cueAt, songAt: q.songAt, beat: k.beatMs, log: (window.OOT_STAGE_CLICK.log || []).slice(), off: Date.now() - (window.OOT_STAGE_CLICK.now ? window.OOT_STAGE_CLICK.now() : Date.now()) }; });
  }, c.together);
  // The beats as planned: from Start, bars counted from Start until the cue bar, then from the cue bar.
  const list = [], from = plan.start;
  for (let i = 0; from + i * plan.beat < plan.end - plan.beat; i++) {
    const at = from + i * plan.beat, m = at + 1 < plan.cueAt ? i : Math.round((at - plan.cueAt) / plan.beat), down = m % per === 0, green = at > plan.songAt - per * plan.beat - 1 && at < plan.songAt - 1;
    const k = green ? (down ? 'g' : 'L') : down ? 'G' : 'B'; list.push({ at, s: i % 2 ? '.' + k : k + '.' });
  }
  const on = seen.filter((x) => x.s !== '..').map((x) => Object.assign(x, { t: x.t - plan.off }));
  const got = list.map((b) => on.find((x) => x.t > b.at - 60 && x.t < b.at + plan.beat * 0.5 + 40 && x.s === b.s));
  // A beat with no picture taken while its box was lit can't be judged: counted apart, and too many of them fail the test.
  const taken = v.shots.map((t) => t - plan.off), filmed = list.map((b) => taken.some((t) => t > b.at + 20 && t < b.at + plan.beat * 0.45 - 40));
  const miss = got.map((g, i) => (g || !filmed[i] ? null : i)).filter((x) => x != null), blind = got.filter((g, i) => !g && !filmed[i]).length;
  // Allowed once: Get ready skipped by the pedal while the page is stalled just before a beat; that box starts blue, then gold.
  const turned = (x) => c.skip && Math.abs(x.t - plan.cueAt) < plan.beat * 0.5 && list.some((b) => Math.abs(b.at - plan.cueAt) < 2 && (b.s[0] === '.') === (x.s[0] === '.'));
  const wrong = on.filter((x) => x.t < plan.end - plan.beat && !got.includes(x) && !turned(x));
  const late = got.filter(Boolean).map((x) => x.t - list[got.indexOf(x)].at).sort((a, b) => a - b);
  const say = c.ts + ' ' + c.bpm + ' BPM x' + c.rate + ': ' + got.filter(Boolean).length + ' of ' + list.length + ' beats seen, missed [' + miss + '], no picture of ' + blind + ', after the beat: median ' + Math.round(late[late.length >> 1]) + ' ms, worst ' + Math.round(late[late.length - 1]) + ' ms (recording: ' + v.fps + ' pictures a second, longest gap ' + Math.round(v.gap) + ' ms, pictures out of order ' + v.swaps + ', longest gap at beat ' + Math.round((v.shots[v.shots.findIndex((t, i) => i && t - v.shots[i - 1] === v.gap) - 1] - plan.off - from) / plan.beat) + ')';
  console.log('  ' + (c.w < c.h ? 'upright ' : 'sideways ') + (c.mode || '') + ' ' + say + (wrong.length ? ', out of turn ' + wrong.length : ''));
  // The same check in the order the pictures were handed over: a stray only there is the recording's, and each is listed.
  const handed = []; for (const f of v.raw) if (!handed.length || handed[handed.length - 1].s !== f.s) handed.push(f);
  handed.forEach((f, i) => { const same = i > 1 && handed.slice(Math.max(0, i - 3), i).find((y) => y.s === f.s && f.s !== '..' && f.t - y.t < plan.beat * 0.6); if (!same) return; const b = (t) => ((t - plan.off - from) / plan.beat).toFixed(3);
    console.log('  handed over twice: ' + handed.slice(Math.max(0, i - 3), i + 2).map((y) => y.s + ' given ' + b(y.t) + ' drawn ' + b(y.own)).join(', ')); });
  // Whatever is out of turn: every picture around it, with the time it was handed over and the time it was drawn (in beats),
  // and the clicks sounded near it on the sound's own clock. Dark between two flashes by the pictures' own times: the app did it.
  for (const x of wrong) {
    const b = (t) => ((t - from) / plan.beat).toFixed(2), n = Math.round((x.t - from) / plan.beat);
    console.log('  out of turn at beat ' + n + ' (planned ' + (list[n] || {}).s + '): ' + v.raw.filter((f) => Math.abs(f.t - plan.off - x.t) < 400).map((f) => f.s + ' given ' + b(f.t - plan.off) + ' drawn ' + b(f.own - plan.off)).join(', '));
    console.log('  sounds near it: ' + JSON.stringify(plan.log.filter((e) => Math.abs(e.at - x.t) < plan.beat * 1.5).map((e) => [e.type, e.n != null ? e.n : e.word, b(e.at), e.when])));
  }
  assert.deepEqual(wrong.map((x) => x.s + '@' + Math.round((x.t - from) / plan.beat * 100) / 100), [], 'no flash on the wrong side, in the wrong color or off the beat: ' + say);
  assert.ok(blind <= list.length * 0.05, 'the computer is too busy to judge, run it again: ' + say);
  assert.deepEqual(miss.filter((i) => i > 0), [], 'every beat after the first flashes: ' + say);   // the first may come as Start changes the whole screen
  assert.ok(late[late.length >> 1] < 60 && late[0] > -40, 'on the beat: ' + say);
  assert.deepEqual(v.errs, []);
}
for (const c of CASES) test('FL1: ' + c.ts + ' at ' + c.bpm + ' BPM, ' + (c.w < c.h ? 'upright' : 'sideways') + ', slowed ' + c.rate + ' times' + (c.skip ? ', Get ready skipped by pedal' : '') + ': every beat flashes and the sides take turns', { timeout: 90000 }, () => check(c));
// The song he saw it on, a minute at a time: 114 BPM, sound off and with the sound on as well.
for (const mode of ['visual', 'both']) test('FL3: 114 BPM for a minute, upright and sideways, click ' + mode, { timeout: 150000 }, async () => {
  let done = 0, go; const both = new Promise((ok) => { go = ok; }), together = () => { if (++done === 2) go(); return both; };
  const got = await Promise.allSettled([[800, 1280], [1280, 800]].map(([w, h]) => check({ bpm: 114, ts: '4/4', w, h, rate: 4, secs: 64, mode, together })));
  const bad = got.filter((x) => x.status === 'rejected'); if (bad.length) throw new Error(bad.map((x) => x.reason.message).join('\n'));
});

test('FL4: the pedal skips Get ready just before a beat: no box changes color halfway through its flash', { timeout: 90000 }, async () => {
  for (const ms of [20, 60, 110]) {
    const v = await open(1280, 800, { bpm: 114, bars: 1, settle: 2, gap: 2 }), { p } = v;
    try {
      const seen = await record(v, 1280, async () => {
        await p.click('#oot-stagemode .sl-start');
        await p.evaluate((d) => new Promise((ok) => { const s = window.OOT_STAGE_MODE._state(), k = s.clocks[s.i], C = window.OOT_STAGE_CLICK, n = () => (C.now ? C.now() : Date.now()), at = k.origin() + 3 * k.beatMs - d;
          const f = () => { if (n() < at) return setTimeout(f, 1); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true })); ok(); }; f(); }), ms);
        await p.waitForTimeout(2600);
      });
      const q = seen.map((x) => x.s).join(' '); console.log('  ' + ms + ' ms before a beat: ' + q);
      assert.ok(v.gap < 200, 'the computer is too busy to judge: ' + v.gap); assert.match(q, /G|g/);
      assert.ok(!/(^| )(B\. G\.|\.B \.G|G\. B\.|\.G \.B)( |$)/.test(q), ms + ' ms before: a flash changed color: ' + q);
    } finally { await v.ctx.close(); }
  }
});

test('FL2: Stop stops the flashes; Audio and Off show none; the accent off is blue on every beat; less motion still flashes', { timeout: 90000 }, async () => {
  for (const reduced of ['no-preference', 'reduce']) {
    const v = await open(800, 1280, { bpm: 120, bars: 1, settle: 0, gap: 2 }, reduced), { p } = v;
    await p.evaluate(() => window.OOT_STAGE_CLICK.setPrefs({ accent: false }));
    let stopped = 0;
    const seen = await record(v, 800, async () => {
      await p.click('#oot-stagemode .sl-start'); await p.waitForTimeout(4000);
      await p.keyboard.press('End'); await p.waitForTimeout(150); stopped = await p.evaluate(() => Date.now()); await p.waitForTimeout(1500);
    });
    const on = seen.filter((x) => x.s !== '..').map((x) => x.s).join(' ');
    assert.match(on, /^(B\. )?\.B B\. \.B L\. \.L L\. \.L G?B?/, 'the accent off'); assert.ok(!/G|g/.test(on), 'no gold: ' + on);
    assert.equal(seen.filter((x) => x.s !== '..' && x.t > stopped).length, 0, 'stopped');
    for (const mode of ['audio', 'off']) {
      await p.evaluate((m) => window.OOT_STAGE_CLICK.setPrefs({ mode: m }), mode);
      await p.click('#oot-stagemode .sl-again, #oot-stagemode .sl-start'); await p.waitForTimeout(700);
      assert.equal(await p.locator('#oot-stagemode .sc-box:visible').count(), 0, mode + ': no boxes');
      await p.keyboard.press('End');
    }
    assert.deepEqual(v.errs, []); await v.ctx.close();
  }
});
