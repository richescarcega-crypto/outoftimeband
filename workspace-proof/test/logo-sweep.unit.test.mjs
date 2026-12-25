// LOGO-SWEEP (the bandleader, Dec 25: "make sure the old logo's been replaced throughout"). The app's own logo is the
// GigLine pack (docs/audit/2026-11-29-app-audit/GigLine-logos, the Dec 25 artwork). This fails when:
//   - any file in the repository is byte-for-byte one of the app's earlier logos or icons (every past version of the
//     icon, brand and staging-icon files, by SHA-256), so an old copy can't come back under any name;
//   - the icons and brand pictures the app serves stop being the pack's own files;
//   - a place that shows the app's logo (tab icon, iPhone icon, install manifest, opening screen, sign-in and invite
//     card, Home ⋮ header, Help, beta page and its link preview, credits page) points at anything else, such as Out of
//     Time's art (Logo.png, Logo-display.png, logo.jpg, icon.png), which stays only as that band's own art (OOT_BAND_IDS);
//   - the retired script that drew the icons from Out of Time's round logo comes back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(ROOT, f))).digest('hex');
const PACK = 'docs/audit/2026-11-29-app-audit/GigLine-logos/';

// Every earlier version of the app's logo files (git history before the Dec 25 artwork): SHA-256 and where it was.
// Includes the round Out of Time logo and band photo icons the home screen used before the GigLine logo (Dec 5-15).
const OLD = [
  ['0abcdb96c264d61647b5ea96ac100b2cdcde3c523c1ae8b1f5c4cf7f3370dffb', 'brand/GigLine-wordmark-gold-shadow.png@338d12c'],
  ['0b1a494b43408481f6da02e5b36b26cc978b04600d00d06bda21fef677074efb', 'staging/icon-staging.png@338d12c'],
  ['12651b9243f734ce97e7e1d77a04882e6d74fb3f4e180568d5d5fe7d0ddc57c1', 'icon-512.png@bd72689'],
  ['179a9c019f8c93bea7844b165460aba27a01d11272e9b0fb2a0d8cc713555c7f', 'apple-touch-icon.png@338d12c'],
  ['294aed59a3371b26667000c069bd110eb36dbeabb56c696b10c66b662d618c9d', 'icon-192.png@bd72689'],
  ['329c2fc7035483cee12c5e442700439b541953e33f237e12ec9708bc0ffdb263', 'brand/GigLine-stacked-gold.png@338d12c'],
  ['3786d9f12969bce147b5db1ae50f39a6c555917ae6eb985ab0188e02fa6dac14', 'staging/icon-staging-192.png@338d12c'],
  ['5ac3912e0ff5c6809dcd93953d04aa03f7403526392b1134dc5bce022fdc6659', 'staging/icon-staging-192.png@6bcf427'],
  ['5f1daac8f9f761db628538fb52c78699db9596453a47f308ea1b64c283c016cb', 'icon-192.png@de851d7'],
  ['5f83e05a74a6156d6731ae637b295dc41e2b303d66e7b9de1b197e61dc00a804', 'apple-touch-icon.png@de851d7'],
  ['62dceb31a046afed71f49e596587bc190efe20d24ea461c4e3b93e1e5d36b917', 'apple-touch-icon.png@e744d7a'],
  ['64a8618b6ec9f66e0e8b4ca3673fc689f35078a8b9c24175f58240e694200792', 'staging/icon-staging.png@77ffe06'],
  ['6939e030397e009a3d31514d050c0011d7475b00781eb96cb4624d9b5174f1a2', 'icon-512.png@3937e08'],
  ['745e534c5eb77a8a544fa3e1645e65078b237094490c023e07c6530032520a1f', 'staging/icon-staging.png@6bcf427'],
  ['74a83eb625f8dc425894b9b6cd55fc8a90db335bd8af5f71c07ec2b9431f7fc7', 'icon-512.png@a528941'],
  ['7544fc964bc3c6712cd7e6e88cb6378295a2b2b412fded0a035bc7b41f38d1ea', 'staging/icon-staging-192.png@89ae7ca'],
  ['7bd499f942788e542c589fd5e9c4d0da096b80b84a12c6e9dff9d4fc565ed764', 'icon-192.png@e744d7a'],
  ['81472f04eef9f25c33059d34ec397129295f4fb62d01c135d6a172bde4f77fce', 'icon-192.png@338d12c'],
  ['861637015ef34b125f57e88e78d9065c836c1b97a067ee1420fa7c45d4355acd', 'apple-touch-icon.png@3937e08'],
  ['942410b2f8573a6260556db72af2f3c17c9b39c218a97beacfb61807987f69e1', 'icon-512.png@338d12c'],
  ['a0917b2fbc475eb190af6333f17e2156b325524a334da87feb6630ad586d47e9', 'apple-touch-icon.png@a528941'],
  ['a223fee1f38b269116b5ad22677783c3eb23445c7783886e349a8c9ed8af60b4', 'icon-maskable-512.png@e744d7a'],
  ['a7aaff551fbce1584b4f9331ded875baf9805783762d8b16af4bd6a4952e743f', 'icon-maskable-512.png@de851d7'],
  ['aa9bd092b2f269d20136fd84614af3b80367cb119536b0923ae9c5eb3bfac458', 'icon-maskable-512.png@a528941'],
  ['ba957ca2f94579800911201b645f8f161bc3e988e4a1e1bb1b006dc1984f2b0f', 'brand/GigLine-stacked-gold-480.png@89ae7ca'],
  ['c2ded9549cc865d9a9359cca206cddfb09a557c285365ff3e6dae00c22d56efd', 'apple-touch-icon.png@bd72689'],
  ['c3a5a29df6ef1742d684b7b5e50141b10b1fa2b392eddd499b4fbb0b0b043af3', 'icon-maskable-512.png@bd72689'],
  ['c74287a9be220d917f8c3228e3de793459c2f199dc3e816a944cd222c401f911', 'icon-maskable-512.png@338d12c'],
  ['c82a6cfbcc001eaa031560307ea3a230b1b3961bbcaa9a5964e5f189f30cd161', 'icon-192.png@a528941'],
  ['d56b8b01e68ae344963cc69493a40d4843ee2bd731b13c532cc281d5dd8d627f', 'brand/GigLine-stacked-gold-480.png@fb62229'],
  ['d7764d9f2f405a12ebac74610dbee7960d1a53fead8b1fe322b0f21c334f341f', 'brand/GigLine-stacked-gold-480.png@338d12c'],
  ['d9aa342ab9effc153de874e95e4b9d0b0d5767517190a7d2fae9792400ea1849', 'staging/icon-staging-192.png@77ffe06'],
  ['dafdd091be6d77ce88e1144a7884939ecdff5bdb1f7f5d535cf627997f605532', 'icon-512.png@e744d7a'],
  ['dc30e4d04ff539afb05652b066bde6d5e47160e9268392ad5bd5367a98b2cff5', 'icon-maskable-512.png@3937e08'],
  ['ef034763b54f1f913b6afd925e739f0138431e129f0ad04cf8bd183064532c11', 'brand/GigLine-stacked-gold.png@89ae7ca'],
  ['f22924075cca0503687af6a45a5b909bbca7114fa5f231a0953b00aa58d22339', 'icon-192.png@3937e08'],
  ['f22eeaea5816165c0802b59fa73c4786b3c086f40a630793f848e091e65f1c84', 'brand/GigLine-stacked-gold.png@bd72689'],
  ['facc592a52aea1a329fbc29dcf4f67af36cadae500d2e3e5e048ee7a9b01255e', 'icon-512.png@de851d7'],
  ['fc2615117f43a8108c671ec245b5801e5acca7ee1647cc946206b5b37ce55ddc', 'staging/icon-staging.png@89ae7ca'],
];

