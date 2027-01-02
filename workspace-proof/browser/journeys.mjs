// Shared steps for whole-journey browser tests: everything goes through the app's screens.
// Accounts mode only (`?accounts=1` stands in for the deploy setting).
import assert from 'node:assert/strict';
import { startWatchedPage } from './app-page.mjs';

export const PW = 'band-pass-123';
export const OOT_ROSTER = ['Jim Loughrie', 'Amy Eisenberg', 'Rich Escarcega', 'Ed Escarcega', 'Rachel Cervantes', 'Zach Dennert'];

/** An event editor that has noted what it opened with. It does so in the moment after it opens; a field filled before that (no person is that quick, a
 *  test on a slow machine is) counted as unchanged, and Save stayed dim: CHECKLIST EDIT-BEFORE-NOTED. */
export const editorReady = (page) => page.waitForFunction(() => !window._ootEditorCtx || window._ootEditorCtx.snap != null, null, { timeout: 15000 });

// The popup must already be open. Expand Admin only for entries inside it.
export async function homeMenuItem(page, label) {
  const item = page.locator('#home-menu-popup button', { hasText: label });
  const closed = page.locator('#home-menu-popup details:not([open])').filter({ has: page.locator('button', { hasText: label }) });
  if (await closed.count()) await closed.locator('summary').click();
  return item;
}

/** The same for a row that must be there: when it isn't, the failure says what the menu had instead. Never for checking that a row is absent. */
export async function homeMenuRow(page, label) {
  const item = await homeMenuItem(page, label);
  await item.first().waitFor({ state: 'attached', timeout: 15000 }).catch(async () => {
    const has = await page.evaluate(() => { const m = document.getElementById('home-menu-popup'); const more = ' | tab ' + (document.querySelector('.sc.on') || {}).id + ', role ' + document.body.getAttribute('data-band-role') + ', in a band ' + (window._ootIsBandMode ? _ootIsBandMode() : '?') + ', assistant offered ' + (window.OOT_ASSIST_UI ? OOT_ASSIST_UI.offered() : 'not loaded'); return (m ? 'it has: ' + Array.from(m.querySelectorAll('.songs-sheet-btn-label')).map((x) => x.textContent).join(', ') : 'it is closed (last Back: ' + (window.__ootLastBack || 'none') + ')') + more; });
    throw new Error('Home ⋮ has no "' + label + '": ' + has);
  });
  return item;
}

// Home ⋮ is a bottom sheet (#home-menu-popup backdrop covers the ⋮ button while open): open it with ⋮ if closed.
export async function openHomeMenu(page) {
  if (!(await page.locator('#home-menu-popup').count())) await page.click('#home-menu-btn');
  await page.waitForSelector('#home-menu-popup #home-action-sheet');
}
// Close whichever bottom sheet is open with its ×, as a person would, and wait for it to go.
export async function closeSheet(page) {
  const x = page.locator('.oot-action-backdrop .songs-sheet-x');
  if (await x.count()) await x.first().click();
  await page.waitForFunction(() => !document.querySelector('.oot-action-backdrop'));
}
// The Home ⋮ item labels as a person reads them (no icon or sub-line). Opens the sheet when closed.
/** CLOSE-BACK-ALL: a screen opened from a ⋮ menu was just closed with its × (or Back): the menu it came from is back,
 *  as it was. Proves it came back, then closes it with its own ×, as a person carrying on from the tab would. */
export async function menuCameBack(page) {
  const m = page.locator('.oot-action-backdrop[data-oot-returned]');
  await m.last().waitFor({ state: 'visible', timeout: 4000 });
  await m.last().locator('.songs-sheet-x').first().click();
  await page.waitForFunction(() => !document.querySelector('.oot-action-backdrop[data-oot-returned]'), null, { timeout: 4000 });
}
export async function homeMenuLabels(page) {
  await openHomeMenu(page);
  return page.$$eval('#home-menu-popup .songs-sheet-btn-label', (els) => els.map((e) => e.textContent.trim()));
}

// Home ⋮ → Change logo / Change band photo (owners and admins; HOME-EDIT-MENU): opens the band image editor.
export async function homeMenuImage(page, which) {
  if (!(await page.locator('#home-menu-popup').count())) await page.click('#home-menu-btn');
  await page.click(which === 'logo' ? '#home-menu-popup .hm-change-logo' : '#home-menu-popup .hm-change-photo');
  await page.waitForSelector('#oot-media[data-slot="' + (which === 'logo' ? 'logo' : 'home') + '"]');
}

// BAND-ID-SUPPORT (MEDIA-SHEET-SIMPLE, Dec 26): the band's ID moved from the logo sheet to Home ⋮ → App version &
// updates → Support details. Reads it there, as Rich would for support or a staging set-up, and closes the sheet.
export async function supportBandId(page) {
  if (!(await page.isVisible('#home-menu-btn'))) await page.click('#tb-home');
  await openHomeMenu(page);
  await (await homeMenuItem(page, 'App version & updates')).click();
  await page.click('#version-modal .ver-support > summary');
  const id = await page.innerText('#version-modal .ver-band-id code');
  await page.click('#version-modal .moh button');
  await page.waitForTimeout(250);
  const back = page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x');
  if (await back.count()) { await back.last().click(); await page.waitForFunction(() => !document.querySelector('.oot-action-backdrop[data-oot-returned]')); }
  return id;
}

