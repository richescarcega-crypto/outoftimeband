// Browser tests: ALL-BANDS-CAL. A musician in several bands sees every band's dates in one calendar, is told when two
// cross, and decides, band by band, whether that band sees them as Busy (the times, never the band, title or place).
//   Fictional Fridays: Rich (owner), Jo, Sam (bass).   Second Set: Dana (owner), Sam.   Three phones, plus Dana's.
// Every account, band, invitation, gig, rehearsal, vote and sharing answer is made through the app's screens.
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; phones are emulated with Playwright (412 px wide);
//   - light mode is chosen by setting the app's own saved setting (localStorage darkMode=0) and reloading;
//   - the database is read (never written) to check what each band holds; the leak check reads the page through page.evaluate;
//   - "offline" is Playwright's context.setOffline(true).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, openProposalsMenu } from './journeys.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_ALLBANDS_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-allbands-'));

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(OUT, { recursive: true });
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

const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const flat = (t) => t.replace(/\s+/g, ' ').trim();
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const nm = new Date(); nm.setHours(12, 0, 0, 0); nm.setDate(1); nm.setMonth(nm.getMonth() + 1);
const day = (n) => new Date(nm.getFullYear(), nm.getMonth(), n, 12);
const tile = (page, n) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + n + '$') }) }).first();
/** What Second Set calls things: none of it may reach Fictional Fridays. */
const SECRET = /Second Set|Harbor Night|Fictional Pier|Warehouse run/;

async function openIn(page, band) {
  await page.goto(J.appUrl());
  await page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return (o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band') || !!document.querySelector('#oot-band-bar .bb-name'); }, null, { timeout: 15000 });
  if (await page.evaluate(() => { const o = document.getElementById('oot-onboard'); return !!o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band'; })) await page.locator('#oot-onboard .onb-band', { hasText: band }).click();
  await page.waitForFunction(() => !!document.querySelector('#oot-band-bar .bb-name'), null, { timeout: 15000 });
  if ((await page.evaluate(() => document.querySelector('#oot-band-bar .bb-name').textContent)) !== band) await J.switchBand(page, band);
  await page.waitForFunction(() => !!document.body.getAttribute('data-band-role'), null, { timeout: 15000 });
}
async function month(page) {
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  await page.waitForSelector('#sc-cal .dc', { state: 'visible' });
  await J.toMonth(page, 1);
}
async function agenda(page, n) {
  await J.openTab(page, 'cal', '#calendar-hero');
  if (await page.locator('#cal-viewseg button[data-v="agenda"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="agenda"]');
  const d = page.locator('#cal-agenda .ag-day[data-date="' + ymd(day(n)) + '"]');
  await page.waitForTimeout(700);   // the saved date's own redraw
  if (!(await d.count())) return [];
  await d.scrollIntoViewIfNeeded();
  return (await d.locator('.ag-row').allInnerTexts()).map(flat);
}
async function until(fn, what, ms = 20000) {
  const t = Date.now(); let v;
  while (Date.now() - t < ms) { v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 250)); }
  assert.fail('waited for ' + what);
}
const bandId = async (name) => Object.entries(await listDocs(testEnv, 'bands')).find(([, b]) => b.name === name)[0];
const busyIn = async (id) => Object.entries(await listDocs(testEnv, `bands/${id}/busy`)).map(([k, b]) => ({ id: k, ...b })).sort((a, b) => a.date.localeCompare(b.date));
/** Every piece of this feature's text on screen that is hard to read: contrast under 4.5 to 1 against what's behind it, or under 12 px. */
const hardToRead = (page) => page.evaluate(() => {
  const rgb = (c) => { const m = String(c).match(/[\d.]+/g) || [0, 0, 0, 0]; return [+m[0], +m[1], +m[2], m.length > 3 ? +m[3] : 1]; };
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const out = [];
  document.querySelectorAll('.oab-card *, .oab-note, .oab-note *, .oab-day *, .oab-clash, .ag-band *').forEach((e) => {
    if (!e.getClientRects().length || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) || e.closest('button:disabled')) return;
    const layers = [];
    for (let n = e; n; n = n.parentElement) { const s = getComputedStyle(n), g = s.backgroundImage.match(/rgba?\([^)]+\)/); if (g) layers.push(rgb(g[0])); const c = rgb(s.backgroundColor); if (c[3] > 0) layers.push(c); if (layers.some((l) => l[3] === 1)) break; }
    let bg = [255, 255, 255]; layers.reverse().forEach((l) => { bg = bg.map((v, i) => v * (1 - l[3]) + l[i] * l[3]); });
    const s = getComputedStyle(e), a = lum(rgb(s.webkitTextFillColor || s.color)), b = lum(bg), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), px = parseFloat(s.fontSize);
    if (k < 4.5 || (px < 12 && !e.closest('.oab-mark'))) out.push(e.textContent.trim().slice(0, 40) + ' · ' + k.toFixed(1) + ' to 1 · ' + px + ' px');
  });
  return out;
});
async function light(page, on) { await page.evaluate((l) => localStorage.setItem('darkMode', l ? '0' : '1'), on); }

