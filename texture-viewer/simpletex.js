// 自作の簡易テクスチャ(16×16)。ブロックの名前と色から、コードで描く。公式の絵は使わない。
// SimpleTex.draw(名前, 面 'top'|'side'|'bottom', [r,g,b]) → Uint8ClampedArray(16*16*4)
(function () {
  'use strict';
  var N = 16;
  var PLANT = /^(Grass|Tall Grass|Pine Grass|Spectral Grass|Daisy|Poppy|Allium|Bluebell|Dandelion|Forget-me-not|Shadow Rose|Vines|Cobweb)$|Tulip$|Mushroom$|Fern$|Plant$|_stage\d$|Sapling$/;
  var PETAL = { 'Daisy': [250, 250, 240], 'Poppy': [226, 45, 40], 'Allium': [186, 105, 226], 'Bluebell': [80, 120, 240], 'Dandelion': [252, 220, 40], 'Forget-me-not': [125, 180, 255], 'Shadow Rose': [70, 30, 90], 'Pink Tulip': [245, 130, 195], 'Red Tulip': [220, 35, 55], 'White Tulip': [245, 245, 245], 'Orange Tulip': [248, 140, 35] };
  var ORE = { 'Coal': [38, 38, 42], 'Iron': [224, 170, 130], 'Gold': [250, 212, 50], 'Diamond': [70, 235, 235], 'Moonstone': [150, 165, 255] };

  function rng(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return function () { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; }

  function draw(name, face, color) {
    var d = new Uint8ClampedArray(N * N * 4), r = rng(name + ':' + face), c = color || [140, 140, 140];
    function set(x, y, col, a) { if (x < 0 || y < 0 || x >= N || y >= N) return; var i = (y * N + x) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = a === undefined ? 255 : a; }
    function sh(col, k) { return [col[0] * k, col[1] * k, col[2] * k]; }
    function noise(col, amp) { for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) set(x, y, sh(col, 1 - amp + r() * amp * 2)); }
    function blobs(col, n, size) { for (var k = 0; k < n; k++) { var x = Math.floor(r() * N), y = Math.floor(r() * N); for (var j = 0; j < size; j++) { set(x, y, sh(col, 0.9 + r() * 0.2)); x += Math.floor(r() * 3) - 1; y += Math.floor(r() * 3) - 1; } } }
    function stem(x, y0, col) { for (var y = y0; y < N; y++) set(x, y, col); set(x - 1, N - 4, col); set(x - 2, N - 5, col); set(x + 1, N - 6, col); set(x + 2, N - 7, col); }

    // ---- 草花(背景は透明) ----
    if (PLANT.test(name)) {
      var green = [70, 140, 55];
      if (PETAL[name]) {
        var p = PETAL[name]; stem(7, 7, green);
        if (/Tulip/.test(name)) { for (var y = 2; y <= 7; y++) for (var x = 5; x <= 10; x++) if (!(y === 2 && (x === 6 || x === 9)) && !(y === 7 && (x === 5 || x === 10))) set(x, y, sh(p, x < 7 ? 1.05 : x > 8 ? 0.8 : 0.95)); }
        else if (name === 'Bluebell') { [[5, 4], [9, 3], [6, 8], [10, 7]].forEach(function (q) { for (var y = 0; y < 3; y++) for (var x = 0; x < 3; x++) if (!(y === 0 && x !== 1)) set(q[0] + x - 1, q[1] + y, sh(p, 1 - y * 0.12)); }); }
        else { var cx = 7.5, cy = 5; for (var y2 = 0; y2 < 11; y2++) for (var x2 = 2; x2 < 14; x2++) { var q2 = Math.hypot(x2 - cx, y2 - cy); if (q2 < 4.2 && !(Math.abs(x2 - cx) > 1.6 && Math.abs(y2 - cy) > 1.6 && q2 > 3)) set(x2, y2, sh(p, q2 < 2.5 ? 1 : 0.88)); } var eye = name === 'Daisy' ? [250, 200, 30] : [90, 60, 20]; for (var a = 6; a <= 9; a++) for (var b = 4; b <= 6; b++) set(a, b, eye); }
        return d;
      }
      if (/Mushroom/.test(name)) { var cap = /Red/.test(name) ? [212, 45, 45] : /Brown/.test(name) ? [150, 105, 72] : [70, 225, 235]; for (var y3 = 10; y3 < N; y3++) for (var x3 = 6; x3 <= 9; x3++) set(x3, y3, [228, 220, 200]); for (var y4 = 5; y4 <= 10; y4++) { var w = Math.min(7, y4 - 3); for (var x4 = 8 - w; x4 < 8 + w; x4++) set(x4, y4, sh(cap, y4 === 10 ? 0.7 : 1)); } if (/Red/.test(name)) { set(5, 7, [255, 240, 235]); set(9, 6, [255, 240, 235]); set(11, 9, [255, 240, 235]); } return d; }
      if (name === 'Cobweb') { for (var i = 0; i < N; i++) { set(i, i, [235, 235, 235]); set(N - 1 - i, i, [235, 235, 235]); set(i, 8, [225, 225, 225]); set(8, i, [225, 225, 225]); } for (var a2 = 0; a2 < 48; a2++) { var t = a2 / 48 * 6.283; set(Math.round(8 + Math.cos(t) * 5), Math.round(8 + Math.sin(t) * 5), [215, 215, 215]); } return d; }
      if (/Fern/.test(name)) { var fc = c; for (var k = 0; k < 5; k++) { var dir = (k - 2) * 0.55; for (var s = 0; s < 13; s++) { var px = Math.round(8 + dir * s * 0.8), py = Math.round(15 - s + Math.abs(dir) * s * s * 0.035); set(px, py, sh(fc, 0.75)); if (s % 2 === 0 && s > 2) { set(px - 1, py, sh(fc, 1.1)); set(px + 1, py, sh(fc, 1.1)); } } } return d; }
      if (name === 'Vines') { for (var vx = 1; vx < N; vx += 3) for (var vy = 0; vy < N; vy++) { var ox = vx + (vy % 6 < 3 ? 0 : 1); set(ox, vy, sh(c, 0.8)); if (r() < 0.35) set(ox + (r() < 0.5 ? -1 : 1), vy, sh(c, 1.2)); } return d; }
      if (/_stage\d$|Plant$|Sapling/.test(name)) { stem(7, 3, green); var fruit = /Cotton/.test(name) ? [248, 248, 242] : /Cranberr/.test(name) ? [200, 35, 60] : /Chili/.test(name) ? [222, 45, 30] : sh(c, 1.25); blobs(green, 7, 4); [[4, 5], [10, 4], [8, 9], [3, 11], [12, 10]].forEach(function (q) { set(q[0], q[1], fruit); set(q[0] + 1, q[1], fruit); set(q[0], q[1] + 1, sh(fruit, 0.85)); set(q[0] + 1, q[1] + 1, sh(fruit, 0.85)); }); return d; }
      // 草: 細い葉が何本も立つ
      var tall = /Tall/.test(name);
      for (var g = 0; g < 11; g++) { var gx = 1 + Math.floor(r() * 14), h = (tall ? 10 : 6) + Math.floor(r() * 6), lean = r() < 0.5 ? -1 : 1, k2 = 0.75 + r() * 0.55; for (var s2 = 0; s2 < h; s2++) set(gx + (s2 > h * 0.6 ? lean : 0), 15 - s2, sh(c, k2 * (0.8 + s2 / h * 0.4))); }
      return d;
    }

    // ---- 箱のブロック ----
    if (/Leaves/.test(name)) {
      noise(sh(c, 0.92), 0.08); blobs(sh(c, 0.6), 14, 3); blobs(sh(c, 1.3), 12, 3);
      if (/Fruity/.test(name)) for (var f = 0; f < 4; f++) { var fx = 2 + Math.floor(r() * 11), fy = 2 + Math.floor(r() * 11); var fr = /Palm/.test(name) ? [130, 90, 50] : [225, 55, 45]; set(fx, fy, fr); set(fx + 1, fy, fr); set(fx, fy + 1, sh(fr, 0.8)); set(fx + 1, fy + 1, sh(fr, 0.8)); }
      return d;
    }
    if (/Log$/.test(name)) {
      if (face !== 'side') { for (var y5 = 0; y5 < N; y5++) for (var x5 = 0; x5 < N; x5++) { var e = Math.max(Math.abs(x5 - 7.5), Math.abs(y5 - 7.5)); set(x5, y5, e > 6.5 ? sh(c, 0.75) : Math.floor(e) % 2 ? [196, 160, 105] : [170, 132, 84]); } return d; }
      for (var x6 = 0; x6 < N; x6++) { var k3 = 0.85 + r() * 0.3; for (var y6 = 0; y6 < N; y6++) set(x6, y6, sh(c, (x6 % 4 === 0 ? 0.65 : k3) * (0.94 + r() * 0.12))); }
      if (/Aspen/.test(name)) for (var m = 0; m < 7; m++) { var ax = Math.floor(r() * 12), ay = Math.floor(r() * N); for (var q3 = 0; q3 < 4; q3++) set(ax + q3, ay, [60, 55, 50]); }
      return d;
    }
    if (/Planks/.test(name)) { noise(c, 0.07); for (var y7 = 0; y7 < N; y7 += 4) { for (var x7 = 0; x7 < N; x7++) set(x7, y7 + 3, sh(c, 0.6)); var j = (y7 * 3 + 5) % N; set(j, y7, sh(c, 0.6)); set(j, y7 + 1, sh(c, 0.6)); set(j, y7 + 2, sh(c, 0.6)); } return d; }
    if (/Bricks/.test(name)) { noise(c, 0.08); for (var y8 = 0; y8 < N; y8++) for (var x8 = 0; x8 < N; x8++) if (y8 % 8 === 7 || x8 === ((Math.floor(y8 / 8) % 2) ? 3 : 11)) set(x8, y8, sh(c, 0.55)); if (/Cracked/.test(name)) { var qx = 3, qy = 1; for (var s3 = 0; s3 < 13; s3++) { set(qx, qy, sh(c, 0.4)); qx += r() < 0.6 ? 1 : 0; qy++; } } return d; }
    var ore = /^(\w+) Ore$/.exec(name);
    if (ore) { noise([146, 143, 143], 0.1); var oc = ORE[ore[1]] || sh(c, 1.3); [[2, 2], [10, 3], [5, 8], [12, 11], [2, 12]].forEach(function (q) { for (var y = 0; y < 3; y++) for (var x = 0; x < 3; x++) if (!((x === 0 && y === 0) || (x === 2 && y === 2))) set(q[0] + x, q[1] + y, sh(oc, 1.15 - y * 0.18)); }); return d; }
    if (/Grass Block$/.test(name)) {
      var dirt = [134, 93, 73];
      if (face === 'top') { noise(c, 0.1); blobs(sh(c, 1.22), 10, 2); blobs(sh(c, 0.8), 8, 2); return d; }
      noise(dirt, 0.14);
      if (face === 'side') for (var x9 = 0; x9 < N; x9++) { var depth = 3 + Math.floor(r() * 3); for (var y9 = 0; y9 < depth; y9++) set(x9, y9, sh(c, 0.9 + r() * 0.2)); }
      return d;
    }
    if (/Cactus/.test(name)) { for (var xa = 0; xa < N; xa++) for (var ya = 0; ya < N; ya++) set(xa, ya, sh(c, (xa % 4 === 0 ? 0.65 : xa % 4 === 2 ? 1.15 : 0.95))); for (var s4 = 0; s4 < 10; s4++) set(2 + 4 * Math.floor(r() * 4), Math.floor(r() * N), [245, 240, 200]); return d; }
    if (/^Water/.test(name)) { noise(c, 0.04); for (var yw = 2; yw < N; yw += 5) for (var xw = 0; xw < N; xw++) set(xw, yw + ((xw >> 2) % 2), sh(c, 1.25)); return d; }
    if (/Lava|Magma/.test(name)) { noise(sh(c, 0.85), 0.1); blobs([255, 190, 40], 8, 6); blobs(sh(c, 0.6), 6, 4); return d; }
    if (/Sand$|^Snow|Packed Snow|Chalk/.test(name)) { noise(c, 0.05); blobs(sh(c, 0.9), 14, 1); return d; }
    if (/Dirt|Clay|Gravel/.test(name)) { noise(c, 0.1); blobs(sh(c, 0.75), 12, 2); blobs(sh(c, 1.18), 8, 2); return d; }
    if (/Stone|Andesite|Granite|Diorite|Bedrock/.test(name)) { noise(c, 0.07); blobs(sh(c, 0.78), 9, 5); blobs(sh(c, 1.16), 7, 4); if (/Messy|Mossy|Bedrock/.test(name)) { blobs(sh(c, 0.55), 8, 6); if (/Mossy/.test(name)) blobs([85, 135, 60], 9, 5); } return d; }
    if (/Chest/.test(name)) { noise(c, 0.06); for (var i2 = 0; i2 < N; i2++) { set(i2, 0, sh(c, 0.5)); set(i2, 15, sh(c, 0.5)); set(0, i2, sh(c, 0.5)); set(15, i2, sh(c, 0.5)); set(i2, 5, sh(c, 0.55)); } for (var cx2 = 7; cx2 <= 8; cx2++) for (var cy2 = 4; cy2 <= 7; cy2++) set(cx2, cy2, [235, 235, 240]); return d; }
    if (/Spawner/.test(name)) { noise(sh(c, 0.6), 0.1); for (var yb = 0; yb < N; yb++) for (var xb = 0; xb < N; xb++) if (xb % 5 === 0 || yb % 5 === 0) set(xb, yb, sh(c, 1.35)); return d; }
    if (/Ice|Glass/.test(name)) { noise(c, 0.04); for (var i3 = 2; i3 < 9; i3++) { set(i3, 10 - i3, [240, 250, 255]); set(i3 + 6, 17 - i3, [240, 250, 255]); } return d; }
    noise(c, 0.08); for (var i4 = 0; i4 < N; i4++) { set(i4, 15, sh(c, 0.75)); set(15, i4, sh(c, 0.75)); }
    return d;
  }
  var root = typeof window !== 'undefined' ? window : globalThis;
  root.SimpleTex = { draw: draw, plant: PLANT };
})();
