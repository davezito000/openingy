// Card geometry on a photo – pure functions on {w, h, d:RGBA}, no DOM (also runs in node for tests).
// findQuad: the 4 edges of the card (not of the sleeve, not of the artwork) · warp: perspective straightening
// borders: width of the printed border on each side (centering) · wear: whitening/damage along edges and corners
(function (root) {
'use strict';
const AR = 88 / 63;
const med = a => { if (!a.length) return 0; const b = Float64Array.from(a).sort(), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

function shrink(im, max) {
  const k = Math.min(1, max / Math.max(im.w, im.h)), w = Math.round(im.w * k), h = Math.round(im.h * k), o = new Float32Array(w * h * 3), kx = im.w / w, ky = im.h / h;
  for (let y = 0; y < h; y++) { const y0 = y * ky | 0, y1 = Math.max(y0 + 1, Math.min(im.h, (y + 1) * ky | 0));
    for (let x = 0; x < w; x++) { const x0 = x * kx | 0, x1 = Math.max(x0 + 1, Math.min(im.w, (x + 1) * kx | 0)); let r = 0, g = 0, b = 0, n = 0;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const q = (j * im.w + i) * 4; r += im.d[q]; g += im.d[q + 1]; b += im.d[q + 2]; n++; }
      const p = (y * w + x) * 3; o[p] = r / n; o[p + 1] = g / n; o[p + 2] = b / n; } }
  return {w, h, d:o, k:w / im.w};
}
// bilinear sample of an RGBA image
function px(im, x, y, out) {
  x = clamp(x, 0, im.w - 1.001); y = clamp(y, 0, im.h - 1.001);
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, q = (y0 * im.w + x0) * 4, r = q + im.w * 4, d = im.d, a = (1 - fx) * (1 - fy), b = fx * (1 - fy), c = (1 - fx) * fy, e = fx * fy;
  out[0] = d[q] * a + d[q + 4] * b + d[r] * c + d[r + 4] * e; out[1] = d[q + 1] * a + d[q + 5] * b + d[r + 1] * c + d[r + 5] * e; out[2] = d[q + 2] * a + d[q + 6] * b + d[r + 2] * c + d[r + 6] * e;
  return out;
}
// lines: vertical-ish x = a + t·(y−h/2), horizontal-ish y = a + t·(x−w/2)
function lines(g, w, h, vert, N) {
  const L = vert ? w : h, M = vert ? h : w, T = 31, tmax = 0.3, acc = [new Float32Array(T * L), new Float32Array(T * L)];
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const v = g[y * w + x], m = Math.abs(v); if (m < 5) continue;
    const c = Math.min(m, 40), A = acc[v > 0 ? 0 : 1], p = vert ? x : y, s = (vert ? y : x) - M / 2;
    for (let i = 0; i < T; i++) { const a = Math.round(p - ((i / (T - 1)) * 2 - 1) * tmax * s); if (a >= 0 && a < L) A[i * L + a] += c; }
  }
  const pk = [];
  acc.forEach(A => { for (let i = 0; i < T; i++) for (let a = 1; a < L - 1; a++) { const v = A[i * L + a]; if (v > M * 2.2 && v >= A[i * L + a - 1] && v >= A[i * L + a + 1]) pk.push({a, t:((i / (T - 1)) * 2 - 1) * tmax, v}); } });
  pk.sort((p, q) => q.v - p.v);
  const out = [];
  for (const p of pk) { if (out.length >= N) break; if (!out.some(o => Math.abs(o.a - p.a) < 4 && Math.abs(o.t - p.t) < 0.05)) out.push(p); }
  return out;
}
const cross = (v, z, w, h) => { const y = (z.a + z.t * (v.a - v.t * h / 2 - w / 2)) / (1 - z.t * v.t); return [v.a + v.t * (y - h / 2), y]; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// a dim picture brought to normal brightness, so every threshold means the same in any light
function expose(im) {
  const h = new Uint32Array(256), d = im.d, st = 4 * Math.max(1, Math.floor(im.w * im.h / 20000)); let n = 0, c = 0, p = 255;
  for (let i = 0; i < d.length; i += st) { h[Math.max(d[i], d[i + 1], d[i + 2])]++; n++; }
  while (p > 1 && c < n * 0.04) c += h[p--];
  if (p > 185) return im;
  const g = Math.min(4, 215 / p), T = Uint8ClampedArray.from({length:256}, (_, v) => v * g), o = new Uint8ClampedArray(d.length);
  for (let i = 0; i < d.length; i += 4) { o[i] = T[d[i]]; o[i + 1] = T[d[i + 1]]; o[i + 2] = T[d[i + 2]]; o[i + 3] = 255; }
  return {w:im.w, h:im.h, d:o};
}
// cam: a camera picture – the card never fills it exactly · ms: time limit for live video (edges are sorted from the strongest, so the best ones come first)
function findQuad(im, cam, ms) {
  const t0 = performance.now(), late = k => ms && performance.now() - t0 > ms * k;
  const s = shrink(im, 420), {w, h, d} = s, gx = new Float32Array(w * h), gy = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    let bx = 0, by = 0;
    for (let c = 0; c < 3; c++) { const q = (y * w + x) * 3 + c, u = w * 3;
      const ax = (d[q + 3] - d[q - 3]) * 2 + d[q + 3 - u] - d[q - 3 - u] + d[q + 3 + u] - d[q - 3 + u], ay = (d[q + u] - d[q - u]) * 2 + d[q + u - 3] - d[q - u - 3] + d[q + u + 3] - d[q - u + 3];
      if (Math.abs(ax) > Math.abs(bx)) bx = ax; if (Math.abs(ay) > Math.abs(by)) by = ay; }
    if (Math.abs(bx) > Math.abs(by) * 1.2) gx[y * w + x] = bx / 4; else if (Math.abs(by) > Math.abs(bx) * 1.2) gy[y * w + x] = by / 4;
  }
  const V = lines(gx, w, h, true, 26), H = lines(gy, w, h, false, 26);
  const at = (x, y, o) => { x = clamp(Math.round(x), 0, w - 1); y = clamp(Math.round(y), 0, h - 1); const q = (y * w + x) * 3; o[0] = d[q]; o[1] = d[q + 1]; o[2] = d[q + 2]; return o; };
  const A = [0, 0, 0], B = [0, 0, 0], memo = new Map();
  // one side between two corners: how much of it is a real step (colour inside ≠ outside), and how uniform the inside is
  const side = (p, q, nx, ny, band) => {
    const N = 26; let hit = 0; const ins = [[], [], []], outs = [[], [], []], st = [];
    for (let i = 0; i < N; i++) { const f = 0.07 + 0.86 * i / (N - 1), x = p[0] + (q[0] - p[0]) * f, y = p[1] + (q[1] - p[1]) * f;
      at(x + nx * band, y + ny * band, A); at(x - nx * band, y - ny * band, B);
      const e = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); st.push(e); if (e > 22) hit++;
      for (let c = 0; c < 3; c++) { ins[c].push(A[c]); outs[c].push(B[c]); } }
    const m = ins.map(med), dev = med(ins[0].map((_, i) => Math.hypot(ins[0][i] - m[0], ins[1][i] - m[1], ins[2][i] - m[2])));
    return {hit:hit / N, step:med(st), m, dev};
  };
  let best = null; const cand = [];
  for (const l of V) for (const r of V) {
    if (late(0.5)) break;
    const ww = r.a - l.a; if (ww < w * 0.22 || Math.abs(l.t - r.t) > 0.14) continue;
    for (const t of H) for (const b of H) {
      const hh = b.a - t.a; if (hh < h * 0.25 || Math.abs(t.t - b.t) > 0.14) continue;
      const ar = hh / ww; if (ar < 1.2 || ar > 1.62) continue;
      const q = [cross(l, t, w, h), cross(r, t, w, h), cross(r, b, w, h), cross(l, b, w, h)];
      if (q.some(p => p[0] < -3 || p[1] < -3 || p[0] > w + 2 || p[1] > h + 2)) continue;
      const a2 = (dist(q[0], q[3]) + dist(q[1], q[2])) / (dist(q[0], q[1]) + dist(q[3], q[2])); if (a2 < 1.26 || a2 > 1.54) continue;
      const tilt = Math.abs((l.t + r.t) / 2 + (t.t + b.t) / 2); if (tilt > 0.1) continue; // sides must be roughly perpendicular
      const band = Math.max(2, ww * 0.012), S = [];
      for (const [k, p0, p1, nx, ny] of [['l' + V.indexOf(l), q[0], q[3], 1, 0], ['r' + V.indexOf(r), q[1], q[2], -1, 0], ['t' + H.indexOf(t), q[0], q[1], 0, 1], ['b' + H.indexOf(b), q[3], q[2], 0, -1]]) {
        const key = k + ':' + Math.round(p0[0] / 4) + ',' + Math.round(p0[1] / 4) + ',' + Math.round(p1[0] / 4) + ',' + Math.round(p1[1] / 4);
        let v = memo.get(key); if (!v) memo.set(key, v = side(p0, p1, nx, ny, band)); S.push(v);
      }
      const hits = S.map(x => x.hit), mn = Math.min(...hits); if (mn < 0.35) continue;
      const mean = hits.reduce((x, y) => x + y) / 4, dev = (S[0].dev + S[1].dev + S[2].dev + S[3].dev) / 4, step = med(S.map(x => Math.min(90, x.step)));
      // the printed border has the same colour on all four sides; the artwork does not
      const nm = S.map(x => { const l = Math.max(20, (x.m[0] + x.m[1] + x.m[2]) / 3); return x.m.map(v => v / l * 110); }), lum = S.map(x => (x.m[0] + x.m[1] + x.m[2]) / 3);
      let spread = 0; for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) spread = Math.max(spread, Math.hypot(nm[i][0] - nm[j][0], nm[i][1] - nm[j][1], nm[i][2] - nm[j][2]) + Math.abs(lum[i] - lum[j]) * 0.4);
      const score = mean * 3 + mn * 2 + step / 60 - Math.min(1.6, dev / 22) - Math.min(1.4, spread / 80) - Math.abs(a2 - AR) * 6 + Math.sqrt(ww * hh / (w * h)) * 1.4;
      cand.push({q, score, mn, mean, dev, step, spread});
    }
  }
  // the true outline among the many parallel frames of a card: checked on the full picture
  cand.sort((x, y) => y.score - x.score); const pool = [];
  for (const c of cand) { if (pool.length >= 60) break; if (!pool.some(o => o.q.every((p, i) => dist(p, c.q[i]) < w * 0.012))) pool.push(c); }
  const up = q => q.map(p => [(p[0] + 0.5) / s.k - 0.5, (p[1] + 0.5) / s.k - 0.5]);
  for (const c of pool) { if (late(0.8) && c.gain == null && best !== c && pool.indexOf(c) > 12) { c.score -= 9; Object.assign(c, {round:0, edge:[0]}); continue; } const v = outline(im, up(c.q)); Object.assign(c, v); c.score += v.gain; }
  pool.sort((x, y) => y.score - x.score);
  // around the best few: every side may really lie a few millimetres further out or in
  const seeds = []; for (const c of pool) { if (seeds.length >= 3) break; if (!seeds.some(o => o.q.every((p, i) => dist(p, c.q[i]) < w * 0.06))) seeds.push(c); }
  for (const c of seeds) { const g = grow(im, up(c.q)); if (g && (!best || g.score > best.score)) best = g; if (best && (best.score > 6.3 || late(1))) break; }
  if (best && best.score < 6 && !late(1)) { const g = grow(im, best.q); if (g && g.score > best.score) best = g; }
  if (root.DBG) root.DBG.pool = pool;
  const fine = !!best && best.mn >= 0.5 && best.mean >= 0.68 && (best.score >= 4.6 && best.round > 0.25 ||
    // borderless artwork is never calm along the edge: four complete strong edges with rounded corners are enough
    !cam && best.score >= 3.4 && best.mn >= 0.85 && best.mean >= 0.95 && best.round > 0.42 && Math.min(...best.edge) > 60);
  // the photo may be nothing but the card (a scan, a cropped picture): uniform frame right at the image edge
  if (!cam && Math.abs(h / w - AR) < 0.07 && !fine) {
    const b = Math.max(2, w * 0.018), f = [[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]];
    const S = [side(f[0], f[3], 1, 0, b), side(f[1], f[2], -1, 0, b), side(f[0], f[1], 0, 1, b), side(f[3], f[2], 0, -1, b)], dev = (S[0].dev + S[1].dev + S[2].dev + S[3].dev) / 4;
    if (dev < 30) return {q:[[-0.5, -0.5], [im.w - 0.5, -0.5], [im.w - 0.5, im.h - 0.5], [-0.5, im.h - 0.5]], score:0, ok:dev < 30, full:true, info:{dev, best}};
  }
  if (!best) return null;
  const q = refine(im, best.q);
  return {q, score:best.score, ok:fine, info:best};
}
// candidates for every side within −6…+8 mm of a quad, then the combination that looks most like a card outline
function grow(im, q0) {
  const K = 5, M = 9, W = 63 * K, H = 88 * K, c = warp(im, q0, W, H, M * K), f = homog(q0, W, H), A = [0, 0, 0], B = [0, 0, 0], N = 36, sides = [];
  for (const [L, at] of [[H, (s, o) => [-o, s]], [W, (s, o) => [s, -o]], [H, (s, o) => [W + o, s]], [W, (s, o) => [s, H + o]]]) { // l t r b, o = outwards
    const pk = [];
    for (let o = -6; o <= 8; o += 0.25) for (let t = -8; t <= 8; t++) { let hit = 0, sum = 0; const sl = t * 0.01;
      for (let i = 0; i < N; i++) { const s = L * (0.07 + 0.86 * i / (N - 1)), u = o * K + (s - L / 2) * sl, a = at(s, u - 0.35 * K), b = at(s, u + 0.35 * K); px(c, a[0] + M * K, a[1] + M * K, A); px(c, b[0] + M * K, b[1] + M * K, B); const e = Math.hypot(tone(A[0]) - tone(B[0]), tone(A[1]) - tone(B[1]), tone(A[2]) - tone(B[2])); if (e > 18) hit++; sum += Math.min(60, e); }
      if (hit > N * 0.4) pk.push({o, sl, hit:hit / N, v:hit / N + sum / N / 60}); }
    pk.sort((a, b) => b.v - a.v); const out = []; for (const p of pk) { if (out.length >= 5) break; if (!out.some(x => Math.abs(x.o - p.o) < 0.9)) out.push(p); }
    if (!out.length) return null; sides.push(out);
  }
  const all = [], [Ls, Ts, Rs, Bs] = sides, X = (v, z) => { // v: x = a + sl·(y−H/2), z: y = b + sl·(x−W/2)
    const y = (z.b + z.s * (v.b - v.s * H / 2 - W / 2)) / (1 - z.s * v.s); return f(v.b + v.s * (y - H / 2), y); };
  for (const l of Ls) for (const r of Rs) for (const t of Ts) for (const b of Bs) {
    const vl = {b:-l.o * K, s:-l.sl}, vr = {b:W + r.o * K, s:r.sl}, zt = {b:-t.o * K, s:-t.sl}, zb = {b:H + b.o * K, s:b.sl}, q = [X(vl, zt), X(vr, zt), X(vr, zb), X(vl, zb)];
    const a2 = (dist(q[0], q[3]) + dist(q[1], q[2])) / (dist(q[0], q[1]) + dist(q[3], q[2])); if (a2 < 1.28 || a2 > 1.52) continue;
    const h = [l.hit, r.hit, t.hit, b.hit], mn = Math.min(...h), mean = (h[0] + h[1] + h[2] + h[3]) / 4, st = (l.v + r.v + t.v + b.v) / 4 - mean, base = mean * 3 + mn * 2 + st - Math.abs(a2 - AR) * 8 + (l.o + r.o + t.o + b.o) * 0.03;
    all.push({q, base, mn, mean, a2, s1:base + outline(im, q, false)});
  }
  let best = null; all.sort((x, y) => y.s1 - x.s1);
  for (const c of all.slice(0, 24)) { const o = outline(im, c.q), score = c.base + o.gain; if (!best || score > best.score) best = Object.assign(c, o, {score}); }
  if (root.DBG) (root.DBG.grow = root.DBG.grow || []).push({q0, sides, all});
  return best;
}
// is this quad the outline of the card, or a printed frame inside it / the sleeve around it?
// round: real corners are rounded (3 mm), so right at the corner there is still background · flat: the border is calm along all four sides
const TONE = Float32Array.from({length:256}, (_, v) => 255 * Math.pow(v / 255, 0.6)), tone = v => TONE[v | 0];
function outline(im, q, full = true) {
  const f = homog(q, 63, 88), A = [0, 0, 0], avg = (x, y, r) => { const o = [0, 0, 0]; for (let j = -1; j <= 1; j += 2) for (let i = -1; i <= 1; i += 2) { const p = f(x + i * r, y + j * r); px(im, p[0], p[1], A); o[0] += A[0] / 4; o[1] += A[1] / 4; o[2] += A[2] / 4; } o[0] = tone(o[0]); o[1] = tone(o[1]); o[2] = tone(o[2]); return o; };
  const D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), C = [];
  for (const [x, y, sx, sy] of [[0, 0, 1, 1], [63, 0, -1, 1], [63, 88, -1, -1], [0, 88, 1, -1]]) {
    const tip = avg(x + sx * 0.45, y + sy * 0.45, 0.15), out = avg(x - sx * 0.7, y - sy * 0.7, 0.2), ins = [avg(x + sx * 1.9, y + sy * 1.9, 0.2), avg(x + sx * 0.8, y + sy * 5, 0.2), avg(x + sx * 5, y + sy * 0.8, 0.2)];
    const a = D(tip, out), b = Math.min(...ins.map(v => D(tip, v))), n = a + b; C.push(n < 16 ? 0 : (b - a) / n * Math.min(1, n / 50));
  }
  const round = (C[0] + C[1] + C[2] + C[3]) / 4, rg = round * 2.4 + Math.min(...C) * 0.6; if (!full) return rg;
  const calm = [], edge = [];
  for (const [x0, y0, x1, y1, nx, ny] of [[0, 0, 0, 88, 1, 0], [63, 0, 63, 88, -1, 0], [0, 0, 63, 0, 0, 1], [0, 88, 63, 88, 0, -1]]) {
    const I = [], E = []; for (let i = 0; i < 40; i++) { const t = 0.08 + 0.84 * i / 39, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, p = avg(x + nx * 0.9, y + ny * 0.9, 0.15), o = avg(x - nx * 0.7, y - ny * 0.7, 0.15); I.push(p); E.push(D(p, o)); }
    const d = []; for (let i = 1; i < 40; i++) d.push(D(I[i], I[i - 1])); d.sort((a, b) => a - b); calm.push(d[Math.floor(d.length * 0.7)]); edge.push(med(E));
  }
  const worst = Math.max(...calm);
  return {C, round, calm, edge, gain:rg - Math.min(1.6, worst / 22) - Math.min(1, (calm[0] + calm[1] + calm[2] + calm[3]) / 100)};
}
// sub-pixel position of every edge at full resolution: step position on ~90 scanlines, robust line fit
function refine(im, q) {
  const A = [0, 0, 0]; let cur = q;
  for (const win of [0.014, 0.006]) {
    const W = (dist(cur[0], cur[1]) + dist(cur[3], cur[2])) / 2, R = Math.max(3, W * win), ls = [];
    for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
      const p = cur[i], r = cur[j], L = dist(p, r), ux = (r[0] - p[0]) / L, uy = (r[1] - p[1]) / L, nx = -uy, ny = ux, pts = []; // n points inside
      const stp = Math.max(0.5, R / 40), n = Math.round(2 * R / stp), g = Math.max(1, Math.round(Math.max(1.2, W * 0.0022) / stp));
      for (let k = 0; k < 90; k++) {
        const f = 0.08 + 0.84 * k / 89, x = p[0] + ux * L * f, y = p[1] + uy * L * f, pr = new Float32Array((n + 1) * 3);
        for (let m = 0; m <= n; m++) { const o = -R + m * stp; px(im, x + nx * o, y + ny * o, A); pr[m * 3] = tone(A[0]); pr[m * 3 + 1] = tone(A[1]); pr[m * 3 + 2] = tone(A[2]); }
        const sc = new Float32Array(n + 1); let bm = -1;
        for (let m = g; m <= n - g; m++) { const u = (m + g) * 3, v = (m - g) * 3; sc[m] = Math.hypot(pr[u] - pr[v], pr[u + 1] - pr[v + 1], pr[u + 2] - pr[v + 2]); if (bm < 0 || sc[m] > sc[bm]) bm = m; }
        if (bm < 0 || sc[bm] < 14) continue;
        let a = 0, b = 0; for (let m = Math.max(0, bm - g); m <= Math.min(n, bm + g); m++) { const e = Math.max(0, sc[m] - sc[bm] * 0.5); a += e * m; b += e; }
        pts.push([f * L, -R + (b ? a / b : bm) * stp, sc[bm]]);
      }
      const fit = robust(pts, Math.max(0.8, R * 0.12)) || {a:0, b:0};
      ls.push([[p[0] + nx * fit.a, p[1] + ny * fit.a], [r[0] + nx * (fit.a + fit.b * L), r[1] + ny * (fit.a + fit.b * L)]]);
    }
    const X = (m, n) => { const [a, b] = m, [c, d] = n, D = (a[0] - b[0]) * (c[1] - d[1]) - (a[1] - b[1]) * (c[0] - d[0]); if (Math.abs(D) < 1e-6) return a; const p = a[0] * b[1] - a[1] * b[0], r = c[0] * d[1] - c[1] * d[0]; return [(p * (c[0] - d[0]) - (a[0] - b[0]) * r) / D, (p * (c[1] - d[1]) - (a[1] - b[1]) * r) / D]; };
    cur = [X(ls[3], ls[0]), X(ls[0], ls[1]), X(ls[1], ls[2]), X(ls[2], ls[3])];
  }
  return cur;
}
// y = a + b·x through [x, y] points, most inliers (deterministic pairs), then least squares on them
function robust(p, tol) {
  if (p.length < 8) return null;
  let best = null;
  for (let i = 0; i < p.length; i += 2) for (let j = i + (p.length >> 2); j < p.length; j += 3) {
    const b = (p[j][1] - p[i][1]) / (p[j][0] - p[i][0]), a = p[i][1] - b * p[i][0]; let n = 0;
    for (const q of p) { const e = Math.abs(q[1] - a - b * q[0]); if (e < tol) n += 1 - e / tol; }
    if (!best || n > best.n) best = {a, b, n};
  }
  if (!best) return null;
  let sx = 0, sy = 0, xx = 0, xy = 0, n = 0;
  for (const q of p) if (Math.abs(q[1] - best.a - best.b * q[0]) < tol) { sx += q[0]; sy += q[1]; xx += q[0] * q[0]; xy += q[0] * q[1]; n++; }
  const D = n * xx - sx * sx; if (n < 4 || Math.abs(D) < 1e-9) return best;
  const b = (n * xy - sx * sy) / D; return {a:(sy - b * sx) / n, b, n, share:n / p.length};
}
// homography unit rectangle (0..W, 0..H) -> quad
function homog(q, W, H) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, D = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / D, i = (dx1 * sy - sx * dy1) / D, a = x1 - x0 + g * x1, b = x3 - x0 + i * x3, d = y1 - y0 + g * y1, e = y3 - y0 + i * y3;
  return (x, y) => { const u = x / W, v = y / H, z = g * u + i * v + 1; return [(a * u + b * v + x0) / z, (d * u + e * v + y0) / z]; };
}
// straightened card, W×H px plus a margin m (px) of the surroundings on every side
function warp(im, q, W, H, m = 0) {
  const f = homog(q, W, H), w = W + 2 * m, h = H + 2 * m, d = new Uint8ClampedArray(w * h * 4), A = [0, 0, 0];
  const ss = Math.max(1, Math.min(3, Math.round(dist(q[0], q[1]) / W)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const p = f(x - m + (i + 0.5) / ss, y - m + (j + 0.5) / ss); px(im, p[0], p[1], A); r += A[0]; g += A[1]; b += A[2]; }
    const o = (y * w + x) * 4, n = ss * ss; d[o] = r / n; d[o + 1] = g / n; d[o + 2] = b / n; d[o + 3] = 255;
  }
  return {w, h, d};
}
// straightened card (W×H + margin m): where does the printed border end on each side?
function borders(c, m) {
  const W = c.w - 2 * m, H = c.h - 2 * m, A = [0, 0, 0], out = {};
  const sides = {l:[H, W, (s, o) => [m + o, m + s]], r:[H, W, (s, o) => [m + W - 1 - o, m + s]], t:[W, H, (s, o) => [m + s, m + o]], b:[W, H, (s, o) => [m + s, m + H - 1 - o]]};
  for (const [k, [L, , at]] of Object.entries(sides)) {
    const max = Math.round(W * 0.13), lo = Math.max(2, Math.round(W * 0.005)), ref = Math.max(3, Math.round(W * 0.008)), N = 140, prof = [];
    for (let i = 0; i < N; i++) { const s = L * (0.08 + 0.84 * i / (N - 1)), p = new Float32Array((max + 4) * 3);
      for (let o = 0; o < max + 4; o++) { let r = 0, g = 0, b = 0; for (let j = -1; j <= 1; j++) { const [x, y] = at(s + j, o); px(c, x, y, A); r += A[0]; g += A[1]; b += A[2]; } p[o * 3] = r / 3; p[o * 3 + 1] = g / 3; p[o * 3 + 2] = b / 3; }
      prof.push(p); }
    const run = skip => { const pts = [];
    prof.forEach((p, i) => {
      const r = [0, 1, 2].map(ch => { const v = []; for (let o = lo; o < lo + ref; o++) v.push(p[o * 3 + ch]); return med(v); });
      let nz = 0; for (let o = lo; o < lo + ref; o++) nz = Math.max(nz, Math.hypot(p[o * 3] - r[0], p[o * 3 + 1] - r[1], p[o * 3 + 2] - r[2]));
      const th = Math.max(20, nz * 1.6), e = o => Math.hypot(p[o * 3] - r[0], p[o * 3 + 1] - r[1], p[o * 3 + 2] - r[2]);
      for (let o = lo + ref; o < max; o++) if (e(o) > th && e(o + 1) > th && e(o + 2) > th) {
        // printed text on the border (copyright line): the border comes back right behind it
        let back = 0, seen = 0; const far = Math.round(W * 0.024); for (let u = o + 3; u < Math.min(max, o + far); u++) { seen++; if (e(u) < th * 0.75) back++; }
        if (skip && seen && back > seen * 0.35) { while (o < max && e(o + 1) >= th * 0.75) o++; continue; }
        // half-height of the step, so blur does not shift the result
        const top = Math.max(e(o + 1), e(o + 2), e(o + 3)), half = top / 2; let u = o; while (u > lo && e(u - 1) > half) u--; while (u < max && e(u) < half) u++;
        const a = e(u - 1), b = e(u); pts.push([L * (0.08 + 0.84 * i / (N - 1)), u - (b > a ? clamp((b - half) / (b - a), 0, 1) : 0) + 0.5]); break;
      }
    });
    return robust(pts, Math.max(1.5, W * 0.0035)); };
    // first change of colour; only when that gives no clear line, look behind the printed text
    let f = run(false); if (!f || f.n < N * 0.6) { const g = run(true); if (g && (!f || g.n > f.n)) f = g; }
    const mid = f ? f.a + f.b * L / 2 : 0;
    out[k] = {v:f ? mid : null, slope:f ? f.b : 0, conf:f ? (f.n || 0) / N : 0};
  }
  // where the art has the border's colour the line can land too deep – the opposite side does not tell, so only flag it
  out.conf = Math.min(out.l.conf, out.r.conf, out.t.conf, out.b.conf);
  return out;
}
// sensor noise of a straightened card: the median of the finest detail. About 1–2 in a sharp, well lit photo, 6 and more in a dark room
function noise(c) {
  const d = c.d, w = c.w, v = []; for (let y = 4; y < c.h - 4; y += 3) for (let x = 4; x < w - 4; x += 3) { const i = (y * w + x) * 4 + 1; v.push(Math.abs(2 * d[i] - d[i - 4] - d[i + 4]) + Math.abs(2 * d[i] - d[i - w * 4] - d[i + w * 4])); }
  return med(v) / 2;
}
// whitening along the edges and corners: white paper core showing through a coloured border
// Only what cannot be the background is reported: the spot has to lie on the card (inside the locally found edge), be clearly
// whiter than the border next to it AND than the surroundings. Light borders (silver, white) do not show whitening: seen = false.
function wear(c, m) {
  const W = c.w - 2 * m, H = c.h - 2 * m, mm = W / 63, R = 3.1 * mm, A = [0, 0, 0], path = [], SP = 0.15;
  const seg = (x0, y0, x1, y1, nx, ny, part) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.round(L / (mm * SP)); for (let i = 0; i < n; i++) path.push([x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, nx, ny, part]); };
  const arc = (cx, cy, a0, part) => { const n = Math.round(R * Math.PI / 2 / (mm * SP)); for (let i = 0; i < n; i++) { const a = a0 + Math.PI / 2 * i / n; path.push([cx + R * Math.cos(a), cy + R * Math.sin(a), -Math.cos(a), -Math.sin(a), part]); } };
  seg(R, 0, W - R, 0, 0, 1, 't'); arc(W - R, R, -Math.PI / 2, 'tr'); seg(W, R, W, H - R, -1, 0, 'r'); arc(W - R, H - R, 0, 'br');
  seg(W - R, H, R, H, 0, -1, 'b'); arc(R, H - R, Math.PI / 2, 'bl'); seg(0, H - R, 0, R, 1, 0, 'l'); arc(R, R, Math.PI, 'tl');
  const at = (p, o) => { px(c, m + p[0] + p[2] * o * mm - 0.5, m + p[1] + p[3] * o * mm - 0.5, A); return [A[0], A[1], A[2]]; };
  const lum = v => v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11, D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), N = path.length, ST = 0.1, OF = [];
  for (let o = -1.2; o <= 1.6001; o += ST) OF.push(o);
  const avg = L => { const r = [0, 0, 0]; L.forEach(v => { r[0] += v[0] / L.length; r[1] += v[1] / L.length; r[2] += v[2] / L.length; }); return r; };
  const medc = L => [0, 1, 2].map(k => med(L.map(v => v[k]))), P = path.map(p => { const v = OF.map(o => at(p, o)); return {v, bg:avg(v.slice(0, 4)), b:avg(v.slice(-5))}; }); // bg: 1.2–0.9 mm outside, b: 1.2–1.6 mm inside
  const spots = [], parts = {};
  for (const part of ['t', 'r', 'b', 'l', 'tl', 'tr', 'br', 'bl']) {
    const idx = []; path.forEach((p, i) => { if (p[4] === part) idx.push(i); });
    let run = null, bad = 0, worst = 0, dim = 0; const raw = [];
    idx.forEach(i => {
      // border colour around here (median over ±3 mm, so damage itself does not count)
      const near = []; for (let k = -20; k <= 20; k += 4) near.push(P[(i + k + N) % N].b); const b = medc(near), lb = lum(b), v = P[i].v, bg = P[i].bg;
      const hi = Math.max(...b); if (lb > 125 || (lb > 40 && (hi - Math.min(...b)) / hi < 0.32) || lum(bg) > lb + 60) { dim++; raw.push(0); return; } // silver/light border or a light background: white would look the same
      // where the card begins here: first point that is closer to the border (or brighter than both) than to the background
      let e = -1; for (let k = 4; k < OF.length - 6; k++) if (D(v[k], bg) > 24 && D(v[k + 1], bg) > 24) { e = k; break; }
      if (e < 0 || OF[e] > 0.75) { raw.push(0); return; }
      let s = 0, deep = 0; for (let k = e + 1; k <= e + 6; k++) { const q = v[k], l = lum(q), sat = Math.max(...q) - Math.min(...q), up = l - lb, ub = l - lum(bg); if (up > 34 && ub > 34 && sat < Math.max(70, (Math.max(...b) - Math.min(...b)) * 0.8)) { s = Math.max(s, Math.min(up, ub)); deep++; } }
      raw.push(deep >= 3 ? s : 0); // a hairline is only the side of the card catching the light
    });
    const flush = () => { if (run && run.i.length * SP >= 0.4) { const j = run.i[run.i.length >> 1], len = run.i.length * SP; spots.push({part, x:m + path[j][0] + path[j][2] * 0.3 * mm, y:m + path[j][1] + path[j][3] * 0.3 * mm, mm:len, d:run.d, kind:'white'}); bad += len; worst = Math.max(worst, run.d); } run = null; };
    raw.forEach((s, k) => { if (!s) return flush(); if (!run) run = {i:[], d:0}; run.i.push(idx[k]); run.d = Math.max(run.d, s); }); flush();
    parts[part] = {bad, worst, len:idx.length * SP, seen:dim < idx.length * 0.5};
  }
  return {spots, parts, mm};
}
// share of the card hidden under a light reflection: flat neutral patches at the very top of the brightness range
// (the top is taken from the photo itself – phones often clip well below 255)
function glare(c, m) {
  const mn = [], S = 12; for (let y = m; y < c.h - m; y += 5) for (let x = m; x < c.w - m; x += 5) { const q = (y * c.w + x) * 4; mn.push(Math.min(c.d[q], c.d[q + 1], c.d[q + 2])); }
  mn.sort((a, b) => a - b); const top = mn[Math.floor(mn.length * 0.998)]; if (top < 150) return 0;
  let n = 0, t = 0;
  for (let y = m + 36; y + S <= c.h - m - 36; y += S) for (let x = m + 36; x + S <= c.w - m - 36; x += S) {
    t++; let ok = 0, k = 0; for (let j = 1; j < S; j += 3) for (let i = 1; i < S; i += 3) { const q = ((y + j) * c.w + x + i) * 4, a = Math.min(c.d[q], c.d[q + 1], c.d[q + 2]); k++; if (a >= top - 5 && Math.max(c.d[q], c.d[q + 1], c.d[q + 2]) - a < 9) ok++; }
    if (ok >= k * 0.85) n++;
  }
  return n / t;
}
// ---- live video: how good is this frame? ----
// light, reflections, perspective and a small fingerprint of what is inside the quad
function look(im, q) {
  const W = 96, H = 132, c = warp(im, q, W, H, 0), n = W * H, mn = new Uint8Array(n), mx = new Uint8Array(n), g = new Float32Array(8 * 11 * 3); let lum = 0;
  for (let i = 0; i < n; i++) { const r = c.d[i * 4], e = c.d[i * 4 + 1], b = c.d[i * 4 + 2], k = (((i / W | 0) / 12 | 0) * 8 + ((i % W) / 12 | 0)) * 3; mn[i] = Math.min(r, e, b); mx[i] = Math.max(r, e, b); lum += r * 0.3 + e * 0.59 + b * 0.11; g[k] += r / 144; g[k + 1] += e / 144; g[k + 2] += b / 144; }
  const top = Uint8Array.from(mn).sort()[Math.floor(n * 0.997)]; let hot = 0;
  if (top >= 150) for (let y = 5; y < H - 5; y++) for (let x = 5; x < W - 5; x++) { let ok = true; for (let j = -1; j <= 1 && ok; j++) for (let i = -1; i <= 1; i++) { const o = (y + j) * W + x + i; if (mn[o] < top - 8 || mx[o] - mn[o] > 12) { ok = false; break; } } if (ok) hot++; }
  let m = 0, v = 0; for (const x of g) m += x / g.length; for (const x of g) v += (x - m) * (x - m) / g.length; const sd = Math.sqrt(v);
  const w1 = dist(q[0], q[1]), w2 = dist(q[3], q[2]), h1 = dist(q[0], q[3]), h2 = dist(q[1], q[2]);
  return {lum:lum / n, glare:hot / n, skew:Math.max(Math.abs(Math.log(w1 / w2)), Math.abs(Math.log(h1 / h2))), std:sd, grid:g, sig:g.map(x => (x - m) / (sd || 1))};
}
// the same picture? (also upside down)
function same(a, b) { const n = a.length; let s = 0, r = 0; for (let i = 0; i < n; i += 3) for (let k = 0; k < 3; k++) { s += a[i + k] * b[i + k]; r += a[i + k] * b[n - 3 - i + k]; } return Math.max(s, r) / n; }
// sharpness of a sheet of square patches (size P): finest detail relative to the coarser contrast, so the picture itself hardly matters
function sharp(im, P) {
  const g = new Float32Array(im.w * im.h); for (let i = 0; i < g.length; i++) g[i] = im.d[i * 4] * 0.3 + im.d[i * 4 + 1] * 0.59 + im.d[i * 4 + 2] * 0.11;
  let f = 0, c = 0; const w = im.w;
  for (let y = 0; y < im.h; y++) { const v = y % P; if (v < 4 || v >= P - 4) continue; for (let x = 0; x < w; x++) { const u = x % P; if (u < 4 || u >= P - 4) continue; const i = y * w + x;
    f += Math.abs(g[i] * 2 - g[i - 1] - g[i + 1]) + Math.abs(g[i] * 2 - g[i - w] - g[i + w]); c += Math.abs(g[i - 4] - g[i + 4]) + Math.abs(g[i - w * 4] - g[i + w * 4]); } }
  return f / (c + im.w * im.h * 0.8);
}
// ---- whole steps, the same in the worker and on the page ----
// one frame of live video. s = {q, miss, tr}: edges from the last frame, how long they are lost, frame counter
function live(im, s) {
  const w = im.w, h = im.h, ex = expose(im), near = (r, q) => { const d = dist(q[0], q[1]) * 0.02; return r.every((p, i) => dist(p, q[i]) < d); };
  let q = null, miss = s.miss || 0, tr = s.tr || 0;
  // the edges known from the last frame, if they are still there (a full search runs every fifth frame)
  if (s.q && !miss && ++tr % 5) { const r = refine(ex, s.q); if (near(r, s.q)) { const o = outline(ex, r); if (o.round > 0.4 && Math.min(...o.edge) > 14) q = r; } }
  if (!q) { const f = findQuad(ex, true, 400); if (f && f.ok) q = f.q; }
  const A = look(im, [[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]]);
  // lost for a moment: follow the edges from the previous frame
  if (q) miss = 0; else if (s.q && miss < 6) { const r = refine(ex, s.q); if (near(r, s.q)) { q = r; miss++; } }
  let I = q ? look(im, q) : A;
  // an empty table, a sheet of paper (judged on the brightened picture: in a dark room everything looks flat)
  if (q && (ex === im ? I : look(ex, q)).std < 10) { q = null; I = A; }
  return {q, miss, tr, I, A};
}
// the card on a photo, straightened (null when its edges are not clear)
// own: only the camera's edges, no search (a pale border on a pale table: the search ends at the printed frame inside)
function card(im0, cam, quad, W, H, own) {
  // the live camera already knows the edges: make them exact and be done; searching the whole picture again takes a second or more on a phone
  const im = expose(im0), rq = quad && refine(im, quad); let q = rq && (own || outline(im, rq).round > 0.3) ? {q:rq, ok:true} : findQuad(im, cam); if ((!q || !q.ok) && quad) q = {q:rq, ok:true};
  return q && q.ok ? {im:warp(im, q.q, W, H, 0), q:q.q, full:!!q.full} : null;
}
// centering: o = {W, H, M} size of the straightened card and its margin, o.q = corners set by hand
function measure(im0, quad, cam, o) {
  const im = expose(im0); let q, ok;
  if (o.q) { q = o.q; ok = true; try { const r = refine(im0, q), lim = dist(q[0], q[1]) * 0.015; if (r && r.every((p, i) => dist(p, q[i]) < lim)) q = r; } catch {} }
  else {
    const rq = quad && refine(im, quad), f = rq ? {q:rq, ok:outline(im, rq).round > 0.3} : findQuad(im, cam); q = f && f.q; ok = !!(f && f.ok);
    if (!q || !ok) { const h = Math.min(im.h * 0.8, im.w * 0.8 * AR), w = h / AR, x = (im.w - w) / 2, y = (im.h - h) / 2; q = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]; }
  }
  const c = warp(o.q ? im0 : im, q, o.W, o.H, o.M); return {q, ok, c, noise:noise(c), b:borders(c, o.M), wear:wear(c, o.M), glare:glare(c, o.M)};
}
// the dictionary file starts with a placeholder line ("#") that is not a class; class 0 is the CTC blank
const dict = txt => { const d = txt.split('\n').slice(1); if (d[d.length - 1] === '') d.pop(); return d; };
function ctc(a, dims, D) {
  const [, T, C] = dims; let t = '', last = 0, cs = 0, cn = 0;
  for (let i = 0; i < T; i++) {
    let mi = 0, mv = -1; for (let k = 0, b = i * C; k < C; k++) if (a[b + k] > mv) { mv = a[b + k]; mi = k; }
    if (mi && mi !== last) { t += D[mi - 1] ?? ''; cs += mv; cn++; }
    last = mi;
  }
  return {t:t.trim(), c:cn ? cs / cn : 0};
}
// ---- the shapes of a card: which way the lines run in 14×19 little squares, whatever their colour ----
// A holo card in a dark album shines inverted and under the shadow of the phone, its colours say nothing. The drawing, the frame and the text stay where they are.
const SW = 126, SH = 176, SC = 9, SX = 14, SY = 19, SB = 8;
function orient(im, max) { // sums of the gradient by direction, for any rectangle in four steps
  const s = shrink(im, max), {w, h, d} = s, W = w + 1, S = Array.from({length:SB + 1}, () => new Float32Array(W * (h + 1))), row = new Float32Array(SB + 1);
  for (let i = 0; i < d.length; i++) d[i] = tone(d[i]);
  for (let y = 0; y < h; y++) { row.fill(0);
    for (let x = 0; x < w; x++) {
      const q = (y * w + x) * 3, l = x ? 3 : 0, r = x < w - 1 ? 3 : 0, u = y ? w * 3 : 0, b = y < h - 1 ? w * 3 : 0; let gx = 0, gy = 0, m = 0;
      for (let c = q; c < q + 3; c++) { const ax = (d[c + r] - d[c - l]) / (r + l || 3) * 3, ay = (d[c + b] - d[c - u]) / ((u ? 1 : 0) + (b ? 1 : 0) || 1), n = ax * ax + ay * ay; if (n > m) { m = n; gx = ax; gy = ay; } }
      if (m) { m = Math.sqrt(Math.sqrt(m)); let a = Math.atan2(gy, gx); if (a < 0) a += Math.PI; a = a / Math.PI * SB; const i = Math.floor(a), f = a - i; row[i % SB] += m * (1 - f); row[(i + 1) % SB] += m * f; row[SB] += m; }
      const o = (y + 1) * W + x + 1; for (let k = 0; k <= SB; k++) S[k][o] = S[k][o - W] + row[k];
    } }
  return {w, h, W, S, k:s.k};
}
function shapeAt(I, x, y, out) {
  const {W, S} = I, box = (k, a, b, c, e) => { const s = S[k]; return s[e * W + c] - s[b * W + c] - s[e * W + a] + s[b * W + a]; };
  const lift = box(SB, x, y, Math.min(I.w, x + SW), Math.min(I.h, y + SH)) / (SW * SH) * SC * SC * 0.15 + 1e-6, v = new Float64Array(SB); let o = 0, mean = 0;
  for (let j = 0; j < SY; j++) for (let i = 0; i < SX; i++) {
    const a = x + i * SC, b = y + j * SC, c = Math.min(I.w, a + SC), e = Math.min(I.h, b + SC); let t = 0, n = 0;
    for (let k = 0; k < SB; k++) t += v[k] = box(k, a, b, c, e);
    for (let k = 0; k < SB; k++) { v[k] -= t / SB * 0.7; n += v[k] * v[k]; } n = Math.sqrt(n) + lift;
    for (let k = 0; k < SB; k++) mean += out[o++] = v[k] / n;
  }
  mean /= o; let q = 0; for (let i = 0; i < o; i++) { out[i] -= mean; q += out[i] * out[i]; } q = 1 / (Math.sqrt(q) || 1); for (let i = 0; i < o; i++) out[i] *= q;
  return out;
}
// where on the photo is each of these cards and how well does it fit? refs: small pictures of the cards · from/to: width of the card as a part of the photo
function shapes(im, refs, {from = 1, to = 0.42} = {}) {
  const N = SX * SY * SB, R = refs.map(r => { const I = orient(r, SH * Math.max(1, r.w / r.h)); return shapeAt(I, 0, 0, new Float32Array(N)); }), best = R.map(() => ({s:-1})), D = new Float32Array(N);
  const L = []; for (let f = from; f >= to - 1e-6; f *= 0.94) { const w = SW / f, h = w * im.h / im.w; if (w <= im.w && h >= SH * 0.99) L.push(orient(im, Math.max(w, h))); }
  const at = (l, x, y) => { const I = L[l]; if (x < 0 || y < 0 || x > Math.max(0, I.w - SW) || y > Math.max(0, I.h - SH)) return; shapeAt(I, x, y, D);
    for (let r = 0; r < R.length; r++) { let s = 0; const q = R[r]; for (let i = 0; i < N; i++) s += D[i] * q[i]; if (s > best[r].s) best[r] = {s, l, x, y}; } };
  L.forEach((I, l) => { for (let y = 0; y <= Math.max(0, I.h - SH); y += 7) for (let x = 0; x <= Math.max(0, I.w - SW); x += 7) at(l, x, y); });
  // exact place around the best of the first few
  const seen = new Set(); best.map((b, i) => [b, i]).sort((a, b) => b[0].s - a[0].s).slice(0, 5).forEach(([b]) => { if (b.s < 0) return; const {l, x, y} = b; for (let dl = -1; dl <= 1; dl++) { const I = L[l + dl]; if (!I) continue; const z = I.w / L[l].w, cx = Math.round((x + SW / 2) * z - SW / 2), cy = Math.round((y + SH / 2) * z - SH / 2);
    for (let dy = -5; dy <= 5; dy += 2) for (let dx = -5; dx <= 5; dx += 2) { const k = [l + dl, cx + dx, cy + dy].join(); if (seen.has(k)) continue; seen.add(k); at(l + dl, cx + dx, cy + dy); } } });
  return best.map(b => b.s < 0 ? {s:0} : {s:b.s, r:[b.x, b.y, SW, SH].map(v => v / L[b.l].k)});
}
// ---- lines of text in a picture (the label of a graded card): boxes to read, whatever the layout ----
// sk = only measure how much the text leans (degrees)
function text(im, sk) {
  const {w, h, d} = im, n = w * h, g = new Uint8Array(n), E = new Uint8Array(n);
  for (let i = 0, j = 0; i < n; i++, j += 4) g[i] = (d[j] * 77 + d[j + 1] * 150 + d[j + 2] * 29) >> 8;
  { // grain of a dark photo would glue the columns together
    const s = new Uint16Array(n); for (let y = 0; y < h; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) s[i] = g[i - 1] + g[i] + g[i + 1];
    for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) g[i] = (s[i - w] + s[i] + s[i + w]) / 9;
  }
  const H = new Uint32Array(512);
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) H[Math.abs(g[i + 1] - g[i - 1]) + Math.abs(g[i + w] - g[i - w])]++;
  let hi = 511, a = 0; for (; hi > 0 && (a += H[hi]) < n * 0.02; hi--); const T = Math.max(20, hi * 0.33);
  if (sk) {
    // rows of letters are sharpest when the picture is turned straight
    const P = []; for (let y = 1; y < h - 1; y += 1) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) if (Math.abs(g[i + w] - g[i - w]) > T) P.push(x, y);
    const st = Math.max(1, Math.floor(P.length / 40000)) * 2, F = new Float32Array(h * 2 + w); let best = 0, bs = -1;
    const at = A => { const t = Math.tan(A * Math.PI / 180), o = Math.ceil(w * 0.2); F.fill(0); for (let i = 0; i < P.length; i += st) F[Math.round(P[i + 1] - P[i] * t) + o]++; let s = 0; for (let i = 1; i < F.length; i++) s += (F[i] - F[i - 1]) ** 2; return s; };
    for (let A = -8; A <= 8; A += 0.5) { const s = at(A) * (1 - Math.abs(A) * 0.004); if (s > bs) { bs = s; best = A; } }
    for (const A of [best - 0.25, best + 0.25]) { const s = at(A); if (s > bs) { bs = s; best = A; } }
    return {a:best};
  }
  for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) if (Math.abs(g[i + 1] - g[i - 1]) + Math.abs(g[i + w] - g[i - w]) > T) E[i] = 1;
  const M = E.slice(), gap = Math.max(3, Math.round(w * 0.005));
  for (let y = 0; y < h; y++) { let l = -99; for (let x = 0, i = y * w; x < w; x++, i++) if (E[i]) { if (x - l <= gap) for (let k = i - (x - l) + 1; k < i; k++) M[k] = 1; l = x; } }
  // connected pieces
  const S = new Int32Array(n), B = [], hmax = w * 0.115, hmin = w * 0.008; // bigger than the biggest grade = a frame, not a letter
  for (let i0 = 0; i0 < n; i0++) if (M[i0] === 1) {
    let p = 0, q = 0, x0 = w, x1 = 0, y0 = h, y1 = 0; S[q++] = i0; M[i0] = 2;
    while (p < q) { const i = S[p++], x = i % w, y = (i - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (M[j] === 1) { M[j] = 2; S[q++] = j; } } }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1; if (bh > hmax || bh < 3 || (bh < hmin && bw > bh * 4) || (bw > w * 0.6 && bh < w * 0.012) || (bh > bw * 9)) continue;
    B.push({x:x0, y:y0, w:bw, h:bh, n:q});
  }
  // letters -> words -> lines
  let L = B; for (let go = true, k = 0; go && k < 12; k++) {
    go = false; L.sort((p, q) => p.x - q.x); const O = [];
    for (const b of L) {
      let hit = null; for (let i = O.length - 1; i >= 0 && !hit; i--) { const o = O[i], mh = Math.max(o.h, b.h), mn = Math.min(o.h, b.h), ov = Math.min(o.y + o.h, b.y + b.h) - Math.max(o.y, b.y), dx = b.x - (o.x + o.w); if (ov > mn * 0.6 && dx < mh * 0.75 && Math.max(o.y + o.h, b.y + b.h) - Math.min(o.y, b.y) < Math.max(mh * 1.5, 12) && (mn > mh * 0.42 || (mn < mh * 0.42 && Math.min(o.w, b.w) < mh * 0.6 && dx < mh * 0.35))) hit = o; }
      if (hit) { const x = Math.max(hit.x + hit.w, b.x + b.w), y = Math.max(hit.y + hit.h, b.y + b.h); hit.x = Math.min(hit.x, b.x); hit.y = Math.min(hit.y, b.y); hit.w = x - hit.x; hit.h = y - hit.y; hit.n += b.n; go = true; } else O.push(b);
    }
    L = O;
  }
  // a bar code: the same pattern in every row
  const bar = b => { if (b.w < b.h * 3) return false; const r = f => { const o = Math.round(b.y + b.h * f) * w + b.x; let p = 0, c = 0; for (let i = 1; i < b.w; i++) if (Math.abs(g[o + i] - g[o + i - 1]) > T * 0.5) c++; return [o, c]; }, [p, c] = r(0.35), [q] = r(0.65); if (c < b.w * 0.18) return false; let sa = 0, sb = 0, aa = 0, bb = 0, ab = 0; for (let i = 0; i < b.w; i++) { const u = g[p + i], v = g[q + i]; sa += u; sb += v; aa += u * u; bb += v * v; ab += u * v; } const N = b.w, D = Math.sqrt((aa - sa * sa / N) * (bb - sb * sb / N)) || 1; return (ab - sa * sb / N) / D > 0.85; };
  L = L.filter(b => b.h >= hmin && b.w >= b.h * 0.3 && b.n > b.w * b.h * 0.12);
  return {boxes:L.map(b => ({x:b.x, y:b.y, w:b.w, h:b.h, bar:bar(b)}))};
}

root.Vision = {text, shapes, noise, live, card, measure, dict, ctc, outline, expose, look, same, sharp, wear, glare, AR, med, shrink, findQuad, refine, warp, borders, homog, robust, px, dist};
})(typeof window !== 'undefined' ? window : globalThis);
