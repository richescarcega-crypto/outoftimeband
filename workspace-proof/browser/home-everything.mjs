// HOME-EVERYTHING (Dec 12, the bandleader: "deploy all notices that can appear on the home screen… let's see if it's
// overwhelmed… whether things overlap or whether they're misaligned"). Every Home item a private band can show, turned
// on at once through the app's own screens, then Home photographed for the bandleader (Pat) and a musician (Sam) at
// Galaxy, iPhone and small-iPhone sizes, dark and light, with every visible item's box measured for overlaps, text
// cut off, and items pushed off the screen.
//
// Turned on (all through the app): logo + tagline, band photo, social links, an announcement, today's gig (TONIGHT)
// plus a second gig today that is then canceled ("1 canceled" line + NEEDS MY ATTENTION), a rehearsal today, a
// rehearsal proposal waiting for Sam's answer (the "response needed" cue), a song suggestion each way, Sam's birthday
// today (HAPPY BIRTHDAY), Sam's calendar file for the canceled gig (CHANGED SINCE YOUR CALENDAR FILE), Sam's other
// band's gig today (Also today), "New here?" (both accounts are new), and for Pat "Jo Lane is no longer in…" (Jo joined and
// left; LEAVER-NOTICE, Dec 21). Then a chat message arriving while Home is
// open (the top banner) for one extra picture.
// Not reachable in a private band (r968 only): the countdown card, no-gig card, rehearsal cue, song-vote cue.
//
// Shortcuts a customer can't take: accounts are made in the emulator; picture files are chosen with setInputFiles;
// light mode is switched with the app's own toggle through page.evaluate; boxes are measured with page.evaluate.
// Run: npx firebase emulators:exec --only firestore,auth --project demo-oot-workspace "node browser/home-everything.mjs <outdir>"
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openProposalsMenu, homeMenuItem } from './journeys.mjs';
import { bandArt } from './tutorial-paced.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const testEnv = await initTestEnv();
const server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
const browser = await chromium.launch();
configureHarness({ browser, origin: server.origin });
const J = journeys(() => server);
await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
const CTX = { viewport: { width: 412, height: 892 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Harbor Street Band';
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = new Date();
const step = (m) => console.log('· ' + m);
/** Reload, then make sure the phone is in Harbor Street Band (Sam has two bands). */
async function inBand(page) {
  await page.reload();
  await page.waitForFunction(() => !!(document.querySelector('#oot-band-bar .bb-name') || {}).textContent || /Choose a band/.test(document.body.innerText), null, { timeout: 20000 });
  if (await page.getByText('Choose a band').isVisible().catch(() => false)) {
    await page.getByRole('button', { name: new RegExp('^' + BAND) }).first().click();
    await page.waitForFunction(() => !!(document.querySelector('#oot-band-bar .bb-name') || {}).textContent, null, { timeout: 20000 });
  }
  if ((await page.innerText('#oot-band-bar .bb-name')) !== BAND) await J.switchBand(page, BAND);
  await page.waitForFunction((n) => (document.querySelector('#oot-band-bar .bb-name') || {}).textContent === n, BAND, { timeout: 20000 });
  await page.waitForTimeout(1500);
}

const pat = await J.phone('EVERY-pat', [], null, CTX);
const sam = await J.phone('EVERY-sam', [], null, CTX);
const p = pat.page, s = sam.page;
for (const pg of [p, s]) pg.on('dialog', (d) => d.dismiss().catch(() => {}));

step('Pat starts the band; logo, photo, tagline, social links');
await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
await bandArt(J, p);
await p.click('#home-menu-btn');
await p.locator('#home-menu-popup .hm-tagline').click();   // Home ⋮ → Words under the logo (MEDIA-SHEET-SIMPLE)
await p.fill('#app-prompt-input', 'Soul, Funk & Late Nights');
await p.click('#app-prompt-ok');
await p.waitForSelector('#oot-home-tagline');
await p.click('#home-menu-btn');
await p.locator('button:visible', { hasText: 'Add social links' }).click();
await p.fill('#oot-links .links-fb', 'facebook.com/fictionalharbor');
await p.fill('#oot-links .links-ig', '@fictionalharbor');
await p.click('#oot-links .links-save');
await waitForToast(p, (t) => t.text === 'Band links saved');

step('Sam has another band with a gig today, then joins Harbor Street');
await J.startBand(sam, 'Sam Okafor', 'sam@example.test', 'Second Set');
await J.addGig(s, { months: 0, day: today.getDate(), name: 'Late Show', venue: 'Night Owl Club', loadin: '10:45p', settime: '11:30p' });
await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@example.test', BAND);

step('Jo joins Harbor Street and then leaves it (LEAVER-NOTICE: Pat sees "Jo Lane is no longer in Harbor Street Band")');
{
  const jo = await J.phone('EVERY-jo', [], null, CTX);
  await J.join(jo, await J.inviteLink(p), 'Jo Lane', 'jo@example.test', BAND);
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => (window.members || []).some((m) => m.name === 'Jo Lane'), null, { timeout: 20000 });
  await p.waitForTimeout(1000);
  await J.openTab(jo.page, 'home', '#home-menu-btn');
  await jo.page.click('#home-menu-btn');
  await (await homeMenuItem(jo.page, 'Privacy & data')).click();
  await jo.page.click('#privacy-modal .oot-leave:not(.oot-delacct):not(.oot-login):not(.oot-legal-links) .ol-btn');
  await jo.page.click('#app-confirm-ok');
  await jo.page.waitForSelector('[data-onb="create-band"]', { timeout: 20000 });
  await p.waitForSelector('#home-leaver-notice', { state: 'visible', timeout: 20000 });
  await jo.ctx.close();
}

step('Pat books two gigs and a rehearsal today');
await J.addGig(p, { months: 0, day: today.getDate(), name: 'Harbor Lights Holiday Party', venue: 'Harbor Lights Supper Club', street: '200 Pier Road', city: 'Port Fiction', loadin: '10:00p', sc: '10:30p', settime: '11:00p' });
await J.addGig(p, { months: 0, day: today.getDate(), name: 'Sunset Brunch', venue: 'Pier Pavilion', loadin: '9:00p', settime: '9:30p' });
await J.addRehearsal(p, { months: 0, day: today.getDate(), title: 'Horn section run-through', loc: 'The Garage, 12 Elm Street', start: '11:30p', end: '11:59p' });

step('Sam saves Sunset Brunch to his phone calendar');
await inBand(s);
await J.openTab(s, 'cal', '#sc-cal .dc'); await J.toMonth(s, 0);
await s.locator('#sc-cal .dc', { has: s.locator('.dn', { hasText: new RegExp('^' + today.getDate() + '$') }) }).first().click();
await s.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Sunset Brunch' }).click();
await s.waitForSelector('#gig-detail-modal.on');
await s.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
await Promise.all([s.waitForEvent('download'), s.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Download calendar file' }).click()]);
await J.closeOverlays(s);

step('Pat cancels Sunset Brunch and tells the band');
await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, 0);
await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + today.getDate() + '$') }) }).first().click();
await p.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Sunset Brunch' }).locator('.cal-ev-kebab').click();
await p.click('.cal-ev-menu .cal-ev-cancelgig');
await p.waitForSelector('#oot-gc .gc-save');
await p.click('#oot-gc .gc-save');
await p.waitForTimeout(1500);
await J.closeOverlays(p);

