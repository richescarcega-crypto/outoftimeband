// Browser story RM1: one bandleader job — manage the roster, move a gig, and know the right musicians got the change.
// Rich (owner) invites Dana ("for Dana") and Sam; the invitation shows Pending, then Accepted by Dana. Rich corrects
// Dana's band name and instrument. Rich moves Harbor Night and its load-in, reviews who's told, adds a note, taps
// Save and tell. Dana's alert opens that gig in that band (the alert's own link); she taps Got it; Rich sees who
// acknowledged, who still owes it, and what reached each phone. Rich removes Dana (named confirmation). Dana keeps her
// account, her personal calendar and her other band; she loses Fictional Fridays. A later change and a rehearsal
// nudge reach Sam only. Her old chat message still carries her name, marked "(left the band)".
//
// Shortcuts that remain (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build; three phones emulated with Playwright;
//   - the phone-alert sender is the real staging/push-worker code on localhost (push-sender.mjs), reading the local
//     emulator as the sender; OneSignal is stood in (the test reads the alerts it would send), configured by an injected window.OOT_BAND_PUSH (a staging build with staging/push.json sets the same);
//     no real phone is alerted — the "tap on the alert" is opening the exact link the alert carries;
//   - Firestore is read directly (rules off) only to check what was stored, and Dana's lost access is also checked
//     with a direct read as Dana (rules on). Nothing is written that way.
//
// Screenshots: OOT_WRITE_ROSTER_SAMPLES=1 writes them to docs/audit/2026-11-29-app-audit/samples/roster/.

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startPushSender } from './push-sender.mjs';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys, editFromCard, openInvite, openProposalsMenu, menuCameBack, editorReady } from './journeys.mjs';

// Gig changes only: adding a gig also sends a "new gig" alert request (event-added, ALERTS-PLAN step 1).
const gigChanges = (sender) => sender.got.filter((g) => g.body.kind === 'gig-change');
const gigAlerts = (sender) => sender.alerts.filter((a) => a.data && a.data.kind === 'gig-change');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_ROSTER_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'roster') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-roster-'));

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
const shot = async (page, name) => { await hideToast(page); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png') }); };
const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();

async function openDay(page, d) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, monthsFrom(d));
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d.getDate() + '$') }) }).first().click();
  await page.waitForTimeout(500);
}
/** After a reload, a musician in two bands may land on either: go to this one (Home ⋮ → Your bands). */
async function toBand(page, name) {
  await page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return !o || o.style.display === 'none' || o.getAttribute('data-onb') === 'choose-band'; }, null, { timeout: 15000 });
  if (await page.evaluate(() => { const o = document.getElementById('oot-onboard'); return !!o && o.style.display !== 'none' && o.getAttribute('data-onb') === 'choose-band'; })) {
    await page.locator('#oot-onboard .onb-band', { hasText: name }).click();
    await J.homeShows(page, name); return;
  }
  await page.waitForTimeout(1500);
  const on = await page.evaluate(() => (document.getElementById('sc-home') || {}).innerText || '');
  if (on.indexOf(name) < 0) await J.switchBand(page, name); else await J.homeShows(page, name);
}
/** Mates → Invite a musician → who it's for → Create → the link. */
async function invite(page, forName) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await openInvite(page);
  await page.waitForSelector('#oot-invite .inv-create');
  await page.fill('#oot-invite .inv-for', forName);
  await page.click('#oot-invite .inv-create');
  await page.waitForSelector('#oot-invite .inv-link');
  const link = await page.inputValue('#oot-invite .inv-link');
  return link;
}
const inviteRows = (page) => page.$$eval('#oot-invite .inv-row', (rs) => rs.map((r) => r.getAttribute('data-status') + ': ' + r.innerText.replace(/\s+/g, ' ').trim()));
const memberCard = (page, name) => page.locator('#ml .mc, #ml > div', { has: page.locator('.mbr-col') }).filter({ hasText: name }).first();
async function roster(page) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.waitForTimeout(400);
  return page.$$eval('#ml [data-mid]', (hs) => hs.filter((h) => h.querySelector('.mbr-col')).map((h) => h.innerText.replace(/\s+/g, ' ').trim()));
}

