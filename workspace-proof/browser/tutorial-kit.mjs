// Shared by the lesson recorders (TUT2–TUT8): one way to drive a lesson at the pace of its narration, outline each
// control as it is named, check every quoted label against the screen, and cut the clip in the format of the approved
// lessons (412×770 phone recorded at 2×, a caption band under the phone with burned-in captions, a .vtt, Voice A).
//
// OOT_RECORD_TUTORIAL=1 records; OOT_TUTORIAL_NARRATION_ROOT=<dir> holds each lesson's narration (<dir>/<slug>/, made by
// tools/tutorials/narrate.py). The finished clip goes to docs/.../samples/tutorials/<slug>/ and, for the app, tutorials/.
//
// Shortcuts the recorders take (named, per CLAUDE.md): the emulator test build stands in for staging and the phones are
// emulated; setup that isn't the lesson happens off camera through the app's own screens; links are handed from one
// phone to the other by the test; YouTube is answered by the test with fictional recordings (page.route) and its search
// key injected as a deploy configures it; footage only (never in the plain run): tap rings, a gold outline drawn with
// page.evaluate, name labels added in the cut, and a stand-in navigator.share so the Share button a Galaxy shows appears.
import { performLessonTap, pointerStyle } from './tutorial-action.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { REPO_ROOT } from './test-app-server.mjs';

export const RECORD = process.env.OOT_RECORD_TUTORIAL === '1';
export const W = 824, H = 1540, BAND_H = 250;
export const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
export const flat = (s) => String(s).replace(/\s+/g, ' ').trim();
const SAMPLES = path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials');

/** A lesson's script, narration timings and video folder. */
export function lesson(slug) {
  const OUT = path.join(SAMPLES, slug);
  const SCRIPT = JSON.parse(fs.readFileSync(path.join(OUT, 'script.json'), 'utf8'));
  const root = process.env.OOT_TUTORIAL_NARRATION_ROOT || '';
  const NARR = root ? path.join(root, slug) : '';
  const DURS = NARR && fs.existsSync(path.join(NARR, 'durations.json')) ? JSON.parse(fs.readFileSync(path.join(NARR, 'durations.json'), 'utf8')) : {};
  const VOICES = Object.keys(DURS);
  const LINE = Object.fromEntries(SCRIPT.lines.map((l) => [l.id, l]));
  // How long a line holds the screen: its narration, or reading speed (2.6 words a second) without narration.
  const dur = (id) => Math.max(0, ...VOICES.map(v => DURS[v][id] || 0)) || LINE[id].text.split(/\s+/).length / 2.6;
  const VID = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-tut-' + slug + '-'));
  const VCTX = RECORD ? Object.assign({}, CTX, { recordVideo: { dir: VID, size: { width: W / 2, height: H / 2 } } }) : CTX;
  return { slug, OUT, SCRIPT, NARR, VOICES, LINE, dur, VID, VCTX };
}

export const FOOTAGE = `addEventListener('pointerdown', function (e) {
  var d = document.createElement('div');
  d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + (e.clientX - 26) + 'px;top:' + (e.clientY - 26) + 'px;width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.35);border:3px solid rgba(255,215,94,.95);transition:transform .6s ease-out,opacity .6s ease-out;';
  (document.body || document.documentElement).appendChild(d);
  setTimeout(function () { d.style.transform = 'scale(1.7)'; d.style.opacity = '0'; }, 150);
  setTimeout(function () { d.remove(); }, 900);
}, true);
if (!navigator.share) navigator.share = function () { return Promise.resolve(); };
document.addEventListener('DOMContentLoaded', function () {
  var st = document.createElement('style');
  st.textContent = '@keyframes __tick{from{transform:translateX(0)}to{transform:translateX(-2px)}}@keyframes __pulse{0%,100%{box-shadow:0 0 0 3px rgba(255,215,94,.95),0 0 0 9px rgba(255,215,94,.25)}50%{box-shadow:0 0 0 3px rgba(255,215,94,.95),0 0 0 15px rgba(255,215,94,.08)}}';
  st.textContent += ${JSON.stringify(pointerStyle)};
  document.head.appendChild(st);
  var k = document.createElement('div'); k.style.cssText = 'position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:.02;z-index:2147483647;pointer-events:none;animation:__tick 1s steps(10) infinite'; document.body.appendChild(k);
});
window.__spot = function (r) {
  var s = document.getElementById('__spot');
  if (!r) { if (s) s.remove(); return; }
  if (!s) { s = document.createElement('div'); s.id = '__spot'; (document.body || document.documentElement).appendChild(s); }
  s.toggleAttribute('data-below', r.y < 23);
  s.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border-radius:12px;animation:__pulse 1s ease-in-out infinite;left:' + (r.x - 5) + 'px;top:' + (r.y - 5) + 'px;width:' + (r.width + 10) + 'px;height:' + (r.height + 10) + 'px';
};`;

