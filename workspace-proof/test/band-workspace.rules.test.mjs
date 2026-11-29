// Private band workspace proof — emulator tests.
// Run with: npm run test:rules   (starts a local Firestore emulator, project demo-oot-workspace)
//
// Every "cannot" test has a matching "can" control in the same group, so a denial
// can't pass just because the setup is broken.

import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails
} from '@firebase/rules-unit-testing';
import { PROJECT_ID, BANDS, MEMBERS, SETLISTS, SONG_ID, NOTES } from './fixtures.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const ACCESS = require('../../js/oot-band-access.js');
const { paths } = ACCESS;

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error('FIRESTORE_EMULATOR_HOST is not set. Run via `npm run test:rules` so only the local emulator is used.');
}
if (!PROJECT_ID.startsWith('demo-')) {
  throw new Error('Refusing to run: project id must start with demo- (emulator-only).');
}

let testEnv;

function dbAs(member) {
  return testEnv.authenticatedContext(member.uid).firestore();
}
function dbSignedOut() {
  return testEnv.unauthenticatedContext().firestore();
}
function openAs(member, bandId) {
  return ACCESS.openBand(dbAs(member), { bandId: bandId || member.bandId, uid: member.uid });
}

async function seed() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const b of Object.values(BANDS)) {
      await db.doc(paths.band(b.bandId)).set({ bandId: b.bandId, name: b.name, ownerUid: b.ownerUid });
    }
    for (const m of Object.values(MEMBERS)) {
      await db.doc(paths.membership(m.bandId, m.uid)).set({
        uid: m.uid, memberId: m.memberId, role: m.role, status: m.status, displayName: m.displayName
      });
    }
    await db.doc(paths.setlist(BANDS.neon.bandId, SETLISTS.neon.id)).set(SETLISTS.neon);
    await db.doc(paths.setlist(BANDS.velvet.bandId, SETLISTS.velvet.id)).set(SETLISTS.velvet);
  });
}

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      // OOT_RULES_FILE lets a mutation check run the same tests against a weakened copy.
      rules: fs.readFileSync(process.env.OOT_RULES_FILE || path.join(__dirname, '..', 'firestore.rules'), 'utf8')
    }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await seed();
});

after(async () => {
  if (testEnv) await testEnv.cleanup();
});

const NEON = BANDS.neon.bandId;
const VELVET = BANDS.velvet.bandId;
const A = MEMBERS.nlMemberA;
const B = MEMBERS.nlMemberB;

// ── 1. A musician can open their own band's setlist ─────────────────────────
describe('R1 own band setlist', () => {
  test('R1.1 member opens their band through the module and reads its setlist', async () => {
    const band = await openAs(A);
    assert.equal(band.bandId, NEON);
    assert.equal(band.role, 'member');
    const sl = await band.setlists.get(SETLISTS.neon.id);
    assert.equal(sl.name, 'Friday at the Pier');
    assert.equal(sl.songs.length, 2);
  });

  test('R1.2 member lists all of their band\'s setlists', async () => {
    const band = await openAs(A);
    const rows = await band.setlists.list();
    assert.deepEqual(rows.map((r) => r.id), [SETLISTS.neon.id]);
  });

  test('R1.3 live listener delivers the setlist', async () => {
    const band = await openAs(A);
    const rows = await new Promise((resolve, reject) => {
      const unsub = band.setlists.listen((r) => { unsub(); resolve(r); }, reject);
    });
    assert.equal(rows[0].name, 'Friday at the Pier');
  });

  test('R1.4 guest can read but not change the setlist', async () => {
    const guest = await openAs(MEMBERS.nlGuest);
    assert.equal((await guest.setlists.get(SETLISTS.neon.id)).name, 'Friday at the Pier');
    assert.equal(guest.can('setlist.update'), false);
    const db = dbAs(MEMBERS.nlGuest);
    await assertFails(db.doc(paths.setlist(NEON, SETLISTS.neon.id)).set({ ...SETLISTS.neon, name: 'Guest rename' }));
  });

  test('R1.5 removed member is refused by the module and by the rules', async () => {
    await assert.rejects(openAs(MEMBERS.nlRemoved), (e) => e.code === 'membership-inactive');
    await assertFails(dbAs(MEMBERS.nlRemoved).doc(paths.setlist(NEON, SETLISTS.neon.id)).get());
  });
});

