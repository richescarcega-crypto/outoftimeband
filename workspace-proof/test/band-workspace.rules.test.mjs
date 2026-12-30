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
/** SETLIST-MEMBER-EDIT: the owner sets "Who can change setlists" through the module, as the app does. */
async function setlistEditBy(member, value, bandId) {
  return (await openAs(member, bandId)).setSetlistEdit(value);
}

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
  test('R3.1 member A edits the setlist and member B sees the change (band set to Everyone)', async () => {
    await setlistEditBy(MEMBERS.nlOwner, 'everyone');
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

  test('R3.2 member B creates a setlist and member A can open it (band set to Everyone)', async () => {
    await setlistEditBy(MEMBERS.nlOwner, 'everyone');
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

  test('R3.8 member can delete only setlists they created (band set to Everyone); admin can delete any', async () => {
    await setlistEditBy(MEMBERS.nlOwner, 'everyone');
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

  test('R5.3 signed-out visitor and guest limits; owners and admins book, edit, move and delete gigs and rehearsals; a musician reads them', async () => {
    await seedGigs();
    await assertFails(dbSignedOut().doc(paths.event(NEON, GIG)).get());
    await assertSucceeds(dbAs(MEMBERS.nlGuest).doc(paths.event(NEON, GIG)).get());
    await assertFails(dbAs(MEMBERS.nlGuest).doc(paths.event(NEON, 'gig-new')).set({ type: 'gig', date: '2027-01-01' }));
    // A musician (member) reads the band's gig, but doesn't book, move or edit gigs or rehearsals directly.
    await assertSucceeds(dbAs(A).doc(paths.event(NEON, GIG)).get());
    await assertFails(dbAs(A).doc(paths.event(NEON, 'gig-new')).set({ type: 'gig', date: '2027-01-01', title: 'New show' }), 'member books a gig');
    await assertFails(dbAs(A).doc(paths.event(NEON, 'reh-direct')).set({ type: 'rehearsal', date: '2027-01-02', title: 'Run-through' }), 'member books a rehearsal directly');
    await assertFails(dbAs(A).doc(paths.event(NEON, GIG)).update({ date: '2027-02-01' }), 'member moves a gig');
    await assertFails(dbAs(A).doc(paths.event(NEON, GIG)).update({ title: 'Renamed' }), 'member edits a gig');
    await assertFails(dbAs(A).doc(paths.gigDetail(NEON, GIG)).set({ loadin: '5:00 PM' }, { merge: true }), 'member edits gig details');
    await assertFails(dbAs(A).doc(paths.event(NEON, GIG)).delete());
    // Owners and admins book, move (same record, new date) and delete.
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(paths.event(NEON, 'gig-new')).set({ type: 'gig', date: '2027-01-01', title: 'New show' }));
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(paths.event(NEON, 'gig-new')).update({ date: '2027-02-01' }));
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(paths.event(NEON, 'reh-direct')).set({ type: 'rehearsal', date: '2027-01-02', title: 'Run-through' }));
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(paths.gigDetail(NEON, GIG)).set({ loadin: '5:00 PM' }, { merge: true }));
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(paths.event(NEON, 'gig-new')).delete());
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
    assert.throws(() => paths.bandCollection(NEON, 'notiflog'), /Not a band-scoped collection/);
    assert.deepEqual(ACCESS.BAND_SCOPED_COLLECTIONS, ['setlists', 'events', 'gigdetails', 'gigdebriefs', 'agendas', 'library', 'songdetails', 'pay', 'contacts', 'activity', 'venues', 'flyers', 'gigChanges', 'gigNotices', 'setlistPubs', 'busy', 'importantDates', 'memberContacts', 'suggestions', 'announcements']);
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

  // DM-AFTER-REMOVAL (Rich, request 170): when a musician is removed, the bandmates they texted keep that history,
  // read-only; the removed musician sees none of this band's chats; nobody sends a new direct message either way.
  // Shortcut: the history is seeded with rules off, as it was written while both were members.
  test('R8.5 after removal: a bandmate still reads their direct messages with the removed musician; no new ones either way; the removed musician reads nothing', async () => {
    await seedRoster();
    const gone = MEMBERS.nlRemoved;
    const p = paths.dmMessages(NEON, ACCESS.dmPairId(A.memberId, gone.memberId));
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().collection(p).add({ who: gone.memberId, to: A.memberId, txt: 'before I left', ts: 1 });
      await ctx.firestore().collection(p).add({ who: A.memberId, to: gone.memberId, txt: 'see you', ts: 2 });
    });
    const hist = await assertSucceeds(dbAs(A).collection(p).get());
    assert.deepEqual(hist.docs.map((d) => d.data().txt).sort(), ['before I left', 'see you'], 'the bandmate keeps the history');
    await assertFails(send(A, p, { to: gone.memberId, txt: 'still there?' }), 'no new message to them');
    await assertFails(dbAs(gone).collection(p).get(), 'the removed musician reads none of it');
    await assertFails(send(gone, p, { to: A.memberId, txt: 'one more' }), 'and sends nothing');
    await assertFails(dbAs(gone).collection(paths.bandMessages(NEON)).get(), 'nor band chat');
    // Control: a current bandmate pair still works both ways.
    await assertSucceeds(send(A, paths.dmMessages(NEON, ACCESS.dmPairId(A.memberId, B.memberId)), { to: B.memberId, txt: 'still here' }));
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
    // PAY-PRIVATE (Dec 24): the pay log is the leaders'; R9.8 covers what a musician reads.
    assert.equal((await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(payPath(NEON)).get())).data().venue, 'Harbor Room');
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(payPath(VELVET)).get());
    await assertFails(dbAs(MEMBERS.nlAdmin).collection(paths.bandCollection(VELVET, 'pay')).get());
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
  // PAY-REQUEST (Dec 9): a musician asks to be paid back for themselves only; payments, reimbursements and decisions
  // are owners' and admins'. A musician's gig payout is limited (R9.5).
  test('R9.3 paid-back requests: a musician asks for themselves (waiting); only owners/admins approve, decline or pay', async () => {
    await seedSame();
    const col = paths.bandCollection(NEON, 'pay');
    const req = { id: 'rq-1', kind: 'request', status: 'waiting', to: A.memberId, toName: A.displayName, cents: 2499, label: 'PA cable', note: '', date: '2026-12-08', venue: 'Paid back: PA cable', gross: 0, exp: 0 };
    await assertSucceeds(dbAs(A).doc(col + '/rq-1').set(req));
    await assertSucceeds(dbAs(A).doc(col + '/rq-2').set({ ...req, id: 'rq-2', photo: 'data:image/jpeg;base64,' + 'A'.repeat(1000) }), 'with a receipt photo');
    await assertFails(dbAs(A).doc(col + '/rq-3').set({ ...req, id: 'rq-3', to: MEMBERS.nlAdmin.memberId }), 'not for someone else');
    await assertFails(dbAs(A).doc(col + '/rq-4').set({ ...req, id: 'rq-4', status: 'approved' }), 'not already approved');
    await assertFails(dbAs(A).doc(col + '/rq-5').set({ ...req, id: 'rq-5', cents: -500 }), 'a positive amount');
    await assertFails(dbAs(A).doc(col + '/rq-6').set({ ...req, id: 'rq-6', cents: 24.99 }), 'whole cents');
    await assertFails(dbAs(A).doc(col + '/rq-7').set({ ...req, id: 'rq-7', photo: 'data:image/jpeg;base64,' + 'A'.repeat(290000) }), 'photo under 280 KB');
    await assertFails(dbAs(A).doc(col + '/rq-8').set({ ...req, id: 'rq-8', photo: 'https://example.test/x.jpg' }), 'photo stored in the document');
    await assertFails(dbAs(A).doc(col + '/rq-9').set({ ...req, id: 'rq-9', next: true }), 'no decision fields');
    await assertFails(dbAs(MEMBERS.nlGuest).doc(col + '/rq-10').set({ ...req, id: 'rq-10', to: MEMBERS.nlGuest.memberId }), 'guests can\'t see pay');
    // Musicians can't record payments or reimbursements, nor decide.
    await assertFails(dbAs(A).doc(col + '/pm-1').set({ id: 'pm-1', kind: 'payment', to: A.memberId, cents: 500, method: 'cash', date: '2026-12-08', venue: 'Payment to A', gross: 0, exp: 0 }));
    await assertFails(dbAs(A).doc(col + '/aj-1').set({ id: 'aj-1', kind: 'adjust', type: 'reimb', to: A.memberId, cents: 500, label: 'x', date: '2026-12-08', venue: 'x', gross: 0, exp: 0 }));
    await assertFails(dbAs(A).doc(col + '/rq-1').update({ status: 'approved' }), 'not approve their own');
    await assertFails(dbAs(A).doc(col + '/rq-1').delete());
    // Owners and admins decide and pay.
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(col + '/rq-1').update({ status: 'approved', next: true, decidedBy: MEMBERS.nlAdmin.memberId }));
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(col + '/rq-2').update({ status: 'declined', declineReason: 'we have a spare' }));
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(col + '/pm-2').set({ id: 'pm-2', kind: 'payment', to: A.memberId, cents: 2499, method: 'venmo', forPay: 'rq-1', date: '2026-12-08', venue: 'Payment to A', gross: 0, exp: 0 }));
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(col + '/aj-2').set({ id: 'aj-2', kind: 'adjust', type: 'reimb', to: A.memberId, cents: 500, label: 'Strings', date: '2026-12-08', venue: 'Strings', gross: 0, exp: 0 }));
    // Request fields are capped (PAY-FIX, Dec 10).
    await assertFails(dbAs(A).doc(col + '/rq-11').set({ ...req, id: 'rq-11', cents: 10000001 }), 'at most $100,000');
    await assertSucceeds(dbAs(A).doc(col + '/rq-12').set({ ...req, id: 'rq-12', cents: 10000000 }));
    await assertFails(dbAs(A).doc(col + '/rq-13').set({ ...req, id: 'rq-13', label: 'x'.repeat(121) }), 'label at most 120');
    await assertFails(dbAs(A).doc(col + '/rq-14').set({ ...req, id: 'rq-14', note: 'x'.repeat(501) }), 'note at most 500');
    await assertFails(dbAs(A).doc(col + '/rq-15').set({ ...req, id: 'rq-15', toName: 'x'.repeat(81) }), 'name at most 80');
    await assertFails(dbAs(A).doc(col + '/rq-16').set({ ...req, id: 'rq-16', extra: 'x' }), 'only the request fields');
    await assertFails(dbAs(A).doc(col + '/rq-17').set({ ...req, id: 'rq-17', date: '=HYPERLINK("x")' }), 'a YYYY-MM-DD date');
    await assertFails(dbAs(A).doc(col + '/rq-18').set({ ...req, id: 'rq-18', gross: 500 }), 'no pay on a request');
  });
  // PAY-FIX (Dec 10): a musician's gig payout can't make the band owe anyone extra or tilt the split.
  test('R9.5 a musician\'s gig payout: who played, one share each, no amounts or costs; owners and admins set the rest', async () => {
    await seedSame();
    const col = paths.bandCollection(NEON, 'pay');
    const g = { ...entry, v: 2 };
    const plain = [{ id: A.memberId, name: 'A', shares: 1 }, { id: B.memberId, name: 'B', shares: 1 }, { id: 'sub-dee', name: 'Dee', shares: 1, sub: true }];
    await assertSucceeds(dbAs(A).doc(col + '/20').set({ ...g, id: 20, lineup: plain }), 'who played, equal shares');
    await assertSucceeds(dbAs(A).doc(col + '/21').set({ ...g, id: 21 }), 'the r968 shape (no lineup)');
    // The attacks.
    await assertFails(dbAs(A).doc(col + '/22').set({ ...g, id: 22, lineup: plain, costs: [{ label: 'Gas', cents: 50000, paidBy: A.memberId }] }), 'no out-of-pocket costs');
    await assertFails(dbAs(A).doc(col + '/23').set({ ...g, id: 23, lineup: plain, costs: [{ label: 'Expenses', cents: 100, paidBy: '' }] }), 'no costs at all');
    await assertFails(dbAs(A).doc(col + '/24').set({ ...g, id: 24, lineup: [{ id: A.memberId, name: 'A', shares: 1, cents: 1005 }, { id: B.memberId, name: 'B', shares: 1, cents: 0 }] }), 'no saved amounts');
    await assertFails(dbAs(A).doc(col + '/25').set({ ...g, id: 25, lineup: [{ id: A.memberId, name: 'A', shares: 3 }, { id: B.memberId, name: 'B', shares: 1 }] }), 'no extra shares');
    await assertFails(dbAs(A).doc(col + '/26').set({ ...g, id: 26, lineup: [{ id: A.memberId, name: 'A', shares: 1 }, { id: B.memberId, name: 'B', flat: 1 }] }), 'no flat amounts');
    await assertFails(dbAs(A).doc(col + '/27').set({ ...g, id: 27, lineup: [{ id: A.memberId, name: 'A', shares: 1, note: 'x' }] }), 'no other fields');
    await assertFails(dbAs(A).doc(col + '/28').set({ ...g, id: 28, split: { netCents: 1005, shares: [{ memberId: A.memberId, cents: 1005 }] } }), 'no saved split');
    await assertFails(dbAs(A).doc(col + '/29').set({ ...g, id: 29, lineup: [] }), 'someone played');
    await assertFails(dbAs(A).doc(col + '/30').set({ ...g, id: 30, lineup: Array.from({ length: 21 }, (_, i) => ({ id: 'p' + i, name: 'P', shares: 1 })) }), 'at most 20');
    await assertSucceeds(dbAs(A).doc(col + '/31').set({ ...g, id: 31, lineup: Array.from({ length: 20 }, (_, i) => ({ id: 'p' + i, name: 'P', shares: 1 })) }), '20 players');
    await assertFails(dbAs(A).doc(col + '/32').set({ ...g, id: 32, lineup: [...plain, { id: 'p9', name: 'P', shares: 2 }] }), 'checked past the first players');
    await assertFails(dbAs(A).doc(col + '/33').set({ ...g, id: 33, kind: 'gig', lineup: plain }), 'no kind');
    await assertFails(dbAs(A).doc(col + '/34').set({ ...g, id: 34, date: '=1+1' }), 'a YYYY-MM-DD date');
    await assertFails(dbAs(A).doc(col + '/35').set({ ...g, id: 35, date: '2026-12-08T00:00' }), 'only the date');
    // Owners and admins keep shares, flat amounts and out-of-pocket costs.
    const full = { ...g, lineup: [{ id: A.memberId, name: 'A', shares: 1.5, cents: 603, note: 'PA' }, { id: 'sub-dee', name: 'Dee', flat: 100, cents: 100, sub: true }, { id: B.memberId, name: 'B', shares: 1, cents: 402 }], costs: [{ label: 'Gas', cents: 4000, paidBy: A.memberId, paidByName: 'A' }] };
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(col + '/40').set({ ...full, id: 40 }));
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(col + '/41').set({ ...full, id: 41 }));
    await assertFails(dbAs(MEMBERS.nlOwner).doc(col + '/42').set({ ...full, id: 42, date: 'Dec 8' }), 'owners date it too');
  });
  // PAY-EDIT-HISTORY (Dec 11): owners and admins edit a payout in place; it keeps who logged it, the r968 shape, and a
  // change history that only grows by one entry from the editor (the rules gap PAY-RULES-GAPS named: no field checks).
  test('R9.6 editing a payout: same creator, same shape, change history only grows (one entry, by the editor, at most 20)', async () => {
    const col = paths.bandCollection(NEON, 'pay');
    const O = MEMBERS.nlOwner, AD = MEMBERS.nlAdmin;
    const g = { id: 50, date: '2026-12-05', venue: 'Harbor Room', gross: 600, exp: 60, v: 2, createdBy: O.memberId, createdByName: 'Owner', createdAt: 1000,
      lineup: [{ id: A.memberId, name: 'A', shares: 1, cents: 27000 }, { id: B.memberId, name: 'B', shares: 1, cents: 27000 }], costs: [{ label: 'Expenses', cents: 6000, paidBy: '' }] };
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(col + '/50').set(g); });
    const edit = (by, at, extra = {}) => ({ at, by: by.memberId, byName: 'Admin', reason: 'Venue paid $100 more', changes: { gross: [600, 700] }, cents: { [A.memberId]: [27000, 32000] }, ...extra });
    const e1 = edit(AD, 2000);
    const next = { ...g, gross: 700, lineup: [{ id: A.memberId, name: 'A', shares: 1, cents: 32000 }, { id: B.memberId, name: 'B', shares: 1, cents: 32000 }], editedAt: 2000, editedBy: AD.memberId, editedByName: 'Admin', edits: [e1] };
    // The attacks first (the document is unchanged until the good edit).
    await assertFails(dbAs(A).doc(col + '/50').set(next), 'a musician can\'t edit a payout');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, createdBy: AD.memberId }), 'who logged it stays');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, createdAt: 3000 }), 'when it was logged stays');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, edits: [edit(O, 2000)] }), 'a forged entry: written as someone else');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, edits: [e1, edit(AD, 2001)], editedAt: 2001 }), 'two entries at once');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, edits: [{ ...e1, reason: '' }] }), 'a reason is required');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, edits: [{ ...e1, reason: 'x'.repeat(141) }] }), 'reason at most 140');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, edits: [{ ...e1, sneaky: 1 }] }), 'only the history fields');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, editedBy: O.memberId }), 'editedBy is the editor');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, editedAt: 9999 }), 'editedAt is the entry\'s time');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, venue: '' }), 'the same shape checks as a new entry: a venue');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, gross: '700' }), 'gross is a number');
    await assertFails(dbAs(AD).doc(col + '/50').set({ ...next, date: 'Dec 5' }), 'a YYYY-MM-DD date');
    // The good edit.
    await assertSucceeds(dbAs(AD).doc(col + '/50').set(next));
    // The history can't be rewritten, shortened or dropped.
    const e2 = edit(O, 3000, { reason: 'Sam left early' });
    await assertFails(dbAs(O).doc(col + '/50').set({ ...next, edits: [{ ...e1, reason: 'nothing to see' }, e2], editedAt: 3000, editedBy: O.memberId }), 'a forged history: an old entry rewritten');
    await assertFails(dbAs(O).doc(col + '/50').set({ ...next, edits: [e2], editedAt: 3000, editedBy: O.memberId }), 'an old entry dropped');
    const { edits, ...noHistory } = next;
    await assertFails(dbAs(O).doc(col + '/50').set(noHistory), 'the history removed');
    await assertSucceeds(dbAs(O).doc(col + '/50').set({ ...next, edits: [e1, e2], editedAt: 3000, editedBy: O.memberId }), 'a second edit adds one entry');
    // An update that doesn't touch the history (a request marked added, a decision) still passes.
    await assertSucceeds(dbAs(O).doc(col + '/50').update({ venue: 'Harbor Room (main stage)' }));
    // At 20 entries, a new one drops the oldest; nothing else may change.
    const twenty = Array.from({ length: 20 }, (_, i) => edit(O, 10000 + i));
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(col + '/51').set({ ...next, id: 51, edits: twenty, editedAt: 10019, editedBy: O.memberId }); });
    await assertFails(dbAs(AD).doc(col + '/51').set({ ...next, id: 51, edits: [...twenty, edit(AD, 20000)], editedAt: 20000 }), 'at most 20');
    await assertSucceeds(dbAs(AD).doc(col + '/51').set({ ...next, id: 51, edits: [...twenty.slice(1), edit(AD, 20000)], editedAt: 20000 }), 'the oldest drops off');
    await assertFails(dbAs(AD).doc(col + '/51').set({ ...next, id: 51, edits: [...twenty.slice(3), edit(AD, 20000), edit(O, 5), edit(AD, 20001)], editedAt: 20001 }), 'a forged window: two old entries swapped for one made up');
    // A payment is edited the same way (amount, method, date, note), and it stays a payment.
    const pm = { id: 'pm-9', kind: 'payment', to: A.memberId, toName: 'A', cents: 20000, method: 'cash', date: '2026-12-06', forPay: '50', note: '', venue: 'Payment to A', gross: 0, exp: 0, createdBy: O.memberId, createdAt: 1500 };
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(col + '/pm-9').set(pm); });
    const pe = { at: 4000, by: AD.memberId, byName: 'Admin', reason: 'It was $180', changes: { method: ['cash', 'venmo'] }, cents: { [A.memberId]: [20000, 18000] } };
    await assertFails(dbAs(A).doc(col + '/pm-9').set({ ...pm, cents: 18000, edits: [{ ...pe, by: A.memberId }], editedAt: 4000, editedBy: A.memberId }), 'not by a musician');
    await assertSucceeds(dbAs(AD).doc(col + '/pm-9').set({ ...pm, cents: 18000, method: 'venmo', edits: [pe], editedAt: 4000, editedBy: AD.memberId, editedByName: 'Admin' }));
    // Removing stays owners' and admins'.
    await assertFails(dbAs(A).doc(col + '/pm-9').delete());
    await assertSucceeds(dbAs(AD).doc(col + '/pm-9').delete());
  });
  // PAY-REPORT-PROBLEM (Dec 11): a musician tells the leaders a payout is wrong; only they and the leaders read it.
  test('R9.7 report a problem: the musician files, edits and withdraws their own while it waits; leaders read and decide once', async () => {
    const pay = paths.bandCollection(NEON, 'pay'), col = paths.band(NEON) + '/payCorrections';
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(pay + '/60').set({ id: 60, date: '2026-12-05', venue: 'Harbor Room', gross: 600, exp: 0 }); });
    const c = (id, extra = {}) => ({ id, kind: 'correction', payId: '60', venue: 'Harbor Room', date: '2026-12-05', to: A.memberId, toName: 'A', note: 'I played the whole night', status: 'waiting', createdBy: A.memberId, createdAt: 1, ...extra });
    await assertSucceeds(dbAs(A).doc(col + '/pc-1').set(c('pc-1')));
    await assertFails(dbAs(A).doc(col + '/pc-2').set(c('pc-2', { to: B.memberId })), 'only for themselves');
    await assertFails(dbAs(A).doc(col + '/pc-3').set(c('pc-3', { status: 'fixed' })), 'it starts waiting');
    await assertFails(dbAs(A).doc(col + '/pc-4').set(c('pc-4', { note: 'x'.repeat(141) })), 'note at most 140');
    await assertFails(dbAs(A).doc(col + '/pc-5').set(c('pc-5', { note: '' })), 'a note');
    await assertFails(dbAs(A).doc(col + '/pc-6').set(c('pc-6', { payId: 'nope' })), 'a payout that exists');
    await assertFails(dbAs(A).doc(col + '/pc-7').set(c('pc-7', { reply: 'x' })), 'only the report fields');
    await assertFails(dbAs(MEMBERS.nlGuest).doc(col + '/pc-8').set(c('pc-8', { to: MEMBERS.nlGuest.memberId, createdBy: MEMBERS.nlGuest.memberId })), 'not a sub with no line on it (R9.10)');
    // Who can read it: the reporter and the leaders; not a bandmate, not another band.
    await assertSucceeds(dbAs(A).doc(col + '/pc-1').get());
    await assertSucceeds(dbAs(A).collection(col).where('to', '==', A.memberId).get());
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).collection(col).get());
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(col + '/pc-1').get());
    await assertFails(dbAs(B).doc(col + '/pc-1').get(), 'a bandmate can\'t read the note');
    await assertFails(dbAs(B).collection(col).get());
    await assertFails(dbAs(MEMBERS.vsMember).doc(col + '/pc-1').get());
    // The reporter edits the note while it waits; nobody else's words, no decision.
    await assertSucceeds(dbAs(A).doc(col + '/pc-1').update({ note: 'I played all three sets', updatedAt: 2 }));
    await assertFails(dbAs(A).doc(col + '/pc-1').update({ status: 'fixed' }), 'a musician doesn\'t decide');
    await assertFails(dbAs(B).doc(col + '/pc-1').update({ note: 'x' }), 'not someone else\'s');
    // Leaders decide once: "Not a mistake" needs a reply.
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(col + '/pc-1').update({ status: 'declined', decidedBy: MEMBERS.nlAdmin.memberId, decidedAt: 3 }), 'a reply');
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(col + '/pc-1').update({ status: 'declined', reply: 'ok', decidedBy: MEMBERS.nlOwner.memberId, decidedAt: 3 }), 'decided by the one deciding');
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(col + '/pc-1').update({ status: 'declined', reply: 'ok', note: 'changed', decidedBy: MEMBERS.nlAdmin.memberId, decidedAt: 3 }), 'not the musician\'s words');
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(col + '/pc-1').update({ status: 'declined', reply: 'You left after the second set', decidedBy: MEMBERS.nlAdmin.memberId, decidedByName: 'Admin', decidedAt: 3 }));
    // Decided: locked for everyone.
    await assertFails(dbAs(A).doc(col + '/pc-1').update({ note: 'x', updatedAt: 4 }), 'locked once decided');
    await assertFails(dbAs(A).doc(col + '/pc-1').delete(), 'can\'t withdraw once decided');
    await assertFails(dbAs(MEMBERS.nlOwner).doc(col + '/pc-1').update({ status: 'fixed', decidedBy: MEMBERS.nlOwner.memberId, decidedAt: 5 }), 'decided once');
    // Withdraw while it waits.
    await assertSucceeds(dbAs(A).doc(col + '/pc-9').set(c('pc-9')));
    await assertFails(dbAs(MEMBERS.nlOwner).doc(col + '/pc-9').delete(), 'a leader decides, doesn\'t delete');
    await assertSucceeds(dbAs(A).doc(col + '/pc-9').delete());
    await assertSucceeds(dbAs(A).doc(col + '/pc-10').set(c('pc-10')));
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(col + '/pc-10').update({ status: 'fixed', decidedBy: MEMBERS.nlOwner.memberId, decidedByName: 'Owner', decidedAt: 6, editAt: 6 }));
  });
  // PAY-PRIVATE (Rich, Dec 24: "Members should only see their own pay"). A payout holds the gross, the expenses and
  // everyone's part: only owners and admins read it. A musician reads the pay entries made out to them and their own
  // part of each payout (payShares/{payId}_{memberId}); nobody else's. Setup shortcut: the payouts are seeded.
  test('R9.8 members see only their own pay: the pay log is the leaders\'; each part is its person\'s', async () => {
    const pay = paths.bandCollection(NEON, 'pay'), parts = paths.band(NEON) + '/payShares';
    const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin, G = MEMBERS.nlGuest;
    const payout = { id: 71, date: '2026-12-12', venue: 'Pier Street Hall', gross: 800, exp: 60, v: 2, createdBy: OWNER.memberId, createdAt: 1,
      lineup: [{ id: A.memberId, name: 'A', shares: 1.5, note: 'PA + sound' }, { id: B.memberId, name: 'B', shares: 1 }] };
    const part = (who, extra = {}) => ({ payId: '71', to: who.memberId, toName: 'Player', sub: false, date: '2026-12-12', venue: 'Pier Street Hall', tracked: true, pay: 44400, shares: '1 share', note: '', reimb: [], edits: [], createdAt: 1, createdBy: OWNER.memberId, v: 1, ...extra });
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(pay + '/71').set(payout);
      await db.doc(pay + '/pm-71a').set({ id: 'pm-71a', kind: 'payment', to: A.memberId, toName: 'A', cents: 20000, method: 'venmo', forPay: '71', date: '2026-12-13', venue: 'Payment to A', gross: 0, exp: 0 });
      await db.doc(pay + '/pm-71b').set({ id: 'pm-71b', kind: 'payment', to: B.memberId, toName: 'B', cents: 29600, method: 'cash', forPay: '71', date: '2026-12-13', venue: 'Payment to B', gross: 0, exp: 0 });
      await db.doc(pay + '/pm-71g').set({ id: 'pm-71g', kind: 'payment', to: G.memberId, toName: 'G', cents: 15000, method: 'cash', date: '2026-12-13', venue: 'Payment to G', gross: 0, exp: 0 });
      await db.doc(parts + '/71_' + A.memberId).set(part(A, { pay: 44400, shares: '1.5 shares', note: 'PA + sound' }));
      await db.doc(parts + '/71_' + B.memberId).set(part(B, { pay: 29600 }));
      await db.doc(parts + '/71_' + G.memberId).set(part(G, { pay: 15000, shares: 'Flat $150.00', sub: true }));
    });
    // A musician reading the whole payout (the gross, the expenses, everyone's part) is denied; so is the log.
    await assertFails(dbAs(A).doc(pay + '/71').get(), 'a musician can\'t read the payout');
    await assertFails(dbAs(A).collection(pay).get(), 'nor list the pay log');
    await assertFails(dbAs(A).collection(pay).where('to', '==', B.memberId).get(), 'nor list a bandmate\'s pay');
    await assertFails(dbAs(A).doc(pay + '/pm-71b').get(), 'nor a bandmate\'s payment');
    // A musician reading another member's part is denied.
    await assertFails(dbAs(A).doc(parts + '/71_' + B.memberId).get(), 'not a bandmate\'s part');
    await assertFails(dbAs(A).collection(parts).get(), 'not every part');
    await assertFails(dbAs(A).collection(parts).where('payId', '==', '71').get(), 'not a payout\'s parts');
    await assertFails(dbAs(MEMBERS.vsMember).doc(parts + '/71_' + A.memberId).get(), 'not another band');
    // A musician reading their own part, and the pay made out to them, is allowed.
    assert.equal((await assertSucceeds(dbAs(A).doc(parts + '/71_' + A.memberId).get())).data().pay, 44400);
    assert.deepEqual((await assertSucceeds(dbAs(A).collection(parts).where('to', '==', A.memberId).get())).docs.map((d) => d.id), ['71_' + A.memberId]);
    assert.deepEqual((await assertSucceeds(dbAs(A).collection(pay).where('to', '==', A.memberId).get())).docs.map((d) => d.id), ['pm-71a']);
    await assertSucceeds(dbAs(A).doc(pay + '/pm-71a').get());
    // A sub with an account (a guest) sees only their own part and payment.
    await assertSucceeds(dbAs(G).doc(parts + '/71_' + G.memberId).get(), 'a sub reads their own part');
    await assertSucceeds(dbAs(G).collection(pay).where('to', '==', G.memberId).get(), 'and their own payments');
    await assertFails(dbAs(G).doc(parts + '/71_' + A.memberId).get(), 'not a bandmate\'s');
    await assertFails(dbAs(G).doc(pay + '/71').get(), 'nor the payout');
    // Leaders read everything.
    for (const L of [OWNER, ADMIN]) {
      await assertSucceeds(dbAs(L).doc(pay + '/71').get());
      await assertSucceeds(dbAs(L).collection(pay).get());
      await assertSucceeds(dbAs(L).collection(parts).get());
      await assertSucceeds(dbAs(L).doc(parts + '/71_' + B.memberId).get());
    }
    // Leaders keep the parts; a musician can't write, change or remove one…
    await assertSucceeds(dbAs(ADMIN).doc(parts + '/71_' + B.memberId).set(part(B, { pay: 29700 })));
    await assertFails(dbAs(ADMIN).doc(parts + '/71_' + B.memberId).set(part(B, { pay: 297.5 })), 'whole cents');
    await assertFails(dbAs(ADMIN).doc(parts + '/71_x' + B.memberId).set(part(B)), 'the id is payId_person');
    await assertFails(dbAs(ADMIN).doc(parts + '/71_' + B.memberId).set(part(B, { gross: 800 })), 'no payout totals on a part');
    await assertFails(dbAs(A).doc(parts + '/71_' + A.memberId).set(part(A, { pay: 99900 })), 'not even their own');
    await assertFails(dbAs(A).doc(parts + '/71_' + A.memberId).delete());
    await assertSucceeds(dbAs(OWNER).doc(parts + '/71_' + G.memberId).delete());
    // …except the parts of a payout they are logging, in the same batch, as new parts.
    const log = (id, by, withParts, extra = {}) => {
      const db = dbAs(by), bt = db.batch();
      bt.set(db.doc(pay + '/' + id), { id: Number(id), date: '2026-12-19', venue: 'Back Porch', gross: 300, exp: 0, v: 2, createdBy: by.memberId, createdAt: 2, lineup: [{ id: A.memberId, name: 'A', shares: 1 }, { id: B.memberId, name: 'B', shares: 1 }], ...extra });
      withParts.forEach((w) => bt.set(db.doc(parts + '/' + id + '_' + w.memberId), part(w, { payId: id, pay: 15000, createdBy: by.memberId })));
      return bt.commit();
    };
    await assertSucceeds(log('81', A, [A, B]), 'a musician logs a payout with its parts');
    await assertFails(dbAs(A).doc(parts + '/81_' + B.memberId).get(), 'and still reads only their own part');
    await assertFails(log('81', A, [A]), 'not a second time (the payout is there already)');
    await assertFails(log('82', A, [A], { createdBy: B.memberId }), 'only for a payout they are adding');
    await assertFails(dbAs(A).doc(parts + '/83_' + A.memberId).set(part(A, { payId: '83' })), 'not without the payout');
    await assertFails(log('84', G, [G]), 'a guest doesn\'t log pay');
  });
  // PAY-PRIVATE (Dec 24): a debrief's payment notes can name the fee; they are the leaders' (debriefPay).
  test('R9.9 debrief payment notes: only owners and admins read or write them; the band-wide debrief keeps none', async () => {
    const deb = paths.bandCollection(NEON, 'gigdebriefs'), dp = paths.band(NEON) + '/debriefPay';
    await assertSucceeds(dbAs(A).doc(deb + '/e9').set({ vibe: 'good', well: 'the horns', payment: '', lastEditedBy: A.memberId, lastEditedAt: 1 }));
    await assertFails(dbAs(A).doc(deb + '/e9').set({ vibe: 'good', payment: '$800 cash, Joe paid', lastEditedBy: A.memberId }), 'no payment notes on the band-wide debrief');
    await assertFails(dbAs(MEMBERS.nlOwner).doc(deb + '/e9').set({ vibe: 'good', payment: '$800 cash' }), 'not even from a leader');
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(dp + '/e9').set({ payment: '$800 cash, Joe paid', lastEditedBy: MEMBERS.nlOwner.memberId, lastEditedAt: 2 }));
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(dp + '/e9').get());
    await assertFails(dbAs(A).doc(dp + '/e9').get(), 'a musician can\'t read them');
    await assertFails(dbAs(MEMBERS.nlGuest).doc(dp + '/e9').get());
    await assertFails(dbAs(A).doc(dp + '/e9').set({ payment: 'x' }), 'nor write them');
    await assertFails(dbAs(MEMBERS.nlOwner).doc(dp + '/e9').set({ payment: 'x', fee: 800 }), 'only these fields');
    // Notes saved on a debrief before Dec 24 stay until a leader's app moves them: kept as they are, or blanked.
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(deb + '/e10').set({ vibe: 'meh', payment: 'Check pending $600' }); });
    await assertSucceeds(dbAs(A).doc(deb + '/e10').set({ vibe: 'good', payment: 'Check pending $600' }), 'a musician\'s save keeps old notes as they are');
    await assertFails(dbAs(A).doc(deb + '/e10').set({ vibe: 'good', payment: 'Check pending $700' }), 'but can\'t change them');
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(deb + '/e10').update({ payment: '' }), 'a leader\'s app blanks them once moved');
  });
  // SUB-OWN-PAY (Dec 24): a sub (a guest) has their own pay: their line of each payout and their own reports on it.
  test('R9.10 a sub reads only their own line and payments, and reports, edits and withdraws only on a payout they played', async () => {
    const pay = paths.bandCollection(NEON, 'pay'), parts = paths.band(NEON) + '/payShares', col = paths.band(NEON) + '/payCorrections';
    const G = MEMBERS.nlGuest, OWNER = MEMBERS.nlOwner;
    const line = (who, extra = {}) => ({ payId: '91', to: who.memberId, toName: 'Player', sub: false, date: '2026-12-20', venue: 'Elks Lodge', tracked: true, pay: 15000, shares: '1 share', note: '', reimb: [], edits: [], createdAt: 1, createdBy: OWNER.memberId, v: 1, ...extra });
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(pay + '/91').set({ id: 91, date: '2026-12-20', venue: 'Elks Lodge', gross: 600, exp: 0, v: 2, createdBy: OWNER.memberId, createdAt: 1, lineup: [{ id: A.memberId, name: 'A', shares: 1 }, { id: G.memberId, name: 'G', sub: true, flat: 15000 }] });
      await db.doc(pay + '/92').set({ id: 92, date: '2026-12-21', venue: 'Pier', gross: 300, exp: 0 });
      await db.doc(parts + '/91_' + A.memberId).set(line(A, { pay: 45000 }));
      await db.doc(parts + '/91_' + G.memberId).set(line(G, { sub: true, shares: 'Flat $150.00' }));
      await db.doc(pay + '/pm-91g').set({ id: 'pm-91g', kind: 'payment', to: G.memberId, toName: 'G', cents: 15000, method: 'cash', forPay: '91', date: '2026-12-21', venue: 'Payment to G', gross: 0, exp: 0 });
    });
    // Their own line and payment: yes. A bandmate's line, the payout, the log, another payout's lines: no.
    assert.equal((await assertSucceeds(dbAs(G).collection(parts).where('to', '==', G.memberId).get())).docs.map((d) => d.data().pay).join(), '15000');
    assert.deepEqual((await assertSucceeds(dbAs(G).collection(pay).where('to', '==', G.memberId).get())).docs.map((d) => d.id), ['pm-91g']);
    await assertFails(dbAs(G).doc(parts + '/91_' + A.memberId).get(), 'not a bandmate\'s line');
    await assertFails(dbAs(G).collection(parts).where('payId', '==', '91').get(), 'not the payout\'s lines');
    await assertFails(dbAs(G).doc(pay + '/91').get(), 'not the payout');
    await assertFails(dbAs(G).collection(pay).get(), 'not the log');
    // A report on the payout they played: filed, read, edited, withdrawn by them; not on one they didn't play.
    const c = (id, extra = {}) => ({ id, kind: 'correction', payId: '91', venue: 'Elks Lodge', date: '2026-12-20', to: G.memberId, toName: 'G', note: 'We agreed $175', status: 'waiting', createdBy: G.memberId, createdAt: 1, ...extra });
    await assertSucceeds(dbAs(G).doc(col + '/pg-1').set(c('pg-1')), 'a sub reports on a payout they played');
    await assertFails(dbAs(G).doc(col + '/pg-2').set(c('pg-2', { payId: '92', venue: 'Pier' })), 'not on one they didn\'t play');
    await assertFails(dbAs(G).doc(col + '/pg-3').set(c('pg-3', { to: A.memberId })), 'only for themselves');
    await assertSucceeds(dbAs(G).doc(col + '/pg-1').get());
    await assertSucceeds(dbAs(G).collection(col).where('to', '==', G.memberId).get());
    await assertFails(dbAs(G).collection(col).get(), 'not everyone\'s reports');
    await assertFails(dbAs(A).doc(col + '/pg-1').get(), 'a bandmate can\'t read it');
    await assertSucceeds(dbAs(OWNER).doc(col + '/pg-1').get(), 'the leaders can');
    await assertSucceeds(dbAs(G).doc(col + '/pg-1').update({ note: 'We agreed $175, cash', updatedAt: 2 }));
    await assertFails(dbAs(G).doc(col + '/pg-1').update({ status: 'fixed' }), 'a sub doesn\'t decide');
    await assertSucceeds(dbAs(G).doc(col + '/pg-1').delete(), 'withdrawn while it waits');
    // Still no logging pay or writing lines.
    await assertFails(dbAs(G).doc(parts + '/91_' + G.memberId).set(line(G, { pay: 99900 })), 'not their own line');
  });
  test('R9.4 how to pay me: only the musician writes theirs; only they and the band\'s owners/admins read it', async () => {
    const hp = (m) => paths.band(NEON) + '/payHandles/' + m;
    const mine = { venmo: 'a-player', cashapp: 'aplayer', paypal: 'aplayer', zelle: '555-0101', prefer: 'venmo', updatedAt: 1 };
    await assertSucceeds(dbAs(A).doc(hp(A.memberId)).set(mine));
    await assertSucceeds(dbAs(A).doc(hp(A.memberId)).get());
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(hp(A.memberId)).get());
    await assertSucceeds(dbAs(MEMBERS.nlOwner).collection(paths.band(NEON) + '/payHandles').get());
    await assertFails(dbAs(B).doc(hp(A.memberId)).get(), 'a bandmate can\'t see it');
    await assertFails(dbAs(B).collection(paths.band(NEON) + '/payHandles').get());
    await assertFails(dbAs(MEMBERS.vsMember).doc(hp(A.memberId)).get(), 'another band can\'t');
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(hp(A.memberId)).set(mine), 'even an admin can\'t change someone\'s');
    await assertFails(dbAs(A).doc(hp(A.memberId)).set({ ...mine, bank: '123' }), 'only these fields');
    await assertFails(dbAs(A).doc(hp(A.memberId)).set({ ...mine, prefer: 'crypto' }));
    await assertFails(dbAs(A).doc(hp(A.memberId)).set({ ...mine, venmo: 'x'.repeat(81) }));
    // PAY-FIX (Dec 10): the musician can delete theirs; nobody else can.
    await assertFails(dbAs(MEMBERS.nlOwner).doc(hp(A.memberId)).delete(), 'not even the owner');
    await assertFails(dbAs(B).doc(hp(A.memberId)).delete());
    await assertSucceeds(dbAs(A).doc(hp(A.memberId)).delete());
  });
});

