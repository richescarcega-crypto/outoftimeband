// GIG-OFFER rules (request 426) — emulator tests.
// Run with: firebase emulators:exec --only firestore --project demo-oot-workspace "node --test test/gig-offer.rules.test.mjs"
// (also in npm run test:rules).
//
// Leaders create offers; owners, admins and members read them and each writes only their own answer; a guest sees
// none; the offered fee is leaders-only; reminders go only to bandmates who haven't answered an open offer; a leader
// books an offer only once its gig exists on one of the offer's dates, or declines it.
// Every refused write has a matching allowed write shaped by the app's own module (js/oot-gig-offer.js), so a refusal
// can't pass just because the setup is broken.
// Shortcuts a customer can't take: memberships, roster entries and the booked gig's event are seeded with rules off.
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { PROJECT_ID, BANDS, MEMBERS } from './fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { paths } = require('../../js/oot-band-access.js');
const GO = require('../../js/oot-gig-offer.js');

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('FIRESTORE_EMULATOR_HOST is not set. Run inside firebase emulators:exec.');
if (!PROJECT_ID.startsWith('demo-')) throw new Error('Refusing to run: project id must start with demo- (emulator-only).');

let testEnv;
const NEON = BANDS.neon.bandId;
const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin, A = MEMBERS.nlMemberA, B = MEMBERS.nlMemberB, GUEST = MEMBERS.nlGuest, GONE = MEMBERS.nlRemoved;
const BP = 'bands/' + NEON;
const VOTERS = [OWNER, ADMIN, A, B].map((m) => m.memberId);
const NOW = Date.now();
const DAY = (n) => new Date(NOW + n * 86400e3).toISOString().slice(0, 10);
let TS = null;   // firebase.firestore.FieldValue (the activity entry's ts must be the server's time)

function dbAs(m) { return testEnv.authenticatedContext(m.uid).firestore(); }
const offerDoc = (id = 'gof1', extra = {}) => Object.assign(GO.newOffer({ id, by: OWNER.memberId, now: NOW, venue: 'Elks Lodge', street: '12 Lodge Road', city: 'Harbor City',
  settime: '8:00 PM', dates: [DAY(30), DAY(31)], answerBy: DAY(20), expectedResponderIds: VOTERS }), extra);
async function seedOffer(o = offerDoc()) { await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(BP + '/gigOffers/' + o.id).set(o); }); return o; }
const offerRef = (m, id = 'gof1') => dbAs(m).doc(BP + '/gigOffers/' + id);

before(async () => {
  const fb = (await import('firebase/compat/app')).default;
  await import('firebase/compat/firestore');
  TS = fb.firestore.FieldValue;
  testEnv = await initializeTestEnvironment({ projectId: PROJECT_ID, firestore: { rules: fs.readFileSync(process.env.OOT_RULES_FILE || path.join(__dirname, '..', 'firestore.rules'), 'utf8') } });
});
beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const b of Object.values(BANDS)) await db.doc(paths.band(b.bandId)).set({ bandId: b.bandId, name: b.name, ownerUid: b.ownerUid });
    for (const m of Object.values(MEMBERS)) {
      await db.doc(paths.membership(m.bandId, m.uid)).set({ uid: m.uid, memberId: m.memberId, role: m.role, status: m.status, displayName: m.displayName });
      await db.doc('bands/' + m.bandId + '/members/' + m.memberId).set({ name: m.displayName, inst: '', color: '#4a9eff', status: m.status, order: 0, role: m.role, uid: m.uid });
    }
  });
});
after(async () => { if (testEnv) await testEnv.cleanup(); });

