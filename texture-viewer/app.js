// 画面・操作・読み込み。ファイルが変わったら、自動で読み直す(ゲームに入って、再読み込みして、確認する手間をなくす)。
import { Renderer } from './gpu.js';
import { SCENES, BLOCKS, ID, buildGallery, GALLERY_COLS } from './gen.js';
import { buildMesh } from './mesh.js';
import { dirFromAngles } from './math.js';
import { buildSeedScene, toWorld, toLocal } from './seedscene.js';

const $ = (s, p = document) => p.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); kids.flat().forEach(k => e.append(k)); return e; };
const SAVE_KEY = 'shaderTexViewer';
const S = Object.assign({ scene: 'plains', shader: '', texture: 'default2', shadow: true, strength: 0.9, shadowRadius: 48, shadowSize: 4096, fogDist: 160, skyFog: true,
  scale: 100, fov: 70, speed: 10, az: 140, el: 48, flow: false, flowSpeed: 6, seed: 7, panel: true, lobby: '20203', lx: 0, lz: 0, bright: true }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
const save = () => localStorage.setItem(SAVE_KEY, JSON.stringify(S));
const api = async (p) => { const r = await fetch(p, { cache: 'no-store' }); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };

const cv = $('#cv'), R = new Renderer(cv);
const cam = { pos: [80, 30, 80], yaw: 0, pitch: -0.2 };
let shaderList = [], texList = [], dropped = [];          // dropped: zip から読んだパック { id, name, code }
let curShaderCode = '', stdCode = '', useShader = true, texCompare = false;
let scene = null, sceneMesh = null, names = [], atlasCache = new Map(), texVersion = 0;
const status = { shader: '', tex: '', scene: '' };

/* ================= テクスチャ(アトラス) ================= */
const bmpCache = new Map();   // 読んだ絵(変わったファイルだけ読み直す)
async function loadBitmap(url) {
  if (bmpCache.has(url)) return bmpCache.get(url);
  const r = await fetch(url, { cache: 'no-store' }); const b = r.ok ? await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null;
  bmpCache.set(url, b); return b;
}
async function buildAtlas(packId) {
  const key = packId + '#' + texVersion; if (atlasCache.has(key)) return atlasCache.get(key);
  const have = new Set(packId === 'default2' ? names : await api('/api/texlist/' + packId));
  const imgs = await Promise.all(names.map(async n => {
    const useP = packId !== 'default2' && have.has(n);
    return (await loadBitmap(`/tex/${useP ? packId : 'default2'}/${n}.png`)) || (await loadBitmap(`/tex/default2/${n}.png`));
  }));
  let T = 8; imgs.forEach(b => { if (b) T = Math.max(T, b.width); }); T = Math.min(T, 128);
  const cols = Math.ceil(Math.sqrt(names.length)), rows = Math.ceil(names.length / cols);
  const c = el('canvas'); c.width = cols * T; c.height = rows * T;
  const g = c.getContext('2d', { willReadFrequently: false }); g.imageSmoothingEnabled = false;
  imgs.forEach((b, i) => { if (b) g.drawImage(b, 0, 0, b.width, b.height, (i % cols) * T, Math.floor(i / cols) * T, T, T); });
  const a = { canvas: c, cols, tilePx: T }; atlasCache.set(key, a);
  if (atlasCache.size > 4) atlasCache.delete(atlasCache.keys().next().value);
  return a;
}
async function applyTexture() {
  const t0 = performance.now();
  const id = texCompare ? 'default2' : S.texture;
  const a = await buildAtlas(id);
  R.setAtlas(a.canvas, a.cols, a.tilePx, names);
  status.tex = `${id}(${a.tilePx}px) を適用 ${Math.round(performance.now() - t0)}ms`; renderStatus();
}

/* ================= シェーダー ================= */
function setErr(e, extra) {
  const box = $('#err'); if (!box) return;
  if (!e) { box.style.display = 'none'; box.textContent = ''; return; }
  box.style.display = 'block'; box.textContent = (extra ? extra + '\n' : '') + e.message;
  if (e.src) box.append(el('code', { textContent: e.src }));
}
async function shaderCodeOf(id) {
  if (!id) return '';
  const d = dropped.find(x => x.id === id); if (d) return d.code;
  return (await api('/api/shader/' + encodeURIComponent(id))).code;
}
async function applyShader(reason = '') {
  const t0 = performance.now();
  try {
    const code = await shaderCodeOf(S.shader);
    const info = await R.compile(code);
    curShaderCode = code;
    R.use(useShader ? curShaderCode : '');
    status.shader = `${S.shader || '標準'} を適用 ${Math.round(performance.now() - t0)}ms${info.hooks.length ? ' / 使っているフック: ' + info.hooks.join(', ') : ''}${reason ? '(' + reason + ')' : ''}`;
    setErr(null);
  } catch (e) {
    status.shader = '読み込めませんでした(前の状態のまま表示中)'; setErr(e, `「${S.shader || '標準'}」`);
    console.warn(e);
    if (R.cache.size) R.use(R.cache.has(curShaderCode) ? (useShader ? curShaderCode : '') : '');
  }
  renderStatus();
}
async function unzip(buf) {
  const v = new DataView(buf), u = new Uint8Array(buf); let e = u.length - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip ではありません');
  const n = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true), total = 0; const files = [];
  for (let i = 0; i < n; i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true),
      xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true), name = new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (!/(\.wgsl|(^|\/)pack\.json)$/i.test(name)) continue;
    total += full; if (total > (1 << 21)) throw new Error('大きすぎます');
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), data = u.subarray(start, start + size);
    let out = data;
    if (method === 8) out = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    else if (method !== 0) throw new Error('対応していない圧縮です');
    files.push({ name, text: new TextDecoder().decode(out) });
  }
  return files;
}
async function addZip(file) {
  const files = await unzip(await file.arrayBuffer());
  const meta = files.find(f => /pack\.json$/i.test(f.name)), wgsl = files.filter(f => /\.wgsl$/i.test(f.name)).sort((a, b) => a.name < b.name ? -1 : 1);
  if (!meta || !wgsl.length) throw new Error('pack.json と .wgsl が必要です');
  const m = JSON.parse(meta.text.replace(/^﻿/, '')); if (m.apiVersion !== 5) throw new Error('apiVersion ' + m.apiVersion + ' には未対応(5 のみ)');
  const id = 'zip:' + (m.name || file.name); dropped = dropped.filter(d => d.id !== id);
  dropped.push({ id, name: (m.name || file.name) + '(zip)', code: wgsl.map(f => f.text).join('\n') });
  S.shader = id; save(); buildPanel(); await applyShader('zip');
}

