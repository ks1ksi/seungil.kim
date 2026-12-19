// Inner loop of the no-WebGL worker. Four neighbouring pixels per vector.
// The JS implementation in raster.js is the reference and compatibility path.
#include <wasm_simd128.h>
#include <stdint.h>

using I = int32_t __attribute__((ext_vector_type(4)));
using U = uint32_t __attribute__((ext_vector_type(4)));
using F = float __attribute__((ext_vector_type(4)));
using Pixel = uint32_t;

// Average four solid RGB texels at once without allocating intermediate
// JS images. Separate channels with eight spare bits before summing them.
extern "C" __attribute__((export_name("reduce"))) void reduce(Pixel *pixels, unsigned width) {
  for (unsigned w = width; w > 64; w /= 2) {
    const Pixel *src = pixels + w * w / 6;
    Pixel *dst = pixels + w * w / 24;
    for (unsigned y = 0; y < w / 4; ++y) {
      for (unsigned x = 0; x < w; x += 8) {
        const v128_t p = wasm_v128_load(src + x);
        const v128_t q = wasm_v128_load(src + x + 4);
        const v128_t r = wasm_v128_load(src + x + w);
        const v128_t s = wasm_v128_load(src + x + w + 4);
        const U a = (U)wasm_i32x4_shuffle(p, q, 0, 2, 4, 6), b = (U)wasm_i32x4_shuffle(p, q, 1, 3, 5, 7);
        const U c = (U)wasm_i32x4_shuffle(r, s, 0, 2, 4, 6), d = (U)wasm_i32x4_shuffle(r, s, 1, 3, 5, 7);
        auto box = [&](unsigned mask, unsigned rounding) {
          return (((a & mask) + (b & mask) + (c & mask) + (d & mask) + rounding) >> 2) & mask;
        };
        wasm_v128_store(dst, (v128_t)(box(0xff00ff, 0x020002) | box(0xff00, 0x0200)));
        dst += 4;
      }
      src += w * 2;
    }
  }
}

static F floats(U x) { return __builtin_convertvector(x, F); }
static F channel(U px, unsigned shift) { return floats((px >> shift) & 255u); }
static F positive(F x) { return (F)wasm_f32x4_pmax((v128_t)x, wasm_f32x4_splat(0)); }
static F clamp(F x) {
  return (F)wasm_f32x4_pmin((v128_t)positive(x), wasm_f32x4_splat(1.f));
}
static F smooth(float a, float b, F x) {
  F t = clamp((x - a) * (1.f / (b - a)));
  return t * t * (3.f - 2.f * t);
}
static F mix(F a, F b, F t) { return a + t * (b - a); }
static F tone(F x) {
  F high = positive(x - 183.6f);
  return x - high * high / (71.4f + high);
}
static v128_t rounded(F x) {
  return wasm_i32x4_trunc_sat_f32x4(wasm_f32x4_nearest((v128_t)x));
}

struct Sample {
  U a, b, c, d;
  F fx, fy, latitude;
  F rgb(unsigned shift) const {
    const F top = mix(channel(a, shift), channel(b, shift), fx);
    const F bottom = mix(channel(c, shift), channel(d, shift), fx);
    return mix(top, bottom, fy);
  }
};

static Sample sample(const Pixel *pixels, const uint16_t *u, const uint32_t *vertical, unsigned scroll) {
  const U lookup = (U)wasm_v128_load(vertical);
  // Projection packs width/64 into bits 26..31. Levels are
  // contiguous, smallest first, starting at floor(width²/6) texels.
  const U w = (lookup >> 26) * 64u;
  // w*w is a power of four. Accumulate all smaller mip areas without
  // division: w²/8 + w²/32 + ... selects every other bit below w²/4.
  const U rowBase = ((w * w - 1u) >> 2) & 0xaaaaaaaau;
  // Wrapping in unsigned arithmetic is also correct for negative scroll.
  const U x = ((U)wasm_u32x4_extend_low_u16x8(wasm_v128_load64_zero(u)) + scroll) * w - 32768u;
  const U yi = (lookup >> 16) & 1023u;
  const U xi = x >> 16;
  const U a = rowBase + yi * w + (xi & (w - 1u));
  const U b = rowBase + yi * w + ((xi + 1u) & (w - 1u));
  // Wasm SIMD has no gather. Unroll just the four neighbouring texture reads.
  Sample s;
#pragma clang loop unroll(full)
  for (unsigned i = 0; i < 4; ++i) {
    s.a[i] = pixels[a[i]];
    s.b[i] = pixels[b[i]];
    s.c[i] = pixels[a[i] + w[i]];
    s.d[i] = pixels[b[i] + w[i]];
  }
  s.fx = floats(x & 65535u) * (1.f / 65536.f);
  const U latitude = lookup & 65535u;
  s.latitude = floats(latitude);
  // Compute the small sub-texel difference as integers before converting
  // to float. Subtracting the row after conversion loses bits near the poles.
  const I dy = (I)(latitude * w - yi * 131070u - 65535u);
  const F fy = positive(__builtin_convertvector(dy, F) * (1.f / 131070.f));
  s.fy = (F)wasm_v128_bitselect(wasm_f32x4_splat(.9999f), (v128_t)fy, (v128_t)(dy >= 131070));
  return s;
}

