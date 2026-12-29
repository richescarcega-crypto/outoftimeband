// A phone's recording starts at its first painted frame, not when the phone is opened. A phone that stays on a blank
// page until its first scene (a bandmate who joins later, off camera) would otherwise start its video seconds after
// its clock (s.t0), and every scene cut from it would show what happened later (seen Dec 12 in change-gig: Sam's
// scenes ran 12 s ahead of the voice). rollCamera paints a plain dark page at once and starts the phone's clock there.
//
// checkRoll, after the phone is closed: its video is at least as long as the phone was open (less 1.5 s), so it did not
// start late. It can run a few seconds longer: Playwright pads the end while the phone closes (measured Dec 13: colour
// changes land in the video within 0.1 s of their clock time, yet an idle phone's file ran 2-5 s past its close).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { keepCut } from './tutorial-recut.mjs';
import path from 'node:path';
import { RECORD } from './tutorial-kit.mjs';

export async function rollCamera(s) {
  if (RECORD) await s.page.setContent('<html><body style="margin:0;background:#0a1020"></body></html>');
  s.t0 = Date.now();
  return s;
}

/** A recording's length (s). Take of Dec 29 (notifications): the recorder closed Sam's file without writing its length, and
 *  a finished take was thrown away on "NaN". Then it's read from the file's last frame; no readable frame is still NaN. */
export function videoSeconds(file) {
  const probe = (...a) => String(execFileSync('ffprobe', ['-v', 'error', ...a, '-of', 'csv=p=0', file])).trim();
  const d = parseFloat(probe('-show_entries', 'format=duration'));
  if (Number.isFinite(d)) return d;
  const ts = probe('-select_streams', 'v', '-show_entries', 'packet=pts_time').split('\n').map(parseFloat).filter(Number.isFinite);
  return ts.length ? Math.max(...ts) : NaN;
}

/** Call with Date.now() taken just before the phone's context is closed, once its video file exists. */
// `marked`: the phone's footage is checked by cut2's drift markers (VIDEO-DRIFT), which find each segment in the
// recording itself. Then a short file is only noted: Dec 17, an idle phone (Sam, one segment early in the overview)
// lost ~7 s of its tail before the close while its markers still lined up; the markers, not the length, decide.
export function checkRoll(s, file, closedAt, { marked = false } = {}) {
  if (!RECORD) return;
  const got = videoSeconds(file);
  const want = (closedAt - s.t0) / 1000;
  // Dec 24 (flyer take 40, overview take 40): a marked phone's file also ran 10.6 s and 178 s past its close (Playwright
  // padding the tail while the machine was busy); its markers still decide, as cut2 checks each one right after this.
  const note = marked && got <= want - 1.5 ? ' (short: the drift markers decide)' : marked && got >= want + 8 ? ' (long tail: the drift markers decide)' : '';
  console.log(`ROLL video=${got.toFixed(1)}s clock=${want.toFixed(1)}s${note}`);
  assert.ok(marked || (got > want - 1.5 && got < want + 8), `the phone's video (${got.toFixed(1)} s) starts with its clock (${want.toFixed(1)} s)`);
}

/** Keep the take: the phones' videos and the cues, scenes and zooms the cut is made from, in the lesson's own scratch
 *  folder (L.VID), so a change to the cut (cut2) can be applied again without filming the lesson again (recut.mjs). */
export function keepTake(L, src, R) {
  keepCut(L, src, R);   // OOT_TUTORIAL_KEEP: footage + cut plan + drift markers, for browser/recut-kept.mjs
  fs.writeFileSync(path.join(L.VID, 'take.json'), JSON.stringify({ slug: L.slug, src, cues: R.cues, segs: R.segs, zooms: R.zooms }, null, 1));
  console.log('TAKE ' + path.join(L.VID, 'take.json'));
}
