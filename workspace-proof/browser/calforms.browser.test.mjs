// Browser stories CSV1 and CPB1 (request 542, the bandleader, Dec 30: "The save feature is not consistent among all the
// events" and Rehearsal proposals showing Month | Agenda on its page).
// Local emulators, a fictional band, fictional people; every account, date and proposal is made through the app's screens.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright (390 x 844);
//   - light mode is set through the app's saved preference (localStorage darkMode=0) before the page loads;
//   - sizes and colors are read with page.evaluate; moving between months swipes but reads the month with page.evaluate;
//   - the refused save's 130-letter title is put in the box directly (typing stops at 120); the proposals list is scrolled
//     with page.evaluate.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, openProposalsMenu, editFromCard } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Harbor Street Band (fictional)';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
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

const plus = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const cell = (page, day) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first();

async function month(page, d) { await J.openTab(page, 'cal', '#sc-cal .dc'); await J.toMonth(page, monthsFrom(d)); }
/** Calendar → the date → What kind of event? → the type. */
async function openForm(page, type, d) {
  await J.closeOverlays(page); await month(page, d); await cell(page, d.getDate()).click();
  await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 8000 });
  if (!(await page.locator('#evm.on').count())) { await page.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await page.waitForSelector('#evm.on'); }
  await page.click(`#evm button[data-type="${type}"]`);
}
/** What a person sees of a save button once it's scrolled into view: words, color, size, and how far it is from the fields' width. */
async function look(page, sel) {
  const b = page.locator(sel).first(); await b.waitFor({ state: 'visible', timeout: 8000 }); await b.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  return b.evaluate((e) => {
    const fields = (n) => [...n.querySelectorAll('input, textarea')].map((x) => x.getBoundingClientRect()).filter((r) => r.width > 100 && r.height > 20);
    let n = e.parentElement; while (!fields(n).length) n = n.parentElement;
    const r = e.getBoundingClientRect(), c = getComputedStyle(e), w = Math.max(...fields(n).map((x) => x.width));
    return { words: e.innerText.trim(), bg: c.backgroundColor, img: c.backgroundImage, size: c.fontSize, h: Math.round(r.height), off: Math.round(Math.abs(r.width - w)) }; });
}
/** Close the form with its own ×. */
async function closeForm(page, sel) {
  const h = await page.locator(sel).first().evaluateHandle((e) => { const isX = (b) => /^(×|✕|x)?$/i.test(b.textContent.trim()) && /close|^$/i.test(b.getAttribute('aria-label') || '') && b.getBoundingClientRect().width > 20; let n = e.parentElement, x; while (n && !(x = [...n.querySelectorAll('button')].find(isX))) n = n.parentElement; return x; });
  await h.asElement().click(); await page.locator(sel).first().waitFor({ state: 'hidden', timeout: 5000 });
}
const GOLD = 'rgb(245, 197, 24)';
function same(l, words, name) {
  assert.equal(l.words, words, name + ': the words');
  assert.deepEqual([l.bg, l.img, l.size, l.h], [GOLD, 'none', '16px', 48], name + ': the one gold button');
  assert.ok(l.off <= 2, `${name}: as wide as the fields (off by ${l.off} px)`);
}
// The words and the button of each form a date opens.
const FORMS = {
  gig: ['Add gig', '#gig-detail-modal button:text-is("Add gig")'],
  gigoffer: ['Post to the band', 'button:text-is("Post to the band")'],
  rehearsal: ['Add rehearsal', '#gig-detail-modal button:text-is("Add rehearsal")'],
  propose: ['Post proposal', '#reh-sheet button:text-is("Post proposal")'],
  blackout: ['Mark unavailable', '#gd-body .av-save'],
  custom: ['Add custom date', '#idate-save-btn'],
  personal: ['Save', '#oot-personal .ps-save'],
};
const D = plus(12);
const toastSays = (page, re) => page.waitForFunction((s) => new RegExp(s).test((document.getElementById('app-toast') || {}).textContent || ''), re.source, { timeout: 10000 });
let link;

