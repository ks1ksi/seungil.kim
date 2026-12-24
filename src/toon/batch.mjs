// One WebGL context for the whole street, including the live cat. The regular
// 2D canvas stays above it for text, dust and other foreground effects.
import { sheet } from './ink.mjs'

export class StreetError extends Error {}

const SLOTS = 16 // WebGL 2 guarantees at least 16 fragment texture units.
const STRIDE = 12
const LIMIT = 128
const vertex = `#version 300 es
layout(location=0) in vec4 box;
layout(location=1) in vec4 source;
layout(location=2) in vec4 turn;
uniform vec2 screen;
out vec2 uv;
flat out vec2 paint;
flat out vec4 line;
flat out vec3 colour;
void main(){
  vec2 corner=vec2(gl_VertexID&1,gl_VertexID>>1);
  vec2 d=corner*box.zw;
  vec2 p=box.xy+mat2(turn.x,turn.y,-turn.y,turn.x)*d;
  if(turn.w<0.) p=floor(box.xy)+corner*(ceil(box.xy+box.zw)-floor(box.xy));
  gl_Position=vec4(p/screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
  uv=source.xy+corner*source.zw;
  paint=turn.zw;
  line=box;
  colour=source.rgb;
}`
// Constant sampler indices work on mobile GLSL ES, too. Premultiplied RGBA
// matches Canvas 2D's source-over and the cat's supersampled render target.
const fragment = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D art[${SLOTS}];
uniform vec2 screen;
in vec2 uv;
flat in vec2 paint;
flat in vec4 line;
flat in vec3 colour;
out vec4 pixel;
void main(){
  int id=int(paint.y);
  if(id<0){
    vec2 p=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y);
    vec2 a=min(p+.5,line.xy+line.zw)-max(p-.5,line.xy);
    pixel=vec4(colour,1.)*max(a.x,0.)*max(a.y,0.);
    return;
  }
  ${Array.from({ length: SLOTS }, (_, i) => `if(id==${i}){pixel=textureLod(art[${i}],uv,0.)*paint.x;return;}`).join('\n')}
  pixel=vec4(0.);
}`

async function program(gl) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile')
  const p = gl.createProgram()
  if (!p) return null
  for (const [type, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type)
    if (!shader) {
      gl.deleteProgram(p)
      return null
    }
    gl.shaderSource(shader, code)
    gl.compileShader(shader)
    gl.attachShader(p, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(p)
  // Keep the 2D game playable while the driver links the street program.
  if (parallel) {
    const start = performance.now()
    while (!gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)) {
      if (gl.isContextLost() || performance.now() - start > 2500) {
        gl.deleteProgram(p)
        return null
      }
      await new Promise((done) => setTimeout(done, 16))
    }
  }
  if (gl.getProgramParameter(p, gl.LINK_STATUS)) return p
  gl.deleteProgram(p)
  return null
}

// The original renderer remains available on unsupported or lost contexts.
export async function street(shared, canvas, refresh) {
  if (!canvas.parentElement) return null
  // If the live model is too expensive, the original cat sheet and the
  // lighter street can still run together. Never request two live contexts.
  const gl =
    shared ??
    document.createElement('canvas').getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      failIfMajorPerformanceCaveat: true,
    })
  if (!gl || gl.isContextLost()) return null
  let world
  try {
    const p = await program(gl)
    if (!p || gl.isContextLost()) return null
    world = new Street(gl, p, canvas)
  } finally {
    if (!world && !shared && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
  if (!shared) {
    world.onLost = refresh
    gl.canvas.addEventListener('webglcontextlost', refresh, { once: true })
  }
  return world
}

class Street {
  constructor(gl, program, overlay) {
    this.gl = gl
    this.overlay = overlay
    this.program = program
    this.max = gl.getParameter(gl.MAX_TEXTURE_SIZE)
    this.vao = gl.createVertexArray()
    this.buffer = gl.createBuffer()
    if (!this.vao || !this.buffer) {
      gl.deleteVertexArray(this.vao)
      gl.deleteBuffer(this.buffer)
      gl.deleteProgram(program)
      throw new StreetError('Street buffers unavailable')
    }
    this.data = new Float32Array(STRIDE * LIMIT)
    this.screen = gl.getUniformLocation(program, 'screen')
    gl.useProgram(program)
    gl.uniform1iv(
      gl.getUniformLocation(program, 'art[0]'),
      Int32Array.from({ length: SLOTS }, (_, i) => i),
    )
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, STRIDE * 4, 16 * i)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.bindVertexArray(null)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    gl.canvas.className = 'rk-world'
    gl.canvas.setAttribute('aria-hidden', 'true')
    this.fixed = []
    this.sprites = new Map()
    this.pages = []
    this.slots = []
    this.generation = this.count = 0
  }
  reset() {
    const gl = this.gl
    for (const sprite of this.sprites.values()) gl.deleteTexture(sprite.texture)
    for (const sprite of this.fixed) gl.deleteTexture(sprite.texture)
    for (const page of this.pages) {
      gl.deleteTexture(page.texture)
      page.c.canvas.width = 1
    }
    this.releasePanel()
    if (this.actor) {
      gl.deleteFramebuffer(this.actor.frame)
      gl.deleteTexture(this.actor.texture)
    }
    this.actor = this.props = null
    this.checked = false
    this.sprites.clear()
    this.fixed.length = this.pages.length = this.slots.length = this.count = 0
  }
  dispose() {
    const gl = this.gl
    gl.canvas.remove()
    this.reset()
    // A shared context goes straight back to drawing the standalone cat.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.bindVertexArray(null)
    gl.disable(gl.BLEND)
    gl.enable(gl.SCISSOR_TEST)
    gl.activeTexture(gl.TEXTURE0)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    gl.useProgram(null)
    gl.deleteVertexArray(this.vao)
    gl.deleteBuffer(this.buffer)
    gl.deleteProgram(this.program)
    if (this.onLost) {
      gl.canvas.removeEventListener('webglcontextlost', this.onLost)
      if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
  make(width, height, smooth = false) {
    const gl = this.gl
    if (width > this.max || height > this.max) throw new StreetError('Street surface too large')
    const texture = gl.createTexture()
    if (!texture) throw new StreetError('Street texture unavailable')
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height)
    const filter = smooth ? gl.LINEAR : gl.NEAREST
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return { texture, width, height }
  }
  upload(sprite, image, width = image.width, height = image.height) {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, sprite.texture)
    // WebGL 2 can take a top-left subrectangle directly from a canvas.
    // Leave unused rows of a previously allocated texture untouched.
    if (width !== image.width || height !== image.height)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, image)
    else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image)
    return sprite
  }
  // The large skies and strips need only one copy. They can be regenerated
  // from the original drawing commands on resize or context loss.
  keep(canvas) {
    const sprite = this.upload(this.make(canvas.width, canvas.height), canvas)
    this.fixed.push(sprite)
    canvas.width = 1
    return sprite
  }
  // Keep the item sheet and the visible roof tiles resident.
  use(image) {
    let sprite = this.sprites.get(image)
    if (!sprite) {
      sprite = this.upload(this.make(image.width, image.height, true), image)
      this.sprites.set(image, sprite)
    }
    sprite.seen = this.generation
    return sprite
  }
  // The existing 2x cat shader still resolves at precisely the same size.
  // Its last pass writes directly into a texture for the street and trails.
  cat(width, height) {
    if (this.actor?.width === width && this.actor.height === height) return this.actor
    const gl = this.gl
    if (this.actor) {
      gl.deleteFramebuffer(this.actor.frame)
      gl.deleteTexture(this.actor.texture)
    }
    const sprite = (this.actor = this.make(width, height, true))
    sprite.frame = gl.createFramebuffer()
    if (!sprite.frame) throw new StreetError('Cat framebuffer unavailable')
    gl.bindFramebuffer(gl.FRAMEBUFFER, sprite.frame)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, sprite.texture, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new StreetError('No cat target')
    return sprite
  }
  begin(k) {
    const { gl, overlay } = this
    if (gl.canvas.width !== overlay.width || gl.canvas.height !== overlay.height) {
      gl.canvas.width = overlay.width
      gl.canvas.height = overlay.height
      if (gl.drawingBufferWidth !== overlay.width || gl.drawingBufferHeight !== overlay.height)
        throw new StreetError('Street size')
    }
    this.k = k
    this.generation++
    this.page = 0
  }
  // A small shared sheet for animated vector details that belong behind
  // Cheese. Integer pixel origins keep the same antialiasing as the stage.
  ink(x, y, w, h) {
    const k = this.k
    const left = Math.floor(x * k) - 2
    const top = Math.floor(y * k) - 2
    const width = Math.ceil((x + w) * k) - left + 2
    const height = Math.ceil((y + h) * k) - top + 2
    let page
    for (;;) {
      page = this.pages[this.page]
      if (!page) {
        const size = Math.max(384, Math.ceil(104 * k), width, height)
        page = this.make(size, size)
        page.c = sheet(size, size)
        this.pages.push(page)
      }
      if (page.seen !== this.generation) {
        page.seen = this.generation
        page.c.resetTransform()
        page.c.clearRect(0, 0, page.width, page.height)
        page.x = page.y = page.right = page.bottom = 0
      }
      if (page.x + width > page.width) {
        page.x = 0
        page.y = page.bottom
      }
      if (page.y + height <= page.height && width <= page.width) break
      this.page++
    }
    this.quad(
      page,
      left,
      top,
      width,
      height,
      1,
      0,
      1,
      page.x / page.width,
      page.y / page.height,
      width / page.width,
      height / page.height,
    )
    page.c.setTransform(k, 0, 0, k, page.x - left, page.y - top)
    page.c.globalAlpha = 1
    page.x += width
    page.right = Math.max(page.right, page.x)
    page.bottom = Math.max(page.bottom, page.y + height)
    page.dirty = true
    return page.c
  }
  // Never upload the visible overlay and clear it in the same frame.
  // Its snapshot can stay visible above the live cat even after clearRect.
  // Only allocate the part of the sky that can hold the tilted title.
  panel(extent, flash) {
    if (!this.closeup) {
      const { width, height } = this.overlay
      const rows = Math.min(height, Math.ceil(extent * this.k) + 1)
      const panel = (this.closeup = this.make(width, rows))
      panel.c = sheet(width, rows)
      if (!panel.c) throw new StreetError('Panel canvas unavailable')
      panel.right = width
      panel.bottom = rows
    }
    const panel = this.closeup
    const { c, width, height } = panel
    c.resetTransform()
    c.clearRect(0, 0, width, height)
    c.setTransform(this.k, 0, 0, this.k, 0, 0)
    panel.dirty = true
    panel.seen = this.generation
    // The last row below the title only contains the opening flash.
    // CLAMP_TO_EDGE repeats its exact premultiplied colour down the screen.
    const cover = flash ? this.overlay.height : height
    this.quad(panel, 0, 0, width, cover, 1, 0, 1, 0, 0, 1, cover / height)
    return c
  }
  releasePanel() {
    if (!this.closeup) return
    this.gl.deleteTexture(this.closeup.texture)
    if (this.closeup.c) this.closeup.c.canvas.width = 1
    this.closeup = null
  }
  // A single instance contains its pixel rectangle, UVs and rotation.
  quad(sprite, x, y, w, h, cosine = 1, sine = 0, alpha = 1, u = 0, v = 0, du = 1, dv = 1) {
    if (this.count === LIMIT) this.flush()
    let slot = -1
    if (sprite) {
      slot = this.slots.indexOf(sprite)
      if (slot < 0) {
        if (this.slots.length === SLOTS) this.flush()
        slot = this.slots.push(sprite) - 1
      }
    }
    const a = this.data
    let i = this.count++ * STRIDE
    a[i++] = x
    a[i++] = y
    a[i++] = w
    a[i++] = h
    a[i++] = u
    a[i++] = v
    a[i++] = du
    a[i++] = dv
    a[i++] = cosine
    a[i++] = sine
    a[i++] = alpha
    a[i] = slot
  }
  prop(image, frame, x, y, scale, cx, cy, angle = 0) {
    const [sx, sy, w, h, ox, oy] = frame
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const k = this.k
    const dx = ox - cx
    const dy = oy - cy
    this.props = this.use(image)
    this.quad(
      this.props,
      (x + (c * dx - s * dy) * scale) * k,
      (y + (s * dx + c * dy) * scale) * k,
      w * scale * k,
      h * scale * k,
      c,
      s,
      1,
      sx / image.width,
      sy / image.height,
      w / image.width,
      h / image.height,
    )
  }
  flush() {
    if (!this.count) return
    const { gl, slots } = this
    for (const sprite of slots) {
      if (sprite.dirty) {
        this.upload(sprite, sprite.c.canvas, sprite.right, sprite.bottom)
        sprite.dirty = false
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height)
    gl.disable(gl.SCISSOR_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.useProgram(this.program)
    gl.uniform2f(this.screen, gl.canvas.width, gl.canvas.height)
    gl.bindVertexArray(this.vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * STRIDE)
    for (let i = 0; i < slots.length; i++) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, slots[i].texture)
    }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count)
    gl.bindVertexArray(null)
    gl.disable(gl.BLEND)
    gl.enable(gl.SCISSOR_TEST)
    gl.activeTexture(gl.TEXTURE0)
    this.count = slots.length = 0
  }
  finish() {
    this.flush()
    if (this.closeup && this.closeup.seen !== this.generation) this.releasePanel()
    // Check the first allocation after a resize, never stall on each draw.
    if (!this.checked) {
      if (this.gl.getError() !== this.gl.NO_ERROR) throw new StreetError('Street setup failed')
      this.checked = true
    }
    for (const [image, sprite] of this.sprites) {
      if (sprite !== this.props && sprite.seen < this.generation - 1) {
        this.gl.deleteTexture(sprite.texture)
        this.sprites.delete(image)
      }
    }
    if (!this.gl.canvas.parentNode) this.overlay.before(this.gl.canvas)
  }
}