// ── 10. Rehearsal proposals, reminders and activity ───────────────────────
describe('R10 rehearsal proposals, reminders and band activity', () => {
  const REH = require('../../js/oot-rehearsal.js');
  let FieldValue = null;
  before(async () => {
    const fb = (await import('firebase/compat/app')).default;
    await import('firebase/compat/firestore');
    FieldValue = fb.firestore.FieldValue;
  });
  const T0 = Date.UTC(2026, 10, 30, 18, 0, 0); // proposals are made "now" = Nov 30 2026
  const H = 3600 * 1000;
  const ROSTER = ['nl1', 'nl2', 'nl3', 'nl4'];
  async function seedRoster() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const m of Object.values(MEMBERS)) {
        await db.doc(paths.rosterMember(m.bandId, m.memberId)).set({ name: m.displayName, status: m.status });
      }
    });
  }
  function storeAs(member, clock) {
    return REH.create({ config: { setlists: { mode: 'band', bandId: member.bandId } }, getSession: () => openAs(member), bandAccess: ACCESS, FieldValue, now: clock || (() => T0) });
  }
  const propPath = (b, id) => `bands/${b}/proposals/${id}`;
  const OPTS = [{ date: '2026-12-10', startTime: '19:00', endTime: '21:00' }, { date: '2026-12-11', startTime: '19:00', endTime: '21:00' }];
  async function proposeAs(member) {
    const st = storeAs(member);
    const id = await st.create({ title: 'Neon run-through', location: 'Room 4', options: OPTS }, ROSTER);
    st.dispose();
    return id;
  }
  async function read(path) { let out; await testEnv.withSecurityRulesDisabled(async (ctx) => { out = (await ctx.firestore().doc(path).get()).data(); }); return out; }
  async function ids(path) { let out; await testEnv.withSecurityRulesDisabled(async (ctx) => { out = (await ctx.firestore().collection(path).get()).docs.map((d) => [d.id, d.data()]); }); return out; }

  test('R10.1 same proposal id in two bands stays separate; guests, other bands and signed-out cannot read', async () => {
    await seedRoster();
    const doc = REH.newProposal({ id: 'p-1', by: 'nl1', now: T0, options: OPTS, expectedResponderIds: ROSTER, title: 'NEON' });
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(propPath(NEON, 'p-1')).set(doc);
      await ctx.firestore().doc(propPath(VELVET, 'p-1')).set({ ...doc, title: 'VELVET', proposedBy: 'vs1', expectedResponderIds: ['vs1', 'vs2'] });
    });
    assert.equal((await assertSucceeds(dbAs(A).doc(propPath(NEON, 'p-1')).get())).data().title, 'NEON');
    await assertFails(dbAs(A).doc(propPath(VELVET, 'p-1')).get());
    await assertFails(dbAs(MEMBERS.nlGuest).doc(propPath(NEON, 'p-1')).get());
    await assertFails(dbSignedOut().collection(`bands/${NEON}/proposals`).get());
    await assertFails(dbAs(MEMBERS.nlRemoved).doc(propPath(NEON, 'p-1')).get());
    // create: as yourself only, with only your own answers
    await assertSucceeds(dbAs(A).doc(propPath(NEON, 'p-2')).set(REH.newProposal({ id: 'p-2', by: A.memberId, now: T0, options: OPTS, expectedResponderIds: ROSTER })));
    await assertFails(dbAs(A).doc(propPath(NEON, 'p-3')).set(REH.newProposal({ id: 'p-3', by: B.memberId, now: T0, options: OPTS, expectedResponderIds: ROSTER })));
    const forged = REH.newProposal({ id: 'p-4', by: A.memberId, now: T0, options: OPTS, expectedResponderIds: ROSTER });
    forged.votes[B.memberId] = { o1: 'yes', o2: 'yes' };
    await assertFails(dbAs(A).doc(propPath(NEON, 'p-4')).set(forged));
    await assertFails(dbAs(MEMBERS.nlGuest).doc(propPath(NEON, 'p-5')).set(REH.newProposal({ id: 'p-5', by: 'nl5', now: T0, options: OPTS, expectedResponderIds: ROSTER })));
  });

  test('R10.1b REH-VOTE-BY: a proposal with an "Answer by" day saves (through the app\'s own store); a malformed one is refused; it can\'t be added or changed later', async () => {
    await seedRoster();
    const st = storeAs(A);
    const id = await st.create({ title: 'Neon run-through', location: 'Room 4', options: OPTS, answerBy: '2026-12-08' }, ROSTER);
    st.dispose();
    assert.equal((await read(propPath(NEON, id))).answerBy, '2026-12-08');
    // Without it, as before; an empty one is allowed (the gig offer's answerBy may be '').
    await assertSucceeds(dbAs(A).doc(propPath(NEON, 'by-none')).set(REH.newProposal({ id: 'by-none', by: A.memberId, now: T0, options: OPTS, expectedResponderIds: ROSTER })));
    await assertSucceeds(dbAs(A).doc(propPath(NEON, 'by-empty')).set({ ...REH.newProposal({ id: 'by-empty', by: A.memberId, now: T0, options: OPTS, expectedResponderIds: ROSTER }), answerBy: '' }));
    // Malformed: not a YYYY-MM-DD string. Each has an allowed twin above, so the refusal isn't a broken setup.
    const ok = () => REH.newProposal({ id: 'by-bad', by: A.memberId, now: T0, options: OPTS, expectedResponderIds: ROSTER });
    for (const bad of ['next Friday', '12/08/2026', '2026-12-8', 20261208, true, { date: '2026-12-08' }, ['2026-12-08'], null]) {
      await assertFails(dbAs(A).doc(propPath(NEON, 'by-bad')).set({ ...ok(), answerBy: bad }));
    }
    await assertFails(dbAs(A).doc(propPath(NEON, 'by-bad')).set({ ...ok(), answerBy: new Date(Date.UTC(2026, 11, 8)) }));
    // Set when proposing only: the edit rule (unchanged) doesn't let anyone add or change it afterwards.
    await assertFails(dbAs(A).doc(propPath(NEON, id)).update({ answerBy: '2026-12-09', updatedBy: A.memberId, updatedAt: T0 + H }));
    await assertFails(dbAs(A).doc(propPath(NEON, 'by-none')).update({ answerBy: '2026-12-09', updatedBy: A.memberId, updatedAt: T0 + H }));
  });

  test('R10.2 votes: each member changes only their own answers, only while open; "can\'t make it" counts', async () => {
    await seedRoster();
    const id = await proposeAs(A);
    const stB = storeAs(B);
    assert.equal(await stB.vote(id, { o1: 'yes', o2: 'maybe' }), 'answered');
    assert.equal(await stB.vote(id, 'cant'), 'cant');
    const after = await read(propPath(NEON, id));
    assert.deepEqual(after.votes[B.memberId], { o1: 'no', o2: 'no' });
    assert.equal(after.responses[B.memberId], 'cant');
    // editing someone else's answer directly is refused
    await assertFails(dbAs(B).doc(propPath(NEON, id)).update({ votes: { ...after.votes, [A.memberId]: { o1: 'no', o2: 'no' } } }));
    // another band's member is not on the proposal
    await assertFails(dbAs(MEMBERS.vsMember).doc(propPath(NEON, id)).update({ votes: {} }));
    stB.dispose();
  });

  test('R10.3 edit and cancel: creator or owner/admin only; edits never touch answers; canceled stops votes', async () => {
    await seedRoster();
    const id = await proposeAs(A);
    const stB = storeAs(B);
    await stB.vote(id, { o1: 'yes', o2: 'yes' });
    // B is a plain member and not the creator: refused in the store and in the rules.
    await assert.rejects(stB.edit(id, { location: 'B room' }), (e) => e.code === 'permission-denied');
    await assertFails(dbAs(B).doc(propPath(NEON, id)).update({ location: 'B room', updatedBy: B.memberId }));
    await assertFails(dbAs(B).doc(propPath(NEON, id)).update({ status: 'canceled', canceledBy: B.memberId, canceledAt: T0 }));
    // Admin changes one date: B's answer for the unchanged date stays; B must answer again.
    const stAdmin = storeAs(MEMBERS.nlAdmin);
    const e = await stAdmin.edit(id, { options: [{ id: 'o1', ...OPTS[0] }, { id: 'o2', date: '2026-12-12', startTime: '18:00', endTime: '20:00' }] });
    assert.deepEqual(e.newOptionIds, ['o3']);
    assert.deepEqual(e.needsNewResponse.sort(), [A.memberId, B.memberId].sort());
    let doc = await read(propPath(NEON, id));
    assert.equal(doc.updatedBy, MEMBERS.nlAdmin.memberId);
    assert.deepEqual(REH.answersFor(doc, B.memberId), { o1: 'yes' });
    assert.ok(!(B.memberId in doc.responses));
    assert.match(doc.editHistory[0].changes.join(' '), /Changed Fri, Dec 11 · 7:00 PM–9:00 PM → Sat, Dec 12 · 6:00 PM–8:00 PM/);
    // An edit may not write answers or add "responded" marks.
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(propPath(NEON, id)).update({ votes: {}, updatedBy: MEMBERS.nlAdmin.memberId }));
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(propPath(NEON, id)).update({ responses: { ...doc.responses, nl4: 'answered' }, updatedBy: MEMBERS.nlAdmin.memberId }));
    // Owner cancels A's proposal; then votes and edits are refused.
    await storeAs(MEMBERS.nlOwner).cancel(id);
    doc = await read(propPath(NEON, id));
    assert.equal(doc.status, 'canceled');
    assert.equal(doc.canceledBy, MEMBERS.nlOwner.memberId);
    await assert.rejects(stB.vote(id, { o1: 'yes', o3: 'yes' }), (err) => err.code === 'closed');
    await assertFails(dbAs(B).doc(propPath(NEON, id)).update({ votes: { ...doc.votes, [B.memberId]: { o1: 'yes', o3: 'yes' } }, responses: { ...doc.responses, [B.memberId]: 'answered' }, respondedAt: doc.respondedAt }));
    await assertFails(dbAs(A).doc(propPath(NEON, id)).update({ status: 'open' }));
    await assertFails(dbAs(B).doc(propPath(NEON, id)).delete(), 'a plain member can\'t delete it from history');
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(propPath(NEON, id)).delete(), 'REH-DELETE: the owner deletes a canceled one from history');
    stB.dispose(); stAdmin.dispose();
  });

  test('R10.4 confirm creates exactly one band rehearsal event; repeat confirm writes nothing', async () => {
    await seedRoster();
    const id = await proposeAs(A);
    await assertFails(dbAs(A).doc(propPath(NEON, id)).update({ status: 'confirmed', confirmedBy: A.memberId, confirmedAt: T0, confirmedOptionId: 'o1', confirmedEventId: 'reh-' + id }), 'confirm without the event');
    // The proposer books it only by confirming it: the event alone (proposal still open) is refused.
    await assertFails(dbAs(A).doc(`bands/${NEON}/events/reh-${id}`).set({ id: 'reh-' + id, type: 'rehearsal', date: '2026-12-10', title: 'x', proposalId: id }), 'event without confirming');
    await assert.rejects(storeAs(B).confirm(id, 'o1'), (e) => e.code === 'permission-denied');
    const st = storeAs(A);
    const [r1, r2] = await Promise.all([st.confirm(id, 'o1'), st.confirm(id, 'o1')]);
    const r3 = await storeAs(MEMBERS.nlAdmin).confirm(id, 'o2');
    assert.equal([r1, r2].filter((r) => !r.already).length, 1, 'only one confirm wrote');
    assert.ok(r3.already);
    assert.equal(r3.eventId, 'reh-' + id);
    const events = (await ids(`bands/${NEON}/events`)).map((x) => x[1]);
    assert.equal(events.length, 1);
    assert.deepEqual([events[0].date, events[0].startTime, events[0].proposalId, events[0].type], ['2026-12-10', '19:00', id, 'rehearsal']);
    // Calendar cancel: only after the event is deleted (owner/admin delete events).
    await assertFails(dbAs(A).doc(propPath(NEON, id)).update({ status: 'canceled', canceledBy: A.memberId, canceledAt: T0, canceledAfterConfirm: true }));
    await assertFails(dbAs(A).doc(`bands/${NEON}/events/reh-${id}`).delete(), 'members cannot delete calendar events');
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(`bands/${NEON}/events/reh-${id}`).delete());
    // Confirmed rehearsals are canceled by owners/admins (the proposer's right is an open decision).
    await assert.rejects(storeAs(A).cancelConfirmed(id, 'reh-' + id, ['nl1']), (e) => e.code === 'permission-denied');
    const done = await storeAs(MEMBERS.nlOwner).cancelConfirmed(id, 'reh-' + id, ['nl2', 'nl3', 'nl4']);
    assert.deepEqual([done.already, done.notified], [false, ['nl2', 'nl3', 'nl4']]);
    assert.equal((await read(propPath(NEON, id))).status, 'canceled');
  });

  test('R10.4b Cancel rehearsal keeps the event: the proposal becomes Canceled only once its event is marked canceled (Dec 9)', async () => {
    await seedRoster();
    const id = await proposeAs(A);
    await storeAs(A).confirm(id, 'o1');
    const OWNER = MEMBERS.nlOwner, ev = `bands/${NEON}/events/reh-${id}`;
    const cancelDoc = { status: 'canceled', canceledBy: OWNER.memberId, canceledAt: T0, canceledAfterConfirm: true, canceledRehearsal: { title: 'x' } };
    // The event is still on and not canceled: refused (directly, and through the store).
    await assertFails(dbAs(OWNER).doc(propPath(NEON, id)).update(cancelDoc), 'event still on');
    await assert.rejects(storeAs(OWNER).cancelRehearsal(id, [], { keepEvent: true, notified: 2 }), (e) => e.code === 'not-canceled');
    // A member can't mark the event canceled; an owner can (Cancel rehearsal's first write).
    await assertFails(dbAs(A).doc(ev).set({ canceled: true }, { merge: true }), 'members cannot cancel calendar events');
    await assertSucceeds(dbAs(OWNER).doc(ev).set({ canceled: true }, { merge: true }));
    // A musician still can't mark the proposal canceled; the owner's store call can, and the event stays.
    await assert.rejects(storeAs(A).cancelRehearsal(id, [], { keepEvent: true }), (e) => e.code === 'permission-denied');
    const done = await storeAs(OWNER).cancelRehearsal(id, ['nl2', 'nl3'], { keepEvent: true, notified: 2 });
    assert.deepEqual([done.already, done.notified], [false, []], 'no second (proposal) notice: the band was told with the gig-change notices');
    const p = await read(propPath(NEON, id));
    assert.deepEqual([p.status, p.canceledAfterConfirm, p.confirmedOptionId], ['canceled', true, 'o1']);
    assert.equal((await read(ev)).canceled, true, 'still on the Calendar, marked canceled');
    assert.deepEqual(await ids(`bands/${NEON}/notices`), []);
    assert.ok((await storeAs(OWNER).cancelRehearsal(id, [], { keepEvent: true })).already, 'a second phone: already canceled');
  });

  test('R10.5 reminders: only owing members, once per reminder id, manual by creator/owner/admin; recipient can read', async () => {
    await seedRoster();
    // A (nl3) proposes and has answered; nl1 (owner), nl2 (admin) and B (nl4) owe.
    const id = await proposeAs(A);
    const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin;
    const at = (h) => () => T0 + h * H;
    const rid = (mid, n, act) => `bands/${NEON}/reminders/${REH.reminderId(id, mid, n, act)}`;
    const outboxDoc = (to, n, mode, by) => ({ to, proposalId: id, reminderNumber: n, mode, title: 't', message: 'm', createdBy: by, createdAt: T0, push: 'disabled' });
    // Not due before 24 h; the creator has answered; nobody reminds themselves.
    let r = await storeAs(B, at(23)).remind(id, ['nl1', 'nl2', 'nl3', 'nl4'], { mode: 'auto', rosterIds: ROSTER });
    assert.deepEqual(r.map((x) => [x.memberId, x.reason]), [['nl1', 'not-due'], ['nl2', 'not-due'], ['nl3', 'already-responded'], ['nl4', 'self']]);
    // Due at 24 h: B's phone sends nl1 and nl2 their first reminder; repeating an hour later does nothing.
    r = await storeAs(B, at(24)).remind(id, ['nl1', 'nl2'], { mode: 'auto', rosterIds: ROSTER });
    assert.deepEqual(r.map((x) => x.reason), ['sent', 'sent']);
    r = await storeAs(A, at(25)).remind(id, ['nl1', 'nl2', 'nl4'], { mode: 'auto', rosterIds: ROSTER });
    assert.deepEqual(r.map((x) => x.reason), ['not-due', 'not-due', 'sent']);
    assert.deepEqual((await ids(`bands/${NEON}/reminders`)).map((x) => x[0]).sort(),
      [REH.reminderId(id, 'nl1', 1), REH.reminderId(id, 'nl2', 1), REH.reminderId(id, 'nl4', 1)].sort());
    // A written reminder can never be rewritten (retries can't send twice).
    await assertFails(dbAs(B).doc(rid('nl2', 1)).set(outboxDoc('nl2', 1, 'auto', B.memberId)));
    // Recipient reads theirs; the sender reads what they sent; another member cannot.
    await assertSucceeds(dbAs(ADMIN).doc(rid('nl2', 1)).get());
    await assertSucceeds(dbAs(B).doc(rid('nl2', 1)).get());
    await assertSucceeds(dbAs(B).collection(`bands/${NEON}/reminders`).where('to', '==', 'nl4').get());
    await assertFails(dbAs(A).doc(rid('nl1', 1)).get(), 'A neither sent nor received nl1\'s reminder');
    await assertFails(dbAs(MEMBERS.nlGuest).doc(rid('nl1', 1)).get());
    await assertFails(dbAs(MEMBERS.vsOwner).doc(rid('nl1', 1)).get());
    // Manual: B is neither creator nor owner/admin -> refused by the rules.
    await assertFails(dbAs(B).doc(rid('nl2', 2, 'x1')).set(outboxDoc('nl2', 2, 'manual', B.memberId)));
    // Owner sends manual reminders; a double tap with the same action id sends once.
    const stOwner = storeAs(OWNER, at(26));
    const [m1, m2] = await Promise.all([
      stOwner.remind(id, ['nl2'], { mode: 'manual', actionId: 'tap1', rosterIds: ROSTER }),
      stOwner.remind(id, ['nl2'], { mode: 'manual', actionId: 'tap1', rosterIds: ROSTER })
    ]);
    assert.deepEqual([...m1, ...m2].map((x) => x.reason).sort(), ['duplicate', 'sent']);
    // A nudge can carry a short personal note: the recipient reads it; the history records who, when, whom, what.
    r = await stOwner.remind(id, ['nl1'], { mode: 'manual', actionId: 'tapNote', rosterIds: ROSTER, note: 'Need your answer by Thursday' });
    assert.deepEqual(r.map((x) => x.reason), ['self']);
    const stAdmin = storeAs(ADMIN, at(26));
    r = await stAdmin.remind(id, ['nl1'], { mode: 'manual', actionId: 'tapNote', rosterIds: ROSTER, note: 'Need your answer by Thursday' });
    assert.deepEqual(r.map((x) => x.reason), ['sent']);
    const noted = (await ids(`bands/${NEON}/reminders`)).find((x) => x[0] === REH.reminderId(id, 'nl1', 2, 'tapNote'));
    assert.equal(noted && noted[1].note, 'Need your answer by Thursday');
    let hist = null;
    await testEnv.withSecurityRulesDisabled(async (ctx) => { hist = (await ctx.firestore().doc(`bands/${NEON}/proposals/${id}`).get()).data().reminderState.nl1.history; });
    assert.deepEqual(hist.filter((h) => h.mode === 'manual').map((h) => [h.sentBy, h.note, h.actionId]), [['nl2', 'Need your answer by Thursday', 'tapNote']]);
    // Notes only on manual nudges, at most 200 characters.
    await assertFails(dbAs(OWNER).doc(rid('nl2', 2, 'n-auto')).set(Object.assign(outboxDoc('nl2', 2, 'auto', OWNER.memberId), { note: 'hi' })), 'no note on automatic reminders');
    await assertFails(dbAs(OWNER).doc(rid('nl2', 2, 'n-long')).set(Object.assign(outboxDoc('nl2', 2, 'manual', OWNER.memberId), { note: 'x'.repeat(201) })), 'note too long');
    await assertSucceeds(dbAs(OWNER).doc(rid('nl2', 2, 'n-ok')).set(Object.assign(outboxDoc('nl2', 2, 'manual', OWNER.memberId), { note: 'x'.repeat(200) })));
    // B answers; a manual reminder to B is then skipped, and refused if written directly.
    await storeAs(B).vote(id, 'cant');
    r = await stOwner.remind(id, ['nl4'], { mode: 'manual', actionId: 'tap2', rosterIds: ROSTER });
    assert.deepEqual(r.map((x) => x.reason), ['already-responded']);
    await assertFails(dbAs(OWNER).doc(rid('nl4', 2, 'tap3')).set(outboxDoc('nl4', 2, 'manual', OWNER.memberId)));
    // Canceled: nothing more is sent, automatic or manual.
    await stOwner.cancel(id);
    r = await storeAs(B, at(60)).remind(id, ['nl2'], { mode: 'auto', rosterIds: ROSTER });
    assert.deepEqual(r.map((x) => x.reason), ['canceled']);
    await assertFails(dbAs(OWNER).doc(rid('nl2', 3, 'tap4')).set(outboxDoc('nl2', 3, 'manual', OWNER.memberId)));
  });

  test('R10.6 activity: band members read the log; entries are written as yourself and never edited; counters are per member', async () => {
    await seedRoster();
    const id = await proposeAs(A);
    const log = await assertSucceeds(dbAs(MEMBERS.nlOwner).collection(`bands/${NEON}/activityLog`).get());
    assert.deepEqual(log.docs.map((d) => [d.data().who, d.data().action]), [[A.memberId, 'proposal.create']]);
    await assertFails(dbAs(MEMBERS.nlGuest).collection(`bands/${NEON}/activityLog`).get());
    await assertFails(dbAs(MEMBERS.vsMember).collection(`bands/${NEON}/activityLog`).get());
    await assertFails(dbAs(A).collection(`bands/${NEON}/activityLog`).add({ who: B.memberId, action: 'proposal.vote', target: id, summary: 'spoof', ts: FieldValue.serverTimestamp() }));
    await assertFails(dbAs(A).doc(log.docs[0].ref.path).update({ summary: 'rewritten' }));
    await assertFails(dbAs(MEMBERS.nlOwner).doc(log.docs[0].ref.path).delete());
    const counters = (mid) => paths.bandCollection(NEON, 'activity') + '/' + mid;
    await assertSucceeds(dbAs(A).doc(counters(A.memberId)).set({ memberId: A.memberId, total: { open_app: 1 } }));
    await assertFails(dbAs(A).doc(counters(B.memberId)).set({ memberId: B.memberId, total: {} }));
    await assertFails(dbAs(B).doc(counters(A.memberId)).get());
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(counters(A.memberId)).get());
    await assertFails(dbAs(MEMBERS.vsOwner).doc(counters(A.memberId)).get());
  });

  test('R10.7 two phones sweep at the same moment: each due reminder is written once; a reload sends nothing more (request 148)', async () => {
    await seedRoster();
    const id = await proposeAs(A);   // nl3 proposed; nl1, nl2, nl4 owe
    const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin;
    const late = () => T0 + 25 * H;
    const phones = [storeAs(OWNER, late), storeAs(ADMIN, late), storeAs(B, late)];
    for (const st of phones) await st.ready;
    const runs = await Promise.all(phones.map((st) => st.remind(id, ['nl1', 'nl2', 'nl4'], { mode: 'auto', rosterIds: ROSTER })));
    const sentBy = runs.map((r) => r.filter((x) => x.sent).map((x) => x.memberId));
    const out = (await ids(`bands/${NEON}/reminders`)).map(([k]) => k).sort();
    assert.deepEqual(out, ['nl1', 'nl2', 'nl4'].map((m) => REH.reminderId(id, m, 1)).sort(), 'one reminder each: ' + JSON.stringify(sentBy));
    assert.ok(!sentBy[0].includes('nl1') && !sentBy[1].includes('nl2') && !sentBy[2].includes('nl4'), 'never to yourself: ' + JSON.stringify(sentBy));
    const again = await storeAs(OWNER, () => T0 + 25 * H + 60000).remind(id, ['nl2', 'nl4'], { mode: 'auto', rosterIds: ROSTER });
    assert.deepEqual(again.map((x) => x.reason), ['not-due', 'not-due']);
    for (const st of phones) st.dispose();
  });

  test('R10.8 Re-propose: the proposer or a leader asks everyone who owes again in one write; a plain member can\'t', async () => {
    await seedRoster();
    const id = await proposeAs(A);
    await storeAs(B).vote(id, { o1: 'yes', o2: 'no' });
    await assert.rejects(storeAs(B, () => T0 + 30 * H).repropose(id, ROSTER), (e) => e.code === 'permission-denied');
    const r = await storeAs(A, () => T0 + 30 * H).repropose(id, ROSTER, {});
    assert.deepEqual(r.asked.sort(), ['nl1', 'nl2']);
    const p = await read(propPath(NEON, id));
    assert.equal(p.reopenedAt, T0 + 30 * H);
    assert.match(p.editHistory.at(-1).changes[0], /^Re-proposed: asked 2 people again$/);
    const out = (await ids(`bands/${NEON}/reminders`)).map(([k, v]) => [k, v.to, v.mode, v.note]).sort();
    assert.deepEqual(out, ['nl1', 'nl2'].map((m) => [REH.reminderId(id, m, 1, 'rp' + (T0 + 30 * H)), m, 'manual', 'Re-proposed: please answer']).sort());
    await assertFails(dbAs(B).doc(propPath(NEON, id)).update({ reopenedAt: 5, updatedBy: B.memberId, updatedAt: 5, editHistory: [] }));
  });

  test('R10.9 an expired proposal can be deleted from history by its proposer or a leader; a confirmed one can\'t', async () => {
    await seedRoster();
    const one = (id, date, now) => REH.newProposal({ id, by: A.memberId, now, options: [{ date, startTime: '19:00', endTime: '' }], expectedResponderIds: ROSTER });
    const past = one('x-old', '2026-01-05', Date.UTC(2026, 0, 2));
    const done = Object.assign(one('x-conf', '2026-01-05', Date.UTC(2026, 0, 2)), { status: 'confirmed' });
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const d of [past, done]) await ctx.firestore().doc(propPath(NEON, d.id)).set(d);
    });
    await assertFails(dbAs(B).doc(propPath(NEON, 'x-old')).delete(), 'a member who didn\'t propose it');
    await assertFails(dbAs(MEMBERS.nlGuest).doc(propPath(NEON, 'x-old')).delete());
    await assertFails(dbAs(MEMBERS.vsOwner).doc(propPath(NEON, 'x-old')).delete(), 'another band\'s owner');
    await assertFails(dbAs(MEMBERS.nlOwner).doc(propPath(NEON, 'x-conf')).delete(), 'a confirmed one stays');
    await assert.rejects(storeAs(A, () => Date.now()).remove('x-conf'), (e) => e.code === 'closed');
    assert.deepEqual(await storeAs(A, () => Date.now()).removeExpired('x-old'), { deleted: true });
    assert.equal(await read(propPath(NEON, 'x-old')), undefined);
    assert.ok((await ids(`bands/${NEON}/activityLog`)).some(([, v]) => v.action === 'proposal.delete'));
  });

  test('R10.10 REH-DELETE: the proposer, an owner or an admin deletes an open or canceled proposal for the whole band, votes and all; a plain member, a guest and an outsider can\'t', async () => {
    await seedRoster();
    const one = (id, status) => Object.assign(REH.newProposal({ id, by: A.memberId, now: Date.now(), options: [{ date: '2099-01-05', startTime: '19:00', endTime: '' }], expectedResponderIds: ROSTER }),
      status === 'canceled' ? { status, canceledBy: A.memberId, canceledAt: Date.now() } : {});
    const ids5 = ['d-owner', 'd-admin', 'd-prop', 'd-canceled', 'd-store'];
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const id of ids5) await ctx.firestore().doc(propPath(NEON, id)).set(one(id, id === 'd-canceled' ? 'canceled' : 'open'));
    });
    await storeAs(B).vote('d-store', { [ (await read(propPath(NEON, 'd-store'))).options[0].id ]: 'yes' });   // a vote on it
    // Refused: a plain member who didn't propose it, a guest, another band's owner (open and canceled alike).
    for (const id of ['d-owner', 'd-canceled']) {
      await assertFails(dbAs(B).doc(propPath(NEON, id)).delete(), 'a plain member');
      await assertFails(dbAs(MEMBERS.nlGuest).doc(propPath(NEON, id)).delete(), 'a guest');
      await assertFails(dbAs(MEMBERS.vsOwner).doc(propPath(NEON, id)).delete(), 'an outsider');
    }
    await assert.rejects(storeAs(B).remove('d-store'), (e) => e.code === 'permission-denied', 'the store refuses a plain member too');
    // Allowed: the owner, an admin, the member who proposed it; a canceled one from history.
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(propPath(NEON, 'd-owner')).delete());
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(propPath(NEON, 'd-admin')).delete());
    await assertSucceeds(dbAs(A).doc(propPath(NEON, 'd-prop')).delete());
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(propPath(NEON, 'd-canceled')).delete());
    // Through the app's store: one transaction, the proposal (its votes are on it) and an activity line naming it.
    const gone = await storeAs(A).remove('d-store');
    assert.deepEqual({ already: gone.already, voted: gone.voted }, { already: false, voted: [B.memberId] });
    // REH-DELETE-PUSH: the phone alert is sent from this line, so its id has to be the real one.
    const line = await read(`bands/${NEON}/activityLog/${gone.activityId}`);
    assert.equal(line.action, 'proposal.delete'); assert.equal(line.who, A.memberId);
    assert.deepEqual(await storeAs(A).remove('d-store'), { already: true, voted: [] }, 'a second tap finds it gone');
    for (const id of ids5) assert.equal(await read(propPath(NEON, id)), undefined, id);
    const log = (await ids(`bands/${NEON}/activityLog`)).map(([, v]) => v).filter((v) => v.action === 'proposal.delete' && v.target === 'd-store');
    assert.equal(log.length, 1); assert.equal(log[0].who, A.memberId);
  });
});

