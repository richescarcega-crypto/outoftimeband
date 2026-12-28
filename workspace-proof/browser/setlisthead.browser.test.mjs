// The open setlist's header (the bandleader, Dec 28; request 494): a back arrow, the name across the full width, the gig, the
// song count, what's left to set to scroll, and a small Stage button at the bottom right. Its Missing details card, right below,
// says which lengths are missing, so the header doesn't; the closed cards in the list, with no card below, still do.
//   SLH1 the count line with no, some and every length known, for the leader and for a guest on her own phone; closed cards
//   SLH2 the look at 412 and 360, dark and light: sizes, places, nothing cut, every button 44 px to tap and none overlapping,
//        a near miss on Stage, the arrow; a long name and venue; a draft with no gig; a second setlist's own colour
// Shortcuts a customer can't take (named, per CLAUDE.md): the songs, their lengths and the lyrics are written as an
// administrator; accounts are the emulator's (`?accounts=1`); the theme is switched with toggleDarkMode; places are measured with
// page.evaluate. The band, the gigs, the setlists' links, the invite and both sign-ups go through the app.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys, openInvite } from './journeys.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
let testEnv, server, browser, kit, rosa, bandId;
const J = journeys(() => server);
const SHOTS = process.env.OOT_VER_SHOTS || '';
const SET = 'Friday at the Pier', LONG = 'Saturday Night Anniversary Party Late Set', DRAFT = 'New songs to try';
const HEAD = '#sll .expanded-setlist-header', flat = (s) => String(s).replace(/\s+/g, ' ').trim();

/** OOT_VER_FONTS: a folder with the app's own typeface (Exo2400.woff2 …), for a machine that can't reach Google Fonts. */
const fonts = async (ph) => { const dir = process.env.OOT_VER_FONTS; if (!dir) return;
  const css = [400, 600, 700].map((w) => `@font-face{font-family:'Exo 2';font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(`${dir}/Exo2${w}.woff2`).toString('base64')})}`).join('');
  await ph.page.addStyleTag({ content: css }); await ph.page.evaluate(() => Promise.all([400, 600, 700].map((w) => document.fonts.load(w + " 14px 'Exo 2'")))); };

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

const admin = (fn) => testEnv.withSecurityRulesDisabled((c) => fn(c.firestore().doc('bands/' + bandId)));
const IDS = [[880101, 'Harbor Lights', 'The Tidewater Kings'], [880102, 'Midnight Ferry', 'June Avenue'], [880103, 'Paper Lanterns', 'Coastline Radio'], [880104, 'Slow Tide Home', 'The Tidewater Kings']];
/** Each song's length ('' = not known), as saved on the song. */
const lengths = (list) => admin(async (band) => { for (let i = 0; i < IDS.length; i++) await band.collection('library').doc(String(IDS[i][0])).set({ id: IDS[i][0], title: IDS[i][1], artist: IDS[i][2], ...(list[i] ? { dur: list[i] } : {}) }); });
async function makeSet(p, name, gig) {
  await J.openTab(p, 'sets', '#setlists-menu-btn');
  if (await p.locator(HEAD).count()) await p.click(HEAD + ' .setlist-back-pill-r888');
  await p.click('#setlists-menu-btn'); await p.locator('.songs-sheet-btn', { hasText: 'Add setlist' }).click();
  await p.fill('#r636-setlist-name', name);
  if (gig) await p.selectOption('#r636-setlist-gig', await p.$$eval('#r636-setlist-gig option', (os, g) => os.find((o) => o.textContent.includes(g)).value, gig));
  await p.click('#r636-create-save'); await p.click('.setlist-edit-x-r886');
}
async function open(p, name) {
  await J.openTab(p, 'sets', '#sll');
  if (await p.locator(HEAD).count()) { if (flat(await p.innerText(HEAD)).includes(name)) return; await p.click(HEAD + ' .setlist-back-pill-r888'); await p.waitForSelector(HEAD, { state: 'detached' }); }
  await p.locator('#sll .slc', { hasText: name }).first().click(); await p.waitForSelector(HEAD);
}
const countIs = async (p, want) => { await p.waitForFunction(([h, w]) => { const e = document.querySelector(h + ' .sl-time'); return e && e.textContent.replace(/\s+/g, ' ').trim() === w; }, [HEAD, want], { timeout: 15000 }).catch(async () => { assert.equal(flat(await p.innerText(HEAD + ' .sl-time')), want); }); };
const noted = (p, want) => p.waitForFunction((t) => (document.querySelector('#sll .sl-stage-say') || {}).textContent === t, want, { timeout: 15000 });
async function look(p, w, light) {
  await p.setViewportSize({ width: w, height: w === 412 ? 915 : 800 });
  if ((await p.evaluate(() => document.body.classList.contains('light'))) !== light) await p.evaluate(() => toggleDarkMode());
  await p.waitForTimeout(350);
}

