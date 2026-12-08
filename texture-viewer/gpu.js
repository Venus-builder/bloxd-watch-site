// WebGPU の描画。シェーダーパック(apiVersion 5)の書き方を、このビューア独自の方法で動かす。
// ゲームのエンジンやコンパイラは使っていない。光・空・霧の値は近似なので、ゲーム内の見た目とは同じにならない。
import { mul, perspective, ortho, lookAt, invert, dirFromAngles } from './math.js';

const HEADER = `diagnostic(off, derivative_uniformity);
const bloxdPi: f32 = 3.1415926535898;
const bloxdTau: f32 = 6.2831853071796;
const bloxdChunkSize: i32 = 32;
const bloxdCloudTextureSize: i32 = 512;
struct Frame { vp: mat4x4f, light: mat4x4f, invVp: mat4x4f, eye: vec3f, seconds: f32, sun: vec3f, strength: f32, screen: vec2f, texel: f32, skyFog: f32,
  fogColour: vec3f, fogStart: f32, skyColour: vec3f, fogEnd: f32, ambientColour: vec3f, atlasCols: f32, tilePx: f32, dayF: f32, shadowSize: f32, pad3: f32 }
@group(0) @binding(0) var<uniform> uF: Frame;
@group(0) @binding(1) var uNoise: texture_2d<f32>;
@group(0) @binding(2) var uShadowMap: texture_depth_2d;
@group(0) @binding(3) var uCloud: texture_2d<f32>;
@group(0) @binding(4) var uAtlas: texture_2d<f32>;
struct BloxdFlags { opaque: bool, emissive: bool, vegetation: bool, dirt: bool, sand: bool, rock: bool, slab: bool, stairs: bool, flat: bool, placed: bool, held: bool, dropped: bool, thrown: bool, lifeform: bool }
struct BloxdVertexIn { position: vec3f, normal: vec3f, localPosition: vec3f, flags: BloxdFlags }
struct BloxdVertex { position: vec3f }
struct BloxdSurfaceIn { colour: vec3f, alpha: f32, enchantTier: u32, enchantColour: vec4f, enchantSpeed: f32, overlayColour: vec4f, position: vec3f, normal: vec3f, localPosition: vec3f, flags: BloxdFlags, textureId: u32, textureRotation: u32, uv: vec2f, mipLevel: f32 }
struct BloxdSurface { colour: vec3f,
#ifdef BLOXD_ALPHA
  alpha: f32,
#endif
  emission: vec3f, enchantColour: vec4f, overlayColour: vec4f }
struct BloxdLightIn { litColour: vec3f, directional: f32, diffuse: vec3f, emissive: vec3f, ambient: vec3f, blockLight: vec3f, skyLight: f32, ambientLightColour: vec3f, skyLightColour: vec3f, heldLight: vec3f, fogColour: vec3f, fogAlpha: f32, position: vec3f, normal: vec3f, localPosition: vec3f, flags: BloxdFlags, textureId: u32, textureRotation: u32, uv: vec2f, mipLevel: f32 }
struct BloxdLight { colour: vec3f }
struct BloxdOpaqueBehind { hit: bool, position: vec3f, distance: f32 }
struct BloxdSkyIn { position: vec3f, direction: vec3f, screenPosition: vec2f, luminance: f32, turbidity: f32, rayleigh: f32, yCameraOffset: f32, tint: vec3f, fogColour: vec3f, fogAlpha: f32, sunOpacity: f32, moonOpacity: f32, starOpacity: f32, skyLightColour: vec3f, ambientLightColour: vec3f }
struct BloxdSky { colour: vec3f }
var<private> pvPos: vec3f;
var<private> pvNormal: vec3f;
fn bloxdEyePosition() -> vec3f { return uF.eye; }
fn bloxdRenderOffset() -> vec3i { return vec3i(0); }
fn bloxdSunDirection() -> vec3f { return uF.sun; }
fn bloxdShadowDirection() -> vec3f { return select(-uF.sun, uF.sun, uF.sun.y > 0.0); }
fn bloxdSeconds() -> f32 { return uF.seconds; }
fn bloxdLit() -> bool { return true; }
fn bloxdWorldPosition(position: vec3f) -> vec3f { return position; }
fn bloxdValueNoise2dLattice(point: vec2i) -> vec4f { return textureLoad(uNoise, point & vec2i(255), 0); }
fn bloxdValueNoise2d(p: vec2f) -> vec4f {
  let i = vec2i(floor(p)); let t = floor(fract(p) * 256.0) / 256.0; let s = t * t * (3.0 - 2.0 * t);
  return mix(mix(bloxdValueNoise2dLattice(i), bloxdValueNoise2dLattice(i + vec2i(1, 0)), s.x),
             mix(bloxdValueNoise2dLattice(i + vec2i(0, 1)), bloxdValueNoise2dLattice(i + vec2i(1, 1)), s.x), s.y);
}
fn bloxdValueNoise3d(p: vec3f) -> vec4f {
  let z = floor(p.z); let t = p.z - z; let shift = vec2f(37.0, 81.0);
  return mix(bloxdValueNoise2d(p.xy + z * shift), bloxdValueNoise2d(p.xy + (z + 1.0) * shift), t * t * (3.0 - 2.0 * t));
}
fn bloxdValueNoise2dSlope(p: vec2f) -> vec3f {
  let i = vec2i(floor(p)); let t = fract(p); let s = t * t * (3.0 - 2.0 * t); let d = 6.0 * t * (1.0 - t);
  let a = bloxdValueNoise2dLattice(i).x; let b = bloxdValueNoise2dLattice(i + vec2i(1, 0)).x;
  let c = bloxdValueNoise2dLattice(i + vec2i(0, 1)).x; let e = bloxdValueNoise2dLattice(i + vec2i(1, 1)).x;
  return vec3f(mix(mix(a, b, s.x), mix(c, e, s.x), s.y), d.x * mix(b - a, e - c, s.y), d.y * mix(c - a, e - b, s.x));
}
fn pvGrad(c: vec3i) -> vec3f { return bloxdValueNoise2dLattice(c.xy + c.z * vec2i(15, 109)).xyz * 2.0 - 1.0; }
fn pvPerlin3(p: vec3f) -> f32 {
  let i = vec3i(floor(p)); let f = fract(p); let s = f * f * (3.0 - 2.0 * f);
  var v: array<f32, 8>;
  for (var k = 0; k < 8; k++) { let o = vec3i(k & 1, (k >> 1) & 1, (k >> 2) & 1); v[k] = dot(pvGrad(i + o), f - vec3f(o)); }
  let a = mix(mix(v[0], v[1], s.x), mix(v[2], v[3], s.x), s.y);
  let b = mix(mix(v[4], v[5], s.x), mix(v[6], v[7], s.x), s.y);
  return saturate(0.5 + 0.6 * mix(a, b, s.z));
}
fn bloxdGradientNoise2d(p: vec2f) -> f32 { return pvPerlin3(vec3f(p, 0.37)); }
fn bloxdGradientNoise3d(p: vec3f) -> f32 { return pvPerlin3(p); }
fn bloxdGradientNoise4d(p: vec4f) -> f32 { return pvPerlin3(p.xyz + p.w * vec3f(0.71, 0.53, 0.37)); }
fn bloxdGradientNoise2dPeriodic(p: vec2f, period: vec2f, seed: vec2i) -> vec2f {
  let n = max(vec2i(round(period)), vec2i(1)); let q = p / period * vec2f(n);
  let i = vec2i(floor(q)); let f = fract(q); let s = f * f * (3.0 - 2.0 * f);
  var v: array<vec2f, 4>;
  for (var k = 0; k < 4; k++) { let o = vec2i(k & 1, k >> 1); let c = ((i + o) % n + n) % n; let g = bloxdValueNoise2dLattice(c + seed) * 2.0 - 1.0; let d = f - vec2f(o); v[k] = vec2f(dot(g.xy, d), dot(g.zw, d)); }
  return saturate(0.5 + 0.7 * mix(mix(v[0], v[1], s.x), mix(v[2], v[3], s.x), s.y));
}
fn bloxdCloudTexel(texel: vec2i) -> f32 { return textureLoad(uCloud, texel & vec2i(511), 0).x; }
fn bloxdCloudSignedDistance(texel: vec2i) -> f32 { return 0.0; }
fn bloxdCloudSignedDistanceAhead(texel: vec2i, direction: vec2f) -> f32 { return 0.0; }
fn bloxdFragmentBlockPosition(position: vec3f, normal: vec3f) -> vec3i { return vec3i(floor(position - normal / 64.0)); }
fn bloxdTextureSize(mipLevel: f32) -> vec2u { return vec2u(u32(uF.tilePx)); }
fn bloxdTexel(textureId: u32, uv: vec2f, mipLevel: f32) -> vec4f {
  if (textureId < 1000u || textureId >= 100000u) { return vec4f(1.0); }
  var t = uv; if (t.x < 0.0 || t.x > 1.0 || t.y < 0.0 || t.y > 1.0) { t = fract(t); }
  t = clamp(t, vec2f(0.0), vec2f(0.99999));
  let cell = textureId - 1000u; let cols = u32(uF.atlasCols);
  let px = (vec2f(f32(cell % cols), f32(cell / cols)) + t) * uF.tilePx;
  return textureLoad(uAtlas, vec2i(px), 0);
}
fn bloxdTexelNeighbourhood(textureId: u32, uv: vec2f, mipLevel: f32) -> array<vec4f, 9> {
  let s = vec2f(bloxdTextureSize(mipLevel)); var r: array<vec4f, 9>;
  for (var dy = -1; dy <= 1; dy++) { for (var dx = -1; dx <= 1; dx++) { r[(dy + 1) * 3 + dx + 1] = bloxdTexel(textureId, uv + vec2f(f32(dx), f32(dy)) / s, mipLevel); } }
  return r;
}
fn pvLit(position: vec3f, bias: f32, soft: f32) -> f32 {
  let c = uF.light * vec4f(position, 1.0); let uv = vec2f(c.x * 0.5 + 0.5, 0.5 - c.y * 0.5);
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0 || c.z >= 1.0) { return 1.0; }
  let size = vec2f(textureDimensions(uShadowMap)); var sum = 0.0;
  for (var i = 0; i < 4; i++) { for (var j = 0; j < 4; j++) {
    let o = (vec2f(f32(i), f32(j)) - 1.5) * soft;
    sum += step(c.z - bias, textureLoad(uShadowMap, clamp(vec2i(uv * size + o), vec2i(0), vec2i(size) - 1), 0));
  } }
  return sum / 16.0;
}
fn bloxdShadow() -> f32 {
  let L = bloxdShadowDirection();
  let ndl = dot(pvNormal, L); if (ndl <= 0.0) { return 0.0; }
  let lit = pvLit(pvPos, max(0.0006 * (1.0 - ndl), 0.0002), 1.0);
  return mix(1.0, lit * smoothstep(0.0, 0.25, ndl), uF.strength);
}
fn bloxdAirShadow(t: f32) -> f32 { return pvLit(mix(uF.eye, pvPos, saturate(t)), 0.0004, 3.0); }
fn bloxdAirShadowSteps(offset: f32, count: u32) -> f32 {
  let n = clamp(count, 1u, 32u); var s = 0.0;
  for (var i = 0u; i < n; i++) { s += bloxdAirShadow((f32(i) + saturate(offset)) / f32(n)); }
  return s / f32(n);
}
fn bloxdOpaqueBehind() -> BloxdOpaqueBehind { return BloxdOpaqueBehind(false, vec3f(0.0), 0.0); }
fn bloxdSetCloudCover(cover: f32) { }
fn bloxdDefaultSkyLight(sky: BloxdSkyIn) -> BloxdSky {
  let up = saturate(sky.direction.y); let sunUp = saturate(uF.sun.y * 2.5);
  var c = mix(vec3f(0.78, 0.87, 0.96), vec3f(0.28, 0.50, 0.90), pow(up, 0.55));
  let horizon = pow(1.0 - up, 4.0) * (1.0 - sunUp);
  c = mix(c, vec3f(1.0, 0.60, 0.32), horizon * 0.85) * mix(0.55, 1.0, sunUp);
  let toSun = max(dot(sky.direction, uF.sun), 0.0);
  c += vec3f(1.0, 0.85, 0.6) * (pow(toSun, 900.0) * 1.5 + pow(toSun, 12.0) * 0.12);
  return BloxdSky(c * sky.tint);
}
fn bloxdDefaultVertex(vertex: BloxdVertexIn) -> BloxdVertex { return BloxdVertex(vertex.position); }
fn bloxdDefaultSurface(surface: BloxdSurfaceIn) -> BloxdSurface {
  return BloxdSurface(surface.colour,
#ifdef BLOXD_ALPHA
    surface.alpha,
#endif
    vec3f(0.0), surface.enchantColour, surface.overlayColour);
}
fn bloxdApplyFog(colour: vec3f, light: BloxdLightIn) -> vec3f { return mix(colour, light.fogColour, light.fogAlpha); }
fn bloxdShading(light: BloxdLightIn) -> vec3f { return saturate(light.directional * light.diffuse + light.emissive + light.ambient); }
fn bloxdWorldLight(light: BloxdLightIn) -> vec3f {
  let a = light.ambientLightColour;
  return max(max(a + light.blockLight * (1.0 - a), mix(a, light.skyLightColour, light.skyLight)), a + light.heldLight * (1.0 - a));
}
fn bloxdLitColour(surface: BloxdSurface, light: BloxdLightIn) -> vec3f {
  let shaded = bloxdShading(light) * mix(surface.colour, surface.overlayColour.rgb, surface.overlayColour.a);
  return max(mix(shaded, surface.enchantColour.rgb, surface.enchantColour.a) * bloxdWorldLight(light), vec3f(0.0));
}
fn bloxdDefaultLight(surface: BloxdSurface, light: BloxdLightIn) -> BloxdLight { return BloxdLight(bloxdApplyFog(bloxdLitColour(surface, light) + surface.emission, light)); }
`;

