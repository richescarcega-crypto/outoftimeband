// Browser tests: Pay, Contacts and their exports for any band (real screens, local
// emulators, fictional bands ALPHA Crew (3 members) and BRAVO Unit (4 members) that
// reuse the same pay and contact record ids).
//
// Exported files are captured exactly as the app produces them. Set OOT_EXPORT_DIR to
// keep copies for review.
//
// Run with: npm run test:browser

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import {
  PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, createUser,
  seed, readDoc, listDocs, loadRules, composeBrowserRules
} from './emulator-helpers.mjs';
import {
  configureHarness, newMusicianPage, waitForToast, isSuccess, shot, blockedHosts, assertCleanRun,
  startWatchedPage, forbiddenSeen, openApp, visibleText
} from './app-page.mjs';

import { CLOCK, clockScript } from './tutorial-kit.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const EXPORT_DIR = process.env.OOT_EXPORT_DIR || '';
const PAY_LEDGER = require('../../js/oot-pay-ledger.js');
// Shortcut: the phones' clock is set to Dec 10 (CLOCK). The seeded pay is dated in November, so it is this year's and older than a payout
// logged "today" whatever day the tests run; by the real date it lay in the future from January until the end of November.
const TODAY = new Date(Date.parse(CLOCK));

let testEnv, server, browser;

const ALPHA = 'alpha-crew';
const BRAVO = 'bravo-unit';
const SAME_ID = '1700000000001';
const THIS_YEAR = String(TODAY.getFullYear());   // PAY-REWORK: Pay shows this year's figures; the seeded pay is dated this year
const ROSTER = {
  [ALPHA]: [['a1', 'Avery Alpha', 'Guitar'], ['a2', 'Blake Alpha', 'Bass'], ['a3', 'Dana Both', 'Keys']],
  [BRAVO]: [['b1', 'Emery Bravo', 'Vocals'], ['b2', 'Finley Bravo', 'Sax'], ['b3', 'Gray Bravo', 'Drums'], ['b4', 'Dana Both', 'Keys']]
};
const USERS = {
  a1: { email: 'a1@alpha.example.test', m: [[ALPHA, 'a1', 'owner']] },
  a2: { email: 'a2@alpha.example.test', m: [[ALPHA, 'a2', 'member']] },
  b1: { email: 'b1@bravo.example.test', m: [[BRAVO, 'b1', 'owner']] },
  both: { email: 'dana@example.test', m: [[ALPHA, 'a3', 'member'], [BRAVO, 'b4', 'member']] }
};
const OOT_ROSTER = ['Jim Loughrie', 'Amy Eisenberg', 'Rich Escarcega', 'Ed Escarcega', 'Rachel Cervantes', 'Zach Dennert'];
const A_MARKS = ['ALPHA Harbor Room', 'ALPHA Pat Promoter', 'Avery Alpha', 'Blake Alpha'];
const B_MARKS = ['BRAVO Copper Hall', 'BRAVO Sam Sound', 'Emery Bravo', 'Finley Bravo', 'Gray Bravo'];
const SHARED = ['SHARED-DECOY'];