// ── 2. That musician cannot read or change another band's setlist ───────────
describe('R2 other band setlist', () => {
  const otherSet = () => dbAs(A).doc(paths.setlist(VELVET, SETLISTS.velvet.id));

  test('R2.0 control: Velvet Static\'s own member can read it', async () => {
    await assertSucceeds(dbAs(MEMBERS.vsMember).doc(paths.setlist(VELVET, SETLISTS.velvet.id)).get());
  });

  test('R2.1 module refuses to open a band the musician is not in', async () => {
    await assert.rejects(openAs(A, VELVET), (e) => e.code === 'not-a-member');
  });

  test('R2.2 cannot read the other band\'s setlist', async () => {
    await assertFails(otherSet().get());
  });

  test('R2.3 cannot list the other band\'s setlists', async () => {
    await assertFails(dbAs(A).collection(paths.setlists(VELVET)).get());
  });

  test('R2.4 cannot edit the other band\'s setlist', async () => {
    await assertFails(otherSet().set({ ...SETLISTS.velvet, name: 'Hijacked' }));
    await assertFails(otherSet().update({ name: 'Hijacked' }));
  });

  test('R2.5 cannot delete the other band\'s setlist', async () => {
    await assertFails(otherSet().delete());
  });

  test('R2.6 cannot add a setlist to the other band', async () => {
    await assertFails(dbAs(A).doc(paths.setlist(VELVET, 'planted')).set({
      name: 'Planted', songs: [], createdBy: A.memberId, created: 1
    }));
  });

  test('R2.7 cannot read the other band\'s profile or roster', async () => {
    await assertFails(dbAs(A).doc(paths.band(VELVET)).get());
    await assertFails(dbAs(A).collection(paths.band(VELVET) + '/memberships').get());
  });

  test('R2.8 other band\'s setlist is unchanged after all attempts', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const snap = await ctx.firestore().doc(paths.setlist(VELVET, SETLISTS.velvet.id)).get();
      assert.equal(snap.data().name, 'Spring Showcase');
    });
  });
});

