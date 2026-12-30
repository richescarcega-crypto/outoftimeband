// Unit tests for js/oot-band-access.js — no emulator, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const MODULE_PATH = path.join(ROOT, 'js/oot-band-access.js');
const RULES_PATH = path.join(__dirname, '..', 'firestore.rules');
const require = createRequire(import.meta.url);
const ACCESS = require(MODULE_PATH);

const m = (role, extra) => Object.assign({ role, status: 'active', memberId: 'm1' }, extra || {});

test('U1 loads as a browser global without Firebase', () => {
  const sandbox = { self: {} };
  sandbox.self = sandbox;
  vm.runInNewContext(fs.readFileSync(MODULE_PATH, 'utf8'), sandbox);
  assert.equal(typeof sandbox.OOT_BAND_ACCESS.openBand, 'function');
});

test('U2 paths are band-scoped and reject unsafe ids', () => {
  assert.equal(ACCESS.paths.setlist('neon-lanterns', 'nl-set-1'), 'bands/neon-lanterns/setlists/nl-set-1');
  assert.equal(ACCESS.paths.songNote('neon-lanterns', 'nl3', '101'), 'bands/neon-lanterns/members/nl3/songNotes/101');
  assert.throws(() => ACCESS.paths.setlist('Neon Lanterns', 'x'), /Invalid band id/);
  assert.throws(() => ACCESS.paths.setlist('neon-lanterns', '../velvet-static'), /Invalid setlist id/);
  assert.throws(() => ACCESS.paths.songNote('neon-lanterns', 'nl3', 'a/b'), /Invalid song id/);
});

test('U3 permission matrix matches the intended roles', () => {
  assert.equal(ACCESS.can(m('guest'), 'setlist.read'), true);
  assert.equal(ACCESS.can(m('guest'), 'setlist.update'), false);
  assert.equal(ACCESS.can(m('admin'), 'setlist.delete', { createdBy: 'm2' }), true);
  assert.equal(ACCESS.can(m('admin'), 'band.update'), false);
  assert.equal(ACCESS.can(m('owner'), 'band.update'), true);
  assert.equal(ACCESS.can(m('member', { status: 'removed' }), 'setlist.read'), false);
  assert.equal(ACCESS.can(null, 'setlist.read'), false);
  assert.equal(ACCESS.can(m('member'), 'unknown.action'), false);
});

// SETLIST-MEMBER-EDIT (Dec 14): "Who can change setlists". A band without the setting (new or existing) is owners
// and admins only; "Everyone in the band" is today's behaviour (a musician deletes only setlists they made).
test('U3-SL who can change setlists follows the band setting; missing means owners and admins', () => {
  const ADMINS = { setlistEdit: 'admins' }, ALL = { setlistEdit: 'everyone' };
  for (const band of [undefined, null, {}, ADMINS, { setlistEdit: 'EVERYONE' }, { setlistEdit: true }]) {
    for (const a of ['setlist.create', 'setlist.update']) {
      assert.equal(ACCESS.can(m('owner'), a, null, band), true, 'owner ' + a);
      assert.equal(ACCESS.can(m('admin'), a, null, band), true, 'admin ' + a);
      assert.equal(ACCESS.can(m('member'), a, null, band), false, 'member ' + a + ' with ' + JSON.stringify(band));
      assert.equal(ACCESS.can(m('guest'), a, null, band), false, 'guest ' + a);
    }
    assert.equal(ACCESS.can(m('member'), 'setlist.delete', { createdBy: 'm1' }, band), false, 'member deletes even their own only with Everyone');
    assert.equal(ACCESS.can(m('member'), 'setlist.read', null, band), true);
  }
  for (const a of ['setlist.create', 'setlist.update']) {
    assert.equal(ACCESS.can(m('member'), a, null, ALL), true, 'member ' + a + ' with Everyone');
    assert.equal(ACCESS.can(m('guest'), a, null, ALL), false, 'guests never: ' + a);
    assert.equal(ACCESS.can(m('member', { status: 'removed' }), a, null, ALL), false);
  }
  assert.equal(ACCESS.can(m('member'), 'setlist.delete', { createdBy: 'm1' }, ALL), true);
  assert.equal(ACCESS.can(m('member'), 'setlist.delete', { createdBy: 'm2' }, ALL), false);
  assert.equal(ACCESS.can(m('member'), 'setlist.delete', null, ALL), false);
  assert.equal(ACCESS.can(m('guest'), 'setlist.delete', { createdBy: 'm1' }, ALL), false);
  // The setting itself: owners and admins.
  assert.equal(ACCESS.can(m('owner'), 'band.setlistEdit'), true);
  assert.equal(ACCESS.can(m('admin'), 'band.setlistEdit'), true);
  assert.equal(ACCESS.can(m('member'), 'band.setlistEdit', null, ALL), false);
  assert.equal(ACCESS.can(m('guest'), 'band.setlistEdit'), false);
  assert.equal(ACCESS.setlistEditOf(undefined), 'admins');
  assert.equal(ACCESS.setlistEditOf({ setlistEdit: 'everyone' }), 'everyone');
});

