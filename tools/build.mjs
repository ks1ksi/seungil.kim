// Bundle ES modules into the same deferred scripts for HTTP and file://.
import { buildSync, transformSync } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename } from 'node:path';
import { verifyKernel } from './wasm.mjs';

export const scripts = ['scene.js', 'interface.js', 'sound.js'];

export function revision(path, files) {
  const body = files.get(path) ?? readFileSync('dist/' + path);
  return createHash('sha256').update(body).digest('hex').slice(0, 12);
}
export function versioned(path, files) {
  return path + '?v=' + revision(path, files);
}

export function runtime() {
  const files = new Map([['planet.frag', readFileSync('source/planet.frag', 'utf8')]]);
  function compile(entries, define = {}) {
    const result = buildSync({
      entryPoints: entries.map((name) => 'source/' + name),
      bundle: true,
      platform: 'browser',
      format: 'iife',
      loader: { '.wasm': 'binary' },
      target: 'es2019',
      charset: 'utf8',
      write: false,
      outdir: 'dist',
      minify: true,
      legalComments: 'none',
      define,
      banner: { js: '/* Generated from source/ by npm run build. */' },
    });
    for (const file of result.outputFiles) files.set(basename(file.path), file.text);
  }
  // Build leaf resources first, so a worker or shader edit also invalidates
  // its caller. A CSS-only edit leaves every JS and image URL intact.
  verifyKernel();
  compile(['software.js']);
  const dynamic = [
    ...files.keys(),
    ...readdirSync('dist/assets', { recursive: true })
      .filter((path) => path.endsWith('.webp') && !/(thumb|satellite)\.webp$/.test(path))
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
