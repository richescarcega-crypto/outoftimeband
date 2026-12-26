// DELETE-CONSISTENCY (the bandleader, Dec 26: "There should always be a delete button: a trash can… sometimes it says
// Delete, sometimes it's a red trash can, sometimes both"). The one delete control on a sheet or detail screen is the
// round red trash can (js/oot-close.js: _ootTrashBtn → button.oot-trash), in the sheet's header left of the ×; the
// standard and the inventory: docs/audit/2026-11-29-app-audit/DELETE-CONTROLS.md.
//
// This file checks the component itself (run in a small stand-in document, no browser) and that every sheet already
// moved to the standard (SHEETS) draws its delete with it, and no longer as a word or a pill. The browser story
// browser/gigofferdelete.browser.test.mjs checks the drawn gig offer sheet: the trash can in the header, just before
// the ×, labelled "Delete gig offer", and Book it the one solid button.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

/** Sheets on the standard: the file, and the label its trash can carries. Add a sheet here when it moves over. */
const SHEETS = [
  { file: 'js/oot-gig-offer-ui.js', label: 'Delete gig offer', cls: 'gof-delete' }
];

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
    appendChild(c) { c.parentElement = this; this.children.push(c); return c; },
    insertBefore(c, ref) { c.parentElement = this; const i = ref ? this.children.indexOf(ref) : -1; if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; },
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
  for (const k of ['_ootTrashBtn', '_ootTrashify', '_ootTrashInHeader', '_ootTrashSvg']) assert.ok(window[k], k + ' is exported');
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

test('DEL2 in a sheet\'s header the trash can sits just left of the ×', () => {
  const { window } = loadClose();
  const box = el('div'), head = box.appendChild(el('div')), title = head.appendChild(el('div'));
  const x = head.appendChild(el('button')); x.setAttribute('aria-label', 'Close');
  box.appendChild(el('div'));
  const b = window._ootTrashBtn('Delete gig offer', null, 'gof-delete');
  window._ootTrashInHeader(box, b);
  assert.equal(b.parentElement, head);
  assert.equal(head.children.indexOf(b), head.children.indexOf(x) - 1, 'immediately before the ×');
  assert.equal(head.children[0], title);
});

test('DEL3 every sheet on the standard draws its delete with the component, never as a word or a pill', () => {
  for (const s of SHEETS) {
    const src = read(s.file);
    assert.ok(src.includes("call('_ootTrashBtn', '" + s.label + "'") || src.includes("_ootTrashBtn('" + s.label + "'"), s.file + ': ' + s.label + ' is the trash can');
    assert.ok(src.includes('_ootTrashInHeader'), s.file + ': in the header');
    assert.doesNotMatch(src, />Delete[^<]*<\/span>/, s.file + ': no "Delete …" word on a button');
    assert.doesNotMatch(src, new RegExp('button\\.' + s.cls + '\\{'), s.file + ': no styling of its own (the component\'s look only)');
  }
});

test('DEL4 the gig offer sheet: Book it is the one solid button; Decline, Change my answer and All gig offers are quiet', () => {
  const src = read('js/oot-gig-offer-ui.js');
  assert.match(src, /button\.gof-book\{[^']*background:#06d6a0/);
  for (const c of ['gof-decline gof-quiet', 'gof-mychange gof-quiet', 'gof-all gof-quiet']) assert.ok(src.includes(c), c);
  assert.match(src, /button\.gof-quiet\{[^']*background:transparent !important/);
});
