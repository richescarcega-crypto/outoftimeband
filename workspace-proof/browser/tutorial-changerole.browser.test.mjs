// Browser story TUT-CHANGEROLE (request 141, Dec 13: one of three lessons split from roles): "Change someone's role",
// in template 2, paced by tutorial-paced.mjs, on Pat's and Eli's phones. It starts from the lesson band (lesson-band.mjs):
// Harbor Street Band with its history; Eli, the drummer, joined as a Musician.
// Pat: Home (the purpose) → Mates → Eli (a Musician) → Eli's ⋮ → Change role → What can each role do? tapped, its panel
// held while the roles are said in the app's words (review Dec 14) → Admin (Role updated; the sheet closes by itself).
// Eli's phone: the bar says Admin; Mates ⋮ → Invite a musician opens for Eli (the new power, shown) → the X → Next.
// It also proves ROLE-WORDS (Admin, Musician, Guest) and Eli stored as admin.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, setlists, pay, chat, contacts) is written straight to the emulator
//     database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the bands are made off camera through the app's screens (lessonBand): the invitation links are handed between
//     phones by the test; Sam, Jo, Dana and Maya join on phones closed straight after; the art and profile photos go to
//     the app's pickers with setInputFiles;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, badges in the cut (toasts are never hidden: each is said while up).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { lessonBand, CAST } from './lesson-band.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, returnedMenu, saveCut } from './tutorial-kit.mjs';
import { paced } from './tutorial-paced.mjs';
import { homeHasArt, keepCut } from './tutorial-recut.mjs';
import { richRules } from './tutorial-richrules.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const ELI = CAST.eli.name;
const L = lesson('change-role', { v2: true });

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

const mate = (page, name) => page.locator('#ml [data-mid]', { hasText: name }).first();

