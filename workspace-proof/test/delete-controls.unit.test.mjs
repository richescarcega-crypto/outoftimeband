// DELETE-CONSISTENCY (the bandleader, Dec 26: "There should always be a delete button: a trash can… sometimes it says
// Delete, sometimes it's a red trash can, sometimes both") and DELETE-CENTRED ("Go with center, and in other instances
// within the app where the delete button is the lowest on the screen by itself, it should also be centred, on every
// other screen"). The one delete control on a sheet or detail screen is the round red trash can (js/oot-close.js:
// _ootTrashBtn → button.oot-trash, 40 px, the ×'s size), the sheet's last thing, on its own, centred (_ootTrashInFoot),
// no divider. The sheet's own buttons above it are balanced (.oot-acts): an equal centred 140 px pair or one centred
// 290 px primary; a decline-type choice is solid grey. The standard and the inventory:
// docs/audit/2026-11-29-app-audit/DELETE-CONTROLS.md.
//
// This file checks the component itself (run in a small stand-in document, no browser) and that every sheet already
// moved to the standard (SHEETS) draws its delete with it, and no longer as a word, a pill or a header can. The
// browser story browser/gigofferdelete.browser.test.mjs checks the drawn gig offer sheet: the can last and centred,
// labelled "Delete gig offer", Book it · Decline an equal centred pair.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** Sheets on the standard: the file (fn: only that function of it), the label its trash can carries, and how it gets
 *  there (_ootTrashBtn + _ootTrashInFoot, _ootGdTrash for #gig-detail-modal's body, or _ootTrashify on a button
 *  already in the footer of index.html). Add a sheet here when it moves over. */
const SHEETS = [
  { file: 'js/oot-gig-offer-ui.js', label: 'Delete gig offer', cls: 'gof-delete' },
  { file: 'js/oot-app.js', fn: '_ootOpenPersonalSheet', label: 'Delete personal event', cls: 'ps-delete' },          // P1
  { file: 'js/oot-app.js', fn: '_ootAvRender', label: 'Delete unavailability', cls: 'av-delete', via: '_ootGdTrash' },  // P2
  { file: 'js/oot-app.js', fn: 'openImportantDateModal', label: 'Delete custom date', cls: 'idate-delete-btn', via: '_ootTrashify' },   // P3
  { file: 'js/oot-app.js', fn: 'openBlackoutSheet', label: 'Delete blackout', cls: 'bo-delete', via: '_ootGdTrash' },   // P8 (r968 blackout)
  { file: 'js/oot-app.js', fn: '_ootRehStatusDeleteFoot', label: 'Delete proposal', cls: 'reh-delete' }   // REH-DELETE: Proposal status (pinned foot)
];
/** One function's source (from "function name(" to the next top-level function). */
function fnSrc(src, name) {
  const i = src.indexOf('\nfunction ' + name + '(');
  assert.ok(i >= 0, name + ' exists');
  const j = src.indexOf('\nfunction ', i + 1);
  return src.slice(i, j < 0 ? undefined : j);
}

// ── A stand-in document, just enough for js/oot-close.js ──
function el(tag) {
  const e = {
    tagName: String(tag).toUpperCase(), nodeType: 1, children: [], parentElement: null, attrs: {}, innerHTML: '', style: {},
    _cls: new Set(),
    get className() { return [...this._cls].join(' '); },
    set className(v) { this._cls = new Set(String(v).split(/\s+/).filter(Boolean)); },
    classList: null,
    setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') this.className = v; },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    appendChild(c) { if (c.parentElement) c.parentElement.children.splice(c.parentElement.children.indexOf(c), 1); c.parentElement = this; this.children.push(c); return c; },
    insertBefore(c, ref) { if (c.parentElement) c.parentElement.children.splice(c.parentElement.children.indexOf(c), 1); c.parentElement = this; const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; },
    get firstChild() { return this.children[0] || null; },
    get nextElementSibling() { const p = this.parentElement; if (!p) return null; return p.children[p.children.indexOf(this) + 1] || null; },
    querySelector(sel) {
      const all = []; (function walk(n) { n.children.forEach((c) => { all.push(c); walk(c); }); })(this);
      return all.find((c) => sel.split(',').some((s) => { s = s.trim(); return (s === '.oot-close' && c._cls.has('oot-close')) || (/^button\[aria-label\^="Close"\]$/.test(s) && c.tagName === 'BUTTON' && /^Close/.test(c.getAttribute('aria-label') || '')); })) || null;
    },
    getElementsByTagName() { return []; },
    matches() { return false; },
    querySelectorAll() { return []; }
  };
  e.classList = { add: (...c) => c.forEach((x) => e._cls.add(x)), contains: (c) => e._cls.has(c), remove: (c) => e._cls.delete(c) };
  return e;
}
function loadClose() {
  const head = el('head'), body = el('body');
  const document = { head, body, documentElement: el('html'), createElement: el, getElementById: () => null, addEventListener() {} };
  const window = { document };
  const ctx = vm.createContext({ window, document, MutationObserver: class { observe() {} }, getComputedStyle: () => ({ paddingTop: '0' }) });
  vm.runInContext(read('js/oot-close.js'), ctx);
  return { window, head };
}

