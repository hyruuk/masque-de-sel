// Small 3D gas solver that bakes the fire, blast and smoke flipbooks seen by the game camera (orthographic, 50 degrees).
// Build and run through bake.py. Axes: x east, y north (away from the camera), z up. One unit = the width of the box.
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <xmmintrin.h>
#include <omp.h>
#define F float
#define PAR _Pragma("omp parallel for schedule(static)")
static int X, Y, Z, N; static F H;
#define I(x, y, z) ((x) + X * ((y) + Y * (z)))
static F *u, *v, *w, *u0, *v0, *w0, *T, *S, *D, *a, *b, *p, *dv, *Ls, *Lf, *cx, *cy, *cz;
static F *mk(void) { return calloc(N, sizeof(F)); }
static inline F cl(F q, F l, F h) { return q < l ? l : q > h ? h : q; }
static inline F sm(F q) { q = cl(q, 0, 1); return q * q * (3 - 2 * q); }
static inline F hash(int x, int y, int z, int s) { unsigned h = x * 374761393u + y * 668265263u + z * 2147483647u + s * 1274126177u; h = (h ^ (h >> 13)) * 1274126177u; h ^= h >> 16; return (h & 0xffffff) / 16777215.f; }
static F noise(F x, F y, F z, int s) { int i = floorf(x), j = floorf(y), k = floorf(z); F f = sm(x - i), g = sm(y - j), h = sm(z - k), r = 0; for (int c = 0; c < 8; c++) r += hash(i + (c & 1), j + (c >> 1 & 1), k + (c >> 2), s) * (c & 1 ? f : 1 - f) * (c >> 1 & 1 ? g : 1 - g) * (c >> 2 ? h : 1 - h); return r; }
static F fbm(F x, F y, F z, int s, int o) { F r = 0, m = 1, t = 0; for (int i = 0; i < o; i++) { r += m * noise(x, y, z, s + i); t += m; m *= .55f; x *= 2.03f; y *= 2.03f; z *= 2.03f; } return r / t; }
static inline F tri(const F *q, F x, F y, F z) {
  x = cl(x, 0, X - 1.001f); y = cl(y, 0, Y - 1.001f); z = cl(z, 0, Z - 1.001f); int i = x, j = y, k = z; F f = x - i, g = y - j, h = z - k; const F *c = q + I(i, j, k), *d = c + X * Y;
  return ((c[0] * (1 - f) + c[1] * f) * (1 - g) + (c[X] * (1 - f) + c[X + 1] * f) * g) * (1 - h) + ((d[0] * (1 - f) + d[1] * f) * (1 - g) + (d[X] * (1 - f) + d[X + 1] * f) * g) * h; }