async function resetData(extra = []) {
  await loadRules(composeBrowserRules());
  await testEnv.clearFirestore();
  await clearAuthUsers();
  const w = [
    // Shared r968 decoys with the same ids.
    [`pay/${SAME_ID}`, { id: Number(SAME_ID), date: THIS_YEAR + '-11-01', venue: 'SHARED-DECOY Pay Venue', gross: 999, exp: 0 }],
    [`contacts/${SAME_ID}`, { id: Number(SAME_ID), name: 'SHARED-DECOY Contact', role: 'Promoter', ph: '555-0000', em: 'decoy@example.test', note: '' }],
    [`bands/${ALPHA}`, { bandId: ALPHA, name: 'ALPHA Crew', ownerUid: 'x' }],
    [`bands/${BRAVO}`, { bandId: BRAVO, name: 'BRAVO Unit', ownerUid: 'x' }],
    [`bands/${ALPHA}/pay/${SAME_ID}`, { id: Number(SAME_ID), date: THIS_YEAR + '-11-20', venue: 'ALPHA Harbor Room', gross: 100.10, exp: 90.05 }],
    [`bands/${BRAVO}/pay/${SAME_ID}`, { id: Number(SAME_ID), date: THIS_YEAR + '-11-21', venue: 'BRAVO Copper Hall', gross: 100.10, exp: 90.05 }],
    [`bands/${ALPHA}/contacts/${SAME_ID}`, { id: Number(SAME_ID), name: 'ALPHA Pat Promoter', role: 'Promoter', ph: '555-0101', em: 'pat@alpha.example.test', note: 'Books Fridays; pays cash, net 30' }],
    [`bands/${BRAVO}/contacts/${SAME_ID}`, { id: Number(SAME_ID), name: 'BRAVO Sam Sound', role: 'Sound engineer', ph: '555-0202', em: 'sam@bravo.example.test', note: '' }]
  ];
  for (const [band, list] of Object.entries(ROSTER)) {
    list.forEach(([id, name, inst], i) => w.push([`bands/${band}/members/${id}`, { name, inst, color: '#4a9eff', status: 'active', order: i }]));
  }
  // PAY-PRIVATE (Dec 24): a musician reads only their own part of each payout (bands/{b}/payShares). Seeded as the
  // migration tool (workspace-proof/migration/pay-private.mjs) makes them from the seeded payouts: a setup shortcut.
  for (const band of Object.keys(ROSTER)) {
    const pays = [...w, ...extra].filter(([path]) => path.startsWith(`bands/${band}/pay/`)).map(([, d]) => d);
    const parts = PAY_LEDGER.shareDocs(pays, ROSTER[band].map(([id, name]) => ({ id, name })));
    for (const [id, d] of Object.entries(parts)) w.push([`bands/${band}/payShares/${id}`, d]);
  }
  for (const u of Object.values(USERS)) {
    u.uid = await createUser(u.email);
    for (const [band, memberId, role] of u.m) {
      const name = ROSTER[band].find((r) => r[0] === memberId)[1];
      w.push([`bands/${band}/memberships/${u.uid}`, { uid: u.uid, memberId, role, status: 'active', displayName: name }]);
    }
  }
  await seed(testEnv, [...w, ...extra]);
}

const sharedSnap = async () => ({ pay: await listDocs(testEnv, 'pay'), contacts: await listDocs(testEnv, 'contacts') });
const q = (band, user) => `setlists=band&band=${band}&as=${user.email}`;

async function assertNoSharedPayContacts(page, label) {
  const top = await page.evaluate(() => Object.assign({}, window.__fsTop));
  for (const c of ['pay', 'contacts']) assert.ok(!top[c], `${label}: touched shared "${c}" (${JSON.stringify(top)})`);
}

