// RIFFLEY-EVERYWHERE browser stories (Dec 30; local emulators, a fictional band): every form that adds something starts
// with one link to the assistant's own page, set to that form. There a person talks, types or pastes, and comes back to
// the SAME open form, filled: what they typed and the day they picked stay, nothing is saved before the form's own
// button, a personal event's words, phone numbers and emails never leave the phone, and a sub sees no link.
//
// Shortcuts a customer can't take (named, per CLAUDE.md):
//   - `?accounts=1`, the emulator test build, and the staging flag + the worker's address injected (as assist-ai.browser);
//   - the assistant worker runs locally in stub mode (assist-sender.mjs): its answers are the rules', not a real AI's;
//     "an older assistant" and "no signal" are Playwright routes;
//   - words are typed into the box (the keyboard's own mic types the same way); no real speech is tested;
//   - Firestore is read with rules off to check nothing was written; never written;
//   - `OOT_ASSIST_CONFIRM` (the card the live build has) injected in RE1, RE4 and RE5, and
//     `OOT_RIFFLEY_TALK` (follow-up questions) in RE5;
//   - RE10 keeps the assistant's files back until it has looked at the menu, as on a slow signal;
//   - the light theme for pictures and the header check is a class switch (OOT_RIFFLEY_SHOTS=dir).
// Accounts, the band, joining, the role change, the gig and every form are done through the screens.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { startAssistSender } from './assist-sender.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, listDocs, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, flyerPanel, homeMenuRow } from './journeys.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = process.env.OOT_RIFFLEY_SHOTS || '';
const BAND = 'Copper Kettle Club';
let testEnv, server, browser, worker;
const J = journeys(() => server);
const flat = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const iso = (x) => x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0');
const staging = (url) => `window.OOT_STAGING = true; window.OOT_ASSIST_URL = ${JSON.stringify(url)};`;
// This machine may not reach the font server; OOT_FONTS_CSS names a file with the same fonts inside it (never in the repo).
const FONTS = process.env.OOT_FONTS_CSS ? readFileSync(process.env.OOT_FONTS_CSS, 'utf8') : '';
/** card: the "Here’s what I understood" card on, as the live build has it. */
const phone = async (label, card, talk) => {
  const ph = await J.phone(label, [], staging(worker.url) + (card ? ' window.OOT_ASSIST_CONFIRM = true;' : '') + (talk ? ' window.OOT_RIFFLEY_TALK = true;' : ''), { viewport: { width: 390, height: 844 } });
  if (FONTS) { await ph.page.route('https://fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: FONTS })); await ph.page.reload(); }
  return ph;
};
/** The link in its real letters (when they load), at both widths: nothing cut, and room between logo, words and arrow. */
async function fits(p, l) {
  const out = [];
  for (const w of [360, 390]) {
    await p.setViewportSize({ width: w, height: w === 360 ? 640 : 844 });
    out.push(await l.evaluate(async (e, need) => {
      if (need) await Promise.all(['600 15px', '700 20px'].map((f) => document.fonts.load(f + ' "Exo 2"'))); await document.fonts.ready;
      const words = e.querySelector('.rl-words'), rg = document.createRange(); rg.selectNodeContents(words);
      const t = rg.getBoundingClientRect(), g = e.querySelector('img').getBoundingClientRect(), a = e.querySelector('svg').getBoundingClientRect(), b = e.getBoundingClientRect();
      return { w: innerWidth, real: document.fonts.check('700 20px "Exo 2"') && [...document.fonts].some((f) => /Exo 2/.test(f.family) && f.status === 'loaded'), logo: g.width + 'x' + g.height, h: Math.round(b.height), before: Math.round(t.left - g.right), after: Math.round(a.left - t.right), edge: Math.round(b.right - a.right), words: Math.round(t.width) };
    }, !!FONTS));
  }
  for (const f of out) assert.ok(f.logo === '99x40' && f.before >= 8 && f.after >= 8 && f.edge >= 8 && f.h <= 72 && (f.real || !FONTS), 'the link fits: ' + JSON.stringify(f));
  return out;
}
const PICK = (() => { const d = new Date(); d.setDate(12); d.setMonth(d.getMonth() + 2); return d; })();   // the day tapped: the 12th, two months on
const WATCHED = ['events', 'gigdetails', 'gigPrivate', 'gigTerms', 'proposals', 'gigOffers', 'suggestions', 'announcements', 'library', 'gigChanges', 'gigNotices', 'venues', 'messages', 'pay', 'setlists', 'availability', 'busy', 'importantDates', 'contacts', 'payRequests'];
async function data(b) { const o = {}; for (const c of WATCHED) o[c] = await listDocs(testEnv, 'bands/' + b + '/' + c); return JSON.stringify(o); }
async function bandId() { let id = null; await testEnv.withSecurityRulesDisabled(async (ctx) => { const q = await ctx.firestore().collection('bands').where('name', '==', BAND).get(); id = q.docs[0] && q.docs[0].id; }); return id; }
async function shoot(page, name) {
  if (!SHOTS) return;
  for (const [w, h] of [[390, 844], [360, 640]]) {
    await page.setViewportSize({ width: w, height: h });
    for (const theme of ['dark', 'light']) {
      await page.evaluate((t) => { document.body.classList.toggle('light', t === 'light'); const x = document.getElementById('app-toast'); if (x) x.style.display = 'none'; }, theme);
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `${name}-${w}-${theme}.png`) });
    }
  }
  await page.evaluate(() => document.body.classList.remove('light'));
  await page.setViewportSize({ width: 390, height: 844 });
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  worker = await startAssistSender({ origin: server.origin });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
});
after(async () => { if (browser) await browser.close(); if (worker) await worker.close(); if (server) await server.close(); if (testEnv) await testEnv.cleanup(); });