/* ================= 場面 ================= */
let seedBusy = false;
const tileOf = (n) => { const i = names.indexOf(n); return i >= 0 ? i : names.indexOf('stone'); };
// 実際の地形。keep=true は、今いる場所のまわりを読み足す(飛んでいる位置は変えない)
async function loadSeed(keep = false) {
  if (seedBusy) return; seedBusy = true;
  const t0 = performance.now();
  try {
    const world = keep && scene?.key === 'seed' ? toWorld(scene, cam.pos) : null;
    const cx = world ? world[0] : S.lx, cz = world ? world[2] : S.lz;
    const sc = await buildSeedScene(names, S.lobby, cx, cz, (a, b) => { status.scene = `地形を計算中 ${a}/${b}`; renderStatus(); hudNote = status.scene; });
    const next = { key: 'seed', w: sc.w, origin: sc.origin, size: sc.size, gallery: null };
    sceneMesh = buildMesh(sc.w, tileOf, null, S.bright);
    R.setMesh(sceneMesh); scene = next;
    if (world) cam.pos = toLocal(next, world);
    else {
      const lx = Math.max(1, Math.min(sc.size - 2, Math.floor(S.lx - sc.origin[0]))), lz = Math.max(1, Math.min(sc.size - 2, Math.floor(sc.size - (S.lz - sc.origin[2]))));
      const top = sc.w.top(lx, lz);
      cam.pos = toLocal(next, [S.lx, sc.origin[1] + (top < 0 ? 140 : top) + 18, S.lz - 20]); cam.yaw = 0; cam.pitch = -0.55; S.az = 140; S.el = 55;
    }
    S.scene = 'seed'; save();
    status.scene = `実際の地形 ${S.lobby}: 面 ${(sceneMesh.opaque.count / 6 | 0).toLocaleString()} 作成 ${Math.round(performance.now() - t0)}ms`; hudNote = '';
  } catch (e) { status.scene = '地形を読めませんでした: ' + e.message; hudNote = status.scene; console.warn(e); }
  finally { seedBusy = false; renderStatus(); syncSliders(); }
}
let hudNote = '';
// 2D の地図(更新ウォッチと同じもの)との切り替え
let map2d = null;
function show2d(on) {
  if (on && !map2d) {
    const at = scene?.key === 'seed' ? toWorld(scene, cam.pos) : [S.lx, 0, S.lz];
    map2d = el('iframe', { src: `../seedmap/map.html#seed=${encodeURIComponent(S.lobby)}&x=${Math.round(at[0])}&z=${Math.round(at[2])}&s=2&m=S`, style: 'position:absolute;inset:0;width:100%;height:100%;border:0;background:#fff;z-index:3' });
    map2d.onload = () => { const d = map2d.contentDocument; const st = d.createElement('style'); st.textContent = '.hero{display:none}#box3,#d2,#d3{display:none!important}'; d.head.append(st); };
    $('#stage').append(map2d); document.exitPointerLock?.(); keys.clear();
  } else if (!on && map2d) {
    const h = map2d.contentWindow.location.hash, g = (re) => { const m = re.exec(h); return m ? decodeURIComponent(m[1]) : null; };
    const seedNow = g(/seed=([^&]*)/), x = g(/x=(-?\d+)/), z = g(/z=(-?\d+)/);
    const moved = scene?.key !== 'seed' || (seedNow && seedNow !== S.lobby) || (x !== null && (() => { const at = toWorld(scene, cam.pos); return Math.abs(at[0] - x) > 2 || Math.abs(at[2] - z) > 2; })());
    if (seedNow) S.lobby = seedNow; if (x !== null) S.lx = Number(x); if (z !== null) S.lz = Number(z);
    map2d.remove(); map2d = null; save();
    if (moved) loadSeed().then(buildPanel);
  }
  document.body.classList.toggle('map2d', !!map2d);
  $('#view2d').textContent = map2d ? '3D に戻る' : '2D の地図';
}
async function loadScene(key, keepCam = false) {
  if (key === 'seed') return loadSeed(keepCam);
  const t0 = performance.now();
  let sc, gallery = null;
  if (key === 'gallery') {
    const g = buildGallery(names); sc = g; gallery = g.cells;
  } else sc = SCENES[key].build(S.seed);
  scene = { key, ...sc, gallery };
  if (gallery) scene.cellMap = new Map(gallery.map(c => [c.x + ',' + c.z, c]));
  sceneMesh = buildMesh(sc.w, (n) => { const i = names.indexOf(n); return i >= 0 ? i : names.indexOf('stone'); }, gallery);
  R.setMesh(sceneMesh);
  if (!keepCam) { const [x, y, z, yaw, pitch] = sc.spawn; cam.pos = [x, y, z]; cam.yaw = yaw; cam.pitch = pitch; if (key !== 'gallery') { S.az = sc.sun[0]; S.el = sc.sun[1]; } }
  S.scene = key; save();
  status.scene = `${key === 'gallery' ? 'テクスチャ見本' : SCENES[key].name}: 面 ${(sceneMesh.opaque.count / 6 | 0).toLocaleString()} 作成 ${Math.round(performance.now() - t0)}ms`; renderStatus(); syncSliders();
}

