// Playwright serializes this function into the page for both artwork
// generation and comparisons with supersampled reference pixels.
export function setup(fragment) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { antialias: false, depth: false });
  if (!gl) throw Error('WebGL unavailable for painting the covers');
  if (gl.getExtension('OES_standard_derivatives') && gl.getExtension('EXT_shader_texture_lod')) {
    fragment =
      '#extension GL_OES_standard_derivatives : enable\n#extension GL_EXT_shader_texture_lod : enable\n#define PERIODIC_LOD 1\n' +
      fragment;
  }
  const program = gl.createProgram();
  const vertex = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  for (const [type, body] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const module = gl.createShader(type);
    gl.shaderSource(module, body);
    gl.compileShader(module);
    if (!gl.getShaderParameter(module, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(module));
    gl.attachShader(program, module);
  }
  gl.bindAttribLocation(program, 0, 'p');
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u = (name) => gl.getUniformLocation(program, 'u' + name);
  gl.uniform1i(u('Surface'), 0);
  gl.uniform1i(u('Rings'), 1);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, Float32Array.of(-1, -1, 3, -1, -1, 3), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const textures = [gl.createTexture(), gl.createTexture()];
  window.upload = async ([index, uri]) => {
    const image = new Image();
    image.src = uri;
    await image.decode();
    gl.activeTexture(gl.TEXTURE0 + index);
    gl.bindTexture(gl.TEXTURE_2D, textures[index]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, index ? gl.CLAMP_TO_EDGE : gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (gl.getError()) throw Error('Material upload failed');
  };
  window.pixels = ({ index, params, width, height, radius }) => {
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
    gl.uniform2f(u('Center'), width / 2, height / 2);
    gl.uniform2f(u('Resolution'), width, height);
    gl.uniform1i(u('World'), index);
    gl.uniform1f(u('Radius'), radius);
    gl.uniform1f(u('Incline'), params.incline);
    gl.uniform1f(u('Roll'), params.roll);
    gl.uniform1f(u('Sun'), params.sun);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const pixels = new Uint8Array(4 * width * height);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    if (gl.getError() || !pixels[4 * (Math.floor(height / 2) * width + width / 2) + 3])
      throw Error('Still did not render');

    return pixels;
  };
  window.still = (args) => {
    const { radius, width, height, quality } = args;
    const pixels = window.pixels(args);
    // Flip WebGL Y. Quantize alpha before unpremultiplication. Preserve faint
    // edges against the dark sky without spending many bits on empty space.
    const levels = radius < 180 ? 10 : 80,
      sky = [5, 10, 20];
    const frame = new ImageData(width, height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const src = 4 * (y * width + x),
          dst = 4 * ((height - 1 - y) * width + x);
        const alpha = pixels[src + 3];
        if (alpha < 3) continue;
        const q = Math.round((255 * Math.ceil((alpha * levels) / 255)) / levels);
        for (let k = 0; k < 3; k++)
          frame.data[dst + k] = (255 * pixels[src + k] + sky[k] * (q - alpha)) / q;
        frame.data[dst + 3] = q;
      }
    }
    const output = document.createElement('canvas');
    output.width = width;
    output.height = height;
    output.getContext('2d').putImageData(frame, 0, 0);
    return output.toDataURL('image/webp', quality);
  };
}
