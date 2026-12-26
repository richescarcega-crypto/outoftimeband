// Browser story RED-BUTTONS (the bandleader, Dec 12: "red is only for delete, remove, cancel and danger"). He saw a red
// Send on the flyer's "Send flyer to … band chat?" confirm. The cause was the shared confirm (appConfirm): its OK
// button kept the red glow from its first (Delete) style in the page, and the sheet rule that paints a destructive OK
// red matched that glow, so every go-ahead confirm (Send, Confirm rehearsal, Post in band chat, Save changes, Fill
// practice band, Sign out, Reload, OK …) was drawn red.
//
// This walks the band's flows from nothing and, at every screen, sheet and confirm, reads every visible button's
// background, border and text colour. A red one (hue 340°–20°, saturation over 40%) must be a delete / remove /
// cancel / decline / discard / danger action; every other button takes the gold primary or the standard secondary.
// Dark and light, at Galaxy size.
//
// The whole task, from nothing: Pat signs up and starts a band (no seeded users, roles or records), fills the practice
// band from Home ⋮, adds a gig and a rehearsal from the Calendar, saves a flyer, adds a contact, proposes a rehearsal,
// suggests a song, logs gig pay; Sam joins with an invitation and asks to be paid back; Ed, from the original app, joins
// and says it is him; then Pat opens every share, send, confirm and form a person would (Confirm it's Ed, Approve…).
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for staging; emulator accounts; a fictional band;
//   - Home ⋮ → Fill practice band is reached with the staging `samples=1` flag (then tapped as a person would);
//   - light mode is chosen through the app's saved preference (localStorage darkMode=0) before a reload, instead of
//     tapping Display mode → Light;
//   - colours are read in the page with page.evaluate (getComputedStyle);
//   - SEEDED: Ed Brooks's roster entry, as the band's copy from the original app writes it (no copy runs here), so
//     Pat can invite him from Musicians from the original app, Ed can say it is him, and Pat can confirm it;
//   - the invitation links are handed from Pat's phone to Sam's and Ed's by the test;
//   - YouTube is blocked in the test build: the suggested song is a pasted link (no search).
// Env: OOT_RED_SHOTS=<dir> saves a screenshot of each screen walked; OOT_RED_AUDIT=1 lists every red button found
// (to OOT_RED_OUT, JSON) instead of failing, for the audit; OOT_RED_BEFORE_HTML=<file> serves that index.html instead.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, seed } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys, homeMenuItem, openProposalsMenu, shareFromCard } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Harbor Street Practice';
const SHOTS = process.env.OOT_RED_SHOTS || '';
const AUDIT = process.env.OOT_RED_AUDIT === '1';

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  // Audit only: OOT_RED_BEFORE_HTML serves an earlier index.html (the before screenshots).
  const sourceHtml = process.env.OOT_RED_BEFORE_HTML ? fs.readFileSync(process.env.OOT_RED_BEFORE_HTML, 'utf8') : undefined;
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port, sourceHtml });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => {
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
});

const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };

