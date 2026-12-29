// Unit tests for the band phone-alert sender (node --test staging/push-worker/worker.test.mjs).
// Google's signing keys, Firestore and OneSignal are stand-ins (a fetch stub); the token is signed with a key made here.
// The stand-in Firestore answers as the security rules would for an active member (it doesn't check them; the rules
// tests do).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, teamUids, verifyIdToken, allowedNow, prefTag, bandEntry, tagFor, appBase, alertIcon, RATE_PER_HOUR, URGENT, _test } from './worker.mjs';

const P = 'oot-staging-test';
const BAND = 'fictional-fridays';
const ENV = { FIREBASE_PROJECT_ID: P, ONESIGNAL_APP_ID: '11111111-2222-4333-8444-555555555555', ONESIGNAL_REST_KEY: 'test-key-not-real', ALLOWED_ORIGIN: 'https://oot-staging-test.web.app' };
const NOW = Date.UTC(2026, 11, 1, 18, 0, 0);   // Dec 1, 10 AM in Los Angeles
const MIN = 60 * 1000;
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
/** Plain JS → Firestore REST fields. */
const val = (v) => v === null || v === undefined ? { nullValue: null } : typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) }
  : Array.isArray(v) ? { arrayValue: { values: v.map(val) } } : typeof v === 'object' ? { mapValue: { fields: flds(v) } } : { stringValue: String(v) };
const flds = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, val(v)]));

