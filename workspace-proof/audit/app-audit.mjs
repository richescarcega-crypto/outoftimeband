// App-wide audit (2026-11-29). Fictional data, local emulators only. Read-only for the repo.
// Visits every tab in two private bands and legacy mode, captures every export the app
// hands to the phone share sheet, and checks "Send to Band Chat" across bands.
// Run from workspace-proof:
//   npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node audit/app-audit.mjs"
// Output: AUDIT_OUT (default: ./audit-out, git-ignored) — report.json, captured files, screenshots.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const WP = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const { startTestAppServer } = await import(WP + '/browser/test-app-server.mjs');
const H = await import(WP + '/browser/emulator-helpers.mjs');
const A = await import(WP + '/browser/app-page.mjs');
const require = createRequire(WP + '/package.json');
const { chromium } = require('playwright');

const OUT = process.env.AUDIT_OUT || path.join(WP, 'audit-out');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const report = { screens: {}, exports: {}, shares: {}, external: {}, errors: [], notes: [] };
const log = (...a) => console.log('[audit]', ...a);

// ── Data ─────────────────────────────────────────────────────────────────
const d = new Date();
const mo = new Date(d.getFullYear(), d.getMonth() + 1, 1);
const iso = (day) => mo.getFullYear() + '-' + String(mo.getMonth() + 1).padStart(2, '0') + '-' + String(day).padStart(2, '0');
const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const BANDS = { a: 'alpha-crew', b: 'bravo-unit' };
const ROSTER = ['Jim Loughrie', 'Amy Eisenberg', 'Rich Escarcega', 'Ed Escarcega', 'Rachel Cervantes', 'Zach Dennert'];
const MARK = { shared: 'SHARED-DECOY', a: 'ALPHA', b: 'BRAVO' };

function sharedWrites() {
  const S = MARK.shared;
  return [
    ['events/gig-1', { id: 'gig-1', type: 'gig', date: iso(12), title: S + ' Gig', note: S + ' Venue' }],
    ['gigdetails/gig-1', { venue: S + ' Venue', city: 'Decoyville', settime: '9:00 PM' }],
    ['setlists/set-1', { id: 'set-1', name: S + ' Setlist', gd: '', created: 1, linkedGigId: 'gig-1', songs: [{ id: 1.5, t: S + ' Song', d: '3:00', k: 'C', n: '', libId: 101 }] }],
    ['library/101', { id: 101, title: S + ' Song', artist: 'Decoy Artist', key: 'C' }],
    ['songdetails/101', { key: 'C', bpm: 99, notes: S + ' band note' }],
    ['messages/m1', { who: 1, to: 'band', txt: S + ' chat message', time: '10:00 AM', day: 'Mon', ts: new Date(Date.now() - 3600e3) }],
    ['messages/m2', { who: 1, to: '2', txt: S + ' direct message', time: '10:05 AM', day: 'Mon', ts: new Date(Date.now() - 3000e3) }],
    ['pay/p1', { id: 1, date: today, venue: S + ' Pay Venue', gross: 1234, exp: 34 }],
    ['contacts/c1', { id: 1, name: S + ' Contact', role: 'Promoter', ph: '555-0100', em: 'decoy@example.test', note: '' }],
    ['announcements/a1', { id: 1, who: 1, name: 'Decoy', txt: S + ' announcement', time: '9:00 AM', date: today, dismissedBy: [] }],
    ['proposals/pr1', { id: 'pr1', type: 'rehearsal', date: iso(15), title: S + ' Rehearsal Proposal', location: S + ' Studio', startTime: '7:00 PM', endTime: '9:00 PM', proposedBy: 1, proposedAt: Date.now(), status: 'open', responses: { 1: 'yes' }, expectedResponderIds: ['1', '2'] }],
    ['importantDates/i1', { title: S + ' Important Date', date: iso(18), recurring: false, allDay: true, note: '', color: '#06d6a0' }],
    ['suggestions/s1', { title: S + ' Suggestion', artist: 'Decoy', note: '', suggestedBy: 'Decoy', suggestedById: 1, votes: 0, voters: [], yesVoters: [], noVoters: [], created: Date.now() }],
    ['members/SHARED-DECOY Member', { id: 9, name: S + ' Member', inst: 'Kazoo', av: 'SD', color: '#ffcc00' }],
    ['availability/av1', { id: 'av1', startDate: iso(20), endDate: iso(20), who: 1, note: S + ' availability' }]
  ];
}
function bandWrites(key) {
  const M = MARK[key];
  const p = `bands/${BANDS[key]}`;
  return [
    [p, { bandId: BANDS[key], name: M + ' Band', ownerUid: 'x' }],
    [`${p}/events/gig-1`, { id: 'gig-1', type: 'gig', date: iso(12), title: M + ' Gig', note: M + ' Venue' }],
    [`${p}/gigdetails/gig-1`, { venue: M + ' Venue', city: M + 'ville', street: '1 Main St', settime: '8:00 PM', loadin: '6:00 PM' }],
    [`${p}/events/reh-1`, { id: 'reh-1', type: 'rehearsal', date: iso(14), title: M + ' Rehearsal', note: M + ' Room' }],
    [`${p}/setlists/set-1`, { id: 'set-1', name: M + ' Setlist', gd: '', created: 1, createdBy: key + '1', linkedGigId: 'gig-1', songs: [
      { id: 's1', t: M + ' Song One, "quoted"', d: '3:30', k: 'E', n: 'Start soft; then loud', libId: 101 },
      { id: 's2', t: M + ' Song Two', d: '4:05', k: 'A', n: '', libId: 102 }] }],
    [`${p}/library/101`, { id: 101, title: M + ' Song One, "quoted"', artist: M + ' Artist' }],
    [`${p}/library/102`, { id: 102, title: M + ' Song Two', artist: M + ' Artist' }],
    [`${p}/songdetails/101`, { key: 'E', bpm: 120, dur: '3:30', notes: M + ' band note' }],
    [`${p}/songdetails/102`, { key: 'A', bpm: 100, dur: '4:05' }]
  ];
}