/** Phone-like share sheet capture + plain browser downloads (no native Save As dialog). */
async function exportPage(label, { canShareFiles = true } = {}) {
  const s = await startWatchedPage(label, [...SHARED, ...OOT_ROSTER], server.origin);
  s.files = [];
  await s.page.addInitScript((canShare) => {
    window.__sent = [];
    try { window.showSaveFilePicker = undefined; } catch (e) {}
    if (canShare) {
      navigator.canShare = () => true;
      navigator.share = async (d) => {
        // Decode the raw bytes (keeping a BOM) so the capture equals the file a phone would get.
        const files = d && d.files ? await Promise.all(d.files.map(async (f) => ({ name: f.name, type: f.type, text: new TextDecoder('utf-8', { ignoreBOM: true }).decode(await f.arrayBuffer()) }))) : [];
        window.__sent.push({ title: d.title, files });
      };
    } else {
      try { delete Navigator.prototype.share; delete Navigator.prototype.canShare; } catch (e) {}
      navigator.share = undefined; navigator.canShare = undefined;
    }
  }, canShareFiles);
  s.page.on('download', async (dl) => {
    const tmp = await dl.path();
    s.files.push({ name: dl.suggestedFilename(), text: fs.readFileSync(tmp, 'utf8'), via: 'download' });
  });
  return s;
}
async function waitFiles(s, n) {
  for (let i = 0; i < 50 && s.files.length < n; i++) await s.page.waitForTimeout(100);
  assert.ok(s.files.length >= n, 'expected ' + n + ' downloaded file(s), got ' + s.files.length);
}
function keep(name, text) {
  if (!EXPORT_DIR) return;
  fs.mkdirSync(EXPORT_DIR, { recursive: true });
  fs.writeFileSync(path.join(EXPORT_DIR, name), text);
}
async function sheetRows(page) {
  await page.waitForSelector('#share-chooser-overlay', { timeout: 5000 });
  return page.evaluate(() => {
    const ov = document.getElementById('share-chooser-overlay');
    return { text: ov.innerText.replace(/\s+/g, ' ').trim(), rows: Array.from(ov.querySelectorAll('[data-export]')).map((r) => [r.getAttribute('data-export'), r.innerText.split('\n').map((x) => x.trim()).filter((x) => x.length > 2)[0]]) };
  });
}
async function openPayExport(page) {
  await page.click('#tb-pay'); await page.waitForTimeout(500);
  await page.click('#pay-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Share Pay log' }).click();
}
async function openContactsExport(page) {
  await page.click('#tb-band'); await page.waitForTimeout(500);
  await page.click('#band-roster-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Share contacts' }).click();
}
async function payScreen(page) {
  await page.click('#tb-pay');
  // PAY-REWORK (Dec 26): the card shows this year's pay and how many gigs ("1 payout"), for leaders and musicians.
  await page.waitForFunction(() => document.querySelectorAll('#pl .pay-log-row').length > 0 && /^\d+ payouts?\b/.test(document.getElementById('cs').innerText), null, { timeout: 15000 });
  // The Pay log is in Pay ⋮ → Pay log; open it the way a bandmate would.
  await page.click('#pay-menu-btn'); await page.click('#pay-action-sheet .pay-menu-log'); await page.waitForSelector('#oot-pay-log #pl .pay-log-row');
  const out = await page.evaluate(() => ({
    total: document.getElementById('bt').innerText.trim(),
    one: getComputedStyle(document.getElementById('bt').parentNode).display === 'none',   // a musician's one card (PAY-MUSICIAN-SAME-NUMBER)
    mine: document.getElementById('mc2').innerText.trim(),
    size: document.getElementById('cs').innerText.trim(),
    rows: Array.from(document.querySelectorAll('#pl .pay-log-row')).map((r) => r.innerText.replace(/\s+/g, ' ').trim())
  }));
  if (await page.locator('#oot-pay-log').count()) { await page.click('#oot-pay-log .ps-close'); await page.waitForSelector('#oot-pay-log', { state: 'detached' }); }
  // Pay ⋮ comes back when the log it opened closes (CLOSE-BACK-ALL): its ×, as a person would.
  await page.waitForFunction(() => !(window.OOT_BACK && OOT_BACK.returning && OOT_BACK.returning()), null, { timeout: 3000 }).catch(() => {});
  if (await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').count()) await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').last().click();
  return out;
}
async function contactNames(page) {
  await page.click('#tb-band');
  await page.waitForTimeout(400);
  const list = page.locator('#contacts-list');
  if (!(await list.isVisible().catch(() => false))) await page.click('#contacts-pill');
  await page.waitForTimeout(500);
  return page.$$eval('#contacts-list [data-contact-id]', (cards) => cards.map((c) => c.innerText.split('\n')[0].trim()));
}

// ── Setup ─────────────────────────────────────────────────────────────────
before(async () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Run via `npm run test:browser` so only local emulators are used.');
  }
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  const clocked = { newContext: async (o) => { const c = await browser.newContext(o); await c.addInitScript(clockScript(CLOCK)); return c; } };
  configureHarness({ browser: clocked, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
  if (blockedHosts.size) console.log('# blocked non-local hosts:', [...blockedHosts].sort().join(', '));
});