function preprocess(code, defs) {
  const stack = [];
  return code.split(/\r?\n/).map(l => {
    let m;
    if ((m = l.match(/^\s*#(ifdef|ifndef)\s+(\w+)/))) { stack.push((m[1] === 'ifdef') === defs.has(m[2])); return ''; }
    if (/^\s*#else/.test(l)) { stack.push(!stack.pop()); return ''; }
    if (/^\s*#endif/.test(l)) { stack.pop(); return ''; }
    return stack.every(Boolean) ? l : '';
  }).join('\n');
}

const camelToSnake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();

function programs(has) {
  const hook = (n, d) => has(n) ? n : d;
  const stage = (K) => `
@vertex fn pvVs${K}(i: VIn) -> VOut {
  var o: VOut; let fl = pvFlags(u32(i.blkbits), ${K === 'Liquid'});
  let v = ${hook('bloxd' + K + 'Vertex', 'bloxdDefaultVertex')}(BloxdVertexIn(i.pos, PV_N[u32(i.face)], vec3f(0.0), fl));
  o.clip = uF.vp * vec4f(v.position, 1.0); o.world = v.position; o.uv = i.uv; o.tile = u32(i.tile); o.face = u32(i.face); o.sky = i.sky; o.ao = i.ao; o.blkbits = u32(i.blkbits); return o;
}
@fragment fn pvFs${K}(i: VOut) -> @location(0) vec4f {
  let n = PV_N[i.face]; pvPos = i.world; pvNormal = n;
  let liquid = ${K === 'Liquid' ? 'true' : 'false'};
  var c = vec4f(0.20, 0.45, 0.72, 0.72); var tid = 0u;
  if (!liquid) { tid = 1000u + i.tile; c = bloxdTexel(tid, i.uv, 0.0); if (c.a < 0.5) { discard; } c.a = 1.0; }
  let flags = pvFlags(i.blkbits, liquid);
  let col = select(c.rgb, c.rgb * (0.55 + 0.45 * i.ao), !liquid);
  let sIn = BloxdSurfaceIn(col, c.a, 0u, vec4f(0.0), 0.0, vec4f(0.0), i.world, n, vec3f(0.0), flags, tid, 0u, i.uv, 0.0);
  let s = ${hook('bloxd' + K + 'Surface', 'bloxdDefaultSurface')}(sIn);
  let dist = length(i.world - uF.eye); let fa = smoothstep(uF.fogStart, uF.fogEnd, dist);
  var fogc = uF.fogColour;
  if (uF.skyFog > 0.5 && fa > 0.004) { let d = i.world - uF.eye; fogc = bloxdSky(normalize(vec3f(d.x, max(d.y * 0.15, 2.0), d.z))); }
  var l = BloxdLightIn(vec3f(0.0), max(dot(n, bloxdShadowDirection()), 0.0), vec3f(0.30), vec3f(0.0), vec3f(0.74), vec3f(0.0), i.sky, uF.ambientColour, uF.skyColour, vec3f(0.0), fogc, fa, i.world, n, vec3f(0.0), flags, tid, 0u, i.uv, 0.0);
  l.litColour = bloxdLitColour(s, l);
  let o = ${hook('bloxd' + K + 'Light', 'bloxdDefaultLight')}(s, l);
  return vec4f(saturate(o.colour), select(1.0, s.alpha, liquid));
}`;
  return `
struct VIn { @location(0) pos: vec3f, @location(1) uv: vec2f, @location(2) tile: f32, @location(3) face: f32, @location(4) sky: f32, @location(5) ao: f32, @location(6) blkbits: f32 }
struct VOut { @builtin(position) clip: vec4f, @location(0) world: vec3f, @location(1) uv: vec2f, @location(2) @interpolate(flat) tile: u32, @location(3) @interpolate(flat) face: u32, @location(4) sky: f32, @location(5) ao: f32, @location(6) @interpolate(flat) blkbits: u32 }
var<private> PV_N = array<vec3f, 7>(vec3f(1.0, 0.0, 0.0), vec3f(-1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), vec3f(0.0, -1.0, 0.0), vec3f(0.0, 0.0, 1.0), vec3f(0.0, 0.0, -1.0), vec3f(0.0, 1.0, 0.0));
fn pvFlags(blkbits: u32, liquid: bool) -> BloxdFlags { return BloxdFlags(!liquid, false, (blkbits & 1u) != 0u, (blkbits & 2u) != 0u, (blkbits & 4u) != 0u, (blkbits & 8u) != 0u, false, false, false, true, false, false, false, false); }
fn pvSkyIn(dir: vec3f, screen: vec2f) -> BloxdSkyIn { return BloxdSkyIn(uF.eye + dir * 900.0, dir, screen, 1.0, 10.0, 2.0, 0.0, vec3f(1.0), vec3f(0.0), 0.0, 1.0, 0.0, 0.0, uF.skyColour, uF.ambientColour); }
fn bloxdSky(direction: vec3f) -> vec3f { return ${hook('bloxdSkyLight', 'bloxdDefaultSkyLight')}(pvSkyIn(normalize(direction), vec2f(0.0))).colour; }
${stage('Terrain')}${stage('Liquid')}
struct PvShadowOut { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) tile: u32 }
@vertex fn pvVsDepth(i: VIn) -> PvShadowOut { var o: PvShadowOut; o.clip = uF.light * vec4f(i.pos, 1.0); o.uv = i.uv; o.tile = u32(i.tile); return o; }
@fragment fn pvFsDepth(i: PvShadowOut) { if (bloxdTexel(1000u + i.tile, i.uv, 0.0).a < 0.5) { discard; } }
struct PvFull { @builtin(position) clip: vec4f, @location(0) ndc: vec2f }
@vertex fn pvVsFull(@builtin(vertex_index) i: u32) -> PvFull { var o: PvFull; let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)) * 2.0 - 1.0; o.clip = vec4f(p, 0.0, 1.0); o.ndc = p; return o; }
fn pvHash(p: vec3f) -> f32 { return fract(sin(dot(p, vec3f(12.9898, 78.233, 37.719))) * 43758.5453); }
@fragment fn pvFsSky(i: PvFull) -> @location(0) vec4f {
  let far = uF.invVp * vec4f(i.ndc, 1.0, 1.0); let dir = normalize(far.xyz / far.w - uF.eye);
  pvPos = uF.eye + dir * 900.0; pvNormal = -dir;
  var c = ${hook('bloxdSkyLight', 'bloxdDefaultSkyLight')}(pvSkyIn(dir, i.clip.xy)).colour;
  let night = 1.0 - uF.dayF;
  let ds = dot(dir, uF.sun); let dm = dot(dir, -uF.sun);
  c += vec3f(1.0, 0.95, 0.8) * smoothstep(0.99985, 0.99992, ds) * 3.0;
  c += vec3f(0.85, 0.9, 1.0) * smoothstep(0.9997, 0.99978, dm) * 1.2 * night;
  let sp = floor(dir * 160.0); let st = step(0.9965, pvHash(sp)) * night * smoothstep(0.0, 0.15, dir.y);
  c += vec3f(st);
  return vec4f(saturate(c), 1.0);
}`;
}

export function packFullCode(code) {
  const user = preprocess(code || '', new Set(['BLOXD_ALPHA'])), bare = user.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const has = (n) => new RegExp('\\bfn\\s+' + n + '\\s*\\(').test(bare);
  const names = [...new Set(bare.match(/\bbloxdTextureId\w+/g) || [])];
  return { user, bare, has, names };
}

export class Renderer {
  constructor(canvas) { this.canvas = canvas; this.mesh = null; this.atlas = null; this.cur = null; this.cache = new Map(); }

  async init() {
    if (!navigator.gpu) throw new Error('このブラウザは WebGPU が使えません(Chrome / Edge の新しい版で開いてください)');
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error('WebGPU のアダプターが見つかりません');
    const d = this.device = await adapter.requestDevice();
    d.lost.then(i => { this.lost = i.message; });
    this.ctx = this.canvas.getContext('webgpu');
    this.format = navigator.gpu.getPreferredCanvasFormat();
    this.ctx.configure({ device: d, format: this.format, alphaMode: 'opaque' });
    const U = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    this.g0 = d.createBindGroupLayout({ entries: [
      { binding: 0, visibility: U, buffer: {} }, { binding: 1, visibility: U, texture: { sampleType: 'float' } },
      { binding: 2, visibility: U, texture: { sampleType: 'depth' } }, { binding: 3, visibility: U, texture: { sampleType: 'unfilterable-float' } },
      { binding: 4, visibility: U, texture: { sampleType: 'unfilterable-float' } }] });
    this.g0d = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: U, buffer: {} }, { binding: 4, visibility: U, texture: { sampleType: 'unfilterable-float' } }] });
    this.g0c = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: U, buffer: {} }, { binding: 1, visibility: U, texture: { sampleType: 'float' } }] });
    this.noise = d.createTexture({ size: [256, 256], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    const nd = new Uint8Array(256 * 256 * 4); let s = 1234567;
    for (let i = 0; i < nd.length; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; nd[i] = (s >>> 8) & 255; }
    d.queue.writeTexture({ texture: this.noise }, nd, { bytesPerRow: 1024 }, [256, 256]);
    this.setShadowSize(4096);
    this.frameBuf = d.createBuffer({ size: 512, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.cloud = d.createTexture({ size: [512, 512], format: 'r32float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    this.size = [0, 0];
  }

  setShadowSize(n) {
    const d = this.device; this.shadowSize = n;
    this.shadow?.destroy();
    this.shadow = d.createTexture({ size: [n, n], format: 'depth32float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    this.cur && this.rebind();
  }

  setAtlas(canvas, cols, tilePx, names) {
    const d = this.device; this.atlas?.tex.destroy();
    const tex = d.createTexture({ size: [canvas.width, canvas.height], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT });
    d.queue.copyExternalImageToTexture({ source: canvas }, { texture: tex }, [canvas.width, canvas.height]);
    this.atlas = { tex, cols, tilePx, names };
    this.cur && this.rebind();
  }

  setMesh(m) {
    const d = this.device; this.mesh?.parts.forEach(p => { p.vb.destroy(); p.ib.destroy(); });
    const mk = (p) => {
      if (!p.count) return null;
      const vb = d.createBuffer({ size: Math.ceil(p.verts.byteLength / 4) * 4, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
      d.queue.writeBuffer(vb, 0, p.verts);
      const ib = d.createBuffer({ size: Math.ceil(p.idx.byteLength / 4) * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
      d.queue.writeBuffer(ib, 0, p.idx);
      return { vb, ib, count: p.count };
    };
    const opaque = mk(m.opaque), liquid = mk(m.liquid);
    this.mesh = { opaque, liquid, parts: [opaque, liquid].filter(Boolean) };
  }

  rebind() {
    const d = this.device, c = this.cur;
    c.bg0 = d.createBindGroup({ layout: this.g0, entries: [{ binding: 0, resource: { buffer: this.frameBuf } }, { binding: 1, resource: this.noise.createView() },
      { binding: 2, resource: this.shadow.createView() }, { binding: 3, resource: this.cloud.createView() }, { binding: 4, resource: this.atlas.tex.createView() }] });
    c.bg0d = d.createBindGroup({ layout: this.g0d, entries: [{ binding: 0, resource: { buffer: this.frameBuf } }, { binding: 4, resource: this.atlas.tex.createView() }] });
  }

  /* パック(WGSL の文字)を作る。失敗したら、前のものをそのまま使い続けて、エラーを返す */
  async compile(code) {
    const d = this.device, P = packFullCode(code);
    if (!this.atlas) throw new Error('テクスチャがまだ読み込まれていません');
    const ids = P.names.map(n => {
      const nm = camelToSnake(n.replace(/^bloxdTextureId/, '')), i = this.atlas.names.indexOf(nm);
      return `const ${n}: u32 = ${i >= 0 ? 1000 + i : 4294967294}u;`;
    }).join('\n');
    const head = preprocess(HEADER, new Set(['BLOXD_ALPHA'])) + ids + '\n';
    const full = head + P.user + '\n' + programs(P.has);
    const userStart = head.split('\n').length, userLines = P.user.split('\n').length;
    d.pushErrorScope('validation');
    const mod = d.createShaderModule({ code: full });
    const info = await mod.getCompilationInfo();
    const errs = info.messages.filter(m => m.type === 'error');
    if (errs.length) {
      await d.popErrorScope();
      const m = errs[0], line = m.lineNum - userStart + 1, inUser = line > 0 && line <= userLines;
      const src = inUser ? P.user.split('\n')[line - 1] : full.split('\n')[m.lineNum - 1];
      const e = new Error((inUser ? `パックの ${line} 行目: ` : 'ビューアの内部コード: ') + m.message.slice(0, 300)); e.line = inUser ? line : null; e.src = (src || '').trim().slice(0, 160); throw e;
    }
    const lay = (a) => d.createPipelineLayout({ bindGroupLayouts: a });
    const main = lay([this.g0]), depthL = lay([this.g0d]);
    const buffers = [{ arrayStride: 40, attributes: [
      { shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x2' }, { shaderLocation: 2, offset: 20, format: 'float32' },
      { shaderLocation: 3, offset: 24, format: 'float32' }, { shaderLocation: 4, offset: 28, format: 'float32' }, { shaderLocation: 5, offset: 32, format: 'float32' }, { shaderLocation: 6, offset: 36, format: 'float32' }] }];
    const blend = { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
    const C = { layout: main, primitive: { topology: 'triangle-list', cullMode: 'none' } };
    const next = { code, mod };
    next.terrain = await d.createRenderPipelineAsync({ ...C, vertex: { module: mod, entryPoint: 'pvVsTerrain', buffers }, fragment: { module: mod, entryPoint: 'pvFsTerrain', targets: [{ format: this.format }] },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: true, depthCompare: 'less' } });
    next.liquid = await d.createRenderPipelineAsync({ ...C, vertex: { module: mod, entryPoint: 'pvVsLiquid', buffers }, fragment: { module: mod, entryPoint: 'pvFsLiquid', targets: [{ format: this.format, blend }] },
      depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'less' } });
    next.depth = await d.createRenderPipelineAsync({ layout: depthL, vertex: { module: mod, entryPoint: 'pvVsDepth', buffers }, fragment: { module: mod, entryPoint: 'pvFsDepth', targets: [] },
      primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' } });
    next.sky = await d.createRenderPipelineAsync({ layout: main, vertex: { module: mod, entryPoint: 'pvVsFull' }, fragment: { module: mod, entryPoint: 'pvFsSky', targets: [{ format: this.format }] },
      primitive: { topology: 'triangle-list' }, depthStencil: { format: 'depth24plus', depthWriteEnabled: false, depthCompare: 'always' } });
    next.hasCloud = P.has('bloxdCloudTexture');
    if (next.hasCloud) {
      const cm = d.createShaderModule({ code: full + `\n@fragment fn pvFsCloud(i: PvFull) -> @location(0) vec4f { return vec4f(bloxdCloudTexture(vec2i(i.clip.xy)), 0.0, 0.0, 1.0); }` });
      next.cloudPipe = await d.createRenderPipelineAsync({ layout: lay([this.g0c]), vertex: { module: cm, entryPoint: 'pvVsFull' }, fragment: { module: cm, entryPoint: 'pvFsCloud', targets: [{ format: 'r32float' }] }, primitive: { topology: 'triangle-list' } });
    }
    const verr = await d.popErrorScope();
    if (verr) { const e = new Error(verr.message.slice(0, 300)); throw e; }
    this.cache.set(code, next); this.cur = next; this.rebind(); this.cloudDirty = true;
    return { hooks: ['TerrainVertex', 'TerrainSurface', 'TerrainLight', 'LiquidVertex', 'LiquidSurface', 'LiquidLight', 'SkyLight', 'CloudTexture'].filter(h => P.has('bloxd' + h)) };
  }

  /* 作ってあるパックに、すぐ切り替える(A/B 比べ用) */
  use(code) { const n = this.cache.get(code); if (!n) return false; this.cur = n; this.rebind(); this.cloudDirty = true; return true; }

  bakeCloud() {
    const d = this.device, c = this.cur, enc = d.createCommandEncoder();
    const pass = enc.beginRenderPass({ colorAttachments: [{ view: this.cloud.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
    if (c.hasCloud) {
      pass.setPipeline(c.cloudPipe);
      pass.setBindGroup(0, d.createBindGroup({ layout: this.g0c, entries: [{ binding: 0, resource: { buffer: this.frameBuf } }, { binding: 1, resource: this.noise.createView() }] }));
      pass.draw(3);
    }
    pass.end(); d.queue.submit([enc.finish()]); this.cloudDirty = false;
  }

  /* 1 コマ描く。st: 視点・太陽・霧などの値 */
  frame(st) {
    const d = this.device, c = this.cur; if (!c || !this.mesh || !this.atlas || this.lost) return;
    const cv = this.canvas, w = cv.width, h = cv.height;
    if (this.size[0] !== w || this.size[1] !== h) {
      this.depth?.destroy(); this.depth = d.createTexture({ size: [w, h], format: 'depth24plus', usage: GPUTextureUsage.RENDER_ATTACHMENT }); this.size = [w, h];
    }
    if (this.cloudDirty) { this.writeFrame(st, w, h); this.bakeCloud(); }
    this.writeFrame(st, w, h);
    const enc = d.createCommandEncoder();
    const parts = this.mesh;
    if (st.shadow && parts.opaque) {
      const sp = enc.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: this.shadow.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
      sp.setPipeline(c.depth); sp.setBindGroup(0, c.bg0d); sp.setVertexBuffer(0, parts.opaque.vb); sp.setIndexBuffer(parts.opaque.ib, 'uint32'); sp.drawIndexed(parts.opaque.count); sp.end();
    } else {
      enc.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: this.shadow.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } }).end();
    }
    const pass = enc.beginRenderPass({ colorAttachments: [{ view: this.ctx.getCurrentTexture().createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }],
      depthStencilAttachment: { view: this.depth.createView(), depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
    pass.setBindGroup(0, c.bg0);
    pass.setPipeline(c.sky); pass.draw(3);
    if (parts.opaque) { pass.setPipeline(c.terrain); pass.setVertexBuffer(0, parts.opaque.vb); pass.setIndexBuffer(parts.opaque.ib, 'uint32'); pass.drawIndexed(parts.opaque.count); }
    if (parts.liquid) { pass.setPipeline(c.liquid); pass.setVertexBuffer(0, parts.liquid.vb); pass.setIndexBuffer(parts.liquid.ib, 'uint32'); pass.drawIndexed(parts.liquid.count); }
    pass.end(); d.queue.submit([enc.finish()]);
  }

  writeFrame(st, w, h) {
    const eye = st.eye, dir = dirFromAngles(st.yaw, st.pitch);
    const view = lookAt(eye, [eye[0] + dir[0], eye[1] + dir[1], eye[2] + dir[2]]);
    const vp = mul(perspective(st.fov, w / h, 0.1, 1200), view);
    const sun = st.sun, R = st.shadowRadius;
    // 影の地図: 視点のまわりだけを、太陽(夜は月)の向きから、四角く写す
    const L = sun[1] > 0 ? sun : [-sun[0], -sun[1], -sun[2]];
    const snap = 4 * R / this.shadowSize, ctr = [Math.round(eye[0] / snap) * snap, Math.round(eye[1] / snap) * snap, Math.round(eye[2] / snap) * snap];
    const lview = lookAt([ctr[0] + L[0] * R * 2, ctr[1] + L[1] * R * 2, ctr[2] + L[2] * R * 2], ctr, Math.abs(L[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]);
    const light = mul(ortho(-R, R, -R, R, 0.5, R * 4), lview);
    const f = new Float32Array(80);
    f.set(vp, 0); f.set(light, 16); f.set(invert(vp), 32);
    f.set([eye[0], eye[1], eye[2], st.seconds, sun[0], sun[1], sun[2], st.shadow ? st.strength : 0, w, h, 0, st.skyFog ? 1 : 0,
      st.fogColour[0], st.fogColour[1], st.fogColour[2], st.fogStart, st.skyColour[0], st.skyColour[1], st.skyColour[2], st.fogEnd,
      st.ambient[0], st.ambient[1], st.ambient[2], this.atlas.cols, this.atlas.tilePx, st.dayF, this.shadowSize, 0], 48);
    this.device.queue.writeBuffer(this.frameBuf, 0, f);
  }
}
