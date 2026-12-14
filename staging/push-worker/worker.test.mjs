// Unit tests for the band phone-alert sender (node --test staging/push-worker/worker.test.mjs).
// Google's signing keys, Firestore and OneSignal are stand-ins (a fetch stub); the token is signed with a key made here.
// The stand-in Firestore answers as the security rules would for an active member (it doesn't check them; the rules
// tests do).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, verifyIdToken, allowedNow, prefTag, RATE_PER_HOUR, _test } from './worker.mjs';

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
      if (path.length === 2) return json(200, { fields: flds(db.band) });
      if (path.length === 3 && path[2] === 'members') return json(200, { documents: Object.entries(db.members).map(([id, d]) => ({ name: docs + 'bands/' + BAND + '/members/' + id, fields: flds(d) })) });
      const d = (db[path[2]] || {})[path[3]];
      return d ? json(200, { fields: flds(d) }) : json(404, {});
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
