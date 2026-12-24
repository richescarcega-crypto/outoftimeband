// r968 → private band: what each r968 record becomes. Pure (no Firestore, no clock): the same snapshot,
// identity map and options always give the same documents with the same ids. That is what makes a rerun
// safe — an interrupted copy rerun writes the same paths again, never a second gig, song, message or payout.
//
// Ids: every r968 document keeps its id (gig, setlist, song, message, payout, contact), so links between
// records (a setlist's linkedGigId, a chat message's 'setlist:<id>', agendas and debriefs keyed by gig id)
// stay correct without rewriting. Member references are the exception: r968 numbers its six musicians 1–6,
// a private band keys each musician by their account (uid). `identity` maps r968 number → uid for the
// musicians who have joined; anyone not yet joined is kept as a named, account-less roster entry
// `r968-<n>` until a later run maps them (see MIGRATION-R968.md, "Linking musicians to accounts").
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyMembers } from './members-r968.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const FLYER = require(path.join(ROOT, 'js', 'oot-band-flyer.js'));
const PAY_LEDGER = require(path.join(ROOT, 'js', 'oot-pay-ledger.js'));

// activity: r968's per-member usage counters (rollout tracking), not band history; the new app keeps its own.
export const ARCHIVED = ['activity', 'announcements', 'suggestions', 'notiflog', 'notifprefs', 'availability'];
/** r968's own roster is hardcoded (ids 1–6, index.html `var members`): any other member record is someone who left. */
export const R968_CURRENT_IDS = [1, 2, 3, 4, 5, 6];
export const MOVED = ['members', 'events', 'gigdetails', 'setlists', 'library', 'songdetails', 'songpersonal', 'messages', 'reactions', 'pay', 'contacts', 'agendas', 'gigdebriefs', 'importantDates', 'proposals'];
const MSG_FIELDS = ['who', 'to', 'txt', 'ts', 'time', 'day', 'notificationId', 'shareType', 'exportFilename', 'image', 'imageKind', 'seenBy'];
const BREAK_RE = /^[\s\-—–=*~_#.]*((set\s*)?break|intermission|set\s*\d+|encore)[\s\-—–=*~_#.!]*$/i;

const clone = (v) => JSON.parse(JSON.stringify(v));
const safeId = (s) => String(s).replace(/\//g, '_');

/**
 * @param snap   { collections: { name: { id: data } } } (r968 snapshot; Timestamps as {__ts})
 * @param opts   { bandId, bandName, ownerR968Id, identity: { '3': uid, ... }, joinedRoster: { uid: rosterDoc },
 *                 images: { logo, home, portraits: { '3': assetId } }, at (millis for updatedAt fields) }
 * @returns { ops: [{ set, data, merge? }], report }
 */
export function mapR968(snap, opts) {
  const C = snap.collections || {};
  const B = 'bands/' + opts.bandId;
  const at = Number(opts.at) || 0;
  const identity = Object.fromEntries(Object.entries(opts.identity || {}).map(([k, v]) => [String(k), String(v)]));
  const ops = [];
  const report = { moved: {}, archived: {}, changed: [], unlinked: [], problems: [], identity: [] };
  const put = (p, data, merge) => ops.push(merge ? { set: p, data, merge: true } : { set: p, data });
  const count = (k, col) => { report[k][col] = (report[k][col] || 0) + 1; };

  // ── Musicians ──
  const roster = Object.values(C.members || {}).filter((m) => m && m.id != null).sort((a, b) => Number(a.id) - Number(b.id));
  const byNum = Object.fromEntries(roster.map((m) => [String(m.id), m]));
  const byName = Object.fromEntries(roster.map((m) => [m.name, m]));
  const mid = (n) => {
    if (n == null || n === '') return '';
    const k = String(n);
    if (identity[k]) return identity[k];
    if (byNum[k]) return 'r968-' + k;
    return 'r968-' + k;   // unknown number: still deterministic; reported below
  };
  const owner = mid(opts.ownerR968Id);
  // PAY-OPEN-SETTING (request 433, Dec 24): Out of Time treats every musician as a full member who sees everything (Rich:
  // "in my band I don't want to keep that private"), so the copied band starts with "Bandmates see the band's money" on.
  // Merged onto the band record the owner made when they started the band; the owner can turn it off in Pay ⋮.
  put(B, { payOpen: true }, true);
  for (const m of roster) {
    const n = String(m.id), id = mid(n), portrait = (opts.images && opts.images.portraits || {})[n] || '';
    report.identity.push({ r968: Number(n), name: m.name, memberId: id, joined: !!identity[n] });
    if (identity[n]) {
      // Their account made their roster entry when they joined (name, instrument, role): keep it, and add
      // r968's order (pay splits give leftover cents in this order), their r968 number and their photo.
      const mine = (opts.joinedRoster || {})[id] || {};
      const patch = { order: Number(n), r968Id: Number(n) };
      if (portrait && !mine.portraitAssetId) patch.portraitAssetId = portrait;
      if (!mine.color && m.color) patch.color = m.color;
      put(`${B}/members/${id}`, patch, true);
    } else if (R968_CURRENT_IDS.indexOf(Number(n)) < 0) {
      // Not on r968's current roster: a former member. Their messages keep their name, marked "(left the band)";
      // they are not in today's roster, pay splits or votes.
      put(`${B}/members/${id}`, { name: m.name, inst: m.inst || '', av: m.av || '', color: m.color || '#8aa8d6', status: 'removed', role: 'member',
        order: Number(n), sample: true, r968Id: Number(n), ...(portrait ? { portraitAssetId: portrait } : {}) });
      report.changed.push(`${m.name} (r968 member ${n}) isn't on r968's current roster: moved as a former member ("left the band"); their history keeps their name.`);
    } else {
      put(`${B}/members/${id}`, { name: m.name, inst: m.inst || '', av: m.av || '', color: m.color || '#4a9eff', status: 'active', role: 'member',
        order: Number(n), sample: true, r968Id: Number(n), ...(portrait ? { portraitAssetId: portrait } : {}) });
      report.unlinked.push(m.name);
    }
    count('moved', 'members');
    // Phone, email, address and birthday: the band's memberContacts (bandmates read them; guests and other
    // bands can't). A musician who has joined keeps anything they already entered themselves.
    const mine = identity[n] ? ((opts.joinedContacts || {})[id] || {}) : {};
    // (A field equal to r968's is the copy's own earlier write, so a rerun writes the same document again.)
    const contact = {}; for (const k of ['ph', 'em', 'addr', 'bday']) if (m[k] && (!mine[k] || mine[k] === String(m[k]))) contact[k] = String(m[k]);
    if (Object.keys(contact).length) { put(`${B}/memberContacts/${id}`, { ...contact, source: 'r968' }, true); count('moved', 'member contact details'); }
    // r968's admin flag and rollout fields: not band history; archived.
    const rest = {}; for (const k of ['admin', 'firstPickAt', 'lastSeenAt', 'deviceType', 'bandImagePref']) if (m[k] !== undefined && m[k] !== '') rest[k] = m[k];
    if (Object.keys(rest).length) put(`${B}/r968Archive/members__${safeId(m.name)}`, { collection: 'members', id: m.name, memberId: id, data: rest });
  }

  // ── Calendar ──
  for (const [id, e] of Object.entries(C.events || {})) {
    const d = clone(e);
    if (d.type === 'blackout') {
      if (d.memberId != null) d.memberId = mid(d.memberId);
      d.scope = d.memberId ? 'member' : 'band';
      if (d.createdBy != null) d.createdBy = mid(d.createdBy);
      if (d.updatedBy != null) d.updatedBy = mid(d.updatedBy); else d.updatedBy = d.createdBy || owner;
      d.onBehalf = d.scope === 'member' && d.updatedBy !== d.memberId;
    }
    put(`${B}/events/${safeId(id)}`, d); count('moved', 'events');
  }
  const flyerFields = (k) => /^flyer[A-Z]/.test(k);
  for (const [id, g] of Object.entries(C.gigdetails || {})) {
    const d = {}; for (const [k, v] of Object.entries(g)) if (!flyerFields(k) && k !== 'contact') d[k] = clone(v);
    put(`${B}/gigdetails/${safeId(id)}`, d); count('moved', 'gigdetails');
    // GCH-2 (Dec 21): the booking contact goes to the leaders-only record, never onto the band-wide gig details.
    if (g.contact != null && g.contact !== '') { put(`${B}/gigPrivate/${safeId(id)}`, { contact: String(g.contact) }); count('moved', 'booking contacts (leaders only)'); }
    if (g.flyerData) {
      // The saved r968 flyer becomes the gig's saved flyer: the same image, shown and shared as-is.
      // Its text is what the poster says, so a later date/venue change shows Update flyer.
      const ev = (C.events || {})[id] || {};
      const det = { ...g, venue: g.flyerVenue || g.venue, street: g.flyerStreet || g.street, city: g.flyerCity || g.city, settime: g.flyerTimeOnly || g.settime };
      const text = FLYER.gigText(ev, det, opts.bandName, null);
      put(`${B}/flyers/gig-${safeId(id)}`, {
        gigId: String(id), design: 'r968', text, source: text, extras: {},   // source: what the gig said when r968 saved it (its flyer fields) hideBand: false, crops: {}, backgroundAssetId: null, logoAssetId: null, venueArtAssetId: null,
        export: g.flyerData, exportFormat: g.flyerFormat === 'square' ? 'feed' : 'story', approvedBy: owner, approvedAt: Number(g.flyerSavedAt) || at,
        version: 1, previous: [], posts: [], updatedBy: owner, updatedAt: Number(g.flyerSavedAt) || at,
        r968: { templateKey: g.flyerTemplateKey || '', templateSrc: g.flyerTemplateSrc || '', format: g.flyerFormat || '', announcement: g.flyerAnnouncement || '', savedAt: Number(g.flyerSavedAt) || 0 }
      });
      count('moved', 'flyers (from gigdetails)');
      report.changed.push(`Gig ${id}: r968's saved flyer is now its saved flyer (same image). Its template (${g.flyerTemplateKey || '—'}) has no editor here: the original stays the saved flyer until the owner chooses "Make a new design…", which keeps it as version 1.`);
    }
  }

  // ── Setlists: r968 has no set breaks; a typed "SET BREAK" line becomes a real break ──
  for (const [id, s] of Object.entries(C.setlists || {})) {
    const d = clone(s); let breaks = 0;
    d.songs = (d.songs || []).map((r) => {
      if (r && !r.libId && BREAK_RE.test(String(r.t || ''))) { breaks++; return { id: r.id || 'div-' + breaks, t: /encore/i.test(r.t) ? 'Encore' : 'Set ' + (breaks + 1), divider: true, d: '', k: '', n: '', libId: null }; }
      return r;
    });
    if (breaks) report.changed.push(`Setlist "${s.name}": ${breaks} typed break line${breaks > 1 ? 's' : ''} → set break (shown as "Set ${breaks + 1}").`);
    d.createdBy = owner;   // r968 doesn't record who made a setlist; the band's owner is recorded as its maker
    const keep = {}; for (const k of ['id', 'name', 'gd', 'songs', 'created', 'linkedGigId', 'createdBy']) if (d[k] !== undefined) keep[k] = d[k];
    if (keep.linkedGigId && !(C.events || {})[keep.linkedGigId]) report.problems.push(`Setlist "${s.name}" links gig ${keep.linkedGigId}, which isn't in r968's calendar (shown as "Linked gig not found", as in r968).`);
    put(`${B}/setlists/${safeId(id)}`, keep); count('moved', 'setlists');
  }
  if (Object.keys(C.setlists || {}).length) report.changed.push('Setlists: r968 doesn\'t record who made a setlist, so the band owner is recorded as the maker (members can still edit; only the maker or a leader deletes).');

  // ── Songs ──
  for (const [id, s] of Object.entries(C.library || {})) {
    const d = clone(s); if (d.addedBy != null) d.addedBy = mid(d.addedBy);
    put(`${B}/library/${safeId(id)}`, d); count('moved', 'library');
  }
  for (const [id, s] of Object.entries(C.songdetails || {})) { put(`${B}/songdetails/${safeId(id)}`, clone(s)); count('moved', 'songdetails'); }
  for (const [id, s] of Object.entries(C.songpersonal || {})) {
    const m = byName[s.member];
    if (!m || !s.songId) { report.problems.push(`Personal note ${id}: no r968 member named "${s.member}" — archived.`); put(`${B}/r968Archive/songpersonal__${safeId(id)}`, { collection: 'songpersonal', id, data: clone(s) }); count('archived', 'songpersonal'); continue; }
    put(`${B}/members/${mid(m.id)}/songNotes/${safeId(s.songId)}`, { text: String(s.notes || ''), updatedAt: at }); count('moved', 'songpersonal');
  }

  // Anyone referenced by history but with no member record at all: "Former member N", so the history still reads.
  const seen = new Set(roster.map((m) => String(m.id)));
  const refs = new Set();
  for (const m of Object.values(C.messages || {})) { if (m.who != null) refs.add(String(m.who)); if (m.to != null && m.to !== 'band') refs.add(String(m.to)); }
  for (const r of refs) if (!seen.has(r) && /^\d+$/.test(r)) {
    put(`${B}/members/r968-${r}`, { name: 'Former member ' + r, inst: '', av: 'F' + r, color: '#8aa8d6', status: 'removed', role: 'member', order: Number(r), sample: true, r968Id: Number(r) });
    report.problems.push(`r968 member number ${r} appears in the chat history but has no member record: shown as "Former member ${r}" (Rich can give the name).`);
  }

  // ── Chat: band messages stay in the band's chat; r968's direct messages move to their pair's thread ──
  const where = {};
  for (const [id, m] of Object.entries(C.messages || {})) {
    const d = {}; for (const k of MSG_FIELDS) if (m[k] !== undefined) d[k] = clone(m[k]);
    if (m.who != null && !byNum[String(m.who)]) report.problems.push(`Message ${id}: sender ${m.who} isn't one of r968's members.`);
    d.who = mid(m.who);
    if (Array.isArray(d.seenBy)) d.seenBy = [...new Set(d.seenBy.map(mid))];
    if (m.to === 'band' || m.to == null) { d.to = 'band'; where[id] = `${B}`; put(`${B}/messages/${safeId(id)}`, d); count('moved', 'messages (band chat)'); }
    else {
      d.to = mid(m.to);
      const pair = [d.who, d.to].sort().join('__');
      where[id] = `${B}/dms/${pair}`;
      put(`${B}/dms/${pair}/messages/${safeId(id)}`, d); count('moved', 'messages (direct)');
    }
  }
  for (const [id, r] of Object.entries(C.reactions || {})) {
    const base = where[id];
    if (!base) { report.problems.push(`Reaction on message ${id}: message not in the snapshot — skipped.`); continue; }
    const d = {}; for (const [emo, who] of Object.entries(r || {})) d[emo] = Array.isArray(who) ? [...new Set(who.map(mid))] : who;
    put(`${base}/reactions/${safeId(id)}`, d); count('moved', 'reactions');
  }

  // ── Money, contacts, rehearsal agendas, debriefs ──
  // Pay: each payout keeps the split r968 showed (reconciled to the cent), so it doesn't change when the
  // roster does. r968 splits every payout across its current roster; for a payout dated before the roster is
  // known to be today's (opts.rosterSince), only a roster Rich supplies for that time (opts.rosterHistory)
  // can establish it — otherwise it is marked "not on record" and shows its net only.
  const finite = (v) => v !== null && v !== '' && v !== undefined && isFinite(Number(String(v).replace(/[$,\s]/g, '')));
  const cents = (v) => Math.round(Number(String(v).replace(/[$,\s]/g, '')) * 100);
  const splitCents = (c, n) => { const sign = c < 0 ? -1 : 1, a = Math.abs(c), base = Math.floor(a / n), extra = a - base * n; return Array.from({ length: n }, (_, i) => sign * (base + (i < extra ? 1 : 0))); };
  report.payouts = [];
  for (const [id, x] of Object.entries(C.pay || {})) {
    const d = clone(x); let sp;
    const period = (opts.rosterHistory || []).find((h) => (!h.from || String(x.date) >= h.from) && (!h.until || String(x.date) < h.until));
    if (!finite(x.gross) || !finite(x.exp)) sp = { basis: 'r968', status: 'unestablished', reason: 'gross or expenses are missing in r968' };
    else if (!period && opts.rosterSince && String(x.date || '') < opts.rosterSince) sp = { basis: 'r968', status: 'unestablished', reason: 'who was in the band on ' + (x.date || 'that date') + ' isn\'t on record (today\'s roster since ' + opts.rosterSince + ')' };
    else {
      // r968 divides by its built-in roster (the six), whatever other member records exist.
      const who = period ? period.members.map(String) : roster.filter((m) => R968_CURRENT_IDS.indexOf(Number(m.id)) >= 0).map((m) => String(m.id));
      const net = cents(x.gross) - cents(x.exp), parts = splitCents(net, who.length);
      sp = { basis: 'r968', count: who.length, netCents: net, at, ...(period ? { rosterFrom: period.from || '', rosterUntil: period.until || '' } : {}),
        shares: who.map((n, i) => ({ memberId: mid(n), name: (byNum[n] || {}).name || 'Member ' + n, cents: parts[i] })) };
    }
    d.split = sp;
    report.payouts.push({ id, date: x.date, venue: x.venue, split: sp.status === 'unestablished' ? 'not on record: ' + sp.reason : sp.count + ' ways, ' + sp.shares.map((s) => s.cents).join('/') + ' cents' });
    put(`${B}/pay/${safeId(id)}`, d); count('moved', 'pay');
  }
  // PAY-PRIVATE (Dec 24): each musician's own line of each payout (payShares/{payId}_{memberId}), worked out by the
  // app's own code (js/oot-pay-ledger.js shareDocs) from the payouts above and today's roster in r968's order, so a
  // musician sees their pay from their first sign-in (the leaders' phones keep them in step after that).
  {
    const payDocs = ops.filter((o) => o.set.startsWith(`${B}/pay/`) && o.set.split('/').length === 4).map((o) => ({ ...o.data, id: o.set.split('/').pop() }));
    const today = roster.filter((m) => R968_CURRENT_IDS.indexOf(Number(m.id)) >= 0).map((m) => ({ id: mid(m.id), name: ((opts.joinedRoster || {})[mid(m.id)] || {}).name || m.name }));
    for (const [sid, doc] of Object.entries(PAY_LEDGER.shareDocs(payDocs, today))) { put(`${B}/payShares/${sid}`, doc); count('moved', 'payShares'); }
  }
  for (const col of ['contacts', 'agendas', 'importantDates']) for (const [id, x] of Object.entries(C[col] || {})) { put(`${B}/${col}/${safeId(id)}`, clone(x)); count('moved', col); }
  // PAY-PRIVATE (Dec 24): a debrief's payment notes can name the fee and every bandmate reads the debrief, so they go to
  // the leaders' own record (debriefPay); the debrief keeps the rest.
  for (const [id, x] of Object.entries(C.gigdebriefs || {})) {
    const d = clone(x); if (d.lastEditedBy != null) d.lastEditedBy = mid(d.lastEditedBy);
    const note = typeof d.payment === 'string' ? d.payment : '';
    if (note) {
      put(`${B}/debriefPay/${safeId(id)}`, { payment: note.slice(0, 2000), lastEditedBy: String(d.lastEditedBy == null ? '' : d.lastEditedBy), lastEditedAt: Number(d.lastEditedAt) || 0 });
      d.payment = ''; count('moved', 'debriefPay');
    }
    put(`${B}/gigdebriefs/${safeId(id)}`, d); count('moved', 'gigdebriefs');
  }

  // ── Rehearsal proposals: an open r968 vote (one date, yes/maybe/no) becomes the band's proposal with that one date
  //    and everyone's answers; it is voted on, confirmed or canceled as any other. Closed ones are archived. ──
  const hhmm = (t) => { const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i.exec(String(t || '').trim()); if (!m) return ''; let h = Number(m[1]); if (m[3]) { h = h % 12 + (/PM/i.test(m[3]) ? 12 : 0); } return String(h).padStart(2, '0') + ':' + m[2]; };
  for (const [id, p] of Object.entries(C.proposals || {})) {
    if (p.status !== 'open' || !p.date) { put(`${B}/r968Archive/proposals__${safeId(id)}`, { collection: 'proposals', id: String(id), data: clone(p) }); count('archived', 'proposals'); continue; }
    const votes = {}, responses = {}, respondedAt = {};
    for (const [who, v] of Object.entries(p.responses || {})) {
      if (['yes', 'maybe', 'no'].indexOf(v) < 0) continue;
      const m = mid(who); votes[m] = { o1: v }; responses[m] = v === 'no' ? 'cant' : 'answered';
      const rs = (p.responseState || {})[who]; respondedAt[m] = Number(rs && rs.respondedAt) || Number(p.proposedAt) || at;
    }
    const expected = (p.expectedResponderIds && p.expectedResponderIds.length ? p.expectedResponderIds : roster.map((m) => m.id)).map(mid).filter((x) => x !== mid(p.proposedBy));
    const notes = [p.notes || '', p.focus ? 'Focus: ' + p.focus : '', (p.songs || []).length ? 'Songs: ' + p.songs.map((sid) => ((C.library || {})[sid] || {}).title || sid).join(', ') : ''].filter(Boolean).join(' · ');
    // Reminders pick up 10 hours after the move (as after any reminder), not all at once on the day of the switch.
    const reminderState = {}; for (const e of expected) if (!responses[e]) reminderState[e] = { count: 0, lastSentAt: at, lastMode: 'r968-move', history: [] };
    put(`${B}/proposals/${safeId(id)}`, { id: String(id), type: 'rehearsal', title: p.title || 'Rehearsal', location: p.location || '', notes,
      options: [{ id: 'o1', date: p.date, startTime: hhmm(p.startTime), endTime: hhmm(p.endTime), addedAt: Number(p.proposedAt) || at }],
      votes, responses, respondedAt, expectedResponderIds: expected, date: p.date, status: 'open', proposedBy: mid(p.proposedBy), proposedAt: Number(p.proposedAt) || at,
      updatedBy: mid(p.proposedBy), updatedAt: at, editHistory: [], reminderState });
    count('moved', 'proposals (open)');
    report.changed.push(`Open rehearsal proposal "${p.title || 'Rehearsal'}" (${p.date}) moved with its ${Object.keys(votes).length} answer(s); r968's yes/maybe/no become the band's votes on that one date.`);
  }

  // ── Song suggestions: open in the band with who suggested and who voted (r968's yes/no voters; older
  //    suggestions kept one "voters" list = yes). The band votes on and accepts them as on any other. ──
  for (const [id, x] of Object.entries(C.suggestions || {})) {
    const yes = [...new Set((x.yesVoters || x.voters || []).map(mid))], no = [...new Set((x.noVoters || []).map(mid))].filter((v) => yes.indexOf(v) < 0);
    put(`${B}/suggestions/${safeId(id)}`, { title: String(x.title || 'Untitled'), artist: String(x.artist || ''), note: String(x.note || ''), ref: String(x.ytUrl || x.youtubeUrl || ''),
      by: mid(x.suggestedById), byName: String(x.suggestedBy || (byNum[String(x.suggestedById)] || {}).name || ''), createdAt: Number(x.created) || at, yes, no, status: 'open', r968Id: String(id) });
    count('moved', 'suggestions');
  }
  // ── Announcements: who posted, when, and who dismissed it. Only a recent one (≤ 30 days before the copy)
  //    is still on Home; older ones are kept in the list (leaders see them) but never show up as new. ──
  for (const [id, x] of Object.entries(C.announcements || {})) {
    const when = Number(x.id) || (x.date ? Date.parse(x.date) : 0) || at;
    put(`${B}/announcements/${safeId(id)}`, { text: String(x.txt || ''), by: mid(x.who), byName: String(x.name || (byNum[String(x.who)] || {}).name || ''), createdAt: when,
      dismissedBy: [...new Set((x.dismissedBy || []).map(mid))], active: at - when <= 30 * 86400000, r968Id: String(id) });
    count('moved', 'announcements');
  }

  // ── r968's preference-only member documents (bandImagePref, written under a musician's name): kept in the archive
  //    with the musician they belong to when exactly one has that name, else for review. Never a musician. ──
  const memberDocs = classifyMembers(C.members);
  for (const p of memberDocs.prefs) {
    // Its own path: the musician's record bookkeeping is archived under members__<their name> (above), which is this
    // document's name too.
    put(`${B}/r968Archive/memberPrefs__${safeId(p.docId)}`, { collection: 'members', id: String(p.docId), data: clone(p.d), kind: 'member-preference', ownerR968Id: p.owner, review: p.review });
    count('archived', 'members (preferences)');
    if (p.owner) report.changed.push(`Member ${p.owner}'s r968 band-photo choice (bandImagePref ${p.d.bandImagePref}) is kept in the archive; the band app has one Home photo for everyone.`);
    else report.problems.push(`A band-photo preference stored under "${p.docId}" (${p.review}) is kept in the archive for review, not linked to anyone.`);
  }
  for (const m of memberDocs.malformed) {
    put(`${B}/r968Archive/memberUnrecognised__${safeId(m.docId)}`, { collection: 'members', id: String(m.docId), data: clone(m.d), kind: 'unrecognised' });
    count('archived', 'members (unrecognised)');
    report.problems.push(`Member document "${m.docId}" has no r968 number and isn't a known r968 preference: archived, not made a musician.`);
  }

  // ── r968-only features: nothing in the private band shows them yet; kept, not lost (suggestions and
  //    announcements are also kept here as r968 wrote them) ──
  for (const col of ARCHIVED) for (const [id, x] of Object.entries(C[col] || {})) {
    put(`${B}/r968Archive/${col}__${safeId(id)}`, { collection: col, id: String(id), data: clone(x) }); count('archived', col);
  }

  // ── Band images: the original logo, Home photo and catchphrase ──
  const img = opts.images || {};
  if (img.logo || img.home || opts.tagline || opts.links) {
    const b = { updatedBy: owner, updatedAt: at };
    // Unframed, like r968's: Home finds the round artwork and runs it edge to edge (see _ootPlaceHomeLogo).
    if (img.logo) b.logo = { assetId: img.logo, shape: 'original', at };
    if (img.home) b.homePhoto = { assetId: img.home, fit: false, at };
    if (opts.tagline) b.tagline = opts.tagline;
    if (opts.links) b.links = { ...opts.links };   // only the fields the band hasn't filled in (migrate-r968.mjs)
    put(`${B}/branding/current`, b, true);
  }
  for (const m of opts.mediaDocs || []) put(`${B}/${m.path}`, m.data);

  // Pay splits are not stored in r968: each payout's net is split live across the roster. Same here, in the same order.
  report.changed.push('Pay: r968 stores each payout\'s gross and expenses, not the splits, and divides every payout across whoever is in the roster today. The move records each payout\'s split as r968 showed it (to the cent), so a musician joining, leaving or being renamed later no longer changes old payouts. A payout whose split can\'t be established shows its net only, marked "split not on record".');
  return { ops, report };
}
