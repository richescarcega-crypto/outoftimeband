// Shared by the three short films at the top of Help ("Find your way around", "What musicians do", "Watch the overview"):
// Harbor Lights' stand-in recording and lyrics (the same fictional song, words and stand-in as the Practice and Stage
// mode lessons), a tap on one word of a line, and a phone clock that can be moved between scenes, off camera.
import assert from 'node:assert/strict';
import { songMenu, closeSongPage } from './journeys.mjs';
import { waitForToast } from './app-page.mjs';
import { RECORD, CTX2, flat, imagesReady, freshenInvites } from './tutorial-kit.mjs';
import { CAST, PIER, historyDocs, myPhoto, setInstruments } from './lesson-band.mjs';
import { artShows } from './tutorial-paced.mjs';

export const SONG = 'Harbor Lights', YT = 'https://www.youtube.com/watch?v=hrbrLights1';
export const WORDS = ['The harbor hums a quiet tune', 'Under a borrowed paper moon', 'Every rope is tied for night', 'And every window holds a light', 'So row me home, row me slow', 'Past the lamps along the shore'];
const PARTS = '[Verse 1]\n' + WORDS.slice(0, 4).join('\n') + '\n\n[Chorus]\n' + WORDS.slice(4).join('\n');
// The first beat, each line's start and the song's length (4:12, as the band's song list has it), in the recording's seconds.
const BEAT = 3, SUNG = [6, 9.5, 13, 16.5, 20, 23.5], LEN = 252;
export const CFG = { title: SONG, by: 'The Tidewaters', words: WORDS, sung: SUNG, len: LEN };

/** SHORTCUT (named): Harbor Lights is a fictional song, so its recording is a plain stand-in player, drawn by an init
 *  script in place of YouTube's: it plays (its clock runs), pauses, seeks, and shows the line being sung. */
export const REC = (CFG) => {
  let at = 0, from = 0, on = false, listen = null;
  const real = () => performance.now() / 1000, now = () => Math.min(CFG.len, on ? at + real() - from : at);
  const mm = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  window.__recSet = (t) => { at = t; from = real(); if (listen) listen(); };
  window.YT = { PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2 }, Player: function (el, o) {
    const self = this; at = 0; on = false;
    self.getCurrentTime = now; self.getDuration = () => CFG.len;
    self.getPlayerState = () => (on ? 1 : 2);
    self.playVideo = () => { if (!on) { from = real(); on = true; } listen(); };
    self.pauseVideo = () => { at = now(); on = false; listen(); };
    self.seekTo = (t) => window.__recSet(t);
    const f = document.createElement('div'); f.className = 'rec-stub';
    f.style.cssText = 'position:relative;display:flex;flex-direction:column;width:100%;height:100%;box-sizing:border-box;padding:12px 14px;background:linear-gradient(180deg,#23262d,#101216);color:#c9d3e4;font:600 13px/1.3 "Exo 2",system-ui,sans-serif';
    f.innerHTML = '<div style="text-align:center;opacity:.85">' + CFG.title + ' · ' + CFG.by + ' · band recording</div>' +
      '<div class="rec-line" style="flex:1;display:flex;align-items:center;justify-content:center;text-align:center;font-size:18px;color:#fff"></div>' +
      '<div style="display:flex;align-items:center;gap:8px;font-variant-numeric:tabular-nums"><span class="rec-ico" aria-hidden="true"></span><span style="flex:1;height:4px;border-radius:2px;background:#4a5262"><i class="rec-bar" style="display:block;height:4px;border-radius:2px;background:#fff;width:0"></i></span><span class="rec-time"></span></div>';
    el.appendChild(f);
    listen = () => {
      const t = now(); let i = -1; while (i + 1 < CFG.sung.length && CFG.sung[i + 1] <= t) i++;
      f.querySelector('.rec-line').textContent = i < 0 ? '♪ ♪ ♪' : '♪ ' + CFG.words[i];
      f.querySelector('.rec-ico').textContent = on ? '❚❚' : '▶';
      f.querySelector('.rec-bar').style.width = (100 * t / CFG.len) + '%';
      f.querySelector('.rec-time').textContent = mm(t) + ' / ' + mm(CFG.len);
    };
    const id = setInterval(listen, 200); self.destroy = () => { clearInterval(id); on = false; f.remove(); };
    listen(); setTimeout(() => o.events && o.events.onReady && o.events.onReady({ target: self }), 0);
  } };
};
/** SHORTCUT (named), as in the fill-details lesson: a stand-in YouTube key (a build sets the real one), and the
 *  recording's length answered by the test. Without it the song page says lengths aren't set up, which no band sees. */
