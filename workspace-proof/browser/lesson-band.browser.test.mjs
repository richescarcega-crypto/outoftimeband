// Browser proof LESSON-BAND (Dec 24, step 1 of the lesson-band plan): the shared lesson band (lesson-band.mjs) is
// right before any lesson moves onto it.
//
// LB1 SHAPE: a band built through the app's own screens (Pat and Sam: a song, a past and a future gig with every
//     detail, a rehearsal, a setlist with a set break, published and acknowledged on Sam's phone, gig pay split and
//     everyone marked paid, a band message, a DM read on the other phone, a reaction, an announcement, a contact, and
//     Sam's personal time shared as busy). The lesson band's written history goes into the same band; every written
//     document has the same fields, with the same kinds of value (text, number, time, list…), as a document the app
//     wrote in that collection.
// LB2 TOUR: lessonBand() builds both bands; every tab is opened on Pat's phone in Harbor Street Band, then in The Low
//     Tide Trio (Switch), and on Sam's phone. Fails on an empty-state line where data should be, a reminder or nag
//     card, a wrong Mates / song / setlist count, an unread badge, test-looking text, or a past year shown as upcoming.
//     412-px screenshots of every tab go to OOT_LESSON_BAND_SHOTS (default: the session scratchpad).
// LB3 STORY: every date the chat names is on the calendar with the right weekday, "tonight" and "tomorrow" match an
//     event, every past gig is paid, every upcoming gig has its setlist, sets have a sensible size, phone numbers are
//     unique, and no test-looking contact detail, city or artist is anywhere in the data.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - seedHistory(): the bands' past is written straight to the emulator with admin access (the rules stamp chat
//     with server time, so history dated in the past can't be posted through the app); joinOrder() rewrites the
//     members' join stamps in join order (an admin write);
//   - invitation links handed between phones by the test; pictures handed to the pickers (setInputFiles); the logo's
//     size slider set directly; the gig option picked with selectOption; the phones' clock set by an init script
//     (Thu Dec 10 2026, 6:20 PM Chicago); INVITE-CLOCK (tutorial-kit) moves an invitation's expiry before a join;
//   - LB1 adds Sam's reaction with the app's own toggleReaction (page.evaluate; a person long-presses the bubble);
//   - LB2's phones start with Home's "New here?" banner dismissed (localStorage, as its ✕ leaves it; as the lesson kit's);
//   - documents are read back through the emulator's REST interface with owner access (inspection only).
// The test build (emulators, ?accounts=1) stands in for staging. Fictional people and bands only.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { clockScript, CTX2 } from './tutorial-kit.mjs';
import * as LB from './lesson-band.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const SHOTS = process.env.OOT_LESSON_BAND_SHOTS || '/tmp/claude-0/-home-user-outoftimeband/7db38f91-6423-5f05-a79c-ae6d521f7131/scratchpad/lesson-band-shots';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

