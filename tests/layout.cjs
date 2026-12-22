const pw = require('playwright-core'),
  { pathToFileURL } = require('node:url')
const tests = [
  [360, 915],
  [1024, 1366],
  [1728, 645],
  [2560, 790],
  [3840, 1080],
  [320, 844],
  [375, 812],
  [393, 852],
  [820, 1180],
  [912, 1368],
  [1366, 768],
  [280, 540],
  [375, 320],
  [430, 324],
  [480, 320],
  [520, 380],
  [320, 568],
  [350, 650],
  [360, 740],
  [375, 620],
  [390, 844],
  [412, 823],
  [430, 932],
  [500, 337],
  [540, 742],
  [541, 768],
  [568, 320],
  [600, 340],
  [640, 360],
  [667, 375],
  [768, 1024],
  [789, 850],
  [790, 600],
  [812, 375],
  [844, 390],
  [900, 720],
  [901, 760],
  [914, 380],
  [1024, 768],
  [1120, 1440],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
]
async function check(engine) {
  const b = await pw[engine].launch(
    engine === 'chromium' ? { executablePath: pw.chromium.executablePath() } : {}
  )
  try {
    const p = await b.newPage({
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      locale: 'ko-KR',
      deviceScaleFactor: 1,
    })
    const faults = []
    p.on('pageerror', (e) => faults.push(e.message))
    await p.goto(pathToFileURL(process.cwd() + '/dist/index.html').href)
    await p.clock.install()
    await p.clock.pauseAt(new Date(Date.now() + 1000))
    let issues = 0
    for (const [width, height] of tests) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(80)
      const list = await p.evaluate(
        async ([width, height]) => {
          const one = (sel) => document.querySelector(sel)
          const get = (e) => e.getBoundingClientRect()
          const issues = []
          function box(q) {
            return get(one(q))
          }
          const check = (a, b) =>
            a.left < b.right - 0.1 &&
            b.left < a.right - 0.1 &&
            a.top < b.bottom - 0.1 &&
            b.top < a.bottom - 0.1
          const inspect = (selectors) => {
            const rects = []
            for (const s of selectors) {
              const r = box(s)
              if (!r.height || !r.width) continue
              for (const [n, rr] of rects) if (check(r, rr)) issues.push('overlap ' + s + '/' + n)
              if (r.left < -0.25 || r.right > width + 0.25 || r.top < -0.25 || r.bottom > height + 0.25)
                issues.push(s + ' overflow')
              rects.push([s, r])
            }
          }
          one('.rk-home').click()
          if ([...document.querySelectorAll('.rk-slot')].some((e) => getComputedStyle(e).visibility !== 'hidden'))
            issues.push('stars before the run')
          if (new Set([...document.querySelectorAll('nav a')].map((a) => get(a).width.toFixed() + get(a).height.toFixed())).size > 1)
            issues.push('unequal links')
          const pageH = one('main').offsetHeight
          if (Math.abs(box('nav').bottom - height) > 1 || box('.rk-stage').top !== 0)
            issues.push('viewport not filled')
          if (Math.abs(box('.rk-stage').bottom - box('nav').top) > 0.5)
            issues.push('stage and link bar must meet')
          if (pageH > height) issues.push('vertical +' + (pageH - height))
          if (one('body').scrollWidth > width) issues.push('x scroll')
          const hud = ['.rk-home', '.rk-scarf', '.rk-sound', '.rk-pause', '.rk-city']
          inspect([...hud, 'h1', '.rk-job', '.rk-invitation', '.rk-cheese'])
          for (const a of document.querySelectorAll('nav a')) {
            a.toggleAttribute('data-lit', true)
            const r = get(a),
              txt = get(a.querySelector('span')),
              i = get(a.querySelector('svg')),
              slot = get(a.querySelector('canvas'))
            if (txt.right > r.right - 1 || txt.left < r.left + 1 || i.left < r.left + 1 || i.top < r.top)
              issues.push(a.className + ' clips')
            if (check(txt, slot) || check(i, slot)) issues.push(a.className + ' slot')
          }
          one('.rk-action').click()
          one('.rk-score b').textContent = '1000'
          if (one('.rk-hint, .rk-prize, .rk-outfit')) issues.push('gameplay message overlay')
          one('.rk-course').setAttribute('data-double', '')
          one('.rk-tip').hidden = false
          inspect([...hud, '.rk-course', '.rk-tip'])
          one('.rk-pause').click()
          inspect([...hud, '.rk-course', '.rk-finish', '.rk-invitation'])
          return [...new Set(issues)]
        },
        [width, height]
      )
      if (list.length) {
        console.log(engine, width, height, list.join('  '))
        issues++
      }
    }
    console.log(engine, tests.length, 'sizes', issues, 'with issues', faults.slice(0, 2))
    if (issues || faults.length) process.exitCode = 1
  } finally {
    await b.close()
  }
}
;(async () => {
  for (const e of process.argv.slice(2)) await check(e)
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