test('AB1 Sam plays in two bands: one calendar in time order, a clash told before a Yes vote, Busy shared with one band only after Sam says so and never with the band, title or place; canceling and stopping both take it back', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('AB1-rich', [], null, CTX), jo = await J.phone('AB1-jo', [], null, CTX);
  const sam = await J.phone('AB1-sam', [], null, CTX), dana = await J.phone('AB1-dana', [], null, CTX);
  await J.startBand(rich, 'Rich Ortiz', 'rich@example.test', 'Fictional Fridays');
  await J.join(jo, await J.inviteLink(rich.page), 'Jo Park', 'jo@example.test', 'Fictional Fridays');
  await J.join(sam, await J.inviteLink(rich.page), 'Sam Okafor', 'sam@example.test', 'Fictional Fridays');
  await J.startBand(dana, 'Dana Reyes', 'dana@example.test', 'Second Set');
  await J.join(sam, await J.inviteLink(dana.page), 'Sam Okafor', 'sam@example.test', 'Second Set');

  // Dana books Second Set: a gig on the 9th (load-in 6 PM) and a rehearsal on the 12th, 7–9 PM.
  await J.addGig(dana.page, { months: 1, day: 9, name: 'Harbor Night', venue: 'The Fictional Pier', loadin: '6:00 PM', settime: '8:00 PM' });
  await J.addRehearsal(dana.page, { months: 1, day: 12, title: 'Warehouse run', loc: 'Unit 4', start: '7:00 PM', end: '9:00 PM' });
  assert.equal(await dana.page.locator('.oab-pip').count(), 0, 'one band: nothing changes for Dana');
  await dana.page.click('#cal-viewbar .cal-more');
  assert.equal(await dana.page.locator('#cal-more-menu [data-k="otherbands"]').count(), 0, 'and no My other bands row');
  await dana.page.click('#cal-more-menu .songs-sheet-x');
  // Rich books Fictional Fridays on the 9th too, at 3 PM: earlier the same day.
  await J.addRehearsal(rich.page, { months: 1, day: 9, title: 'Set two', start: '3:00 PM', end: '5:00 PM' });

  // Sam opens Fictional Fridays' calendar: Second Set's dates are there, and the app asks once.
  await openIn(sam.page, 'Fictional Fridays');
  await month(sam.page);
  await sam.page.waitForSelector('#oab-ask', { timeout: 15000 });
  const q = flat(await sam.page.innerText('#oab-ask'));
  assert.match(q, /Let your bands see when you’re booked with another band\?/);
  assert.match(q, /They see only that you’re busy and when\. The app never shows them which band, what it is or where\./);
  const ff = await bandId('Fictional Fridays'), ss = await bandId('Second Set');
  assert.deepEqual([await busyIn(ff), await busyIn(ss)], [[], []], 'nothing is shared before Sam answers');
  await shot(sam.page, 'ab-ask-dark');
  // Sam shares with Fictional Fridays only.
  await sam.page.locator('#oab-ask .oab-ticks label', { hasText: 'Second Set' }).click();
  await sam.page.click('#oab-ask .oab-yes');
  await waitForToast(sam.page, (t) => t.text === 'Fictional Fridays sees only that you’re busy, and when.');
  await until(async () => (await busyIn(ff)).length === 2, 'Sam’s two busy times in Fictional Fridays');
  const held = await busyIn(ff);
  assert.deepEqual(held.map((b) => [b.date, b.start, b.end]), [[ymd(day(9)), '6:00 PM', ''], [ymd(day(12)), '7:00 PM', '9:00 PM']], 'the times; no made-up end for the gig');
  assert.deepEqual(Object.keys(held[0]).sort(), ['date', 'end', 'id', 'memberId', 'start', 'updatedAt']);
  assert.ok(!JSON.stringify(held).includes(ss) && !SECRET.test(JSON.stringify(held)), 'nothing says which band, not even the record’s id');
  assert.deepEqual(await busyIn(ss), [], 'Second Set was not ticked');

  // Month: the band's letters on the 9th and 12th. The day lists both bands' dates in time order.
  await sam.page.waitForFunction(() => document.querySelectorAll('#sc-cal .oab-pip').length === 2, null, { timeout: 10000 });
  assert.equal(await tile(sam.page, 9).locator('.oab-pip').getAttribute('aria-label'), 'Second Set: gig');
  // The key names another band's tile for Sam, who has one, and not for Rich, who is in one band.
  for (const [who, n] of [[sam.page, 1], [rich.page, 0]]) {
    await J.openTab(who, 'cal', '#sc-cal .dc'); await who.click('#calendar-hero-menu-btn'); await who.waitForSelector('#cal-key-sheet #cal-legend-panel', { state: 'visible' });
    assert.equal(await who.locator('#cal-key-sheet .cal-legend-otherband:visible').count(), n, 'the key: another band of yours');
    await who.click('#cal-key-sheet .songs-sheet-x'); await who.waitForSelector('#cal-key-sheet', { state: 'detached' });
  }
  assert.equal(await tile(sam.page, 9).locator('.oab-mark').innerText(), 'SS');
  await shot(sam.page, 'ab-month-dark');
  await tile(sam.page, 9).click();
  await sam.page.waitForSelector('#cal-drawer .oab-day');
  const order = await sam.page.$$eval('#cal-drawer .cal-event-detail-card, #cal-drawer .oab-day', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim()));
  assert.equal(order.length, 2); assert.match(order[0], /Set two/); assert.match(order[1], /Second Set Harbor Night Load-in 6:00 PM/);
  assert.doesNotMatch(order.join(' '), /Clash/, '3 to 5 PM and 6 PM only share the day');
  await shot(sam.page, 'ab-day-dark');
  // Tapping it opens a small read-only sheet.
  await sam.page.click('#cal-drawer .oab-day');
  await sam.page.waitForSelector('#oab-date');
  const sheet = flat(await sam.page.innerText('#oab-date'));
  assert.match(sheet, /Second Set.*Harbor Night.*Load-in 6:00 PM.*Show 8:00 PM.*Where The Fictional Pier.*Only you see this here, not Fictional Fridays\..*Open in Second Set/i);
  assert.equal(await sam.page.locator('#oab-date input, #oab-date textarea').count(), 0, 'read only');
  await shot(sam.page, 'ab-sheet-dark');
  assert.deepEqual(await hardToRead(sam.page), [], 'the date sheet, dark');
  await sam.page.click('#oab-date .oab-close');
  // Agenda: one list in time order, each with its band.
  assert.deepEqual(await agenda(sam.page, 9), ['3:00 PM to 5:00 PM Set two Rehearsal', '6:00 PM Load-in Harbor Night SS Second Set Gig']);
  await shot(sam.page, 'ab-agenda-dark');

  // Rich's phone: Sam is Busy, from 6 PM; nothing else. Booking the 9th says so, and that Jo has shared nothing.
  await openIn(rich.page, 'Fictional Fridays');
  await month(rich.page);
  await rich.page.waitForFunction(() => document.querySelectorAll('#sc-cal .has-busy').length === 2, null, { timeout: 15000 });
  await tile(rich.page, 9).click();
  await rich.page.waitForSelector('#cal-drawer .cal-busy-card');
  assert.match(flat(await rich.page.innerText('#cal-drawer .cal-busy-card')), /Sam Okafor · busy from 6:00 PM/);
  await rich.page.locator('#cal-drawer .cal-drawer-add-btn').first().click();
  await rich.page.waitForSelector('#evm.on');
  await rich.page.locator('#evm button', { hasText: 'Show, performance' }).click();
  await rich.page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await rich.page.innerText('#app-confirm')), /Sam is busy from 6 PM\./);
  await shot(rich.page, 'ab-leader-warned-dark');
  await rich.page.click('#app-confirm-ok');
  await rich.page.waitForSelector('#gd-body .oab-notes:not([hidden])');
  assert.equal(flat(await rich.page.innerText('#gd-body .oab-notes')), 'Sam is busy from 6 PM. Nothing shared for Jo.');
  await shot(rich.page, 'ab-leader-form-dark');
  assert.deepEqual(await hardToRead(rich.page), [], 'the gig form, dark');
  assert.equal(await rich.page.evaluate((re) => new RegExp(re).test(document.body.innerText + JSON.stringify(window.events || []) + JSON.stringify(window._ootBusy || [])), SECRET.source), false, 'nothing of Second Set on Rich’s phone');
  await rich.page.reload(); await openIn(rich.page, 'Fictional Fridays');

  // Rich proposes a rehearsal on the 12th, 7–9 PM. Sam taps Yes on Home: told it crosses Second Set's rehearsal.
  await month(rich.page);
  await openProposalsMenu(rich.page);
  await rich.page.click('#proposals-list .r828-proposal-add-btn');
  await rich.page.waitForSelector('#reh-sheet .reh-date-row');
  await rich.page.locator('#reh-sheet .reh-date').first().fill(ymd(day(12)));
  await rich.page.locator('#reh-sheet .reh-startTime').first().fill('19:00');
  await rich.page.locator('#reh-sheet .reh-endTime').first().fill('21:00');
  await rich.page.waitForFunction(() => /busy/.test((document.querySelector('#reh-sheet .oab-notes') || {}).innerText || ''), null, { timeout: 5000 });
  assert.equal(flat(await rich.page.innerText('#reh-sheet .oab-notes')), 'Sam is busy 7–9 PM. Nothing shared for Jo.');
  await rich.page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(rich.page, (t) => t.text.includes('Proposal posted'));
  await J.openTab(sam.page, 'home', '#home-menu-btn');
  await sam.page.waitForSelector('.rvc-ans[data-answer="yes"]', { state: 'visible', timeout: 15000 });
  await sam.page.locator('.rvc-ans[data-answer="yes"]').first().click();
  await sam.page.waitForSelector('#app-confirm', { state: 'visible' });
  const w = flat(await sam.page.innerText('#app-confirm'));
  assert.match(w, /You’re already booked .*Second Set has a rehearsal 7–9 PM\./);
  await shot(sam.page, 'ab-vote-warned-dark');
  // Go back: no vote was cast, and the buttons work again.
  await sam.page.click('#app-confirm-cancel');
  await sam.page.waitForTimeout(600);
  assert.equal(await sam.page.locator('.rvc-ans[data-answer="yes"]').first().isEnabled(), true);
  const props = () => listDocs(testEnv, `bands/${ff}/proposals`);
  const samId = held[0].memberId;
  assert.ok(!JSON.stringify(Object.values(await props())[0].responses || {}).includes(samId), 'no vote sent');
  await sam.page.locator('.rvc-ans[data-answer="yes"]').first().click();
  await sam.page.waitForSelector('#app-confirm', { state: 'visible' });
  await sam.page.click('#app-confirm-ok');
  await until(async () => JSON.stringify(Object.values(await props())[0]).includes('"yes"'), 'Sam’s vote');

  // Dana moves nothing but cancels the gig: Sam's phone, open, takes the busy time back by itself.
  await J.openGig(dana.page, { months: 1, day: 9 });
  await dana.page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  await dana.page.locator('#detail-action-sheet .songs-sheet-btn', { hasText: /cancel/i }).first().click();
  await dana.page.waitForTimeout(700);
  await shot(dana.page, 'ab-cancel');
  await dana.page.locator('button:visible', { hasText: /^(Cancel (this )?gig|Yes, cancel|Cancel the gig)/i }).last().click();
  await until(async () => (await busyIn(ff)).map((b) => b.date).join() === ymd(day(12)), 'the canceled gig’s busy time to go');

  // Sam stops sharing (Calendar ⋮ → My other bands): everything goes. Hiding takes the marks off this phone's calendar.
  await month(sam.page);
  await sam.page.click('#cal-viewbar .cal-more');
  assert.match(flat(await sam.page.innerText('#cal-more-menu [data-k="otherbands"]')), /My other bands Shown on your calendar · busy times shared/);
  await sam.page.click('#cal-more-menu [data-k="otherbands"]');
  await sam.page.waitForSelector('#oab-settings');
  assert.deepEqual(await sam.page.$$eval('#oab-settings .oab-band', (c) => c.map((x) => [x.parentElement.innerText.trim(), x.checked])), [['Fictional Fridays', true], ['Second Set', false]]);
  await shot(sam.page, 'ab-settings-dark');
  assert.deepEqual(await hardToRead(sam.page), [], 'My other bands, dark');
  await sam.page.locator('#oab-settings .oab-ticks label', { hasText: 'Fictional Fridays' }).click();
  await sam.page.click('#oab-settings .oab-show');
  await sam.page.click('#oab-settings .oab-save');
  await waitForToast(sam.page, (t) => t.text === 'Saved');
  await until(async () => (await busyIn(ff)).length === 0, 'Sam’s busy times to go');
  await sam.page.waitForFunction(() => !document.querySelector('#sc-cal .oab-pip'), null, { timeout: 10000 });
  // Asked once: reopening the app doesn't ask again.
  await openIn(sam.page, 'Fictional Fridays'); await month(sam.page); await sam.page.waitForTimeout(4500);
  assert.equal(await sam.page.locator('#oab-ask').count(), 0);
  assert.equal(await agenda(sam.page, 9).then((r) => r.length), 1, 'only this band’s own date');
  for (const s of [rich, jo, sam, dana]) await s.ctx.close();
});

