// Unit tests for the staging phone-alert sender (node --test staging/push-worker/worker.test.mjs).
// Google's signing keys, Firestore and OneSignal are stand-ins (a fetch stub); the token is signed with a key made here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, verifyIdToken, _test } from './worker.mjs';

const P = 'oot-staging-test';
const ENV = { FIREBASE_PROJECT_ID: P, ONESIGNAL_APP_ID: '11111111-2222-4333-8444-555555555555', ONESIGNAL_REST_KEY: 'test-key-not-real', ALLOWED_ORIGIN: 'https://oot-staging-test.web.app' };
const NOW = Date.UTC(2026, 11, 1, 18, 0, 0);
const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

let keyPair, jwk;
async function keys() {
  if (keyPair) return;
  keyPair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  jwk = Object.assign(await crypto.subtle.exportKey('jwk', keyPair.publicKey), { kid: 'k1', alg: 'RS256', use: 'sig' });
}
async function token(sub, over = {}) {
  await keys();
  const t = Math.floor(NOW / 1000);
  const h = enc({ alg: 'RS256', kid: 'k1', typ: 'JWT' });
  const c = enc(Object.assign({ aud: P, iss: 'https://securetoken.google.com/' + P, sub, user_id: sub, iat: t - 60, exp: t + 3000 }, over));
  const sig = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, new TextEncoder().encode(h + '.' + c))).toString('base64url');
  return h + '.' + c + '.' + sig;
}
const f = (o) => ({ fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'boolean' ? { booleanValue: v } : (v && typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.keys(v).map((x) => [x, { stringValue: v[x] }])) } } : { stringValue: v })])) });

/** A world: memberships, roster, proposals; OneSignal says who has no subscribed phone. */
function world({ memberships = {}, roster = {}, proposals = {}, unsubscribed = [], allUnsubscribed = false } = {}) {
  const calls = { onesignal: [] };
  const json = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const fetch = async (url, opt) => {
    url = String(url);
    if (url.startsWith('https://www.googleapis.com/')) return json(200, { keys: [jwk] });
    const m = url.match(/documents\/bands\/([^/]+)\/(memberships|members|proposals)\/([^/?]+)$/);
    if (m) {
      const table = { memberships, members: roster, proposals }[m[2]];
      const d = table[m[3]];
      return d ? json(200, f(d)) : json(404, {});
    }
    if (url.startsWith('https://api.onesignal.com/notifications')) {
      const body = JSON.parse(opt.body);
      calls.onesignal.push({ body, auth: opt.headers.Authorization });
      if (allUnsubscribed) return json(200, { id: '', errors: ['All included players are not subscribed'] });
      return json(200, { id: 'n-1', errors: unsubscribed.length ? { invalid_aliases: { external_id: unsubscribed } } : undefined });
    }
    return json(404, {});
  };
  return { deps: { fetch, now: () => NOW }, calls };
}
const req = (tok, body, origin = ENV.ALLOWED_ORIGIN) => new Request('https://push.example.workers.dev/', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) });
const gig = (over = {}) => Object.assign({ kind: 'gig-change', bandId: 'fictional-fridays', gigId: 'g1', changeId: 'c1', title: 'Fictional Fridays: Harbor Night changed', message: 'Load-in: 5:30 PM → 5:00 PM', url: ENV.ALLOWED_ORIGIN + '/?open=gigchange&band=fictional-fridays&change=c1', targetExternalIds: ['dana', 'sam'], idempotencyKey: 'c1' }, over);
const band = { memberships: { rich: { role: 'owner', status: 'active', memberId: 'rich' }, dana: { role: 'member', status: 'active', memberId: 'dana' } },
  roster: { rich: { status: 'active' }, dana: { status: 'active' }, sam: { status: 'active' }, lee: { status: 'removed' }, pat: { status: 'active', sample: true } } };

test('PW1 a leader\'s gig change: one OneSignal request to active members only; sent vs phone alerts unavailable', async () => {
  _test.resetKeys();
  const w = world(Object.assign({ unsubscribed: ['sam'] }, band));
  const r = await handle(req(await token('rich'), gig({ targetExternalIds: ['dana', 'sam', 'lee', 'pat', 'rich'] })), ENV, w.deps);
  const out = await r.json();
  assert.equal(r.status, 200);
  assert.deepEqual([out.sent, out.unavailable, out.skipped.sort()], [['dana'], ['sam'], ['lee', 'pat']], 'removed Lee and sample Pat get nothing; the sender is never a recipient');
  assert.equal(w.calls.onesignal.length, 1);
  const b = w.calls.onesignal[0].body;
  assert.deepEqual(b.include_aliases.external_id, ['dana', 'sam']);
  assert.equal(b.app_id, ENV.ONESIGNAL_APP_ID);
  assert.equal(b.url, ENV.ALLOWED_ORIGIN + '/?open=gigchange&band=fictional-fridays&change=c1', 'the tap opens that gig in that band');
  assert.match(b.idempotency_key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(w.calls.onesignal[0].auth, 'Key test-key-not-real');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ENV.ALLOWED_ORIGIN);
});

