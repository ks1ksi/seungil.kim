// Shared local origin for the integration tests and renderer benchmarks.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { extname, join } from 'node:path';
import { chromium, firefox, webkit } from 'playwright-core';

const mime = {
  '.html': 'text/html',
  '.xml': 'application/xml',
  '.txt': 'text/plain',
  '.js': 'text/javascript',
  '.frag': 'text/plain',
  '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
};

export async function serve(dir = 'dist') {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname === '/' ? '/index.html' : url.pathname;
    try {
      const type = mime[extname(path)];
      if (!type || !/^\/[a-zA-Z0-9_\-/]+\.\w+$/.test(path)) throw Error('Unknown asset');
      const body = await readFile(join(dir, path));
      res.writeHead(200, { 'Content-Type': type }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { home: 'http://127.0.0.1:' + server.address().port + '/', close: () => server.close() };
}

export function launch(name) {
  // 'metal' uses the full Chromium build, as opposed to the headless shell.
  if (name === 'chrome') return chromium.launch({ channel: 'chrome' });
  if (name === 'metal') return chromium.launch({ channel: 'chromium', args: ['--use-angle=metal'] });
  if (!['chromium', 'webkit', 'firefox'].includes(name)) throw new Error('Unknown browser ' + name);
  return { chromium, webkit, firefox }[name].launch();
}