// ── Taps ──
async function chooser(p, months = 2, day = 12) {
  await J.closeOverlays(p);
  await J.openTab(p, 'cal', '#sc-cal .dc'); await J.toMonth(p, months);
  await p.locator('#sc-cal .dc', { has: p.locator('.dn', { hasText: new RegExp('^' + day + '$') }) }).first().click();
  await p.waitForSelector('#evm.on, #cal-drawer .cal-drawer-add-btn');
  if (!(await p.locator('#evm.on').count())) await p.locator('#cal-drawer .cal-drawer-add-btn').first().click();
  await p.waitForSelector('#evm.on button[data-type="blackout"]');
}
const kindOf = (type) => async (p) => { await chooser(p); await p.locator(`#evm button[data-type="${type}"]`).click(); };
const songsMenu = (label) => async (p) => { await J.closeOverlays(p); await J.openTab(p, 'songs', '#songs-menu-btn'); await p.click('#songs-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: label }).first().click(); };
const payKind = (cls) => async (p) => { await J.closeOverlays(p); await J.openTab(p, 'pay', '#sc-pay button.ab'); await p.click('#sc-pay button.ab'); await p.waitForSelector('#oot-pay-kind, #oot-pay-ask'); if (await p.locator('#oot-pay-kind').count()) await p.click('#oot-pay-kind .' + cls); };
const gigDay = new Date(PICK.getFullYear(), PICK.getMonth(), 20);
const openGig = async (p) => { await J.closeOverlays(p); await J.openGig(p, { months: 2, day: 20 }); };
async function openFlyer(p) { await openGig(p); await p.click('#r366-gig-flyer'); await p.waitForFunction(() => { const c = document.querySelector('#oot-flyer .fly-canvas'); return c && c.getAttribute('data-design'); }, null, { timeout: 20000 }); await flyerPanel(p, 'details'); }

/** Where each form shows its own title. */
const TITLE = { gig: '#gig-detail-modal .mot', rehearsalNew: '#gig-detail-modal .mot', busy: '#gig-detail-modal .mot', gigOffer: '#reh-sheet .reh-sheet-title', rehearsal: '#reh-sheet .reh-sheet-title', customDate: '#idate-title',
  personal: '#oot-personal .onb-brand', addSongs: '#import-songs-modal .mot', addSong: '#si-title', suggestSong: '#oot-sugg .onb-brand', announcement: '#oot-ann .ann-composer > summary', gigChange: '#oot-gc .onb-brand', flyerWording: '#oot-flyer-panel .onb-brand, #oot-flyer-panel .flp-title',
  venueDetails: '#oot-venue .onb-brand', paySplit: '#oot-pay-new .onb-brand', otherIncome: '#oot-pay-new .onb-brand', reimbursement: '#oot-pay-ask .onb-brand', reimburseMate: '#oot-pay-adjust .onb-brand', addContact: '#contact-modal-title', setlistFromDescription: '#r636-setlist-create-backdrop > div > div' };
/** Each form: how a leader opens it, what's typed first, and what its page's OWN example fills. */
const FORMS = [
  { a: 'gig', name: 'New gig', open: kindOf('gig'), typed: ['#gd-notes', 'Bring the banner'], typedAfter: 'Bring the banner\nPlays 8:00 PM–11:00 PM', fills: { '#gd-venue': 'Elks Lodge', '#gd-loadin': '6:00 PM', '#gd-date': /-02-06$/ } },
  { a: 'gigOffer', name: 'Gig offer', open: kindOf('gigoffer'), typed: ['.gof-f-notes', 'Outdoor stage'], fills: { '.gof-f-venue': 'Canyon Club', '.gof-date': /-01-08$/, '.gof-f-loadin': '18:30', '.gof-f-settime': '20:00', '.gof-f-fee': /^400/ } },
  { a: 'rehearsalNew', name: 'New rehearsal', open: kindOf('rehearsal'), typed: ['#rh-notes', 'Bring your own cables'], fills: { '#rh-loc': /^sam.s garage$/i, '#rh-start': '7:00 PM', '#rh-end': '9:30 PM', '#rh-focus': 'Harmonies' } },
  { a: 'rehearsal', name: 'Propose rehearsal', open: async (p) => { await J.closeOverlays(p); await J.openTab(p, 'cal', '#sc-cal .dc'); await p.click('#cal-viewbar .cal-more'); await p.locator('#cal-more-menu [data-k="proposals"]').click(); await p.locator('#proposals-list .r828-proposal-add-btn').click(); },
    typed: ['.reh-field-notes', 'New set list'], fills: { '.reh-field-location': /^sam.s place$/i, '.reh-startTime': '19:00', '.reh-endTime': '22:00' }, ask: true },
  { a: 'busy', name: 'New blackout', open: kindOf('blackout'), typed: null, fills: { '.av-start': /-02-12$/, '.av-end': /-02-15$/, '.av-note': /family trip/i } },
  { a: 'customDate', name: 'New custom date', open: kindOf('custom'), typed: ['#idate-note', 'Cake at Mo’s'], fills: { '#idate-name': /band anniversary/i, '#idate-date': /-06-05$/ } },
  { a: 'personal', name: 'Personal', open: kindOf('personal'), typed: ['.ps-note', 'Bring the card'], fills: { '.ps-title': 'Dentist', '.ps-start': '2:00 PM', '.ps-end': '3:00 PM' } },
  { a: 'addSongs', name: 'Import or paste songs', open: songsMenu('Import or paste songs'), typed: ['#import-songs-textarea', 'Paper Lanterns'], fills: { '#import-songs-textarea': /^Paper Lanterns\nBrown Eyed Girl\nMustang Sally\nProud Mary/ }, adds: true },
  { a: 'addSong', name: 'Add new song', open: songsMenu('Add new song'), typed: ['#si-lyrics', 'Lanterns low'], fills: { '#si-title-edit': 'Harbor Lights', '#si-artist-edit': 'Dana Cole', '#si-key': 'G', '#si-bpm': '118' } },
  { a: 'suggestSong', name: 'New suggestion', open: songsMenu('Suggest a song'), typed: ['.sg-version', 'live'], fills: { '.sg-title': 'Valerie', '.sg-artist': 'Amy Winehouse', '.sg-note': /good closer/i } },
  { a: 'setlistFromDescription', name: 'New setlist', open: async (p) => { await J.closeOverlays(p); await J.openTab(p, 'sets', '#setlists-menu-btn'); if (await p.locator('#sll .oot-first-setlist').count()) await p.click('#sll .oot-first-setlist'); else { await p.click('#setlists-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'New setlist' }).first().click(); } },
    say: 'winter warmer set', typed: null, fills: { '#r636-setlist-name': /winter warmer set/i } },
  { a: 'announcement', name: 'New announcement', open: async (p) => { await J.closeOverlays(p); await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await p.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Announcements' }).first().click(); await p.waitForSelector('#oot-ann .ann-composer'); if (!(await p.locator('#oot-ann .ann-composer[open]').count())) await p.click('#oot-ann .ann-composer summary'); },
    typed: null, fills: { '.ann-new': /black one Saturday/ } },
  { a: 'gigChange', name: 'Change the gig', open: async (p) => { await openGig(p); await p.click('#gig-detail-modal.on #r366-gig-menu-wrap .oot-detail-kebab'); await p.locator('#detail-action-sheet .songs-sheet-btn', { hasText: 'Send a gig change' }).first().click(); }, typed: ['.gc-f[data-k="city"]', 'Port Fiction'], fills: { '.gc-f[data-k="loadin"]': /5:30/ } },
  { a: 'flyerWording', name: 'Edit words', open: openFlyer, typed: ['.fly-extra[data-key="doors"]', '7 PM'], fills: { '.fly-extra[data-key="cover"]': /free|no cover/i } },
  { a: 'venueDetails', name: 'Venue details', open: async (p) => { await openFlyer(p); await p.click('#oot-flyer-panel .fly-find'); await p.click('#oot-venue .ven-manual'); }, typed: ['.ven-f[data-k="website"]', 'canyonclub.example'], fills: { '.ven-f[data-k="name"]': 'Canyon Club', '.ven-f[data-k="street"]': '12 Elm Row', '.ven-f[data-k="city"]': 'Port Fiction', '.ven-f[data-k="phone"]': '555-0142' } },
  { a: 'paySplit', name: 'Split gig pay', open: payKind('pay-new-split'), typed: ['#pe', '40'], fills: { '#pg': '800' } },
  { a: 'otherIncome', name: 'Other income', open: payKind('pay-new-income'), typed: ['#pe', '15'], fills: { '#pv': /^tips$/i, '#pg': '120' } },
  { a: 'reimbursement', name: 'Reimbursement', open: payKind('pm-ask-btn'), typed: ['.rq-note', 'Receipt in the van'], fills: { '.rq-amt': '35', '.rq-label': /cables/i }, keeps: '.rq-date' },
  { a: 'reimburseMate', name: 'Record reimbursement', open: async (p) => { await payKind('pm-ask-btn')(p); await p.click('#oot-pay-ask .rq-for [data-for="mate"]'); }, typed: null, say: '$45 to Sam for strings on Friday', fills: { '.aj-amt': '45', '.aj-label': /strings/i } },
  { a: 'addContact', name: 'Add contact', open: async (p) => { await J.closeOverlays(p); await J.openTab(p, 'band', '#band-roster-menu-btn'); if (!(await p.locator('#contacts-add-btn button').isVisible())) await p.click('#contacts-pill'); await p.locator('#contacts-add-btn button').click(); }, typed: ['#ct-note', 'Met at the fair'], fills: { '#ct-name': 'Dana Cole', '#ct-org': 'Elks Lodge', '#ct-ph': /555.?0142/, '#ct-pref': 'text', '#ct-role': 'Booker / agent' } }
];
const ROOT = '#gd-body, #reh-sheet, #idate-modal, #oot-personal, #import-songs-modal, #song-info-modal, #oot-sugg, #r636-setlist-create-backdrop, #oot-ann, #oot-gc, #oot-flyer-panel, #oot-venue, #oot-pay-new, #oot-pay-ask, #oot-pay-adjust, #contact-modal';
/** A field of the form on screen (its last match that shows). */
const val = (p, sel) => p.evaluate((s) => { const e = [...document.querySelectorAll(s)].filter((x) => x.offsetParent !== null || x.type === 'hidden').pop() || document.querySelector(s); return e ? e.value : null; }, sel);
const linkOf = (p, a) => p.locator(`button.rl[data-a="${a}"]`);

// Forms whose filled boxes are all plain boxes, so a person can empty them again.
const CLEAR = { customDate: ['#idate-date', '#idate-name'], announcement: ['.ann-new'], venueDetails: ['.ven-f[data-k="name"]', '.ven-f[data-k="street"]', '.ven-f[data-k="city"]', '.ven-f[data-k="phone"]'] };
/** Out of any box, as a tap on the form's title does. */
const tapTitle = (p) => p.evaluate(() => { if (document.activeElement) document.activeElement.blur(); });

/** What the header's line cuts through on Riffley's page, and where the card stands. */
const cutByHeader = (p) => p.evaluate(() => {
      const sh = document.querySelector('#oot-assist .oot-action-sheet'), head = sh.querySelector('.as-head'), line = head.getBoundingClientRect().bottom, s = sh.getBoundingClientRect(), box = sh.querySelector('.as-ask').getBoundingClientRect();
      const cut = [...sh.querySelectorAll('button, textarea, svg, img, .as-howto, .as-example, .as-task-name, .as-note, .as-q, .as-card-title, li, .as-hint, .as-sub, .as-hello')].filter((x) => !head.contains(x) && x.getClientRects().length).map((x) => [x.className || x.nodeName, x.getBoundingClientRect()]).filter(([, b]) => b.height && b.top < line - 0.5 && b.bottom > line).map(([n, b]) => n + ' ' + Math.round(b.bottom - line) + 'px');
      return { cut, scrolled: Math.round(sh.scrollTop), top: Math.round(box.top - line), under: Math.round(s.bottom - box.bottom), tall: Math.round(box.height), room: Math.round(s.bottom - line) };
    });
/** "Here’s what I understood" at both widths, dark and light: once the page has stopped moving nothing is cut through by
 *  the header’s line, and the whole card can be read. again: back to the words, so the card comes up afresh. */
async function clearOfHeader(p, again, a, shots) {
  for (const [w, h] of [[360, 640], [390, 844]]) for (const theme of ['dark', 'light']) {
    await again(); await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => document.body.classList.toggle('light', t === 'light'), theme);
    await p.click('#oot-assist .as-go');
    for (let i = 0; i < 3 && !(await p.locator('#oot-assist .as-ask:not([hidden]) .as-confirm').count()); i++) { const q = p.locator('#oot-assist .as-ask:not([hidden]) .as-opt:not([disabled])').first(); await Promise.race([q.waitFor(), p.locator('#oot-assist .as-confirm').waitFor()]); if (await q.count()) await q.click(); await p.waitForTimeout(500); }
    await p.locator('#oot-assist .as-confirm').waitFor(); await p.waitForTimeout(700);
    const r = await cutByHeader(p);
    console.log('[card]', a, w, theme, JSON.stringify(r));
    if (shots) await p.screenshot({ path: path.join(SHOTS, `${a}-4card-${w}-${theme}.png`) });
    assert.deepEqual(r.cut, [], `${w} ${theme}: nothing cut through by the header’s line`);
    assert.ok(r.top >= 0 && (r.under >= -1 || r.tall > r.room), `${w} ${theme}: the card is in view ` + JSON.stringify(r));
  }
  await p.evaluate(() => document.body.classList.remove('light')); await p.setViewportSize({ width: 390, height: 844 });
}

/** Every form in turn: the link, its page, × and back, its own example, and nothing saved. */
async function walk(p, B, before, forms, tag, shots) {
  const only = process.env.OOT_RIFFLEY_ONLY, bad = [];
  for (const f of forms) {
    if (only && !only.split(',').includes(f.a)) continue;
    try {
      await f.open(p);
      const l = linkOf(p, f.a); await l.waitFor({ timeout: 10000 });
      assert.equal(await p.locator('button.rl:visible').count(), 1, 'one link');
      assert.equal(await p.locator('.as-fill-line').count(), 0, 'no old line');
      assert.equal(flat(await l.innerText()), 'Auto-fill form');
      assert.equal(await l.getAttribute('aria-label'), 'Riffley, AI Assistant: Auto-fill form');
      const box = await l.boundingBox(); assert.ok(box.height >= 52 && box.height <= 72, 'height ' + box.height);
      console.log('[' + tag + '] fit', f.a, JSON.stringify(await fits(p, l)));
      const title = flat((await p.locator(TITLE[f.a] + ':visible').first().innerText()).trim().split('\n')[0]);
      const name = tag === 'RE4' && f.a === 'reimbursement' ? 'Ask to be paid back' : f.name;
      assert.equal(title.replace(/^[^A-Za-z]+/, ''), name, 'the form’s own title');
      const offer = await p.evaluate(() => { const o = OOT_ASSIST_UI.formOffers(); return o && [o.action, o.name, !!o.host]; });
      assert.deepEqual(offer, [f.a, name, true]);
      if (shots) await shoot(p, f.a + '-1form');
      if (f.typed) await p.locator(f.typed[0]).last().fill(f.typed[1]);
      const picked = await p.evaluate((r) => { const e = [...document.querySelectorAll(r)].flatMap((x) => [...x.querySelectorAll('input[type=date]')]).filter((x) => x.offsetParent !== null)[0]; return e ? e.value : ''; }, ROOT);
      // There and back with ×: the form is as it was.
      await l.click(); await p.waitForSelector('#oot-assist .as-text', { state: 'visible' });
      assert.match(flat(await p.innerText('#oot-assist .as-task-chip')), new RegExp('^' + name + '$'), 'the page says the form’s own title');
      assert.match(await p.innerText('#oot-assist .as-howto'), /^Talk, type or paste it here/);
      const ex = flat(await p.innerText('#oot-assist .as-example')).replace(/^For example: “|”$/g, '');
      assert.ok(ex.length > 5, 'an example');
      await p.waitForTimeout(200); if (shots) await shoot(p, f.a + '-2page');
      await p.click('#oot-assist .as-close'); await p.waitForSelector('#oot-assist', { state: 'detached' });
      if (f.typed) assert.equal(await val(p, f.typed[0]), f.typed[1], 'typed text after ×');
      await linkOf(p, f.a).click(); await p.waitForSelector('#oot-assist .as-text', { state: 'visible' });
      await p.fill('#oot-assist .as-text', f.say || ex);
      assert.match(flat(await p.innerText('#oot-assist .as-go')), f.a === 'setlistFromDescription' ? /^Prepare setlist$/ : /^Fill in the form$/);
      await p.click('#oot-assist .as-go');
      for (let i = 0; i < 2; i++) {   // at most two questions ("Tue Jan 5 or Jan 12?"): the first answer
        const r = await p.waitForFunction(() => { if (document.querySelector('#oot-assist .as-ask:not([hidden]) .as-confirm')) return 'gone'; const q = document.querySelector('#oot-assist .as-ask:not([hidden]) .as-opt:not([disabled])'); return !document.getElementById('oot-assist') ? 'gone' : q ? 'q' : false; }, null, { timeout: 15000 }).then((h) => h.jsonValue());
        if (r === 'gone') break;
        await p.locator('#oot-assist .as-opt').first().click(); await p.waitForTimeout(500);
      }
      if (await p.locator('#oot-assist').count()) {
        const c = p.locator('#oot-assist .as-confirm'); await c.waitFor();
        assert.equal(flat(await c.locator('.as-card-title').innerText()), name, 'the card says the form’s own title');
        assert.equal(flat(await c.locator('.as-open-form').innerText()), 'Fill in the form');
        const lines = await c.locator('.as-card-items li').allInnerTexts();   // only what the form gets
        assert.ok(lines.length && !lines.some((x) => /^For the gig on/.test(x) || (f.keeps && /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) /.test(x))), 'the card promises only what it fills: ' + lines);
        await clearOfHeader(p, () => p.click('#oot-assist .as-notquite'), f.a, shots);
        await c.locator('.as-open-form').click();
      }
      await p.waitForSelector('#oot-assist', { state: 'detached' });
      await p.waitForTimeout(250);
      const got = {}; for (const [sel, want] of Object.entries(f.fills)) { got[sel] = await val(p, sel); if (want instanceof RegExp) assert.match(String(got[sel]), want, sel); else assert.equal(got[sel], want, sel); }
      if (f.keeps) assert.equal(await val(p, f.keeps), picked, 'the gig’s day isn’t the day it was paid');
      if (f.typed && !f.adds) assert.equal(await val(p, f.typed[0]), f.typedAfter || f.typed[1], 'typed text after the fill');
      console.log('[' + tag + ']', f.a, JSON.stringify(ex), JSON.stringify(got), 'picked', picked);
      const noted = await p.locator('.oot-af-note:visible').count();
      assert.equal(noted, 1, 'the note says it was filled');
      assert.equal(await p.locator('button.rl:visible').count(), 0, 'no link on a form already filled');
      assert.equal(await p.locator('#sg-find-q.oot-af-gap:visible, #si-find .oot-af-gap:visible').count(), 0, 'a search box isn’t shown as missing');
      if (shots) await shoot(p, f.a + '-3filled');
      assert.equal(await data(B), before, 'nothing saved');
      // Every filled box emptied by hand (or put back as it was): the note goes and the link is back.
      if (CLEAR[f.a]) {
        for (const c of CLEAR[f.a]) await p.locator(c + ':visible').last().fill(/date$/.test(c) ? picked : '');
        await p.locator(CLEAR[f.a][CLEAR[f.a].length - 1] + ':visible').last().press('Tab');
        await tapTitle(p);
        await linkOf(p, f.a).waitFor({ timeout: 5000 }); assert.equal(await p.locator('.oot-af-note:visible').count(), 0, 'the note went');
        if (f.typed) assert.equal(await val(p, f.typed[0]), f.typed[1], 'typed text after clearing');
      }
    } catch (e) { bad.push(f.a + ': ' + String(e.message).split('\n').slice(0, 6).join(' | ')); if (SHOTS) await p.screenshot({ path: path.join(SHOTS, 'FAIL-' + tag + '-' + f.a + '.png') }); }
    // Leave the form without saving, as a person would (× and Discard), then start fresh.
    await p.reload(); await J.homeShows(p, BAND); await p.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 15000 });
  }
  return bad;
}

test('RE1 the bandleader: all 20 forms start with the link; it opens the page set to that form; its own example fills that same form; typed text stays; X changes nothing; nothing is saved', { timeout: 1200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const avery = await phone('RE1-avery', true); const p = avery.page;
  p.on('pageerror', (e) => console.log('PAGEERROR', e.stack));
  p.on('response', async (r) => { if (/\/assist$/.test(r.url())) console.log('ANSWER', await r.text().catch(() => '')); });
  await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  const sam = await phone('RE1-sam', true); await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@ckc.example.test', BAND);
  await J.closeOverlays(p);
  await J.addGig(p, { months: 2, day: 20, name: 'Winter Social', venue: 'Elks Lodge', settime: '8:00 PM' });
  const B = await bandId();
  for (let i = 0; i < 40 && !/Elks Lodge/.test(JSON.stringify(await listDocs(testEnv, `bands/${B}/gigdetails`))); i++) await p.waitForTimeout(250);   // the gig's details have landed
  const before = await data(B);
  const only = process.env.OOT_RIFFLEY_ONLY;
  if (SHOTS && !only) { await chooser(p); await linkOf(p, 'chooser').waitFor(); await shoot(p, '00-chooser'); await p.reload(); await J.homeShows(p, BAND); }
  const bad = await walk(p, B, before, FORMS, 'RE1', !!SHOTS);
  assert.deepEqual(bad, []);
  for (const r of worker.got) { assert.doesNotMatch(r.raw, /555.?0142/); assert.doesNotMatch(r.raw, /dentist/i); }
  assert.deepEqual(pageErrors, []);
});

test('RE2 the chooser: words pick the right form on the tapped day; a blackout and a custom date reach the bandmate only after the person’s own tap; Personal is never sent; unclear words send nothing', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const avery = await phone('RE2-avery'); const p = avery.page, wire = [];
  p.on('request', (r) => { const b = r.postData(); if (b && !/127\.0\.0\.1:9\d99|identitytoolkit|securetoken/.test(r.url())) wire.push(r.url() + ' ' + b); });
  await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  const sam = await phone('RE2-sam'); await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@ckc.example.test', BAND);
  const B = await bandId(), day = iso(PICK);
  const say = async (words) => { if (!(await p.isVisible('#evm.on'))) await chooser(p); const l = linkOf(p, 'chooser'); await l.waitFor(); assert.equal(flat(await l.innerText()), 'Auto-fill form'); await l.click(); await p.waitForSelector('#oot-assist .as-find', { state: 'visible' }); await p.fill('#oot-assist .as-find', words); await p.press('#oot-assist .as-find', 'Enter'); };
  const openBest = async () => { await p.waitForSelector('#oot-assist .as-open'); const t = flat(await p.innerText('#oot-assist .as-open')); await p.click('#oot-assist .as-open'); await p.waitForSelector('#oot-assist', { state: 'detached' }); await p.waitForSelector('.oot-af-note'); return t; };
  // Personal: filled on the tapped day; not one word leaves the phone.
  await say('dentist appointment at 9:30, bring the zebra folder');
  await shoot(p, '01-chooser-page');
  await p.waitForSelector('#oot-assist .as-open'); assert.match(await p.innerText('#oot-assist'), /9:30 AM/); assert.doesNotMatch(await p.innerText('#oot-assist'), /09:30/);
  assert.equal(await openBest(), 'Open Personal');
  assert.deepEqual([await val(p, '.ps-date'), await val(p, '.ps-start'), await val(p, '.ps-note')], [day, '9:30 AM', 'Bring the zebra folder']);
  assert.match(await val(p, '.ps-title'), /^Dentist appointment$/i);
  assert.ok(!wire.join('\n').match(/dentist|zebra/i), 'no request holds a personal word');
  assert.equal(worker.got.length, 0);
  await p.click('#oot-personal .ps-close');
  // Words that fit nothing: the kinds to pick from, and nothing sent (they could be the person's own business).
  await say('coffee with my sister and her zebra');
  await p.waitForSelector('#oot-assist .as-rcard');
  assert.ok(await p.locator('#oot-assist .as-rcard').count() >= 6);
  assert.equal(worker.got.length, 0); assert.ok(!wire.join('\n').match(/sister|zebra/i));
  await p.click('#oot-assist .as-close'); assert.ok(await p.isVisible('#evm.on'), '× goes back to the chooser');
  // Blackout with no day said: the tapped day; Sam sees it only after Mark unavailable.
  await say('i can’t play that day, work trip');
  assert.equal(await openBest(), 'Open New blackout');
  assert.equal(await val(p, '.av-start'), day);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${B}/availability`)).length, 0, 'not saved yet');
  await p.locator('#gig-detail-modal button', { hasText: 'Mark unavailable' }).last().click();
  // Custom date with its own words' day kept off: the tapped day.
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'));
  await say('our band photo shoot at 2, wear black');
  assert.equal(await openBest(), 'Open New custom date');
  assert.deepEqual([await val(p, '#idate-date'), await val(p, '#idate-start-time')], [day, '14:00']);
  assert.match(await val(p, '#idate-name'), /photo shoot/i);
  assert.equal(Object.keys(await listDocs(testEnv, `bands/${B}/importantDates`)).length, 0, 'not saved yet');
  await p.click('#idate-save-btn'); await p.waitForFunction(() => !document.getElementById('idate-modal').classList.contains('on'));
  // Sam, on his own phone.
  const s = sam.page; await J.closeOverlays(s); await J.openTab(s, 'cal', '#sc-cal .dc'); await J.toMonth(s, 2);
  await s.locator('#sc-cal .dc', { has: s.locator('.dn', { hasText: /^12$/ }) }).first().click();
  await s.waitForFunction(() => { const t = (document.getElementById('cal-drawer') || {}).innerText + ' ' + (document.getElementById('evm') || {}).innerText; return /photo shoot/i.test(t) && /Avery/i.test(t); }, null, { timeout: 15000 });
  if (SHOTS) await s.screenshot({ path: path.join(SHOTS, '02-sam-sees.png') });
  // A leader's rehearsal is booked, unless the band should vote.
  // Avery is blacked out that day, so the app asks first, as it always does; the words fill after that tap.
  await say('rehearsal at 7, Sam’s garage'); await p.waitForSelector('#oot-assist .as-open'); assert.equal(flat(await p.innerText('#oot-assist .as-open')), 'Open New rehearsal'); await p.click('#oot-assist .as-open');
  await p.locator('button:visible', { hasText: /anyway/i }).first().click(); await p.waitForSelector('#gd-body .oot-af-note');
  assert.deepEqual([await val(p, '#rh-date'), await val(p, '#rh-start')], [day, '7:00 PM']);
});

test('RE3 a musician gets the link on the forms they may use; a sub made a Guest gets none; an older assistant, or no signal, still fills', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const avery = await phone('RE3-avery'); const p = avery.page;
  await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  const sam = await phone('RE3-sam'); await J.join(sam, await J.inviteLink(p), 'Sam Okafor', 'sam@ckc.example.test', BAND);
  const s = sam.page;
  // An assistant that hasn't been updated knows none of the new forms (400): the phone's own rules fill them.
  let asked = 0; await s.route(worker.url + '/**', (r) => { if (r.request().method() !== 'POST') return r.fallback(); asked++; return r.fulfill({ status: 400, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"ok":false,"error":"action"}' }); });
  await kindOf('custom')(s); await linkOf(s, 'customDate').click();
  await s.fill('#oot-assist .as-text', 'recording session from 10 to 4 at Studio Nine'); await s.click('#oot-assist .as-go');
  await s.waitForSelector('#oot-assist', { state: 'detached' });
  assert.deepEqual([await val(s, '#idate-date'), await val(s, '#idate-start-time'), await val(s, '#idate-end-time')], [iso(PICK), '10:00', '16:00']);
  assert.match(await val(s, '#idate-name'), /recording session/i); assert.equal(asked, 1);
  await s.unroute(worker.url + '/**'); await s.route(worker.url + '/**', (r) => r.abort());
  await s.reload(); await J.homeShows(s, BAND);
  await kindOf('propose')(s); await linkOf(s, 'rehearsal').click();
  await s.fill('#oot-assist .as-text', '6 to 8 at the usual spot'); await s.click('#oot-assist .as-go');
  await s.waitForSelector('#oot-assist', { state: 'detached' });
  assert.deepEqual([await val(s, '.reh-date'), await val(s, '.reh-startTime'), await val(s, '.reh-endTime')], [iso(PICK), '18:00', '20:00'], 'a time alone goes on the day already picked');
  await s.reload(); await J.homeShows(s, BAND);
  // Avery makes Sam a Guest: no link anywhere he can still go.
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  await p.locator('#ml [data-mid]', { hasText: 'Sam Okafor' }).first().locator('.oot-pop-kebab').click(); await p.locator('.cal-ev-menu .mbr-role-item').click();
  await p.locator('#oot-roles .roles-row', { hasText: 'Sam Okafor' }).locator('.roles-set[data-role="guest"]').click();
  await s.waitForFunction(() => /Guest/.test((document.querySelector('#oot-band-bar .bb-role') || {}).textContent || ''), null, { timeout: 20000 });
  await J.openTab(s, 'cal', '#sc-cal .dc'); await J.toMonth(s, 2);
  await s.locator('#sc-cal .dc', { has: s.locator('.dn', { hasText: /^12$/ }) }).first().click(); await s.waitForTimeout(800);
  assert.equal(await s.locator('button.rl').count(), 0, 'no link for a guest in the chooser');
  for (const t of ['blackout', 'personal']) {
    const b = s.locator(`#evm.on button[data-type="${t}"]`);
    if (await b.count()) { await b.click(); await s.waitForTimeout(600); assert.equal(await s.locator('button.rl').count(), 0, t); assert.equal(await s.evaluate(() => OOT_ASSIST_UI.formOffers()), null); await s.reload(); await J.homeShows(s, BAND); await J.openTab(s, 'cal', '#sc-cal .dc'); await J.toMonth(s, 2); await s.locator('#sc-cal .dc', { has: s.locator('.dn', { hasText: /^12$/ }) }).first().click(); await s.waitForTimeout(600); }
  }
});

