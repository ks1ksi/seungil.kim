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
// Runs in the link page: every link in full view, equal, and never covered.
function profile([width, height]) {
  const issues = []
  const get = (e) => e.getBoundingClientRect()
  const one = (q) => document.querySelector(q)
  const links = [...document.querySelectorAll('nav a')]
  const words = (e) => {
    const range = document.createRange()
    range.selectNodeContents(e)
    return get(range)
  }
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1
  const page = document.documentElement
  if (page.scrollWidth > width) issues.push('x scroll')
  // A phone on its side with the keyboard up is the only place that may scroll.
  if (page.scrollHeight > height && !(height < 400 && width < 480)) issues.push('scrolls +' + (page.scrollHeight - height))
  if (page.scrollHeight <= height && Math.abs(get(one('nav')).bottom - height) > 1) issues.push('gap below the links')
  if (new Set(links.map((a) => get(a).width.toFixed() + 'x' + get(a).height.toFixed())).size > 1) issues.push('unequal links')
  for (const a of links) {
    const [box, name, address] = [get(a), words(a.querySelector('b')), words(a.querySelector('small'))]
    if (box.height < 44) issues.push(a.className + ' is short')
    if (hit(name, address)) issues.push(a.className + ' overlaps its address')
    if (name.height > parseFloat(getComputedStyle(a.querySelector('b')).fontSize) * 1.6) issues.push(a.className + ' wraps')
    for (const r of [name, address]) if (r.left < box.left + 4 || r.right > box.right - 4) issues.push(a.className + ' clips')
    if (parseFloat(getComputedStyle(a.querySelector('small')).fontSize) < 14) issues.push('small address')
    const at = document.elementFromPoint((address.left + address.right) / 2, Math.min(height - 1, (address.top + address.bottom) / 2))
    if (box.bottom <= height && !a.contains(at)) issues.push(a.className + ' is covered')
  }
  const [cat, button, role] = [get(one('.cat')), get(one('.cat button')), words(one('header p'))]
  const names = [...document.querySelectorAll('h1 span')].map(words)
  if (cat.right > width + cat.width * 0.12) issues.push('cat leaves the page')
  if (Math.abs(button.bottom - get(one('nav')).top) > 1.5) issues.push('cat is off the ledge')
  if (button.width < 44 || button.height < 44) issues.push('cat is too small to press')
  if (hit(role, button) || names.some((n) => hit(role, { ...n.toJSON(), top: n.top + n.height * 0.14 }))) issues.push('role line is crowded')
  if (names.some((n) => n.right > width || n.left < 0)) issues.push('name clips')
  if (hit(names[1], button)) issues.push('cat covers Kim')
  return issues
}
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
    const url = pathToFileURL(process.cwd() + '/dist/index.html').href
    const links = await b.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, deviceScaleFactor: 1 })
    links.on('pageerror', (e) => faults.push(e.message))
    await links.goto(url)
    await p.goto(url + '#cheese')
    await p.locator('.home').waitFor({ state: 'hidden' })
    await p.clock.install()
    await p.clock.pauseAt(new Date(Date.now() + 1000))
    let issues = 0
    for (const [width, height] of tests) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(80)
      await links.setViewportSize({ width, height })
      await links.waitForTimeout(30)
      const list = await links.evaluate(profile, [width, height])
      const inside = await p.evaluate(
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
          if ([...document.querySelectorAll('.rk-slot')].some((e) => getComputedStyle(e).visibility !== 'hidden'))
            issues.push('stars before the run')
          if (new Set([...document.querySelectorAll('.rk-links a')].map((a) => get(a).width.toFixed() + get(a).height.toFixed())).size > 1)
            issues.push('unequal links')
          const pageH = one('#skyline-cat').offsetHeight
          if (Math.abs(box('.rk-links').bottom - height) > 1 || box('.rk-stage').top !== 0)
            issues.push('viewport not filled')
          if (Math.abs(box('.rk-stage').bottom - box('.rk-links').top) > 0.5)
            issues.push('stage and link bar must meet')
          if (pageH > height) issues.push('vertical +' + (pageH - height))
          if (one('body').scrollWidth > width) issues.push('x scroll')
          const hud = ['.rk-home', '.rk-scarf', '.rk-sound', '.rk-pause', '.rk-city']
          inspect([...hud, 'h1', '.rk-job', '.rk-invitation', '.rk-cheese'])
          for (const a of document.querySelectorAll('.rk-links a')) {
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
          // Back to the start of the game, not out to the links.
          document.body.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape', bubbles: true }))
          document.querySelector('.rk-course').removeAttribute('data-double')
          return [...new Set(issues)]
        },
        [width, height]
      )
      list.push(...inside.map((x) => 'game: ' + x))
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
