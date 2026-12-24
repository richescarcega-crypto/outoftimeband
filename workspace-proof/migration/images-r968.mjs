// r968's pictures → the band's own images (bands/{b}/media + mediaData), made with the app's own encoder.
//
// r968's logo, Home photos and member photos were files bundled with the app (logo.jpg, band_image_NN.png, the
// musicians' portraits), not band data. PHOTOS-PRIVATE (Dec 24): the pictures of the band's members are no longer in
// the repository; they are read from the private folder (band-images.mjs privateImagesDir: --images-dir,
// OOT_BAND_IMAGES_DIR or ~/oot-private/band-images). The logo stays a public app file. A private band shows only images stored in the band, so the migration stores
// them there, encoded exactly as the app's image editor would (js/oot-media.js prepareOriginal/renderSlot,
// run in headless Chromium — encoding needs a canvas). Asset ids are fixed (r968-logo, r968-home-09,
// r968-portrait-3), so a rerun overwrites the same images instead of adding copies.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { privateImagePath } from './band-images.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** r968's Home framing for photo n: { widthPct, xPx, yPct, yPx } after its renderer's own adjustments. */
export function r968HomePreset(n) {
  // The app code moved from index.html to js/oot-app.js (index split, Dec 21): read whichever holds it.
  const app = path.join(ROOT, 'js', 'oot-app.js');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8') + '\n' + (fs.existsSync(app) ? fs.readFileSync(app, 'utf8') : '');
  const defs = html.match(/var HOME_IMAGE_PRESENTATION_DEFAULTS = (\{[\s\S]*?\n\};)/);
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext('var HOME_IMAGE_PRESENTATION_DEFAULTS = ' + defs[1] + '\n' + fs.readFileSync(path.join(ROOT, 'oot_home_band_image.js'), 'utf8') +
    '\nthis.__p = _getHomeImagePresentation(' + Number(n) + ', "normal");', ctx);
  const p = ctx.__p.img;
  // _applyHomeImagePresentation: y + 3, capped at -51 (normal mode); width default 114%.
  let y = p.yPct === 0 ? 0 : (p.yPct || -55); y += 3; if (y > -51) y = -51;
  return { widthPct: p.widthPct || 114, xPx: p.xPx || 0, yPct: y, yPx: p.yPx || 0 };
}
/**
 * The part of photo n that r968 shows in a Home frame of Fw × Fh CSS px (normalised crop).
 * r968 draws the photo at widthPct of the frame, centred, moved x px and y% of its own height.
 */
export function r968HomeCrop(preset, Fw, Fh, iw, ih) {
  const W = preset.widthPct / 100 * Fw, H = W * ih / iw;
  const left = Fw / 2 - W / 2 + preset.xPx, top = Fh / 2 + preset.yPct / 100 * H + preset.yPx;
  const c = { x: -left / W, y: -top / H, w: Fw / W, h: Fh / H };
  // Whatever falls outside the photo is the frame's background in r968: keep the crop on the photo.
  const x0 = Math.max(0, c.x), y0 = Math.max(0, c.y), x1 = Math.min(1, c.x + c.w), y1 = Math.min(1, c.y + c.h);
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, aspect: ((x1 - x0) * iw) / ((y1 - y0) * ih) };
}

/**
 * Encode r968's images. Returns { images: { logo, home, portraits:{n:assetId} }, mediaDocs: [{ path, data }] }.
 * opts: { members: [{id, photo}], homeIndex (r968's Home photo number), homeFrame: {w, h}, ownerId, at,
 *         imagesDir (where the band's private pictures are; default band-images.mjs privateImagesDir) }
 */
export async function encodeR968Images(opts) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<!doctype html><title>encoder</title>');
    await page.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'js', 'oot-media.js'), 'utf8') });
    // The logo is an app file; every other picture is one of the band's private pictures (never from the repository).
    const fileOf = (f) => f === 'logo.jpg' ? path.join(ROOT, f) : privateImagePath(f, opts.imagesDir);
    const dataUrl = (f) => 'data:' + (/\.png$/i.test(f) ? 'image/png' : 'image/jpeg') + ';base64,' + fs.readFileSync(fileOf(f)).toString('base64');
    // Tool-side encoding (not a customer step): the page only runs OOT_MEDIA's pure canvas functions.
    const encode = (file, slots) => page.evaluate(async ({ src, slots }) => {
      const M = window.OOT_MEDIA, img = await M.loadImage(src);
      const orig = M.prepareOriginal(img), out = { orig, parts: M.splitParts(orig.dataUrl), slots: {} };
      for (const [slot, crop] of Object.entries(slots)) {
        const c = crop === 'default' ? M.defaultCrop(M.SLOTS[slot].aspect, img.naturalWidth, img.naturalHeight) : crop;
        out.slots[slot] = M.renderSlot(img, slot, c, orig.hasAlpha);
      }
      out.nw = img.naturalWidth; out.nh = img.naturalHeight;
      return out;
    }, { src: dataUrl(file), slots });
    const mediaDocs = [], at = Number(opts.at) || 0, me = String(opts.ownerId);
    const store = (assetId, kind, r, credit) => {
      const crops = {}, renditions = {};
      for (const [slot, s] of Object.entries(r.slots)) {
        const docId = assetId + '__' + slot + '_1';
        crops[slot] = s.crop; renditions[slot] = docId;
        mediaDocs.push({ path: 'mediaData/' + docId, data: { assetId, part: 0, data: s.dataUrl, mime: s.dataUrl.slice(5, s.dataUrl.indexOf(';')), createdBy: me } });
      }
      r.parts.forEach((part, i) => mediaDocs.push({ path: 'mediaData/' + assetId + '__orig__' + i, data: { assetId, part: i, data: part, mime: r.orig.mime, createdBy: me } }));
      mediaDocs.push({ path: 'media/' + assetId, data: { kind, mime: r.orig.mime, width: r.orig.width, height: r.orig.height, hasAlpha: r.orig.hasAlpha, uploadedBy: me, createdAt: at,
        rights: true, credit, source: 'upload', parts: r.parts.length, crops, renditions, updatedBy: me, updatedAt: at } });
    };
    const images = { portraits: {} };
    // Logo: whole image, unframed (Home fits r968's round logo edge to edge on its own).
    const whole = { x: 0, y: 0, w: 1, h: 1, zoom: 1, shape: 'original' };
    const logo = await encode('logo.jpg', { logo: whole, icon: whole });
    store('r968-logo', 'logo', logo, 'Out of Time original logo (r968)'); images.logo = 'r968-logo';
    // Home photo: the part r968 shows on Home, in r968's frame shape.
    const n = Number(opts.homeIndex) || 9, file = 'band_image_' + String(n).padStart(2, '0') + '.png';
    const probe = await page.evaluate(async (src) => { const i = await window.OOT_MEDIA.loadImage(src); return [i.naturalWidth, i.naturalHeight]; }, dataUrl(file));
    // Measured on r968's screen when given (exact); else worked out from r968's preset for that photo.
    const crop = opts.homeCrop || r968HomeCrop(r968HomePreset(n), opts.homeFrame.w, opts.homeFrame.h, probe[0], probe[1]);
    const home = await encode(file, { home: crop });
    const homeId = 'r968-home-' + String(n).padStart(2, '0');
    store(homeId, 'photo', home, 'Out of Time Home photo ' + n + ' (r968)'); images.home = homeId; images.homeCrop = crop;
    for (const m of opts.members) {
      if (!m.photo) continue;
      const r = await encode(m.photo, { portrait: 'default' });
      store('r968-portrait-' + m.id, 'portrait', r, m.photo + ' (r968)'); images.portraits[String(m.id)] = 'r968-portrait-' + m.id;
    }
    return { images, mediaDocs };
  } finally { await browser.close(); }
}