const USERS = { a: { email: 'alpha1@example.test' }, b: { email: 'bravo1@example.test' } };

async function reset() {
  await H.loadRules(H.composeBrowserRules());
  await testEnv.clearFirestore();
  await H.clearAuthUsers();
  const w = [...sharedWrites(), ...bandWrites('a'), ...bandWrites('b')];
  for (const k of ['a', 'b']) {
    USERS[k].uid = await H.createUser(USERS[k].email);
    w.push([`bands/${BANDS[k]}/memberships/${USERS[k].uid}`, { uid: USERS[k].uid, memberId: k + '1', role: 'owner', status: 'active', displayName: MARK[k] + ' Leader' }]);
  }
  await H.seed(testEnv, w);
}

// ── Page helpers ─────────────────────────────────────────────────────────
async function newPage(label, query) {
  const s = await A.newMusicianPage(label, server.origin);
  const ext = [];
  s.page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname !== '127.0.0.1' && u.hostname !== 'localhost') ext.push(r.url()); });
  s.ext = ext;
  s.downloads = [];
  s.page.on('download', async (dl) => {
    const f = path.join(OUT, label + '__' + dl.suggestedFilename());
    try { await dl.saveAs(f); s.downloads.push({ name: dl.suggestedFilename(), file: f }); } catch (e) { report.errors.push(label + ' download ' + e.message); }
  });
  // Phone-style share sheet: capture exactly what the app hands to navigator.share.
  await s.page.addInitScript(() => {
    window.__shared = [];
    try { delete window.showSaveFilePicker; } catch (e) {}
    window.showSaveFilePicker = undefined;
    navigator.canShare = () => true;
    navigator.share = async (d) => {
      const files = d && d.files ? await Promise.all(d.files.map(async (f) => ({ name: f.name, type: f.type, text: await f.text() }))) : [];
      window.__shared.push({ title: d && d.title, text: d && d.text, files });
    };
  });
  await A.openApp(s.page, query, server.origin);
  return s;
}
async function sharedCount(s) { return s.page.evaluate(() => window.__shared.length); }
async function cleanOverlays(s) {
  await s.page.evaluate(() => {
    const o = document.getElementById('share-chooser-overlay'); if (o) o.remove();
    document.querySelectorAll('.oot-action-backdrop,#songs-action-backdrop,#setlist-remove-song-backdrop,#detail-action-backdrop').forEach((b) => b.remove());
    try { hidePicker(); } catch (e) {}
  });
}
function markersIn(text, key) {
  const other = key === 'a' ? 'b' : (key === 'b' ? 'a' : null);
  const out = {};
  out.shared = (text.match(new RegExp(MARK.shared + '[^\\n|]{0,40}', 'g')) || []).slice(0, 8);
  if (other) out.otherBand = (text.match(new RegExp(MARK[other] + '[^\\n|]{0,30}', 'g')) || []).slice(0, 8);
  out.roster = ROSTER.filter((n) => text.includes(n));
  out.ootBrand = (text.match(/OUT OF TIME|Out of Time/g) || []).length;
  return out;
}
async function screenText(page, sc) {
  return page.evaluate((id) => { const el = document.getElementById(id); return el ? el.innerText : ''; }, sc);
}
async function safe(label, fn) {
  try { return await fn(); } catch (e) { report.errors.push(label + ': ' + e.message.split('\n')[0]); return null; }
}
async function clickSheetLabel(page, label) {
  await page.locator('.songs-sheet-btn, button', { hasText: label }).first().click();
}
async function pickShareRow(page, label) {
  const ov = page.locator('#share-chooser-overlay');
  await ov.waitFor({ timeout: 5000 });
  await ov.locator('div,button', { hasText: label }).last().click();
}
async function waitDownload(s, n) {
  for (let i = 0; i < 40 && s.downloads.length < n; i++) await s.page.waitForTimeout(100);
}