// ── 11. Backend reminder sweep for private bands (simulated clock, push off) ──
describe('R11 backend rehearsal reminder sweep (functions/src/bandProposalReminderSweep.js)', () => {
  const REH = require('../../js/oot-rehearsal.js');
  const SWEEP = require('../../functions/src/bandProposalReminderSweep.js');
  const T0 = new Date(2026, 10, 30, 12, 0, 0).getTime();
  const H = 3600 * 1000;
  test('R11.1 sends each due reminder once per band, skips answered/canceled, ignores the shared collection, push stays off', async () => {
    const OPTS = [{ date: '2026-12-10', startTime: '19:00' }];
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const [b, ids] of [[NEON, ['nl1', 'nl2', 'nl3']], [VELVET, ['vs1', 'vs2']]]) {
        for (const id of ids) await db.doc(paths.rosterMember(b, id)).set({ name: id, status: 'active' });
      }
      // Same proposal id in both bands; a canceled one; a legacy shared proposal.
      await db.doc(`bands/${NEON}/proposals/p-1`).set(REH.newProposal({ id: 'p-1', by: 'nl1', now: T0, options: OPTS, expectedResponderIds: ['nl1', 'nl2', 'nl3'] }));
      await db.doc(`bands/${VELVET}/proposals/p-1`).set(REH.newProposal({ id: 'p-1', by: 'vs1', now: T0, options: OPTS, expectedResponderIds: ['vs1', 'vs2'] }));
      await db.doc(`bands/${NEON}/proposals/p-2`).set({ ...REH.newProposal({ id: 'p-2', by: 'nl1', now: T0, options: OPTS, expectedResponderIds: ['nl1', 'nl2'] }), status: 'canceled' });
      await db.doc('proposals/p-1').set({ id: 'p-1', status: 'open', date: '2026-12-10', proposedAt: T0, responses: {}, expectedResponderIds: ['1', '2'] });
    });
    let res;
    const sweep = async (h) => { await testEnv.withSecurityRulesDisabled(async (ctx) => { res = await SWEEP.runBandProposalReminderSweep({ db: ctx.firestore(), nowMs: T0 + h * H, env: {} }); }); return res; };
    let r = await sweep(23);
    assert.deepEqual([r.mode, r.push, r.scanned, r.sent.length], ['dry-run', 'disabled', 2, 0], 'scans only the two open band proposals');
    // nl3 answers at 23.5 h, just before the 24 h sweep.
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const ref = ctx.firestore().doc(`bands/${NEON}/proposals/p-1`);
      const p = Object.assign({}, (await ref.get()).data(), { id: 'p-1' });
      await ref.update(REH.votePatch(p, 'nl3', REH.cantAnswers(p), T0 + 23.5 * H).patch);
    });
    // REMINDER-AWAKE (Dec 24): never overnight, so the hours are where 24 h and then 10 h land in waking hours.
    const AWAKE = require('../../js/oot-asks.js').awake;
    const h1 = (AWAKE(T0 + 24 * H) - T0) / H;
    r = await sweep(h1);
    assert.deepEqual(r.sent.map((x) => [x.bandId, x.memberId, x.notificationId, x.push]).sort(),
      [[NEON, 'nl2', 'reh-p-1-nl2-r1', 'disabled'], [VELVET, 'vs2', 'reh-p-1-vs2-r1', 'disabled']]);
    assert.match(r.sent[0].idempotencyUuid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    // A retry an hour later sends nothing; 10 h on (or 9 AM after a night) the second reminder goes out.
    assert.equal((await sweep(h1 + 1)).sent.length, 0);
    r = await sweep((AWAKE(T0 + (h1 + 10) * H) - T0) / H);
    assert.deepEqual(r.sent.map((x) => x.notificationId).sort(), ['reh-p-1-nl2-r2', 'reh-p-1-vs2-r2']);
    const neonOutbox = await listOutbox(NEON);
    assert.deepEqual(neonOutbox.map((d) => [d.id, d.to, d.reminderNumber, d.createdBy, d.push]),
      [['reh-p-1-nl2-r1', 'nl2', 1, 'backend-scheduler', 'disabled'], ['reh-p-1-nl2-r2', 'nl2', 2, 'backend-scheduler', 'disabled']]);
    assert.equal((await listOutbox(VELVET)).length, 2);
  });
  async function listOutbox(b) {
    let out;
    await testEnv.withSecurityRulesDisabled(async (ctx) => { out = (await ctx.firestore().collection(`bands/${b}/reminders`).get()).docs.map((d) => Object.assign({ id: d.id }, d.data())); });
    return out.sort((a, b2) => a.id < b2.id ? -1 : 1);
  }
});

// ── 12. Who can vote, cancellation of confirmed rehearsals, notices ────────
describe('R12 voters follow the membership; canceling a confirmed rehearsal; notices', () => {
  const REH = require('../../js/oot-rehearsal.js');
  let FieldValue = null;
  before(async () => {
    const fb = (await import('firebase/compat/app')).default;
    await import('firebase/compat/firestore');
    FieldValue = fb.firestore.FieldValue;
  });
  const T0 = Date.now();
  // Runs on the real clock, so the date is always ahead (a fixed date expires: PROPOSAL-NEVER-CLOSES).
  const AHEAD = REH.todayKey(T0 + 10 * 24 * 3600 * 1000);
  const OPTS = [{ date: AHEAD, startTime: '19:00', endTime: '21:00' }];
  async function seedRoster() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const m of Object.values(MEMBERS)) {
        await db.doc(paths.rosterMember(m.bandId, m.memberId)).set({ name: m.displayName, status: m.status, role: m.role, uid: m.uid });
      }
    });
  }
  const storeAs = (member) => REH.create({ config: { setlists: { mode: 'band', bandId: member.bandId } }, getSession: () => openAs(member), bandAccess: ACCESS, FieldValue });
  const sessionAs = (member) => openAs(member);
  async function read(path) { let out; await testEnv.withSecurityRulesDisabled(async (ctx) => { const d = await ctx.firestore().doc(path).get(); out = d.exists ? d.data() : null; }); return out; }
  async function list(path) { let out; await testEnv.withSecurityRulesDisabled(async (ctx) => { out = (await ctx.firestore().collection(path).get()).docs.map((d) => [d.id, d.data()]); }); return out; }

  test('R12.1 roles change in the membership and the roster together, or not at all', async () => {
    await seedRoster();
    const guest = MEMBERS.nlGuest;
    // Admin promotes the guest: both documents in one batch.
    await assertSucceeds((await sessionAs(MEMBERS.nlAdmin)).setMemberRole(guest.uid, 'member'));
    assert.equal((await read(paths.rosterMember(NEON, guest.memberId))).role, 'member');
    assert.equal((await read(paths.membership(NEON, guest.uid))).role, 'member');
    // Changing only one of the two is refused.
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(paths.membership(NEON, guest.uid)).update({ role: 'guest' }));
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(paths.rosterMember(NEON, guest.memberId)).update({ role: 'guest' }));
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(paths.rosterMember(NEON, B.memberId)).update({ role: 'owner', uid: B.uid }));
    // A member cannot change their own role through the roster.
    await assertFails(dbAs(B).doc(paths.rosterMember(NEON, B.memberId)).update({ role: 'admin' }));
    // Removing a member updates both.
    await assertSucceeds((await sessionAs(MEMBERS.nlOwner)).setMemberRole(B.uid, null, 'removed'));
    assert.equal((await read(paths.rosterMember(NEON, B.memberId))).status, 'removed');
  });

  test('R12.2 votes and reminders follow who can vote now: a guest can\'t vote or be reminded; a promoted guest can', async () => {
    await seedRoster();
    const st = storeAs(A);
    const id = await st.create({ title: 'Neon run-through', location: 'Room 4', options: OPTS }, ['nl1', 'nl2', 'nl3', 'nl4']);
    const guest = MEMBERS.nlGuest;
    const remindDoc = (to) => ({ to, proposalId: id, reminderNumber: 1, mode: 'manual', title: 't', message: 'm', createdBy: 'nl1', createdAt: T0, push: 'disabled' });
    await assertFails(dbAs(MEMBERS.nlOwner).doc(`bands/${NEON}/reminders/${REH.reminderId(id, guest.memberId, 1, 'g')}`).set(remindDoc(guest.memberId)), 'guest is never reminded');
    await assertFails(dbAs(guest).doc(`bands/${NEON}/proposals/${id}`).get());
    await (await sessionAs(MEMBERS.nlOwner)).setMemberRole(guest.uid, 'member');
    // Now a member: can vote although not on the list stored when it was posted.
    assert.equal(await storeAs(guest).vote(id, 'cant'), 'cant');
    assert.equal((await read(`bands/${NEON}/proposals/${id}`)).responses[guest.memberId], 'cant');
    // Removed: no reminders.
    await (await sessionAs(MEMBERS.nlOwner)).setMemberRole(B.uid, null, 'removed');
    await assertFails(dbAs(MEMBERS.nlOwner).doc(`bands/${NEON}/reminders/${REH.reminderId(id, B.memberId, 1, 'r')}`).set(remindDoc(B.memberId)));
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(`bands/${NEON}/reminders/${REH.reminderId(id, 'nl2', 1, 'ok')}`).set(remindDoc('nl2')));
  });

  test('R12.3 canceling a confirmed rehearsal: owners/admins only, one notice per bandmate even from two phones', async () => {
    await seedRoster();
    const id = await storeAs(A).create({ title: 'Neon run-through', location: 'Room 4', options: OPTS }, ['nl1', 'nl2', 'nl3', 'nl4']);
    await storeAs(A).confirm(id, 'o1');
    const everyone = ['nl1', 'nl2', 'nl3', 'nl4', 'nl5'];
    await assert.rejects(storeAs(A).cancelRehearsal(id, everyone), (e) => e.code === 'permission-denied');
    // A forged notice outside the cancel transaction is refused.
    await assertFails(dbAs(MEMBERS.nlOwner).doc(`bands/${NEON}/notices/cancel-${id}-nl3`).set({ to: 'nl3', kind: 'rehearsal-canceled', proposalId: id, title: 't', message: 'm', createdBy: 'nl1', createdAt: T0, seenAt: null }));
    const [r1, r2] = await Promise.all([storeAs(MEMBERS.nlOwner).cancelRehearsal(id, everyone), storeAs(MEMBERS.nlAdmin).cancelRehearsal(id, everyone)]);
    assert.equal([r1, r2].filter((r) => !r.already).length, 1, 'one cancel wins');
    const winner = !r1.already ? 'nl1' : 'nl2';
    const notices = await list(`bands/${NEON}/notices`);
    assert.deepEqual(notices.map((n) => n[1].to).sort(), everyone.filter((x) => x !== winner));
    assert.equal(notices.length, 4, 'exactly one notice per bandmate');
    assert.equal(await read(`bands/${NEON}/events/reh-${id}`), null);
    assert.equal(await read(`bands/${NEON}/agendas/reh-${id}`), null);
    const p = await read(`bands/${NEON}/proposals/${id}`);
    assert.deepEqual([p.status, p.canceledAfterConfirm, p.canceledRehearsal.date, p.canceledRehearsal.location, p.confirmedOptionId], ['canceled', true, AHEAD, 'Room 4', 'o1']);
    // The recipient reads theirs and can only mark it seen; others can't read it.
    const mine = `bands/${NEON}/notices/cancel-${id}-nl3`;
    await assertSucceeds(dbAs(A).doc(mine).get());
    await assertSucceeds(dbAs(MEMBERS.nlGuest).collection(`bands/${NEON}/notices`).where('to', '==', 'nl5').get());
    await assertFails(dbAs(B).doc(mine).get());
    await assertFails(dbAs(MEMBERS.vsOwner).doc(mine).get());
    await assertFails(dbAs(A).doc(mine).update({ message: 'edited' }));
    await assertSucceeds(dbAs(A).doc(mine).update({ seenAt: Date.now() }));
    await assertFails(dbAs(A).doc(mine).delete());
  });
});

// ── 13. Availability (blackout events): own entries, admin corrections, band blackouts ──
describe('R13 availability entries', () => {
  const AV = require('../../js/oot-availability.js');
  const ev = (b, id) => paths.bandCollection(b, 'events') + '/' + id;
  const entry = (who, by, extra) => AV.buildEntries(Object.assign({ ids: ['x'], dates: ['2026-12-03'], scope: 'member', member: { id: who, name: who }, me: by, now: 1 }, extra || {}))[0];
  test('R13.1 a member writes and removes only their own; another member cannot change it', async () => {
    await assertSucceeds(dbAs(A).doc(ev(NEON, 'av-1')).set(entry(A.memberId, A.memberId, { startTime: '18:00', endTime: '23:00' })));
    await assertFails(dbAs(B).doc(ev(NEON, 'av-1')).set(entry(A.memberId, B.memberId)), 'not your entry');
    await assertFails(dbAs(B).doc(ev(NEON, 'av-1')).update({ note: 'changed', updatedBy: B.memberId }));
    await assertFails(dbAs(B).doc(ev(NEON, 'av-1')).set({ ...entry(B.memberId, B.memberId), type: 'gig' }), 'cannot take it over');
    await assertFails(dbAs(B).doc(ev(NEON, 'av-1')).delete());
    await assertFails(dbAs(B).doc(ev(NEON, 'av-2')).set(entry(A.memberId, B.memberId)), 'cannot create one for someone else');
    await assertFails(dbAs(A).doc(ev(NEON, 'av-3')).set({ ...entry(A.memberId, A.memberId), updatedBy: B.memberId }), 'writer must be recorded truthfully');
    await assertFails(dbAs(MEMBERS.nlGuest).doc(ev(NEON, 'av-4')).set(entry('nl5', 'nl5')));
    await assertSucceeds(dbAs(A).doc(ev(NEON, 'av-1')).delete(), 'members can remove their own');
  });
  test('R13.2 owners/admins correct a bandmate\'s entry on their behalf (marked); band blackouts are owner/admin only', async () => {
    await assertSucceeds(dbAs(A).doc(ev(NEON, 'av-1')).set(entry(A.memberId, A.memberId)));
    const fixed = entry(A.memberId, MEMBERS.nlAdmin.memberId, { startTime: '18:00', endTime: '19:00' });
    assert.equal(fixed.onBehalf, true);
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(ev(NEON, 'av-1')).set(fixed));
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(ev(NEON, 'av-1')).set({ ...fixed, onBehalf: false }), 'an on-behalf edit must say so');
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(ev(NEON, 'av-1')).delete());
    const band = AV.buildEntries({ ids: ['b'], dates: ['2026-12-05'], scope: 'band', me: 'nl2', now: 1 })[0];
    await assertSucceeds(dbAs(MEMBERS.nlAdmin).doc(ev(NEON, 'band-1')).set(band));
    await assertFails(dbAs(A).doc(ev(NEON, 'band-2')).set({ ...band, updatedBy: A.memberId }));
    await assertFails(dbAs(A).doc(ev(NEON, 'band-1')).delete());
    // Same record id in the other band is separate.
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(ev(VELVET, 'av-1')).set(entry('vs2', 'nl2')));
  });
  test('R13.3 losing admin while editing: the next save on someone else\'s entry is refused', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const m of Object.values(MEMBERS)) await ctx.firestore().doc(paths.rosterMember(m.bandId, m.memberId)).set({ name: m.displayName, status: m.status, role: m.role, uid: m.uid });
    });
    await assertSucceeds(dbAs(A).doc(ev(NEON, 'av-1')).set(entry(A.memberId, A.memberId)));
    await assertSucceeds((await openAs(MEMBERS.nlOwner)).setMemberRole(MEMBERS.nlAdmin.uid, 'member'));
    await assertFails(dbAs(MEMBERS.nlAdmin).doc(ev(NEON, 'av-1')).set(entry(A.memberId, 'nl2')));
  });
});

