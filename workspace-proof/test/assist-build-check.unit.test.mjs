// The live worker's deploy proves itself: production/check-assist-build.sh against a stand-in address on this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { handle } from '../../staging/assist-worker/worker.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const NEW = path.join(ROOT, 'staging/assist-worker/worker.mjs'), LIVE = 'https://richescarcega-crypto.github.io';
const env = (build) => ({ FIREBASE_PROJECT_ID: 'demo-oot-workspace', ALLOWED_ORIGIN: LIVE, ASSIST_MODE: 'stub', BUILD: build });
/** The real worker behind a local address; builds(n) is the commit the nth answer comes from. */
async function serve(builds, seen = []) {
  let n = 0;
  const s = http.createServer(async (q, r) => {
    let b = ''; for await (const c of q) b += c; seen.push([q.headers.authorization, b]);
    const a = await handle(new Request('http://x' + q.url, { method: q.method, headers: q.headers.origin ? { Origin: q.headers.origin } : {}, body: b || undefined }), env(builds(n++)), { fetch: () => { throw new Error('nothing is looked up'); }, now: () => 0, verifyIdToken: async () => { throw new Error('no sign-in'); } });
    r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(await a.text());
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  return { url: 'http://127.0.0.1:' + s.address().port, close: () => new Promise((ok) => s.close(ok)) };
}
const check = (url, build, file = NEW, tries = 5) => new Promise((ok) => {
  const c = spawn('bash', [path.join(ROOT, 'production/check-assist-build.sh'), url, build, file], { env: { ...process.env, TRIES: String(tries), WAIT: '0', NO_PROXY: '127.0.0.1', no_proxy: '127.0.0.1' } });
  let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (code) => ok({ code, out }));
});

test('the deploy passes only when the address answers from the commit just put up', async () => {
  const seen = []; let s = await serve(() => 'abc123def456', seen);
  let r = await check(s.url, 'abc123def456'); assert.equal(r.code, 0, r.out); assert.match(r.out, /^Ready: /m);
  assert.ok(seen.length >= 6 && seen.every(([auth, body]) => !auth && body === '{}'), 'no sign-in and no words are sent');
  r = await check(s.url, '999999999999'); assert.equal(r.code, 1); assert.match(r.out, /isn't answering as 999999999999/); await s.close();
  // The old version still answers for a moment, now and then: it waits for three right answers in a row.
  s = await serve((n) => n < 6 ? 'aaaaaaaaaaaa' : 'abc123def456'); r = await check(s.url, 'abc123def456', NEW, 8); assert.equal(r.code, 0, r.out); await s.close();
  s = await serve((n) => n % 4 < 2 ? 'aaaaaaaaaaaa' : 'abc123def456'); r = await check(s.url, 'abc123def456', NEW, 8); assert.equal(r.code, 1, r.out); await s.close();
  // No commit named (the worker that's live today), and nothing there at all.
  s = await serve(() => undefined); r = await check(s.url, 'abc123def456'); assert.equal(r.code, 1);
  // Going back to a commit from before the header: it passes only when none is named.
  const old = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'oot-old-')), 'worker.mjs'); fs.writeFileSync(old, '// before\n');
  r = await check(s.url, 'f1f95ba51ce7', old); assert.equal(r.code, 0, r.out); await s.close();
  r = await check(s.url, 'abc123def456', NEW, 2); assert.equal(r.code, 1);
  s = await serve(() => 'abc123def456'); r = await check(s.url, 'f1f95ba51ce7', old); assert.equal(r.code, 1); await s.close();
});

test('the deploy job hands the commit to the worker and runs the check on the app’s own address', () => {
  const y = fs.readFileSync(path.join(ROOT, '.github/workflows/publish-live.yml'), 'utf8'), job = y.slice(y.indexOf('\n  assist:\n'), y.indexOf('\n  publish:\n'));
  assert.match(job, /build="\$\(git rev-parse --short=12 HEAD\)"/); assert.match(job, /--var "BUILD:\$build"/);
  assert.match(job, /check-assist-build\.sh "\$url" "\$\(git rev-parse --short=12 HEAD\)" staging\/assist-worker\/worker\.mjs/);
  assert.ok(job.indexOf('deploy worker.mjs') < job.indexOf('check-assist-build.sh'));
  // The app never reads it.
  for (const f of fs.readdirSync(path.join(ROOT, 'js')).filter((x) => /^oot-assist/.test(x))) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), /x-build/i, f);
});
