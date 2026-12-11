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
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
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

  assert.ok(!(await p.isVisible('#cal-next-rehearsal')), 'hidden when there is no booked rehearsal');
  await J.addRehearsal(p, { months: 1, day: 8, title: 'Thursday run-through', loc: 'Practice room' });
  await J.closeOverlays(p);
  await p.waitForSelector('#cal-next-rehearsal:visible');
  assert.ok(!(await p.isVisible('#cal-next-gig-widget')), 'a rehearsal can appear on its own');

  // A gig next month on the 12th.
  await J.addGig(p, { months: 1, day: 12, name: 'Pier Street Social', venue: 'Pier Street Hall', settime: '8:00 PM' });
  await J.closeOverlays(p);
  const want = await p.evaluate(() => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + 1); d.setDate(12); return { label: 'Next gig ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), ym: d.getFullYear() * 12 + d.getMonth() }; });
  await J.openTab(p, 'cal', '#sc-cal .dc');
  await p.waitForSelector('#cal-next-gig-widget:visible');
  assert.equal((await p.innerText('#cal-next-gig-widget')).trim().replace(/\s+/g, ' '), want.label, 'compact, with the real date');
  for (const mode of ['dark', 'light']) {
    await setLight(p, mode === 'light');
    await J.openTab(p, 'cal', '#sc-cal .dc');
    // Looking four months ahead, then one tap: back to the gig's month, the gig open.
    await J.toMonth(p, 5);
    await p.waitForSelector('#cal-next-gig-widget:visible');
    for (const width of [320, 360, 412]) {
      await p.setViewportSize({ width, height: GALAXY.viewport.height });
      const hero = await p.locator('#calendar-hero').boundingBox();
      const ticket = await p.locator('#cal-next-gig-widget').boundingBox();
      const title = await p.locator('#calendar-hero .oot-hero-title').boundingBox();
      assert.ok(Math.abs(hero.x + hero.width - ticket.x - ticket.width) < 16, 'Next gig sits at the right edge');
      assert.ok(ticket.y <= title.y + title.height && title.y <= ticket.y + ticket.height, 'beside the title');
      const clearsControls = await p.locator('#cal-next-gig-widget').evaluate(btn => {
        const t = btn.getBoundingClientRect();
        const text = document.createRange();
        text.selectNodeContents(document.querySelector('#calendar-hero .oot-hero-title'));
        return text.getBoundingClientRect().right < t.left &&
          ['calendar-hero-today', 'calendar-hero-menu-btn'].every(id => document.getElementById(id).getBoundingClientRect().top >= t.bottom);
      });
      assert.ok(clearsControls, 'title, Today, and Calendar key clear the shortcut at ' + width);
      for (const selector of ['#cal-next-gig-widget', '#cal-next-rehearsal']) {
        const size = await p.locator(selector).evaluate(btn => {
          const r = btn.getBoundingClientRect(), x = r.left + r.width / 2;
          const label = btn.querySelector('.cal-next-gig-venue');
          const hit = y => document.elementFromPoint(x, y)?.closest('button') === btn;
          return { height: r.height, width: r.width, labelFits: label.scrollWidth <= label.clientWidth,
            hitAbove: hit(r.top - 9.5), hitBelow: hit(r.bottom + 9.5), hitGap: hit(r.bottom + 12.5) };
        });
        assert.ok(size.width === 84 && size.height === 24 && size.labelFits, selector + ' fits at ' + width + ': ' + JSON.stringify(size));
        assert.ok(size.hitAbove && size.hitBelow && !size.hitGap, 'distinct touch areas for ' + selector + ' ' + JSON.stringify(size));
      }
    }
    const hero = await p.locator('#calendar-hero').boundingBox();
    await shot(p, `ng1-calendar-header-${mode}`, { x: 0, y: Math.max(0, hero.y - 50), width: 412, height: Math.min(380, hero.height + 140) });
    await p.click('#cal-next-gig-widget');
    await p.waitForFunction((ym) => CY * 12 + CM === ym, want.ym, { timeout: 8000 });
    await p.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
    assert.match(await p.innerText('#cal-drawer'), /Pier Street Social/);
    await shot(p, `ng1-after-tap-${mode}`);
    await p.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });

    await J.toMonth(p, 5);
    await p.tap('#cal-next-rehearsal');
    await p.waitForFunction((ym) => CY * 12 + CM === ym, want.ym);
    await p.waitForSelector('#cal-drawer .cal-event-detail-card', {state:'visible'});
    assert.match(await p.innerText('#cal-drawer'), /Thursday run-through/);
    await p.evaluate(() => closeDayDrawer());

    // The contact directory shows a portrait. The old artwork is not used in private bands.
    await J.openTab(p, 'band', '#contacts-pill');
    await p.waitForFunction(() => document.querySelector('#contacts-pill .contacts-portrait')?.naturalWidth > 0);
    assert.ok(await p.locator('#contacts-pill .contacts-portrait').isVisible());
    assert.ok(!(await p.isVisible('#contacts-pill .contact-icon-img img:not(.contacts-portrait)')));
    assert.match(await p.innerText('#contacts-pill'), /Contact list/);
    const pill = await p.locator('#contacts-pill').boundingBox();
    await shot(p, `ng1-contacts-${mode}`, { x: 0, y: Math.max(0, pill.y - 20), width: 412, height: pill.height + 40 });
    const contacts = p.locator('#contacts-pill');
    if (await contacts.getAttribute('aria-expanded') === 'true') await contacts.click();
    await contacts.tap();
    await p.waitForSelector('#contacts-list', {state:'visible'});
    assert.equal(await contacts.getAttribute('aria-expanded'), 'true');
  }
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient|ERR_ABORTED/i.test(e)), [], 'no page errors');
  await pat.ctx.close();
});