describe('GO-R1 sending an offer', () => {
  test('GO-R1.1 an owner or admin sends one (offer, its leaders-only fee and the activity entry, in one batch, as the app writes them)', async () => {
    const db = dbAs(OWNER), o = offerDoc('gofA');
    const b = db.batch();
    b.set(db.doc(BP + '/gigOffers/gofA'), o);
    b.set(db.doc(BP + '/gigOfferPrivate/gofA'), { terms: { v: 1, fee: 'flat', cents: 90000 } });
    b.set(db.collection(BP + '/activityLog').doc(), { who: OWNER.memberId, action: 'offer.create', target: 'gofA', summary: 'sent a gig offer', ts: TS.serverTimestamp() });
    await assertSucceeds(b.commit());
    const adb = dbAs(ADMIN);
    await assertSucceeds(adb.doc(BP + '/gigOffers/gofB').set(Object.assign(offerDoc('gofB'), { createdBy: ADMIN.memberId, answers: { [ADMIN.memberId]: { o1: 'in', o2: 'in' } }, answeredAt: { [ADMIN.memberId]: NOW } })));
  });
  test('GO-R1.2 a guest can\'t send one; nobody sends one with money on it, as someone else, or already answered for others (a musician sending: GO-R6)', async () => {
    await assertFails(dbAs(GUEST).doc(BP + '/gigOffers/gofC').set(offerDoc('gofC')));
    await assertFails(dbAs(OWNER).doc(BP + '/gigOffers/gofC').set(Object.assign(offerDoc('gofC'), { fee: 900 })));
    await assertFails(dbAs(OWNER).doc(BP + '/gigOffers/gofC').set(Object.assign(offerDoc('gofC'), { terms: { fee: 'flat', cents: 90000 } })));
    await assertFails(dbAs(OWNER).doc(BP + '/gigOffers/gofC').set(Object.assign(offerDoc('gofC'), { createdBy: ADMIN.memberId })));
    await assertFails(dbAs(OWNER).doc(BP + '/gigOffers/gofC').set(Object.assign(offerDoc('gofC'), { answers: { [OWNER.memberId]: { o1: 'in' }, [A.memberId]: { o1: 'in' } } })));
    await assertFails(dbAs(OWNER).doc(BP + '/gigOffers/gofC').set(Object.assign(offerDoc('gofC'), { status: 'booked' })));
    await assertFails(dbAs(OWNER).doc(BP + '/gigOffers/gofWRONG').set(offerDoc('gofC')));
    await assertSucceeds(dbAs(OWNER).doc(BP + '/gigOffers/gofC').set(offerDoc('gofC')));
  });
});

describe('GO-R2 who reads what', () => {
  test('GO-R2.1 owners, admins and members read the offer; a guest and a removed member don\'t', async () => {
    await seedOffer();
    for (const m of [OWNER, ADMIN, A, B]) await assertSucceeds(offerRef(m).get());
    await assertSucceeds(dbAs(A).collection(BP + '/gigOffers').get());
    await assertFails(offerRef(GUEST).get());
    await assertFails(offerRef(GONE).get());
  });
  test('GO-R2.2 the offered fee: owners and admins only', async () => {
    await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(BP + '/gigOfferPrivate/gof1').set({ terms: { v: 1, fee: 'flat', cents: 90000 } }); });
    await assertSucceeds(dbAs(OWNER).doc(BP + '/gigOfferPrivate/gof1').get());
    await assertSucceeds(dbAs(ADMIN).doc(BP + '/gigOfferPrivate/gof1').get());
    for (const m of [A, B, GUEST]) await assertFails(dbAs(m).doc(BP + '/gigOfferPrivate/gof1').get());
    await assertFails(dbAs(A).doc(BP + '/gigOfferPrivate/gof2').set({ terms: { v: 1, fee: 'flat', cents: 1 } }));
    await assertFails(dbAs(OWNER).doc(BP + '/gigOfferPrivate/gof2').set({ terms: { v: 1, fee: 'flat', cents: 1 }, note: 'x' }));
    await assertSucceeds(dbAs(OWNER).doc(BP + '/gigOfferPrivate/gof2').set({ terms: { v: 1, fee: 'flat', cents: 50000 } }));
  });
});