// The forms a musician may use, each opened by his own taps.
// A musician's gig offer has no fee box (pay is the leaders'), so none is filled or shown.
const noFee = (f) => f.a === 'gigOffer' ? { ...f, fills: { ...f.fills, '.gof-f-fee': null } } : f;
const MUSICIAN = ['gigOffer', 'rehearsal', 'busy', 'customDate', 'personal', 'addSongs', 'addSong', 'suggestSong', 'reimbursement', 'addContact'];
test('RE4 a musician: every form he can open and Riffley may fill has the link, opens its page and fills from its example; the leaders’ forms are never offered', { timeout: 1200000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const avery = await phone('RE4-avery', true);
  await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  const sam = await phone('RE4-sam', true); await J.join(sam, await J.inviteLink(avery.page), 'Sam Okafor', 'sam@ckc.example.test', BAND);
  await J.closeOverlays(avery.page); await J.addGig(avery.page, { months: 2, day: 20, name: 'Winter Social', venue: 'Elks Lodge', settime: '8:00 PM' });
  const s = sam.page, B = await bandId();
  for (let i = 0; i < 40 && !/Elks Lodge/.test(JSON.stringify(await listDocs(testEnv, `bands/${B}/gigdetails`))); i++) await s.waitForTimeout(250);
  const before = await data(B);
  await chooser(s); await linkOf(s, 'chooser').waitFor();
  const kinds = await s.locator('#evm.on button[data-type]').evaluateAll((e) => e.map((x) => x.getAttribute('data-type')));
  console.log('[RE4] his event kinds', kinds.join(', '));
  assert.ok(!kinds.includes('gig') && !kinds.includes('rehearsal'), 'no leaders’ kinds: ' + kinds);
  await s.reload(); await J.homeShows(s, BAND);
  assert.deepEqual(await walk(s, B, before, FORMS.filter((f) => MUSICIAN.includes(f.a)).map(noFee), 'RE4', false), []);
  assert.deepEqual(pageErrors, []);
});

