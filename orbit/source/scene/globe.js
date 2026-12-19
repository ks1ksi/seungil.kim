import { lowMemory, nextFrame } from './config.js';
import { tau } from './math.js';
import { createProgram, useProgram, staticBuffer } from './gl.js';
import { planProjection, coverage, limitsFor } from './projection.js';

// Intersect adjacent tangent lines of a circle and a projected ellipse.
// Taking the larger support in each direction encloses their union even
// at a grazing angle. Only the resulting polygon runs the fragment shader.
const sides = 32;
const vertexSource = `
    precision highp float;
    precision mediump int;
    attribute vec2 point;
    uniform vec2 uCenter, uResolution;
    uniform float uRadius, uRoll, uIncline;
    const int uWorld = ORBIT_WORLD;
    const float halfStep = 3.14159265359 / ${sides}.0;
    float support(vec2 n, float tilt) {
      if (uWorld == 1 || uWorld == 2) return 1.54;
      return max(1.54, 2.47 * length(vec2(n.x, n.y * tilt)));
    }
    void main() {
      float c = cos(halfStep), s = sin(halfStep);
      vec2 tangent = vec2(-point.y, point.x);
      float a = support(point*c - tangent*s, sin(uIncline));
      float b = support(point*c + tangent*s, sin(uIncline));
      vec2 v = point*((a+b)/(2.*c)) + tangent*((b-a)/(2.*s));
      vec2 pos = v*cos(uRoll) + vec2(-v.y, v.x)*sin(uRoll);
      gl_Position = vec4(2.*(pos*uRadius+uCenter)/uResolution-1., 0., 1.);
    }`;

function texture(gl, unit, image) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, unit === 0 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    // A surface replaces an existing map transactionally. Its upload must
    // succeed before the old texture can be evicted. The initial ring
    // texture is checked separately after the driver has processed the link.
    if (unit === 0 && gl.getError() !== gl.NO_ERROR) throw Error('Texture upload failed');
  } catch (error) {
    gl.deleteTexture(t);
    throw error;
  }
  return t;
}

