// INVITE-FOLLOWUP (the bandleader, Dec 25): "Zach and Rachel... neither has joined the band. I should get some sort of
// notification and a choice of what to do about it: resend, cancel, etc." The whole task, from nothing, on phones:
//
//   IF1 Pat signs up and starts a band (no seeded users, roles, records or invitations), invites Riley, Zeke, Dana and
//       Sam from Mates. Days pass. Dana joins; the others don't. Pat's Home says "3 invitations not accepted yet ·
//       Riley, Zeke, Sam"; tapping it opens Invite a musician. Sam: Stop reminding me (kept after a reload). Zeke's
//       pending link: Send again shows the very same link, and it still joins. Riley's expired link: Invite again makes a
//       new one; the old one says it has expired, the new one joins. Home's reminder is then gone. Dana (a musician)
//       never sees the reminder or the invitations.
//   IF2 A band moved from the original app: a musician who hasn't joined ("Not joined yet" on Mates) is on the leader's
//       Home; the leader opens their card on Mates → Send Zeke an invitation. Zeke joins with it, says "Yes, I'm
//       Zeke", the leader confirms on Mates, and Zeke is one person on Mates with his old band message still his.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - CLOCK SHIFT: "days pass" is Playwright's clock on Pat's phone, set back while he sends the invitations (8 days for
//     Riley's, 4 or 5 for the others) and then returned to today. The links really are that old: Riley's expired in the
//     past by the database's own clock, so the server refuses it too, not only the app.
//   - SEEDED (IF2 only): the stand-in for a musician from the original app and one old band message, written with admin
//     access, standing in for the operator's copy from the original app. Everything after that is tapped.
//   - The emulator test build (`?accounts=1`, injected emulator config); phones emulated at 412 CSS px; invitation links
//     are handed from Pat's phone to the others by the test (a person would text them).
//   - PROBES (read-only): admin reads of the stored invitations and settings check what a tap wrote.
//   - The light theme is switched through Home ⋮ → Display mode, as a person would.
// Screenshots (dark and light, 412 px) go to $OOT_INVFU_SHOTS (a temp folder otherwise). OOT_INVFU_BEFORE=1 runs only
// IF1's set-up and photographs the invite sheet as it was (for before/after), asserting nothing new.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs, seed } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, openInvite } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BEFORE = process.env.OOT_INVFU_BEFORE === '1';
const SHOTS = process.env.OOT_INVFU_SHOTS || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-invfu-'));
const CTX = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const D = 24 * 3600 * 1000;
let testEnv, server, browser;
const J = journeys(() => server);
const flat = (s) => String(s).replace(/\s+/g, ' ').trim();

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  fs.mkdirSync(SHOTS, { recursive: true });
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

async function readDoc(p) { let out; await testEnv.withSecurityRulesDisabled(async (ctx) => { const d = await ctx.firestore().doc(p).get(); out = d.exists ? d.data() : null; }); return out; }
async function theme(page, want) {
  if ((await page.evaluate(() => document.body.classList.contains('light'))) === (want === 'light')) return;   // read-only probe
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.click('#home-menu-btn');
  await page.locator('button:visible', { hasText: 'Display mode' }).click();
  await page.click('#mode-btn');
  await page.waitForFunction((l) => document.body.classList.contains('light') === l, want === 'light');
  await page.locator('#display-mode-modal.on [onclick*="clM"]').first().click().catch(() => page.keyboard.press('Escape'));
}
async function shot(page, name) {
  await page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const e = document.getElementById(id); if (e) e.style.display = 'none'; } });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
/** Home's Needs my attention line (or '' when there is none). */
const homeLine = (page) => page.evaluate(() => { const c = document.getElementById('oot-home-notices'); return c ? c.innerText.replace(/\s+/g, ' ').trim() : ''; });
async function waitHome(page, re) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.waitForFunction((src) => { const c = document.getElementById('oot-home-notices'); const t = c ? c.innerText.replace(/\s+/g, ' ') : ''; return new RegExp(src).test(t); }, re.source, { timeout: 20000 });
  return homeLine(page);
}
/** Mates → Invite a musician → a link for `forName`. */
async function makeLink(page, forName) {
  await J.openTab(page, 'band', '#band-roster-menu-btn');
  await openInvite(page);
  await page.waitForSelector('#oot-invite .inv-create');
  await page.fill('#oot-invite .inv-for', forName);
  await page.click('#oot-invite .inv-create');
  await page.waitForSelector('#oot-invite .inv-link');
  const link = await page.inputValue('#oot-invite .inv-link');
  await page.click('#oot-invite .inv-close');
  return link;
}
const row = (page, name) => page.locator('#oot-invite .inv-row', { hasText: 'for ' + name });
const tokenOf = (link) => new URL(link).searchParams.get('join').split('.');