// ── Pay ───────────────────────────────────────────────────────────────────
test('PC1 ALPHA (3 members): $100.10 − $90.05 shows $10.05; a new $100 gig splits $33.34/$33.33/$33.33', async () => {
  await resetData();
  const before = await sharedSnap();
  const a1 = await startWatchedPage('PC1-a1', [...SHARED, ...B_MARKS, ...OOT_ROSTER], server.origin);
  await openApp(a1.page, q(ALPHA, USERS.a1), server.origin);
  let p = await payScreen(a1.page);
  assert.deepEqual([p.total, p.mine, p.size], ['$10.05', '$3.35', '1 payout']);
  assert.match(p.rows[0], /ALPHA Harbor Room .*\$10\.05 You: \$3\.35/);
  // Enter a gig through the form.
  await a1.page.click('#sc-pay button.ab'); await a1.page.click('#pay-more .pay-new-split');   // + New pay entry → Split gig pay
  await a1.page.selectOption('#pgig', '');   // not a gig on the calendar: dated today
  await a1.page.fill('#pv', 'ALPHA Pier Night');
  await a1.page.fill('#pg', '100');
  await a1.page.fill('#pe', '0');
  await a1.page.click('#pf button:has-text("Add")');
  await a1.page.waitForFunction(() => document.getElementById('pl').innerText.includes('ALPHA Pier Night'), null, { timeout: 15000 });
  p = await payScreen(a1.page);
  assert.deepEqual([p.total, p.mine], ['$110.05', '$36.69']);
  const stored = Object.values(await listDocs(testEnv, `bands/${ALPHA}/pay`)).find((x) => x.venue === 'ALPHA Pier Night');
  const d = TODAY;
  assert.equal(stored.date, d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), 'local date');
  await shot(a1.page, 'pc1-alpha-pay');
  await assertNoSharedPayContacts(a1.page, 'ALPHA owner');
  assert.deepEqual(await forbiddenSeen(a1.page), []);
  // PAY-PRIVATE: the owner's phone writes each bandmate's part of the new payout (payShares) before it closes.
  for (let i = 0; i < 50 && !Object.keys(await listDocs(testEnv, `bands/${ALPHA}/payShares`)).some((k) => k.endsWith('_a2') && !k.startsWith(SAME_ID)); i++) await a1.page.waitForTimeout(200);
  await a1.ctx.close();
  // Second member in roster order gets $33.33 of the $100 gig. PAY-PRIVATE (Rich, Dec 24): a musician sees only their
  // own pay: one card, Your pay this year, never the band's total; each row is their pay, not the gig's net.
  const a2 = await newMusicianPage('PC1-a2', server.origin);
  await openApp(a2.page, q(ALPHA, USERS.a2), server.origin);
  p = await payScreen(a2.page);
  assert.deepEqual([p.one, p.mine, p.size], [true, '$36.68', '2 payouts']);
  assert.deepEqual(p.rows.map((r) => r.replace(/ [A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}(, \d{4})?/, '')), ['$ ALPHA Pier Night · Owed $33.33 $33.33 Your pay', '$ ALPHA Harbor Room $3.35 Your pay']);
  await a2.ctx.close();
  assert.deepEqual(await sharedSnap(), before, 'shared pay and contacts untouched');
});

test('PC2 BRAVO (4 members) sees only its own pay: $10.05 splits $2.52/$2.51/$2.51/$2.51', async () => {
  await resetData();
  const b1 = await startWatchedPage('PC2-b1', [...SHARED, ...A_MARKS, ...OOT_ROSTER], server.origin);
  await openApp(b1.page, q(BRAVO, USERS.b1), server.origin);
  const p = await payScreen(b1.page);
  assert.deepEqual([p.total, p.mine, p.size], ['$10.05', '$2.52', '1 payout']);
  assert.equal(p.rows.length, 1);
  assert.match(p.rows[0], /BRAVO Copper Hall/);
  await assertNoSharedPayContacts(b1.page, 'BRAVO');
  assert.deepEqual(await forbiddenSeen(b1.page), []);
  await b1.ctx.close();
});