step('Pat proposes rehearsal dates');
const d1 = new Date(Date.now() + 4 * 864e5), d2 = new Date(Date.now() + 6 * 864e5);
await J.openTab(p, 'cal', '#calendar-hero');
await p.click('#cal-viewbar .cal-more');
await p.locator('#cal-more-menu [data-k="proposals"]').click(); await p.locator('#proposals-list .r828-proposal-add-btn').click();   // CAL-MENU-ONE-ROW: + New proposal tops the list
await p.waitForSelector('#reh-sheet .reh-field-title');
await p.fill('#reh-sheet .reh-field-title', 'New Year\'s Eve prep');
await p.fill('#reh-sheet .reh-field-location', 'The Garage');
const rows = p.locator('#reh-sheet .reh-date-row');
for (const [i, d] of [[0, d1], [1, d2]]) {
  if (i === 1) { await p.click('#reh-sheet .reh-add-date'); await rows.nth(1).waitFor(); }
  await rows.nth(i).locator('.reh-date').fill(ymd(d));
  await rows.nth(i).locator('.reh-startTime').fill('19:00');
  await rows.nth(i).locator('.reh-endTime').fill('21:00');
}
await p.click('#reh-sheet .reh-save-proposal');
await waitForToast(p, (t) => t.text === 'Proposal posted');
await J.closeOverlays(p);