describe('GO-R3 answers', () => {
  test('GO-R3.1 a member writes only their own answer (In · Maybe · Out), and can change it', async () => {
    const o = await seedOffer();
    const step = async (label, p) => { try { await assertSucceeds(p); } catch (e) { throw new Error(label + ': ' + e.message); } };
    await step('first answer', offerRef(A).update(GO.answerPatch(o, A.memberId, { o1: 'in', o2: 'maybe' }, NOW).patch));
    let after = (await offerRef(A).get()).data();
    await step('changed answer', offerRef(A).update(GO.answerPatch(after, A.memberId, { o1: 'out', o2: 'out' }, NOW + 1).patch));
    after = (await offerRef(A).get()).data();
    await step('admin answer', offerRef(ADMIN).update(GO.answerPatch(after, ADMIN.memberId, GO.allAnswers(o, 'maybe'), NOW).patch));
  });
  test('GO-R3.2 refused: someone else\'s answer, a made-up answer, other fields with it, a guest, a closed offer', async () => {
    const o = await seedOffer();
    const forB = GO.answerPatch(o, B.memberId, { o1: 'in', o2: 'in' }, NOW).patch;
    await assertFails(offerRef(A).update(forB));
    await assertFails(offerRef(A).update({ answers: Object.assign({}, o.answers, { [A.memberId]: { o1: 'yes', o2: 'in' } }), answeredAt: Object.assign({}, o.answeredAt, { [A.memberId]: NOW }) }));
    await assertFails(offerRef(A).update(Object.assign({}, GO.answerPatch(o, A.memberId, { o1: 'in', o2: 'in' }, NOW).patch, { venue: 'Somewhere else' })));
    await assertFails(offerRef(A).update({ status: 'booked' }));
    await assertFails(offerRef(GUEST).update(GO.answerPatch(o, GUEST.memberId, { o1: 'in', o2: 'in' }, NOW).patch));
    await seedOffer(offerDoc('gof9', { status: 'declined' }));
    await assertFails(offerRef(A, 'gof9').update(GO.answerPatch(offerDoc('gof9'), A.memberId, { o1: 'in', o2: 'in' }, NOW).patch));
  });
});

describe('GO-R4 reminders', () => {
  const plan = (o, to, by, mode) => GO.planReminder(o, to, { mode, actionId: mode === 'manual' ? 'n1' : '', now: Date.parse(DAY(1) + 'T15:00:00Z'), by, voters: VOTERS });
  test('GO-R4.1 an automatic reminder from any bandmate\'s phone, with its bookkeeping, in one transaction; a leader\'s Nudge', async () => {
    const o = await seedOffer();
    const p = plan(o, B.memberId, A.memberId, 'auto');
    assert.equal(p.send, true);
    const db = dbAs(A);
    const b = db.batch();
    b.set(db.doc(BP + '/reminders/' + p.notificationId), p.outbox);
    b.update(db.doc(BP + '/gigOffers/gof1'), { reminderState: { [B.memberId]: p.reminderState } });
    await assertSucceeds(b.commit());
    const n = plan(o, A.memberId, OWNER.memberId, 'manual');
    await assertSucceeds(dbAs(OWNER).doc(BP + '/reminders/' + n.notificationId).set(n.outbox));
    await assertSucceeds(dbAs(B).doc(BP + '/reminders/' + p.notificationId).get());
  });
  test('GO-R4.2 refused: to someone who answered, to a guest, to yourself, a member\'s Nudge, a closed offer, a rewrite', async () => {
    const o = await seedOffer();
    const answered = Object.assign({}, o, GO.answerPatch(o, B.memberId, { o1: 'in', o2: 'in' }, NOW).patch);
    await seedOffer(answered);
    const p = plan(o, B.memberId, A.memberId, 'auto');
    await assertFails(dbAs(A).doc(BP + '/reminders/' + p.notificationId).set(p.outbox));
    const g = Object.assign({}, plan(o, A.memberId, OWNER.memberId, 'manual').outbox, { to: GUEST.memberId });
    await assertFails(dbAs(OWNER).doc(BP + '/reminders/gof-gof1-nl5-r1').set(g));
    const self = Object.assign({}, plan(o, A.memberId, OWNER.memberId, 'manual').outbox, { createdBy: A.memberId });
    await assertFails(dbAs(A).doc(BP + '/reminders/gof-gof1-nl3-r1').set(self));
    const nudge = plan(o, ADMIN.memberId, A.memberId, 'manual');
    await assertFails(dbAs(A).doc(BP + '/reminders/' + nudge.notificationId).set(nudge.outbox));
    await seedOffer(offerDoc('gof8', { status: 'booked' }));
    const closed = Object.assign({}, plan(o, ADMIN.memberId, A.memberId, 'auto').outbox, { offerId: 'gof8' });
    await assertFails(dbAs(A).doc(BP + '/reminders/gof-gof8-nl2-r1').set(closed));
    const ok = plan(o, ADMIN.memberId, A.memberId, 'auto');
    await assertSucceeds(dbAs(A).doc(BP + '/reminders/' + ok.notificationId).set(ok.outbox));
    await assertFails(dbAs(A).doc(BP + '/reminders/' + ok.notificationId).set(ok.outbox), 'never rewritten');
  });
});