/* ================= 操作 ================= */
const keys = new Set(); let locked = false, last = performance.now(), fpsN = 0, fpsT = 0, shot = false, sec = 0;
cv.addEventListener('click', () => { if (!locked) cv.requestPointerLock?.(); });
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cv; });
document.addEventListener('mousemove', (e) => { if (!locked) return; cam.yaw += e.movementX * 0.0025; cam.pitch = Math.max(-1.55, Math.min(1.55, cam.pitch - e.movementY * 0.0025)); });
addEventListener('keydown', (e) => {
  if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
  keys.add(e.code);
  if (e.code === 'KeyB') toggleShader();
  if (e.code === 'KeyT') toggleTex();
  if (e.code === 'KeyP') shot = true;
  if (e.code === 'Tab') { e.preventDefault(); togglePanel(); }
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
cv.addEventListener('wheel', (e) => { e.preventDefault(); S.speed = Math.max(1, Math.min(80, S.speed * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); syncSliders(); }, { passive: false });
function toggleShader() { useShader = !useShader; R.use(useShader ? curShaderCode : ''); syncSliders(); renderStatus(); }
async function toggleTex() { texCompare = !texCompare; await applyTexture(); renderStatus(); }
function togglePanel() { S.panel = !S.panel; document.body.classList.toggle('nopanel', !S.panel); save(); resize(); }

function sunVec() { const a = S.az * Math.PI / 180, e = S.el * Math.PI / 180; return [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)]; }
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function lightState() {
  const sun = sunVec(), dayF = sstep(-0.06, 0.25, sun[1]), warm = sstep(0.35, 0.0, sun[1]) * sstep(-0.12, 0.0, sun[1]);
  let sky = mix3([0.28, 0.33, 0.60], [1.0, 0.98, 0.93], dayF); sky = mix3(sky, [1.0, 0.72, 0.5], warm * 0.5);
  const amb = mix3([0.10, 0.12, 0.20], [0.35, 0.35, 0.36], dayF);
  let fog = mix3([0.03, 0.04, 0.09], [0.72, 0.82, 0.95], dayF); fog = mix3(fog, [0.95, 0.62, 0.42], warm * 0.7);
  return { sun, dayF, sky, amb, fog };
}

/* 見ているブロックを調べる(視線を、1 ブロックずつ進める) */
function pick() {
  if (!scene) return null; const w = scene.w, d = dirFromAngles(cam.yaw, cam.pitch); let [px, py, pz] = cam.pos;
  let x = Math.floor(px), y = Math.floor(py), z = Math.floor(pz); const sx = Math.sign(d[0]), sy = Math.sign(d[1]), sz = Math.sign(d[2]);
  const tx = sx ? Math.abs(1 / d[0]) : 1e9, ty = sy ? Math.abs(1 / d[1]) : 1e9, tz = sz ? Math.abs(1 / d[2]) : 1e9;
  let mx = sx ? (sx > 0 ? x + 1 - px : px - x) * tx : 1e9, my = sy ? (sy > 0 ? y + 1 - py : py - y) * ty : 1e9, mz = sz ? (sz > 0 ? z + 1 - pz : pz - z) * tz : 1e9;
  for (let i = 0; i < 160; i++) {
    const id = w.get(x, y, z);
    if (scene.gallery && y === 3) { const c = scene.cellMap?.get(x + ',' + z); if (c) return { name: c.name, tex: c.name, pos: [x, y, z] }; }
    if (id && BLOCKS[id] && BLOCKS[id].kind !== 'liquid') { const b = BLOCKS[id]; return { name: b.name, tex: `${b.top} / ${b.side}`, pos: [x, y, z] }; }
    if (mx < my && mx < mz) { x += sx; mx += tx; } else if (my < mz) { y += sy; my += ty; } else { z += sz; mz += tz; }
    if (x < -2 || z < -2 || y < -2 || x > w.sx + 2 || y > w.sy + 20 || z > w.sz + 2) break;
  }
  return null;
}

function resize() {
  const stage = $('#stage'), r = devicePixelRatio * S.scale / 100;
  cv.width = Math.max(2, Math.floor(stage.clientWidth * r)); cv.height = Math.max(2, Math.floor(stage.clientHeight * r));
  $('#cross').style.left = stage.clientWidth / 2 + 'px';
}
addEventListener('resize', resize);

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now; fpsN++; fpsT += dt; sec += dt;
  if (fpsT >= 0.5) { $('#fps').textContent = Math.round(fpsN / fpsT) + ' FPS'; fpsN = 0; fpsT = 0; hud(); }
  if (S.flow) { S.el += S.flowSpeed * dt; if (S.el > 200) S.el = -20; syncSliders(true); }
  const f = [Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)], r = [Math.cos(cam.yaw), 0, Math.sin(cam.yaw)], sp = S.speed * (keys.has('ControlLeft') ? 3 : 1) * dt;
  const mv = (v, k) => { cam.pos[0] += v[0] * k; cam.pos[1] += v[1] * k; cam.pos[2] += v[2] * k; };
  if (keys.has('KeyW')) mv(f, sp); if (keys.has('KeyS')) mv(f, -sp); if (keys.has('KeyD')) mv(r, sp); if (keys.has('KeyA')) mv(r, -sp);
  if (keys.has('Space')) cam.pos[1] += sp; if (keys.has('ShiftLeft')) cam.pos[1] -= sp;
  if (!R.cur || !scene || map2d) return;
  // 端に近づいたら、今いる場所のまわりを読み直す
  if (scene.key === 'seed' && !seedBusy && (cam.pos[0] < 40 || cam.pos[0] > scene.size - 40 || cam.pos[2] < 40 || cam.pos[2] > scene.size - 40)) loadSeed(true);
  const L = lightState();
  R.frame({ eye: cam.pos, yaw: cam.yaw, pitch: cam.pitch, fov: S.fov * Math.PI / 180, sun: L.sun, dayF: L.dayF, skyColour: L.sky, ambient: L.amb, fogColour: L.fog,
    fogStart: S.fogDist * 0.55, fogEnd: S.fogDist, skyFog: S.skyFog, shadow: S.shadow && !(scene.key === 'seed' && S.bright), strength: S.strength, shadowRadius: S.shadowRadius, seconds: sec % 3600 });
  if (shot) { shot = false; cv.toBlob(b => { const a = el('a', { href: URL.createObjectURL(b), download: `shader-view-${Date.now()}.png` }); a.click(); }); }
}
let lastPick = null;
function hud() {
  const p = pick(); lastPick = p;
  $('#hud').innerHTML = '';
  const add = (t) => $('#hud').append(el('div', { className: 'ol l', textContent: t }));
  if (hudNote) add(hudNote);
  add(`位置 ${(scene?.key === 'seed' ? toWorld(scene, cam.pos) : cam.pos).map(v => v.toFixed(1)).join(', ')}   向き ${(cam.yaw * 57.3 % 360).toFixed(0)}° / ${(cam.pitch * 57.3).toFixed(0)}°`);
  add(`${useShader ? 'シェーダー: ' + (S.shader || '標準') : 'シェーダー: 標準(比較中)'}   テクスチャ: ${texCompare ? '標準(比較中)' : S.texture}`);
  if (p) add(`見ている: ${p.name}   絵: ${p.tex}`);
}

