import { $, lowMemory, trigger } from './config.js';
import { clamp, pi, tau, randomSequence } from './math.js';
import { createProgram, staticBuffer, useProgram } from './gl.js';

// One immutable point per star. Size and brightness vary independently,
// without rebuilding paths or uploading the particle array on every frame.
const vertex = `
  attribute vec4 orbit;
  attribute float mass;
  uniform vec2 extent, pointer;
  uniform float density, clock;
  varying lowp vec4 light;
  varying mediump vec3 shape;
  void main(){
    float z=orbit.z, phase=orbit.w;
    vec2 wave=vec2(6.*sin(phase+clock*.13),4.*cos(phase+clock*.08));
    vec2 uv=orbit.xy+z*(13.*pointer+wave)/extent;
    gl_Position=vec4(2.*uv.x-1.,1.-2.*uv.y,0.,1.);
    float sparkle=step(1.17,mass)*step(.77,z);
    float size=ceil((3.6+7.*sparkle)*density);
    gl_PointSize=size;
    shape=vec3(size,max(.42,mass*density*.53),sparkle);
    float a=(.46+.31*sin(clock*(z+.6)+phase))*(.5+.54*z);
    vec3 tint=mix(vec3(.62,.79,1.),vec3(.98,.92,.81),smoothstep(4.7,6.2,phase));
    light=vec4(tint,a);
  }`;
const fragment = `
  precision mediump float;
  varying lowp vec4 light;
  varying mediump vec3 shape;
  void main(){
    vec2 d=abs(gl_PointCoord-.5)*shape.x;
    float k=dot(d,d)/(shape.y*shape.y);
    float energy=exp(-1.35*k)+.11*exp(-.38*k);
    if(shape.z>.5){
      energy+=.48*exp(-min(d.x,d.y)*3.2)*max(0.,1.-max(d.x,d.y)*2./shape.x);
    }
    float alpha=min(1.,light.a*energy);
    gl_FragColor=vec4(light.rgb*alpha,alpha);
  }`;

function points(count) {
  const rng = randomSequence(518811);
  const result = new Float32Array(count * 5);
  for (let i = 0; i < result.length; i += 5) {
    result[i] = rng() * 1.08 - 0.04;
    result[i + 1] = rng() * 1.08 - 0.04;
    result[i + 2] = rng();
    result[i + 3] = rng() * tau;
    result[i + 4] = 0.35 + rng() * 0.95;
  }
  return result;
}

function pointCloud(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: true,
    failIfMajorPerformanceCaveat: true,
    powerPreference: 'low-power',
  });
  if (!gl) return null;
  const program = createProgram(gl, vertex, fragment, ['orbit', 'mass']);
  useProgram(gl, program);
  staticBuffer(gl, points(720));
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 16);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const extent = gl.getUniformLocation(program, 'extent');
  const density = gl.getUniformLocation(program, 'density');
  const pointer = gl.getUniformLocation(program, 'pointer');
  const clock = gl.getUniformLocation(program, 'clock');
  return {
    size(w, h, ratio) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(extent, w, h);
      gl.uniform1f(density, ratio);
    },
    draw(time, x, y, count) {
      gl.uniform2f(pointer, x, y);
      gl.uniform1f(clock, time);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, count);
    },
  };
}

// On memory-constrained devices and without GL, paint one sheet per resize.
// The browser can composite its parallax without rasterizing every star again.
function staticSky(canvas) {
  const ctx = canvas.getContext('2d');
  return {
    size(w, h, ratio, count) {
      if (!ctx) return;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.fillStyle = '#d7ebff';
      const p = points(count);
      for (let i = 0; i < p.length; i += 5) {
        ctx.globalAlpha = 0.24 + 0.25 * p[i + 2];
        ctx.fillRect(p[i] * w, p[i + 1] * h, p[i + 4], p[i + 4]);
      }
    },
    draw(time, x, y) {
      canvas.style.transform = 'translate3d(' + 7 * x + 'px,' + 7 * y + 'px,0)';
    },
  };
}

export function createStars() {
  let canvas = $('stars'),
    field = null;
  const meteor = $('meteor'),
    rng = randomSequence(29571);
  let width = 0,
    height = 0,
    dpr = 0,
    count = 0,
    last = -1,
    px = 0,
    py = 0;
  let shooting = null,
    next = 3.2;

  function fallback() {
    // A canvas that has acquired WebGL cannot be reused for a 2D context.
    const copy = canvas.cloneNode();
    canvas.replaceWith(copy);
    canvas = copy;
    field = staticSky(copy);
    resize(width, height);
  }
  function resize(w, h) {
    width = w;
    height = h;
    if (!field) return;
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt((lowMemory ? 850000 : 2200000) / (w * h)));
    count = clamp(Math.round((w * h) / 3200), 151, 720);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    field.size(w, h, dpr, count);
    last = -1;
  }
  function initialize() {
    try {
      if (!lowMemory) field = pointCloud(canvas);
      if (!field) field = staticSky(canvas);
      else canvas.addEventListener('webglcontextlost', fallback, { once: true });
      resize(width, height);
    } catch {
      fallback();
    }
    canvas.classList.add('ready');
  }
  function draw(time, x, y, paused, constrained) {
    // The sky already contains static stars. Defer the second WebGL context
    // until after the initial reveal, even if motion starts out paused.
    if (!field) {
      if (paused || time < 0.43) return;
      initialize();
    }
    const parallax = !constrained && Math.abs(x - px) + Math.abs(y - py) > 0.035;
    if (last < 0 || time - last >= (constrained ? 0.18 : 0.064) || parallax) {
      last = time;
      if (!constrained || paused) {
        px = x;
        py = y;
      }
      field.draw(time, px, py, count);
    }
    if (paused) return;
    if (time >= next) {
      const speed = 240 + rng() * 210,
        u = 0.25 + 0.78 * rng(),
        slope = 0.39 + rng() * 0.49;
      shooting = {
        x: u * width,
        y: (0.05 + 0.57 * rng()) * height,
        vx: -speed,
        vy: speed * slope,
        at: time,
      };
      meteor.style.width = 0.35 * speed * Math.hypot(1, slope) + 'px';
      trigger('orbit-meteor', clamp(2 * u - 1, -1, 1));
      next = time + 6 + rng() * 9;
    }
    if (!shooting) return;
    const m = shooting,
      t = time - m.at;
    if (t >= 1.1) {
      clear();
      return;
    }
    meteor.style.transform =
      'translate3d(' +
      (m.x + m.vx * t) +
      'px,' +
      (m.y + m.vy * t) +
      'px,0) rotate(' +
      -Math.atan(m.vy / -m.vx) +
      'rad)';
    meteor.style.opacity = String(Math.sin((t * pi) / 1.1) * 0.74);
  }
  function clear() {
    shooting = null;
    meteor.style.opacity = '0';
    last = -1;
  }
  return {
    resize,
    draw,
    clear,
    get moving() {
      return !!shooting;
    },
  };
}