export async function recLength(ctx) {
  await ctx.addInitScript(() => { window.OOT_YT_SEARCH_KEY = 'demo-yt-key-0000000000'; });
  await ctx.route(/googleapis\.com\/youtube\/v3\//, (r) => r.fulfill({ json: { items: /hrbrLights1/.test(r.request().url()) && /\/videos\?/.test(r.request().url()) ? [{ id: 'hrbrLights1', contentDetails: { duration: 'PT4M12S' } }] : [] } }));
}
/** Off camera, on the leader's phone, through the app's own screens: Harbor Lights' recording link, its lyrics, and
 *  Set lyrics to scroll tapped along to the (stand-in) recording, its clock moved to each line. */
export async function songReady(J, p) {
  await J.openTab(p, 'songs', '#library-list');
  await p.locator('#library-list .song-lib-card', { hasText: SONG }).first().click();
  await p.waitForSelector('#song-info-modal.on #si-yt', { state: 'attached' });
  await p.locator('#si-yt').fill(YT);
  await p.click('#si-save-btn');   // no note: the song's box closes once it's saved
  await p.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 15000 });
  await J.openTab(p, 'songs', '#library-list');
  await p.locator('#library-list .song-lib-card', { hasText: SONG }).first().click();
  await p.waitForSelector('#song-info-modal.on #si-more');
  await p.waitForFunction(() => /4:12/.test((document.getElementById('si-dur-note') || {}).textContent || ''), null, { timeout: 10000 });
  await songMenu(p, '.sd-lyr-add');
  await p.fill('#oot-lyred .lyr-text', PARTS); await p.click('#oot-lyred .lyr-save');
  await waitForToast(p, (t) => t.text.startsWith('Lyrics saved for ' + SONG));
  await songMenu(p, '.sd-lyr-time');
  const T = '#oot-lyrtime';
  await p.waitForSelector(T + ' .rec-stub');
  if (await p.locator(T + ' .lt-ask-skip').isVisible()) await p.click(T + ' .lt-ask-skip');
  const next = p.locator(T + ' .lt-next');
  await next.click(); await p.waitForFunction(() => /Song starts/.test(document.querySelector('#oot-lyrtime .lt-next').textContent));
  for (const t of [BEAT, ...SUNG]) { await p.evaluate((x) => window.__recSet(x), t); await next.click(); await p.waitForTimeout(180); }
  await p.click(T + ' .lt-save'); await p.waitForSelector(T, { state: 'detached' });
  await closeSongPage(p);
  await p.waitForFunction(() => !document.querySelector('#song-info-modal.on'), null, { timeout: 15000 });
}