test('IF1 invitations nobody accepted: Home reminds the leader; Send again, Invite again, Stop reminding me; a musician sees none of it', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const BAND = 'Fictional Night Ferry';
  const pat = await J.phone('IF-pat', [], null, CTX);
  const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat.if@example.test', BAND);

  // CLOCK SHIFT: Pat sends the invitations days ago.
  // The app sends a just-opened band to Home for its first second (initApp's start-up timers). Moving Playwright's clock
  // back while those are pending left them running under the fake clock, and they pulled the Mates tap back to Home
  // (CI, Dec 26: DUP1's Invite a musician "not visible"). The leader looks at Home a moment first, as a person would.
  await p.waitForTimeout(1500);
  const realNow = Date.now();
  await p.clock.install({ time: new Date(realNow - 8 * D) });
  const rileyOld = await makeLink(p, 'Riley (vocals)');
  await p.clock.setSystemTime(new Date(realNow - 5 * D));
  const samLink = await makeLink(p, 'Sam (sax)');
  await p.clock.setSystemTime(new Date(realNow - 4 * D));
  const zekeLink = await makeLink(p, 'Zeke (keys)');
  const danaLink = await makeLink(p, 'Dana (drums)');
  await p.clock.setSystemTime(new Date());   // back to today
  const [bandId, rileyTok] = tokenOf(rileyOld);
  assert.ok((await readDoc(`bands/${bandId}/invites/${rileyTok}`)).expiresAt < Date.now(), 'Riley\'s link expired by the database\'s clock too');

  const dana = await J.phone('IF-dana', [], null, CTX);
  await J.join(dana, danaLink, 'Dana Brooks', 'dana.if@example.test', BAND);

  if (BEFORE) {
    await J.openTab(p, 'band', '#band-roster-menu-btn');
    await openInvite(p);
    await p.waitForSelector('#oot-invite .inv-row[data-status="accepted"]');
    for (const t of ['dark', 'light']) {
      await p.click('#oot-invite .inv-close'); await theme(p, t);
      await J.openTab(p, 'band', '#band-roster-menu-btn'); await openInvite(p);
      await p.waitForSelector('#oot-invite .inv-row[data-status="accepted"]');
      await p.locator('#oot-invite .onb-brand', { hasText: 'Sent invitations' }).scrollIntoViewIfNeeded();
      await shot(p, `before-invite-sheet-${t}`);
    }
    console.log('[IF-before rows]', JSON.stringify(await p.locator('#oot-invite .inv-row').allInnerTexts()));
    await pat.ctx.close(); await dana.ctx.close();
    return;
  }

  // ── Pat's Home: the reminder, names oldest first. ──
  const line = await waitHome(p, /3 invitations not accepted yet/);
  assert.match(line, /NEEDS MY ATTENTION/);
  assert.match(line, /Riley, Sam, Zeke/, 'the three who haven\'t joined, oldest first: ' + line);
  assert.doesNotMatch(line, /Dana/, 'Dana joined');
  for (const t of ['dark', 'light']) { await theme(p, t); await J.openTab(p, 'home', '#home-menu-btn'); await shot(p, `if1-home-reminder-${t}`); }
  await theme(p, 'dark');

  // ── Dana, a musician: no reminder, no invitations. ──
  await J.openTab(dana.page, 'home', '#home-menu-btn');
  await dana.page.waitForTimeout(1500);
  assert.doesNotMatch(await homeLine(dana.page), /invitation/i, 'Dana\'s Home has no invitation reminder');
  await dana.page.click('#oot-band-bar .bb-bell').catch(() => {});
  if (await dana.page.locator('#oot-notice-sheet').count()) {
    assert.doesNotMatch(await dana.page.innerText('#oot-notice-sheet'), /invitation/i);
    await dana.page.click('#oot-notice-sheet .ns-close');
  }
  await J.openTab(dana.page, 'band', '#band-roster-menu-btn');
  await dana.page.click('#band-roster-menu-btn');
  assert.equal(await dana.page.locator('#band-roster-action-sheet .rm-invite').count(), 0, 'no Invite a musician for a musician');
  await dana.page.click('#band-roster-action-sheet .songs-sheet-x');

  // ── Tap the reminder: Invite a musician, with what to do on each. ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.click('#oot-home-notices');
  await p.waitForSelector('#oot-invite .inv-row[data-reminded="1"]');
  const zeke = row(p, 'Zeke'), riley = row(p, 'Riley'), sam = row(p, 'Sam');
  const zekeTxt = flat(await zeke.innerText());
  assert.match(zekeTxt, /^Pending · for Zeke \(keys\) · works until \w+ \d+ Sent \w+ \d+ · not accepted yet Send again Cancel invitation Stop reminding me$/, zekeTxt);
  assert.doesNotMatch(zekeTxt, /opened/i, 'the app doesn\'t know whether a link was opened, so it doesn\'t say');
  assert.match(flat(await riley.innerText()), /^Expired · for Riley \(vocals\) Sent \w+ \d+ Invite again Stop reminding me$/);
  assert.equal(await row(p, 'Dana').locator('.inv-acts').count(), 0, 'nothing to do on an accepted one');
  for (const t of ['dark', 'light']) {
    await p.click('#oot-invite .inv-close'); await theme(p, t);
    await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#oot-home-notices');
    await p.waitForSelector('#oot-invite .inv-row[data-reminded="1"]');
    await p.locator('#oot-invite .onb-brand', { hasText: 'Sent invitations' }).scrollIntoViewIfNeeded();
    await shot(p, `after-invite-sheet-${t}`);
  }
  await p.click('#oot-invite .inv-close'); await theme(p, 'dark');

  // ── Sam: Stop reminding me. Kept in Pat's own settings, so a reload (or his other phone) agrees. ──
  await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#oot-home-notices');
  // TAP-SEEN: the answer is on the row at once (before the server can reply), the note shows at the top, clear of the
  // list, and it can be turned back on. The slow phone is a shortcut: the network is cut, then restored.
  await p.context().setOffline(true);
  await sam.locator('.inv-quiet').click();
  await p.waitForFunction(() => [...document.querySelectorAll('#oot-invite .inv-row')].some((r) => /for Sam/.test(r.innerText) && /✓ Reminders off/.test(r.innerText)), null, { timeout: 500 });
  // Read in one go: the list redraws itself right after the tap, so two separate reads can land on a row being replaced.
  const [note, card] = await p.evaluate(() => ['#app-toast', '#oot-invite .inv-sent-head'].map((q) => { const b = document.querySelector(q).getBoundingClientRect(); return { y: b.y, height: b.height }; }));
  assert.match(await p.innerText('#app-toast'), /Home won.t remind you about this one/);
  assert.ok(note.y < 80 && note.y + note.height < card.y, 'the note is at the top, not over the list: ' + JSON.stringify([note, card]));
  await p.context().setOffline(false);
  await p.click('#oot-invite .inv-close');
  await J.openTab(p, 'band', '#band-roster-menu-btn'); await openInvite(p);
  await sam.locator('.inv-unquiet').waitFor({ timeout: 20000 });
  for (const t of ['light', 'dark']) {
    await p.click('#oot-invite .inv-close'); await theme(p, t);
    await J.openTab(p, 'band', '#band-roster-menu-btn'); await openInvite(p);
    await sam.locator('.inv-unquiet').waitFor({ timeout: 20000 });
    await sam.scrollIntoViewIfNeeded(); await shot(p, `if1-reminders-off-${t}`);
  }
  await sam.locator('.inv-unquiet').click();
  await sam.locator('.inv-quiet').click();
  await p.waitForFunction(() => !document.querySelector('#oot-invite .inv-row[data-reminded="1"] .inv-quiet') || ![...document.querySelectorAll('#oot-invite .inv-row')].some((r) => /for Sam/.test(r.innerText) && r.querySelector('.inv-quiet')));
  assert.equal(await sam.locator('.inv-again').count(), 1, 'the invitation itself is unchanged: still Send again');
  await p.click('#oot-invite .inv-close');
  assert.match(await waitHome(p, /2 invitations not accepted yet/), /Riley, Zeke/);
  const prefs = await readDoc(`bands/${bandId}/members/${await p.evaluate(() => String(ME))}/settings/notifications`);   // ME: page.evaluate, for the probe
  assert.ok(prefs && prefs.inviteQuiet && prefs.inviteQuiet['i:' + tokenOf(samLink)[1]], 'saved with Pat\'s notification settings: ' + JSON.stringify(prefs));
  await p.reload(); await J.homeShows(p, BAND);
  assert.match(await waitHome(p, /2 invitations not accepted yet/), /Riley, Zeke/, 'still quiet after a reload');

  // ── Zeke: Send again is the same link, and it still joins. ──
  await p.click('#oot-home-notices');
  await zeke.locator('.inv-again').click();
  await p.waitForSelector('#oot-invite .inv-link');
  assert.equal(await p.inputValue('#oot-invite .inv-link'), zekeLink, 'the very same link');
  assert.match(flat(await p.innerText('#oot-invite .inv-card')), /Invitation link for Zeke/);
  assert.match(flat(await p.innerText('#oot-invite .inv-works')), /^The same link you sent before\. Works until \w+, \w+ \d+\. It works once/);
  assert.equal(await p.locator('#oot-invite .inv-text').getAttribute('href').then((h) => decodeURIComponent(h).includes(zekeLink)), true, 'Text it carries the link');
  await shot(p, 'if1-send-again');
  // INVITE-SENT-AGAIN: only looking at the link changes nothing; copying it to send does, and it stays after a reload.
  assert.doesNotMatch(flat(await zeke.innerText()), /sent again/);
  await p.click('#oot-invite .inv-copy');
  const sentRow = () => p.waitForFunction(() => [...document.querySelectorAll('#oot-invite .inv-row')].some((r) => /for Zeke/.test(r.innerText) && /Sent \w+ \d+ · sent again \w+ \d+ · not accepted yet/.test(r.innerText)), null, { timeout: 15000 });
  await sentRow();
  assert.equal(await zeke.locator('.inv-quiet').count(), 0, 'just sent again, so Home stops reminding for now');
  await p.click('#oot-invite .inv-close');
  await waitHome(p, /1 invitation not accepted yet/);
  await p.reload(); await J.homeShows(p, BAND);
  await J.openTab(p, 'band', '#band-roster-menu-btn'); await openInvite(p);
  await sentRow();
  // The window covers the tab bar, so it is closed to change the display mode, as a person would, and opened again.
  for (const t of ['dark', 'light']) {
    await p.click('#oot-invite .inv-close'); await theme(p, t);
    await J.openTab(p, 'band', '#band-roster-menu-btn'); await openInvite(p); await sentRow();
    await zeke.scrollIntoViewIfNeeded(); await shot(p, `if1-sent-again-${t}`);
  }
  await p.click('#oot-invite .inv-close');
  await theme(p, 'dark');
  const zk = await J.phone('IF-zeke', [], null, CTX);
  await J.join(zk, zekeLink, 'Zeke Lane', 'zeke.if@example.test', BAND);

  // ── Riley: Invite again makes a new link; the old one has expired, the new one joins. ──
  await J.openTab(p, 'home', '#home-menu-btn');
  assert.match(await waitHome(p, /1 invitation not accepted yet/), /Riley/);
  await p.click('#oot-home-notices');
  await riley.first().locator('.inv-renew').click();
  await p.waitForSelector('#oot-invite .inv-link');
  const rileyNew = await p.inputValue('#oot-invite .inv-link');
  assert.notEqual(rileyNew, rileyOld);
  assert.match(flat(await p.innerText('#oot-invite .inv-works')), /^A new link\. Works until/);
  const fresh = await readDoc(`bands/${bandId}/invites/${tokenOf(rileyNew)[1]}`);
  assert.equal(fresh.forName, 'Riley (vocals)'); assert.equal(fresh.role, 'member'); assert.equal(fresh.status, 'active');
  await shot(p, 'if1-invite-again');
  await p.click('#oot-invite .inv-close');
  const ry = await J.phone('IF-riley', [], null, CTX);
  await ry.page.goto(rileyOld);
  await J.waitOnb(ry.page, 'invite-expired', 20000);
  assert.equal(flat(await ry.page.innerText('#oot-onboard .onb-title')), 'This invitation has expired');
  await J.join(ry, rileyNew, 'Riley Moss', 'riley.if@example.test', BAND);

  // ── Nothing left to remind Pat about (Sam is quiet); the old Riley row offers nothing more. ──
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => !/invitation/i.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await J.openTab(p, 'band', '#band-roster-menu-btn'); await openInvite(p);
  await p.waitForFunction(() => document.querySelectorAll('#oot-invite .inv-row[data-status="accepted"]').length === 3, null, { timeout: 15000 });
  assert.equal(await p.locator('#oot-invite .inv-row[data-status="expired"]').count(), 0, 'Riley\'s old expired link was replaced, so it isn\'t listed');
  assert.equal(await p.locator('#oot-invite .inv-row[data-reminded="1"]').count(), 0);
  await p.click('#oot-invite .inv-close');
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  for (const s of [pat, dana, zk, ry]) await s.ctx.close();
});

