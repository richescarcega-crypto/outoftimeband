// Rules limits on what a band member writes — emulator tests.
// Run with: firebase emulators:exec --only firestore --project demo-oot-workspace "node --test test/rules-hardening.rules.test.mjs"
//
// Each refused write has a matching allowed write in the same group, shaped as the app writes it, so a refusal
// can't pass just because the setup is broken. Shortcuts a customer can't take: memberships, roster entries,
// messages and media are seeded with rules off, and the app's write shapes are written directly from the test
// (the suggestion and blackout shapes come from the app's own modules, js/oot-suggestions.js and js/oot-availability.js).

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
const SUGGESTIONS = require('../../js/oot-suggestions.js');
const AVAILABILITY = require('../../js/oot-availability.js');
const PAY_TERMS = require('../../js/oot-pay-terms.js');

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error('FIRESTORE_EMULATOR_HOST is not set. Run inside firebase emulators:exec so only the local emulator is used.');
}
if (!PROJECT_ID.startsWith('demo-')) throw new Error('Refusing to run: project id must start with demo- (emulator-only).');

let testEnv;
const NEON = BANDS.neon.bandId;
const OWNER = MEMBERS.nlOwner;
const ADMIN = MEMBERS.nlAdmin;
const A = MEMBERS.nlMemberA;
const B = MEMBERS.nlMemberB;
const B_PATH = 'bands/' + NEON;
const PAIR = [A.memberId, B.memberId].sort().join('__');
const long = (n, ch = 'x') => ch.repeat(n);

// compat FieldValue from the same (ESM) firebase instance the test contexts use
let FV = null;
async function fieldValue() {
  if (!FV) {
    const fb = (await import('firebase/compat/app')).default;
    await import('firebase/compat/firestore');
    FV = fb.firestore.FieldValue;
  }
  return FV;
}
function dbAs(member) { return testEnv.authenticatedContext(member.uid).firestore(); }
async function seedDoc(p, data) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(p).set(data); });
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: fs.readFileSync(process.env.OOT_RULES_FILE || path.join(__dirname, '..', 'firestore.rules'), 'utf8') }
  });
});
beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const b of Object.values(BANDS)) await db.doc(paths.band(b.bandId)).set({ bandId: b.bandId, name: b.name, ownerUid: b.ownerUid });
    for (const m of Object.values(MEMBERS)) {
      await db.doc(paths.membership(m.bandId, m.uid)).set({ uid: m.uid, memberId: m.memberId, role: m.role, status: m.status, displayName: m.displayName });
      await db.doc(B_PATH.replace(NEON, m.bandId) + '/members/' + m.memberId).set({
        name: m.displayName, inst: '', color: '#4a9eff', status: m.status, order: 0, role: m.role, uid: m.uid
      });
    }
    await db.doc(B_PATH + '/messages/ms1').set({ who: B.memberId, to: 'band', txt: 'Soundcheck at six', ts: new Date(), seenBy: [] });
    await db.doc(B_PATH + '/dms/' + PAIR + '/messages/dm1').set({ who: B.memberId, to: A.memberId, txt: 'Bring the capo', ts: new Date(), seenBy: [] });
  });
});
after(async () => { if (testEnv) await testEnv.cleanup(); });