step('A song suggestion each way');
const suggest = async (pg, title, artist) => {
  await J.openTab(pg, 'songs', '#songs-menu-btn'); await pg.click('#songs-menu-btn'); await pg.click('.ss-suggest');
  await pg.fill('#oot-sugg .sg-title', title); await pg.fill('#oot-sugg .sg-artist', artist);
  await pg.click('#oot-sugg .sg-save'); await pg.waitForTimeout(800); await pg.click('#oot-sugg .sg-close');
};
await suggest(p, 'Night Market', 'Fictional Fridays');
await suggest(s, 'Harbor Lights', 'The Fictional Tides');

step('Sam: birthday today');
await J.openTab(s, 'band', '#band-roster-menu-btn');
await s.locator('#ml [data-mid]', { hasText: 'Sam' }).first().locator('.oot-pop-kebab').tap();
await s.click('.cal-ev-menu .mbr-contact');
await s.waitForSelector('#oot-mbr-contact .mc-bday');
await s.fill('#oot-mbr-contact .mc-bday', ymd(today).slice(5));
await s.click('#oot-mbr-contact .mc-save');

step('Pat posts an announcement');
await J.openTab(p, 'home', '#home-menu-btn');
await p.click('#home-menu-btn');
await p.locator('#home-menu-popup button:visible', { hasText: 'Announcements' }).click();
await p.click('#oot-ann .ann-composer summary');
await p.fill('#oot-ann .ann-new', 'Holiday party tonight: black shirts, and bring the horn charts. Parking is behind the club.');
await p.click('#oot-ann .ann-post');
await p.waitForSelector('#oot-ann .ann-row');
await p.click('#oot-ann .ann-close');

// ── Measure and photograph ────────────────────────────────────────────────────────────────────────────────────────
const ITEMS = { bandBar: '#oot-band-bar', announce: '#announce-card', menu: '#home-menu-btn', whoAmI: '#who-am-i', logo: '#oot-home-logo', tagline: '#oot-home-tagline',
  proposalCue: '#home-proposal-micro-cue', birthday: '#birthday-banner', suggestion: '#home-suggestion-notice', leaver: '#home-leaver-notice', twin: '#oot-twin', rehPill: '#oot-twin .oot-pill-reh',
  gigPill: '#oot-twin .oot-pill-gig', calStale: '#oot-cal-stale', notices: '#oot-home-notices', photo: '#oot-home-photo', links: '#oot-home-photo .oot-home-links',
  needs: '#oot-home-needs', newHere: '#oot-newhere', alsoToday: '#oot-tonight-other', banner: '#app-banner', toast: '#app-toast', tabs: '#tb' };
