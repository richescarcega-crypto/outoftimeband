// PHONES STAY THE SAME (TABLET-APP; the bandleader: phones must stay exactly as they are).
//
//   PS1 Every tab, an open setlist with its ⋮ menu and its editor, a conversation, a confirmation note and a sheet, on phones at
//       390 × 844, 412 × 915, 360 × 740 and held sideways at 844 × 390, in dark and in light: the same picture, pixel for
//       pixel, from two builds. The tablet layout's switch is never on, including with the keyboard's space taken away.
//   PS2 A computer without touch, at 1280 × 800 and 1440 × 900: the same pictures, the same way (its own layout comes later).
//   PS3 The same for a regular musician (their own pay only) and for a sub (Guest), whom the bandleader makes one in the app:
//       every tab that role has, at 390 × 844 and 844 × 390, dark and light.
//   All of them open Mates' Contacts, someone's photo, the Pay log and a payout, for whoever has those.
//
// The two builds: this one, and
//   - by default, this one with the tablet layout's files taken out (so this keeps guarding phones as the layout grows);
//   - OOT_PHONE_BASE=<commit>: that commit's own index.html, js and css (how "nothing changed for phones" was proven when the
//     tablet layout was built).
// Fairness: the same signed-in phone, band and moment. The clock stands still while pictures are taken and movement is off, in both;
// each picture is taken again until two in a row are the same.
// Shortcuts a customer can't take: the band's history is seeded (fictional people), accounts are made in the emulator, the
// clock is set, movement is switched off, and Chromium stands in for a real phone.
// OOT_PHONE_OUT=<dir> keeps the two pictures of anything that differs.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { startTestAppServer, REPO_ROOT } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, pageErrors } from './app-page.mjs';
import { journeys, PW } from './journeys.mjs';
import { lessonBand, CLOCK, reopened } from './lesson-band.mjs';
import { clockScript } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const BASE = process.env.OOT_PHONE_BASE || '';
const OUT = process.env.OOT_PHONE_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'oot-phonesame-'));
const SIZES = [[390, 844], [412, 915], [360, 740], [844, 390]];
const COMPUTER = [[1280, 800], [1440, 900]];
const TABS = ['home', 'cal', 'songs', 'sets', 'chat', 'band', 'pay'];
const BAND = 'Harbor Street Band';
let testEnv, server, browser;
const J = journeys(() => server);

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

/** The other build: a commit's files, or this one without the tablet layout. */
function otherBuild() {
  if (!BASE) {
    const html = fs.readFileSync(path.join(REPO_ROOT, 'index.html'), 'utf8');
    const out = html.replace(/<script src="js\/oot-tablet[a-z-]*\.js"><\/script>|<link rel="stylesheet" href="css\/oot-tablet\.css">/g, '');
    assert.equal((html.length - out.length) > 0 && !/src="js\/oot-tablet|href="css\/oot-tablet/.test(out), true, 'the tablet files are out of the other build');
    return { html: out };
  }
  const show = (f) => execFileSync('git', ['show', BASE + ':' + f], { cwd: REPO_ROOT, maxBuffer: 1 << 28 });
  const changed = String(execFileSync('git', ['diff', '--name-only', BASE, '--', 'js', 'css'], { cwd: REPO_ROOT })).split('\n').filter(Boolean);
  const files = {};
  for (const f of changed) { try { files['/' + f] = String(show(f)); } catch (e) { /* new since then: the old page doesn't ask for it */ } }
  return { html: String(show('index.html')), files };
}