test('RE5 with follow-up questions on: Home’s page answers them, a form’s page never does; a personal question is never sent; Home’s "Here’s what I understood" stops clear of the header', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const avery = await phone('RE5-avery', true, true), p = avery.page;
  await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  const home = async () => { await J.closeOverlays(p); await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuRow(p, 'Ask Riffley')).click(); await p.locator('#oot-assist .as-find:visible, #oot-assist .as-text:visible').first().waitFor(); };
  const ask = async (w) => { await p.fill('#oot-assist .as-find', w); await p.press('#oot-assist .as-find', 'Enter'); await p.waitForTimeout(1500); };
  await home(); await ask('When’s our next gig?');
  assert.equal(await p.locator('#oot-assist .as-turn .as-rif').count(), 1, 'Home answers');
  for (const w of ['When is my dentist appointment?', 'my dentist appointment, is it before the zebra thing?']) await ask(w);
  assert.ok(!/dentist|zebra/i.test(JSON.stringify(worker.got)), 'nothing personal sent: ' + JSON.stringify(worker.got));
  await p.click('#oot-assist .as-close');
  // From a form, and from the event list: that page is about filling in, with no questions and answers on it.
  await kindOf('gig')(p); await linkOf(p, 'gig').click(); await p.waitForSelector('#oot-assist .as-text', { state: 'visible' });
  const n = worker.got.length;
  await p.fill('#oot-assist .as-text', 'When’s our next gig?'); await p.click('#oot-assist .as-go'); await p.waitForTimeout(1500);
  assert.equal(await p.locator('#oot-assist .as-log, #oot-assist .as-turn').count(), 0, 'no conversation on a form’s page');
  assert.ok(worker.got.slice(n).every((g) => JSON.parse(typeof g.body === 'string' ? g.body : JSON.stringify(g.body)).action !== 'question'), 'not sent as a question');
  await p.click('#oot-assist .as-close').catch(() => {});
  await chooser(p); await linkOf(p, 'chooser').click(); await p.waitForSelector('#oot-assist .as-find', { state: 'visible' });
  assert.equal(await p.locator('#oot-assist .as-log, #oot-assist .as-over').count(), 0, 'none from the event list');
  await p.click('#oot-assist .as-close'); await p.click('#evm .moh button');
  // The lesson's own path: Home, a gig said, its card.
  for (const [w, h] of [[360, 640], [390, 844], [412, 890]]) for (const theme of ['dark', 'light']) {
    await p.setViewportSize({ width: w, height: h }); await p.evaluate((t) => document.body.classList.toggle('light', t === 'light'), theme);
    await home();
    if (await p.isVisible('#oot-assist .as-text')) await p.click('#oot-assist .as-go');   // closed with ×, the words are kept for next time
    else { await ask('Gig at the Lantern Room, Saturday February 6, load-in 6, start at 8'); await p.locator('#oot-assist .as-open').first().click(); }
    await p.waitForSelector('#oot-assist .as-confirm'); await p.waitForTimeout(700);
    const r = await cutByHeader(p); console.log('[RE5 card]', w, theme, JSON.stringify(r));
    if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `home-4card-${w}-${theme}.png`) });
    assert.deepEqual(r.cut, [], w + ' ' + theme + ': nothing cut through by the header’s line'); assert.ok(r.top >= 0 && r.under >= -1, JSON.stringify(r));
    await p.click('#oot-assist .as-close');
  }
  assert.deepEqual(pageErrors, []);
});

