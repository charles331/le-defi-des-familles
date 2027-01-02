// Petit atelier de sculpture : champs de distance fondus entre eux, puis maillage « surface nets » lissé.
import * as THREE from 'three';
const { hypot, min, max, abs, sqrt, cos, sin } = Math;
export const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const sph = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r;
export const ell = (x, y, z, cx, cy, cz, a, b, c) => { const X = x - cx, Y = y - cy, Z = z - cz, k0 = hypot(X / a, Y / b, Z / c), k1 = hypot(X / a / a, Y / b / b, Z / c / c); return k1 < 1e-6 ? -min(a, b, c) : k0 * (k0 - 1) / k1; };
// cône arrondi de A (rayon ra) à B (rayon rb)
export const cone = (x, y, z, ax, ay, az, ra, bx, by, bz, rb) => { const dx = bx - ax, dy = by - ay, dz = bz - az; const t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz))); return hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - (ra + (rb - ra) * t); };
export const rbox = (x, y, z, cx, cy, cz, a, b, c, r) => { const X = abs(x - cx) - a + r, Y = abs(y - cy) - b + r, Z = abs(z - cz) - c + r; return hypot(max(X, 0), max(Y, 0), max(Z, 0)) + min(max(X, Y, Z), 0) - r; };
export function sculpt(f, lo, hi, h) {
  const n = lo.map((l, i) => Math.ceil((hi[i] - l) / h) + 1), [nx, ny, nz] = n, g = new Float32Array(nx * ny * nz);
  for (let k = 0, p = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) g[p++] = f(lo[0] + i * h, lo[1] + j * h, lo[2] + k * h);
  const id = (i, j, k) => i + nx * (j + ny * k), vi = new Int32Array(nx * ny * nz).fill(-1), pos = [], nor = [], idx = [];
  const C = []; for (let c = 0; c < 8; c++) C.push([c & 1, c >> 1 & 1, c >> 2 & 1]);
  const ED = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) ED.push([a, a | b]);
  const grad = (x, y, z) => { const e = h * .35; return [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)].map(v => v / (2 * e)); };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = C.map(c => g[id(i + c[0], j + c[1], k + c[2])]); let s = 0; for (const q of v) if (q < 0) s++; if (!s || s === 8) continue;
    let P = [0, 0, 0], m = 0; for (const [a, b] of ED) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); for (let d = 0; d < 3; d++) P[d] += C[a][d] + (C[b][d] - C[a][d]) * t; m++; }
    P = P.map((q, d) => lo[d] + ([i, j, k][d] + q / m) * h);
    for (let it = 0; it < 3; it++) { const G = grad(...P), l = G[0] ** 2 + G[1] ** 2 + G[2] ** 2 || 1, D = max(-h * .5, min(h * .5, f(...P))); P = P.map((q, d) => q - G[d] * D / l); }
    const G = grad(...P), l = hypot(...G) || 1; vi[id(i, j, k)] = pos.length / 3; pos.push(...P); nor.push(G[0] / l, G[1] / l, G[2] / l);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = g[id(i, j, k)] < 0; const q = (b, A, B, CC, D) => { if (a !== b) a ? idx.push(A, B, CC, A, CC, D) : idx.push(A, CC, B, A, D, CC); };
    q(g[id(i + 1, j, k)] < 0, vi[id(i, j - 1, k - 1)], vi[id(i, j, k - 1)], vi[id(i, j, k)], vi[id(i, j - 1, k)]);
    q(g[id(i, j + 1, k)] < 0, vi[id(i - 1, j, k - 1)], vi[id(i - 1, j, k)], vi[id(i, j, k)], vi[id(i, j, k - 1)]);
    q(g[id(i, j, k + 1)] < 0, vi[id(i - 1, j - 1, k)], vi[id(i, j - 1, k)], vi[id(i, j, k)], vi[id(i - 1, j, k)]);
  }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); G.setIndex(idx); return G;
}
