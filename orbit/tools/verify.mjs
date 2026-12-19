// Opt-in production verification. The normal test suite needs no network.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const origin = new URL(process.argv[2] || 'https://seungil.kim/');
const queue = [];
let files = 0;
for (const path of await readdir('dist', { recursive: true, withFileTypes: true })) {
  if (!path.isFile() || path.name === '_headers') continue;
  const name = (path.parentPath ?? path.path).replaceAll('\\', '/') + '/' + path.name;
  const relative = name.slice('dist/'.length);
  const body = await readFile(name);
  files++;
  queue.push({ path: relative === 'index.html' ? '' : relative, body });
  if (/\.(?:webp|avif|woff2|js|svg|frag)$/.test(relative)) {
    const digest = createHash('sha256').update(body).digest('hex').slice(0, 12);
    queue.push({ path: relative + '?v=' + digest, body, versioned: true });
  }
}

async function verify({ path, body, versioned }) {
  const response = await fetch(new URL(path, origin), {
    redirect: 'manual',
    signal: AbortSignal.timeout(25000),
  });
  assert.equal(response.status, 200, 'HTTP ' + response.status);
  const cache = response.headers.get('cache-control') || '';
  if (!path) {
    assert.match(cache, /\bmax-age=0\b/);
    assert.match(cache, /must-revalidate/i);
    assert.doesNotMatch(response.headers.get('x-robots-tag') || '', /\b(noindex|none)\b/i);
  }
  if (versioned) {
    assert.match(cache, /\bmax-age=31536000\b/);
    assert.match(cache, /\bimmutable\b/i);
  }
  if (path.startsWith('planet.frag')) {
    assert.match(response.headers.get('content-type') || '', /^text\/plain\b/i);
  }
  if (path === 'sitemap.xml')
    assert.match(response.headers.get('content-type') || '', /^(?:text|application)\/xml\b/i);
  if (path.startsWith('fonts/') && path.includes('.woff2'))
    assert.match(response.headers.get('content-type') || '', /^font\/woff2\b/i);
  if (path.includes('.avif'))
    assert.match(response.headers.get('content-type') || '', /^image\/avif\b/i);
  const deployed = Buffer.from(await response.arrayBuffer());
  if (path === 'robots.txt') {
    assert.match(response.headers.get('content-type') || '', /^text\/plain\b/i);
    // Cloudflare can prepend content-signal comments. Verify every directive.
    const directives = (buffer) =>
      buffer
        .toString()
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#'));
    assert.deepEqual(directives(deployed), directives(body));
    return;
  }
  assert(deployed.equals(body), 'Bytes differ from the build');
}

const errors = [];
let cursor = 0;
async function checkNext() {
  while (cursor < queue.length) {
    const task = queue[cursor++];
    try {
      await verify(task);
    } catch (error) {
      errors.push((task.path || '/') + ' — ' + error.message);
    }
  }
}
await Promise.all(Array.from({ length: 4 }, checkNext));
assert.equal(errors.length, 0, errors.join('\n'));
console.log(origin.origin, files, 'files and', queue.length - files, 'versioned requests verified.');
