// r968's `members` collection holds more than musicians. Confirmed on Rich's real export (2026-12-03): six numbered
// records (id 1–6) and one document named after a musician whose only field is `bandImagePref`.
//
// Where that comes from (r968, index.html at 41a64c9):
//  - saveBandImagePref() → saveMember(myName, { bandImagePref }) → db.collection('members').doc(myName).set(…, {merge:true})
//    i.e. a document keyed by the musician's NAME, beside their numbered record (written by _trackFirstPick with id).
//  - r968 never reads it back from Firestore: the members listener copies name/inst/colour/contacts/admin/rollout
//    fields only; the pick lives in memory (members[ME-1].bandImagePref) until the page reloads.
// So it is a per-phone-person preference (which of r968's band photos they pinned), not a musician.
export const MEMBER_PREF_KEYS = ['bandImagePref'];

/**
 * Sort the `members` documents: { records, prefs, malformed }.
 *  records   — musicians: a document with an r968 number (id ≥ 1);
 *  prefs     — preference-only documents (every field is a known r968 preference), each with the musician it belongs
 *              to when exactly one numbered record has exactly that name (r968 wrote it under myName), else owner null
 *              ("kept for review" — never linked by a near or shared name);
 *  malformed — anything else (no number and not a known preference): flagged, never treated as a musician.
 */
export function classifyMembers(members) {
  const records = [], prefs = [], malformed = [];
  for (const [docId, d] of Object.entries(members || {})) {
    const keys = d && typeof d === 'object' ? Object.keys(d) : [];
    if (d && d.id != null && Number(d.id) >= 1) records.push({ docId, d });
    else if (keys.length && keys.every((k) => MEMBER_PREF_KEYS.includes(k))) prefs.push({ docId, d });
    else malformed.push({ docId, d });
  }
  for (const p of prefs) {
    const owners = records.filter((r) => String(r.d.name || '') === p.docId);
    p.owner = owners.length === 1 ? Number(owners[0].d.id) : null;
    p.review = owners.length === 1 ? '' : owners.length > 1 ? 'more than one musician has this name' : 'no musician on the roster has this name';
  }
  return { records, prefs, malformed };
}