for (const light of [false, true]) test('CSV1 every form a Calendar date opens ends in the same gold button with words, new and changed, ' + (light ? 'light' : 'dark') + ' mode; a failed custom date says so; a bandmate sees the date', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const init = light ? () => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} } : null;
  const pat = await J.phone('CSV1-pat', [], init, CTX), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  link = await J.inviteLink(p);
  const sam = await J.phone('CSV1-sam', [], init, CTX), s = sam.page;
  await J.join(sam, link, 'Sam Okafor', 'sam@example.test', BAND);
  const check = async (page, types, who) => { for (const t of types) {
    const [words, sel] = FORMS[t]; await openForm(page, t, D);
    same(await look(page, sel), words, who + ' ' + t);
    if (t !== 'custom') await closeForm(page, sel);   // Custom, the last, is filled in next
  } };
  await check(p, ['gig', 'gigoffer', 'rehearsal', 'blackout', 'personal', 'custom'], 'leader');
  // Custom: no picture in the button, nothing painted behind it, and the title clear of the window's top edge.
  const cu = await p.evaluate(() => { const row = getComputedStyle(document.getElementById('idate-action-row')), m = document.querySelector('#idate-modal .mo').getBoundingClientRect(), x = document.querySelector('#idate-modal .moh button').getBoundingClientRect();
    return { pic: !!document.querySelector('#idate-save-btn img'), bg: row.backgroundColor, img: row.backgroundImage, xTop: Math.round(x.top - m.top), under: Math.round(m.bottom - document.getElementById('idate-save-btn').getBoundingClientRect().bottom) }; });
  assert.deepEqual([cu.pic, cu.bg, cu.img], [false, 'rgba(0, 0, 0, 0)', 'none']);
  assert.ok(cu.xTop >= 10 && cu.under <= 24, JSON.stringify(cu));
  // Add it: the note names it, and Sam's own phone shows it that day.
  await p.fill('#idate-name', 'Band anniversary'); await p.click('#idate-save-btn'); await toastSays(p, /Custom date added: /);
  await s.waitForFunction((d) => { const b = document.getElementById('app-banner'); return b && /New custom date/.test(b.textContent) && b.textContent.includes('Band anniversary · ' + d); }, D.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }), { timeout: 10000 });
  assert.equal(await p.evaluate(() => /New custom date/.test((document.getElementById('app-banner') || {}).textContent || '')), false, 'whoever added it gets one note, not two');
  await J.closeOverlays(s); await month(s, D); await cell(s, D.getDate()).click(); await s.waitForSelector('#cal-drawer :text("Band anniversary")');
  // Changing it says Save changes.
  await J.closeOverlays(p); await month(p, D); await cell(p, D.getDate()).click(); await p.locator('#cal-drawer :text("Band anniversary")').first().click();
  await p.waitForSelector('#idate-modal.on, #cal-drawer button:has-text("Edit")');
  if (!(await p.locator('#idate-modal.on').count())) await p.locator('#cal-drawer button:has-text("Edit")').first().click();
  same(await look(p, '#idate-save-btn'), 'Save changes', 'changing a custom date');
  await p.fill('#idate-name', 'Tenth anniversary'); await p.click('#idate-save-btn'); await toastSays(p, /Custom date saved/);
  await s.waitForSelector('#cal-drawer :text("Tenth anniversary")', { timeout: 10000 }).catch(async () => { await J.closeOverlays(s); await cell(s, D.getDate()).click(); await s.waitForSelector('#cal-drawer :text("Tenth anniversary")'); });
  await check(s, ['propose', 'gigoffer', 'blackout', 'personal', 'custom'], 'musician');
  // A save the band's database refuses (a title over its 120 letters) says Not saved; it used to close and say nothing.
  await s.evaluate(() => { document.getElementById('idate-name').value = 'x'.repeat(130); }); await s.click('#idate-save-btn'); await toastSays(s, /Not saved/);
  await pat.ctx.close(); await sam.ctx.close();
});

