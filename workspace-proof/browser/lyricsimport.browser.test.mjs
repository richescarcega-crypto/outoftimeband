// LYR-FOLDER, LYR-PLAYALONG and LYR-OPENPAGE (Rich, Dec 25). Rich copies lyrics from websites into Notepad files,
// one per song, and keeps them in a folder: "can I just point the app at that folder, have it imported and identify
// each with a song?" Other musicians keep theirs in Word or PDF. And what Songbook gives him: open a song, press play,
// hear the recording and watch the lyrics scroll with it. Dell leads Harbor Street; Tam plays bass from her phone.
//   LYI1 (folder import from nothing, computer then phone): Dell makes the band and seven songs, pastes Harbor Lights'
//        words by hand, then Songs ⋮ → Import lyrics files → Choose a folder with 14 files: an exact name, a misspelt
//        one, Harbor Lights again (it has lyrics: kept unless ticked), a garbled one (a guess, used), a new song
//        (added), one to skip, one left unpicked, ChordPro, Word (.docx), a text PDF, a picture-only PDF, an old .doc,
//        an empty file and one too long. The review respects every choice; the finish says exactly what happened; Tam
//        sees the words on her own phone, and on it (412 px, touch) Choose files takes two files at once.
//   LYI2 (Practice this song): Harbor Lights has no timing yet: Play along offers Set lyrics to scroll or even scrolling (said
//        plainly); even scrolling moves with the recording; Set lyrics to scroll from there; then Play along follows the
//        recording's time through play, a seek, pause and Start over; a tap on a line plays from it. A tablet (820 x
//        1180, then sideways) shows the player beside the words.
//   LYI3 (Open lyrics page): a song with a lyrics page has ↗ Open lyrics page in Add lyrics; a song without has none.
// Shortcuts a musician can't take: emulator accounts; files are handed to the folder and file pickers with
// setInputFiles (a person picks them in the computer's folder chooser or the phone's file chooser); the lyrics files,
// the Word file and both PDFs are invented and made by this test (test setup, not a real export from Word or a
// scanner); the YouTube player is a stand-in whose playback time the test sets (page.evaluate on window.__ytT),
// because the test machine can't reach YouTube; what was saved is read back from the band's database with
// rules-unit-testing (rules off); the lyrics page opens as a new tab the test catches (the address isn't loaded);
// tablet sizes are viewport sizes; screenshots switch the theme with toggleDarkMode (page.evaluate).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { startTestAppServer } from './test-app-server.mjs';
import { PROJECT_ID, FIRESTORE, AUTH, initTestEnv, clearAuthUsers, loadRules, composeBrowserRules } from './emulator-helpers.mjs';
import { configureHarness, waitForToast, pageErrors } from './app-page.mjs';
import { journeys } from './journeys.mjs';
import { songMenu, closeSongPage, songMenuText } from './journeys.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let testEnv, server, browser, dell, tam, DIR;
const J = journeys(() => server);
const SHOTS = process.env.OOT_LYRICS_SHOTS || '';

