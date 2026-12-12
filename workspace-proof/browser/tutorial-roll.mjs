// A phone's recording starts at its first painted frame, not when the phone is opened. A phone that stays on a blank
// page until its first scene (a bandmate who joins later, off camera) would otherwise start its video seconds after
// its clock (s.t0), and every scene cut from it would show what happened later (seen Dec 12 in change-gig: Sam's
// scenes ran 12 s ahead of the voice). rollCamera paints a plain dark page at once and starts the phone's clock there.
//
// checkRoll, after the phone is closed: its video is as long as the phone was open, within a second.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { RECORD } from './tutorial-kit.mjs';

export async function rollCamera(s) {
  if (RECORD) await s.page.setContent('<html><body style="margin:0;background:#0a1020"></body></html>');
  s.t0 = Date.now();
  return s;
}

/** Call with Date.now() taken just before the phone's context is closed, once its video file exists. */
export function checkRoll(s, file, closedAt) {
  if (!RECORD) return;
  const got = Number(String(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])).trim());
  const want = (closedAt - s.t0) / 1000;
  console.log(`ROLL video=${got.toFixed(1)}s clock=${want.toFixed(1)}s`);
  assert.ok(Math.abs(got - want) < 1.5, `the phone's video (${got.toFixed(1)} s) runs as long as its clock (${want.toFixed(1)} s)`);
}
