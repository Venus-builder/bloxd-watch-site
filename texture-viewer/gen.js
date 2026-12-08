// ブロックの種類と、見本の場面(地形)を作る。ゲームの地形生成そのものではなく、見た目を確かめるための仮の場面。
export const F_VEG = 1, F_DIRT = 2, F_SAND = 4, F_ROCK = 8;

// kind: cube(普通) / cross(花・草) / liquid(水)。cutout: 透ける穴のある絵(葉・ガラス)
const B = [];
const def = (name, top, side = top, bottom = side, o = {}) => { B.push({ id: B.length, name, top, side, bottom, kind: 'cube', cutout: false, flags: 0, ...o }); return B.length - 1; };
def('air', 'stone');                                                        // 0
export const ID = {};
const add = (key, ...a) => { ID[key] = def(...a); };
add('grass', 'Grass Block', 'grass_top', 'grass_block_side', 'dirt', { flags: F_VEG | F_DIRT });
add('dirt', 'Dirt', 'dirt', 'dirt', 'dirt', { flags: F_DIRT });
add('stone', 'Stone', 'stone', 'stone', 'stone', { flags: F_ROCK });
add('messy', 'Messy Stone', 'messy_stone', 'messy_stone', 'messy_stone', { flags: F_ROCK });
add('sand', 'Sand', 'sand', 'sand', 'sand', { flags: F_SAND });
add('gravel', 'Gravel', 'gravel', 'gravel', 'gravel', { flags: F_ROCK });
add('log', 'Maple Log', 'log_maple', 'log_maple', 'log_maple');
add('planks', 'Maple Planks', 'planks_maple', 'planks_maple', 'planks_maple');
add('leaves', 'Maple Leaves', 'leaves_maple', 'leaves_maple', 'leaves_maple', { cutout: true, flags: F_VEG });
add('leavesAutumn', 'Autumn Leaves', 'leaves_maple_autumn', 'leaves_maple_autumn', 'leaves_maple_autumn', { cutout: true, flags: F_VEG });
add('snow', 'Snow', 'snow', 'snow', 'snow');
add('ice', 'Ice', 'ice', 'ice', 'ice');
add('sandstone', 'Sandstone', 'sandstone_top', 'sandstone_normal', 'sandstone_top', { flags: F_ROCK });
add('cactus', 'Cactus', 'cactus_top', 'cactus_side', 'cactus_top', { flags: F_VEG });
add('glass', 'Glass', 'glass', 'glass', 'glass', { cutout: true });
add('brick', 'Brick', 'brick', 'brick', 'brick', { flags: F_ROCK });
add('coal', 'Coal Ore', 'coal_ore', 'coal_ore', 'coal_ore', { flags: F_ROCK });
add('iron', 'Iron Ore', 'iron_ore', 'iron_ore', 'iron_ore', { flags: F_ROCK });
add('gold', 'Gold Ore', 'gold_ore', 'gold_ore', 'gold_ore', { flags: F_ROCK });
add('diamond', 'Diamond Ore', 'diamond_ore', 'diamond_ore', 'diamond_ore', { flags: F_ROCK });
add('obsidian', 'Obsidian', 'obsidian', 'obsidian', 'obsidian', { flags: F_ROCK });
add('bedrock', 'Bedrock', 'bedrock', 'bedrock', 'bedrock', { flags: F_ROCK });
add('stonebrick', 'Stone Brick', 'stonebrick', 'stonebrick', 'stonebrick', { flags: F_ROCK });
add('mossy', 'Mossy Cobblestone', 'mossy_cobblestone', 'mossy_cobblestone', 'mossy_cobblestone', { flags: F_ROCK });
add('pineLog', 'Pine Log', 'log_pine', 'log_pine', 'log_pine');
add('pineLeaves', 'Pine Leaves', 'leaves_pine', 'leaves_pine', 'leaves_pine', { cutout: true, flags: F_VEG });
add('palmLog', 'Palm Log', 'log_palm', 'log_palm', 'log_palm');
add('palmLeaves', 'Palm Leaves', 'leaves_palm', 'leaves_palm', 'leaves_palm', { cutout: true, flags: F_VEG });
add('snowGrass', 'Snowy Pine Grass', 'snow', 'pine_grass_block_side', 'dirt', { flags: F_DIRT });
add('clay', 'Clay', 'clay', 'clay', 'clay');
add('lava', 'Lava', 'lava0', 'lava0', 'lava0');
add('water', 'Water', 'stone', 'stone', 'stone', { kind: 'liquid' });
add('tallGrass', 'Tall Grass', 'tallgrass', 'tallgrass', 'tallgrass', { kind: 'cross', cutout: true, flags: F_VEG });
add('dandelion', 'Dandelion', 'dandelion', 'dandelion', 'dandelion', { kind: 'cross', cutout: true, flags: F_VEG });
add('allium', 'Allium', 'allium', 'allium', 'allium', { kind: 'cross', cutout: true, flags: F_VEG });
add('pineGrass', 'Pine Grass', 'pine_grass', 'pine_grass', 'pine_grass', { kind: 'cross', cutout: true, flags: F_VEG });
export const BLOCKS = B;
export const isSolid = (id) => id !== 0 && B[id] && B[id].kind === 'cube';

