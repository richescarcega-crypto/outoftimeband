// Browser story NG1 (NEXTGIG-PILL) and the Mates Contacts icon (CONTACT-ICON), on a Galaxy-sized phone, dark and light.
// Rich (Dec 6): keep Calendar's Next gig only if one tap jumps the calendar to the next gig; make it a compact header
// action, "Next gig · Dec 12", with the real date, hidden when there's no upcoming gig. And: Contacts gets a contact-card
// icon (a person and two detail lines in a rounded rectangle) instead of the yellow telephone.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - the band-start approval is off (composeBrowserRules default; proved in R24/UPG6);
//   - page.evaluate reads which month the calendar shows (CY, CM) and the icon's computed style; nothing is called;
//   - months are changed by a mouse swipe on the calendar (journeys.toMonth), standing in for a finger.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_WRITE_NEXTGIG_SAMPLES === '1' ? path.join(REPO_ROOT, 'docs', 'audit', '2026-11-29-app-audit', 'samples', 'nextgig') : fs.mkdtempSync(path.join(os.tmpdir(), 'oot-nextgig-'));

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

async function setLight(page, on) {
  if (await page.evaluate(() => document.body.classList.contains('light')) === on) return;
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display Mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((v) => document.body.classList.contains('light') === v, on);
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}
const shot = async (page, name, clip) => { await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name + '.png'), clip }); };

test('NG1 Calendar header: "Next gig · <date>" jumps the calendar to the next gig from months away and opens it; hidden with no gig. Mates: Contacts has a contact-card icon. Galaxy, dark and light', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('NG1-pat', [], null, GALAXY);
  const p = pat.page; p.on('dialog', (d) => d.dismiss().catch(() => {}));
  await J.startBand(pat, 'Pat Rivera', 'pat.ng@example.test', 'Harbor Street Band');

  // No upcoming gig: no Next gig action.
  await J.openTab(p, 'cal', '#sc-cal .dc');
  assert.ok(!(await p.isVisible('#cal-next-gig-widget')), 'hidden when there is no upcoming gig');

  // A gig next month on the 12th.
  await J.addGig(p, { months: 1, day: 12, name: 'Pier Street Social', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  const want = await p.evaluate(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(12); return { label: 'Next gig · ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), ym: d.getFullYear() * 12 + d.getMonth() }; });
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await p.waitForSelector('#cal-next-gig-widget:visible');
  assert.equal((await p.innerText('#cal-next-gig-widget')).trim(), want.label, 'compact, with the real date');
  const h = (await p.locator('#cal-next-gig-widget').boundingBox()).height;
  assert.ok(h >= 40 && h <= 48, 'compact and tappable: ' + h + ' px tall');

  for (const mode of ['dark', 'light']) {
    await setLight(p, mode === 'light');
    await J.openTab(p, 'cal', '#sc-cal .dc');
    // Looking four months ahead, then one tap: back to the gig's month, the gig open.
    await J.toMonth(p, 5);
    await p.waitForSelector('#cal-next-gig-widget:visible');
    const hero = await p.locator('#calendar-hero').boundingBox();
    await shot(p, `ng1-calendar-header-${mode}`, { x: 0, y: Math.max(0, hero.y - 50), width: 412, height: Math.min(380, hero.height + 140) });
    await p.click('#cal-next-gig-widget');
    await p.waitForFunction((ym) => CY * 12 + CM === ym, want.ym, { timeout: 8000 });
    await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
    assert.match(await p.innerText('#cal-drawer'), /Pier Street Social/);
    await shot(p, `ng1-after-tap-${mode}`);
    await p.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });

    // Mates → Contacts: a contact-card icon (a drawn mask), not the ☎ character.
    await J.openTab(p, 'band', '#contacts-pill');
    const icon = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('#contacts-pill .contact-icon-img'), '::after'); return { content: s.content, mask: (s.maskImage || s.webkitMaskImage || ''), color: s.backgroundColor }; });
    assert.ok(!/☎/.test(icon.content), 'no telephone');
    assert.match(icon.mask, /svg/, 'the contact card is drawn');
    assert.equal(icon.color, mode === 'dark' ? 'rgb(245, 197, 24)' : 'rgb(154, 116, 0)', 'the controls\' gold');
    assert.match(await p.innerText('#contacts-pill'), /CONTACTS/);
    const pill = await p.locator('#contacts-pill').boundingBox();
    await shot(p, `ng1-contacts-${mode}`, { x: 0, y: Math.max(0, pill.y - 20), width: 412, height: pill.height + 40 });
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  await pat.ctx.close();
});