test('CSV2 changing a gig, a rehearsal, a blackout, a custom date or a personal event ends in the same gold button', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('CSV2-pat', [], process.env.CAL_LIGHT ? () => { try { localStorage.setItem('darkMode', '0'); } catch (e) {} } : null, CTX), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const [g, r, b, c, m] = [6, 8, 10, 12, 14].map(plus);
  await J.addGig(p, { months: monthsFrom(g), day: g.getDate(), name: 'Pier Street Social', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.addRehearsal(p, { months: monthsFrom(r), day: r.getDate(), title: 'Run-through', loc: 'Garage', start: '7:00 PM', end: '9:00 PM' });
  await openForm(p, 'blackout', b); await p.fill('#gd-body .av-note', 'Out of town'); await p.click('#gd-body .av-save'); await toastSays(p, /marked unavailable/);
  await openForm(p, 'custom', c); await p.fill('#idate-name', 'Band anniversary'); await p.click('#idate-save-btn'); await toastSays(p, /Custom date added/);
  await openForm(p, 'personal', m); await p.fill('#oot-personal .ps-title', 'Dentist'); await p.click('#oot-personal .ps-save'); await toastSays(p, /only you see it/);
  const card = async (d, title) => { await J.closeOverlays(p); await month(p, d); await cell(p, d.getDate()).click(); const k = p.locator('#cal-drawer .cal-event-detail-card', { hasText: title }).first();
    // A stuck card says what the phone showed (Dec 30: Band anniversary's card didn't come up once in the full test).
    await k.waitFor({ timeout: 15000 }).catch(async (e) => { throw new Error(title + ' did not show. ' + JSON.stringify(await p.evaluate(() => ({ month: CY + '-' + (CM + 1), day: _drawerDay, drawer: document.getElementById('cal-drawer').innerText.slice(0, 200), open: [...document.querySelectorAll('.modal.on, .oot-action-backdrop, #app-confirm, #oot-personal, #evm.on')].filter((x) => x.offsetParent || getComputedStyle(x).position === 'fixed').map((x) => x.id || x.className), toast: (document.getElementById('toast') || {}).innerText, events: events.filter((x) => /anniversary|Out of town/i.test(JSON.stringify(x))).map((x) => [x.date, x.title || x.name]), custom: _customEntriesAsRows().map((x) => [x.date, x.title || x.name]) }))) + ' ' + e.message); });
    return k; };
  const shot = async (n) => { if (process.env.CAL_OUT) { await p.waitForTimeout(300); await p.screenshot({ path: process.env.CAL_OUT + '/edit-' + n + '.png' }); } };
  // [name, day, card title, how it opens, a field to change, the button, its words]
  for (const [n, d, title, open, field, save, words] of [
    ['gig', g, 'Pier Street Social', (k) => editFromCard(p, k), '#gd-venue', '#r366-gig-save', 'Save changes'],
    ['rehearsal', r, 'Run-through', (k) => editFromCard(p, k), '#rh-loc', '.oot-rh-save', 'Save changes'],
    ['blackout', b, 'Out of town', (k) => k.click(), '#gd-body .av-note', '#gd-body .av-save', 'Save changes'],
    ['custom', c, 'Band anniversary', (k) => k.click(), '#idate-name', '#idate-save-btn', 'Save changes'],
    ['personal', m, 'Dentist', (k) => k.click(), '#oot-personal .ps-title', '#oot-personal .ps-save', 'Save'],
  ]) {
    await open(await card(d, title)); await p.locator(field).first().waitFor({ timeout: 8000 }); await p.waitForTimeout(500);
    await p.locator(field).first().fill('Something else'); await p.waitForTimeout(300);
    const l = await look(p, save); await shot(n); same(l, words, 'changing: ' + n);
    await closeForm(p, save).catch(() => {});
    if (await p.locator('#app-confirm').isVisible().catch(() => false)) await p.click('#app-confirm-ok');
    await p.locator(save).first().waitFor({ state: 'hidden', timeout: 5000 });
  }
  await pat.ctx.close();
});

// CRD1 (CLICK-REDRAW, Dec 30): the month draws itself again while a date is being pressed. A mouse click was lost (the full
// test met it once); a finger's tap wasn't. Shortcut: the redraw is started with page.evaluate; a customer meets it when a
// bandmate's change arrives at that moment.
test('CRD1 a date pressed while the Calendar redraws still opens, by mouse and by finger, and only once', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('CRD1-pat', [], null, CTX), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const c = plus(12);
  // CUSTOM-DATE-TODAY (Dec 30): the form opened on today and moved to the tapped day 50 ms later; a quick save landed on today.
  // Shortcut: Custom is tapped and the day read in one page.evaluate, so nothing can slip in between.
  await J.closeOverlays(p); await month(p, c); await cell(p, c.getDate()).click(); await p.waitForSelector('#evm.on');
  assert.equal(await p.evaluate(() => { document.querySelector('#evm button[data-type="custom"]').click(); return document.getElementById('idate-date').value; }), [c.getFullYear(), String(c.getMonth() + 1).padStart(2, '0'), String(c.getDate()).padStart(2, '0')].join('-'), 'the form opens on the tapped day');
  await closeForm(p, '#idate-save-btn');
  await openForm(p, 'custom', c); await p.fill('#idate-name', 'Band anniversary'); await p.click('#idate-save-btn'); await toastSays(p, /Custom date added/);
  const cdp = await pat.ctx.newCDPSession(p);
  // CRD1-SERVER-ONCE (Dec 30): the full test missed one plain click that never misses here; a miss says what it saw.
  await p.evaluate(() => { window.__crd = []; for (const k of ['mousedown', 'mouseup', 'click', 'touchstart', 'touchend']) document.addEventListener(k, (e) => { const c = e.target.closest && e.target.closest('.dc'); window.__crd.push(k + ' ' + (c ? 'date ' + c.querySelector('.dn').textContent : e.target.id || e.target.tagName)); }, true); });
  const saw = (x, y) => p.evaluate(([x, y]) => { const h = document.elementFromPoint(x, y), d = document.getElementById('cal-drawer'); return JSON.stringify({ events: window.__crd, under: h && (h.id || h.outerHTML.slice(0, 120)), month: CM, card: _drawerDay, dates: importantDates.length, shown: d.style.display, says: d.innerText.slice(0, 80), sheets: [...document.querySelectorAll('.mo.on, [role=dialog]')].filter((e) => e.offsetWidth).map((e) => e.id) }); }, [x, y]);
  const open = () => p.evaluate(() => { const d = document.getElementById('cal-drawer'); return d.style.display !== 'none' && /Band anniversary/.test(d.innerText); });
  for (const how of ['mouse', 'touch']) for (const redraw of [false, true]) {
    await J.closeOverlays(p); await month(p, c); await p.waitForTimeout(600);
    const e = cell(p, c.getDate()); await e.scrollIntoViewIfNeeded(); const b = await e.boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
    await p.evaluate(() => { window.__crd.length = 0; });
    if (how === 'mouse') { await p.mouse.move(x, y); await p.mouse.down(); } else await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    if (redraw) await p.evaluate(() => rCal());
    if (how === 'mouse') await p.mouse.up(); else await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(800);
    const ok = await open(); assert.equal(ok, true, how + (redraw ? ', with a redraw' : '') + (ok ? '' : ': ' + await saw(x, y)));
  }
  await pat.ctx.close();
});

