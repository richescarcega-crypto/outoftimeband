// Out of Time — STAGING phone-alert sender (Cloudflare Worker).
//
// The staging app POSTs one request per gig change or rehearsal nudge, signed with the sender's Firebase ID token.
// This worker sends a OneSignal push only after checking, with that same token against Firestore:
//   1. the token is a real, current sign-in for THIS staging Firebase project (RS256, Google's keys, aud/iss/exp);
//   2. the sender is an active owner/admin of the band (gig change), or an active member who may nudge for that
//      proposal (its proposer, an owner or an admin);
//   3. every recipient is an active member of the band (a removed musician gets nothing; sample mates have no account);
//      for a nudge, anyone who has already answered is skipped (re-checked here, not trusted from the phone).
// It answers { ok, sent: [memberId], unavailable: [memberId], skipped: [memberId] } — "unavailable" means OneSignal has
// no phone subscribed for that account (phone alerts off, never allowed, or blocked).
//
// Configuration (Cloudflare dashboard → the worker → Settings → Variables), never in the repository:
//   FIREBASE_PROJECT_ID   the STAGING Firebase project id (not outoftimeband-27c19)          plain variable
//   ONESIGNAL_APP_ID      the STAGING OneSignal app id                                        plain variable
//   ALLOWED_ORIGIN        https://<staging-id>.web.app                                        plain variable
//   ONESIGNAL_REST_KEY    the staging OneSignal app's REST API key                            SECRET (encrypt)
//
// No service account is needed: Firestore is read as the sender (their token), so the band's own security rules
// decide what this worker can see.

const LIVE_PROJECT = 'outoftimeband-27c19';
const LIVE_ONESIGNAL = 'e06e94e9-9159-4218-a2e0-50a9ea8d9138';
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MAX_RECIPIENTS = 50;

let jwksCache = { at: 0, keys: [] };

function b64urlBytes(s) {
  s = String(s).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const b64urlJson = (s) => JSON.parse(new TextDecoder().decode(b64urlBytes(s)));

async function googleKeys(fetchImpl, now) {
  if (jwksCache.keys.length && now - jwksCache.at < 3600e3) return jwksCache.keys;
  const r = await fetchImpl(JWKS_URL);
  if (!r.ok) throw new Error('jwks ' + r.status);
  const j = await r.json();
  jwksCache = { at: now, keys: j.keys || [] };
  return jwksCache.keys;
}

/** A Firebase ID token for this project, or throws. Returns its claims. */
export async function verifyIdToken(token, projectId, deps) {
  const now = deps.now();
  const parts = String(token || '').split('.');
  if (parts.length !== 3) throw new Error('not-a-token');
  const header = b64urlJson(parts[0]);
  const claims = b64urlJson(parts[1]);
  if (header.alg !== 'RS256') throw new Error('bad-alg');
  const jwk = (await googleKeys(deps.fetch, now)).find((k) => k.kid === header.kid);
  if (!jwk) throw new Error('unknown-key');
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) throw new Error('bad-signature');
  const t = Math.floor(now / 1000);
  if (claims.aud !== projectId || claims.iss !== 'https://securetoken.google.com/' + projectId) throw new Error('wrong-project');
  if (!(claims.exp > t) || !(claims.iat <= t + 300) || !claims.sub) throw new Error('expired');
  return claims;
}

/** One Firestore document read as the signed-in sender (their token, the band's rules). null when missing/denied. */
async function readDoc(projectId, path, token, fetchImpl) {
  const r = await fetchImpl('https://firestore.googleapis.com/v1/projects/' + projectId + '/databases/(default)/documents/' + path, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) return null;
  return (await r.json()).fields || {};
}
const sv = (f, k) => (f && f[k] && (f[k].stringValue != null ? f[k].stringValue : (f[k].booleanValue != null ? f[k].booleanValue : null)));