test('PW2 who may send: a member can\'t send a gig change; a removed sender, a wrong-project or expired token, or another origin are refused', async () => {
  _test.resetKeys();
  const w = world(band);
  assert.equal((await handle(req(await token('dana'), gig()), ENV, w.deps)).status, 403, 'members don\'t send gig changes');
  const w2 = world({ memberships: { rich: { role: 'owner', status: 'removed', memberId: 'rich' } }, roster: band.roster });
  assert.equal((await handle(req(await token('rich'), gig()), ENV, w2.deps)).status, 403, 'removed from the band');
  assert.equal((await handle(req(await token('rich', { aud: 'outoftimeband-27c19', iss: 'https://securetoken.google.com/outoftimeband-27c19' }), gig()), ENV, w.deps)).status, 401, 'another project');
  assert.equal((await handle(req(await token('rich', { exp: Math.floor(NOW / 1000) - 10 }), gig()), ENV, w.deps)).status, 401, 'expired');
  const forged = (await token('rich')).replace(/\.[^.]+$/, '.' + Buffer.from('nope').toString('base64url'));
  assert.equal((await handle(req(forged, gig()), ENV, w.deps)).status, 401, 'bad signature');
  assert.equal((await handle(req(await token('rich'), gig(), 'https://evil.example'), ENV, w.deps)).status, 403, 'another site');
  assert.equal(w.calls.onesignal.length, 0, 'nothing was sent');
});

test('PW3 never as the live app: the live project or live OneSignal app is refused before anything happens', async () => {
  const w = world(band);
  for (const env of [Object.assign({}, ENV, { FIREBASE_PROJECT_ID: 'outoftimeband-27c19' }), Object.assign({}, ENV, { ONESIGNAL_APP_ID: 'e06e94e9-9159-4218-a2e0-50a9ea8d9138' }), Object.assign({}, ENV, { ONESIGNAL_REST_KEY: '' })]) {
    assert.equal((await handle(req('x', gig()), env, w.deps)).status, 500);
  }
  assert.equal(w.calls.onesignal.length, 0);
});

test('PW4 a rehearsal nudge: the proposer (a member) may nudge; anyone who already answered is skipped here too; a closed proposal sends nothing', async () => {
  _test.resetKeys();
  const proposals = { p1: { status: 'open', proposedBy: 'dana', responses: { sam: 'answered' } }, p2: { status: 'canceled', proposedBy: 'dana' } };
  const w = world(Object.assign({ proposals }, band));
  const nudge = { kind: 'rehearsal-nudge', bandId: 'fictional-fridays', proposalId: 'p1', title: 'Fictional Fridays: your vote', message: 'Tap to pick dates', url: ENV.ALLOWED_ORIGIN + '/?open=proposal&band=fictional-fridays&proposal=p1', targetExternalIds: ['sam', 'rich'] };
  const r = await handle(req(await token('dana'), nudge), ENV, w.deps);
  const out = await r.json();
  assert.deepEqual([out.sent, out.skipped], [['rich'], ['sam']], 'Sam voted while the preview was open: skipped');
  assert.equal((await handle(req(await token('dana'), Object.assign({}, nudge, { proposalId: 'p2' })), ENV, w.deps)).status, 409);
  const w2 = world({ memberships: { lee: { role: 'member', status: 'active', memberId: 'lee' } }, roster: band.roster, proposals });
  assert.equal((await handle(req(await token('lee'), nudge), ENV, w2.deps)).status, 403, 'not the proposer, not a leader');
});

test('PW5 nobody has phone alerts on: every recipient is reported unavailable (no false "sent")', async () => {
  _test.resetKeys();
  const w = world(Object.assign({ allUnsubscribed: true }, band));
  const out = await (await handle(req(await token('rich'), gig()), ENV, w.deps)).json();
  assert.deepEqual([out.sent, out.unavailable], [[], ['dana', 'sam']]);
});

test('PW6 verifyIdToken accepts only a real token for this project', async () => {
  _test.resetKeys();
  const w = world(band);
  const c = await verifyIdToken(await token('rich'), P, w.deps);
  assert.equal(c.sub, 'rich');
  await assert.rejects(verifyIdToken('a.b', P, w.deps));
});