export function createGlobe(canvas) {
  const gl = canvas.getContext('webgl', {
    antialias: false,
    preserveDrawingBuffer: false,
    alpha: true,
    premultipliedAlpha: true,
    depth: false,
    // If the browser would emulate GL on a slow CPU, the dedicated
    // software worker keeps input responsive without blocking page paints.
    failIfMajorPerformanceCaveat: typeof Worker === 'function',
    powerPreference: lowMemory ? 'low-power' : 'high-performance',
  });
  if (!gl) return null;
  const maxTexture = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const maxBuffer = Math.min(
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
    ...gl.getParameter(gl.MAX_VIEWPORT_DIMS)
  );
  // Query capabilities together, before image uploads can queue GPU work.
  const asyncCompile = gl.getExtension('KHR_parallel_shader_compile');
  const gradients =
    gl.getExtension('OES_standard_derivatives') && gl.getExtension('EXT_shader_texture_lod');
  const extensions = gradients
    ? '#extension GL_OES_standard_derivatives : enable\n#extension GL_EXT_shader_texture_lod : enable\n#define PERIODIC_LOD 1\n'
    : '';
  const limits = limitsFor(maxBuffer, lowMemory);
  const programs = new Map(),
    textures = new Map();
  let locations,
    fragment,
    vertices,
    rings,
    disposed = false,
    verify = false,
    plan,
    priorScale,
    priorWorld;
  let activePath;

  async function initialize(code, belt, world) {
    if (disposed) return;
    fragment = code;
    const fan = new Float32Array((sides + 2) * 2);
    for (let i = 0; i <= sides; i++) {
      const radians = (tau * i) / sides;
      fan[2 * i + 2] = Math.cos(radians);
      fan[2 * i + 3] = Math.sin(radians);
    }
    vertices = staticBuffer(gl, fan);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    rings = texture(gl, 1, belt);
    const linked = prepare(world);
    gl.flush();
    await Promise.all([nextFrame(), linked]);
    if (!disposed && gl.getError() !== gl.NO_ERROR) throw Error('Ring texture upload failed');
  }

  // Compile only the requested world. A constant lets the driver remove
  // unrelated materials, shadow lookups and noise from every fragment.
  async function prepare(world) {
    let entry = programs.get(world);
    if (!entry) {
      const define = '#define ORBIT_WORLD ' + world + '\n';
      const program = createProgram(gl, define + vertexSource, extensions + define + fragment, ['point']);
      entry = { program, ready: waitForLink(program) };
      programs.set(world, entry);
    }
    return entry.ready;
  }

  async function waitForLink(program) {
    while (
      !disposed &&
      asyncCompile &&
      !gl.getProgramParameter(program, asyncCompile.COMPLETION_STATUS_KHR)
    )
      await nextFrame();
  }

  function activate(world) {
    const entry = programs.get(world);
    const { program } = entry;
    if (!entry.locations) {
      useProgram(gl, program);
      const uniforms = {};
      for (const key of ['Center', 'Resolution', 'Radius', 'Rotation', 'Incline', 'Roll', 'Sun', 'Clock'])
        uniforms[key] = gl.getUniformLocation(program, 'u' + key);
      gl.uniform1i(gl.getUniformLocation(program, 'uSurface'), 0);
      gl.uniform1i(gl.getUniformLocation(program, 'uRings'), 1);
      entry.locations = uniforms;
    } else gl.useProgram(program);
    locations = entry.locations;
    priorWorld = world;
    // Uniforms are program-local even when both worlds share a viewport.
    plan = null;
  }

  function useMap(path, image) {
    if (path === activePath) return;
    let entry = textures.get(path);
    if (entry) {
      textures.delete(path);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, entry.texture);
    } else {
      try {
        entry = { texture: texture(gl, 0, image), pixels: image.naturalWidth * image.naturalHeight };
      } catch (error) {
        // An optional high-resolution upload may fail. The current map
        // remains drawable while we retain it or try a smaller tier.
        if (activePath) gl.bindTexture(gl.TEXTURE_2D, textures.get(activePath).texture);
        throw error;
      }
    }
    activePath = path;
    textures.set(path, entry);
    // At most two maps. A 4096x2048 texture with mipmaps uses ~43 MiB by itself.
    let pixels = 0,
      retained = 0;
    for (const [key, record] of [...textures].reverse()) {
      pixels += record.pixels;
      retained++;
      if (key !== path && (lowMemory || pixels > 4_194_304 || retained > 2)) {
        gl.deleteTexture(record.texture);
        textures.delete(key);
      }
    }
    verify = true;
  }

  function resize(next) {
    const { cx, cy, radius: r, width, height } = next;
    const old = plan;
    plan = next;
    if (
      old &&
      old.cx === cx &&
      old.cy === cy &&
      old.radius === r &&
      old.width === width &&
      old.height === height
    )
      return;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    // CSS Y grows downward, WebGL Y grows upward.
    canvas.style.width = (20 * width) / r + '%';
    canvas.style.left = 50 - (20 * cx) / r + '%';
    canvas.style.height = (20 * height) / r + '%';
    canvas.style.top = 50 - (20 * (height - cy)) / r + '%';
    gl.viewport(0, 0, width, height);
    gl.uniform2f(locations.Center, cx, cy);
    gl.uniform2f(locations.Resolution, width, height);
    gl.uniform1f(locations.Radius, r);
    verify = true;
  }

  function draw(view, scale, replan) {
    const changed = priorWorld !== view.world;
    if (changed) activate(view.world);
    if (
      changed ||
      replan ||
      !plan ||
      plan.transition !== view.transition ||
      scale !== priorScale ||
      (!view.active && plan.expand)
    ) {
      resize(planProjection(view, limits, scale));
      priorScale = scale;
    } else {
      const grow = coverage(plan, view);
      if (grow) resize(planProjection(view, limits, scale, plan.expand | grow));
    }
    gl.uniform1f(locations.Rotation, view.spin % 1);
    gl.uniform1f(locations.Incline, view.tilt);
    gl.uniform1f(locations.Roll, view.angle);
    gl.uniform1f(locations.Sun, view.sun);
    gl.uniform1f(locations.Clock, view.time);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_FAN, 0, sides + 2);
    if (verify) {
      verify = false;
      if (
        gl.getError() !== gl.NO_ERROR ||
        gl.drawingBufferWidth !== canvas.width ||
        gl.drawingBufferHeight !== canvas.height
      ) {
        throw Error('WebGL drawing buffer unavailable');
      }
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    if (!gl.isContextLost()) {
      gl.useProgram(null);
      for (const { program } of programs.values()) gl.deleteProgram(program);
      if (vertices) gl.deleteBuffer(vertices);
      if (rings) gl.deleteTexture(rings);
      for (const record of textures.values()) gl.deleteTexture(record.texture);
      canvas.width = canvas.height = 1;
    }
    programs.clear();
    textures.clear();
  }
  return { maxTexture, initialize, prepare, useMap, has: (path) => textures.has(path), draw, dispose };
}
