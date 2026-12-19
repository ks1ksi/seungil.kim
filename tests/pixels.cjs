const assert = require('node:assert/strict'),
  pw = require('playwright-core')
const pass = require('esbuild').buildSync({
  entryPoints: ['tests/sprite-audit.mjs'],
  bundle: true,
  write: false,
})
;(async () => {
  const b = await pw.chromium.launch({ executablePath: pw.chromium.executablePath() })
  try {
    const p = await b.newPage()
    await p.setContent('<canvas width="96" height="64"></canvas>')
    await p.addScriptTag({ content: pass.outputFiles[0].text })
    for (const scale of [2, 1]) {
      const r = await p.evaluate((n) => window.renderFrames(n), scale)
      for (const key of ['failures', 'stray', 'feet', 'contacts', 'weak', 'blurred']) {
        assert.equal(r[key].length, 0, key + ' ' + JSON.stringify(r[key].slice(0, 5)))
      }
      for (let i = 0; i < r.top.length; i++) assert.ok(Math.abs(r.top[i] - r.top[(i + 1) % 36]) <= scale)
      console.log(
        r.total,
        'sprite states checked at',
        scale,
        'x in Chromium, including takeoff blends and both scarves.'
      )
    }
  } finally {
    await b.close()
  }
})()