/** Every picture of one build. */
async function pictures(page, sizes = SIZES, role = 'leader') {
  const all = {};
  await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' });
  const hush = () => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
  const snap = async (name, quiet = true) => {
    if (quiet) await hush();
    await page.waitForTimeout(180);
    let last = null;
    for (let i = 0; i < 8; i++) {
      const now = await page.screenshot({ animations: 'disabled' });
      if (last && now.equals(last)) break;
      last = now; await page.waitForTimeout(160);
    }
    all[name] = last;
  };
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => /\boot-(tablet|side)\b/.test(document.documentElement.className)), false, 'no tablet layout at ' + w + ' x ' + h);
    for (const light of [false, true]) {
      const at = w + 'x' + h + (light ? '-light' : '-dark') + '-';
      await page.evaluate((l) => document.body.classList.toggle('light', l), light);
      for (const t of TABS) { if (!await page.locator('#tb-' + t).isVisible()) continue;   // a tab this role hasn't got
        await page.click('#tb-' + t); await page.waitForTimeout(250); await snap(at + t); }
      assert.equal(await page.evaluate(() => window._ootHomeFitError ? String(window._ootHomeFitError.stack) : ''), '', 'Home was sized without an error the app swallowed: ' + at);
      // Mates: Contacts open, and a bandmate's photo. Pay: the Pay log, and a payout.
      await page.click('#tb-band'); await page.waitForTimeout(250);
      const pill = page.locator('#contacts-pill:visible');
      if (await pill.count()) { await pill.click(); await page.waitForTimeout(400); await snap(at + 'contacts'); await pill.click(); await page.waitForTimeout(300); await snap(at + 'contacts-shut'); }
      await page.locator('#ml .band-member-photo-tap:visible').first().click(); await page.waitForTimeout(500); await snap(at + 'mate'); await page.goBack(); await page.waitForTimeout(500);
      if (await page.locator('#tb-pay').isVisible()) {
        await page.click('#tb-pay'); await page.click('#pay-menu-btn'); await page.waitForTimeout(300); await snap(at + 'pay-menu');
        await page.click('#pay-action-sheet .pay-menu-log'); await page.waitForSelector('#oot-pay-log #pl .pay-log-row'); await page.waitForTimeout(400); await snap(at + 'pay-log');
        await page.locator('#oot-pay-log #pl .pay-log-row').first().click(); await page.waitForSelector('#oot-pay-split .ps-row'); await page.waitForTimeout(400); await snap(at + 'payout');
        await page.click('#oot-pay-split .ps-close'); await page.waitForTimeout(500);
for (let i = 0; i < 4 && await page.locator('.oot-sheet-ov:visible, .oot-action-backdrop:visible').count(); i++) { await page.locator('.oot-sheet-ov:visible .ps-close, .oot-action-backdrop:visible .songs-sheet-x').last().click(); await page.waitForTimeout(500); }   // each one closed brings back the one it came from
        assert.equal(await page.locator('.oot-sheet-ov:visible, .oot-action-backdrop:visible').count(), 0, 'Pay is closed up again');
      }
      // An open setlist, its menu, its editor.
      await page.click('#tb-sets');
      await page.click('#sll .slc >> nth=0');
      await page.waitForSelector('#sc-sets .setlist-expanded-song'); await snap(at + 'setlist-open');
      await page.click('.setlist-expanded-kebab'); await page.waitForTimeout(300); await snap(at + 'setlist-menu');
      if (role !== 'leader') { await page.goBack(); await page.waitForTimeout(400); }
      else { await page.click('.songs-sheet-btn:has-text("Reorder")'); await page.waitForSelector('#ssl .sr'); await page.waitForTimeout(300); await snap(at + 'setlist-editor'); }
      await page.evaluate((l) => { if (l) clEd(); window._expandedSetlistId = null; rSets(); }, role === 'leader');
      // A conversation, and the note that sits above the tabs.
      await page.click('#tb-chat');
      await page.click('#chat-threads .chat-band-row .chat-thread-open');
      await page.waitForSelector('#cmsgs .msg-time'); await page.waitForTimeout(900);
      await page.evaluate(() => { const m = document.getElementById('cmsgs'); m.scrollTop = m.scrollHeight; });
      await snap(at + 'thread');
      await page.evaluate(() => toast('Saved to the setlist', { tone: 'success', duration: 60000 })); await snap(at + 'note', false); await hush();
      await page.click('.chat-back-btn');
      await page.click('#chat-menu-btn'); await page.waitForTimeout(300); await snap(at + 'sheet');
      await page.click('.songs-sheet-x'); await page.waitForTimeout(300);
    }
    // The keyboard's space gone: still a phone.
    await page.setViewportSize({ width: w, height: Math.max(180, h - 320) }); await page.waitForTimeout(150);
    assert.equal(await page.evaluate(() => /\boot-(tablet|side)\b/.test(document.documentElement.className)), false, 'no tablet layout with the keyboard open at ' + w + ' x ' + h);
  }
  await page.evaluate(() => document.body.classList.remove('light'));
  return all;
}

