// Browser story INVITE-SUB (Rich, request 75): the bandleader picks Sub on Invite a musician, and the sub joins as a
// Guest (before, every invitation joined as a musician and the leader changed the sub to Guest afterwards).
//
// The whole task, from nothing: Pat signs up and starts a band (no seeded users, roles or records). On Mates ⋮ →
// Invite a musician the choice reads Musician | Sub, with Musician picked; Sub shows one line saying what a Guest sees.
// Pat makes Rosa's link with Sub picked; the Invitations list says Sub. Rosa opens the link on her own phone, makes
// her account and joins: her welcome says she joined as a sub (Guest), and her band bar and Pat's Mates say Guest.
// Then Pat's next link, with nothing changed, is a musician's again, and Sam joins with it as a Musician.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - `?accounts=1` and the emulator test build stand in for staging; emulator accounts; a fictional band;
//   - phones are emulated (Galaxy width: 412×915 CSS px, 2×, touch);
//   - the invitation links are handed from Pat's phone to Rosa's and Sam's by the test (a person would text them);
//   - the stored roles are read back with the rules switched off (testEnv), to check what was written, and Rosa's
//     account id is read from her phone with page.evaluate to find her membership;
//   - the light theme for screenshots is turned on with page.evaluate (body.light), as Display mode does, and for the
//     "before" picture the new row is hidden with page.evaluate.
// Screenshots (dark and light) go to OOT_INVITE_SUB_SHOTS when set.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors, waitForToast } from './app-page.mjs';
import { journeys, openInvite } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const GALAXY = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const BAND = 'Fictional Low Tide Revue';
const SHOTS = process.env.OOT_INVITE_SUB_SHOTS || '';
const intro = async (p) => (await p.innerText('#oot-invite .inv-card > p.onb-muted')).replace(/\s+/g, ' ').trim();
const NOTE = 'Subs join as Guests: they see gigs, setlists, chat and their own pay, not proposals or the band’s pay.';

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

async function shots(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  // the band's welcome toast would cover the sheet: wait for it to go (the app's own timing)
  await page.waitForFunction(() => { const t = document.getElementById('app-toast'); const c = t && getComputedStyle(t); return !t || c.display === 'none' || c.opacity === '0'; }, null, { timeout: 30000 });
  for (const light of [false, true]) {
    await page.evaluate((l) => document.body.classList.toggle('light', l), light);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(SHOTS, name + (light ? '-light' : '-dark') + '.png') });
  }
  await page.evaluate(() => document.body.classList.remove('light'));
}
async function readDoc(p) { let out; await testEnv.withSecurityRulesDisabled(async (ctx) => { const d = await ctx.firestore().doc(p).get(); out = d.exists ? d.data() : null; }); return out; }
const pressed = (page) => page.$$eval('#oot-invite .inv-role', (bs) => bs.map((b) => [b.textContent.trim(), b.getAttribute('aria-pressed')]));
const noteShown = (page) => page.locator('#oot-invite .inv-subnote').isVisible();

