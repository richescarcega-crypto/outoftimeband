// TT5: the tempo trial page (test site only), as built, on a 390 px phone. Shortcuts a person can't take: the sign-in, the
// two lookups and the Firebase files are stand-ins; the page is served from the build folder. No request leaves the machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const DIR = path.resolve(import.meta.dirname, '../../staging/tempo-trial'), read = (f) => fs.readFileSync(path.join(DIR, f), 'utf8');
const flat = (s) => s.replace(/\s+/g, ' ').trim();

test('TT5 look up all, tap a beat, mark a wrong song, reload, copy: the results tell right from half time from missing', async (t) => {
  const browser = await chromium.launch(); t.after(() => browser.close());
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const songs = JSON.parse(read('songs.json')), cfg = JSON.stringify({ songs, tempoUrl: 'https://t.example', deezerUrl: 'https://d.example' });
  const fake = '<script>window.firebase={auth:()=>({onAuthStateChanged:(f)=>setTimeout(()=>f({getIdToken:()=>Promise.resolve("t")}),0)})};window.TEMPO_TRIAL=' + cfg + '</script>';
  let asked = 0;
  await ctx.route('**/*', (r) => {
    const u = new URL(r.request().url()), title = u.searchParams.get('title'), json = (o) => r.fulfill({ json: o, headers: { 'access-control-allow-origin': '*' } });
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization' } });
    if (u.host === 't.example') { asked++; return json(title === 'Jolene' ? { ok: true, found: false, why: 'no-match' } : { ok: true, found: true, bpm: 120, key: 'Em', time: '4/4', title, artist: u.searchParams.get('artist'), others: [] }); }
    if (u.host === 'd.example') return json({ ok: true, found: true, bpm: 60, title, artist: 'x' });
    if (u.pathname === '/tempo-trial.html') return r.fulfill({ contentType: 'text/html', body: read('tempo-trial.html').replace('<!--TRIAL-CONFIG-->', fake) });
    if (u.pathname === '/tempo-trial.js') return r.fulfill({ contentType: 'text/javascript', body: read('tempo-trial.js') });
    return r.abort();
  });
  const p = await ctx.newPage(), errors = []; p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto('https://localhost/tempo-trial.html');
  await p.click('#run:not([disabled])');
  await p.waitForFunction(() => /^All 50 looked up/.test(document.getElementById('note').textContent), null, { timeout: 20000 });
  assert.equal(asked, 50);
  // Eight-plus taps half a second apart: 120 BPM, whatever the machine's own jitter.
  await p.evaluate(() => { let n = 0; const real = performance.now.bind(performance); performance.now = () => n; window.beat = () => { document.querySelector('#s0 .tap').dispatchEvent(new PointerEvent('pointerdown')); n += 500; }; for (let i = 0; i < 10; i++) window.beat(); performance.now = real; });
  assert.match(flat(await p.innerText('#s0 .vals')), /GetSongBPM 120 BPM matches your taps Key Em · 4\/4 \(beta\).*Deezer 60 BPM half or double time.*Your taps 120 BPM/);
  const jolene = p.locator('.song', { hasText: 'Jolene' }); assert.match(flat(await jolene.innerText()), /GetSongBPM None Song not found/);
  await p.locator('#s1 .wrong').click();
  assert.match(flat(await p.innerText('#sum')), /GetSongBPM: found 49 of 50\. Checked against your taps: 1 \(1 match, 0 half or double time, 0 don’t match\)\..*wrong song: 1\. Deezer: found 50 of 50/);
  await p.reload(); await p.waitForSelector('#run:not([disabled])');
  assert.match(flat(await p.innerText('#s0 .vals')), /Your taps 120 BPM/, 'kept after a reload');
  await p.click('#copy'); await p.waitForFunction(() => document.getElementById('note').textContent === 'Results copied.');
  const lines = (await p.evaluate(() => navigator.clipboard.readText())).split('\n'); assert.equal(lines.length, 6 + 50);
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390, 'nothing runs off the side');
  assert.ok(await p.locator('footer a[href="https://getsongbpm.com"]').isVisible(), 'the link GetSongBPM requires');
  assert.deepEqual(errors, []);
  await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: path.join(process.env.TT_SHOT || os.tmpdir(), 'tempo-trial.png') });
});