// ── 14. Create a band, invite, join (js/oot-band-setup.js) ────────────────
describe('R14 create a band, invite and join through the rules', () => {
  const SETUP = require('../../js/oot-band-setup.js');
  const HREF = 'http://127.0.0.1/app/?x=1';
  const RICH = 'uid-rich', MARY = 'uid-mary', DRUM = 'uid-drummer', OUT = 'uid-outsider';
  const as = (uid) => testEnv.authenticatedContext(uid).firestore();
  async function read(path) { let out; await testEnv.withSecurityRulesDisabled(async (ctx) => { const d = await ctx.firestore().doc(path).get(); out = d.exists ? d.data() : null; }); return out; }

  // No approval step: any signed-in account starts a band (R24 covers the 3-band cap).
  test('R14.1 an account creates a band and becomes its owner; nobody can fake ownership', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    assert.match(bandId, /^out-of-time-[a-z0-9]{4}$/);
    assert.deepEqual((await read(`bands/${bandId}/memberships/${RICH}`)).role, 'owner');
    assert.deepEqual((await read(`bands/${bandId}/members/${RICH}`)).role, 'owner');
    await assertFails(dbSignedOut().doc('bands/anon-band').set({ bandId: 'anon-band', name: 'x', ownerUid: 'x', createdAt: 1, createdBy: 'x' }));
    // A band naming someone else as owner, or without the owner's membership, is refused.
    await assertFails(as(MARY).doc('bands/fake-1').set({ bandId: 'fake-1', name: 'Fake', ownerUid: RICH, createdAt: 1, createdBy: MARY }));
    await assertFails(as(MARY).doc('bands/fake-2').set({ bandId: 'fake-2', name: 'Fake', ownerUid: MARY, createdAt: 1, createdBy: MARY }));
    // Mary can't make herself owner of Rich's existing band, or a member without an invitation.
    await assertFails(as(MARY).doc(`bands/${bandId}/memberships/${MARY}`).set({ uid: MARY, memberId: MARY, role: 'owner', status: 'active', displayName: 'Mary', joinedAt: 1 }));
    await assertFails(as(MARY).doc(`bands/${bandId}/memberships/${MARY}`).set({ uid: MARY, memberId: MARY, role: 'member', status: 'active', displayName: 'Mary', joinedAt: 1, inviteToken: 'x'.repeat(24) }));
    await assertFails(as(MARY).doc(`bands/${bandId}`).get());
  });

  // MEMBER-COLOR-DISTINCT (Dec 24): the colour came from the clock, so two bandmates could share one (Dana and Jo, both
  // blue, in the chat lesson). Five musicians join one after another at the same moment (the clock alone would give them
  // all the same colour): every one gets a colour of their own, through the real rules (no rule change).
  test('R14.15 five musicians join one after another: six people, six different colours', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    const now = Date.now(), who = ['uid-c1', 'uid-c2', 'uid-c3', 'uid-c4', 'uid-c5'];
    for (const uid of who) {
      const inv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, href: HREF });
      assert.equal((await SETUP.joinBand(as(uid), { bandId, token: inv.token, uid, displayName: 'Musician ' + uid.slice(-1), now })).already, false);
    }
    const colors = [];
    for (const uid of [RICH, ...who]) colors.push((await read(`bands/${bandId}/members/${uid}`)).color);
    assert.equal(new Set(colors).size, 6, 'all different: ' + colors.join(' '));
    assert.equal(SETUP.joinColor(now), SETUP.joinColor(now), 'the clock alone gives one colour to everyone joining at once');
    // All 8 taken: the clock's pick again.
    assert.equal(SETUP.distinctColor(['#4a9eff', '#06d6a0', '#f5c518', '#c47dff', '#ff8a5c', '#ff6b9a', '#5ce1e6', '#a3e635'], now), SETUP.joinColor(now));
    assert.equal(SETUP.distinctColor(['#4A9EFF'], now), '#06d6a0', 'case does not matter');
  });

  // BAND-TIMEZONE (Dec 24): automatic reminders keep to the band's waking hours on the band's own clock. A new band takes
  // its creator's phone zone; a band made before that gets it from the first owner or admin to open the app.
  test('R14.16 BAND-TIMEZONE: a new band stores its zone; an older band gets one filled in by an owner or admin, never by a musician', async () => {
    if (/r968-closed/.test(process.env.OOT_RULES_FILE || '') && !fs.readFileSync(process.env.OOT_RULES_FILE, 'utf8').includes('bandZoneOk')) {
      // Production rules from before BAND-TIMEZONE (the app may be published first): a band still starts, without its
      // zone, and the owner's next open fills it in (the owner may change the band record).
      const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Low Tide Trio', displayName: 'Rich', timeZone: 'America/Los_Angeles' });
      assert.equal((await read(`bands/${bandId}`)).timeZone, undefined, 'started without the zone');
      await assertSucceeds(as(RICH).doc(`bands/${bandId}`).update({ timeZone: 'America/Los_Angeles' }));
      return;
    }
    const made = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Low Tide Trio', displayName: 'Rich', timeZone: 'America/Los_Angeles' });
    assert.equal((await read(`bands/${made.bandId}`)).timeZone, 'America/Los_Angeles');
    // Without one given, the creating device's zone (here, this test's).
    const dflt = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Second Trio', displayName: 'Rich' });
    assert.equal((await read(`bands/${dflt.bandId}`)).timeZone, Intl.DateTimeFormat().resolvedOptions().timeZone);
    // A malformed zone is refused at create (written by hand).
    await assertFails(as(MARY).doc('bands/bad-zone').set({ bandId: 'bad-zone', name: 'x', ownerUid: MARY, createdAt: 1, createdBy: MARY, timeZone: 'Not a zone; drop' }));
    // An older band with no zone: an admin fills it in once; a musician can't; an admin can't change it after.
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Old Band', displayName: 'Rich', timeZone: '' });
    assert.equal((await read(`bands/${bandId}`)).timeZone, undefined, 'made before: no zone');
    const inv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Old Band', inviterName: 'Rich', memberId: RICH });
    await SETUP.joinBand(as(DRUM), { bandId, token: inv.token, uid: DRUM, displayName: 'Jo' });
    const inv2 = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Old Band', inviterName: 'Rich', memberId: RICH });
    await SETUP.joinBand(as(MARY), { bandId, token: inv2.token, uid: MARY, displayName: 'Sam' });
    await (await ACCESS.openBand(as(RICH), { bandId, uid: RICH })).setMemberRole(MARY, 'admin');
    await assertFails(as(DRUM).doc(`bands/${bandId}`).update({ timeZone: 'America/New_York' }), 'a musician can\'t set it');
    await assertFails(as(MARY).doc(`bands/${bandId}`).update({ timeZone: 'x'.repeat(65) }), 'too long');
    await assertFails(as(MARY).doc(`bands/${bandId}`).update({ timeZone: 'America/Chicago', name: 'Renamed' }), 'an admin fills in the zone only');
    await assertSucceeds(as(MARY).doc(`bands/${bandId}`).update({ timeZone: 'America/Chicago' }));
    await assertFails(as(MARY).doc(`bands/${bandId}`).update({ timeZone: 'America/Denver' }), 'an admin can\'t change it once set');
    // The owner can correct it (the band's settings are the owner's), but only to a zone-shaped name.
    await assertSucceeds(as(RICH).doc(`bands/${bandId}`).update({ timeZone: 'America/Denver' }));
    await assertFails(as(RICH).doc(`bands/${bandId}`).update({ timeZone: 42 }));
  });

  test('R14.2 invitations: owner creates; the link holder sees the band name; join once; expired/revoked refused', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    await assertFails(as(DRUM).doc(`bands/${bandId}/invites/${'y'.repeat(24)}`).set({ bandId, bandName: 'x', invitedByName: 'x', createdBy: DRUM, createdAt: 1, expiresAt: Date.now() + 1000, status: 'active', role: 'member' }), 'non-members cannot invite');
    const inv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, href: HREF });
    assert.equal(inv.link, `http://127.0.0.1/app/?x=1&join=${bandId}.${inv.token}`);
    assert.deepEqual(SETUP.parseJoin(`${bandId}.${inv.token}`), { bandId, token: inv.token });
    // Anyone with the link (even signed out) can read who invited them; nobody can list invitations.
    assert.equal((await SETUP.readInvite(dbSignedOut(), bandId, inv.token)).bandName, 'Out of Time');
    await assertFails(as(DRUM).collection(`bands/${bandId}/invites`).get());
    // Drummer joins; retrying writes nothing new.
    assert.deepEqual(await joined(as(DRUM), { bandId, token: inv.token, uid: DRUM, displayName: 'Dex Drums' }), { already: false, bandId, role: 'member', bandName: 'Out of Time' });
    assert.deepEqual(await joined(as(DRUM), { bandId, token: inv.token, uid: DRUM, displayName: 'Dex Drums' }), { already: true, bandId, role: 'member' });
    assert.equal((await read(`bands/${bandId}/members/${DRUM}`)).name, 'Dex Drums');
    await assertSucceeds(as(DRUM).doc(`bands/${bandId}`).get());
    // A member can't promote themselves through a second write.
    await assertFails(as(DRUM).doc(`bands/${bandId}/memberships/${DRUM}`).update({ role: 'owner' }));
    // Revoked: refused.
    const inv2 = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    await SETUP.revokeInvite(as(RICH), bandId, inv2.token, RICH);
    await assert.rejects(SETUP.joinBand(as(OUT), { bandId, token: inv2.token, uid: OUT, displayName: 'Outsider' }), (e) => e.code === 'invite-revoked');
    await assertFails(as(OUT).doc(`bands/${bandId}/memberships/${OUT}`).set({ uid: OUT, memberId: OUT, role: 'member', status: 'active', displayName: 'O', joinedAt: 1, inviteToken: inv2.token }), 'rules refuse a revoked invitation too');
    // Expired: refused by the app and the rules.
    const old = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, now: Date.now() - 8 * 24 * 3600 * 1000 });
    await assert.rejects(SETUP.joinBand(as(OUT), { bandId, token: old.token, uid: OUT, displayName: 'Outsider' }), (e) => e.code === 'invite-expired');
    await assertFails(as(OUT).doc(`bands/${bandId}/memberships/${OUT}`).set({ uid: OUT, memberId: OUT, role: 'member', status: 'active', displayName: 'O', joinedAt: 1, inviteToken: old.token }));
    await assertFails(as(OUT).doc(`bands/${bandId}`).get());
  });

  test('R14.4 invite a sub (Rich, request 75): a sub\'s link joins as a Guest; a link gives only the role stored on it', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    const mem = (uid, role, token) => ({ uid, memberId: uid, role, status: 'active', displayName: 'X', joinedAt: 1, inviteToken: token });
    // The leader makes a sub's invitation; it stores role 'guest'. An invitation can't carry owner or admin.
    const sub = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, forName: 'Rosa (sub)', role: 'guest' });
    assert.equal(sub.role, 'guest');
    assert.equal((await read(`bands/${bandId}/invites/${sub.token}`)).role, 'guest');
    const raw = (role) => ({ bandId, bandName: 'x', invitedByName: 'Rich', createdBy: RICH, createdAt: 1, expiresAt: Date.now() + 86400000, status: 'active', role });
    await assertFails(as(RICH).doc(`bands/${bandId}/invites/${'o'.repeat(24)}`).set(raw('owner')), 'no invitation makes an owner');
    await assertFails(as(RICH).doc(`bands/${bandId}/invites/${'a'.repeat(24)}`).set(raw('admin')), 'no invitation makes an admin');
    await assertSucceeds(as(RICH).doc(`bands/${bandId}/invites/${'g'.repeat(24)}`).set(raw('guest')));
    // A guest invitation can't join as a musician, admin or owner: only as a guest.
    await assertFails(as(MARY).doc(`bands/${bandId}/memberships/${MARY}`).set(mem(MARY, 'member', sub.token)), 'a sub\'s link can\'t join as a musician');
    await assertFails(as(MARY).doc(`bands/${bandId}/memberships/${MARY}`).set(mem(MARY, 'admin', sub.token)));
    await assertFails(as(MARY).doc(`bands/${bandId}/memberships/${MARY}`).set(mem(MARY, 'owner', sub.token)));
    // Join through the app: Guest, in the membership and the roster.
    assert.deepEqual(await joined(as(MARY), { bandId, token: sub.token, uid: MARY, displayName: 'Rosa' }), { already: false, bandId, role: 'guest', bandName: 'Out of Time' });
    assert.equal((await read(`bands/${bandId}/memberships/${MARY}`)).role, 'guest');
    assert.equal((await read(`bands/${bandId}/members/${MARY}`)).role, 'guest');
    // A guest can't promote themselves.
    await assertFails(as(MARY).doc(`bands/${bandId}/memberships/${MARY}`).update({ role: 'member' }));
    // A musician's invitation (made the usual way) still joins as a musician, and can't be used to join as a guest,
    // an admin or an owner instead.
    const mus = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    assert.equal((await read(`bands/${bandId}/invites/${mus.token}`)).role, 'member');
    await assertFails(as(DRUM).doc(`bands/${bandId}/memberships/${DRUM}`).set(mem(DRUM, 'admin', mus.token)), 'no invitation yields admin');
    await assertFails(as(DRUM).doc(`bands/${bandId}/memberships/${DRUM}`).set(mem(DRUM, 'owner', mus.token)), 'no invitation yields owner');
    await assertFails(as(DRUM).doc(`bands/${bandId}/memberships/${DRUM}`).set(mem(DRUM, 'guest', mus.token)), 'only the role on the invitation');
    assert.deepEqual(await joined(as(DRUM), { bandId, token: mus.token, uid: DRUM, displayName: 'Dex' }), { already: false, bandId, role: 'member', bandName: 'Out of Time' });
    // An invitation made before subs (no role field at all) joins as a musician.
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(`bands/${bandId}/invites/${'n'.repeat(24)}`).set({ bandId, bandName: 'Out of Time', invitedByName: 'Rich', createdBy: RICH, createdAt: 1, expiresAt: Date.now() + 86400000, status: 'active' }); });
    await assertFails(as(OUT).doc(`bands/${bandId}/memberships/${OUT}`).set(mem(OUT, 'guest', 'n'.repeat(24))));
    assert.equal((await SETUP.joinBand(as(OUT), { bandId, token: 'n'.repeat(24), uid: OUT, displayName: 'Old link' })).role, 'member');
  });

  test('R14.5 INVITE-ONCE (Rich, Dec 13): a link works once; the joiner marks it used; a second joiner is refused', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    const mem = (uid, token) => ({ uid, memberId: uid, role: 'member', status: 'active', displayName: 'X', joinedAt: 1, inviteToken: token });
    const inv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, forName: 'Lee Park, keys' });
    const path = `bands/${bandId}/invites/${inv.token}`;
    // A membership on its own, without marking the invitation used in the same write, is refused.
    await assertFails(as(DRUM).doc(`bands/${bandId}/memberships/${DRUM}`).set(mem(DRUM, inv.token)), 'joining must mark the link used');
    // Nobody can mark a link used without joining with it, or for someone else.
    await assertFails(as(OUT).doc(path).update({ status: 'accepted', acceptedBy: OUT, acceptedAt: 1 }), 'no membership, no marking');
    // The first joiner, through the app: the link is now used, by them.
    assert.deepEqual(await joined(as(DRUM), { bandId, token: inv.token, uid: DRUM, displayName: 'Lee Park' }), { already: false, bandId, role: 'member', bandName: 'Out of Time' });
    const used = await read(path);
    assert.equal(used.status, 'accepted');
    assert.equal(used.acceptedBy, DRUM);
    assert.equal(typeof used.acceptedAt, 'number');
    assert.equal(SETUP.inviteState(await SETUP.readInvite(dbSignedOut(), bandId, inv.token)), 'used', 'the link holder sees it is used');
    // The first joiner opening it again is still fine (nothing new written).
    assert.deepEqual(await joined(as(DRUM), { bandId, token: inv.token, uid: DRUM, displayName: 'Lee Park' }), { already: true, bandId, role: 'member' });
    // A second person with the same link: refused by the app, with the used-link message, and by the rules.
    await assert.rejects(SETUP.joinBand(as(OUT), { bandId, token: inv.token, uid: OUT, displayName: 'Lee Chen' }),
      (e) => e.code === 'invite-used' && e.message === 'This invitation has already been used. Ask your bandleader for a new link.');
    await assertFails(as(OUT).doc(`bands/${bandId}/memberships/${OUT}`).set(mem(OUT, inv.token)), 'rules refuse a used link');
    const out = as(OUT), batch = out.batch();
    batch.set(out.doc(`bands/${bandId}/memberships/${OUT}`), mem(OUT, inv.token));
    batch.update(out.doc(path), { status: 'accepted', acceptedBy: OUT, acceptedAt: 2 });
    await assertFails(batch.commit(), 'a second joiner cannot re-mark a used link as theirs');
    await assertFails(as(OUT).doc(`bands/${bandId}`).get());
    // The joiner can't reopen or change the invitation afterwards; the owner can't cancel a used one.
    await assertFails(as(DRUM).doc(path).update({ status: 'active' }));
    await assertFails(as(RICH).doc(path).update({ status: 'revoked', revokedAt: 3, revokedBy: RICH }), 'a used link has nothing to cancel');
    // While a link is pending, the joiner may set only status accepted, their own uid and the time: nothing else.
    const inv2 = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    const p2 = `bands/${bandId}/invites/${inv2.token}`;
    const tryJoin = (extra) => { const db = as(MARY), b = db.batch(); b.set(db.doc(`bands/${bandId}/memberships/${MARY}`), mem(MARY, inv2.token)); b.update(db.doc(p2), extra); return b.commit(); };
    await assertFails(tryJoin({ status: 'accepted', acceptedBy: DRUM, acceptedAt: 1 }), 'only their own uid');
    await assertFails(tryJoin({ status: 'accepted', acceptedBy: MARY, acceptedAt: 1, role: 'admin' }), 'no other fields');
    await assertFails(tryJoin({ status: 'accepted', acceptedBy: MARY, acceptedAt: 1, expiresAt: Date.now() + 9e9 }), 'no other fields');
    await assertSucceeds(tryJoin({ status: 'accepted', acceptedBy: MARY, acceptedAt: 1 }));
  });

  // REJOIN-REMOVED (Dec 13, from the INVITE-ONCE review): removal keeps the membership (status 'removed'). A fresh,
  // unused invitation brings a removed member back, or raises a sub (Guest) to a musician, in the same batch that
  // marks it used (INVITE-ONCE's one-use checks). Nothing else lets anyone change their own membership.
  test('R14.6 REJOIN-REMOVED: a removed member comes back, and a sub becomes a musician, only with a fresh link, once', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    const M = (uid) => `bands/${bandId}/memberships/${uid}`, I = (t) => `bands/${bandId}/invites/${t}`, R = (uid) => `bands/${bandId}/members/${uid}`;
    // The owner changes someone's role or status as the app does (Mates ⋮): membership and roster in one batch.
    const ownerSets = (uid, change) => { const db = as(RICH), b = db.batch(); b.update(db.doc(M(uid)), change); b.set(db.doc(R(uid)), change, { merge: true }); return b.commit(); };
    // A hand-made rejoin batch (what joinBand writes), to try what the app never would.
    const rejoin = (who, token, role, opts = {}) => {
      const db = as(who), b = db.batch();
      b.update(db.doc(M(who)), { role, status: 'active', inviteToken: token, displayName: 'X', joinedAt: 5, ...(opts.extra || {}) });
      b.set(db.doc(R(who)), { name: 'X', status: 'active', role, uid: who }, { merge: true });
      if (!opts.noAccept) b.update(db.doc(I(token)), { status: 'accepted', acceptedBy: opts.acceptedBy || who, acceptedAt: 5 });
      return b.commit();
    };
    const first = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    await SETUP.joinBand(as(DRUM), { bandId, token: first.token, uid: DRUM, displayName: 'Jo' });
    await assertSucceeds(ownerSets(DRUM, { status: 'removed' }));

    // A removed member can't come back without a link: not by flipping her status, not with her old (used) link,
    // not without marking the new link used, and not with a link marked for someone else.
    await assertFails(as(DRUM).doc(M(DRUM)).update({ status: 'active' }));
    await assertFails(rejoin(DRUM, first.token, 'member'), 'her old link is used');
    const back = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    await assertFails(rejoin(DRUM, back.token, 'member', { noAccept: true }), 'the link must be marked used in the same batch');
    await assertFails(rejoin(DRUM, back.token, 'admin'), 'only the link\'s role');
    await assertFails(rejoin(DRUM, back.token, 'member', { extra: { memberId: 'someone-else' } }), 'nothing else changes');
    // With the fresh link, through the app: back as a musician, roster too; the link is used, by her.
    assert.deepEqual(await joined(as(DRUM), { bandId, token: back.token, uid: DRUM, displayName: 'Jo Marsh' }),
      { already: false, bandId, role: 'member', bandName: 'Out of Time', rejoined: true });
    const jo = await read(M(DRUM));
    assert.equal(jo.status, 'active'); assert.equal(jo.role, 'member'); assert.equal(jo.inviteToken, back.token);
    assert.equal((await read(R(DRUM))).status, 'active');
    assert.equal((await read(I(back.token))).acceptedBy, DRUM);
    await assertSucceeds(as(DRUM).doc(`bands/${bandId}`).get());
    // Once: removed again, the same link doesn't bring her back a second time.
    await assertSucceeds(ownerSets(DRUM, { status: 'removed' }));
    await assert.rejects(SETUP.joinBand(as(DRUM), { bandId, token: back.token, uid: DRUM, displayName: 'Jo' }), (e) => e.code === 'invite-used');
    await assertFails(rejoin(DRUM, back.token, 'member'));
    // A second account can't reuse a link someone came back with.
    await assert.rejects(SETUP.joinBand(as(OUT), { bandId, token: back.token, uid: OUT, displayName: 'O' }), (e) => e.code === 'invite-used');

    // A sub: raised only by a musician's link, only to Musician, once.
    const sub = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, role: 'guest' });
    await SETUP.joinBand(as(MARY), { bandId, token: sub.token, uid: MARY, displayName: 'Rosa' });
    await assertFails(as(MARY).doc(M(MARY)).update({ role: 'member' }), 'not by herself');
    const sub2 = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, role: 'guest' });
    assert.deepEqual(await joined(as(MARY), { bandId, token: sub2.token, uid: MARY, displayName: 'Rosa' }), { already: true, bandId, role: 'guest' }, 'a sub\'s link leaves a sub as she is');
    assert.equal((await read(I(sub2.token))).status, 'active', 'and unused');
    await assertFails(rejoin(MARY, sub2.token, 'guest'), 'a Guest can only be raised');
    const mus = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    await assertFails(rejoin(MARY, mus.token, 'admin'), 'never to admin');
    await assertFails(rejoin(MARY, mus.token, 'owner'), 'never to owner');
    assert.deepEqual(await joined(as(MARY), { bandId, token: mus.token, uid: MARY, displayName: 'Rosa Diaz' }),
      { already: false, bandId, role: 'member', bandName: 'Out of Time', raised: true });
    assert.equal((await read(M(MARY))).role, 'member');
    assert.equal((await read(R(MARY))).role, 'member');
    // An active musician (or admin, or owner) is never changed by a link, and leaves it unused.
    const spare = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    assert.deepEqual(await joined(as(MARY), { bandId, token: spare.token, uid: MARY, displayName: 'Rosa' }), { already: true, bandId, role: 'member' });
    await assertFails(rejoin(MARY, spare.token, 'member'), 'an active musician has nothing to rejoin');
    await assertFails(rejoin(RICH, spare.token, 'member'), 'nor the owner');
    // Nobody can touch someone else's roster entry or membership this way.
    const other = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    const db = as(OUT), b = db.batch();
    b.update(db.doc(M(DRUM)), { status: 'active', role: 'member', inviteToken: other.token, displayName: 'X', joinedAt: 5 });
    b.update(db.doc(I(other.token)), { status: 'accepted', acceptedBy: OUT, acceptedAt: 5 });
    await assertFails(b.commit());
  });

  // LEAVE-BAND-SELF (Dec 21; needs Rich's yes before it goes live): a musician or sub leaves on their own (Privacy & data
  // → Leave band). Only status, active → removed, on the membership and the roster entry together. The owner can't.
  test('R14.7 LEAVE-BAND-SELF: a musician and a sub leave on their own; nothing else changes; the owner can\'t; a link brings them back', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    const M = (uid) => `bands/${bandId}/memberships/${uid}`, R = (uid) => `bands/${bandId}/members/${uid}`;
    const inv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    await SETUP.joinBand(as(DRUM), { bandId, token: inv.token, uid: DRUM, displayName: 'Jo' });
    const subInv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, role: 'guest' });
    await SETUP.joinBand(as(MARY), { bandId, token: subInv.token, uid: MARY, displayName: 'Rosa' });
    const leaveBatch = (who, mChange, rChange) => { const db = as(who), b = db.batch(); b.update(db.doc(M(who)), mChange); if (rChange) b.set(db.doc(R(who)), rChange, { merge: true }); return b.commit(); };

    // What the app never sends is refused: one of the two alone, anything but status, a role change, someone else.
    await assertFails(as(DRUM).doc(M(DRUM)).update({ status: 'removed' }), 'membership alone, with a roster entry left active');
    await assertFails(as(DRUM).doc(R(DRUM)).update({ status: 'removed' }), 'roster alone');
    await assertFails(leaveBatch(DRUM, { status: 'removed', role: 'admin' }, { status: 'removed', uid: DRUM, role: 'admin' }), 'no role change on the way out');
    await assertFails(leaveBatch(DRUM, { status: 'removed', displayName: 'Z' }, { status: 'removed', uid: DRUM }), 'nothing else');
    await assertFails(leaveBatch(DRUM, { status: 'paused' }, { status: 'paused', uid: DRUM }), 'only removed');
    { const db = as(DRUM), b = db.batch(); b.update(db.doc(M(MARY)), { status: 'removed' }); b.set(db.doc(R(MARY)), { status: 'removed', uid: MARY }, { merge: true }); await assertFails(b.commit(), 'not someone else'); }
    await assertFails(leaveBatch(RICH, { status: 'removed' }, { status: 'removed', uid: RICH, role: 'owner' }), 'the owner can\'t leave');
    await assert.rejects(ACCESS.openBand(as(RICH), { bandId, uid: RICH }).then((acc) => acc.leaveBand()), (e) => e.code === 'owner-cannot-leave');

    // Through the app: the musician and the sub leave; both records say removed; the band is closed to them.
    assert.deepEqual(await (await ACCESS.openBand(as(DRUM), { bandId, uid: DRUM })).leaveBand(), { already: false });
    assert.deepEqual(await (await ACCESS.openBand(as(MARY), { bandId, uid: MARY })).leaveBand(), { already: false });
    for (const [uid, role] of [[DRUM, 'member'], [MARY, 'guest']]) {
      const m = await read(M(uid)), r = await read(R(uid));
      assert.deepEqual([m.status, m.role, r.status, r.role], ['removed', role, 'removed', role]);
      await assertFails(as(uid).doc(`bands/${bandId}`).get(), 'the band is closed to them');
    }
    // Gone is gone: no flipping back without a link, and leaving twice is harmless.
    await assertFails(leaveBatch(DRUM, { status: 'active' }, { status: 'active', uid: DRUM }));
    await assertFails(leaveBatch(DRUM, { status: 'removed' }, { status: 'removed', uid: DRUM }), 'already removed');
    // A fresh invitation brings the musician back (REJOIN-REMOVED).
    const back = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    assert.equal((await SETUP.joinBand(as(DRUM), { bandId, token: back.token, uid: DRUM, displayName: 'Jo' })).rejoined, true);
    assert.equal((await read(M(DRUM))).status, 'active');
    assert.equal((await read(R(DRUM))).status, 'active');
  });

  // GCH-2 (Dec 21; needs Rich's yes before it goes live): the booking contact is for owners and admins only.
  test('R14.8 GCH-2: musicians and subs can\'t read the booking contact; leaders save, move and see it', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    const inv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    await SETUP.joinBand(as(DRUM), { bandId, token: inv.token, uid: DRUM, displayName: 'Jo' });
    const subInv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, role: 'guest' });
    await SETUP.joinBand(as(MARY), { bandId, token: subInv.token, uid: MARY, displayName: 'Rosa' });
    const GD = (id) => `bands/${bandId}/gigdetails/${id}`, GP = (id) => `bands/${bandId}/gigPrivate/${id}`;
    // A gig saved before Dec 21 still has its contact on the band-wide record (seeded: only older records have it).
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(GD('g1')).set({ venue: 'Harbor Hall', contact: 'Old Booker 555-0101' });
      await ctx.firestore().doc(`bands/${bandId}/events/g1`).set({ type: 'gig', date: '2027-01-09', title: 'Harbor Hall' });
    });

    // A leader may keep or blank the old contact, never write a new one on the band-wide record.
    await assertSucceeds(as(RICH).doc(GD('g1')).set({ venueId: 'v1' }, { merge: true }));
    await assertFails(as(RICH).doc(GD('g1')).set({ contact: 'New Booker' }, { merge: true }), 'not a new contact');
    await assertFails(as(RICH).doc(GD('g2')).set({ venue: 'Pier', contact: 'New Booker' }), 'not on a new gig either');

    // The leader's app moves it; afterwards the band-wide record holds no contact.
    const owner = await ACCESS.openBand(as(RICH), { bandId, uid: RICH });
    assert.equal(await owner.moveBookingContacts(), 1);
    assert.equal((await read(GD('g1'))).contact, '');
    assert.equal((await read(GP('g1'))).contact, 'Old Booker 555-0101');
    assert.equal(await owner.moveBookingContacts(), 0, 'nothing left to move');
    await owner.saveBookingContact('g1', 'Dee at the Harbor 555-0199');
    assert.equal((await read(GP('g1'))).contact, 'Dee at the Harbor 555-0199');

    // Musicians and subs: gig details yes, booking contact no, and no writing it.
    for (const who of [DRUM, MARY]) {
      await assertSucceeds(as(who).doc(GD('g1')).get());
      await assertFails(as(who).doc(GP('g1')).get(), 'no booking contact');
      await assertFails(as(who).collection(`bands/${bandId}/gigPrivate`).get(), 'not as a list either');
      await assertFails(as(who).doc(GP('g1')).set({ contact: 'x' }));
      const acc = await ACCESS.openBand(as(who), { bandId, uid: who });
      assert.equal(await acc.moveBookingContacts(), 0);
      await assert.rejects(acc.saveBookingContact('g1', 'x'), (e) => e.code === 'forbidden');
    }
    await assertFails(as(OUT).doc(GP('g1')).get(), 'nor an outsider');
    await assertFails(as(RICH).doc(GP('g1')).set({ contact: 'x', note: 'y' }), 'contact only');

    // What each phone's Calendar gets: the owner sees the contact, the musician and the sub don't.
    const seen = async (who) => {
      const acc = await ACCESS.openBand(as(who), { bandId, uid: who });
      return new Promise((resolve, reject) => { const stop = acc.calendar.listen((d) => { stop(); resolve(d.details.g1 || {}); }, reject); });
    };
    assert.equal((await seen(RICH)).contact, 'Dee at the Harbor 555-0199');
    assert.equal((await seen(DRUM)).contact, '');
    assert.equal((await seen(MARY)).contact, '');
    assert.equal((await seen(MARY)).venue, 'Harbor Hall');
  });

  // ACCOUNT-DELETE (Dec 21; needs Rich's yes on GitHub before it goes live): before leaving, a musician's or sub's
  // app removes their own private details from the band. Nobody else's are touched.
  test('R14.9 ACCOUNT-DELETE: forgetMe removes a musician\'s and a sub\'s own details only, then they leave', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    const inv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    await SETUP.joinBand(as(DRUM), { bandId, token: inv.token, uid: DRUM, displayName: 'Jo' });
    const subInv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH, role: 'guest' });
    await SETUP.joinBand(as(MARY), { bandId, token: subInv.token, uid: MARY, displayName: 'Rosa' });
    const B = `bands/${bandId}`;
    const mid = async (uid) => (await read(`${B}/memberships/${uid}`)).memberId;
    const ids = { [RICH]: await mid(RICH), [DRUM]: await mid(DRUM), [MARY]: await mid(MARY) };
    // Seeded (a shortcut a customer can't take): each person's own details, as their phones would have saved them.
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const uid of [RICH, DRUM, MARY]) {
        const m = ids[uid];
        await db.doc(`${B}/payHandles/${m}`).set({ venmo: '@' + m });
        await db.doc(`${B}/members/${m}/songNotes/s1`).set({ text: 'capo 2' });
        await db.doc(`${B}/members/${m}/settings/notifications`).set({ gigs: true });
        await db.doc(`${B}/busy/${m}__d1`).set({ memberId: m, date: '2027-02-01', start: '', end: '' });
        await db.doc(`${B}/memberContacts/${m}`).set({ ph: '555-0100', em: m + '@example.com', addr: '1 Main St', bday: '03-04' });
        await db.doc(`${B}/members/${m}`).set({ portraitAssetId: 'p-' + m, av: 'a-' + m }, { merge: true });
      }
    });
    const left = async (m) => ({
      pay: (await read(`${B}/payHandles/${m}`)) != null,
      notes: (await read(`${B}/members/${m}/songNotes/s1`)) != null,
      alerts: (await read(`${B}/members/${m}/settings/notifications`)) != null,
      busy: (await read(`${B}/busy/${m}__d1`)) != null,
      // Only the four contact fields: forgetMe also stamps updatedAt (Date.now() in ms), and any stamp with 555 in it
      // matched /555/ (the likely cause of CI's contact: 1 on the second run, Dec 23 20:38:58 UTC).
      contact: ((c) => ['ph', 'em', 'addr', 'bday'].filter((k) => /555|@|Main|03-04/.test(String(c[k] ?? ''))).length)((await read(`${B}/memberContacts/${m}`)) || {}),
      photo: !!((await read(`${B}/members/${m}`)) || {}).portraitAssetId
    });
    const all = { pay: true, notes: true, alerts: true, busy: true, contact: 4, photo: true };
    const none = { pay: false, notes: false, alerts: false, busy: false, contact: 0, photo: false };

    for (const who of [DRUM, MARY]) {
      const acc = await ACCESS.openBand(as(who), { bandId, uid: who });
      assert.ok(await acc.forgetMe() >= 6, 'six kinds of record changed');
      assert.deepEqual(await left(ids[who]), none, who + ': nothing of theirs left');
      assert.deepEqual(await left(ids[RICH]), all, 'the bandleader\'s details untouched');
      await acc.forgetMe();
      assert.deepEqual(await left(ids[who]), none, 'running it again is harmless');
      assert.deepEqual(await acc.leaveBand(), { already: false });
      assert.equal((await read(`${B}/members/${ids[who]}`)).status, 'removed');
    }
    // A member can't use the same steps on someone else.
    await assertFails(as(DRUM).doc(`${B}/payHandles/${ids[RICH]}`).delete());
    await assertFails(as(MARY).doc(`${B}/memberContacts/${ids[RICH]}`).set({ ph: '' }, { merge: true }));
    // The account's own Only-me entries: the owner of the account may delete them; nobody else.
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(`users/${DRUM}/personal/e1`).set({ title: 'Dentist' }); });
    await assertFails(as(MARY).doc(`users/${DRUM}/personal/e1`).delete());
    await assertSucceeds(as(DRUM).doc(`users/${DRUM}/personal/e1`).delete());
  });

  // OWNER-HANDOVER (Dec 21; needs Rich's yes before it goes live): the owner hands the band to an active admin, so the
  // person who started it can leave or delete their account. One batch: band ownerUid, both memberships, both roster roles.
  test('R14.10 OWNER-HANDOVER: the owner hands the band to an admin; only the owner, only to an active admin, only all together', async () => {
    const { bandId } = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    const M = (uid) => `bands/${bandId}/memberships/${uid}`, R = (uid) => `bands/${bandId}/members/${uid}`, B = `bands/${bandId}`;
    const inv = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    await SETUP.joinBand(as(DRUM), { bandId, token: inv.token, uid: DRUM, displayName: 'Jo' });
    const inv2 = await SETUP.createInvite(as(RICH), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: RICH });
    await SETUP.joinBand(as(MARY), { bandId, token: inv2.token, uid: MARY, displayName: 'Sam' });
    const open = (uid) => ACCESS.openBand(as(uid), { bandId, uid });
    const handBatch = (by, to, parts) => { const db = as(by), b = db.batch();
      if (parts.band !== false) b.update(db.doc(B), { ownerUid: to });
      if (parts.newM !== false) b.update(db.doc(M(to)), { role: parts.newRole || 'owner' });
      if (parts.oldM !== false) b.update(db.doc(M(by)), { role: 'admin' });
      if (parts.roster !== false) { b.set(db.doc(R(to)), { uid: to, role: parts.newRole || 'owner', status: 'active' }, { merge: true }); b.set(db.doc(R(by)), { uid: by, role: 'admin', status: 'active' }, { merge: true }); }
      return b.commit(); };

    // Jo is a musician, not an admin: refused, by the app and by hand.
    await assert.rejects((await open(RICH)).handOver(DRUM), (e) => e.code === 'not-admin');
    await assertFails(handBatch(RICH, DRUM, {}), 'only to an admin');
    await (await open(RICH)).setMemberRole(DRUM, 'admin');
    // Partial batches are refused: the band alone, the memberships alone, without the roster, or keeping two owners.
    await assertFails(handBatch(RICH, DRUM, { newM: false, oldM: false, roster: false }), 'band record alone');
    await assertFails(handBatch(RICH, DRUM, { band: false }), 'memberships without the band record');
    await assertFails(handBatch(RICH, DRUM, { roster: false }), 'without the roster roles bandmates read');
    await assertFails(handBatch(RICH, DRUM, { oldM: false }), 'the old owner must step down to admin (one owner)');
    await assertFails(as(RICH).doc(B).update({ ownerUid: DRUM, name: 'Renamed' }), 'nothing else on the band rides along');
    // Nobody but the owner: an admin can't take the band, or give it to someone else.
    await assertFails(handBatch(DRUM, DRUM, {}), 'an admin can\'t take it');
    { const db = as(DRUM), b = db.batch(); b.update(db.doc(B), { ownerUid: DRUM }); b.update(db.doc(M(DRUM)), { role: 'owner' }); b.update(db.doc(M(RICH)), { role: 'admin' });
      b.set(db.doc(R(DRUM)), { uid: DRUM, role: 'owner', status: 'active' }, { merge: true }); b.set(db.doc(R(RICH)), { uid: RICH, role: 'admin', status: 'active' }, { merge: true });
      await assertFails(b.commit(), 'an admin can\'t demote the owner and crown themself'); }
    await assertFails(as(MARY).doc(B).update({ ownerUid: MARY }), 'a musician can\'t');
    // A removed admin can't receive it.
    await (await open(RICH)).setMemberRole(MARY, 'admin');
    await (await open(RICH)).setMemberRole(MARY, 'admin', 'removed');
    await assertFails(handBatch(RICH, MARY, {}), 'not to someone who left');

    // Through the app: Rich hands the band to Jo. Everything agrees, and Jo now runs it.
    await (await open(RICH)).handOver(DRUM);
    assert.equal((await read(B)).ownerUid, DRUM);
    for (const [uid, role] of [[DRUM, 'owner'], [RICH, 'admin']]) {
      const m = await read(M(uid)), r = await read(R(uid));
      assert.deepEqual([m.role, m.status, r.role, r.status], [role, 'active', role, 'active']);
    }
    // Rich, now an admin, can leave; Jo, now the owner, can't (until handing it on).
    await assert.rejects((await open(DRUM)).leaveBand(), (e) => e.code === 'owner-cannot-leave');
    assert.deepEqual(await (await open(RICH)).leaveBand(), { already: false });
    await assertFails(as(RICH).doc(B).get(), 'the band is closed to Rich after leaving');
    // Jo can't make the old owner owner again (Rich left), and can't hand to themself.
    await assert.rejects((await open(DRUM)).handOver(DRUM), (e) => e.code === 'bad-target');
  });

  test('R14.3 "my bands" lists only your own memberships, with names', async () => {
    const a = await SETUP.createBand(as(RICH), { uid: RICH, bandName: 'Out of Time', displayName: 'Rich' });
    const b = await SETUP.createBand(as(MARY), { uid: MARY, bandName: 'Mary and the Mavericks', displayName: 'Mary' });
    const inv = await SETUP.createInvite(as(MARY), { bandId: b.bandId, bandName: 'Mary and the Mavericks', inviterName: 'Mary', memberId: MARY });
    await SETUP.joinBand(as(RICH), { bandId: b.bandId, token: inv.token, uid: RICH, displayName: 'Rich' });
    assert.deepEqual((await SETUP.myBands(as(RICH), RICH)).map((x) => [x.name, x.role]), [['Mary and the Mavericks', 'member'], ['Out of Time', 'owner']]);
    assert.deepEqual((await SETUP.myBands(as(MARY), MARY)).map((x) => x.name), ['Mary and the Mavericks']);
    await assertFails(as(MARY).collectionGroup('memberships').where('uid', '==', RICH).get(), 'can\'t list someone else\'s bands');
    assert.deepEqual(await SETUP.myBands(as(OUT), OUT), []);
  });
});