/* ================= パネル ================= */
const tabsDef = [['scene', 'シーン'], ['shader', 'シェーダー'], ['tex', 'テクスチャ'], ['view', '表示']];
let tab = localStorage.getItem('stvTab') || 'scene';
const sliders = {};
function slider(parent, label, key, min, max, step, fmt = (v) => v, onInput = () => { }) {
  const input = el('input', { type: 'range', min, max, step, value: S[key] }), val = el('span', { className: 'val' });
  const sync = () => { input.value = S[key]; val.textContent = fmt(S[key]); }; sync(); sliders[key] = sync;
  input.oninput = () => { S[key] = Number(input.value); sync(); save(); onInput(); };
  parent.append(el('div', { className: 'row' }, el('label', { textContent: label }), input, val)); return input;
}
function check(parent, label, key, onChange = () => { }) {
  const c = el('input', { type: 'checkbox', checked: !!S[key] }); c.onchange = () => { S[key] = c.checked; save(); onChange(); };
  parent.append(el('label', { style: 'display:flex;gap:8px;align-items:center;margin:6px 0' }, c, el('span', { textContent: label }))); sliders[key] = () => { c.checked = !!S[key]; };
}
function syncSliders(light) { for (const k in sliders) sliders[k](); }
function renderStatus() {
  const e = $('#stat'); if (!e) return;
  e.innerHTML = ''; for (const k of ['scene', 'shader', 'tex']) if (status[k]) e.append(el('div', { className: 'hint', textContent: status[k] }));
}
function buildPanel() {
  const tabs = $('#tabs'), body = $('#body'); tabs.innerHTML = ''; body.innerHTML = '';
  tabsDef.forEach(([k, n]) => tabs.append(el('button', { textContent: n, className: tab === k ? 'on' : '', onclick: () => { tab = k; localStorage.setItem('stvTab', k); buildPanel(); } })));
  const sec = (k) => { const s = el('div', { className: 'sec' + (tab === k ? ' on' : '') }); body.append(s); return s; };

  const s1 = sec('scene');
  s1.append(el('h3', { textContent: '場面(地形)を選ぶ' }));
  const grid = el('div', { className: 'grid' });
  for (const k in SCENES) grid.append(el('button', { textContent: SCENES[k].name, className: S.scene === k ? 'on' : '', title: SCENES[k].hint, onclick: async () => { await loadScene(k); buildPanel(); } }));
  grid.append(el('button', { textContent: 'テクスチャ見本(全部並べる)', className: S.scene === 'gallery' ? 'on' : '', onclick: async () => { await loadScene('gallery'); buildPanel(); } }));
  s1.append(grid);
  s1.append(el('h3', { textContent: '実際の地形(サーバー番号)' }));
  const lobby = el('input', { type: 'text', value: S.lobby }), gx = el('input', { type: 'text', value: S.lx, style: 'width:64px;flex:none' }), gz = el('input', { type: 'text', value: S.lz, style: 'width:64px;flex:none' });
  const open = async () => { S.lobby = lobby.value.trim() || '20203'; S.lx = Number(gx.value) || 0; S.lz = Number(gz.value) || 0; save(); await loadSeed(); buildPanel(); };
  s1.append(el('div', { className: 'row' }, el('label', { textContent: '番号' }), lobby));
  s1.append(el('div', { className: 'row' }, el('label', { textContent: 'X / Z' }), gx, gz, el('button', { textContent: '飛んで見る', className: S.scene === 'seed' ? 'on' : '', onclick: open })));
  check(s1, '暗い場所も、外と同じ明るさにする', 'bright', () => { if (scene?.key === 'seed') loadSeed(true); });
  s1.append(el('p', { className: 'hint', textContent: 'ブロックはすり抜けて、自由に飛べます(WASD・Space・Shift、ホイールで速さ)。端に近づくと自動で読み足します。右上の「2D の地図」で切り替え。' }));
  s1.append(el('p', { className: 'hint', textContent: S.scene === 'gallery' ? '使える絵を 1 つずつ立方体にして並べています。見ている絵の名前が、左上に出ます。' : (SCENES[S.scene]?.hint || '') }));
  const sr = el('div', { className: 'row' }, el('label', { textContent: 'シード' }), el('input', { type: 'text', value: S.seed, style: 'width:80px;flex:none' }), el('button', { textContent: '作り直す', onclick: async () => { S.seed = Number($('input', sr).value) || 1; save(); if (S.scene !== 'gallery') await loadScene(S.scene); } }));
  s1.append(sr);
  s1.append(el('h3', { textContent: '時間(太陽の向き)' }));
  const pre = el('div', { className: 'grid' });
  for (const [n, az, e] of [['朝', 80, 12], ['昼', 140, 55], ['夕方', 250, 6], ['夜', 140, -30]]) pre.append(el('button', { textContent: n, onclick: () => { S.az = az; S.el = e; S.flow = false; save(); syncSliders(); } }));
  s1.append(pre);
  slider(s1, '方角', 'az', 0, 360, 1, v => v + '°'); slider(s1, '高さ', 'el', -40, 90, 1, v => Math.round(v) + '°');
  check(s1, '時間を流す', 'flow'); slider(s1, '流れる速さ', 'flowSpeed', 1, 40, 1, v => v + '°/秒');
  if (S.scene === 'gallery') {
    s1.append(el('h3', { textContent: 'テクスチャを名前で探す' }));
    const inp = el('input', { type: 'text', placeholder: '例: grass_top' }), list = el('div', { className: 'hint' });
    inp.oninput = () => { const q = inp.value.trim().toLowerCase(); list.textContent = ''; if (!q) return; names.filter(n => n.includes(q)).slice(0, 8).forEach(n => list.append(el('button', { textContent: n, style: 'margin:2px', onclick: () => gotoCell(n) }))); };
    s1.append(el('div', { className: 'row' }, inp), list);
  }

  const s2 = sec('shader');
  s2.append(el('h3', { textContent: 'シェーダーパック(自動で読み直し)' }));
  const sel = el('select'); sel.append(el('option', { value: '', textContent: '標準(パックなし)' }));
  shaderList.forEach(p => sel.append(el('option', { value: p.id, textContent: p.name })));
  dropped.forEach(p => sel.append(el('option', { value: p.id, textContent: p.name })));
  sel.value = S.shader; sel.onchange = async () => { S.shader = sel.value; save(); await applyShader('選択'); };
  s2.append(el('div', { className: 'row' }, sel));
  const zip = el('input', { type: 'file', accept: '.zip' }); zip.onchange = async () => { try { await addZip(zip.files[0]); } catch (e) { setErr(e, 'zip'); } zip.value = ''; };
  s2.append(el('div', { className: 'row' }, el('label', { textContent: 'zip を追加' }), zip));
  s2.append(el('div', { className: 'row' }, el('button', { textContent: '読み直す', onclick: () => applyShader('手動') }), el('button', { textContent: 'ON/OFF 比較(B)', className: useShader ? '' : 'on', onclick: toggleShader })));
  s2.append(el('div', { id: 'err' }));
  s2.append(el('p', { className: 'hint', textContent: 'シェーダーパックの zip は、上の「zip を追加」か、画面へのドラッグ&ドロップで読み込めます(端末の中だけで使います)。エラーは、行番号つきで、上の赤い枠に出ます。' }));
  s2.append(el('h3', { textContent: '影' }));
  check(s2, '影を出す', 'shadow'); slider(s2, '影の濃さ', 'strength', 0, 1, 0.05, v => v.toFixed(2)); slider(s2, '影の範囲', 'shadowRadius', 16, 128, 4, v => v + ' ブロック');
  const ss = el('select'); for (const n of [2048, 4096, 8192]) ss.append(el('option', { value: n, textContent: `影の細かさ ${n}` })); ss.value = S.shadowSize; ss.onchange = () => { S.shadowSize = Number(ss.value); R.setShadowSize(S.shadowSize); save(); };
  s2.append(el('div', { className: 'row' }, ss));

  const s3 = sec('tex');
  s3.append(el('h3', { textContent: 'テクスチャパック(自動で読み直し)' }));
  const ts = el('select'); texList.forEach(p => ts.append(el('option', { value: p.id, textContent: `${p.name}(${p.count} 枚)` })));
  ts.value = S.texture; ts.onchange = async () => { S.texture = ts.value; texCompare = false; save(); await applyTexture(); };
  s3.append(el('div', { className: 'row' }, ts));
  s3.append(el('div', { className: 'row' }, el('button', { textContent: '読み直す', onclick: () => { texVersion++; applyTexture(); } }), el('button', { textContent: '標準と比べる(T)', className: texCompare ? 'on' : '', onclick: toggleTex })));
  s3.append(el('p', { className: 'hint', textContent: '下の「テクスチャのフォルダを読み込む」で、持っているパックの textures フォルダを選ぶと切り替わります。パックに無い絵は、簡易テクスチャで補います。大きさの違う絵は、最も大きい大きさにそろえて表示します。' }));
  s3.append(el('p', { className: 'hint', textContent: '「シーン」の「テクスチャ見本」を開くと、全部の絵を立方体で並べて確かめられます。' }));

  const s4 = sec('view');
  s4.append(el('h3', { textContent: '表示' }));
  slider(s4, '画質(解像度)', 'scale', 40, 200, 10, v => v + '%', resize); slider(s4, '視野', 'fov', 40, 110, 1, v => v + '°');
  slider(s4, '霧の距離', 'fogDist', 40, 600, 10, v => v + ' ブロック'); check(s4, '霧の色を、空から計算する(重い)', 'skyFog');
  slider(s4, '移動の速さ', 'speed', 1, 80, 1, v => Math.round(v) + '/秒');
  s4.append(el('p', { className: 'hint', textContent: 'このビューアは、ゲームのエンジンではなく、独自の描画で、シェーダーパックの書き方を動かしています。光・空・霧・水の値は近似で、ゲーム内の見た目とは同じになりません(水の屈折や、水面下の見え方など、動かないものもあります)。' }));
  s4.append(el('div', { id: 'stat' }));
  if (!sliders.__init) { sliders.__init = () => { }; }
  renderStatus();
}

