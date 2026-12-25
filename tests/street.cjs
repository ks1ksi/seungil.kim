// Exercise the real instanced program even on CI without a hardware GPU.
// Compare the final two layers with a separate, full-size Canvas 2D scene.
const { chromium } = require('playwright-core')
const { buildSync } = require('esbuild')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')

const script = buildSync({
  stdin: {
    contents: `
      import { Scene } from './src/toon/scene.mjs'
      import { Rooftops, STEP } from './src/run.mjs'
      import { drive } from './tests/driver.mjs'
      window.course = { Scene, Rooftops, STEP, drive }
    `,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  loader: { '.webp': 'dataurl' },
}).outputFiles[0].text

const image = (name) => 'data:image/webp;base64,' + readFileSync('static/assets/' + name + '.webp').toString('base64')
const art = { plaid: image('cheese-plaid'), props: image('props'), 'cut-plaid': image('cut-plaid') }

async function test() {
  const browser = await chromium.launch({
    executablePath: chromium.executablePath(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.setContent('<!doctype html><main><canvas></canvas></main><main><canvas></canvas></main>')
    await page.addScriptTag({ content: script })
    await page.evaluate((art) => {
      window.scenes = [...document.querySelectorAll('canvas')].map((canvas) => {
        const scene = new course.Scene(canvas, art)
        scene.runner = null // Sprite Cheese, including devices without floating-point framebuffers.
        scene.resize(390, 844, 2)
        scene.load()
        return scene
      })
    }, art)
    await page.waitForFunction(() => scenes.every((s) => s.sheet('plaid') && s.sheet('props') && s.sheet('cut-plaid')))
    const report = await page.evaluate(async () => {
      const { Rooftops, STEP, drive } = course
      const [reference, scene] = scenes
      // The browser can mask a software renderer as a hardware GPU.
      // Keep 2D after a stalled probe. A merely expensive model can still
      // use the lighter compositor with the original sprite sheet.
      window.cheeseRuns = async ({ onSpriteGPU }) => {
        onSpriteGPU(510)
        return null
      }
      await scene.wakeUp()
      if (scene.pending || scene.world || scene.level) throw Error('Stalled GPU retried')
      window.cheeseRuns = async ({ onSpriteGPU }) => {
        onSpriteGPU(12)
        return null
      }
      await scene.wakeUp()
      delete window.cheeseRuns
      const gl = scene.pending.gl
      let uploads = 0,
        draws = 0,
        quads = 0,
        peak = 0,
        cropped = 0
      const allocated = new Set()
      // Count real API calls, including allocations later freed by resize or close.
      for (const key of ['createTexture', 'deleteTexture', 'texSubImage2D', 'drawArraysInstanced']) {
        const call = gl[key].bind(gl)
        gl[key] = (...args) => {
          const result = call(...args)
          if (key === 'createTexture') allocated.add(result)
          if (key === 'deleteTexture') allocated.delete(args[0])
          if (key === 'texSubImage2D') {
            uploads++
            // Uploading the live overlay can leave a stale copy of the
            // close-up in front of the cat when the overlay is otherwise empty.
            if (args.at(-1) === scene.canvas) throw Error('Visible overlay used as a texture')
            if (args.length === 9 && args[4] * args[5] < args[8].width * args[8].height) cropped++
          }
          if (key === 'drawArraysInstanced') {
            draws++
            quads += args[3]
          }
          return result
        }
      }
      let tick = 0
      const run = new Rooftops((type, item) => {
        for (const s of scenes) {
          s.fx(type, run, item, tick * STEP)
          if (type === 'collect' && run.bonus) s.fx('special', run, null, tick * STEP)
        }
      }, 75641872)
      const composite = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      const samples = []
      function check(end) {
        while (tick < end) {
          tick++
          drive(run, { lead: 0 })
          run.step(STEP)
        }
        uploads = draws = quads = 0
        const { width, height } = scene.canvas
        for (const s of scenes) s.paint(run, tick * STEP)
        if (!scene.world || gl.getError() !== gl.NO_ERROR) throw Error('WebGL failed at ' + tick)
        if (gl.canvas.width !== width || gl.canvas.height !== height) throw Error('Resolution changed')
        if (composite.canvas.width !== width || composite.canvas.height !== height) {
          composite.canvas.width = width
          composite.canvas.height = height
        }
        composite.drawImage(gl.canvas, 0, 0)
        composite.drawImage(scene.canvas, 0, 0)
        const a = reference.c.getImageData(0, 0, width, height).data
        const b = composite.getImageData(0, 0, width, height).data
        let diff = 0,
          outliers = 0
        for (let i = 0; i < a.length; i += 4) {
          const r = Math.abs(a[i] - b[i])
          const g = Math.abs(a[i + 1] - b[i + 1])
          const blue = Math.abs(a[i + 2] - b[i + 2])
          if (b[i + 3] !== 255) throw Error('Transparent sky')
          // Blending in 8 bits can round a whole sky one or two levels apart,
          // depending on the browser. Nobody can see that, so leave it out.
          for (const d of [r, g, blue]) if (d > 2) diff += d
          if (Math.max(r, g, blue) > 35) outliers++
        }
        const pixels = width * height
        samples.push({ tick, pixels, draws, quads, uploads, mae: diff / (3 * pixels), fraction: outliers / pixels })
        peak = Math.max(peak, allocated.size)
      }
      check(0)
      // After the initial upload no new static image or tile is needed.
      check(1)
      for (const t of [343, 908, 1075, 1126]) check(t)
      const panel = scene.world.closeup
      if (!panel || panel.height >= scene.canvas.height) throw Error('Expected a cropped special move')
      check(1126)
      if (scene.world.closeup !== panel) throw Error('Panel not reused during the move')
      check(1326)
      if (scene.world.closeup || allocated.has(panel.texture) || panel.c.canvas.width !== 1)
        throw Error('Panel survived the move')
      for (const t of [1637, 1826, 2189, 2498, 3318, 3840]) check(t)
      scene.release()
      const left = allocated.size
      check(tick)
      for (const s of scenes) s.resize(360, 240, 1)
      check(tick)
      // A slow GPU must give back the street before any reduction in detail.
      for (let i = 0; i < 50 && scene.world; i++) scene.measure(0.032)
      const dropped = !scene.world && scene.level === 0 && allocated.size === 0
      scene.paint(run, tick * STEP)
      const same = reference.canvas.toDataURL() === scene.canvas.toDataURL()

      // A failed allocation *outside* paint must not discard the 2D scene.
      await scene.prepareStreet()
      scene.paint(run, tick * STEP)
      scene.resize(440, 250, 2)
      scene.world.max = 8
      scene.prepare()
      const rescued = !scene.world && scene.level === 0
      // The sprite-only street has its own loss listener and no live model.
      await scene.prepareStreet()
      scene.paint(run, tick * STEP)
      const context = scene.world.gl
      const lost = new Promise((done) => context.canvas.addEventListener('webglcontextlost', done, { once: true }))
      context.getExtension('WEBGL_lose_context').loseContext()
      await lost
      scene.paint(run, tick * STEP)
      const recovered = !scene.world && !context.canvas.isConnected && scene.canvas.width === 880
      return { samples, score: run.score, peak, left, dropped, same, rescued, recovered, cropped }
    })
    assert.deepEqual(errors, [])
    assert.equal(report.score, 142)
    assert.equal(report.left, 0, 'hidden game still owns world textures')
    assert.ok(report.peak < 32, 'textures from old roofs keep accumulating')
    assert.ok(report.dropped, 'slow frame recovery changed resolution or leaked textures')
    assert.ok(report.same, 'first frame after recovery differs from the 2D reference')
    assert.ok(report.rescued, 'failed to recover from an unsupported texture size')
    assert.ok(report.recovered, 'failed to recover from losing the sprite-only context')
    assert.ok(report.cropped > 0, 'the entire animated texture is uploaded on every draw')
    assert.equal(report.samples[1].uploads, 0)
    for (const sample of report.samples) {
      const reason = JSON.stringify(sample)
      assert.ok(sample.draws > 0 && sample.draws <= 2 && sample.quads >= 4, reason)
      // Canvas 2D and GLSL differ slightly in edge filtering and integer rounding.
      // With the rounding left out, a sound phone frame stays below 0.009. The
      // small one has more edges per pixel and reached 0.05 on an Apple M4.
      const limit = sample.pixels > 360 * 240 ? 0.02 : 0.1
      assert.ok(sample.mae < limit && sample.fraction < 0.001, reason)
    }
    console.log(
      'GPU street:',
      report.samples.length,
      'frames,',
      report.peak,
      'peak textures, full-size fallback passed',
    )
  } finally {
    await browser.close()
  }
}
test().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
