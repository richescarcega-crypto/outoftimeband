// TUT-NEXT (request 307, Dec 17): when Help's lesson order changes, a video's closing line ("Next: <title>.") and its
// "Up next" card name the wrong lesson. This re-says only that line, without re-filming the lesson:
//   - the script's last line gets the new text and is narrated alone (narrate.py, Kokoro, the lesson's voice);
//   - the video is cut where the old Next line began; from there the last screen before it is held (the lessons end on
//     a still screen) with the new Up next card faded in, as the recorder draws it (tutorial-kit.mjs, UP-NEXT-B);
//   - the sound is the lesson's own up to that point, then the new line (loudness-matched), then quiet;
//   - the captions keep every cue before the line and get the new line's cues (same wrapping rules as the recorder).
// Writes tutorials/<id>.mp4 + .vtt and the samples copy (mp4, vtt, script.json, <id>.json with seconds/len/rev).
// Usage: node tools/tutorials/resay-next.mjs <kokoro dir> <work dir> <id>=<new last line> [...]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SAMPLES = path.join(ROOT, 'docs/audit/2026-11-29-app-audit/samples/tutorials');
const T2 = { W: 824, H: 1780, FPS: 30, CAP_CHARS: 42, CAP_LINES: 2, CUE_MAX: 6 };   // tutorial-kit.mjs T2
const [kokoro, work, ...jobs] = process.argv.slice(2);
if (!kokoro || !work || !jobs.length) { console.error('usage: resay-next.mjs <kokoro dir> <work dir> <id>=<line> ...'); process.exit(2); }

