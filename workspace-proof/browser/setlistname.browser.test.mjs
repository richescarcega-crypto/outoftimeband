// Browser story SETLIST-PILL-NAME and SETLIST-ONE-PER-GIG (Dec 10). Rich (leader) starts a band, Dana (musician) joins,
// Rich books a gig on the Calendar and makes its setlist from the gig's card. The card's button reads "♫ Add setlist", then
// "♫ View setlist" for both of them (the setlist's name is the button's accessible name and tooltip); the setlist is named
// after the gig, with no " · date"; its header's gig line does not repeat the title ("Gig · venue · city · date") and reads
// the live gig, so renaming the gig brings the title back. A long gig title stays on one line, cut with an ellipsis. Then
// Rich links a second setlist to the same gig: the picker says the gig "has a setlist" and asks before replacing it;
// "Keep it" leaves the old choice, "Replace" unlinks the first setlist (kept) and Dana's card opens the new one.
//
// Shortcuts a customer can't take (named, per CLAUDE.md): `?accounts=1` and the emulator test build (sign-up with
// fictional emails against the local Auth/Firestore emulators); the Firestore reads that check what was saved are the
// test's own (listDocs), not the app's; page.evaluate calls two app functions read-only (the band id, for those reads,
// and the app's date format, for the expected header text); a fresh browser context stands in for each person's phone. No seeded data:
// the band, the gig, the setlists and the invite are all made by tapping through the app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, waitForToast } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const BAND = 'Fictional Pier Players';
const CTX = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_SETLISTNAME_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-setlistname-'));
const LONG = 'The Extremely Long Fictional Harbor Lights Anniversary Night at the Pier';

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

const shot = async (page, name, el) => {
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  await page.waitForTimeout(300);
  if (el) await page.locator(el).first().screenshot({ path: path.join(OUT, name + '.png') });
  else await page.screenshot({ path: path.join(OUT, name + '.png') });
};
async function openDay(page, months, day) {
  await J.openTab(page, 'cal', '#sc-cal .dc');
  await J.toMonth(page, months);
  await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
}
const pill = (page) => page.locator('#cal-drawer .r633-setlist-pill').first();
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const oneLine = (page, sel) => page.$eval(sel, (el) => {
  const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
  return { nowrap: cs.whiteSpace === 'nowrap', ellipsis: cs.textOverflow === 'ellipsis', cut: el.scrollWidth > el.clientWidth + 1, h: el.getBoundingClientRect().height, lh, inView: el.getBoundingClientRect().right <= window.innerWidth + 1 };
});

