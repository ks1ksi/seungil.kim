// Bundle ES modules into the same deferred scripts for HTTP and file://.
import { buildSync, transformSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename } from 'node:path';
import { verifyKernel } from './wasm.mjs';
import { skies } from '../source/scene/sky.js';

export const scripts = ['scene.js', 'interface.js', 'sound.js'];

export function revision(path, files) {
  const body = files.get(path) ?? readFileSync('dist/' + path);
  return createHash('sha256').update(body).digest('hex').slice(0, 12);
}
export function versioned(path, files) {
  return path + '?v=' + revision(path, files);
}

function bundle(entries, define) {
  return buildSync({
    entryPoints: entries.map((name) => 'source/' + name),
    bundle: true,
    platform: 'browser',
    format: 'iife',
    loader: { '.wasm': 'binary', '.webp': 'dataurl' },
    target: 'es2019',
    charset: 'utf8',
    write: false,
    outdir: 'dist',
    minify: true,
    legalComments: 'none',
    define,
  }).outputFiles;
}

export function skyPreload(files) {
  const urls = Object.fromEntries(
    Object.entries(skies).map(([tier, path]) => [tier, versioned(path, files)])
  );
  return bundle(['preload.js'], { __ORBIT_SKIES__: JSON.stringify(urls) })[0].text.trim();
}

export function runtime() {
  const files = new Map([['planet.frag', readFileSync('source/planet.frag', 'utf8')]]);
  function compile(entries, define = {}) {
    for (const file of bundle(entries, define))
      files.set(basename(file.path), '/* Generated from source/ by npm run build. */\n' + file.text);
  }
  // Build leaf resources first, so a worker or shader edit also invalidates
  // its caller. A CSS-only edit leaves every JS and image URL intact.
  verifyKernel();
  compile(['software.js']);
  const dynamic = [
    ...files.keys(),
    ...readdirSync('dist/assets', { recursive: true })
      .filter((path) => /\.(webp|avif)$/.test(path) && !/(thumb|satellite)\.webp$/.test(path))
      .map((path) => 'assets/' + path.replaceAll('\\', '/'))
      .sort(),
  ];
  const hashes = Object.fromEntries(dynamic.map((path) => [path, revision(path, files)]));
  compile(scripts, { __ORBIT_HASHES__: JSON.stringify(hashes) });
  return files;
}

export function stylesheet(css) {
  const { code, warnings } = transformSync(css, {
    loader: 'css',
    target: ['chrome90', 'firefox90', 'safari14'],
    minifyWhitespace: true,
  });
  if (warnings.length) throw new Error(warnings.map((w) => w.text).join('\n'));
  return code.trim();
}
