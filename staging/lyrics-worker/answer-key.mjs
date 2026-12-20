// Answer key for the helper's /song matching (FIND-REDESIGN, request 337). Asks the REAL Deezer (no key, no sign-in;
// Genius is not asked) for well-known public songs and scores the answers against a snapshot taken
// Dec 20 2026 (studio versions, not live; Jenny 3:45 not the 7:56 concert copy; not independently verified). Run it by hand after any change to the matching rules (not in CI: it needs the internet):
//   node staging/lyrics-worker/answer-key.mjs
// A song counts as right when its state matches and a found value is within 2 BPM / 3 s of the key. Deezer's catalogue
// changes over time, so a single new miss is a prompt to look, not proof of a bug.
import { findSong } from './worker.mjs';
const KEY = [
  // [title, artist, length m:ss or '', bpm or ''] — '' means "should not be filled" (offered or left for the band)
  ['Love Shack', "The B-52's", '5:20', 133], ['Johnny B Goode', 'Chuck Berry', '2:38', 167], ['Jumping Jack Flash', 'The Rolling Stones', '3:38', 137],
  ['Little Sister', 'Dwight Yoakam', '3:03', 144], ['Gimme Some Lovin', 'Spencer Davis Group', '2:57', 150], ["Don't Change", 'INXS', '4:26', 163],
  ['Exes and Ohs', 'Elle King', '3:21', 140], ['I Love Rock and Roll', 'Joan Jett', '2:55', ''], ['Crazy Little Thing', 'Queen', '2:44', ''],
  ['Jenny/867-5309', 'Tommy Tutone', '3:45', 138], ['Listen to her Heart', 'Tom Petty', '3:02', 128], ['Strobe Light', "The B-52's", '3:59', 118],
  ['Hurts So Good', 'John Mellencamp', '3:39', 126], ['Already Gone', 'The Eagles', '4:15', 146], ['American Girl', 'Tom Petty', '3:30', 114],
  ['And Then He Kissed Me', 'The Crystals', '2:36', 134], ['Any Way You Want It', 'Journey', '3:21', 138], ['Back On The Chain Gang', 'The Pretenders', '3:51', 153],
  ['Sweet Caroline', 'Neil Diamond', '3:21', 127], ['I Melt With You', 'Modern English', '', 153],
];
const secs = (m) => { const x = String(m).match(/^(\d+):(\d\d)$/); return x ? +x[1] * 60 + +x[2] : 0; };
let right = 0, total = 0;
for (const [t, a, len, bpm] of KEY) {
  const r = (await findSong(t, a, { fetch })).body || {};
  const gotLen = r.dur && r.dur.state === 'found' ? r.dur.value : 0, gotBpm = r.bpm && r.bpm.state === 'found' ? r.bpm.value : 0;
  const okLen = len ? Math.abs(gotLen - secs(len)) <= 3 : !gotLen, okBpm = bpm ? Math.abs(gotBpm - bpm) <= 2 : !gotBpm;
  total += 2; right += okLen + okBpm;
  if (!okLen || !okBpm) console.log('MISS', t, '|', a, '| length', gotLen ? Math.floor(gotLen / 60) + ':' + String(gotLen % 60).padStart(2, '0') : '-', 'key', len || '-', '| bpm', gotBpm || '-', 'key', bpm || '-');
  await new Promise((res) => setTimeout(res, 250));
}
console.log(right + ' of ' + total + ' answers match the key');
process.exitCode = right === total ? 0 : 1;
