// INVITE-FOLLOWUP (Dec 25): which invitations and not-joined musicians a leader is reminded about, and the words.
// Pure functions from js/oot-invite-followup.js; no emulator, no app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const F = require('../../js/oot-invite-followup.js');
const D = 24 * 3600 * 1000;
const NOW = Date.UTC(2026, 11, 25, 18, 0, 0);
const inv = (token, o) => Object.assign({ token, status: 'active', role: 'member', createdAt: NOW - 4 * D, expiresAt: NOW + 3 * D }, o);
const keys = (rows) => rows.map((r) => r.key);

test('IFU-U1 a waiting link is reminded after 3 days, not before; an expired one for 30 days; canceled and accepted never', () => {
  const rows = F.followups({ now: NOW, invites: [
    inv('young', { forName: 'Ava', createdAt: NOW - 2.9 * D }),
    inv('due', { forName: 'Zeke (keys)', createdAt: NOW - 3 * D }),
    inv('exp', { forName: 'Riley', createdAt: NOW - 8 * D, expiresAt: NOW - D }),
    inv('old', { forName: 'Morgan', createdAt: NOW - 40 * D, expiresAt: NOW - 33 * D }),
    inv('cx', { forName: 'Cass', status: 'revoked' }),
    inv('acc', { forName: 'Dana', status: 'accepted' }),
    inv('acc2', { forName: 'Lee', acceptedBy: [{ memberId: 'u1', name: 'Lee' }] })   // joined before INVITE-ONCE marked links
  ] });
  assert.deepEqual(keys(rows), ['i:exp', 'i:due'], 'oldest first');
  assert.equal(rows[0].status, 'expired'); assert.equal(rows[1].status, 'pending');
  assert.equal(rows[1].name, 'Zeke', '"Who is it for?" without the part in brackets');
});

test('IFU-U2 only the newest link for a person counts; links with no name each stand alone', () => {
  const rows = F.followups({ now: NOW, invites: [
    inv('r1', { forName: 'Riley (vocals)', createdAt: NOW - 9 * D, expiresAt: NOW - 2 * D }),
    inv('r2', { forName: 'riley', createdAt: NOW - D }),   // sent again yesterday: not due yet, and it replaces r1
    inv('n1', { createdAt: NOW - 5 * D }),
    inv('n2', { createdAt: NOW - 6 * D })
  ] });
  assert.deepEqual(keys(rows), ['i:n2', 'i:n1']);
  assert.deepEqual(F.summary(rows), { title: '2 invitations not accepted yet', names: '2 links with no name' });
});

test('IFU-U3 musicians from the original app: reminded until someone joins as them; their own link stands in while it waits', () => {
  const roster = [
    { id: 'u-lead', name: 'Quinn', role: 'owner' },
    { id: 'r968-5', name: 'Rachel Lane', sample: true, r968Id: 5, status: 'active' },
    { id: 'r968-6', name: 'Zeke Marlow', sample: true, r968Id: 6, status: 'active' },
    { id: 'r968-7', name: 'Jo Former', sample: true, r968Id: 7, status: 'removed' },
    { id: 'r968-8', name: 'Ed Linked', sample: true, r968Id: 8, status: 'active' },
    { id: 'u-ed', name: 'Ed', r968Id: 8 },
    { id: 'r968-9', name: 'Amy Claimed', sample: true, r968Id: 9, status: 'active' }
  ];
  const links = [{ r968Id: 9, uid: 'u-amy', status: 'claimed' }];
  // No links sent: Rachel and Zeke (Jo left; Ed is linked; Amy said "that's me").
  let rows = F.followups({ now: NOW, roster, links, invites: [] });
  assert.deepEqual(keys(rows), ['r:5', 'r:6']);
  assert.deepEqual(F.summary(rows), { title: '2 bandmates haven\'t joined yet', names: 'Rachel, Zeke' });
  // Zeke's link went out yesterday: wait. Rachel's has waited 4 days: reminded as an invitation, under her name's key.
  rows = F.followups({ now: NOW, roster, links, invites: [inv('z', { forName: 'Zeke Marlow', forR968: 6, createdAt: NOW - D }), inv('r', { forName: 'Rachel Lane', forR968: 5 })] });
  assert.deepEqual(rows.map((r) => [r.key, r.kind, r.token]), [['r:5', 'invite', 'r']]);
  // Her link was used by the wrong person ("Not them"): back to a plain reminder.
  rows = F.followups({ now: NOW, roster, links, invites: [inv('r', { forName: 'Rachel Lane', forR968: 5, status: 'accepted' })] });
  assert.deepEqual(rows.map((r) => [r.key, r.kind]), [['r:5', 'standin'], ['r:6', 'standin']]);
  // A link for someone whose account is already linked isn't reminded about.
  rows = F.followups({ now: NOW, roster, links, invites: [inv('e', { forName: 'Ed Linked', forR968: 8 })] });
  assert.ok(!keys(rows).includes('r:8'));
});

test('IFU-U4 Stop reminding me hides one person or link; the words', () => {
  const invites = [inv('a', { forName: 'Zeke' }), inv('b', { forName: 'Sam', createdAt: NOW - 5 * D })];
  assert.deepEqual(keys(F.followups({ now: NOW, invites, quiet: { 'i:b': NOW } })), ['i:a']);
  assert.deepEqual(F.summary(F.followups({ now: NOW, invites: [invites[0]] })), { title: '1 invitation not accepted yet', names: 'Zeke' });
  assert.deepEqual(F.summary([{ kind: 'standin', name: 'Zeke Marlow' }]), { title: '1 bandmate hasn\'t joined yet', names: 'Zeke' });
  assert.deepEqual(F.summary([]), { title: '', names: '' });
  assert.equal(F.shortName('Lee Park, keys'), 'Lee Park');
  assert.equal(F.keyOf({ token: 't', forR968: 6 }), 'r:6');
  assert.equal(F.keyOf({ token: 't' }), 'i:t');
  assert.match(F.sentLine({ createdAt: NOW }), /^Sent Dec 2[56]$/);
  assert.equal(F.sentLine({}), '');
  assert.doesNotMatch(JSON.stringify(F.followups({ now: NOW, invites })), /opened/, 'nothing about whether a link was opened (the app can\'t know)');
});

test('IFU INVITE-SENT-AGAIN: the line says when a link was sent again, the reminder starts afresh, and a replaced expired link is not listed', () => {
  const z = inv('z', { forName: 'Zeke' }), sent = { z: NOW - D };
  assert.equal(F.sentLine(z), 'Sent ' + F.day(NOW - 4 * D));
  assert.equal(F.sentLine(z, sent), 'Sent ' + F.day(NOW - 4 * D) + ' · sent again ' + F.day(NOW - D));
  assert.deepEqual(keys(F.followups({ now: NOW, invites: [z] })), ['i:z']);
  assert.deepEqual(keys(F.followups({ now: NOW, invites: [z], sent })), []);
  assert.deepEqual(keys(F.followups({ now: NOW + 3 * D - 1, invites: [z], sent })), ['i:z'], 'reminded again three days later');
  const old = inv('o', { forName: 'zeke (keys)', createdAt: NOW - 12 * D, expiresAt: NOW - 5 * D });
  assert.equal(F.replaced(old, [z, old], NOW), true);
  assert.equal(F.replaced(old, [old], NOW), false, 'the only link for a person stays, with Invite again');
  assert.equal(F.replaced(z, [z, old], NOW), false);
});