// Alerts, not actions: the Home "Needs my attention" card is drawn in the alert red on purpose (it says something
// needs the leader; the item it opens has its own buttons). Not a go-ahead button, so not judged by its label.
export const ALERTS = new Set(['oot-home-notices']);
// A red button's label must say it removes, stops or turns something down.
export const DANGER = /\b(delete|remove|cancel|decline|discard|withdraw|take down|undo|leave|sign out|clear|reject|unpublish|hide|report|not going|can'?t make it|no|skip|end|stop)\b|^\s*[×✕✖]\s*$/i;

/** Every visible button and link-button with a red background, border or text (SHORTCUT: computed styles via page.evaluate). */
export function redButtons(page) {
  return page.evaluate(() => {
    const rgba = (s) => { const m = String(s).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
    const red = (c) => {
      if (!c || c.a < 0.25) return false;
      const r = c.r / 255, g = c.g / 255, b = c.b / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
      if (d < 0.08) return false;
      const s = d / (1 - Math.abs(2 * l - 1));
      let h = mx === r ? 60 * (((g - b) / d) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4); if (h < 0) h += 360;
      return s > 0.4 && (h >= 340 || h <= 20) && l > 0.15 && l < 0.92;
    };
    const vis = (e) => { const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } return true; };
    const sel = 'button, [role="button"], input[type="button"], input[type="submit"], a.sb, a.cb, a[class*="btn"], a[class*="primary"], a[class*="secondary"], a.onb-link, .sb, .cb';
    const out = [];
    for (const e of new Set(document.querySelectorAll(sel))) {
      if (!vis(e)) continue;
      const c = getComputedStyle(e);
      const bgs = [rgba(c.backgroundColor), ...(c.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(rgba)];
      const border = parseFloat(c.borderTopWidth) > 0 && c.borderTopStyle !== 'none' ? rgba(c.borderTopColor) : null;
      const where = [bgs.some(red) && 'background', red(border) && 'border', red(rgba(c.webkitTextFillColor || c.color)) && 'text'].filter(Boolean);
      if (!where.length) continue;
      const label = ((e.getAttribute('aria-label') || e.innerText || e.value || e.title || '').replace(/\s+/g, ' ').trim()).slice(0, 80);
      out.push({ label, where, bg: c.backgroundColor, border: c.borderTopColor, color: c.color, id: e.id, cls: String(e.className).slice(0, 80) });
    }
    return out;
  });
}

test('RB1: no go-ahead button (Send, Share, Post, Save, Confirm, Add …) is red anywhere a band walks; red is kept for delete, remove, cancel and danger, dark and light', { timeout: 1500000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('RB1-pat', [], null, GALAXY);
  const page = pat.page;
  const found = [];   // { step, mode, label, where, … }
  const walked = [];
  const look = async (step, mode, pg = page) => {
    await pg.waitForTimeout(400);
    const reds = await redButtons(pg);
    for (const r of reds) found.push(Object.assign({ step, mode, danger: DANGER.test(r.label) || ALERTS.has(r.id) }, r));
    walked.push(step + ' (' + mode + ')');
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await pg.screenshot({ path: path.join(SHOTS, step.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() + '-' + mode + '.png') }); }
  };

  // ── Building the band, as a person would; the first confirms are looked at as they come. ──
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.waitForSelector('#app-confirm-ok', { state: 'visible' });
  await look('Fill practice band confirm', 'dark');
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000);
  const gig = plus(7), m = monthsFrom(gig);
  const rDay = gig.getDate() > 20 ? gig.getDate() - 3 : gig.getDate() + 3;
  const rd = new Date(gig); rd.setDate(rDay);
  await J.addGig(page, { months: m, day: gig.getDate(), name: 'Marigold Hall', venue: 'Marigold Hall', city: 'Port Fiction', settime: '8:00' });
  await J.addRehearsal(page, { months: monthsFrom(rd), day: rDay, title: 'Run-through', loc: 'Studio 4', start: '7:00', end: '9:00' });
  await J.closeOverlays(page);
  const day = async (d, months = m) => { await J.openTab(page, 'cal', '#sc-cal .dc'); await J.toMonth(page, months); await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first().click(); };
  const flyer = async () => { await day(gig.getDate()); await page.click('#cal-drawer .r633-flyer-pill'); await page.waitForSelector('#oot-flyer :is(.fly-canvas, .fly-saved-img)'); };
  await flyer(); await look('Flyer editor (new)', 'dark');
  await page.click('#oot-flyer .fly-save'); await waitForToast(page, (t) => t.text === 'Flyer saved'); await page.click('#oot-flyer .fly-close');
  // A contact (Mates → Contacts → + Add contact).
  await J.openTab(page, 'band', '#band-roster-menu-btn'); if (!(await page.locator('#contacts-add-btn button').isVisible())) await page.click('#contacts-pill');
  await page.locator('#contacts-add-btn button').click(); await page.waitForSelector('#contact-modal.on #ct-name');
  await page.fill('#ct-name', 'Lee Lights'); await page.fill('#ct-role', 'Lighting'); await look('Add contact form', 'dark'); await page.click('#contact-save-btn');
  await page.locator('#contacts-list [data-contact-id]', { hasText: 'Lee Lights' }).first().waitFor();
  // A rehearsal proposal (Calendar ⋮ → Rehearsal proposals → + New proposal), two dates, Pat says yes to one.
  await J.openTab(page, 'cal', '#sc-cal .dc'); await openProposalsMenu(page);
  await page.click('#proposals-list .r828-proposal-add-btn'); await page.waitForSelector('#reh-sheet .reh-field-title');
  await page.fill('#reh-sheet .reh-field-title', 'Friday run-through');
  { const pd = new Date(); pd.setDate(pd.getDate() + 10); await page.locator('#reh-sheet .reh-date-row').first().locator('.reh-date').fill(pd.getFullYear() + '-' + String(pd.getMonth() + 1).padStart(2, '0') + '-' + String(pd.getDate()).padStart(2, '0')); }
  await look('New rehearsal proposal form', 'dark');
  await page.click('#reh-sheet .reh-save-proposal'); await waitForToast(page, (t) => t.text.includes('Proposal posted'));
  // A song suggestion from a pasted YouTube link (Songs ⋮ → Suggest a song).
  const suggest = async () => { await J.openTab(page, 'songs', '#songs-menu-btn'); await page.click('#songs-menu-btn'); await page.locator('.ss-sugg').click(); await page.waitForSelector('#oot-sugg .sg-card'); };
  await suggest(); if (await page.locator('#oot-sugg .sg-new').count()) await page.click('#oot-sugg .sg-new');
  await page.waitForSelector('#oot-sugg .sg-find');
  await page.fill('#oot-sugg .sg-find', 'https://youtu.be/HarborSt001');
  await page.click('#oot-sugg .sg-find-go'); await page.waitForSelector('#oot-sugg .sg-preview');
  await page.fill('#oot-sugg .sg-title', 'Harbor Lights'); await page.fill('#oot-sugg .sg-artist', 'The Fictional Four');
  await look('Suggest a song form', 'dark');
  await page.click('#oot-sugg .sg-save'); await page.locator('#oot-sugg .sg-row', { hasText: 'Harbor Lights' }).first().waitFor();
  await page.click('#oot-sugg .sg-close').catch(() => {});
  // Gig pay (Pay → + New pay entry → Split gig pay → Add).
  await J.openTab(page, 'pay', '#sc-pay button.ab');
  await page.click('#sc-pay button.ab'); await page.click('#pay-more .pay-new-split'); await page.waitForSelector('#pf');
  await page.fill('#pv', 'Marigold Hall door'); await page.fill('#pg', '400'); await page.fill('#pe', '0');
  await look('Split gig pay form', 'dark');
  await page.click('#pf button.sb'); await waitForToast(page, (t) => /logged/.test(t.text), 15000);
  await J.closeOverlays(page);
  // Sam joins with an ordinary invitation on his own phone (light mode), and asks to be paid back for a PA cable.
  const sam = await J.phone('RB1-sam', [], `try { localStorage.setItem('darkMode', '0'); } catch (e) {}`, GALAXY);
  const sp = sam.page;
  { const link = await J.inviteLink(page);
    await sp.goto(link); await J.waitOnb(sp, 'invite'); await look('Invitation (joining musician)', 'light', sp);
    await sp.click('#oot-onboard .onb-go-create'); await J.waitOnb(sp, 'create-account'); await J.createAccount(sp, 'Sam Okafor', 'sam@example.test');
    await J.waitOnb(sp, 'join'); await look('Join band (joining musician)', 'light', sp);
    await sp.click('#oot-onboard .onb-join'); await J.waitOnb(sp, 'none'); await J.homeShows(sp, BAND);
    await J.openTab(sp, 'pay', '#sc-pay button.ab'); await sp.click('#sc-pay button.ab');   // + Ask to be paid back (ONLY-LEADER-SPLITS)
    await sp.waitForSelector('#oot-pay-ask .rq-label'); await sp.fill('#oot-pay-ask .rq-label', 'PA cable'); await sp.fill('#oot-pay-ask .rq-amt', '24.99');
    await look('Request reimbursement (musician)', 'light', sp);
    await sp.click('#oot-pay-ask .rq-go'); await waitForToast(sp, (t) => /Sent: PA cable/.test(t.text)); }
  // Ed played with the band in the original app: his roster entry is there (SEEDED, as the band's copy from the original
  // app writes it); Pat invites him from Mates ⋮ → Musicians from the original app; Ed joins and says it is him.
  const B = Object.keys(await listDocs(testEnv, 'bands'))[0];
  await seed(testEnv, [[`bands/${B}/members/r968-2`, { name: 'Ed Brooks', inst: 'Bass', status: 'active', sample: true, r968Id: 2 }]]);   // SEEDED
  await page.reload(); await J.homeShows(page, BAND);
  const original = async () => { await J.openTab(page, 'band', '#band-roster-menu-btn'); await page.click('#band-roster-menu-btn'); await page.locator('#band-roster-action-sheet .rm-r968').click(); await page.waitForSelector('#oot-r968-links .r968-row[data-n="2"]'); };
  const edRow = page.locator('#oot-r968-links .r968-row[data-n="2"]');
  await original(); await edRow.locator('.r968-invite').click(); await edRow.locator('.r968-link').waitFor();
  const edLink = await edRow.locator('.r968-link').inputValue();
  await page.click('#oot-r968-links .r968-close');
  const ed = await J.phone('RB1-ed', [], null, GALAXY);
  const ep = ed.page;
  await ep.goto(edLink); await J.waitOnb(ep, 'invite'); await ep.click('#oot-onboard .onb-go-create'); await J.waitOnb(ep, 'create-account');
  await J.createAccount(ep, 'Ed Brooks', 'ed@example.test'); await J.waitOnb(ep, 'join'); await ep.click('#oot-onboard .onb-join');
  await J.waitOnb(ep, 'r968-claim'); await look('Are you Ed (joining musician)', 'dark', ep);
  await ep.click('#oot-onboard .onb-r968-yes'); await J.waitOnb(ep, 'none');
  await ed.ctx.close(); await sam.ctx.close();

  // ── Every screen, sheet, share, send and confirm, in dark and light. ──
  const menu = (t, ready, btn) => async () => { await J.openTab(page, t, ready); await page.click(btn); await page.waitForSelector('.oot-action-backdrop .oot-action-sheet'); };
  const fromMenu = (t, ready, btn, label) => async () => { await menu(t, ready, btn)(); await page.locator('.oot-action-backdrop .songs-sheet-btn', { hasText: label }).first().click(); };
  const home = (label) => async () => { await J.openTab(page, 'home', '#home-menu-btn'); await page.click('#home-menu-btn'); await (await homeMenuItem(page, label)).click(); };
  const confirmShown = () => page.waitForSelector('#app-confirm-ok', { state: 'visible' });
  const openSetlist = async () => { await J.openTab(page, 'sets', '#sll'); await page.locator('#sll .slc', { hasText: 'Practice Set A' }).first().click(); await page.waitForSelector('#sc-sets button[aria-label="Setlist actions"]'); };
  const payLog = async () => { await J.openPayLog(page); await page.locator('#oot-pay-log #pl .pay-log-row', { hasText: 'Marigold Hall door' }).first().click(); await page.waitForSelector('#oot-pay-split .ps-row'); };
  const proposal = async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await openProposalsMenu(page); await page.waitForSelector('#proposals-list .reh-card'); };
  const STEPS = [
    ['Home', async () => J.openTab(page, 'home', '#home-menu-btn')],
    ['Home menu', menu('home', '#home-menu-btn', '#home-menu-btn')],
    ['Fill practice band confirm', async () => { await home('Fill practice band')(); await confirmShown(); }],
    ['Sign out confirm', async () => { await home('Sign out')(); await confirmShown(); await page.waitForTimeout(400);
      // The bandleader keeps Sign out red (Dec 12): the confirm's OK is the danger red, not gold.
      assert.ok((await redButtons(page)).some((r) => r.id === 'app-confirm-ok' && r.where.includes('background')), 'Sign out confirm OK is red'); }],
    ['Announcements', home('Announcements')],
    ['Send feedback', async () => { await J.openTab(page, 'home', '#home-menu-btn'); await page.click('#home-menu-btn'); const fb = page.locator('#home-menu-popup .oot-fb-entry'); if (await fb.count()) { await fb.first().click(); await page.waitForSelector('#oot-fb .fb-text'); await page.fill('#oot-fb .fb-text', 'Setlist totals would help.'); } }],
    ['Calendar', async () => J.openTab(page, 'cal', '#sc-cal .dc')],
    ['Calendar menu', async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await page.click('#cal-viewbar .cal-more'); }],
    ['Share band schedule', async () => { await J.openTab(page, 'cal', '#sc-cal .dc'); await page.click('#cal-viewbar .cal-more'); await page.click('#cal-more-menu [data-k="share"]'); }],
    ['Gig day drawer', async () => day(gig.getDate())],
    ['Gig details', async () => J.openGig(page, { months: m, day: gig.getDate() })],
    ['Share rehearsal', async () => { await day(rDay, monthsFrom(rd)); await shareFromCard(page, page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Run-through' }).first()); await page.waitForSelector('#oot-schedshare .ss-one, #oot-schedshare'); }],
    ['Rehearsal proposals', proposal],
    ['Proposal vote', async () => { await proposal(); const y = page.locator('#proposals-list .reh-card button', { hasText: /^(✓ )?Yes$/ }).first(); if (await y.count()) await y.click().catch(() => {}); }],
    ['Confirm rehearsal confirm', async () => { await proposal(); await page.locator('#proposals-list .reh-open-status').first().click(); await page.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-card'); await page.locator('#reh-sheet .reh-card [data-reh-action="confirm"]').first().click(); await page.waitForSelector('#reh-sheet .reh-confirm-option'); await page.locator('#reh-sheet .reh-confirm-option').first().click(); await confirmShown(); }],
    ['Saved flyer', flyer],
    ['Share flyer', async () => { await flyer(); await page.click('#oot-flyer .fly-share'); await page.waitForSelector('#oot-flyer-share .fsh-chat'); }],
    ['Send flyer confirm', async () => { await flyer(); await page.click('#oot-flyer .fly-share'); await page.click('#oot-flyer-share .fsh-chat'); await confirmShown(); }],
    ['Songs', async () => J.openTab(page, 'songs', '#songs-menu-btn')],
    ['Songs menu', menu('songs', '#songs-menu-btn', '#songs-menu-btn')],
    ['Song suggestions vote', async () => { await suggest(); await page.locator('#oot-sugg .sg-row', { hasText: 'Harbor Lights' }).first().waitFor(); }],
    ['Accept a song already in Songs confirm', async () => {
      await suggest();
      const row = page.locator('#oot-sugg .sg-row', { hasText: 'Valerie' }).first();
      if (!(await row.count())) {   // the first pass suggests it; the second finds it waiting
      if (await page.locator('#oot-sugg .sg-new').count()) await page.click('#oot-sugg .sg-new');
      await page.fill('#oot-sugg .sg-find', 'https://youtu.be/HarborSt002'); await page.click('#oot-sugg .sg-find-go'); await page.waitForSelector('#oot-sugg .sg-preview');
      await page.fill('#oot-sugg .sg-title', 'Valerie'); await page.fill('#oot-sugg .sg-artist', 'Amy Winehouse'); await page.click('#oot-sugg .sg-save');
      await row.waitFor(); }
      await row.locator('.sg-accept').click(); await confirmShown(); }],
    ['Setlists', async () => J.openTab(page, 'sets', '#sll')],
    ['Setlists menu', menu('sets', '#sll', '#setlists-menu-btn')],
    ['Setlist editor', openSetlist],
    ['Share setlist', async () => { await openSetlist(); await page.click('#sc-sets button[aria-label="Setlist actions"]'); await page.locator('.oot-action-backdrop .songs-sheet-btn', { hasText: 'Share setlist' }).first().click(); await page.waitForSelector('#oot-share-pv'); }],
    ['Chat', async () => J.openTab(page, 'chat', '#chat-threads .chat-thread-row')],
    ['Chat menu', menu('chat', '#chat-threads .chat-thread-row', '#chat-menu-btn')],
    ['Band chat send', async () => { await J.openBandChat(page); await page.fill('#cin', 'See you Friday'); }],
    ['Mates', async () => J.openTab(page, 'band', '#ml')],
    ['Mates menu', menu('band', '#ml', '#band-roster-menu-btn')],
    ['Invite a musician', async () => { await fromMenu('band', '#ml', '#band-roster-menu-btn', 'Invite a musician')(); await page.click('#oot-invite .inv-create'); await page.waitForSelector('#oot-invite .inv-link'); }],
    ['Share contacts', fromMenu('band', '#ml', '#band-roster-menu-btn', 'Share contacts')],
    ['Pay', async () => J.openTab(page, 'pay', '#sc-pay button.ab')],
    ['Pay menu', async () => { await J.openTab(page, 'pay', '#pay-menu-btn'); await page.click('#pay-menu-btn'); }],
    ['New pay entry', async () => { await J.openTab(page, 'pay', '#sc-pay button.ab'); await page.click('#sc-pay button.ab'); }],
    ['Request reimbursement', async () => { await J.openTab(page, 'pay', '#sc-pay button.ab'); await page.click('#sc-pay button.ab'); await page.click('#pay-more .pm-ask-btn'); await page.waitForSelector('#oot-pay-ask .rq-label'); await page.fill('#oot-pay-ask .rq-label', 'PA cable'); await page.fill('#oot-pay-ask .rq-amt', '24.99'); }],
    ['Pay log payout', payLog],
    ['Approve reimbursement', async () => { await J.openTab(page, 'home', '#home-menu-btn'); await page.waitForSelector('#oot-band-bar .bb-bell'); await page.click('#oot-band-bar .bb-bell'); await page.locator('#oot-notice-sheet .ns-pay', { hasText: 'PA cable' }).first().click(); await page.waitForSelector('#oot-pay-req .rq-next'); }],
    ['Musicians from the original app', async () => { await original(); await edRow.locator('.r968-confirm').waitFor({ timeout: 15000 }); }],
    ['Confirm it is Ed confirm', async () => { await original(); await edRow.locator('.r968-confirm').click(); await confirmShown(); }],
    ['Mark paid', async () => { await payLog(); await page.locator('#oot-pay-split .ps-row .ps-mark').first().click(); await page.waitForSelector('#oot-pay-mark .pm-go'); }],
  ];
  const failed = [];
  for (const mode of ['dark', 'light']) {
    await page.evaluate((l) => { try { localStorage.setItem('darkMode', l ? '0' : '1'); } catch (e) {} }, mode === 'light');
    for (const [name, open] of STEPS) {
      await page.reload(); await J.homeShows(page, BAND);
      try { await open(); } catch (e) { failed.push(name + ' (' + mode + '): ' + e.message.split('\n')[0]); if (!AUDIT) throw e; continue; }
      await look(name, mode);
      // Leave a confirm with Cancel, as a person who only looked would.
      if (await page.locator('#app-confirm-cancel').isVisible().catch(() => false)) await page.click('#app-confirm-cancel');
    }
  }
  const bad = found.filter((f) => !f.danger);
  if (AUDIT) {
    const out = { walked, failed, red: found };
    if (process.env.OOT_RED_OUT) fs.writeFileSync(process.env.OOT_RED_OUT, JSON.stringify(out, null, 1));
    console.log('RED-AUDIT', JSON.stringify({ walked: walked.length, failed, bad: bad.map((f) => [f.step, f.mode, f.label, f.where.join('+'), f.bg, f.color]) }, null, 1));
    return;
  }
  assert.ok(walked.length >= STEPS.length * 2, 'every screen was walked: ' + walked.length);
  // The flows the bandleader named: the flyer's Send is not red (it was), in dark and light.
  for (const mode of ['dark', 'light']) assert.ok(walked.includes('Send flyer confirm (' + mode + ')'), 'the flyer Send confirm was looked at (' + mode + ')');
  assert.deepEqual(bad.map((f) => f.step + ' (' + f.mode + '): "' + f.label + '" ' + f.where.join('+') + ' ' + f.bg + ' / ' + f.color), [], 'no go-ahead button is red');
  // A destructive confirm keeps its red (the danger colour still means danger).
  await page.reload(); await J.homeShows(page, BAND);   // the last step left Mark paid open
  await J.openTab(page, 'pay', '#sc-pay button.ab'); await payLog();
  await page.click('#oot-pay-split .ps-remove'); await confirmShown(); await page.waitForTimeout(400);   // the confirm fades in
  const del = (await redButtons(page)).filter((r) => r.id === 'app-confirm-ok');
  assert.equal(del.length, 1, 'Remove this payout? keeps its red Remove');
  assert.ok(DANGER.test(del[0].label), 'the red OK says Remove: ' + del[0].label);
  await page.click('#app-confirm-cancel');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close();
});