test('U3-SL2 the rules read the same setting the module does', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  assert.match(rules, /function setlistsOpenToAll\(bandId\) \{\s*return get\(\/databases\/\$\(database\)\/documents\/bands\/\$\(bandId\)\)\.data\.get\('setlistEdit', 'admins'\) == 'everyone';/);
  const block = rules.split('match /setlists/{')[1].split('match /')[0];
  for (const op of ['create', 'update']) {
    const line = block.split('\n').find((l) => new RegExp('allow ' + op + ': if').test(l));
    assert.ok(line.includes("(hasRole(bandId, ['member']) && setlistsOpenToAll(bandId))"), op + ': musicians only with Everyone');
  }
  const del = block.slice(block.indexOf('allow delete'));
  assert.ok(/hasRole\(bandId, \['member'\]\) && setlistsOpenToAll\(bandId\) && resource\.data\.createdBy == myMemberId\(bandId\)/.test(del), 'delete: their own, only with Everyone');
});

test('U4 nobody can assign the owner role', () => {
  for (const role of ACCESS.ROLES) {
    assert.ok(!ACCESS.assignableRoles(m(role)).includes('owner'), role);
  }
  assert.deepEqual(ACCESS.assignableRoles(m('member')), []);
});

test('U5 normalizeSetlist accepts the existing app shape and drops unknown fields', () => {
  const out = ACCESS.normalizeSetlist({ id: 1700000000001, name: ' Friday ', gd: '', songs: [{ t: 'A' }], created: 5, linkedGigId: 99, junk: 'x' });
  assert.deepEqual(out, { id: '1700000000001', name: 'Friday', gd: '', songs: [{ t: 'A' }], created: 5, linkedGigId: '99' });
  assert.throws(() => ACCESS.normalizeSetlist({ name: '  ', songs: [] }), /name is required/);
});

test('U6 setlist field list matches the rules allow-list', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  const match = rules.match(/function validSetlist\(\)[\s\S]*?hasOnly\(\[([^\]]+)\]\)/);
  assert.ok(match, 'validSetlist hasOnly list found in rules');
  const ruleFields = match[1].split(',').map((s) => s.trim().replace(/'/g, '')).sort();
  assert.deepEqual(ruleFields, ACCESS.SETLIST_FIELDS.slice().sort());
});