async function measure(page) {
  return page.evaluate((ITEMS) => {
    const vis = (e) => { if (!e) return false; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > 0 && r.width > 1 && r.height > 1; };
    const out = {}, boxes = {};
    for (const [k, sel] of Object.entries(ITEMS)) {
      const e = document.querySelector(sel); if (!vis(e)) continue;
      const r = e.getBoundingClientRect(); boxes[k] = { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) };
      out[k] = { box: boxes[k], text: (e.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 90) };
    }
    // Text cut off without an ellipsis, inside any shown item.
    const cut = [];
    for (const [k, sel] of Object.entries(ITEMS)) {
      const e = document.querySelector(sel); if (!vis(e) || k === 'tabs') continue;
      e.querySelectorAll('*').forEach((c) => {
        if (!c.childNodes.length || ![...c.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
        const cs = getComputedStyle(c);
        if (c.scrollWidth > c.clientWidth + 1 && cs.textOverflow !== 'ellipsis' && cs.overflow !== 'visible') cut.push(k + ': "' + c.textContent.trim().slice(0, 40) + '"');
      });
    }
    // Overlaps between items that aren't nested in each other (the photo row holds links, New here, Also today by design).
    const nested = { twin: ['rehPill', 'gigPill'], photo: ['links', 'newHere', 'alsoToday'], logo: ['tagline', 'proposalCue', 'whoAmI', 'menu'] };
    const over = [];
    const ks = Object.keys(boxes);
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const a = ks[i], b = ks[j];
      if ((nested[a] || []).includes(b) || (nested[b] || []).includes(a)) continue;
      const A = boxes[a], B = boxes[b];
      const w = Math.min(A.r, B.r) - Math.max(A.l, B.l), h = Math.min(A.b, B.b) - Math.max(A.t, B.t);
      if (w > 2 && h > 2) over.push(`${a} × ${b} (${w}×${h}px)`);
    }
    // Inside the photo row and the logo panel, the overlaid pieces against each other.
    const inner = [['links', 'newHere'], ['links', 'alsoToday'], ['newHere', 'alsoToday'], ['tagline', 'proposalCue'], ['proposalCue', 'whoAmI'], ['proposalCue', 'menu'], ['tagline', 'whoAmI']];
    for (const [a, b] of inner) { const A = boxes[a], B = boxes[b]; if (!A || !B) continue;
      const w = Math.min(A.r, B.r) - Math.max(A.l, B.l), h = Math.min(A.b, B.b) - Math.max(A.t, B.t); if (w > 2 && h > 2) over.push(`${a} × ${b} (${w}×${h}px, inside)`); }
    const tabsTop = boxes.tabs ? boxes.tabs.t : innerHeight;
    const below = Object.entries(boxes).filter(([k, b]) => k !== 'tabs' && k !== 'toast' && b.b > tabsTop + 1).map(([k, b]) => `${k} bottom ${b.b} > tab bar ${tabsTop}`);
    const sc = document.getElementById('sc-home');
    return { items: out, overlaps: over, cut, belowTabs: below, scrolls: sc ? sc.scrollHeight - sc.clientHeight : null, photoH: boxes.photo ? boxes.photo.b - boxes.photo.t : 0, logoH: boxes.logo ? boxes.logo.b - boxes.logo.t : 0 };
  }, ITEMS);
}
const report = {};
const SIZES = [['galaxy', 412, 892], ['iphone', 390, 844], ['small', 375, 667]];
for (const [who, page] of [['sam', s], ['pat', p]]) {
  await inBand(page);
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.waitForTimeout(4000);
  for (const mode of ['dark', 'light']) {
    if (mode === 'light') await page.evaluate(() => { if (isDarkMode) toggleDarkMode(); });   // SHORTCUT: the app's own toggle
    for (const [size, w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(OUT, `${who}-${size}-${mode}.png`) });
      report[`${who}-${size}-${mode}`] = await measure(page);
    }
    if (mode === 'light') await page.evaluate(() => { if (!isDarkMode) toggleDarkMode(); });
  }
  await page.setViewportSize({ width: 412, height: 892 });
}
step('Sam taps NEEDS YOU: the list, then one line does what its own notice does');
await J.openTab(s, 'home', '#home-menu-btn');
await s.click('#oot-home-needs');
await s.waitForSelector('#oot-needs-sheet .nd-item');
report['sam-needs-sheet'] = { items: await s.$$eval('#oot-needs-sheet .nd-item', (b) => b.map((x) => x.innerText.replace(/\s+/g, ' ').trim())) };
await s.screenshot({ path: path.join(OUT, 'sam-galaxy-dark-needs-sheet.png') });
await s.locator('#oot-needs-sheet .nd-item', { hasText: 'Song suggestions' }).click();
await s.waitForSelector('#oot-sugg', { timeout: 10000 });
report['sam-needs-sheet'].opened = 'Song suggestions';
await s.click('#oot-sugg .sg-close');
await J.closeOverlays(s);
await J.openTab(s, 'home', '#home-menu-btn');
step('A chat message arrives while Sam is on Home');
await J.openBandChat(p);
await p.fill('#cin', 'Running ten minutes late, start without me');
await p.click('#send-btn');
await s.waitForSelector('#app-banner', { state: 'visible', timeout: 15000 }).catch(() => {});
await s.waitForTimeout(400);
await s.screenshot({ path: path.join(OUT, 'sam-galaxy-dark-chat-banner.png') });
report['sam-galaxy-dark-chat-banner'] = await measure(s);
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log('needs sheet:', JSON.stringify(report['sam-needs-sheet']));
for (const [k, r] of Object.entries(report)) if (r.overlaps) console.log(k, '| shown:', Object.keys(r.items).join(','), '| overlaps:', r.overlaps.join('; ') || 'none', '| cut:', r.cut.join('; ') || 'none', '| below tabs:', r.belowTabs.join('; ') || 'none', '| scroll', r.scrolls, '| photo', r.photoH, '| logo', r.logoH);
await browser.close(); await server.close(); await testEnv.cleanup();