// ── Contacts ──────────────────────────────────────────────────────────────
test('PC3 contacts: add and edit through the screens; each band sees only its own', async () => {
  await resetData();
  const before = await sharedSnap();
  const a1 = await startWatchedPage('PC3-a1', [...SHARED, ...B_MARKS, ...OOT_ROSTER], server.origin);
  await openApp(a1.page, q(ALPHA, USERS.a1), server.origin);
  await a1.page.waitForFunction(() => String(ME) === 'a1', null, { timeout: 15000 });
  assert.deepEqual(await contactNames(a1.page), ['ALPHA Pat Promoter']);
  await a1.page.click('#contacts-add-btn button');
  await a1.page.waitForSelector('#contact-modal.on #ct-name');
  await a1.page.fill('#ct-name', 'ALPHA Lee Lighting');
  await a1.page.fill('#ct-role', 'Lighting, rigging');
  await a1.page.fill('#ct-ph', '555-0303');
  await a1.page.fill('#ct-em', 'lee@alpha.example.test');
  await a1.page.fill('#ct-note', 'Load-in 5pm; bring ladder');
  await a1.page.click('#contact-save-btn');
  await a1.page.waitForFunction(() => document.getElementById('contacts-list').innerText.includes('ALPHA Lee Lighting'), null, { timeout: 15000 });
  // Edit the phone number.
  await a1.page.locator('#contacts-list [data-contact-id]', { hasText: 'ALPHA Lee Lighting' }).locator('[data-cid2]').click();
  // The contact's ⋮ → Edit contact (one ⋮ for Edit and Delete).
  await a1.page.locator('#contacts-list [data-contact-id]', { hasText: 'ALPHA Lee Lighting' }).locator('.oot-pop-kebab').click();
  await a1.page.click('.cal-ev-menu .oot-contact-edit');
  await a1.page.waitForSelector('#contact-modal.on #ct-ph');
  await a1.page.fill('#ct-ph', '555-0399');
  await a1.page.click('#contact-save-btn');
  await a1.page.waitForTimeout(800);
  const lee = Object.values(await listDocs(testEnv, `bands/${ALPHA}/contacts`)).find((c) => c.name === 'ALPHA Lee Lighting');
  assert.equal(lee.ph, '555-0399');
  assert.equal(lee.role, 'Lighting, rigging');
  await assertNoSharedPayContacts(a1.page, 'ALPHA contacts');
  assert.deepEqual(await forbiddenSeen(a1.page), []);
  await a1.ctx.close();
  const b1 = await startWatchedPage('PC3-b1', [...SHARED, ...A_MARKS, 'ALPHA Lee Lighting', ...OOT_ROSTER], server.origin);
  await openApp(b1.page, q(BRAVO, USERS.b1), server.origin);
  assert.deepEqual(await contactNames(b1.page), ['BRAVO Sam Sound']);
  assert.deepEqual(await forbiddenSeen(b1.page), []);
  await b1.ctx.close();
  assert.deepEqual(await sharedSnap(), before);
});