static F weights(const uint8_t *effect) {
  return floats(
      (U)wasm_u32x4_extend_low_u16x8(wasm_u16x8_extend_low_u8x16(wasm_v128_load32_zero(effect))));
}

static U shade(unsigned world, Sample s, U light, U overlay, const uint8_t *effect) {
  F r = s.rgb(0), g = s.rgb(8), b = s.rgb(16);
  F lr = channel(light, 0), lg = channel(light, 8), lb = channel(light, 16);
  const F gain = channel(light, 24) * .005f;
  if (world == 0) { // Caelum
    r = positive(r * 1.12f - 15.3f) * .94f;
    g = positive(g * 1.12f - 15.3f) * 1.02f;
    b = positive(b * 1.12f - 15.3f) * 1.04f;
  } else if (world == 3) { // Vesper
    const F pearl = smooth(.83f * 255, .98f * 255, r);
    r *= .88f + .15f * pearl;
    g *= .88f + .16f * pearl;
    b *= 1.04f - .15f * pearl;
  } else if (world == 2) { // Pelagos
    const F distance = (F)wasm_f32x4_pmin((v128_t)s.latitude, (v128_t)(65535.f - s.latitude));
    const F polar = smooth(.008f * 65535, .035f * 65535, distance);
    r = 220.f + (r - 220.f) * polar;
    g = 249.f + (g - 249.f) * polar;
    b = 245.f + (b - 245.f) * polar;
    const F water = smooth(.03f * 255, .18f * 255, g - r) * smooth(-.12f * 255, .06f * 255, b - g);
    const F specular = water * weights(effect);
    const F shelf = water * smooth(.24f * 255, .58f * 255, g) * (38.f + 33.f * clamp(gain));
    lr += .82f * specular + .024f * shelf;
    lg += .98f * specular + .23f * shelf;
    lb += specular + .29f * shelf;
  } else { // Ember
    const F heat = clamp((.36f - r * (1.f / 255)) * 6.2f);
    const F core = smooth(.72f, 1.f, heat);
    lr = .94f * lr + 255.f * (.68f * heat * heat + .423f * core);
    lg = .89f * lg + 255.f * (.085f * heat * heat + .461f * core);
    lb = .88f * lb + 255.f * (.013f * heat * heat + .108f * core);
    r *= .94f;
    g *= .89f;
    b *= .88f;
  }
  F t = {1, 1, 1, 1};
  if (world == 0 || world == 3)
    t = weights(effect) * (1.f / 255);
  r = lr + r * gain;
  g = lg + g * gain;
  b = lb + b * gain;
  // Skip three vector divisions when none of the 12 channels needs a shoulder.
  if (wasm_v128_any_true((v128_t)((r > 183.6f) | (g > 183.6f) | (b > 183.6f)))) {
    r = tone(r);
    g = tone(g);
    b = tone(b);
  }
  // Saturate to 0..255 while packing the four red, green, blue and alpha
  // lanes. Interleave the channels only once, after narrowing to bytes.
  const auto rg = wasm_i16x8_narrow_i32x4(rounded(r * t + channel(overlay, 0)),
                                         rounded(g * t + channel(overlay, 8)));
  const auto ba = wasm_i16x8_narrow_i32x4(rounded(b * t + channel(overlay, 16)),
                                         (v128_t)(overlay >> 24));
  const auto bands = wasm_u8x16_narrow_i16x8(rg, ba);
  const U rgba = (U)wasm_i8x16_shuffle(bands, bands, 0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15);
  return rgba & (U)((overlay >> 24) != 0);
}

extern "C" __attribute__((export_name("render"))) void
render(unsigned world, unsigned size, const Pixel *pixels, const uint32_t *rows, const uint16_t *u,
       const uint32_t *vertical, const Pixel *light, const Pixel *overlay, const uint8_t *effect,
       uint8_t *output, unsigned scroll) {
  unsigned first = 0;
  for (unsigned j = 0; j < size; ++j) {
    const unsigned begin = rows[j * 2], end = rows[j * 2 + 1];
    // All production spans contain at least four pixels. Overlap the last
    // vector if necessary so neither reads nor writes cross a scanline.
    for (unsigned offset = begin; offset < end; offset += 16) {
      const unsigned dst = offset < end - 16 ? offset : end - 16;
      const unsigned k = first + ((dst - begin) >> 2);
      const Sample texel = sample(pixels, u + k, vertical + k, scroll);
      const U colour =
          shade(world, texel, (U)wasm_v128_load(light + k), (U)wasm_v128_load(overlay + k), effect + k);
      wasm_v128_store(output + dst, (v128_t)colour);
    }
    first += (end - begin) >> 2;
  }
}