/** A OneSignal idempotency key must be a UUID: derive one from our own key (same change → same alert, once). */
async function uuidFrom(text) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text))));
  h[6] = (h[6] & 0x0f) | 0x40; h[8] = (h[8] & 0x3f) | 0x80;
  const x = Array.from(h.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
  return x.slice(0, 8) + '-' + x.slice(8, 12) + '-' + x.slice(12, 16) + '-' + x.slice(16, 20) + '-' + x.slice(20, 32);
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;

/** The whole request. deps: { fetch, now } (injected in tests). */
export async function handle(request, env, deps) {
  deps = deps || { fetch: (...a) => fetch(...a), now: () => Date.now() };
  const origin = env.ALLOWED_ORIGIN || '';
  const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Vary': 'Origin' };
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: Object.assign({ 'Content-Type': 'application/json' }, cors) });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return reply(405, { ok: false, error: 'method' });
  // Refuse to run as anything but staging.
  if (!env.FIREBASE_PROJECT_ID || env.FIREBASE_PROJECT_ID === LIVE_PROJECT) return reply(500, { ok: false, error: 'not-configured' });
  if (!env.ONESIGNAL_APP_ID || env.ONESIGNAL_APP_ID === LIVE_ONESIGNAL || !env.ONESIGNAL_REST_KEY) return reply(500, { ok: false, error: 'not-configured' });
  if (origin && request.headers.get('Origin') && request.headers.get('Origin') !== origin) return reply(403, { ok: false, error: 'origin' });

  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  let claims;
  try { claims = await verifyIdToken(token, env.FIREBASE_PROJECT_ID, deps); } catch (e) { return reply(401, { ok: false, error: 'sign-in' }); }
  let body;
  try { body = await request.json(); } catch (e) { return reply(400, { ok: false, error: 'json' }); }
  const kind = body.kind, bandId = String(body.bandId || '');
  const ids = Array.from(new Set((body.targetExternalIds || []).map(String))).filter((x) => SAFE_ID.test(x) && x !== claims.sub);
  if (!SAFE_ID.test(bandId) || !ids.length || ids.length > MAX_RECIPIENTS || ['gig-change', 'rehearsal-nudge'].indexOf(kind) < 0) return reply(400, { ok: false, error: 'request' });

  const P = env.FIREBASE_PROJECT_ID;
  const me = await readDoc(P, 'bands/' + bandId + '/memberships/' + claims.sub, token, deps.fetch);
  const role = sv(me, 'role'), status = sv(me, 'status');
  if (!me || status !== 'active') return reply(403, { ok: false, error: 'not-in-band' });
  let proposal = null;
  if (kind === 'gig-change') {
    if (['owner', 'admin'].indexOf(role) < 0) return reply(403, { ok: false, error: 'not-a-leader' });
    if (!SAFE_ID.test(String(body.changeId || ''))) return reply(400, { ok: false, error: 'request' });
  } else {
    if (!SAFE_ID.test(String(body.proposalId || ''))) return reply(400, { ok: false, error: 'request' });
    proposal = await readDoc(P, 'bands/' + bandId + '/proposals/' + body.proposalId, token, deps.fetch);
    if (!proposal || sv(proposal, 'status') !== 'open') return reply(409, { ok: false, error: 'proposal-closed' });
    if (['owner', 'admin'].indexOf(role) < 0 && sv(proposal, 'proposedBy') !== sv(me, 'memberId')) return reply(403, { ok: false, error: 'not-allowed' });
  }
  // Recipients: active roster members only (re-checked here); a nudge skips anyone who already answered.
  const answered = (proposal && proposal.responses && proposal.responses.mapValue && proposal.responses.mapValue.fields) || {};
  const send = [], skipped = [];
  for (const id of ids) {
    const m = await readDoc(P, 'bands/' + bandId + '/members/' + id, token, deps.fetch);
    if (!m || (sv(m, 'status') || 'active') !== 'active' || sv(m, 'sample') === true) { skipped.push(id); continue; }
    if (proposal && answered[id]) { skipped.push(id); continue; }
    send.push(id);
  }
  if (!send.length) return reply(200, { ok: true, sent: [], unavailable: [], skipped });

  const clip = (s, n) => String(s || '').slice(0, n);
  const deep = String(body.url || '');
  const res = await deps.fetch('https://api.onesignal.com/notifications?c=push', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Key ' + env.ONESIGNAL_REST_KEY },
    body: JSON.stringify({
      app_id: env.ONESIGNAL_APP_ID, target_channel: 'push',
      include_aliases: { external_id: send },
      headings: { en: clip(body.title, 120) }, contents: { en: clip(body.message, 400) },
      url: origin && deep.indexOf(origin + '/') === 0 ? deep : origin + '/',
      data: Object.assign({}, body.data || {}, { bandId, kind }),
      idempotency_key: await uuidFrom(body.idempotencyKey || body.idempotency_key || (kind + ':' + bandId + ':' + (body.changeId || body.proposalId) + ':' + send.join(',')))
    })
  });
  let j = {};
  try { j = await res.json(); } catch (e) {}
  if (!res.ok) return reply(502, { ok: false, error: 'onesignal', status: res.status, sent: [], unavailable: [], skipped });
  // OneSignal names the aliases with no subscribed phone; a notification with nobody subscribed has no id.
  const invalid = ((j.errors && j.errors.invalid_aliases && j.errors.invalid_aliases.external_id) || []).map(String);
  const nobody = !j.id || (Array.isArray(j.errors) && j.errors.some((e) => /not subscribed/i.test(String(e))));
  const unavailable = nobody ? send.slice() : send.filter((id) => invalid.indexOf(id) >= 0);
  const sent = send.filter((id) => unavailable.indexOf(id) < 0);
  return reply(200, { ok: true, sent, unavailable, skipped, notificationId: j.id || null });
}

export default { fetch: (request, env) => handle(request, env) };
export const _test = { resetKeys() { jwksCache = { at: 0, keys: [] }; }, uuidFrom };
