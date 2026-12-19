// Both exports use the same HTML and compiled scripts.
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';
import { scripts, runtime, skyPreload, stylesheet, versioned } from './build.mjs';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(path, 'utf8');
const uri = (path, mime) => 'data:' + mime + ';base64,' + readFileSync(path).toString('base64');
const mime = { webp: 'image/webp', svg: 'image/svg+xml', woff2: 'font/woff2' };
function inline(path) {
  const type = mime[path.split('.').at(-1)];
  assert(type, 'Unknown asset ' + path);
  return uri('dist/' + path, type);
}

function bundle(worlds, files) {
  const resources = ['assets/hd/deep-sky.webp', 'assets/rings.webp'];
  for (const name of worlds) {
    resources.push('assets/detail/' + name + '.webp');
    for (const suffix of ['', '-cover']) resources.push('assets/hd/' + name + suffix + '.webp');
  }
  const tags = [];
  function embed(id, body, type = 'text/plain') {
    assert(!/<\/script/i.test(body), id + ' contains a script end tag');
    tags.push('<script type="' + type + '" id="' + id + '">' + body + '</script>');
  }
  embed('orbit-shader', files.get('planet.frag'), 'x-shader/x-fragment');
  embed('orbit-worker', files.get('software.js'));
  for (const key of resources) embed('asset:' + key, inline(key));
  for (const name of ['sans', 'mono'])
    embed('license-' + name, read('dist/fonts/dm-' + name + '-license.txt'));
  for (const name of scripts) {
    const code = files.get(name);
    new Script(code, { filename: name });
    embed('app-' + name, code, 'text/javascript');
  }
  return tags.join('\n');
}

export function render(offline = false, files = runtime()) {
  let html = read('source/index.html');
  let css = read('source/style.css');
  const worlds = Array.from(html.matchAll(/data-world="([a-z]+)"/g), (m) => m[1]);
  const planets = [...new Set(worlds)];
  assert.equal(planets.length, 4);
  if (offline) {
    css = css.replace(/url\(((?:fonts|assets)\/[^)]+)\)/g, (_, path) => 'url(' + inline(path) + ')');
    html = html
      .replace('url(assets/sky-medium.webp)', () => 'url(' + inline('assets/sky-medium.webp') + ')')
      .replace(/<link\b[^>]*rel="preload"[^>]*>/g, '')
      .replace(
        /(src|href)="((?:assets\/[^"]+|[\w-]+\.svg))"/g,
        (_, attr, path) => attr + '="' + inline(path) + '"'
      )
      .replace('href="./"', 'href="#shell"');
  }
  const slots = {
    PRELOAD: offline ? '' : '<script>' + skyPreload(files) + '</script>',
    STYLE:
      '<style>' +
      stylesheet(css.replace('@preview(sky)', uri('source/preview/sky.webp', 'image/webp'))) +
      '</style>',
    SCRIPTS: offline
      ? ''
      : scripts.map((file) => '<script defer src="' + file + '"></script>').join('\n  '),
    EMBED: offline ? bundle(planets, files) : '',
  };
  for (const [key, value] of Object.entries(slots)) {
    const marker = '<!-- ' + key + ' -->';
    assert.equal(html.split(marker).length, 2, 'Expected one ' + marker);
    html = html.replace(marker, () => value);
  }
  if (!offline) {
    html = html
      .replace(/src="(assets\/hd\/(\w+-thumb\.webp))"/g, (src, hd, name) => {
        const small = versioned('assets/small/' + name, files);
        return src + ' sizes="42px" srcset="' + small + ' 88w, ' + versioned(hd, files) + ' 160w"';
      })
      .replace(
        /(src|href)="((?:(?:assets|fonts)\/[\w./-]+|[\w-]+\.(?:js|svg)))"/g,
        (_, key, path) => key + '="' + versioned(path, files) + '"'
      )
      .replace(
        /url\(((?:fonts|assets)\/[\w./-]+)\)/g,
        (_, path) => 'url(' + versioned(path, files) + ')'
      );
  }
  html = html.replace(/@preview\((\w+)\)/g, (_, name) =>
    uri('source/preview/' + name + '.webp', 'image/webp')
  );
  assert(!html.includes('@preview('));
  return html.replace(/^ +$/gm, '');
}