test('LS-U1 no file in the repository is one of the app\'s earlier logos or icons', () => {
  const old = new Map(OLD);
  assert.equal(old.size, OLD.length);
  const files = execFileSync('git', ['-C', ROOT, 'ls-files', '-z'], { encoding: 'utf8' }).split('\0')
    .filter((f) => /\.(png|jpe?g|webp|gif|ico|svg)$/i.test(f) && fs.existsSync(path.join(ROOT, f)));
  assert.ok(files.length > 100, 'the repository\'s pictures were read (' + files.length + ')');
  const hits = files.filter((f) => old.has(sha(f))).map((f) => f + ' = the old ' + old.get(sha(f)));
  assert.deepEqual(hits, [], 'old app logo files: replace them with the pack\'s (' + PACK + ')');
});

test('LS-U2 the icons and logo pictures the app serves are the GigLine pack\'s own files', () => {
  const same = {
    'icon-192.png': 'app-icons/icon-192.png', 'icon-512.png': 'app-icons/icon-512.png',
    'icon-maskable-512.png': 'app-icons/icon-maskable-512.png', 'apple-touch-icon.png': 'app-icons/apple-touch-icon.png',
    'staging/icon-staging.png': 'app-icons/icon-test-app.png',
    'brand/GigLine-stacked-gold.png': 'GigLine/GigLine-logo-2000.png', 'brand/GigLine-stacked-gold-480.png': 'GigLine/GigLine-logo-480.png',
    'brand/GigLine-wordmark-gold-shadow.png': 'GigLine/GigLine-word-gold-shadow.png'
  };
  for (const [served, pack] of Object.entries(same)) assert.equal(sha(served), sha(PACK + pack), served + ' is not the pack\'s ' + pack);
  const m = JSON.parse(read('manifest.json'));
  assert.deepEqual(m.icons.map((i) => i.src), ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']);
});

test('LS-U3 every place that shows the app\'s logo points at the pack, never at Out of Time\'s art', () => {
  const OOT_ART = /(^|[\/"'(])(Logo\.png|Logo-display\.png|logo\.jpg|icon\.png)/;
  const must = [
    ['index.html', '<link rel="icon" type="image/png" href="icon-192.png">'],
    ['index.html', '<link rel="apple-touch-icon" href="apple-touch-icon.png">'],
    ['index.html', 'class="sp-gl" alt="" src="brand/GigLine-stacked-gold-480.png"'],            // the opening screen
    ['js/oot-app.js', '\'" src="brand/GigLine-stacked-gold-480.png" alt="\' + _ootOnbEsc(OOT_BRAND.name)'],   // welcome, sign-in, invite cards
    ['js/oot-app.js', '<img src="icon-192.png" alt="" width="56" height="56"><span class="hm-glword"'],     // Home ⋮ header
    ['css/oot-accounts.css', 'url(../brand/GigLine-wordmark-gold-shadow.png)'],
    ['js/oot-help.js', '<img class="hlp-gl" src="brand/GigLine-stacked-gold-480.png"'],
    ['beta.html', '<meta property="og:image" content="brand/GigLine-stacked-gold-480.png">'],
    ['beta.html', '<link rel="icon" type="image/png" href="icon-192.png">'],
    ['beta.html', '<img class="logo" src="brand/GigLine-stacked-gold-480.png" alt="GigLine">'],
    ['credits.html', '<link rel="icon" type="image/png" href="icon-192.png">']
  ];
  for (const [f, s] of must) assert.ok(read(f).includes(s), f + ' no longer has: ' + s);
  // Icons, link previews and install icons in every served page never name Out of Time's art.
  for (const f of ['index.html', 'beta.html', 'credits.html']) {
    const tags = read(f).match(/<(link|meta)\b[^>]*(icon|og:image|twitter:image)[^>]*>/gi) || [];
    for (const t of tags) assert.ok(!OOT_ART.test(t), f + ': ' + t);
  }
  assert.ok(!OOT_ART.test(read('manifest.json')), 'manifest.json names Out of Time\'s art');
  // The phone alert's picture (staging/push-worker): the app's own icon.
  assert.match(read('staging/push-worker/worker.mjs'), /chrome_web_icon: alertIcon\(ctx\.appBase\)/);
});

test('LS-U4 the retired icon script (icons drawn from Out of Time\'s round logo) stays retired', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'production/app-icon/make-icons.py')));
  const scripts = execFileSync('git', ['-C', ROOT, 'ls-files', '-z', '--', '*.py', '*.mjs', '*.js'], { encoding: 'utf8' }).split('\0').filter(Boolean)
    .filter((f) => !/^(js|css|tutorials|tutorials-review)\//.test(f) && !/node_modules/.test(f) && fs.existsSync(path.join(ROOT, f)));
  const writers = scripts.filter((f) => { const t = read(f); return /icon-maskable-512\.png/.test(t) && /['"]Logo\.png['"]/.test(t) && /\.save\(|writeFileSync/.test(t); });
  assert.deepEqual(writers, [], 'a script makes the app icons from Out of Time\'s logo');
});