// ── Screens per band ─────────────────────────────────────────────────────
async function auditScreens(key, query) {
  const label = 'band-' + (key || 'legacy');
  const s = await newPage(label, query);
  const res = {};
  const tabs = [['home', 'sc-home'], ['cal', 'sc-cal'], ['songs', 'sc-songs'], ['sets', 'sc-sets'], ['chat', 'sc-chat'], ['band', 'sc-band'], ['pay', 'sc-pay']];
  for (const [tab, sc] of tabs) {
    await safe(label + ' tab ' + tab, async () => {
      await s.page.click('#tb-' + tab);
      await s.page.waitForTimeout(1200);
      let text = await screenText(s.page, sc);
      if (tab === 'cal') {
        // open All Events list and Rehearsal Proposals sections
        await safe('cal sections', async () => {
          for (const head of await s.page.$$('#sc-cal .cal-accordion-head')) { await head.click().catch(() => {}); await s.page.waitForTimeout(300); }
          text = await screenText(s.page, sc);
        });
      }
      if (tab === 'chat') {
        await safe('chat thread', async () => {
          await s.page.evaluate(() => { try { openThread('band'); } catch (e) {} });
          await s.page.waitForTimeout(800);
          text += '\n[BAND THREAD]\n' + await s.page.evaluate(() => document.body.innerText);
          await s.page.evaluate(() => { try { openThread('2'); } catch (e) {} });
          await s.page.waitForTimeout(500);
          text += '\n[DM THREAD]\n' + await s.page.evaluate(() => document.body.innerText);
        });
      }
      if (tab === 'band') {
        await safe('contacts', async () => { await s.page.evaluate(() => { try { toggleCard('contacts-list'); } catch (e) {} }); await s.page.waitForTimeout(400); text = await screenText(s.page, sc); });
      }
      if (tab === 'pay') {
        await safe('gig history', async () => { await s.page.evaluate(() => { try { toggleCard('gig-history-list'); } catch (e) {} }); await s.page.waitForTimeout(400); text = await screenText(s.page, sc); });
      }
      fs.writeFileSync(path.join(OUT, `${label}__screen-${tab}.txt`), text);
      res[tab] = markersIn(text, key);
      await A.shot(s.page, `${label}-${tab}`);
    });
  }
  // Home menu and settings surfaces
  await safe(label + ' home menu', async () => {
    await s.page.click('#tb-home');
    await s.page.click('#home-menu-btn');
    await s.page.waitForTimeout(400);
    const t = await s.page.evaluate(() => document.body.innerText);
    res.homeMenu = markersIn(t, key);
    res.homeMenuLabels = await s.page.$$eval('.songs-sheet-btn-label, .oot-action-sheet button', (els) => els.map((e) => e.innerText.trim().split('\n')[0]).filter(Boolean));
    await s.page.keyboard.press('Escape').catch(() => {});
  });
  // Startup: who-am-i / name text shown
  res.whoAmI = await s.page.evaluate(() => (document.getElementById('who-am-i') || {}).innerText || '');
  report.screens[label] = res;
  report.external[label] = [...new Set(s.ext.map((u) => { const x = new URL(u); return x.hostname + (x.hostname.includes('itunes') ? ' ' + decodeURIComponent(x.searchParams.get('term') || '') : ''); }))];
  await s.ctx.close();
}

