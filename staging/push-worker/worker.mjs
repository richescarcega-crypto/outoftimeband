// Out of Time — band phone-alert sender (Cloudflare Worker). One code base, deployed twice:
//   staging     FIREBASE_PROJECT_ID = the staging project, the staging OneSignal app
//   production  FIREBASE_PROJECT_ID = outoftimeband-27c19 AND ALLOW_LIVE = outoftimeband-27c19 (an explicit second
//               switch, so a staging deploy pointed at the live project by mistake still refuses), the live OneSignal app.
// It replaces the original app's oot-push worker (turned off for good, CHECKLIST PUSH-2).
//
// The app POSTs one request per band event, signed with the sender's Firebase ID token. Nothing in the request is
// trusted except "which event": the worker reads that event's document from Firestore AS THE SENDER (their token, so
// the band's own security rules decide what it can see) and from it decides
//   1. that the sender may announce it (a gig change: the leader who made it; a reminder: the member who wrote it;
//      a new proposal, suggestion or gig offer: its author; a confirmed rehearsal: whoever confirmed it), and that it
//      is recent;
//   2. who gets it: the event's own recipients, re-checked against the roster (active, not a sample mate, never the
//      sender, never someone who already answered), each addressed by their ACCOUNT uid (gap e: phones sign in to
//      OneSignal with their uid; a migrated member's roster id is not their uid);
//   3. the words: built here from the document (gap a), so nobody can put arbitrary text on bandmates' lock screens;
//   4. whether each recipient wants it now: their own choices, which their phone stores in one OneSignal tag ('oot') on
//      their own user (gap c: My notifications stays private; quiet hours and On stage are applied here).
// One alert per event per person: OneSignal's idempotency key is derived from the event's document id (a reminder's
// id is already one per reminder per person), so a retry, a reload or two phones asking for the same event send once.
// A per-sender limit (gap b) caps how many alerts one account can trigger in an hour.
//
// Answers { ok, sent:[memberId], unavailable:[memberId], skipped:[memberId], muted:[memberId] }.
//   unavailable: no phone subscribed for that account (alerts never turned on, blocked, or iPhone not on the Home Screen)
//   muted:       their own settings say not now (category off, quiet hours, On stage)
//
// Configuration (Cloudflare dashboard → the worker → Settings → Variables), never in the repository:
//   FIREBASE_PROJECT_ID   the Firebase project id                                              plain variable
//   ALLOW_LIVE            production only: outoftimeband-27c19                                  plain variable
//   ONESIGNAL_APP_ID      the OneSignal app id (public; also in the app)                       plain variable
//   ALLOWED_ORIGIN        the app's origin, e.g. https://richescarcega-crypto.github.io          plain variable
//   APP_URL (optional)    the app's full address when not at the root, e.g. …github.io/outoftimeband/  plain variable
//   ONESIGNAL_REST_KEY    the OneSignal app's REST API key                                     SECRET (encrypt)
//   RATE (optional)       a Workers KV namespace binding for the per-sender limit (free tier)
//   FEEDBACK_ALERT_UIDS (optional) the GigLine team's account uids, comma separated: who gets a phone alert for each
//                         new Send feedback report (request 325). Absent: feedback is only in the Beta Dashboard.  plain variable
// No Google service account: the sender's own token reads Firestore.

import GC from '../../js/oot-gig-change.js';
import REH from '../../js/oot-rehearsal.js';
import SUG from '../../js/oot-suggestions.js';
import GO from '../../js/oot-gig-offer.js';
import TAG from '../../js/oot-alert-tag.js';

const LIVE_PROJECT = 'outoftimeband-27c19';
const LIVE_ONESIGNAL = 'e06e94e9-9159-4218-a2e0-50a9ea8d9138';
const JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const MAX_RECIPIENTS = 50;
const MAX_REMINDERS = 50;
const FRESH_MS = 15 * 60 * 1000;          // an event older than this is not announced again
export const RATE_PER_HOUR = 60;          // alerts (OneSignal requests) one sender can trigger in an hour
const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
// Which My notifications category each kind belongs to. 'schedule' is never silenced by quiet hours or On stage
// (as in the app); a musician can still choose "Just keep a record" for it.
export const CATEGORY = { 'gig-change': 'schedule', 'gig-followup': 'schedule', 'rehearsal-confirmed': 'schedule', 'event-added': 'schedule', 'setlist-published': 'setlist',
  'reminder': 'direct', 'proposal-posted': 'direct', 'proposal-deleted': 'direct', 'offer-posted': 'direct', 'suggestion-posted': 'direct', 'pay-marked': 'direct', 'dm-posted': 'direct', 'announcement-posted': 'direct',
  'chat-posted': 'chatter', 'feedback-posted': 'team' };
// NOTIF-RULES (ALERTS-PLAN.md): only a change or cancellation of a gig or rehearsal gets through quiet hours and On stage.
// A new gig or a confirmed rehearsal is schedule news, but it waits like everything else.
export const URGENT = { 'gig-change': true };

let jwksCache = { at: 0, keys: [] };
const memRate = new Map();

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

/** Firestore REST value → plain JS. */
export function decode(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(decode);
  if ('mapValue' in v) return fields(v.mapValue.fields);
  return null;
}
const fields = (f) => Object.fromEntries(Object.entries(f || {}).map(([k, x]) => [k, decode(x)]));