// ── Switching bands ───────────────────────────────────────────────────────
test('PC4 switching bands in one browser shows each band\'s pay, totals, contacts and export roster', async () => {
  await resetData();
  const s = await exportPage('PC4');
  await openApp(s.page, q(ALPHA, USERS.both), server.origin);
  await s.page.evaluate((m) => { window.__forbiddenMarkers = m; }, [...SHARED, ...B_MARKS, ...OOT_ROSTER]);
  let p = await payScreen(s.page);
  // PAY-PRIVATE (Dec 24): Dana is a musician in both bands: her own pay only (one card, Your cut).
  assert.deepEqual([p.one, p.mine, p.size], [true, '$3.35', '1 payout']);
  assert.deepEqual(await contactNames(s.page), ['ALPHA Pat Promoter']);
  await s.page.evaluate((m) => { ootSwitchBand('bravo-unit'); window.__forbiddenSeen = []; window.__forbiddenMarkers = m; }, [...SHARED, ...A_MARKS, ...OOT_ROSTER]);
  await s.page.waitForFunction(() => String(ME) === 'b4', null, { timeout: 15000 });
  p = await payScreen(s.page);
  assert.deepEqual([p.one, p.mine, p.size], [true, '$2.51', '1 payout'], 'fourth in roster order gets $2.51');
  // Her Share Pay log is her own pay only: no gross, no expenses, no bandmate's cut.
  await openPayExport(s.page);
  await sheetRows(s.page);
  await s.page.locator('#share-chooser-overlay [data-export="save:txt"]').click();
  await waitFiles(s, 1);
  const mine = s.files.shift();
  assert.equal(mine.name, 'BRAVO-Unit-PayLog.txt');
  assert.match(mine.text, /^BRAVO Unit — my pay log\n\nBRAVO Copper Hall \(\d{4}-11-21\)\n  Your pay: \$2\.51 \(Equal split\)\n\nYour total: \$2\.51\n/);
  assert.doesNotMatch(mine.text, /Gross|Expenses|Net|\$10\.05|\$100\.10|Emery|Finley|Gray|\$2\.52/);
  assert.deepEqual(await contactNames(s.page), ['BRAVO Sam Sound']);
  await openContactsExport(s.page);
  await sheetRows(s.page);
  await s.page.locator('#share-chooser-overlay [data-export="save:vcf"]').click();
  await waitFiles(s, 1);
  const vcf = s.files[0];
  assert.equal(vcf.name, 'bravo-unit-contacts.vcf');
  assert.deepEqual([...vcf.text.matchAll(/^FN:(.*)$/gm)].map((m) => m[1].trim()), ['Emery Bravo', 'Finley Bravo', 'Gray Bravo', 'Dana Both', 'BRAVO Sam Sound']);
  assert.ok(!/ALPHA|Out of Time/.test(vcf.text), vcf.text);
  assert.deepEqual(await forbiddenSeen(s.page), [], 'ALPHA data never appeared after switching');
  await assertNoSharedPayContacts(s.page, 'switching');
  await s.ctx.close();
});

