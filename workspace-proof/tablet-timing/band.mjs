// The made-up band for the tablet timing test: Harbor Street Band, 8 members, 160 songs, 60 dates, 300 messages.
// It is the same band as the slowed desktop measurements and the tap-speed tests (browser/big-band.mjs), so the numbers
// can be compared. That file writes to a local database; here its writes are kept in memory and sent to the page.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const UID = 'pat-made-up', BAND = 'harbor-street-band', BAND_NAME = 'Harbor Street Band';

export async function makeBand() {
  const now = Date.now(), ts = (ms) => ({ __ts: ms }), docs = {}, P = 'bands/' + BAND;
  // What starting a band through the app's own screens writes (read back from the local database, Jan 1).
  docs['users/' + UID] = { termsV: '2099-01-01', termsAt: ts(now) };
  docs['bandStarts/' + UID] = { n: 1, last: BAND, at: now };
  docs[P] = { bandId: BAND, name: BAND_NAME, ownerUid: UID, createdAt: now, createdBy: UID, timeZone: 'UTC' };
  docs[P + '/members/' + UID] = { name: 'Pat Rivera', inst: '', color: '#4a9eff', status: 'active', order: 0, role: 'owner', uid: UID };
  docs[P + '/memberships/' + UID] = { uid: UID, memberId: UID, role: 'owner', status: 'active', displayName: 'Pat Rivera', joinedAt: now };
  // big-band.mjs without its one import (the local database's helpers, which need packages this test doesn't install).
  const src = fs.readFileSync(path.join(HERE, '..', 'browser', 'big-band.mjs'), 'utf8');
  const imp = "import { listDocs, seed } from './emulator-helpers.mjs';";
  if (!src.includes(imp)) throw new Error('browser/big-band.mjs has changed: its import line is not the one expected');
  const mem = 'const listDocs = (e, p) => e.list(p), seed = (e, w) => e.seed(w);';
  const { fillBand, BIG } = await import('data:text/javascript;base64,' + Buffer.from(src.replace(imp, mem)).toString('base64'));
  const enc = (v) => v instanceof Date ? ts(v.getTime()) : Array.isArray(v) ? v.map(enc) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) : v;
  await fillBand({
    list: (p) => Object.fromEntries(Object.entries(docs).filter(([k]) => k.startsWith(p + '/') && !k.slice(p.length + 1).includes('/')).map(([k, v]) => [k.slice(p.length + 1), v])),
    seed: (writes) => writes.forEach(([k, v]) => { docs[k] = enc(v); })
  }, BAND, UID, BIG);
  return { docs, counts: BIG };
}