/* 乱数と、なめらかな波 */
export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, s, oct = 4) { let a = 0.5, f = 1, t = 0; for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, y * f, s + i * 17); f *= 2; a *= 0.5; } return t; }

export class Vox {
  constructor(sx, sy, sz) { this.sx = sx; this.sy = sy; this.sz = sz; this.a = new Uint8Array(sx * sy * sz); }
  inb(x, y, z) { return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz; }
  get(x, y, z) { return this.inb(x, y, z) ? this.a[(y * this.sz + z) * this.sx + x] : 0; }
  set(x, y, z, v) { if (this.inb(x, y, z)) this.a[(y * this.sz + z) * this.sx + x] = v; }
  top(x, z) { for (let y = this.sy - 1; y >= 0; y--) if (isSolid(this.get(x, y, z))) return y; return -1; }
  fill(x0, y0, z0, x1, y1, z1, v) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, v); }
}

function tree(w, x, y, z, r, kind = 'maple') {
  const log = { maple: ID.log, pine: ID.pineLog, palm: ID.palmLog }[kind], lv = { maple: ID.leaves, pine: ID.pineLeaves, palm: ID.palmLeaves }[kind];
  const h = kind === 'pine' ? 7 + Math.floor(r() * 3) : kind === 'palm' ? 6 + Math.floor(r() * 3) : 4 + Math.floor(r() * 2);
  for (let i = 1; i <= h; i++) w.set(x, y + i, z, log);
  if (kind === 'pine') {
    for (let k = 0; k < 6; k++) { const rad = k < 1 ? 1 : k < 3 ? 2 : 3 - (k > 4 ? 1 : 0), yy = y + h - k * 1 - 0; for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) if (Math.abs(dx) + Math.abs(dz) <= rad + 1 && (dx || dz) && !isSolid(w.get(x + dx, yy, z + dz))) w.set(x + dx, yy, z + dz, lv); }
    w.set(x, y + h + 1, z, lv);
  } else if (kind === 'palm') {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]]) w.set(x + dx, y + h + (Math.abs(dx) + Math.abs(dz) > 1 ? 0 : 1), z + dz, lv);
    w.set(x, y + h + 1, z, lv);
  } else {
    const c = y + h - 1;
    for (let dy = 0; dy <= 3; dy++) { const rad = dy === 3 ? 1 : 2; for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) { if (rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2 && (dy === 0 || r() < 0.5)) continue; if (!isSolid(w.get(x + dx, c + dy, z + dz))) w.set(x + dx, c + dy, z + dz, lv); } }
  }
}

/* ---------------- 場面 ---------------- */
export const SCENES = {};
const scene = (key, name, hint, fn) => { SCENES[key] = { key, name, hint, build: fn }; };
const lerp = (a, b, t) => a + (b - a) * t;