// ── 3. Shared setlist, private personal notes ───────────────────────────────
describe('R3 shared setlist, private notes', () => {
  test('R3.1 member A edits the setlist and member B sees the change', async () => {
    const a = await openAs(A);
    const sl = await a.setlists.get(SETLISTS.neon.id);
    sl.songs.push({ id: 's3', t: 'Midnight Ferry', d: '3:55', k: 'G', n: '', libId: 103 });
    await a.setlists.save(sl);

    const b = await openAs(B);
    const seen = await b.setlists.get(SETLISTS.neon.id);
    assert.deepEqual(seen.songs.map((s) => s.t), ['Lantern Light', 'Harbor Static', 'Midnight Ferry']);
    assert.equal(seen.updatedBy, A.memberId);
    assert.equal(seen.createdBy, 'nl1', 'creator is preserved on edit');
  });

  test('R3.2 member B creates a setlist and member A can open it', async () => {
    const b = await openAs(B);
    const saved = await b.setlists.save({ name: 'Wedding — Sat', songs: [] });
    assert.equal(saved.createdBy, B.memberId);
    const a = await openAs(A);
    assert.equal((await a.setlists.get(saved.id)).name, 'Wedding — Sat');
  });

  test('R3.3 each member reads back their own note', async () => {
    const a = await openAs(A);
    const b = await openAs(B);
    await a.notes.save(SONG_ID, NOTES.memberA);
    await b.notes.save(SONG_ID, NOTES.memberB);
    assert.equal(await a.notes.get(SONG_ID), NOTES.memberA);
    assert.equal(await b.notes.get(SONG_ID), NOTES.memberB);
  });

  test('R3.4 member B cannot read member A\'s note', async () => {
    await (await openAs(A)).notes.save(SONG_ID, NOTES.memberA);
    await assertFails(dbAs(B).doc(paths.songNote(NEON, A.memberId, SONG_ID)).get());
    await assertFails(dbAs(B).collection(paths.songNotes(NEON, A.memberId)).get());
  });

  test('R3.5 member B cannot write or delete member A\'s note', async () => {
    await (await openAs(A)).notes.save(SONG_ID, NOTES.memberA);
    const ref = dbAs(B).doc(paths.songNote(NEON, A.memberId, SONG_ID));
    await assertFails(ref.set({ text: 'overwritten', updatedAt: 1 }));
    await assertFails(ref.delete());
    assert.equal(await (await openAs(A)).notes.get(SONG_ID), NOTES.memberA);
  });

  test('R3.6 band owner and admin also cannot read a member\'s personal note', async () => {
    await (await openAs(A)).notes.save(SONG_ID, NOTES.memberA);
    await assertFails(dbAs(MEMBERS.nlOwner).doc(paths.songNote(NEON, A.memberId, SONG_ID)).get());
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(paths.songNote(NEON, A.memberId, SONG_ID)).get());
  });

  test('R3.7 a member of another band cannot read the note', async () => {
    await (await openAs(A)).notes.save(SONG_ID, NOTES.memberA);
    await assertFails(dbAs(MEMBERS.vsMember).doc(paths.songNote(NEON, A.memberId, SONG_ID)).get());
  });

  test('R3.8 member can delete only setlists they created; admin can delete any', async () => {
    const b = await openAs(B);
    const mine = await b.setlists.save({ name: 'B scratch list', songs: [] });
    await assertFails(dbAs(B).doc(paths.setlist(NEON, SETLISTS.neon.id)).delete());
    await assertSucceeds(dbAs(B).doc(paths.setlist(NEON, mine.id)).delete());
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(paths.setlist(NEON, SETLISTS.neon.id)).delete());
  });

  test('R3.9 member cannot rewrite a setlist\'s creator', async () => {
    await assertFails(dbAs(A).doc(paths.setlist(NEON, SETLISTS.neon.id)).set({ ...SETLISTS.neon, createdBy: A.memberId }));
  });
});

// ── 4. Signed-out visitor has no access; no self-promotion to owner ─────────
describe('R4 signed-out visitor and owner protection', () => {
  test('R4.1 signed-out visitor cannot read a band, roster, setlist or note', async () => {
    await (await openAs(A)).notes.save(SONG_ID, NOTES.memberA);
    const db = dbSignedOut();
    await assertFails(db.doc(paths.band(NEON)).get());
    await assertFails(db.collection(paths.band(NEON) + '/memberships').get());
    await assertFails(db.doc(paths.membership(NEON, A.uid)).get());
    await assertFails(db.doc(paths.setlist(NEON, SETLISTS.neon.id)).get());
    await assertFails(db.collection(paths.setlists(NEON)).get());
    await assertFails(db.doc(paths.songNote(NEON, A.memberId, SONG_ID)).get());
  });

  test('R4.2 signed-out visitor cannot create, change or delete anything', async () => {
    const db = dbSignedOut();
    await assertFails(db.doc(paths.setlist(NEON, 'planted')).set({ name: 'x', songs: [], createdBy: 'nl1' }));
    await assertFails(db.doc(paths.setlist(NEON, SETLISTS.neon.id)).update({ name: 'x' }));
    await assertFails(db.doc(paths.setlist(NEON, SETLISTS.neon.id)).delete());
    await assertFails(db.doc(paths.membership(NEON, 'uid-stranger')).set({ uid: 'uid-stranger', memberId: 'x', role: 'owner', status: 'active' }));
    await assertFails(db.doc(paths.band('new-band')).set({ name: 'x', ownerUid: 'uid-stranger' }));
  });

  test('R4.3 module refuses to open a band without a signed-in user', async () => {
    await assert.rejects(ACCESS.openBand(dbSignedOut(), { bandId: NEON, uid: '' }), (e) => e.code === 'not-signed-in');
  });

  test('R4.4 member cannot make themselves owner (or admin) of their membership', async () => {
    const ref = dbAs(A).doc(paths.membership(NEON, A.uid));
    await assertSucceeds(ref.get()); // control: can read own membership
    await assertFails(ref.update({ role: 'owner' }));
    await assertFails(ref.update({ role: 'admin' }));
    await assertFails(ref.set({ uid: A.uid, memberId: A.memberId, role: 'owner', status: 'active', displayName: A.displayName }));
  });

  test('R4.5 member cannot take the band\'s ownerUid', async () => {
    await assertFails(dbAs(A).doc(paths.band(NEON)).update({ ownerUid: A.uid }));
  });

  test('R4.6 member cannot add themselves as owner of another band', async () => {
    await assertFails(dbAs(A).doc(paths.membership(VELVET, A.uid)).set({
      uid: A.uid, memberId: 'vs9', role: 'owner', status: 'active', displayName: A.displayName
    }));
  });

  test('R4.7 admin cannot make themselves or anyone else owner, or demote the owner', async () => {
    const admin = dbAs(MEMBERS.nlAdmin);
    await assertFails(admin.doc(paths.membership(NEON, MEMBERS.nlAdmin.uid)).update({ role: 'owner' }));
    await assertFails(admin.doc(paths.membership(NEON, A.uid)).update({ role: 'owner' }));
    await assertFails(admin.doc(paths.membership(NEON, MEMBERS.nlOwner.uid)).update({ role: 'member' }));
    await assertFails(admin.doc(paths.band(NEON)).update({ ownerUid: MEMBERS.nlAdmin.uid }));
  });

  test('R4.8 control: admin can change another member to guest; owner can rename the band', async () => {
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(paths.membership(NEON, B.uid)).update({ role: 'guest' }));
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(paths.band(NEON)).update({ name: 'The Neon Lanterns (Live)' }));
  });

  test('R4.9 member cannot change roles of other members', async () => {
    await assertFails(dbAs(A).doc(paths.membership(NEON, B.uid)).update({ role: 'guest' }));
  });
});