test('DEL1 the component: a round red trash can, named "Delete …", no word, and its look ships with oot-close.js', () => {
  const { window, head } = loadClose();
  for (const k of ['_ootTrashBtn', '_ootTrashify', '_ootTrashInFoot', '_ootSheetFoot', '_ootTrashSvg']) assert.ok(window[k], k + ' is exported');
  let hit = 0;
  const b = window._ootTrashBtn('Delete gig offer', () => { hit++; }, 'gof-delete');
  assert.equal(b.tagName, 'BUTTON');
  assert.equal(b.getAttribute('type') || b.type, 'button');
  assert.ok(b.classList.contains('oot-trash') && b.classList.contains('gof-delete'), 'the standard class and the screen\'s own');
  assert.equal(b.getAttribute('aria-label'), 'Delete gig offer');
  assert.equal(b.getAttribute('title'), 'Delete gig offer');
  assert.match(b.innerHTML, /^<svg class="oot-trash-ico"[^>]*aria-hidden="true"/, 'the glyph only, hidden from screen readers');
  assert.doesNotMatch(b.innerHTML.replace(/<[^>]+>/g, ''), /\S/, 'no word beside the can');
  b.onclick({ preventDefault() {}, stopPropagation() {} });
  assert.equal(hit, 1);
  // The same glyph as the ⋮ menus' Delete row and the Important date sheet.
  assert.ok(read('js/oot-close.js').includes("'delete': '<svg viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z\""));
  assert.ok(window._ootTrashSvg.includes('M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z'));
  const css = head.children.map((s) => s.textContent || '').join('\n');
  assert.match(css, /button\.oot-trash\{[^}]*width:40px !important;height:40px !important/, 'the ×\'s size');
  assert.match(css, /button\.oot-trash\{[^}]*border-radius:50% !important/, 'round');
  assert.match(css, /button\.oot-trash\{[^}]*color:var\(--oot-danger\) !important/, 'the app\'s danger red (deeper in light mode)');
});

