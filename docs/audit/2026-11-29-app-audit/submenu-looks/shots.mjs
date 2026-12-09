// Sheet ("sub-menu") looks: mockups for the bandleader's note of Dec 9 ("my eyes don't know where to be drawn…
// a lighter blue… the text should be one color, the headings of the fields the same color across").
// Builds a fictional band through the app's own screens, then opens each sheet in sheets.mjs and screenshots it at
// 390 px wide, deviceScaleFactor 2: the current look ("today") and each concept (sheet-system.css + one direction's
// tokens), plus a contrast reading of every title, label, value and button in the sheet (contrast-sheet.mjs) and the
// one-colour check (how many different computed colours the field labels have).
// Run inside the emulators, from workspace-proof:
//   npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace \
//     "node ../docs/audit/2026-11-29-app-audit/submenu-looks/shots.mjs <out-dir> [concept,concept] [sheet,sheet]"
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright;
//   - `samples=1` stands for the staging build's flag that offers Home ⋮ → Fill practice band (fictional songs,
//     setlists and three "Sample" mates); the bandleader taps it like a person would;
//   - light mode is set through the app's saved preference (localStorage darkMode=0) before the page loads;
//   - each concept's CSS is injected with page.addStyleTag (mockups: nothing is merged into the app);
//   - Google Fonts (which the app already loads) are let through so the mockups use the app's real typefaces;
//   - toasts are hidden; contrast and label colours are read with page.evaluate (contrast-sheet.mjs).
// Nothing is seeded: the band, the gig, the rehearsal and the practice songs are all made through the app's screens.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WP = path.resolve(HERE, '../../../../workspace-proof/browser');
const { startTestAppServer } = await import(path.join(WP, 'test-app-server.mjs'));
const { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } = await import(path.join(WP, 'emulator-helpers.mjs'));
const { configureHarness, waitForToast } = await import(path.join(WP, 'app-page.mjs'));
const { journeys, homeMenuItem } = await import(path.join(WP, 'journeys.mjs'));
const { sheets, BAND, openSong, openDay } = await import(path.join(HERE, 'sheets.mjs'));
const { sheetContrast } = await import(path.join(HERE, 'contrast-sheet.mjs'));
const require = createRequire(path.join(WP, 'x.js'));
const { chromium } = require('playwright');

const OUT = path.resolve(process.argv[2] || 'submenu-looks-shots');
const ONLY = (process.argv[3] || '').split(',').filter(Boolean);
const ONLY_SHEETS = (process.argv[4] || '').split(',').filter(Boolean);
const MODES = (process.env.MODES || 'dark,light').split(',');
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
// The three directions. The recommended one (stage-blue) is also shot in light mode.
const CONCEPTS = ['today', 'stage-blue', 'night-set', 'daylight'].filter((c) => !ONLY.length || ONLY.includes(c));
const LIGHT = ['today', 'stage-blue'];

if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
fs.mkdirSync(OUT, { recursive: true });
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);

