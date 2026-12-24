// Unit tests: the r968 → private band mapper (workspace-proof/migration/map-r968.mjs). Pure; no Firestore.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapR968 } from '../migration/map-r968.mjs';
import { representativeR968 } from '../migration/representative-r968.mjs';

const SNAP = representativeR968({ today: new Date(2026, 11, 2), flyerData: 'data:image/jpeg;base64,AAAA' });
const OPTS = { bandId: 'oot', bandName: 'Out of Time', ownerR968Id: 3, identity: { 3: 'uRich', 2: 'uAmy' }, joinedRoster: { uRich: {}, uAmy: {} }, images: {}, at: 7 };
const byPath = (r) => Object.fromEntries(r.ops.map((o) => [o.set, o]));

test('MAP-U1 same snapshot and identity → the same documents at the same paths (a rerun never duplicates)', () => {
  const a = mapR968(SNAP, OPTS), b = mapR968(SNAP, OPTS);
  assert.deepEqual(a.ops, b.ops);
  const paths = a.ops.map((o) => o.set);
  assert.equal(paths.length, new Set(paths).size, 'each path once');
  for (const id of Object.keys(SNAP.collections.events)) assert.ok(byPath(a)[`bands/oot/events/${id}`], 'gig keeps its id ' + id);
});

test('MAP-U2 musicians: joined → their account (merge, r968 order, photo); not joined → a named stand-in r968-N; messages, DMs, reactions and read receipts follow', () => {
  const r = mapR968(SNAP, { ...OPTS, images: { portraits: { 3: 'r968-portrait-3', 5: 'r968-portrait-5' } } });
  const P = byPath(r);
  assert.deepEqual(P['bands/oot/members/uRich'], { set: 'bands/oot/members/uRich', data: { order: 3, r968Id: 3, portraitAssetId: 'r968-portrait-3', color: '#4a9eff' }, merge: true });
  assert.equal(P['bands/oot/members/r968-5'].data.name, 'Rachel Cervantes');
  assert.equal(P['bands/oot/members/r968-5'].data.sample, true);
  assert.equal(P['bands/oot/members/r968-5'].data.status, 'active', 'active, so pay still splits six ways');
  assert.equal(P['bands/oot/messages/m02'].data.who, 'r968-5');
  assert.deepEqual(P['bands/oot/messages/m02'].data.seenBy, ['r968-5', 'uRich', 'r968-1']);
  assert.equal(P['bands/oot/dms/uAmy__uRich/messages/d01'].data.to, 'uAmy');
  assert.ok(P['bands/oot/dms/r968-1__r968-6/messages/d03'], 'Jim → Zach stays between the two of them');
  assert.deepEqual(P['bands/oot/reactions/m02'].data, { '🎉': ['uRich', 'r968-1', 'r968-6'] });
  assert.ok(!P['bands/oot/members/uRich'].data.name, 'the account\'s own name is kept');
  // Linking Jim later changes only his references.
  const r2 = byPath(mapR968(SNAP, { ...OPTS, identity: { ...OPTS.identity, 1: 'uJim' }, joinedRoster: { ...OPTS.joinedRoster, uJim: {} } }));
  assert.equal(r2['bands/oot/messages/m03'].data.who, 'uJim');
  assert.ok(r2['bands/oot/dms/r968-6__uJim/messages/d03']);
  assert.ok(!r2['bands/oot/members/r968-1']);
});