/** One document read as the sender (their token, the band's rules). null when missing or denied.
 *  _created is Firestore's own time the document was made (not something the sender wrote). */
async function readDoc(ctx, path) {
  const r = await ctx.fetch(ctx.base + path, { headers: { Authorization: 'Bearer ' + ctx.token } });
  if (!r.ok) return null;
  const j = await r.json();
  return Object.assign(fields(j.fields), { _created: j.createTime ? Date.parse(j.createTime) : 0 });
}
/** A collection (the roster) read as the sender. [{ id, ...fields }] */
async function listDocs(ctx, path) {
  const r = await ctx.fetch(ctx.base + path + '?pageSize=300', { headers: { Authorization: 'Bearer ' + ctx.token } });
  if (!r.ok) return [];
  const j = await r.json();
  return (j.documents || []).map((d) => Object.assign({ id: String(d.name).split('/').pop() }, fields(d.fields)));
}

/** A OneSignal idempotency key must be a UUID: derive one from the event's own id (same event → same alert, once). */
export async function uuidFrom(text) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text))));
  h[6] = (h[6] & 0x0f) | 0x40; h[8] = (h[8] & 0x3f) | 0x80;
  const x = Array.from(h.slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
  return x.slice(0, 8) + '-' + x.slice(8, 12) + '-' + x.slice(12, 16) + '-' + x.slice(16, 20) + '-' + x.slice(20, 32);
}

// ── Recipients' own choices (gap c) ──
// The phone writes one tag per band: oot_<bandId> = "s:a,l:a,d:a,c:a,q:1320-480,tz:-480,st:0"
//   s/l/d/c = schedule / setlist / direct / chatter: a = alert, r = just keep a record, q = quietly, m = mute
//   q = quiet hours from-to in minutes after local midnight (absent = off), tz = the phone's getTimezoneOffset(),
//   st = On stage until (ms; 0 = off).
const CAT_KEY = { schedule: 's', setlist: 'l', direct: 'd', chatter: 'c' };
export function prefTag(p) {
  p = p || {};
  // 'quiet' (Direct messages and Band chat: kept quietly in the app) never interrupts either.
  const m = (v) => (v === 'record' ? 'r' : v === 'mute' ? 'm' : v === 'quiet' ? 'q' : 'a');
  const hm = (s) => { const [h, mi] = String(s || '0:0').split(':'); return Number(h) * 60 + Number(mi || 0); };
  const parts = Object.keys(CAT_KEY).map((k) => CAT_KEY[k] + ':' + m(p[k]));
  if (p.quiet && p.quiet.on) parts.push('q:' + hm(p.quiet.from) + '-' + hm(p.quiet.to));
  parts.push('tz:' + Number(p.tz || 0));
  parts.push('st:' + Number(p.onStageUntil || 0));
  return parts.join(',');
}
// Every band's choices in one tag ('oot', overflowing into 'oot2'): js/oot-alert-tag.js, shared with the app.
export const bandEntry = TAG.bandEntry;
export const tagFor = TAG.tagFor;
/** May this alert interrupt the recipient now? (Missing tag: yes, the defaults.) Same rule as the app's _ootNotifAllows. */
export function allowedNow(tag, category, now, urgent) {
  if (!tag) return true;
  const t = Object.fromEntries(String(tag).split(',').map((x) => x.split(':')));
  if ((t[CAT_KEY[category]] || 'a') !== 'a') return false;
  if (urgent === undefined ? category === 'schedule' : urgent) return true;
  if (Number(t.st || 0) > now) return false;
  if (t.q) {
    const [a, b] = t.q.split('-').map(Number);
    const local = new Date(now - Number(t.tz || 0) * 60000);
    const mins = local.getUTCHours() * 60 + local.getUTCMinutes();
    if (a <= b ? (mins >= a && mins < b) : (mins >= a || mins < b)) return false;
  }
  return true;
}

// ── Per-sender limit (gap b) ──
async function overLimit(env, uid, now, n) {
  const key = 'rate:' + uid + ':' + Math.floor(now / 3600e3);
  if (env.RATE && env.RATE.get) {
    const used = Number(await env.RATE.get(key)) || 0;
    if (used + n > RATE_PER_HOUR) return true;
    await env.RATE.put(key, String(used + n), { expirationTtl: 7200 });
    return false;
  }
  const used = memRate.get(key) || 0;   // without KV: per worker instance (best effort)
  if (used + n > RATE_PER_HOUR) return true;
  memRate.set(key, used + n);
  return false;
}