/** Taps and rings on the words of a line (their measured times), for lines that name more than one thing. */
export function byWord(R, P, L) {
  const at = (id, word) => { const i = L.LINE[id].text.indexOf(word); assert.ok(i >= 0, `"${id}" says "${word}"`); return i; };
  const start = (id, word) => { const t = L.wordStart(id, at(id, word)); return t != null ? t : L.dur(id) * at(id, word) / L.LINE[id].text.length; };
  const end = (id, word) => { const i = at(id, word) + word.length, t = L.wordEnd(id, i); return t != null ? t : L.dur(id) * i / L.LINE[id].text.length; };
  /** The line's tap, its press landing as `word` is said (not at the line's end); `ready` waits for its result. */
  /** `late`: s after the word, in a pause of the line's own (a line whose first words are the tap: its ring is seen first). */
  const tapAt = async (s, id, loc, word, ready, beat = 250, tap = P.quick, late = 0) => {
    if (RECORD) {
      R.freeNextTap({ word, at: end(id, word) }); R.earlyNextTap(L.spoken(id) - end(id, word) - late, 'TAP_EARLY: not a correction; it aims this tap at its own word, inside the line'); R.leadNextTap(Math.min(0.75, 1.2 - end(id, word)));
      R.afterNextTap(async () => { if (ready) await ready(); await s.page.waitForTimeout(beat); });
    } else at(id, word);
    await tap(s, loc);
    if (!RECORD && ready) await ready();
  };
  /** One ring round several things that sit together. */
  const around = async (s, ls) => {
    const bs = await Promise.all(ls.map((x) => x.boundingBox())), x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
    await s.page.evaluate((b) => window.__spot(b), { x, y, width: Math.max(...bs.map((b) => b.x + b.width)) - x, height: Math.max(...bs.map((b) => b.y + b.height)) - y });
    R.commit(true);
  };
  /** The rest of the line: each [locator, word] ringed as its word starts, the last one until the line is said. */
  const ring = async (s, id, pairs, tail = 400) => {
    for (const [l, w] of pairs) { at(id, w); for (const x of [].concat(l)) await x.waitFor({ state: 'visible', timeout: 15000 }); }
    if (!RECORD) return;
    for (const [l, w] of pairs) { await R.until(start(id, w) / L.dur(id), 0); if (Array.isArray(l)) await around(s, l); else await R.spot(s, l); }
    await R.until(1, 0); await s.page.waitForTimeout(tail); await R.unspot(s);
  };
  /** A close or a way back with no words of its own (R.closeTap), the next screen up `beat` ms before going on. */
  const move = async (s, loc, ready, beat = 300) => {
    if (RECORD) R.afterNextTap(async () => { if (ready) await ready(); await s.page.waitForTimeout(beat); });
    await R.closeTap(s, loc);
    if (!RECORD && ready) await ready();
  };
  /** tapAt for a line that names a second tap too: this one isn't counted as the line's tap (one line, one tap). */
  const also = (s, id, loc, word, ready, beat) => tapAt(s, id, loc, word, ready, beat, R.closeTap);
  /** The ring comes off at once, with nothing after it (before a glide: a ring never stays up on a page that moves). */
  const off = async (s) => { if (RECORD) await s.page.evaluate(() => window.__spot(null, true)); };
  /** Practice: the recording ringed at `rec`, then the lyric lines wholly on the screen at `lyr`, held `hold` ms past
   *  the line. One ring round both ran over the lyrics' own scrolling box (QA rule D). */
  const practice = async (s, id, rec, lyr, hold) => {
    start(id, rec); start(id, lyr);
    if (!RECORD) return;
    await R.until(start(id, rec) / L.dur(id), 0); await R.spot(s, s.page.locator('#oot-playalong .pa-player'));
    await R.until(start(id, lyr) / L.dur(id), 0);
    const b = await s.page.evaluate(() => {
      const box = document.querySelector('#oot-playalong .pa-list').getBoundingClientRect();
      const ls = [...document.querySelectorAll('#oot-playalong .pa-line')].map((e) => e.getBoundingClientRect()).filter((r) => r.height && r.top >= box.top && r.bottom < innerHeight - 14);
      const x = Math.min(...ls.map((r) => r.left)), y = Math.min(...ls.map((r) => r.top));
      return { x, y, width: Math.max(...ls.map((r) => r.right)) - x, height: Math.max(...ls.map((r) => r.bottom)) - y };
    });
    await s.page.evaluate((x) => window.__spot(x), b); R.commit(true);
    await R.until(1, 0); await s.page.waitForTimeout(hold); await R.unspot(s);
  };
  return { tapAt, also, around, ring, move, off, practice, start, end };
}

// ── The four evenings of the one gig (Pier Street Social, Sat Dec 19) ───────────────────────────────────────────
export const EVE = { offer: '2026-12-08T18:20:00-06:00', set: '2026-12-10T18:20:00-06:00', gig: '2026-12-19T17:10:00-06:00', pay: '2026-12-21T19:00:00-06:00' };
/** SHORTCUT (named): the phone's clock, as the kit's clockScript (it wraps that one, whose own time it leaves out), but
 *  its evening is kept in the phone's storage, so the test can move it on (setClock), off camera. */
export function movingClock(iso) {
  return `(function () { var R = Date, base = ${JSON.stringify(iso)};
  try { base = localStorage.getItem('__tut_clock') || base; } catch (e) {}
  var off = R.parse(base) - R.now();
  function D() { if (!(this instanceof D)) return new R(R.now() + off).toString(); var a = Array.prototype.slice.call(arguments); return a.length ? new (Function.prototype.bind.apply(R, [null].concat(a)))() : new R(R.now() + off); }
  D.prototype = R.prototype; D.now = function () { return R.now() + off; }; D.UTC = R.UTC; D.parse = R.parse; window.Date = D; })();`;
}
/** Off camera: this phone's next evening; the app is opened again, as a person opens it days later. */
export async function setClock(J, page, iso, R, s) {
  if (RECORD && R && s) await R.qaDrain(s);   // the faults seen so far are kept before the page goes
  await page.evaluate((x) => localStorage.setItem('__tut_clock', x), iso);
  await page.reload();
  await page.waitForSelector('#tabs #tb-songs', { state: 'visible', timeout: 30000 });
  await J.openTab(page, 'home', '#home-menu-btn'); await artShows(page); await imagesReady(page).catch(() => {});
}
export const day = (page, d) => page.locator('#sc-cal .dc', { has: page.locator('.dn', { hasText: new RegExp('^' + d + '$') }) }).first();
export const sheetGone = (page) => page.waitForFunction(() => { const o = document.getElementById('reh-sheet'); return !o || !o.getClientRects().length; }, null, { timeout: 10000 });