// ── 5. Band gigs: same record id in two bands stays separate ───────────────
describe('R5 band gigs', () => {
  const GIG = 'gig-100';
  async function seedGigs() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(paths.event(NEON, GIG)).set({ id: GIG, type: 'gig', date: '2026-12-31', title: 'New Year Harbor Bash' });
      await db.doc(paths.gigDetail(NEON, GIG)).set({ venue: 'Harbor Room', city: 'Port Ellis' });
      await db.doc(paths.event(VELVET, GIG)).set({ id: GIG, type: 'gig', date: '2026-12-31', title: 'Copper Hall Countdown' });
      await db.doc(paths.gigDetail(VELVET, GIG)).set({ venue: 'Copper Hall', city: 'Mill Valley' });
    });
  }

  test('R5.1 each band reads its own gig with the shared record id through the module', async () => {
    await seedGigs();
    const read = async (member) => {
      const band = await openAs(member);
      return new Promise((resolve, reject) => {
        const unsub = band.gigs.listen((data) => { unsub(); resolve(data); }, reject);
      });
    };
    const a = await read(A);
    const v = await read(MEMBERS.vsMember);
    assert.deepEqual(a.events.map((e) => [e.id, e.title]), [[GIG, 'New Year Harbor Bash']]);
    assert.equal(a.details[GIG].venue, 'Harbor Room');
    assert.deepEqual(v.events.map((e) => [e.id, e.title]), [[GIG, 'Copper Hall Countdown']]);
    assert.equal(v.details[GIG].venue, 'Copper Hall');
  });

  test('R5.2 a musician cannot read or change the other band\'s gig or gig details', async () => {
    await seedGigs();
    const db = dbAs(A);
    await assertFails(db.doc(paths.event(VELVET, GIG)).get());
    await assertFails(db.collection(paths.events(VELVET)).get());
    await assertFails(db.doc(paths.gigDetail(VELVET, GIG)).get());
    await assertFails(db.doc(paths.event(VELVET, GIG)).set({ type: 'gig', date: '2026-12-31', title: 'Hijacked' }));
    await assertFails(db.doc(paths.gigDetail(VELVET, GIG)).set({ venue: 'Hijacked' }));
  });

  test('R5.3 signed-out visitor and guest limits; members can add gigs to their own band', async () => {
    await seedGigs();
    await assertFails(dbSignedOut().doc(paths.event(NEON, GIG)).get());
    await assertSucceeds(dbAs(MEMBERS.nlGuest).doc(paths.event(NEON, GIG)).get());
    await assertFails(dbAs(MEMBERS.nlGuest).doc(paths.event(NEON, 'gig-new')).set({ type: 'gig', date: '2027-01-01' }));
    await assertSucceeds(dbAs(A).doc(paths.event(NEON, 'gig-new')).set({ type: 'gig', date: '2027-01-01', title: 'New show' }));
    await assertFails(dbAs(A).doc(paths.event(NEON, GIG)).delete());
  });
});