// ── Exports ───────────────────────────────────────────────────────────────
test('PC5 Pay exports: clear choices; the .txt and .csv show $10.05, penny splits and totals that add up', async () => {
  await resetData([[`bands/${ALPHA}/pay/1700000000002`, { id: 1700000000002, date: '2026-11-22', venue: '=HYPERLINK("http://x")', gross: 100, exp: 0 }]]);
  const s = await exportPage('PC5');
  await openApp(s.page, q(ALPHA, USERS.a1), server.origin);
  await payScreen(s.page);
  await s.page.waitForFunction(() => _ootBandName() === 'ALPHA Crew', null, { timeout: 10000 });
  await openPayExport(s.page);
  const sheet = await sheetRows(s.page);
  assert.match(sheet.text, /^Export pay log/);
  assert.ok(!/Send to Band Chat|Send to .* chat|Send to a member/.test(sheet.text), 'no in-app chat for pay in private bands');
  assert.deepEqual(sheet.rows, [
    ['send:txt', 'Send pay log as text (.txt)'], ['send:csv', 'Send pay log spreadsheet (.csv)'],
    ['save:txt', 'Download pay log as text (.txt)'], ['save:csv', 'Download pay log spreadsheet (.csv)']
  ]);
  assert.match(sheet.text, /Send a file .*Save to this device/i);
  await shot(s.page, 'pc5-pay-export-sheet');
  await s.page.locator('#share-chooser-overlay [data-export="save:txt"]').click();
  await waitFiles(s, 1);
  await openPayExport(s.page);
  await s.page.locator('#share-chooser-overlay [data-export="save:csv"]').click();
  await waitFiles(s, 2);
  await openPayExport(s.page);
  await s.page.locator('#share-chooser-overlay [data-export="send:csv"]').click();
  await s.page.waitForFunction(() => window.__sent.length === 1, null, { timeout: 5000 });
  const sent = (await s.page.evaluate(() => window.__sent))[0];

  const txt = s.files.find((f) => f.name.endsWith('.txt'));
  const csv = s.files.find((f) => f.name.endsWith('.csv'));
  assert.equal(txt.name, 'ALPHA-Crew-PayLog.txt');
  assert.equal(csv.name, 'ALPHA-Crew-PayLog.csv');
  assert.equal(sent.files[0].name, 'ALPHA-Crew-PayLog.csv');
  assert.equal(sent.files[0].text, csv.text, 'Send and Download produce the same file');
  keep('ALPHA-Crew-PayLog.txt', txt.text);
  keep('ALPHA-Crew-PayLog.csv', csv.text);
  // Text file
  assert.match(txt.text, /^ALPHA Crew — pay log\n\n/, 'sentence-case title line (Dec 10)');
  assert.ok(!/━|PAY LOG|TOTAL NET|YOUR TOTAL/.test(txt.text), 'no rule lines, no ALL CAPS');
  assert.match(txt.text, /Gross: \$100\.10 \| Expenses: \$90\.05 \| Net: \$10\.05/);
  assert.match(txt.text, /Split 3 ways: Avery Alpha \$3\.35 · Blake Alpha \$3\.35 · Dana Both \$3\.35/);
  assert.match(txt.text, /Split 3 ways: Avery Alpha \$33\.34 · Blake Alpha \$33\.33 · Dana Both \$33\.33/);
  assert.match(txt.text, /Total net: \$110\.05/);
  assert.match(txt.text, /Avery Alpha: \$36\.69\n  Blake Alpha: \$36\.68\n  Dana Both: \$36\.68\n  \(member totals add up to \$110\.05\)/);
  assert.match(txt.text, /Your total \(Avery Alpha\): \$36\.69/);
  assert.ok(!/10\.04999|Out of Time|OUT OF TIME|BRAVO|SHARED/.test(txt.text));
  // CSV file
  assert.ok(csv.text.startsWith('﻿'), 'UTF-8 BOM for Excel');
  const lines = csv.text.replace(/^﻿/, '').split('\r\n');
  assert.equal(lines[0], 'Date,Venue,Gross,Expenses,Net,Avery Alpha,Blake Alpha,Dana Both');
  assert.ok(lines.includes(THIS_YEAR + '-11-20,ALPHA Harbor Room,100.10,90.05,10.05,3.35,3.35,3.35'), lines.join('\n'));
  assert.ok(lines.includes(`2026-11-22,"'=HYPERLINK(""http://x"")",100.00,0.00,100.00,33.34,33.33,33.33`), 'formula guarded: ' + lines.join('\n'));
  assert.ok(lines.includes('TOTAL,,200.10,90.05,110.05,36.69,36.68,36.68'), lines.join('\n'));
  assert.equal(lines[lines.length - 1], '', 'ends with a line break');
  await assertNoSharedPayContacts(s.page, 'pay export');
  await s.ctx.close();
});

