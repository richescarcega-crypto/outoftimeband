// Re-cut a filmed lesson from its kept take (tutorial-roll.mjs keepTake), without filming it again: after a change to
// the cut (cut2 in tutorial-kit.mjs) or to the narration's wording at the same length.
//   OOT_TUTORIAL_NARRATION_ROOT=<dir> node browser/tutorial-retake.mjs <take.json>
import fs from 'node:fs';
import { lesson, cut2 } from './tutorial-kit.mjs';

const take = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const f of Object.values(take.src)) if (!fs.existsSync(f)) throw new Error('the take\'s video is gone: ' + f);
const L = lesson(take.slug, { v2: true });
console.log('[recut]', JSON.stringify(cut2(L, take.src, take.cues, take.segs, take.zooms)));