scene('plains', '草原(木・花・池)', '標準の昼間。草・葉・水・影の基本確認', (seed) => {
  const w = new Vox(160, 56, 160), r = rng(seed + 1); const SEA = 13;
  for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) {
    const n = fbm(x / 38, z / 38, seed), h = Math.floor(lerp(8, 22, n * n * 1.6));
    for (let y = 0; y <= h; y++) w.set(x, y, z, y === 0 ? ID.bedrock : y === h ? (h <= SEA ? ID.sand : ID.grass) : y > h - 4 ? ID.dirt : ID.stone);
    for (let y = h + 1; y <= SEA; y++) w.set(x, y, z, ID.water);
  }
  for (let i = 0; i < 160; i++) { const x = 4 + Math.floor(r() * 152), z = 4 + Math.floor(r() * 152), y = w.top(x, z); if (w.get(x, y, z) === ID.grass && y > SEA) tree(w, x, y, z, r, 'maple'); }
  for (let i = 0; i < 900; i++) { const x = Math.floor(r() * 160), z = Math.floor(r() * 160), y = w.top(x, z); if (w.get(x, y, z) === ID.grass && w.get(x, y + 1, z) === 0) w.set(x, y + 1, z, r() < 0.7 ? ID.tallGrass : r() < 0.5 ? ID.dandelion : ID.allium); }
  return { w, spawn: [80, 32, 80, 0.6, -0.25], sun: [140, 48] };
});

scene('desert', '砂漠(砂丘・サボテン・オアシス)', '砂・砂岩・サボテンと、強い日差し', (seed) => {
  const w = new Vox(160, 56, 160), r = rng(seed + 2);
  for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) {
    const d = Math.sin(x / 9 + fbm(x / 30, z / 30, seed) * 6) * 3 + fbm(x / 40, z / 40, seed + 5) * 14, h = Math.floor(10 + d);
    for (let y = 0; y <= h; y++) w.set(x, y, z, y === 0 ? ID.bedrock : y > h - 3 ? ID.sand : ID.sandstone);
    const oa = Math.hypot(x - 80, z - 96); if (oa < 12) { const hh = 9 + Math.floor(oa / 4); for (let y = hh; y < 14; y++) w.set(x, y, z, 0); for (let y = 0; y <= hh; y++) w.set(x, y, z, y > hh - 2 ? ID.sand : ID.sandstone); for (let y = hh + 1; y <= 10; y++) w.set(x, y, z, ID.water); }
  }
  for (let i = 0; i < 70; i++) { const x = Math.floor(r() * 160), z = Math.floor(r() * 160), y = w.top(x, z); if (w.get(x, y, z) === ID.sand && Math.hypot(x - 80, z - 96) > 14) { const h = 1 + Math.floor(r() * 3); for (let k = 1; k <= h; k++) w.set(x, y + k, z, ID.cactus); } }
  for (let i = 0; i < 6; i++) { const a = r() * 6.28, x = Math.floor(80 + Math.cos(a) * 11), z = Math.floor(96 + Math.sin(a) * 11), y = w.top(x, z); if (y > 0) tree(w, x, y, z, r, 'palm'); }
  return { w, spawn: [60, 28, 60, 2.3, -0.3], sun: [160, 62] };
});

scene('snow', '雪山(松・氷の湖)', '雪・氷・松の葉。白い面の反射や雪の判定の確認', (seed) => {
  const w = new Vox(160, 72, 160), r = rng(seed + 3);
  for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) {
    const n = fbm(x / 45, z / 45, seed + 9), m = Math.max(0, n - 0.35) * 3.2, h = Math.floor(10 + m * m * 34);
    const lake = Math.hypot(x - 44, z - 110) < 16;
    const hh = lake ? 9 : h;
    for (let y = 0; y <= hh; y++) w.set(x, y, z, y === 0 ? ID.bedrock : y === hh ? (lake ? ID.dirt : hh > 34 ? ID.snow : hh > 24 ? ID.stone : ID.snowGrass) : y > hh - 3 ? (hh > 24 ? ID.stone : ID.dirt) : ID.stone);
    if (lake) { w.set(x, 10, z, ID.ice); }
  }
  for (let i = 0; i < 220; i++) { const x = 3 + Math.floor(r() * 154), z = 3 + Math.floor(r() * 154), y = w.top(x, z); const b = w.get(x, y, z); if ((b === ID.snowGrass || b === ID.dirt) && y < 30) tree(w, x, y, z, r, 'pine'); }
  for (let i = 0; i < 300; i++) { const x = Math.floor(r() * 160), z = Math.floor(r() * 160), y = w.top(x, z); if (w.get(x, y, z) === ID.snowGrass && w.get(x, y + 1, z) === 0) w.set(x, y + 1, z, ID.pineGrass); }
  return { w, spawn: [70, 40, 130, -0.5, -0.2], sun: [215, 28] };
});

