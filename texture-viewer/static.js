// 公開版のテクスチャ&シェーダービューアー: サーバーの代わりをするページ内の部品。
// 絵は seedmap_tex.js で描く簡易版だけ(公式の絵は置かない)。手元のテクスチャは、端末の中だけで使う。
(function () {
  'use strict';
  var COLORS = window.__COLORS__ || {};
  var SEED_BLOCKS = Object.keys(COLORS);
  var snake = function (s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); };
  // テクスチャパックと同じ名前の付け方にして、手元の絵に差し替えられるようにする
  function faceNames(name) {
    var m;
    if (name === 'Grass Block') return ['grass_block_side', 'grass_top', 'dirt'];
    if (name === 'Grass') return ['tallgrass', 'tallgrass', 'tallgrass'];
    if ((m = /^(?:(.*) )?(Log|Leaves)$/.exec(name)) && m[1]) { var n = m[2].toLowerCase() + '_' + snake(m[1]); return m[2] === 'Log' ? [n, n + '_top', n + '_top'] : [n, n, n]; }
    var s = snake(name); return [s, s, s];
  }
  var tex = new Map(), blocktex = {};   // 絵の名前 → [ブロック名, 面]
  SEED_BLOCKS.forEach(function (name) {
    var f = faceNames(name);
    blocktex[name] = { tex: f, perSide: [0, 0, 1, 2, 0, 0] };
    [['side', f[0]], ['top', f[1]], ['bottom', f[2]]].forEach(function (p) { if (!tex.has(p[1])) tex.set(p[1], [name, p[0]]); });
  });
  var ready = import('./gen.js').then(function (g) {
    g.BLOCKS.forEach(function (b) { if (!b.id) return; [['top', b.top], ['side', b.side], ['bottom', b.bottom]].forEach(function (p) { tex.set(p[1], [b.name === 'Snowy Pine Grass' ? 'Snow' : b.name, p[0]]); }); });
  });
  var GUESS = { 'Maple Planks': [162, 120, 72], 'Autumn Leaves': [191, 114, 32], 'Sandstone': [214, 194, 138], 'Gravel': [138, 132, 128], 'Glass': [200, 225, 235], 'Brick': [165, 85, 65], 'Obsidian': [30, 24, 44], 'Stone Brick': [135, 131, 131], 'Mossy Cobblestone': [108, 128, 92], 'Snowy Pine Grass': [230, 235, 235], 'Water': [56, 108, 205] };
  function png(name) {
    var t = tex.get(name) || [name, 'side'], c = document.createElement('canvas'); c.width = 16; c.height = 16;
    var color = COLORS[t[0]] || GUESS[t[0]] || [140, 140, 140];
    c.getContext('2d').putImageData(new ImageData(window.SimpleTex.draw(t[0] === 'Brick' ? 'Bricks' : t[0] === 'Stone Brick' ? 'Stone Bricks' : t[0], t[1], color), 16, 16), 0, 0);
    return new Promise(function (r) { c.toBlob(r, 'image/png'); });
  }

  var packs = new Map();   // 手元から読み込んだ絵: id → Map(名前 → File)
  var real = window.fetch.bind(window);
  var json = function (o) { return new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } }); };
  window.fetch = async function (url, opt) {
    var p = String(url), m;
    if (p === '/api/shaders') return json([]);
    if (p === '/api/blocktex') return json(blocktex);
    if (p === '/map/map.html') return real('../seedmap/map.html', opt);
    if (p === '/api/textures') { await ready; return json([{ id: 'default2', name: '簡易テクスチャ(このサイトで描いた絵)', count: tex.size }].concat(Array.from(packs, function (e) { return { id: e[0], name: '手元から読み込んだ絵', count: e[1].size }; }))); }
    if ((m = /^\/api\/texlist\/(.+)$/.exec(p))) { await ready; return json(m[1] === 'default2' ? Array.from(tex.keys()) : Array.from((packs.get(m[1]) || new Map()).keys())); }
    if ((m = /^\/tex\/([^/]+)\/(.+)\.png$/.exec(p))) {
      await ready;
      var own = packs.get(m[1]);
      if (own && own.has(m[2])) return new Response(own.get(m[2]));
      return new Response(await png(m[2]));
    }
    return real(url, opt);
  };
  window.EventSource = function () { };

  var count = 0;
  window.addEventListener('DOMContentLoaded', function () {
    var label = document.createElement('label'); label.id = 'packbtn'; label.textContent = 'テクスチャのフォルダを読み込む';
    var input = document.createElement('input'); input.type = 'file'; input.multiple = true; input.webkitdirectory = true; input.style.display = 'none';
    label.append(input); document.body.append(label);
    input.onchange = async function () {
      var map = new Map();
      Array.from(input.files).forEach(function (f) { var m = /^(.+)\.png$/i.exec(f.name); if (m) map.set(m[1], f); });
      if (!map.size || !window.__stv) { label.firstChild.textContent = map.size ? '読み込み中のため、少し待ってもう一度' : 'PNG が見つかりません'; return; }
      var id = 'user' + (++count); packs.set(id, map);
      window.__stv.S.texture = id; await window.__stv.applyTexture();
      label.firstChild.textContent = '読み込みました(' + map.size + ' 枚)。もう一度選ぶ';
      input.value = '';
    };
  });
})();