// ── 6. Band calendar extras keyed by event id ──────────────────────────────
describe('R6 band agendas and gig debriefs', () => {
  test('R6.1 same event id in two bands: each band reads only its own agenda and debrief', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(paths.bandCollection(NEON, 'agendas') + '/gig-100').set({ notes: 'Neon agenda' });
      await db.doc(paths.bandCollection(VELVET, 'agendas') + '/gig-100').set({ notes: 'Velvet agenda' });
      await db.doc(paths.bandCollection(VELVET, 'gigdebriefs') + '/gig-100').set({ vibe: 'great' });
    });
    await assertSucceeds(dbAs(A).doc(paths.bandCollection(NEON, 'agendas') + '/gig-100').get());
    await assertFails(dbAs(A).doc(paths.bandCollection(VELVET, 'agendas') + '/gig-100').get());
    await assertFails(dbAs(A).doc(paths.bandCollection(VELVET, 'gigdebriefs') + '/gig-100').get());
    await assertFails(dbAs(A).doc(paths.bandCollection(VELVET, 'gigdebriefs') + '/gig-100').delete());
    await assertFails(dbSignedOut().doc(paths.bandCollection(NEON, 'agendas') + '/gig-100').get());
  });

  test('R6.2 only listed collections have band copies', () => {
    assert.throws(() => paths.bandCollection(NEON, 'announcements'), /Not a band-scoped collection/);
    assert.deepEqual(ACCESS.BAND_SCOPED_COLLECTIONS, ['setlists', 'events', 'gigdetails', 'gigdebriefs', 'agendas', 'library', 'songdetails', 'pay', 'contacts']);
  });
});

// ── 7. Band song library: same song id in two bands stays separate ─────────
describe('R7 band song library', () => {
  const SONG = '1700000000777';
  const lib = (b) => paths.bandCollection(b, 'library') + '/' + SONG;
  const det = (b) => paths.bandCollection(b, 'songdetails') + '/' + SONG;
  async function seedSongs() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(lib(NEON)).set({ id: Number(SONG), title: 'Lantern Light', artist: 'Neon' });
      await db.doc(det(NEON)).set({ key: 'E', bpm: 120 });
      await db.doc(lib(VELVET)).set({ id: Number(SONG), title: 'Copper Skyline', artist: 'Velvet' });
      await db.doc(det(VELVET)).set({ key: 'D', bpm: 96 });
    });
  }

  test('R7.1 each band reads its own song with the shared record id through the module', async () => {
    await seedSongs();
    const read = async (member) => {
      const band = await openAs(member);
      return new Promise((resolve, reject) => { const u = band.songs.listen((d) => { u(); resolve(d); }, reject); });
    };
    const a = await read(A);
    const v = await read(MEMBERS.vsMember);
    assert.deepEqual(a.songs.map((x) => [x.docId, x.data.title]), [[SONG, 'Lantern Light']]);
    assert.equal(a.details[SONG].bpm, 120);
    assert.deepEqual(v.songs.map((x) => [x.docId, x.data.title]), [[SONG, 'Copper Skyline']]);
    assert.equal(v.details[SONG].key, 'D');
  });

  test('R7.2 a musician cannot read, change or delete the other band\'s songs', async () => {
    await seedSongs();
    const db = dbAs(A);
    await assertFails(db.doc(lib(VELVET)).get());
    await assertFails(db.collection(paths.bandCollection(VELVET, 'library')).get());
    await assertFails(db.doc(det(VELVET)).get());
    await assertFails(db.doc(lib(VELVET)).set({ title: 'Hijacked' }));
    await assertFails(db.doc(det(VELVET)).set({ key: 'X' }));
    await assertFails(db.doc(lib(VELVET)).delete());
  });

  test('R7.3 members add and edit songs; only owners/admins delete; signed out has no access', async () => {
    await seedSongs();
    await assertSucceeds(dbAs(A).doc(paths.bandCollection(NEON, 'library') + '/1').set({ id: 1, title: 'New One' }));
    await assertFails(dbAs(A).doc(paths.bandCollection(NEON, 'library') + '/2').set({ id: 2, title: '' }));
    await assertSucceeds(dbAs(A).doc(det(NEON)).set({ key: 'F', bpm: 124 }));
    await assertFails(dbAs(A).doc(lib(NEON)).delete());
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(lib(NEON)).delete());
    await assertFails(dbAs(MEMBERS.nlGuest).doc(paths.bandCollection(NEON, 'library') + '/3').set({ id: 3, title: 'Guest' }));
    await assertFails(dbSignedOut().doc(lib(VELVET)).get());
  });
});