/** A day `n` days from today, as { months: 0|1, day } (rolls into next month at the month's end). */
function dayFromToday(n) {
  const t = new Date(), d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + n);
  return { months: (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth(), day: d.getDate() };
}
/** Two readings of one sheet (top, and scrolled down): every row of both, groups recomputed. */
function merge(a, b) {
  const rows = a.rows.concat(b.rows), groups = {};
  for (const r of rows) {
    const g = groups[r.group] || (groups[r.group] = { n: 0, min: Infinity, need: r.need, fails: [], colors: {} });
    g.n++; g.min = Math.min(g.min, r.ratio); g.need = Math.min(g.need, r.need); g.colors[r.color] = 1;
    if (!r.pass && !g.fails.includes(r.text + ' ' + r.ratio + '/' + r.need)) g.fails.push(r.text + ' ' + r.ratio + '/' + r.need);
  }
  for (const g of Object.values(groups)) g.colors = Object.keys(g.colors);
  return { groups, labelColors: [...new Set(a.labelColors.concat(b.labelColors))], rows };
}
// A rerun of some looks or sheets into the same folder keeps the other readings (the summary covers them all).
const report = fs.existsSync(path.join(OUT, 'contrast.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'contrast.json'), 'utf8')) : {};
try {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const lead = await J.phone('SM-lead', [], null, CTX);
  await lead.ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.continue());
  const page = lead.page;
  page.setDefaultTimeout(10000);
  await J.startBand(lead, 'Dale Fiction', 'dale@example.test', BAND);
  // Home ⋮ → Fill practice band (offered on the staging build; `samples=1` stands for that build's flag).
  await page.goto(J.appUrl() + '&samples=1'); await J.homeShows(page, BAND);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await (await homeMenuItem(page, 'Fill practice band')).click();
  await page.click('#app-confirm-ok');
  page.on('pageerror', (e) => console.log('pageerror', String(e.message).slice(0, 200)));
  try { await waitForToast(page, (t) => t.text.startsWith('Practice band filled'), 90000); }
  catch (e) { await page.screenshot({ path: path.join(OUT, 'fail-fill.png') }); throw e; }
  // A gig with every field filled, and a rehearsal with its notes left empty (the "—" boxes he pointed at).
  const G = dayFromToday(2), R = dayFromToday(4), E = dayFromToday(6);
  await J.addGig(page, { ...G, name: 'Harbor Lights Night', venue: 'Pier Street Hall', street: '1200 Ocean Ave.', city: 'Seaside Bay', loadin: '5:30 PM', sc: '6:45 PM', settime: '8:00 PM', notes: 'Black shirts. Bring the spare snare.' });
  await J.addRehearsal(page, { ...R, title: 'Rehearsal', loc: "Dana's garage", start: '7:00 PM', end: '9:00 PM' });
  // The rehearsal gets a song (Song details → + Add to rehearsal… → Add) and a calendar file (Rehearsal Details →
  // Download calendar file), so its sheet shows the song link and the "last downloaded" status he saw.
  const D = { gig: G, reh: R, empty: E, gigName: 'Harbor Lights Night', rehName: 'Rehearsal', song: 'Billie Jean', song2: 'Valerie', mate: 'Sample Jordan' };
  await openSong(J, page, 'Proud Mary');
  await page.click('#song-info-modal .sd-add-reh');
  await page.waitForSelector('#oot-song-pick .sp-add');
  await page.click('#oot-song-pick .sp-add');
  await waitForToast(page, (t) => /^Added to /.test(t.text));
  await page.locator('#song-info-modal.on [aria-label="Close song details"]').click();
  await openDay(J, page, R, 'Rehearsal');
  await page.click('#gig-detail-modal .oot-cal-add');
  await page.waitForTimeout(1200);
  await J.closeOverlays(page);
  const SHEETS = sheets(J, D).filter((s) => !ONLY_SHEETS.length || ONLY_SHEETS.includes(s.key));
  console.log('band ready');

  for (const mode of MODES) {
    await lead.ctx.addInitScript((m) => { try { localStorage.setItem('darkMode', m === 'light' ? '0' : '1'); } catch (e) {} }, mode);
    for (const c of CONCEPTS) {
      if (mode === 'light' && !LIGHT.includes(c)) continue;
      for (const s of SHEETS) {
        const tag = `${mode}-${c}-${s.key}`;
        try {
          await page.goto(J.appUrl()); await J.homeShows(page, BAND);
          if (c !== 'today') {
            await page.addStyleTag({ path: path.join(HERE, 'tokens-' + c + '.css') });
            await page.addStyleTag({ path: path.join(HERE, 'sheet-system.css') });
          }
          await s.open(page);
          // Mockup shortcut (page.evaluate): mark the empty "—" values so the concepts can draw them as "Not set".
          // In the app this is one class added where the value is rendered (_r366FieldHtml, the show view, .sd-fact).
          if (c !== 'today') await page.evaluate(() => { document.querySelectorAll('div, b, span').forEach((el) => { if (el.children.length === 0 && /^\s*[—–]\s*$/.test(el.textContent)) el.setAttribute('data-empty', '1'); }); });
          await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
          await page.evaluate(() => document.fonts.ready);
          await page.waitForTimeout(700);
          await page.screenshot({ path: path.join(OUT, tag + '.png') });
          const top = await sheetContrast(page, s.sel);
          // A second picture further down the long sheets (the owner scrolled these on his phone).
          const scrolled = await page.evaluate((sel) => {
            const root = document.querySelector(sel); if (!root) return false;
            const sc = [root, ...root.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 120 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
            if (!sc) return false; sc.scrollTop = Math.min(sc.scrollHeight, sc.clientHeight * 0.75); return true;
          }, s.sel);
          if (scrolled) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, tag + '-2.png') }); }
          report[tag] = scrolled ? merge(top, await sheetContrast(page, s.sel)) : top;
          if (process.env.SNAPSHOT && c === 'today' && mode === 'dark') {
            const html = await page.evaluate(() => { const d = document.documentElement.cloneNode(true); d.querySelectorAll('script').forEach((x) => x.remove()); return '<!doctype html>' + d.outerHTML; });
            fs.writeFileSync(path.join(OUT, `static-${s.key}.html`), html.replace('<head>', '<head><base href="' + process.env.SNAPSHOT + '">'));
          }
          console.log('shot', tag, JSON.stringify(Object.fromEntries(Object.entries(report[tag].groups).map(([k, v]) => [k, v.min]))), 'labels:', report[tag].labelColors.length);
        } catch (e) { console.log('FAILED', tag, String(e.message).split('\n')[0]); report[tag] = { error: String(e.message).split('\n')[0] }; await page.screenshot({ path: path.join(OUT, 'fail-' + tag + '.png') }).catch(() => {}); }
      }
    }
  }
  fs.writeFileSync(path.join(OUT, 'contrast.json'), JSON.stringify(report, null, 1));
  // Summary per look: the lowest ratio in each role across all sheets, what fails, and how many different colours
  // the field labels (and titles, values) are drawn in across every sheet.
  const summary = {};
  for (const [tag, r] of Object.entries(report)) {
    if (!r.groups) continue;
    const look = tag.replace(/-(gig-details|rehearsal-details|song-editor|show-view|edit-gig|add-event|details-menu|add-to-rehearsal|member-contact|suggest-song)$/, '');
    const S = summary[look] || (summary[look] = { groups: {}, labelColors: {}, fails: [] });
    for (const [g, v] of Object.entries(r.groups)) {
      const G = S.groups[g] || (S.groups[g] = { min: Infinity, need: v.need, colors: {} });
      G.min = Math.min(G.min, v.min); G.need = Math.min(G.need, v.need); for (const c of v.colors) G.colors[c] = 1;
      for (const f of v.fails) S.fails.push(tag.slice(look.length + 1) + ' · ' + g + ' · ' + f);
    }
    for (const c of r.labelColors) S.labelColors[c] = 1;
  }
  for (const S of Object.values(summary)) {
    S.labelColors = Object.keys(S.labelColors);
    for (const G of Object.values(S.groups)) G.colors = Object.keys(G.colors).length;
  }
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify(summary, null, 1));
  for (const [k, S] of Object.entries(summary)) console.log('SUMMARY', k, 'label colours:', S.labelColors.length, 'fails:', S.fails.length, JSON.stringify(Object.fromEntries(Object.entries(S.groups).map(([g, v]) => [g, v.min + '/' + v.need + ' c' + v.colors]))));
} finally {
  await browser.close(); await server.close(); await testEnv.cleanup();
}
