const { createServer } = require('node:http')
const { readFileSync } = require('node:fs')
const { extname, join, normalize } = require('node:path')
// The built site from a server, as visitors get it. From a file: page browsers
// fetch no sounds, and a busy Chromium can lose the storage on reload.
const types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg' }
module.exports = async () => {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
    try {
      const body = readFileSync(join('dist', path === '/' ? 'index.html' : path))
      res.writeHead(200, { 'Content-Type': types[extname(path) || '.html'] || 'application/octet-stream' }).end(body)
    } catch {
      res.writeHead(404).end()
    }
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  return {
    url: 'http://127.0.0.1:' + server.address().port + '/',
    close() {
      server.close()
      server.closeAllConnections()
    },
  }
}
