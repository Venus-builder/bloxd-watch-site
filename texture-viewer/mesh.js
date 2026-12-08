// ブロックの並び(Vox)から、描く面を作る。1 頂点 = 10 個の数: 位置3 + 絵の座標2 + 絵の番号 + 面の向き + 空の明るさ + 角の暗さ(AO) + ブロックの性質。
import { BLOCKS, ID, isSolid } from './gen.js';

class Buf {
  constructor() { this.f = new Float32Array(1 << 16); this.n = 0; this.i = new Uint32Array(1 << 16); this.m = 0; this.v = 0; }
  vert(...a) { if (this.n + a.length > this.f.length) { const g = new Float32Array(this.f.length * 2); g.set(this.f); this.f = g; } for (const x of a) this.f[this.n++] = x; return this.v++; }
  quad(a, b, c, d) { if (this.m + 6 > this.i.length) { const g = new Uint32Array(this.i.length * 2); g.set(this.i); this.i = g; } this.i.set([a, b, c, a, c, d], this.m); this.m += 6; }
  done() { return { verts: this.f.slice(0, this.n), idx: this.i.slice(0, this.m), count: this.m }; }
}

// 面ごとの O(原点) / U / V(0〜1 の軸)。U×V の向きは気にしない(裏も描くので)
const FACES = [
  { n: [1, 0, 0], O: [1, 0, 1], U: [0, 0, -1], V: [0, 1, 0] },
  { n: [-1, 0, 0], O: [0, 0, 0], U: [0, 0, 1], V: [0, 1, 0] },
  { n: [0, 1, 0], O: [0, 1, 0], U: [1, 0, 0], V: [0, 0, 1] },
  { n: [0, -1, 0], O: [0, 0, 1], U: [1, 0, 0], V: [0, 0, -1] },
  { n: [0, 0, 1], O: [0, 0, 1], U: [1, 0, 0], V: [0, 1, 0] },
  { n: [0, 0, -1], O: [1, 0, 0], U: [-1, 0, 0], V: [0, 1, 0] },
];
const CORNERS = [[0, 0], [1, 0], [1, 1], [0, 1]];

