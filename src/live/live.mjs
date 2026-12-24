// Draws Cheese on the visitor's own GPU, at any size and at every frame.
// Colour and depth at twice the size, then ink, then back to the real size.
import cat from './cat.frag'
import ink from './ink.frag'
import { V } from './rig.mjs'

const corner = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`
const shrink = `#version 300 es
precision mediump float;uniform sampler2D A;uniform vec2 R;out vec4 o;void main(){o=texture(A,gl_FragCoord.xy/R);}`
const sun = V.nrm([0.45, 0.75, 0.55])
const TILE = 8
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

// A ball around some points, each with its own reach. Reaches include the
// width of the soft seam to the neighbouring part.
const leg = [0.34, 0.27, 0.26]
const white = [1, 1, 1]
function ball(out, index, points, start, n, reach) {
  let x = 0, y = 0, z = 0, radius = 0
  for (let j = start; j < start + n; j++) {
    x += points[j][0]
    y += points[j][1]
    z += points[j][2]
  }
  x *= 1 / n
  y *= 1 / n
  z *= 1 / n
  for (let j = start; j < start + n; j++) {
    const p = points[j]
    radius = Math.max(radius, Math.hypot(p[0] - x, p[1] - y, p[2] - z) + (reach || leg[j - start]))
  }
  out[index] = x
  out[index + 1] = y
  out[index + 2] = z
  out[index + 3] = radius
}
export function balls({ L, T, HP, NK, S, S2, hip, chest }, out = new Float32Array(40)) {
  for (let i = 0; i < 4; i++) ball(out, i * 4, L, i * 3, 3, 0)
  ball(out, 16, T, 0, 4, 0.26)
  ball(out, 20, T, 3, T.length - 3, 0.28)
  out.set(HP, 24)
  out[27] = 1.06
  out.set(NK, 28)
  out[31] = 0.47
  ball(out, 32, S.concat(S2), 0, S.length + S2.length, 0.2)
  ball(out, 36, [hip, chest], 0, 2, 0.56)
  return out
}

export async function live(canvas, look, { patience = 2500, software = false, onSpriteGPU } = {}) {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    // Without a real GPU the prepared pictures are the better choice.
    failIfMajorPerformanceCaveat: !software,
  })
  if (!gl) return null
  const quit = () => {
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  // Some browsers hand out a processor that only pretends to be a GPU.
  const named = gl.getExtension('WEBGL_debug_renderer_info')
  const renderer = String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  if (!software && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) return (quit(), null)
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) {
    // Sprite compositing only needs ordinary RGBA8 textures.
    onSpriteGPU?.()
    return (quit(), null)
  }
  // Compile beside the page, so that nothing waits for it.
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  const programs = [cat, ink, shrink].map((source) => {
    const program = gl.createProgram()
    for (const [type, text] of [
      [gl.VERTEX_SHADER, corner],
      [gl.FRAGMENT_SHADER, source],
    ]) {
      const shader = gl.createShader(type)
      gl.shaderSource(shader, text)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    return program
  })
  const start = performance.now()
  if (parallel)
    while (!programs.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR))) {
      if (performance.now() - start > patience) return (quit(), null)
      await pause(30)
    }
  const at = []
  for (const p of programs) {
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return (quit(), null)
    const places = {}
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--; ) {
      const name = gl.getActiveUniform(p, i).name.replace('[0]', '')
      places[name] = gl.getUniformLocation(p, name)
    }
    at.push(places)
  }
  // Uniform values live on the program, even while the same context is
  // compositing the street. Only the joints and expression change each frame.
  const u = at[0]
  const joints = new Float32Array(36)
  const bounds = new Float32Array(40)
  const matrix = new Float32Array(9)
  gl.useProgram(programs[0])
  gl.uniform3fv(u.ro, look.cam.ro)
  gl.uniform3fv(u.ta, look.cam.ta)
  gl.uniform3fv(u.sun, sun)
  gl.uniform3fv(u.rim, look.rim)
  gl.uniform1f(u.fov, look.cam.fov)
  gl.uniform1f(u.day, look.day ? 1 : 0)
  gl.uniform1f(u.tile, TILE)
  for (let i = 0; i < 3; i++) gl.uniform1i(u['CDE'[i]], i)
  gl.useProgram(programs[1])
  gl.uniform1i(at[1].tile, TILE)
  for (let i = 0; i < 3; i++) gl.uniform1i(at[1]['ABC'[i]], i)

  gl.bindVertexArray(gl.createVertexArray())
  gl.enable(gl.SCISSOR_TEST)

  const texture = (format, w, h, filter) => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  let complete = true
  const frame = (list) => {
    const f = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    list.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0))
    gl.drawBuffers(list.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
    // The depth/colour pairs can fail even when the final RGBA8 target fits.
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) complete = false
    return f
  }
  let W = 0
  let H = 0
  let store = []
  let drawn, inkMaps
  let rounds = []
  function release() {
    for (const t of store) gl.deleteTexture(t)
    for (const { target } of rounds) gl.deleteFramebuffer(target)
    if (drawn) gl.deleteFramebuffer(drawn)
    W = H = 0
    store = []
    rounds = []
    drawn = inkMaps = null
  }
  function resize(width, screen = true) {
    const height = Math.round((width * look.h) / look.w)
    // Switching from the shared street back to the standalone cat can
    // change only the display surface. Keep the working textures then.
    if (screen && (canvas.width !== width || canvas.height !== height)) {
      canvas.width = width
      canvas.height = height
    }
    if (W === width * 2 && H === height * 2) return false
    release()
    W = width * 2
    H = height * 2
    const pair = (size) => [gl.RGBA8, gl.RGBA16F].map((format) => texture(format, Math.ceil(W / size), Math.ceil(H / size), gl.NEAREST))
    const [tiles, low, high] = [TILE, 2, 1].map(pair)
    rounds = [
      { target: frame(tiles), size: TILE, reads: [] },
      { target: frame(low), size: 2, reads: [[0, tiles[1]]] },
      {
        target: frame(high),
        size: 1,
        reads: [
          [1, low[0]],
          [2, low[1]],
        ],
      },
    ]
    inkMaps = [...high, tiles[1]]
    store = [...high, texture(gl.RGBA8, W, H, gl.LINEAR), ...tiles, ...low]
    drawn = frame(store.slice(2, 3))
    if (!complete) quit()
    return complete
  }
  const lost = () => !complete || gl.isContextLost()
  // Box: the part of the picture that changed, in its own units. The rest of
  // the last frame stays in the textures.
  function draw(pose, face = {}, box, output = null) {
    const k = W / look.w
    const all = H / k
    const area = (grow, size = 1) => {
      if (!box) return gl.scissor(0, 0, W, H)
      const [l, t, w, h] = box
      const low = [l - grow, all - t - h - grow].map((v) => Math.floor((v * k) / size))
      const high = [l + w + grow, all - t + grow].map((v) => Math.ceil((v * k) / size))
      gl.scissor(...low, high[0] - low[0], high[1] - low[1])
    }
    gl.useProgram(programs[0])
    for (const name in pose) {
      const v = pose[name]
      if (!u[name] || name === 'HM') continue
      if (typeof v[0] === 'number') gl.uniform3fv(u[name], v)
      else {
        for (let i = 0; i < v.length; i++) joints.set(v[i], i * 3)
        gl.uniform3fv(u[name], joints, 0, v.length * 3)
      }
    }
    for (let i = 0; i < 9; i++) matrix[i] = pose.HM[i % 3][Math.floor(i / 3)]
    gl.uniformMatrix3fv(u.HM, false, matrix)
    gl.uniform4fv(u.B, balls(pose, bounds))
    gl.uniform2f(u.R, W, H)
    gl.uniform1f(u.dotS, look.dot * k)
    gl.uniform1i(u.outfit, look.outfit || 0)
    gl.uniform1f(u.eyeL, face.eyes || 0)
    gl.uniform1f(u.eyeR, face.eyes || 0)
    gl.uniform1f(u.mouth, face.mouth || 0)
    gl.uniform1f(u.tongue, face.tongue || 0)
    // Each round reads what the rounds before it have painted.
    for (let i = 0; i < 3; i++) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, null)
    }
    rounds.forEach(({ target, size, reads }, stage) => {
      for (const [i, t] of reads) {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, t)
      }
      gl.uniform1i(u.stage, stage)
      gl.bindFramebuffer(gl.FRAMEBUFFER, target)
      gl.viewport(0, 0, Math.ceil(W / size), Math.ceil(H / size))
      area(stage === 2 ? 0 : 3, size)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    })

    gl.bindFramebuffer(gl.FRAMEBUFFER, drawn)
    gl.useProgram(programs[1])
    gl.viewport(0, 0, W, H)
    // The ink pass reuses the tile-depth map for a conservative halo test.
    for (let i = 0; i < 3; i++) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, inkMaps[i])
    }
    gl.uniform1f(at[1].ink, look.ink * k)
    gl.uniform1f(at[1].halo, (look.halo || 0) * k)
    gl.uniform3fv(at[1].oc, face.glow || look.glow || white)
    area(look.ink + (look.halo || 0))
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindFramebuffer(gl.FRAMEBUFFER, output)
    gl.viewport(0, 0, W / 2, H / 2)
    gl.scissor(0, 0, W / 2, H / 2)
    gl.useProgram(programs[2])
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, store[2])
    gl.uniform2f(at[2].R, W / 2, H / 2)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  // Milliseconds for one drawing, measured without holding up the page.
  async function cost(paint, times = 4) {
    // A slow GPU may need thousands of checks. Keep one channel for the
    // whole measurement and yield to other browser tasks between checks.
    const { port1, port2 } = new MessageChannel()
    const wait = (fence, from) =>
      new Promise((done) => {
        port1.onmessage = () => {
          const state = gl.clientWaitSync(fence, 0, 0)
          if (state === gl.WAIT_FAILED || lost()) return done(false)
          if (state !== gl.TIMEOUT_EXPIRED || performance.now() - from > 400) return done(true)
          port2.postMessage(0)
        }
        port2.postMessage(0)
      })
    let best = Infinity
    try {
      for (let i = 0; i < times; i++) {
        const from = performance.now()
        paint()
        const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
        if (!fence) return Infinity
        gl.flush()
        const ok = await wait(fence, from)
        gl.deleteSync(fence)
        if (!ok) return Infinity
        best = Math.min(best, performance.now() - from)
        if (best > 200) break
      }
      return best
    } finally {
      port1.close()
      port2.close()
    }
  }
  return { gl, draw, resize, cost, lost, quit, release }
}