// ── H1. Roster profiles ───────────────────────────────────────────────────────
describe('H1 roster profile values', () => {
  const mine = () => dbAs(A).doc(B_PATH + '/members/' + A.memberId);

  test('H1.1 a musician saves their own name, instrument and initials (Mates ⋮ → Edit, as the app writes)', async () => {
    await assertSucceeds(mine().update({ name: 'Blake Rivers', inst: 'Pedal steel', av: 'BR' }));
    await assertSucceeds(mine().update({ portraitAssetId: 'mk2abc12def345' }));
    await assertSucceeds(mine().update({ color: '#06d6a0' }));
    // Account removal blanks the portrait and initials.
    await assertSucceeds(mine().set({ portraitAssetId: '', av: '' }, { merge: true }));
  });

  test('H1.2 over-long or wrong-type values are refused on your own profile', async () => {
    await assertSucceeds(mine().update({ name: long(60) }));
    await assertFails(mine().update({ name: long(61) }));
    await assertFails(mine().update({ name: 42 }));
    await assertFails(mine().update({ inst: long(61) }));
    await assertFails(mine().update({ av: 'ABCDE' }));
    await assertFails(mine().update({ color: 'red' }));
    await assertFails(mine().update({ color: '#12345' + long(500, 'a') }));
    await assertFails(mine().update({ portraitAssetId: long(129) }));
  });

  test('H1.3 the same limits apply when a leader edits a mate or adds a sample mate', async () => {
    const own = dbAs(OWNER);
    await assertSucceeds(own.doc(B_PATH + '/members/' + B.memberId).update({ name: 'Casey Moon', inst: 'Keys', av: 'CM' }));
    await assertFails(own.doc(B_PATH + '/members/' + B.memberId).update({ name: long(61) }));
    await assertSucceeds(own.doc(B_PATH + '/members/sample-1').set({ name: 'Sam Sample', inst: 'Bass', color: '#06d6a0', status: 'active', order: 101, sample: true }));
    await assertFails(own.doc(B_PATH + '/members/sample-2').set({ name: 'Sam Sample', inst: long(61), color: '#06d6a0', status: 'active', order: 102, sample: true }));
    await assertFails(own.doc(B_PATH + '/members/sample-3').set({ name: 'Sam Sample', inst: 'Bass', color: 'url(x)', status: 'active', order: 103, sample: true }));
  });

  test('H1.4 an older over-long value already stored does not block changing something else', async () => {
    await seedDoc(B_PATH + '/members/' + B.memberId, { name: long(80), inst: '', color: 'teal', status: 'active', order: 0, role: 'member', uid: B.uid });
    await assertSucceeds(dbAs(OWNER).doc(B_PATH + '/members/' + B.memberId).update({ order: 5 }));
    await assertSucceeds(dbAs(B).doc(B_PATH + '/members/' + B.memberId).update({ inst: 'Drums' }));
  });
});

// ── H2. Reactions ─────────────────────────────────────────────────────────────
describe('H2 reactions: each musician changes only their own', () => {
  const rx = (m, p = '/reactions/ms1') => dbAs(m).doc(B_PATH + p);

  test('H2.1 react and un-react (toggleReaction writes the whole map); a bandmate adds theirs', async () => {
    await assertSucceeds(rx(A).set({ '👍': [A.memberId] }));
    await assertSucceeds(rx(B).set({ '👍': [A.memberId, B.memberId], '🔥': [B.memberId] }));
    await assertSucceeds(rx(A).set({ '👍': [B.memberId], '🔥': [B.memberId] }));
    await assertSucceeds(rx(B).set({ '🔥': [B.memberId] }));
    await assertSucceeds(rx(B).set({}));
  });

  test('H2.2 nobody adds, removes or rewrites someone else\'s reaction', async () => {
    await assertFails(rx(A).set({ '👍': [B.memberId] }));
    await assertSucceeds(rx(B).set({ '👍': [B.memberId] }));
    await assertFails(rx(A).set({ '👍': [] }));
    await assertFails(rx(A).set({ '👍': [A.memberId] }));
    await assertFails(rx(A).set({ '👍': [B.memberId, A.memberId], '❤️': [B.memberId] }));
  });

  test('H2.3 only the app\'s emoji are new keys; lists stay small; a message must exist', async () => {
    await assertFails(rx(A).set({ '💾': [A.memberId] }));
    await assertFails(rx(A).set({ [long(100)]: [A.memberId] }));
    await assertFails(rx(A).set({ '👍': A.memberId }));
    await assertFails(rx(A).set({ '👍': Array(201).fill(A.memberId) }));
    await assertFails(rx(A, '/reactions/no-such-message').set({ '👍': [A.memberId] }));
  });

  test('H2.4 a document copied from the original app (same six emoji) toggles as usual; any other key stays as it is', async () => {
    await seedDoc(B_PATH + '/reactions/ms1', { '🎸': [B.memberId, 'r968-2'], '🎉': [B.memberId] });
    await assertSucceeds(rx(A).set({ '🎸': [B.memberId, 'r968-2', A.memberId], '🎉': [B.memberId] }));
    await assertSucceeds(rx(A).set({ '🎸': [B.memberId, 'r968-2'], '🎉': [B.memberId] }));
    await assertFails(rx(A).set({ '🎸': [B.memberId] , '🎉': [B.memberId] }));
    await assertFails(rx(A).set({ '🎸': [B.memberId, 'r968-2'], '🎉': [B.memberId, A.memberId] }));
    await assertFails(rx(A).set({ '🎸': [B.memberId, 'r968-2'] }));
  });

  test('H2.5 reactions go with their message, not before', async () => {
    await assertSucceeds(rx(A).set({ '👍': [A.memberId] }));
    await assertFails(rx(A).delete());
    // The sender deletes the message and its reactions in one batch (deleteChatMessage / delete selected).
    const db = dbAs(B);
    const batch = db.batch();
    batch.delete(db.doc(B_PATH + '/messages/ms1'));
    batch.delete(db.doc(B_PATH + '/reactions/ms1'));
    await assertSucceeds(batch.commit());
  });

  test('H2.5b deleting many of your own messages at once takes their reactions with them (Select → Delete)', async () => {
    const ids = Array.from({ length: 40 }, (_, i) => 'mine' + i);
    for (const id of ids) {
      await seedDoc(B_PATH + '/messages/' + id, { who: B.memberId, to: 'band', txt: 'note ' + id, ts: new Date(), seenBy: [] });
      await seedDoc(B_PATH + '/reactions/' + id, { '👍': [A.memberId] });
    }
    const db = dbAs(B);
    const batch = db.batch();
    for (const id of ids) { batch.delete(db.doc(B_PATH + '/messages/' + id)); batch.delete(db.doc(B_PATH + '/reactions/' + id)); }
    await assertSucceeds(batch.commit());
  });

  test('H2.6 direct-message reactions: the two in the thread, each their own', async () => {
    const p = '/dms/' + PAIR + '/reactions/dm1';
    await assertSucceeds(rx(A, p).set({ '❤️': [A.memberId] }));
    await assertFails(rx(A, p).set({ '❤️': [A.memberId, B.memberId] }));
    await assertFails(rx(OWNER, p).set({ '❤️': [A.memberId, OWNER.memberId] }));
    await assertSucceeds(rx(B, p).set({ '❤️': [A.memberId, B.memberId] }));
  });
});

