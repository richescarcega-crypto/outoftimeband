// AUDIT DEC 25 (independent look-and-feel walk): the lesson band's Harbor Street Band, lived in, photographed at phone
// size (390 x 844) in dark and light, as the owner (Pat) and a musician (Sam), on every tab and the screens added on
// Dec 24–25 (Help's one search, Find anything, the gig offer, Invite a musician's follow-up rows, Stage mode). Then the
// Home stress state: every Home notice a private band can show at once, including Dec 25's gig offer and invitation
// reminder, measured (overlaps, cut-off text, items under the tab bar, how far Home scrolls).
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - the lesson band's own shortcuts (lesson-band.mjs: emulator accounts, seedHistory's admin-written past, join order,
//     invitation links handed between phones, pictures through setInputFiles);
//   - the phones run on the lesson band's film clock (clockScript); two invitations are marked "sent 5 days ago" by
//     rewriting their createdAt with admin access (so Home shows the not-accepted reminder);
//   - light mode switched with the app's own toggleDarkMode through page.evaluate; boxes measured with page.evaluate.
// Run (private ports): npx firebase emulators:exec --config <cfg> --only firestore,auth --project demo-oot-workspace \
//   "node browser/audit-dec25-walk.mjs <outdir>"
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openHomeMenu, openInvite } from './journeys.mjs';
import { lessonBand, D, CLOCK, CLOCK_MS } from './lesson-band.mjs';
import { clockScript } from './tutorial-kit.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const ONLY = process.env.AUDIT_ONLY || '';   // 'calm' or 'stress' to run one half
if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);
await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, timezoneId: 'America/Chicago', locale: 'en-US' };
const BAND = 'Harbor Street Band';
const step = (m) => console.log('· ' + m);
const report = {};
process.on('exit', () => { try { fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1)); } catch (e) {} });   // kept even if a step fails

const pat = await J.phone('AUD-pat', [], clockScript(CLOCK), CTX);
const sam = await J.phone('AUD-sam', [], clockScript(CLOCK), CTX);
const p = pat.page, s = sam.page;
for (const pg of [p, s]) pg.on('dialog', (d) => d.dismiss().catch(() => {}));
step('the lesson band (Harbor Street) on the film clock (Thu Dec 10 2026, 6:20 PM Chicago)');
const { bands } = await lessonBand(J, testEnv, { pat, sam }, { trio: false });

async function theme(page, mode) { await page.evaluate((dark) => { if (!!isDarkMode !== dark) toggleDarkMode(); }, mode === 'dark'); await page.waitForTimeout(400); }
async function shot(page, name, full = false) { await page.waitForTimeout(700); await page.screenshot({ path: path.join(OUT, name + '.png'), fullPage: full }); }
async function closeAll(page) {
  for (const x of ['#oot-find .fnd-close', '#oot-help .hlp-close', '#reh-sheet .reh-sheet-close', '#reh-sheet [aria-label="Close"]']) if (await page.locator(x).count()) await page.locator(x).first().click().catch(() => {});
  await J.closeOverlays(page).catch(() => {});
}