test('PS1 to PS3 phones, and computers without touch, look exactly as they did, on every tab, dark and light, for a bandleader, a musician and a sub', { timeout: 10800000 }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  // The lesson clock, which can also be stopped (window.__still) so both builds draw the same minute.
  const init = clockScript(CLOCK) + `(function(){ var D = window.Date, at = D.parse(${JSON.stringify(CLOCK)}) + 60000;
    function S(){ var a = [].slice.call(arguments); if(!(this instanceof S)) return String(new D(at)); return a.length ? new (Function.prototype.bind.apply(D, [null].concat(a)))() : new D(window.__still ? at : D.now()); }
    S.prototype = D.prototype; S.now = function(){ return window.__still ? at : D.now(); }; S.UTC = D.UTC; S.parse = D.parse; window.Date = S; })();`;
  const opts = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: false, timezoneId: 'America/Chicago', locale: 'en-US' };
  const pat = await J.phone('pat', [], init, opts), jo = await J.phone('jo', [], init, opts);
  await lessonBand(J, testEnv, { pat, jo }, { trio: false });
  const phones = await compare(pat.page, SIZES, 'leader');
  // PS2, the same account on a computer: no touch.
  const mac = await J.phone('mac', [], init, { ...opts, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, hasTouch: false });
  await mac.page.goto(J.appUrl()); await mac.page.waitForSelector('#oot-onboard[data-onb="welcome"]', { timeout: 15000 });
  await mac.page.click('#oot-onboard .onb-go-signin'); await mac.page.fill('#oot-onboard .onb-email', 'pat@example.com'); await mac.page.fill('#oot-onboard .onb-password', PW); await mac.page.click('#oot-onboard .onb-submit');
  await reopened(J, mac.page, BAND);
  assert.deepEqual(await mac.page.evaluate(() => [matchMedia('(any-pointer: coarse)').matches, navigator.maxTouchPoints]), [false, 0], 'a computer without touch');
  const computers = await compare(mac.page, COMPUTER, 'leader');
  // PS3: Jo, a musician; then the bandleader makes her a sub (Mates, her menu, Change role, Guest) and she looks again.
  const roles = [[390, 844], [844, 390]], roleIs = (r) => jo.page.waitForFunction((x) => document.body.getAttribute('data-band-role') === x, r, { timeout: 20000 });
  await roleIs('member'); const musician = await compare(jo.page, roles, 'musician');
  await pat.page.evaluate(() => { window.__still = false; }); await pat.page.setViewportSize({ width: 390, height: 844 }); await J.openTab(pat.page, 'band', '#band-roster-menu-btn');
  await pat.page.locator('#ml [data-mid]', { hasText: 'Jo Marsh' }).first().locator('.oot-pop-kebab').click(); await pat.page.locator('.cal-ev-menu .mbr-role-item').click();
  await pat.page.locator('#oot-roles .roles-row', { hasText: 'Jo Marsh' }).locator('.roles-set[data-role="guest"]').click();
  await roleIs('guest'); const sub = await compare(jo.page, roles, 'sub');
  assert.deepEqual({ phones, computers, musician, sub }, { phones: [], computers: [], musician: [], sub: [] }, 'these pictures changed (both kept in ' + OUT + ')');
  assert.deepEqual(pageErrors.splice(0), [], 'no page errors');
});