// ── Exports per band ─────────────────────────────────────────────────────
async function auditExports(key, query) {
  const label = 'exp-' + (key || 'legacy');
  const s = await newPage(label, query);
  const want = [];
  const run = async (name, open, row) => {
    await safe(label + ' ' + name, async () => {
      const n = await sharedCount(s);
      await open();
      await s.page.waitForTimeout(300);
      await pickShareRow(s.page, row);
      await s.page.waitForTimeout(600);
      if ((await sharedCount(s)) === n) throw new Error('nothing handed to the share sheet');
      want.push(name);
    });
    await cleanOverlays(s);
  };
  const calMenu = async () => { await s.page.click('#tb-cal'); await s.page.waitForTimeout(600); await s.page.click('#cal-events-menu-btn'); await clickSheetLabel(s.page, 'Share All Events'); };
  await run('events.txt', calMenu, 'Text');
  await run('events.ics', calMenu, 'Calendar (.ics)');
  const payMenu = async () => { await s.page.click('#tb-pay'); await s.page.waitForTimeout(600); await s.page.click('#pay-menu-btn'); await clickSheetLabel(s.page, 'Share Pay Log'); };
  await run('pay.txt', payMenu, 'Text');
  await run('pay.csv', payMenu, 'Spreadsheet (.csv)');
  const songsMenu = async () => { await s.page.click('#tb-songs'); await s.page.waitForTimeout(600); await s.page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click(); await clickSheetLabel(s.page, 'Share Library'); };
  await run('songs.txt', songsMenu, 'Text');
  await run('songs.csv', songsMenu, 'Spreadsheet (.csv)');
  const oneSet = async () => {
    await s.page.click('#tb-sets'); await s.page.waitForTimeout(600);
    const card = s.page.locator('#sll .slc').first();
    if (!(await card.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await card.click();
    await s.page.locator('.setlist-expanded-kebab').first().click();
    await clickSheetLabel(s.page, 'Share Setlist');
  };
  await run('setlist.txt', oneSet, 'Text');
  await run('setlist.csv', oneSet, 'Spreadsheet');
  await run('setlist.rtf', oneSet, 'Word');
  // All setlists (may download directly or via sheet)
  await safe(label + ' all setlists', async () => {
    const n = await sharedCount(s);
    await s.page.click('#tb-sets'); await s.page.waitForTimeout(400);
    await s.page.evaluate(() => { window._expandedSetlistId = null; try { rSets(); } catch (e) {} });
    await s.page.click('#setlists-menu-btn');
    await clickSheetLabel(s.page, 'Share All Setlists');
    await s.page.waitForTimeout(500);
    if ((await sharedCount(s)) === n) { await pickShareRow(s.page, 'Android / phone share sheet').catch(() => {}); await s.page.waitForTimeout(600); }
    if ((await sharedCount(s)) === n) throw new Error('nothing handed to the share sheet');
  });
  await cleanOverlays(s);
  // Contacts vCard
  await safe(label + ' contacts vcf', async () => {
    const n = await sharedCount(s);
    await s.page.click('#tb-band'); await s.page.waitForTimeout(500);
    await s.page.click('#band-roster-menu-btn');
    await clickSheetLabel(s.page, 'Share Contacts');
    await s.page.waitForTimeout(400);
    await pickShareRow(s.page, 'Contacts file (.vcf)');
    await s.page.waitForTimeout(600);
    if ((await sharedCount(s)) === n) throw new Error('nothing handed to the share sheet');
  });
  await cleanOverlays(s);
  const shared = await s.page.evaluate(() => window.__shared);
  report.exports[label] = shared.map((x) => {
    const f = x.files[0] || { name: '(text share) ' + x.title, type: 'text', text: x.text || '' };
    fs.writeFileSync(path.join(OUT, label + '__' + f.name.replace(/[^\w.\-() ]+/g, '_')), f.text);
    return { name: f.name, type: f.type, bytes: f.text.length, markers: markersIn(f.text, key), head: f.text.slice(0, 700) };
  });

  // Share to Band Chat (in-app) from the single setlist share sheet
  if (key) {
    await safe(label + ' send to band chat', async () => {
      const before = await H.listDocs(testEnv, 'messages');
      await cleanOverlays(s);
      await s.page.click('#tb-home'); await s.page.waitForTimeout(300);
      await oneSet();
      await pickShareRow(s.page, 'Send to Band Chat');
      await s.page.waitForTimeout(1500);
      const after = await H.listDocs(testEnv, 'messages');
      const added = Object.keys(after).filter((k) => !before[k]).map((k) => after[k]);
      const bandMsgs = await H.listDocs(testEnv, `bands/${BANDS[key]}/messages`).catch(() => ({}));
      report.shares[label] = { sharedMessagesAdded: added.map((m) => ({ to: m.to, txt: String(m.txt || '').slice(0, 300) })), bandMessages: Object.keys(bandMsgs).length };
    });
  }
  await s.ctx.close();
}

// ── Main ─────────────────────────────────────────────────────────────────
const testEnv = await H.initTestEnv();
const server = await startTestAppServer({ projectId: H.PROJECT_ID, firestorePort: H.FIRESTORE.port, authPort: H.AUTH.port });
const browser = await chromium.launch();
A.configureHarness({ browser, origin: server.origin });
try {
  await reset();
  await auditScreens('a', `setlists=band&band=${BANDS.a}&as=${USERS.a.email}`);
  await auditScreens('b', `setlists=band&band=${BANDS.b}&as=${USERS.b.email}`);
  await auditExports('a', `setlists=band&band=${BANDS.a}&as=${USERS.a.email}`);
  // After Band A's "Send to Band Chat": does Band B see it?
  await safe('band B sees A chat share', async () => {
    const s = await newPage('cross-chat-b', `setlists=band&band=${BANDS.b}&as=${USERS.b.email}`);
    await s.page.click('#tb-chat'); await s.page.waitForTimeout(800);
    await s.page.evaluate(() => { try { openThread('band'); } catch (e) {} });
    await s.page.waitForTimeout(800);
    const t = await s.page.evaluate(() => document.body.innerText);
    report.shares.bandBSeesAlphaShare = (t.match(/ALPHA[^\n]{0,40}/g) || []).slice(0, 5);
    await A.shot(s.page, 'cross-chat-b');
    await s.ctx.close();
  });
  await reset();
  await auditScreens(null, '');
  await auditExports(null, '');
} finally {
  report.blockedHosts = [...A.blockedHosts];
  report.pageErrors = A.pageErrors.slice();
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  await browser.close();
  await server.close();
  await testEnv.cleanup();
  log('done; errors:', report.errors.length);
}
