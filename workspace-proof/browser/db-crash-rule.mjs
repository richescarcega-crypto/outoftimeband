// DB-CRASH: the suite's rule for a crash of the database library (used by app-page.mjs for every page of every test).
//
// A crash fails the test it happened in, unless the page then proves, within LIMIT_MS of the crash, that a musician lost
// nothing by it. All of:
//   1. it loaded again by itself (the app's own reconnect; a reload by the test doesn't count);
//   2. the library works again: the server answers a new listener there, and Home knows who they are in the band;
//   3. each save that was waiting is on the server (asked there, not taken from the app's word) and none is still waiting;
//   4. nothing was asked of them: no "Please check", no "We couldn't tell", no "What you typed" to copy back.
// A page without the recovery code (js/oot-db-guard.js) fails at once. The test's own checks must pass as well.
// 4 is stricter than the app's promise: after a change of several steps it does ask, by design. A musician feels that, so
// such a crash stays red and is looked at.
export const LIMIT_MS = 20000;
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
/** p's answer, or null after ms (and no timer left running: it would hold the test file open). */
const within = (p, ms) => { let t; return Promise.race([p, new Promise((r) => { t = setTimeout(() => r(null), ms); })]).finally(() => clearTimeout(t)); };

/** In the page (it only reads): what is still missing, a reason that won't mend (bad), and the record the app kept. */
async function look(had) {
  const G = window.OOT_DB_GUARD, kept = window.__dbKept || had;
  if (!G || !G._stats) return document.readyState === 'loading' ? null : { bad: 'this page has no recovery code' };
  if (!kept) return { missing: document.getElementById('oot-dbg') ? 'it waits for a tap on Reconnect' : 'it did not load again by itself' };
  const rec = JSON.parse(kept), out = { kept };
  if (G._stats().dead) return Object.assign(out, { missing: 'the library stopped again' });
  const asked = () => {
    const said = (window.__toasts || []).map((t) => t.text).find((t) => /^Reconnected\. (Please check|We couldn't)/.test(t));
    return said ? 'the musician was asked: ' + said : document.getElementById('oot-kept') || (rec.typed || []).length ? 'the musician has to copy back what they typed' : '';
  };
  if (asked()) return Object.assign(out, { bad: asked() });
  const within = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  if (await within(G.ready.then(() => 1), 1500) === null) return Object.assign(out, { missing: 'it is still finishing the save' });
  const u = firebase.auth().currentUser, onb = document.getElementById('oot-onboard'), signing = !!onb && onb.style.display !== 'none';
  if (signing && /^(loading|opening)$/.test(onb.getAttribute('data-onb'))) return Object.assign(out, { missing: 'the app is still opening' });
  if (rec.uid && !u) return Object.assign(out, { missing: 'they are not signed in again' });
  const fs = firebase.firestore(); let stop = () => {};
  const live = await within(new Promise((r) => { stop = fs.doc('users/' + (u ? u.uid : 'nobody')).onSnapshot({ includeMetadataChanges: true }, (s) => { if (!s.metadata.fromCache) r(true); }, (e) => r(e.code === 'permission-denied')); }), 4000);
  stop();
  if (!live) return Object.assign(out, { missing: 'the server does not answer a new listener there' });
  for (const w of rec.writes) for (const o of w.ops) {
    if (o.no) return Object.assign(out, { bad: 'a save that was waiting can\'t be checked: ' + o.p });
    const now = await within(G.background(() => fs.doc(o.p).get({ source: 'server' })).then((s) => ({ d: s.exists ? s.data() : null }), () => null), 4000);
    if (!now || G.applied(o, now.d) === false) return Object.assign(out, { missing: 'a save that was waiting is not on the server: ' + o.p });
  }
  if (G._stats().pending) return Object.assign(out, { missing: 'a save is still waiting' });
  if (!signing && u && !document.body.getAttribute('data-band-role')) return Object.assign(out, { missing: 'Home has not opened again' });
  if (!signing && sessionStorage.getItem('oot_db_resume')) return Object.assign(out, { missing: 'it has not finished reconnecting' });   // what it tells them comes now
  return asked() ? Object.assign(out, { bad: asked() }) : out;
}
/** -> { ok, ms, why } once the page has proven itself, or can't. */
export async function provesItself(page, at) {
  let why = 'it did not load again by itself', kept = null;
  const left = () => LIMIT_MS - (Date.now() - at), over = (ok, w) => ({ ok, ms: Date.now() - at, why: w });
  while (left() > 0) {
    if (page.isClosed()) return over(false, 'the page was closed before it came back');
    const r = await within(page.evaluate(`(${look})(${JSON.stringify(kept)})`).catch(() => null), left());   // null: between two pages
    if (r) {
      kept = r.kept || kept;
      if (r.bad) return over(false, r.bad);
      if (!r.missing) return over(true, '');
      why = r.missing;
    }
    await nap(Math.min(200, Math.max(0, left())));
  }
  return over(false, why + ', ' + LIMIT_MS / 1000 + ' s after the crash');
}