/**
 * The app's own image encoder (js/oot-media.js in headless Chromium), for tools that store pictures in a band.
 * encode(file path, { slot: crop|'default' }) → { orig, parts, slots: { slot: { dataUrl, crop } }, nw, nh }. close() when done.
 */
export async function openImageEncoder() {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.setContent('<!doctype html><title>encoder</title>');
  await page.addScriptTag({ content: fs.readFileSync(path.join(ROOT, 'js', 'oot-media.js'), 'utf8') });
  const encode = (file, slots) => page.evaluate(async ({ src, slots }) => {
    const M = window.OOT_MEDIA, img = await M.loadImage(src);
    const orig = M.prepareOriginal(img), out = { orig, parts: M.splitParts(orig.dataUrl), slots: {} };
    for (const [slot, crop] of Object.entries(slots)) {
      const c = crop === 'default' ? M.defaultCrop(M.SLOTS[slot].aspect, img.naturalWidth, img.naturalHeight) : crop;
      out.slots[slot] = M.renderSlot(img, slot, c, orig.hasAlpha);
    }
    out.nw = img.naturalWidth; out.nh = img.naturalHeight;
    return out;
  }, { src: 'data:' + (/\.png$/i.test(file) ? 'image/png' : 'image/jpeg') + ';base64,' + fs.readFileSync(file).toString('base64'), slots });
  return { encode, close: () => browser.close() };
}
/** The band's media documents for one encoded picture (the same shape the app's image editor saves). */
export function mediaDocsFor(assetId, kind, r, { by, at, credit }) {
  const docs = [], crops = {}, renditions = {};
  for (const [slot, s] of Object.entries(r.slots)) {
    const docId = assetId + '__' + slot + '_1';
    crops[slot] = s.crop; renditions[slot] = docId;
    docs.push({ path: 'mediaData/' + docId, data: { assetId, part: 0, data: s.dataUrl, mime: s.dataUrl.slice(5, s.dataUrl.indexOf(';')), createdBy: by } });
  }
  r.parts.forEach((part, i) => docs.push({ path: 'mediaData/' + assetId + '__orig__' + i, data: { assetId, part: i, data: part, mime: r.orig.mime, createdBy: by } }));
  docs.push({ path: 'media/' + assetId, data: { kind, mime: r.orig.mime, width: r.orig.width, height: r.orig.height, hasAlpha: r.orig.hasAlpha, uploadedBy: by, createdAt: at,
    rights: true, credit, source: 'upload', parts: r.parts.length, crops, renditions, updatedBy: by, updatedAt: at } });
  return docs;
}

/** A saved r968 flyer for the representative records: r968's story template with the gig's details on it. */
export async function makeR968Flyer({ venue, date, time, imagesDir }) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const src = 'data:image/png;base64,' + fs.readFileSync(privateImagePath('oot_flyer_story_01_r513.png', imagesDir)).toString('base64');   // PHOTOS-PRIVATE: the band's poster art, from the private folder
    return await page.evaluate(async ({ src, venue, date, time }) => {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
      const c = document.createElement('canvas'); c.width = 1080; c.height = 1920; const x = c.getContext('2d');
      x.drawImage(img, 0, 0, 1080, 1920);
      x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 1380, 1080, 380);
      x.fillStyle = '#f5c518'; x.textAlign = 'center'; x.font = 'bold 92px sans-serif'; x.fillText(venue.toUpperCase(), 540, 1500);
      x.fillStyle = '#fff'; x.font = 'bold 64px sans-serif'; x.fillText(date, 540, 1610); x.fillText(time, 540, 1700);
      return c.toDataURL('image/jpeg', 0.82);
    }, { src, venue, date, time });
  } finally { await browser.close(); }
}