const ORDER = () => [...document.querySelectorAll('#band-roster-action-sheet .rm-group, #band-roster-action-sheet .songs-sheet-btn-label')].map((e) => e.textContent.trim());

test('RM1 invite → join → correct the roster name → move a gig and Save and tell → alert opens the gig → Got it → leader sees who acknowledged → remove → the next change reaches only who remains', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const sender = await startPushSender({ origin: server.origin });
  try { await rm1(sender); } finally { await sender.close(); }
});

async function rm1(sender) {
  const rich = await J.phone('RM-rich', [], null, CTX);
  const dana = await J.phone('RM-dana', [], null, CTX);
  const sam = await J.phone('RM-sam', [], null, CTX);
  await rich.ctx.addInitScript((url) => { window.OOT_BAND_PUSH = { url }; }, sender.url);   // a staging build with push.json
  const page = rich.page, dp = dana.page;

  // Dana already has her own band and a personal appointment (both must survive her removal from Rich's band).
  await J.startBand(dana, 'Dana', 'dana@example.test', 'Dana Duo');
  const T = new Date(new Date().setHours(12, 0, 0, 0)), A = plus(T, 4), B = plus(T, 6), C = plus(T, 8);
  await openDay(dp, A);
  // An empty day opens "Add an event" straight away; a day with events opens its list (+ Add event).
  if (!(await dp.locator('#evm.on').count())) await dp.locator('#cal-drawer .cal-drawer-add-btn').first().click();
  await dp.locator('#evm button[data-type="personal"]').click();
  await dp.fill('#oot-personal .ps-title', 'Dentist (fictional)');
  await dp.fill('#oot-personal .ps-start', '9'); await dp.fill('#oot-personal .ps-end', '10');
  // Sharing busy time starts on (BUSY-MARK-2); this one stays private: Dana unticks her band, as a person would.
  for (const box of await dp.$$('#oot-personal .ps-band:checked')) await box.uncheck();
  await dp.click('#oot-personal .ps-save');
  await waitForToast(dp, (t) => /^Saved — only you see it/.test(t.text));
  await J.closeOverlays(dp);

  // 1. Rich: the band, then invitations for Dana and Sam.
  await J.startBand(rich, 'Rich', 'rich@example.test', 'Fictional Fridays');
  const danaLink = await invite(page, 'Dana (drums)');
  assert.match((await inviteRows(page)).join(' | '), /^pending: Pending · for Dana \(drums\) · works until/);
  await shot(page, 'rm1-a-invitation-pending');
  await page.click('#oot-invite .inv-close');
  const samLink = await invite(page, 'Sam (bass)');
  await page.click('#oot-invite .inv-close');
  await J.join(dana, danaLink, 'Dana', 'dana@example.test', 'Fictional Fridays');
  await J.join(sam, samLink, 'Sam', 'sam@example.test', 'Fictional Fridays');
  const bandId = Object.entries(await listDocs(testEnv, 'bands')).find(([, b]) => b.name === 'Fictional Fridays')[0];
  // Pending → Accepted.
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await openInvite(page);
  await page.waitForSelector('#oot-invite .inv-row[data-status="accepted"]');
  const rows = await inviteRows(page);
  assert.ok(rows.some((r) => /^accepted: Accepted by Dana · .+ · for Dana \(drums\)/.test(r)), rows.join(' | '));
  assert.ok(rows.some((r) => /^accepted: Accepted by Sam/.test(r)), rows.join(' | '));
  await shot(page, 'rm1-b-invitations-accepted');
  // A third, unused invitation is canceled (named).
  await page.fill('#oot-invite .inv-for', 'Wrong person');
  await page.click('#oot-invite .inv-create');
  await page.waitForSelector('#oot-invite .inv-link');
  // Invite another (appfix-g): straight back to a fresh form for the next bandmate; this one is left with no name.
  await page.click('#oot-invite .inv-another');
  await page.waitForSelector('#oot-invite .inv-for');
  assert.equal(await page.inputValue('#oot-invite .inv-for'), '');
  await page.click('#oot-invite .inv-create');
  await page.waitForSelector('#oot-invite .inv-link');
  await page.click('#oot-invite .inv-close');
  // Mates ⋮ says the invitations are under Invitations (request 495). (CLOSE-BACK-ALL: closing Invite brings back the ⋮ it was
  // opened from, at once since MENU-RETURN-FLASH; a quick tap on ⋮ used to land in the 200 ms before it came back.)
  await page.locator('#band-roster-action-backdrop[data-oot-returned] #band-roster-action-sheet').waitFor({ state: 'visible', timeout: 4000 });
  assert.match(await page.innerText('#band-roster-action-sheet .rm-invite'), /Invitations\s+Invite a musician, check or cancel/);
  // MATES-MENU-ORDER (request 493): the leader's menu, most used first, set-once items lower.
  assert.deepEqual(await page.evaluate(ORDER), ['People', 'Invitations', 'Roles', 'Share contacts', 'You', 'How to pay me', 'My profile photo',
    'Band settings', 'Who can change setlists', 'Who sees the band’s money', 'Band logo', 'Band photo', 'Band name', 'Lessons for this tab', 'Send feedback']);
  await page.locator('#band-roster-action-sheet .rm-invite').click();
  await page.locator('#oot-invite .inv-row[data-status="pending"]', { hasText: 'Wrong person' }).locator('.inv-revoke').click();
  // The "Who is it for?" note is quoted in the message, not run into the title.
  assert.match(await page.innerText('#app-confirm'), /Cancel this invitation\?\s+Nobody will be able to join with the link for “Wrong person”\./);
  await page.click('#app-confirm-ok');
  await page.waitForSelector('#oot-invite .inv-row[data-status="canceled"]');
  // The unnamed one: no empty quotes.
  await page.locator('#oot-invite .inv-row[data-status="pending"]').filter({ hasNotText: 'for ' }).locator('.inv-revoke').click();
  assert.match(await page.innerText('#app-confirm'), /Cancel this invitation\?\s+Nobody will be able to join with this link\./);
  await page.click('#app-confirm-ok');
  await page.waitForFunction(() => document.querySelectorAll('#oot-invite .inv-row[data-status="canceled"]').length === 2);
  await page.click('#oot-invite .inv-close');
  await menuCameBack(page);   // CLOSE-BACK-ALL: back on the Mates ⋮ it was opened from; its × closes it
  // A musician's Mates ⋮ describes what a musician has there (no "Add members, send invites").
  await J.openTab(sam.page, 'band', '#band-roster-menu-btn');
  await sam.page.click('#band-roster-menu-btn');
  assert.equal((await sam.page.innerText('#band-roster-action-sheet .songs-sheet-sub')).trim(), 'Contacts, how to get paid, and your photo');
  // MATES-MENU-ORDER (request 493): the bandmate's short list, no headings.
  assert.deepEqual(await sam.page.evaluate(ORDER), ['Share contacts', 'How to pay me', 'My profile photo', 'Lessons for this tab', 'Send feedback']);
  assert.equal(await sam.page.locator('#band-roster-action-sheet .rm-invite').count(), 0);
  await sam.page.click('#band-roster-action-sheet .songs-sheet-x');

  // 2. Roles are clear; Rich corrects Dana's band name and instrument.
  let R = await roster(page);
  assert.ok(R.some((x) => /Rich Owner/.test(x)) && R.some((x) => /\bDana\b/.test(x)) && R.some((x) => /\bSam\b/.test(x)), R.join(' | '));
  // MATES-INSTRUMENT: a regular member has no label; the instrument (or a way to add it) is under the name.
  assert.ok(!R.some((x) => /Musician/.test(x)), 'no "Musician" label: ' + R.join(' | '));
  await shot(page, 'rm1-c-roster-before');
  const danaRow = page.locator('#ml [data-mid]', { hasText: 'Dana' }).first();
  await danaRow.locator('.oot-pop-kebab').tap();
  assert.deepEqual(await page.$$eval('.cal-ev-menu .cal-ev-item', (els) => els.map((e) => e.querySelector('.songs-sheet-btn-label').textContent.trim())), ['Edit name & instrument', 'Change role…', 'Remove from band…']);   // the standard ⋮ sheet (POP-MENUS-NAVY): labels without the icon
  await page.click('.cal-ev-menu .mbr-edit');
  await page.fill('#oot-mbr-edit .me-name', 'Dana Diaz');
  await page.fill('#oot-mbr-edit .me-inst', 'Drums');
  await page.click('#oot-mbr-edit .me-save');
  await waitForToast(page, (t) => t.text === 'Saved — Dana Diaz · Drums');
  await page.waitForFunction(() => /Dana Diaz/.test(document.getElementById('ml').innerText));
  await shot(page, 'rm1-d-roster-after-name');
  // Dana sees it too; a musician's own ⋮ only edits herself.
  await dp.reload(); await toBand(dp, 'Fictional Fridays');
  R = await roster(dp);
  assert.ok(R.some((x) => /\bDana Diaz\b/.test(x) && !/Musician/.test(x)), R.join(' | '));
  assert.equal(await dp.locator('#ml [data-mid]', { hasText: 'Sam' }).first().locator('.oot-pop-kebab').count(), 0, 'no ⋮ on someone else for a musician');
  // Database permissions: a musician can't rename Sam.
  const danaUid = Object.entries(await listDocs(testEnv, `bands/${bandId}/members`)).find(([, m]) => /Dana/.test(m.name))[0];
  const samUid = Object.entries(await listDocs(testEnv, `bands/${bandId}/members`)).find(([, m]) => /Sam/.test(m.name))[0];
  let denied = false;
  try { await testEnv.authenticatedContext(danaUid).firestore().doc(`bands/${bandId}/members/${samUid}`).update({ name: 'Hacked' }); } catch (e) { denied = true; }
  assert.ok(denied, 'rules: a musician cannot edit another member\'s name');

  // Dana posts in band chat (history that must survive her removal).
  await J.openBandChat(dp);
  await dp.fill('#cin', 'I can bring the spare snare (fictional)');
  await dp.click('#send-btn');
  await dp.waitForFunction(() => /spare snare/.test(document.getElementById('cmsgs').innerText), null, { timeout: 10000 });

  // 3. Rich books Harbor Night, then moves it and its load-in; reviews who's told; adds a note; Save and tell.
  await J.addGig(page, { months: monthsFrom(A), day: A.getDate(), name: 'Harbor Night', venue: 'Harbor Lights Supper Club', loadin: '5:30 PM', settime: '7:30 PM' });
  await openDay(page, A);
  await editFromCard(page, page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Harbor Night' }));
  await page.waitForSelector('#gig-detail-modal.on #gd-date'); await editorReady(page);
  await page.fill('#gd-date', ymd(B));
  await page.fill('#gd-loadin', '5:00 PM'); await page.locator('#gd-loadin').blur();
  await page.click('#r366-gig-save');
  await page.waitForSelector('#oot-edit-review .er-save');
  const who = await page.$$eval('#oot-edit-review .er-r', (cs) => cs.map((c) => c.closest('label').innerText.trim() + (c.checked ? ' ✓' : '')));
  assert.deepEqual(who.sort(), ['Dana Diaz ✓', 'Sam ✓'], 'both musicians, preselected');
  await page.fill('#oot-edit-review .er-note', 'Venue moved us; side entrance (fictional)');
  await shot(page, 'rm1-e-save-and-tell-review');
  assert.equal(await page.innerText('#oot-edit-review .er-save'), 'Save and tell 2 bandmates');
  await page.click('#oot-edit-review .er-save');
  const told = await waitForToast(page, (t) => /^Saved — 2 bandmates told/.test(t.text));
  assert.equal(told.text, 'Saved — 2 bandmates told in the app · phone alert sent to 2');
  assert.equal(gigChanges(sender).length, 1);
  assert.deepEqual(Object.keys(gigChanges(sender)[0].body).sort(), ['bandId', 'changeId', 'kind'], 'the app names only the event');
  assert.equal(gigAlerts(sender).length, 1);
  const alert1 = gigAlerts(sender)[0];
  assert.deepEqual(alert1.to.sort(), [danaUid, samUid].sort());
  assert.equal(alert1.title, 'Fictional Fridays: Harbor Night changed');
  assert.match(alert1.message, /Load-in: 5:30 PM → 5:00 PM[\s\S]*Venue moved us; side entrance/);

  // 4. Dana taps the alert (its own link) → that gig, in that band, with Got it — even from her other band.
  await J.switchBand(dp, 'Dana Duo');
  const link = new URL(alert1.url);
  assert.equal(link.searchParams.get('band'), bandId);
  const appUrl = new URL(J.appUrl());
  for (const [k, v] of link.searchParams) appUrl.searchParams.set(k, v);
  // A band switch can still be reloading the app as the link opens (CI: "page.goto: net::ERR_ABORTED"): open it again.
  await dp.goto(appUrl.href).catch(async (e) => { if (!/ERR_ABORTED|frame was detached/.test(String(e))) throw e; await dp.waitForTimeout(500); await dp.goto(appUrl.href); });
  try { await dp.waitForSelector('#gig-detail-modal.on #oot-gc-box .gc-ack', { timeout: 30000 }); }
  catch (e) {   // what Dana's app was doing, if the alert's link didn't open the gig
    await dp.screenshot({ path: path.join(OUT, 'DEBUG-deeplink.png') });
    console.log('DEBUG', JSON.stringify(await dp.evaluate(() => ({ url: location.href, onb: (document.getElementById('oot-onboard') || {}).getAttribute && document.getElementById('oot-onboard').getAttribute('data-onb'), onbShown: (document.getElementById('oot-onboard') || { style: {} }).style.display, band: typeof _ootBandIdNow === 'function' ? _ootBandIdNow() : '', mode: _ootIsBandMode(), bands: (OOT_ONB.bands || []).map((b) => b.bandId + ':' + b.memberId), notices: Object.keys(_ootNotices.byBand).map((k) => k + '=' + _ootNotices.byBand[k].map((n) => n.id).join(',')), done: _ootDeepLinkDone, opening: _ootDeepLinkOpening, modal: document.getElementById('gig-detail-modal').classList.contains('on'), title: (document.getElementById('gd-title') || {}).textContent }))));
    throw e;
  }
  assert.equal(await dp.innerText('#gig-detail-modal .r366-gig-title'), 'Harbor Night');
  assert.match(flat(await dp.innerText('#oot-gc-box')), /Load-in: 5:30 PM → 5:00 PM/);
  assert.ok(!/open=gigchange/.test(dp.url()), 'the alert\'s link is cleared after it opens (a reload doesn\'t repeat it)');
  await shot(dp, 'rm1-f-dana-alert-opens-gig');
  await dp.click('#oot-gc-box .gc-ack');
  await dp.waitForSelector('#oot-gc-box .gc-acked');
  await shot(dp, 'rm1-g-dana-got-it');

  // 5. Rich: who acknowledged, who still owes it, and what reached each phone.
  await openDay(page, B);
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title', { hasText: 'Harbor Night' }).click();
  await page.waitForFunction(() => /Acknowledged \(1\)/.test((document.querySelector('#oot-gc-box [data-group="acknowledged"]') || {}).innerText || ''), null, { timeout: 15000 });
  const status = await page.evaluate(() => Array.from(document.querySelectorAll('#oot-gc-box .gc-group')).map((g) => g.getAttribute('data-group') + ': ' + g.innerText.replace(/\s+/g, ' ').trim()));
  assert.ok(status.some((s) => /^acknowledged: Acknowledged \(1\) Dana Diaz 📱 alert sent/.test(s)), status.join(' | '));
  assert.ok(status.some((s) => /^waiting: Not opened \(1\) Sam 📱 alert sent/.test(s)), status.join(' | '));
  await shot(page, 'rm1-h-leader-acknowledged');
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();

  // 6. Rich removes Dana (named confirmation).
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await page.locator('#ml [data-mid]', { hasText: 'Dana Diaz' }).first().locator('.oot-pop-kebab').tap();
  await page.click('.cal-ev-menu .mbr-remove');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  const confirmText = flat(await page.innerText('#app-confirm'));
  assert.match(confirmText, /Remove Dana Diaz from Fictional Fridays\?/);
  assert.match(confirmText, /loses access to Fictional Fridays and stops getting its notices, rehearsal nudges and phone alerts/);
  assert.match(confirmText, /Their account, personal calendar and other bands are not affected/);
  await shot(page, 'rm1-i-remove-confirmation');
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text === 'Dana Diaz removed from Fictional Fridays');
  await page.waitForFunction(() => !/Dana Diaz/.test(document.getElementById('ml').innerText), null, { timeout: 10000 });
  R = await roster(page);
  assert.ok(!R.some((x) => /Dana/.test(x)) && R.some((x) => /\bSam\b/.test(x)), R.join(' | '));
  await shot(page, 'rm1-j-roster-after-removal');

  // Dana: account, personal calendar and her own band intact; Fictional Fridays gone; no access in the database.
  await dp.goto(J.appUrl()); await J.homeShows(dp, 'Dana Duo');
  await J.openTab(dp, 'home', '#home-menu-btn');
  await dp.click('#home-menu-btn');
  const canSwitch = await dp.locator('#home-menu-popup button', { hasText: 'Your bands' }).count();
  if (canSwitch) {
    await dp.locator('#home-menu-popup button', { hasText: 'Your bands' }).click();
    await J.waitOnb(dp, 'choose-band');
    assert.ok(!/Fictional Fridays/.test(await dp.innerText('#oot-onboard')), 'Fictional Fridays is no longer among her bands');
    await dp.locator('#oot-onboard .onb-band', { hasText: 'Dana Duo' }).click();
    await J.homeShows(dp, 'Dana Duo');
  } else await J.closeSheet(dp);
  await openDay(dp, A);
  assert.match(await dp.innerText('#cal-drawer'), /Dentist \(fictional\)/, 'her personal calendar is untouched');
  let lost = false;
  try { await testEnv.authenticatedContext(danaUid).firestore().doc(`bands/${bandId}/events/x`).get(); } catch (e) { lost = true; }
  assert.ok(lost, 'rules: Dana can no longer read Fictional Fridays');
  await shot(dp, 'rm1-k-dana-after-removal');

  // 7. A later change and a rehearsal nudge reach Sam only.
  await openDay(page, B);
  await editFromCard(page, page.locator('#cal-drawer .cal-event-detail-card', { hasText: 'Harbor Night' }));
  await page.waitForSelector('#gig-detail-modal.on #gd-loadin');
  await page.fill('#gd-loadin', '4:30 PM'); await page.locator('#gd-loadin').blur();
  await page.click('#r366-gig-save');
  await page.waitForSelector('#oot-edit-review .er-save');
  assert.deepEqual(await page.$$eval('#oot-edit-review .er-r', (cs) => cs.map((c) => c.closest('label').innerText.trim())), ['Sam'], 'only who remains');
  await page.click('#oot-edit-review .er-save');
  await waitForToast(page, (t) => t.text === 'Saved — 1 bandmate told in the app · phone alert sent to 1');
  assert.deepEqual(gigAlerts(sender)[1].to, [samUid]);
  const notices = Object.values(await listDocs(testEnv, `bands/${bandId}/gigNotices`));
  assert.deepEqual(notices.filter((n) => n.changeId === gigChanges(sender)[1].body.changeId).map((n) => n.to), [samUid], 'no notice for Dana');
  // Rehearsal nudge: Rich proposes; Sam hasn't answered → Nudge 1 member (Sam); the alert goes to Sam only.
  await J.openTab(page, 'cal', '#calendar-hero');
  await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="proposals"]');
  await page.click('#proposals-list .r828-proposal-add-btn');   // Rehearsal proposals → + New proposal
  await page.fill('#reh-sheet .reh-field-title', 'Horn sectional');
  await page.locator('#reh-sheet .reh-date-row').first().locator('.reh-date').fill(ymd(C));
  await page.click('#reh-sheet .reh-save-proposal');
  await waitForToast(page, (t) => t.text.includes('Proposal posted'));
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible()) await page.click('#proposals-list .r828-proposal-close-btn');
  await openProposalsMenu(page);   // nothing for Rich to do yet (Sam owes a vote): ⋮ → Rehearsal proposals → its title
  await page.locator('#proposals-list .reh-open-status', { hasText: 'Horn sectional' }).click();
  await page.waitForSelector('#reh-sheet[data-status-sheet="1"] .reh-nudge');
  assert.equal(await page.innerText('#reh-sheet .reh-count'), '1 of 2 responded');
  await page.click('#reh-sheet .reh-nudge');
  await page.waitForSelector('#reh-sheet .reh-send-reminders');
  assert.equal(await page.innerText('#reh-sheet .reh-remind-names'), 'Sam');
  await page.click('#reh-sheet .reh-send-reminders');
  const nt = await waitForToast(page, (t) => t.text.startsWith('Nudge sent'));
  assert.equal(nt.text, 'Nudge sent to Sam · phone alert sent to Sam');
  const posted = sender.alerts.find((a) => /proposed a rehearsal$/.test(a.title));
  assert.ok(posted, 'posting the proposal alerted who was asked');
  assert.deepEqual(posted.to, [samUid]);
  assert.equal(posted.title, 'Fictional Fridays: Rich proposed a rehearsal');
  const nudgeReq = sender.got[sender.got.length - 1].body;
  assert.equal(nudgeReq.kind, 'reminder');
  assert.equal(nudgeReq.reminderIds.length, 1);
  const nudge = sender.alerts[sender.alerts.length - 1];
  assert.deepEqual(nudge.to, [samUid]);
  assert.equal(nudge.title, 'Fictional Fridays: please answer · Horn sectional');
  // Sam taps that alert: the proposal's status, in that band.
  const nl = new URL(nudge.url); const su = new URL(J.appUrl()); for (const [k, v] of nl.searchParams) su.searchParams.set(k, v);
  await sam.page.goto(su.href);
  await sam.page.waitForSelector('#reh-sheet[data-status-sheet="1"] [data-reh-action="vote"]', { timeout: 30000 });
  assert.match(await sam.page.innerText('#reh-sheet .reh-card'), /Horn sectional/);
  await shot(sam.page, 'rm1-l-sam-nudge-opens-proposal');

  // 8. History stays: Dana's old message still shows her name, marked as having left.
  if (await page.locator('#reh-sheet').count()) await page.click('#reh-sheet button[aria-label="Close"]');
  await J.openBandChat(page);
  await page.waitForFunction(() => /spare snare/.test(document.getElementById('cmsgs').innerText), null, { timeout: 15000 });
  assert.match(await page.innerText('#cmsgs'), /Dana \(left the band\)\nI can bring the spare snare/);
  await shot(page, 'rm1-m-history-left-the-band');
  for (const s of [rich, dana, sam]) await s.ctx.close();
}