test('RE6 "Choose different date" ends the fill: the next New gig opened by hand is empty, in this band and in another; "Continue anyway" still fills', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const kim = await phone('RE6-kim'); await J.startBand(kim, 'Kim Vale', 'kim@ss.example.test', 'Second Set');
  const avery = await phone('RE6-avery'), p = avery.page;
  await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  await J.join(avery, await J.inviteLink(kim.page), 'Avery Lane', 'avery@ckc.example.test', 'Second Set');
  await J.closeOverlays(kim.page); await J.openTab(kim.page, 'band', '#band-roster-menu-btn');
  await kim.page.locator('#ml [data-mid]', { hasText: 'Avery Lane' }).first().locator('.oot-pop-kebab').click(); await kim.page.locator('.cal-ev-menu .mbr-role-item').click();
  await kim.page.locator('#oot-roles .roles-row', { hasText: 'Avery Lane' }).locator('.roles-set[data-role="admin"]').click();
  await J.switchBand(p, BAND);
  // Avery can't play the 12th.
  await kindOf('blackout')(p); await p.locator('#gig-detail-modal button', { hasText: 'Mark unavailable' }).last().click();
  await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on'));
  const say = async () => {
    await chooser(p); await linkOf(p, 'chooser').click(); await p.waitForSelector('#oot-assist .as-find', { state: 'visible' });
    await p.fill('#oot-assist .as-find', 'We’re booked at the Elks Lodge, 8 to 11, $900'); await p.press('#oot-assist .as-find', 'Enter');
    await p.click('#oot-assist .as-open'); await p.waitForSelector('#app-confirm-cancel', { state: 'visible' });
  };
  const empty = async (where) => {
    await p.waitForSelector('#gd-venue'); await p.waitForTimeout(900);
    assert.deepEqual([await val(p, '#gd-venue'), await val(p, '#gd-name'), await p.locator('.oot-af-note').count()], ['', '', 0], where);
    await p.reload(); await p.waitForFunction(() => !document.getElementById('oot-splash') && document.querySelector('#oot-band-bar .bb-name'), null, { timeout: 20000 });
  };
  await say(); assert.equal(flat(await p.innerText('#app-confirm-cancel')), 'Choose different date'); await p.click('#app-confirm-cancel');
  await p.waitForSelector('#app-confirm', { state: 'hidden' });
  // Another day, New gig tapped by hand.
  await p.click('#evm .moh button'); await chooser(p, 2, 13); await p.click('#evm button[data-type="gig"]');
  await empty('New gig by hand after "Choose different date"');
  await say(); await p.click('#app-confirm-cancel'); await p.waitForSelector('#app-confirm', { state: 'hidden' }); await p.click('#evm .moh button');
  await J.switchBand(p, 'Second Set'); await chooser(p, 2, 14); await p.click('#evm button[data-type="gig"]');
  await empty('New gig in another band');
  await J.switchBand(p, BAND); await say(); await p.click('#app-confirm-ok'); await p.waitForSelector('#gd-body .oot-af-note');
  assert.equal(await val(p, '#gd-venue'), 'Elks Lodge'); assert.equal(await val(p, '#gd-date'), iso(PICK));
  assert.deepEqual(pageErrors, []);
});