// ── 8. Chat: band thread, direct messages, roster ─────────────────────────
describe('R8 band chat and direct messages', () => {
  // compat FieldValue from the same (ESM) firebase instance the test contexts use
  let FieldValue = null;
  const FV = () => FieldValue;
  before(async () => {
    const fb = (await import('firebase/compat/app')).default;
    await import('firebase/compat/firestore');
    FieldValue = fb.firestore.FieldValue;
  });
  async function seedRoster() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const m of Object.values(MEMBERS)) {
        await db.doc(paths.rosterMember(m.bandId, m.memberId)).set({ name: m.displayName, status: m.status });
      }
    });
  }
  const send = (member, path, data) => dbAs(member).collection(path).add({ ...data, who: member.memberId, ts: FV().serverTimestamp() });

  test('R8.1 band chat: own band reads and posts as themselves; other band and signed-out denied', async () => {
    await seedRoster();
    await assertSucceeds(send(A, paths.bandMessages(NEON), { to: 'band', txt: 'hi band' }));
    await assertSucceeds(dbAs(B).collection(paths.bandMessages(NEON)).get());
    await assertFails(dbAs(MEMBERS.vsMember).collection(paths.bandMessages(NEON)).get());
    await assertFails(dbSignedOut().collection(paths.bandMessages(NEON)).get());
    await assertFails(send(MEMBERS.vsMember, paths.bandMessages(NEON), { to: 'band', txt: 'intruder' }));
    // spoofed sender
    await assertFails(dbAs(A).collection(paths.bandMessages(NEON)).add({ who: B.memberId, to: 'band', txt: 'spoof', ts: FV().serverTimestamp() }));
    // removed member
    await assertFails(dbAs(MEMBERS.nlRemoved).collection(paths.bandMessages(NEON)).get());
  });

  test('R8.2 direct messages: only the two participants can read; sender must be one of them', async () => {
    await seedRoster();
    const pair = ACCESS.dmPairId(A.memberId, B.memberId);
    const p = paths.dmMessages(NEON, pair);
    await assertSucceeds(send(A, p, { to: B.memberId, txt: 'private' }));
    await assertSucceeds(dbAs(B).collection(p).get());
    await assertSucceeds(dbAs(A).collection(p).get());
    await assertFails(dbAs(MEMBERS.nlOwner).collection(p).get(), 'band owner is not a participant');
    await assertFails(dbAs(MEMBERS.nlAdmin).collection(p).get());
    await assertFails(dbAs(MEMBERS.vsMember).collection(p).get());
    await assertFails(send(MEMBERS.nlAdmin, p, { to: B.memberId, txt: 'third party' }));
    await assertFails(send(A, p, { to: A.memberId, txt: 'to self' }));
    await assertFails(send(A, p, { to: 'vs2', txt: 'outside pair' }));
  });

  test('R8.3 DM recipient must be an active member; read receipts only change seenBy; delete own only', async () => {
    await seedRoster();
    const toRemoved = paths.dmMessages(NEON, ACCESS.dmPairId(A.memberId, MEMBERS.nlRemoved.memberId));
    await assertFails(send(A, toRemoved, { to: MEMBERS.nlRemoved.memberId, txt: 'gone' }));
    const p = paths.dmMessages(NEON, ACCESS.dmPairId(A.memberId, B.memberId));
    const ref = await send(A, p, { to: B.memberId, txt: 'read me' });
    await assertSucceeds(dbAs(B).doc(ref.path).update({ seenBy: [B.memberId] }));
    await assertFails(dbAs(B).doc(ref.path).update({ txt: 'edited' }));
    await assertFails(dbAs(B).doc(ref.path).delete());
    await assertSucceeds(dbAs(A).doc(ref.path).delete());
  });

  test('R8.4 roster: band reads it; a member edits only their own name; status is not self-editable', async () => {
    await seedRoster();
    await assertSucceeds(dbAs(A).collection(paths.roster(NEON)).get());
    await assertFails(dbAs(MEMBERS.vsMember).collection(paths.roster(NEON)).get());
    await assertSucceeds(dbAs(A).doc(paths.rosterMember(NEON, A.memberId)).update({ name: 'Blake R.' }));
    await assertFails(dbAs(A).doc(paths.rosterMember(NEON, A.memberId)).update({ status: 'removed' }));
    await assertFails(dbAs(A).doc(paths.rosterMember(NEON, B.memberId)).update({ name: 'Renamed' }));
  });
});

