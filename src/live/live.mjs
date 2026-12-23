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
function ball(points, reach) {
  const c = V.mul(points.reduce(V.add), 1 / points.length)
  return [...c, Math.max(...points.map((p, i) => V.len(V.sub(p, c)) + (reach[i] ?? reach[0])))]
}
export function balls({ L, T, HP, NK, S, S2, hip, chest }) {
  return [
    ...[0, 1, 2, 3].map((i) => ball(L.slice(i * 3, i * 3 + 3), [0.34, 0.27, 0.26])),
    ball(T.slice(0, 4), [0.26]),
    ball(T.slice(3), [0.28]),
    [...HP, 1.06],
    [...NK, 0.47],
    ball([...S, ...S2], [0.2]),
    ball([hip, chest], [0.56]),
  ].flat()
}

export async function live(canvas, look, { patience = 2500, software = false } = {}) {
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
  // Some browsers hand out a processor that only pretends to be a GPU.
  const named = gl.getExtension('WEBGL_debug_renderer_info')
  const renderer = String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
  if (!software && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer)) return null
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null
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
  const quit = () => gl.getExtension('WEBGL_lose_context')?.loseContext()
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
  const frame = (list) => {
    const f = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    list.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0))
    gl.drawBuffers(list.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
    return f
  }
  let W = 0
  let H = 0
  let store = []
  let drawn
  let rounds = []
  function resize(width) {
    const height = Math.round((width * look.h) / look.w)
    if (canvas.width === width && canvas.height === height && W) return false
    for (const t of store) gl.deleteTexture(t)
    for (const { target } of rounds) gl.deleteFramebuffer(target)
    if (drawn) gl.deleteFramebuffer(drawn)
    canvas.width = width
    canvas.height = height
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
    store = [...high, texture(gl.RGBA8, W, H, gl.LINEAR), ...tiles, ...low]
    drawn = frame(store.slice(2, 3))
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE
  }
  const lost = () => gl.isContextLost()
  // Box: the part of the picture that changed, in its own units. The rest of
  // the last frame stays in the textures.
  function draw(pose, face = {}, box) {
    const k = W / look.w
    const all = H / k
    const area = (grow, size = 1) => {
      if (!box) return gl.scissor(0, 0, W, H)
      const [l, t, w, h] = box
      const low = [l - grow, all - t - h - grow].map((v) => Math.floor((v * k) / size))
      const high = [l + w + grow, all - t + grow].map((v) => Math.ceil((v * k) / size))
      gl.scissor(...low, high[0] - low[0], high[1] - low[1])
    }
    const { yaw, ...cam } = look.cam
    gl.useProgram(programs[0])
    const u = at[0]
    for (const [name, v] of Object.entries({ ...cam, ...pose, sun, rim: look.rim }))
      if (u[name] && Array.isArray(v) && name !== 'HM') gl.uniform3fv(u[name], v.flat())
    const m = pose.HM
    gl.uniformMatrix3fv(
      u.HM,
      false,
      [0, 1, 2].flatMap((c) => m.map((row) => row[c])),
    )
    gl.uniform4fv(u.B, balls(pose))
    gl.uniform2f(u.R, W, H)
    gl.uniform1f(u.fov, cam.fov)
    gl.uniform1f(u.dotS, look.dot * k)
    gl.uniform1f(u.day, look.day ? 1 : 0)
    gl.uniform1i(u.outfit, look.outfit || 0)
    gl.uniform1f(u.eyeL, face.eyes || 0)
    gl.uniform1f(u.eyeR, face.eyes || 0)
    gl.uniform1f(u.mouth, face.mouth || 0)
    gl.uniform1f(u.tongue, face.tongue || 0)
    gl.uniform1f(u.tile, TILE)
    // Each round reads what the rounds before it have painted.
    for (const [i, name] of ['C', 'D', 'E'].entries()) {
      gl.uniform1i(u[name], i)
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
    for (const i of [0, 1]) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, store[i])
      gl.uniform1i(at[1]['AB'[i]], i)
    }
    gl.uniform1f(at[1].ink, look.ink * k)
    gl.uniform1f(at[1].halo, (look.halo || 0) * k)
    gl.uniform3fv(at[1].oc, face.glow || look.glow || [1, 1, 1])
    area(look.ink + (look.halo || 0))
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.scissor(0, 0, canvas.width, canvas.height)
    gl.useProgram(programs[2])
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, store[2])
    gl.uniform1i(at[2].A, 0)
    gl.uniform2f(at[2].R, canvas.width, canvas.height)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  // Milliseconds for one drawing, measured without holding up the page.
  async function cost(paint, times = 4) {
    let best = Infinity
    for (let i = 0; i < times; i++) {
      const from = performance.now()
      paint()
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      for (;;) {
        await new Promise((done) => {
          const { port1, port2 } = new MessageChannel()
          port1.onmessage = done
          port2.postMessage(0)
        })
        const state = gl.clientWaitSync(fence, 0, 0)
        if (state === gl.WAIT_FAILED || lost()) return Infinity
        if (state !== gl.TIMEOUT_EXPIRED || performance.now() - from > 400) break
      }
      gl.deleteSync(fence)
      best = Math.min(best, performance.now() - from)
      if (best > 200) break
    }
    return best
  }
  return { gl, draw, resize, cost, lost, quit }
}