// Weekdays a few days off: said on that very day, the app rightly asks first whether it's today or next week.
const dayIn = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-US', { weekday: 'long' }); };
const DAY3 = dayIn(3), DAY4 = dayIn(4);
const OWN = [`colonoscopy ${DAY3} at 9`, `AA meeting ${DAY3} at 7`, 'custody hearing', 'chemo', 'MRI', 'job interview', 'court date', 'couples counseling', `doctor appointment ${DAY3} at 9 during the show`, 'is my chemo on the same day as the gig?', 'does the hernia thing clash with the gig?', `zebra thing on ${DAY3} at 9`, `custody hearing ${DAY3} 10am`, `Marla’s hearing ${DAY3} 10am`, `thing with Dana ${DAY4} 8pm`];
for (const talk of [false, true]) test(`RE7 from Home${talk ? ', with follow-up questions on' : ''}: words the phone can’t place, or that are the person’s own business, are never sent; the forms are offered first, Personal among them; a band form chosen sends them`, { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const avery = await phone('RE7-avery', false, talk), p = avery.page, wire = [];
  p.on('request', (r) => { const b = r.postData(); if (b && r.url().startsWith(worker.url)) wire.push(b); });
  await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  const home = async () => { await J.closeOverlays(p); await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuRow(p, 'Ask Riffley')).click(); await p.locator('#oot-assist .as-find').waitFor(); };
  await home();
  const leaked = [];
  for (const w of OWN) {
    await p.fill('#oot-assist .as-find', w); await p.press('#oot-assist .as-find', 'Enter'); await p.waitForTimeout(900);
    if (wire.length) { leaked.push(w); wire.length = 0; }
    if (!/\?$/.test(w)) assert.ok(await p.locator('#oot-assist .as-results [data-a="personal"]').count(), 'Personal is offered for: ' + w);
    assert.equal(await p.locator('#oot-assist .as-best[data-a="gig"]:visible, #oot-assist .as-suggest-gig:visible').count(), 0, 'a day and a time alone are not a gig: ' + w);
    if (w === `zebra thing on ${DAY3} at 9`) await shoot(p, 'home-unplaced' + (talk ? '-talk' : ''));
    if (w === 'does the hernia thing clash with the gig?') await shoot(p, 'home-unclear' + (talk ? '-talk' : ''));
  }
  // The long way round: Show everything, "Or just tell me what's happening".
  for (const w of [`chemo on ${DAY3}`, `zebra thing on ${DAY3} at 9`]) {
    await p.click('#oot-assist .as-close'); await home(); await p.fill('#oot-assist .as-find', ''); await p.click('#oot-assist .as-all'); await p.click('#oot-assist .as-free'); await p.fill('#oot-assist .as-text', w); await p.click('#oot-assist .as-go'); await p.waitForTimeout(900);
    if (wire.length) { leaked.push('just tell me: ' + w); wire.length = 0; }
    assert.ok(await p.locator('#oot-assist .as-results [data-a="personal"]:visible').count(), 'Personal is offered for: ' + w);
  }
  assert.deepEqual(leaked, [], 'words that left the phone');
  // A blackout is filled on the phone: people say why they can't play. Nothing is sent for it.
  await p.locator('#oot-assist .as-rcard[data-a="busy"]').click(); await p.waitForSelector('#gd-body .av-start');
  assert.match(await val(p, '.av-start'), /^\d{4}-/); assert.deepEqual(wire, [], 'nothing sent for a blackout');
  await p.reload(); await J.homeShows(p, BAND);
  // Picking another band form is the person's say-so: then its words go, once, for that form.
  await home(); await p.fill('#oot-assist .as-find', `zebra thing on ${DAY3} at 9`); await p.press('#oot-assist .as-find', 'Enter');
  await p.locator('#oot-assist .as-rcard[data-a="gig"]').click(); await p.waitForSelector('#gd-date');
  assert.deepEqual(wire.map((b) => JSON.parse(b).action), ['gig']);
  assert.deepEqual(pageErrors, []);
});

test('RE8 a form’s page never touches Home’s unfinished words; "or Wednesday at 7" adds a day beside the one picked; Change the gig says so when the words name another gig’s day; a gig’s end time is answered', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const avery = await phone('RE8-avery', false, true), p = avery.page;
  await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  const home = async () => { await J.closeOverlays(p); await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuRow(p, 'Ask Riffley')).click(); await p.locator('#oot-assist .as-find').waitFor(); };
  const x = async () => { await p.click('#oot-assist .as-close'); await p.waitForSelector('#oot-assist', { state: 'detached' }); };
  const half = 'Book the Lantern Room on February';
  await home(); await p.fill('#oot-assist .as-find', half); await p.waitForTimeout(400); await x();
  await kindOf('blackout')(p); await linkOf(p, 'busy').click(); assert.equal(await p.inputValue('#oot-assist .as-text'), '', 'the form’s page starts with its own'); await p.fill('#oot-assist .as-text', 'I can’t play'); await x();
  await linkOf(p, 'busy').click(); assert.equal(await p.inputValue('#oot-assist .as-text'), 'I can’t play'); await x();
  await home(); assert.equal(await p.inputValue('#oot-assist .as-find'), half, 'Home’s words are still there'); await p.fill('#oot-assist .as-find', ''); await x();
  // Two days for a rehearsal: the first picked by hand, the second said.
  await FORMS.find((f) => f.a === 'rehearsal').open(p); await linkOf(p, 'rehearsal').waitFor();
  const rows = () => p.$$eval('#reh-sheet .reh-date-row', (r) => r.map((y) => [y.querySelector('.reh-date').value, y.querySelector('.reh-startTime').value]));
  const monday = new Date(); monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7 || 7) + 7); const wed = new Date(monday); wed.setDate(monday.getDate() + 2);
  await p.locator('#reh-sheet .reh-date').first().fill(iso(monday)); await p.locator('#reh-sheet .reh-startTime').first().fill('19:00');
  await linkOf(p, 'rehearsal').click(); await p.fill('#oot-assist .as-text', `or ${wed.toLocaleString('en-US', { month: 'long', day: 'numeric' })} at 7:30`); await p.click('#oot-assist .as-go');
  await p.waitForSelector('#oot-assist', { state: 'detached' }); await p.waitForTimeout(300);
  assert.deepEqual((await rows()).filter((r) => r[0]), [[iso(monday), '19:00'], [iso(wed), '19:30']]);
  await p.reload(); await J.homeShows(p, BAND);
  // A gig with an end time, made from its words.
  await chooser(p, 2, 20); await p.locator('#evm button[data-type="gig"]').click(); await linkOf(p, 'gig').click();
  await p.fill('#oot-assist .as-text', 'Elks Lodge, 8 to 11'); await p.click('#oot-assist .as-go'); await p.waitForSelector('#gd-body .oot-af-note');
  await p.locator('#gig-detail-modal button', { hasText: /^\W*Add gig/i }).last().click(); await p.waitForFunction(() => !document.getElementById('gig-detail-modal').classList.contains('on') || !document.getElementById('gd-name'));
  // Its change form, with words about another day.
  await FORMS.find((f) => f.a === 'gigChange').open(p); await linkOf(p, 'gigChange').click();
  const other = new Date(PICK.getFullYear(), PICK.getMonth(), 27), words = `load-in for the ${other.toLocaleString('en-US', { month: 'long', day: 'numeric' })} gig moved to 5:30`;
  await p.fill('#oot-assist .as-text', words); await p.click('#oot-assist .as-go');
  await p.waitForSelector('#oot-assist .as-ask:not([hidden]) .as-opt'); const q = flat(await p.innerText('#oot-assist .as-q')); console.log('[RE8]', q); await shoot(p, 'other-gig');
  assert.match(q, /^You said .*27.*, but this is Elks Lodge on .*20/);
  await p.locator('#oot-assist .as-opt', { hasText: 'Go back' }).click(); await p.waitForTimeout(500);
  assert.equal(await p.inputValue('#oot-assist .as-text'), words); assert.notEqual(await val(p, '.gc-f[data-k="loadin"]'), '5:30 PM', 'nothing filled');
  await p.click('#oot-assist .as-go'); await p.locator('#oot-assist .as-opt', { hasText: 'Change this gig anyway' }).click(); await p.waitForSelector('#oot-assist', { state: 'detached' });
  await p.waitForFunction(() => /5:30/.test((document.querySelector('.gc-f[data-k="loadin"]') || {}).value || ''));
  await p.reload(); await J.homeShows(p, BAND);
  await home(); for (const w of ['When’s our next gig?', 'When does it end?']) { await p.fill('#oot-assist .as-find', w); await p.press('#oot-assist .as-find', 'Enter'); await p.waitForTimeout(700); }
  assert.match(flat(await p.locator('#oot-assist .as-rif').last().innerText()), /ends? .*11:00 PM|end time.*11:00 PM/i);
  assert.deepEqual(pageErrors, []);
});