scene('ocean', '海と島(水・砂浜・ヤシ)', '水面の反射・屈折・波。島を見下ろす位置から始まる', (seed) => {
  const w = new Vox(176, 56, 176), r = rng(seed + 4); const SEA = 20;
  for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) {
    const d = Math.hypot(x - 88, z - 88) / 62, n = fbm(x / 20, z / 20, seed + 4), h = Math.floor(6 + (1 - d) * 26 + n * 6 - (d > 1 ? (d - 1) * 14 : 0));
    const hh = Math.max(2, h);
    for (let y = 0; y <= hh; y++) w.set(x, y, z, y === 0 ? ID.bedrock : y > hh - 2 && hh <= SEA + 2 ? ID.sand : y === hh ? (hh > SEA + 2 ? ID.grass : ID.sand) : y > hh - 4 ? ID.dirt : ID.stone);
    for (let y = hh + 1; y <= SEA; y++) w.set(x, y, z, ID.water);
  }
  for (let i = 0; i < 90; i++) { const x = Math.floor(r() * 176), z = Math.floor(r() * 176), y = w.top(x, z); const b = w.get(x, y, z); if (b === ID.sand && y >= SEA && y <= SEA + 2) tree(w, x, y, z, r, 'palm'); else if (b === ID.grass && r() < 0.5) tree(w, x, y, z, r, 'maple'); }
  return { w, spawn: [88, 46, 170, 0, -0.35], sun: [120, 36] };
});

scene('cave', '洞窟(暗い・鉱石)', '日光の届かない場所。暗い所の色・鉱石の見え方', (seed) => {
  const w = new Vox(128, 56, 128), r = rng(seed + 5);
  for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) {
    const h = Math.floor(34 + fbm(x / 30, z / 30, seed) * 12);
    for (let y = 0; y <= h; y++) {
      const c = fbm3(x / 14, y / 8, z / 14, seed), cav = c > 0.58 && y > 4 && y < h - 3;
      if (cav) continue;
      let b = y === 0 ? ID.bedrock : y > h - 2 ? ID.grass : y > h - 5 ? ID.dirt : ID.stone;
      if (b === ID.stone) { const q = r(); b = q < 0.02 ? ID.coal : q < 0.03 ? ID.iron : q < 0.034 ? ID.gold : q < 0.036 ? ID.diamond : q < 0.2 ? ID.messy : ID.stone; }
      w.set(x, y, z, b);
    }
  }
  for (let y = 18; y < 56; y++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) w.set(64 + dx, y, 64 + dz, 0);   // 地上へ抜ける穴(光の筋の確認)
  for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) for (let y = 0; y < 14; y++) if (w.get(x, y, z) === 0 && y > 1 && y < 5 && fbm(x / 10, z / 10, seed + 8) > 0.55) w.set(x, y, z, ID.water);
  return { w, spawn: [64, 30, 52, 3.14, -0.45], sun: [140, 50] };
});
function fbm3(x, y, z, s) { return (fbm(x + y * 0.7, z, s + 31, 3) + fbm(x, z + y * 0.9, s + 77, 3)) / 2; }

