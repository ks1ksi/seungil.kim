import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { Script } from 'node:vm';
import { render } from './document.mjs';
import { runtime, scripts, versioned } from './build.mjs';
import { skies } from '../source/scene/sky.js';
const text = (n) => readFileSync('dist/' + n, 'utf8');
const files = runtime();
for (const [name, body] of files)
  assert(text(name) === body, name + ' is out of date. Run npm run build');
const html = text('index.html');
assert(
  html === render(false, files),
  'Generated dist/index.html is out of date. Run node tools/page.mjs'
);
assert(html.includes('property="og:image" content="https://seungil.kim/assets/orbit.jpg"'));
const style = html.match(/<style>([\s\S]+?)<\/style>/)[1];
assert(html.includes('<p><span></span>Software Engineer</p>'));
assert(!/backend engineer/i.test(html));
assert.equal((html.match(/src="data:image\/webp;base64,/g) || []).length, 1);
for (const key of ['ember', 'pelagos', 'vesper']) {
  const data = readFileSync('source/preview/' + key + '.webp', 'base64');
  assert(files.get('scene.js').includes('data:image/webp;base64,' + data));
  assert(!html.includes(data));
}
assert(!html.includes('measurements'));
const file = (path) => assert(statSync('dist/' + path).size > 0, path);
function cached(path) {
  const name = path.split('?')[0];
  file(name);
  assert.equal(path, versioned(name, files), 'Outdated URL for ' + name);
}
const targets = Array.from(html.matchAll(/<a[^>]* href="([^"]+)"/g), (m) => m[1]);
assert.equal(targets.length, 7);
assert.equal(new Set(targets).size, 7);
assert.equal(targets[0], './');
for (const a of targets.slice(1, -1)) assert.equal(new URL(a).protocol, 'https:');
assert.equal(new URL(targets.at(-1)).protocol, 'mailto:');
const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)[1];
assert.equal(canonical, 'https://seungil.kim/');
assert(html.includes('<meta property="og:url" content="' + canonical + '">'));
const profile = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
assert.equal(profile['@context'], 'https://schema.org');
assert.equal(profile['@type'], 'ProfilePage');
assert.equal(profile.url, canonical);
assert.equal(profile.mainEntity['@type'], 'Person');
assert.equal(profile.mainEntity.url, canonical);
assert(html.includes('<h1>' + profile.mainEntity.name + '<span>.</span></h1>'));
assert(html.includes('<p><span></span>' + profile.mainEntity.jobTitle + '</p>'));
assert.deepEqual(profile.mainEntity.sameAs, targets.slice(1, -1));
assert.equal(text('robots.txt').trim(), 'Sitemap: ' + canonical + 'sitemap.xml');
assert.deepEqual([...text('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]), [canonical]);
console.log(targets);
for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (m[1].startsWith('data:'))
    assert.equal(Buffer.from(m[1].split(',')[1], 'base64').toString('ascii', 8, 12), 'WEBP');
  else if (!targets.includes(m[1]) && m[1] !== 'https://seungil.kim/') cached(m[1]);
}
const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
assert.equal(ids.length, new Set(ids).size);
for (const ref of html.matchAll(/aria-(?:controls|labelledby|describedby)="([^"]+)"/g)) {
  for (const id of ref[1].split(/\s+/)) assert(ids.includes(id), 'Invalid ARIA reference #' + id);
}
const offline = render(true, files);
assert(!offline.includes('srcset='));
const sets = [...html.matchAll(/srcset="([^"]+)"/g)];
assert.equal(sets.length, 4);
for (const [, sources] of sets) {
  const candidates = sources.split(', ').map((item) => item.split(' '));
  assert.deepEqual(candidates.map(([, width]) => width), ['88w', '160w']);
  for (const [path] of candidates) cached(path);
}
for (const [sky, width, height] of [[skies.phoneAvif, 960, 1440], [skies.compactAvif, 864, 1296]]) {
  const avif = readFileSync('dist/' + sky);
  assert.equal(avif.toString('ascii', 4, 12), 'ftypavif');
  const extent = avif.indexOf('ispe');
  assert(extent > 0, sky + ' must declare image dimensions');
  assert.equal(avif.readUInt32BE(extent + 8), width);
  assert.equal(avif.readUInt32BE(extent + 12), height);
}
const preload = html.match(/<script>([\s\S]+?)<\/script>/)[1];
assert(Buffer.byteLength(preload) < 1200);
new Script(preload, { filename: 'preload.js' });
for (const path of Object.values(skies)) assert(preload.includes(versioned(path, files)));
assert(!offline.includes(preload));
const embeddedIds = Array.from(offline.matchAll(/<script [^>]*id="([^"]+)"/g), (m) => m[1]);
assert(embeddedIds.includes('orbit-shader') && embeddedIds.includes('orbit-worker'));
assert(!/<script [^>]*src=/.test(offline));
for (const js of scripts) {
  assert(html.includes('<script defer src="' + versioned(js, files) + '"></script>'));
  assert(embeddedIds.includes('app-' + js));
}
for (const js of [...scripts, 'software.js']) {
  new Script(text(js), { filename: js });
}
for (const file of readdirSync('source', { recursive: true }).filter((f) => f.endsWith('.js'))) {
  const source = readFileSync('source/' + file, 'utf8');
  for (const ref of source.matchAll(/(?:\$|getElementById)\(['"]([^'"]+)['"]\)/g)) {
    assert(ids.includes(ref[1]) || embeddedIds.includes(ref[1]), file + ' references unknown #' + ref[1]);
  }
}
for (const m of style.matchAll(/url\(([^)]+)\)/g)) if (!m[1].startsWith('data:')) cached(m[1]);
function dimensions(name, dir = 'hd/') {
  const b = readFileSync('dist/assets/' + dir + name + '.webp');
  assert.equal(b.toString('ascii', 8, 12), 'WEBP');
  switch (b.toString('ascii', 12, 16)) {
    case 'VP8X':
      return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    case 'VP8 ':
      return [b.readUInt16LE(26) & 16383, b.readUInt16LE(28) & 16383];
    case 'VP8L': {
      const packed = b.readUInt32LE(21);
      return [1 + (packed & 16383), 1 + ((packed >>> 14) & 16383)];
    }
    default:
      throw Error('Unknown WebP header for ' + name);
  }
}
const worlds = { caelum: [1740, 1083], ember: [1230, 1230], pelagos: [1230, 1230], vesper: [1740, 1114] };
for (const [name, coverSize] of Object.entries(worlds)) {
  assert.deepEqual(dimensions(name), [2048, 1024]);
  assert.deepEqual(dimensions(name, 'small/'), [1024, 512]);
  assert.deepEqual(dimensions(name, 'detail/'), [4096, 2048]);
  assert.deepEqual(dimensions(name + '-cover'), coverSize);
  const width = coverSize[0] === 1740 ? 1000 : 640;
  assert.deepEqual(dimensions(name + '-cover', 'small/'), [width, Math.round(width * coverSize[1] / coverSize[0])]);
  assert.deepEqual(dimensions(name + '-thumb'), [160, 160]);
  assert.deepEqual(dimensions(name + '-thumb', 'small/'), [88, 88]);
  assert(html.includes('data-world="' + name + '"'));
}
assert.deepEqual(dimensions('deep-sky'), [2880, 1800]);
assert.deepEqual(dimensions('satellite'), [240, 240]);
for (const [key, dims] of Object.entries({
  'sky-phone': [960, 1440],
  'sky-portrait': [1152, 1440],
  'sky-medium': [1600, 1000],
  'sky-lite': [800, 500],
  rings: [2048, 8],
})) {
  assert.deepEqual(dimensions(key, ''), dims);
}
assert(/var\(--sky-image,\s*none\)/.test(style));
assert(style.includes('url(data:image/webp;base64,'));

for (const f of ['assets/orbit.jpg', 'assets/rings.webp', 'planet.frag']) file(f);
console.log('Scripts, IDs, link targets, previews and original texture resolutions OK.');
const common = [
  'index.html',
  ...scripts,
  'mark.svg',
  'favicon.svg',
  'assets/hd/satellite.webp',
  ...['DMMono_400Regular', 'DMSans_400Regular', 'DMSans_700Bold'].map((s) => 'fonts/' + s + '.woff2'),
];
const thumbs = (dir) => Object.keys(worlds).map((s) => 'assets/' + dir + '/' + s + '-thumb.webp');
const full = [...common, ...thumbs('hd')];
const mobile = [...common, ...thumbs('small')];
const maps = ['assets/rings.webp', 'assets/hd/caelum.webp'];
const size = (paths) => paths.reduce((n, p) => n + statSync('dist/' + p).size, 0);
const shellBytes = size(['index.html']);
// File totals before HTTP compression. Use typical desktop and portrait
// loads. A 4K detail map is intentionally outside the first-page budget.
const sizes = {
  shellBytes,
  webgl: size([...full, ...maps, 'assets/hd/deep-sky.webp', 'planet.frag']),
  portrait: size([...full, ...maps, 'assets/sky-portrait.webp', 'planet.frag']),
  phone: size([...mobile, 'assets/rings.webp', 'assets/small/caelum.webp', skies.phoneAvif, 'planet.frag']),
  phoneWebp: size([...full, 'assets/rings.webp', 'assets/small/caelum.webp', skies.phone, 'planet.frag']),
  phoneSoftware: size([
    ...mobile,
    'assets/rings.webp',
    'assets/small/caelum.webp',
    skies.compactAvif,
    'software.js',
    'assets/small/caelum-cover.webp',
  ]),
  saveData: size([...full, 'assets/sky-lite.webp']),
  software: size([
    ...full,
    'assets/rings.webp',
    'assets/small/caelum.webp',
    'assets/hd/deep-sky.webp',
    'software.js',
    'assets/hd/caelum-cover.webp',
  ]),
};
const budgets = {
  shellBytes: 74000,
  webgl: 1200000,
  portrait: 880000,
  phone: 405000,
  phoneWebp: 455000,
  phoneSoftware: 555000,
  saveData: 260000,
  software: 1300000,
};
for (const [key, max] of Object.entries(budgets)) {
  assert(sizes[key] <= max, key + ' needs ' + sizes[key] + ' bytes (budget ' + max + ')');
}
console.log('Initial resource file sizes in bytes', sizes);
