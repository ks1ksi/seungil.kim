import { cuts, ids, picks, looks, spec } from './catalog.mjs'
import { BRAND, tabMark } from './mark.mjs'
import { blit, portrait, W, H } from './portrait.mjs'
import { stage, sprite, cycles, atlas } from './frames.mjs'
import { drawCard, appIcon } from './brand.mjs'
import { drawScarfButton } from '../../src/cheese.mjs'
import { surface } from '../../src/pixels.mjs'

const $ = (s) => document.querySelector(s)
const all = (s) => [...document.querySelectorAll(s)]
const pressed = (b, v) => b.setAttribute('aria-pressed', String(v))
const storageKey = 'cheese-studio-v1'
const reduced = matchMedia('(prefers-reduced-motion:reduce)')
const compact = matchMedia('(max-width:890px)')
const draw = stage($('#stage'))
const stepNames = { gap: '눈 간격', eyeY: '눈 높이', noseY: '코 높이' }
const steps = Object.keys(stepNames)
const defaults = { gap: 0, eyeY: 0, noseY: 0 }
const favorites = new Set()
const edits = new Map()
let flower = false
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}')
  for (const id of ids) {
    if (saved.favorites?.includes(id)) favorites.add(id)
    const opts = saved.edits?.[id]
    if (!opts || !steps.every((k) => [-1, 0, 1].includes(opts[k]))) continue
    const clean = Object.fromEntries(steps.map((k) => [k, opts[k]]))
    if (opts.ear === 2) clean.ear = 2
    edits.set(id, clean)
  }
  flower = saved.flower === true
} catch {}
function save() {
  try {
    localStorage.setItem(
      storageKey,
      JSON.stringify({ flower, favorites: [...favorites], edits: Object.fromEntries(edits) })
    )
    $('#note').textContent = '이 브라우저에만 저장'
  } catch {
    $('#note').textContent = '창을 닫으면 선택이 사라져요'
  }
}

let id = ids.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'A01'
let kind = picks.includes(id) ? 'picks' : 'all'
let visible = []
let model,
  pose = 'sit',
  frame = 0,
  playing = !reduced.matches,
  compare = true,
  grid = false
let scheduled = 0,
  then = 0,
  elapsed = 0
const dialog = $('#modal')

function redraw() {
  draw({ model, pose, frame, flower, compare, grid })
  const n = cycles[pose].n
  $('#timeline').value = frame + 1
  $('#frame').value = String(frame + 1).padStart(2, '0') + ' / ' + String(n).padStart(2, '0')
}

function tick(now) {
  scheduled = 0
  if (!playing || document.hidden || dialog.open) return
  const { n, hz } = cycles[pose]
  if (!hz) return
  if (then) elapsed += (Math.min(now - then, 100) * hz) / 1000
  then = now
  if (elapsed >= 1) {
    frame = (frame + Math.floor(elapsed)) % n
    elapsed %= 1
    redraw()
  }
  scheduled = requestAnimationFrame(tick)
}
function playback(on) {
  playing = on
  cancelAnimationFrame(scheduled)
  scheduled = then = elapsed = 0
  const active = playing && pose !== 'face'
  $('#motion').textContent = active ? 'Ⅱ' : '▶'
  $('#motion').setAttribute('aria-label', active ? '멈추기' : '재생')
  if (active && !document.hidden && !dialog.open) scheduled = requestAnimationFrame(tick)
}
function choosePose(value) {
  pose = value
  frame = 0
  $('#timeline').max = cycles[pose].n
  for (const b of all('[data-pose]')) pressed(b, b.dataset.pose === pose)
  for (const item of all('.rail button,.rail input')) item.disabled = pose === 'face'
  playback(playing)
  redraw()
}
function step(offset) {
  const n = cycles[pose].n
  playback(false)
  frame = (frame + offset + n) % n
  redraw()
}

