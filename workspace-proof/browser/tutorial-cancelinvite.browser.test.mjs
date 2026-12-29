// Browser story TUT-CANCELINV (request 141, Dec 13: one of three lessons split from roles; new story in request 172):
// "Cancel a pending invitation", in template 2, paced by tutorial-paced.mjs, on Pat's phone and Lee Park's. It starts from
// the lesson band (lesson-band.mjs): Harbor Street Band with its history, and Pat invited Lee Park (trumpet); now Lee can't join.
// Pat: Home (what it's for) → Mates → Mates ⋮ → Invite a musician → Lee Park's row (the story, told with Lee's name on
// screen: Dec 24 wording pass) → its Pending → Cancel invitation
// → the dialog → Cancel invitation (the toast). Lee Park's phone: the link now says "This invitation was canceled".
// Pat: X → Next.
// It also proves the invitation is stored as revoked and that the link no longer lets anyone join.
//
// Shortcuts a musician can't take (named, per CLAUDE.md):
//   - SEEDED DATA: the bands' history (songs, gigs, setlists, pay, chat, contacts) is written straight to the emulator
//     database with admin access (lesson-band.mjs seedHistory); join stamps and colours rewritten (joinOrder);
//   - the bands are made off camera through the app's screens (lessonBand): the invitation links are handed between
//     phones by the test; Sam, Eli, Jo, Dana and Maya join on phones closed straight after;
//   - Lee Park's invitation is made off camera through Mates ⋮ → Invite a musician → Create invitation link;
//   - the link is handed to Lee Park's phone by the test (page.goto), as if opened from Pat's text;
//   - Lee Park is a fictional outsider; the whose-phone badge is added to the cast by this test, at run time;
//   - the art and profile photos are handed to the app's pickers (setInputFiles), off camera;
//   - the phones' clock is set to Thursday 6:20 PM by an init script (template 2), in the plain run too;
//   - the band-start approval is off for Pat (composeBrowserRules default);
//   - footage only: the gold ring and dim, tap ripples, badges in the cut (toasts are never hidden: each is said while up);
//     the dim held from the Invite a musician tap through its sheet's opening until Lee Park's row is ringed, the sheet
//     glided (to Lee Park's row if needed, to its top before the X)
//     (tutorial-holddim.mjs; the plain run proves the held dim with the kit's ring put up by the test);
//   - MENU-SHEET-GAP proof (page.evaluate, read-only, in both runs): every frame (requestAnimationFrame) from the Invite a
//     musician tap until the sheet's card is in is logged, and a frame with neither the Band options menu nor the card
//     fails the test (take-2 frame review: one bright frame of Mates between them).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules, listDocs } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { lessonBand, OUTSIDERS } from './lesson-band.mjs';
import { journeys } from './journeys.mjs';
import { RECORD, lesson, recorder, cut2, flat, CAST, FOOTAGE2, toastsGone, returnedMenu, saveCut } from './tutorial-kit.mjs';
import { glide, glideStep, inView, frameWatch, frameStop, holdDim, holdDimPrep, holdDimProof, xStill } from './tutorial-holddim.mjs';
import { paced } from './tutorial-paced.mjs';
import { richRules } from './tutorial-richrules.mjs';
import { homeHasArt, keepCut } from './tutorial-recut.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const L = lesson('cancel-invite', { v2: true });
const WRONG = 'Lee Park, trumpet';   // request 172: the new player who can't join after all (truth review polish: Jo already plays keys)
const LEE = { ...OUTSIDERS.lee, badge: "INVITED · Lee Park's phone", bg: '0x8a94a6', ink: '0xffffff' };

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