// MEDIA-SHEET-SIMPLE: the Band logo and Band photo sheets. Change photo opens a short menu; a picture handed to its
// picker (SHORTCUT: setInputFiles) shows in the preview; Save.
export async function mediaMenu(page) {
  if (await page.isVisible('#oot-media .med2-menu')) return;
  await page.click('#oot-media .med2-change');
  await page.waitForSelector('#oot-media .med2-menu:not([hidden])');
}
export async function mediaPick(page, file) {
  await mediaMenu(page);
  await page.setInputFiles('#oot-media .med-file-any', file);   // SHORTCUT: setInputFiles
  await page.waitForSelector('#oot-media[data-ready]:not([data-loading]) .med-stage');
}
/** Band logo, off camera (MEDIA-SHEET-SIMPLE): pick the file; round: true cuts it round when the app can (Change
 *  picture → Cut out round), false undoes the app's own cut-out; size is the share of the Home panel's width (the Zoom
 *  slider, set directly: SHORTCUT, a person drags it). Leaves the sheet open, ready to Save. */
export async function mediaLogo(page, file, { size = null, round = null } = {}) {
  await mediaPick(page, file);
  if (round !== null) {
    const row = page.locator('#oot-media .med2-m-uncut');
    const cut = await row.getAttribute('data-cut');
    await mediaMenu(page);
    const offered = await row.isVisible();
    if (offered && (cut === '1') !== round) await row.click(); else await page.click('#oot-media .med2-scrim', { position: { x: 12, y: 12 } });
  }
  if (size != null) {
    const lo = 0.25, hi = 2.5;   // LOGO_MIN, LOGO_MAX in js/oot-brand-sheet.js
    await page.fill('#oot-media .med-zoom', String(Math.round(1000 * Math.log(Number(size) / lo) / Math.log(hi / lo))));
  }
}
/** Band photo: slide Zoom to where the photo just fills the frame (the slider's own fill point). */
export async function mediaFill(page) { await page.fill('#oot-media .med-zoom', await page.getAttribute('#oot-media .med-zoom', 'data-fill')); }
export async function mediaMenuItem(page, cls) { await mediaMenu(page); await page.click('#oot-media .med2-menu ' + cls); }

/** Page -> the emails that ticked the agreement box at sign-up there (waitOnb won't tap Agree for them). */
const tickedOn = new WeakMap();