// ── H3. Read receipts ─────────────────────────────────────────────────────────
describe('H3 seenBy: each reader adds only their own id', () => {
  test('H3.1 band chat', async () => {
    const msg = (m) => dbAs(m).doc(B_PATH + '/messages/ms1');
    const F = await fieldValue();
    // The app writes FieldValue.arrayUnion(ME) (_markThreadSeen).
    await assertSucceeds(msg(A).update({ seenBy: F.arrayUnion(A.memberId) }));
    await assertSucceeds(msg(OWNER).update({ seenBy: [A.memberId, OWNER.memberId] }));
    await assertFails(msg(ADMIN).update({ seenBy: [ADMIN.memberId] }));
    await assertFails(msg(ADMIN).update({ seenBy: [A.memberId, OWNER.memberId, ADMIN.memberId, B.memberId] }));
    await assertFails(msg(ADMIN).update({ seenBy: [A.memberId, OWNER.memberId, B.memberId] }));
    await assertFails(msg(ADMIN).update({ seenBy: [A.memberId, OWNER.memberId], txt: 'changed' }));
    await assertSucceeds(msg(ADMIN).update({ seenBy: [A.memberId, OWNER.memberId, ADMIN.memberId] }));
  });

  test('H3.2 direct messages', async () => {
    const dm = (m) => dbAs(m).doc(B_PATH + '/dms/' + PAIR + '/messages/dm1');
    await assertFails(dm(A).update({ seenBy: [B.memberId] }));
    await assertFails(dm(A).update({ seenBy: [A.memberId, B.memberId] }));
    await assertSucceeds(dm(A).update({ seenBy: (await fieldValue()).arrayUnion(A.memberId) }));
  });
});