// GUEST-UI (Dec 13): the app hides a guest's buttons from ACCESS.PERMISSIONS, so each entry must say exactly what the
// rules allow. Each action names its rules block and operation; the roles are read from that allow line.
test('U-GUEST the permissions table matches the rules, action by action', () => {
  const rules = fs.readFileSync(RULES_PATH, 'utf8');
  const ALL = ['owner', 'admin', 'member', 'guest'];
  const MAP = {
    'setlist.read': ['setlists', 'read'], 'setlist.create': ['setlists', 'create'], 'setlist.update': ['setlists', 'update'],
    'library.create': ['library', 'create'],
    'proposal.read': ['proposals', 'read'], 'proposal.create': ['proposals', 'create'], 'contacts.read': ['contacts', 'read']
  };
  MAP['portrait.own'] = ['media', 'create'];   // SUB-PHOTO
  Object.assign(MAP, { 'suggestion.create': ['suggestions', 'create'], 'suggestion.vote': ['suggestions', 'update'],   // SUB-HELP
    'gigOffer.read': ['gigOffers', 'read'], 'gigOffer.create': ['gigOffers', 'create'] });
  for (const [action, [coll, op]] of Object.entries(MAP)) {
    const block = rules.split('match /' + coll + '/{')[1];
    assert.ok(block, 'rules block for ' + coll);
    const line = block.split('\n').find((l) => new RegExp('allow [a-z, ]*\\b' + op + '\\b[a-z, ]*: if').test(l));
    assert.ok(line, coll + ' has an allow ' + op + ' line');
    const roles = /hasRole\(bandId, \[([^\]]+)\]\)/.exec(line);
    const ruled = roles ? roles[1].split(',').map((x) => x.trim().replace(/'/g, '')) : (/activeMember\(bandId\)/.test(line) ? ALL : null);
    assert.ok(ruled, action + ': the roles on the rules line are readable: ' + line.trim());
    assert.deepEqual(ACCESS.PERMISSIONS[action].slice().sort(), ruled.slice().sort(), action + ' matches the ' + coll + ' ' + op + ' rule');
  }
  // PAY-PRIVATE (Dec 24): pay.read is "has a Pay tab". The pay log itself is owners' and admins' only; anyone in the band
  // reads only what is theirs (their own entries and their parts of payouts). Guests have no Pay tab (yet).
  const payRead = rules.split('match /pay/{')[1].split('\n').find((l) => /allow get, list: if/.test(l));
  assert.match(payRead, /allow get, list: if hasRole\(bandId, \['owner', 'admin'\]\)$/, 'the pay log: owners and admins');
  // PAY-OPEN-SETTING (Dec 24): …and every musician, only while the band's money is open (payOpenToMe: role 'member').
  assert.match(rules.split('match /pay/{')[1], /^\s+\|\| \(activeMember\(bandId\) && resource\.data\.to == myMemberId\(bandId\)\)\n\s+\|\| payOpenToMe\(bandId\);/m, 'a bandmate: only what is made out to them, or all of it in an open band');
  assert.match(rules.split('match /payShares/{')[1], /allow get, list: if hasRole\(bandId, \['owner', 'admin'\]\)\n\s+\|\| \(activeMember\(bandId\) && resource\.data\.to == myMemberId\(bandId\)\)\n\s+\|\| payOpenToMe\(bandId\);/, 'a part: its person and the leaders, or every musician in an open band');
  assert.match(rules, /function payOpenToMe\(bandId\) \{\n\s+return hasRole\(bandId, \['member'\]\)\n\s+&& get\([^\n]+\.data\.get\('payOpen', false\) == true;/, 'open means musicians only (never guests), and only payOpen == true');
  assert.deepEqual(ACCESS.PERMISSIONS['band.payOpen'].slice().sort(), ['admin', 'owner'], 'owners and admins change it, as the band update rule says');
  assert.match(rules, /hasRole\(bandId, \['admin'\]\)\n\s+&& request\.resource\.data\.diff\(resource\.data\)\.affectedKeys\(\)\.hasOnly\(\['setlistEdit', 'payOpen'\]\)/);
  assert.deepEqual(ACCESS.PERMISSIONS['pay.read'].slice().sort(), ['admin', 'member', 'owner'], 'the Pay tab: owners, admins and musicians');
  for (const a of ['pay.read', 'library.create', 'proposal.read', 'proposal.create', 'contacts.read', 'portrait.own', 'setlist.create']) {
    assert.equal(ACCESS.can({ status: 'active', role: 'guest' }, a, null, { setlistEdit: 'everyone' }), false, 'a guest can\'t ' + a);
    // setlist.create: in a band whose "Who can change setlists" is Everyone (SETLIST-MEMBER-EDIT).
    assert.equal(ACCESS.can({ status: 'active', role: 'member' }, a, null, { setlistEdit: 'everyone' }), true, 'a musician can ' + a);
  }
});

test('U7 index.html routes setlists through the store and defaults to r968 legacy mode', () => {
  // The page and the app code it loads (js/oot-app.js, moved out of index.html by ARCH-INDEX-SPLIT).
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'js', 'oot-app.js'), 'utf8');
  assert.ok(html.includes('<script src="js/oot-band-access.js"></script>'), 'band access module loaded');
  assert.ok(html.includes('<script src="js/oot-setlist-store.js"></script>'), 'setlist store loaded');
  assert.ok(html.includes('<script src="js/oot-gig-store.js"></script>'), 'gig store loaded');
  assert.ok(html.includes('<script src="js/oot-rehearsal.js"></script>'), 'rehearsal module loaded');
  assert.ok(html.includes('<script src="js/oot-band-setup.js"></script>'), 'band setup module loaded');
  assert.ok(!/collection\(\s*['"]setlists['"]\s*\)/.test(html), 'no direct setlists collection access left in index.html');
  // Production (no OOT_ACCOUNTS flag) stays in r968 legacy mode. OOT_DATA_CONFIG is set only in
  // ootSwitchBand() and in the accounts onboarding (_ootOnbEnterBand); onboarding starts only
  // when the deploy sets window.OOT_ACCOUNTS, which nothing in index.html does.
  const fnBody = (name) => { const st = html.indexOf('function ' + name + '('); return st < 0 ? '' : html.slice(st, html.indexOf('\n}\n', st)); };
  const assignments = [...html.matchAll(/OOT_DATA_CONFIG\s*=(?!=)/g)].map((m) => m.index);
  assert.equal(assignments.length, 2, 'two OOT_DATA_CONFIG assignments');
  for (const at of assignments) {
    const owner = html.slice(html.lastIndexOf('\nfunction ', at) + 10, html.indexOf('(', html.lastIndexOf('\nfunction ', at)));
    assert.ok(['ootSwitchBand', '_ootOnbEnterBand'].includes(owner), 'assignment inside ' + owner);
  }
  assert.ok(!/OOT_ACCOUNTS\s*=(?!=)/.test(html), 'index.html never turns accounts on by itself');
  const callers = [...html.matchAll(/ootSwitchBand\(/g)].map((m) => html.slice(html.lastIndexOf('\nfunction ', m.index) + 10, html.indexOf('(', html.lastIndexOf('\nfunction ', m.index))));
  assert.deepEqual(callers.filter((c) => c !== 'ootSwitchBand'), ['_ootOnbEnterBand'], 'ootSwitchBand is called only from the accounts onboarding');
  assert.ok(/if\(_ootAccountsEnabled\(\) && window\.OOT_BAND_SETUP\)\{\s*\/\/[^\n]*\n\s*_ootOnboardBoot\(\);/.test(html), 'onboarding boots only in accounts mode');
  assert.ok(fnBody('_ootAccountsEnabled').includes('window.OOT_ACCOUNTS === true'));
  // Calendar data: the only direct shared-collection reads are r968's two listeners,
  // each behind a private-band early return. Everything else uses _ootBandScopedCollection.
  for (const [name, guard] of [['events', "if(_ootIsBandMode()){ _ootListenBandCalendar(); return; }"], ['gigdetails', 'if(_ootIsBandMode()) return; // filled by _ootListenBandCalendar()']]) {
    const hits = html.match(new RegExp(`collection\\(\\s*['"]${name}['"]\\s*\\)`, 'g')) || [];
    assert.equal(hits.length, 1, `one direct ${name} access`);
    const at = html.search(new RegExp(`collection\\(\\s*['"]${name}['"]\\s*\\)`));
    const g = html.indexOf(guard);
    assert.ok(g > 0 && g < at && at - g < 200, `${name} listener is behind the private-band guard`);
  }
  // Songs: every direct shared library / songdetails / songpersonal access must sit in a
  // function that checks _ootIsBandMode() before it (legacy-only branch).
  for (const name of ['library', 'songdetails', 'songpersonal', 'messages', 'reactions', 'members', 'proposals', 'activity', 'availability', 'suggestions', 'announcements', 'importantDates', 'notifprefs']) {
    // (pay/contacts: checked below — no direct access left at all)
    const re = new RegExp(`collection\\(\\s*['"]${name}['"]\\s*\\)`, 'g');
    let m;
    let count = 0;
    while ((m = re.exec(html))) {
      count++;
      const fnStart = html.lastIndexOf('\nfunction ', m.index);
      const guardAt = html.indexOf('_ootIsBandMode()', fnStart);
      assert.ok(guardAt > fnStart && guardAt < m.index, `${name} access at ${m.index} is behind a private-band check: ` + html.slice(fnStart + 1, fnStart + 60));
    }
    assert.ok(count > 0, name + ' legacy path still present');
  }
  for (const name of ['agendas', 'gigdebriefs', 'pay', 'contacts']) {
    assert.ok(!new RegExp(`collection\\(\\s*['"]${name}['"]\\s*\\)`).test(html), `no direct ${name} access`);
  }
});

test('U8 openBand rejects without a user or a valid band id', async () => {
  const fakeDb = { doc() { throw new Error('should not be called'); } };
  await assert.rejects(ACCESS.openBand(fakeDb, { bandId: 'neon-lanterns' }), (e) => e.code === 'not-signed-in');
  await assert.rejects(ACCESS.openBand(fakeDb, { bandId: 'BAD ID', uid: 'u' }), (e) => e.code === 'invalid-band-id');
});

// ── Musicians from the original app: the owner's linking view (js/oot-band-setup.js r968LinkReport) ──
test('LINK-U1 who is linked and who needs attention: similar names, an invitation used twice, a former member, one account claiming two', () => {
  const SETUP = require(path.join(ROOT, 'js/oot-band-setup.js'));
  const now = Date.now(), day = 86400000;
  const roster = [
    { id: 'uid-rich', name: 'Rich E', r968Id: 3, role: 'owner', uid: 'uid-rich' },                       // linked (the owner)
    { id: 'r968-2', name: 'Amy Ritz', inst: 'Vocals', r968Id: 2, sample: true, status: 'active' },          // claimed and confirmed
    { id: 'r968-4', name: 'Dana Ruiz', inst: 'Bass', r968Id: 4, sample: true, status: 'active' },           // claimed by "Dan R."
    { id: 'r968-5', name: 'Dan Ruiz-Ortega', inst: 'Keys', r968Id: 5, sample: true, status: 'active' },     // invited, link used twice
    { id: 'r968-6', name: 'Jordan Lee', inst: 'Drums', r968Id: 6, sample: true, status: 'active' },         // not invited
    { id: 'r968-9', name: 'Former Player', r968Id: 9, sample: true, status: 'removed' },                    // former member
    { id: 'uid-dan', name: 'Dan R.', uid: 'uid-dan' }, { id: 'uid-sam', name: 'Sam Two', uid: 'uid-sam' }
  ];
  const links = [
    { r968Id: 2, uid: 'uid-amy', name: 'Amy Ritz', status: 'confirmed' },
    { r968Id: 4, uid: 'uid-dan', name: 'Dan R.', status: 'claimed' }
  ];
  const invites = [
    { token: 't5', forR968: 5, forName: 'Dan Ruiz-Ortega', status: 'active', expiresAt: now + day, acceptedBy: [{ name: 'Dan R.' }, { name: 'Sam Two' }] },
    { token: 't6old', forR968: 6, status: 'active', expiresAt: now - day, acceptedBy: [] }
  ];
  const rows = SETUP.r968LinkReport(roster, links, invites, now);
  const by = Object.fromEntries(rows.map((r) => [r.r968Id, r]));
  assert.deepEqual(rows.map((r) => [r.r968Id, r.state]), [[2, 'confirmed'], [3, 'linked'], [4, 'claimed'], [5, 'invited'], [6, 'not-invited'], [9, 'former']]);
  assert.match(by[4].detail, /Dan R\. says this is them/);
  assert.ok(by[4].attention.some((a) => /Names differ: Dan R\. \/ Dana Ruiz/.test(a)), 'similar names are flagged for the owner');
  assert.ok(by[5].attention.some((a) => /used by 2 accounts: Dan R\., Sam Two/.test(a)), 'an invitation used twice is flagged');
  assert.equal(by[6].invite, null, 'an expired invitation doesn\'t count: invite again');
  assert.match(by[9].detail, /Former member/);
  const two = SETUP.r968LinkReport(roster, links.concat([{ r968Id: 6, uid: 'uid-dan', name: 'Dan R.', status: 'claimed' }]), invites, now);
  assert.ok(two.find((r) => r.r968Id === 4).attention.some((a) => /same account says it is 2/.test(a)));
  // INVITE-ONCE: "Not them" on a claim made through the musician's own (now used) link: the row asks for a new link.
  const usedUp = SETUP.r968LinkReport(roster, links, invites.concat([{ token: 't6', forR968: 6, status: 'accepted', expiresAt: now + day, acceptedBy: [{ name: 'Ed Moss' }] }]), now);
  const r6 = usedUp.find((r) => r.r968Id === 6);
  assert.equal(r6.state, 'not-invited', 'a used link is not live: the owner can invite again');
  assert.equal(r6.invite, null);
  assert.match(r6.detail, /Their link was used by Ed Moss · send a new one/);
  assert.match(by[6].detail, /^Their link expired \w+ \d+ · send a new one$/, 'only an expired link: says when it ended');
  const never = SETUP.r968LinkReport(roster, links, [], now).find((r) => r.r968Id === 6);
  assert.equal(never.detail, 'Not invited yet', 'never invited keeps the plain wording');
});

test('JOIN-1 joining works on every day: the new musician’s colour is always one of the palette', () => {
  const SETUP = require('../../js/oot-band-setup.js');
  // Every 6 hours across two years, covering the dates when the old `now >> 3` went negative
  // (e.g. 2026-10-28 to 2026-11-21 and 2026-12-16 to 2027-01-09, when every join failed).
  const start = Date.UTC(2026, 0, 1);
  for (let t = start + 5; t < start + 730 * 864e5; t += 6 * 3600e3 + 13) { // not round times: the old bug hid on round ones
    const c = SETUP.joinColor(t);
    assert.match(String(c), /^#[0-9a-f]{6}$/, 'no colour on ' + new Date(t).toISOString());
  }
  assert.match(SETUP.joinColor(Date.UTC(2026, 11, 20)), /^#/);
});
