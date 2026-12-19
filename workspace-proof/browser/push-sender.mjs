// The band phone-alert sender for browser tests: the REAL staging/push-worker code (its handle()), served on
// localhost. Named shortcuts (CLAUDE.md):
//   - Firestore is the local emulator: the worker's reads go to it, still as the sender (their own token, the rules on);
//   - the Auth emulator's tokens are unsigned, so the token check here decodes it and checks it is for this project
//     (the deployed worker checks Google's signature);
//   - OneSignal is stood in: each bandmate's OneSignal user is { subscribed, tag } (set per test), and every alert the
//     worker would send is recorded in `alerts` (title, message, url, who) instead of reaching a phone.
// `got` records each request the app made (its body and Authorization header).
import http from 'node:http';
import { handle } from '../../staging/push-worker/worker.mjs';
import { PROJECT_ID, FIRESTORE } from './emulator-helpers.mjs';

const ONESIGNAL_APP_ID = '00000000-0000-4000-8000-000000000000';   // a made-up id: nothing is sent anywhere

/** opts.origin (required): the app's origin, as ALLOWED_ORIGIN. opts.now: the sender's clock (default Date.now). opts.users: { uid: { subscribed?: boolean (default true), tags?: { oot: '<bandId>|aaaa||0|0' } (js/oot-alert-tag.js) } }; opts.unsubscribed: [uid]. */
export function startPushSender(opts = {}) {
  if (!opts.origin) throw new Error('push-sender: pass the app origin');
  const got = [], alerts = [];
  const users = opts.users || {};
  const unsubscribed = new Set(opts.unsubscribed || []);
  const docsPrefix = 'https://firestore.googleapis.com/v1/';
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const deps = {
    now: opts.now || (() => Date.now()),   // opts.now: a test whose phones run on a set clock (tutorials) passes the same clock
    async fetch(url, init = {}) {
      url = String(url);
      if (url.startsWith(docsPrefix)) return fetch('http://' + FIRESTORE.host + ':' + FIRESTORE.port + '/v1/' + url.slice(docsPrefix.length), init);
      const u = url.match(/^https:\/\/api\.onesignal\.com\/apps\/[^/]+\/users\/by\/external_id\/(.+)$/);
      if (u) {
        const uid = decodeURIComponent(u[1]);
        const me = users[uid] || {};
        if (unsubscribed.has(uid) || me.subscribed === false) return json(404, { errors: ['not found'] });
        return json(200, { properties: { tags: me.tags || {} }, subscriptions: [{ type: 'ChromePush', enabled: true }] });
      }
      if (url.startsWith('https://api.onesignal.com/notifications')) {
        const b = JSON.parse(init.body || '{}');
        alerts.push({ to: b.include_aliases.external_id.slice(), title: b.headings.en, message: b.contents.en, url: b.url, data: b.data, topic: b.web_push_topic, idempotencyKey: b.idempotency_key });
        return json(200, { id: 'n-' + alerts.length });
      }
      throw new Error('push-sender: unexpected request ' + url);
    },
    async verifyIdToken(token, projectId) {
      const c = JSON.parse(Buffer.from(String(token).split('.')[1] || '', 'base64url').toString() || '{}');
      if (c.aud !== projectId || !c.sub) throw new Error('wrong-project');
      return c;
    }
  };
  let env;
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', async () => {
      try {
        if (req.method === 'POST') got.push({ auth: req.headers.authorization || '', body: JSON.parse(body || '{}') });
        const headers = {};
        for (const k of ['authorization', 'content-type', 'origin']) if (req.headers[k]) headers[k] = req.headers[k];
        const r = await handle(new Request('http://127.0.0.1' + req.url, { method: req.method, headers, body: req.method === 'POST' ? body : undefined }), env, deps);
        const out = { ...Object.fromEntries(r.headers) };
        res.writeHead(r.status, out);
        res.end(await r.text());
        if (req.method === 'POST') got[got.length - 1].reply = { status: r.status };
      } catch (e) { res.writeHead(500); res.end(String(e && e.stack || e)); }
    });
  });
  srv.unref();   // a failed test that never closes it must not keep node --test (and the film lock) alive
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => {
    env = { FIREBASE_PROJECT_ID: PROJECT_ID, ONESIGNAL_APP_ID, ONESIGNAL_REST_KEY: 'demo-not-a-key', ALLOWED_ORIGIN: opts.origin };
    // env: the worker's own settings, which a test may add to (FEEDBACK_ALERT_UIDS, once the team's account exists).
    r({ url: 'http://127.0.0.1:' + srv.address().port + '/push', got, alerts, users, unsubscribed, env,
      close: () => new Promise((c) => { srv.closeAllConnections(); srv.close(c); }) });
  }));
}