export function journeys(getServer) {
  const appUrl = () => getServer().origin + '/?accounts=1';
  /** ALL-BANDS-CAL: a musician in two bands is asked once, on Calendar, whether to share busy times. This one taps "Don't share". */
  async function keepsOtherBandsPrivate(page) {
    await page.addLocatorHandler(page.locator('#oab-ask .oab-no'), async (no) => { await no.click(); });
  }
  async function phone(label, forbid = [], init, ctxOpts) {
    const s = await startWatchedPage(label, [...OOT_ROSTER, ...forbid], getServer().origin, Object.assign({ permissions: ['clipboard-read', 'clipboard-write'] }, ctxOpts || {}));
    if (init) await s.page.addInitScript(init);
    s.page.ootSaid = []; s.page.on('console', (m) => { if (m.type() === 'error') s.page.ootSaid.push(m.text().slice(0, 160)); });   // for waitOnb's message below
    return s;
  }
  async function waitOnb(page, state, timeout = 15000) {
    // TERMS-AT-SIGNUP: an account made outside the sign-up form (seeded, or before the Terms existed) is asked once
    // to agree before its bands open; a person taps Agree, so this does too, unless the test waits for that card.
    const reached = await page.waitForFunction((st) => { const o = document.getElementById('oot-onboard'); const on = o && o.style.display !== 'none' ? o.getAttribute('data-onb') : null;
      if (st !== 'terms' && on === 'terms') { const b = o.querySelector('.onb-terms-agree'); return b && !b.disabled ? 'terms' : false; }   // saving: wait
      return (st === 'none' ? !on : on === st) ? 'ok' : false; }, state, { timeout }).catch(async (e) => {
      // A sign-up step that never comes: say which step was showing and what the phone logged (so far, the database library's own crash).
      const at = await page.evaluate(() => { const o = document.getElementById('oot-onboard'); return o && o.getAttribute('data-onb'); }).catch(() => '?');
      e.message += '\nSTUCK-SIGN-UP wanted "' + state + '", showing "' + at + '", logged ' + JSON.stringify((page.ootSaid || []).slice(-6)); throw e; });
    if ((await reached.jsonValue()) === 'terms') {
      // Someone who ticked the box as they made this account on this phone must never be asked again: that's a fault, not a step.
      const email = await page.evaluate(() => (firebase.auth().currentUser || {}).email || '');
      if ((tickedOn.get(page) || new Set()).has(email.toLowerCase())) throw new Error('asked for the Terms twice: ' + email + ' ticked the box at sign-up');
      await page.click('#oot-onboard .onb-terms-agree'); return waitOnb(page, state, timeout);
    }
  }
  async function createAccount(page, name, email) {
    await page.fill('#oot-onboard .onb-name', name);
    await page.fill('#oot-onboard .onb-email', email);
    await page.fill('#oot-onboard .onb-password', PW);
    // TERMS-AT-SIGNUP: the one agreement box (older builds some regression tests run don't have it).
    if (await page.locator('#oot-onboard .onb-terms').count()) {
      await page.check('#oot-onboard .onb-terms');
      if (!tickedOn.has(page)) tickedOn.set(page, new Set());
      tickedOn.get(page).add(String(email).toLowerCase());
    }
    await page.click('#oot-onboard .onb-submit');
  }
  async function homeShows(page, bandName) {
    await page.waitForFunction((n) => (document.querySelector('#sc-home .hero-tagline') || {}).textContent === n, bandName, { timeout: 15000 });
    // …and Home has settled for who you are in the band (the app marks it once your role has loaded).
    // (Older builds some regression tests run, e.g. 3d5bf16, don't mark it: no wait there.)
    await page.waitForFunction(() => !!document.body.getAttribute('data-band-role') || typeof window._ootApplyMemberContacts !== 'function', null, { timeout: 15000 });
  }
  async function startBand(s, name, email, bandName) {
    await s.page.goto(appUrl());
    await waitOnb(s.page, 'welcome');
    await s.page.click('#oot-onboard .onb-go-create');
    await waitOnb(s.page, 'create-account');
    await createAccount(s.page, name, email);
    await waitOnb(s.page, 'create-band');
    await s.page.fill('#oot-onboard .onb-band-name', bandName);
    // CREATE-BAND-SILENT: this has hung twice on the test server and never here; a timeout says what the phone showed.
    const asked = new Map(), said = [];
    const req = (r) => asked.set(r, Date.now()), end = (r) => asked.delete(r), con = (m) => said.push(m.type() + ' ' + m.text().slice(0, 160));
    s.page.on('request', req); s.page.on('requestfinished', end); s.page.on('requestfailed', end); s.page.on('console', con);
    await s.page.click('#oot-onboard .onb-create-band');
    try { await waitOnb(s.page, 'none'); } catch (e) {
      const shown = await s.page.evaluate(() => { const o = document.getElementById('oot-onboard'), b = o && o.querySelector('.onb-create-band');
        return { step: o && o.getAttribute('data-onb'), text: o ? o.innerText.slice(0, 300) : '', saving: !!(b && b.disabled), online: navigator.onLine }; }).catch((x) => String(x));
      const open = [...asked].map(([r, t]) => r.method() + ' ' + r.url().split('?')[0].slice(0, 120) + ' ' + (Date.now() - t) + ' ms');
      e.message += '\nCREATE-BAND-SILENT ' + JSON.stringify({ shown, open, said: said.slice(-12) });
      throw e;
    } finally { s.page.off('request', req); s.page.off('requestfinished', end); s.page.off('requestfailed', end); s.page.off('console', con); }
    await homeShows(s.page, bandName);
  }
  async function closeOverlays(page) {
    // CLOSE-BACK-ALL: a ⋮ menu that came back when the screen opened from it was closed: its ×, as a person would.
    // (It comes back a moment after the screen closes: wait for that moment to pass first; read-only.)
    await page.waitForFunction(() => !(window.OOT_BACK && OOT_BACK.returning && OOT_BACK.returning()), null, { timeout: 3000 }).catch(() => {});
    for (let i = 0; i < 3 && await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').count(); i++) { await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').last().click().catch(() => {}); await page.waitForTimeout(150); }
    // …and Find anything or Help brought back the same way (FIND-BACK): their ×.
    for (const id of ['oot-find', 'oot-help']) { const x = page.locator('#' + id + '[data-oot-returned] .oot-close:visible, #' + id + '[data-oot-returned] [aria-label^="Close"]:visible'); if (await x.count()) { await x.first().click().catch(() => {}); await page.waitForTimeout(150); } }
    for (const sel of ['#oot-stage .stg-close', '#oot-pub .pub-close', '#oot-social .soc-close', '#oot-show .sv-close', '#oot-flyer .fly-close', '#oot-gc .gc-close', '#oot-notice-sheet .ns-close']) {
      if (await page.locator(sel).count()) await page.locator(sel).first().click();
      // An unsaved flyer asks first (Keep editing / Discard changes): leaving, a person discards.
      if (sel === '#oot-flyer .fly-close' && await page.locator('#app-confirm-ok', { hasText: 'DISCARD CHANGES' }).isVisible().catch(() => false)) await page.click('#app-confirm-ok');
    }
    const x = page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]');
    if (await x.count()) await x.first().click();
    // A payout opened from the Pay log sheet, then the log itself (Dec 11): closed with their ×, top one first.
    for (const id of ['oot-pay-split', 'oot-pay-log']) if (await page.locator('#' + id + ' .ps-close').count()) await page.locator('#' + id + ' .ps-close').first().click();
    // CAL-MENU-ONE-ROW (Dec 26): a proposal starts from Calendar ⋮ → Rehearsal proposals → + New proposal, so the list
    // stays open behind the posted proposal: its ×, as a person would (only when no sheet is open over it).
    const px = page.locator('#proposals-list .r828-proposal-close-btn');
    if (!(await page.locator('#reh-sheet').count()) && await px.isVisible().catch(() => false)) await px.click().catch(() => {});
    // A screen closed here that was opened from a ⋮ brings that ⋮ back at once (MENU-RETURN-FLASH): its ×.
    for (let i = 0; i < 3 && await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').count(); i++) { await page.locator('.oot-action-backdrop[data-oot-returned] .songs-sheet-x').last().click().catch(() => {}); await page.waitForTimeout(150); }
  }
  // Band Pay tab: the log is in Pay ⋮ → Pay log (PAY-REWORK, Dec 26); a person taps it to see the payouts (a sheet).
  async function openPayLog(page) {
    if (await page.locator('#oot-pay-log #pl').isVisible().catch(() => false)) return;
    await openTab(page, 'pay', '#pay-menu-btn');
    await page.click('#pay-menu-btn');
    await page.click('#pay-action-sheet .pay-menu-log');
    await page.waitForSelector('#oot-pay-log #pl', { state: 'visible' });
  }
  async function closePayLog(page) {
    if (await page.locator('#oot-pay-split .ps-close').count()) await page.click('#oot-pay-split .ps-close');
    if (await page.locator('#oot-pay-log .ps-close').count()) { await page.click('#oot-pay-log .ps-close'); await page.waitForSelector('#oot-pay-log', { state: 'detached' }); }
    // Pay ⋮ comes back when the log it opened closes (CLOSE-BACK-ALL): its ×, as a person would.
    await closeOverlays(page);
  }
  async function openTab(page, id, readySelector) {
    await closeOverlays(page);
    await closeProposals(page);
    const ready = async () => (await page.locator('#sc-' + id + '.on').count()) > 0 && await page.isVisible(readySelector);
    // The Calendar remembers Month or Agenda: a date tap needs Month, as a person would switch to it.
    const toMonth = async () => { if (id === 'cal' && /\.dc\b/.test(readySelector) && (await page.locator('#sc-cal.on #cal-viewseg button[data-v="month"][aria-pressed="false"]').count())) await page.click('#cal-viewseg button[data-v="month"]'); };
    for (let i = 0; i < 20; i++) {
      await toMonth();
      if (await ready()) return;
      await page.click('#tb-' + id);
      await toMonth();
      try { await page.waitForSelector('#sc-' + id + '.on ' + readySelector.replace(/^#sc-[a-z]+ /, ''), { state: 'visible', timeout: 750 }); if (await ready()) return; } catch (e) {}
    }
    throw new Error('tab ' + id + ' did not open');
  }
  async function inviteLink(page) {
    await openTab(page, 'band', '#band-roster-menu-btn');
    await openInvite(page);   // Mates: the first-bandmate panel during setup, else Mates ⋮ → Invite a musician
    await page.click('#oot-invite .inv-create');
    await page.waitForSelector('#oot-invite .inv-link');
    const link = await page.inputValue('#oot-invite .inv-link');
    await page.click('#oot-invite .inv-close');
    return link;
  }
  /** The beta screen (a band in Rich's private beta): checks the notice each musician reads, then taps Join beta
   *  or Decline. Waits for the band (Join) or the band list (Decline). */
  async function betaGate(page, choice, bandName) {
    await waitOnb(page, 'beta-terms', 20000);
    const text = await page.innerText('#oot-onboard');
    assert.match(text, /Rich, who runs the beta, will see:\s*your name and band\s*the screens you visit\s*the features you use\s*the time you spend/);
    assert.match(text, /Never collected: message text, pay amounts, contacts, location, or recordings\./);
    assert.match(text, /not your bandmates or your bandleader/);
    if (choice === 'decline') { await page.click('#oot-onboard .onb-beta-decline'); await waitOnb(page, 'choose-band'); return text; }
    await page.click('#oot-onboard .onb-beta-join');
    await waitOnb(page, 'none');
    if (bandName) await homeShows(page, bandName);
    return text;
  }
  /** Opens an invitation: a new account signs up; an existing signed-in account just joins.
   *  beta: 'join' | 'decline' when the band is in the private beta (its beta screen comes next). */
  async function join(s, link, name, email, bandName, beta) {
    if (globalThis.__ootBeforeJoin) await globalThis.__ootBeforeJoin(link);   // the tutorial kit's INVITE-CLOCK fix (tutorial-kit.mjs)
    await s.page.goto(link);
    await s.page.waitForFunction(() => { const o = document.getElementById('oot-onboard'); return o && o.style.display !== 'none' && /^(invite|join)$/.test(o.getAttribute('data-onb')); }, null, { timeout: 15000 });
    if (await s.page.evaluate(() => document.getElementById('oot-onboard').getAttribute('data-onb')) === 'invite') {
      await s.page.click('#oot-onboard .onb-go-create');
      await waitOnb(s.page, 'create-account');
      await createAccount(s.page, name, email);
      await waitOnb(s.page, 'join');
    }
    await s.page.click('#oot-onboard .onb-join');
    if (beta) return betaGate(s.page, beta, bandName);
    await waitOnb(s.page, 'none');
    if (bandName) await homeShows(s.page, bandName);
  }
  /** Home ⋮ → Your bands → choose. */
  async function switchBand(page, bandName) {
    await openTab(page, 'home', '#home-menu-btn');
    await page.click('#home-menu-btn');
    await page.locator('button', { hasText: 'Your bands' }).click();
    await waitOnb(page, 'choose-band');
    await page.locator('#oot-onboard .onb-band', { hasText: bandName }).click();
    await homeShows(page, bandName);
  }
  async function openBandChat(page) {
    await openTab(page, 'chat', '#chat-threads .chat-band-row');
    await page.locator('#chat-threads .chat-band-row .chat-thread-open').click();
    await page.waitForSelector('#chat-thread-screen', { state: 'visible' });
  }
  async function openDm(page, name) {
    await openTab(page, 'chat', '#chat-threads .chat-thread-row');
    await page.locator('#chat-threads .chat-member-row', { hasText: name }).locator('.chat-thread-open').click();
    await page.waitForSelector('#chat-thread-screen', { state: 'visible' });
  }
  /** Swipe the calendar (mouse drag standing in for a finger) until it shows this month + n. */
  async function toMonth(page, months) {
    await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
    const want = await page.evaluate((n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + n); return d.getFullYear() * 12 + d.getMonth(); }, months);
    for (let guard = 0; guard < 24; guard++) {
      const cur = await page.evaluate(() => CY * 12 + CM);
      if (cur === want) break;
      const b = await page.locator('#cgrid-wrap').boundingBox();
      const y = b.y + b.height - 6, from = cur < want ? 0.85 : 0.15, to = cur < want ? 0.15 : 0.85;
      await page.mouse.move(b.x + b.width * from, y);
      await page.mouse.down();
      await page.mouse.move(b.x + b.width * to, y, { steps: 4 });
      await page.mouse.up();
      try { await page.waitForFunction((c) => CY * 12 + CM !== c, cur, { timeout: 1500 }); } catch (e) {}
      // A swipe that didn't turn the month (seen on a six-week month, January 2027, swiping back): swipe across the middle
      // of the grid, as a person would try next; for the current month, tap the Today button.
      if ((await page.evaluate(() => CY * 12 + CM)) === cur && guard >= 1) {
        const thisMonth = await page.evaluate(() => { const n = new Date(); return n.getFullYear() * 12 + n.getMonth(); });
        if (want === thisMonth) await page.click('#calendar-hero-today');
        else {
          const ym = b.y + b.height * 0.5;
          await page.mouse.move(b.x + b.width * from, ym); await page.mouse.down();
          await page.mouse.move(b.x + b.width * to, ym, { steps: 4 }); await page.mouse.up();
        }
        try { await page.waitForFunction((c) => CY * 12 + CM !== c, cur, { timeout: 1500 }); } catch (e) {}
      }
      await page.waitForTimeout(700);
      // A drag that ended on a day opens "What kind of event?": close it with its × like a person would.
      const evmX = page.locator('#evm.on [onclick="clM(\'evm\')"]');
      if (await evmX.count()) await evmX.first().click();
      if (await page.locator('#cal-drawer .cal-event-detail-card').count()) await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
    }
    assert.equal(await page.evaluate(() => CY * 12 + CM), want, 'calendar month');
    // CAL-SWIPE-SELECT (Dec 26): a mouse swipe selected the dates it crossed, and the next swipe dragged that text
    // instead of turning the month (CI: HB1-HB6 stuck on January, CGL1 read the selection colour behind the weekdays).
    assert.equal(await page.evaluate(() => String(getSelection())), '', 'a swipe across the calendar selects no text');
    await page.evaluate(() => { try { closeDayDrawer(); } catch (e) {} });
  }
  /** Calendar → empty day → GIG → New Gig sheet → Add Gig. */
  async function addGig(page, { months, day, name, venue, street = '', city = '', loadin = '', sc = '', settime = '', contact = '', notes = '' }) {
    await openTab(page, 'cal', '#sc-cal .dc');
    await toMonth(page, months);
    await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
    // A day with events opens its details first; + Add event (beside the date) adds another.
    await page.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn', { timeout: 5000 }).catch(() => {});
    if (!(await page.locator('#evm.on').count()) && await page.locator('#cal-drawer .cal-drawer-add-btn').count()) {
      await page.locator('#cal-drawer .cal-drawer-add-btn').first().click();
      await page.waitForSelector('#evm.on');
    }
    await page.locator('#evm button', { hasText: 'Show, performance' }).click();
    await page.waitForSelector('#gd-name');
    await page.fill('#gd-name', name);
    await page.fill('#gd-venue', venue);
    if (street) await page.fill('#gd-street', street);
    if (city) await page.fill('#gd-city', city);
    if (loadin) { await page.fill('#gd-loadin', loadin); await page.locator('#gd-loadin').blur(); }
    if (sc) { await page.fill('#gd-sc', sc); await page.locator('#gd-sc').blur(); }
    if (settime) { await page.fill('#gd-settime', settime); await page.locator('#gd-settime').blur(); }
    if (contact) await page.fill('#gd-contact', contact);
    if (notes) await page.fill('#gd-notes', notes);
    await page.click('#gig-detail-modal #gd-body button.sb');
    await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
    await page.waitForTimeout(600);
  }
  /** Calendar → day → REHEARSAL → New Rehearsal sheet → Add Rehearsal. */
  async function addRehearsal(page, { months, day, title = 'Rehearsal', loc = '', start = '', end = '', focus = '', notes = '' }) {
    await openTab(page, 'cal', '#sc-cal .dc');
    await toMonth(page, months);
    await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
    // A day with events opens its drawer first; its + adds another event.
    if (!(await page.locator('#evm.on').count())) {
      await page.waitForSelector('#cal-drawer', { state: 'visible' });
      await page.locator('#cal-drawer .cal-drawer-add-btn').click();
      await page.waitForSelector('#evm.on');
    }
    await page.locator('#evm button', { hasText: 'Practice, run-through, prep' }).click();
    await page.waitForSelector('#rh-title');
    await page.fill('#rh-title', title);
    if (loc) await page.fill('#rh-loc', loc);
    if (start) { await page.fill('#rh-start', start); await page.locator('#rh-start').blur(); }
    if (end) { await page.fill('#rh-end', end); await page.locator('#rh-end').blur(); }
    if (focus) await page.fill('#rh-focus', focus);
    if (notes) await page.fill('#rh-notes', notes);
    await page.click('#gig-detail-modal #gd-body button.r460-rehearsal-save');
    await page.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'), null, { timeout: 10000 });
    await page.waitForTimeout(600);
  }
  /** Calendar day → gig card → gig details (read-only view). */
  async function openGig(page, { months, day }) {
    await openTab(page, 'cal', '#sc-cal .dc');
    await toMonth(page, months);
    await page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
    await page.waitForSelector('#cal-drawer .cal-event-detail-card', { state: 'visible' });
    await page.locator('#cal-drawer .cal-event-detail-card .cal-event-title').first().click();
    await page.waitForSelector('#gig-detail-modal.on #gd-body .r366-gig-title');
  }
  /** SETLIST-MEMBER-EDIT: an owner or admin sets Setlists ⋮ → Who can change setlists ('admins' | 'everyone'). A new
   *  band keeps setlists to owners and admins; a story where a musician changes a setlist starts with this. */
  async function setlistEdit(page, value) {
    await openTab(page, 'sets', '#setlists-menu-btn');
    await page.click('#setlists-menu-btn');
    await page.locator('#setlists-action-sheet [data-action="setlist-perms"]').click();
    await page.waitForSelector('#oot-sl-perms .slp-opt', { state: 'visible' });
    if (await page.locator('#oot-sl-perms .slp-opt[data-v="' + value + '"][aria-checked="false"]').count()) {
      await page.locator('#oot-sl-perms .slp-opt[data-v="' + value + '"]').click();
      await page.waitForFunction(() => (window.__toasts || []).some((t) => /^Saved — (everyone in the band|only owners and admins) can change setlists\.$/.test(t.text)), null, { timeout: 10000 });
    }
    await page.click('#oot-sl-perms .slp-close');
  }
  return { keepsOtherBandsPrivate, appUrl, phone, waitOnb, createAccount, homeShows, startBand, closeOverlays, openTab, inviteLink, join, betaGate, switchBand, openBandChat, openDm, toMonth, addGig, addRehearsal, openGig, openHomeMenu, closeSheet, homeMenuLabels, openPayLog, closePayLog, setlistEdit };
}

/** Rehearsal proposals covers the Calendar and the tabs (CAL-PROPS-BACKDROP): a person closes it (×) before tapping anything behind it. */
export async function closeProposals(page) {
  const x = page.locator('#proposals-list .r828-proposal-close-btn');
  if (!(await x.isVisible().catch(() => false))) return;
  await x.click();
  await page.waitForFunction(() => document.getElementById('proposals-list').style.display !== 'block', null, { timeout: 5000 });
}
/** Mates → Invite a musician: the "Invite your first bandmate" panel while it's showing (first-time setup), otherwise
 *  Mates ⋮ → Invite a musician. Mates must be open. */
export async function openInvite(page) {
  // Mates ⋮ already back on screen after Invite's × (CLOSE-BACK-ALL: closing a screen with its × brings back the ⋮ it was opened from, at once since MENU-RETURN-FLASH): its row.
  if (await page.locator('#band-roster-action-backdrop[data-oot-returned] .rm-invite').count()) { await page.locator('#band-roster-action-sheet .rm-invite').click(); return; }
  if (await page.locator('#oot-mates-invite .oot-invite-btn:visible').count()) { await page.click('#oot-mates-invite .oot-invite-btn'); return; }
  await page.click('#band-roster-menu-btn');
  await page.locator('#band-roster-action-sheet .rm-invite').click();
}
/** Calendar ⋮ → Rehearsal proposals (the list and its history). A tap a musician makes; no shortcuts. */
export async function openProposalsMenu(page) {
  // Already on the proposals list (Confirm and Vote return there): a person just keeps reading it.
  if (await page.locator('#proposals-list .r828-proposal-close-btn').isVisible().catch(() => false)) return;
  await page.click('#cal-viewbar .cal-more');
  await page.waitForSelector('#cal-more-menu [data-k="proposals"]');
  await page.click('#cal-more-menu [data-k="proposals"]');
}

/** A Calendar day card's ⋮ → ✎ Edit (gig or rehearsal). `card` is the card's locator, or omitted for the first card. */
export async function editFromCard(page, card) {
  const c = card || page.locator('#cal-drawer .cal-event-detail-card').first();
  await c.locator('.cal-ev-kebab').click();
  await page.locator('.cal-ev-menu .cal-ev-edit-item').click();
}
/** Details (gig or rehearsal) → its ⋮ → Edit gig / Edit rehearsal. */
export async function editFromDetails(page) {
  await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  await page.locator('#detail-action-sheet .songs-sheet-btn', { has: page.locator('.songs-sheet-btn-label', { hasText: /^Edit (gig|rehearsal)$/ }) }).first().click();
}
/** Rehearsal Details → its ⋮ → Share rehearsal (the share preview). */
export async function shareFromDetails(page) {
  await page.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab');
  await page.locator('#detail-action-sheet .songs-sheet-btn', { has: page.locator('.songs-sheet-btn-label', { hasText: /^Share rehearsal$/ }) }).first().click();
  await page.waitForSelector('#oot-schedshare .ss-one');
}
/** A Calendar day card's ⋮ → Share (rehearsal or gig). */
export async function shareFromCard(page, card) {
  await card.locator('.cal-ev-kebab').click();
  await page.locator('.cal-ev-menu .cal-ev-share').click();
}
/** The event editor's ×: when there are unsaved edits it asks "Discard changes?" → Discard changes. */
export async function closeEditorDiscarding(page) {
  await page.locator('#gig-detail-modal.on [onclick="clM(\'gig-detail-modal\')"]').first().click();
  try { await page.waitForSelector('#app-confirm', { state: 'visible', timeout: 1500 }); } catch (e) { return false; }
  if (!/Discard changes\?/.test(await page.innerText('#app-confirm'))) return false;
  await page.click('#app-confirm-ok');
  await page.waitForTimeout(300);
  return true;
}

// ── Flyer editor (FLYER-B, poster first): the poster fills the screen with Size ▾ · Undo · ⋮ · × on it, and Photo · hint ·
//    Save at the foot. ⋮ → Flyer options holds the tools: Edit words (Words · Look · Photo panels), Change the look, Change
//    photo, Special message, Put pieces back… A saved flyer opens as the saved poster with Share flyer. ──
/** ⋮ → Flyer options → the row with this class (e.g. 'fly-opt-words'). */
export async function flyerOption(page, cls) {
  await page.click('#oot-flyer .fly-more');
  await page.waitForSelector('.cal-ev-menu[data-for="flyer-editor"]');
  await page.click(`.cal-ev-menu[data-for="flyer-editor"] .${cls}`);
  await page.waitForFunction(() => !document.querySelector('.cal-ev-menu[data-for="flyer-editor"]'));
}
/** Size ▾ → Post (feed) · Story (phone) · Print (print). */
export async function flyerSize(page, fmt) {
  await page.click('#oot-flyer .fly-size');
  await page.waitForSelector('.cal-ev-menu[data-for="flyer-size"]');
  await page.click(`.cal-ev-menu[data-for="flyer-size"] .fly-format[data-format="${fmt}"]`);
  await page.waitForFunction((f) => document.querySelector(`#oot-flyer .fly-canvas[data-format="${f}"]`), fmt, { timeout: 15000 });
}
/** The size the editor shows now ('feed' | 'phone' | 'print'). */
export async function flyerSizeNow(page) { return page.getAttribute('#oot-flyer .fly-canvas', 'data-format'); }
export async function flyerPanel(page, tab) {
  if (!(await page.locator('#oot-flyer-panel').count())) await flyerOption(page, tab === 'style' ? 'fly-opt-look' : 'fly-opt-words');
  if (!(await page.locator(`#oot-flyer-panel[data-tab="${tab}"]`).count())) await page.click(`#oot-flyer-panel .flp-tab[data-tab="${tab}"]`);
  await page.waitForSelector(`#oot-flyer-panel[data-tab="${tab}"]`);
}
export async function flyerDone(page) {
  await page.click('#oot-flyer-panel .flp-done');
  await page.waitForSelector('#oot-flyer-panel', { state: 'detached' });
  await page.waitForTimeout(300);
}
/** The flyer's text as the Details panel shows it. */
export async function flyerText(page) {
  await flyerPanel(page, 'details');
  const t = await page.$$eval('#oot-flyer-panel .fly-text', (els) => Object.fromEntries(els.map((e) => [e.getAttribute('data-key'), e.value])));
  await flyerDone(page);
  return t;
}
/** Details → type into a line → Done. */
export async function flyerFill(page, key, value) {
  await flyerPanel(page, 'details');
  await page.fill(`#oot-flyer-panel .fly-text[data-key="${key}"], #oot-flyer-panel .fly-extra[data-key="${key}"]`, value);
  await flyerDone(page);
}
/** From the saved poster: Share flyer → the share sheet. */
export async function flyerShare(page) {
  await page.click('#oot-flyer .fly-share');
  await page.waitForSelector('#oot-flyer-share .fsh-chat');
}
/** FLYER-SHARE-SHEET: the format each Made-for place makes (feed 4:5, phone 9:16, print 8½ × 11). */
export const FLYER_DEST_FORMAT = { ig: 'feed', fb: 'feed', story: 'phone', text: 'phone', paper: 'print' };
/** Share flyer → Made for ▾ → a place (ig, fb, story, text, paper; or a format: feed, phone, print), then wait until the
 *  preview shows that format's picture. Returns its natural size. */
export async function flyerMadeFor(page, dest) {
  const key = ({ feed: 'ig', phone: 'story', print: 'paper' })[dest] || dest, fmt = FLYER_DEST_FORMAT[key];
  await page.click('#oot-flyer-share .fsh-madefor');
  await page.click(`.cal-ev-menu[data-for="flyer-made-for"] .fsh-dest[data-dest="${key}"]`);
  return flyerPreviewReady(page, fmt, key);
}
/** Wait until the Share flyer preview has finished drawing `fmt` (and `dest`, when given); its natural size. */
export async function flyerPreviewReady(page, fmt, dest) {
  await page.waitForFunction(([f, d]) => {
    const st = document.querySelector('#oot-flyer-share .fsh-stage'), i = document.querySelector('#oot-flyer-share .fsh-preview');
    return st && i && !st.classList.contains('is-loading') && i.getAttribute('data-format') === f && (!d || i.getAttribute('data-dest') === d) && i.complete && i.naturalWidth > 0;
  }, [fmt, dest || ''], { timeout: 30000 });
  return page.$eval('#oot-flyer-share .fsh-preview', (i) => i.naturalWidth + '×' + i.naturalHeight);
}
/** Share flyer → Band chat → confirm. */
export async function flyerSendToChat(page) {
  await flyerShare(page);
  await page.click('#oot-flyer-share .fsh-chat');
  await page.waitForSelector('#app-confirm', { state: 'visible' });
  await page.click('#app-confirm-ok');
}
/** Calendar → Agenda: the Filter button → tick exactly `keys` (gig, rehearsal, blackout, custom, personal) → Show events. Empty = Show all types. */
export async function agendaFilter(page, keys) {
  await page.click('#cal-agenda .ag-filter');
  await page.waitForSelector('#ag-filter-sheet .agf-cb');
  if (!keys || !keys.length) { await page.click('#ag-filter-sheet .agf-all'); }
  else {
    for (const cb of await page.$$('#ag-filter-sheet .agf-cb')) {
      const want = keys.includes(await cb.getAttribute('data-k'));
      if ((await cb.isChecked()) !== want) await cb.click();
    }
    await page.click('#ag-filter-sheet .agf-apply');
  }
  await page.waitForSelector('#ag-filter-sheet', { state: 'detached' });
}
/** What the Agenda filter button says, and whether a filter is on (gold outline). */
export async function agendaFilterState(page) {
  return page.evaluate(() => ({ label: document.querySelector('#cal-agenda .ag-filter').getAttribute('data-full'), active: document.querySelector('#cal-agenda .ag-filter').getAttribute('data-active') === 'true' }));
}
/** Calendar ⋮ → Share band schedule. */
export async function shareSchedule(page) {
  // Calendar ⋮ (or the one already back on screen after closing a screen opened from it: MENU-RETURN-FLASH).
  if (!(await page.locator('#cal-more-menu[data-oot-returned]').count())) await page.click('#cal-viewbar .cal-more');
  await page.click('#cal-more-menu [data-k="share"]');
}

/** Song details' own ⋮ (SONG-PAGE): opens it if it isn't open, then taps the item, as a person does. sel: the item's
 *  class ('.sd-findmissing', '.sd-lyr-play', …); without one the menu is left open to read. */
export async function songMenu(page, sel) {
  if (!(await page.locator('.song-menu').count())) await page.click('#song-info-modal.on #si-more');
  await page.waitForSelector('.song-menu');
  if (sel) await page.click('.song-menu ' + sel);
}
/** An item's words once the lyrics are known ("Edit lyrics Change the words the band sees"), then the menu closed. */
export async function songMenuText(page, sel) {
  await songMenu(page);
  const t = (await page.innerText('.song-menu ' + sel)).replace(/\s+/g, ' ').trim();
  await page.click('.oot-action-backdrop .song-menu .songs-sheet-x');
  await page.waitForFunction(() => !document.querySelector('.song-menu'));
  return t;
}
/** Closes the song, first its ⋮ if closing a screen opened from there brought it back (CLOSE-BACK-ALL). */
export async function closeSongPage(page) {
  await page.waitForTimeout(500);
  if (await page.locator('.song-menu').count()) { await page.click('.oot-action-backdrop .song-menu .songs-sheet-x'); await page.waitForFunction(() => !document.querySelector('.song-menu')); }
  await page.click('#song-info-modal [aria-label="Close song details"]');
}
