// Render the checked-in song through the real scheduler in memory, without
// opening a playback device. Only numeric boundary measurements leave the page.
const assert = require('node:assert/strict')
const { buildSync } = require('esbuild')
const { chromium, firefox, webkit } = require('playwright-core')
const serve = require('./serve.cjs')

async function measure({ url, rate }) {
  const context = new OfflineAudioContext(2, rate * 106, rate)
  const response = await fetch(url)
  if (!response.ok) throw new Error('Missing local recording')
  const buffer = await context.decodeAudioData(await response.arrayBuffer())
  const cues = []
  // Plan the same calls as a live game, in order, before offline rendering.
  const clock = {
    currentTime: 0,
    destination: context.destination,
    createGain: () => context.createGain(),
    createBiquadFilter: () => context.createBiquadFilter(),
    createBufferSource() {
      const source = context.createBufferSource()
      const start = source.start.bind(source)
      source.start = (at, offset) => {
        cues.push({ at, offset, bar: Math.round(offset / song.BAR) })
        start(at, offset)
      }
      return source
    },
  }
  const player = song.createSong(clock, buffer)
  for (let i = 0; i < 106 * 20; i++) {
    clock.currentTime = i / 20
    player.tick()
    switch (clock.currentTime) {
      case 53.8:
      case 92.1:
      case 98.65:
        player.turn('boss')
        break
      case 64.8:
        player.punch(0.55)
        break
      case 65.4:
      case 101.15:
        player.turn('prize')
        break
      case 95.05:
        player.turn('verse')
        break
      case 103.1:
        player.calm()
        break
    }
  }
  const audio = await context.startRendering()
  const channels = [audio.getChannelData(0), audio.getChannelData(1)]
  const round = (value) => +value.toFixed(6)
  const rows = []
  for (let j = 1; j < cues.length; j++) {
    const { at, bar } = cues[j]
    // A recorded attack may have a large natural sample-to-sample change.
    // Compare against the outgoing recording without a cut at this instant.
    const prev = cues[j - 1]
    const half = Math.round(rate * 0.06)
    const reference = new OfflineAudioContext(2, half * 2, rate)
    const source = reference.createBufferSource()
    const tone = reference.createBiquadFilter()
    const level = reference.createGain()
    source.buffer = buffer
    tone.type = 'lowpass'
    tone.frequency.value = 20000
    // Match the outgoing section's mix, including the 3 dB victory trim.
    level.gain.value = 0.42 * (prev.bar === 40 ? Math.SQRT1_2 : 1)
    source.connect(tone).connect(level).connect(reference.destination)
    source.start(0, prev.offset + (at - prev.at) - half / rate)
    const uncut = await reference.startRendering()
    const center = Math.round(at * rate)
    const step = Math.round(0.005 * rate)
    let quietest = Infinity,
      peak = 0,
      boundaryJump = 0
    // Inspect every 5 ms slice in the 60 ms around the handover.
    for (let k = -6; k < 6; k++) {
      let sum = 0
      for (const data of channels) {
        for (let i = center + step * k; i < center + step * (k + 1); i++) {
          peak = Math.max(peak, Math.abs(data[i]))
          sum += data[i] ** 2
        }
        boundaryJump = Math.max(boundaryJump, Math.abs(data[center] - data[center - 1]))
      }
      quietest = Math.min(quietest, Math.sqrt(sum / (step * channels.length)))
    }
    let addedStep = 0,
      priorError = 0
    for (let i = 0; i < channels.length; i++) {
      const data = channels[i]
      const original = uncut.getChannelData(i)
      const raw = original[half] - original[half - 1]
      priorError = Math.max(priorError, Math.abs(data[center - 1] - original[half - 1]))
      addedStep = Math.max(addedStep, Math.abs(data[center] - data[center - 1] - raw))
    }
    rows.push({
      at: round(at),
      bar,
      quietest: round(quietest),
      peak: round(peak),
      boundaryJump: round(boundaryJump),
      addedStep: round(addedStep),
      priorError: round(priorError),
    })
  }
  return rows
}

async function check(engine) {
  const server = await serve()
  let browser
  try {
    browser = await engine.launch(engine === chromium ? { executablePath: chromium.executablePath() } : {})
    const page = await browser.newPage()
    await page.route(server.url, (route) => route.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html>' }))
    await page.goto(server.url)
    const bundle = buildSync({
      entryPoints: ['src/song.mjs'],
      format: 'iife',
      globalName: 'song',
      bundle: true,
      write: false,
    })
    await page.addScriptTag({ content: bundle.outputFiles[0].text })
    for (const rate of [44100, 48000]) {
      const rows = await page.evaluate(measure, { url: server.url + 'assets/rooftop-rush.mp3', rate })
      console.log(JSON.stringify({ engine: engine.name(), rate, rows }))
      assert.deepEqual(
        rows.map((x) => x.bar),
        [4, 32, 32, 40, 4, 32, 4, 32, 40, 4],
      )
      for (const row of rows) {
        assert.ok(row.quietest > 0.0001, 'no silent 5 ms window at ' + row.at)
        assert.ok(row.peak < 1, 'no clipping at ' + row.at)
        assert.ok(row.priorError < 0.001, 'outgoing sample agrees with the uncut recording at ' + row.at)
        assert.ok(row.addedStep < 0.001, 'no added discontinuity at ' + row.at)
      }
    }
  } finally {
    await browser?.close()
    server.close()
  }
}
async function main() {
  for (const engine of [chromium, webkit, firefox]) {
    if (!process.argv[2] || process.argv.includes(engine.name())) await check(engine)
  }
}
main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