test('SN1 a gig\'s setlist button reads View setlist for leader and musician; the setlist is named after the gig; its header does not say the title twice and follows a renamed gig; one setlist per gig, replaced only when asked', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const rich = await J.phone('SN1-rich', [], null, CTX), dana = await J.phone('SN1-dana', [], null, CTX);
  const page = rich.page, dp = dana.page;
  await J.startBand(rich, 'Rich', 'rich@example.test', BAND);
  await J.join(dana, await J.inviteLink(page), 'Dana', 'dana@example.test', BAND);
  const bandId = await page.evaluate(() => _ootBandIdNow());   // read only to check the saved records
  await J.addGig(page, { months: 1, day: 14, name: 'Harbor Night', venue: 'Pier Room', city: 'Bayview', settime: '8:00 PM' });
  const fmt = await page.evaluate(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(14); const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-14'; return fmtGigDateForNotif(iso); });

  // 1. The gig's card, no setlist yet: "♫ Add setlist" beside "Make flyer", both in sentence case.
  await openDay(page, 1, 14);
  await page.waitForFunction(() => /^Make flyer$/.test(((document.querySelector('#cal-drawer .r633-flyer-pill') || {}).textContent || '').trim()), null, { timeout: 15000 });
  assert.equal(flat(await pill(page).innerText()), '♫ Add setlist');
  assert.equal(await pill(page).getAttribute('aria-label'), null, 'Add setlist says what it does');
  await shot(page, 'after-gig-card-add-setlist', '#cal-drawer .cal-event-detail-card');

  // 2. Add setlist: the name offered is the gig's title alone.
  await pill(page).click();
  await page.waitForSelector('#app-prompt-input', { state: 'visible' });
  assert.equal(await page.inputValue('#app-prompt-input'), 'Harbor Night', 'no " · date" on the default name');
  await page.click('#app-prompt-ok');
  await waitForToast(page, (t) => t.text === 'Linked setlist created');
  await page.waitForSelector('#sll .expanded-setlist-header .sl-gig-line', { timeout: 15000 });
  const line = flat(await page.innerText('#sll .expanded-setlist-header .sl-gig-line'));
  assert.equal(line, `Gig · Pier Room · Bayview · ${fmt}`, 'the header does not repeat the gig title');
  await shot(page, 'after-setlist-header', '#sll .expanded-setlist-header');
  const sets1 = Object.values(await listDocs(testEnv, `bands/${bandId}/setlists`));
  assert.deepEqual(sets1.map((s) => s.name), ['Harbor Night']);

  // 3. Back on the card, for the leader and for the musician: "♫ View setlist", the name as its accessible name.
  await openDay(page, 1, 14);
  assert.equal(flat(await pill(page).innerText()), '♫ View setlist');
  assert.equal(await pill(page).getAttribute('aria-label'), 'View setlist: Harbor Night');
  assert.equal(await pill(page).getAttribute('title'), 'View setlist: Harbor Night');
  await shot(page, 'after-gig-card-leader', '#cal-drawer .cal-event-detail-card');
  await openDay(dp, 1, 14);
  await dp.waitForSelector('#cal-drawer .r633-setlist-pill', { timeout: 15000 });
  assert.equal(flat(await pill(dp).innerText()), '♫ View setlist', 'a musician reads the same words');
  assert.equal(await pill(dp).getAttribute('aria-label'), 'View setlist: Harbor Night');
  await shot(dp, 'after-gig-card-member', '#cal-drawer .cal-event-detail-card');
  await pill(dp).click();
  await dp.waitForSelector('#sll .expanded-setlist-header .sl-gig-line', { timeout: 15000 });
  assert.equal(flat(await dp.innerText('#sll .expanded-setlist-header .sl-gig-line')), `Gig · Pier Room · Bayview · ${fmt}`, 'Dana\'s phone shows the same header');

  // 4. The gig's page shows the same button.
  await openDay(page, 1, 14);
  await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
  await page.waitForSelector('#gig-detail-modal.on #r366-gig-setlist');
  assert.equal(flat(await page.innerText('#r366-gig-setlist')).toLowerCase(), '♫ setlist view setlist');   // the tile's title is a COLOUR-E section title, drawn in capitals
  assert.equal(await page.getAttribute('#r366-gig-setlist', 'aria-label'), 'View setlist: Harbor Night');
  await J.closeOverlays(page);

  // 5. Rich renames the gig: the setlist keeps its name, and its header now names the gig, read live.
  await openDay(page, 1, 14);
  await page.locator('#cal-drawer .cal-event-detail-card .cal-ev-kebab').first().click();
  await page.locator('.cal-ev-menu .cal-ev-edit-item').click();
  await page.waitForSelector('#gig-detail-modal.on #gd-name');
  await page.fill('#gd-name', 'Harbor Night Late Show');
  await page.click('#gig-detail-modal #r366-gig-save');
  await page.waitForTimeout(1200);
  await J.closeOverlays(page);
  await openDay(page, 1, 14);
  await pill(page).click();
  await page.waitForFunction((want) => ((document.querySelector('#sll .expanded-setlist-header .sl-gig-line') || {}).textContent || '').replace(/\s+/g, ' ').trim() === want,
    `Harbor Night Late Show · Pier Room · Bayview · ${fmt}`, { timeout: 15000 }).catch(() => {});
  assert.equal(flat(await page.innerText('#sll .expanded-setlist-header .sl-gig-line')), `Harbor Night Late Show · Pier Room · Bayview · ${fmt}`, 'the renamed gig\'s title shows');

  // 6. A long gig title: the default name is the whole title; the header and the button stay on one line.
  await J.addGig(page, { months: 1, day: 20, name: LONG, venue: 'Harbor Lights', city: 'Bayview' });
  await openDay(page, 1, 20);
  await pill(page).click();
  await page.waitForSelector('#app-prompt-input', { state: 'visible' });
  assert.equal(await page.inputValue('#app-prompt-input'), LONG);
  await page.click('#app-prompt-ok');
  await waitForToast(page, (t) => t.text === 'Linked setlist created');
  await page.waitForSelector('#sll .expanded-setlist-header .sl-gig-line', { timeout: 15000 });
  // Request 494: open, the whole name shows, on as many lines as it needs.
  const title = await page.$eval('#sll .expanded-setlist-header .sl-name', (el) => { const r = el.getBoundingClientRect(); return { text: el.textContent, cut: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1, size: getComputedStyle(el).fontSize, inView: r.left >= 0 && r.right <= window.innerWidth + 1 }; });
  assert.deepEqual(title, { text: LONG, cut: false, size: '20px', inView: true }, 'long setlist name: whole');
  // SETLIST-SUB-CUT (Dec 24): the gig line may wrap to two lines rather than being cut; it is whole and in view.
  const gl = await page.$eval('#sll .expanded-setlist-header .sl-gig-line', (el) => { const cs = getComputedStyle(el), lh = parseFloat(cs.lineHeight); const r = el.getBoundingClientRect(); return { wrap: cs.whiteSpace, lines: Math.round(r.height / lh), cut: el.scrollHeight > el.clientHeight + 1, inView: r.right <= window.innerWidth + 1 }; });
  assert.ok(gl.wrap === 'normal' && gl.lines <= 2 && !gl.cut && gl.inView, 'gig line: whole, on at most two lines: ' + JSON.stringify(gl));
  assert.match(flat(await page.innerText('#sll .expanded-setlist-header .sl-gig-line')), /^Gig · Harbor Lights · Bayview · /);
  await shot(page, 'after-setlist-header-long', '#sll .expanded-setlist-header');
  await openDay(page, 1, 20);
  assert.equal(flat(await pill(page).innerText()), '♫ View setlist');
  assert.equal(await pill(page).getAttribute('aria-label'), 'View setlist: ' + LONG);
  const pb = await pill(page).boundingBox();
  assert.ok(pb.height < 48 && pb.x + pb.width <= 390, 'the button stays one line inside the phone: ' + JSON.stringify(pb));
  await shot(page, 'after-gig-card-long', '#cal-drawer .cal-event-detail-card');

  // 7. One setlist per gig: a second setlist, linked from its LINKED GIG picker, asks before replacing.
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  await page.click('#setlists-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await page.fill('#r636-setlist-name', 'Backup set');
  await page.click('#r636-create-save');
  await page.waitForSelector('#sl-linked-gig', { state: 'visible', timeout: 15000 });
  const opts = await page.$$eval('#sl-linked-gig option', (o) => o.map((x) => ({ v: x.value, t: x.textContent })));
  const harbor = opts.find((o) => /Harbor Night Late Show/.test(o.t));
  assert.match(harbor.t, / · has a setlist$/, 'the picker says the gig has a setlist: ' + harbor.t);
  assert.ok(opts.filter((o) => o.v).every((o) => / · has a setlist$/.test(o.t)), 'both gigs have one: ' + JSON.stringify(opts));
  await page.selectOption('#sl-linked-gig', harbor.v);
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm-message'), /^Replace “Harbor Night” as this gig’s setlist\?$/);
  await shot(page, 'after-replace-ask');
  await page.click('#app-confirm-cancel');
  await page.waitForTimeout(600);
  assert.equal(await page.inputValue('#sl-linked-gig'), '', 'Keep it: the previous choice stays');
  let docs = Object.values(await listDocs(testEnv, `bands/${bandId}/setlists`));
  assert.equal(docs.find((s) => s.name === 'Harbor Night').linkedGigId, harbor.v, 'nothing changed');
  assert.ok(!docs.find((s) => s.name === 'Backup set').linkedGigId);
  await page.selectOption('#sl-linked-gig', harbor.v);
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.click('#app-confirm-ok');
  await waitForToast(page, (t) => t.text === 'Setlist linked to gig');
  docs = Object.values(await listDocs(testEnv, `bands/${bandId}/setlists`));
  assert.equal(docs.find((s) => s.name === 'Backup set').linkedGigId, harbor.v, 'the new setlist is the gig\'s');
  assert.ok(!docs.find((s) => s.name === 'Harbor Night').linkedGigId, 'the old one is unlinked');
  assert.equal(docs.length, 3, 'and kept');

  // 8. Dana's phone: the gig's card opens the new setlist.
  await openDay(dp, 1, 14);
  await dp.waitForFunction(() => (document.querySelector('#cal-drawer .r633-setlist-pill') || { getAttribute: () => '' }).getAttribute('aria-label') === 'View setlist: Backup set', null, { timeout: 15000 });
  await pill(dp).click();
  await dp.waitForSelector('#sll .expanded-setlist-header', { timeout: 15000 });
  assert.match(flat(await dp.innerText('#sll .expanded-setlist-header')), /Backup set/);
  assert.match(flat(await dp.innerText('#sll .expanded-setlist-header .sl-gig-line')), /^Harbor Night Late Show · Pier Room · Bayview · /);

  // 9. The New setlist sheet's LINKED GIG list says the same and asks the same: Keep it leaves the sheet open, unsaved.
  await page.click('#se .setlist-edit-x-r886').catch(() => {});
  await J.closeOverlays(page);
  await J.openTab(page, 'sets', '#setlists-menu-btn');
  await page.click('#setlists-menu-btn');
  await page.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await page.fill('#r636-setlist-name', 'Encore set');
  const cOpts = await page.$$eval('#r636-setlist-gig option', (o) => o.map((x) => ({ v: x.value, t: x.textContent })));
  assert.match(cOpts.find((o) => o.v === harbor.v).t, / · has a setlist$/, JSON.stringify(cOpts));
  await page.selectOption('#r636-setlist-gig', harbor.v);
  await page.click('#r636-create-save');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(await page.innerText('#app-confirm-message'), /^Replace “Backup set” as this gig’s setlist\?$/);
  await page.click('#app-confirm-cancel');
  await page.waitForTimeout(800);
  assert.ok(await page.isVisible('#r636-setlist-name'), 'Keep it: the sheet stays open');
  assert.equal(Object.values(await listDocs(testEnv, `bands/${bandId}/setlists`)).length, 3, 'nothing created');
  await page.click('#r636-create-x');
  await rich.ctx.close(); await dana.ctx.close();
});

// SN2 (CREATE-NAME-SELECT, Dec 29): a busy phone. The full test caught "NYE Countdown Set" saved as "n Set": the sheet's
// own late "select the offered name" ran while the name was being typed. SHORTCUT: the page's 60 ms timers are held for
// 700 ms, to stand in for a slow phone at the same moment every run.
test('SN2 on a slow phone, typing a new setlist\'s name at once keeps every letter; left alone, the offered name is still selected', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('SN2-pat', [], null, CTX), p = pat.page;
  await J.startBand(pat, 'Pat', 'pat@example.test', BAND);
  await J.addGig(p, { months: 1, day: 14, name: 'Harbor Night', venue: 'Pier Room', city: 'Bayview', settime: '8:00 PM' });
  await J.openTab(p, 'sets', '#sll');
  await p.evaluate(() => { const real = window.setTimeout; window.setTimeout = (f, ms, ...a) => real(f, ms === 60 ? 700 : ms, ...a); });
  const box = p.locator('#r636-setlist-name'), add = p.locator('#sll .oot-needsl .nsl-row .nsl-add').first();
  await add.click();
  await box.selectText();
  await box.pressSequentially('NYE Count', { delay: 20 });
  await p.waitForTimeout(900);   // the late timer runs in the middle of the name
  await box.pressSequentially('down Set', { delay: 20 });
  assert.equal(await box.inputValue(), 'NYE Countdown Set', 'no letters lost');
  // Nobody typing: the offered name is selected, so the first letter replaces it.
  await p.click('#r636-create-x');
  await add.click();
  await p.waitForTimeout(900);
  assert.deepEqual(await box.evaluate((e) => [document.activeElement === e, e.selectionStart, e.selectionEnd === e.value.length, e.value]), [true, 0, true, 'Harbor Night']);
});