/** Clipped text, overflow past the right edge, and text under 12 px on whatever is on screen now. */
async function lint(page) {
  return page.evaluate(() => {
    const vis = (e) => { const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 && r.width > 1 && r.height > 1 && r.bottom > 0 && r.top < innerHeight; };
    const cut = [], wide = [], tiny = [];
    document.querySelectorAll('body *').forEach((c) => {
      if (!vis(c)) return;
      const own = [...c.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const r = c.getBoundingClientRect();
      if (own && r.right > innerWidth + 1 && getComputedStyle(c).position !== 'fixed') wide.push(c.textContent.trim().slice(0, 40) + ' → ' + Math.round(r.right));
      if (!own) return;
      const cs = getComputedStyle(c);
      if (c.scrollWidth > c.clientWidth + 1 && cs.textOverflow !== 'ellipsis' && /hidden|clip/.test(cs.overflowX)) cut.push(c.textContent.trim().slice(0, 40));
      if (parseFloat(cs.fontSize) < 12) tiny.push(Math.round(parseFloat(cs.fontSize) * 10) / 10 + 'px "' + c.textContent.trim().slice(0, 30) + '"');
    });
    return { cut: [...new Set(cut)].slice(0, 12), wide: [...new Set(wide)].slice(0, 12), tiny: [...new Set(tiny)].slice(0, 12) };
  });
}

const TABS = [['home', '#home-menu-btn'], ['cal', '#sc-cal .dc'], ['songs', '#songs-menu-btn:visible, #song-search-filter-btn:visible'], ['sets', '#sc-sets'], ['chat', '#chat-threads .chat-band-row'], ['band', '#band-roster-menu-btn'], ['pay', '#sc-pay']];

if (ONLY !== 'stress') {
  for (const [who, page] of [['pat', p], ['sam', s]]) {
    for (const mode of ['dark', 'light']) {
      await theme(page, mode);
      for (const [tab, ready] of TABS) {
        step(`${who} ${mode} ${tab}`);
        try { await J.openTab(page, tab, ready); } catch (e) { console.log('  (tab ' + tab + ' not opened: ' + e.message + ')'); continue; }
        await page.evaluate(() => { const sc = document.querySelector('.scr.on, [id^="sc-"].on'); if (sc) sc.scrollTop = 0; window.scrollTo(0, 0); });
        await shot(page, `${who}-${mode}-${tab}`);
        report[`${who}-${mode}-${tab}`] = await lint(page);
      }
      // Home ⋮ (Find anything at the top), Help and its one search, Find "stage".
      await J.openTab(page, 'home', '#home-menu-btn');
      await openHomeMenu(page);
      await shot(page, `${who}-${mode}-home-menu`);
      report[`${who}-${mode}-home-menu`] = await lint(page);
      await page.locator('#home-menu-popup button', { hasText: 'Help & tutorials' }).click();
      await page.waitForSelector('#oot-help .hlp-overview');
      await shot(page, `${who}-${mode}-help`);
      report[`${who}-${mode}-help`] = await lint(page);
      report[`${who}-help-inputs`] = await page.locator('#oot-help input').count();
      await page.fill('#oot-help #hlp-find-input', 'stage');
      await page.waitForTimeout(800);
      await shot(page, `${who}-${mode}-help-search-stage`);
      report[`${who}-${mode}-help-search-stage`] = await lint(page);
      await closeAll(page);
      await J.openTab(page, 'home', '#home-menu-btn');
      await openHomeMenu(page);
      await page.locator('#home-action-sheet .oot-find-entry').click();
      await page.waitForSelector('#oot-find #fnd-input');
      await page.fill('#oot-find #fnd-input', 'stage');
      await page.waitForTimeout(800);
      await shot(page, `${who}-${mode}-find-stage`);
      report[`${who}-${mode}-find-stage`] = await lint(page);
      await closeAll(page);
    }
  }
  // Stage mode, through Find's Take me there (Sam, dark), and Invite a musician (Pat, both modes).
  step('Sam: Stage mode via Find');
  await theme(s, 'dark');
  await J.openTab(s, 'home', '#home-menu-btn'); await openHomeMenu(s);
  await s.locator('#home-action-sheet .oot-find-entry').click();
  await s.fill('#oot-find #fnd-input', 'stage');
  const go = s.locator('#oot-find .fnd-res:not(.fnd-lo)', { has: s.locator('.fnd-name', { hasText: /^Stage mode$/ }) }).locator('.fnd-go');
  if (await go.count()) {
    await go.click();
    await s.waitForTimeout(2500);
    await shot(s, 'sam-dark-stage-mode');
    report['sam-dark-stage-mode'] = await lint(s);
    await theme(s, 'light'); await shot(s, 'sam-light-stage-mode');
    await s.keyboard.press('Escape'); await s.waitForTimeout(600);
  } else console.log('  (no Take me there for Stage mode)');
  await closeAll(s);
}

if (ONLY !== 'calm') {
  step('stress: two invitations, then marked as sent 5 days ago (SHORTCUT: createdAt rewritten with admin access)');
  for (const who of ['Riley (vocals)', 'Zeke (trumpet)']) {
    await J.openTab(p, 'band', '#band-roster-menu-btn');
    await openInvite(p);
    await p.waitForSelector('#oot-invite .inv-create');
    await p.fill('#oot-invite .inv-for', who);
    await p.click('#oot-invite .inv-create');
    await p.waitForSelector('#oot-invite .inv-link');
    await p.click('#oot-invite .inv-close');
  }
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const snap = await db.collection('bands/' + bands.harbor + '/invites').get();
    for (const d of snap.docs) if (d.data().status === 'active') await d.ref.update({ createdAt: CLOCK_MS - 5 * 864e5 });
  });
  step('stress: a gig offer, a rehearsal proposal, an announcement, song suggestions');
  const off = D(16);   // Sat, Dec 26: nothing on the band's calendar that day (as GO and TUT-OFFER use)
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await J.toMonth(p, off.months);
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + off.day + '$') }) }).first().click();
  await p.waitForSelector('#evm.on');
  await p.locator('#evm button[data-type="gigoffer"]').click();
  await p.waitForSelector('#reh-sheet .gof-form');
  await p.fill('#reh-sheet .gof-f-venue', 'Elks Lodge');
  await p.fill('#reh-sheet .gof-f-city', 'Harbor City');
  await p.fill('#reh-sheet .gof-f-settime', '20:00');
  await p.fill('#reh-sheet .gof-f-fee', '600');
  for (const mode of ['dark', 'light']) { await theme(p, mode); await shot(p, `pat-${mode}-gigoffer-form`); }
  report['pat-gigoffer-form'] = await lint(p);
  await p.click('#reh-sheet .gof-send');
  await p.waitForSelector('#reh-sheet .gof-status .gof-card', { timeout: 15000 });
  await shot(p, 'pat-light-gigoffer-sent');
  await closeAll(p);
    await J.openTab(p, 'cal', '#calendar-hero');
  await p.click('#cal-viewbar .cal-more');
  await p.locator('#cal-more-menu [data-k="proposals"]').click(); await p.locator('#proposals-list .r828-proposal-add-btn').click();   // CAL-MENU-ONE-ROW: + New proposal tops the list
  await p.waitForSelector('#reh-sheet .reh-field-title');
  await p.fill('#reh-sheet .reh-field-title', 'New Year\'s Eve prep');
  await p.fill('#reh-sheet .reh-field-location', 'The Garage');
  const rows = p.locator('#reh-sheet .reh-date-row');
  for (const [i, d] of [[0, D(4).ymd], [1, D(6).ymd]]) {
    if (i === 1) { await p.click('#reh-sheet .reh-add-date'); await rows.nth(1).waitFor(); }
    await rows.nth(i).locator('.reh-date').fill(d);
    await rows.nth(i).locator('.reh-startTime').fill('19:00');
    await rows.nth(i).locator('.reh-endTime').fill('21:00');
  }
  await p.click('#reh-sheet .reh-save-proposal');
  await waitForToast(p, (t) => t.text === 'Proposal posted').catch(() => {});
  await closeAll(p);
  const suggest = async (pg, title, artist) => {
    await J.openTab(pg, 'songs', '#songs-menu-btn'); await pg.click('#songs-menu-btn'); await pg.click('.ss-suggest');
    await pg.fill('#oot-sugg .sg-title', title); await pg.fill('#oot-sugg .sg-artist', artist);
    await pg.click('#oot-sugg .sg-save'); await pg.waitForTimeout(800); await pg.click('#oot-sugg .sg-close');
  };
  await suggest(p, 'Night Market', 'Fictional Fridays');
  await suggest(s, 'Harbor Lights', 'The Fictional Tides');
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.locator('#home-menu-popup button:visible', { hasText: 'Announcements' }).click();
  await p.click('#oot-ann .ann-composer summary');
  await p.fill('#oot-ann .ann-new', 'Pier Street Social: black shirts, and bring the horn charts. Parking is behind the club.');
  await p.click('#oot-ann .ann-post');
  await p.waitForSelector('#oot-ann .ann-row');
  await p.click('#oot-ann .ann-close');

  const ITEMS = { announce: '#announce-card', logo: '#oot-home-logo', proposalCue: '#home-proposal-micro-cue', suggestion: '#home-suggestion-notice',
    leaver: '#home-leaver-notice', twin: '#oot-twin', calStale: '#oot-cal-stale', notices: '#oot-home-notices', photo: '#oot-home-photo', needs: '#oot-home-needs',
    newHere: '#oot-newhere', offer: '#home-gigoffer', tabs: '#tb' };
  for (const [who, page] of [['sam', s], ['pat', p]]) {
    await page.reload();
    await J.homeShows(page, BAND);
    await J.openTab(page, 'home', '#home-menu-btn');
    await page.waitForTimeout(4000);
    for (const mode of ['dark', 'light']) {
      await theme(page, mode);
      await page.evaluate(() => { const sc = document.getElementById('sc-home'); if (sc) sc.scrollTop = 0; });
      await shot(page, `stress-${who}-${mode}`);
      await shot(page, `stress-${who}-${mode}-full`, true);
      report[`stress-${who}-${mode}`] = await page.evaluate((ITEMS) => {
        const vis = (e) => { if (!e) return false; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 1 && r.height > 1; };
        const out = {};
        for (const [k, sel] of Object.entries(ITEMS)) { const e = document.querySelector(sel); if (!vis(e)) continue; const r = e.getBoundingClientRect(); out[k] = { t: Math.round(r.top), b: Math.round(r.bottom), text: (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140) }; }
        const sc = document.getElementById('sc-home');
        const notices = [...document.querySelectorAll('#oot-home-notices > *')].filter(vis).map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90));
        return { items: out, notices, scrolls: sc ? sc.scrollHeight - sc.clientHeight : null, homeHeight: sc ? sc.scrollHeight : null };
      }, ITEMS);
      report[`stress-${who}-${mode}`].lint = await lint(page);
      // The red counts' figure colour (the light NEEDS YOU count was a blank red dot before 'Home: the red count keeps its white figure').
      report[`stress-${who}-${mode}`].countFill = await page.evaluate(() => [...document.querySelectorAll('#sc-home .oot-count')].map((c) => getComputedStyle(c).webkitTextFillColor));
    }
  }
  // The sheets the notices open: Sam's gig offer, Pat's invitations.
  step('stress: Sam opens the gig offer; Pat opens the invitations');
  await theme(s, 'dark');
  const offerCard = s.locator('#home-gigoffer .gof-open, #home-gigoffer .gof-what').first();
  if (await offerCard.count()) { await offerCard.click().catch(() => {}); await s.waitForTimeout(1500); await shot(s, 'stress-sam-dark-gigoffer-sheet'); report['sam-gigoffer-sheet'] = await lint(s); await closeAll(s); }
  await theme(p, 'dark');
  await J.openTab(p, 'band', '#band-roster-menu-btn'); await openInvite(p);
  await p.waitForTimeout(1200);
  await shot(p, 'stress-pat-dark-invite-sheet'); await shot(p, 'stress-pat-dark-invite-sheet-full', true);
  report['pat-invite-sheet'] = await lint(p);
  await theme(p, 'light'); await shot(p, 'stress-pat-light-invite-sheet');
  await closeAll(p);
}
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, null, 1).slice(0, 6000));
await browser.close(); await server.close(); await testEnv.cleanup();