export function buildMesh(w, tileOf, gallery, fullBright = false) {
  const solid = new Uint8Array(w.sx * w.sy * w.sz), hm = new Int16Array(w.sx * w.sz).fill(-1);
  const at = (x, y, z) => (y * w.sz + z) * w.sx + x;
  for (let y = 0; y < w.sy; y++) for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) {
    const id = w.a[at(x, y, z)]; if (id && isSolid(id)) { solid[at(x, y, z)] = 1; hm[z * w.sx + x] = y; }
  }
  const isS = (x, y, z) => w.inb(x, y, z) ? solid[at(x, y, z)] : 0;
  const open = (x, y, z) => (fullBright || y > (w.inb(x, 0, z) ? hm[z * w.sx + x] : -1)) ? 1 : 0;   // その場所の上に、空をさえぎる物が無いか(fullBright なら、どこも外と同じ)
  const out = new Buf(), liq = new Buf();

  const tileFor = (b, f) => tileOf(f === 2 ? b.top : f === 3 ? b.bottom : b.side);
  for (let y = 0; y < w.sy; y++) for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) {
    const id = w.a[at(x, y, z)]; if (!id) continue;
    const b = BLOCKS[id];
    if (b.kind === 'cube') {
      for (let f = 0; f < 6; f++) {
        const fc = FACES[f], nx = x + fc.n[0], ny = y + fc.n[1], nz = z + fc.n[2];
        const nid = w.inb(nx, ny, nz) ? w.a[at(nx, ny, nz)] : 0, nb = BLOCKS[nid];
        if (nid && nb.kind === 'cube' && !(nb.cutout && nid !== id)) continue;     // 隣が詰まっていれば見えない(葉・ガラスは、違う種類との境は描く)
        if (nid === id && b.cutout && id !== ID.leaves && id !== ID.leavesAutumn && id !== ID.pineLeaves && id !== ID.palmLeaves) continue;
        const tile = tileFor(b, f), vi = [];
        for (const [a, c] of CORNERS) {
          const su = a ? 1 : -1, sv = c ? 1 : -1;
          const U = fc.U, V = fc.V, d1 = [su * U[0], su * U[1], su * U[2]], d2 = [sv * V[0], sv * V[1], sv * V[2]];
          const s1 = isS(nx + d1[0], ny + d1[1], nz + d1[2]), s2 = isS(nx + d2[0], ny + d2[1], nz + d2[2]), s3 = isS(nx + d1[0] + d2[0], ny + d1[1] + d2[1], nz + d1[2] + d2[2]);
          const ao = s1 && s2 ? 0 : (3 - (s1 + s2 + s3)) / 3;
          let sky = 0, cnt = 0;
          for (const [ox, oy, oz] of [[0, 0, 0], d1, d2, [d1[0] + d2[0], d1[1] + d2[1], d1[2] + d2[2]]]) { const cx = nx + ox, cy = ny + oy, cz = nz + oz; if (!isS(cx, cy, cz)) { sky += open(cx, cy, cz); cnt++; } }
          sky = cnt ? sky / cnt : 0;
          vi.push(out.vert(x + fc.O[0] + a * U[0] + c * V[0], y + fc.O[1] + a * U[1] + c * V[1], z + fc.O[2] + a * U[2] + c * V[2], a, 1 - c, tile, f, sky, ao, b.flags));
        }
        // AO の向きで、斜めの割り方を変える(ゆがみ防止)
        const A = out.f, o = (k) => vi[k] * 10 + 9;
        if (A[o(0)] + A[o(2)] > A[o(1)] + A[o(3)]) out.quad(vi[0], vi[1], vi[2], vi[3]); else out.quad(vi[1], vi[2], vi[3], vi[0]);
      }
    } else if (b.kind === 'cross') {
      const tile = tileOf(b.side), sky = open(x, y, z);
      for (const [x0, z0, x1, z1] of [[0, 0, 1, 1], [0, 1, 1, 0]]) {
        const v = [[x0, 0, z0, 0, 1], [x1, 0, z1, 1, 1], [x1, 1, z1, 1, 0], [x0, 1, z0, 0, 0]].map(([px, py, pz, u, vv]) => out.vert(x + px, y + py, z + pz, u, vv, tile, 6, sky, 1, b.flags));
        out.quad(v[0], v[1], v[2], v[3]);
      }
    } else if (b.kind === 'liquid') {
      const up = w.get(x, y + 1, z), top = up === ID.water ? 1 : 0.875, sky = open(x, y + 1, z);
      const push = (pts, f) => { const v = pts.map(([px, py, pz, u, vv]) => liq.vert(x + px, y + py, z + pz, u, vv, 0, f, sky, 1, 0)); liq.quad(v[0], v[1], v[2], v[3]); };
      if (up !== ID.water && !isS(x, y + 1, z)) push([[0, top, 0, 0, 0], [1, top, 0, 1, 0], [1, top, 1, 1, 1], [0, top, 1, 0, 1]], 2);
      for (let f = 0; f < 6; f++) {
        if (f === 2 || f === 3) continue; const fc = FACES[f], nid = w.get(x + fc.n[0], y + fc.n[1], z + fc.n[2]);
        if (nid === ID.water || isS(x + fc.n[0], y + fc.n[1], z + fc.n[2]) || (nid === 0 && !w.inb(x + fc.n[0], y, z + fc.n[2]))) continue;
        const pts = CORNERS.map(([a, c]) => [fc.O[0] + a * fc.U[0] + c * fc.V[0] * top, c * top, fc.O[2] + a * fc.U[2] + c * fc.V[2] * top, a, 1 - c]);
        push(pts.map(p => [p[0], p[1], p[2], p[3], p[4]]), f);
      }
    }
  }
  if (gallery) {
    for (const g of gallery) {
      const tile = tileOf(g.name);
      for (let f = 0; f < 6; f++) {
        const fc = FACES[f], vi = [];
        for (const [a, c] of CORNERS) vi.push(out.vert(g.x + fc.O[0] + a * fc.U[0] + c * fc.V[0], 3 + fc.O[1] + a * fc.U[1] + c * fc.V[1], g.z + fc.O[2] + a * fc.U[2] + c * fc.V[2], a, 1 - c, tile, f, 1, 1, 0));
        out.quad(vi[0], vi[1], vi[2], vi[3]);
      }
    }
  }
  return { opaque: out.done(), liquid: liq.done(), hm, solid };
}