test('INVITE-SUB the bandleader picks Sub on Invite a musician; the sub joins as a Guest; the next link is a musician\'s again', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('INVSUB-pat', [], null, GALAXY);
  const p = pat.page;
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', BAND);

  // The invite sheet: Musician | Sub, Musician picked, no note until Sub is picked.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p);
  await p.waitForSelector('#oot-invite .inv-create');
  // Pictures: the sheet as it was before this change (the new row hidden with page.evaluate: it is the only new
  // control, so that is the old sheet exactly), and as it is now with Musician picked.
  if (SHOTS) {
    await p.evaluate(() => { document.querySelector('#oot-invite .inv-roleseg').style.display = 'none'; });
    await shots(p, 'invite-sheet-0-was');
    await p.evaluate(() => { document.querySelector('#oot-invite .inv-roleseg').style.display = ''; });
  }
  await shots(p, 'invite-sheet-1-musician');
  assert.deepEqual(await pressed(p), [['Musician', 'true'], ['Sub', 'false']], 'Musician | Sub, in that order, Musician picked');
  // The row sits between "Who is it for?" and Create invitation link.
  const y = async (sel) => (await p.locator(sel).boundingBox()).y;
  assert.ok(await y('#oot-invite .inv-for') < await y('#oot-invite .inv-roleseg') && await y('#oot-invite .inv-roleseg') < await y('#oot-invite .inv-create'));
  assert.equal(await noteShown(p), false);
  assert.match(await intro(p), / join .+ as a musician\.$/);
  await p.fill('#oot-invite .inv-for', 'Rosa (sub, keys)');
  await p.click('#oot-invite .inv-role[data-v="guest"]');
  assert.deepEqual(await pressed(p), [['Musician', 'false'], ['Sub', 'true']]);
  assert.equal(await noteShown(p), true);
  assert.equal((await p.innerText('#oot-invite .inv-subnote')).trim(), NOTE);
  assert.match(await intro(p), / join .+ as a sub\.$/, 'the intro says "as a sub" when Sub is picked');
  await shots(p, 'invite-sheet-2-sub');
  // Back to Musician hides the note; Sub again for Rosa.
  await p.click('#oot-invite .inv-role[data-v="member"]');
  assert.equal(await noteShown(p), false);
  assert.match(await intro(p), / as a musician\.$/);
  await p.click('#oot-invite .inv-role[data-v="guest"]');
  await p.click('#oot-invite .inv-create');
  await p.waitForSelector('#oot-invite .inv-link');
  const rosaLink = await p.inputValue('#oot-invite .inv-link');
  const row = p.locator('#oot-invite .inv-row').first();
  assert.equal(await row.getAttribute('data-role'), 'guest');
  assert.match(await row.innerText(), /^Pending · Sub · for Rosa \(sub, keys\) · works until/);
  assert.match(await intro(p), / as a sub\.$/, 'and still once the sub\'s link is made');
  // Text it reads clearly in both themes (light used to keep the dark theme's pale label on the white card).
  // SHORTCUT: the light theme is switched with page.evaluate (body.light), as Display mode does.
  const textItColour = async (light) => p.evaluate((l) => { document.body.classList.toggle('light', l); return getComputedStyle(document.querySelector('#oot-invite .inv-text')).color; }, light);
  assert.equal(await textItColour(true), 'rgb(29, 58, 110)', 'light: Text it is dark navy on white');
  const cancelColour = async (light) => p.evaluate((l) => { document.body.classList.toggle('light', l); return getComputedStyle(document.querySelector('#oot-invite .inv-revoke')).color; }, light);
  assert.equal(await cancelColour(true), 'rgb(29, 79, 160)', 'light: Cancel invitation readable on white');
  assert.equal(await cancelColour(false), 'rgb(143, 194, 255)', 'dark: unchanged');
  assert.equal(await textItColour(false), 'rgb(207, 224, 255)', 'dark: unchanged');
  await shots(p, 'invite-sheet-3-sub-created');
  const bandId = new URL(rosaLink).searchParams.get('join').split('.')[0];
  const rosaToken = new URL(rosaLink).searchParams.get('join').split('.')[1];
  assert.equal((await readDoc(`bands/${bandId}/invites/${rosaToken}`)).role, 'guest');
  // INV-SHEET-STALE: Pat keeps the sheet open, on the next person's name, while Rosa joins.
  await p.click('#oot-invite .inv-another'); await p.waitForSelector('#oot-invite .inv-for');
  await p.fill('#oot-invite .inv-for', 'Lee (drums)');

  // Rosa joins on her own phone, as a sub: her welcome says so, and her band bar says Guest.
  const rosa = await J.phone('INVSUB-rosa', [], null, GALAXY);
  const rp = rosa.page;
  await J.join(rosa, rosaLink, 'Rosa Diaz', 'rosa@example.test', BAND);
  await waitForToast(rp, (t) => t.text === `You joined ${BAND} as a sub (Guest).`, 15000);
  await J.homeShows(rp, BAND);
  assert.equal(await rp.evaluate(() => document.body.getAttribute('data-band-role')), 'guest');
  assert.match(await rp.innerText('#oot-band-bar'), /\bGuest\b/);
  const uidRosa = await rp.evaluate(() => firebase.auth().currentUser.uid);   // read for the check below (page.evaluate)
  assert.equal((await readDoc(`bands/${bandId}/memberships/${uidRosa}`)).role, 'guest');
  assert.equal((await readDoc(`bands/${bandId}/members/${uidRosa}`)).role, 'guest');

  // Pat's open sheet says so by itself, and what Pat was typing is still there.
  await p.waitForSelector('#oot-invite .inv-row[data-status="accepted"]', { timeout: 20000 });
  assert.equal(await p.inputValue('#oot-invite .inv-for'), 'Lee (drums)', 'the name being typed stays');
  await p.click('#oot-invite .inv-close');

  // Pat: the invitation is Accepted, still marked Sub; the next link, with nothing changed, is a musician's.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await openInvite(p);
  await p.waitForSelector('#oot-invite .inv-create');
  const acc = p.locator('#oot-invite .inv-row[data-status="accepted"]');
  await acc.waitFor();
  assert.match(await acc.innerText(), /^Accepted by Rosa Diaz · .* · Sub · for Rosa/);
  assert.deepEqual(await pressed(p), [['Musician', 'true'], ['Sub', 'false']], 'a new sheet starts on Musician');
  await p.fill('#oot-invite .inv-for', 'Sam (bass)');
  await p.click('#oot-invite .inv-create');
  await p.waitForSelector('#oot-invite .inv-link');
  const samLink = await p.inputValue('#oot-invite .inv-link');
  assert.equal(await p.locator('#oot-invite .inv-row').first().getAttribute('data-role'), 'member');
  assert.doesNotMatch(await p.locator('#oot-invite .inv-row').first().innerText(), /Sub/);
  await p.click('#oot-invite .inv-close');
  const sam = await J.phone('INVSUB-sam', [], null, GALAXY);
  await J.join(sam, samLink, 'Sam Okafor', 'sam@example.test', BAND);
  await waitForToast(sam.page, (t) => t.text === `You joined ${BAND}.`, 15000);
  await J.homeShows(sam.page, BAND);
  assert.equal(await sam.page.evaluate(() => document.body.getAttribute('data-band-role')), 'member');

  // Pat's Mates: Rosa is a Guest, Sam a Musician.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.waitForFunction(() => /Rosa Diaz/.test(document.querySelector('#sc-band').innerText) && /Sam Okafor/.test(document.querySelector('#sc-band').innerText), null, { timeout: 15000 });
  await shots(p, 'mates-after');

  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
  await pat.ctx.close(); await rosa.ctx.close(); await sam.ctx.close();
});