test('AB2 Rich leads two bands: booking the same Saturday twice is caught before it saves; a missing time says so without stopping; a gig on hold is never shared; light mode; no signal says the check may be out of date; Open in the other band', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('AB2-rich', [], null, CTX), p = rich.page;
  await J.startBand(rich, 'Rich Ortiz', 'rich@example.test', 'Fictional Fridays');
  await J.addGig(p, { months: 1, day: 16, name: 'Harbor Night', venue: 'The Fictional Pier', loadin: '5:00 PM', settime: '8:00 PM' });
  await J.addGig(p, { months: 1, day: 20, name: 'Garden Party', venue: 'Fictional Garden' });
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#home-menu-btn');
  await p.click('#home-menu-popup .hm-new-band');
  await p.waitForSelector('#oot-onboard .onb-band-name', { timeout: 15000 });
  await p.fill('#oot-onboard .onb-band-name', 'Silver Street');
  await p.click('#oot-onboard .onb-create-band');
  await J.waitOnb(p, 'none');
  await J.homeShows(p, 'Silver Street');
  // ASK-ON-OPEN: everything loads while Rich is on Home; opening Calendar later is what asks.
  await p.waitForTimeout(6000);
  assert.equal(await p.locator('#oab-ask').count(), 0, 'never asked on Home');
  await month(p);
  await p.waitForSelector('#oab-ask', { timeout: 15000 });
  assert.match(flat(await p.innerText('#oab-ask .oab-q')), /^Let Silver Street see when you’re booked with another band\?$/, 'only the band that would learn something');
  await p.click('#oab-ask .oab-yes');
  await waitForToast(p, (t) => /^Silver Street sees only/.test(t.text));

  // Booking Silver Street the same night, 7 PM: the form says so at once, and Save asks.
  const newGig = async (n) => { await month(p); await tile(p, n).click(); if (!(await p.locator('#evm.on').count())) { await p.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await p.waitForSelector('#evm.on'); } await p.locator('#evm button', { hasText: 'Show, performance' }).click(); await p.waitForSelector('#gd-name'); };
  await newGig(16);
  assert.match(flat(await p.innerText('#gd-body .oab-notes')), /^Fictional Fridays has a gig that day, from 5 PM\. Add a time here to check if they clash\.$/);
  await p.fill('#gd-name', 'Club set'); await p.fill('#gd-loadin', '7:00 PM'); await p.locator('#gd-loadin').blur();
  await p.waitForFunction(() => /Clash\. Fictional Fridays has a gig from 5 PM\./.test(document.querySelector('#gd-body .oab-notes').innerText), null, { timeout: 5000 });
  await shot(p, 'ab2-form-clash-dark');
  await p.click('#gig-detail-modal #gd-body button.sb');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /You’re already booked .*Fictional Fridays has a gig from 5 PM\./);
  await shot(p, 'ab2-save-warned-dark');
  await p.click('#app-confirm-cancel');
  const silver = await bandId('Silver Street');
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${silver}/events`)).length, 0, 'Go back saved nothing');
  assert.equal(await p.inputValue('#gd-name'), 'Club set', 'and kept what was typed');
  await p.click('#gig-detail-modal #gd-body button.sb');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  await p.click('#app-confirm-ok');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  assert.deepEqual(await agenda(p, 16), ['5:00 PM Load-in Harbor Night Clash FF Fictional Fridays Gig', '7:00 PM Load-in Club set Clash Gig'], 'both marked until one moves');
  await shot(p, 'ab2-agenda-clash-dark');

  // The other gig has no time: a quiet line, no question on Save. This one is on hold, so nobody is told of it.
  await newGig(20);
  await p.fill('#gd-name', 'Late lounge'); await p.fill('#gd-loadin', '9:00 PM'); await p.locator('#gd-loadin').blur();
  await p.locator('.oot-booking button[data-v="hold"]').click();
  await p.waitForFunction(() => /No time is set yet, so check if they clash\./.test(document.querySelector('#gd-body .oab-notes').innerText), null, { timeout: 5000 });
  await p.click('#gig-detail-modal #gd-body button.sb');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
  await until(async () => (await busyIn(silver)).length === 2, 'both Fictional Fridays gigs as busy times');
  assert.deepEqual((await busyIn(silver)).map((b) => [b.date, b.start]), [[ymd(day(16)), '5:00 PM'], [ymd(day(20)), 'TBD']]);

  // Light mode, the same screens.
  await light(p, true); await openIn(p, 'Silver Street');
  // A real tap on Home first: until a person taps, the app keeps returning to Home for its first second, and a script's tap doesn't count
  // as a person's (js/oot-app.js _ootUserNavAt), so the day it opened was closed again on a slow machine.
  await p.click('#tb-home');
  await p.waitForFunction((d) => events.some((e) => e.date === d) && OOT_ALL_BANDS_UI.dayItems(d).length === 1, ymd(day(16)), { timeout: 30000 });
  // ASK-NOT-OVER-A-DAY: Silver Street now has a gig Fictional Fridays would learn of, so the app has a question. Rich opens a day
  // straight away (a script picks the month and taps, quicker than a hand, so the day is always first): the question waits.
  await p.evaluate((n) => {
    document.getElementById('tb-cal').click(); const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); CY = d.getFullYear(); CM = d.getMonth(); rCal();
    Array.from(document.querySelectorAll('#sc-cal .dc')).find((d) => d.querySelector('.dn') && d.querySelector('.dn').textContent === String(n)).click();
  }, 16);
  await p.waitForSelector('#cal-drawer .oab-day', { timeout: 15000 });
  await p.waitForTimeout(5000);
  assert.equal(await p.locator('#oab-ask').count(), 0, 'no question over the day that is open');
  await J.openTab(p, 'home', '#home-menu-btn');
  await month(p);
  await p.waitForSelector('#oab-ask', { timeout: 15000 });
  assert.match(flat(await p.innerText('#oab-ask .oab-q')), /^Let Fictional Fridays see when you’re booked with another band\?$/);
  await p.click('#oab-ask .oab-no');
  await waitForToast(p, (t) => /^Not shared\./.test(t.text));
  await p.waitForSelector('#sc-cal .oab-pip'); await shot(p, 'ab2-month-light');
  await tile(p, 16).click(); await p.waitForSelector('#cal-drawer .oab-day'); await shot(p, 'ab2-day-light');
  await p.click('#cal-drawer .oab-day'); await p.waitForSelector('#oab-date'); await shot(p, 'ab2-sheet-light');
  assert.deepEqual(await hardToRead(p), [], 'the date sheet and the day behind it, light');
  assert.match(flat(await p.innerText('#oab-date .is-clash')), /Clash: Silver Street has a gig from 7 PM\./);
  await p.click('#oab-date .oab-close');
  await agenda(p, 16); await shot(p, 'ab2-agenda-light');
  // Every word of it can be read: 12 px or more for labels, 13 for sentences.
  const px = await p.$$eval('#cal-agenda .oab-clash, #cal-agenda .ag-band', (e) => e.map((x) => parseFloat(getComputedStyle(x).fontSize)));
  assert.ok(px.length && px.every((n) => n >= 12), 'sizes: ' + px);

  assert.deepEqual(await hardToRead(p), [], 'Agenda, light');
  await p.click('#cal-viewbar .cal-more'); await p.click('#cal-more-menu [data-k="otherbands"]'); await p.waitForSelector('#oab-settings'); await shot(p, 'ab2-settings-light');
  assert.deepEqual(await hardToRead(p), [], 'My other bands, light');
  await p.click('#oab-settings .oab-close');
  if (await p.locator('#cal-more-menu').count()) await p.click('#cal-more-menu .songs-sheet-x');
  await openProposalsMenu(p); await p.click('#proposals-list .r828-proposal-add-btn'); await p.waitForSelector('#reh-sheet .reh-date-row');
  await p.locator('#reh-sheet .reh-date').first().fill(ymd(day(16)));
  await p.waitForFunction(() => /Clash|gig/.test((document.querySelector('#reh-sheet .oab-notes') || {}).innerText || ''), null, { timeout: 5000 });
  await shot(p, 'ab2-proposal-light');
  assert.deepEqual(await hardToRead(p), [], 'the proposal form, light');
  await openIn(p, 'Silver Street');
  await agenda(p, 16);

  // No signal: the dates are still there, and the app says its check may be out of date.
  await rich.ctx.setOffline(true);
  await p.locator('#cal-agenda .ag-row.ag-k-otherband').first().click();
  await p.waitForSelector('#oab-date');
  assert.match(flat(await p.innerText('#oab-date')), /No fresh signal, so this may be out of date\./);
  await p.click('#oab-date .oab-close');
  await rich.ctx.setOffline(false);

  // Open in Fictional Fridays: the other band, on that gig.
  await p.locator('#cal-agenda .ag-row.ag-k-otherband').first().click();
  await p.click('#oab-date .oab-open');
  await p.waitForFunction(() => document.querySelector('#oot-band-bar .bb-name').textContent === 'Fictional Fridays' && document.querySelector('#gig-detail-modal.on') && /Harbor Night/.test(document.getElementById('gd-body').innerText), null, { timeout: 25000 });
  await rich.ctx.close();
});

// The bandleader, Dec 30: "if I'm in let's say five bands and each band has gigs scheduled will I see all five on each
// calendar ... I don't want to have to go to each separate band". Five bands, a gig in each on five nights running: from
// any of the five, Sam sees all five by name on one list, and reads each one without leaving. Dana made three of the
// bands and Rich two (an account starts up to three), in the app; nothing is seeded.
test('AB3 five bands, a gig in each on five nights: whichever band Sam has open, one calendar shows all five by name, in order, each readable in place; nobody sees Sam busy until Sam says so', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const dana = await J.phone('AB3-dana', [], null, CTX), rich = await J.phone('AB3-rich', [], null, CTX), sam = await J.phone('AB3-sam', [], null, CTX), p = sam.page;
  const BANDS = ['Alder Street', 'Ashen Sky', 'Copper Lane', 'Driftwood Five', 'Fictional Fridays'];   // two share the letters AS
  const GIGS = ['Monday club', 'Tuesday jam', 'Wednesday supper', 'Thursday porch', 'Friday late show'];
  for (const [i, b] of BANDS.entries()) {
    const leader = i < 3 ? dana : rich, d = leader.page;
    if (!i) await J.startBand(dana, 'Dana Reyes', 'dana.ab3@example.test', b);
    else if (i === 3) await J.startBand(rich, 'Rich Ortiz', 'rich.ab3@example.test', b);
    else {
      await J.openTab(d, 'home', '#home-menu-btn'); await d.click('#home-menu-btn'); await d.click('#home-menu-popup .hm-new-band');
      await d.waitForSelector('#oot-onboard .onb-band-name', { timeout: 15000 });
      await d.fill('#oot-onboard .onb-band-name', b); await d.click('#oot-onboard .onb-create-band');
      await J.waitOnb(d, 'none'); await J.homeShows(d, b);
      await month(d); await d.locator('#oab-ask .oab-no').click({ timeout: 9000 }).catch(() => {});   // asked once per new band
      await d.waitForSelector('#oab-ask', { state: 'detached' });
    }
    await J.addGig(d, { months: 1, day: 10 + i, name: GIGS[i], venue: 'Room ' + (i + 1), loadin: '6:00 PM', settime: '8:00 PM' });
    await J.join(sam, await J.inviteLink(d), 'Sam Okafor', 'sam.ab3@example.test', b);
  }
  let marks = null;
  for (const [k, here] of BANDS.entries()) {
    await openIn(p, here); await month(p);
    if (!k) { await p.waitForSelector('#oab-ask', { timeout: 15000 }); await p.click('#oab-ask .oab-no'); await p.waitForSelector('#oab-ask', { state: 'detached' }); }
    await p.waitForFunction(() => document.querySelectorAll('#sc-cal .oab-pip').length === 4, null, { timeout: 20000 });
    const got = [];
    for (let i = 0; i < 5; i++) if (i !== k) got.push(await tile(p, 10 + i).locator('.oab-mark').innerText());
    assert.equal(new Set(got).size, 4, here + ': no two bands share a tile (' + got.join(' ') + ')');
    if (!k) { marks = got; await shot(p, 'ab3-month-dark'); }
    for (let i = 0; i < 5; i++) {
      const rows = await agenda(p, 10 + i);
      assert.equal(rows.length, 1, here + ': one date on night ' + (i + 1));
      assert.ok(rows[0].includes(GIGS[i]) && /6:00 PM/.test(rows[0]) && !/Clash/.test(rows[0]), here + ': ' + rows[0]);
      assert.equal(rows[0].includes(BANDS[i]), i !== k, here + ': another band\'s gig says whose it is: ' + rows[0]);
    }
    if (!k) await shot(p, 'ab3-agenda-dark');
  }
  // The last band stays open while Sam reads the first band's gig: when and where, with a way to its own band.
  await p.locator('#cal-agenda .ag-day[data-date="' + ymd(day(10)) + '"] .ag-row').first().click();
  await p.waitForSelector('#oab-date');
  assert.match(flat(await p.innerText('#oab-date')), /Alder Street.*Monday club.*Load-in 6:00 PM.*Show 8:00 PM.*Where Room 1.*Open in Alder Street/i);
  await p.click('#oab-date .oab-close');
  assert.equal(await p.evaluate(() => document.querySelector('#oot-band-bar .bb-name').textContent), 'Fictional Fridays', 'still in the same band');
  for (const b of BANDS) assert.deepEqual(await busyIn(await bandId(b)), [], b + ' is told nothing');
  assert.equal(marks.length, 4);
  for (const s of [dana, rich, sam]) await s.ctx.close();
});