// Semi-Lagrangian step; `sharp` adds a clamped MacCormack correction, which keeps the small curls alive.
static void adv(F **q, F dt, int sharp) {
  F k = dt / H; const F *s = *q;
  PAR for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { int i = I(x, y, z); a[i] = tri(s, x - u0[i] * k, y - v0[i] * k, z - w0[i] * k); }
  if (sharp) {
    PAR for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { int i = I(x, y, z); F px = cl(x - u0[i] * k, 0, X - 1.001f), py = cl(y - v0[i] * k, 0, Y - 1.001f), pz = cl(z - w0[i] * k, 0, Z - 1.001f), back = tri(a, x + u0[i] * k, y + v0[i] * k, z + w0[i] * k), r = a[i] + .5f * (s[i] - back), lo = 1e9, hi = -1e9;
      int j = I((int)px, (int)py, (int)pz); for (int c = 0; c < 8; c++) { F q1 = s[j + (c & 1) + (c >> 1 & 1) * X + (c >> 2) * X * Y]; if (q1 < lo) lo = q1; if (q1 > hi) hi = q1; } b[i] = cl(r, lo, hi); }
    F *t = *q; *q = b; b = t;
  } else { F *t = *q; *q = a; a = t; }
}
static void project(F dt, int it) {
  PAR for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1; x < X - 1; x++) { int i = I(x, y, z); b[i] = .5f * (u[i + 1] - u[i - 1] + v[i + X] - v[i - X] + w[i + X * Y] - (z == 1 ? 0 : w[i - X * Y])) * H - dv[i] * H * H; }
  for (int n = 0; n < it; n++) for (int c = 0; c < 2; c++) {
    PAR for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1 + ((y + z + c) & 1); x < X - 1; x += 2) { int i = I(x, y, z); F down = z == 1 ? p[i] : p[i - X * Y], g = (p[i + 1] + p[i - 1] + p[i + X] + p[i - X] + p[i + X * Y] + down - b[i]) / 6; p[i] += 1.75f * (g - p[i]); }
  }
  PAR for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1; x < X - 1; x++) { int i = I(x, y, z); u[i] -= .5f * (p[i + 1] - p[i - 1]) / H; v[i] -= .5f * (p[i + X] - p[i - X]) / H; w[i] -= .5f * (p[i + X * Y] - (z == 1 ? p[i] : p[i - X * Y])) / H; if (z == 1 && w[i] < 0) w[i] = 0; }
}
static void swirl(F e, F dt) {
  PAR for (int z = 1; z < Z - 1; z++) for (int y = 1; y < Y - 1; y++) for (int x = 1; x < X - 1; x++) { int i = I(x, y, z), Q = X * Y; cx[i] = (w[i + X] - w[i - X] - v[i + Q] + v[i - Q]) * .5f; cy[i] = (u[i + Q] - u[i - Q] - w[i + 1] + w[i - 1]) * .5f; cz[i] = (v[i + 1] - v[i - 1] - u[i + X] + u[i - X]) * .5f; a[i] = sqrtf(cx[i] * cx[i] + cy[i] * cy[i] + cz[i] * cz[i]); }
  PAR for (int z = 2; z < Z - 2; z++) for (int y = 2; y < Y - 2; y++) for (int x = 2; x < X - 2; x++) { int i = I(x, y, z), Q = X * Y; F gx = a[i + 1] - a[i - 1], gy = a[i + X] - a[i - X], gz = a[i + Q] - a[i - Q], l = 1 / (sqrtf(gx * gx + gy * gy + gz * gz) + 1e-5f); gx *= l; gy *= l; gz *= l; F k = e * dt / H * .02f; u[i] += k * (gy * cz[i] - gz * cy[i]); v[i] += k * (gz * cx[i] - gx * cz[i]); w[i] += k * (gx * cy[i] - gy * cx[i]); }
}
static void blur(F *q, int r) { // box blur along the three axes, twice
  for (int n = 0; n < 2; n++) for (int ax = 0; ax < 3; ax++) { int L = ax == 0 ? X : ax == 1 ? Y : Z, st = ax == 0 ? 1 : ax == 1 ? X : X * Y, A = ax == 0 ? Y : X, B = ax == 2 ? Y : Z, sa = ax == 0 ? X : 1, sb = ax == 2 ? X : X * Y;
    PAR for (int m = 0; m < B; m++) { F t[1024]; for (int l = 0; l < A; l++) { F *c = q + l * sa + m * sb, s = 0; for (int i = -r; i < L; i++) { if (i + r < L) s += c[(i + r) * st]; if (i - r - 1 >= 0) s -= c[(i - r - 1) * st]; if (i >= 0) t[i] = s / (2 * r + 1); } for (int i = 0; i < L; i++) c[i * st] = t[i]; } } }
}
static void ramp(F t, F *c) { // heat to light, linear
  F k = cl(t, 0, 1.25f), e = k * k * k * k; c[0] = 9 * e; c[1] = 9 * e * cl(.08f + .32f * k * k, 0, .58f); c[2] = 9 * e * cl(.32f * (k - .55f), 0, .3f); }
