// 実際の地形(サーバー番号 = シード)の場面。地形の計算は、更新ウォッチのシードマップと同じもの(/map/ 経由)を使う。
// 向き: ゲームは X が右・Z が奥。このビューアは奥が -Z なので、Z をひっくり返して詰める(鏡写しにならないように)。
import { BLOCKS, ID, Vox, F_VEG, F_DIRT, F_SAND, F_ROCK } from './gen.js';

const GL = 32, SPAN = 5, SIZE = GL * SPAN, Y0 = -96, LAYERS = 6;   // 横 160 × 160、高さ -96 〜 95
let cfg = null, workers = [], seed = null, jobs = new Map(), jobId = 0;
const cache = new Map();           // 'x,y,z' → Uint16Array(作った区画)
const blockOf = new Map();         // 公式の番号 → このビューアのブロック番号

function workerMain() {
  let orig = null, gen = null; const real = self.postMessage.bind(self);
  self.onmessage = (e) => {
    const m = e.data;
    if (m.t === 'boot') {
      const ids = m.ids; importScripts(m.url); orig = self.onmessage;
      const meta = new Proxy({}, { get: (t, k) => typeof k === 'string' ? (k in ids ? { id: ids[k], name: k } : { id: 0, name: k }) : undefined });
      self.onmessage = handler; orig({ data: { type: 'workerInit', gl: 32, blockMetadata: meta, itemMetadata: meta } });
    }
  };
  function handler(e) {
    const m = e.data;
    if (m.t === 'seed') { if (gen !== null) orig({ data: { type: 'deleteSeed', generatorId: gen } }); gen = String(m.seed); orig({ data: { type: 'createSeed', generatorId: gen, seed: gen, yx: [], xx: null } }); return; }
    const d = new Uint16Array(32 * 32 * 32);
    self.postMessage = () => { };
    try { orig({ data: { type: 'chunk', generatorId: gen, id: 'c', x: m.x, y: m.y, z: m.z, array: { data: d, shape: [32, 32, 32], stride: [1, 32, 1024], offset: 0 } } }); }
    finally { self.postMessage = real; }
    real({ job: m.job, d }, [d.buffer]);
  }
}

async function setup(names) {
  if (cfg) return;
  const html = await (await fetch('/map/map.html', { cache: 'no-store' })).text();
  const m = html.match(/window\.__SEEDMAP__=(\{.*?\});<\/script>/s);
  if (!m) throw new Error('シードマップの設定が読めない(更新ウォッチ側で、地図が止まっている可能性)');
  const c = JSON.parse(m[1]);
  const texOf = await (await fetch('/api/blocktex')).json();
  defineBlocks(c.ids, texOf, new Set(names));
  const url = URL.createObjectURL(new Blob(['(' + workerMain.toString() + ')();'], { type: 'text/javascript' }));
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  for (let i = 0; i < n; i++) {
    const w = new Worker(url);
    w.onmessage = (e) => { const j = jobs.get(e.data.job); if (j) { jobs.delete(e.data.job); j.resolve(e.data.d); } };
    w.onerror = (e) => { for (const j of jobs.values()) j.reject(new Error(e.message || '地形のワーカーが止まりました')); jobs.clear(); };
    w.postMessage({ t: 'boot', url: new URL('../seedmap/wg.js', location.href).href, ids: c.ids });
    workers.push(w);
  }
  cfg = c;
}