test('DEL2 on a sheet the trash can is the last thing, on its own, centred (one footer, kept last)', () => {
  const { window } = loadClose();
  const box = el('div'), head = box.appendChild(el('div'));
  const x = head.appendChild(el('button')); x.setAttribute('aria-label', 'Close');
  box.appendChild(el('div'));
  const b = window._ootTrashBtn('Delete gig offer', null, 'gof-delete');
  b.classList.add('oot-trash-sm');
  window._ootTrashInFoot(box, b);
  const foot = b.parentElement;
  assert.ok(foot.classList.contains('oot-sheet-foot'), 'in the footer');
  assert.equal(box.children[box.children.length - 1], foot, 'the footer is the sheet\'s last part');
  assert.deepEqual(foot.children, [b], 'the can on its own');
  assert.ok(!b.classList.contains('oot-trash-sm') && !b.classList.contains('oot-trash-foot'), 'the standard 40 px can, not the list-row size');
  assert.ok(foot.classList.contains('oot-trash-foot'), 'the foot also answers to .oot-trash-foot (js/oot-pay.js)');
  assert.notEqual(b.parentElement, head, 'never by the ×');
  box.appendChild(el('div')); window._ootSheetFoot(box);
  assert.equal(box.children[box.children.length - 1], foot, 'one footer, kept last');
  assert.equal(window._ootTrashInHeader, undefined, 'no header placement any more');
  const css = loadClose().head.children.map((s) => s.textContent || '').join('\n');
  assert.match(css, /\.oot-sheet-foot\{display:flex !important;align-items:center !important;justify-content:center !important;[^}]*border:0 !important/, 'centred, no divider');
  assert.doesNotMatch(css, /oot-trash-foot\{width:28px/, 'not the 28 px trial size');
});

test('DEL3 every sheet on the standard draws its delete with the component, never as a word or a pill', () => {
  for (const s of SHEETS) {
    const all = read(s.file), src = s.fn ? fnSrc(all, s.fn) : all, at = s.file + (s.fn ? ' ' + s.fn : '');
    const via = s.via || '_ootTrashBtn';
    assert.ok(src.includes("call('" + via + "', '" + s.label + "'") || src.includes(via + "('" + s.label + "'") || src.includes(via + "(delBtn, '" + s.label + "'") ||
      (via === '_ootGdTrash' && src.includes('_ootGdTrash(') && src.includes("'" + s.label)), at + ': ' + s.label + ' is the trash can');
    assert.ok(src.includes('_ootTrashInFoot') || via !== '_ootTrashBtn', at + ': in the footer');
    assert.doesNotMatch(src, /_ootTrashInHeader/, at + ': never in the header');
    assert.doesNotMatch(src, />Delete[^<]*<\/span>/, at + ': no "Delete …" word on a button');
    assert.doesNotMatch(src, /class="onb-secondary ps-delete"|className = 'av-delete'/, at + ': not the old button');
    assert.doesNotMatch(src, new RegExp('button\\.' + s.cls + '\\{'), at + ': no styling of its own (the component\'s look only)');
  }
  // #gig-detail-modal is shared: its can goes in the footer of #gd-body, which every screen of the modal redraws.
  const gd = fnSrc(read('js/oot-app.js'), '_ootGdTrash');
  assert.match(gd, /_ootTrashInFoot\(body, _ootTrashBtn\(label, onClick, cls\)\)/);
  assert.match(gd, /getElementById\('gd-body'\)/);
  // P3: the Important date's can is in the footer under the Save icon (index.html), hidden until a saved date opens.
  const html = read('index.html'), row = html.match(/<div id="idate-action-row"[\s\S]*?<\/div>\n    <\/div>/)[0];
  assert.match(row, /<div class="oot-sheet-foot oot-trash-foot idate-foot"><button id="idate-delete-btn" class="oot-trash" hidden[^>]*aria-label="Delete custom date"/);
  assert.ok(row.indexOf('idate-save-btn') < row.indexOf('idate-delete-btn'), 'below Save');
  assert.doesNotMatch(html.match(/<div class="moh"><span class="mot" id="idate-title">[\s\S]*?<\/div>/)[0], /oot-trash/, 'not in the header');
  assert.doesNotMatch(read('css/oot-app.css'), /#idate-delete-btn\{/, 'no look of its own');
  // P8: the old gig form's "Delete event" pill is gone (a saved gig opens its read-only view, Delete in its ⋮).
  assert.doesNotMatch(fnSrc(read('js/oot-app.js'), 'openGigSheet'), /Delete event<\/span>/);
});

test('DEL5 rows and cards use the same can at 32 px; the chat picker\'s Delete is the glyph and its word; the question shows the same can', () => {
  const app = read('js/oot-app.js');
  // P5 Calendar day cards, P6 the chat selection bar, announcements and the r968 roster: oot-trash-sm.
  for (const [cls, what] of [["'cal-ev-trash oot-trash-sm'", 'day card'], ['class="oot-trash-sm"', 'chat selection'], ["'ann-delete oot-trash-sm'", 'announcement'], ["'mbr-trash oot-trash-sm'", 'roster']]) {
    assert.ok(app.includes(cls), what + ': the 32 px can');
  }
  assert.equal((app.match(/'ann-delete oot-trash-sm'/g) || []).length, 2, 'both announcement lists');
  assert.doesNotMatch(app, /<polyline points="3 6 5 6 21 6"><\/polyline><path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6"><\/path><path d="M10 11v6"><\/path><path d="M14 11v6"><\/path><\/svg>/, 'roster: no outline glyph');
  assert.doesNotMatch(app, /\b(trashBtn|tBtn)\.style\.display/, 'roster can shown with hidden (the look\'s display wins over style.display)');
  // P7: the picker row's Delete: the app's trash glyph and the word, red; no emoji.
  const pick = fnSrc(app, 'showEmojiPicker');
  assert.match(pick, /className = 'chat-msg-delete'/);
  assert.ok(pick.includes('<path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" fill="currentColor"/></svg><span>Delete</span>'));
  assert.doesNotMatch(pick, /&#128465;/);
  // P9: the Delete question's picture is the same glyph (index.html's first paint and appConfirm's destructive look).
  const GLYPH = 'M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z';
  assert.ok(app.includes("_ip.setAttribute('d', '" + GLYPH + "')"));
  assert.ok(read('index.html').includes('<path d="' + GLYPH + '" fill="#ff4757"/>'));
  assert.ok(!read('index.html').includes('M3 6h18v2H3V6z') && !app.includes('M3 6h18v2H3V6z'), 'the blocky bin is gone');
  // The size variant and the hidden rule ship with the component.
  const { head } = loadClose();
  const css = head.children.map((x) => x.textContent || '').join('\n');
  assert.match(css, /button\.oot-trash\.oot-trash-sm\{width:32px !important;height:32px !important/);
  assert.match(css, /button\.oot-trash\.oot-trash-sm::before\{inset:-6px !important;\}/, '44 px tap ring');
  assert.match(css, /button\.oot-trash\[hidden\]\{display:none !important;\}/);
});

test('DEL4 the gig offer sheet: Book it · Decline an equal centred pair, Decline solid grey; Change a link in the card; no All gig offers', () => {
  const src = read('js/oot-gig-offer-ui.js'), open = src.slice(src.indexOf('function openOffer('), src.indexOf('function owesMeOrAnswered('));
  assert.match(src, /button\.gof-book\{[^']*background:#06d6a0/);
  assert.match(open, /acts\.className = 'oot-acts gof-status-acts'/);
  assert.ok(open.indexOf('acts.appendChild(bk); acts.appendChild(dc);') > 0, 'Book it left, Decline right');
  assert.match(open, /dc\.className = 'gof-decline oot-btn-grey'/);
  assert.doesNotMatch(src, /button\.gof-decline\{/, 'no red on Decline (red is only for delete)');
  assert.match(src, /mc\.className = 'gof-mychange oot-link'; mc\.textContent = 'Change'/);
  assert.match(open, /call\('_ootTrashInFoot', box, del\)/);
  assert.doesNotMatch(open, /gof-all|All gig offers|openList/, 'GIG-OFFER-ALL-LINK-REMOVED: Calendar ⋮ → Gig offers has it');
  assert.doesNotMatch(src, /gof-quiet|width:100%;margin-top:12px;min-height:48px/, 'no full-width or quiet pills left');
  const { head } = loadClose();
  const css = head.children.map((x) => x.textContent || '').join('\n');
  assert.match(css, /\.oot-acts:not\(\.ps-actions\)\{[^}]*justify-content:center !important[^}]*gap:10px !important;width:290px !important/);
  assert.match(css, /\.oot-acts:not\(\.ps-actions\) > button\{[^}]*width:140px !important[^}]*height:44px !important/);
  assert.match(css, /\.oot-acts:not\(\.ps-actions\) > button:only-child\{width:290px !important/);
  assert.match(css, /\.oot-acts:not\(\.ps-actions\) > button\.oot-btn-grey\{background:#4f6688 !important[^}]*color:#ffffff !important/);
  assert.match(css, /body\.light \.oot-acts:not\(\.ps-actions\) > button\.oot-btn-grey\{background:#bfcbde !important[^}]*color:#0b1830 !important/);
});