test('MAP-U3 setlists keep their gig link and order; a typed break line becomes a set break; the saved r968 flyer becomes the gig\'s saved flyer', () => {
  const P = byPath(mapR968(SNAP, OPTS)), ids = SNAP.meta.ids;
  const s1 = P[`bands/oot/setlists/${ids.S1}`].data;
  assert.equal(s1.linkedGigId, ids.G1);
  assert.equal(s1.createdBy, 'uRich');
  assert.deepEqual(s1.songs.map((r) => (r.divider ? '|' + r.t : r.t)), ['Neon Highway', 'Paper Lanterns', 'Gold Coast Shuffle', 'Dance Floor Fever', '|Set 2', 'Saturday Static', 'Midnight Ferry', 'Rocket Radio']);
  const f = P[`bands/oot/flyers/gig-${ids.G1}`].data;
  assert.equal(f.export, 'data:image/jpeg;base64,AAAA');
  assert.equal(f.version, 1);
  assert.equal(f.text.venue, 'The Lantern Room');
  assert.equal(f.text.time, 'Show 8:00 PM');
  assert.ok(!Object.keys(P[`bands/oot/gigdetails/${ids.G1}`].data).some((k) => /^flyer/.test(k)), 'flyer fields leave the gig details');
});

test('MAP-U4 r968-only records are archived, not dropped; contact details and important dates are reachable; problems are reported', () => {
  const snap = JSON.parse(JSON.stringify(SNAP));
  snap.collections.messages.zz = { who: 9, to: 'band', txt: 'ghost', ts: { __ts: 1 } };
  const r = mapR968(snap, OPTS), P = byPath(r);
  for (const c of ['announcements', 'suggestions', 'notiflog', 'notifprefs', 'availability', 'activity']) assert.ok(r.report.archived[c] >= 1, c);
  // Contact details and important dates are reachable, not archived.
  assert.deepEqual(P['bands/oot/memberContacts/uRich'].data, { ph: '555-0121', em: 'rich@example.test', bday: '03-13', source: 'r968' });
  assert.equal(P['bands/oot/memberContacts/r968-5'].data.em, 'rachel@example.test');
  assert.equal(P['bands/oot/r968Archive/members__Rich Escarcega'].data.data.admin, true);
  assert.equal(P['bands/oot/r968Archive/members__Rich Escarcega'].data.data.em, undefined);
  assert.equal(P['bands/oot/importantDates/i02'].data.title, 'Band photo shoot');
  // A musician who already entered their own phone keeps it.
  const own = byPath(mapR968(snap, { ...OPTS, joinedContacts: { uRich: { ph: '555-9999' } } }));
  assert.deepEqual(own['bands/oot/memberContacts/uRich'].data, { em: 'rich@example.test', bday: '03-13', source: 'r968' });
  assert.ok(r.report.problems.some((p) => /Message zz: sender 9/.test(p)));
});