test('SLH1 the count line: no, some and every length known; the leader and a guest; the closed cards keep their words', { timeout: 420000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  kit = await J.phone('SLH-kit', [], null, { viewport: { width: 412, height: 915 } });
  const k = kit.page;
  await J.startBand(kit, 'Kit Lane', 'kit@pierlane.example.test', 'Pier Lane');
  bandId = await k.evaluate(() => _ootBandIdNow());
  await J.addGig(k, { months: 1, day: 12, name: 'Pier Lane Friday', venue: 'The Pier', loadin: '6', settime: '8' });
  await J.addGig(k, { months: 1, day: 23, name: 'Anniversary Party', venue: 'The Grand Harbor Ballroom and Terrace', loadin: '6', settime: '8' });
  await lengths(['', '', '', '']);
  await makeSet(k, SET, 'Pier Lane Friday'); await makeSet(k, LONG, 'Anniversary Party'); await makeSet(k, DRAFT);
  await admin(async (band) => {
    for (const d of (await band.collection('setlists').get()).docs) await d.ref.update({ songs: IDS.map(([libId, t], i) => ({ id: 's' + i, libId, t })) });
    await band.collection('lyrics').doc('880101').set({ songId: '880101', text: 'One line', parts: [{ label: 'Verse 1', lines: ['One line'] }], timing: null, updatedBy: '1', updatedAt: new Date() });
  });
  await J.closeOverlays(k); await J.openTab(k, 'band', '#band-roster-menu-btn');
  await openInvite(k); await k.waitForSelector('#oot-invite .inv-create');
  await k.click('#oot-invite .inv-role[data-v="guest"]'); await k.click('#oot-invite .inv-create'); await k.waitForSelector('#oot-invite .inv-link');
  const link = await k.inputValue('#oot-invite .inv-link'); await k.click('#oot-invite .inv-close');
  rosa = await J.phone('SLH-rosa', [], null, { viewport: { width: 360, height: 800 } });
  await J.join(rosa, link, 'Rosa Vale', 'rosa@pierlane.example.test', 'Pier Lane');
  const r = rosa.page;

  for (const [list, openWords, closedWords] of [
    [['', '', '', ''], '4 songs', '4 songs · lengths needed'],
    [['3:45', '4:06', '', ''], '4 songs · at least 7:51 playing time', '4 songs · 7:51 playing time · 2 need a length'],
    [['3:45', '4:06', '3:30', '3:41'], '4 songs · 15:02 playing time', '4 songs · 15:02 playing time'],
  ]) {
    await lengths(list);
    for (const p of [k, r]) {
      await open(p, SET); await countIs(p, openWords);
      assert.doesNotMatch(await p.innerText(HEAD), /length/i, 'the header leaves missing lengths to the card and the songs below it');
      const missing = list.filter((x) => !x).length;
      await p.waitForFunction((n) => document.querySelectorAll('.setlist-expanded-panel .sl-notime').length === n, missing);
      // The card is the leader's, as before; a guest sees the songs marked.
      if (p === r) assert.equal(await p.locator('.setlist-expanded-panel .sl-findtimes-bar').count(), 0);
      else if (missing) await p.waitForFunction((n) => new RegExp('Missing details: 1 tempo, ' + n + ' lengths').test(document.querySelector('.setlist-expanded-panel').innerText), missing);
      if (p === k) await noted(k, '1 song not set to scroll yet');
      else assert.equal(await p.locator('#sll .sl-stage-say').count(), 0, 'no note for a guest');
      await p.click(HEAD + ' .setlist-back-pill-r888'); await p.waitForSelector(HEAD, { state: 'detached' });
      assert.ok(flat(await p.locator('#sll .slc', { hasText: SET }).innerText()).includes(closedWords), 'the closed card: ' + flat(await p.locator('#sll .slc', { hasText: SET }).innerText()));
    }
  }
});

