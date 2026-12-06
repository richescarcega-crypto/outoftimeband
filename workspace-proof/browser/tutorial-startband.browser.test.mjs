// Browser story TUT1: the onboarding pilot "Start your band and invite your first musician", as a person does it.
// Pat (a demo leader already in one fictional band) starts on the band bar's Bands, creates Harbor Street Band,
// opens Mates, invites a musician; on Sam's own phone Sam opens the link, makes an account and joins; back on
// Pat's phone, Mates shows Sam. Every step is a tap a person makes; the test also checks what each screen says.
//
// OOT_RECORD_TUTORIAL=1 records it at the pace of its narration (docs/.../samples/tutorials/start-your-band/
// script.json) and cuts three versions of the same clip: captions only, and two Kokoro voices (narration made
// locally by tools/tutorials/narrate.py; pass its out dir as OOT_TUTORIAL_NARRATION). Captions are burned into a
// band below the phone (they never cover the app) and also written as .vtt.
//
// Shortcuts (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for staging; phones are emulated with Playwright (412×770);
//   - Pat's demo account and first band are made through the app's own sign-up off camera (the cut starts on Home);
//   - the invitation link is handed from one phone to the other by the test (a person would text it);
//   - footage only, never in the plain test run: a ring where each tap lands and a gold outline on the control about
//     to be tapped (drawn by an init script and page.evaluate), the invitation link blurred by a stylesheet, and a
//     stand-in navigator.share so the Share button a Galaxy shows also appears here (it is never tapped).
import { performLessonTap, pointerStyle } from './tutorial-action.mjs';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, startWatchedPage, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const RECORD = process.env.OOT_RECORD_TUTORIAL === '1';
const OUT = path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'tutorials', 'start-your-band');
const SCRIPT = JSON.parse(fs.readFileSync(path.join(OUT, 'script.json'), 'utf8'));
const NARR = process.env.OOT_TUTORIAL_NARRATION || '';
const DURS = NARR && fs.existsSync(path.join(NARR, 'durations.json')) ? JSON.parse(fs.readFileSync(path.join(NARR, 'durations.json'), 'utf8')) : {};
const VOICES = Object.keys(DURS);
const LINE = Object.fromEntries(SCRIPT.lines.map((l) => [l.id, l]));
// How long a line holds the screen: the longer voice, or reading speed (2.6 words a second) without narration.
const dur = (id) => Math.max(0, ...VOICES.map(v => DURS[v][id] || 0)) || LINE[id].text.split(/\s+/).length / 2.6;
const VID = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-tutvid-'));
const W = 824, H = 1540, BAND_H = 250;   // the phone (recorded at its 412×770 screen size, scaled 2×) and the caption band below it
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const VCTX = RECORD ? Object.assign({}, CTX, { recordVideo: { dir: VID, size: { width: W / 2, height: H / 2 } } }) : CTX;
const FOOTAGE = `addEventListener('pointerdown', function (e) {
  var d = document.createElement('div');
  d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;left:' + (e.clientX - 26) + 'px;top:' + (e.clientY - 26) + 'px;width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.35);border:3px solid rgba(255,215,94,.95);transition:transform .6s ease-out,opacity .6s ease-out;';
  (document.body || document.documentElement).appendChild(d);
  setTimeout(function () { d.style.transform = 'scale(1.7)'; d.style.opacity = '0'; }, 150);
  setTimeout(function () { d.remove(); }, 900);
}, true);
if (!navigator.share) navigator.share = function () { return Promise.resolve(); };
document.addEventListener('DOMContentLoaded', function () {
  var st = document.createElement('style');
  st.textContent = '@keyframes __tick{from{transform:translateX(0)}to{transform:translateX(-2px)}}@keyframes __pulse{0%,100%{box-shadow:0 0 0 3px rgba(255,215,94,.95),0 0 0 9px rgba(255,215,94,.25)}50%{box-shadow:0 0 0 3px rgba(255,215,94,.95),0 0 0 15px rgba(255,215,94,.08)}}#oot-invite .inv-link{filter:blur(7px)}';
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

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

async function phone(label) {
  const s = await startWatchedPage(label, ['Out of Time', 'Jim Loughrie'], server.origin, Object.assign({ permissions: ['clipboard-read', 'clipboard-write'] }, VCTX));
  if (RECORD) await s.page.addInitScript(FOOTAGE);
  s.t0 = Date.now();
  return s;
}

test('TUT1 start your band and invite your first musician: Bands → Create another band → Mates → Invite → (Sam) open the link, make an account, Join → Pat\'s Mates shows Sam', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await phone('TUT-pat'), sam = await phone('TUT-sam');
  const page = pat.page, sp = sam.page;
  const at = (s) => (Date.now() - s.t0) / 1000;
  const cues = [];   // {id, who, t (seconds into that phone's recording)}
  const cuts = {};
  let cur = null;
  const say = (s, id) => { cur = { id, s, t: at(s) }; cues.push({ id, who: LINE[id].who, t: cur.t }); };
  const until = async (frac = 1, pad = 0.5) => { if (!RECORD) return; const left = cur.t + dur(cur.id) * frac + (frac === 1 ? pad : 0) - at(cur.s); if (left > 0) await cur.s.page.waitForTimeout(left * 1000); };
  const SEEN = 0.45;   // footage: after a tap, the new screen holds this long (and the line has finished) before the next line
  /** The label a line quotes must be the control's own words, exactly (a leading icon or "+" aside). */
  const sameLabel = async (s, sel, label) => {
    assert.ok(LINE[cur.id].text.includes(label), `line "${cur.id}" says "${label}"`);
    const shown = (await s.page.locator(sel).first().innerText()).replace(/\s+/g, ' ').trim().replace(/^[^\p{L}\p{N}]+/u, '');   // a leading icon or "+" is not read out
    assert.equal(shown, label, `the button reads exactly "${label}"`);
  };
  /** Footage: outline the control while the line names it, then tap it after the spoken line. A plain run just taps. */
  const tap = async (s, sel, label, frac = 0.85) => {
    const el = s.page.locator(sel).first();
    await el.waitFor({ state: 'visible', timeout: 15000 });
    await sameLabel(s, sel, label);
    if (RECORD) await performLessonTap(s.page, el, () => until(1, 0));
    else await el.click();
  };
  /** After a tap's result is on screen: let the line finish, then hold the new screen still. */
  const settle = async () => { await until(1, 0); if (RECORD) await cur.s.page.waitForTimeout(SEEN * 1000); };
  const type = (s, sel, text) => s.page.locator(sel).pressSequentially(text, { delay: RECORD ? 85 : 0 });

  // Off camera: Pat's demo account and first band, through the app's own sign-up.
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Fictional Demo Band');
  await page.waitForSelector('#oot-band-bar .bb-switch');
  if (RECORD) await page.waitForTimeout(1200);

  // 1. Bands → Create another band → name → Create my band.
  cuts.aStart = at(pat) - 0.8;
  say(pat, 'bands'); await tap(pat, '#oot-band-bar .bb-switch', 'Bands');
  await J.waitOnb(page, 'choose-band');
  assert.match(await page.innerText('#oot-onboard'), /Choose a band\s+You're in 1 band\.\s+Fictional Demo Band\s+Owner/);
  await settle();
  say(pat, 'another'); await tap(pat, '#oot-onboard .onb-new', 'Create another band', 0.8);
  await J.waitOnb(page, 'create-band');
  await settle();
  say(pat, 'name');
  await page.locator('#oot-onboard .onb-band-name').click();
  await type(pat, '#oot-onboard .onb-band-name', SCRIPT.band);
  await tap(pat, '#oot-onboard .onb-create-band', 'Create my band', 0.95);
  await J.waitOnb(page, 'none');
  await J.homeShows(page, SCRIPT.band);
  await settle();
  say(pat, 'home');
  for (const t of ['#tb-home', '#tb-cal', '#tb-band', '#tb-chat']) assert.ok(await page.isVisible(t), t + ' is along the bottom');
  await settle();

  // 2. Mates → Invite a musician → who it's for → Create invitation link.
  say(pat, 'mates'); await tap(pat, '#tb-band', 'Mates', 0.7);
  await page.waitForSelector('#oot-mates-invite .oot-invite-btn');
  await settle();
  say(pat, 'invite');
  assert.match(await page.innerText('#ml'), /Pat Rivera/);
  await tap(pat, '#oot-mates-invite .oot-invite-btn', 'Invite a musician', 0.85);
  await page.waitForSelector('#oot-invite .inv-create');
  await settle();
  say(pat, 'create');
  await page.locator('#oot-invite .inv-for').click();
  await type(pat, '#oot-invite .inv-for', 'Sam (bass)');
  await tap(pat, '#oot-invite .inv-create', 'Create invitation link', 0.95);
  await page.waitForSelector('#oot-invite .inv-link');
  await settle();
  say(pat, 'send');
  const link = await page.inputValue('#oot-invite .inv-link');
  assert.match(await page.innerText('#oot-invite'), /Pending · for Sam \(bass\)/);
  // Share… appears where the phone can share (a Galaxy; the footage's stand-in). Headless Chromium can't, so the plain run checks it only when shown.
  if (await page.locator('#oot-invite .inv-share').count()) await sameLabel(pat, '#oot-invite .inv-share', 'Share…');
  await sameLabel(pat, '#oot-invite .inv-copy', 'Copy link');
  if (RECORD) {
    // Footage: outline Share… while it's named, then Copy link (neither is tapped: the test hands the link to Sam's phone).
    await page.evaluate(() => window.__spot(document.querySelector('#oot-invite .inv-share').getBoundingClientRect()));
    await until(0.3, 0);
    await page.evaluate(() => window.__spot(document.querySelector('#oot-invite .inv-copy').getBoundingClientRect()));
    await until(0.6, 0);
    await page.evaluate(() => window.__spot(document.querySelector('#oot-invite .inv-link').getBoundingClientRect()));
  }
  await settle();
  if (RECORD) await page.evaluate(() => window.__spot(null));
  cuts.aEnd = at(pat);
  await page.click('#oot-invite .inv-close');

  // 3. Sam's phone: the link → Create an account and join → Create account → Join band.
  await sp.goto(link);
  await J.waitOnb(sp, 'invite');
  if (RECORD) await sp.waitForTimeout(800);
  cuts.bStart = at(sam) - 0.5;
  say(sam, 'open');
  assert.match(await sp.innerText('#oot-onboard'), new RegExp("You're invited to join " + SCRIPT.band));
  await settle();
  say(sam, 'account'); await tap(sam, '#oot-onboard .onb-go-create', 'Create an account and join', 0.85);
  await J.waitOnb(sp, 'create-account');
  await settle();
  say(sam, 'form');
  await type(sam, '#oot-onboard .onb-name', 'Sam Okafor');
  await type(sam, '#oot-onboard .onb-email', 'sam@example.test');
  await type(sam, '#oot-onboard .onb-password', PW);
  await tap(sam, '#oot-onboard .onb-submit', 'Create account', 0.95);
  await J.waitOnb(sp, 'join');
  await settle();
  say(sam, 'join'); await tap(sam, '#oot-onboard .onb-join', 'Join band', 0.8);
  await J.waitOnb(sp, 'none');
  await J.homeShows(sp, SCRIPT.band);
  await settle();
  say(sam, 'in');
  await settle();
  cuts.bEnd = at(sam);

  // 4. Back on Pat's phone: Mates shows Sam.
  await page.waitForFunction(() => /Sam Okafor/.test(document.getElementById('ml').innerText), null, { timeout: 20000 });
  if (RECORD) await page.waitForTimeout(500);
  cuts.cStart = at(pat) - 0.4;
  say(pat, 'roster');
  if (RECORD) { const row = page.locator('#ml', { hasText: 'Sam Okafor' }).locator('text=Sam Okafor').first(); await row.scrollIntoViewIfNeeded(); await page.evaluate((x) => window.__spot(x), await row.boundingBox()); }
  await settle();
  if (RECORD) await page.waitForTimeout(500);
  cuts.cEnd = at(pat);
  for (const t of ['#tb-home', '#tb-cal', '#tb-band', '#tb-chat']) assert.ok(await page.isVisible(t), 'the leader ends on the roster with the tabs visible');
  // Every label the script quotes was checked against the screen.
  for (const l of SCRIPT.lines) for (const t of l.taps || []) assert.ok(l.text.includes(t), l.id + ' quotes ' + t);

  assert.deepEqual(await page.evaluate(() => window.__forbiddenSeen.slice()), [], 'nothing of another band');
  assert.deepEqual(pageErrors, [], 'no page errors');
  const vp = RECORD ? await page.video().path() : null, vs = RECORD ? await sp.video().path() : null;
  await pat.ctx.close(); await sam.ctx.close();
  if (RECORD) cut(vp, vs, cues, cuts);
});

// ── Cutting the clip (footage only) ─────────────────────────────────────────────────────────────────────────────
const FONT = '/usr/share/fonts/opentype/inter/Inter-Bold.otf';
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const ts = (s, sep = '.') => { const m = Math.floor(s / 60), x = s - m * 60; return `${m}:${x.toFixed(2).padStart(5, '0')}`.replace('.', sep); };
const vtt = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x.toFixed(3).padStart(6, '0')}`; };
const ass = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60; return `${h}:${String(m).padStart(2, '0')}:${x.toFixed(2).padStart(5, '0')}`; };