test('MAP-U5 payouts keep the split r968 showed; a payout before the known roster, or without amounts, is "not on record"; a roster Rich supplies for that time establishes it', () => {
  const ids = Object.entries(SNAP.collections.pay);
  const harbor = ids.find(([, p]) => p.venue === 'Harbor Days Festival')[0], spring = ids.find(([, p]) => p.venue === 'Spring Fling')[0], benefit = ids.find(([, p]) => p.venue === 'Benefit Night')[0];
  const r = mapR968(SNAP, { ...OPTS, rosterSince: '2026-01-01' }), P = byPath(r);
  const h = P[`bands/oot/pay/${harbor}`].data.split;
  assert.equal(h.netCents, 81250);
  assert.deepEqual(h.shares.map((x) => [x.memberId, x.name, x.cents]), [['r968-1', 'Jim Loughrie', 13542], ['uAmy', 'Amy Eisenberg Ritz', 13542], ['uRich', 'Rich Escarcega', 13542], ['r968-4', 'Ed Escarcega', 13542], ['r968-5', 'Rachel Cervantes', 13541], ['r968-6', 'Zach Dennert', 13541]]);
  assert.equal(P[`bands/oot/pay/${spring}`].data.split.status, 'unestablished');
  assert.match(P[`bands/oot/pay/${spring}`].data.split.reason, /isn't on record/);
  assert.equal(P[`bands/oot/pay/${benefit}`].data.split.status, 'unestablished');
  assert.match(P[`bands/oot/pay/${benefit}`].data.split.reason, /missing/);
  // Rich says: before 2026, the band was Jim, Amy, Rich and Ed.
  const r2 = byPath(mapR968(SNAP, { ...OPTS, rosterSince: '2026-01-01', rosterHistory: [{ until: '2026-01-01', members: [1, 2, 3, 4] }] }));
  const sp = r2[`bands/oot/pay/${spring}`].data.split;
  assert.equal(sp.count, 4);
  assert.deepEqual(sp.shares.map((x) => x.cents), [12000, 12000, 12000, 12000]);
});

test('MAP-U6 an open r968 rehearsal vote becomes the band\'s proposal with everyone\'s answers; a closed one is archived; a former member keeps their name, "left the band"', () => {
  const snap = JSON.parse(JSON.stringify(SNAP));
  const pid = Object.keys(snap.collections.proposals).find((k) => snap.collections.proposals[k].status === 'open');
  snap.collections.proposals.closed1 = { id: 'closed1', type: 'rehearsal', date: '2026-10-01', title: 'Old idea', status: 'cancelled', proposedBy: 3, responses: {} };
  snap.collections.members['Lee Former'] = { id: 7, name: 'Lee Former', inst: 'Sax', av: 'LF', color: '#123456' };
  snap.collections.messages.old7 = { who: 7, to: 'band', txt: 'Last show with you all', ts: { __ts: 5 } };
  snap.collections.messages.ghost8 = { who: 8, to: 'band', txt: 'Who am I', ts: { __ts: 6 } };
  const r = mapR968(snap, OPTS), P = byPath(r);
  const pr = P[`bands/oot/proposals/${pid}`].data;
  assert.equal(pr.status, 'open');
  assert.deepEqual(pr.options.map((o) => [o.id, o.date, o.startTime, o.endTime]), [['o1', snap.collections.proposals[pid].date, '19:00', '21:00']]);
  assert.deepEqual(pr.votes, { uRich: { o1: 'yes' }, uAmy: { o1: 'yes' } });
  assert.deepEqual(pr.responses, { uRich: 'answered', uAmy: 'answered' });
  assert.equal(pr.proposedBy, 'uRich');
  assert.ok(!pr.expectedResponderIds.includes('uRich'), 'the proposer isn\'t asked');
  assert.match(pr.notes, /Focus: Block Party set · Songs: Back Porch Stomp, Coastline/);
  assert.equal(pr.reminderState['r968-1'].lastSentAt, 7, 'reminders resume from the move, not all at once');
  assert.ok(P['bands/oot/r968Archive/proposals__closed1'], 'a closed proposal is archived');
  assert.deepEqual([P['bands/oot/members/r968-7'].data.name, P['bands/oot/members/r968-7'].data.status], ['Lee Former', 'removed']);
  assert.equal(P['bands/oot/messages/old7'].data.who, 'r968-7');
  assert.deepEqual([P['bands/oot/members/r968-8'].data.name, P['bands/oot/members/r968-8'].data.status], ['Former member 8', 'removed']);
  assert.ok(r.report.problems.some((x) => /member number 8/.test(x)));
  const harbor = Object.keys(snap.collections.pay).find((k) => snap.collections.pay[k].venue === 'Harbor Days Festival');
  assert.equal(P[`bands/oot/pay/${harbor}`].data.split.count, 6, 'pay still splits across r968\'s six');
});

test('MAP-U7 suggestions open in the band with who suggested and who voted; a recent announcement stays on Home with who dismissed it, an old one never comes back as new', () => {
  const r = mapR968(SNAP, OPTS), p = byPath(r);
  const s = p['bands/oot/suggestions/s01'].data;
  assert.deepEqual([s.title, s.artist, s.ref, s.by, s.byName, s.status], ['Harbor Moon', 'Juno Vale', 'https://www.youtube.com/watch?v=oot99demoX', 'r968-5', 'Rachel Cervantes', 'open']);
  assert.deepEqual(s.yes, ['r968-5', 'uRich', 'r968-1'], 'r968 voters 5, 3, 1: joined musicians by account, others by stand-in');
  const a = p['bands/oot/announcements/a01'].data;
  assert.deepEqual([a.text, a.by, a.byName], ['New merch shirts arrive next week', 'uRich', 'Rich Escarcega']);
  assert.deepEqual(a.dismissedBy, ['uAmy'], 'Amy dismissed it in r968: it stays dismissed for her');
  const old = { ...SNAP, collections: { ...SNAP.collections, announcements: { a00: { id: Date.parse('2026-06-01T12:00:00Z'), who: 3, name: 'Rich Escarcega', txt: 'Summer setlist is final', dismissedBy: [] } } } };
  const ao = byPath(mapR968(old, { ...OPTS, at: Date.parse('2026-12-02T12:00:00Z') }))['bands/oot/announcements/a00'].data;
  assert.equal(ao.active, false, 'six months old: kept, not shown on Home');
  assert.equal(byPath(mapR968(SNAP, { ...OPTS, at: Number(SNAP.collections.announcements.a01.id) + 86400000 }))['bands/oot/announcements/a01'].data.active, true, 'a day old: still on Home');
});

// PAY-PRIVATE (Dec 24): the switch-over copy writes each musician's own line of each payout and puts the debrief's
// payment notes with the leaders, so a musician signing in first never sees the fee or a bandmate's pay.
test('MAP-U8 payment notes go to the leaders\' record (debriefPay); each musician gets their own line of each payout (payShares)', () => {
  const r = mapR968(SNAP, { ...OPTS, rosterSince: '2026-01-01' }), P = byPath(r);
  const [gid, deb] = Object.entries(SNAP.collections.gigdebriefs).find(([, d]) => d.payment);
  assert.equal(P[`bands/oot/gigdebriefs/${gid}`].data.payment, '', 'the band-wide debrief keeps no payment notes');
  assert.equal(P[`bands/oot/gigdebriefs/${gid}`].data.well, deb.well, 'the rest of the debrief moves as it was');
  assert.deepEqual(P[`bands/oot/debriefPay/${gid}`].data, { payment: deb.payment, lastEditedBy: 'uRich', lastEditedAt: deb.lastEditedAt });
  const harbor = Object.entries(SNAP.collections.pay).find(([, p]) => p.venue === 'Harbor Days Festival')[0];
  const lines = Object.entries(P).filter(([p]) => p.startsWith(`bands/oot/payShares/${harbor}_`)).map(([, o]) => o.data);
  assert.deepEqual(lines.map((d) => [d.to, d.toName, d.pay]), [['r968-1', 'Jim Loughrie', 13542], ['uAmy', 'Amy Eisenberg Ritz', 13542], ['uRich', 'Rich Escarcega', 13542], ['r968-4', 'Ed Escarcega', 13542], ['r968-5', 'Rachel Cervantes', 13541], ['r968-6', 'Zach Dennert', 13541]]);
  assert.ok(lines.every((d) => d.payId === harbor && !('gross' in d) && !('split' in d)), 'a line holds no payout totals');
  const spring = Object.entries(SNAP.collections.pay).find(([, p]) => p.venue === 'Spring Fling')[0];
  assert.equal(Object.keys(P).filter((p) => p.startsWith(`bands/oot/payShares/${spring}_`)).length, 0, 'a split "not on record" has no lines (as the app shows it)');
  assert.equal(r.report.moved.debriefPay, 1); assert.ok(r.report.moved.payShares >= 6);
  // PAY-OPEN-SETTING (request 433): Out of Time shares its money; merged onto the band record its owner made.
  assert.deepEqual(r.ops.filter((o) => o.set === 'bands/oot'), [{ set: 'bands/oot', data: { payOpen: true }, merge: true }]);
});