// ── 15. Band images, venues and flyers (js/oot-media.js, js/oot-band-flyer.js) ──
describe('R15 band images, venues and flyers', () => {
  const P = (b, rest) => `bands/${b}/${rest}`;
  const asset = (by, kind, extra) => Object.assign({ kind, mime: 'image/jpeg', width: 1200, height: 900, hasAlpha: false, uploadedBy: by, createdAt: 1, rights: true, credit: '', source: 'upload', parts: 1, crops: {}, renditions: {}, updatedBy: by, updatedAt: 1 }, extra || {});
  const part = (id, by, data) => ({ assetId: id, part: 0, data: data || 'data:image/jpeg;base64,AAAA', mime: 'image/jpeg', createdBy: by });
  async function upload(member, band, id, kind) {
    const db = dbAs(member);
    const batch = db.batch();
    batch.set(db.doc(P(band, 'media/' + id)), asset(member.memberId, kind));
    batch.set(db.doc(P(band, 'mediaData/' + id + '__orig__0')), part(id, member.memberId));
    return batch.commit();
  }
  test('R15.1 owners/admins add band photos, logos and artwork; members add only their own portrait; rights must be confirmed', async () => {
    await assertSucceeds(upload(MEMBERS.nlOwner, NEON, 'p1', 'photo'));
    await assertSucceeds(upload(MEMBERS.nlAdmin, NEON, 'l1', 'logo'));
    await assertSucceeds(upload(A, NEON, 'pt1', 'portrait'));
    await assertFails(upload(A, NEON, 'p2', 'photo'), 'members can\'t change the band\'s images');
    await assertFails(upload(MEMBERS.nlGuest, NEON, 'pt2', 'portrait'), 'guests don\'t upload');
    await assertFails(dbAs(MEMBERS.nlOwner).doc(P(NEON, 'media/p3')).set(asset('nl1', 'photo', { rights: false })), 'rights confirmation required');
    await assertFails(dbAs(MEMBERS.nlOwner).doc(P(NEON, 'media/p4')).set(asset('nl2', 'photo')), 'uploader recorded truthfully');
    await assertFails(dbAs(MEMBERS.nlOwner).doc(P(NEON, 'media/p5')).set(asset('nl1', 'video')), 'images only');
    await assertFails(dbAs(MEMBERS.nlOwner).doc(P(NEON, 'media/p1')).delete(), 'images are never deleted (saved flyers rely on them)');
  });
  test('R15.2 image data: only for an image you uploaded (or an admin), never rewritten, size-capped', async () => {
    await assertSucceeds(upload(A, NEON, 'pt1', 'portrait'));
    await assertFails(dbAs(B).doc(P(NEON, 'mediaData/pt1__portrait_1')).set(part('pt1', B.memberId)), 'not your image');
    await assertFails(dbAs(A).doc(P(NEON, 'mediaData/pt1__orig__0')).set(part('pt1', A.memberId, 'x')), 'parts are write-once');
    await assertFails(dbAs(A).doc(P(NEON, 'mediaData/zz__orig__0')).set(part('zz', A.memberId)), 'no data without its image record');
    await assertFails(dbAs(A).doc(P(NEON, 'mediaData/other__x')).set(part('pt1', A.memberId)), 'id must belong to the image');
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(P(NEON, 'media/pt1')).update({ crops: { portrait: { x: 0, y: 0, w: 1, h: 1 } }, updatedBy: 'nl1', updatedAt: 2 }), 'admins can re-crop');
    await assertFails(dbAs(B).doc(P(NEON, 'media/pt1')).update({ crops: {}, updatedBy: B.memberId, updatedAt: 2 }), 'other members cannot');
    await assertFails(dbAs(A).doc(P(NEON, 'media/pt1')).update({ kind: 'photo', updatedBy: A.memberId, updatedAt: 2 }), 'kind is fixed');
  });
  test('R15.3 each band\'s images, branding, venues and flyers are private to that band', async () => {
    await assertSucceeds(upload(MEMBERS.nlOwner, NEON, 'p1', 'photo'));
    await assertSucceeds(dbAs(MEMBERS.nlOwner).doc(P(NEON, 'branding/current')).set({ homePhoto: { assetId: 'p1' }, updatedBy: 'nl1', updatedAt: 1 }));
    await assertSucceeds(dbAs(A).doc(P(NEON, 'venues/v1')).set({ name: 'Harbor Lights', street: '200 Pier Rd', city: 'Port Fiction', phone: '', website: '', source: { kind: 'manual' }, artworkAssetId: null, artworkApproved: false, updatedBy: A.memberId, updatedAt: 1, createdAt: 1 }));
    await assertSucceeds(dbAs(A).doc(P(NEON, 'flyers/gig-1')).set({ gigId: '1', design: 'custom', text: { band: 'The Neon Lanterns' }, export: 'data:image/jpeg;base64,AAAA', updatedBy: A.memberId, updatedAt: 1 }));
    for (const path of ['media/p1', 'mediaData/p1__orig__0', 'branding/current', 'venues/v1', 'flyers/gig-1']) {
      await assertSucceeds(dbAs(B).doc(P(NEON, path)).get(), 'bandmate reads ' + path);
      await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, path)).get(), 'other band cannot read ' + path);
      await assertFails(dbAs(MEMBERS.nlRemoved).doc(P(NEON, path)).get(), 'removed member cannot read ' + path);
      await assertFails(dbSignedOut().doc(P(NEON, path)).get(), 'signed out cannot read ' + path);
    }
    await assertFails(upload(MEMBERS.vsOwner, NEON, 'x1', 'photo'), 'other band cannot upload');
  });
  test('R15.3b PHOTOS-PRIVATE: the band\'s original pictures (copied in by band-images-private.mjs) are readable by its members only', async () => {
    // SEEDED: the pictures are written with the Admin SDK, as the copy tool writes them (fictional stand-in data).
    const ids = ['r968-home-09', 'r968-group-14', 'r968-chat', 'r968-portrait-1'];
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const id of ids) {
        await ctx.firestore().doc(P(NEON, 'media/' + id)).set({ kind: id.includes('portrait') ? 'portrait' : 'photo', mime: 'image/webp', width: 10, height: 10, hasAlpha: false, uploadedBy: 'nl1', createdAt: 1, rights: true, credit: 'From the original app', source: 'upload', parts: 1, crops: {}, renditions: {}, updatedBy: 'nl1', updatedAt: 1 });
        await ctx.firestore().doc(P(NEON, 'mediaData/' + id + '__orig__0')).set({ assetId: id, part: 0, data: 'data:image/webp;base64,AAAA', mime: 'image/webp', createdBy: 'nl1' });
      }
    });
    for (const id of ids) for (const path of ['media/' + id, 'mediaData/' + id + '__orig__0']) {
      await assertSucceeds(dbAs(B).doc(P(NEON, path)).get(), 'bandmate reads ' + path);
      await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, path)).get(), 'another band\'s owner cannot read ' + path);
      await assertFails(dbAs(MEMBERS.nlRemoved).doc(P(NEON, path)).get(), 'a removed member cannot read ' + path);
      await assertFails(dbSignedOut().doc(P(NEON, path)).get(), 'signed out cannot read ' + path);
    }
    await assertSucceeds(dbAs(B).collection(P(NEON, 'media')).get(), 'a bandmate lists the band images');
    await assertFails(dbAs(MEMBERS.vsOwner).collection(P(NEON, 'media')).get(), 'an outsider cannot list them');
    await assertFails(dbSignedOut().collection(P(NEON, 'mediaData')).get(), 'nor read the picture data signed out');
  });
  test('R15.4 the default images are owner/admin only; venue records hold public details only', async () => {
    await assertFails(dbAs(A).doc(P(NEON, 'branding/current')).set({ homePhoto: { assetId: 'p1' }, updatedBy: A.memberId, updatedAt: 1 }));
    await assertFails(dbAs(MEMBERS.nlOwner).doc(P(NEON, 'branding/other')).set({ updatedBy: 'nl1' }));
    const v = { name: 'Harbor Lights', street: '', city: '', phone: '', website: '', source: { kind: 'manual' }, artworkAssetId: null, artworkApproved: false, updatedBy: A.memberId, updatedAt: 1, createdAt: 1 };
    await assertFails(dbAs(A).doc(P(NEON, 'venues/v2')).set({ ...v, bookingContact: 'Morgan 555-0142' }), 'no private booking contact on the venue');
    await assertFails(dbAs(A).doc(P(NEON, 'venues/v3')).set({ ...v, name: '' }));
    await assertFails(dbAs(MEMBERS.nlGuest).doc(P(NEON, 'venues/v4')).set({ ...v, updatedBy: 'nl5' }));
    await assertSucceeds(dbAs(A).doc(P(NEON, 'venues/v1')).set(v));
    await assertFails(dbAs(A).doc(P(NEON, 'venues/v1')).delete());
    await assertFails(dbAs(A).doc(P(NEON, 'flyers/gig-2')).set({ design: 'custom', export: 'x'.repeat(1000001), updatedBy: A.memberId, updatedAt: 1 }), 'export capped');
    await assertFails(dbAs(MEMBERS.nlGuest).doc(P(NEON, 'flyers/gig-2')).set({ design: 'custom', updatedBy: 'nl5', updatedAt: 1 }));
  });
  test('R15.5 a member may set their own portrait on their roster profile, not someone else\'s', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const m of [A, B]) await ctx.firestore().doc(paths.rosterMember(m.bandId, m.memberId)).set({ name: m.displayName, status: 'active', role: m.role, uid: m.uid });
    });
    await assertSucceeds(dbAs(A).doc(paths.rosterMember(NEON, A.memberId)).update({ portraitAssetId: 'pt1' }));
    await assertFails(dbAs(A).doc(paths.rosterMember(NEON, B.memberId)).update({ portraitAssetId: 'pt1' }));
  });
  test('R15.6 a leader can\'t change a musician\'s portrait (only their own, and a sample mate\'s: no account)', async () => {
    const OWNER = MEMBERS.nlOwner;
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const m of [A, OWNER]) await ctx.firestore().doc(paths.rosterMember(m.bandId, m.memberId)).set({ name: m.displayName, status: 'active', role: m.role, uid: m.uid });
      await ctx.firestore().doc(paths.rosterMember(NEON, 'sample-1')).set({ name: 'Sample Jordan', status: 'active', sample: true });
    });
    await assertFails(dbAs(OWNER).doc(paths.rosterMember(NEON, A.memberId)).update({ portraitAssetId: 'pt9' }), 'not someone else\'s face');
    await assertSucceeds(dbAs(OWNER).doc(paths.rosterMember(NEON, A.memberId)).update({ name: 'Dana Diaz' }), 'leaders still edit the name');
    await assertSucceeds(dbAs(OWNER).doc(paths.rosterMember(NEON, OWNER.memberId)).update({ portraitAssetId: 'pt8' }), 'their own');
    await assertSucceeds(dbAs(OWNER).doc(paths.rosterMember(NEON, 'sample-1')).update({ portraitAssetId: 'pt7' }), 'a sample mate (no account)');
  });
});

// ── 16. Gig changes and acknowledgments (js/oot-gig-change.js) ────────────
describe('R16 gig changes, notices and acknowledgments', () => {
  const G = require('../../js/oot-gig-change.js');
  const P = (b, rest) => `bands/${b}/${rest}`;
  const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin;
  function built(id, recipients, by = OWNER.memberId) {
    return G.build({ changeId: id, gigId: 'g1', gig: { title: 'Winter Show', date: '2027-01-15' }, changes: G.diff({ loadin: '5:30 PM' }, { loadin: '5:00 PM' }), recipients, by, now: 1 });
  }
  async function send(member, b, opts = {}) {
    const db = dbAs(member);
    return G.apply({ db, bandId: NEON, gigId: 'g1', expectLastChangeId: opts.expect || null, built: b, gigUpdate: { loadin: '5:00 PM' }, supersedeNotices: opts.supersede || [] });
  }
  // The band's roster profiles (named seeding): a notice may only go to someone active on it.
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const m of Object.values(MEMBERS)) await ctx.firestore().doc(`bands/${m.bandId}/members/${m.memberId}`).set({ name: m.displayName, status: m.status });
    });
  });
  test('R16.1 owners/admins make a change with its notices in one write; members and other bands cannot', async () => {
    const r = await send(OWNER, built('c1', [A.memberId, B.memberId]));
    assert.equal(r.applied, true);
    assert.equal((await send(OWNER, built('c1', [A.memberId, B.memberId]))).already, true, 'a retry with the same id writes nothing');
    await assertFails(send(A, built('c2', [B.memberId], A.memberId), { expect: 'c1' }), 'members cannot send gig changes');
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'gigChanges/c3')).set(built('c3', [A.memberId], 'vs1').change), 'other band');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'gigChanges/c4')).set(built('c4', [A.memberId]).change), 'a change must update the gig in the same write');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'gigChanges/c1')).update({ note: 'edited' }), 'changes are never edited');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'gigNotices/c1__nl5')).set({ ...built('c1', ['nl5']).notices[0].doc }), 'no notice for someone outside the recipients');
  });
  test('R16.2 a notice is private to its recipient and leaders; read and Got it once each', async () => {
    await send(OWNER, built('c1', [A.memberId]));
    const id = 'c1__' + A.memberId;
    await assertSucceeds(dbAs(A).doc(P(NEON, 'gigNotices/' + id)).get());
    await assertSucceeds(dbAs(ADMIN).doc(P(NEON, 'gigNotices/' + id)).get());
    await assertFails(dbAs(B).doc(P(NEON, 'gigNotices/' + id)).get(), 'another bandmate cannot read it');
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'gigNotices/' + id)).get(), 'other band');
    await assertSucceeds(dbAs(A).collection(P(NEON, 'gigNotices')).where('to', '==', A.memberId).get());
    await assertFails(dbAs(A).collection(P(NEON, 'gigNotices')).get(), 'cannot list everyone\'s notices');
    await assertFails(dbAs(B).doc(P(NEON, 'gigNotices/' + id)).update({ ackAt: 5 }), 'only the recipient acknowledges');
    await assertSucceeds(dbAs(A).doc(P(NEON, 'gigNotices/' + id)).update({ readAt: 4 }));
    await assertFails(dbAs(A).doc(P(NEON, 'gigNotices/' + id)).update({ readAt: 9 }), 'opened once');
    await assertSucceeds(dbAs(A).doc(P(NEON, 'gigNotices/' + id)).update({ ackAt: 5 }));
    await assertFails(dbAs(A).doc(P(NEON, 'gigNotices/' + id)).update({ ackAt: 6 }), 'acknowledged once');
    await assertFails(dbAs(A).doc(P(NEON, 'gigNotices/' + id)).update({ title: 'changed' }));
  });
  test('R16.3 follow-ups only while unacknowledged; a newer change replaces the old notices', async () => {
    await send(OWNER, built('c1', [A.memberId, B.memberId]));
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'gigNotices/c1__' + B.memberId)).update({ remindedAt: 2, reminders: 1, remindedBy: OWNER.memberId }));
    await assertFails(dbAs(OWNER).doc(P(NEON, 'gigNotices/c1__' + B.memberId)).update({ remindedAt: 2, reminders: 1, remindedBy: ADMIN.memberId }), 'reminder recorded truthfully');
    await assertSucceeds(dbAs(A).doc(P(NEON, 'gigNotices/c1__' + A.memberId)).update({ ackAt: 3 }));
    await assertFails(dbAs(OWNER).doc(P(NEON, 'gigNotices/c1__' + A.memberId)).update({ remindedAt: 4, reminders: 1, remindedBy: OWNER.memberId }), 'no follow-up after Got it');
    await assertFails(dbAs(A).doc(P(NEON, 'gigNotices/c1__' + B.memberId)).update({ remindedAt: 4, reminders: 2, remindedBy: A.memberId }), 'members don\'t follow up');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'gigNotices/c1__' + B.memberId)).update({ supersededBy: 'nope' }), 'replaced only by a real new change');
    const r = await send(ADMIN, built('c2', [A.memberId, B.memberId], ADMIN.memberId), { expect: 'c1', supersede: ['c1__' + A.memberId, 'c1__' + B.memberId] });
    assert.equal(r.applied, true);
    const stale = await send(OWNER, built('c3', [A.memberId]), { expect: 'c1' });
    assert.ok(stale.conflict && stale.conflict.id === 'c2', 'a change made from an out-of-date screen is refused');
  });
  test('R16.4 roster: no new notice for someone removed from the band; leaders record each notice\'s phone-alert outcome', async () => {
    await send(OWNER, built('c1', [A.memberId, B.memberId]));
    // What reached each phone: leaders record it; the recipient can't; only known values.
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'gigNotices/c1__' + A.memberId)).update({ phone: 'sent', phoneAt: 2 }));
    await assertSucceeds(dbAs(ADMIN).doc(P(NEON, 'gigNotices/c1__' + B.memberId)).update({ phone: 'unavailable', phoneAt: 2 }));
    await assertFails(dbAs(A).doc(P(NEON, 'gigNotices/c1__' + A.memberId)).update({ phone: 'sent', phoneAt: 3 }), 'not the recipient');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'gigNotices/c1__' + A.memberId)).update({ phone: 'delivered!', phoneAt: 3 }), 'only sent / unavailable / not-set-up / failed');
    // B is removed (seeded: roster status, as Remove from band writes it with the membership); a later change can't reach B.
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(P(NEON, 'members/' + B.memberId)).set({ status: 'removed' }, { merge: true }); });
    await assertFails(send(OWNER, built('c2', [A.memberId, B.memberId]), { expect: 'c1' }), 'a notice for a removed musician is refused');
    assert.equal((await send(OWNER, built('c3', [A.memberId]), { expect: 'c1' })).applied, true, 'the remaining musician still gets it');
  });
  test('R16.5 invitations may say who they are for (at most 60 characters); only leaders create them', async () => {
    const inv = (forName) => Object.assign({ bandId: NEON, bandName: 'Neon', invitedByName: 'Owner', createdBy: OWNER.memberId, createdAt: Date.now(), expiresAt: Date.now() + 86400000, status: 'active', role: 'member' }, forName == null ? {} : { forName });
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'invites/tok-for-dana-0123456789ab')).set(inv('Dana (drums)')));
    await assertFails(dbAs(OWNER).doc(P(NEON, 'invites/tok-for-long-0123456789ab')).set(inv('x'.repeat(61))));
    await assertFails(dbAs(A).doc(P(NEON, 'invites/tok-by-member-0123456789')).set(Object.assign(inv('Sam'), { createdBy: A.memberId })), 'members don\'t invite');
  });
});

// ── 17. Published setlists and personal notification settings ─────────────
describe('R17 published setlists and notification settings', () => {
  const P = (b, rest) => `bands/${b}/${rest}`;
  const OWNER = MEMBERS.nlOwner;
  const pub = (rev, by = OWNER.memberId) => ({ setlistId: 'nl-set-1', gigId: 'g1', rev, name: 'Set', songs: [{ id: 's1', t: 'Song' }], summary: ['x'], by, byName: 'x', at: 1, changeId: 'c' + rev });
  test('R17.1 owners/admins publish versions in order; versions are never edited; members read them', async () => {
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'setlistPubs/nl-set-1__r1')).set(pub(1)));
    await assertFails(dbAs(OWNER).doc(P(NEON, 'setlistPubs/nl-set-1__r3')).set(pub(3)), 'no gaps');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'setlistPubs/nl-set-1__r9')).set(pub(2)), 'id must match the version');
    await assertFails(dbAs(A).doc(P(NEON, 'setlistPubs/nl-set-1__r2')).set(pub(2, A.memberId)), 'members don\'t publish');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'setlistPubs/nl-set-1__r1')).update({ name: 'changed' }), 'write-once');
    await assertSucceeds(dbAs(A).doc(P(NEON, 'setlistPubs/nl-set-1__r1')).get());
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'setlistPubs/nl-set-1__r1')).get(), 'other band');
  });
  test('R17.2 notification settings are private to each musician', async () => {
    const ref = (m) => paths.rosterMember(NEON, m.memberId) + '/settings/notifications';
    await assertSucceeds(dbAs(A).doc(ref(A)).set({ chatter: 'mute' }));
    await assertFails(dbAs(B).doc(ref(A)).get(), 'a bandmate can\'t read them');
    await assertFails(dbAs(OWNER).doc(ref(A)).get(), 'nor can the owner');
    await assertFails(dbAs(A).doc(paths.rosterMember(NEON, A.memberId) + '/settings/other').set({ x: 1 }));
  });
  test('R17.3 what I\'ve seen on Pay (request 167) is mine alone: a number, nothing else; never deleted', async () => {
    const ref = (m) => paths.rosterMember(NEON, m.memberId) + '/settings/seen';
    await assertSucceeds(dbAs(A).doc(ref(A)).set({ pay: 1765600000000 }));
    await assertSucceeds(dbAs(A).doc(ref(A)).get());
    await assertFails(dbAs(A).doc(ref(A)).set({ pay: 'now' }), 'a time in ms');
    await assertFails(dbAs(A).doc(ref(A)).set({ pay: 1, chat: 2 }), 'only pay');
    await assertFails(dbAs(B).doc(ref(A)).get(), 'a bandmate can\'t read it');
    await assertFails(dbAs(OWNER).doc(ref(A)).set({ pay: 1 }), 'nor write it, even the owner');
    await assertFails(dbAs(A).doc(ref(A)).delete());
  });
});

// ── Personal · Only me and shared busy intervals ─────────────────────────────
describe('R-PERS personal calendar entries and shared availability', () => {
  const entry = { title: 'Dentist', date: '2026-12-03', start: '2:00 PM', end: '3:00 PM', note: 'Dr. Fiction', shareWith: [NEON], updatedAt: 1 };
  const own = (m) => dbAs(m).collection('users').doc(m.uid).collection('personal').doc('p1');
  test('R-PERS.1 a musician keeps a private entry: they can write and read it; no bandmate, owner, admin or signed-out visitor can read or list it', async () => {
    await assertSucceeds(own(A).set(entry));
    await assertSucceeds(own(A).get());
    for (const other of [B, MEMBERS.nlOwner, MEMBERS.nlAdmin, MEMBERS.vsOwner]) {
      await assertFails(dbAs(other).collection('users').doc(A.uid).collection('personal').doc('p1').get());
      await assertFails(dbAs(other).collection('users').doc(A.uid).collection('personal').get());
      await assertFails(dbAs(other).collection('users').doc(A.uid).collection('personal').doc('p2').set(entry));
    }
    await assertFails(dbSignedOut().collection('users').doc(A.uid).collection('personal').doc('p1').get());
    await assertFails(own(A).set({ ...entry, bandId: NEON }), 'only the personal fields');
  });
  test('R-PERS.2 shared availability holds only the busy interval: the musician writes their own; bandmates read it; nobody else writes it; another band cannot see it', async () => {
    const busy = { memberId: A.memberId, date: '2026-12-03', start: '2:00 PM', end: '3:00 PM', updatedAt: 1 };
    const ref = (m, id = A.memberId + '__p1') => dbAs(m).collection('bands').doc(NEON).collection('busy').doc(id);
    await assertSucceeds(ref(A).set(busy));
    await assertFails(ref(A).set({ ...busy, title: 'Dentist' }), 'no title');
    await assertFails(ref(A).set({ ...busy, note: 'x' }), 'no note');
    await assertSucceeds(ref(B).get());
    await assertSucceeds(ref(MEMBERS.nlAdmin).get());
    await assertFails(ref(MEMBERS.vsOwner).get(), 'another band');
    await assertFails(ref(B).set(busy), 'a bandmate cannot write it for A');
    await assertFails(ref(MEMBERS.nlAdmin).set(busy), 'nor can an admin');
    await assertFails(ref(B, B.memberId + '__p1').set(busy), 'memberId must be the writer');
    await assertFails(ref(MEMBERS.nlAdmin).delete());
    await assertSucceeds(ref(A).delete());
  });
});