// ── H4. Text lengths on songs, agendas, suggestions, dates and unavailability ────────────────
describe('H4 text length limits', () => {
  test('H4.1 song library and song details', async () => {
    const lib = (id) => dbAs(A).doc(B_PATH + '/library/' + id);
    const song = { id: 1700000000001, title: 'Harbor Static', artist: 'The Neon Lanterns', key: 'A', bpm: 120, dur: '4:05', addedBy: A.memberId };
    await assertSucceeds(lib('1700000000001').set(song));
    await assertSucceeds(lib('1700000000001').set({ ...song, title: long(200), artist: long(200), notes: long(10000) }));
    await assertFails(lib('1700000000002').set({ ...song, title: long(201) }));
    await assertFails(lib('1700000000002').set({ ...song, artist: long(201) }));
    await assertFails(lib('1700000000002').set({ ...song, notes: long(10001) }));
    const det = dbAs(A).doc(B_PATH + '/songdetails/1700000000001');
    await assertSucceeds(det.set({ keys: false, key: 'A', bpm: 120, vocal: '', dur: '4:05', yt: '', lyrics: '', discog: '', practice: '', notes: 'Watch the bridge' }));
    await assertFails(det.set({ notes: long(10001) }, { merge: true }));
    // An older long note already stored doesn't block a key change.
    await seedDoc(B_PATH + '/songdetails/1700000000003', { key: 'E', notes: long(12000) });
    await assertSucceeds(dbAs(A).doc(B_PATH + '/songdetails/1700000000003').set({ key: 'F' }, { merge: true }));
  });

  test('H4.2 rehearsal agendas', async () => {
    const ag = dbAs(A).doc(B_PATH + '/agendas/reh-1');
    await assertSucceeds(ag.set({ songs: ['Harbor Static'], notes: 'Run the ending twice', startTime: '', endTime: '', focus: '' }));
    await assertFails(ag.set({ songs: [], notes: long(10001), startTime: '', endTime: '', focus: '' }));
  });

  test('H4.3 song suggestions (through js/oot-suggestions.js suggest)', async () => {
    const db = dbAs(A);
    await assertSucceeds(SUGGESTIONS.suggest(db, NEON, { title: 'Lantern Light', artist: 'The Neon Lanterns', note: 'Listen to the ending', by: A.memberId, byName: 'Blake' }));
    const ref = db.collection(B_PATH + '/suggestions');
    const base = { title: 'Lantern Light', note: '', ref: '', by: A.memberId, byName: 'Blake', createdAt: Date.now(), yes: [A.memberId], no: [], status: 'open' };
    await assertSucceeds(ref.doc().set({ ...base, artist: long(200), note: long(4000) }));
    await assertFails(ref.doc().set({ ...base, artist: long(201) }));
    await assertFails(ref.doc().set({ ...base, artist: '', note: long(4001) }));
  });

  test('H4.4 important dates', async () => {
    const d = dbAs(A).doc(B_PATH + '/importantDates/id1');
    const row = { title: 'Studio day', date: '2027-02-03', recurring: false, allDay: true, startTime: '', endTime: '', note: 'Bring the good cables', color: '#c47dff' };
    await assertSucceeds(d.set(row, { merge: true }));
    await assertFails(d.set({ ...row, note: long(10001) }, { merge: true }));
  });

  test('H4.5 unavailability (through js/oot-availability.js buildEntries)', async () => {
    const make = (note) => AVAILABILITY.buildEntries({ ids: ['bo1'], dates: ['2027-03-04'], scope: 'member', member: { id: A.memberId, name: 'Blake Rivers' },
      startTime: '', endTime: '', note, me: A.memberId, myName: 'Blake Rivers', now: 1800000000000 })[0];
    const ref = dbAs(A).doc(B_PATH + '/events/bo1');
    await assertSucceeds(ref.set(make('Out of town')));
    await assertFails(ref.set(make(long(4001))));
    await assertFails(ref.set({ ...make('Away'), title: long(201) }));
  });
});

// ── H5. Removing stored image data ─────────────────────────────────────────────
describe('H5 mediaData: the band owner may delete it', () => {
  test('H5.1 owner deletes; nobody else deletes; nobody changes it', async () => {
    await seedDoc(B_PATH + '/media/a1', { kind: 'portrait', mime: 'image/jpeg', uploadedBy: A.memberId, rights: true, parts: 1 });
    await seedDoc(B_PATH + '/mediaData/a1__0', { assetId: 'a1', part: 0, data: 'abc', mime: 'image/jpeg', createdBy: A.memberId });
    await assertFails(dbAs(A).doc(B_PATH + '/mediaData/a1__0').delete());
    await assertFails(dbAs(ADMIN).doc(B_PATH + '/mediaData/a1__0').delete());
    await assertFails(dbAs(OWNER).doc(B_PATH + '/mediaData/a1__0').update({ data: 'xyz' }));
    await assertSucceeds(dbAs(OWNER).doc(B_PATH + '/mediaData/a1__0').delete());
  });
});