test('IF2 a musician from the original app who hasn\'t joined: Home reminds; Mates → Send an invitation; they join as themselves, history kept', { timeout: 300000, skip: BEFORE }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const BAND = 'Fictional Harbor Lanterns';
  const lead = await J.phone('IF2-lead', [], null, CTX);
  const p = lead.page;
  await J.startBand(lead, 'Quinn Avery', 'quinn.if@example.test', BAND);
  const bands = await listDocs(testEnv, 'bands');
  const B = Object.keys(bands).find((id) => bands[id].name === BAND);
  // SEEDED: the operator's copy from the original app: Zeke's stand-in and one message he wrote there.
  await seed(testEnv, [
    [`bands/${B}/members/r968-6`, { name: 'Zeke Marlow', inst: 'Keys', color: '#5ce1e6', status: 'active', sample: true, r968Id: 6, order: 6 }],
    [`bands/${B}/messages/r968-old-1`, { who: 'r968-6', to: 'band', txt: 'From the original app: see you Friday', time: '9:00 PM', day: 'Mon', ts: new Date(Date.now() - 20 * D) }]
  ]);
  await p.reload(); await J.homeShows(p, BAND);

  // Home: Zeke hasn't joined (no link sent yet).
  const line = await waitHome(p, /1 bandmate hasn't joined yet/);
  assert.match(line, /Zeke/);

  // Mates: Zeke says Not joined yet; his ⋮ and his card both offer Send Zeke an invitation.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const card = p.locator('#ml .mc', { hasText: 'Zeke Marlow' });
  await card.waitFor();
  assert.match(await card.innerText(), /Not joined yet/);
  await card.locator('.oot-pop-kebab').click();
  await p.waitForSelector('.cal-ev-menu .mbr-send-inv');
  assert.match(flat(await p.innerText('.cal-ev-menu .mbr-send-inv')), /^✉ Send Zeke an invitation/);
  await p.keyboard.press('Escape');
  await p.locator('.cal-ev-menu').waitFor({ state: 'detached', timeout: 5000 }).catch(async () => { await p.mouse.click(10, 10); });
  await card.locator('[data-mid]').first().click({ position: { x: 200, y: 20 } });
  await card.locator('.mbr-nj-send').waitFor();
  for (const t of ['dark', 'light']) { await theme(p, t); await J.openTab(p, 'band', '#band-roster-menu-btn'); /* Mates redraws as the roster refreshes: a card replaced mid-scroll is found again */ await card.locator('.mbr-nj-send').scrollIntoViewIfNeeded().catch(async (e) => { if (!/not attached/.test(String(e))) throw e; await card.locator('.mbr-nj-send').scrollIntoViewIfNeeded(); }); await shot(p, `if2-mates-not-joined-${t}`); }
  await theme(p, 'dark'); await J.openTab(p, 'band', '#band-roster-menu-btn');
  await card.locator('.mbr-nj-send').click();
  await p.waitForSelector('#oot-invite .inv-link');
  const link = await p.inputValue('#oot-invite .inv-link');
  assert.match(flat(await p.innerText('#oot-invite .inv-card')), /Invitation link for Zeke Marlow/);
  assert.match(flat(await p.innerText('#oot-invite .inv-r968note')), /When Zeke joins, they're asked Are you Zeke Marlow\?/);
  const inv = await readDoc(`bands/${B}/invites/${tokenOf(link)[1]}`);
  assert.equal(inv.forR968, 6, 'the link is Zeke\'s own (the original app\'s linking)');
  await shot(p, 'if2-invite-for-zeke');
  await p.click('#oot-invite .inv-close');
  // A second tap gives the same link back (one link waiting per person).
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  if (!(await card.locator('.mbr-nj-send').count())) await card.locator('[data-mid]').first().click({ position: { x: 200, y: 20 } });
  await card.locator('.mbr-nj-send').click();
  await p.waitForSelector('#oot-invite .inv-link');
  assert.equal(await p.inputValue('#oot-invite .inv-link'), link, 'Send Zeke an invitation again: his link that\'s still waiting');
  await p.click('#oot-invite .inv-close');

  // Zeke joins with it and says it's him.
  const zk = await J.phone('IF2-zeke', [], null, CTX);
  await zk.page.goto(link);
  await J.waitOnb(zk.page, 'invite');
  await zk.page.click('#oot-onboard .onb-go-create');
  await J.waitOnb(zk.page, 'create-account');
  await J.createAccount(zk.page, 'Zeke M', 'zeke2.if@example.test');
  await J.waitOnb(zk.page, 'join');
  await zk.page.click('#oot-onboard .onb-join');
  await J.waitOnb(zk.page, 'r968-claim');
  await zk.page.click('#oot-onboard .onb-r968-yes');
  await J.waitOnb(zk.page, 'none');
  await J.homeShows(zk.page, BAND);

  // LEADER-CLAIM-CUE: Home tells Quinn, who hasn't opened Mates since; it opens Mates at Zeke's card. Zeke's own Home doesn't.
  await waitHome(p, /Zeke Marlow joined\s*Confirm it’s them, so they get their history/);
  await J.openTab(p, 'home', '#oot-home-notices');
  for (const t of ['dark', 'light']) { await theme(p, t); await shot(p, `if2-home-claim-${t}`); }
  await theme(p, 'dark');
  await J.openTab(p, 'home', '#oot-home-notices');   // Display mode's menu closed
  await p.click('#oot-band-bar .bb-bell');
  await p.waitForSelector('#oot-notice-sheet .ns-claim');
  assert.match(flat(await p.innerText('#oot-notice-sheet .ns-claim')), /Mates Zeke Marlow joined Confirm it’s them, so they get their history Open Mates/);
  await p.click('#oot-notice-sheet .ns-claim');
  await p.waitForFunction(() => { const c = document.querySelector('#ml .mbr-claim[data-n="6"]'); if (!c) return false; const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, null, { timeout: 15000 });
  assert.doesNotMatch(await homeLine(zk.page), /joined Confirm/, 'only the bandleader is asked');
  // Quinn confirms on Mates; the reminder is gone; Zeke is one person, with his old message.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForSelector('#ml .mbr-claim[data-n="6"] .mbr-claim-yes', { timeout: 20000 });
  await p.click('#ml .mbr-claim[data-n="6"] .mbr-claim-yes');
  await p.waitForSelector('#app-confirm-ok');
  await p.click('#app-confirm-ok');
  await p.waitForFunction(() => !document.querySelector('#ml .mbr-claim[data-n="6"]'), null, { timeout: 20000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  await p.waitForFunction(() => !/joined yet|invitation/i.test((document.getElementById('oot-home-notices') || {}).innerText || ''), null, { timeout: 20000 });
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForTimeout(1200);
  const names = await p.$$eval('#ml .mc', (cs) => cs.map((c) => c.innerText.replace(/\s+/g, ' ').trim()));
  assert.equal(names.filter((n) => /Zeke/.test(n)).length, 1, 'one Zeke on Mates: ' + JSON.stringify(names));
  assert.doesNotMatch(names.find((n) => /Zeke/.test(n)), /Not joined yet/);
  await J.openBandChat(p);
  await p.waitForFunction(() => /From the original app: see you Friday/.test(document.body.innerText), null, { timeout: 15000 });
  await J.openBandChat(zk.page);
  await zk.page.waitForFunction(() => /From the original app: see you Friday/.test(document.body.innerText), null, { timeout: 15000 });
  // Zeke (a musician now) sees no invitation reminder or invitation tools.
  await J.openTab(zk.page, 'home', '#home-menu-btn');
  assert.doesNotMatch(await homeLine(zk.page), /invitation|joined yet/i);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await lead.ctx.close(); await zk.ctx.close();
});