function badge() {
  pressed($('#fav'), favorites.has(id))
  $('#fav').setAttribute('aria-label', favorites.has(id) ? '하트 빼기' : '하트로 보관')
  $('#count').textContent = favorites.size
}
function drawTile(tile) {
  const key = tile.dataset.id
  const c = tile.querySelector('canvas').getContext('2d')
  const { cut, look } = spec(key)
  c.clearRect(0, 0, W, H)
  blit(c, portrait(key, edits.get(key)), 0, 0)
  pressed(tile, key === id)
  tile.dataset.star = favorites.has(key)
  tile.setAttribute(
    'aria-label',
    [key, cut.name, look.name, favorites.has(key) ? '하트' : ''].join(' ').trim()
  )
}
function gallery() {
  const cut = $('#type').value,
    look = $('#expression').value
  visible =
    kind === 'picks'
      ? picks
      : kind === 'all'
        ? ids.filter((key) => (!cut || key[0] === cut) && (!look || key.endsWith(look)))
        : [...favorites]
  for (const button of all('[data-kind]')) pressed(button, button.dataset.kind === kind)
  $('#filters').hidden = kind !== 'all'
  $('#total').textContent = visible.length + '종'
  $('#empty').hidden = visible.length > 0
  $('#tiles').replaceChildren(
    ...visible.map((key) => {
      const tile = document.createElement('button')
      tile.className = 'tile'
      tile.dataset.id = key
      const label = document.createElement('span')
      label.className = 'mono'
      label.textContent = key
      tile.append(surface(W, H).canvas, label)
      drawTile(tile)
      tile.onclick = () => {
        select(key)
        if (compact.matches || $('#stage').getBoundingClientRect().bottom < 120)
          $('#editor').scrollIntoView({ block: 'start', behavior: reduced.matches ? 'instant' : 'smooth' })
      }
      return tile
    })
  )
}

function tune() {
  model = { id, ...defaults, ...edits.get(id) }
  for (const key of steps) {
    const value = model[key]
    const group = $('#' + key)
    group.querySelector('output').value = (value > 0 ? '+' : '') + value
    group.querySelector('button:first-child').disabled = value <= -1
    group.querySelector('button:last-child').disabled = value >= 1
  }
  $('#ears').disabled = id.startsWith('P')
  pressed($('#ears'), model.ear === 2 || id.startsWith('P'))
  for (const b of all('[data-flower]')) pressed(b, Number(b.dataset.flower) === Number(flower))
  $('#reset').disabled = !edits.has(id)
  const logo = $('#logo').getContext('2d')
  logo.clearRect(0, 0, 32, 32)
  blit(logo, tabMark(32, id, model), 0, 0)
  const tile = $('[data-id="' + id + '"]')
  if (tile) drawTile(tile)
  redraw()
}
function edit(delta) {
  const next = { ...defaults, ...edits.get(id), ...delta }
  if (!next.ear) delete next.ear
  if (!next.ear && !steps.some((key) => next[key])) edits.delete(id)
  else edits.set(id, next)
  save()
  tune()
}
function select(key) {
  id = key
  const { cut, look } = spec(id)
  $('#code').textContent = $('#label').textContent = id
  $('#shape').textContent = cut.name
  $('#look').textContent = look.name
  $('#stage').setAttribute(
    'aria-label',
    (compare ? '왼쪽 현재 치즈, 오른쪽 ' : '') + id + ' ' + cut.name + ' ' + look.name
  )
  $('.tags').hidden = !compare
  for (const b of all('.tile[aria-pressed=true]')) pressed(b, b.dataset.id === id)
  try {
    history.replaceState(null, '', '#' + id)
  } catch {}
  badge()
  tune()
}
function browse(delta) {
  const group = visible.length > 0 ? visible : ids
  const pos = group.indexOf(id)
  const next = pos === -1 ? (delta > 0 ? 0 : group.length - 1) : (pos + delta + group.length) % group.length
  select(group[next])
}