test('RE9 the form picked on "Not quite: change type" is the form from then on; words said before a form was chosen are kept, on this phone only', { timeout: 600000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const avery = await phone('RE9-avery', true, false), p = avery.page, wire = [];
  p.on('request', (r) => { const b = r.postData(); if (b && r.url().startsWith(worker.url)) wire.push(JSON.parse(b)); });
  await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  // Riffley opens on the form left chosen last time; "Change", then "Or just tell me", is the way back to the bar.
  const openR = async () => { await J.closeOverlays(p); await J.openTab(p, 'home', '#home-menu-btn'); await p.click('#home-menu-btn'); await (await homeMenuRow(p, 'Ask Riffley')).click(); await p.locator('#oot-assist .as-find:visible, #oot-assist .as-text:visible').first().waitFor(); };
  const home = async () => { await openR(); if (await p.locator(say).isVisible()) { await p.fill(say, ''); await p.click('#oot-assist .as-task-chip'); if (await p.locator('#oot-assist .as-free').isVisible()) { await p.click('#oot-assist .as-free'); await x(); await openR(); } } await p.locator('#oot-assist .as-find').waitFor(); };
  const x = async () => { await p.click('#oot-assist .as-close'); await p.waitForSelector('#oot-assist', { state: 'detached' }); };
  const say = '#oot-assist .as-text', book = async () => { await p.click('#oot-assist .as-all'); await p.locator('#oot-assist .as-task[data-a="gig"]').click(); await p.locator(say).waitFor(); };
  // Private words left in Home's bar.
  await home(); await p.fill('#oot-assist .as-find', 'zebra hearing with Marla'); await p.waitForTimeout(400); await book();
  const mine = 'I fill this one in on your phone. Your words aren’t sent to the AI.', safe = async () => flat(await p.innerText('#oot-assist .as-safe'));
  // Picked from the full list: the words come along, and stay on the phone (nobody said them for a gig).
  assert.equal(await p.inputValue(say), 'zebra hearing with Marla', 'Show everything, Book a gig: the words are kept'); assert.equal(await safe(), mine);
  await p.click('#oot-assist .as-go'); await p.waitForTimeout(1500); assert.ok(!wire.some((w) => /zebra|Marla/.test(JSON.stringify(w))), 'not sent');
  await x();
  await home(); await p.fill('#oot-assist .as-find', 'zebra hearing with Marla'); await p.waitForTimeout(400); await x();
  await kindOf('gig')(p); await linkOf(p, 'gig').click(); await p.locator(say).waitFor();
  assert.equal(await p.inputValue(say), '', 'the New gig link: an empty box'); await x();
  // Words said for Personal, then another form picked instead.
  await home(); await p.fill('#oot-assist .as-find', ''); await p.click('#oot-assist .as-all'); await p.locator('#oot-assist .as-task[data-a="personal"]').click(); await p.locator(say).waitFor();
  assert.equal(flat(await p.innerText('#oot-assist .as-safe')), 'I fill this one in on your phone. Your words aren’t sent to the AI.');
  await p.fill(say, 'zebra hearing with Marla'); await p.click('#oot-assist .as-task-chip'); await p.locator('#oot-assist .as-task[data-a="gig"]').click(); await p.waitForTimeout(400);
  assert.equal(await p.inputValue(say), 'zebra hearing with Marla', 'kept in the box'); assert.equal(await safe(), mine);
  // An emptied box is a fresh start: what's said next is said for the gig.
  await p.fill(say, ''); await p.fill(say, `Elks Lodge ${DAY3} at 8 pm`); assert.notEqual(await safe(), mine);
  await p.fill(say, ''); await x();
  // A reason said for a blackout, or for Personal, and closed: New gig's own link starts empty.
  for (const own of ['busy', 'personal']) {
    await home(); await p.fill('#oot-assist .as-find', '').catch(() => {}); await p.click('#oot-assist .as-all'); await p.locator(`#oot-assist .as-task[data-a="${own}"]`).click(); await p.locator(say).waitFor(); await p.waitForTimeout(300);
    await p.fill(say, 'zebra hearing with Marla'); await x();
    await kindOf('gig')(p); await linkOf(p, 'gig').click(); await p.locator(say).waitFor(); assert.equal(await p.inputValue(say), '', own + '’s words are not New gig’s'); await x();
    // Said for it, Change, closed, opened again, Book a gig: still there, still not sent.
    await openR(); assert.equal(await p.inputValue(say), 'zebra hearing with Marla'); await p.click('#oot-assist .as-task-chip'); await p.waitForTimeout(300); await x();
    await openR(); if (await p.locator('#oot-assist .as-find').isVisible()) await p.click('#oot-assist .as-all'); else await p.click('#oot-assist .as-task-chip');
    await p.locator('#oot-assist .as-task[data-a="gig"]').click(); await p.locator(say).waitFor(); await p.waitForTimeout(200);
    assert.equal(await p.inputValue(say), 'zebra hearing with Marla', own + ': kept'); assert.equal(await safe(), mine);
    await p.click('#oot-assist .as-go'); await p.waitForTimeout(1200); assert.ok(!wire.some((w) => /zebra|Marla/.test(JSON.stringify(w))), own + ': not sent'); await J.closeOverlays(p);
    if (await p.locator('#oot-assist').count()) await x();
  }
  assert.ok(!wire.some((w) => /zebra|Marla/.test(JSON.stringify(w))), 'none of those words were ever sent');
  // The card, "None of these": no form is chosen any more, so changed words aren't sent for the old one.
  await home(); await book(); await p.fill(say, `Elks Lodge ${DAY3} at 8 pm`); await p.click('#oot-assist .as-go'); await p.locator('#oot-assist .as-notquite').click(); wire.length = 0;
  await p.locator('#oot-assist .as-opt', { hasText: 'None of these' }).click(); await p.waitForFunction(() => document.querySelector('#oot-assist .as-task-name').textContent === 'Just tell me');
  await p.fill(say, `zebra hearing with Marla ${DAY3} at 8 pm`); await p.click('#oot-assist .as-go'); await p.waitForTimeout(900); assert.deepEqual(wire, [], 'nothing sent after None of these'); await p.fill('#oot-assist .as-find', ''); await x();
  // "None of these", then a form from the list: the words said for the gig are still there, as the line promised.
  await home(); await book(); await p.fill(say, `Elks Lodge ${DAY3} at 8 pm`); await p.click('#oot-assist .as-go'); await p.locator('#oot-assist .as-notquite').click();
  await p.locator('#oot-assist .as-opt', { hasText: 'None of these' }).click(); await p.locator('#oot-assist .as-to-list').click(); await p.locator('#oot-assist .as-task[data-a="gigOffer"]').click(); await p.waitForTimeout(400);
  assert.equal(await p.inputValue(say), `Elks Lodge ${DAY3} at 8 pm`, 'the words are kept for the form picked next'); await x();
  // An answer that comes after another form was picked shows no card over it, and the button works again.
  await home(); await book(); await p.fill(say, `Elks Lodge ${DAY3} at 8 pm`); worker.set({ delayMs: 2500 }); await p.click('#oot-assist .as-go');
  await p.click('#oot-assist .as-task-chip'); await p.locator('#oot-assist .as-task[data-a="rehearsal"]').click(); await p.waitForTimeout(400); assert.equal(await p.locator('#oot-assist .as-go').isEnabled(), true);
  await p.waitForTimeout(3200); worker.set({ delayMs: 0 }); assert.equal(await p.locator('#oot-assist .as-confirm:visible').count(), 0, 'no gig card over the rehearsal form'); assert.match(await p.innerText('#oot-assist .as-task-name'), /rehearsal/i); await x(); wire.length = 0;
  // The card: a gig, then "I'm busy" instead. Words changed after that are the blackout's.
  await home(); await book();
  await p.fill(say, `Elks Lodge ${DAY3} at 8 pm`); await p.click('#oot-assist .as-go'); await p.locator('#oot-assist .as-notquite').click();
  assert.deepEqual(wire.map((b) => b.action), ['gig'], 'the gig’s words went, for the gig'); wire.length = 0;
  await p.locator('#oot-assist .as-opt', { hasText: /busy/i }).click(); await p.waitForSelector('#oot-assist .as-confirm'); await shoot(p, 'changed-type');
  assert.match(await p.innerText('#oot-assist .as-task-name'), /busy/i); assert.match(await p.innerText('#oot-assist .as-safe'), /aren’t sent to the AI/);
  await p.fill(say, `zebra hearing with Marla ${DAY3} at 8 pm`); await p.click('#oot-assist .as-go'); await p.waitForSelector('#oot-assist .as-confirm:visible');
  assert.deepEqual(wire, [], 'nothing sent after changing to a blackout');
  await p.click('#oot-assist .as-open-form'); await p.waitForSelector('#gd-body .av-start'); assert.match(await val(p, '.av-start'), /^\d{4}-/);
  // The open New blackout form: hours that could be day or night are asked before anything goes in its boxes.
  await kindOf('blackout')(p); await linkOf(p, 'busy').click(); await p.locator(say).waitFor(); await p.fill(say, `busy ${DAY3} 10 to 2`); await p.click('#oot-assist .as-go');
  await p.locator('#oot-assist .as-opt').first().waitFor(); assert.deepEqual((await p.locator('#oot-assist .as-opt').allInnerTexts()).map(flat), ['10:00 AM to 2:00 PM', '10:00 PM to 2:00 AM']); await shoot(p, 'day-or-night');
  const times = () => p.evaluate(() => [...document.querySelectorAll('#gd-body input')].map((e) => e.value));
  assert.ok(!(await times()).some((v) => /^\d\d:\d\d$/.test(v)), 'no hours in the form before the answer');
  await p.locator('#oot-assist .as-opt').first().click(); if (await p.locator('#oot-assist .as-open-form').waitFor({ timeout: 4000 }).then(() => true, () => false)) await p.click('#oot-assist .as-open-form');
  await p.waitForSelector('#oot-assist', { state: 'detached' }); await p.waitForTimeout(600);
  const got = await times(); assert.ok(got.includes('10:00') && got.includes('14:00'), 'the hours picked: ' + JSON.stringify(got));
  assert.deepEqual(wire, []); assert.deepEqual(pageErrors, []);
});