// ── 18. Moved from r968: musicians' contact details, important dates, the archive (MIGRATION-R968.md) ──
describe('R18 contact details, important dates and the r968 archive', () => {
  const P = (b, rest) => `bands/${b}/${rest}`;
  const OWNER = MEMBERS.nlOwner, GUEST = MEMBERS.nlGuest;
  const seedOne = async (pathStr, data) => testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(pathStr).set(data); });
  test('R18.1 a musician\'s phone and email: bandmates and leaders read them; guests, removed members, other bands and visitors can\'t', async () => {
    await seedOne(P(NEON, 'memberContacts/' + A.memberId), { ph: '555-0101', em: 'a@example.test', source: 'r968' });
    for (const who of [A, B, OWNER, MEMBERS.nlAdmin]) await assertSucceeds(dbAs(who).doc(P(NEON, 'memberContacts/' + A.memberId)).get(), who.displayName + ' reads');
    await assertFails(dbAs(GUEST).doc(P(NEON, 'memberContacts/' + A.memberId)).get(), 'guest');
    await assertFails(dbAs(MEMBERS.nlRemoved).doc(P(NEON, 'memberContacts/' + A.memberId)).get(), 'removed member');
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'memberContacts/' + A.memberId)).get(), 'other band');
    await assertFails(dbSignedOut().doc(P(NEON, 'memberContacts/' + A.memberId)).get(), 'signed out');
    await assertFails(dbAs(GUEST).collection(P(NEON, 'memberContacts')).get(), 'guest lists none');
  });
  test('R18.2 each musician edits their own; a leader edits only a mate without an account; nothing else is stored there', async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const m of [A, OWNER]) await ctx.firestore().doc(paths.rosterMember(m.bandId, m.memberId)).set({ name: m.displayName, status: 'active', role: m.role, uid: m.uid });
      await ctx.firestore().doc(paths.rosterMember(NEON, 'r968-5')).set({ name: 'Not Joined Yet', status: 'active', sample: true, r968Id: 5 });
    });
    await assertSucceeds(dbAs(A).doc(P(NEON, 'memberContacts/' + A.memberId)).set({ ph: '555-0199', updatedBy: A.memberId, updatedAt: 1 }));
    await assertFails(dbAs(B).doc(P(NEON, 'memberContacts/' + A.memberId)).set({ ph: '555-0000' }), 'not someone else\'s');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'memberContacts/' + A.memberId)).set({ ph: '555-0000' }), 'a leader doesn\'t change a musician\'s own number');
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'memberContacts/r968-5')).set({ em: 'nj@example.test' }), 'a leader fills in a mate with no account');
    await assertFails(dbAs(A).doc(P(NEON, 'memberContacts/' + A.memberId)).set({ ph: '1', ssn: 'x' }), 'contact fields only');
    await assertFails(dbAs(GUEST).doc(P(NEON, 'memberContacts/' + GUEST.memberId)).get(), 'a guest can\'t even read their own entry');
  });
  test('R18.3 important dates: the whole band (guests too) reads them; musicians add and edit; leaders remove; other bands see nothing', async () => {
    const d = { title: 'Band photo shoot', date: '2027-01-05', recurring: false, allDay: true };
    await assertSucceeds(dbAs(A).doc(P(NEON, 'importantDates/i1')).set(d));
    await assertSucceeds(dbAs(GUEST).doc(P(NEON, 'importantDates/i1')).get());
    await assertFails(dbAs(GUEST).doc(P(NEON, 'importantDates/i2')).set(d), 'guests read only');
    await assertFails(dbAs(A).doc(P(NEON, 'importantDates/i1')).delete(), 'members don\'t remove');
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'importantDates/i1')).get(), 'other band');
    await assertFails(dbAs(A).doc(P(NEON, 'importantDates/i3')).set({ ...d, title: '' }), 'needs a title');
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'importantDates/i1')).delete());
  });
  test('R18.4 the r968 archive is not readable or writable from the app — not even by the band\'s owner', async () => {
    await seedOne(P(NEON, 'r968Archive/announcements__a01'), { collection: 'announcements', id: 'a01', data: { txt: 'x' } });
    for (const who of [OWNER, MEMBERS.nlAdmin, A, GUEST, MEMBERS.vsOwner]) {
      await assertFails(dbAs(who).doc(P(NEON, 'r968Archive/announcements__a01')).get(), who.displayName);
      await assertFails(dbAs(who).doc(P(NEON, 'r968Archive/x')).set({ a: 1 }), who.displayName + ' write');
    }
  });
});

// ── 19. Musicians from the original app (r968): "that's me" → the owner confirms; a claim exposes nothing ──
describe('R19 linking a musician from r968 to their account', () => {
  const P = (b, rest) => `bands/${b}/${rest}`;
  const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin, GUEST = MEMBERS.nlGuest;
  const claim = (who, n, extra) => Object.assign({ r968Id: n, r968Name: 'Dana Ruiz', uid: who.uid, name: who.displayName, status: 'claimed', claimedAt: 1 }, extra || {});
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(paths.rosterMember(NEON, 'r968-4')).set({ name: 'Dana Ruiz', inst: 'Bass', status: 'active', sample: true, r968Id: 4 });
      await db.doc(paths.rosterMember(NEON, 'r968-5')).set({ name: 'Dan Ruiz-Ortega', inst: 'Keys', status: 'active', sample: true, r968Id: 5 });
      await db.doc(paths.rosterMember(NEON, 'r968-9')).set({ name: 'Former Player', status: 'removed', sample: true, r968Id: 9 });
      // r968 history under the stand-in: a direct thread with the owner, and private song notes.
      await db.doc(P(NEON, 'dms/' + ['nl1', 'r968-4'].sort().join('__') + '/messages/d01')).set({ who: 'r968-4', to: 'nl1', txt: 'private', ts: 1 });
      await db.doc(P(NEON, 'members/r968-4/songNotes/s1')).set({ text: 'my private note', updatedAt: 1 });
    });
  });
  test('R19.1 invitations may name the r968 musician they are for (a number 1–99)', async () => {
    const inv = (forR968) => ({ bandId: NEON, bandName: 'Neon', invitedByName: 'Owner', createdBy: OWNER.memberId, createdAt: Date.now(), expiresAt: Date.now() + 86400000, status: 'active', role: 'member', forName: 'Dana Ruiz', forR968 });
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'invites/tok-r968-dana-0123456789')).set(inv(4)));
    await assertFails(dbAs(OWNER).doc(P(NEON, 'invites/tok-r968-bad-01234567890')).set(inv('4')), 'a number');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'invites/tok-r968-big-01234567890')).set(inv(100)), 'in range');
  });
  test('R19.2 a musician claims a current r968 musician for their own account only, once; not a former member; not as a guest', async () => {
    await assertFails(dbAs(A).doc(P(NEON, 'r968Links/4')).set(claim(B, 4)), 'not for someone else\'s account');
    await assertFails(dbAs(A).doc(P(NEON, 'r968Links/5')).set(claim(A, 4)), 'the number matches the document');
    await assertFails(dbAs(A).doc(P(NEON, 'r968Links/4')).set(claim(A, 4, { status: 'confirmed' })), 'a musician can\'t confirm themselves');
    await assertFails(dbAs(A).doc(P(NEON, 'r968Links/9')).set(claim(A, 9)), 'a former member is not claimable');
    await assertFails(dbAs(GUEST).doc(P(NEON, 'r968Links/4')).set(claim(GUEST, 4)), 'guests don\'t claim');
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'r968Links/4')).set(claim(MEMBERS.vsOwner, 4)), 'another band');
    await assertSucceeds(dbAs(A).doc(P(NEON, 'r968Links/4')).set(claim(A, 4)));
    await assertFails(dbAs(B).doc(P(NEON, 'r968Links/4')).set(claim(B, 4)), 'a second claim on the same musician (e.g. the invitation used twice) is refused');
    await assertFails(dbAs(A).doc(P(NEON, 'r968Links/4')).set(claim(A, 4, { name: 'Changed' })), 'nor rewritten by the claimant');
  });
  test('R19.3 only leaders see claims (besides the claimant); the owner confirms someone else\'s; "not them" removes it', async () => {
    await assertSucceeds(dbAs(A).doc(P(NEON, 'r968Links/4')).set(claim(A, 4)));
    await assertSucceeds(dbAs(A).doc(P(NEON, 'r968Links/4')).get(), 'the claimant sees their own');
    await assertFails(dbAs(B).doc(P(NEON, 'r968Links/4')).get(), 'a bandmate doesn\'t');
    await assertFails(dbAs(B).collection(P(NEON, 'r968Links')).get());
    await assertSucceeds(dbAs(OWNER).collection(P(NEON, 'r968Links')).get());
    await assertFails(dbAs(B).doc(P(NEON, 'r968Links/4')).update({ status: 'confirmed', decidedBy: B.memberId, decidedAt: 2 }), 'members don\'t confirm');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'r968Links/4')).update({ status: 'confirmed', decidedBy: OWNER.memberId, decidedAt: 2, uid: OWNER.uid }), 'confirming can\'t change whose claim it is');
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'r968Links/4')).update({ status: 'confirmed', decidedBy: OWNER.memberId, decidedAt: 2 }));
    await assertFails(dbAs(A).doc(P(NEON, 'r968Links/4')).delete(), 'once confirmed, only a leader undoes it');
    await assertSucceeds(dbAs(ADMIN).doc(P(NEON, 'r968Links/4')).delete());
    // An admin's own claim is confirmed by someone else.
    await assertSucceeds(dbAs(ADMIN).doc(P(NEON, 'r968Links/5')).set(claim(ADMIN, 5, { r968Name: 'Dan Ruiz-Ortega' })));
    await assertFails(dbAs(ADMIN).doc(P(NEON, 'r968Links/5')).update({ status: 'confirmed', decidedBy: ADMIN.memberId, decidedAt: 2 }), 'not your own');
  });
  test('R19.4 a claim — even a confirmed one, even a mistaken one — exposes no r968 direct message or private note', async () => {
    await assertSucceeds(dbAs(B).doc(P(NEON, 'r968Links/4')).set(claim(B, 4)));   // B is not Dana (mistaken)
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'r968Links/4')).update({ status: 'confirmed', decidedBy: OWNER.memberId, decidedAt: 2 }));
    const pair = ['nl1', 'r968-4'].sort().join('__');
    for (const who of [B, A, GUEST, ADMIN]) {
      await assertFails(dbAs(who).doc(P(NEON, 'dms/' + pair + '/messages/d01')).get(), who.displayName + ' reads no r968 DM');
      await assertFails(dbAs(who).collection(P(NEON, 'dms/' + pair + '/messages')).get(), who.displayName + ' lists no r968 DM');
      await assertFails(dbAs(who).doc(P(NEON, 'members/r968-4/songNotes/s1')).get(), who.displayName + ' reads no r968 note');
    }
    // An account can't make itself "r968-4": a membership's memberId must be its own uid.
    await assertFails(dbAs(B).doc(paths.membership(NEON, B.uid)).update({ memberId: 'r968-4' }));
  });
});

// ── ROSTER-KEYS: a roster entry carries only roster fields; contacts can never be put there ──
describe('R27 roster entries hold only roster fields (contacts stay in memberContacts)', () => {
  const P = (rest) => `bands/${NEON}/${rest}`;
  const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin;
  async function seedRoster() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      for (const m of Object.values(MEMBERS)) await db.doc(paths.rosterMember(m.bandId, m.memberId)).set({ name: m.displayName, inst: '', color: '#4a9eff', status: m.status, role: m.role, uid: m.uid, order: 1 });
      // A migrated entry as the copy writes it, plus an older field the original app once kept.
      await db.doc(P('members/r968-4')).set({ name: 'Dana Old', inst: 'Bass', av: 'DO', color: '#06d6a0', status: 'active', role: 'member', order: 4, sample: true, r968Id: 4, portraitAssetId: 'img1', mergedR968: 4, legacyNote: 'kept' });
    });
  }
  test('R27.1 every app write still works: a sample mate, a leader\'s edit of a migrated entry, a musician\'s own name and portrait', async () => {
    await seedRoster();
    await assertSucceeds(dbAs(OWNER).doc(P('members/sample-1')).set({ name: 'Sam Sample', inst: 'Keys', color: '#4a9eff', status: 'active', order: 101, sample: true }));
    await assertSucceeds(dbAs(OWNER).doc(P('members/r968-4')).update({ name: 'Dana New', inst: 'Bass', av: 'DN' }), 'an older field on the entry doesn\'t block an update');
    await assertSucceeds(dbAs(ADMIN).doc(P('members/r968-4')).update({ portraitAssetId: 'img2' }), 'a sample mate\'s portrait');
    await assertSucceeds(dbAs(OWNER).doc(P('members/r968-4')).update({ order: 5, r968Id: 4, mergedR968: 4 }));
    await assertSucceeds(dbAs(A).doc(paths.rosterMember(NEON, A.memberId)).update({ name: 'Blake R', inst: 'Drums', av: 'BR', color: '#c47dff', portraitAssetId: 'me1' }));
  });
  test('R27.2 phone, email, address or birthday can\'t be added to a roster entry by anyone', async () => {
    await seedRoster();
    for (const extra of [{ ph: '555-0100' }, { em: 'x@example.test' }, { addr: '1 Main St' }, { bday: '1990-01-01' }, { phone: '555' }, { email: 'x@y' }]) {
      const k = Object.keys(extra)[0];
      await assertFails(dbAs(OWNER).doc(P('members/sample-2')).set({ name: 'Sam', inst: '', color: '#4a9eff', status: 'active', order: 1, sample: true, ...extra }), 'create with ' + k);
      await assertFails(dbAs(OWNER).doc(P('members/r968-4')).update(extra), 'a leader adds ' + k);
      await assertFails(dbAs(A).doc(paths.rosterMember(NEON, A.memberId)).update(extra), 'a musician adds ' + k + ' to their own entry');
    }
    await assertFails(dbAs(OWNER).doc(P('members/r968-4')).update({ name: 'Dana', ph: '555-0100' }), 'not alongside an allowed change either');
  });
});

// ── 20. Song suggestions & votes; announcements ──
describe('R20 song suggestions, votes and announcements', () => {
  const P = (b, rest) => `bands/${b}/${rest}`;
  const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin, GUEST = MEMBERS.nlGuest;
  const sug = (who) => ({ title: 'Harbor Moon', artist: 'Juno Vale', note: 'Good closer?', ref: 'https://www.youtube.com/watch?v=x', by: who.memberId, byName: who.displayName, createdAt: 1, yes: [who.memberId], no: [], status: 'open' });
  // Whole arrays (what arrayUnion/arrayRemove resolve to); the app uses arrayUnion so two votes at once both land (UPG/SUG browser story).
  test('R20.1 musicians suggest as themselves (with their own yes); guests and other bands don\'t', async () => {
    await assertSucceeds(dbAs(A).doc(P(NEON, 'suggestions/s1')).set(sug(A)));
    await assertFails(dbAs(A).doc(P(NEON, 'suggestions/s2')).set({ ...sug(A), by: B.memberId }), 'as someone else');
    await assertFails(dbAs(A).doc(P(NEON, 'suggestions/s3')).set({ ...sug(A), yes: [A.memberId, B.memberId] }), 'no votes for others');
    await assertFails(dbAs(GUEST).doc(P(NEON, 'suggestions/s4')).set(sug(GUEST)), 'guest');
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'suggestions/s5')).set(sug(MEMBERS.vsOwner)), 'other band');
    await assertSucceeds(dbAs(GUEST).doc(P(NEON, 'suggestions/s1')).get(), 'the band reads');
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'suggestions/s1')).get());
  });
  test('R20.2 each musician moves only their own vote; each a separate write', async () => {
    await assertSucceeds(dbAs(A).doc(P(NEON, 'suggestions/s1')).set(sug(A)));
    await assertSucceeds(dbAs(B).doc(P(NEON, 'suggestions/s1')).update({ yes: [A.memberId, B.memberId], no: [] }));
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'suggestions/s1')).update({ yes: [A.memberId, B.memberId], no: [OWNER.memberId] }));
    let d; await testEnv.withSecurityRulesDisabled(async (ctx) => { d = (await ctx.firestore().doc(P(NEON, 'suggestions/s1')).get()).data(); });
    assert.deepEqual([d.yes.sort(), d.no], [[A.memberId, B.memberId].sort(), [OWNER.memberId]]);
    await assertFails(dbAs(B).doc(P(NEON, 'suggestions/s1')).update({ yes: [B.memberId] }), 'not someone else\'s vote');
    await assertFails(dbAs(B).doc(P(NEON, 'suggestions/s1')).update({ yes: [A.memberId, B.memberId], no: [OWNER.memberId, B.memberId] }), 'not yes and no at once');
    await assertFails(dbAs(B).doc(P(NEON, 'suggestions/s1')).update({ title: 'Changed' }));
    await assertFails(dbAs(GUEST).doc(P(NEON, 'suggestions/s1')).update({ yes: [A.memberId, B.memberId, GUEST.memberId] }), 'guests don\'t vote');
  });
  test('R20.3 a leader accepts into Songs once, with the song in the same write; a second accept is refused; musicians can\'t accept', async () => {
    await assertSucceeds(dbAs(A).doc(P(NEON, 'suggestions/s1')).set(sug(A)));
    const accept = (who) => { const db = dbAs(who); const b = db.batch(); b.set(db.doc(P(NEON, 'library/sug-s1')), { id: 'sug-s1', title: 'Harbor Moon' }); b.update(db.doc(P(NEON, 'suggestions/s1')), { status: 'accepted', songId: 'sug-s1', decidedBy: who.memberId, decidedAt: 2 }); return b.commit(); };
    await assertFails(accept(B), 'a musician');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'suggestions/s1')).update({ status: 'accepted', songId: 'sug-s1', decidedBy: OWNER.memberId, decidedAt: 2 }), 'not without the song');
    await assertSucceeds(accept(OWNER));
    await assertFails(accept(ADMIN), 'a second accept (another leader at the same time, or a second tap)');
    await assertFails(dbAs(B).doc(P(NEON, 'suggestions/s1')).update({ yes: [A.memberId, B.memberId] }), 'no votes after it\'s decided');
  });
  test('R20.5 a suggestion carries the looked-up details (length, BPM, https lyrics page, video runtime, sources); malformed ones are refused', async () => {
    const det = { dur: '3:24', bpm: 103, lyrics: 'https://lyrics.example.test/walk-like-an-egyptian', ytLen: '3:31', src: { dur: 'MusicBrainz', bpm: 'GetSongBPM' } };
    await assertSucceeds(dbAs(A).doc(P(NEON, 'suggestions/d1')).set({ ...sug(A), ...det }));
    await assertFails(dbAs(A).doc(P(NEON, 'suggestions/d2')).set({ ...sug(A), dur: '3 min' }), 'length as m:ss');
    await assertFails(dbAs(A).doc(P(NEON, 'suggestions/d3')).set({ ...sug(A), bpm: '103' }), 'BPM a number');
    await assertFails(dbAs(A).doc(P(NEON, 'suggestions/d4')).set({ ...sug(A), bpm: 9000 }), 'BPM in range');
    await assertFails(dbAs(A).doc(P(NEON, 'suggestions/d5')).set({ ...sug(A), lyrics: 'javascript:alert(1)' }), 'lyrics an https page');
    await assertFails(dbAs(A).doc(P(NEON, 'suggestions/d6')).set({ ...sug(A), src: { owner: 'x' } }), 'sources only for the details');
    await assertFails(dbAs(A).doc(P(NEON, 'suggestions/d7')).set({ ...sug(A), extra: 1 }), 'nothing else');
  });
  test('R20.9 suggestion reminders, Nudge and Re-propose (request 149): once each, two phones at once write one, never to someone who voted', async () => {
    const SUG = require('../../js/oot-suggestions.js');
    const fb = (await import('firebase/compat/app')).default; await import('firebase/compat/firestore');
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const m of Object.values(MEMBERS)) await ctx.firestore().doc(paths.rosterMember(m.bandId, m.memberId)).set({ name: m.displayName, status: m.status, role: m.role });
    });
    const VOTERS = ['nl1', 'nl2', 'nl3', 'nl4'];
    const T = Date.UTC(2026, 11, 1, 18), D = 24 * 3600 * 1000;
    await assertSucceeds(dbAs(A).doc(P(NEON, 'suggestions/s9')).set({ ...sug(A), createdAt: T }));
    await assertSucceeds(dbAs(B).doc(P(NEON, 'suggestions/s9')).update({ no: fb.firestore.FieldValue.arrayUnion(B.memberId) }));
    const fresh = async () => { let d; await testEnv.withSecurityRulesDisabled(async (ctx) => { d = (await ctx.firestore().doc(P(NEON, 'suggestions/s9')).get()).data(); }); return { id: 's9', ...d }; };
    const out = async () => { let d; await testEnv.withSecurityRulesDisabled(async (ctx) => { d = (await ctx.firestore().collection(P(NEON, 'reminders')).get()).docs.map((x) => [x.id, x.data().to, x.data().mode]); }); return d.sort(); };
    // Two phones (Blake and Casey) sweep at the same moment, a day in: nl1 and nl2 each get one reminder.
    const list = [await fresh()];
    await Promise.all([A, B].map((w) => SUG.sweep(dbAs(w), NEON, list, VOTERS, w.memberId, T + D)));
    assert.deepEqual(await out(), [['sug-s9-nl1-r1', 'nl1', 'auto'], ['sug-s9-nl2-r1', 'nl2', 'auto']]);
    // Directly: no reminder to someone who voted, and a musician can't send a manual one.
    await assertFails(dbAs(A).doc(P(NEON, 'reminders/sug-s9-nl4-r1')).set({ to: 'nl4', suggestionId: 's9', reminderNumber: 1, mode: 'auto', title: 't', message: 'm', createdBy: A.memberId, createdAt: 1, push: 'disabled' }), 'nl4 voted');
    await assertFails(dbAs(A).doc(P(NEON, 'reminders/sug-s9-nl2-r2-mx')).set({ to: 'nl2', suggestionId: 's9', reminderNumber: 2, mode: 'manual', title: 't', message: 'm', createdBy: A.memberId, createdAt: 1, push: 'disabled' }), 'a Nudge is a leader\'s');
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'reminders/sug-s9-nl2-r2-mx')).set({ to: 'nl2', suggestionId: 's9', reminderNumber: 2, mode: 'manual', title: 't', message: 'm', createdBy: OWNER.memberId, createdAt: 1, push: 'disabled' }), 'control: a leader\'s Nudge');
    // Re-propose: a leader only; asks those who haven't voted (not the leader, not nl3 who suggested it, not nl4 who voted).
    await assertFails(dbAs(B).doc(P(NEON, 'suggestions/s9')).update({ reopenedAt: 5, reopenedBy: B.memberId }), 'a musician can\'t re-propose');
    const r = await SUG.repropose(dbAs(OWNER), NEON, 's9', { by: OWNER.memberId, voterIds: VOTERS, now: T + 7 * D });
    assert.deepEqual(r.asked, ['nl2']);
    const after = await fresh();
    assert.equal(after.reopenedAt, T + 7 * D);
    // A day after the re-propose: automatic reminders again, once each, with two phones sweeping.
    await Promise.all([A, B].map((w) => SUG.sweep(dbAs(w), NEON, [after], VOTERS, w.memberId, T + 8 * D)));
    const later = (await out()).filter(([k]) => !/-r1$/.test(k) && !/-mx$/.test(k));
    assert.deepEqual(later, [[`sug-s9-nl2-r2-mrp${T + 7 * D}`, 'nl2', 'manual'], ['sug-s9-nl1-r2', 'nl1', 'auto'], ['sug-s9-nl2-r3', 'nl2', 'auto']].sort());
    // Decided: nothing more.
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'suggestions/s9')).update({ status: 'declined', decidedBy: OWNER.memberId, decidedAt: 9 }));
    const res = await SUG.remind(dbAs(A), NEON, 's9', ['nl2'], { mode: 'auto', by: A.memberId, voterIds: VOTERS, now: T + 20 * D });
    assert.deepEqual(res.map((x) => x.reason), ['closed']);
  });
  test('R20.6 who may do what with a suggestion\'s details: a musician and a leader send them; a guest and another band\'s leader can\'t send or read them; nobody edits them afterwards; a leader still accepts', async () => {
    const det = { dur: '3:24', bpm: 103, lyrics: 'https://lyrics.example.test/walk-like-an-egyptian', ytLen: '3:31', src: { dur: 'MusicBrainz', bpm: 'GetSongBPM' } };
    await assertSucceeds(dbAs(A).doc(P(NEON, 'suggestions/w1')).set({ ...sug(A), ...det }), 'an ordinary musician');
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'suggestions/w2')).set({ ...sug(OWNER), ...det }), 'the band leader');
    await assertFails(dbAs(GUEST).doc(P(NEON, 'suggestions/w3')).set({ ...sug(GUEST), ...det }), 'a guest (substitute)');
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'suggestions/w4')).set({ ...sug(MEMBERS.vsOwner), ...det }), 'another band\'s leader');
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'suggestions/w1')).get(), 'another band\'s leader can\'t read it');
    await assertSucceeds(dbAs(B).doc(P(NEON, 'suggestions/w1')).get(), 'a bandmate reads it');
    await assertFails(dbAs(A).doc(P(NEON, 'suggestions/w1')).update({ dur: '9:99' }), 'the suggester can\'t change the details afterwards');
    await assertFails(dbAs(OWNER).doc(P(NEON, 'suggestions/w1')).update({ bpm: 140 }), 'nor can a leader');
    await assertSucceeds(dbAs(B).doc(P(NEON, 'suggestions/w1')).update({ yes: [A.memberId, B.memberId], no: [] }), 'votes work as before');
    const db = dbAs(OWNER); const b = db.batch();
    b.set(db.doc(P(NEON, 'library/sug-w1')), { id: 'sug-w1', title: 'Harbor Moon', dur: '3:24', bpm: 103 });
    b.set(db.doc(P(NEON, 'songdetails/sug-w1')), { dur: '3:24', bpm: 103, lyrics: det.lyrics, ytLen: '3:31', sources: det.src });
    b.update(db.doc(P(NEON, 'suggestions/w1')), { status: 'accepted', songId: 'sug-w1', decidedBy: OWNER.memberId, decidedAt: 2 });
    await assertSucceeds(b.commit(), 'a leader accepts it into Songs with its details');
    const m = dbAs(A); const b2 = m.batch();
    b2.set(m.doc(P(NEON, 'library/sug-w2')), { id: 'sug-w2', title: 'Harbor Moon' });
    b2.update(m.doc(P(NEON, 'suggestions/w2')), { status: 'accepted', songId: 'sug-w2', decidedBy: A.memberId, decidedAt: 2 });
    await assertFails(b2.commit(), 'a musician can\'t accept');
  });
  test('R20.4 announcements: leaders post; each musician dismisses only for themselves; leaders take one down', async () => {
    const ann = { text: 'New merch shirts arrive next week', by: OWNER.memberId, byName: OWNER.displayName, createdAt: 1, dismissedBy: [], active: true };
    await assertFails(dbAs(A).doc(P(NEON, 'announcements/a1')).set({ ...ann, by: A.memberId }), 'musicians don\'t post');
    await assertSucceeds(dbAs(OWNER).doc(P(NEON, 'announcements/a1')).set(ann));
    await assertSucceeds(dbAs(GUEST).doc(P(NEON, 'announcements/a1')).get());
    await assertSucceeds(dbAs(A).doc(P(NEON, 'announcements/a1')).update({ dismissedBy: [A.memberId] }));
    await assertFails(dbAs(A).doc(P(NEON, 'announcements/a1')).update({ dismissedBy: [A.memberId, B.memberId] }), 'not for someone else');
    await assertSucceeds(dbAs(A).doc(P(NEON, 'announcements/a1')).update({ dismissedBy: [] }), 'find it again');
    await assertFails(dbAs(A).doc(P(NEON, 'announcements/a1')).update({ text: 'x' }));
    await assertFails(dbAs(A).doc(P(NEON, 'announcements/a1')).update({ active: false }));
    await assertSucceeds(dbAs(ADMIN).doc(P(NEON, 'announcements/a1')).update({ active: false }));
    await assertFails(dbAs(MEMBERS.vsOwner).doc(P(NEON, 'announcements/a1')).get());
  });
});