// ── Reading documents back (REST, owner access: inspection only) ──────────────────────────────────────────────────
const REST = `http://${FIRESTORE.host}:${FIRESTORE.port}/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
/** A value's kind: ts, null, number, string, bool, list, map. */
function kind(v) {
  if ('timestampValue' in v) return 'ts'; if ('nullValue' in v) return 'null'; if ('integerValue' in v || 'doubleValue' in v) return 'number';
  if ('stringValue' in v) return 'string'; if ('booleanValue' in v) return 'bool'; if ('arrayValue' in v) return 'list'; if ('mapValue' in v) return 'map'; return '?';
}
/** A document's shape: field:kind, and for lists of maps / maps, their own fields one level down. */
function shape(fields) {
  const out = new Set();
  for (const [k, v] of Object.entries(fields || {})) {
    out.add(k + ':' + kind(v));
    if (kind(v) === 'map') for (const [k2, v2] of Object.entries(v.mapValue.fields || {})) out.add(k + '.' + k2 + ':' + kind(v2));
    if (kind(v) === 'list') for (const el of v.arrayValue.values || []) if (kind(el) === 'map') for (const [k2, v2] of Object.entries(el.mapValue.fields || {})) out.add(k + '[].' + k2 + ':' + kind(v2));
  }
  return out;
}
async function dumpTree(docPath, out = {}) {
  const r = await fetch(`${REST}/${docPath}:listCollectionIds`, { method: 'POST', headers: OWNER, body: '{}' });
  for (const c of (await r.json()).collectionIds || []) {
    const lr = await fetch(`${REST}/${docPath}/${c}?pageSize=500&showMissing=true`, { headers: OWNER });
    for (const d of (await lr.json()).documents || []) {
      const p = d.name.split('/documents/')[1];
      if (d.fields) out[p] = d.fields;
      await dumpTree(p, out);
    }
  }
  return out;
}
/** 'bands/x/dms/y/messages/z' → 'bands/*\/dms/*\/messages'. */
const collOf = (p) => p.split('/').slice(0, -1).map((s, i) => (i % 2 ? '*' : s)).join('/');

test('LB1 the written history has the shapes the app itself writes', { timeout: 900000 }, async () => {
  await clearAuthUsers(); await testEnv.clearFirestore();
  const pat = await J.phone('lb1-pat', [], clockScript(LB.CLOCK), CTX2), sam = await J.phone('lb1-sam', [], clockScript(LB.CLOCK), CTX2);
  const p = pat.page, s = sam.page;
  await J.startBand(pat, LB.CAST.pat.name, LB.CAST.pat.email, 'Shape Check Band');
  await J.join(sam, await J.inviteLink(p), LB.CAST.sam.name, LB.CAST.sam.email, 'Shape Check Band');
  // Songs ⋮ → Add new song (two, so a set break can sit between them).
  await J.openTab(p, 'songs', '#library-list');
  for (const [t, a, k, b, d] of [['Midnight Ferry', 'The Tidewaters', 'E', '104', '3:48'], ['Salt Road', 'The Tidewaters', 'C', '112', '3:35']]) {
    await p.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
    await p.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
    await p.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
    await p.fill('#si-title-edit', t); await p.fill('#si-artist-edit', a); await p.fill('#si-key', k); await p.fill('#si-bpm', b); await p.fill('#si-dur', d);
    await p.selectOption('#si-vocal', LB.CAST.pat.name);   // SHORTCUT: selectOption (a phone shows its own list)
    await p.click('#si-save-btn');
    await p.waitForFunction((x) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(x)), t, { timeout: 15000 });
  }
  // Calendar: a past gig with a booking contact, a future gig, a rehearsal.
  await J.addGig(p, { months: 0, day: 5, name: 'Harbor Fest', venue: 'Harbor Park', street: '1 Park Street', city: LB.CITY, loadin: '5:00 PM', sc: '6:00 PM', settime: '7:00 PM', contact: 'Jordan Vale, 555-0186', notes: 'Park Street gate' });
  await J.closeOverlays(p);
  await J.addGig(p, { months: 0, day: 19, name: 'Pier Street Social', venue: 'Pier Street Hall', street: '200 Pier Road', city: LB.CITY, loadin: '6:00 PM', sc: '6:30 PM', settime: '8:00 PM', notes: 'Use the side door on Pier Road' });
  await J.closeOverlays(p);
  await J.addRehearsal(p, { months: 0, day: 15, title: 'Run-through for Pier Street', loc: LB.GARAGE, start: '7:00 PM', end: '9:00 PM', focus: 'Run the set', notes: 'Bring the in-ear packs' });
  await J.closeOverlays(p);
  // Setlists ⋮ → Add setlist (linked) → Add songs → ⋮ → Add set break → ⋮ → Publish for the gig.
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  await p.click('#setlists-menu-btn');
  await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', 'Pier Street Set');
  const opt = await p.$$eval('#r636-setlist-gig option', (os) => os.map((o) => [o.value, o.textContent]).find((x) => /Pier Street Social/.test(x[1])));
  await p.selectOption('#r636-setlist-gig', opt[0]);
  await p.click('#r636-create-save');
  await waitForToast(p, (t) => t.text === 'Linked setlist created');
  await p.click('#r639-empty-add-songs');
  await p.waitForSelector('#song-picker', { state: 'visible' });
  for (const t of ['Midnight Ferry', 'Salt Road']) await p.locator('#picker-list > div', { hasText: t }).first().click();
  await p.click('#song-picker button[onclick="addPickedSongs()"]');
  await p.waitForFunction(() => document.querySelectorAll('#ssl .sr').length === 2, null, { timeout: 15000 });
  if (await p.locator('.setlist-edit-x-r886').isVisible()) await p.click('.setlist-edit-x-r886');
  await J.closeOverlays(p);
  await J.openTab(p, 'sets', '#sll');
  const card = p.locator('#sll .slc', { hasText: 'Pier Street Set' }).first();
  if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Add set break' }).first().click();
  await p.locator('#oot-breakpick .bp-song', { hasText: 'After Midnight Ferry' }).first().click();
  await waitForToast(p, (t) => t.text === 'Set 2 starts after Midnight Ferry');
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first().click();
  await p.click('#oot-pub .pub-save');
  await waitForToast(p, (t) => t.text.startsWith('Published revision 1'));
  await J.closeOverlays(p);
  // Sam: Home → the notice → Open the gig → Got it.
  await J.openTab(s, 'home', '#home-menu-btn');
  await s.waitForFunction(() => /New setlist: Pier Street Set \(revision 1\)/.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await s.click('#oot-home-notices');
  await s.locator('#oot-notice-sheet .ns-item', { hasText: '(revision 1)' }).first().locator('.ns-open').click();
  await s.click('#oot-gc-box .gc-ack');
  await s.waitForSelector('#oot-gc-box .gc-acked');
  await J.closeOverlays(s);
  // Pay → New pay entry → Split gig pay → gross → Add; the payout → Mark everyone paid → Venmo → Mark 2 paid.
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  await p.fill('#pg', '900'); await p.click('#pf button.sb');
  await J.closeOverlays(p);
  await J.openPayLog(p);
  await p.locator('#oot-pay-log #pl .pay-log-row').first().click();
  await p.click('.ps-markall');
  await p.locator('.pm-how button[data-m="venmo"]').click();
  await p.click('.pm-go');
  await p.waitForFunction(() => !document.querySelector('.ps-markall'), null, { timeout: 10000 });
  await J.closePayLog(p);
  // Chat: Pat → Band Chat; Sam reads it and reacts; Sam → DM to Pat; Pat reads it.
  await J.openBandChat(p);
  await p.fill('#cin', 'Harbor Fest is confirmed.'); await p.click('#send-btn');
  await J.openBandChat(s);
  await s.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('Harbor Fest is confirmed.'), null, { timeout: 10000 });
  await s.evaluate(() => { const m = msgs.find((x) => x.to === 'band'); toggleReaction(m.id, '👍'); });   // SHORTCUT (named): the app's own handler
  await J.openDm(s, LB.CAST.pat.name);
  await s.fill('#cin', 'Thanks Pat!'); await s.click('#send-btn');
  await J.openDm(p, LB.CAST.sam.name);
  await p.waitForFunction(() => document.getElementById('cmsgs').innerText.includes('Thanks Pat!'), null, { timeout: 10000 });
  await p.waitForTimeout(1500);
  // Home ⋮ → Announcements → New announcement → Post.
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click();
  await p.click('#oot-ann .ann-composer summary');
  await p.fill('#oot-ann .ann-new', 'Harbor Fest: load-in 5:00 PM at the Park Street gate');
  await p.click('#oot-ann .ann-post');
  await p.waitForSelector('#oot-ann .ann-row');
  await p.click('#oot-ann .ann-close');
  // Mates → Contacts → Add contact.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.click('#contacts-pill');
  await p.click('#contacts-add-btn button');
  await p.fill('#ct-name', 'Tess Nguyen'); await p.fill('#ct-org', 'The Anchor Taproom'); await p.fill('#ct-ph', '555-0123'); await p.fill('#ct-em', 'tess@example.com'); await p.fill('#ct-role', 'Talent buyer');
  await p.click('#contact-save-btn');
  await waitForToast(p, (t) => /added to band contacts/.test(t.text));
  // Sam: Calendar → Dec 18 → Personal → shared as busy with the band.
  await J.openTab(s, 'cal', '#sc-cal .dc');
  await s.locator('#sc-cal .dc', { has: s.locator('.dn', { hasText: /^18$/ }) }).first().click();
  await s.waitForSelector('#evm.on');
  await s.locator('#evm button[data-type="personal"]').click();
  await s.fill('#oot-personal .ps-title', "Cousin's birthday dinner");
  await s.fill('#oot-personal .ps-start', '6:00 PM'); await s.fill('#oot-personal .ps-end', '9:00 PM');
  await s.locator('#oot-personal .ps-band').first().check();
  await s.click('#oot-personal .ps-save');
  await s.waitForTimeout(2500);

  // What the app wrote.
  const bandId = (await (await fetch(`${REST}/bands?pageSize=5`, { headers: OWNER })).json()).documents[0].name.split('/').pop();
  const users = ((await (await fetch(`${REST}/users?pageSize=10&showMissing=true`, { headers: OWNER })).json()).documents || []).map((d) => d.name.split('/documents/')[1]);
  const read = async () => { const o = await dumpTree('bands/' + bandId); for (const u of users) await dumpTree(u, o); return o; };
  const app = await read();
  const uid = {};
  for (const [pth, f] of Object.entries(app)) if (/\/members\/[^/]+$/.test(pth)) { const k = Object.keys(LB.CAST).find((x) => LB.CAST[x].name === f.name.stringValue); if (k) uid[k] = pth.split('/').pop(); }
  for (const k of Object.keys(LB.CAST)) uid[k] = uid[k] || 'fictional-' + k;
  // The lesson band's history, written into the same band (Harbor Street's records; the Trio's come from the same code).
  const written = await LB.seedHistory(testEnv, { bands: { harbor: bandId }, uid });
  const all = await read();
  const appBy = {};
  for (const [pth, f] of Object.entries(app)) (appBy[collOf(pth)] = appBy[collOf(pth)] || []).push(shape(f));
  const problems = [], checked = {};
  for (const pth of written) {
    const c = collOf(pth), mine = shape(all[pth]);
    checked[c] = (checked[c] || 0) + 1;
    const theirs = appBy[c];
    if (!theirs) { problems.push(`${c}: the app wrote no document here to compare with`); continue; }
    // Reactions are keyed by emoji: compare the kinds only.
    const norm = (set) => (c.endsWith('/reactions') ? new Set([...set].map((x) => x.replace(/^[^:]+:/, 'emoji:'))) : set);
    const m = norm(mine);
    const same = theirs.some((t) => { const n = norm(t); return n.size === m.size && [...m].every((x) => n.has(x)); });
    if (!same) {
      const best = theirs.map(norm).sort((a, b) => [...b].filter((x) => m.has(x)).length - [...a].filter((x) => m.has(x)).length)[0];
      problems.push(`${pth}: only in the written doc [${[...m].filter((x) => !best.has(x))}]; only in the app's [${[...best].filter((x) => !m.has(x))}]`);
    }
  }
  console.log('[LB1 written documents checked, by collection]', JSON.stringify(checked));
  assert.deepEqual(problems.slice(0, 30), [], 'every written document has the app\'s own shape');
  // Every collection the lesson band writes was compared.
  for (const c of ['library', 'songdetails', 'events', 'gigdetails', 'gigPrivate', 'agendas', 'setlists', 'setlistPubs', 'gigChanges', 'gigNotices', 'pay', 'payShares', 'contacts', 'messages', 'reactions', 'dms/*/messages', 'announcements', 'busy', 'members/*/settings']) assert.ok(checked['bands/*/' + c] > 0, 'compared ' + c);
  assert.ok(checked['users/*/personal'] > 0, 'compared users/personal');
  await pat.ctx.close(); await sam.ctx.close();
});