const thumb = (title, hue) => `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},70%,28%)"/><stop offset="1" stop-color="hsl(${hue + 40},70%,14%)"/></linearGradient></defs><rect width="320" height="180" fill="url(#g)"/><circle cx="160" cy="80" r="34" fill="none" stroke="#ffd75e" stroke-width="4"/><path d="M150 64 L176 80 L150 96 Z" fill="#ffd75e"/><text x="160" y="150" font-family="sans-serif" font-size="18" fill="#fff" text-anchor="middle">${title}</text></svg>`;
/** YouTube answered by the test: `catalogue` maps a search (regex source) to recordings {id, yt, channel, len, hue}; any
 *  other search gets one fictional live recording with a length of its own. */
export async function fakeYouTube(ctx, catalogue = []) {
  const vids = {};
  for (const c of catalogue) for (const v of c.list) vids[v.id] = v;
  await ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'test-key'; });
  const other = (q) => { let h = 7; for (const ch of q) h = (h * 31 + ch.charCodeAt(0)) % 1e9; const id = ('Fx' + h.toString(36) + 'xxxxxxxxx').slice(0, 11); vids[id] = { id, yt: q + ' (Live)', channel: 'Live Sessions', len: `PT${3 + (h % 2)}M${String(5 + (h % 50)).padStart(2, '0')}S`, hue: h % 360 }; return [vids[id]]; };
  await ctx.route('https://www.googleapis.com/youtube/v3/search**', (route) => {
    const q = new URL(route.request().url()).searchParams.get('q') || '';
    const hit = catalogue.find((c) => new RegExp(c.match, 'i').test(q));
    const list = hit ? hit.list : other(q);
    route.fulfill({ json: { kind: 'youtube#searchListResponse', items: list.map((v) => ({ id: { kind: 'youtube#video', videoId: v.id }, snippet: { title: v.yt, channelTitle: v.channel, thumbnails: { medium: { url: `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg` } } } })) } });
  });
  await ctx.route('https://www.googleapis.com/youtube/v3/videos**', (route) => { const ids = (new URL(route.request().url()).searchParams.get('id') || '').split(','); route.fulfill({ json: { items: ids.filter((i) => vids[i]).map((i) => ({ id: i, contentDetails: { duration: vids[i].len } })) } }); });
  await ctx.route('https://www.youtube.com/oembed**', (route) => { const m = /v=([A-Za-z0-9_-]{11})/.exec(new URL(route.request().url()).searchParams.get('url') || ''); const v = m && vids[m[1]]; return v ? route.fulfill({ json: { title: v.yt, author_name: v.channel, thumbnail_url: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`, type: 'video' } }) : route.fulfill({ status: 404, body: 'Not Found' }); });
  await ctx.route('https://i.ytimg.com/**', (route) => { const m = /vi\/([^/]+)\//.exec(route.request().url()); const v = m && vids[m[1]]; return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: thumb(v ? (v.label || v.yt.slice(0, 26)) : 'Live', v ? (v.hue || 210) : 210) }); });
}

/** The narration-paced driver for one lesson: say a line, outline and tap what it names, let the result sit. */
export function recorder(L) {
  const { LINE, dur } = L;
  const cues = [], segs = [];
  let cur = null;
  const at = (s) => (Date.now() - s.t0) / 1000;
  const say = (s, id) => { assert.ok(LINE[id], 'script has line ' + id); cur = { id, s, t: at(s) }; cues.push({ id, who: LINE[id].who, t: cur.t }); };
  const until = async (frac = 1, pad = 0.5) => { if (!RECORD) return; const left = cur.t + dur(cur.id) * frac + (frac === 1 ? pad : 0) - at(cur.s); if (left > 0) await cur.s.page.waitForTimeout(left * 1000); };
  const SEEN = 0.45;   // after a tap's result, the new screen holds still this long
  /** The label a line quotes must be the control's own words (a leading icon or "+" aside; letter case is styling). */
  const sameLabel = async (s, sel, label) => {
    assert.ok(LINE[cur.id].text.includes(label), `line "${cur.id}" says "${label}"`);
    const loc = typeof sel === 'string' ? s.page.locator(sel).first() : sel;
    const shown = flat(await loc.innerText()).replace(/^[^\p{L}\p{N}]+/u, '').replace(/[^\p{L}\p{N}…)]+$/u, '');
    assert.equal(shown.toLowerCase(), label.toLowerCase(), `the control reads "${label}"`);
  };
  const spot = async (s, loc) => {
    if (!RECORD) return;
    for (let k = 0; ; k++) {
      try { await loc.scrollIntoViewIfNeeded({ timeout: 3000 }); await s.page.evaluate((x) => window.__spot(x), await loc.boundingBox({ timeout: 3000 })); return; }
      catch (e) { if (k === 2) throw e; await s.page.waitForTimeout(400); }
    }
  };
  const unspot = async (s) => { if (RECORD) await s.page.evaluate(() => window.__spot(null)); };
  /** Outline, then tap after the spoken line. `labelSel` is where the words are, when not the control itself. */
  const tap = async (s, sel, label, frac = 0.85, labelSel) => {
    const el = typeof sel === 'string' ? s.page.locator(sel).first() : sel;
    await el.waitFor({ state: 'visible', timeout: 15000 });
    if (label) await sameLabel(s, labelSel || el, label);
    if (RECORD) await performLessonTap(s.page, el, () => until(1, 0));
    else await el.click();
  };
  /** A tap the line doesn't name (a ⋮, a row): a short outline so the eye can follow. */
  const quick = async (s, loc) => { await loc.waitFor({ state: 'visible', timeout: 15000 }); if (RECORD) await performLessonTap(s.page, loc, () => until(1, 0)); else await loc.click(); };
  /** Point at something the line talks about without tapping it. */
  const show = async (s, loc, frac = 0.7) => { await loc.waitFor({ state: 'visible', timeout: 15000 }); if (RECORD) { await spot(s, loc); await until(1, 0); await s.page.waitForTimeout(400); await unspot(s); } };
  const settle = async () => { await until(1, 0); if (RECORD) await cur.s.page.waitForTimeout(SEEN * 1000); };
  const hold = (s, ms) => (RECORD ? s.page.waitForTimeout(ms) : Promise.resolve());
  const type = (s, sel, text) => (typeof sel === 'string' ? s.page.locator(sel) : sel).pressSequentially(text, { delay: RECORD ? 70 : 0 });
  const seg = { start: (s, who) => ({ who, s: at(s) - 0.5 }), end: (g, s) => { g.e = at(s); segs.push(g); } };
  /** Every quoted label in the script was said by a line that tapped it (checked by sameLabel as it ran). */
  const allQuotedChecked = () => { for (const l of L.SCRIPT.lines) for (const t of l.taps || []) assert.ok(l.text.includes(t), l.id + ' quotes ' + t); };
  return { at, say, until, sameLabel, spot, unspot, tap, quick, show, settle, hold, type, seg, cues, segs, allQuotedChecked };
}

// ── Cutting the clip (footage only): phone segments in story order, a name label when the phone changes, a closing
//    card, captions burned into the band under the phone and written as .vtt, Voice A narration mixed in. ─────────────
const FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf';
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const vtt = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x.toFixed(3).padStart(6, '0')}`; };
const ass = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${x.toFixed(2).padStart(5, '0')}`; };
const assEsc = (t) => t.replace(/\n/g, '\\N');
/** Card text in lines of at most `n` characters (the card's 50px font fits about 28 across the phone). */
const wrap = (s, n) => s.split(' ').reduce((ls, w) => { const l = ls[ls.length - 1]; if (l && (l + ' ' + w).length <= n) ls[ls.length - 1] = l + ' ' + w; else ls.push(w); return ls; }, []).join('\n');

export function cut(L, src, cues, plan) {
  const { OUT, SCRIPT, LINE, dur, VID, VOICES, NARR, slug } = L;
  fs.mkdirSync(OUT, { recursive: true });
  let off = 0;
  plan.forEach((g, i) => {
    g.name = 's' + i + '.mp4'; g.off = off;
    if (g.card) {
      g.len = dur(g.card) + 1.1;
      const txt = path.join(VID, g.card + '.txt'); fs.writeFileSync(txt, wrap(LINE[g.card].text, 26));
      ff(['-f', 'lavfi', '-i', `color=c=0x0a1020:s=${W}x${H + BAND_H}:r=30:d=${g.len}`, '-vf', `drawtext=fontfile=${FONT}:textfile=${txt}:fontcolor=0xffd75e:fontsize=50:line_spacing=18:x=(w-text_w)/2:y=(${H}-text_h)/2,fade=t=in:st=0:d=0.3,fade=t=out:st=${g.len - 0.3}:d=0.3`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(VID, g.name)]);
    } else {
      g.s = Math.max(0, g.s); g.len = g.e - g.s;
      const prev = plan.slice(0, i).reverse().find((x) => !x.card);
      let label = '';
      if (SCRIPT.labels && SCRIPT.labels[g.who] && (!prev || prev.who !== g.who)) {
        const lf = path.join(VID, 'label' + i + '.txt'); fs.writeFileSync(lf, SCRIPT.labels[g.who]);
        label = `,drawtext=fontfile=${FONT}:textfile=${lf}:fontcolor=0xffd75e:fontsize=40:box=1:boxcolor=0x0a1020@0.9:boxborderw=22:x=(w-text_w)/2:y=170:alpha='if(lt(t,0.2),t/0.2,if(lt(t,2.2),1,max(0,(2.5-t)/0.3)))'`;
        g.label = SCRIPT.labels[g.who];
      }
      ff(['-ss', String(g.s), '-to', String(g.e), '-i', src[g.who], '-an', '-vf', `scale=${W}:${H}:flags=lanczos,fps=30,pad=${W}:${H + BAND_H}:0:0:0x0a1020${label}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(VID, g.name)]);
      // A section past the end of its phone's recording comes out empty: stop rather than publish a lesson missing it.
      const got = Number(String(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path.join(VID, g.name)])).trim());
      assert.ok(got > g.len - 1, `${g.who}'s section ${i} (${g.s.toFixed(1)}–${g.e.toFixed(1)} s) is ${got || 0} s long: the phone's recording doesn't reach it`);
    }
    off += g.len;
  });
  fs.writeFileSync(path.join(VID, 'list.txt'), plan.map((x) => `file '${x.name}'`).join('\n'));
  const silent = path.join(VID, 'silent.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', path.join(VID, 'list.txt'), '-c', 'copy', silent]);
  const timed = [];
  for (const c of cues) { const g = plan.find((x) => !x.card && x.who === c.who && c.t >= x.s && c.t < x.e); if (g) timed.push({ id: c.id, at: g.off + (c.t - g.s) }); }
  for (const g of plan) if (g.card) timed.push({ id: g.card, at: g.off + 0.3 });
  timed.sort((a, b) => a.at - b.at);
  timed.forEach((c, i) => { c.end = Math.min(i + 1 < timed.length ? timed[i + 1].at - 0.05 : off, c.at + dur(c.id) + 0.8); });
  fs.writeFileSync(path.join(OUT, slug + '.vtt'), 'WEBVTT\n\n' + timed.map((c) => `${vtt(c.at)} --> ${vtt(c.end)}\n${LINE[c.id].text}\n`).join('\n'));
  const assFile = path.join(VID, 'cap.ass');
  fs.writeFileSync(assFile, `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H + BAND_H}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Cap,Inter,36,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,2,40,40,${Math.round(BAND_H / 2 - 40)},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` + timed.filter((c) => LINE[c.id].who !== 'card').map((c) => `Dialogue: 0,${ass(c.at)},${ass(c.end)},Cap,,0,0,0,,${assEsc(LINE[c.id].text)}`).join('\n') + '\n');
  const base = path.join(OUT, slug);
  const captioned = VOICES.length ? path.join(VID, 'captioned.mp4') : base + '-captions-only.mp4';
  ff(['-i', silent, '-vf', `ass=${assFile}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', captioned]);
  for (const v of VOICES.slice(0, 1)) {
    const ins = [], parts = [];
    timed.forEach((c, i) => { ins.push('-i', path.join(NARR, v, c.id + '.wav')); const ms = Math.round(c.at * 1000); parts.push(`[${i + 1}:a]adelay=${ms}|${ms},aresample=44100[a${i}]`); });
    const mix = parts.join(';') + ';' + timed.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${timed.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100,apad[a]`;
    ff(['-i', captioned, ...ins, '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', base + '.mp4']);
    // The app plays the lesson from tutorials/ (published with the app).
    fs.copyFileSync(base + '.mp4', path.join(REPO_ROOT, 'tutorials', slug + '.mp4'));
    fs.copyFileSync(base + '.vtt', path.join(REPO_ROOT, 'tutorials', slug + '.vtt'));
  }
  fs.writeFileSync(path.join(OUT, slug + '.json'), JSON.stringify({ seconds: Math.round(off * 10) / 10, voices: VOICES, cues: timed, segments: plan.map((g) => ({ card: g.card, who: g.who, label: g.label, off: Math.round(g.off * 10) / 10, len: Math.round(g.len * 10) / 10 })) }, null, 1));
}
