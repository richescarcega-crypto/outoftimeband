// The band assistant worker for browser tests: the REAL staging/assist-worker code (its handle()), in stub mode, served
// on localhost. Named shortcuts (CLAUDE.md):
//   - ASSIST_MODE=stub: no Workers AI; the worker answers from the rules quick-fill plus fixtures (staging/assist-worker/
//     fixtures.mjs), exactly as a deployed stub worker would;
//   - Firestore is the local emulator: the worker reads the person's membership and band there, still with THEIR OWN
//     token (the rules on);
//   - the Auth emulator's tokens are unsigned, so the token check here decodes it and checks the project (the deployed
//     worker checks Google's signature);
//   - opts.env adds to the worker's settings (STUB_FAIL: 'quota' | 'down', PER_PERSON_DAY, …); opts.delayMs holds each
//     answer back (to switch bands while one is on its way).
// `got` records every request the app made: { auth, body (the exact JSON the phone sent), reply: { status, body } }.
import http from 'node:http';
import { handle, _test } from '../../staging/assist-worker/worker.mjs';
import { PROJECT_ID, FIRESTORE } from './emulator-helpers.mjs';

export function startAssistSender(opts = {}) {
  if (!opts.origin) throw new Error('assist-sender: pass the app origin');
  _test.reset();
  const got = [];
  const docsPrefix = 'https://firestore.googleapis.com/v1/';
  const deps = {
    now: () => Date.now(),
    async fetch(url, init = {}) {
      url = String(url);
      if (url.startsWith(docsPrefix)) return fetch('http://' + FIRESTORE.host + ':' + FIRESTORE.port + '/v1/' + url.slice(docsPrefix.length), init);
      throw new Error('assist-sender: unexpected request ' + url);
    },
    async verifyIdToken(token, projectId) {
      const c = JSON.parse(Buffer.from(String(token).split('.')[1] || '', 'base64url').toString() || '{}');
      if (c.aud !== projectId || !c.sub) throw new Error('wrong-project');
      return c;
    }
  };
  const env = Object.assign({ FIREBASE_PROJECT_ID: PROJECT_ID, ALLOWED_ORIGIN: opts.origin, ASSIST_MODE: 'stub' }, opts.env || {});
  const srv = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', async () => {
      try {
        const rec = req.method === 'POST' ? { auth: req.headers.authorization || '', raw, body: JSON.parse(raw || '{}') } : null;
        if (rec) got.push(rec);
        const headers = {};
        for (const k of ['authorization', 'content-type', 'origin']) if (req.headers[k]) headers[k] = req.headers[k];
        const r = await handle(new Request('http://127.0.0.1' + req.url, { method: req.method, headers, body: req.method === 'POST' ? raw : undefined }), env, deps);
        const text = await r.text();
        if (opts.delayMs && req.method === 'POST') await new Promise((ok) => setTimeout(ok, opts.delayMs));
        res.writeHead(r.status, Object.fromEntries(r.headers));
        res.end(text);
        if (rec) rec.reply = { status: r.status, body: JSON.parse(text || '{}') };
      } catch (e) { res.writeHead(500); res.end(String(e && e.stack || e)); }
    });
  });
  srv.unref();
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => {
    r({ url: 'http://127.0.0.1:' + srv.address().port, got, env, set: (o) => Object.assign(opts, o),
      close: () => new Promise((c) => { srv.closeAllConnections(); srv.close(c); }) });
  }));
}