/** What the camera sees: premultiplied linear colour and cover, `pw` x `ph` pixels, `s0` = screen height of the bottom edge. */
static void shoot(F *out, int pw, int ph, F s0, F ext, F heat, F fill, F glow) {
  const F C = cosf(50 * M_PI / 180), K = sinf(50 * M_PI / 180), hz = Z * H, hy = Y * H;
  PAR for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) Ls[I(x, y, Z - 1)] = 0;
  for (int z = Z - 2; z >= 0; z--) { PAR for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { F fx = cl(x - .85f, 0, X - 1.01f), fy = cl(y + .5f, 0, Y - 1.01f); int i = fx, j = fy; F f = fx - i, g = fy - j; F r = 0; for (int c = 0; c < 4; c++) { int q = I(i + (c & 1), j + (c >> 1), z + 1); r += (Ls[q] + (S[q] + D[q]) * H * 1.4f) * (c & 1 ? f : 1 - f) * (c >> 1 ? g : 1 - g); } Ls[I(x, y, z)] = r; } }
  PAR for (int i = 0; i < N; i++) { F t = cl(T[i], 0, 1.2f); Lf[i] = t * t * t; } blur(Lf, X / 18);
  F ds = H * .75f, dm = hz * K + hy * C; int n = dm / ds;
  PAR for (int j = 0; j < ph; j++) for (int i = 0; i < pw; i++) {
    F s = s0 + (ph - .5f - j) / pw, x = (i + .5f) / pw / H, tr = 1, r[3] = {0};
    for (int q = 0; q < n && tr > .01f; q++) {
      F d = hz * K + hy * .5f * C - q * ds, z = s * C + d * K, y = s * K - d * C + hy * .5f; if (z < 0 || z >= hz || y < 0 || y >= hy) continue; z /= H; y /= H;
      F so = tri(S, x, y, z), du = tri(D, x, y, z), t = tri(T, x, y, z); if (so + du + t < .002f) continue;
      F c[3], k = (so + du) * ext * ds, al = 1 - expf(-k), li = expf(-tri(Ls, x, y, z) * ext * .55f), g = tri(Lf, x, y, z) * fill, m = du / (so + du + 1e-5f);
      F alb[3] = {.085f + .27f * m, .075f + .19f * m, .078f + .13f * m}, amb[3] = {.50f, .46f, .66f}, sun[3] = {3.3f, 2.5f, 1.75f}, fir[3] = {9, 3.1f, .7f}; ramp(t * heat, c);
      F e = 1 - expf(-cl(t * heat - .08f, 0, 1) * 9 * ds * 6);
      for (int l = 0; l < 3; l++) r[l] += tr * (al * alb[l] * (amb[l] * (.55f + .45f * z / Z) + sun[l] * li + fir[l] * g) + c[l] * ds * glow);
      tr *= (1 - al) * (1 - e * .5f);
    }
    F *o = out + 4 * (j * pw + i); for (int l = 0; l < 3; l++) o[l] = r[l]; o[3] = 1 - tr;
  }
}
int main(int ac, char **av) {
  _Pragma("omp parallel") _mm_setcsr(_mm_getcsr() | 0x8040); // tiny numbers count as zero: they are a hundred times slower
  const char *kind = av[1]; int seed = atoi(av[2]), nx = atoi(av[3]), fr = atoi(av[4]), pw = atoi(av[5]), ph = atoi(av[6]); FILE *f = fopen(av[7], "wb");
  int fire = !strcmp(kind, "fire"), blast = !strcmp(kind, "blast"); X = nx; Y = blast ? nx : nx * 3 / 4; Z = blast ? nx * 9 / 8 : nx * 7 / 4; N = X * Y * Z; H = 1.f / X;
  F **all[] = {&u, &v, &w, &u0, &v0, &w0, &T, &S, &D, &a, &b, &p, &dv, &Ls, &Lf, &cx, &cy, &cz}; for (int i = 0; i < 18; i++) *all[i] = mk();
  F *img = malloc(sizeof(F) * 4 * pw * ph), s0 = blast ? -.36f : fire ? -.2f : -.16f, fps = blast ? 20 : fire ? 24 : 12, time = 0; int sub = blast ? 5 : 3, warm = blast ? 0 : fire ? 40 : 72; F dt = 1 / fps / sub;
  for (int n = -warm; n < fr; n++) {
    for (int q = 0; q < sub; q++, time += dt) {
      F cxm = blast ? .5f : fire ? .5f : .26f, hy = Y * H * .5f; memset(dv, 0, N * sizeof(F));
      PAR for (int z = 0; z < Z; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) {
        int i = I(x, y, z); F px = x * H - cxm, py = y * H - hy, pz = z * H;
        if (fire && pz < .16f) { // several tongues that wander, die and start again
          F r = sqrtf(px * px + py * py * 1.3f), m = fbm(px * 7 + seed, py * 7, pz * 5 - time * 2.6f, seed * 17, 3), g = noise(px * 3.4f + 9, py * 3.4f, time * 1.5f, seed * 31), h = sm((.2f - r) * 9 + (g - .5f) * 2.6f) * sm((m - .42f) * 7) * sm((.16f - pz) * 14);
          if (h > .05f) { T[i] += (1.18f * h - T[i]) * cl(dt * 26, 0, 1) * (h * 1.18f > T[i]); S[i] += h * dt * 1.6f; w[i] += h * dt * 5; } }
        if (!fire && !blast && pz < .1f) { F r = sqrtf(px * px + py * py), h = sm((.038f - r) * 44) * (.35f + 1.2f * fbm(px * 9, py * 9, time * 1.7f, seed * 13, 3)); if (h > .02f) { S[i] += h * dt * 60; T[i] = fmaxf(T[i], h * .85f); w[i] += h * dt * 9; } }
        if (blast && time < .13f) {
          F r = sqrtf(px * px + py * py + (pz - .1f) * (pz - .1f) * 1.2f), an = fbm(px / (r + .02f) * 2.4f + seed * 3, py / (r + .02f) * 2.4f, (pz - .1f) / (r + .02f) * 2.4f, seed * 71, 5), R = .035f + .13f * powf(cl((an - .28f) * 2.4f, 0, 1.4f), 1.8f), h = sm((R - r) * 26);
          if (h > .01f) { T[i] = fmaxf(T[i], 1.45f * h * (.5f + .75f * fbm(px * 22, py * 22, pz * 22, seed * 7, 3))); S[i] = fmaxf(S[i], 2.5f * h * (an + .2f)); dv[i] = h * 38 * (.2f + 1.6f * an); w[i] += h * dt * 14; F q1 = dt * 60 * h * an; u[i] += px / (r + .01f) * q1; v[i] += py / (r + .01f) * q1; w[i] += fabsf(pz) / (r + .01f) * q1 * 1.3f; }
          F rr = sqrtf(px * px + py * py), k = sm((.2f - rr) * 14) * sm((.03f - pz) * 60) * (.4f + fbm(px * 14, py * 14, 3, seed * 5, 3)); D[i] += k * dt * 90; u[i] += px * k * dt * 420; v[i] += py * k * dt * 420; }
      }
      swirl(blast ? 14 : fire ? 11 : 7, dt);
      PAR for (int z = 1; z < Z - 1; z++) for (int y = 0; y < Y; y++) for (int x = 0; x < X; x++) { int i = I(x, y, z); F px = x * H, py = y * H, pz = z * H;
        w[i] += dt * (T[i] * (blast ? 2.3f : fire ? 7.5f : 4.5f) + S[i] * (blast || fire ? 0 : .05f) - D[i] * .03f);
        F act = cl(T[i] * 3 + S[i] * .3f, 0, 1); if (act > .02f) { F k = dt * act * (fire ? 17 : blast ? 20 * expf(-time * 1.6f) + 3 : 5), sc = fire ? 7 : blast ? 9 : 6; u[i] += k * (fbm(px * sc, py * sc, pz * sc - time * 2, seed + 3, 2) - .5f); v[i] += k * (fbm(px * sc, py * sc, pz * sc - time * 2, seed + 5, 2) - .5f); w[i] += .7f * k * (fbm(px * sc, py * sc, pz * sc - time * 2, seed + 7, 2) - .5f); }
        F wind = fire ? .16f : blast ? .10f + .25f * pz : .05f + .17f * pz; u[i] += (wind - u[i]) * dt * (blast ? .5f : .9f); F edge = sm((fmaxf(fabsf(px - .5f) * 2, fabsf(py / (Y * H) - .5f) * 2) - .86f) * 7) + sm((pz / (Z * H) - .9f) * 10); edge = cl(1 - edge * dt * 14, 0, 1); S[i] *= edge; T[i] *= edge; D[i] *= edge; }
      project(dt, 26); F *t; memcpy(u0, u, N * sizeof(F)); memcpy(v0, v, N * sizeof(F)); memcpy(w0, w, N * sizeof(F)); (void)t;
      adv(&u, dt, 0); adv(&v, dt, 0); adv(&w, dt, 0); adv(&T, dt, 1); adv(&S, dt, 1); adv(&D, dt, 1);
      PAR for (int i = 0; i < N; i++) { F t1 = T[i], c = fire ? dt * (1.15f + 1.9f * (1 - cl(t1, 0, 1))) : blast ? dt * (.42f + .42f * (1 - cl(t1, 0, 1))) : dt * 2.6f; T[i] = fmaxf(0, t1 - c); if (fire) { S[i] += dt * 9 * cl(.2f - fabsf(t1 - .24f), 0, 1); S[i] *= 1 - dt * 1.4f; } else { if (blast) S[i] += dt * 95 * cl(.24f - fabsf(t1 - .38f), 0, 1); S[i] *= 1 - dt * (blast ? .5f + .9f * cl(time - .6f, 0, 3) : .62f); } D[i] *= 1 - dt * (blast ? 1.5f : 0); u[i] *= 1 - dt * (blast ? 1.6f : .2f); v[i] *= 1 - dt * (blast ? 1.6f : .2f); w[i] *= 1 - dt * (blast ? 1.1f : .2f); }
    }
    if (n >= 0) { shoot(img, pw, ph, s0, fire ? 3.2f : blast ? 5.5f : 4.6f, fire ? 1 : blast ? 1 : .9f, fire ? .5f : .9f, fire ? 4.6f : 9); fwrite(img, sizeof(F), 4 * pw * ph, f); }
  }
  fclose(f); return 0;
}