const measure = (p) => p.evaluate(() => {
  const h = document.querySelector('#sll .expanded-setlist-header'), H = h.getBoundingClientRect();
  const box = (s) => { const e = h.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left - H.left, r: H.right - b.right, y: b.top - H.top, b: b.bottom - H.top, w: b.width, h: b.height }; };
  // The tap area is the button plus what its ::before or ::after adds around it.
  const tap = (s) => { const e = h.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), c = getComputedStyle(e); let o = [b.left, b.top, b.right, b.bottom];
    for (const w of ['::before', '::after']) { const q = getComputedStyle(e, w); if (q.content === 'none' || q.position !== 'absolute') continue; const n = (v) => parseFloat(v) || 0;
      o = [Math.min(o[0], b.left + n(c.borderLeftWidth) + n(q.left)), Math.min(o[1], b.top + n(c.borderTopWidth) + n(q.top)), Math.max(o[2], b.right - n(c.borderRightWidth) - n(q.right)), Math.max(o[3], b.bottom - n(c.borderBottomWidth) - n(q.bottom))]; }
    const hit = (x, y) => { const t = document.elementFromPoint(x, y); return !!(t && t.closest(s)); }, mx = (o[0] + o[2]) / 2, my = (o[1] + o[3]) / 2;
    return { at: [o[0] - H.left, o[1] - H.top, o[2] - H.left, o[3] - H.top].map((v) => Math.round(v * 10) / 10), hits: [hit(mx, o[1] + 1.5), hit(mx, my), hit(mx, o[3] - 1.5)] }; };
  const cut = Array.from(h.querySelectorAll('.sl-name,.sl-gig-line,.sl-time')).filter((e) => e.scrollWidth > e.clientWidth + 1 && e.clientWidth).map((e) => e.className);
  const name = h.querySelector('.sl-name span'), rg = document.createRange(); rg.selectNodeContents(name);
  return { H: Math.round(H.height), cut, side: document.documentElement.scrollWidth <= innerWidth + 1, nameX: Math.round(rg.getBoundingClientRect().left - H.left), nameSize: getComputedStyle(name).fontSize,
    gig: box('.sl-gig-line'), time: box('.sl-time'), timeLines: Math.round(h.querySelector('.sl-time').getBoundingClientRect().height / 20), say: box('.sl-stage-say'), go: box('.sl-stage-go'), kb: box('.setlist-expanded-kebab'), svg: box('.setlist-back-pill-r888 svg'),
    taps: { back: tap('.setlist-back-pill-r888'), menu: tap('.setlist-expanded-kebab'), stage: tap('.sl-stage-go'), say: tap('.sl-stage-say') } };
});
function check(m, where, { note, long }) {
  const say = where + ': ' + JSON.stringify(m);
  assert.ok(m.side && !m.cut.length, 'nothing cut or sideways ' + say);
  assert.equal(m.nameX, 42, 'the name starts right after the arrow ' + say);
  assert.equal(m.nameSize, long ? '20px' : '22px');
  assert.ok(m.svg.w === 22 && m.kb.w === 36 && Math.abs(m.kb.r - 11) <= 1.5, 'arrow and ⋮ ' + say);
  for (const x of [m.gig, m.time, m.say].filter(Boolean)) assert.ok(Math.abs(x.x - 14) <= 1, 'every line starts at 14 ' + say);
  assert.ok(m.go.h === 24 && m.go.w >= 58 && m.go.w <= 72 && Math.abs(m.go.r - 11) <= 1.5, 'Stage is small, at the right ' + say);
  const last = note ? m.say : m.time;
  assert.ok(Math.abs((last.y + last.b) - (m.go.y + m.go.b)) <= 5 || m.timeLines > 1, 'level with the last line ' + say);
  assert.equal(!!m.say, !!note);
  const t = Object.entries(m.taps).filter((e) => e[1]);
  for (const [n, a] of t) { assert.ok(a.at[2] - a.at[0] >= 43.9 && a.at[3] - a.at[1] >= 43.9, n + ' is 44 to tap ' + say); assert.deepEqual(a.hits, [true, true, true], n + ' answers all over ' + say); }
  for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const a = t[i][1].at, b = t[j][1].at; assert.ok(a[2] <= b[0] + 0.2 || b[2] <= a[0] + 0.2 || a[3] <= b[1] + 0.2 || b[3] <= a[1] + 0.2, t[i][0] + ' and ' + t[j][0] + ' do not overlap ' + say); }
}