/** Every picture from both builds, side by side. */
async function compare(page, sizes, role) {
  const open = async (build) => {
    server.useBuild(build);
    await page.setViewportSize({ width: sizes[0][0], height: sizes[0][1] });
    await page.reload(); await reopened(J, page, BAND).catch(() => {});
    await page.waitForFunction(() => !document.getElementById('oot-splash'), null, { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await page.evaluate(() => { window.__still = true; });
  };
  await open(null); await pictures(page, sizes.slice(0, 1), role);         // once through, unlooked at: everything a first visit marks read or fetches is done
  // Not one pixel may differ. The browser doesn't always draw a photo the same way twice, so there is a control: the other build
  // is taken twice, from two fresh loads, and compared with itself. A picture of ours that differs is taken again (three loads
  // of each build) and is the same only when both builds have drawn it exactly alike; one that needed it is printed with
  // the box that changed and its largest difference (of 255), beside the control's.
  const other = otherBuild(), was = {}, now = {}, box = {}, again = {}, control = {};
  const add = (to, from) => { for (const k of Object.keys(from)) (to[k] = to[k] || []).push(from[k]); };
  const load = async (build, to) => { await open(build); assert.equal(await page.evaluate(() => !!window.OOT_TABLET), !build, build ? 'the other build has no tablet layout' : 'this build has it'); add(to, await pictures(page, sizes, role)); };
  await load(other, was); await load(other, was);
  for (const k of Object.keys(was)) if (!was[k][0].equals(was[k][1])) control[k] = await apart(was[k][0], was[k][1]);
  // A picture the other build can't draw the same way twice itself gets eight loads of each to be drawn exactly alike once.
  let diff = null, takes = 0;
  for (let round = 1; (!diff || diff.length) && (round <= 3 || (round <= 8 && diff.every((k) => control[k]))); round++) {
    takes = round;
    if (round > 1) await load(other, was);
    await load(null, now);
    assert.deepEqual(Object.keys(now), Object.keys(was), 'both builds have the same tabs, sheets and rows to picture');
    diff = Object.keys(was).filter((k) => !was[k].some((a) => now[k].some((c) => a.equals(c))));
    for (const k of diff) { again[k] = round; if (round === 1) box[k] = await apart(was[k][0], now[k][0]); }
  }
  const list = (o) => Object.keys(o).map((k) => '\n#   ' + k + ': ' + o[k]).join('');
  console.log('# control, the other build against itself from two fresh loads: ' + Object.keys(control).length + ' of ' + Object.keys(was).length + ' pictures differ' + list(control));
  console.log('# this build against the other, first take: ' + Object.keys(box).length + ' differ' + list(Object.fromEntries(Object.keys(box).map((k) => [k, box[k] + (diff.includes(k) ? '; STILL DIFFERS after ' + takes + ' takes' : '; exactly alike by take ' + (again[k] + 1))]))));
  for (const k of diff) { fs.writeFileSync(path.join(OUT, role + '-' + k + '-was.png'), was[k][0]); fs.writeFileSync(path.join(OUT, role + '-' + k + '-now.png'), now[k][0]); }
  const tabs = TABS.filter((t) => Object.keys(was).some((k) => k.endsWith('-' + t))), perLook = Object.keys(was).length / sizes.length / 2;
  assert.ok(Number.isInteger(perLook) && perLook >= tabs.length + 5, 'the same pictures at every size: ' + perLook);
  if (role === 'leader') assert.equal(perLook, TABS.length + 12, 'every picture was taken');
  console.log('# as a ' + role + ': tabs ' + tabs.join(', ') + '; ' + perLook + ' pictures per size and look: ' + Object.keys(was).slice(0, perLook).map((k) => k.replace(/^\d+x\d+-dark-/, '')).join(', '));
  console.log('# ' + Object.keys(was).length + ' pictures from each build compared at ' + sizes.map((x) => x.join(' x ')).join(', ') + (BASE ? ' with ' + BASE : ''));
  return diff;
}
/** Where two pictures differ and by how much: "x y w h, largest difference n". */
async function apart(a, b) {
  const p = await browser.newPage();
  const r = await p.evaluate(async ([a, b]) => {
    const px = async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height); };
    const A = await px(a), B = await px(b); let l = 1e9, t = 1e9, r = -1, d = -1, most = 0, n = 0;
    if (A.width !== B.width || A.height !== B.height) return 'another size';
    for (let i = 0; i < A.data.length; i += 4) { const m = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2])); if (!m) continue; const x = (i / 4) % A.width, y = Math.floor(i / 4 / A.width); n++; most = Math.max(most, m); l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); d = Math.max(d, y); }
    return 'box ' + [l, t, r - l + 1, d - t + 1].join(' ') + ', ' + n + ' pixels, largest difference ' + most;
  }, [a.toString('base64'), b.toString('base64')]);
  await p.close(); return r;
}