test('TUT-CHANGEROLE Pat makes Eli an admin (What can each role do? opened); Eli\'s phone says Admin, and Invite a musician opens for Eli', { timeout: 480000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTCR-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const ed = await J.phone('TUTCR-ed', [], L.INIT, L.VCTX);
  ed.t0 = Date.now();
  const e = ed.page;
  const { bands } = await lessonBand(J, testEnv, { pat, eli: ed });
  const B = bands.harbor;
  // Off camera: Ed's Mates photos are loaded once, so Ed's first Mates on camera shows faces, not initials (review Dec 14).
  await J.openTab(e, 'band', '#band-roster-menu-btn');
  for (const n of ['Pat Rivera', 'Jo Marsh', 'Dana Reyes']) await mate(e, n).locator('.band-member-photo-tap img').waitFor({ state: 'visible', timeout: 20000 });
  await J.openTab(e, 'home', '#home-menu-btn');
  await homeHasArt(e);
  // Rev9a T7 (request 480): Pat's first Mates on camera (0:14) drew initials, then the photos popped in. Pat's Mates
  // photos are loaded once off camera too, as Ed's are.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  for (const n of ['Sam Okafor', ELI, 'Jo Marsh', 'Dana Reyes']) await mate(p, n).locator('.band-member-photo-tap img').waitFor({ state: 'visible', timeout: 20000 });
  await J.openTab(p, 'home', '#home-menu-btn');
  await homeHasArt(p);
  if (RECORD) await p.waitForTimeout(6500);   // the setup toasts have gone

  // ── Pat: Home (the question), Mates, Ed becomes an admin. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // review (Dec 24): an opening line that names no control rings nothing
  await P.settle(pat);
  R.say(pat, 'lead');   // review (Dec 24): a leader-only step says so
  // Check Z (Dec 29, cancel-invite take: 5.0 s unringed): Pat's own role in the bar, Owner, is ringed as owners are named.
  assert.equal(flat(await p.innerText('#oot-band-bar .bb-role')), 'Owner');
  await RR.along(pat, 'lead', [[p.locator('#oot-band-bar .bb-role'), 'owners']]);
  R.say(pat, 'hook2');
  await P.tap(pat, '#tb-band', 'Mates');
  await mate(p, ELI).waitFor({ timeout: 20000 });
  R.say(pat, 'role');
  assert.equal(flat(await e.innerText('#oot-band-bar .bb-role')), 'Musician', 'ROLE-WORDS: Ed\'s band bar says Musician');
  await P.show(pat, mate(p, ELI));
  await P.settle(pat);
  R.say(pat, 'dots');
  await P.quick(pat, mate(p, ELI).locator('.oot-pop-kebab'));
  const chg = p.locator('.cal-ev-menu .mbr-role-item');
  await chg.waitFor({ state: 'visible' });
  assert.equal(flat(await chg.innerText()), '★ Change role… Now: Musician');
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  // Silence gate (Dec 14 take: 4.5 s here): role2 follows as soon as the menu is up; its tap ring holds the menu.
  R.say(pat, 'role2');
  await P.quick(pat, chg);
  await p.waitForSelector('#oot-roles .roles-row');
  const edRoles = p.locator('#oot-roles .roles-row', { hasText: ELI });
  assert.deepEqual(await edRoles.locator('.roles-set').allInnerTexts(), ['Admin', 'Musician', 'Guest'], 'ROLE-WORDS');
  // Rich (request 168): the roles aren't read out from the menu; review Dec 14 (request 178): the sheet's own explainer
  // is tapped and held while its words are said (checked against the app's text here).
  const help = p.locator('#oot-roles summary', { hasText: 'What can each role do?' });
  R.say(pat, 'rolehelp');
  await P.tap(pat, help, 'What can each role do');
  const panel = help.locator('xpath=..');
  await p.waitForFunction((el) => el.open, await panel.elementHandle());
  const said = flat(await panel.innerText());
  assert.match(said, /Admins run the band with the owner/);
  assert.match(said, /Musicians play, vote and chat\b/); // the sheet adds the setlist setting after this (SETLIST-MEMBER-EDIT)
  assert.match(said, /Guests \(subs\) see gigs, setlists, chat and their own pay, not proposals or the band’s pay\./);
  const body = panel.locator(':scope > :not(summary)').first();
  // The bandleader (Dec 14): point to the explainer, don't read the roles out; it's there for anyone who wants it.
  R.say(pat, 'roleshere');
  await P.show(pat, body);
  await P.settle(pat);
  // Word check (Dec 28): what an admin can do, as the explainer says it (invitations; remove bandmates; everyone's pay).
  assert.match(said, /Admins run the band with the owner: gigs, setlists, flyers, invitations and roles\. They can remove bandmates and see everyone’s pay\./);
  R.say(pat, 'adminpow');
  await RR.along(pat, 'adminpow', [[body, 'Admins']]);
  R.say(pat, 'role3');
  // Review (Dec 28, rule 9 and S): the Roles sheet with Eli still Musician stayed 1.2 s after the tap. The film cuts
  // from the tap to Mates with Eli's Admin label, and Eli's row is ringed as the result is said (the note is over the
  // tab bar, so it isn't ringed: check T).
  { const hk = { g };
    saveCut(R, pat, hk, (who) => !document.getElementById('oot-roles') && [...document.querySelectorAll('#ml [data-mid]')].some((r) => r.textContent.includes(who) && !!r.querySelector('.mbr-role[data-role="admin"]')), ELI);
    await P.tap(pat, edRoles.locator('.roles-set[data-role="admin"]'), 'Admin');
    g = hk.g; }
  // As in cancel-invite: told over Eli's row with its new Admin label, ringed (check R); the note is checked, not ringed.
  await p.locator('#app-toast').filter({ hasText: /^Role updated$/ }).waitFor({ state: 'attached', timeout: 10000 });
  R.say(pat, 'roleset');
  await R.show(pat, mate(p, ELI));
  assert.equal(flat(await mate(p, ELI).locator('.mbr-role').innerText()), 'Admin');
  // Picking a role closes the Roles sheet by itself (back on Mates), so there's no X to tap.
  await p.locator('#oot-roles').waitFor({ state: 'detached', timeout: 10000 });
  R.seg.end(g, pat);

  // ── Ed: Admin, and what admins can do. ──
  await e.waitForFunction(() => /Admin/.test((document.getElementById('oot-band-bar') || {}).innerText || ''), null, { timeout: 20000 });
  if (RECORD) await e.waitForTimeout(800);
  g = R.seg.start(ed, 'eli');
  await P.hold(ed, 1200);
  R.say(ed, 'admin');
  assert.equal(flat(await e.innerText('#oot-band-bar .bb-role')), 'Admin');
  await P.show(ed, e.locator('#oot-band-bar .bb-role'));
  await P.settle(ed);
  // Review Dec 14: Ed's new power, shown: Mates ⋮ now has Invite a musician, and it opens for Ed.
  R.say(ed, 'edmates');
  await P.tap(ed, '#tb-band', 'Mates');
  await e.waitForSelector('#band-roster-menu-btn', { state: 'visible' });
  R.say(ed, 'eddots');
  await P.quick(ed, e.locator('#band-roster-menu-btn'));
  const edInv = e.locator('#band-roster-action-sheet .rm-invite');
  await edInv.waitFor({ state: 'visible', timeout: 10000 });
  // Request 345 (Dec 20): the menu line was said earlier in this lesson, so it isn't said again; the menu stays
  // open a moment so the viewer sees it, then the next line taps the item. The kit's tap already holds the menu 2 s;
  // review Dec 24: a 1.2 s wait and a settle on top of it left 5 s of a still menu with no voice, so one short hold.
  await R.until(1, 0);
  await P.hold(ed, 600);
  R.say(ed, 'edinvite');
  await P.tap(ed, edInv, 'Invitations', edInv.locator('.songs-sheet-btn-label'));
  await e.waitForSelector('#oot-invite .inv-create');
  R.say(ed, 'edsheet');
  await P.show(ed, e.locator('#oot-invite .inv-create'));
  await P.settle(ed);
  R.say(ed, 'edclose');
  await P.quick(ed, e.locator('#oot-invite .inv-close'));
  await e.waitForSelector('#oot-invite', { state: 'detached', timeout: 10000 }).catch(() => {});
  // Request 480 (S5): Mates' menu comes back when the screen closes; it is closed on its own line, so the lesson never
  // ends on an open menu.
  { const rm = await returnedMenu(e);
    R.say(ed, 'menuclose');
    await P.quick(ed, rm.x);
    await rm.gone(); }
  await R.closing(ed, 'next');   // take-40 review (Dec 24): a 1.5 s hold on top of closing's own made a 3.6 s silent end
  await P.hold(ed, 300);
  R.seg.end(g, ed);
  R.allQuotedChecked();
  console.log('[TUT-CHANGEROLE taps]', JSON.stringify(P.taps()));

  const ms = Object.values(await listDocs(testEnv, `bands/${B}/memberships`));
  assert.deepEqual(ms.filter((m) => m.displayName === ELI).map((m) => m.role), ['admin']);
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null, ve = RECORD ? await e.video().path() : null;
  await pat.ctx.close(); await ed.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, eli: ve }, R);
  if (RECORD) console.log('[TUT-CHANGEROLE cut]', JSON.stringify(cut2(L, { pat: vp, eli: ve }, R.cues, R.segs)));
});