function cut(vp, vs, cues, cuts) {
  fs.mkdirSync(OUT, { recursive: true });
  const segs = [];
  const clip = (src, s, e, name) => { ff(['-ss', String(Math.max(0, s)), '-to', String(e), '-i', src, '-an', '-vf', `scale=${W}:${H}:flags=lanczos,fps=30,pad=${W}:${H + BAND_H}:0:0:0x0a1020`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(VID, name)]); segs.push({ name, len: e - Math.max(0, s), s: Math.max(0, s) }); };
  const card = (id, name) => {
    const len = dur(id) + 0.9;
    const txt = path.join(VID, id + '.txt'); fs.writeFileSync(txt, LINE[id].text);
    ff(['-f', 'lavfi', '-i', `color=c=0x0a1020:s=${W}x${H + BAND_H}:r=30:d=${len}`, '-vf', `drawtext=fontfile=${FONT}:textfile=${txt}:fontcolor=0xffd75e:fontsize=50:x=(w-text_w)/2:y=(${H}-text_h)/2,fade=t=in:st=0:d=0.3,fade=t=out:st=${len - 0.3}:d=0.3`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', path.join(VID, name)]);
    segs.push({ name, len, card: id });
  };
  clip(vp, cuts.aStart, cuts.aEnd, 'a.mp4'); card('card1', 'k1.mp4'); clip(vs, cuts.bStart, cuts.bEnd, 'b.mp4'); card('card2', 'k2.mp4'); clip(vp, cuts.cStart, cuts.cEnd, 'c.mp4');
  fs.writeFileSync(path.join(VID, 'list.txt'), segs.map((x) => `file '${x.name}'`).join('\n'));
  const silent = path.join(VID, 'silent.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', path.join(VID, 'list.txt'), '-c', 'copy', silent]);
  // Each line on the final timeline: phone cues from their own recording, cards at their start.
  let off = 0; const timed = [];
  segs.forEach((g) => { g.off = off; off += g.len; });
  const segOf = (c) => (c.who === 'sam' ? segs[2] : c.t >= cuts.cStart ? segs[4] : segs[0]);
  for (const c of cues) {
    const g = segOf(c);
    timed.push({ id: c.id, at: g.off + (c.t - g.s) });
  }
  for (const k of ['card1', 'card2']) timed.push({ id: k, at: segs.find((g) => g.card === k).off + 0.3 });
  timed.sort((a, b) => a.at - b.at);
  timed.forEach((c, i) => { c.end = Math.min(i + 1 < timed.length ? timed[i + 1].at - 0.05 : off, c.at + dur(c.id) + 0.8); });
  // Captions: .vtt beside the clip, and burned into the band under the phone.
  fs.writeFileSync(path.join(OUT, 'start-your-band.vtt'), 'WEBVTT\n\n' + timed.map((c) => `${vtt(c.at)} --> ${vtt(c.end)}\n${LINE[c.id].text}\n`).join('\n'));
  const assFile = path.join(VID, 'cap.ass');
  fs.writeFileSync(assFile, `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H + BAND_H}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Cap,Inter,36,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,2,40,40,${Math.round(BAND_H / 2 - 40)},1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n` + timed.map((c) => `Dialogue: 0,${ass(c.at)},${ass(c.end)},Cap,,0,0,0,,${LINE[c.id].text}`).join('\n') + '\n');
  const base = path.join(OUT, 'start-your-band');
  const captioned = VOICES.length ? path.join(VID, 'captioned.mp4') : base + '-captions-only.mp4';
  ff(['-i', silent, '-vf', `ass=${assFile}`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', captioned]);
  for (const v of VOICES) {
    const ins = [], parts = [];
    timed.forEach((c, i) => { ins.push('-i', path.join(NARR, v, c.id + '.wav')); const ms = Math.round(c.at * 1000); parts.push(`[${i + 1}:a]adelay=${ms}|${ms},aresample=44100[a${i}]`); });
    const mix = parts.join(';') + ';' + timed.map((_, i) => `[a${i}]`).join('') + `amix=inputs=${timed.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100,apad[a]`;   // speech level for phones; no clipped peaks
    ff(['-i', captioned, ...ins, '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart', VOICES.length === 1 ? base + '.mp4' : `${base}-voice-${v}.mp4`]);
  }
  // Without narration: a script with timecodes, to record it yourself over the captions-only clip.
  if (!VOICES.length) fs.writeFileSync(path.join(OUT, 'record-it-yourself.txt'), `${SCRIPT.title}: narration to record over start-your-band-captions-only.mp4 (${ts(off)} long).\nStart each line at its time; each has room for about the seconds shown.\n\n` + timed.map((c) => `${ts(c.at)}  (${(c.end - c.at).toFixed(1)} s)  ${LINE[c.id].text}`).join('\n') + '\n');
  fs.writeFileSync(path.join(OUT, 'start-your-band.json'), JSON.stringify({ seconds: Math.round(off * 10) / 10, voices: VOICES, cues: timed, cuts }, null, 1));
}