/** Off camera, Pat's phone: Calendar → Sat Dec 19 → Gig offer, filled in (the venue, its street and the times). */
export async function openOfferForm(J, p) {
  await J.openTab(p, 'cal', '#sc-cal .dc');
  if (await p.locator('#cal-drawer').isVisible()) await J.closeOverlays(p);
  await day(p, PIER.day).click(); await p.locator('#evm.on button[data-type="gigoffer"]').click();
  await p.waitForSelector('#reh-sheet .gof-form');
  for (const [k, v] of [['venue', PIER.venue], ['street', PIER.street], ['city', PIER.city], ['loadin', '17:30'], ['sc', '18:30'], ['settime', '20:00']]) await p.fill('#reh-sheet .gof-f-' + k, v);
}
export async function sendOffer(J, p) {
  await openOfferForm(J, p);
  await p.click('#reh-sheet .gof-send');
  await waitForToast(p, (t) => /^Gig offer sent to 4 bandmates\./.test(t.text));
  await p.waitForSelector('#reh-sheet .gof-status .gof-card');
  await p.locator('#reh-sheet button[aria-label="Close"]').first().click(); await sheetGone(p);
}
export async function answerOffer(J, page, a) {
  await J.openTab(page, 'home', '#home-menu-btn');
  await page.locator(`#home-gigoffer .gof-ans[data-answer="${a}"]`).click();
  await waitForToast(page, (t) => /^Answer sent/.test(t.text));
}
/** Pat's phone: the offer, opened from its mark on the Calendar, then Book it. */
export async function openBooking(J, p) {
  await J.openTab(p, 'cal', '#sc-cal .dc');
  if (await p.locator('#cal-drawer').isVisible()) await J.closeOverlays(p);
  await day(p, PIER.day).locator('.gof-pip').click();
  await p.click('#reh-sheet .gof-book');
}
/** Pat's New gig form, filled in from the offer by Book it: the gig gets its name and its notes, then Add gig. */
export async function nameGig(p) {
  await p.waitForSelector('#gig-detail-modal.on #gd-venue');
  await p.fill('#gd-name', PIER.name); await p.fill('#gd-notes', PIER.notes);
}
export const addGigBtn = (p) => p.locator('#gig-detail-modal #gd-body button.oot-add-gig-save');
/** The booked gig's id, in the band's events. */
export function pierId(events) {
  const hit = Object.entries(events).filter(([, e]) => e && e.type === 'gig' && e.title === PIER.name);
  assert.equal(hit.length, 1, 'one Pier Street Social on the Calendar');
  return String(hit[0][1].id != null ? hit[0][1].id : hit[0][0]);
}
/** Off camera, on Pat's phone: the finished setlist's Publish sheet, ready to send. */
export async function publishPier(J, p) {
  await J.openTab(p, 'sets', '#sll');
  const c = p.locator('#sll .slc', { hasText: 'Pier Street Set' }).first(); await c.waitFor();
  if (!(await c.evaluate((el) => el.classList.contains('expanded-setlist-header')))) await c.click();
  await p.locator('.setlist-expanded-kebab').first().click();
  await p.locator('button.songs-sheet-btn', { hasText: 'Publish for the gig' }).first().click();
  await p.waitForSelector('#oot-pub .pub-save');
}

/** SHORTCUT (named): what the band did from Tuesday to Thursday (a rehearsal booked, chat, the setlist Pat built, not
 *  sent yet), written to the emulator database with admin access, in the app's own shape (lesson-band historyDocs),
 *  linked to the gig booked on camera (`gid`). The gig itself isn't seeded: it's the one from the offer. */
