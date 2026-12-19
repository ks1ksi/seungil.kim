// Deterministic procedural material baker for the orbit renderer.
// Compile and render the complete artwork with bash tools/bake.sh.
#include <webp/encode.h>
#include <utility>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cmath>
#include <algorithm>
#include <atomic>
#include <thread>
#include <system_error>
#include <vector>
#include <random>
#include <string>
using namespace std;

// Only independent scanlines run concurrently. Random sequences, additive
// stars and encoding stay ordered, and only one full map is resident at a time.
template <typename Paint> void paintRows(int height, Paint paint) {
  const char *limit = getenv("ORBIT_JOBS");
  const unsigned cap = limit ? clamp(strtol(limit, nullptr, 10), 1L, 16L) : 16;
  const unsigned jobs = clamp(thread::hardware_concurrency(), 1u, cap);
  atomic<int> next{0};
  auto work = [&] {
    constexpr int batch = 4;
    for (int first; (first = next.fetch_add(batch, memory_order_relaxed)) < height;)
      for (int y = first; y < min(first + batch, height); ++y)
        paint(y);
  };
  vector<thread> pool;
  pool.reserve(jobs - 1);
  try {
    for (unsigned i = 1; i < jobs; ++i)
      pool.emplace_back(work);
  } catch (const system_error &) {
    // A constrained build host can finish with the threads it already has.
  }
  work();
  for (auto &worker : pool)
    worker.join();
}