function download(url, name, key = id) {
  const anchor = document.createElement('a')
  anchor.download = 'cheese-' + key + '-' + name
  anchor.href = url
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
}
function game() {
  return gameTemplate.replace('__PREVIEW_OPTIONS__', () => JSON.stringify({ model, flower }))
}
function exportArt() {
  const type = $('#format').value
  if (type === 'page') {
    const url = URL.createObjectURL(new Blob([game()], { type: 'text/html;charset=utf-8' }))
    download(url, 'rooftops.html')
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    return
  }
  const sheet = type === 'sheet'
  const pic = sheet
    ? atlas(model, flower)
    : type === 'head'
      ? sprite(model, 'face')
      : sprite(model, pose, frame, flower)
  const suffix = type === 'sprite' ? pose + '-' + (frame + 1) : type
  download(pic.toDataURL(), suffix + '.png')
}
let live = false
function icons(published) {
  live = published
  const key = live ? BRAND : id
  const options = live ? {} : { ...model, flower }
  pressed($('#published'), live)
  $('#dialogTitle').textContent = (live ? '현재 치즈' : id) + ' · 공유 미리보기'
  const show = (target, img) => {
    const c = $(target).getContext('2d')
    c.clearRect(0, 0, c.canvas.width, c.canvas.height)
    c.drawImage(img, 0, 0)
  }
  show('#og', drawCard(key, options))
  show('#ios', appIcon(180, false, key, options))
  show('#android', appIcon(512, true, key, options))
  for (const target of ['#mini', '#standard']) {
    const size = $(target).width
    const c = $(target).getContext('2d')
    c.clearRect(0, 0, size, size)
    blit(c, tabMark(size, key, options), 0, 0)
  }
}
function openDialog(play) {
  $('#share').hidden = play
  $('#player').hidden = !play
  dialog.classList.toggle('player', play)
  $('#dialogTitle').textContent = id + ' · ' + (play ? '서울 옥상 달리기' : '공유 미리보기')
  if (play) {
    const gameFrame = document.createElement('iframe')
    gameFrame.title = '치즈의 서울 옥상 달리기'
    gameFrame.srcdoc = game()
    gameFrame.onload = () => gameFrame.focus()
    $('#player').replaceChildren(gameFrame)
  } else icons(false)
  dialog.showModal()
  playback(playing)
}
dialog.onclose = () => {
  $('#player').replaceChildren()
  playback(playing)
}
$('#close').onclick = () => dialog.close()
$('#play').onclick = () => openDialog(true)
$('#card').onclick = () => openDialog(false)
$('#save').onclick = exportArt
$('#published').onclick = () => icons(!live)
$('#downloadCard').onclick = () => download($('#og').toDataURL(), '1200x630.png', live ? BRAND : id)
$('#prev').onclick = () => browse(-1)
$('#next').onclick = () => browse(1)
$('#fav').onclick = () => {
  if (favorites.has(id)) favorites.delete(id)
  else favorites.add(id)
  save()
  badge()
  if (kind === 'favorites') gallery()
  else {
    const tile = $('[data-id="' + id + '"]')
    if (tile) drawTile(tile)
  }
}
$('#grid').onclick = () => {
  grid = !grid
  pressed($('#grid'), grid)
  redraw()
}
$('#compare').onclick = () => {
  compare = !compare
  pressed($('#compare'), compare)
  select(id)
}
$('#motion').onclick = () => playback(!playing)
$('#back').onclick = () => step(-1)
$('#forward').onclick = () => step(1)
$('#timeline').oninput = (e) => {
  playback(false)
  frame = e.target.valueAsNumber - 1
  redraw()
}
$('#reset').onclick = () => {
  edits.delete(id)
  tune()
  save()
}
$('#ears').onclick = () => edit({ ear: model.ear === 2 ? undefined : 2 })
for (const key of steps) {
  const group = document.createElement('div')
  group.className = 'step'
  group.id = key
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', stepNames[key])
  const row = document.createElement('div')
  row.className = 'row'
  const output = document.createElement('output')
  output.className = 'mono'
  function increment(delta, label) {
    const b = document.createElement('button')
    b.textContent = delta > 0 ? '+' : '−'
    b.setAttribute('aria-label', stepNames[key] + ' ' + label + ' 1픽셀')
    b.onclick = () => edit({ [key]: model[key] + delta })
    return b
  }
  row.append(
    increment(-1, key === 'gap' ? '좁히기' : '올리기'),
    output,
    increment(1, key === 'gap' ? '넓히기' : '내리기')
  )
  group.append(stepNames[key], row)
  $('#steps').append(group)
}
for (const b of all('[data-pose]')) b.onclick = () => choosePose(b.dataset.pose)
for (const b of all('[data-flower]')) {
  const state = b.dataset.flower === '1'
  drawScarfButton(b.querySelector('canvas').getContext('2d'), state)
  b.onclick = () => {
    flower = state
    save()
    tune()
  }
}
function filtered() {
  gallery()
  if (visible.length && !visible.includes(id)) select(visible[0])
}
for (const b of all('[data-kind]'))
  b.onclick = () => {
    kind = b.dataset.kind
    if (kind === 'all') $('#type').value = $('#expression').value = ''
    filtered()
  }
$('#type').add(new Option('얼굴형 전체', ''))
for (const cut of cuts) $('#type').add(new Option(cut.key + ' · ' + cut.name, cut.key))
$('#expression').add(new Option('표정 전체', ''))
looks.forEach((look, i) => {
  const num = String(i + 1).padStart(2, '0')
  $('#expression').add(new Option(num + ' · ' + look.name, num))
})
$('#type').onchange = $('#expression').onchange = filtered
document.addEventListener('visibilitychange', () => playback(playing))
reduced.addEventListener?.('change', (e) => {
  if (e.matches) playback(false)
})
document.addEventListener('keydown', (e) => {
  if (dialog.open || e.ctrlKey || e.altKey || e.metaKey || e.target.matches('select,input')) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault()
    browse(e.key === 'ArrowRight' ? 1 : -1)
  }
})
gallery()
select(id)
choosePose('sit')
save()