describe('GO-R5 book it or decline', () => {
  async function seedGig(id, date, type = 'gig') {
    await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(BP + '/events/' + id).set({ id, date, type, title: 'Elks Lodge', note: 'Elks Lodge' }); });
  }
  const booked = (by, eventId) => ({ status: 'booked', bookedBy: by.memberId, bookedAt: NOW, bookedOptionId: 'o1', bookedEventId: eventId });
  test('GO-R5.1 a leader books it once its gig is on the Calendar on one of the offer\'s dates', async () => {
    await seedOffer();
    await assertFails(offerRef(OWNER).update(booked(OWNER, 'ev1')), 'no gig saved yet');
    await seedGig('ev1', DAY(30));
    await assertFails(offerRef(A).update(booked(A, 'ev1')), 'a member can\'t');
    await assertFails(offerRef(OWNER).update(booked(ADMIN, 'ev1')), 'as someone else');
    await seedGig('ev2', DAY(40));
    await assertFails(offerRef(OWNER).update(booked(OWNER, 'ev2')), 'a gig on another date');
    await seedGig('ev3', DAY(30), 'rehearsal');
    await assertFails(offerRef(OWNER).update(booked(OWNER, 'ev3')), 'not a gig');
    await assertSucceeds(offerRef(OWNER).update(booked(OWNER, 'ev1')));
    await assertFails(offerRef(OWNER).update({ status: 'declined', declinedBy: OWNER.memberId, declinedAt: NOW }), 'closed now');
  });
  test('GO-R5.2 a leader declines it (with a short note); a member can\'t', async () => {
    await seedOffer();
    await assertFails(offerRef(B).update({ status: 'declined', declinedBy: B.memberId, declinedAt: NOW }));
    await assertFails(offerRef(ADMIN).update({ status: 'declined', declinedBy: ADMIN.memberId, declinedAt: NOW, declineNote: 'x'.repeat(201) }));
    await assertSucceeds(offerRef(ADMIN).update({ status: 'declined', declinedBy: ADMIN.memberId, declinedAt: NOW, declineNote: 'They booked a DJ' }));
    await assertFails(offerRef(A).update(GO.answerPatch(offerDoc(), A.memberId, { o1: 'in', o2: 'in' }, NOW).patch), 'no answers after');
    await assertFails(offerRef(A).delete());
    await assertSucceeds(offerRef(OWNER).delete());
  });
  test('GO-R5.3 Delete (GIG-OFFER-DELETE): a member or guest can\'t delete an offer (open, declined or booked) or its fee record; an owner or admin can, with its activity line; old reminders stay (never rewritten)', async () => {
    for (const status of ['open', 'declined', 'booked']) {
      await seedOffer(offerDoc('gof1', { status }));
      await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(BP + '/gigOfferPrivate/gof1').set({ terms: { v: 1, fee: 'flat', cents: 50000 } }); });
      await assertFails(offerRef(A).delete(), 'member, ' + status);
      await assertFails(offerRef(GUEST).delete(), 'guest, ' + status);
      await assertFails(dbAs(A).doc(BP + '/gigOfferPrivate/gof1').delete(), 'member, fee record');
      const leader = status === 'booked' ? ADMIN : OWNER;
      const db = dbAs(leader);
      await assertSucceeds(db.runTransaction(async (tx) => {
        tx.delete(db.doc(BP + '/gigOffers/gof1'));
        tx.delete(db.doc(BP + '/gigOfferPrivate/gof1'));
        tx.set(db.collection(BP + '/activityLog').doc(), { who: leader.memberId, action: 'offer.delete', target: 'gof1', summary: 'deleted the gig offer Elks Lodge', ts: TS.serverTimestamp() });
      }));
    }
    // An offer with no fee record: deleting the (missing) record is allowed too, so the app's one transaction works.
    await seedOffer();
    const db = dbAs(OWNER);
    await assertSucceeds(db.runTransaction(async (tx) => { tx.delete(db.doc(BP + '/gigOffers/gof1')); tx.delete(db.doc(BP + '/gigOfferPrivate/gof1')); }));
    // A reminder already sent can't be removed by anyone (the outbox is never rewritten); none can be written once the offer is gone.
    await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(BP + '/reminders/gof-gof1-' + A.memberId + '-r1').set({ to: A.memberId, offerId: 'gof1', reminderNumber: 1, mode: 'auto', title: 't', message: 'm', createdBy: B.memberId, createdAt: NOW, push: 'disabled' }); });
    await assertFails(dbAs(OWNER).doc(BP + '/reminders/gof-gof1-' + A.memberId + '-r1').delete());
    await assertFails(dbAs(B).doc(BP + '/reminders/gof-gof1-' + A.memberId + '-r2').set({ to: A.memberId, offerId: 'gof1', reminderNumber: 2, mode: 'auto', title: 't', message: 'm', createdBy: B.memberId, createdAt: NOW, push: 'disabled' }), 'no reminder for a deleted offer');
  });
  test('GO-R5.4 the sender may delete (GIG-OFFER-DELETE-SENDER): whoever sent it, whatever their role now, while still an active bandmate; another member can\'t; createdBy can\'t be forged or changed; a former member can\'t', async () => {
    // Nobody sends an offer in someone else's name (a musician sending their own: GO-R6).
    await assertFails(dbAs(B).doc(BP + '/gigOffers/gofA').set(offerDoc('gofA', { id: 'gofA', createdBy: A.memberId, answers: {}, answeredAt: {} })), 'a member sending as another');
    const forged = offerDoc('gofF', { id: 'gofF', createdBy: A.memberId });
    forged.answers = { [A.memberId]: { o1: 'in', o2: 'in' } }; forged.answeredAt = { [A.memberId]: NOW };
    await assertFails(dbAs(ADMIN).doc(BP + '/gigOffers/gofF').set(forged), 'an admin sending in a member\'s name');
    // No update may change who sent it: not the sender's own answer, not reminder bookkeeping, not a decline.
    await seedOffer(offerDoc('gof1', { createdBy: A.memberId }));
    await assertFails(offerRef(ADMIN).update({ createdBy: ADMIN.memberId }), 'a leader re-signing it');
    await assertFails(offerRef(B).update({ createdBy: B.memberId }), 'a member taking it over');
    await assertFails(offerRef(B).update({ reminderState: { x: {} }, createdBy: B.memberId }), 'with reminder bookkeeping');
    await assertFails(offerRef(OWNER).update({ status: 'declined', declinedBy: OWNER.memberId, declinedAt: NOW, createdBy: OWNER.memberId }), 'with a decline');
    // A sent by it (as an admin who is a member now): A may delete it and its fee record; B (a member) can't; a guest can't.
    await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(BP + '/gigOfferPrivate/gof1').set({ terms: { v: 1, fee: 'flat', cents: 50000 } }); });
    await assertFails(offerRef(B).delete(), 'another member');
    await assertFails(offerRef(GUEST).delete(), 'a guest');
    await assertFails(dbAs(B).doc(BP + '/gigOfferPrivate/gof1').delete(), 'another member, fee record');
    await assertFails(dbAs(A).doc(BP + '/gigOfferPrivate/gof1').get(), 'the sender, now a member, can\'t read the fee');
    const da = dbAs(A);
    await assertSucceeds(da.runTransaction(async (tx) => {
      tx.delete(da.doc(BP + '/gigOffers/gof1'));
      tx.delete(da.doc(BP + '/gigOfferPrivate/gof1'));
      tx.set(da.collection(BP + '/activityLog').doc(), { who: A.memberId, action: 'offer.delete', target: 'gof1', summary: 'deleted the gig offer Elks Lodge', ts: TS.serverTimestamp() });
    }), 'the sender, with its fee record and the activity line');
    // A booked one too (the gig itself is a separate record; nothing here touches it).
    await seedOffer(offerDoc('gof2', { id: 'gof2', createdBy: A.memberId, status: 'booked', bookedBy: A.memberId, bookedAt: NOW, bookedOptionId: 'o1', bookedEventId: 'ev1' }));
    await assertSucceeds(dbAs(A).doc(BP + '/gigOffers/gof2').delete(), 'the sender, a booked offer');
    // Someone who has left the band keeps no delete right over what they sent.
    await seedOffer(offerDoc('gof3', { id: 'gof3', createdBy: GONE.memberId }));
    await assertFails(dbAs(GONE).doc(BP + '/gigOffers/gof3').delete(), 'a former member');
    await assertFails(dbAs(GONE).doc(BP + '/gigOfferPrivate/gof3').delete(), 'a former member, fee record');
    await assertSucceeds(dbAs(ADMIN).doc(BP + '/gigOffers/gof3').delete(), 'an admin still can');
  });
});