/* ================= 起動 ================= */
async function gotoCell(n) {
  const c = scene?.gallery?.find(c => c.name === n); if (!c) return;
  cam.pos = [c.x + 0.5, 5.2, c.z - 2.2]; cam.yaw = 0; cam.pitch = -0.55;
}
function listenEvents() {
  const es = new EventSource('/events'); let t = null;
  es.onmessage = (m) => {
    let e; try { e = JSON.parse(m.data); } catch { return; }
    clearTimeout(t);
    t = setTimeout(async () => {
      if (e.kind === 'page') { location.reload(); return; }
      if (e.kind === 'shader' && (e.id === S.shader || shaderList.length === 0)) { await applyShader('ファイルが変わったので自動で読み直し'); }
      if (e.kind === 'shader') { shaderList = await api('/api/shaders'); buildPanel(); }
      if (e.kind === 'texture') { if (e.file) bmpCache.delete(`/tex/${e.id}/${e.file}`); else bmpCache.clear(); texVersion++; texList = await api('/api/textures'); if (e.id === S.texture || e.id === 'default2') await applyTexture(); buildPanel(); }
    }, 150);
  };
}
async function main() {
  document.body.classList.toggle('nopanel', !S.panel);
  $('#toggle').onclick = togglePanel;
  $('#view2d').onclick = () => show2d(!map2d);
  const st = document.createElement('style'); st.textContent = '.nopanel #stage{right:0!important}.nopanel #panel{display:none}.nopanel #toggle{right:10px!important}'; document.head.append(st);
  resize();
  try { await R.init(); } catch (e) { $('#hud').append(el('div', { className: 'ol', textContent: String(e.message) })); return; }
  [shaderList, texList] = await Promise.all([api('/api/shaders'), api('/api/textures')]);
  names = (await api('/api/texlist/default2')).sort();
  if (!texList.find(p => p.id === S.texture)) S.texture = 'default2';
  if (S.shader && !shaderList.find(p => p.id === S.shader)) S.shader = '';
  await applyTexture();
  await R.compile('');
  await applyShader('起動');
  await loadScene(SCENES[S.scene] || S.scene === 'gallery' || S.scene === 'seed' ? S.scene : 'plains');
  buildPanel(); resize(); listenEvents();
  requestAnimationFrame(frame);
  addEventListener('dragover', (e) => { e.preventDefault(); $('#drop').style.display = 'flex'; });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) $('#drop').style.display = 'none'; });
  addEventListener('drop', async (e) => { e.preventDefault(); $('#drop').style.display = 'none'; const f = [...e.dataTransfer.files].find(f => /\.zip$/i.test(f.name)); if (f) try { await addZip(f); } catch (er) { tab = 'shader'; buildPanel(); setErr(er, 'zip'); } });
  window.__stv = { R, S, cam, get scene() { return scene; }, loadScene, applyShader, applyTexture, names: () => names };
}
// 場面を切り替えたとき、ギャラリーの索引を作る
const _ls = loadScene;
main().catch(e => { console.error(e); $('#hud').append(el('div', { className: 'ol', textContent: '起動に失敗: ' + e.message })); });