describe('R21 beta study: opt-in, names only, admin-only reading, limited to beta bands', () => {
  const ADMIN = { uid: 'uid-beta-admin' };
  const A = MEMBERS.nlMemberA, B = MEMBERS.nlMemberB, V = MEMBERS.vsMember;
  let FieldValue = null;
  before(async () => {
    const fb = (await import('firebase/compat/app')).default;
    await import('firebase/compat/firestore');
    FieldValue = fb.firestore.FieldValue;
  });
  const evt = (over) => Object.assign({ k: 'a', n: 'flyer.saved', sc: 'flyer_editor', b: NEON, sid: 'abcdef1234', ct: Date.now() }, over || {});
  const time = (n, v, a) => ({ k: 't', n, b: NEON, sid: 'abcdef1234', ct: Date.now(), v, a });
  async function setup() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      // The admin document is made the way Rich makes it, in the Firebase console (no app account can).
      await db.doc('betaAdmins/' + ADMIN.uid).set({ note: 'beta administrator' });
      await db.doc('betaBands/' + NEON).set({ name: 'Neon Lanterns', addedAt: 1, addedBy: ADMIN.uid });
      await db.doc(paths.band(NEON) + '/invites/tok-aaaaaaaaaaaaaaaaaaaaaa').set({ bandId: NEON, status: 'active', forName: 'Jo Rivera', createdAt: 1, expiresAt: Date.now() + 86400000, role: 'member' });
      await db.doc(paths.band(VELVET) + '/invites/tok-bbbbbbbbbbbbbbbbbbbbbb').set({ bandId: VELVET, status: 'active', createdAt: 1, expiresAt: Date.now() + 86400000, role: 'member' });
    });
  }
  const answer = (m, state, everIn) => dbAs(m).doc('betaParticipants/' + m.uid).set({ state, notice: 2, at: FieldValue.serverTimestamp(), everIn: everIn == null ? state === 'in' : everIn });
  const write = (m, id, d) => dbAs(m).doc('betaActivity/' + m.uid + '/log/' + id).set(Object.assign({ at: FieldValue.serverTimestamp() }, d));

  test('R21.1 nothing is recorded until the tester says yes; then names and times only', async () => {
    await setup();
    await assertFails(write(A, 'abcdef1234-a0001', evt()));
    await assertSucceeds(answer(A, 'in'));
    await assertSucceeds(write(A, 'abcdef1234-a0001', evt()));
    await assertSucceeds(write(A, 'abcdef1234-t0002', time('setlist', 600000, 60000)));
    await assertFails(write(A, 'abcdef1234-a0003', evt({ text: 'see you at 8' })), 'no typed text');
    await assertFails(write(A, 'abcdef1234-a0004', evt({ n: 'Hey everyone, pay is $120' })), 'a name, never a sentence');
    await assertFails(write(A, 'abcdef1234-a0005', evt({ lat: 40.1 })), 'no location');
    await assertFails(write(A, 'abcdef1234-t0006', time('setlist', 1000, 5000)), 'active time can\'t exceed visible time');
    await assertFails(write(A, 'abcdef1234-a0007', evt({ b: VELVET })), 'not their band');
    await assertFails(write(B, 'abcdef1234-a0001', evt()), 'a bandmate who hasn\'t said yes');
  });

  test('R21.2 a resend of the same stretch is refused (no double counting); no edits', async () => {
    await setup(); await answer(A, 'in');
    await assertSucceeds(write(A, 'abcdef1234-t0001', time('chat', 30000, 30000)));
    await assertFails(write(A, 'abcdef1234-t0001', time('chat', 90000, 90000)));
  });

  test('R21.3 only the beta administrator reads individual activity; bandmates and the band owner can\'t', async () => {
    await setup(); await answer(A, 'in'); await write(A, 'abcdef1234-a0001', evt());
    await assertSucceeds(dbAs(ADMIN).collection('betaActivity/' + A.uid + '/log').get());
    await assertFails(dbAs(B).collection('betaActivity/' + A.uid + '/log').get());
    await assertFails(dbAs(MEMBERS.nlOwner).collection('betaActivity/' + A.uid + '/log').get(), 'not even the band owner');
    await assertFails(dbAs(B).doc('betaParticipants/' + A.uid).get());
    await assertSucceeds(dbAs(ADMIN).doc('betaParticipants/' + A.uid).get());
  });

  test('R21.4 stopping: later writes are refused, and the tester can delete what they shared', async () => {
    await setup(); await answer(A, 'in'); await write(A, 'abcdef1234-a0001', evt());
    await assertSucceeds(answer(A, 'out', true));
    await assertFails(write(A, 'abcdef1234-a0002', evt()));
    await assertFails(answer(A, 'out', false), 'having taken part stays on record');
    await assertSucceeds(dbAs(A).doc('betaActivity/' + A.uid + '/log/abcdef1234-a0001').delete());
    await assertFails(dbAs(B).doc('betaActivity/' + A.uid + '/log/abcdef1234-a0001').delete());
  });

  test('R21.5 the administrator reads rosters and invitations of beta bands only; nobody becomes an administrator', async () => {
    await setup();
    await assertSucceeds(dbAs(ADMIN).collection(paths.band(NEON) + '/memberships').get());
    await assertSucceeds(dbAs(ADMIN).collection(paths.band(NEON) + '/invites').get());
    await assertSucceeds(dbAs(ADMIN).collection(paths.band(NEON) + '/members').get());
    await assertFails(dbAs(ADMIN).collection(paths.band(VELVET) + '/memberships').get(), 'not in the beta');
    await assertFails(dbAs(ADMIN).collection(paths.band(VELVET) + '/invites').get());
    await assertFails(dbAs(ADMIN).collection(paths.band(NEON) + '/messages').get(), 'never chat');
    await assertFails(dbAs(ADMIN).collection(paths.band(NEON) + '/pay').get(), 'never pay');
    await assertFails(dbAs(A).doc('betaAdmins/' + A.uid).set({ x: 1 }));
    await assertFails(dbAs(MEMBERS.vsOwner).doc('betaBands/' + VELVET).set({ name: 'Velvet Static', addedAt: FieldValue.serverTimestamp(), addedBy: MEMBERS.vsOwner.uid }), 'a band can\'t add itself');
    await assertSucceeds(dbAs(ADMIN).doc('betaBands/' + VELVET).set({ name: 'Velvet Static', addedAt: FieldValue.serverTimestamp(), addedBy: ADMIN.uid }));
    await assertSucceeds(dbAs(V).doc('betaBands/' + VELVET).get(), 'its musicians can see it is in the beta (to be asked)');
    await assertFails(dbAs(V).doc('betaBands/' + NEON).get());
  });
});

describe('R22 Send feedback: every band (request 277), created once, the tester reads their own, the administrator reads all', () => {
  const ADMIN = { uid: 'uid-beta-admin' };
  const A = MEMBERS.nlMemberA, B = MEMBERS.nlMemberB, V = MEMBERS.vsMember, O = MEMBERS.nlOwner;
  let FieldValue = null;
  before(async () => {
    const fb = (await import('firebase/compat/app')).default;
    await import('firebase/compat/firestore');
    FieldValue = fb.firestore.FieldValue;
  });
  async function setup() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc('betaAdmins/' + ADMIN.uid).set({ note: 'beta administrator' });
      await db.doc('betaBands/' + NEON).set({ name: 'Neon Lanterns', addedAt: 1, addedBy: ADMIN.uid });
      // Everyone here has joined the beta (the gate: R23); seeded directly, a shortcut for their own Join beta tap.
      for (const m of [A, B, O]) await db.doc('betaParticipants/' + m.uid).set({ state: 'in', notice: 2, at: 1, everIn: true });
    });
  }
  const fb = (m, over) => Object.assign({ uid: m.uid, name: m.displayName, b: m.bandId, bn: 'Neon Lanterns', cat: 'bug', text: 'Tapped Save on Add Song and nothing happened',
    sc: 'song_add', where: 'Songs → Add Song', build: 'r1001', ct: Date.now(), shot: false, status: 'new',
    at: FieldValue.serverTimestamp(), statusAt: FieldValue.serverTimestamp() }, over || {});
  const send = (m, id, over) => dbAs(m).doc('betaFeedback/' + id).set(fb(m, over));
  const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

  test('R22.1 a musician sends a report, beta band or not (request 277); only for their own band', async () => {
    await setup();
    await assertSucceeds(send(A, 'fbaaaaaaaaaa01'));
    await assertSucceeds(send(V, 'fbvvvvvvvvvv01'));   // request 277: Velvet Static is not in the beta and can still send feedback
    await assertFails(send(A, 'fbaaaaaaaaaa02', { uid: B.uid }), 'only as yourself');
    await assertFails(send(A, 'fbaaaaaaaaaa03', { b: VELVET }), 'only for your own band');
    await assertFails(send(A, 'fbaaaaaaaaaa04', { text: '' }), 'a comment is required');
    await assertFails(send(A, 'fbaaaaaaaaaa05', { status: 'fixed' }), 'a tester can\'t set a status');
    await assertFails(send(A, 'fbaaaaaaaaaa06', { chat: 'see you at 8' }), 'no extra fields (no chat, no drafts)');
    await assertFails(send(A, 'fbaaaaaaaaaa07', { cat: 'rant' }));
    await assertFails(send(A, 'NOT-AN-ID'));
  });

  test('R22.2 a retry of the same report is refused, so there is only ever one', async () => {
    await setup();
    await assertSucceeds(send(A, 'fbaaaaaaaaaa11'));
    await assertFails(send(A, 'fbaaaaaaaaaa11', { text: 'second copy' }));
    // "Did my report arrive?" — the tester can ask about their id, before and after it exists.
    await assertSucceeds(dbAs(A).doc('betaFeedback/fbaaaaaaaaaa11').get());
    await assertSucceeds(dbAs(A).doc('betaFeedback/fbaaaaaaaaaa99').get());
  });

  test('R22.3 the screenshot the tester chose goes with the report, once; shot:true needs one', async () => {
    await setup();
    const db = dbAs(A);
    const b1 = db.batch(); b1.set(db.doc('betaFeedback/fbaaaaaaaaaa21'), fb(A, { shot: true })); b1.set(db.doc('betaFeedback/fbaaaaaaaaaa21/shot/img'), { data: JPEG });
    await assertSucceeds(b1.commit());
    await assertFails(send(A, 'fbaaaaaaaaaa22', { shot: true }), 'says there is a screenshot but sends none');
    await assertFails(db.doc('betaFeedback/fbaaaaaaaaaa21/shot/img').set({ data: JPEG }), 'never replaced');
    const b2 = db.batch(); b2.set(db.doc('betaFeedback/fbaaaaaaaaaa23'), fb(A, { shot: true })); b2.set(db.doc('betaFeedback/fbaaaaaaaaaa23/shot/img'), { data: 'hello' });
    await assertFails(b2.commit(), 'an image only');
    await assertSucceeds(db.doc('betaFeedback/fbaaaaaaaaaa21/shot/img').get());
    await assertFails(dbAs(B).doc('betaFeedback/fbaaaaaaaaaa21/shot/img').get(), 'not a bandmate');
    await assertSucceeds(dbAs(ADMIN).doc('betaFeedback/fbaaaaaaaaaa21/shot/img').get());
  });

  test('R22.4 testers see only their own reports; bandmates and the band owner can\'t; the administrator sees every band\'s', async () => {
    await setup();
    await send(A, 'fbaaaaaaaaaa31'); await send(B, 'fbbbbbbbbbbb31', { cat: 'idea', text: 'A metronome on the setlist' });
    await assertSucceeds(dbAs(A).collection('betaFeedback').where('uid', '==', A.uid).get());
    await assertFails(dbAs(A).collection('betaFeedback').get(), 'not everyone\'s');
    await assertFails(dbAs(A).doc('betaFeedback/fbbbbbbbbbbb31').get(), 'not a bandmate\'s');
    await assertFails(dbAs(O).doc('betaFeedback/fbaaaaaaaaaa31').get(), 'not even the band owner');
    await assertFails(dbAs(O).collection('betaFeedback').where('b', '==', NEON).get());
    const all = await assertSucceeds(dbAs(ADMIN).collection('betaFeedback').get());
    assert.equal(all.size, 2);
  });

  test('R22.5 only the administrator changes the status and fix note; the tester\'s words never change', async () => {
    await setup(); await send(A, 'fbaaaaaaaaaa41');
    const fixed = { status: 'fixed', statusAt: FieldValue.serverTimestamp(), fixBuild: 'r1002', fixNote: 'Save works now; try adding a song again.' };
    await assertFails(dbAs(A).doc('betaFeedback/fbaaaaaaaaaa41').update(fixed), 'not the tester');
    await assertFails(dbAs(O).doc('betaFeedback/fbaaaaaaaaaa41').update(fixed), 'not the band owner');
    await assertSucceeds(dbAs(ADMIN).doc('betaFeedback/fbaaaaaaaaaa41').update(fixed));
    await assertSucceeds(dbAs(ADMIN).doc('betaFeedback/fbaaaaaaaaaa41').update({ group: 'fbaaaaaaaaaa41' }), 'grouping keeps the status and its time');
    await assertFails(dbAs(ADMIN).doc('betaFeedback/fbaaaaaaaaaa41').update({ status: 'closed' }), 'a new status is stamped with the time');
    await assertFails(dbAs(ADMIN).doc('betaFeedback/fbaaaaaaaaaa41').update({ text: 'reworded', statusAt: FieldValue.serverTimestamp() }), 'the original wording is kept');
    await assertFails(dbAs(ADMIN).doc('betaFeedback/fbaaaaaaaaaa41').update({ status: 'done', statusAt: FieldValue.serverTimestamp() }));
    await assertFails(dbAs(ADMIN).doc('betaFeedback/fbaaaaaaaaaa41').delete());
    const r = await dbAs(A).doc('betaFeedback/fbaaaaaaaaaa41').get();
    assert.equal(r.data().fixNote, 'Save works now; try adding a song again.');
    assert.equal(r.data().text, 'Tapped Save on Add Song and nothing happened');
  });
});

describe('R23 the private-beta gate: each musician joins for themselves; revoke a tester; remove a band', () => {
  const ADMIN = { uid: 'uid-beta-admin' };
  const A = MEMBERS.nlMemberA, B = MEMBERS.nlMemberB, O = MEMBERS.nlOwner, V = MEMBERS.vsMember, VO = MEMBERS.vsOwner;
  let FieldValue = null;
  before(async () => {
    const fb = (await import('firebase/compat/app')).default;
    await import('firebase/compat/firestore');
    FieldValue = fb.firestore.FieldValue;
  });
  async function setup() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc('betaAdmins/' + ADMIN.uid).set({ note: 'beta administrator' });
      await db.doc('betaBands/' + NEON).set({ name: 'Neon Lanterns', addedAt: 1, addedBy: ADMIN.uid });
      await db.doc(paths.band(NEON) + '/members/nl3').set({ name: 'Blake Rivers', status: 'active' });
      await db.doc(paths.band(VELVET) + '/members/vs2').set({ name: 'Emery Vale', status: 'active' });
      // writeBand is a musician adding a setlist: both bands let musicians change setlists (SETLIST-MEMBER-EDIT), so
      // a refusal here is the beta gate's.
      for (const b of [NEON, VELVET]) await db.doc(paths.band(b)).set({ setlistEdit: 'everyone' }, { merge: true });
    });
  }
  const join = (m, notice = 2) => dbAs(m).doc('betaParticipants/' + m.uid).set({ state: 'in', notice, at: FieldValue.serverTimestamp(), everIn: true }, { merge: true });
  const leave = (m) => dbAs(m).doc('betaParticipants/' + m.uid).set({ state: 'out', notice: 2, at: FieldValue.serverTimestamp(), everIn: true }, { merge: true });
  const readBand = (m, bandId) => dbAs(m).doc(paths.setlist(bandId, bandId === NEON ? SETLISTS.neon.id : SETLISTS.velvet.id)).get();
  const writeBand = (m, bandId, id) => dbAs(m).doc(paths.setlist(bandId, id)).set({ name: 'Gate test', songs: [], createdBy: m.memberId });
  const revoke = (on, who) => dbAs(who || ADMIN).doc('betaParticipants/' + on.uid).set({ revoked: true, revokedAt: FieldValue.serverTimestamp() }, { merge: true });

  test('R23.1 a beta band is closed to each musician until they join; a band outside the beta is unaffected', async () => {
    await setup();
    await assertFails(readBand(A, NEON), 'not joined yet');
    await assertFails(writeBand(A, NEON, 'gate-1'));
    await assertSucceeds(dbAs(A).doc(paths.membership(NEON, A.uid)).get(), 'their own membership (to list their bands)');
    await assertSucceeds(dbAs(A).doc('betaBands/' + NEON).get(), 'the band\'s beta status (to show the terms)');
    await assertSucceeds(dbAs(A).doc(paths.band(NEON)).get(), 'the band\'s name record (for the band list)');
    await assertFails(dbAs(V).doc(paths.band(NEON)).get(), 'but never another band\'s');
    await assertSucceeds(readBand(V, VELVET), 'Velvet Static is not in the beta');
    await assertSucceeds(join(A, 1));
    await assertFails(readBand(A, NEON), 'accepted only the old opt-in notice: must accept the new terms');
    await assertSucceeds(join(A));
    await assertSucceeds(readBand(A, NEON));
    await assertSucceeds(writeBand(A, NEON, 'gate-2'));
    await assertFails(readBand(A, VELVET), 'joining the beta opens nothing of another band');
    await assertFails(readBand(V, NEON));
  });

  test('R23.2 a bandleader cannot accept for anyone else', async () => {
    await setup();
    await assertSucceeds(join(O));
    await assertSucceeds(readBand(O, NEON));
    await assertFails(dbAs(O).doc('betaParticipants/' + A.uid).set({ state: 'in', notice: 2, at: FieldValue.serverTimestamp(), everIn: true }));
    await assertFails(readBand(A, NEON), 'the owner joining doesn\'t join A');
    await assertFails(revoke(A, O), 'nor revoke anyone');
  });

  test('R23.3 Decline or Leave closes the band; nothing more is recorded', async () => {
    await setup();
    await assertSucceeds(leave(A));
    await assertFails(readBand(A, NEON), 'declined');
    await assertSucceeds(join(A));
    await assertSucceeds(dbAs(A).doc('betaActivity/' + A.uid + '/log/abcdef1234-a0001').set({ k: 'a', n: 'flyer.saved', sc: 'flyer_editor', b: NEON, sid: 'abcdef1234', ct: Date.now(), at: FieldValue.serverTimestamp() }));
    await assertSucceeds(leave(A));
    await assertFails(readBand(A, NEON), 'left');
    await assertFails(dbAs(A).doc('betaActivity/' + A.uid + '/log/abcdef1234-a0002').set({ k: 'a', n: 'flyer.saved', sc: 'flyer_editor', b: NEON, sid: 'abcdef1234', ct: Date.now(), at: FieldValue.serverTimestamp() }));
    await assertSucceeds(dbAs(A).doc('betaActivity/' + A.uid + '/log/abcdef1234-a0001').delete(), 'they can still delete what they shared');
  });

  test('R23.4 Rich revokes one tester: reads and writes stop; the tester can\'t undo it; Rich can restore', async () => {
    await setup(); await join(A); await join(B);
    await assertSucceeds(readBand(A, NEON));
    await assertSucceeds(revoke(A));
    await assertFails(readBand(A, NEON), 'revoked: no reads');
    await assertFails(writeBand(A, NEON, 'gate-3'), 'revoked: no writes');
    await assertSucceeds(readBand(B, NEON), 'a bandmate is unaffected');
    await assertSucceeds(join(A), 'tapping Join beta again is saved…');
    await assertFails(readBand(A, NEON), '…but the revocation stays, so the band stays closed');
    await assertFails(dbAs(A).doc('betaParticipants/' + A.uid).set({ state: 'in', notice: 2, at: FieldValue.serverTimestamp(), everIn: true }), 'nor by overwriting the document');
    await assertFails(dbAs(A).doc('betaParticipants/' + A.uid).update({ revoked: false }));
    await assertSucceeds(leave(A), 'they can still say they\'re out');
    await assertSucceeds(dbAs(A).doc('betaParticipants/' + A.uid).get());
    await assertSucceeds(dbAs(ADMIN).doc('betaParticipants/' + A.uid).set({ revoked: false, revokedAt: FieldValue.serverTimestamp() }, { merge: true }));
    await assertSucceeds(join(A));
    await assertSucceeds(readBand(A, NEON), 'restored and rejoined');
    // A tester who never answered can be revoked too (Rich's document holds only the revocation).
    await assertSucceeds(revoke(V));
    await assertFails(dbAs(ADMIN).doc('betaParticipants/' + V.uid).set({ revoked: true, revokedAt: FieldValue.serverTimestamp(), state: 'in' }, { merge: true }), 'Rich never answers for a tester');
  });

  test('R23.5 Rich removes a band: all its musicians are shut out at once; restore reopens it', async () => {
    await setup(); await join(A); await join(O); await join(V);
    await assertFails(dbAs(O).doc('betaBands/' + NEON).update({ removed: false, removedAt: FieldValue.serverTimestamp() }), 'a band can\'t change its own beta status');
    await assertSucceeds(dbAs(ADMIN).doc('betaBands/' + NEON).update({ removed: true, removedAt: FieldValue.serverTimestamp() }));
    await assertFails(readBand(A, NEON)); await assertFails(readBand(O, NEON), 'the owner too');
    await assertSucceeds(dbAs(O).doc('betaBands/' + NEON).get(), 'they can read that it was removed');
    await assertSucceeds(readBand(V, VELVET), 'other bands are unaffected');
    await assertSucceeds(dbAs(ADMIN).doc('betaBands/' + NEON).update({ removed: false, removedAt: FieldValue.serverTimestamp() }));
    await assertSucceeds(readBand(A, NEON));
  });

  test('R23.6 a phone already signed in and listening: after revocation every new read and write is refused', async () => {
    await setup(); await join(A);
    const dbA = dbAs(A);
    const seen = []; let err = null;
    const unsub = dbA.collection(paths.band(NEON) + '/members').onSnapshot((qs) => seen.push(qs.size), (e) => { err = e; });
    const until = async (f) => { for (let i = 0; i < 50 && !f(); i++) await new Promise((r) => setTimeout(r, 100)); };
    await until(() => seen.length > 0);
    assert.ok(seen.length > 0, 'listening before revocation');
    await revoke(A);
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(paths.band(NEON) + '/members/nl9').set({ name: 'Added after', status: 'active' }); });
    await until(() => err || seen[seen.length - 1] === 2);
    // Record what the open listener did (the app also closes the band itself when it sees the revocation).
    console.log('R23.6 open listener after revocation: ' + (err ? 'stopped with ' + err.code : 'still received a change (' + JSON.stringify(seen) + ')'));
    unsub();
    await assertFails(dbA.collection(paths.band(NEON) + '/members').get());
    await assertFails(dbA.doc(paths.band(NEON) + '/members/nl3').update({ inst: 'Bass' }));
    await assertFails(writeBand(A, NEON, 'gate-4'));
  });
});

// ── 24. Starting a band: any signed-in account, no approval, up to 3 bands; a stranger reads and changes nothing ──
describe('R24 any account starts a band (up to 3, counted so it can\'t be dodged); an account that wasn\'t invited sees and changes nothing of a band', () => {
  const SETUP = require('../../js/oot-band-setup.js');
  const LEAD = 'uid-lead', NEW = 'uid-new-signup', ED = 'uid-ed';
  const as = (uid) => testEnv.authenticatedContext(uid).firestore();
  async function count(coll) { let n; await testEnv.withSecurityRulesDisabled(async (ctx) => { n = (await ctx.firestore().collection(coll).get()).size; }); return n; }
  async function read(p) { let out; await testEnv.withSecurityRulesDisabled(async (ctx) => { const d = await ctx.firestore().doc(p).get(); out = d.exists ? d.data() : null; }); return out; }
  // CONSOLE STAND-IN: Rich adds bandStarters/<uid> in the Firebase console to lift an account's cap.
  async function liftCap(uid) { await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc('bandStarters/' + uid).set({ note: 'cap lifted in the console' }); }); }
  const bandDoc = (id, uid) => ({ bandId: id, name: 'Sneaky Band', ownerUid: uid, createdAt: 1, createdBy: uid });
  const ownerM = (uid) => ({ uid, memberId: uid, role: 'owner', status: 'active', displayName: 'New', joinedAt: 1 });
  // The app's batch by hand: band + owner membership + (optionally) a counter of the caller's choosing.
  function handBatch(uid, id, counter) {
    const d = as(uid), b = d.batch();
    b.set(d.doc('bands/' + id), bandDoc(id, uid));
    b.set(d.doc('bands/' + id + '/memberships/' + uid), ownerM(uid));
    if (counter) b.set(d.doc('bandStarts/' + (counter.uid || uid)), { n: counter.n, last: counter.last || id, at: 1 });
    return b.commit();
  }

  test('R24.1 a brand-new account starts a band with no approval; a fourth is refused, by the app and by hand', async () => {
    const before = await count('bands');
    const made = await SETUP.createBand(as(NEW), { uid: NEW, bandName: 'First Light', displayName: 'New' });
    assert.match(made.bandId, /^first-light-/);
    assert.equal(await count('bands'), before + 1);
    assert.deepEqual(await read('bandStarts/' + NEW), { n: 1, last: made.bandId, at: (await read('bandStarts/' + NEW)).at });
    assert.equal((await read(`bands/${made.bandId}/memberships/${NEW}`)).role, 'owner');
    await SETUP.createBand(as(NEW), { uid: NEW, bandName: 'Second Light', displayName: 'New' });
    await SETUP.createBand(as(NEW), { uid: NEW, bandName: 'Third Light', displayName: 'New' });
    assert.equal((await read('bandStarts/' + NEW)).n, 3);
    assert.equal(await count('bands'), before + 3);
    // The app refuses a fourth before writing anything ('band-cap'), and the rules refuse it by hand.
    await assert.rejects(SETUP.createBand(as(NEW), { uid: NEW, bandName: 'Fourth Light', displayName: 'New' }), (e) => e.code === 'band-cap');
    await assertFails(handBatch(NEW, 'fourth-1', { n: 4 }), 'the next count past the cap');
    await assertFails(handBatch(NEW, 'fourth-2'), 'no count at all');
    await assertFails(as(NEW).doc('bands/fourth-3').set(bandDoc('fourth-3', NEW)), 'the band record alone');
    assert.equal(await count('bands'), before + 3, 'no fourth band');
    assert.equal((await read('bandStarts/' + NEW)).n, 3);
  });

  test('R24.1b the count can\'t be skipped, written alone, lowered, reset, spent for someone else or pointed at an existing band', async () => {
    const before = await count('bands');
    // A band without moving the count, or with a count that skips or names another band.
    await assertFails(handBatch(NEW, 'no-count-1'), 'band without its count');
    await assertFails(handBatch(NEW, 'skip-1', { n: 2 }), 'count skips a number');
    await assertFails(handBatch(NEW, 'other-1', { n: 1, last: 'some-other-band' }), 'count names another band');
    await assertFails(handBatch(NEW, 'for-lead-1', { n: 1, uid: LEAD }), 'count written for someone else');
    // Two bands in one batch on one step of the count.
    const d = as(NEW), b = d.batch();
    for (const id of ['twin-a', 'twin-b']) { b.set(d.doc('bands/' + id), bandDoc(id, NEW)); b.set(d.doc('bands/' + id + '/memberships/' + NEW), ownerM(NEW)); }
    b.set(d.doc('bandStarts/' + NEW), { n: 1, last: 'twin-b', at: 1 });
    await assertFails(b.commit(), 'two bands on one count');
    assert.equal(await count('bands'), before, 'nothing was created');
    // The count alone: not created, raised, lowered, reset, pointed at an existing band, given extra fields, or removed.
    await assertFails(as(NEW).doc('bandStarts/' + NEW).set({ n: 1, last: 'ghost-band', at: 1 }), 'count without a band');
    const { bandId } = await SETUP.createBand(as(NEW), { uid: NEW, bandName: 'Real One', displayName: 'New' });
    await assertFails(as(NEW).doc('bandStarts/' + NEW).set({ n: 2, last: bandId, at: 2 }), 'raised, naming an existing band');
    await assertFails(as(NEW).doc('bandStarts/' + NEW).set({ n: 0, last: bandId, at: 2 }), 'lowered');
    await assertFails(as(NEW).doc('bandStarts/' + NEW).update({ n: 0 }), 'reset');
    await assertFails(as(NEW).doc('bandStarts/' + NEW).delete(), 'deleted');
    await assertFails(as(LEAD).doc('bandStarts/' + NEW).set({ n: 2, last: bandId, at: 2 }), 'someone else writes it');
    // Another account's band: the existing band can't be "started" again on a count step.
    const d2 = as(NEW), b2 = d2.batch();
    b2.set(d2.doc('bandStarts/' + NEW), { n: 2, last: NEON, at: 2 });
    await assertFails(b2.commit(), 'pointed at an existing band');
    // Reading: only its own count; nobody lists them.
    await assertSucceeds(as(NEW).doc('bandStarts/' + NEW).get());
    await assertFails(as(LEAD).doc('bandStarts/' + NEW).get());
    await assertFails(as(NEW).collection('bandStarts').get());
    await assertFails(dbSignedOut().doc('bandStarts/' + NEW).get());
    assert.equal((await read('bandStarts/' + NEW)).n, 1);
  });

  test('R24.1c a bandStarters entry (Rich, Firebase console) lifts the cap; nobody in the app can make one', async () => {
    await assertSucceeds(as(NEW).doc('bandStarters/' + NEW).get());
    await assertFails(as(NEW).doc('bandStarters/' + NEW).set({ note: 'me' }));
    await assertFails(as(NEW).doc('bandStarters/' + LEAD).get());
    await assertFails(as(NEW).collection('bandStarters').get());
    await assertFails(dbSignedOut().doc('bandStarters/' + NEW).get());
    await assertFails(dbAs(MEMBERS.nlOwner).doc('bandStarters/' + NEW).set({ note: 'x' }));
    for (const n of ['One', 'Two', 'Three']) await SETUP.createBand(as(LEAD), { uid: LEAD, bandName: 'Lifted ' + n, displayName: 'Lead' });
    await assert.rejects(SETUP.createBand(as(LEAD), { uid: LEAD, bandName: 'Lifted Four', displayName: 'Lead' }), (e) => e.code === 'band-cap');
    await liftCap(LEAD);
    const four = await SETUP.createBand(as(LEAD), { uid: LEAD, bandName: 'Lifted Four', displayName: 'Lead' });
    assert.match(four.bandId, /^lifted-four-/);
    assert.equal((await read('bandStarts/' + LEAD)).n, 4);
    // With the cap lifted the band record still has to be a proper one (owner = the caller, with its owner membership).
    await assertFails(as(LEAD).doc('bands/lifted-x').set(bandDoc('lifted-x', NEW)));
    await assertFails(as(LEAD).doc('bands/lifted-y').set(bandDoc('lifted-y', LEAD)));
  });

  test('R24.2 a signed-in account with no invitation reads, lists, adds, changes and deletes nothing in an existing band', async () => {
    // One record in every part of the band (Neon Lights stands in for Out of Time).
    const parts = ['memberships/nl-owner', 'setlists/sx', 'events/e1', 'gigdetails/e1', 'agendas/e1', 'gigdebriefs/e1', 'library/s1', 'songdetails/s1', 'pay/p1', 'contacts/c1',
      'proposals/pr1', 'reminders/r1', 'notices/n1', 'activityLog/a1', 'activity/m1', 'invites/' + 'k'.repeat(24), 'media/i1', 'mediaData/i1', 'branding/logo', 'venues/v1', 'flyers/f1',
      'gigChanges/g1', 'setlistPubs/sp1', 'gigNotices/gn1', 'members/m1', 'importantDates/d1', 'suggestions/su1', 'announcements/an1', 'r968Links/4', 'memberContacts/m1',
      'messages/ms1', 'reactions/ms1', 'dms/a__b/messages/x1', 'dms/a__b/reactions/x1', 'members/m1/settings/prefs', 'busy/b1', 'members/m1/songNotes/s1', 'payHandles/m1', 'payCorrections/pc1'];
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      for (const p of parts) await ctx.firestore().doc(`bands/${NEON}/${p}`).set({ text: 'band private', name: 'x', status: 'active', expiresAt: Date.now() + 86400000 });
    });
    const S = as(NEW);
    await assertFails(S.doc(`bands/${NEON}`).get(), 'the band record');
    await assertFails(S.doc(`bands/${NEON}`).update({ name: 'Taken' }));
    await assertFails(S.collection('bands').get(), 'the list of bands');
    await assertFails(S.collectionGroup('memberships').get(), 'everyone\'s memberships');
    for (const p of parts) {
      const ref = S.doc(`bands/${NEON}/${p}`);
      const coll = ref.parent;
      // An invitation can be read by its link holder (to show who invited them), so it is checked for list/write only.
      if (!p.startsWith('invites/')) await assertFails(ref.get(), 'read ' + p);
      await assertFails(coll.get(), 'list ' + coll.path);
      await assertFails(ref.set({ text: 'changed' }), 'replace ' + p);
      await assertFails(ref.update({ text: 'changed' }), 'change ' + p);
      await assertFails(ref.delete(), 'delete ' + p);
      await assertFails(coll.doc('zz-new').set({ text: 'added', name: 'x', status: 'active' }), 'add to ' + coll.path);
    }
    // Nor make itself a member without an invitation.
    await assertFails(S.doc(`bands/${NEON}/memberships/${NEW}`).set({ uid: NEW, memberId: NEW, role: 'member', status: 'active', displayName: 'N', joinedAt: 1 }));
  });

  test('R24.3 an invited musician joins once, claims their original-app roster entry once, and no extra band or duplicate appears', async () => {
    const { bandId } = await SETUP.createBand(as(LEAD), { uid: LEAD, bandName: 'Out of Time', displayName: 'Rich' });
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await ctx.firestore().doc(`bands/${bandId}/members/r968-3`).set({ name: 'Ed Escarcega', inst: 'Guitar', status: 'active', sample: true, r968Id: 3 });   // as the copy writes it
    });
    const bands = await count('bands');
    const inv = await SETUP.createInvite(as(LEAD), { bandId, bandName: 'Out of Time', inviterName: 'Rich', memberId: LEAD });
    assert.deepEqual(await joined(as(ED), { bandId, token: inv.token, uid: ED, displayName: 'Ed' }), { already: false, bandId, role: 'member', bandName: 'Out of Time' });
    assert.deepEqual(await joined(as(ED), { bandId, token: inv.token, uid: ED, displayName: 'Ed' }), { already: true, bandId, role: 'member' }, 'opening the link again adds nothing');
    assert.equal(await count(`bands/${bandId}/memberships`), 2, 'Rich and Ed, once each');
    await assertSucceeds(as(ED).doc(`bands/${bandId}/members/r968-3`).get(), 'Ed sees the band');
    // "Are you Ed Escarcega?" → Yes: one claim, for his own account; a second claim on Ed is refused.
    const claim = { r968Id: 3, r968Name: 'Ed Escarcega', uid: ED, name: 'Ed', status: 'claimed', claimedAt: 1 };
    await assertSucceeds(as(ED).doc(`bands/${bandId}/r968Links/3`).set(claim));
    await assertFails(as(ED).doc(`bands/${bandId}/r968Links/3`).set({ ...claim, claimedAt: 2 }), 'no second claim');
    assert.equal(await count(`bands/${bandId}/r968Links`), 1);
    // Joining made no band: only Rich's Out of Time is there.
    assert.equal(await count('bands'), bands, 'no extra band');
  });
});