export async function laterHistory(testEnv, { bands, uid }, gid) {
  const ctx = (at) => ({ bands, uid, at: Date.parse(at), without: ['set-pier:pub'] });
  const had = new Set(historyDocs(ctx(EVE.offer)).map(([p]) => p));
  const later = historyDocs(ctx(EVE.set)).filter(([p]) => !had.has(p));
  const seeded = later.find(([p, d]) => /\/events\/\d+$/.test(p) && d.title === PIER.name);
  assert.ok(seeded, 'the lesson band books Pier Street Social between the two evenings');
  const own = seeded[0].split('/').pop();
  await testEnv.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore(), batch = db.batch();
    for (const [p, d] of later) {
      if (p.split('/').pop() === own) continue;   // the gig itself: booked in the app, from the offer
      if (d.linkedGigId === own) d.linkedGigId = gid;
      batch.set(db.doc(p), d);
    }
    await batch.commit();
  });
}

// ── Payday, off camera, through the app's own screens ────────────────────────────────────────────────────────────
/** Rosa joins by her invitation link and is made a guest: the sub who covered for Eli. */
export async function rosaJoins(J, p, init, band) {
  const rosa = await J.phone('TUTFIRST-rosa', [], init, CTX2);
  const link = await J.inviteLink(p); await freshenInvites();
  await J.join(rosa, link, CAST.rosa.name, CAST.rosa.email, band);
  await myPhoto(J, rosa.page, 'rosa'); await rosa.ctx.close();
  await setInstruments(J, p, 'harbor');
  await J.openTab(p, 'band', '#band-roster-menu-btn');
  const row = p.locator('#ml [data-mid]', { hasText: CAST.rosa.name }).first();
  await row.waitFor({ timeout: 15000 }); await row.locator('.oot-pop-kebab').click();
  await p.click('.cal-ev-menu .mbr-role-item');
  await p.locator('#oot-roles .roles-row', { hasText: CAST.rosa.name }).locator('.roles-set[data-role="guest"]').click();
  await waitForToast(p, (t) => /^Role updated$/.test(t.text));
  await J.closeOverlays(p);
}
/** Pat's Split gig pay form for last Saturday, filled in as in the lesson "Split the gig pay": $1,200 in, $150 out;
 *  Eli sat out, Sam 1.5 shares ($300) for bringing the PA, Rosa a flat $150. Add isn't tapped yet (addPayout). */
export async function splitPier(J, p) {
  await J.openTab(p, 'pay', '#sc-pay button.ab');
  await p.click('#sc-pay button.ab'); await p.click('#pay-more .pay-new-split');
  await p.waitForSelector('#pf #pay-split .psx-change', { state: 'visible' });
  assert.equal(await p.inputValue('#pv'), PIER.venue, 'TRUTH: the most recent gig, Pier Street Social, is picked');
  await p.fill('#pg', '1200'); await p.fill('#pe', '150'); await p.locator('#pe').blur();
  await p.click('#pay-split .psx-change');
  const row = (n) => p.locator('#pay-split .psx-p', { hasText: n });
  await row('Eli Brooks').locator('label.psx-name').click();
  await row('Sam Okafor').locator('.psx-plus').click(); await row('Sam Okafor').locator('.psx-plus').click();
  await row('Sam Okafor').locator('.psx-why').selectOption('Brought the PA / gear');
  await p.click('#pay-split .psx-addsub');
  await p.locator('#pay-split .psx-pickone', { hasText: 'Rosa Diaz' }).click();
  await row('Rosa Diaz').locator('.psx-flat').fill('150');
  await row('Rosa Diaz').locator('.psx-why').selectOption('Agreed flat rate');
  assert.equal(flat(await row('Sam Okafor').locator('.psx-amt').innerText()), '$300.00');
}
export async function addPayout(p) {
  await p.click('#pf button.sb');
  await waitForToast(p, (t) => t.text.startsWith(PIER.venue + ' logged'));
  await p.waitForSelector('#oot-pay-new', { state: 'detached' });
}
/** Who's owed → Sam → Settle up: the Mark paid sheet, $300.00 (paid by `how`, e.g. 'venmo'). */
export async function openMarkPaid(p, how) {
  await p.waitForSelector('#sc-pay.on #pay-balances .pb-owed');
  await p.click('#pay-balances .pb-toggle');
  await p.locator('#oot-pay-owed .po-row', { hasText: 'Sam Okafor' }).click();
  await p.click('#oot-pay-person .pp-settle');
  await p.waitForSelector('#oot-pay-mark .pm-go');
  assert.equal(await p.inputValue('#oot-pay-mark .pm-amt'), '300.00');
  if (how) await p.click(`#oot-pay-mark .pm-how button[data-m="${how}"]`);
}