test('PC6 Contacts export: band name as organisation, band roster + band contacts, escaped fields, CRLF', async () => {
  await resetData();
  const s = await exportPage('PC6');
  await openApp(s.page, q(ALPHA, USERS.a1), server.origin);
  await s.page.waitForFunction(() => String(ME) === 'a1' && _ootBandName() === 'ALPHA Crew', null, { timeout: 15000 });
  await contactNames(s.page);
  await openContactsExport(s.page);
  const sheet = await sheetRows(s.page);
  assert.match(sheet.text, /^Export contacts/);
  assert.deepEqual(sheet.rows, [['send:vcf', 'Send contacts file (.vcf)'], ['save:vcf', 'Download contacts file (.vcf)']]);
  assert.ok(!/Band Chat/.test(sheet.text));
  await shot(s.page, 'pc6-contacts-export-sheet');
  await s.page.locator('#share-chooser-overlay [data-export="save:vcf"]').click();
  await waitFiles(s, 1);
  const vcf = s.files[0];
  assert.equal(vcf.name, 'alpha-crew-contacts.vcf');
  keep('alpha-crew-contacts.vcf', vcf.text);
  assert.ok(vcf.text.endsWith('\r\n'), 'ends with CRLF');
  assert.ok(!/[^\r]\n/.test(vcf.text), 'every line ends with CRLF');
  const cards = vcf.text.split('END:VCARD\r\n').filter(Boolean);
  assert.equal(cards.length, 4, '3 members + 1 contact');
  assert.equal((vcf.text.match(/^ORG:ALPHA Crew\r$/gm) || []).length, 3, 'members carry the band name');
  assert.match(cards[0], /FN:Avery Alpha\r\nN:Alpha;Avery;;;\r\nTITLE:Guitar\r\nORG:ALPHA Crew/);
  assert.match(cards[3], /FN:ALPHA Pat Promoter\r\nN:Pat Promoter;ALPHA;;;\r\nTITLE:Promoter\r\nTEL;TYPE=CELL:555-0101\r\nEMAIL:pat@alpha.example.test\r\nNOTE:Books Fridays\\; pays cash\\, net 30/);
  assert.ok(!/Out of Time|BRAVO|SHARED|Jim/.test(vcf.text));
  await s.ctx.close();
});

test('PC7 a device that cannot send files shows only Download choices', async () => {
  await resetData();
  const s = await exportPage('PC7', { canShareFiles: false });
  await openApp(s.page, q(ALPHA, USERS.a1), server.origin);
  await payScreen(s.page);
  await openPayExport(s.page);
  const pay = await sheetRows(s.page);
  assert.deepEqual(pay.rows.map((r) => r[0]), ['save:txt', 'save:csv']);
  assert.ok(!/Send a file/i.test(pay.text));
  await s.page.evaluate(() => document.getElementById('share-chooser-overlay').remove());
  await openContactsExport(s.page);
  assert.deepEqual((await sheetRows(s.page)).rows.map((r) => r[0]), ['save:vcf']);
  await s.ctx.close();
});

// ── Legacy (r968) mode ─────────────────────────────────────────────────────
test('PL1 legacy mode: shared pay and contacts as r968, with the $10.05 fix and the 6-member split', async () => {
  await resetData([[`pay/1700000000009`, { id: 1700000000009, date: THIS_YEAR + '-11-25', venue: 'Legacy Hall', gross: 100.10, exp: 90.05 }]]);
  const s = await exportPage('PL1');
  await openApp(s.page, '', server.origin);
  const p = await payScreen(s.page);
  assert.equal(p.size, '2 payouts');   // PAY-REWORK: this year's payouts (the shared log has two), not "/ N members" (PAY-YOURCUT-LABEL)
  assert.ok(p.rows.some((r) => /Legacy Hall .*\$10\.05 You: \$1\.68/.test(r)), JSON.stringify(p.rows));
  const top = await s.page.evaluate(() => Object.assign({}, window.__fsTop));
  assert.ok(top.pay && top.contacts, 'legacy reads the shared collections');
  await openPayExport(s.page);
  const sheet = await sheetRows(s.page);
  assert.match(sheet.text, /Send to Band Chat/, 'legacy keeps the in-app chat options');
  await s.page.locator('#share-chooser-overlay [data-export="save:txt"]').click();
  await waitFiles(s, 1);
  assert.equal(s.files[0].name, 'OOT-PayLog.txt');
  assert.match(s.files[0].text, /^Out of Time — pay log\n\n/);
  assert.match(s.files[0].text, /Net: \$10\.05/);
  await s.ctx.close();
});

test('PC8 private-band pages made no production or push calls, and no page errors', () => {
  assertCleanRun();
});