test('CPB1 Rehearsal proposals opens over the dimmed Calendar from Month and from Agenda: nothing behind it can be tapped, × stays in reach, a tap outside closes it', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('CPB1-pat', [], null, CTX), p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  const topAt = (sel) => p.evaluate((q) => { const e = document.querySelector(q); if (!e) return 'gone'; const r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!(h && (e === h || e.contains(h))); }, sel);
  const showsCalendar = () => p.evaluate(() => { const c = getComputedStyle(document.getElementById('calendar-hero')), a = getComputedStyle(document.getElementById('sc-cal'), '::after'); return [c.visibility, c.opacity, a.position, a.backgroundColor]; });
  for (const v of ['month', 'agenda']) {
    await J.closeOverlays(p); await J.openTab(p, 'cal', '#cal-viewseg'); await p.click(`#cal-viewseg button[data-v="${v}"]`);
    assert.equal(await topAt('#cal-viewseg button[data-v="agenda"]'), true, v + ': before, Agenda can be tapped');
    await openProposalsMenu(p); await p.waitForSelector('#proposals-list .r828-proposal-close-btn');
    await p.waitForTimeout(300);
    for (const q of ['#cal-viewseg button[data-v="month"]', '#cal-viewseg button[data-v="agenda"]']) assert.equal(await topAt(q), false, `${v}: ${q} is behind the dimming`);
    assert.deepEqual(await showsCalendar(), ['visible', '1', 'fixed', 'rgba(0, 0, 0, 0.72)'], v + ': the Calendar stays behind, dimmed');
    if (v === 'month') await p.mouse.click(195, 225); else await p.click('#proposals-list .r828-proposal-close-btn');
    await p.waitForFunction(() => document.getElementById('proposals-list').style.display === 'none');
    assert.equal(await topAt('#cal-viewseg button[data-v="agenda"]'), true, v + ': closed, Agenda can be tapped again');
    assert.equal(await p.getAttribute(`#cal-viewseg button[data-v="${v}"]`, 'aria-pressed'), 'true', v + ': the same view is back');
  }
  // Three proposals: longer than the phone. Scrolled to the end, the title and × are still there.
  for (const t of ['Vocals night', 'Full run', 'New songs']) {
    await J.closeOverlays(p); await openProposalsMenu(p); await p.click('#proposals-list .r828-proposal-add-btn');
    await p.locator('#reh-sheet input:not([type=date]):not([type=time])').first().fill(t); await p.click('#reh-sheet button:text-is("Post proposal")');
    await p.waitForFunction(() => !document.getElementById('reh-sheet'), null, { timeout: 10000 });
  }
  await J.closeOverlays(p); await openProposalsMenu(p); await p.waitForFunction(() => document.querySelectorAll('#proposals-list .reh-card').length === 3);
  await p.waitForTimeout(400);
  const moved = await p.evaluate(() => { const l = document.getElementById('proposals-list'); l.scrollTop = l.scrollHeight; return l.scrollTop; });
  assert.ok(moved > 40, 'the list scrolls: ' + moved);
  assert.equal(await topAt('#proposals-list .r828-proposal-close-btn'), true, '× in reach');
  assert.equal(await topAt('#proposals-list .r828-proposal-add-btn'), true, '+ New proposal in reach');
  await p.click('#proposals-list .r828-proposal-close-btn'); await p.waitForFunction(() => document.getElementById('proposals-list').style.display === 'none');
  await pat.ctx.close();
});

// CUSTOM-DATE-TODAY (Dec 30): the form opened on today and moved to the tapped day 50 ms later; a quick save landed on today.
// Shortcut: Custom is tapped and the day read in one page.evaluate, so nothing can slip in between.
test('CDT1 Custom opens on the day that was tapped, from the first moment', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('CDT1-pat', [], null, CTX), p = pat.page, c = plus(12);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);
  await J.closeOverlays(p); await month(p, c); await cell(p, c.getDate()).click(); await p.waitForSelector('#evm.on');
  assert.equal(await p.evaluate(() => { document.querySelector('#evm button[data-type="custom"]').click(); return document.getElementById('idate-date').value; }), [c.getFullYear(), String(c.getMonth() + 1).padStart(2, '0'), String(c.getDate()).padStart(2, '0')].join('-'), 'the form opens on the tapped day');
  await pat.ctx.close();
});