// ── 9. Pay log and contacts (provisional roles) ────────────────────────────
describe('R9 band pay and contacts', () => {
  const ENTRY = '1700000000001';
  const payPath = (b) => paths.bandCollection(b, 'pay') + '/' + ENTRY;
  const conPath = (b) => paths.bandCollection(b, 'contacts') + '/' + ENTRY;
  const entry = { id: Number(ENTRY), date: '2026-11-29', venue: 'Harbor Room', gross: 100.10, exp: 90.05 };
  async function seedSame() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(payPath(NEON)).set(entry);
      await db.doc(payPath(VELVET)).set({ ...entry, venue: 'Copper Hall' });
      await db.doc(conPath(NEON)).set({ id: Number(ENTRY), name: 'Pat Promoter', ph: '555-0101' });
      await db.doc(conPath(VELVET)).set({ id: Number(ENTRY), name: 'Sam Sound', ph: '555-0202' });
    });
  }
  test('R9.1 same record id in two bands: each band reads only its own pay and contacts', async () => {
    await seedSame();
    assert.equal((await assertSucceeds(dbAs(A).doc(payPath(NEON)).get())).data().venue, 'Harbor Room');
    await assertFails(dbAs(A).doc(payPath(VELVET)).get());
    await assertFails(dbAs(A).collection(paths.bandCollection(VELVET, 'pay')).get());
    await assertFails(dbAs(A).doc(conPath(VELVET)).get());
    await assertFails(dbSignedOut().doc(payPath(NEON)).get());
  });
  test('R9.2 provisional roles: guests see neither; members add; owners/admins edit/delete pay', async () => {
    await seedSame();
    await assertFails(dbAs(MEMBERS.nlGuest).doc(payPath(NEON)).get());
    await assertFails(dbAs(MEMBERS.nlGuest).doc(conPath(NEON)).get());
    await assertSucceeds(dbAs(A).doc(paths.bandCollection(NEON, 'pay') + '/2').set({ ...entry, id: 2 }));
    await assertFails(dbAs(A).doc(paths.bandCollection(NEON, 'pay') + '/3').set({ ...entry, id: 3, gross: '100' }));
    await assertFails(dbAs(A).doc(payPath(NEON)).update({ gross: 1 }));
    await assertFails(dbAs(A).doc(payPath(NEON)).delete());
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(payPath(NEON)).update({ exp: 90 }));
    await assertSucceeds(dbAs(A).doc(conPath(NEON)).update({ ph: '555-0199' }));
    await assertFails(dbAs(A).doc(conPath(NEON)).delete());
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(conPath(NEON)).delete());
  });
});