// GIG-OFFER-ANY-MEMBER (Rich, Dec 25: "Any band member can send a gig proposal or gig offer.")
const musicianOffer = (m, id, extra = {}) => Object.assign(GO.newOffer({ id, by: m.memberId, now: NOW, venue: 'Harbor Hall', city: 'Harbor City',
  settime: '9:00 PM', dates: [DAY(40)], answerBy: DAY(30), expectedResponderIds: VOTERS }), extra);
describe('GO-R6 any active bandmate sends a gig offer (GIG-OFFER-ANY-MEMBER)', () => {
  test('GO-R6.1 a musician sends one in their own name, with the activity line, in one batch as the app writes it; the band reads it', async () => {
    const db = dbAs(A), o = musicianOffer(A, 'gofM');
    const b = db.batch();
    b.set(db.doc(BP + '/gigOffers/gofM'), o);
    b.set(db.collection(BP + '/activityLog').doc(), { who: A.memberId, action: 'offer.create', target: 'gofM', summary: 'sent a gig offer: Harbor Hall', ts: TS.serverTimestamp() });
    await assertSucceeds(b.commit());
    await assertSucceeds(dbAs(B).doc(BP + '/gigOffers/gofM').get(), 'a bandmate reads it');
    await assertSucceeds(dbAs(OWNER).doc(BP + '/gigOffers/gofM').get(), 'the owner reads it');
    // Bandmates answer it as any offer; the owner books or declines it as before.
    await assertSucceeds(dbAs(B).doc(BP + '/gigOffers/gofM').update({ ['answers.' + B.memberId]: { o1: 'maybe' }, ['answeredAt.' + B.memberId]: NOW }), 'a bandmate answers');
  });
  test('GO-R6.2 a musician can\'t send one as someone else, already answered for others, with money on it, or with a fee record', async () => {
    await assertFails(dbAs(A).doc(BP + '/gigOffers/gofX').set(musicianOffer(B, 'gofX')), 'in a bandmate\'s name');
    await assertFails(dbAs(A).doc(BP + '/gigOffers/gofX').set(musicianOffer(OWNER, 'gofX')), 'in the owner\'s name');
    await assertFails(dbAs(A).doc(BP + '/gigOffers/gofX').set(musicianOffer(A, 'gofX', { answers: { [A.memberId]: { o1: 'in' }, [B.memberId]: { o1: 'in' } } })), 'answering for a bandmate');
    await assertFails(dbAs(A).doc(BP + '/gigOffers/gofX').set(musicianOffer(A, 'gofX', { fee: 500 })), 'money on the offer');
    await assertFails(dbAs(A).doc(BP + '/gigOffers/gofX').set(musicianOffer(A, 'gofX', { status: 'booked' })), 'already booked');
    // The fee stays owners' and admins': a musician neither writes nor reads it (the app shows them no fee field).
    const db = dbAs(A), b = db.batch();
    b.set(db.doc(BP + '/gigOffers/gofY'), musicianOffer(A, 'gofY'));
    b.set(db.doc(BP + '/gigOfferPrivate/gofY'), { terms: { v: 1, fee: 'flat', cents: 50000 } });
    await assertFails(b.commit(), 'with a fee record');
  });
  test('GO-R6.3 a guest, a former member, a pending member and someone from another band can\'t send one', async () => {
    await assertFails(dbAs(GUEST).doc(BP + '/gigOffers/gofG').set(musicianOffer(GUEST, 'gofG')), 'a guest');
    await assertFails(dbAs(GONE).doc(BP + '/gigOffers/gofG').set(musicianOffer(GONE, 'gofG')), 'a former member');
    const PEND = { uid: 'uid-nl-pending', memberId: 'nl7' };
    await testEnv.withSecurityRulesDisabled(async (c) => { await c.firestore().doc(paths.membership(NEON, PEND.uid)).set({ uid: PEND.uid, memberId: PEND.memberId, role: 'member', status: 'pending', displayName: 'Pending Player' }); });
    await assertFails(dbAs(PEND).doc(BP + '/gigOffers/gofG').set(musicianOffer(PEND, 'gofG')), 'a pending member');
    const OUT = MEMBERS.vsMember;
    await assertFails(dbAs(OUT).doc(BP + '/gigOffers/gofG').set(musicianOffer(OUT, 'gofG')), 'a musician in another band');
    await assertFails(testEnv.unauthenticatedContext().firestore().doc(BP + '/gigOffers/gofG').set(musicianOffer(A, 'gofG')), 'signed out');
  });
  test('GO-R6.4 the musician who sent it may delete it; another musician can\'t; the owner and admin still can; only leaders book or decline', async () => {
    await seedOffer(musicianOffer(A, 'gofM'));
    await assertFails(dbAs(B).doc(BP + '/gigOffers/gofM').delete(), 'another musician');
    await assertFails(dbAs(A).doc(BP + '/gigOffers/gofM').update({ status: 'declined', declinedBy: A.memberId, declinedAt: NOW }), 'the musician declining it');
    await assertSucceeds(dbAs(A).doc(BP + '/gigOffers/gofM').delete(), 'its sender');
    await seedOffer(musicianOffer(A, 'gofN'));
    await assertSucceeds(dbAs(ADMIN).doc(BP + '/gigOffers/gofN').delete(), 'an admin');
    await seedOffer(musicianOffer(B, 'gofO'));
    await assertFails(dbAs(A).doc(BP + '/gigOffers/gofO').delete(), 'a bandmate\'s offer');
    await assertSucceeds(dbAs(OWNER).doc(BP + '/gigOffers/gofO').delete(), 'the owner');
  });
});