// Where a tapped alert opens: APP_URL (the app's full address, e.g. https://x.github.io/outoftimeband/; it must be on
// ALLOWED_ORIGIN), else the origin's root (PUSH-LINK-PATH: the live app isn't at the root).
export function appBase(env) {
  const o = String(env.ALLOWED_ORIGIN || '');
  let u = String(env.APP_URL || '');
  if (u && (!o || u.indexOf(o + '/') !== 0)) u = '';
  u = u ? u.split(/[?#]/)[0] : o + '/';
  return /\/$/.test(u) ? u : u.replace(/\/[^/]*$/, '/');
}
const appUrl = (base, q) => base + (q ? '?' + q : '');
/** The alert's icon: the app's 192 px icon next to its page (https only; none without a known address). */
export const alertIcon = (base) => (/^https:\/\/[^/]+\//.test(base) ? base + 'icon-192.png' : undefined);
/** ASSIST-GIG-NAME-DUP: the venue isn't repeated when it is the gig's name (ignoring case and a leading "The"), as in the app's banner. */
const nameKey = (x) => String(x == null ? '' : x).toLowerCase().replace(/^\s*the\s+/, '').replace(/\s+/g, ' ').trim();
const sameName = (a, b) => !!nameKey(a) && nameKey(a) === nameKey(b);

const noteLine = (ctx, r) => (r.note ? '“' + String(r.note).slice(0, 200) + '” — ' + (ctx.names[String(r.createdBy)] || 'a bandmate') + '\n' : '');

/**
 * The events this request announces: [{ key, recipients:[memberId], title, message, url, data }] or { error, status }.
 * Everything is read from Firestore as the sender; the body only names the event.
 */
async function eventsFor(ctx, body, me, role) {
  const B = 'bands/' + ctx.bandId + '/';
  const now = ctx.now;
  const recent = (t) => Number(t || 0) > now - FRESH_MS && Number(t || 0) < now + 5 * 60 * 1000;
  const lead = ['owner', 'admin'].indexOf(role) >= 0;
  const id = String(body.id || body.changeId || body.proposalId || body.suggestionId || '');
  const kind = body.kind;
  if (kind === 'gig-change') {
    if (!lead) return { status: 403, error: 'not-a-leader' };
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const c = await readDoc(ctx, B + 'gigChanges/' + id);
    if (!c) return { status: 404, error: 'no-such-change' };
    if (String(c.by) !== me || !recent(c.at) || c.kind === 'setlist') return { status: 403, error: 'not-yours-or-old' };
    const cancel = c.kind === 'cancel';
    const title = ctx.bandName + ': ' + (c.gigTitle || (c.eventType === 'rehearsal' ? 'Rehearsal' : 'Gig')) + (cancel ? ' is canceled' : ' changed');
    const lines = cancel ? [c.gigDate ? REH.prettyDate(c.gigDate) : 'Canceled'] : (c.changes || []).map(GC.line);
    return [{ key: 'gig:' + id, recipients: (c.recipients || []).map(String), title,
      message: lines.join('\n') + (c.note ? '\n“' + c.note + '”' : '') + '\nTap to open it and tap Got it.',
      url: appUrl(ctx.appBase, 'open=gigchange&band=' + ctx.bandId + '&change=' + id), data: { ootCategory: 'gig-change', changeId: id, gigId: String(c.gigId || '') },
      topic: c.gigId ? 'gig-' + ctx.bandId + '-' + String(c.gigId) : '' }];
  }
  if (kind === 'gig-followup') {
    // FOLLOWUP-NO-ALERT: the leader's Follow up on a gig change. Whom it reminds is read from the notices the app just
    // marked (gigNotices/{changeId}__{memberId}), so only someone this leader reminded a moment ago, who still hasn't
    // tapped Got it and whose notice no newer change replaced. Not urgent: the change itself was; a reminder waits.
    if (!lead) return { status: 403, error: 'not-a-leader' };
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const c = await readDoc(ctx, B + 'gigChanges/' + id);
    if (!c) return { status: 404, error: 'no-such-change' };
    // A published setlist is followed up from the same box; it stays a Setlist updates alert, with its own words and topic.
    const setlist = c.kind === 'setlist', cancel = c.kind === 'cancel';
    const lines = setlist ? [(c.gigTitle || 'the gig') + (c.gigDate ? ' · ' + REH.prettyDate(c.gigDate) : '')] : cancel ? [c.gigDate ? REH.prettyDate(c.gigDate) : 'Canceled'] : (c.changes || []).map(GC.line);
    const out = [];
    for (const mid of Array.from(new Set((c.recipients || []).map(String))).filter((x) => SAFE_ID.test(x)).slice(0, MAX_REMINDERS)) {
      const n = await readDoc(ctx, B + 'gigNotices/' + id + '__' + mid);
      if (!n || String(n.remindedBy) !== me || !recent(n.remindedAt) || n.ackAt || n.supersededBy) continue;
      out.push({ key: 'gigfollow:' + id + ':' + Number(n.reminders || 1), recipients: [mid],
        category: setlist ? 'setlist' : 'schedule',
        title: ctx.bandName + ': ' + (setlist ? 'setlist for ' + String(c.gigTitle || 'the gig').slice(0, 60) : (c.gigTitle || (c.eventType === 'rehearsal' ? 'Rehearsal' : 'Gig')) + (cancel ? ' is canceled' : ' changed')),
        message: (ctx.names[me] ? 'Reminder from ' + ctx.names[me] : 'Reminder') + '\n' + lines.join('\n') + (c.note ? '\n“' + c.note + '”' : '') + '\nTap to open it and tap Got it.',
        url: appUrl(ctx.appBase, 'open=gigchange&band=' + ctx.bandId + '&change=' + id), data: { ootCategory: setlist ? 'setlist' : 'gig-change', changeId: id, gigId: String(c.gigId || '') },
        topic: c.gigId ? (setlist ? 'setlist-' : 'gig-') + ctx.bandId + '-' + String(c.gigId) : '' });
    }
    return out;
  }
  if (kind === 'reminder') {
    // Reminders the sender's phone just wrote (automatic, Nudge or Re-propose): one alert each, to its recipient.
    const ids = Array.from(new Set((body.reminderIds || []).map(String))).filter((x) => SAFE_ID.test(x)).slice(0, MAX_REMINDERS);
    if (!ids.length) return { status: 400, error: 'request' };
    const out = [];
    const cache = {};
    for (const rid of ids) {
      const r = await readDoc(ctx, B + 'reminders/' + rid);
      if (!r || String(r.createdBy) !== me || !recent(r.createdAt)) continue;
      const askId = String(r.proposalId || r.suggestionId || r.offerId || '');
      if (!SAFE_ID.test(askId)) continue;
      const askPath = (r.proposalId ? 'proposals/' : r.suggestionId ? 'suggestions/' : 'gigOffers/') + askId;
      const ask = cache[askPath] !== undefined ? cache[askPath] : (cache[askPath] = await readDoc(ctx, B + askPath));
      if (!ask) continue;
      ask.id = askId;
      const to = String(r.to);
      let title, message, url;
      if (r.proposalId) {
        // Still asking (a 14 h margin for the band's own time zone) and still owed.
        if (!REH.isLive(ask, now - 14 * 3600e3) || REH.hasResponded(ask, to)) continue;
        const m = REH.reminderMessage(ask, Number(r.reminderNumber || 1));
        title = ctx.bandName + ': ' + (r.mode === 'manual' ? 'please answer · ' : '') + (ask.title || 'Rehearsal proposal');
        message = noteLine(ctx, r) + m.message + '\nTap to pick the dates that work for you.';
        url = appUrl(ctx.appBase, 'open=proposal&band=' + ctx.bandId + '&proposal=' + askId);
      } else if (r.offerId) {
        // GIG-OFFER-PUSH: an offer still asking (a 14 h margin for the band's own time zone) that they still owe.
        // A declined, booked or deleted offer sends nothing.
        if (!GO.isLive(ask, now - 14 * 3600e3) || GO.hasAnswered(ask, to) || GO.voterIds(ctx.roster).indexOf(to) < 0) continue;
        const m = GO.reminderMessage(ask, Number(r.reminderNumber || 1));
        title = ctx.bandName + ': ' + (r.mode === 'manual' ? 'please answer · ' : '') + m.title;
        message = noteLine(ctx, r) + m.message + '\nTap to answer In, Maybe or Out.';
        url = appUrl(ctx.appBase, 'open=gigoffer&band=' + ctx.bandId + '&offer=' + askId);
      } else {
        if (!SUG.isOpen(ask) || SUG.tally(ask, to).mine) continue;
        title = ctx.bandName + ': vote on “' + String(ask.title || 'a song') + '”';
        message = noteLine(ctx, r) + (ask.artist ? ask.artist + ' · ' : '') + 'suggested by ' + (ask.byName || 'a bandmate') + '\nTap to listen and vote.';
        url = appUrl(ctx.appBase, 'open=suggestion&band=' + ctx.bandId + '&suggestion=' + askId);
      }
      out.push({ key: 'reminder:' + rid, recipients: [to], title, message, url, data: { ootCategory: 'reminder', reminderId: rid } });
    }
    return out;
  }
  if (kind === 'proposal-posted' || kind === 'rehearsal-confirmed') {
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const p = await readDoc(ctx, B + 'proposals/' + id);
    if (!p) return { status: 404, error: 'no-such-proposal' };
    p.id = id;
    if (kind === 'proposal-posted') {
      if (String(p.proposedBy) !== me || !recent(p.proposedAt) || p.status !== 'open') return { status: 403, error: 'not-yours-or-old' };
      const n = (p.options || []).length;
      return [{ key: 'posted:' + id, recipients: (p.expectedResponderIds || []).map(String).filter((m) => !REH.hasResponded(p, m)),
        title: ctx.bandName + ': ' + (ctx.names[me] || 'A bandmate').split(' ')[0] + ' proposed a rehearsal',
        message: (p.title || 'Rehearsal') + ' · ' + n + (n === 1 ? ' date' : ' dates') + (p.location ? ' · ' + p.location : '') + '\nTap to vote.',
        url: appUrl(ctx.appBase, 'open=proposal&band=' + ctx.bandId + '&proposal=' + id), data: { ootCategory: 'proposal', proposalId: id } }];
    }
    if (p.status !== 'confirmed' || String(p.confirmedBy) !== me || !recent(p.confirmedAt)) return { status: 403, error: 'not-yours-or-old' };
    const o = (p.options || []).find((x) => String(x.id) === String(p.confirmedOptionId));
    return [{ key: 'confirmed:' + id, recipients: (p.expectedResponderIds || []).map(String),
      title: ctx.bandName + ': rehearsal confirmed', message: (p.title || 'Rehearsal') + (o ? ' · ' + REH.optionLabel(o) : '') + (p.location ? ' · ' + p.location : '') + '\nIt\'s on the Calendar.',
      url: appUrl(ctx.appBase, 'open=event&band=' + ctx.bandId + '&event=' + encodeURIComponent(p.confirmedEventId || '')), data: { ootCategory: 'rehearsal', proposalId: id } }];
  }
  if (kind === 'proposal-deleted') {
    // REH-DELETE-PUSH: the proposal is gone, so the band's own activity line (written in the same transaction, only ever
    // as its author) says who deleted which; it counts only while that proposal really is gone.
    if (!lead && role !== 'member') return { status: 403, error: 'not-a-bandmate' };
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const a = await readDoc(ctx, B + 'activityLog/' + id);
    if (!a) return { status: 404, error: 'no-such-activity' };
    const target = String(a.target || '');
    if (a.action !== 'proposal.delete' || String(a.who) !== me || !recent(a.ts) || !SAFE_ID.test(target)) return { status: 403, error: 'not-yours-or-old' };
    if (await readDoc(ctx, B + 'proposals/' + target)) return { status: 403, error: 'not-deleted' };
    return [{ key: 'deleted:' + target, recipients: ctx.roster.filter((m) => m.role !== 'guest').map((m) => m.id),
      title: ctx.bandName + ': ' + (ctx.names[me] || 'A bandmate').split(' ')[0] + ' deleted a rehearsal vote',
      message: String(a.summary || '').replace(/^deleted\s+/, '').slice(0, 120) + '\nThere\'s nothing to answer now.',
      url: appUrl(ctx.appBase, 'open=home&band=' + ctx.bandId), data: { ootCategory: 'proposal', proposalId: target } }];
  }
  if (kind === 'offer-posted') {
    // GIG-OFFER-PUSH: the offer a bandmate just sent (GIG-OFFER-ANY-MEMBER, Dec 25: an owner, admin or musician; never a
    // guest), to each bandmate it asks (not the sender, not anyone who answered, never a guest). The words come from
    // the offer; it never carries money (the fee is in gigOfferPrivate).
    if (!lead && role !== 'member') return { status: 403, error: 'not-a-bandmate' };
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const o = await readDoc(ctx, B + 'gigOffers/' + id);
    if (!o) return { status: 404, error: 'no-such-offer' };
    o.id = id;
    if (String(o.createdBy) !== me || !recent(o.createdAt) || !GO.isLive(o, now - 14 * 3600e3)) return { status: 403, error: 'not-yours-or-old' };
    const voters = GO.voterIds(ctx.roster);
    const extra = [GO.timesText(o), o.answerBy ? 'answer by ' + GO.prettyDate(o.answerBy) : ''].filter(Boolean).join(' · ');
    return [{ key: 'offer:' + id, recipients: (o.expectedResponderIds || []).map(String).filter((m) => voters.indexOf(m) >= 0 && !GO.hasAnswered(o, m)),
      title: ctx.bandName + ': Gig offer: ' + (GO.placeOf(o) + ' · ' + GO.datesText(o)).slice(0, 90) + ' — are you in?',
      message: (extra ? extra + '\n' : '') + 'From ' + (ctx.names[me] || 'a bandmate').split(' ')[0] + ' · not booked yet\nTap to answer In, Maybe or Out.',
      url: appUrl(ctx.appBase, 'open=gigoffer&band=' + ctx.bandId + '&offer=' + id), data: { ootCategory: 'gig-offer', offerId: id },
      topic: 'offer-' + ctx.bandId + '-' + id }];
  }
  if (kind === 'suggestion-posted') {
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const s = await readDoc(ctx, B + 'suggestions/' + id);
    if (!s) return { status: 404, error: 'no-such-suggestion' };
    if (String(s.by) !== me || !recent(s.createdAt) || !SUG.isOpen(s)) return { status: 403, error: 'not-yours-or-old' };
    return [{ key: 'suggested:' + id, recipients: ctx.roster.filter((m) => m.role !== 'guest').map((m) => m.id),
      title: ctx.bandName + ': ' + (s.byName || 'A bandmate').split(' ')[0] + ' suggested a song',
      message: '“' + String(s.title || '') + '”' + (s.artist ? ' by ' + s.artist : '') + '\nTap to listen and vote.',
      url: appUrl(ctx.appBase, 'open=suggestion&band=' + ctx.bandId + '&suggestion=' + id), data: { ootCategory: 'suggestion', suggestionId: id } }];
  }
  if (kind === 'pay-marked') {
    // Request 167: payments the sender just recorded (Mark paid, Settle up); one alert to each person paid.
    const ids = Array.from(new Set((body.ids || []).map(String))).filter((x) => SAFE_ID.test(x)).slice(0, MAX_RECIPIENTS);
    if (!ids.length) return { status: 400, error: 'request' };
    const out = [];
    for (const pid of ids) {
      const d = await readDoc(ctx, B + 'pay/' + pid);
      if (!d || d.kind !== 'payment' || String(d.createdBy) !== me || !recent(d.createdAt) || !(Number(d.cents) > 0)) continue;
      const to = String(d.to || '');
      const m = ctx.roster.find((x) => x.id === to);
      if (!m || m.role === 'guest') continue;   // a sub (Guest) has no Pay tab
      let what = d.note ? String(d.note).slice(0, 80) : '';   // a gig's venue, else its note (Who's owed: "Settle up")
      if (d.forPay && SAFE_ID.test(String(d.forPay))) { const g = await readDoc(ctx, B + 'pay/' + String(d.forPay)); if (g && g.venue) what = String(g.venue); }
      const dollars = '$' + (Number(d.cents) / 100).toFixed(2).replace(/\.00$/, '');
      out.push({ key: 'paid:' + pid, recipients: [to],
        title: ctx.bandName + ': ' + (ctx.names[me] || 'Your bandleader').split(' ')[0] + ' marked you paid ' + dollars,
        message: (what ? what + ' · ' : '') + (PAY_METHOD[d.method] || 'Paid') + '\nTap to see it on Pay.',
        url: appUrl(ctx.appBase, 'open=pay&band=' + ctx.bandId), data: { ootCategory: 'pay', payId: pid } });
    }
    return out;
  }
  if (kind === 'setlist-published') {
    // A published setlist (Setlists → Publish): its gigChanges record of kind 'setlist', written by the sender.
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const c = await readDoc(ctx, B + 'gigChanges/' + id);
    if (!c) return { status: 404, error: 'no-such-change' };
    if (c.kind !== 'setlist' || String(c.by) !== me || !recent(c.at)) return { status: 403, error: 'not-yours-or-old' };
    // The first one sent has no earlier revision (from ''); later ones are updates.
    const sl = (c.changes || []).find((x) => x && x.field === 'setlist') || {};
    const first = !sl.from;
    const gig = (c.gigTitle || 'the gig') + (c.gigDate ? ' · ' + REH.prettyDate(c.gigDate) : '');
    return [{ key: 'setlist:' + id, recipients: (c.recipients || []).map(String),
      title: ctx.bandName + ': ' + (first ? 'new setlist' : 'setlist updated') + ' for ' + String(c.gigTitle || 'the gig').slice(0, 60),
      message: gig + (c.note ? '\n“' + c.note + '”' : '') + '\nTap to see it.',
      url: appUrl(ctx.appBase, 'open=gigchange&band=' + ctx.bandId + '&change=' + id), data: { ootCategory: 'setlist', changeId: id, gigId: String(c.gigId || '') },
      topic: c.gigId ? 'setlist-' + ctx.bandId + '-' + String(c.gigId) : '' }];
  }
  if (kind === 'event-added') {
    // A gig or rehearsal a leader just put on the Calendar (not a blackout, not a proposal's confirmed date).
    if (!lead) return { status: 403, error: 'not-a-leader' };
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const e = await readDoc(ctx, B + 'events/' + id);
    if (!e) return { status: 404, error: 'no-such-event' };
    if ((e.type !== 'gig' && e.type !== 'rehearsal') || e.canceled || !recent(e._created) || (e.createdBy != null && String(e.createdBy) !== me)) return { status: 403, error: 'not-yours-or-old' };
    const gig = e.type === 'gig';
    const when = [e.date ? REH.prettyDate(e.date) : '', e.start || e.startTime || ''].filter(Boolean).join(' · ');
    return [{ key: 'added:' + id, recipients: ctx.roster.filter((m) => m.role !== 'guest').map((m) => m.id),
      title: ctx.bandName + ': new ' + (gig ? 'gig' : 'rehearsal') + ' · ' + String(e.title || (gig ? 'Gig' : 'Rehearsal')).slice(0, 60),
      message: when + (e.note && !sameName(e.note, e.title) ? (when ? ' · ' : '') + String(e.note).slice(0, 80) : '') + '\nTap to see it on the Calendar.',
      url: appUrl(ctx.appBase, 'open=event&band=' + ctx.bandId + '&event=' + encodeURIComponent(id)), data: { ootCategory: 'event', eventId: id } }];
  }
  if (kind === 'announcement-posted') {
    if (!lead) return { status: 403, error: 'not-a-leader' };
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const a = await readDoc(ctx, B + 'announcements/' + id);
    if (!a) return { status: 404, error: 'no-such-announcement' };
    if (String(a.by) !== me || !recent(a.createdAt) || !recent(a._created) || a.active === false) return { status: 403, error: 'not-yours-or-old' };
    return [{ key: 'announce:' + id, recipients: ctx.roster.map((m) => m.id),
      title: ctx.bandName + ': announcement from ' + (ctx.names[me] || 'your bandleader').split(' ')[0],
      message: String(a.text || '').slice(0, 300),
      url: appUrl(ctx.appBase, 'open=home&band=' + ctx.bandId), data: { ootCategory: 'announcement', announcementId: id } }];
  }
  if (kind === 'feedback-posted') {
    // Send feedback (request 325): the report the sender just wrote, to the GigLine team's phones. The team is the
    // worker's own setting (FEEDBACK_ALERT_UIDS), never the request; the words come from the report.
    if (!/^fb[a-z0-9]{10,30}$/.test(id)) return { status: 400, error: 'request' };
    const f = await readDoc(ctx, 'betaFeedback/' + id);
    if (!f) return { status: 404, error: 'no-such-report' };
    if (String(f.uid) !== ctx.sub || String(f.b) !== ctx.bandId || !recent(f.at)) return { status: 403, error: 'not-yours-or-old' };
    const team = teamUids(ctx.env).filter((u) => u !== ctx.sub);
    if (!team.length) return [];
    const CAT = { bug: 'Something broke', idea: 'An idea', other: 'Other feedback' };
    const who = String(f.name || 'A musician').split(' ')[0].slice(0, 40);
    return [{ key: 'feedback:' + id, uids: team,
      title: 'GigLine feedback · ' + (CAT[f.cat] || 'Feedback'),
      message: who + ' (' + String(f.bn || ctx.bandName).slice(0, 60) + '): ' + String(f.text || '').slice(0, 240),
      url: appUrl(ctx.appBase, 'open=feedback&fb=' + id), data: { ootCategory: 'feedback', feedbackId: id } }];
  }
  if (kind === 'chat-posted' || kind === 'dm-posted') {
    // A message the sender just wrote: band chat (to everyone) or a direct message (to the one person; only the two of
    // them can read it, so the sender's own read proves they're in that conversation).
    if (!SAFE_ID.test(id)) return { status: 400, error: 'request' };
    const dm = kind === 'dm-posted';
    const to = String(body.to || '');
    if (dm && (!SAFE_ID.test(to) || to === me || to.indexOf('__') >= 0 || me.indexOf('__') >= 0)) return { status: 400, error: 'request' };
    const path = dm ? 'dms/' + [me, to].sort().join('__') + '/messages/' + id : 'messages/' + id;
    const m = await readDoc(ctx, B + path);
    if (!m) return { status: 404, error: 'no-such-message' };
    if (String(m.who) !== me || String(m.to) !== (dm ? to : 'band') || !recent(m.ts || m._created)) return { status: 403, error: 'not-yours-or-old' };
    const share = String(m.shareType || '').split(':')[0];
    // The "📌 Gig updated" line that Save and tell posts already has its own gig-change alert: one change, one alert.
    if (share === 'gig-change') return [];
    const who = (ctx.names[me] || 'A bandmate').split(' ')[0];
    const text = m.txt ? String(m.txt).slice(0, 240) : m.image ? '📷 Photo' : share ? 'Shared a ' + share : 'New message';
    return [{ key: (dm ? 'dm:' : 'chat:') + id, recipients: dm ? [to] : ctx.roster.map((x) => x.id),
      title: dm ? who + ' (' + ctx.bandName + ')' : ctx.bandName + ' · ' + who,
      message: text,
      url: appUrl(ctx.appBase, 'open=chat&band=' + ctx.bandId + '&thread=' + (dm ? encodeURIComponent(me) : 'band') + '&msg=' + id),
      data: { ootCategory: dm ? 'dm' : 'chat', messageId: id, thread: dm ? me : 'band' },
      // One chat alert per conversation on the phone: the newest replaces the one before.
      topic: dm ? 'dm-' + ctx.bandId + '-' + me : 'chat-' + ctx.bandId }];
  }
  return { status: 400, error: 'request' };
}
/** The GigLine team's account uids (FEEDBACK_ALERT_UIDS), at most 10. */
export function teamUids(env) {
  return Array.from(new Set(String((env && env.FEEDBACK_ALERT_UIDS) || '').split(/[\s,]+/).filter((u) => SAFE_ID.test(u)))).slice(0, 10);
}
const PAY_METHOD = { cash: 'Cash', venmo: 'Venmo', zelle: 'Zelle', cashapp: 'Cash App', paypal: 'PayPal', check: 'Check', other: 'Other' };

/** The whole request. deps: { fetch, now } (injected in tests). The browser tests' stand-in also passes
 *  deps.verifyIdToken, because the Auth emulator's tokens are unsigned; the deployed worker never gets deps. */
export async function handle(request, env, deps) {
  deps = deps || { fetch: (...a) => fetch(...a), now: () => Date.now() };
  const origin = env.ALLOWED_ORIGIN || '';
  const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Vary': 'Origin' };
  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: Object.assign({ 'Content-Type': 'application/json' }, cors) });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return reply(405, { ok: false, error: 'method' });
  // The live project and the live OneSignal app only with the explicit production switch.
  const P = env.FIREBASE_PROJECT_ID;
  const live = P === LIVE_PROJECT;
  if (!P || (live && env.ALLOW_LIVE !== LIVE_PROJECT)) return reply(500, { ok: false, error: 'not-configured' });
  if (!env.ONESIGNAL_APP_ID || !env.ONESIGNAL_REST_KEY || (!live && env.ONESIGNAL_APP_ID === LIVE_ONESIGNAL)) return reply(500, { ok: false, error: 'not-configured' });
  if (origin && request.headers.get('Origin') && request.headers.get('Origin') !== origin) return reply(403, { ok: false, error: 'origin' });

  const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  let claims;
  try { claims = await (deps.verifyIdToken || verifyIdToken)(token, P, deps); } catch (e) { return reply(401, { ok: false, error: 'sign-in' }); }
  let body;
  try { body = await request.json(); } catch (e) { return reply(400, { ok: false, error: 'json' }); }
  const bandId = String(body.bandId || '');
  if (!SAFE_ID.test(bandId) || !CATEGORY[body.kind]) return reply(400, { ok: false, error: 'request' });

  const ctx = { fetch: deps.fetch, token, now: deps.now(), bandId, origin, appBase: appBase(env), sub: claims.sub, env,
    base: 'https://firestore.googleapis.com/v1/projects/' + P + '/databases/(default)/documents/' };
  const ms = await readDoc(ctx, 'bands/' + bandId + '/memberships/' + claims.sub);
  if (!ms || ms.status !== 'active') return reply(403, { ok: false, error: 'not-in-band' });
  const me = String(ms.memberId || claims.sub);
  const bandDoc = await readDoc(ctx, 'bands/' + bandId);
  ctx.bandName = String((bandDoc && bandDoc.name) || 'Your band').slice(0, 60);
  ctx.roster = (await listDocs(ctx, 'bands/' + bandId + '/members')).filter((m) => (m.status || 'active') === 'active' && m.sample !== true);
  ctx.names = Object.fromEntries(ctx.roster.map((m) => [m.id, String(m.name || '')]));
  const byId = Object.fromEntries(ctx.roster.map((m) => [m.id, m]));

  const events = await eventsFor(ctx, body, me, ms.role);
  if (!Array.isArray(events)) return reply(events.status, { ok: false, error: events.error });

  const result = { ok: true, sent: [], unavailable: [], skipped: [], muted: [] };
  const category = CATEGORY[body.kind];
  const plans = [];
  for (const ev of events) {
    const send = [];
    // Team alerts (feedback) go to account uids from the worker's own setting, not to band members.
    if (ev.uids) { ev.uids.forEach((uid) => send.push({ mid: uid, uid, team: true })); plans.push({ ev, send }); continue; }
    for (const mid of Array.from(new Set(ev.recipients)).slice(0, MAX_RECIPIENTS)) {
      const m = byId[mid];
      // Never the sender; never a removed member or a sample mate; addressed by their account uid (gap e).
      if (mid === me || !m || !m.uid || String(m.uid) === claims.sub) { result.skipped.push(mid); continue; }
      send.push({ mid, uid: String(m.uid) });
    }
    if (send.length) plans.push({ ev, send });
  }
  if (!plans.length) return reply(200, result);
  if (await overLimit(env, claims.sub, ctx.now, plans.length)) return reply(429, Object.assign(result, { ok: false, error: 'too-many' }));

  const osHeaders = { 'Content-Type': 'application/json', Authorization: 'Key ' + env.ONESIGNAL_REST_KEY };
  for (const { ev, send } of plans) {
    // Each recipient's own choices, from their OneSignal user (a tag their phone set).
    const go = [];
    for (const r of send) {
      const u = await deps.fetch('https://api.onesignal.com/apps/' + env.ONESIGNAL_APP_ID + '/users/by/external_id/' + encodeURIComponent(r.uid), { headers: osHeaders });
      if (u.status === 404) { result.unavailable.push(r.mid); continue; }
      // A refused lookup (a wrong or missing REST key, a wrong app id) is the sender's problem, not the phone's: say so
      // in the answer and the Cloudflare log (status codes only, never the key).
      if (!u.ok) { console.log('onesignal user lookup', u.status); result.unavailable.push(r.mid); result.ok = false; result.error = 'onesignal-' + u.status; continue; }
      let uj = {};
      try { uj = await u.json(); } catch (e) {}
      const subs = (uj.subscriptions || []).filter((s) => /Push$/.test(String(s.type || '')) && s.enabled !== false);
      if (u.ok && !subs.length) { result.unavailable.push(r.mid); continue; }
      const tag = tagFor((uj.properties || {}).tags, bandId);
      // The team's own alerts aren't a band's: a band's alert settings don't apply to them.
      if (!r.team && !allowedNow(tag, ev.category || category, ctx.now, !!URGENT[body.kind])) { result.muted.push(r.mid); continue; }
      go.push(r);
    }
    if (!go.length) continue;
    const res = await deps.fetch('https://api.onesignal.com/notifications?c=push', {
      method: 'POST', headers: osHeaders,
      body: JSON.stringify({
        app_id: env.ONESIGNAL_APP_ID, target_channel: 'push',
        include_aliases: { external_id: go.map((r) => r.uid) },
        headings: { en: ev.title.slice(0, 120) }, contents: { en: ev.message.slice(0, 400) },
        url: ev.url, data: Object.assign({ bandId, kind: body.kind }, ev.data),
        // LOGO-SWEEP: the alert's picture is the app's own icon (the GigLine logo) from the app's address, not whatever
        // icon the OneSignal app's dashboard holds (the live one was set up for r968). iPhones show the Home Screen icon.
        chrome_web_icon: alertIcon(ctx.appBase), firefox_icon: alertIcon(ctx.appBase),
        // PUSH-DUPES: a newer alert for the same gig replaces the older one on the phone; Got it clears it (the app).
        web_push_topic: ev.topic ? String(ev.topic).slice(0, 64) : undefined,
        // One alert per event per person: the event's id and who it's for.
        idempotency_key: await uuidFrom(P + ':' + bandId + ':' + ev.key + ':' + go.map((r) => r.uid).sort().join(','))
      })
    });
    let j = {};
    try { j = await res.json(); } catch (e) {}
    if (!res.ok) { console.log('onesignal send', res.status, JSON.stringify(j.errors || '').slice(0, 300)); go.forEach((r) => result.unavailable.push(r.mid)); result.ok = false; result.error = 'onesignal-' + res.status; continue; }
    const invalid = ((j.errors && j.errors.invalid_aliases && j.errors.invalid_aliases.external_id) || []).map(String);
    const nobody = !j.id || (Array.isArray(j.errors) && j.errors.some((e) => /not subscribed/i.test(String(e))));
    if (nobody || invalid.length) console.log('onesignal send reached nobody', JSON.stringify(j.errors || '').slice(0, 300));
    go.forEach((r) => (nobody || invalid.indexOf(r.uid) >= 0 ? result.unavailable : result.sent).push(r.mid));
  }
  console.log('alert', body.kind, 'sent', result.sent.length, 'unavailable', result.unavailable.length, 'muted', result.muted.length, result.error || '');
  return reply(result.ok ? 200 : 502, result);
}

export default { fetch: (request, env) => handle(request, env) };
export const _test = { resetKeys() { jwksCache = { at: 0, keys: [] }; memRate.clear(); }, uuidFrom };