test('TUT-CANCELINV Pat cancels Lee Park\'s pending invitation after plans change; the link says it was canceled', { timeout: 480000 }, async () => {
  CAST.lee = CAST.lee || LEE;   // SHORTCUT: the fictional outsider's badge, added at run time (CAST itself is unchanged)
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const R = recorder(L), P = paced(R), RR = richRules(R, L);
  const pat = await J.phone('TUTCI-pat', [], L.INIT, L.VCTX);
  pat.t0 = Date.now();
  const p = pat.page;
  p.on('dialog', (x) => x.dismiss().catch(() => {}));
  const leeP = await J.phone('TUTCI-lee', [], L.INIT, L.VCTX);
  leeP.t0 = Date.now();
  const c = leeP.page;
  const { bands } = await lessonBand(J, testEnv, { pat });
  const B = bands.harbor;
  // Off camera, through the app: Pat's invitation for Lee Park.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.click('#band-roster-menu-btn');
  await p.locator('#band-roster-action-sheet .rm-invite').click();
  await p.waitForSelector('#oot-invite .inv-create');
  await p.fill('#oot-invite .inv-for', WRONG);
  await p.click('#oot-invite .inv-create');
  await p.waitForSelector('#oot-invite .inv-link');
  const link = await p.inputValue('#oot-invite .inv-link');
  await p.click('#oot-invite .inv-close');
  await p.waitForSelector('#oot-invite', { state: 'detached' });
  await J.openTab(p, 'home', '#home-menu-btn');
  await homeHasArt(p);
  if (RECORD) await p.waitForTimeout(6500);   // the setup toasts have gone

  // ── Pat: plans changed, so the invitation is canceled. ──
  let g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);
  R.say(pat, 'hook');   // review (Dec 24): an opening line that names no control rings nothing
  await P.settle(pat);
  R.say(pat, 'lead');   // review (Dec 24): a leader-only step says so
  // Check Z (Dec 29, cancel-invite take: 5.0 s unringed): Pat's own role in the bar, Owner, is ringed as owners are named.
  assert.equal(flat(await p.innerText('#oot-band-bar .bb-role')), 'Owner');
  await RR.along(pat, 'lead', [[p.locator('#oot-band-bar .bb-role'), 'owners']]);
  R.say(pat, 'hook2');   // review Dec 14: one line on Home, then straight to Mates (no 16 s on Home)
  await P.tap(pat, '#tb-band', 'Mates');
  await p.waitForSelector('#band-roster-menu-btn', { state: 'visible' });
  R.say(pat, 'dots');
  await P.quick(pat, p.locator('#band-roster-menu-btn'));
  const inv = p.locator('#band-roster-action-sheet .rm-invite');
  await inv.waitFor({ state: 'visible', timeout: 10000 });
  // MENU RULE (bandleader, Dec 17): the menu stays open and is seen; no option is listed or rung.
  await p.locator('#band-roster-action-sheet .rm-invite').waitFor({ state: 'visible' });
  // HARD RULE 1 (request 477): nothing is said over the open menu; the tap's own 2 s hold shows it, then the item is tapped.
  R.say(pat, 'invite');
  // Frame review pattern (stage-setlist, take 21): the dim is held from the tap, through the Invite sheet's opening,
  // until the next line rings Lee Park's row as it starts (no bright frame of Mates, and no ring before its line).
  const PENDING = '#oot-invite .inv-row[data-status="pending"]';   // Lee Park's is the band's only pending invitation
  if (!RECORD) { await p.addScriptTag({ content: FOOTAGE2 }); await holdDimPrep(p, inv); }
  await holdDim(p, PENDING, '#oot-invite');
  // Take-2 frame review (27.10 s: one bright frame of Mates between the menu and the sheet): the app now keeps the menu
  // up until the sheet's card is in (_ootMenuHandOff). Proof, every frame from the tap until the card is in.
  await p.evaluate(() => {
    const w = window.__menuGap = { frames: 0, bare: [], menuFrames: 0, done: false };
    const f = () => {
      const menu = !!document.getElementById('band-roster-action-backdrop'), card = !!document.querySelector('#oot-invite .inv-card');
      w.frames++; if (menu) w.menuFrames++;
      if (!menu && !card) w.bare.push(w.frames);
      if (card) { w.done = true; return; }
      if (w.frames < 3000) requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  await P.tap(pat, inv, 'Invitations', inv.locator('.songs-sheet-btn-label'));
  await p.waitForFunction(() => window.__menuGap.done, null, { timeout: 15000 });
  const gap = await p.evaluate(() => window.__menuGap);
  console.log('[TUT-CANCELINV menu → sheet frames]', JSON.stringify(gap));
  assert.deepEqual(gap.bare, [], 'MENU-SHEET-GAP: every frame from the tap until the Invite sheet is in shows the menu or the sheet: ' + JSON.stringify(gap));
  if (!RECORD) await holdDimProof(p, PENDING, 'Invitations', 'TUT-CANCELINV');
  assert.equal(await p.locator(PENDING).count(), 1, 'one pending invitation: Lee Park\'s');
  const lee = p.locator(PENDING, { hasText: WRONG });
  await lee.waitFor({ timeout: 15000 });
  assert.match(flat(await lee.innerText()), /^Pending · for Lee Park, trumpet/);
  // Dec 24 wording pass (say it = show it): the story is told over Lee Park's row, so the name is on screen as it's
  // said. The sheet glides to the row first if it must (no one-frame jump), under the held dim. The ring stays up from
  // the row to its Pending to Cancel invitation, so the dim doesn't pulse between the lines (take-21 pattern).
  // Word check (Dec 29): Sent invitations is ringed as it's named (the sheet doesn't scroll: it's all in view).
  const sentHead = p.locator('#oot-invite .inv-sent-head');
  // Review (Dec 29): the whole sheet is already in view, so nothing scrolls; the line points under the heading.
  R.say(pat, 'scrolldown');
  assert.ok(await inView(sentHead), 'Sent invitations is in view as it is ringed');
  if (RECORD) { await R.spot(pat, sentHead); await R.until(1, 0); }
  await glideStep(p, RECORD, 'TUT-CANCELINV', 'Lee Park');
  const badge = lee.locator('.inv-st-pending'), revoke = lee.locator('.inv-revoke');
  await badge.waitFor({ state: 'visible' });
  // Take-22 pattern: everything ringed here is in view below any pinned header, so no ring or tap scrolls the sheet.
  for (const [n, l] of [['Lee Park\'s row', lee], ['Pending', badge], ['Cancel invitation', revoke]]) assert.ok(await inView(l), n + ' is in view before its ring');
  R.say(pat, 'lee');
  if (RECORD) { await R.spot(pat, lee); await Promise.all([R.until(1, 0), p.waitForTimeout(1500)]); await p.waitForTimeout(300); }
  // Take-QA (Dec 28, A and H at 34.8 s): Pending is plain bold text with the row's words 3 px either side, so a ring
  // round the word alone crosses it or its neighbours. The row stays ringed; Pending is its first word.
  R.say(pat, 'pending');
  await P.settle(pat);
  R.say(pat, 'cancel');
  await frameWatch(revoke);
  await P.tap(pat, revoke, 'Cancel invitation');
  await frameStop(p, 'TUT-CANCELINV', 'Cancel invitation');
  await p.waitForSelector('#app-confirm', { state: 'visible' });
  assert.match(flat(await p.innerText('#app-confirm')), /Cancel this invitation\? Nobody will be able to join with the link for “Lee Park, trumpet”\./);
  assert.equal(flat(await p.innerText('#app-confirm-ok')), 'Cancel invitation', 'the dialog button the line names');
  R.say(pat, 'confirm');
  // Take-2 frame review (44.80 s: the ring blinked off for 5 frames between the card and its button): the ring stays on
  // the card and goes straight across to Cancel invitation as its tap rings it, with the dim held (held() unspotted).
  if (RECORD) { await R.spot(pat, p.locator('#app-confirm-card')); await p.waitForTimeout(1800); }
  // Review (Dec 28, rule 9 and S): the list still read Pending for 0.7 s after the tap while "Invitation canceled" was
  // said. The film cuts from the tap to Lee's row reading Canceled, and that row is ringed as the result is said (the
  // note is over the tab bar, so it isn't ringed: check T).
  const leeDone = p.locator('#oot-invite .inv-row[data-status="canceled"]', { hasText: WRONG });
  { const hk = { g };
    saveCut(R, pat, hk, (who) => {
      const cc = document.getElementById('app-confirm'); if (cc && cc.getClientRects().length && getComputedStyle(cc).visibility !== 'hidden' && +getComputedStyle(cc).opacity > 0.01) return false;
      const rows = [...document.querySelectorAll('#oot-invite .inv-row')].filter((r) => r.textContent.includes(who));
      return rows.some((r) => r.getAttribute('data-status') === 'canceled') && !rows.some((r) => r.getAttribute('data-status') === 'pending');
    }, WRONG);
    await P.tap(pat, '#app-confirm-ok', 'Cancel invitation');
    g = hk.g; }
  // Film (Dec 28): once the cut waits for Lee's row, the app's note has gone before the line ends (TOAST-HELD), so the
  // line is told over what stays: the row now reading Canceled, ringed (check R). The note itself is checked, not ringed.
  await p.locator('#app-toast').filter({ hasText: /^Invitation canceled$/ }).waitFor({ state: 'attached', timeout: 10000 });
  R.say(pat, 'canceled');
  await R.show(pat, leeDone);
  assert.match(flat(await leeDone.innerText()), /^Canceled · for Lee Park, trumpet/);
  R.seg.end(g, pat);

  // ── Lee Park's phone: the link no longer works. ──
  await c.goto(link);   // SHORTCUT: the link Pat texted, opened by the test
  const title = c.locator('#oot-onboard .onb-title');
  await title.waitFor({ state: 'visible', timeout: 20000 });
  await c.waitForFunction(() => /canceled/.test((document.querySelector('#oot-onboard .onb-title') || {}).textContent || ''), null, { timeout: 20000 });
  assert.equal(flat(await title.innerText()), 'This invitation was canceled');
  // Take-2 frame review (53.67 s: the app's gold opening screen at full strength, then fading over the page): the
  // section starts once it has left the page and ~0.8 s more (the kit back-dates a section 0.5 s; SPLASH-PREROLL).
  await c.waitForSelector('#oot-splash', { state: 'detached', timeout: 15000 });
  if (RECORD) await c.waitForTimeout(800);
  g = R.seg.start(leeP, 'lee');
  await P.hold(leeP, 1200);
  R.say(leeP, 'leep');
  // Take-2 frame review (59.07 s: the ring and dim dropped for the section's last frame): the title stays ringed until
  // the section has ended; the ring comes off after, off camera (P.show took it down first).
  await title.waitFor({ state: 'visible' });
  if (RECORD) { await R.spot(leeP, title); await Promise.all([R.until(1, 0), c.waitForTimeout(1500)]); await c.waitForTimeout(300); }
  await R.until(1, 0.3);   // silence gate (Dec 14 take: 4.0 s at the phone change)
  R.seg.end(g, leeP);
  await R.unspot(leeP);

  // ── Pat: finish the job. ──
  // Take-1 film (NO-SPLASH, 4.8% of the middle changed 1.4 s into Pat's second section): nothing may move or be drawn
  // over Pat's phone just after the change. Off camera, while Lee's phone is shown: the Invitation canceled note has
  // gone, no ring or held dim is left, and the sheet is glided back to its top (it used to glide inside the section).
  const x = p.locator('#oot-invite .inv-close');
  await toastsGone(p);
  // The plain run waits for the note too (toastsGone waits only on film), so the check below holds in both.
  const noteUp = () => { const t = document.getElementById('app-toast'); const c = t && getComputedStyle(t); return !!t && t.isConnected && c.display !== 'none' && c.visibility !== 'hidden' && c.opacity !== '0'; };
  await p.waitForFunction(`!(${noteUp.toString()})()`, null, { timeout: 12000 });
  await R.unspot(pat);
  await p.evaluate(() => { if (window.__holdStop) window.__holdStop(); });
  console.log('[TUT-CANCELINV top glide px, off camera]', await glide(p, x, { to: 0, ms: RECORD ? 650 : 100 }));
  if (RECORD) await p.waitForTimeout(300);
  const over = await p.evaluate(`({ ring: !!document.getElementById('__spot') && document.getElementById('__spot').style.borderColor !== 'transparent', dim: !!document.getElementById('__holddim'), note: (${noteUp.toString()})() })`);
  assert.deepEqual(over, { ring: false, dim: false, note: false }, 'nothing is drawn over Pat\'s phone at the change');
  g = R.seg.start(pat, 'pat');
  await P.hold(pat, 1200);   // the kit's hold after a phone change, before its first line
  R.say(pat, 'close');
  // Take-21 pattern: the sheet is at its top before the X is ringed, and doesn't move while it's ringed and tapped.
  await xStill(p, x, () => P.quick(pat, x), { record: RECORD, tag: 'TUT-CANCELINV' });
  await p.waitForSelector('#oot-invite', { state: 'detached' });
  // Request 480 (S5): Mates' menu comes back when the screen closes; it is closed on its own line, so the lesson never
  // ends on an open menu.
  { const rm = await returnedMenu(p);
    R.say(pat, 'menuclose');
    await P.quick(pat, rm.x);
    await rm.gone(); }
  await R.until(1, 0.3);   // silence gate (Dec 14 take: 4.4 s before Next)
  R.say(pat, 'next');
  await R.untilWords(2.5);   // take-2 review: 3.66 s of silence on the Up Next card; ~2.5 s after the words (as contacts)
  R.seg.end(g, pat);
  R.allQuotedChecked();
  console.log('[TUT-CANCELINV taps]', JSON.stringify(P.taps()));

  const invs = Object.values(await listDocs(testEnv, `bands/${B}/invites`));
  assert.deepEqual(invs.filter((i) => i.forName === WRONG).map((i) => i.status), ['revoked']);
  assert.deepEqual(pageErrors.filter((x) => !/permission|insufficient/i.test(x)), [], 'no page errors');

  if (RECORD) await new Promise((r) => setTimeout(r, 4000));
  const vp = RECORD ? await p.video().path() : null, vc = RECORD ? await c.video().path() : null;
  await pat.ctx.close(); await leeP.ctx.close();
  if (RECORD) keepCut(L, { pat: vp, lee: vc }, R);
  if (RECORD) console.log('[TUT-CANCELINV cut]', JSON.stringify(cut2(L, { pat: vp, lee: vc }, R.cues, R.segs)));
});