// ── Invented files (test setup) ─────────────────────────────────────────────────────────────────────────────
/** A minimal Word file: a zip with [Content_Types].xml, _rels/.rels and word/document.xml (deflated). */
function makeDocx(paras) {
  const P = (t, o = {}) => `<w:p>${o.style ? `<w:pPr><w:pStyle w:val="${o.style}"/></w:pPr>` : ''}${t == null ? '' : `<w:r>${o.bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${t}</w:t></w:r>`}</w:p>`;
  const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    paras.map((p) => (typeof p === 'string' || p == null ? P(p) : P(p.t, p))).join('') + '</w:body></w:document>';
  const files = [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>', false],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>', false],
    ['word/document.xml', doc, true]
  ];
  const locals = [], centrals = []; let off = 0;
  for (const [name, text, deflate] of files) {
    const raw = Buffer.from(text, 'utf8'), data = deflate ? zlib.deflateRawSync(raw) : raw, nm = Buffer.from(name), crc = zlib.crc32(raw);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(deflate ? 8 : 0, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(deflate ? 8 : 0, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    locals.push(lh, nm, data); centrals.push(ch, nm); off += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, end]);
}
/** A one-page PDF. lines: text lines (null = a blank line) in Helvetica; picture: an image and no text at all. */
function makePdf({ lines, picture }) {
  let content;
  if (picture) content = 'q 400 0 0 120 100 600 cm /Im1 Do Q';
  else {
    const esc = (s) => s.replace(/[\\()]/g, (c) => '\\' + c);
    let y = 720; content = 'BT /F1 14 Tf\n';
    for (const l of lines) { if (l) content += `1 0 0 1 72 ${y} Tm (${esc(l)}) Tj\n`; y -= l ? 18 : 22; }
    content += 'ET';
  }
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << ${picture ? '/XObject << /Im1 5 0 R >>' : '/Font << /F1 5 0 R >>'} >> /Contents 4 0 R >>`,
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    picture ? '<< /Type /XObject /Subtype /Image /Width 4 /Height 1 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length 4 >>\nstream\n\u0000\u0040\u0080\u00c0\nendstream'
      : '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  ];
  let out = '%PDF-1.4\n'; const offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
const HUGE = Array.from({ length: 520 }, (x, i) => 'Line ' + i + ' of a set list pasted twice into one file by mistake').join('\n');
function makeFolder() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-lyrics-'));
  const f = path.join(d, 'Harbor Street lyrics'); fs.mkdirSync(f);
  const put = (n, body) => fs.writeFileSync(path.join(f, n), body);
  put('01 - Salt and Rain.txt', 'Salt on the window, rain on the road\nCarry me home with a lighter load\n\nOh the river runs slow\nOh the river knows\n\nSalt on the window, rain on the road\nCarry me home with a lighter load\n');
  put('Nortbound Train lyrics.txt', 'Northbound Train Lyrics\n[Verse 1]\nWheels on the iron, the whistle is low\nNorthbound and nowhere I\'d rather go\n\n[Chorus]\nRide on, ride on\n');
  put('Harbor Lights.txt', '[Verse 1]\nA different harbor song from the file\nThat should not replace the pasted one\n');
  put('Lantrn Raod.txt', 'Light the lantern, walk the road\nEvery mile a lighter load\n');
  put('Midnight Ferry.txt', '[Verse 1]\nThe midnight ferry leaves at ten\nI wave goodbye and wave again\n');
  put('Dockside Notes.txt', 'Notes for the dockside gig\nBring the long cable\n');
  put('Untitled 3.txt', 'Some words without a song yet\nHumming in the kitchen\n');
  put('Copper Sky.cho', '{title: Copper Sky}\n{artist: Mira Holt}\n{key: D}\n{soc}\n[D]Copper sky, [G]copper sky\n<b>Hold the line</b> and let it fly\n{eoc}\n{c: Fiddle solo}\n');
  put('Tide Jig.docx', makeDocx([{ t: 'Tide Jig', style: 'Title' }, { t: 'Verse 1', bold: true }, 'In comes the tide and out goes the boat', 'Sing it high and keep afloat', null, { t: 'Chorus', style: 'Heading2' }, 'Hey for the tide, ho for the sea']));
  put('Paper Moon.pdf', makePdf({ lines: ['Paper moon over the bay', 'Fold it up and float away', null, 'Paper moon, paper moon', 'Hang it where the sailors play'] }));
  put('Scanned Song.pdf', makePdf({ picture: true }));
  put('Old Song.doc', Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 0, 0, 0, 0]));
  put('empty.txt', '');
  put('Two Songs In One.txt', HUGE);
  put('cover.jpg', Buffer.from([0xFF, 0xD8, 0xFF, 0xD9]));
  put('.DS_Store', 'x');
  return { d, folder: f };
}

before(async () => {
  if (!PROJECT_ID.startsWith('demo-')) throw new Error('demo project only');
  testEnv = await initTestEnv();
  server = await startTestAppServer({ projectId: PROJECT_ID, firestorePort: FIRESTORE.port, authPort: AUTH.port });
  browser = await chromium.launch();
  configureHarness({ browser, origin: server.origin });
  DIR = makeFolder();
});
after(async () => {
  for (const s of [dell, tam]) if (s) await s.ctx.close().catch(() => {});
  if (browser) await browser.close();
  if (server) await server.close();
  if (testEnv) await testEnv.cleanup();
  if (DIR) fs.rmSync(DIR.d, { recursive: true, force: true });
});

// The stand-in YouTube player (shortcut, named above): the app's own player code drives it as it would the real one.
const YT_STUB = () => {
  window.__ytT = 0;
  window.YT = { Player: function (el, o) {
    const self = this; self.state = -1; window.__ytPlayer = self;
    self.getCurrentTime = () => window.__ytT; self.getPlayerState = () => self.state; self.getDuration = () => 100;
    self.playVideo = () => { self.state = 1; }; self.pauseVideo = () => { self.state = 2; }; self.seekTo = (s) => { window.__ytT = s; }; self.destroy = () => {};
    const f = document.createElement('div'); f.className = 'yt-stub'; f.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#1a1a1a;color:#aaa';
    f.textContent = '▶ (recording)'; el.appendChild(f);
    setTimeout(() => o.events.onReady({ target: self }), 0);
  } };
};

async function addSong(page, title, artist, o = {}) {
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Add new song' }).first().click();
  await page.waitForSelector('#song-info-modal.on #si-title-edit', { state: 'visible' });
  await page.fill('#si-title-edit', title);
  await page.fill('#si-artist-edit', artist);
  if (o.bpm) await page.fill('#si-bpm', String(o.bpm));
  if (o.yt) await page.fill('#si-yt', o.yt);
  if (o.lyrics) await page.fill('#si-lyrics', o.lyrics);
  await page.click('#si-save-btn');
  await page.waitForFunction((t) => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes(t)), title, { timeout: 15000 });
}
async function openSong(page, title) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#library-list .song-lib-card', { hasText: title }).first().click();
  await page.waitForSelector('#song-info-modal.on');
}
async function shot(page, name, themes = ['dark', 'light']) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const mode of themes) {
    await page.evaluate((m) => { if (document.body.classList.contains('light') !== (m === 'light')) window.toggleDarkMode(); }, mode);
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, name + '-' + mode + '.png') });
  }
  await page.evaluate(() => { if (document.body.classList.contains('light')) window.toggleDarkMode(); });
}
async function openImport(page) {
  await J.openTab(page, 'songs', '#library-list');
  await page.locator('#songs-menu-btn:visible, #song-search-filter-btn:visible').first().click();
  await page.locator('.songs-sheet-btn', { hasText: 'Import lyrics files' }).first().click();
  await page.waitForSelector('#oot-lyrimp .li-choose-files');
}
const IMP = '#oot-lyrimp';
const rowOf = (page, file) => page.locator(IMP + ' .li-row', { has: page.locator('.li-file', { hasText: file }) }).first();
async function lyricsDoc(bandId, title) {
  let out = null;
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const lib = await db.collection('bands/' + bandId + '/library').get();
    const song = lib.docs.map((d) => d.data()).find((s) => s.title === title);
    if (!song) return;
    const d = await db.doc('bands/' + bandId + '/lyrics/' + song.id).get();
    out = { song, lyrics: d.exists ? d.data() : null };
  });
  return out;
}

test('LYI1 a folder of lyrics files, from nothing: each matched to a song, every choice checked before saving, an honest finish; the bandmate sees them', async () => {
  await loadRules(composeBrowserRules()); await testEnv.clearFirestore(); await clearAuthUsers();
  dell = await J.phone('LYI-dell', [], YT_STUB, { viewport: { width: 820, height: 1180 } });
  await J.startBand(dell, 'Dell Avery', 'dell@harborstreet.example.test', 'Harbor Street');
  tam = await J.phone('LYI-tam', [], null, { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });
  await J.join(tam, await J.inviteLink(dell.page), 'Tam Ruiz', 'tam@harborstreet.example.test', 'Harbor Street');
  const d = dell.page;
  await J.openTab(d, 'songs', '#library-list');
  await addSong(d, 'Harbor Lights', 'Mira Holt', { bpm: 120, yt: 'https://www.youtube.com/watch?v=hrbrLights1' });
  for (const [t, a] of [['Salt and Rain', 'The Fictionals'], ['Northbound Train', 'Mira Holt'], ['Lantern Road', 'Dee Vance'], ['Copper Sky', 'Mira Holt'], ['Tide Jig', 'The Fictionals'], ['Paper Moon', 'Dee Vance']]) await addSong(d, t, a);
  // Harbor Lights already has words, pasted by hand.
  await openSong(d, 'Harbor Lights');
  await songMenu(d, '.sd-lyr-add');
  await d.fill('#oot-lyred .lyr-text', '[Verse 1]\nThe harbor hums a quiet tune\nUnder a borrowed paper moon\n\n[Chorus]\nCopper lights on the water\nHold on, hold on');
  await d.click('#oot-lyred .lyr-save');
  await waitForToast(d, (t) => t.text === 'Lyrics saved for Harbor Lights');
  await closeSongPage(d);

  // ── Songs ⋮ → Import lyrics files → Choose a folder ──
  await openImport(d);
  assert.ok(await d.isVisible(IMP + ' .li-choose-folder'), 'a computer chooses the whole folder');
  await shot(d, 'tablet-lyrimport-1-start');
  await d.setInputFiles(IMP + ' .li-folder-in', DIR.folder);
  await d.waitForSelector(IMP + ' .li-go', { timeout: 30000 });
  const st = async (file) => (await rowOf(d, file).locator('.li-st').innerText()).trim();
  assert.equal(await st('01 - Salt and Rain.txt'), '✓ Matched to Salt and Rain', 'exact');
  assert.equal(await st('Nortbound Train lyrics.txt'), '✓ Matched to Northbound Train', 'a letter missing, "lyrics" in the name');
  assert.equal(await st('Harbor Lights.txt'), '✓ Matched to Harbor Lights');
  assert.equal(await st('Lantrn Raod.txt'), '? Pick a song', 'garbled: asked');
  assert.match(await rowOf(d, 'Lantrn Raod.txt').innerText(), /Closest in your songs: Lantern Road/);
  assert.equal(await st('Midnight Ferry.txt'), '? Pick a song');
  assert.match(await rowOf(d, 'Midnight Ferry.txt').innerText(), /No song called “Midnight Ferry” in your songs/);
  assert.equal(await st('Copper Sky.cho'), '✓ Matched to Copper Sky', 'ChordPro, by its {title:}');
  assert.equal(await st('Tide Jig.docx'), '✓ Matched to Tide Jig', 'Word');
  assert.equal(await st('Paper Moon.pdf'), '✓ Matched to Paper Moon', 'a PDF with text');
  assert.equal(await st('Two Songs In One.txt'), '⚠ Too big to import');
  assert.match(await rowOf(d, 'Two Songs In One.txt').innerText(), /Too long for one song: [\d,]+ characters \(the limit is 20,000\)/);
  // The first lines show; the Word file's title line isn't a lyric, its bold and heading lines name the parts.
  assert.match(await rowOf(d, 'Tide Jig.docx').locator('.li-prev').innerText(), /^2 parts · 3 lines\nIn comes the tide and out goes the boat\nSing it high and keep afloat\nHey for the tide/);
  assert.match(await rowOf(d, 'Paper Moon.pdf').locator('.li-prev').innerText(), /^2 parts · 4 lines\nPaper moon over the bay\nFold it up and float away\nPaper moon, paper moon/);
  assert.match(await rowOf(d, 'Copper Sky.cho').locator('.li-prev').innerText(), /2 parts · 2 lines · ChordPro\nCopper sky, copper sky/);
  // Can't be imported, each with what to do.
  const bad = await d.locator(IMP + ' .li-bad').allInnerTexts();
  const badFor = (n) => bad.find((t) => t.includes(n)) || '';
  assert.match(badFor('Scanned Song.pdf'), /This PDF is a photo of the words, so the app can't read it\. Paste the words instead\./);
  assert.match(badFor('Old Song.doc'), /save it as \.docx or \.txt, then try again/);
  assert.match(badFor('empty.txt'), /The file is empty/);
  assert.equal(bad.length, 3, 'cover.jpg and .DS_Store are not lyrics files');
  assert.match(await d.innerText(IMP), /1 other file in the folder \(not lyrics files\) left out/);
  // Harbor Lights already has lyrics: kept unless ticked.
  const rep = rowOf(d, 'Harbor Lights.txt').locator('.li-replace');
  await rep.waitFor();
  assert.equal(await rep.isChecked(), false, 'keep current lyrics by default');
  assert.match(await rowOf(d, 'Harbor Lights.txt').innerText(), /Replace current lyrics\?\nHarbor Lights already has lyrics \(2 parts · 4 lines\)\. Left unticked, they are kept\./);
  assert.equal(await d.innerText(IMP + ' .li-go'), 'Import 5');
  await shot(d, 'tablet-lyrimport-2-review');

  // ── Choices: use the guess, add a new song, skip one, leave one unpicked, change a match with the picker ──
  await rowOf(d, 'Lantrn Raod.txt').locator('.li-use').click();
  assert.equal(await st('Lantrn Raod.txt'), '✓ Matched to Lantern Road');
  await rowOf(d, 'Midnight Ferry.txt').locator('.li-addnew').click();
  assert.equal(await st('Midnight Ferry.txt'), '+ Add as a new song');
  assert.equal(await rowOf(d, 'Midnight Ferry.txt').locator('.li-new').inputValue(), 'Midnight Ferry');
  await rowOf(d, 'Dockside Notes.txt').locator('.li-skip').click();
  assert.equal(await st('Dockside Notes.txt'), 'Skip');
  // The picker: Copper Sky's file moved to Paper Moon is refused (Paper Moon's PDF has it); then put back.
  const pick = rowOf(d, 'Copper Sky.cho').locator('.li-song');
  const paperId = await d.evaluate(() => String(library.find((s) => s.title === 'Paper Moon').id));
  const copperId = await d.evaluate(() => String(library.find((s) => s.title === 'Copper Sky').id));
  await pick.selectOption(paperId);
  assert.match(await rowOf(d, 'Copper Sky.cho').innerText(), /Paper Moon is already taken by Paper Moon\.pdf/);
  assert.equal(await st('Copper Sky.cho'), '? Pick a song');
  await rowOf(d, 'Copper Sky.cho').locator('.li-song').selectOption(copperId);
  assert.equal(await st('Copper Sky.cho'), '✓ Matched to Copper Sky');
  assert.equal(await d.innerText(IMP + ' .li-sum'), '14 files · 6 matched · 1 new song · keeping 1 song\'s lyrics · 1 to pick · 1 skipped · 4 can\'t be imported');
  assert.equal(await d.innerText(IMP + ' .li-go'), 'Import 7');
  await d.click(IMP + ' .li-go');
  await d.waitForSelector(IMP + ' .li-done', { timeout: 30000 });
  assert.equal(await d.innerText(IMP + ' .li-done'), 'Imported 7 · 6 skipped · 1 needs a song');
  const notes = await d.innerText(IMP + ' .li-done-list');
  assert.match(notes, /1 new song added to your songs: Midnight Ferry\./);
  assert.match(notes, /1 song kept its current lyrics\./);
  assert.match(notes, /1 file had no song picked: Untitled 3\.txt\./);
  assert.match(notes, /3 files couldn't be read: /);
  await waitForToast(d, (t) => t.text === 'Imported 7 · 6 skipped · 1 needs a song');
  await shot(d, 'tablet-lyrimport-3-done');
  await d.click(IMP + ' .li-close');

  // ── What was saved ──
  const bandId = await d.evaluate(() => window._ootSetlistStore().bandId);
  const harbor = await lyricsDoc(bandId, 'Harbor Lights');
  assert.match(harbor.lyrics.text, /The harbor hums a quiet tune/, 'Harbor Lights kept the pasted lyrics');
  const salt = await lyricsDoc(bandId, 'Salt and Rain');
  assert.deepEqual(salt.lyrics.parts.map((p) => p.label), ['Chorus', 'Verse 1', 'Chorus'], 'plain text through the paste-and-split');
  assert.deepEqual((await lyricsDoc(bandId, 'Northbound Train')).lyrics.parts.map((p) => p.label), ['Verse 1', 'Chorus'], 'the site\'s title line dropped');
  assert.equal((await lyricsDoc(bandId, 'Lantern Road')).lyrics.parts[0].lines[0], 'Light the lantern, walk the road');
  const ferry = await lyricsDoc(bandId, 'Midnight Ferry');
  assert.ok(ferry && ferry.lyrics, 'the new song and its lyrics');
  assert.equal((await lyricsDoc(bandId, 'Copper Sky')).lyrics.parts[0].fmt[1], 'b', 'ChordPro bold kept');
  assert.deepEqual((await lyricsDoc(bandId, 'Tide Jig')).lyrics.parts.map((p) => p.label), ['Verse 1', 'Chorus']);
  assert.equal((await lyricsDoc(bandId, 'Paper Moon')).lyrics.parts[1].lines[1], 'Hang it where the sailors play');
  assert.equal(await lyricsDoc(bandId, 'Dockside Notes'), null, 'skipped: no song made');

  // ── Tam, on her own phone ──
  const t = tam.page;
  await J.openTab(t, 'songs', '#library-list');
  await t.waitForFunction(() => Array.from(document.querySelectorAll('#library-list .song-lib-card')).some((r) => r.innerText.includes('Midnight Ferry')), null, { timeout: 15000 });
  await openSong(t, 'Tide Jig');
  await songMenu(t, '.sd-lyr-edit');
  await t.waitForFunction(() => /\d lines/.test((document.querySelector('#oot-lyred .lyr-count') || {}).textContent || ''));
  assert.equal(await t.innerText('#oot-lyred .lyr-count'), '2 parts · 3 lines');
  await t.click('#oot-lyred .lyr-close');
  await t.click('.song-menu .songs-sheet-x');
  await closeSongPage(t);

  // ── Tam, on her phone (touch): Choose files, two at once; no folder button ──
  const stT = async (file) => (await rowOf(t, file).locator('.li-st').innerText()).trim();
  await openImport(t);
  await shot(t, 'phone-lyrimport-1-start');
  assert.equal(await t.locator(IMP + ' .li-choose-folder').count(), 0, 'a phone chooses files, not a folder');
  await t.setInputFiles(IMP + ' .li-files-in', [path.join(DIR.folder, 'Harbor Lights.txt'), path.join(DIR.folder, 'Untitled 3.txt')]);
  await t.waitForSelector(IMP + ' .li-go');
  assert.equal(await stT('Harbor Lights.txt'), '✓ Matched to Harbor Lights');
  await rowOf(t, 'Harbor Lights.txt').locator('.li-replace').waitFor();
  await shot(t, 'phone-lyrimport-2-review');
  await rowOf(t, 'Harbor Lights.txt').locator('.li-replace').check();
  assert.match(await rowOf(t, 'Harbor Lights.txt').innerText(), /These replace them\./);
  await rowOf(t, 'Untitled 3.txt').locator('.li-skip').click();
  await t.click(IMP + ' .li-go');
  await t.waitForSelector(IMP + ' .li-done', { timeout: 30000 });
  assert.equal(await t.innerText(IMP + ' .li-done'), 'Imported 1 · 1 skipped');
  await shot(t, 'phone-lyrimport-3-done');
  await t.click(IMP + ' .li-close');
  assert.match((await lyricsDoc(bandId, 'Harbor Lights')).lyrics.text, /A different harbor song from the file/, 'ticked: replaced');
  // Put Harbor Lights' own words back for the play-along test (by hand, in the editor).
  await openSong(d, 'Harbor Lights');
  await songMenu(d, '.sd-lyr-edit');
  await d.fill('#oot-lyred .lyr-text', '[Verse 1]\nThe harbor hums a quiet tune\nUnder a borrowed paper moon\n\n[Chorus]\nCopper lights on the water\nHold on, hold on');
  await d.click('#oot-lyred .lyr-save');
  await waitForToast(d, (x) => x.text === 'Lyrics saved for Harbor Lights');
  await closeSongPage(d);
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});

const PA = '#oot-playalong';
const line = (p) => p.evaluate(() => { const c = document.querySelector('#oot-playalong .pa-line.cur'); return c ? c.textContent : null; });
async function at(p, t, want) {
  await p.evaluate((x) => { window.__ytT = x; }, t);
  await p.waitForFunction((w) => { const c = document.querySelector('#oot-playalong .pa-line.cur'); return (c ? c.textContent : null) === w; }, want, { timeout: 3000 });
}

test('LYI2 Practice this song: no timing offers Set lyrics to scroll or even scrolling; then the gold line follows the recording through play, seek, pause and Start over', async () => {
  assert.ok(dell, 'LYI1 ran');
  const d = dell.page;
  await d.setViewportSize({ width: 412, height: 915 });
  await openSong(d, 'Harbor Lights');
  assert.equal(await songMenuText(d, '.sd-lyr-play'), 'Practice this song Lyrics scroll with the recording');
  await closeSongPage(d);
  await openSong(d, 'Salt and Rain');
  assert.equal(await songMenuText(d, '.sd-lyr-nolink'), 'Practice this song Add a YouTube link first. Tap to add it', 'no recording: it says what it needs');
  await songMenu(d, '.sd-lyr-nolink');
  await d.waitForFunction(() => document.activeElement && document.activeElement.id === 'si-yt');   // …and goes there
  await closeSongPage(d);
  await openSong(d, 'Harbor Lights');
  await songMenu(d, '.sd-lyr-play');
  await d.waitForSelector(PA + ' .yt-stub');
  await d.waitForSelector(PA + ' .pa-ask:not([hidden])');
  assert.match(await d.innerText(PA + ' .pa-ask'), /These lyrics aren't set to scroll with this recording yet/);
  assert.ok(await d.isVisible(PA + ' .pa-settime'));
  await shot(d, 'phone-playalong-1-ask', ['dark']);
  // Play with even scrolling: 4 lines over the 100 s recording, one every 25 s; said plainly.
  await d.click(PA + ' .pa-even');
  assert.match(await d.innerText(PA + ' .pa-note'), /Not set to scroll yet, so the words move at an even pace through the recording\. They won't match the singer exactly\./);
  assert.equal(await d.evaluate(() => window.__ytPlayer.state), 1, 'playing');
  await at(d, 0, 'The harbor hums a quiet tune');
  await at(d, 26, 'Under a borrowed paper moon');
  await at(d, 51, 'Copper lights on the water');
  await d.click(PA + ' .pa-x');

  // Set lyrics to scroll from Play along (whoever edits songs), tapped to the recording.
  await songMenu(d, '.sd-lyr-play');
  await d.waitForSelector(PA + ' .pa-ask:not([hidden])');
  await d.click(PA + ' .pa-settime');
  await d.waitForSelector('#oot-lyrtime .yt-stub');
  await d.click('#oot-lyrtime .lt-next');   // ▶ Play the song
  for (const tt of [10, 14, 18, 22, 26]) { await d.waitForTimeout(180); await d.evaluate((x) => { window.__ytT = x; }, tt); await d.click('#oot-lyrtime .lt-next'); }
  await d.click('#oot-lyrtime .lt-save');
  await waitForToast(d, (x) => /^Lyrics set to scroll for Harbor Lights/.test(x.text));

  // Play along, synced: Song starts at 10 s, the lines at 14, 18, 22 and 26.
  await d.evaluate(() => { window.__ytT = 0; });
  await songMenu(d, '.sd-lyr-play');
  await d.waitForSelector(PA + ' .yt-stub');
  await d.waitForFunction(() => !document.querySelector('#oot-playalong .pa-play').disabled);
  assert.equal(await d.locator(PA + ' .pa-ask:not([hidden])').count(), 0, 'timed: no question');
  assert.equal(await d.innerText(PA + ' .pa-note'), '', 'timed: no note');
  await d.click(PA + ' .pa-play');
  assert.equal(await d.innerText(PA + ' .pa-play'), '❚❚ Pause');
  assert.equal(await line(d), null, 'the intro: no line yet');
  await at(d, 14.2, 'The harbor hums a quiet tune');
  await at(d, 18.5, 'Under a borrowed paper moon');
  await shot(d, 'phone-playalong-2-synced');
  await at(d, 26, 'Hold on, hold on');
  // Seek back (the recording's own scrubber): the gold line goes back with it.
  await at(d, 15, 'The harbor hums a quiet tune');
  // Pause: the time stands still and so does the line.
  await d.click(PA + ' .pa-play');
  assert.equal(await d.evaluate(() => window.__ytPlayer.state), 2);
  assert.equal(await d.innerText(PA + ' .pa-play'), '▶ Play');
  await d.waitForTimeout(400);
  assert.equal(await line(d), 'The harbor hums a quiet tune');
  // A tap on a line plays from just before it.
  await d.locator(PA + ' .pa-line', { hasText: 'Copper lights on the water' }).click();
  assert.ok(Math.abs((await d.evaluate(() => window.__ytT)) - 21.6) < 0.01, 'played from 0.4 s before the line');
  assert.equal(await d.evaluate(() => window.__ytPlayer.state), 1);
  await d.waitForFunction(() => (document.querySelector('#oot-playalong .pa-line.cur') || {}).textContent === 'Under a borrowed paper moon');   // the line before, for 0.4 s
  await at(d, 22, 'Copper lights on the water');
  // Start over: back to the intro, playing.
  await d.click(PA + ' .pa-restart');
  assert.equal(await d.evaluate(() => window.__ytT), 0);
  await d.waitForFunction(() => !document.querySelector('#oot-playalong .pa-line.cur'));
  await at(d, 14, 'The harbor hums a quiet tune');
  // A tablet: the player above the words standing up; beside them held sideways.
  await d.setViewportSize({ width: 820, height: 1180 });
  await at(d, 18, 'Under a borrowed paper moon');
  await shot(d, 'tablet-playalong-portrait');
  await d.setViewportSize({ width: 1180, height: 820 });
  const side = await d.evaluate(() => { const p = document.querySelector('#oot-playalong .pa-player').getBoundingClientRect(), l = document.querySelector('#oot-playalong .pa-list').getBoundingClientRect(); return p.right <= l.left + 1; });
  assert.ok(side, 'sideways: the player beside the words');
  await shot(d, 'tablet-playalong-landscape');
  await d.keyboard.press('Escape');
  await d.waitForSelector(PA, { state: 'detached' });
  await d.setViewportSize({ width: 412, height: 915 });
  await closeSongPage(d);
});

test('LYI3 Open lyrics page: beside the paste box when the song has a lyrics page, opened in a new tab', async () => {
  assert.ok(dell, 'LYI1 ran');
  const d = dell.page;
  await J.openTab(d, 'songs', '#library-list');
  await addSong(d, 'Quay Street Waltz', 'Dee Vance', { lyrics: 'https://lyrics.example.test/dee-vance/quay-street-waltz' });
  await openSong(d, 'Quay Street Waltz');
  await songMenu(d, '.sd-lyr-add');
  await d.waitForSelector('#oot-lyred .lyr-openpage');
  await dell.ctx.route('https://lyrics.example.test/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<p>(the lyrics page)</p>' }));
  await shot(d, 'phone-openpage');
  const [tab] = await Promise.all([dell.ctx.waitForEvent('page'), d.click('#oot-lyred .lyr-openpage')]);
  await tab.waitForLoadState();
  assert.equal(tab.url(), 'https://lyrics.example.test/dee-vance/quay-street-waltz');
  await tab.close();
  assert.ok(await d.isVisible('#oot-lyred .lyr-text'), 'the paste box is still there to paste into');
  await d.click('#oot-lyred .lyr-close');
  await closeSongPage(d);
  await openSong(d, 'Paper Moon');
  await songMenu(d, '.sd-lyr-edit');
  await d.waitForSelector('#oot-lyred .lyr-text');
  assert.equal(await d.locator('#oot-lyred .lyr-openpage').count(), 0, 'no lyrics page: no button');
  await d.click('#oot-lyred .lyr-close');
});

test('LYI4 one song, any file (request 505): Songs → a song → ⋮ → Import a lyrics file takes Word, PDF, a spreadsheet and text; what it can\'t read says what to do; the bandmate sees the words', async () => {
  assert.ok(dell && tam, 'LYI1 ran');
  const d = dell.page, C = '#oot-chopro', dir = DIR.folder, own = fs.mkdtempSync(path.join(os.tmpdir(), 'oot-one-'));
  fs.writeFileSync(path.join(own, 'our lyrics.csv'), 'Title,Artist,Lyrics\nSome Other Song,Dee Vance,"Not this one\nNot at all"\nHarbor Bell,Mira Holt,"[Verse 1]\nRing once for the harbor, twice for the sea\n\n[Chorus]\nHarbor bell, ring for me"\n');
  fs.writeFileSync(path.join(own, 'song list.csv'), 'Title,Artist\nHarbor Bell,Mira Holt\n');
  fs.writeFileSync(path.join(own, 'bell.pages'), 'x');
  await closeSongPage(d);   // LYI3 ended on a song
  await J.openTab(d, 'songs', '#library-list');
  await addSong(d, 'Harbor Bell', 'Mira Holt');
  await openSong(d, 'Harbor Bell');
  assert.match(await songMenuText(d, '.sd-lyr-imp'), /^Import a lyrics file\s*PDF, Word, text, spreadsheet and more/);
  await songMenu(d, '.sd-lyr-imp');
  await d.waitForSelector(C + ' .cp-file');
  assert.match(await d.innerText(C + ' .cp-kinds'), /PDF, Word \(\.docx\), plain text \(\.txt\), a spreadsheet \(\.xlsx or \.csv\), \.rtf or ChordPro/);
  await shot(d, 'phone-onefile-1-start');
  const give = async (p, re) => { await d.setInputFiles(C + ' .cp-input', p); await d.waitForFunction(([c, r]) => new RegExp(r).test(document.querySelector(c + ' .cp-out').innerText + '\n' + document.querySelector(c + ' .cp-src').innerText), [C, re], { timeout: 20000 }); };
  const lines = () => d.$$eval(C + ' .lyr-pline', (e) => e.map((x) => x.textContent));
  await give(path.join(dir, 'Tide Jig.docx'), 'In comes the tide');
  assert.deepEqual(await d.$$eval(C + ' .lyr-part > .onb-label', (e) => e.map((x) => x.textContent)), ['Verse 1', 'Chorus'], 'Word: its headings name the parts');
  assert.match(await d.innerText(C + ' .cp-other'), /The file is “Tide Jig”/, 'a file named for another song says so');
  await give(path.join(dir, 'Paper Moon.pdf'), 'Paper moon over the bay');
  assert.equal((await lines()).length, 4, 'PDF');
  await give(path.join(dir, 'Lantrn Raod.txt'), 'Light the lantern'); assert.equal((await lines()).length, 2, 'text');
  for (const [p, re] of [[path.join(dir, 'Scanned Song.pdf'), 'photo of the words'], [path.join(dir, 'Old Song.doc'), 'save it as .docx'], [path.join(own, 'bell.pages'), 'export this as Word'], [path.join(own, 'song list.csv'), 'list of songs with no lyrics']]) {
    await give(p, re); assert.ok(await d.isDisabled(C + ' .cp-use'), re + ': nothing to save');
  }
  await give(path.join(own, 'our lyrics.csv'), 'Ring once');
  assert.equal(await d.innerText(C + ' .cp-src'), 'our lyrics.csv · Harbor Bell, one of 2 songs in it', 'the spreadsheet\'s row for this song');
  assert.equal(await d.locator(C + ' .cp-other').count(), 0);
  assert.deepEqual(await lines(), ['Ring once for the harbor, twice for the sea', 'Harbor bell, ring for me']);
  await shot(d, 'phone-onefile-2-preview');
  await d.click(C + ' .cp-use');
  await waitForToast(d, (t) => /^Imported Harbor Bell: 2 parts · 2 lines/.test(t.text));
  await closeSongPage(d);
  const t = tam.page;
  await openSong(t, 'Harbor Bell');
  await songMenu(t, '.sd-lyr-edit');
  await t.waitForFunction(() => /Ring once for the harbor/.test((document.getElementById('oot-lyred') || {}).innerText || ''), null, { timeout: 15000 });
  await t.click('#oot-lyred .lyr-close');
  fs.rmSync(own, { recursive: true, force: true });
  assert.deepEqual(pageErrors.filter((e) => !/permission|insufficient/i.test(e)), [], 'no page errors');
});