scene('village', '建物と街(レンガ・ガラス・橋)', '人工物・窓・屋根・影の落ち方', (seed) => {
  const w = new Vox(128, 48, 128), r = rng(seed + 6);
  for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) { for (let y = 0; y <= 8; y++) w.set(x, y, z, y === 0 ? ID.bedrock : y === 8 ? ID.grass : y > 5 ? ID.dirt : ID.stone); if (Math.abs(z - 64) < 4) { for (let y = 7; y <= 8; y++) w.set(x, y, z, y === 8 ? 0 : ID.dirt); } }
  for (let z = 0; z < w.sz; z++) for (let x = 0; x < w.sx; x++) if (Math.abs(z - 64) < 3 && w.get(x, 7, z)) { w.set(x, 7, z, ID.gravel); }
  for (let z = 0; z < w.sz; z++) for (let x = 56; x < 72; x++) { for (let y = 5; y <= 8; y++) w.set(x, y, z, y === 8 ? 0 : 0); for (let y = 0; y <= 5; y++) w.set(x, y, z, y === 0 ? ID.bedrock : y === 5 ? ID.sand : ID.dirt); for (let y = 6; y <= 7; y++) w.set(x, y, z, ID.water); }
  for (let x = 56; x < 72; x++) for (let z = 61; z <= 67; z++) { for (let y = 6; y <= 7; y++) w.set(x, y, z, 0); w.set(x, 8, z, ID.planks); if (z === 61 || z === 67) w.set(x, 9, z, ID.planks); }   // 橋
  const house = (x0, z0, sx, sz, hgt, wall, roof) => {
    for (let y = 9; y <= 9 + hgt; y++) for (let z = z0; z < z0 + sz; z++) for (let x = x0; x < x0 + sx; x++) { const edge = x === x0 || x === x0 + sx - 1 || z === z0 || z === z0 + sz - 1; if (edge) w.set(x, y, z, (y === 11 || y === 12) && ((x - x0) % 3 === 1 || (z - z0) % 3 === 1) && !(x === x0 || x === x0 + sx - 1) === !(z === z0 || z === z0 + sz - 1) ? ID.glass : wall); else w.set(x, y, z, 0); }
    for (let z = z0; z < z0 + sz; z++) for (let x = x0; x < x0 + sx; x++) w.set(x, 9, z, ID.planks);
    for (let k = 0; k < Math.ceil(sx / 2); k++) for (let z = z0 - 1; z <= z0 + sz; z++) for (const x of [x0 - 1 + k, x0 + sx - k]) w.set(x, 10 + hgt + k, z, roof);
    for (let z = z0 - 1; z <= z0 + sz; z++) for (let x = x0 + Math.ceil(sx / 2) - 1; x <= x0 + sx - Math.ceil(sx / 2); x++) w.set(x, 10 + hgt + Math.ceil(sx / 2) - 1, z, roof);
    for (let y = 10; y <= 11; y++) w.set(x0 + Math.floor(sx / 2), y, z0, 0);
  };
  house(20, 30, 11, 9, 4, ID.brick, ID.planks); house(36, 80, 9, 9, 3, ID.planks, ID.stonebrick); house(84, 36, 13, 10, 4, ID.stonebrick, ID.brick); house(90, 80, 9, 9, 5, ID.brick, ID.stonebrick);
  for (let y = 9; y < 30; y++) for (let dz = 0; dz < 5; dz++) for (let dx = 0; dx < 5; dx++) { const e = dx === 0 || dx === 4 || dz === 0 || dz === 4; if (e) w.set(100 + dx, y, 100 + dz, y % 7 === 4 && (dx + dz) % 2 ? ID.glass : ID.stonebrick); }
  for (let i = 0; i < 40; i++) { const x = Math.floor(r() * 128), z = Math.floor(r() * 128), y = w.top(x, z); if (w.get(x, y, z) === ID.grass && w.get(x, y + 1, z) === 0 && Math.abs(z - 64) > 5) tree(w, x, y, z, r, 'maple'); }
  return { w, spawn: [64, 22, 20, 3.14, -0.3], sun: [130, 40] };
});

export const GALLERY_COLS = 32;
export function buildGallery(names) {
  const rows = Math.ceil(names.length / GALLERY_COLS), sx = GALLERY_COLS * 2 + 6, sz = rows * 2 + 8, w = new Vox(sx, 12, sz);
  for (let z = 0; z < sz; z++) for (let x = 0; x < sx; x++) { w.set(x, 0, z, ID.bedrock); w.set(x, 1, z, ID.stone); w.set(x, 2, z, ((x >> 1) + (z >> 1)) & 1 ? ID.stone : ID.messy); }
  const cells = [];
  names.forEach((n, i) => { const x = 3 + (i % GALLERY_COLS) * 2, z = 4 + Math.floor(i / GALLERY_COLS) * 2; cells.push({ name: n, x, z }); });
  return { w, cells, spawn: [sx / 2, 7, 1.5, 3.14, -0.45], sun: [150, 55] };
}