// ── H6. Images shared in chat ──────────────────────────────────────────────────
describe('H6 chat image size', () => {
  test('H6.1 an image data URL up to 1,000,000 characters is sent; larger or not text is refused', async () => {
    const col = dbAs(A).collection(B_PATH + '/messages');
    const F = await fieldValue();
    const msg = (image) => ({ who: A.memberId, to: 'band', txt: '📢 The Pier — Fri', image, imageKind: 'flyer', time: '8:00 PM', day: 'Fri, Mar 5', ts: F.serverTimestamp() });
    const url = (n) => 'data:image/jpeg;base64,' + long(n - 23, 'A');
    await assertSucceeds(col.add(msg(url(950000))));
    await assertSucceeds(col.add(msg(url(1000000))));
    await assertFails(col.add(msg(url(1000001))));
    await assertFails(col.add(msg(['not', 'text'])));
  });
});

// ── H7. PAY-TERMS (Dec 24): payment terms and each player's own pay line ─────────
describe('H7 payment terms are owners\' and admins\' only; a player reads only their own pay line', () => {
  const GP = (id) => B_PATH + '/gigPrivate/' + id, GD = (id) => B_PATH + '/gigdetails/' + id, LINE = (g, m) => B_PATH + '/gigPay/' + g + '_' + m;
  // The shape the app saves (js/oot-pay-terms.js normalize): $900 flat, $200 deposit, night of, cash, Blake's line $180.
  const terms = () => PAY_TERMS.normalize({ fee: 'flat', cents: 90000, depCents: 20000, depDue: '2027-01-02', bal: 'night', how: 'cash', collects: OWNER.memberId,
    notes: 'Meal included', showOwn: true, own: { [A.memberId]: 18000 } });
  const line = () => PAY_TERMS.lineDocs('g1', terms())[A.memberId];

  // PAY-OPEN-SETTING (Dec 24): the terms have their own record, gigTerms/{gigId} { terms }; gigPrivate keeps the contact.
  const GT = (id) => B_PATH + '/gigTerms/' + id;
  test('H7.1 owners and admins save, read and remove terms; the shape is checked', async () => {
    await assertSucceeds(dbAs(OWNER).doc(GT('g1')).set({ terms: terms() }));
    await assertSucceeds(dbAs(ADMIN).doc(GT('g1')).set({ terms: Object.assign(terms(), { done: true }) }));
    await assertSucceeds(dbAs(ADMIN).doc(GT('g1')).get());
    await assertSucceeds(dbAs(OWNER).collection(B_PATH + '/gigTerms').get(), 'leaders list them (the calendar)');
    await assertSucceeds(dbAs(OWNER).doc(GT('g2')).set({ terms: terms() }), 'a new gig');
    await assertSucceeds(dbAs(OWNER).doc(GT('g2')).delete(), 'Remove payment terms');
    // Bad shapes are refused.
    await assertFails(dbAs(OWNER).doc(GT('g1')).set({ terms: 'nine hundred' }), 'not a map');
    await assertFails(dbAs(OWNER).doc(GT('g1')).set({ terms: Object.assign(terms(), { fee: 'barter' }) }), 'unknown fee type');
    await assertFails(dbAs(OWNER).doc(GT('g1')).set({ terms: Object.assign(terms(), { cents: '900' }) }), 'amount not whole cents');
    await assertFails(dbAs(OWNER).doc(GT('g1')).set({ terms: Object.assign(terms(), { notes: long(501) }) }), 'notes over 500');
    await assertSucceeds(dbAs(OWNER).doc(GT('g1')).set({ terms: Object.assign(terms(), { notes: long(500) }) }), 'notes at 500');
    await assertFails(dbAs(OWNER).doc(GT('g1')).set({ terms: Object.assign(terms(), { secret: 1 }) }), 'unknown key');
    await assertFails(dbAs(OWNER).doc(GT('g1')).set({ terms: terms(), contact: 'Dee' }), 'terms only: the contact never goes here');
    // gigPrivate: the contact; new terms are refused there; terms saved before can be kept or removed (moved).
    await assertSucceeds(dbAs(OWNER).doc(GP('g1')).set({ contact: 'Dee 555-0199' }));
    await assertFails(dbAs(OWNER).doc(GP('g1')).set({ contact: 'Dee 555-0199', terms: terms() }), 'no new terms beside the contact');
    await seedDoc(GP('g3'), { contact: 'Joe', terms: terms() });
    await assertSucceeds(dbAs(OWNER).doc(GP('g3')).set({ contact: 'Joe 555-0100', terms: terms() }), 'old terms kept as they are');
    await assertFails(dbAs(OWNER).doc(GP('g3')).set({ contact: 'Joe', terms: Object.assign(terms(), { cents: 1 }) }), 'but not changed');
    await assertSucceeds(dbAs(OWNER).doc(GP('g3')).set({ contact: 'Joe' }), 'removed (moved to gigTerms)');
  });

  test('H7.2 members and subs can\'t read or write terms (the band\'s money is private); terms never go on the band-wide gig record', async () => {
    await seedDoc(GT('g1'), { terms: terms() });
    await seedDoc(GP('g1'), { contact: 'Dee' });
    for (const who of [A, B, MEMBERS.nlGuest]) {
      await assertFails(dbAs(who).doc(GT('g1')).get(), who.displayName + ' reads no terms');
      await assertFails(dbAs(who).collection(B_PATH + '/gigTerms').get(), 'nor as a list');
      await assertFails(dbAs(who).doc(GP('g1')).get(), who.displayName + ' reads no contact');
      await assertFails(dbAs(who).doc(GT('g1')).set({ terms: terms() }), who.displayName + ' writes no terms');
    }
    await assertSucceeds(dbAs(OWNER).doc(GD('g1')).set({ venue: 'The Anchor' }));
    await assertFails(dbAs(OWNER).doc(GD('g1')).set({ venue: 'The Anchor', terms: terms() }), 'not on gigdetails, which every bandmate reads');
    await assertFails(dbAs(OWNER).doc(GD('g1')).set({ terms: terms() }, { merge: true }), 'nor merged onto it');
  });

  test('H7.3 a player reads only their own pay line; leaders write them', async () => {
    await assertSucceeds(dbAs(OWNER).doc(LINE('g1', A.memberId)).set(line()));
    await assertSucceeds(dbAs(A).doc(LINE('g1', A.memberId)).get(), 'Blake reads his own');
    await assertSucceeds(dbAs(A).collection(B_PATH + '/gigPay').where('to', '==', A.memberId).get(), 'his own, as the app asks');
    assert.equal((await dbAs(A).doc(LINE('g1', A.memberId)).get()).data().cents, 18000);
    await assertFails(dbAs(B).doc(LINE('g1', A.memberId)).get(), 'Casey can\'t read Blake\'s');
    await assertFails(dbAs(B).collection(B_PATH + '/gigPay').get(), 'nor list everyone\'s');
    await assertFails(dbAs(MEMBERS.nlGuest).doc(LINE('g1', A.memberId)).get(), 'nor a sub');
    await assertSucceeds(dbAs(ADMIN).collection(B_PATH + '/gigPay').where('gigId', '==', 'g1').get(), 'leaders list a gig\'s lines');
    await assertFails(dbAs(A).doc(LINE('g1', A.memberId)).set(Object.assign(line(), { cents: 99900 })), 'a player can\'t change their own');
    await assertFails(dbAs(A).doc(LINE('g1', A.memberId)).delete());
    await assertFails(dbAs(OWNER).doc(LINE('g1', B.memberId)).set(line()), 'the id must be the gig and the player');
    await assertFails(dbAs(OWNER).doc(LINE('g1', A.memberId)).set(Object.assign(line(), { gross: 90000 })), 'no fee or gross on a line');
    await assertFails(dbAs(OWNER).doc(LINE('g1', A.memberId)).set(Object.assign(line(), { cents: 180.5 })), 'whole cents');
    await assertSucceeds(dbAs(OWNER).doc(LINE('g1', A.memberId)).delete());
  });
});