const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { stdio: 'pipe' });
const probe = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const vttTime = (s) => { const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = (s % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${x}`; };
const parseTime = (t) => { const [h, m, s] = t.split(':'); return Number(h) * 3600 + Number(m) * 60 + Number(s); };
// tutorial-kit.mjs captionCues, unchanged.
function captionCues(text, at, end) {
  const wrap = (max) => text.split(/\s+/).reduce((ls, w) => { const l = ls[ls.length - 1]; if (l && (l + ' ' + w).length <= max) ls[ls.length - 1] = l + ' ' + w; else ls.push(w); return ls; }, []);
  let lines = wrap(T2.CAP_CHARS);
  if (lines.length > 2 && lines.length % 2) for (let m = T2.CAP_CHARS - 1; m >= 16; m--) { const ls = wrap(m); if (ls.length === lines.length + 1) { lines = ls; break; } if (ls.length > lines.length + 1) break; }
  const groups = []; for (let i = 0; i < lines.length; i += T2.CAP_LINES) groups.push(lines.slice(i, i + T2.CAP_LINES).join('\n'));
  const total = groups.reduce((n, g) => n + g.length, 0); let t = at;
  return groups.map((g, i) => { const e = i === groups.length - 1 ? end : t + (end - at) * g.length / total; const c = { at: t, end: e, text: g }; t = e; return c; });
}
const wrapCard = (s, max) => s.split(/\s+/).reduce((ls, w) => { const l = ls[ls.length - 1]; if (l && (l + ' ' + w).length <= max) ls[ls.length - 1] = l + ' ' + w; else ls.push(w); return ls; }, []).join('\n');

for (const job of jobs) {
  const eq = job.indexOf('='); const id = job.slice(0, eq), text = job.slice(eq + 1);
  const dir = path.join(work, id); fs.mkdirSync(dir, { recursive: true });
  const scriptFile = path.join(SAMPLES, id, 'script.json');
  const script = JSON.parse(fs.readFileSync(scriptFile, 'utf8'));
  const last = script.lines[script.lines.length - 1];
  const oldText = last.text;
  // OOT_RESAY_FORCE=1 redraws the line and its Up next card even when the words are unchanged (upnext-card.cjs fixes).
  if (oldText === text && process.env.OOT_RESAY_FORCE !== '1') { console.log(`${id}: already says "${text}"`); continue; }
  // Where the old line starts: the first caption cue of the old line's words (the cues before it are kept).
  const vttFile = path.join(ROOT, 'tutorials', id + '.vtt'), mp4 = path.join(ROOT, 'tutorials', id + '.mp4');
  const cues = fs.readFileSync(vttFile, 'utf8').replace(/^WEBVTT\s*/, '').trim().split(/\n\s*\n/).map((b) => { const [t, ...tx] = b.split('\n'); const [a, e] = t.split(' --> '); return { at: parseTime(a), end: parseTime(e), text: tx.join('\n') }; });
  const firstWords = oldText.split(/\s+/).slice(0, 2).join(' ');
  const k = cues.findIndex((c, i) => c.text.replace(/\n/g, ' ').startsWith(firstWords) && i >= cues.length - 3);
  if (k < 0) throw new Error(`${id}: no caption cue starts with "${firstWords}"`);
  const t0 = cues[k].at, D = probe(mp4);
  // Narrate the new line alone, in the lesson's voice.
  const one = { ...script, lines: [{ ...last, text }] };
  const oneFile = path.join(dir, 'script.json'); fs.writeFileSync(oneFile, JSON.stringify(one, null, 1));
  const voice = (String(script.voice || '').match(/\b[a-z]{2}_[a-z]+\b/) || ['af_bella'])[0];   // the script names it in a sentence: "af_bella (Voice two: …)"
  execFileSync('python3', [path.join(ROOT, 'tools/tutorials/narrate.py'), oneFile, kokoro, path.join(dir, 'narr'), voice], { stdio: 'pipe' });
  const wav = path.join(dir, 'narr', voice, last.id + '.wav'), d = probe(wav);
  const tail = Math.max(D - t0, d + 1.0);
  // The still screen just before the old card faded in, and the new card.
  const still = path.join(dir, 'still.png'), card = path.join(dir, 'card.png');
  ff(['-ss', Math.max(0, t0 - 0.1).toFixed(3), '-i', mp4, '-frames:v', '1', still]);
  const isNext = /^Next:\s*/.test(text);
  const out = path.join(dir, id + '.mp4');
  const by = Math.round(T2.H * 0.36);
  const vHead = `[0:v]trim=0:${t0.toFixed(3)},setpts=PTS-STARTPTS,fps=${T2.FPS},format=yuv420p[h]`;
  const vStill = `[1:v]trim=duration=${tail.toFixed(3)},setpts=PTS-STARTPTS,fps=${T2.FPS},format=yuv420p[s]`;
  const aHead = `[0:a]atrim=0:${t0.toFixed(3)},asetpts=PTS-STARTPTS,aresample=44100[ha]`;
  const aTail = `[${isNext ? 3 : 2}:a]aresample=44100,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=44100,apad,atrim=duration=${tail.toFixed(3)}[ta]`;
  let graph, inputs;
  if (isNext) {
    execFileSync(process.execPath, [path.join(ROOT, 'tools/tutorials/upnext-card.cjs'), wrapCard(text.replace(/^Next:\s*/, '').replace(/\.$/, ''), 22), card, String(T2.W - 100)], { stdio: 'pipe' });
    inputs = ['-i', mp4, '-loop', '1', '-framerate', String(T2.FPS), '-i', still, '-loop', '1', '-framerate', String(T2.FPS), '-i', card, '-i', wav];
    graph = [vHead, vStill, `[2:v]format=rgba,fade=t=in:st=0:d=0.3:alpha=1[c]`, `[s][c]overlay=x=20:y=${by - 10}:shortest=1[t]`, '[h][t]concat=n=2:v=1:a=0[v]', aHead, aTail, '[ha][ta]concat=n=2:v=0:a=1[a]'].join(';');
  } else {
    inputs = ['-i', mp4, '-loop', '1', '-framerate', String(T2.FPS), '-i', still, '-i', wav];
    graph = [vHead, vStill, '[h][s]concat=n=2:v=1:a=0[v]', aHead, aTail, '[ha][ta]concat=n=2:v=0:a=1[a]'].join(';');
  }
  ff([...inputs, '-filter_complex', graph, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-pix_fmt', 'yuv420p', '-r', String(T2.FPS), '-c:a', 'aac', '-b:a', '96k', '-ac', '1', '-movflags', '+faststart', out]);
  const total = probe(out);
  const caps = cues.slice(0, k).concat(captionCues(text, t0, Math.min(total, t0 + d + 0.6)));
  for (const c of caps) if (c.end - c.at > T2.CUE_MAX) c.end = c.at + T2.CUE_MAX;
  const vtt = 'WEBVTT\n\n' + caps.map((c) => `${vttTime(c.at)} --> ${vttTime(c.end)}\n${c.text}\n`).join('\n');
  // Write everything back.
  fs.copyFileSync(out, mp4); fs.writeFileSync(vttFile, vtt);
  last.text = text; fs.writeFileSync(scriptFile, JSON.stringify(script, null, 1) + '\n');
  const sdir = path.join(SAMPLES, id);
  if (fs.existsSync(path.join(sdir, id + '.mp4'))) fs.copyFileSync(out, path.join(sdir, id + '.mp4'));
  if (fs.existsSync(path.join(sdir, id + '.vtt'))) fs.writeFileSync(path.join(sdir, id + '.vtt'), vtt);
  const rev = crypto.createHash('sha1').update(fs.readFileSync(mp4)).digest('hex').slice(0, 8);
  const len = `${Math.floor(Math.round(total) / 60)}:${String(Math.round(total) % 60).padStart(2, '0')}`;
  const jf = path.join(sdir, id + '.json');
  if (fs.existsSync(jf)) { const j = JSON.parse(fs.readFileSync(jf, 'utf8')); j.seconds = Math.round(total * 10) / 10; j.len = len; j.rev = rev; j.cues = caps.length; fs.writeFileSync(jf, JSON.stringify(j, null, 1) + '\n'); }
  console.log(JSON.stringify({ id, len, rev, was: oldText, now: text, at: Number(t0.toFixed(2)), size: fs.statSync(mp4).size }));
}