struct Col {
  double r = 0, g = 0, b = 0;
  Col operator+(Col v) const { return {r + v.r, g + v.g, b + v.b}; }
  Col operator*(double v) const { return {r * v, g * v, b * v}; }
  void operator+=(Col v) {
    r += v.r;
    g += v.g;
    b += v.b;
  }
};
double sat(double a) { return clamp(a, 0., 1.); }
template <typename T> T mix(T a, T b, double k) { return a * (1. - k) + b * k; }
double sq(double x) { return x * x; }
double ss(double a, double b, double x) {
  x = sat((x - a) / (b - a));
  return x * x * (3 - 2 * x);
}
double gauss(double x) { return exp(-x * x); }
unsigned hash2(int x, int y) {
  uint32_t a = uint32_t(x) * 0x872d93a1U + uint32_t(y) * 0x672a9ab5U;
  a ^= a >> 16;
  a *= 0x7feb352dU;
  a ^= a >> 15;
  a *= 0x846ca68bU;
  return a ^ (a >> 16);
}
double rnd(int x, int y) { return hash2(x, y) * (2. / 4294967296.) - 1.; }
double noise(double x, double y, int m = 0) {
  int i = floor(x), j = floor(y);
  x -= i;
  y -= j;
  x = x * x * x * (x * (x * 6 - 15) + 10);
  y = y * y * y * (y * (y * 6 - 15) + 10);
  int a = i, b = i + 1;
  if (m) {
    a = i & (m - 1);
    b = (i + 1) & (m - 1);
  }
  return mix(mix(rnd(a, j), rnd(b, j), x), mix(rnd(a, j + 1), rnd(b, j + 1), x), y);
}
double fb(double x, double y, int oct = 7, double gain = .52, int m = 0) {
  double res = 0, k = .6;
  for (int i = 0; i < oct; i++) {
    res += noise(x, y, m) * k;
    if (!m) {
      double ox = x;
      x = 1.6 * x - 1.21 * y + 6.44;
      y = 1.21 * ox + 1.6 * y + 15.61;
    } else {
      x = x * 2 + 67.24;
      y = y * 2 + 23.58;
      m *= 2;
    }
    k *= gain;
  }
  return res;
}
double field(double x, double y, int freq = 8, int oct = 7, double gain = .55) {
  return fb(x * freq, y * freq, oct, gain, freq);
}
struct Img {
  int w, h;
  vector<unsigned char> data;
  Img(int W, int H) : w(W), h(H), data(W * H * 4, 255) {}
  void pix(int x, int y, Col c, double alpha = 255) {
    auto p = &data[(x + y * w) * 4];
    int i = 0;
    for (auto a : {c.r, c.g, c.b, alpha})
      p[i++] = clamp(a + .5, 0., 255.);
  }
  void add(int x, int y, Col c) {
    if (x < 0 || y < 0 || x >= w || y >= h)
      return;
    auto p = &data[(x + y * w) * 4];
    int i = 0;
    for (auto a : {c.r, c.g, c.b}) {
      p[i] = clamp(p[i] + a + .5, 0., 255.);
      i++;
    }
  }
  // PAM hands the exact RGBA bytes to cwebp. Compressing these temporary
  // masters losslessly and decoding each one three times dominated the bake.
  void master(const char *path) const {
    auto f = fopen(path, "wb");
    if (!f) {
      perror(path);
      exit(1);
    }
    int header = fprintf(f, "P7\nWIDTH %d\nHEIGHT %d\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n", w, h);
    size_t written = fwrite(data.data(), 1, data.size(), f);
    if (fclose(f) || header < 0 || written != data.size()) {
      fprintf(stderr, "Cannot write %s\n", path);
      exit(1);
    }
    fprintf(stderr, "%s  %zuk\n", path, written / 1000);
  }
  void losslessWebP(const char *path) const {
    uint8_t *out = nullptr;
    size_t size = WebPEncodeLosslessRGBA(data.data(), w, h, 4 * w, &out);
    if (!size || !out) {
      fprintf(stderr, "Cannot encode %s\n", path);
      exit(1);
    }
    auto f = fopen(path, "wb");
    if (!f) {
      perror(path);
      exit(1);
    }
    size_t written = fwrite(out, 1, size, f);
    WebPFree(out);
    if (fclose(f) || written != size) {
      fprintf(stderr, "Cannot write %s\n", path);
      exit(1);
    }
    fprintf(stderr, "%s  %zuk\n", path, size / 1000);
  }
};
void sky() {
  int W = 2880, H = 1800;
  Img out(W, H);
  vector<double> density(W * H);
  paintRows(H, [&](int j) {
    for (int i = 0; i < W; i++) {
      double u = (double)i / W, v = (double)j / H;
      double x = (u - .675) * 1.6, y = (v - .53);
      double a = .76 * x - .65 * y, b = .65 * x + .76 * y;
      double off = fb(2.4 * x + 3.615, 2.4 * y + 1.28, 7, .52) * .076;
      double thin = b + .045 * sin(a * 8) + off + .006;
      double gas = gauss((thin + .045) / .14) + .43 * gauss((thin - .012) / .24);
      double dust = gauss((thin + .05) / .050) * .67 + .33 * gauss(thin / .18);
      double m = ss(.035, .69, u);
      double uu = a * 3.2 + 3.21, vv = b * 5 + 8.45;
      double p = fb(uu, vv, 7, .61), q = fb(uu * 1.33 + 15.47, vv * 1.36 - 4, 7, .61);
      double n = fb(uu * 1.6 + 1.65 * p, vv * 1.83 + 1.68 * q, 9, .62);
      double f = fb(uu * 3.5 + 3 * p + .7 * n, vv * 5.26 + 3.72 * q + .7 * n, 9, .65);
      double s = fb(42 * a + 3.3 * p, 64 * b + 5.3 * q, 7, .66);
      double streak = fb(82 * a + p, 104 * b + q, 6, .64);
      double opacity = .25 + .75 * ss(-.39, .43, n * .55 + q * .5 + f * .38 + s * .22);
      double area = gas * opacity * pow(max(.02, 1. + .4 * n + .55 * f + .47 * s + .23 * streak), 2.);
      double ridges = pow(1. - min(1., abs(n + .5 * f + .45 * p)), 8.);
      double peak = (area * .63 + dust * (.35 + .6 * f + .4 * s + .23 * streak) * ridges);
      double fog = exp(-1.15 * x * x - 2.5 * y * y) * (.34 + .66 * opacity);
      double hi = gauss((thin + .025) / .024) * max(.0, 1.2 + f + .7 * n + .54 * s);
      double curve = gauss((thin - .195 - .055 * n) / .13) * (.6 + .4 * q);
      double dark = .35 + .65 * ss(.0, .053, abs(thin + .003 + .032 * f + .012 * s));
      double veil = ss(.29, -.05, thin + .083 * p);
      Col col = {2.5, 4.5, 9.5};
      col += Col{3.8, 8, 15.5} * (.26 + fog * 1.32) * (.51 + .64 * m);
      col += Col{6.5, 12, 23} * (.17 + .83 * m) * (peak * .85 + .42 * curve + .3 * gas) * dark;
      col += mix(Col{38, 31, 46}, Col{25, 44, 68}, veil) *
             ((.52 * peak + .21 * hi) * dark * (.095 + .905 * m));
      col += Col{8, 8, 12} * (.5 + .5 * m) * max(.0, (.6 * n + f * .25 + q * .15) * .73);
      double starcloud = (.25 + area * .65 + hi * .65) * gas * dark;
      density[j * W + i] = starcloud;
      col += Col{.85, .87, 1} * ((1.6 + 6 * starcloud) * rnd(i, j));
      out.pix(i, j, col);
    }
  });
  mt19937 gen(341241);
  auto r = [&]() { return gen() * (1. / 4294967296.); };
  auto star = [&](double x, double y, double k, double sz, double spikes) {
    int rad = ceil(sz * (spikes > 0 ? 21 : (sz > 1. ? 10 : 3)));
    double shade = r();
    Col c = mix(Col{.57, .75, 1}, Col{.96, .98, 1}, shade);
    if (shade < .105)
      c = {1, .84, .66};
    for (int j = int(y) - rad; j <= int(y) + rad; j++)
      for (int i = int(x) - rad; i <= int(x) + rad; i++) {
        double u = (i - x) / sz, v = (j - y) / sz, d = sqrt(u * u + v * v);
        double h = gauss(d) * k;
        double g = sz > .7 ? k * (.095 * gauss(d / 2.7) + .023 * gauss(d / 6.2)) : 0;
        if (spikes > 0)
          g += (gauss(u * .28) * gauss(v * 3.) + gauss(v * .28) * gauss(u * 3.) +
                .36 * gauss(v * .11) * gauss(u * 5) + .36 * gauss(u * .11) * gauss(v * 5)) *
               k * spikes;
        out.add(i, j, c * h + Col{.34, .59, 1} * g);
      }
  };
  for (int n = 0; n < 320000; n++) {
    double x = r() * W, y = r() * H;
    double d = density[(int)y * W + (int)x];
    if (n < 306000) {
      if (r() > .015 + d * .57)
        continue;
      star(x, y, (22. + r() * 45) * (.45 + d * .44), .35 + r() * .5, 0);
    } else {
      double p = r(), s = pow(p, 4.9);
      double mag = (45 + 210 * s) * (.65 + r() * .52);
      if (x < W * .39)
        mag *= .67;
      star(x, y, mag, .4 + .75 * r() * .55 + .56 * s, 0.);
    }
  }
  for (int n = 0; n < 74; n++) {
    double x = r() * W, y = r() * H;
    star(x, y, (250 + 185 * r()) * (x < W * .4 ? .75 : 1.), 1.55 + r() * .91, .1 + r() * .5);
  }
  for (auto [x, y] : vector<pair<double, double>>{{.372, .237},
                                                  {.127, .72},
                                                  {.516, .83},
                                                  {.83, .155},
                                                  {.931, .64},
                                                  {.463, .454},
                                                  {.975, .343},
                                                  {.235, .104},
                                                  {.67, .71}})
    star(x * W, y * H, 385, 2.85, .42);
  // Keep the intermediates lossless. Encode each delivery size only once.
  out.master("dist/assets/sky-source.pam");
}
void swirl(double &x, double &y, double x0, double y0, double radius, double power, double aspect = 1.) {
  double u = x - x0;
  u -= round(u);
  double v = (y - y0) * aspect, rad = (u * u + v * v) / (radius * radius);
  if (rad > 7.5)
    return;
  double a = exp(-rad) * power;
  x += u * (cos(a) - 1) - v * sin(a);
  y += (v * (cos(a) - 1) + u * sin(a)) / aspect;
}
struct Vortex {
  double x, y, r, s, aspect;
};
// swirl() rotates within a circle of radius sqrt(7.5)*r in scaled space.
// Each possible hit extends the interval reachable by later vortices.
// Keep the original order and round the bound outwards.
vector<Vortex> reachable(const vector<Vortex> &eddies, double y) {
  vector<Vortex> row;
  double lo = y, hi = y;
  for (const auto &v : eddies) {
    double dy = 2.74 * v.r / v.aspect;
    if (v.y - dy > hi || v.y + dy < lo)
      continue;
    row.push_back(v);
    lo = min(lo, v.y - dy);
    hi = max(hi, v.y + dy);
  }
  return row;
}
Col bands(double x, double y, int k, const vector<Vortex> &eddies) {
  double x0 = x, y0 = y;
  x += .008 * sin(35 * y + .5) + .0018 * cos(115 * y + 3) * cos(6.283185307179586 * x);
  double n = field(x, y, 8, 7), t = field(x, y + 39.32, 16, 7);
  for (auto v : eddies)
    swirl(x, y, v.x, v.y, v.r, v.s, v.aspect);
  y += .0025 * (t + field(x, y, 32, 5)) + .0015 * sin(18.84955592153876 * x - 2.);
  double j = field(x, y, 16, 7), b = field(x, y * 1.5 + 10, 32, 6);
  y += .004 * j + .002 * b;
  x += .0015 * b;
  double lat = y + j * .0029 + n * .002;
  double a = fb(13, lat * 11, 6, .61);
  double c = fb(35, lat * 45, 6, .66);
  double d = fb(43, lat * 220, 6, .62);
  double g = field(x, lat * 5, 32, 6);
  double lit = .49 + .32 * a + .22 * c + .09 * d + .17 * g + .075 * j + .075 * b;
  lit += .051 * sin(42. * lat + 1) + .083 * cos(19 * lat - 1.2) + .08 * gauss((lat - .2) / .084);
  // Narrow filaments follow the warped wind field. Keep all longitude
  // frequencies periodic to join the two ends of the texture seamlessly.
  lit += .037 * field(x0, y0 * 1.6, 256, 4, .62);
  lit += .039 * field(x + g * .003, lat * 5, 128, 5, .58) + .029 * fb(37, lat * 570, 3);
  const double shear = field(x, y * 2.7, 64, 5);
  lit += .038 * gauss((g + .57 * shear) / .078) - .021 * gauss((g + .57 * shear - .12) / .06);
  double w = sat(.48 + 1.32 * (lit - .5));
  Col base = k ? Col{46, 36, 94} : Col{16, 53, 110};
  Col mid = k ? Col{173, 118, 208} : Col{91, 151, 214};
  Col light = k ? Col{255, 221, 190} : Col{223, 240, 255};
  Col cl = w < .5 ? mix(base, mid, 2. * w) : mix(mid, light, 2. * w - 1);
  if (k)
    cl = mix(cl, Col{255, 171, 122}, .6 * ss(.7, 1, abs(c) + .09 * a));
  return cl;
}
Col rock(double x, double y, bool sea) {
  double a = field(x, y + .43, 4, 10, .59), b = field(x, y + 6.8, 8, 9, .61);
  double xx = x + .047 * a, yy = y + .047 * b;
  double c = field(xx, yy, 8, 9, .62);
  double ridges = abs(field(xx - .019 * b, yy + .02 * a, 16, 8, .61));
  double h = .68 * a + .21 * b + .42 * c + .24 * ridges;
  double d = field(xx, yy - 5.4, 64, 6, .67);
  if (!sea) {
    Col land =
        mix(Col{67, 25, 32}, Col{255, 158, 92}, sat(.54 + .61 * c + .34 * a - .36 * ridges + .25 * d));
    land += Col{57, 66, 73} * ss(.16, .52, h);
    land += Col{93, 90, 70} * (.5 * ss(.54, .72, b) + .56 * ss(.45, .52, abs(y - .5) + .042 * b));
    land += Col{45, 38, 35} * (.43 * field(xx, yy, 256, 4) + .43 * d);
    return land;
  }
  double elev = h - .073;
  Col ocean = mix(Col{9, 44, 87}, Col{49, 191, 184}, sat(.18 + .52 * b + .82 * gauss(elev / .079)));
  Col continent = mix(Col{28, 83, 64}, Col{209, 183, 129}, ss(-.05, .41, c + .13 * d));
  double fx = x, fy = y;
  swirl(fx, fy, .54, .38, .042, 6);
  swirl(fx, fy, .413, .598, .058, -5.3);
  swirl(fx, fy, .64, .516, .030, -5.1);
  swirl(fx, fy, .084, .374, .03, 6);
  double cloud =
      field(fx + .02 * a, fy * .99 + .017 * b + 5, 16, 8, .56) + .61 * field(fx, fy * 1.2, 8, 9, .57);
  // Wisps around the cyclones and small breaks in the ice caps.
  double wisps = field(fx, fy, 256, 5, .62);
  double cl = ss(.045, .58, cloud + .32 * d + .2 * c + .099 * wisps);
  Col land = mix(ocean, continent, ss(-.003, .012, elev));
  double ice = ss(.32, .39, abs(y - .5) + .044 * a + .012 * d);
  return mix(land, Col{222, 249, 245} * (1 + .058 * d + .027 * wisps), max(cl * .92, ice));
}
void mapgen(int k, const char *name) {
  mt19937 gen(274735 + k * 5);
  auto r = [&]() { return gen() * (1. / 4294967296.); };
  vector<Vortex> eddies = {
      {.47, .404, .025, -4.6, 2.7}, {.62, .54, .030, 4.7, 2.3},  {.36, .63, .027, 4.2, 3.45},
      {.25, .43, .039, 5.4, 3.1},   {.34, .291, .032, 5.8, 3.2}, {.32, .52, .019, 5., 2.5}};
  for (int i = 0; i < 115; i++)
    eddies.push_back({r(), r() * .88 + .06, .003 + r() * .019, (r() - .5) * 8., 1.7 + r() * 1.35});
  constexpr int W = 4096, H = 2048;
  Img out(W, H);
  const bool gas = k == 0 || k == 3;
  paintRows(H, [&](int j) {
    double y = (j + .5) / H;
    const auto row = gas ? reachable(eddies, y) : vector<Vortex>{};
    for (int i = 0; i < W; i++) {
      double x = (i + .5) / W;
      out.pix(i, j, gas ? bands(x, y, k == 3, row) : rock(x, y, k == 2));
    }
  });
  const string path = string("dist/assets/") + name + "-source.pam";
  out.master(path.c_str());
}
void belt() {
  // Optical depth, albedo and dust colour are independent.
  Img o(2048, 8);
  for (int i = 0; i < 2048; i++) {
    double r = i / 2048. * 1.6 + 1.0;
    double dust = fb(2, r * 139, 5, .62), s = rnd(2, i), f = fb(3, r * 38, 6, .58);
    double d = .051 + .15 * ss(1.08, 1.29, r) + .08 * f;
    if (r > 1.32)
      d = .315 + .098 * f;
    if (r > 1.49)
      d = .75 + .13 * f;
    if (r > 1.62)
      d = .9 + .09 * f;
    if (r > 1.76)
      d = .69 + .12 * f;
    if (r > 1.856)
      d = .19 + .067 * f;
    if (r > 1.939)
      d = .574 + .16 * f;
    if (r > 2.212)
      d = .093 + .025 * f;
    d += .18 * dust + .136 * s;
    static constexpr pair<double, double> gaps[] = {{1.34, .005}, {1.455, .013}, {1.542, .007},
                                                    {1.86, .044}, {1.924, .007}, {1.98, .003},
                                                    {2.13, .02},  {2.18, .004},  {1.699, .004}};
    for (auto [loc, w] : gaps)
      d *= ss(.04, 1, abs(r - loc) / w);
    for (double b : {1.316, 1.65, 1.825, 1.911, 2.101, 2.196, 2.282})
      d += .52 * gauss((r - b) / .0021);
    d *= ss(1.095, 1.28, r) * ss(2.46, 2.25, r);
    double glow = ss(1.12, 1.66, r) * .42 + f * .15 + dust * .19 + .49 + .18 * s;
    for (int j = 0; j < 8; j++)
      o.pix(i, j, {d * 255, glow * 255, (.45 + f * .45 + dust * .213) * 255});
  }
  // Cross-channel chroma subsampling changes optical depth even at quality 100.
  o.losslessWebP("dist/assets/rings.webp");
}
int main(int argc, char **argv) {
  if (argc == 1 || !strcmp(argv[1], "sky"))
    sky();
  const char *names[] = {"caelum", "ember", "pelagos", "vesper"};
  for (int i = 0; i < 4; i++)
    if (argc == 1 || !strcmp(argv[1], "maps") || !strcmp(argv[1], names[i]))
      mapgen(i, names[i]);
  if (argc == 1 || !strcmp(argv[1], "belt"))
    belt();
}