// Ed (owner, uid u-ed), Dana (member, uid u-dana), Sam (migrated: roster id r968-4, account uid u-sam),
// Lee (removed), Pat (sample mate, no account), Gus (guest).
const BASE = {
  band: { name: 'Fictional Fridays' },
  memberships: { 'u-ed': { role: 'owner', status: 'active', memberId: 'ed' }, 'u-dana': { role: 'member', status: 'active', memberId: 'dana' }, 'u-sam': { role: 'member', status: 'active', memberId: 'r968-4' } },
  members: { ed: { name: 'Ed Leader', status: 'active', role: 'owner', uid: 'u-ed' }, dana: { name: 'Dana Both', status: 'active', role: 'member', uid: 'u-dana' },
    'r968-4': { name: 'Sam Keys', status: 'active', role: 'member', uid: 'u-sam', r968Id: 4 }, lee: { name: 'Lee Former', status: 'removed', uid: 'u-lee' },
    pat: { name: 'Pat Sample', status: 'active', sample: true }, gus: { name: 'Gus Guest', status: 'active', role: 'guest', uid: 'u-gus' } },
  gigChanges: {}, proposals: {}, suggestions: {}, reminders: {}
};
/** A world: Firestore documents; OneSignal users (subscribed or not, with their tags). */
function world(over = {}, os = {}) {
  const db = Object.assign({}, BASE, over);
  const users = Object.assign({ 'u-ed': {}, 'u-dana': {}, 'u-sam': {}, 'u-gus': {} }, os.users || {});
  const calls = { onesignal: [], users: [] };
  const json = (status, body) => ({ ok: status < 300, status, json: async () => body });
  const fetch = async (url, opt = {}) => {
    url = String(url);
    if (url.startsWith('https://www.googleapis.com/')) return json(200, { keys: [jwk] });
    const docs = 'https://firestore.googleapis.com/v1/projects/' + P + '/databases/(default)/documents/';
    if (url.startsWith(docs)) {
      const path = url.slice(docs.length).split('?')[0].split('/');
      if (path[0] === 'betaFeedback') {
        const f = (db.betaFeedback || {})[path[1]];
        return f ? json(200, { fields: flds(f) }) : json(404, {});
      }
      if (path.length === 2) return json(200, { fields: flds(db.band) });
      if (path.length === 3 && path[2] === 'members') return json(200, { documents: Object.entries(db.members).map(([id, d]) => ({ name: docs + 'bands/' + BAND + '/members/' + id, fields: flds(d) })) });
      // Sub-collections (a direct message: dms/{pair}/messages/{id}) are keyed by their collection path.
      const d = (db[path.slice(2, -1).join('/')] || {})[path[path.length - 1]];
      if (!d) return json(404, {});
      // __created: Firestore's own create time for the document (the sender can't write it).
      const { __created, ...f } = d;
      return json(200, Object.assign({ fields: flds(f) }, __created ? { createTime: new Date(__created).toISOString() } : {}));
    }
    const um = url.match(/^https:\/\/api\.onesignal\.com\/apps\/[^/]+\/users\/by\/external_id\/(.+)$/);
    if (um) {
      const uid = decodeURIComponent(um[1]);
      calls.users.push(uid);
      const u = users[uid];
      if (!u) return json(404, {});
      return json(200, { properties: { tags: u.tags || {} }, subscriptions: u.off ? [] : [{ type: 'ChromePush', enabled: true }] });
    }
    if (url.startsWith('https://api.onesignal.com/notifications')) {
      const body = JSON.parse(opt.body);
      calls.onesignal.push({ body, auth: opt.headers.Authorization });
      return json(200, { id: 'n-' + calls.onesignal.length });
    }
    return json(404, {});
  };
  return { deps: { fetch, now: () => NOW }, calls };
}
const req = (tok, body, origin = ENV.ALLOWED_ORIGIN) => new Request('https://push.example.workers.dev/', { method: 'POST', headers: { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json', Origin: origin }, body: JSON.stringify(body) });
const change = (over = {}) => Object.assign({ changeId: 'c1', gigId: 'g1', kind: 'change', by: 'ed', at: NOW - MIN, gigTitle: 'Pier Street Social', gigDate: '2026-12-12',
  changes: [{ field: 'loadin', label: 'Load-in', from: '5:30 PM', to: '5:00 PM' }], recipients: ['dana', 'r968-4', 'lee', 'pat', 'ed'], note: '' }, over);
const gigReq = { kind: 'gig-change', bandId: BAND, changeId: 'c1',
  // Anything else in the request is ignored: the words come from the record.
  title: 'FREE MONEY', message: 'click here', url: 'https://evil.example/', targetExternalIds: ['gus'] };

test('PW1 a leader\'s gig change: the record decides who and what; each by their account uid (a migrated member too); never the sender, removed or sample', async () => {
  _test.resetKeys();
  const w = world({ gigChanges: { c1: change() } });
  const r = await handle(req(await token('u-ed'), gigReq), ENV, w.deps);
  const out = await r.json();
  assert.equal(r.status, 200, JSON.stringify(out));
  assert.deepEqual([out.sent, out.unavailable, out.skipped.sort()], [['dana', 'r968-4'], [], ['ed', 'lee', 'pat']]);
  assert.equal(w.calls.onesignal.length, 1);
  const b = w.calls.onesignal[0].body;
  assert.deepEqual(b.include_aliases.external_id, ['u-dana', 'u-sam'], 'Sam (roster id r968-4) is reached by his account uid');
  assert.equal(b.headings.en, 'Fictional Fridays: Pier Street Social changed');
  assert.equal(b.contents.en, 'Load-in: 5:30 PM → 5:00 PM\nTap to open it and tap Got it.');
  assert.equal(b.url, ENV.ALLOWED_ORIGIN + '/?open=gigchange&band=' + BAND + '&change=c1', 'not the URL in the request');
  assert.ok(!/FREE MONEY|click here|evil/.test(JSON.stringify(b)), 'nothing from the request\'s words');
  assert.match(b.idempotency_key, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(w.calls.onesignal[0].auth, 'Key test-key-not-real');
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), ENV.ALLOWED_ORIGIN);
});

test('PW2 who may send: not a member\'s gig change, not someone else\'s or an old change; a removed sender, a wrong-project or expired token, another origin', async () => {
  _test.resetKeys();
  const w = world({ gigChanges: { c1: change(), old: change({ changeId: 'old', at: NOW - 60 * MIN }), adm: change({ changeId: 'adm', by: 'dana' }) } });
  assert.equal((await handle(req(await token('u-dana'), gigReq), ENV, w.deps)).status, 403, 'members don\'t send gig changes');
  assert.equal((await handle(req(await token('u-ed'), { ...gigReq, changeId: 'old' }), ENV, w.deps)).status, 403, 'an hour-old change is not announced again');
  assert.equal((await handle(req(await token('u-ed'), { ...gigReq, changeId: 'adm' }), ENV, w.deps)).status, 403, 'someone else\'s change');
  assert.equal((await handle(req(await token('u-ed'), { ...gigReq, changeId: 'nope' }), ENV, w.deps)).status, 404);
  const w2 = world({ memberships: { 'u-ed': { role: 'owner', status: 'removed', memberId: 'ed' } }, gigChanges: { c1: change() } });
  assert.equal((await handle(req(await token('u-ed'), gigReq), ENV, w2.deps)).status, 403, 'removed from the band');
  assert.equal((await handle(req(await token('u-ed', { aud: 'outoftimeband-27c19', iss: 'https://securetoken.google.com/outoftimeband-27c19' }), gigReq), ENV, w.deps)).status, 401, 'another project');
  assert.equal((await handle(req(await token('u-ed', { exp: Math.floor(NOW / 1000) - 10 }), gigReq), ENV, w.deps)).status, 401, 'expired');
  const forged = (await token('u-ed')).replace(/\.[^.]+$/, '.' + Buffer.from('nope').toString('base64url'));
  assert.equal((await handle(req(forged, gigReq), ENV, w.deps)).status, 401, 'bad signature');
  assert.equal((await handle(req(await token('u-ed'), gigReq, 'https://evil.example'), ENV, w.deps)).status, 403, 'another site');
  assert.equal((await handle(req(await token('u-ed'), { ...gigReq, kind: 'anything' }), ENV, w.deps)).status, 400, 'unknown kind');
  assert.equal(w.calls.onesignal.length, 0, 'nothing was sent');
});

test('PW3 the live project and live OneSignal app only with the explicit production switch', async () => {
  _test.resetKeys();
  const w = world({ gigChanges: { c1: change() } });
  const LIVE = 'outoftimeband-27c19', LIVE_OS = 'e06e94e9-9159-4218-a2e0-50a9ea8d9138';
  for (const env of [{ ...ENV, FIREBASE_PROJECT_ID: LIVE }, { ...ENV, ONESIGNAL_APP_ID: LIVE_OS }, { ...ENV, ONESIGNAL_REST_KEY: '' }, { ...ENV, FIREBASE_PROJECT_ID: LIVE, ALLOW_LIVE: 'yes' }]) {
    assert.equal((await handle(req('x', gigReq), env, w.deps)).status, 500);
  }
  assert.equal(w.calls.onesignal.length, 0);
  // Production: both values set on purpose. (The token is checked against the live project then.)
  const prod = { ...ENV, FIREBASE_PROJECT_ID: LIVE, ALLOW_LIVE: LIVE, ONESIGNAL_APP_ID: LIVE_OS };
  assert.equal((await handle(req(await token('u-ed'), gigReq), prod, w.deps)).status, 401, 'configured: it goes on to check the sign-in (a staging token is refused)');
});

test('PW4 reminders: one alert per reminder the sender wrote, built from the proposal or suggestion; skipped once answered or closed, or not theirs', async () => {
  _test.resetKeys();
  const proposals = { p1: { id: 'p1', title: 'Run-through', location: 'Studio B', status: 'open', proposedBy: 'dana', date: '2026-12-20', proposedAt: NOW - 30 * 3600e3,
    options: [{ id: 'o1', date: '2026-12-20', startTime: '19:00', endTime: '21:00' }], responses: { dana: 'answered', ed: 'answered' }, expectedResponderIds: ['ed', 'dana', 'r968-4'] } };
  const suggestions = { s1: { title: 'Harbor Moon', artist: 'Juno Vale', by: 'dana', byName: 'Dana Both', status: 'open', yes: ['dana'], no: [] } };
  const reminders = {
    'reh-p1-r968-4-r1': { to: 'r968-4', proposalId: 'p1', reminderNumber: 1, mode: 'auto', createdBy: 'dana', createdAt: NOW - MIN, title: 'IGNORED', message: 'IGNORED' },
    'reh-p1-ed-r1': { to: 'ed', proposalId: 'p1', reminderNumber: 1, mode: 'auto', createdBy: 'dana', createdAt: NOW - MIN },
    'sug-s1-r968-4-r2-mrp1': { to: 'r968-4', suggestionId: 's1', reminderNumber: 2, mode: 'manual', note: 'Re-proposed: please vote', createdBy: 'dana', createdAt: NOW - MIN },
    'reh-p1-r968-4-r9': { to: 'r968-4', proposalId: 'p1', reminderNumber: 9, mode: 'auto', createdBy: 'ed', createdAt: NOW - MIN },
    'reh-p1-r968-4-r8': { to: 'r968-4', proposalId: 'p1', reminderNumber: 8, mode: 'auto', createdBy: 'dana', createdAt: NOW - 40 * MIN }
  };
  const w = world({ proposals, suggestions, reminders });
  const out = await (await handle(req(await token('u-dana'), { kind: 'reminder', bandId: BAND, reminderIds: Object.keys(reminders) }), ENV, w.deps)).json();
  assert.deepEqual(out.sent, ['r968-4', 'r968-4'], 'the proposal reminder and the suggestion re-propose, each to Sam; Ed already answered; r9 is Ed\'s, r8 is old');
  const [a, b] = w.calls.onesignal.map((c) => c.body);
  assert.deepEqual([a.include_aliases.external_id, b.include_aliases.external_id], [['u-sam'], ['u-sam']]);
  assert.equal(a.headings.en, 'Fictional Fridays: Run-through');
  assert.match(a.contents.en, /^Run-through · Sun, Dec 20 · 7:00 PM–9:00 PM · Studio B\nTap to pick the dates that work for you\.$/);
  assert.equal(b.headings.en, 'Fictional Fridays: vote on “Harbor Moon”');
  assert.equal(b.contents.en, '“Re-proposed: please vote” — Dana Both\nJuno Vale · suggested by Dana Both\nTap to listen and vote.');
  assert.ok(a.url.endsWith('?open=proposal&band=' + BAND + '&proposal=p1') && b.url.endsWith('?open=suggestion&band=' + BAND + '&suggestion=s1'));
  assert.notEqual(a.idempotency_key, b.idempotency_key);
  // Sam answers, the suggestion is decided: asking again sends nothing.
  const w2 = world({ proposals: { p1: { ...proposals.p1, responses: { ...proposals.p1.responses, 'r968-4': 'cant' } } }, suggestions: { s1: { ...suggestions.s1, status: 'accepted' } }, reminders });
  const out2 = await (await handle(req(await token('u-dana'), { kind: 'reminder', bandId: BAND, reminderIds: Object.keys(reminders) }), ENV, w2.deps)).json();
  assert.deepEqual([out2.sent, w2.calls.onesignal.length], [[], 0]);
});

test('PW5 one alert per event per person: the same event twice (a retry, a reload, two phones) carries the same idempotency key', async () => {
  _test.resetKeys();
  const keysFor = async (sender) => {
    const w = world({ gigChanges: { c1: change() }, memberships: { ...BASE.memberships, 'u-amy': { role: 'admin', status: 'active', memberId: 'ed' } } });
    await handle(req(await token(sender), gigReq), ENV, w.deps);
    return w.calls.onesignal.map((c) => c.body.idempotency_key);
  };
  const first = await keysFor('u-ed'), again = await keysFor('u-ed');
  assert.deepEqual(first, again);
  // A different change is a different alert.
  const w = world({ gigChanges: { c2: change({ changeId: 'c2' }) } });
  await handle(req(await token('u-ed'), { ...gigReq, changeId: 'c2' }), ENV, w.deps);
  assert.notEqual(w.calls.onesignal[0].body.idempotency_key, first[0]);
});

test('PW6 each recipient\'s own choices: muted category, quiet hours, On stage; schedule changes still reach a quiet phone; no phone → unavailable', async () => {
  _test.resetKeys();
  const quietNow = prefTag({ quiet: { on: true, from: '09:00', to: '11:00' }, tz: 480 });   // 10 AM in Los Angeles
  assert.equal(allowedNow(quietNow, 'direct', NOW), false, 'quiet hours');
  assert.equal(allowedNow(quietNow, 'schedule', NOW), true, 'schedule changes are never held by quiet hours');
  assert.equal(allowedNow(prefTag({ schedule: 'record' }), 'schedule', NOW), false, 'just keep a record');
  assert.equal(allowedNow(prefTag({ direct: 'quiet' }), 'direct', NOW), false, 'Direct messages: Quietly');
  assert.equal(allowedNow(prefTag({ onStageUntil: NOW + MIN }), 'direct', NOW), false, 'on stage');
  assert.equal(allowedNow(prefTag({ quiet: { on: true, from: '22:00', to: '08:00' }, tz: 480 }), 'direct', NOW), true, 'outside quiet hours');
  assert.equal(allowedNow(undefined, 'direct', NOW), true, 'never set: the defaults');
  // Through the worker: Dana is in quiet hours (a proposal is 'direct'), Sam has no phone subscribed.
  const proposals = { p1: { title: 'Run-through', status: 'open', proposedBy: 'ed', proposedAt: NOW - MIN, date: '2026-12-20', options: [{ id: 'o1', date: '2026-12-20' }], responses: { ed: 'answered' }, expectedResponderIds: ['ed', 'dana', 'r968-4'] } };
  const w = world({ proposals }, { users: { 'u-dana': { tags: { ['oot_' + BAND]: quietNow } }, 'u-sam': { off: true } } });
  const out = await (await handle(req(await token('u-ed'), { kind: 'proposal-posted', bandId: BAND, proposalId: 'p1' }), ENV, w.deps)).json();
  assert.deepEqual([out.sent, out.muted, out.unavailable], [[], ['dana'], ['r968-4']]);
  assert.equal(w.calls.onesignal.length, 0);
});

test('PW7 a per-sender limit: after ' + RATE_PER_HOUR + ' alerts in an hour, the next request is refused (429)', async () => {
  _test.resetKeys();
  const reminders = {}, ids = [];
  const proposals = { p1: { title: 'Run-through', status: 'open', proposedBy: 'ed', proposedAt: NOW - 30 * 3600e3, date: '2026-12-20', options: [{ id: 'o1', date: '2026-12-20' }], responses: {}, expectedResponderIds: ['dana'] } };
  for (let i = 1; i <= 50; i++) { const id = 'reh-p1-dana-r' + i; ids.push(id); reminders[id] = { to: 'dana', proposalId: 'p1', reminderNumber: i, mode: 'manual', createdBy: 'ed', createdAt: NOW - MIN }; }
  const w = world({ proposals, reminders });
  const tok = await token('u-ed');
  assert.equal((await handle(req(tok, { kind: 'reminder', bandId: BAND, reminderIds: ids }), ENV, w.deps)).status, 200);
  assert.equal((await handle(req(tok, { kind: 'reminder', bandId: BAND, reminderIds: ids.slice(0, 10) }), ENV, w.deps)).status, 200, '60 in the hour');
  assert.equal((await handle(req(tok, { kind: 'reminder', bandId: BAND, reminderIds: ids.slice(0, 1) }), ENV, w.deps)).status, 429);
  assert.equal(w.calls.onesignal.length, 60);
  // With a KV namespace the count is shared by every worker instance.
  const kv = new Map();
  const RATE = { get: async (k) => kv.get(k) || null, put: async (k, v) => { kv.set(k, v); } };
  _test.resetKeys();
  const w2 = world({ proposals, reminders });
  assert.equal((await handle(req(tok, { kind: 'reminder', bandId: BAND, reminderIds: ids }), { ...ENV, RATE }, w2.deps)).status, 200);
  assert.equal([...kv.values()][0], '50');
});

test('PW8 a new suggestion and a confirmed rehearsal: their author only, to the band (not guests for a vote), words from the record', async () => {
  _test.resetKeys();
  const suggestions = { s1: { title: 'Harbor Moon', artist: 'Juno Vale', by: 'dana', byName: 'Dana Both', status: 'open', createdAt: NOW - MIN, yes: ['dana'], no: [] } };
  const proposals = { p1: { title: 'Run-through', location: 'Studio B', status: 'confirmed', proposedBy: 'dana', confirmedBy: 'ed', confirmedAt: NOW - MIN, confirmedOptionId: 'o1', confirmedEventId: 'reh-p1',
    options: [{ id: 'o1', date: '2026-12-20', startTime: '19:00', endTime: '21:00' }], expectedResponderIds: ['ed', 'dana', 'r968-4'] } };
  const w = world({ suggestions, proposals });
  let out = await (await handle(req(await token('u-dana'), { kind: 'suggestion-posted', bandId: BAND, suggestionId: 's1' }), ENV, w.deps)).json();
  assert.deepEqual(out.sent, ['ed', 'r968-4'], 'not Dana herself, not Gus the guest, not the removed or sample mates');
  assert.equal(w.calls.onesignal[0].body.headings.en, 'Fictional Fridays: Dana suggested a song');
  assert.equal(w.calls.onesignal[0].body.contents.en, '“Harbor Moon” by Juno Vale\nTap to listen and vote.');
  assert.equal((await handle(req(await token('u-ed'), { kind: 'suggestion-posted', bandId: BAND, suggestionId: 's1' }), ENV, w.deps)).status, 403, 'only its author');
  out = await (await handle(req(await token('u-ed'), { kind: 'rehearsal-confirmed', bandId: BAND, proposalId: 'p1' }), ENV, w.deps)).json();
  assert.deepEqual(out.sent, ['dana', 'r968-4']);
  assert.equal(w.calls.onesignal[1].body.contents.en, 'Run-through · Sun, Dec 20 · 7:00 PM–9:00 PM · Studio B\nIt\'s on the Calendar.');
  assert.equal((await handle(req(await token('u-dana'), { kind: 'rehearsal-confirmed', bandId: BAND, proposalId: 'p1' }), ENV, w.deps)).status, 403, 'only who confirmed it');
});

test('PW9 verifyIdToken accepts only a real token for this project', async () => {
  _test.resetKeys();
  const w = world();
  const c = await verifyIdToken(await token('u-ed'), P, w.deps);
  assert.equal(c.sub, 'u-ed');
  await assert.rejects(verifyIdToken('a.b', P, w.deps));
});

test('PW10 a payment marked (request 167): the person paid, once; only who recorded it, only while recent; never a Guest', async () => {
  _test.resetKeys();
  const pay = {
    g1: { venue: 'Pier Street Hall', gross: 60000, exp: 0, date: '2026-11-28' },
    p1: { kind: 'payment', to: 'r968-4', toName: 'Sam Keys', cents: 12000, method: 'venmo', forPay: 'g1', note: '', createdBy: 'ed', createdAt: NOW - MIN },
    p2: { kind: 'payment', to: 'dana', toName: 'Dana', cents: 5000, method: 'cash', forPay: '', note: 'Settle up', createdBy: 'ed', createdAt: NOW - 60 * MIN },
    p3: { kind: 'payment', to: 'gus', toName: 'Gus', cents: 5000, method: 'cash', forPay: '', note: 'Settle up', createdBy: 'ed', createdAt: NOW - MIN },
    p4: { kind: 'payment', to: 'dana', toName: 'Dana', cents: 5000, method: 'cash', forPay: '', note: 'Settle up', createdBy: 'dana', createdAt: NOW - MIN }
  };
  const w = world({ pay });
  const r = await handle(req(await token('u-ed'), { kind: 'pay-marked', bandId: BAND, ids: ['p1', 'p2', 'p3', 'p4'] }), ENV, w.deps);
  const out = await r.json();
  assert.equal(r.status, 200, JSON.stringify(out));
  assert.deepEqual(out.sent, ['r968-4'], 'only Sam: an hour-old payment, a Guest and someone else\'s record send nothing');
  const b = w.calls.onesignal[0].body;
  assert.deepEqual(b.include_aliases.external_id, ['u-sam']);
  assert.equal(b.headings.en, 'Fictional Fridays: Ed marked you paid $120');
  assert.equal(b.contents.en, 'Pier Street Hall · Venmo\nTap to see it on Pay.');
  assert.equal(b.url, ENV.ALLOWED_ORIGIN + '/?open=pay&band=' + BAND);
  const again = world({ pay });
  await handle(req(await token('u-ed'), { kind: 'pay-marked', bandId: BAND, ids: ['p1'] }), ENV, again.deps);
  assert.equal(again.calls.onesignal[0].body.idempotency_key, b.idempotency_key, 'the same payment twice: one alert');
});

test('PW11 a tapped alert opens inside the app on the live address (/outoftimeband/), never another site (PUSH-LINK-PATH)', async () => {
  _test.resetKeys();
  assert.equal(appBase({ ALLOWED_ORIGIN: 'https://x.github.io', APP_URL: 'https://x.github.io/outoftimeband/' }), 'https://x.github.io/outoftimeband/');
  assert.equal(appBase({ ALLOWED_ORIGIN: 'https://x.github.io', APP_URL: 'https://x.github.io/outoftimeband/index.html?a=1' }), 'https://x.github.io/outoftimeband/');
  assert.equal(appBase({ ALLOWED_ORIGIN: 'https://x.github.io', APP_URL: 'https://evil.example/outoftimeband/' }), 'https://x.github.io/', 'an address off the app\'s origin is ignored');
  assert.equal(appBase({ ALLOWED_ORIGIN: 'https://x.github.io', APP_URL: 'https://x.github.io.evil.example/' }), 'https://x.github.io/', 'a look-alike host is ignored');
  assert.equal(appBase({ ALLOWED_ORIGIN: 'https://s.web.app' }), 'https://s.web.app/', 'no APP_URL: the root (staging)');
  const env = Object.assign({}, ENV, { ALLOWED_ORIGIN: 'https://x.github.io', APP_URL: 'https://x.github.io/outoftimeband/' });
  const w = world({ gigChanges: { c1: change() } });
  const r = await handle(req(await token('u-ed'), gigReq, 'https://x.github.io'), env, w.deps);
  assert.equal(r.status, 200);
  assert.equal(w.calls.onesignal[0].body.url, 'https://x.github.io/outoftimeband/?open=gigchange&band=' + BAND + '&change=c1');
  // LOGO-SWEEP: the alert's picture is the app's own GigLine icon at the app's address, not the OneSignal dashboard's.
  assert.equal(w.calls.onesignal[0].body.chrome_web_icon, 'https://x.github.io/outoftimeband/icon-192.png');
  assert.equal(w.calls.onesignal[0].body.firefox_icon, 'https://x.github.io/outoftimeband/icon-192.png');
  assert.equal(alertIcon('/'), undefined, 'no address known: no icon (the dashboard\'s stays)');
  assert.equal(alertIcon('http://x.test/'), undefined, 'https only');
});

test('PW12 one alert per gig on the phone: a newer change to the same gig replaces the older one (PUSH-DUPES)', async () => {
  _test.resetKeys();
  const w = world({ gigChanges: { c1: change(), c2: change({ changeId: 'c2', changes: [{ field: 'time', label: 'Start', from: '8 PM', to: '9 PM' }] }), c3: change({ changeId: 'c3', gigId: 'g2' }) } });
  for (const id of ['c1', 'c2', 'c3']) await handle(req(await token('u-ed'), Object.assign({}, gigReq, { changeId: id })), ENV, w.deps);
  const topics = w.calls.onesignal.map((c) => c.body.web_push_topic);
  assert.deepEqual(topics, ['gig-' + BAND + '-g1', 'gig-' + BAND + '-g1', 'gig-' + BAND + '-g2'], 'same gig, same topic; another gig, its own');
  assert.notEqual(w.calls.onesignal[0].body.idempotency_key, w.calls.onesignal[1].body.idempotency_key, 'the newer change still sends');
  assert.equal(w.calls.onesignal[0].body.data.gigId, 'g1', 'the app can clear it by gig on Got it');
});

test('PW13 every band\'s choices fit in one or two tags (PUSH-TAG-LIMIT); the older one-tag-per-band form still reads', async () => {
  _test.resetKeys();
  const p = { schedule: 'alert', setlist: 'record', direct: 'quiet', chatter: 'mute', quiet: { on: true, from: '09:00', to: '11:00' }, tz: 480, onStageUntil: 0 };
  const e = bandEntry(BAND, p);
  assert.ok(e.length < 60, 'an entry is short: ' + e);
  assert.equal(tagFor({ oot: 'other-band|mmmm||0|0;' + e }, BAND), prefTag(p), 'same meaning as the older form');
  assert.equal(tagFor({ oot2: e }, BAND), prefTag(p), 'the overflow tag');
  assert.equal(tagFor({ ['oot_' + BAND]: 's:m' }, BAND), 's:m', 'older form');
  assert.equal(tagFor({ oot: 'other-band|mmmm||0|0' }, BAND), '', 'not listed: the defaults');
  // Through the worker: Dana's one-tag entry says Direct messages quietly, so a proposal doesn't interrupt her.
  const proposals = { p1: { title: 'Run-through', status: 'open', proposedBy: 'ed', proposedAt: NOW - MIN, options: [{ id: 'o1', date: '2026-12-20' }], responses: {}, expectedResponderIds: ['ed', 'dana'] } };
  const w = world({ proposals }, { users: { 'u-dana': { tags: { oot: e } } } });
  const out = await (await handle(req(await token('u-ed'), { kind: 'proposal-posted', bandId: BAND, proposalId: 'p1' }), ENV, w.deps)).json();
  assert.deepEqual([out.sent, out.muted], [[], ['dana']]);
});

// ── Step 1c (ALERTS-PLAN.md): the new alert kinds ──
const send = async (w, uid, body) => { const r = await handle(req(await token(uid), Object.assign({ bandId: BAND }, body)), ENV, w.deps); return { status: r.status, out: await r.json() }; };
const quietTag = (tz) => ({ oot: bandEntry(BAND, { quiet: { on: true, from: '09:00', to: '12:00' }, tz }) });   // 10 AM in LA is inside

test('PW14 a new gig on the Calendar: a leader only, recent, to the band (not guests); respects quiet hours (only changes break through)', async () => {
  _test.resetKeys();
  const ev = { id: 'g9', type: 'gig', title: 'Harbor Lights', date: '2026-12-20', note: 'Dockside Hall', createdBy: 'ed', __created: NOW - MIN };
  const w = world({ events: { g9: ev, old: Object.assign({}, ev, { __created: NOW - 60 * MIN }), b1: Object.assign({}, ev, { type: 'blackout' }) } },
    { users: { 'u-sam': { tags: quietTag(480) } } });
  const r = await send(w, 'u-ed', { kind: 'event-added', id: 'g9' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.out.sent, ['dana']);
  assert.deepEqual(r.out.muted, ['r968-4'], 'a new gig waits for quiet hours to end');
  const n = w.calls.onesignal[0].body;
  assert.match(n.headings.en, /^Fictional Fridays: new gig · Harbor Lights$/);
  assert.match(n.contents.en, /Dockside Hall/);
  assert.match(n.url, /open=event&band=fictional-fridays&event=g9$/);
  assert.ok(!n.include_aliases.external_id.includes('u-gus'), 'not a guest');
  assert.equal((await send(w, 'u-dana', { kind: 'event-added', id: 'g9' })).status, 403, 'a member can\'t announce a gig');
  assert.equal((await send(w, 'u-ed', { kind: 'event-added', id: 'old' })).status, 403, 'an old event is not announced');
  assert.equal((await send(w, 'u-ed', { kind: 'event-added', id: 'b1' })).status, 403, 'a blackout is never announced');
  assert.equal(URGENT['event-added'], undefined);
});

test('PW14b a gig named after its venue says the name once', async () => {
  _test.resetKeys();
  const w = world({ events: { g9: { id: 'g9', type: 'gig', title: 'Lantern Room', date: '2026-12-20', note: 'The Lantern Room', createdBy: 'ed', __created: NOW - MIN } } });
  assert.equal((await send(w, 'u-ed', { kind: 'event-added', id: 'g9' })).status, 200);
  const n = w.calls.onesignal[0].body;
  assert.match(n.headings.en, /Lantern Room$/);
  assert.doesNotMatch(n.contents.en, /Lantern Room/);
});

test('REH-DELETE-PUSH a deleted rehearsal vote: whoever deleted it, once it is really gone, to the band (not guests)', async () => {
  _test.resetKeys();
  const line = { who: 'dana', action: 'proposal.delete', target: 'pGone', summary: 'deleted Winter Set Run-through', ts: NOW - MIN };
  const w = world({ activityLog: { a1: line, old: { ...line, ts: NOW - 60 * MIN }, other: { ...line, action: 'proposal.vote' }, still: { ...line, target: 'pHere' } }, proposals: { pHere: { status: 'open', proposedBy: 'dana' } } });
  const r = await send(w, 'u-dana', { kind: 'proposal-deleted', id: 'a1' });
  assert.equal(r.status, 200, JSON.stringify(r.out));
  assert.deepEqual(r.out.sent.slice().sort(), ['ed', 'r968-4']);
  const n = w.calls.onesignal[0].body;
  assert.match(n.headings.en, /^Fictional Fridays: Dana deleted a rehearsal vote$/);
  assert.equal(n.contents.en, 'Winter Set Run-through\nThere\'s nothing to answer now.');
  assert.ok(!n.include_aliases.external_id.includes('u-gus'), 'not a guest');
  assert.equal((await send(w, 'u-ed', { kind: 'proposal-deleted', id: 'a1' })).status, 403, 'only who deleted it');
  for (const id of ['old', 'other', 'still']) assert.equal((await send(w, 'u-dana', { kind: 'proposal-deleted', id })).status, 403, id);
  assert.equal(URGENT['proposal-deleted'], undefined);
});

test('PW15 a gig change still breaks quiet hours; a confirmed rehearsal now waits (NOTIF-RULES)', async () => {
  const tag = tagFor(quietTag(480), BAND);
  assert.equal(allowedNow(tag, 'schedule', NOW, true), true, 'a change or cancellation');
  assert.equal(allowedNow(tag, 'schedule', NOW, false), false, 'news: a new gig, a confirmed rehearsal');
  _test.resetKeys();
  const w = world({ gigChanges: { c1: change() } }, { users: { 'u-dana': { tags: quietTag(480) } } });
  const r = await send(w, 'u-ed', { kind: 'gig-change', changeId: 'c1' });
  assert.ok(r.out.sent.includes('dana'), 'gig change reaches a quiet phone');
});

test('PW16 a published setlist: whoever published it, to who they picked; Setlist updates "Just keep a record" mutes it; not as a gig change', async () => {
  _test.resetKeys();
  const sc = change({ kind: 'setlist', changes: [{ field: 'setlist', label: 'Setlist', from: '', to: 'revision 1' }], recipients: ['dana', 'r968-4'], by: 'dana' });
  const w = world({ gigChanges: { s1: sc } }, { users: { 'u-sam': { tags: { oot: bandEntry(BAND, { setlist: 'record' }) } } } });
  const r = await send(w, 'u-dana', { kind: 'setlist-published', changeId: 's1' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.out.skipped, ['dana'], 'never the sender');
  assert.deepEqual(r.out.muted, ['r968-4']);
  assert.equal(w.calls.onesignal.length, 0);
  const w2 = world({ gigChanges: { s1: Object.assign({}, sc, { by: 'ed' }) } });
  const r2 = await send(w2, 'u-ed', { kind: 'setlist-published', changeId: 's1' });
  const n = w2.calls.onesignal[0].body;
  assert.equal(n.headings.en, 'Fictional Fridays: new setlist for Pier Street Social');
  assert.match(n.url, /open=gigchange&band=fictional-fridays&change=s1$/);
  assert.equal(n.web_push_topic, 'setlist-fictional-fridays-g1');
  assert.deepEqual(r2.out.sent.sort(), ['dana', 'r968-4']);
  assert.equal((await send(w2, 'u-ed', { kind: 'gig-change', changeId: 's1' })).status, 403, 'a setlist can\'t be sent as an urgent gig change');
  const w3 = world({ gigChanges: { s2: Object.assign({}, sc, { by: 'ed', changes: [{ field: 'setlist', from: 'revision 1', to: 'revision 2' }] }) } });
  await send(w3, 'u-ed', { kind: 'setlist-published', changeId: 's2' });
  assert.equal(w3.calls.onesignal[0].body.headings.en, 'Fictional Fridays: setlist updated for Pier Street Social');
  assert.equal((await send(w, 'u-ed', { kind: 'setlist-published', changeId: 's1' })).status, 403, 'not someone else\'s');
});

test('PW17 an announcement: a leader\'s own, just posted, to everyone in the band (guests too); words from the record', async () => {
  _test.resetKeys();
  const a = { text: 'Black shirts Saturday, please.', by: 'ed', byName: 'Ed Leader', createdAt: NOW - MIN, active: true, __created: NOW - MIN };
  const w = world({ announcements: { a1: a, a2: Object.assign({}, a, { active: false }) } });
  const r = await send(w, 'u-ed', { kind: 'announcement-posted', id: 'a1', text: 'FREE MONEY' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.out.sent.sort(), ['dana', 'gus', 'r968-4']);
  const n = w.calls.onesignal[0].body;
  assert.equal(n.headings.en, 'Fictional Fridays: announcement from Ed');
  assert.equal(n.contents.en, 'Black shirts Saturday, please.');
  assert.match(n.url, /open=home&band=fictional-fridays$/);
  assert.equal((await send(w, 'u-dana', { kind: 'announcement-posted', id: 'a1' })).status, 403);
  assert.equal((await send(w, 'u-ed', { kind: 'announcement-posted', id: 'a2' })).status, 403, 'taken down');
});

test('PW18 chat and direct messages: the writer only; a DM to its one person (Messages and requests), band chat to all (Band chat, can be muted); newest replaces older', async () => {
  _test.resetKeys();
  const msg = (o) => Object.assign({ who: 'dana', to: 'band', txt: 'Running 10 late', ts: NOW - 5000 }, o);
  const pair = ['dana', 'r968-4'].sort().join('__');
  const w = world({ messages: { m1: msg(), m2: msg({ ts: NOW - 60 * MIN }) }, ['dms/' + pair + '/messages']: { d1: msg({ to: 'r968-4', txt: 'Can you bring the DI box?' }) } },
    { users: { 'u-ed': { tags: { oot: bandEntry(BAND, { chatter: 'mute' }) } }, 'u-sam': { tags: { oot: bandEntry(BAND, { chatter: 'quiet' }) } } } });
  const c = await send(w, 'u-dana', { kind: 'chat-posted', id: 'm1' });
  assert.equal(c.status, 200);
  assert.deepEqual(c.out.sent, ['gus']);
  assert.deepEqual(c.out.muted.sort(), ['ed', 'r968-4'], 'Band chat: Mute / Quietly');
  let n = w.calls.onesignal[0].body;
  assert.equal(n.headings.en, 'Fictional Fridays · Dana');
  assert.equal(n.contents.en, 'Running 10 late');
  assert.equal(n.web_push_topic, 'chat-fictional-fridays');
  assert.match(n.url, /open=chat&band=fictional-fridays&thread=band&msg=m1$/);
  const d = await send(w, 'u-dana', { kind: 'dm-posted', id: 'd1', to: 'r968-4' });
  assert.deepEqual(d.out.sent, ['r968-4'], 'a DM is not muted by Band chat settings');
  n = w.calls.onesignal[1].body;
  assert.equal(n.headings.en, 'Dana (Fictional Fridays)');
  assert.deepEqual(n.include_aliases.external_id, ['u-sam']);
  assert.match(n.url, /thread=dana&msg=d1$/);
  assert.equal((await send(w, 'u-ed', { kind: 'chat-posted', id: 'm1' })).status, 403, 'not the writer');
  assert.equal((await send(w, 'u-dana', { kind: 'chat-posted', id: 'm2' })).status, 403, 'an old message');
  assert.equal((await send(w, 'u-dana', { kind: 'dm-posted', id: 'd1', to: 'ed' })).status, 404, 'not in that conversation');
  assert.equal((await send(w, 'u-dana', { kind: 'dm-posted', id: 'd1', to: '../x' })).status, 400);
});

test('PW19 one gig change, one alert: the "📌 Gig updated" chat line from Save and tell sends no chat alert (it has its own gig-change alert)', async () => {
  _test.resetKeys();
  const w = world({ messages: { g1: { who: 'dana', to: 'band', txt: '📌 Gig updated — Fictional Fridays (Dec 24): Show 7:30 PM', shareType: 'gig-change', ts: NOW - 5000 } } });
  const c = await send(w, 'u-dana', { kind: 'chat-posted', id: 'g1' });
  assert.equal(c.status, 200);
  assert.deepEqual(c.out.sent, []);
  assert.equal((w.calls.onesignal || []).length, 0, 'nothing sent to OneSignal');
});

test("PW20 Send feedback (request 325): the writer's own new report, to the GigLine team set on the worker (never the request), whatever their band alert settings; none set, none sent", async () => {
  _test.resetKeys();
  const fb = { uid: 'u-dana', name: 'Dana Both', b: BAND, bn: 'Fictional Fridays', cat: 'idea', text: 'Let us color-code rehearsals.', at: NOW - MIN, status: 'new' };
  const w = world({ betaFeedback: { fbmabc123456789: fb, fbmold00000000: Object.assign({}, fb, { at: NOW - 60 * MIN }), fbmother0000000: Object.assign({}, fb, { uid: 'u-sam' }) } },
    { users: { 'u-team': { tags: quietTag(480) } } });
  const env = Object.assign({}, ENV, { FEEDBACK_ALERT_UIDS: 'u-team, u-dana,bad/uid' });
  const go = async (uid, body, e = env) => { const r = await handle(req(await token(uid), Object.assign({ bandId: BAND }, body)), e, w.deps); return { status: r.status, out: await r.json() }; };
  const r = await go('u-dana', { kind: 'feedback-posted', id: 'fbmabc123456789', to: 'u-ed', title: 'FREE MONEY' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.out.sent, ['u-team'], 'the team, not the writer, even inside their quiet hours');
  const n = w.calls.onesignal[0].body;
  assert.deepEqual(n.include_aliases.external_id, ['u-team']);
  assert.equal(n.headings.en, 'GigLine feedback · An idea');
  assert.equal(n.contents.en, 'Dana (Fictional Fridays): Let us color-code rehearsals.');
  assert.match(n.url, /\?open=feedback&fb=fbmabc123456789$/);
  assert.equal((await go('u-dana', { kind: 'feedback-posted', id: 'fbmold00000000' })).status, 403, 'old');
  assert.equal((await go('u-dana', { kind: 'feedback-posted', id: 'fbmother0000000' })).status, 403, 'someone else\'s');
  assert.equal((await go('u-dana', { kind: 'feedback-posted', id: '../band' })).status, 400);
  const none = await go('u-dana', { kind: 'feedback-posted', id: 'fbmabc123456789' }, ENV);
  assert.equal(none.status, 200); assert.deepEqual(none.out.sent, []);
  assert.equal(w.calls.onesignal.length, 1);
  assert.deepEqual(teamUids({ FEEDBACK_ALERT_UIDS: ' a1,a1 b2 ,c/3' }), ['a1', 'b2']);
});

// ── GIG-OFFER-PUSH (Dec 25): a gig offer and its reminders reach a closed phone ──
const offer = (over = {}) => Object.assign({ id: 'gof1', title: 'Elks Lodge', venue: 'Elks Lodge', street: '', city: '', loadin: '6:30 PM', sc: '', settime: '8:00 PM', notes: '',
  options: [{ id: 'o1', date: '2027-01-15' }], dates: ['2027-01-15'], answerBy: '2027-01-02', date: '2027-01-15',
  answers: { ed: { o1: 'in' } }, answeredAt: { ed: NOW - MIN }, expectedResponderIds: ['ed', 'dana', 'r968-4', 'gus'],
  status: 'open', createdBy: 'ed', createdAt: NOW - MIN, reminderState: {} }, over);

test('PW21 a gig offer: the leader who sent it, just now, to each bandmate it asks who hasn\'t answered (never a guest or the sender); words from the offer, no money; opens the offer', async () => {
  _test.resetKeys();
  const w = world({ gigOffers: { gof1: offer() } });
  const r = await handle(req(await token('u-ed'), { kind: 'offer-posted', bandId: BAND, id: 'gof1', title: 'FREE MONEY' }), ENV, w.deps);
  const out = await r.json();
  assert.equal(r.status, 200, JSON.stringify(out));
  assert.deepEqual(out.sent, ['dana', 'r968-4'], 'not Ed (sent it, In already), not Gus the guest');
  const b = w.calls.onesignal[0].body;
  assert.deepEqual(b.include_aliases.external_id, ['u-dana', 'u-sam']);
  assert.equal(b.headings.en, 'Fictional Fridays: Gig offer: Elks Lodge · Fri, Jan 15 — are you in?');
  assert.equal(b.contents.en, 'Set 8:00 PM · load-in 6:30 PM · answer by Sat, Jan 2\nFrom Ed · not booked yet\nTap to answer In, Maybe or Out.');
  assert.equal(b.url, ENV.ALLOWED_ORIGIN + '/?open=gigoffer&band=' + BAND + '&offer=gof1');
  assert.ok(!/FREE MONEY|\$/.test(JSON.stringify(b)));
  // Dana already answered: only Sam. A member can't announce someone else's offer; nor can a leader for someone else's
  // offer, an old one, or a declined or deleted one.
  const w2 = world({ gigOffers: { gof1: offer({ answers: { ed: { o1: 'in' }, dana: { o1: 'out' } } }) } });
  assert.deepEqual((await (await handle(req(await token('u-ed'), { kind: 'offer-posted', bandId: BAND, id: 'gof1' }), ENV, w2.deps)).json()).sent, ['r968-4']);
  assert.equal((await handle(req(await token('u-dana'), { kind: 'offer-posted', bandId: BAND, id: 'gof1' }), ENV, w.deps)).status, 403, 'a member, someone else\'s offer');
  for (const [o, why] of [[offer({ createdBy: 'dana' }), 'not his'], [offer({ createdAt: NOW - 3600e3 }), 'old'], [offer({ status: 'declined' }), 'declined']]) {
    _test.resetKeys();
    const w3 = world({ gigOffers: { gof1: o } });
    assert.equal((await handle(req(await token('u-ed'), { kind: 'offer-posted', bandId: BAND, id: 'gof1' }), ENV, w3.deps)).status, 403, why);
    assert.equal(w3.calls.onesignal.length, 0, why);
  }
  assert.equal((await handle(req(await token('u-ed'), { kind: 'offer-posted', bandId: BAND, id: 'gone' }), ENV, world().deps)).status, 404, 'deleted: nothing');
});

test('PW21b a musician\'s own gig offer (GIG-OFFER-ANY-MEMBER, Dec 25): alerts every bandmate it asks but the sender, "From Dana"; a guest announces none', async () => {
  _test.resetKeys();
  const mine = offer({ createdBy: 'dana', answers: { dana: { o1: 'in' } }, answeredAt: { dana: NOW - MIN } });
  const w = world({ gigOffers: { gof1: mine } });
  const r = await handle(req(await token('u-dana'), { kind: 'offer-posted', bandId: BAND, id: 'gof1' }), ENV, w.deps);
  const out = await r.json();
  assert.equal(r.status, 200, JSON.stringify(out));
  assert.deepEqual(out.sent.sort(), ['ed', 'r968-4'], 'Ed the owner and Sam; not Dana (sent it), not Gus the guest');
  assert.match(w.calls.onesignal[0].body.contents.en, /\nFrom Dana · not booked yet\n/);
  _test.resetKeys();
  const wg = world({ gigOffers: { gof1: offer({ createdBy: 'gus' }) }, memberships: Object.assign({}, BASE.memberships, { 'u-gus': { role: 'guest', status: 'active', memberId: 'gus' } }) });
  assert.equal((await handle(req(await token('u-gus'), { kind: 'offer-posted', bandId: BAND, id: 'gof1' }), ENV, wg.deps)).status, 403, 'a guest');
  assert.equal(wg.calls.onesignal.length, 0);
});

test('PW22 gig offer reminders (automatic 12 h / 1 day, and Nudge): one alert each to whoever still owes an answer; none once they answer, or the offer is declined, booked or deleted', async () => {
  _test.resetKeys();
  const reminders = {
    'gof-gof1-r968-4-r1': { to: 'r968-4', offerId: 'gof1', reminderNumber: 1, mode: 'auto', createdBy: 'dana', createdAt: NOW - MIN, title: 'IGNORED', message: 'IGNORED', push: 'disabled' },
    'gof-gof1-ed-r1': { to: 'ed', offerId: 'gof1', reminderNumber: 1, mode: 'auto', createdBy: 'dana', createdAt: NOW - MIN },
    'gof-gof1-r968-4-r2-mn1': { to: 'r968-4', offerId: 'gof1', reminderNumber: 2, mode: 'manual', note: 'Need to tell the venue Friday', createdBy: 'dana', createdAt: NOW - MIN },
    'gof-gof1-gus-r1': { to: 'gus', offerId: 'gof1', reminderNumber: 1, mode: 'auto', createdBy: 'dana', createdAt: NOW - MIN }
  };
  const w = world({ gigOffers: { gof1: offer() }, reminders });
  const out = await (await handle(req(await token('u-dana'), { kind: 'reminder', bandId: BAND, reminderIds: Object.keys(reminders) }), ENV, w.deps)).json();
  assert.deepEqual(out.sent, ['r968-4', 'r968-4'], 'Sam twice (automatic, then a Nudge); Ed answered; Gus is a guest');
  const [a, b] = w.calls.onesignal.map((c) => c.body);
  assert.equal(a.headings.en, 'Fictional Fridays: Gig offer: are you in?');
  assert.equal(a.contents.en, 'Elks Lodge · Fri, Jan 15 · Set 8:00 PM · load-in 6:30 PM · answer by Sat, Jan 2\nTap to answer In, Maybe or Out.');
  assert.equal(b.headings.en, 'Fictional Fridays: please answer · Gig offer: are you in?');
  assert.match(b.contents.en, /^“Need to tell the venue Friday” — Dana Both\nElks Lodge .* · Reminder #2\nTap to answer/);
  assert.ok(a.url.endsWith('?open=gigoffer&band=' + BAND + '&offer=gof1'));
  for (const [o, why] of [[offer({ answers: { ed: { o1: 'in' }, 'r968-4': { o1: 'maybe' } } }), 'Sam answered'], [offer({ status: 'declined' }), 'declined'], [offer({ status: 'booked' }), 'booked'], [null, 'deleted']]) {
    _test.resetKeys();
    const w2 = world({ gigOffers: o ? { gof1: o } : {}, reminders });
    const o2 = await (await handle(req(await token('u-dana'), { kind: 'reminder', bandId: BAND, reminderIds: Object.keys(reminders) }), ENV, w2.deps)).json();
    assert.deepEqual([o2.sent, w2.calls.onesignal.length], [[], 0], why);
  }
});

test('PW23 a gig offer is a Direct alert: muted by Direct off or Quietly, held by quiet hours and On stage (not urgent like a gig change)', async () => {
  _test.resetKeys();
  const quietNow = prefTag({ quiet: { on: true, from: '09:00', to: '11:00' }, tz: 480 });
  const w = world({ gigOffers: { gof1: offer() } }, { users: { 'u-dana': { tags: { ['oot_' + BAND]: quietNow } }, 'u-sam': { tags: { ['oot_' + BAND]: prefTag({ direct: 'mute' }) } } } });
  const out = await (await handle(req(await token('u-ed'), { kind: 'offer-posted', bandId: BAND, id: 'gof1' }), ENV, w.deps)).json();
  assert.deepEqual([out.sent, out.muted.sort()], [[], ['dana', 'r968-4']]);
  assert.equal(w.calls.onesignal.length, 0);
});

test('PW24 Follow up on a gig change: one alert to each bandmate just reminded who still has not tapped Got it', async () => {
  _test.resetKeys();
  const ask = async (w, uid = 'u-ed', body = {}) => handle(req(await token(uid), Object.assign({ kind: 'gig-followup', bandId: BAND, changeId: 'c1' }, body)), ENV, w.deps);
  const n = (over = {}) => Object.assign({ changeId: 'c1', by: 'ed', ackAt: null, supersededBy: null, remindedAt: NOW - 5000, reminders: 1, remindedBy: 'ed' }, over);
  // The change itself is two hours old: a follow-up is judged by the reminder, not by the change.
  const old = change({ at: NOW - 120 * MIN });
  const w = world({ gigChanges: { c1: old }, gigNotices: { 'c1__dana': n({ ackAt: NOW - 1000 }), 'c1__r968-4': n(), 'c1__lee': n(), 'c1__pat': n(), 'c1__ed': n() } });
  const out = await (await ask(w)).json();
  assert.deepEqual(out.sent, ['r968-4'], 'Sam only: Dana tapped Got it; Lee left; Pat is a sample; Ed sent it');
  const a = w.calls.onesignal[0].body;
  assert.equal(a.headings.en, 'Fictional Fridays: Pier Street Social changed');
  assert.equal(a.contents.en, 'Reminder from Ed Leader\nLoad-in: 5:30 PM → 5:00 PM\nTap to open it and tap Got it.');
  assert.ok(a.url.endsWith('?open=gigchange&band=' + BAND + '&change=c1'));
  assert.equal(a.web_push_topic, 'gig-' + BAND + '-g1', 'it takes the first alert\'s place on the phone');
  // The same reminder asked for twice is one alert; the next reminder is a new one.
  await ask(w);
  assert.equal(w.calls.onesignal[1].body.idempotency_key, a.idempotency_key);
  const w2 = world({ gigChanges: { c1: old }, gigNotices: { 'c1__r968-4': n({ reminders: 2 }) } });
  await ask(w2);
  assert.notEqual(w2.calls.onesignal[0].body.idempotency_key, a.idempotency_key);
  for (const [notice, why] of [[n({ supersededBy: 'c2' }), 'a newer change'], [n({ remindedAt: NOW - 60 * MIN }), 'reminded an hour ago'], [n({ remindedAt: null, remindedBy: null }), 'never reminded'], [n({ remindedBy: 'dana' }), 'someone else\'s reminder'], [null, 'no notice']]) {
    const x = world({ gigChanges: { c1: old }, gigNotices: notice ? { 'c1__r968-4': notice } : {} });
    assert.deepEqual([(await (await ask(x)).json()).sent, x.calls.onesignal.length], [[], 0], why);
  }
  const m = world({ gigChanges: { c1: old }, gigNotices: { 'c1__r968-4': n({ remindedBy: 'dana' }) } });
  assert.equal((await ask(m, 'u-dana')).status, 403, 'a musician can\'t send one');
  // A published setlist: its own words and topic, and the bandmate's Setlist updates choice decides.
  const set = { gigChanges: { c1: change({ kind: 'setlist', at: NOW - 120 * MIN, changes: [{ field: 'setlist', from: 'r1', to: 'r2' }] }) }, gigNotices: { 'c1__r968-4': n() } };
  const s = world(set);
  assert.deepEqual((await (await ask(s)).json()).sent, ['r968-4']);
  const sb = s.calls.onesignal[0].body;
  assert.equal(sb.headings.en, 'Fictional Fridays: setlist for Pier Street Social');
  assert.match(sb.contents.en, /^Reminder from Ed Leader\nPier Street Social · .*Dec 12.*\nTap to open it and tap Got it\.$/);
  assert.equal(sb.web_push_topic, 'setlist-' + BAND + '-g1');
  const off = world(set, { users: { 'u-sam': { tags: { ['oot_' + BAND]: prefTag({ setlist: 'record' }) } } } });
  assert.deepEqual((await (await ask(off)).json()).muted, ['r968-4']);
  // A reminder waits for quiet hours, unlike the change itself.
  const q = world({ gigChanges: { c1: old }, gigNotices: { 'c1__r968-4': n() } }, { users: { 'u-sam': { tags: { ['oot_' + BAND]: prefTag({ quiet: { on: true, from: '09:00', to: '11:00' }, tz: 480 }) } } } });
  const qo = await (await ask(q)).json();
  assert.deepEqual([qo.sent, qo.muted], [[], ['r968-4']]);
});