test('SLH2 the look: 412 and 360, dark and light, with the note, without it, a long name and venue, a draft', { timeout: 300000 }, async () => {
  assert.ok(rosa, 'SLH1 ran');
  const k = kit.page, r = rosa.page;
  await fonts(kit); await fonts(rosa);
  await lengths(['3:45', '4:06', '', '']);
  for (const [p, set, tag, what] of [[k, SET, 'note', { note: 1 }], [r, SET, 'guest', {}], [k, LONG, 'long', { note: 1, long: 1 }], [r, DRAFT, 'draft', {}], [k, DRAFT, 'draft-note', { note: 1 }]]) {
    await open(p, set); await countIs(p, '4 songs · at least 7:51 playing time'); if (what.note) await noted(p, '1 song not set to scroll yet');
    for (const w of [412, 360]) for (const light of [false, true]) {
      await look(p, w, light);
      check(await measure(p), tag + ' ' + w + (light ? ' light' : ' dark'), what);
      if (SHOTS) await p.screenshot({ path: `${SHOTS}/slhead-${tag}-${w}-${light ? 'light' : 'dark'}.png` });
    }
    await look(p, 412, false);
  }
  // Long sets: the longest line still fits beside Stage on the narrowest phone (lengths read as minutes, as everywhere in the app;
  // and with room for hours, should they ever: the words are put there by the test).
  await lengths(['58:20', '50:00', '', '']); await open(r, SET); await countIs(r, '4 songs · at least 108:20 playing time');
  await look(r, 360, false);
  if (SHOTS) await r.screenshot({ path: SHOTS + '/slhead-hours-360-dark.png' });
  for (const words of ['', '28\u00a0songs · at\u00a0least\u00a01:48:20\u00a0playing\u00a0time']) {
    if (words) await r.evaluate(([h, w]) => { document.querySelector(h + ' .sl-time').textContent = w; }, [HEAD, words]);
    const m = await measure(r); check(m, 'long set 360', {}); assert.equal(m.timeLines, 1, 'one line: ' + JSON.stringify(m));
  }
  await look(r, 412, false);

  // Read aloud, and the arrow.
  await open(k, SET); await noted(k, '1 song not set to scroll yet');
  assert.equal(await k.getAttribute(HEAD + ' .setlist-back-pill-r888', 'aria-label'), 'Back to setlists');
  assert.equal(await k.getAttribute('#sll .sl-stage-go', 'aria-label'), 'Stage mode');
  assert.doesNotMatch(await k.innerText(HEAD), /‹|Setlists/);
  // The edge of Stage's tap area opens Stage mode; it doesn't close the setlist.
  const b = await k.locator('#sll .sl-stage-go').boundingBox();
  await k.mouse.click(b.x + b.width / 2, b.y - 10); await k.waitForSelector('#oot-stagemode'); await k.click('#oot-stagemode .sm-x'); await k.waitForSelector('#oot-stagemode', { state: 'detached' });
  assert.equal(await k.locator(HEAD).count(), 1, 'Stage mode closes onto the open setlist');
  // Farther off, it's the header: a tap there closes the setlist, as before.
  await k.mouse.click(b.x - 30, b.y + 10); await k.waitForSelector(HEAD, { state: 'detached' });
  await open(k, SET); await k.click(HEAD + ' .setlist-back-pill-r888'); await k.waitForSelector(HEAD, { state: 'detached' });
  assert.equal(await k.locator('#sll .slc:visible').count(), 3, 'back on the list');
});