// 公式のブロック名 → ビューアのブロック(絵の名前)。絵が見つからないものは石の絵になる
function defineBlocks(ids, texOf, have) {
  const byBase = new Map();
  const snake = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  const pick = (...c) => c.find((n) => n && have.has(n));
  for (const [full, id] of Object.entries(ids)) {
    if (!id) continue;
    const name = full.split('|')[0].replace(/^_/, '');
    if (/^Water/.test(name)) { blockOf.set(id, ID.water); byBase.set(name, ID.water); }   // 水以外は、出てきたときに resolve で作る
  }
  const define = (name) => {
    if (BLOCKS.length >= 255) return ID.stone;
    const o = texOf[name], s = snake(name), w = s.split('_'), rev = [...w].reverse().join('_'), front = w.length > 1 ? [w.at(-1), ...w.slice(0, -1)].join('_') : s;
    const face = (i) => o && o.tex ? (o.tex[o.perSide ? o.perSide[i] : 0] ?? o.tex[0]) : null;
    const side = pick(face(0), s + '_side', s, front, rev, s + '0', s.replace(/_block$/, ''), s + '_stage3') || 'stone';
    const top = pick(face(2), s + '_top', 'top_' + s) || side, bottom = pick(face(3), s + '_bottom') || top;
    const cross = /^(Grass|Tall Grass|Pine Grass|Spectral Grass|Daisy|Poppy|Allium|Bluebell|Dandelion|Forget-me-not|Shadow Rose|Vines|Cobweb)$|Tulip$|Mushroom$|Fern$|Plant$|_stage\d$|Sapling$/.test(name);
    let flags = 0;
    if (cross || /Leaves|Cactus|Grass/.test(name)) flags |= F_VEG; if (/Dirt|Grass Block/.test(name)) flags |= F_DIRT; if (/Sand/.test(name)) flags |= F_SAND; if (/Stone|Ore|Andesite|Bedrock|Chalk/.test(name)) flags |= F_ROCK;
    const b = { id: BLOCKS.length, name, top, side, bottom, kind: cross ? 'cross' : 'cube', cutout: cross || /Leaves|Glass|Cobweb|Spawner|^Ice$/.test(name), flags };
    BLOCKS.push(b); return b.id;
  };
  // 出てきたときに初めて作る(番号は 255 まで)
  blockOf.names = new Map(); for (const [full, id] of Object.entries(ids)) blockOf.names.set(id, full.split('|')[0].replace(/^_/, ''));
  blockOf.resolve = (id) => {
    let v = blockOf.get(id); if (v !== undefined) return v;
    const name = blockOf.names.get(id) || String(id);
    v = byBase.get(name); if (v == null) { v = define(name); byBase.set(name, v); }
    blockOf.set(id, v); return v;
  };
}

function chunk(x, y, z) {
  const key = x + ',' + y + ',' + z, hit = cache.get(key);
  if (hit) return Promise.resolve(hit);
  const job = ++jobId;
  return new Promise((resolve, reject) => {
    jobs.set(job, { resolve: (d) => { cache.set(key, d); if (cache.size > 500) cache.delete(cache.keys().next().value); resolve(d); }, reject });
    workers[job % workers.length].postMessage({ t: 'chunk', job, x, y, z });
  });
}

/** (cx, cz) のまわりの地形を作る。onProgress(済, 全) */
export async function buildSeedScene(names, seedText, cx, cz, onProgress = () => { }) {
  await setup(names);
  if (seed !== String(seedText)) { seed = String(seedText); cache.clear(); workers.forEach((w) => w.postMessage({ t: 'seed', seed })); }
  const x0 = (Math.floor(cx / GL) - 2) * GL, z0 = (Math.floor(cz / GL) - 2) * GL;
  const w = new Vox(SIZE, GL * LAYERS, SIZE), list = [];
  for (let i = 0; i < SPAN; i++) for (let k = 0; k < SPAN; k++) for (let j = 0; j < LAYERS; j++) list.push([i, j, k]);
  let done = 0;
  const timer = new Promise((_, rej) => setTimeout(() => rej(new Error('地形の計算が時間内に終わりません(/map/wg.js が読めない可能性)')), 120000));
  await Promise.race([timer, Promise.all(list.map(async ([i, j, k]) => {
    const d = await chunk(x0 + i * GL, Y0 + j * GL, z0 + k * GL);
    for (let x = 0; x < GL; x++) for (let y = 0; y < GL; y++) for (let z = 0; z < GL; z++) {
      const v = d[x * 1024 + y * GL + z]; if (!v) continue;
      w.set(i * GL + x, j * GL + y, SIZE - 1 - (k * GL + z), blockOf.resolve(v));
    }
    onProgress(++done, list.length);
  }))]);
  return { w, origin: [x0, Y0, z0], size: SIZE };
}

export const toWorld = (sc, p) => [sc.origin[0] + p[0], sc.origin[1] + p[1], sc.origin[2] + sc.size - p[2]];
export const toLocal = (sc, p) => [p[0] - sc.origin[0], p[1] - sc.origin[1], sc.size - (p[2] - sc.origin[2])];