describe('R25 the Beta Dashboard and platform administration are Rich\'s alone; a beta band owner manages only their own band', () => {
  const SETUP = require('../../js/oot-band-setup.js');
  const RICH = { uid: 'uid-rich-admin' };
  const OWNER = MEMBERS.vsOwner, MEMBER = MEMBERS.nlMemberA, VS = MEMBERS.vsMember;
  async function setup() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc('betaAdmins/' + RICH.uid).set({ note: 'console' });   // made in the Firebase console
      for (const [b, name] of [[NEON, 'Neon Lanterns'], [VELVET, 'Velvet Static']]) await db.doc('betaBands/' + b).set({ name, addedAt: 1, addedBy: RICH.uid });
      for (const m of [MEMBER, VS, OWNER]) {
        await db.doc('betaParticipants/' + m.uid).set({ state: 'in', notice: 2, at: new Date(), everIn: true });
        await db.doc('betaActivity/' + m.uid + '/log/abcdef1234-a0001').set({ k: 'a', n: 'app.opened', sc: 'home', b: m.bandId, sid: 'abcdef1234', ct: 1, at: new Date() });
      }
      await db.doc('betaFeedback/fbneonaaaaaa01').set({ uid: MEMBER.uid, b: NEON, text: 'Neon feedback', createdAt: 1 });
      await db.doc('betaFeedback/fbvelvetaaaa01').set({ uid: VS.uid, b: VELVET, text: 'Velvet feedback', createdAt: 1 });
      await db.doc(paths.band(NEON) + '/invites/tok-cccccccccccccccccccccc').set({ bandId: NEON, status: 'active', forName: 'Jo', createdAt: 1, expiresAt: Date.now() + 86400000, role: 'member' });
    });
  }
  // Everything the Beta Dashboard reads, plus the platform switches (approvals, administrators, which bands are in the beta).
  const dashboardReads = (db) => [
    ['all beta bands', () => db.collection('betaBands').get()],
    ['another band\'s beta record', () => db.doc('betaBands/' + NEON).get()],
    ['a Neon musician\'s beta answer', () => db.doc('betaParticipants/' + MEMBER.uid).get()],
    ['a Velvet musician\'s beta answer', () => db.doc('betaParticipants/' + VS.uid).get()],
    ['all beta answers', () => db.collection('betaParticipants').get()],
    ['a Neon musician\'s usage', () => db.collection('betaActivity/' + MEMBER.uid + '/log').get()],
    ['a Velvet musician\'s usage', () => db.collection('betaActivity/' + VS.uid + '/log').get()],
    ['all feedback', () => db.collection('betaFeedback').get()],
    ['Neon\'s feedback', () => db.doc('betaFeedback/fbneonaaaaaa01').get()],
    ['Neon\'s roster (memberships)', () => db.collection(paths.band(NEON) + '/memberships').get()],
    ['Neon\'s invitations', () => db.collection(paths.band(NEON) + '/invites').get()],
    ['the administrator list', () => db.collection('betaAdmins').get()],
    ['Rich\'s administrator record', () => db.doc('betaAdmins/' + RICH.uid).get()],
    ['the band-cap overrides', () => db.collection('bandStarters').get()],
    ['everyone\'s band counts', () => db.collection('bandStarts').get()]
  ];
  const platformWrites = (db, uid) => [
    ['make itself an administrator', () => db.doc('betaAdmins/' + uid).set({ note: 'me' })],
    ['lift its own band cap', () => db.doc('bandStarters/' + uid).set({ note: 'me' })],
    ['lift someone else\'s band cap', () => db.doc('bandStarters/uid-someone').set({ note: 'x' })],
    ['reset someone\'s band count', () => db.doc('bandStarts/uid-someone').set({ n: 0, last: 'x-band', at: 1 })],
    ['add a band to the beta', () => db.doc('betaBands/some-band').set({ name: 'X', addedAt: 1, addedBy: uid })],
    ['remove another band from the beta', () => db.doc('betaBands/' + NEON).update({ removed: true, removedAt: 1 })],
    ['end its own band\'s beta', () => db.doc('betaBands/' + VELVET).update({ removed: true, removedAt: 1 })],
    ['revoke another musician', () => db.doc('betaParticipants/' + VS.uid).update({ state: 'revoked' })],
    ['read-and-mark feedback', () => db.doc('betaFeedback/fbvelvetaaaa01').update({ status: 'seen' })]
  ];

  test('R25.1 Rich (beta administrator) reads everything the dashboard shows', async () => {
    await setup();
    for (const [what, p] of dashboardReads(dbAs(RICH)).filter(([w]) => !/administrator list|band-cap overrides|band counts/.test(w))) await assertSucceeds(p(), 'Rich reads ' + what);
  });

  test('R25.2 another beta band\'s owner and an ordinary member get none of it, and change no platform setting', async () => {
    await setup();
    for (const [who, m] of [['Velvet\'s owner', OWNER], ['a Neon member', MEMBER]]) {
      for (const [what, p] of dashboardReads(dbAs(m))) {
        // Allowed and expected: a musician reads their own beta answer and their own band's beta record.
        if ((what === 'a Neon musician\'s beta answer' || what === 'a Neon musician\'s usage') && m === MEMBER) continue;
        if (what === 'another band\'s beta record' && m === MEMBER) continue;   // Neon is MEMBER's own band
        if (what === 'Neon\'s feedback' && m === MEMBER) continue;              // MEMBER wrote it
        await assertFails(p(), who + ' must not read ' + what);
      }
      for (const [what, p] of platformWrites(dbAs(m), m.uid)) await assertFails(p(), who + ' must not ' + what);
    }
    // The Velvet owner can't read their own musician's usage or beta answer either: monitoring is Rich's.
    await assertFails(dbAs(OWNER).collection('betaActivity/' + VS.uid + '/log').get());
    await assertFails(dbAs(OWNER).doc('betaParticipants/' + VS.uid).get());
    await assertFails(dbAs(OWNER).doc('betaFeedback/fbvelvetaaaa01').get(), 'not even feedback from their own band');
  });

  test('R25.3 the beta band owner still manages their own musicians', async () => {
    await setup();
    const db = dbAs(OWNER);
    await assertSucceeds(db.collection(paths.band(VELVET) + '/memberships').get(), 'their own roster');
    const inv = await SETUP.createInvite(db, { bandId: VELVET, bandName: 'Velvet Static', inviterName: OWNER.displayName, memberId: OWNER.memberId, href: 'https://example.test/', forName: 'New drummer' });
    assert.ok(inv && inv.token, 'invites a musician');
    await assertSucceeds(db.collection(paths.band(VELVET) + '/invites').get(), 'sees their invitations');
    await SETUP.revokeInvite(db, VELVET, inv.token, OWNER.memberId);
    await assertSucceeds(db.doc(paths.band(VELVET) + '/memberships/' + VS.uid).update({ role: 'admin' }), 'changes a bandmate\'s role');
    await assertSucceeds(db.doc(paths.band(VELVET) + '/memberships/' + VS.uid).update({ role: 'member' }));
    await assertSucceeds(db.doc('betaBands/' + VELVET).get(), 'sees that their band is in the beta');
    await assertFails(db.collection(paths.band(NEON) + '/memberships').get(), 'but not another band\'s roster');
  });
});

// GUEST-UI (Dec 13): the app hides these from a guest (a sub) because the rules refuse them. Each refusal has its
// musician control, so a denial can't pass because the document is malformed.
describe('R26 GUEST-UI: what a guest is no longer shown is what the rules refuse', () => {
  const REH = require('../../js/oot-rehearsal.js');
  const G = MEMBERS.nlGuest, M = MEMBERS.nlMemberA;
  const OPTS = [{ date: '2026-12-10', startTime: '19:00', endTime: '21:00' }];
  const both = async (label, write) => {
    await assertFails(write(G, 'g'), 'guest: ' + label);
    await assertSucceeds(write(M, 'm'), 'musician: ' + label);
  };
  test('R26.1 Add song, Add setlist, New pay entry, New rehearsal proposal: denied for a guest, allowed for a musician', async () => {
    await both('add a song', (w, k) => dbAs(w).doc(paths.bandCollection(NEON, 'library') + '/gu-' + k).set({ id: 'gu-' + k, title: 'Harbor Moon' }));
    await setlistEditBy(MEMBERS.nlOwner, 'everyone');   // a musician adds setlists only when the band allows it (R27)
    await both('add a setlist', (w, k) => dbAs(w).doc(paths.setlist(NEON, 'gu-' + k)).set({ name: 'Friday', songs: [], createdBy: w.memberId }));
    await both('log a gig payout', (w, k) => dbAs(w).doc(paths.bandCollection(NEON, 'pay') + '/17000000000' + (k === 'g' ? '21' : '22')).set({ id: Number('17000000000' + (k === 'g' ? '21' : '22')), date: '2026-12-05', venue: 'Pier Street Hall', gross: 1200, exp: 150 }));
    await both('propose a rehearsal', (w, k) => dbAs(w).doc(`bands/${NEON}/proposals/gu-${k}`).set(REH.newProposal({ id: 'gu-' + k, by: w.memberId, now: Date.UTC(2026, 10, 30), options: OPTS, expectedResponderIds: [w.memberId] })));
  });
  test('R26.2 Pay, rehearsal proposals and contacts: a guest can\'t list them; a musician can', async () => {
    for (const col of ['pay', 'proposals', 'contacts', 'memberContacts']) {
      const p = col === 'proposals' ? `bands/${NEON}/proposals` : paths.bandCollection(NEON, col);
      await assertFails(dbAs(G).collection(p).get(), 'guest lists ' + col);
      // PAY-PRIVATE (Dec 24): a musician lists only the pay made out to them (R9.8).
      if (col === 'pay') await assertSucceeds(dbAs(M).collection(p).where('to', '==', M.memberId).get(), 'musician lists their own pay');
      else await assertSucceeds(dbAs(M).collection(p).get(), 'musician lists ' + col);
    }
  });
});

// SETLIST-MEMBER-EDIT (Dec 14, Rich: "Limit creation of setlist, deletion, reorder and all that stuff to the admin… some
// kind of toggle that toggles between admin and all"). The band setting "Who can change setlists" (bands/{b}.setlistEdit):
// missing or 'admins' = owners and admins; 'everyone' = musicians too (deleting only their own). Guests never.
// Every refusal has a control in the same test. Setup shortcut: the fixture band and its memberships are seeded.
describe('R27 Who can change setlists', () => {
  const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin, G = MEMBERS.nlGuest;
  const P = (b, rest) => `bands/${b}/${rest}`;
  const SL = () => paths.setlist(NEON, SETLISTS.neon.id);
  const readBand = async () => { let d; await testEnv.withSecurityRulesDisabled(async (ctx) => { d = (await ctx.firestore().doc(paths.band(NEON)).get()).data(); }); return d; };
  // Each kind of change the app makes to a setlist, as the write it sends.
  const CHANGES = {
    rename: (sl) => ({ ...sl, name: 'Renamed' }),
    reorder: (sl) => ({ ...sl, songs: sl.songs.slice().reverse() }),
    'add a song': (sl) => ({ ...sl, songs: sl.songs.concat([{ id: 's9', t: 'Midnight Ferry', d: '3:55', k: 'G', n: '', libId: 103 }]) }),
    'remove a song': (sl) => ({ ...sl, songs: sl.songs.slice(1) }),
    'link to a gig': (sl) => ({ ...sl, linkedGigId: 'gig-1' }),
    'add a set break': (sl) => ({ ...sl, songs: sl.songs.concat([{ id: 'br1', t: 'Set break', divider: true }]) }),
    'add an encore': (sl) => ({ ...sl, songs: sl.songs.concat([{ id: 'enc1', t: 'Encore', divider: true }]) })
  };
  const tryAll = async (who, expectOk) => {
    for (const [what, change] of Object.entries(CHANGES)) {
      const ref = dbAs(who).doc(SL());
      const cur = (await ref.get()).data();
      const next = { ...change(cur), updatedBy: who.memberId, updatedAt: Date.now() };
      if (expectOk) await assertSucceeds(ref.set(next), who.displayName + ': ' + what);
      else await assertFails(ref.set(next), who.displayName + ': ' + what);
    }
    const id = 'new-' + who.memberId;
    const create = dbAs(who).doc(paths.setlist(NEON, id)).set({ id, name: 'New one', songs: [], createdBy: who.memberId, created: 1 });
    if (expectOk) await assertSucceeds(create, who.displayName + ': create'); else await assertFails(create, who.displayName + ': create');
  };

  test('R27.1 a band without the setting (new and existing bands): owners and admins make every change; musicians and guests none', async () => {
    assert.equal((await readBand()).setlistEdit, undefined, 'the seeded band has no setting');
    await tryAll(OWNER, true);
    await tryAll(ADMIN, true);
    await tryAll(A, false);
    await tryAll(G, false);
    // Delete: a musician can't, even a setlist they made (made while the band allowed it, below).
    await testEnv.withSecurityRulesDisabled(async (ctx) => { await ctx.firestore().doc(paths.setlist(NEON, 'by-a')).set({ id: 'by-a', name: 'A made it', songs: [], createdBy: A.memberId, created: 2 }); });
    await assertFails(dbAs(A).doc(paths.setlist(NEON, 'by-a')).delete(), 'musician deletes their own');
    await assertFails(dbAs(G).doc(SL()).delete(), 'guest deletes');
    await assertSucceeds(dbAs(ADMIN).doc(paths.setlist(NEON, 'by-a')).delete(), 'control: admin deletes');
    await assertSucceeds(dbAs(OWNER).doc(SL()).delete(), 'control: owner deletes');
  });

  test('R27.2 the module agrees: a musician\'s save is refused before it is sent; reading, the setlist and its versions stay open to all', async () => {
    const a = await openAs(A);
    assert.equal(a.band.setlistEdit, 'admins');
    assert.equal(a.can('setlist.update'), false);
    await assert.rejects(a.setlists.save({ ...(await a.setlists.get(SETLISTS.neon.id)), name: 'Mine now' }), (e) => e.code === 'permission-denied');
    for (const who of [A, B, G]) {
      await assertSucceeds(dbAs(who).doc(SL()).get(), who.displayName + ' reads the setlist');
      await assertSucceeds(dbAs(who).collection(paths.setlists(NEON)).get(), who.displayName + ' lists setlists');
      await assertSucceeds(dbAs(who).collection(P(NEON, 'setlistPubs')).get(), who.displayName + ' reads sent versions (Stage setlist, share)');
    }
  });

  test('R27.3 "Everyone in the band": musicians make every change and delete only setlists they made; guests still none', async () => {
    const band = await setlistEditBy(OWNER, 'everyone');
    assert.equal(band.setlistEdit, 'everyone');
    assert.equal((await readBand()).setlistEdit, 'everyone');
    await tryAll(A, true);
    await tryAll(B, true);
    await tryAll(G, false);
    await tryAll(ADMIN, true);
    const a = await openAs(A);
    assert.equal(a.can('setlist.update'), true);
    await assertFails(dbAs(B).doc(paths.setlist(NEON, 'new-' + A.memberId)).delete(), 'musician deletes a bandmate\'s');
    await assertFails(dbAs(A).doc(SL()).delete(), 'musician deletes the owner\'s');
    await assertFails(dbAs(G).doc(paths.setlist(NEON, 'new-' + A.memberId)).delete(), 'guest deletes');
    await assertSucceeds(dbAs(A).doc(paths.setlist(NEON, 'new-' + A.memberId)).delete(), 'control: musician deletes their own');
    await assertFails(dbAs(A).doc(SL()).set({ ...SETLISTS.neon, createdBy: A.memberId }), 'still can\'t take a setlist over');
  });

  test('R27.4 back to "Owners and admins": musicians lose it again at once', async () => {
    await setlistEditBy(OWNER, 'everyone');
    await tryAll(A, true);
    await setlistEditBy(ADMIN, 'admins');
    await tryAll(A, false);
    await tryAll(ADMIN, true);
  });

  test('R27.5 only owners and admins change the setting, only to the two values, and an admin changes nothing else on the band', async () => {
    const band = (who) => dbAs(who).doc(paths.band(NEON));
    await assertFails(band(A).update({ setlistEdit: 'everyone' }), 'musician');
    await assertFails(band(G).update({ setlistEdit: 'everyone' }), 'guest');
    await assertFails(band(MEMBERS.vsOwner).update({ setlistEdit: 'everyone' }), 'another band\'s owner');
    await assertFails(dbSignedOut().doc(paths.band(NEON)).update({ setlistEdit: 'everyone' }), 'signed out');
    await assert.rejects(setlistEditBy(A, 'everyone'), (e) => e.code === 'permission-denied');
    await assert.rejects(setlistEditBy(OWNER, 'members'), (e) => e.code === 'invalid-setting');
    for (const bad of ['all', 'members', '', true, 1, null]) await assertFails(band(OWNER).update({ setlistEdit: bad }), 'value ' + JSON.stringify(bad));
    await assertFails(band(ADMIN).update({ setlistEdit: 'everyone', name: 'Admin renames' }), 'admin: the setting plus the name');
    await assertFails(band(ADMIN).update({ name: 'Admin renames' }), 'admin: the name');
    await assertSucceeds(band(ADMIN).update({ setlistEdit: 'everyone' }), 'control: admin');
    await assertSucceeds(band(OWNER).update({ setlistEdit: 'admins' }), 'control: owner');
    await assertSucceeds(band(OWNER).update({ name: 'The Neon Lanterns', setlistEdit: 'everyone' }), 'control: owner, with the name');
    assert.equal((await readBand()).setlistEdit, 'everyone');
  });

  test('R27.6 one band\'s setting never opens another band\'s setlists', async () => {
    await setlistEditBy(OWNER, 'everyone');
    const vs = MEMBERS.vsMember;
    const ref = dbAs(vs).doc(paths.setlist(VELVET, SETLISTS.velvet.id));
    await assertFails(ref.set({ ...(await ref.get()).data(), name: 'Changed' }), 'Velvet Static keeps owners and admins');
    await setlistEditBy(MEMBERS.vsOwner, 'everyone', VELVET);
    await assertSucceeds(ref.set({ ...(await ref.get()).data(), name: 'Changed' }), 'control: once Velvet Static allows it');
  });
});

// ── PAY-OPEN-SETTING (request 433, Dec 24): "Who sees the band's money", a band setting (bands/{b}.payOpen) ───────
describe('R28 Who sees the band\'s money', () => {
  const OWNER = MEMBERS.nlOwner, ADMIN = MEMBERS.nlAdmin, G = MEMBERS.nlGuest, OUT = MEMBERS.vsMember;
  const BP = paths.band(NEON);
  const pay = BP + '/pay', parts = BP + '/payShares', terms = BP + '/gigTerms', lines = BP + '/gigPay', notes = BP + '/debriefPay', priv = BP + '/gigPrivate';
  const readBand = async () => { let d; await testEnv.withSecurityRulesDisabled(async (ctx) => { d = (await ctx.firestore().doc(BP).get()).data(); }); return d; };
  async function seedMoney() {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(pay + '/71').set({ id: 71, date: '2026-12-12', venue: 'Pier Street Hall', gross: 800, exp: 60, v: 2, createdBy: OWNER.memberId, createdAt: 1, lineup: [{ id: A.memberId, name: 'A', shares: 1 }, { id: G.memberId, name: 'G', sub: true, flat: 15000 }] });
      await db.doc(pay + '/pm-g').set({ id: 'pm-g', kind: 'payment', to: G.memberId, toName: 'G', cents: 15000, method: 'cash', forPay: '71', date: '2026-12-13', venue: 'Payment to G', gross: 0, exp: 0 });
      await db.doc(parts + '/71_' + A.memberId).set({ payId: '71', to: A.memberId, pay: 59000 });
      await db.doc(parts + '/71_' + G.memberId).set({ payId: '71', to: G.memberId, pay: 15000 });
      await db.doc(terms + '/g1').set({ terms: { v: 1, fee: 'flat', cents: 80000 } });
      await db.doc(lines + '/g1_' + G.memberId).set({ gigId: 'g1', to: G.memberId, cents: 15000, when: 'paid night of', v: 1 });
      await db.doc(notes + '/g1').set({ payment: '$800 cash from Joe' });
      await db.doc(priv + '/g1').set({ contact: 'Joe 555-0100' });
    });
  }
  /** What one person can read of the band's money, as true/false per record. */
  async function reads(who) {
    const db = dbAs(who), ok = async (p) => { try { await p; return true; } catch (e) { return false; } };
    return {
      payout: await ok(db.doc(pay + '/71').get()), log: await ok(db.collection(pay).orderBy('date', 'desc').get()),
      othersPart: await ok(db.doc(parts + '/71_' + G.memberId).get()), allParts: await ok(db.collection(parts).get()),
      terms: await ok(db.doc(terms + '/g1').get()), allTerms: await ok(db.collection(terms).get()),
      othersLine: await ok(db.doc(lines + '/g1_' + G.memberId).get()), notes: await ok(db.doc(notes + '/g1').get()),
      contact: await ok(db.doc(priv + '/g1').get())
    };
  }
  const NONE = { payout: false, log: false, othersPart: false, allParts: false, terms: false, allTerms: false, othersLine: false, notes: false, contact: false };
  const OPEN = { payout: true, log: true, othersPart: true, allParts: true, terms: true, allTerms: true, othersLine: true, notes: true, contact: false };

  test('R28.1 Off (every band without the setting): a musician reads none of the band\'s money; leaders read all of it', async () => {
    await seedMoney();
    assert.equal((await readBand()).payOpen, undefined, 'the seeded band has no setting');
    assert.deepEqual(await reads(A), NONE);
    assert.deepEqual(await reads(OWNER), { ...OPEN, contact: true });
    assert.deepEqual(await reads(ADMIN), { ...OPEN, contact: true });
  });

  test('R28.2 On: every musician reads the pay log, every part, the terms, every own-pay line and the payment notes; never the booking contact; still writes none of it', async () => {
    await seedMoney();
    const band = await (await openAs(OWNER)).setPayOpen(true);
    assert.equal(band.payOpen, true);
    assert.equal((await readBand()).payOpen, true);
    assert.deepEqual(await reads(A), OPEN);
    assert.deepEqual(await reads(B), OPEN);
    // Reading opens; changing stays the leaders'.
    await assertFails(dbAs(A).doc(terms + '/g1').set({ terms: { v: 1, fee: 'flat', cents: 1 } }), 'a musician doesn\'t change the terms');
    await assertFails(dbAs(A).doc(notes + '/g1').set({ payment: 'x' }), 'nor the payment notes');
    await assertFails(dbAs(A).doc(pay + '/71').update({ gross: 1 }), 'nor a payout');
    await assertFails(dbAs(A).doc(parts + '/71_' + A.memberId).set({ payId: '71', to: A.memberId, pay: 1 }), 'nor a part');
    await assertFails(dbAs(A).doc(lines + '/g1_' + A.memberId).set({ gigId: 'g1', to: A.memberId, cents: 1, v: 1 }), 'nor a pay line');
  });

  test('R28.3 a sub (guest) and an outsider read only what they did before, On or Off', async () => {
    await seedMoney();
    for (const open of [false, true]) {
      await (await openAs(OWNER)).setPayOpen(open);
      assert.deepEqual(await reads(G), { ...NONE, othersPart: true, othersLine: true }, 'a sub reads only their own (here: their own part and line), open ' + open);
      await assertFails(dbAs(G).doc(parts + '/71_' + A.memberId).get(), 'not a bandmate\'s part, open ' + open);
      await assertFails(dbAs(G).collection(pay).get(), 'not the log, open ' + open);
      await assertSucceeds(dbAs(G).collection(pay).where('to', '==', G.memberId).get(), 'their own payments, open ' + open);
      assert.deepEqual(await reads(OUT), NONE, 'another band\'s musician, open ' + open);
    }
  });

  test('R28.4 toggling: owners and admins turn it on and off, and reads follow at once; a musician or guest can\'t change it; only true or false', async () => {
    await seedMoney();
    await assertFails((await openAs(A)).setPayOpen(true), 'the module refuses a musician');
    await assertFails(dbAs(A).doc(BP).update({ payOpen: true }), 'and so do the rules');
    await assertFails(dbAs(G).doc(BP).update({ payOpen: true }), 'a guest can\'t');
    await assertFails(dbAs(OUT).doc(BP).update({ payOpen: true }), 'nor another band');
    await assertSucceeds(dbAs(ADMIN).doc(BP).update({ payOpen: true }), 'an admin turns it on (as with Who can change setlists)');
    assert.equal((await reads(A)).log, true);
    await assertSucceeds(dbAs(OWNER).doc(BP).update({ payOpen: false }), 'the owner turns it off');
    assert.deepEqual(await reads(A), NONE, 'a musician reads nothing of it again');
    await assertSucceeds(dbAs(A).collection(parts).where('to', '==', A.memberId).get(), 'but still their own part (PAY-PRIVATE)');
    await assertFails(dbAs(OWNER).doc(BP).update({ payOpen: 'yes' }), 'only true or false');
    await assertFails(dbAs(ADMIN).doc(BP).update({ payOpen: true, name: 'Renamed' }), 'an admin changes only the settings');
    await assertSucceeds(dbAs(OWNER).doc(BP).update({ payOpen: true }));
    assert.equal((await reads(B)).allTerms, true);
  });
});

/** SETUP.joinBand, checked: the membership it hands back (CREATE-BAND-SILENT: the app opens the band from it) is exactly the saved one. */
async function joined(db, opts) {
  const SETUP = require('../../js/oot-band-setup.js');
  const { membership, ...rest } = await SETUP.joinBand(db, opts);
  assert.deepEqual(membership, (await db.doc('bands/' + opts.bandId + '/memberships/' + opts.uid).get()).data(), 'the membership handed back is the one saved');
  return rest;
}