test('RE10 Home ⋮ opened before the assistant’s files have arrived has Ask Riffley from the start; tapped then, it opens as soon as they are in, and not over something else', { timeout: 300000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers(); worker.got.length = 0;
  const avery = await phone('RE10-avery', false, false), p = avery.page; await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  let held = [], hold = true; await p.route('**/js/oot-assist-*.js*', (r) => { if (hold) held.push(r); else r.continue(); });
  const open = async () => { hold = true; held = []; await p.reload(); await J.homeShows(p, BAND); await p.click('#home-menu-btn'); await p.waitForSelector('#home-action-sheet'); return p.$$eval('#home-action-sheet .songs-sheet-btn-label', (x) => x.map((e) => e.textContent.trim())); };
  const arrive = async () => { hold = false; for (const r of held.splice(0)) await r.continue(); await p.waitForFunction(() => window.OOT_ASSIST_UI && OOT_ASSIST_UI.offered(), null, { timeout: 20000 }); };
  const early = await open(); assert.equal(await p.evaluate(() => !!window.OOT_ASSIST_UI), false, 'its files are still on their way'); assert.ok(early.includes('Ask Riffley'), 'the menu has: ' + early.join(', '));
  await arrive(); await p.waitForTimeout(600); assert.deepEqual(await p.$$eval('#home-action-sheet .songs-sheet-btn-label', (x) => x.map((e) => e.textContent.trim())), early, 'no row moves while the menu is open');
  await open(); await p.locator('#home-menu-popup .hm-assist').click(); await p.waitForFunction(() => /still loading/.test((document.getElementById('app-toast') || {}).textContent || ''), null, { timeout: 5000 }); await arrive();
  await p.locator('#oot-assist .as-find, #oot-assist .as-text').first().waitFor({ timeout: 5000 }); await p.click('#oot-assist .as-close'); await p.waitForSelector('#oot-assist', { state: 'detached' });
  await p.waitForFunction(() => { const t = document.getElementById('app-toast'); return t.style.opacity === '0' || !/still loading/.test(t.textContent); }, null, { timeout: 700 });   // the loading note goes as Riffley opens
  const ask = () => p.locator('#home-menu-popup .hm-assist').click(), none = async (why) => { await p.waitForTimeout(1200); assert.equal(await p.locator('#oot-assist').count(), 0, why); };
  // Tapped twice while it loads: once.
  await open(); await ask(); await p.click('#home-menu-btn'); await ask(); await p.evaluate(() => { window.__n = 0; new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((x) => { if (x.id === 'oot-assist') window.__n++; }))).observe(document.body, { childList: true }); }); await arrive(); await p.waitForSelector('#oot-assist'); await p.waitForTimeout(900); assert.equal(await p.evaluate(() => window.__n), 1, 'opened once');
  // Gone on to something else: it stays away.
  await open(); await ask(); await p.click('#tb-cal'); await p.waitForSelector('#sc-cal.on'); await arrive(); await none('on to Calendar');
  await open(); await ask(); await p.click('#tb-cal'); await p.waitForSelector('#sc-cal.on'); await p.click('#tb-home'); await p.waitForSelector('#sc-home.on'); await arrive(); await none('to Calendar and back Home');
  await open(); await ask(); await p.click('#home-menu-btn'); await arrive(); await none('⋮ opened again'); assert.equal(await p.locator('#home-menu-popup').count(), 1, 'and that menu stays');
  await open(); await ask(); await p.click('#home-menu-btn'); await p.locator('#home-menu-popup .songs-sheet-btn', { hasText: 'Display mode' }).click(); await arrive(); await none('another row');
  await open(); await ask(); await p.evaluate(() => { _ootBackOne(); }); await arrive(); await none('Back');   // (shortcut: Back by code)
  // A file Riffley doesn't need is the one missing: it opens all the same.
  await p.route('**/js/oot-stage-voice.js*', (q) => q.abort('internetdisconnected')); await open(); await ask(); await arrive(); await p.waitForSelector('#oot-assist', { timeout: 3000 }); await p.click('#oot-assist .as-close'); await p.unroute('**/js/oot-stage-voice.js*');
  // They never come: it says so, and a second tap asks for them again.
  hold = true; held = []; let fail = true, asked = 0; await p.unroute('**/js/oot-assist-*.js*'); await p.route('**/js/oot-assist-*.js*', (r) => { asked++; if (fail) r.abort('internetdisconnected'); else r.continue(); });
  await p.reload(); await J.homeShows(p, BAND); await p.click('#home-menu-btn'); await ask(); await p.waitForFunction(() => /can’t open right now\. Check your signal and try again/.test((document.getElementById('app-toast') || {}).textContent || ''), null, { timeout: 16000 });
  await p.waitForTimeout(3000); assert.equal(await p.evaluate(() => /still loading/.test(document.getElementById('app-toast').textContent)), false, 'not loading for ever');
  fail = false; const before = asked; await p.click('#home-menu-btn'); await ask(); await p.waitForSelector('#oot-assist', { timeout: 2500 }); assert.ok(asked > before, 'asked for again at the tap');
  await avery.ctx.close();
});

test('RE11 a page opened as an update goes out, with one file still the one before it: Home ⋮ opens with its other rows, and nothing fails', { timeout: 240000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const avery = await phone('RE11-avery', false, false), p = avery.page; await J.startBand(avery, 'Avery Lane', 'avery@ckc.example.test', BAND);
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  const open = async () => { await p.reload(); await J.homeShows(p, BAND); await p.evaluate(() => _ootLater()); await p.click('#home-menu-btn'); await p.waitForSelector('#home-action-sheet'); return p.$$eval('#home-action-sheet .songs-sheet-btn-label', (x) => x.map((e) => e.textContent.trim())); };
  const all = await open(); assert.ok(all.includes('Ask Riffley') && all.length > 8, all.join(', '));
  // (Shortcut: the file before the update is this one without what the update added, or not there at all, given to the page by the test.)
  for (const gone of [false, true]) {
    let swapped = false;   // what was swapped is checked, not assumed: the published copy of the file (OOT_TRIM) is laid out differently
    await p.route('**/js/oot-assist.js*', async (r) => { if (gone) { swapped = true; return r.abort(); } const a = await r.fetch(), t = await a.text(), was = t.replace(/\bon: ?function/, 'notYet:function').replace(/\bICON: ?/, 'notYetEither:'); swapped = was.includes('notYet:function') && was.includes('notYetEither:') && !/\b(on: ?function|ICON:)/.test(was); await r.fulfill({ response: a, body: was }); });
    const rows = await open(); assert.ok(swapped, 'the file before the update was given'); assert.deepEqual(rows, all.filter((x) => x !== 'Ask Riffley'), 'every other row'); await p.unroute('**/js/oot-assist.js*');
    assert.equal(await p.evaluate(() => !!window.OOT_ASSIST_UI && OOT_ASSIST_UI.offered()), false); assert.deepEqual(errs.splice(0), []);
  }
  assert.deepEqual(await open(), all, 'and the next opening has it again');
});