// ── LB2: the tab tour ─────────────────────────────────────────────────────────────────────────────────────────────
const TABS = ['home', 'cal', 'songs', 'sets', 'chat', 'band', 'pay'];
const READY = { home: '#home-menu-btn', cal: '#sc-cal .dc', songs: '#library-list', sets: '#sll', chat: '#chat-threads .chat-band-row', band: '#band-roster-menu-btn', pay: '#pay-menu-btn' };
const EMPTY = /No songs yet|No setlists yet|nothing logged yet|No messages yet|No gigs? (yet|booked)|NO GIG (YET|BOOKED)|No contacts yet|No events|Nothing coming up|Not set\b|Loading setlists/i;
const TESTY = /example\.test|example\.com|\bundefined\b|\bNaN\b|\btest\b|\[object|Port Fiction|The Fictionals|Lantern Bay Trio|Ed Brooks|Sam Rivers|Lakeside Duo|Night Shift Jazz Trio|Bring extra pillows|4:20 AM/i;
const NAGS = ['#oot-home-needs', '#oot-home-notices', '#oot-cal-stale', '#home-proposal-micro-cue', '#home-suggestion-notice', '#home-verify-notice', '#home-leaver-notice', '#sll .oot-needsl', '#sll .r636-setlist-gig-prompt', '#oot-profile-photo-card, .oot-pp-card'];

async function visibleText(page, sel) {
  return page.evaluate((s) => Array.from(document.querySelectorAll(s)).filter((el) => { const r = el.getBoundingClientRect(); const c = getComputedStyle(el); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none' && el.innerText.trim(); }).map((el) => el.innerText.replace(/\s+/g, ' ').trim()), sel);
}

async function tour(page, who, bandKey, problems) {
  const band = LB.BANDS[bandKey], tag = `${who}-${bandKey}`;
  const wantSongs = bandKey === 'harbor' ? LB.HARBOR_SONGS.length : LB.TRIO_SONGS.length;
  const sets = LB.SETLISTS.filter((x) => x.band === bandKey);
  const past = sets.filter((x) => LB.D(LB.GIGS.find((g) => g.rid === x.gig).n).n < 0).length;
  for (const tab of TABS) {
    await J.openTab(page, tab, READY[tab]);
    await page.waitForTimeout(1200);
    const where = `${tag} ${tab}`;
    if (tab === 'songs') await page.waitForFunction((n) => document.querySelectorAll('#library-list .song-lib-card').length >= Math.min(n, 10), wantSongs, { timeout: 15000 }).catch(() => {});
    const text = (await page.innerText('#sc-' + tab)).replace(/\s+/g, ' ');
    const bar = await page.innerText('#oot-band-bar').catch(() => '');
    if (!bar.includes(band.name)) problems.push(`${where}: band bar doesn't name ${band.name}: ${bar}`);
    // Chat: a bandmate row reads "No messages yet" only where the fixture leaves that conversation empty on purpose.
    const quiet = tab === 'chat' ? band.members.filter((k) => k !== who && !LB.DMS.some((d) => d[0] === bandKey && ((d[1] === who && d[2] === k) || (d[1] === k && d[2] === who)))).length : 0;
    const noMsg = (text.match(/No messages yet/g) || []).length;
    if (tab === 'chat' && noMsg !== quiet) problems.push(`${where}: ${noMsg} "No messages yet" rows, want ${quiet}`);
    const e = text.replace(/No messages yet/g, tab === 'chat' ? '' : 'No messages yet').match(EMPTY); if (e) problems.push(`${where}: empty-state text "${e[0]}"`);
    if (tab === 'songs' && /need details|Find missing details/i.test(text)) problems.push(`${where}: songs still "need details": ${(text.match(/\d+ need details/) || [''])[0]}`);
    const t = text.match(TESTY); if (t) problems.push(`${where}: test-looking text "${t[0]}" in …${text.slice(Math.max(0, t.index - 40), t.index + 40)}…`);
    const y = text.match(/\b20(1\d|2[0-5])\b/); if (y) problems.push(`${where}: a past year (${y[0]}) on screen`);
    for (const sel of NAGS) { const v = await visibleText(page, sel); if (v.length) problems.push(`${where}: reminder/nag ${sel}: ${v.join(' | ').slice(0, 160)}`); }
    // Unread badges and tab dots (the history counts as read).
    const dots = await page.evaluate(() => Array.from(document.querySelectorAll('.tact-dot, .unread-badge, #chat-threads [class*="unread"], #chat-threads .oot-count')).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && getComputedStyle(el).display !== 'none' && el.textContent.trim() !== '' && el.textContent.trim() !== '0'; }).map((el) => (el.closest('[id]') || {}).id + ':' + el.textContent.trim()));
    if (dots.length) problems.push(`${where}: unread badge(s) ${dots.join(', ')}`);
    if (tab === 'songs') {
      const n = await page.locator('#library-list .song-lib-card').count();
      if (n !== wantSongs) problems.push(`${where}: ${n} song cards, want ${wantSongs}`);
    }
    if (tab === 'sets') {
      const n = await page.locator('#sll .slc:not(.sl-k-past)').count();
      if (n !== sets.length - past) problems.push(`${where}: ${n} upcoming setlists, want ${sets.length - past}`);
      const tog = (await visibleText(page, '#sll .sl-past-toggle'))[0] || '';
      if (!tog.includes('(' + past + ')')) problems.push(`${where}: past setlists button "${tog}", want (${past})`);
    }
    if (tab === 'band') {
      const n = new Set(await page.$$eval('#ml [data-mid]', (rows) => rows.map((r) => r.getAttribute('data-mid')))).size;
      if (n !== band.members.length) problems.push(`${where}: ${n} on Mates, want ${band.members.length}`);
      const noPhoto = [...new Set(await page.$$eval('#ml .oot-pop-kebab', (ks) => ks.map((k) => k.closest('[data-mid]')).filter((r) => r && !r.querySelector('img')).map((r) => r.innerText.split('\n')[0])))];
      if (noPhoto.length) console.log(`[LB2 ${where}] no profile photo (initials): ${noPhoto.join(', ')}`);
    }
    if (tab === 'home') {
      const next = LB.GIGS.filter((g) => g.band === bandKey && g.n >= 0).sort((a, b) => a.n - b.n)[0];
      if (!text.includes(next.name)) problems.push(`${where}: Home doesn't show the next gig ${next.name}`);
      // HOME-PILL-TITLES (request 492): the tiles' titles and date lines show whole; a long name ends in … on its one line.
      const cut = await page.$$eval('#oot-twin .op-k,#oot-twin .op-s', (ms) => ms.filter((m) => { const g = document.createRange(); g.selectNodeContents(m); return g.getBoundingClientRect().width > m.getBoundingClientRect().width + 0.6; }).map((m) => m.textContent));
      if (cut.length) problems.push(`${where}: Home tile title or date cut off: ${cut.join(' | ')}`);
    }
    await page.screenshot({ path: path.join(SHOTS, `${tag}-${TABS.indexOf(tab) + 1}-${tab}.png`) });
    if (tab === 'chat') {
      await J.openBandChat(page);
      await page.waitForTimeout(1200);
      const n = await page.locator('#cmsgs .msg, #cmsgs [data-msg-id], #cmsgs .bubble').count();
      const ct = (await page.innerText('#cmsgs')).replace(/\s+/g, ' ');
      const want = LB.CHAT.filter((c) => c[0] === bandKey).length;
      const last = LB.chatLines().filter((c) => c.band === bandKey && !c.to).pop();
      if (!ct.includes(last.txt.slice(0, 30))) problems.push(`${where}: band chat doesn't show its latest message "${last.txt}"`);
      const tt = ct.match(TESTY); if (tt) problems.push(`${where} thread: test-looking text "${tt[0]}"`);
      console.log(`[LB2 ${where}] band chat: ${want} messages in the fixture; ${n} bubbles found`);
      await page.screenshot({ path: path.join(SHOTS, `${tag}-5b-band-chat.png`) });
      await page.evaluate(() => { const b = document.querySelector('#chat-thread-screen .chat-back, #chat-thread-screen [aria-label="Back"]'); if (b) b.click(); });
    }
    if (tab === 'cal') {
      // The agenda list too (Calendar remembers Month or Agenda; switched as a person would).
      const ag = page.locator('#cal-viewseg button[data-v="agenda"]');
      if (await ag.count()) {
        await ag.click(); await page.waitForTimeout(900);
        const at = (await page.innerText('#sc-cal')).replace(/\s+/g, ' ');
        const tt = at.match(TESTY); if (tt) problems.push(`${where} agenda: test-looking text "${tt[0]}"`);
        const ee = at.match(EMPTY); if (ee) problems.push(`${where} agenda: empty-state text "${ee[0]}"`);
        await page.screenshot({ path: path.join(SHOTS, `${tag}-2b-agenda.png`) });
        await page.click('#cal-viewseg button[data-v="month"]');
      }
    }
  }
  await J.openTab(page, 'home', '#home-menu-btn');
}

test('LB2 tab tour: both bands look lived-in, with no nags, badges, wrong counts or test-looking text', { timeout: 1400000 }, async () => {
  await clearAuthUsers(); await testEnv.clearFirestore();
  fs.mkdirSync(SHOTS, { recursive: true });
  // As the lesson kit's phones (template 2): Home's "New here?" banner starts dismissed, as its ✕ leaves it (named seeding shortcut).
  const init = clockScript(LB.CLOCK) + "\ntry { localStorage.setItem('oot_newhere_off', '1'); } catch (e) {}";
  const pat = await J.phone('lb2-pat', [], init, CTX2), sam = await J.phone('lb2-sam', [], init, CTX2);
  const errsBefore = pageErrors.length;
  const { bands, uid, written } = await LB.lessonBand(J, testEnv, { pat, sam });
  console.log('[LB2 SHORTCUT seedHistory] wrote', written.length, 'documents; bands', JSON.stringify(bands), '; members', Object.keys(uid).join(', '));
  const problems = [];
  // Every member has their own colour from the app's palette, distinct within the band.
  const PALETTE = (fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'js', 'oot-band-setup.js'), 'utf8').match(/var COLORS = \[([^\]]+)\]/)[1].match(/#[0-9a-f]{6}/gi));
  for (const [b, id] of Object.entries(bands)) {
    const cols = Object.values(await listDocs(testEnv, `bands/${id}/members`)).map((m) => m.color);
    if (new Set(cols).size !== cols.length || cols.some((c) => !PALETTE.includes(c))) problems.push(`${b}: member colours ${cols.join(' ')} are not distinct palette colours`);
  }
  await tour(pat.page, 'pat', 'harbor', problems);
  await J.switchBand(pat.page, LB.BANDS.trio.name);
  await LB.bandReady(J, pat.page, LB.BANDS.trio.name);
  const role = await pat.page.innerText('#oot-band-bar .bb-role').catch(() => '');
  if (!/Admin/.test(role)) problems.push(`pat-trio: band bar role "${role}", want Admin`);
  await tour(pat.page, 'pat', 'trio', problems);
  await J.switchBand(pat.page, LB.BANDS.harbor.name);
  await tour(sam.page, 'sam', 'harbor', problems);
  console.log('[LB2 screenshots]', SHOTS);
  const errs = pageErrors.slice(errsBefore);
  if (errs.length) console.log('[LB2 page errors]', errs.slice(0, 10));
  assert.deepEqual(problems, [], 'the tour is clean');
  await pat.ctx.close(); await sam.ctx.close();
});

// ── LB3: the story agrees with itself ────────────────────────────────────────────────────────────────────────────
test('LB3 every date and claim in the story matches the fixture', () => {
  const problems = [];
  const events = [...LB.GIGS.map((g) => ({ ...g, kind: 'gig', time: g.settime })), ...LB.REHEARSALS.map((r) => ({ ...r, kind: 'rehearsal', time: r.start }))];
  const on = (band, n) => events.filter((e) => e.band === band && e.n === n);
  const minutes = (t) => { const [, h, m, ap] = t.match(/(\d+):(\d+) ([AP]M)/); return ((Number(h) % 12) + (ap === 'PM' ? 12 : 0)) * 60 + Number(m); };
  const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  for (const mode of ['real', 'invented']) {
    for (const m of LB.chatLines(mode)) {
      const where = `${mode} ${m.band} ${LB.D(m.n).short} ${m.time} "${m.txt}"`;
      // "Saturday, Dec 5"
      for (const x of m.txt.matchAll(/\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday),? (Nov|Dec|Jan)\w* (\d{1,2})\b/g)) {
        const hit = Array.from({ length: 80 }, (_, i) => LB.D(i - 50)).find((d) => d.short.endsWith(`${x[2]} ${x[3]}`));
        if (!hit || hit.weekday !== x[1]) problems.push(`${where}: ${x[0]} is not a ${x[1]}`);
        else if (!on(m.band, hit.n).length) problems.push(`${where}: nothing on the calendar on ${hit.pretty}`);
      }
      // "Saturday the 19th", "Wednesday the 16th", "on the 19th": the next such date after the message.
      for (const x of m.txt.matchAll(/\b(?:(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday) )?the (\d{1,2})(?:st|nd|rd|th)\b/g)) {
        const hit = Array.from({ length: 40 }, (_, i) => LB.D(m.n + i)).find((d) => d.day === Number(x[2]));
        if (x[1] && hit.weekday !== x[1]) problems.push(`${where}: the ${x[2]} is a ${hit.weekday}, not ${x[1]}`);
        if (!on(m.band, hit.n).length && !on(m.band === 'trio' ? 'harbor' : 'trio', hit.n).length) problems.push(`${where}: nothing on the calendar on ${hit.pretty}`);
      }
      if (/\btonight\b/i.test(m.txt)) {
        const ev = on(m.band, m.n).filter((e) => minutes(e.time) >= 17 * 60);
        if (!ev.length) problems.push(`${where}: says "tonight" but the band has no evening event that day`);
      }
      if (/\btomorrow\b/i.test(m.txt) && !on(m.band, m.n + 1).length) problems.push(`${where}: says "tomorrow" but nothing is on the calendar the next day`);
      if (/rehearsal/i.test(m.txt) && /tonight|late/i.test(m.txt) && !on(m.band, m.n).some((e) => e.kind === 'rehearsal')) problems.push(`${where}: no rehearsal that day`);
      if (m.n >= 0 && LB.at(m.n, m.time) > LB.CLOCK_MS) problems.push(`${where}: after the film clock`);
      void WD;
    }
  }
  // Every past gig is paid (logged after it, paid after that); every upcoming gig has its setlist, made before it.
  for (const g of LB.GIGS) {
    const pay = LB.PAY.find((x) => x.gig === g.rid), set = LB.SETLISTS.find((x) => x.gig === g.rid);
    if (g.n < 0 && !pay) problems.push(`${g.rid}: past gig with no pay`);
    if (pay && !(pay.logged[0] >= g.n && pay.paid[0] >= pay.logged[0])) problems.push(`${g.rid}: pay dated before the gig`);
    if (g.n >= 0 && !set) problems.push(`${g.rid}: upcoming gig with no setlist`);
    if (set && set.made[0] > g.n) problems.push(`${g.rid}: setlist made after the gig`);
    if (g.booked[0] > Math.min(g.n, 0)) problems.push(`${g.rid}: booked after the gig or the clock`);
    if (g.city === 'Port Fiction') problems.push(`${g.rid}: Port Fiction`);
  }
  // Sets: no set of fewer than 4 songs (Set 2 is never one song); every song has an artist and a length.
  const cat = LB.catalogue();
  for (const s of LB.SETLISTS) for (const list of [s.songs, s.rev1].filter(Boolean)) {
    const parts = list.join(',').split('|').map((x) => x.split(',').filter(Boolean));
    if (parts.some((x) => x.length < 4)) problems.push(`${s.rid}: a set with ${Math.min(...parts.map((x) => x.length))} songs`);
    for (const slug of list) if (slug !== '|' && !(s.band === 'harbor' ? LB.HARBOR_SONGS : LB.TRIO_SONGS).includes(slug)) problems.push(`${s.rid}: ${slug} isn't in the band's songs`);
  }
  const pier = LB.SETLISTS.find((x) => x.rid === 'set-pier');
  assert.equal(pier.songs[0], 'lastcall', 'the republished Pier Street Set opens with Last Call');
  for (const [slug, s] of Object.entries(cat)) if (!s.artist || !/^\d:\d\d$/.test(s.dur) || !s.key || !s.vocal) problems.push(`${slug}: missing artist, length, key or lead vocal`);
  // Unique phone numbers; no test-looking contact detail, city, artist or band name anywhere in the data.
  const phones = [...LB.CONTACTS.map((c) => c.ph), ...LB.GIGS.map((g) => (g.contact.match(/555-\d{4}/) || [])[0]).filter(Boolean)];
  const byPhone = {};
  for (const c of LB.CONTACTS) byPhone[c.ph] = (byPhone[c.ph] || new Set()).add(c.name);
  for (const g of LB.GIGS) { const m = g.contact.match(/^(.*), (555-\d{4})$/); if (m) byPhone[m[2]] = (byPhone[m[2]] || new Set()).add(m[1]); }
  for (const [ph, who] of Object.entries(byPhone)) if (who.size > 1) problems.push(`${ph} belongs to ${[...who].join(' and ')}`);
  assert.ok(phones.length >= 6);
  const blob = JSON.stringify([LB.CAST, LB.BANDS, LB.GIGS, LB.REHEARSALS, LB.CONTACTS, LB.CHAT, LB.DMS, LB.ANNOUNCEMENTS, LB.TITLE_LISTS, LB.JO_OTHER_BANDS, LB.BUSY]);
  // Emails are on example.com by design (request 480, F7: "first name @example.com"); example.test stays banned.
  const banned = blob.match(new RegExp(TESTY.source.replace('|\\btest\\b', '').replace('|\\bundefined\\b', '').replace('|example\\.com', ''), 'gi'));
  if (banned) problems.push('banned text in the data: ' + [...new Set(banned)].join(', '));
  if (/Lantern Bay/.test(JSON.stringify(LB.JO_OTHER_BANDS))) problems.push('Lantern Bay is a song, not a band');
  assert.equal(LB.INSTRUMENTS['Rosa Diaz'], 'Drums', 'Rosa is the drums sub');
  assert.ok(!('ed' in LB.CAST) && LB.CAST.eli.name === 'Eli Brooks', 'the drummer is Eli Brooks');
  // The two title lists: the same size, and no invented title is a real one.
  const real = new Set(LB.TITLE_LISTS.real.map((x) => x[0].toLowerCase()));
  for (const [t] of LB.TITLE_LISTS.invented) if (real.has(t.toLowerCase())) problems.push(`invented title "${t}" is a real title`);
  assert.equal(LB.TITLE_LISTS.real.length, LB.TITLE_LISTS.invented.length);
  assert.equal(LB.SONG_TITLES, process.env.OOT_LESSON_TITLES === 'invented' ? 'invented' : 'real', 'real titles are the default');
  // Weekdays of every record follow from the clock (Thu Dec 10).
  assert.equal(LB.D(0).pretty, 'Thursday, December 10');
  assert.equal(LB.D(-5).pretty, 'Saturday, December 5');
  assert.equal(LB.D(9).pretty, 'Saturday, December 19');
  assert.deepEqual(problems, [], 'the story agrees with itself');
});
