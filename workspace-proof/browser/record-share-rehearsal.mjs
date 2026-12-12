// Run with OOT_SHARE_FRAMES set to an output directory inside the demo-emulator test environment.
// Shortcuts a bandleader can't take: emulator accounts and the fictional Harbor Street Band made through the app off
// camera; its logo and band photo handed to the app's pickers (bandArt, setInputFiles); the invitation link handed
// from one phone to the other; toasts hidden before each capture (page.evaluate).
import { test, before, after } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { bandArt } from './tutorial-kit.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser;
const J = journeys(() => server);
const CTX = { viewport: { width: 412, height: 770 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true };
const OUT = process.env.OOT_SHARE_FRAMES;
before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  if (!OUT) return;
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

const hideToast = (page) => page.evaluate(() => { for (const id of ['app-toast', 'app-banner']) { const t = document.getElementById(id); if (t) t.style.display = 'none'; } });
const plus = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const monthsFrom = (d) => { const n = new Date(); return (d.getFullYear() - n.getFullYear()) * 12 + d.getMonth() - n.getMonth(); };
test('Capture the Share rehearsal lesson', { skip: !OUT }, async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  const pat = await J.phone('demo-owner', [], null, CTX);
  const dana = await J.phone('demo-member', [], null, CTX);
  await J.startBand(pat, 'Pat Rivera', 'pat@example.test', 'Harbor Street Band');
  await bandArt(J, pat.page);
  await J.join(dana, await J.inviteLink(pat.page), 'Dana Reyes', 'dana@example.test', 'Harbor Street Band');
  const page=pat.page;
  const today = new Date();
  const R = plus(today, (4 - today.getDay() + 7) % 7 || 7);
  await J.addRehearsal(page,{months:monthsFrom(R),day:R.getDate(),title:'Thursday run-through',loc:'The Garage',start:'7:00 PM',end:'9:00 PM'});
  await J.openTab(page,'cal','#sc-cal .dc');
  await J.toMonth(page,monthsFrom(R));
  const date=page.locator('#sc-cal .dc',{has:page.locator('.dn',{hasText:new RegExp('^'+R.getDate()+'$')})}).first();
  const pos={};
  const capture=async(name,targets={})=>{
    await hideToast(page); await page.waitForTimeout(400);
    await page.screenshot({path:path.join(OUT, name+'.png'),scale:'device'});
    for(const [key,loc] of Object.entries(targets)) pos[key]=await loc.boundingBox();
    fs.writeFileSync(path.join(OUT, 'boxes.json'),JSON.stringify(pos));
  };
  await capture('calendar',{date});await date.tap();
  const card=page.locator('#cal-drawer .cal-event-detail-card',{hasText:'Thursday run-through'}).first();
  const more=card.locator('.cal-ev-kebab'); await more.waitFor();
  await capture('drawer',{more});await more.tap();
  const share=page.locator('.cal-ev-menu .cal-ev-share');await capture('menu',{share});await share.tap();
  await page.waitForSelector('#oot-schedshare .ss-one');const targets={};
  for(const k of ['one','chat','member','text','email','ics','icsdl']) targets[k]=page.locator('.ss-'+k);
  await capture('sheet',targets);await targets.member.tap();
  const member=page.locator('.ss-members .ss-m',{hasText:'Dana'}).first();await member.waitFor();await capture('members',{dana:member});
  await dana.ctx.close();await pat.ctx.close();
});
