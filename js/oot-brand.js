/**
 * OOT_BRAND — the product's name, in ONE place (PRODUCT-NAME). Every customer-facing line that names the app reads it
 * from here (index.html, js/oot-pay.js, js/oot-ics.js, js/oot-release-notes.js). Four static copies can't run code
 * and must say the same: manifest.json (name, short_name), index.html (<title>, apple-mobile-web-app-title) and
 * credits.html (<title>). `node tools/brand/set-name.mjs "<New name>"` rewrites all of them;
 * workspace-proof/test/product-name.unit.test.mjs fails if they disagree or if the name is typed anywhere else.
 *
 * The value below is the bandleader's choice, Dec 14 (after BandRoom was dropped). Trademark and domain checks are still to do. See docs/audit/2026-11-29-app-audit/RENAME-BANDROOM.md.
 * Loaded first, in <head>, before any script that names the app. Plain text only (no HTML).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OOT_BRAND = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var NAME = 'GigLine';
  // BETA-NAME-HARDCODED (Dec 22): who runs the beta, as testers know them. The beta screens read this; change it here
  // (one place) if someone else runs a beta.
  var BETA_HOST = 'Rich';
  // RIFFLEY (request 545, Dec 30): the assistant's name, in this one place. The buttons on Home and in Home ⋮, and its own screen, show
  // the bandleader's locked logo (brand/Riffley.svg, in the colours picked Jan 2; -dark and -light are the old ones, kept for a phone still holding the older app). Never redraw or edit them: riffley-logo.unit.test.mjs holds their fingerprints.
  var ASSISTANT = 'Riffley';
  return Object.freeze({ name: NAME, upper: NAME.toUpperCase(), betaHost: BETA_HOST, assistant: ASSISTANT });
});
