// GIG-STATUS (Dec 21, beta plan): a bandleader marks a gig On hold, Confirmed or Paid; a bandmate sees it on their
// own phone (Gig details, and an On hold gig is marked in Agenda because it may not happen).
//
// Shortcuts a customer can't take, named per CLAUDE.md:
//   - emulator accounts (Firebase Auth emulator), as in every browser test.
// No seeded data: Pat starts the band, invites Jo and adds the gig in the app. No page.evaluate, except to set dark or
// light for the optional pictures (OOT_GIGSTATUS_SHOTS).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, editFromDetails } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'The Night Owls';
const PHONE = { viewport: { width: 412, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const SHOTS = process.env.OOT_GIGSTATUS_SHOTS || '';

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

async function shoot(page, name) {
  if (!SHOTS) return;
  for (const theme of ['dark', 'light']) {
    await page.evaluate((t) => { document.body.classList.toggle('light', t === 'light'); }, theme);   // pictures only
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + theme + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
async function closeGig(page) {
  await page.click('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]');
  await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'));
}
async function setBooking(page, label) {
  await J.openGig(page, { months: 1, day: 14 });
  await editFromDetails(page);
  await page.waitForSelector('#gig-detail-modal.on .oot-booking');
  await page.locator('#gig-detail-modal .oot-booking button', { hasText: label }).click();
  assert.equal(await page.getAttribute('#gig-detail-modal .oot-booking button[aria-pressed="true"]', 'data-v'), { 'On hold': 'hold', Confirmed: 'confirmed', Paid: 'paid' }[label]);
  await page.click('#gig-detail-modal #r366-gig-save');
  await page.waitForFunction(() => !document.querySelector('#gd-body .r366-gig-edit-hero'), null, { timeout: 10000 });
  await J.closeOverlays(page);
}
async function agendaRow(page, title) {
  await J.openTab(page, 'cal', '#sc-cal #cal-viewseg');
  if (await page.locator('#cal-viewseg button[data-v="agenda"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="agenda"]');
  const row = page.locator('#cal-agenda .ag-row', { hasText: title }).first();
  await row.waitFor({ timeout: 15000 });
  return row;
}
/** Month view → day 14's card in the drawer (GIG-STATUS-MONTH). */
async function monthCard(page) {
  await J.openTab(page, 'cal', '#sc-cal #cal-viewseg');
  if (await page.locator('#cal-viewseg button[data-v="month"][aria-pressed="false"]').count()) await page.click('#cal-viewseg button[data-v="month"]');
  await J.toMonth(page, 1);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: /^14$/ }) }).first().click();
  const card = page.locator('#cal-drawer .cal-event-detail-card').first();
  await card.waitFor({ state: 'visible' });
  return card;
}
async function detailsPill(page) {
  await J.openGig(page, { months: 1, day: 14 });
  const pill = page.locator('#gig-detail-modal.on .r366-gig-hero .oot-booking-pill');
  const text = (await pill.count()) ? (await pill.innerText()).trim() : '';
  return text;
}

/** Opens Gig details until the pill reads `want` (Jo's phone gets the change a moment after Pat saves). */
async function pillSoon(page, want) {
  let got = '';
  for (let i = 0; i < 10; i++) {
    got = await detailsPill(page);
    if (got === want) return got;
    await closeGig(page);
    await page.waitForTimeout(700);
  }
  return got;
}

test('GIGSTAT1 Pat marks a gig On hold, then Paid; Jo sees each on their own phone', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('GS-pat', [], null, PHONE);
  const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.gs@example.test', BAND);
  const link = await J.inviteLink(p);
  const jo = await J.phone('GS-jo', [], null, PHONE);
  const jp = jo.page;
  await J.join(jo, link, 'Jo Park', 'jo.gs@example.test', BAND);

  // A new gig: Booking starts at Confirmed (most gigs are entered once they're booked).
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await J.toMonth(p, 1);
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: /^14$/ }) }).first().click();
  await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 }).catch(() => {});
  if (!(await p.locator('#evm.on').count())) { await p.locator('#cal-drawer .cal-drawer-add-btn').first().click(); await p.waitForSelector('#evm.on'); }
  await p.locator('#evm button', { hasText: 'Show, performance' }).click();
  await p.waitForSelector('#gd-name');
  assert.equal(await p.getAttribute('#gd-body .oot-booking button[aria-pressed="true"]', 'data-v'), 'confirmed', 'a new gig starts Confirmed');
  await p.locator('#gd-body .oot-booking button', { hasText: 'On hold' }).click();   // the venue pencilled them in
  await p.fill('#gd-name', 'Harbor Lights Festival');
  await p.fill('#gd-venue', 'Pier 9 Stage');
  await p.click('#gig-detail-modal #gd-body button.sb');
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });

  // Jo: Agenda marks it On hold; Gig details says On hold. Jo has no way to change it (not a leader).
  let row = await agendaRow(jp, 'Harbor Lights Festival');
  await row.locator('.ag-hold', { hasText: 'On hold' }).waitFor({ timeout: 15000 });
  if (SHOTS) await shoot(jp, 'agenda-hold');
  // Month view: the day card marks it On hold too (GIG-STATUS-MONTH).
  let card = await monthCard(jp);
  assert.equal((await card.locator('.cal-hold').innerText()).trim(), 'On hold');
  if (SHOTS) { await jp.waitForTimeout(6000); await jp.locator('.oot-inapp-close, #oot-inapp-banner .close').first().click({ timeout: 1000 }).catch(() => {}); await card.scrollIntoViewIfNeeded(); await shoot(jp, 'month-hold'); }   // pictures only: wait for the toasts to clear
  await J.closeOverlays(jp);
  assert.equal(await detailsPill(jp), 'On hold');
  if (SHOTS) await shoot(jp, 'details-hold');
  await closeGig(jp);

  // Pat: the venue confirms → Confirmed. Jo's Agenda drops the mark; details say Confirmed.
  if (SHOTS) {
    await J.openGig(p, { months: 1, day: 14 }); await editFromDetails(p); await p.waitForSelector('#gig-detail-modal.on .oot-booking');
    await shoot(p, 'edit'); await J.closeOverlays(p);
  }
  await setBooking(p, 'Confirmed');
  row = await agendaRow(jp, 'Harbor Lights Festival');
  await jp.waitForFunction(() => { const r = [...document.querySelectorAll('#cal-agenda .ag-row')].find((x) => /Harbor Lights/.test(x.textContent)); return r && !r.querySelector('.ag-hold'); }, null, { timeout: 15000 });
  assert.equal(await pillSoon(jp, 'Confirmed'), 'Confirmed');
  await closeGig(jp);
  card = await monthCard(jp);
  assert.equal(await card.locator('.cal-hold').count(), 0, 'no mark once confirmed');
  await J.closeOverlays(jp);
  // GIG-STATUS-TELL: band chat tells Jo it's on (On hold → Confirmed).
  await J.openBandChat(jp);
  await jp.waitForFunction(() => /✅ Gig confirmed — Harbor Lights Festival/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });

  // After the show: Paid.
  await setBooking(p, 'Paid');
  assert.equal(await pillSoon(jp, '✓ Paid'), '✓ Paid');
  // Confirmed → Paid is bookkeeping: no second chat line.
  await J.openBandChat(jp);
  await jp.waitForTimeout(1500);
  assert.equal((await jp.innerText('#cmsgs')).split('Gig confirmed').length - 1, 1, 'one confirmed line, nothing for Paid');
  if (SHOTS) await shoot(jp, 'details-paid');
});
