/* 工训智伴 · 工训（机械工程训练 / 金工实习）3D 仿真渲染器
 * 读入“场景描述 JSON”，渲染 3D、生成参数面板、按动作时间轴播放，并做切除与报警。
 * 依赖：expr.js（JExpr）、gcode.js（JGcode）、scene-check.js（JScene）、Three.js（CDN，动态 import）
 */
(function () {
  'use strict';
  var THREE, OrbitControls, RoomEnvironment;
  var $ = function (s) { return document.querySelector(s); };
  var X = window.JExpr;

  // ====================================================== 启动：探测 CDN 并加载 Three.js
  var CDNS = [
    'https://cdn.jsdelivr.net/npm/three@0.160.0/',
    'https://unpkg.com/three@0.160.0/',
    'https://registry.npmmirror.com/three/0.160.0/files/'
  ];
  function probe(base) {
    var ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var to = setTimeout(function () { if (ctl) ctl.abort(); }, 6000);
    return fetch(base + 'build/three.module.js', { method: 'GET', signal: ctl && ctl.signal, cache: 'force-cache' })
      .then(function (r) { clearTimeout(to); if (!r.ok) throw new Error(r.status); return base; });
  }
  function loadThree() {
    var i = 0;
    function next() {
      if (i >= CDNS.length) return Promise.reject(new Error('所有 CDN 都无法访问'));
      var base = CDNS[i++];
      return probe(base).catch(next);
    }
    return next().then(function (base) {
      var im = document.createElement('script');
      im.type = 'importmap';
      im.textContent = JSON.stringify({ imports: { three: base + 'build/three.module.js', 'three/addons/': base + 'examples/jsm/' } });
      document.head.appendChild(im);
      return Promise.all([
        import('three'),
        import('three/addons/controls/OrbitControls.js'),
        import('three/addons/environments/RoomEnvironment.js')
      ]);
    }).then(function (m) {
      THREE = m[0]; OrbitControls = m[1].OrbitControls; RoomEnvironment = m[2].RoomEnvironment;
    });
  }

  // ====================================================== 工具函数
  function V(a, d) {
    if (a instanceof THREE.Vector3) return a.clone();
    if (Array.isArray(a)) return new THREE.Vector3(+a[0] || 0, +a[1] || 0, +a[2] || 0);
    if (typeof a === 'number') return new THREE.Vector3(0, a, 0);
    return d ? d.clone() : new THREE.Vector3();
  }
  function dirV(a, d) {
    if (typeof a === 'string') {
      var s = a.trim().toLowerCase(), neg = s[0] === '-', k = s.replace(/^[+-]/, '');
      var v = k === 'x' ? new THREE.Vector3(1, 0, 0) : k === 'y' ? new THREE.Vector3(0, 1, 0) : k === 'z' ? new THREE.Vector3(0, 0, 1) : null;
      if (!v) return d ? d.clone() : new THREE.Vector3(0, 1, 0);
      return neg ? v.negate() : v;
    }
    var v2 = V(a, d || new THREE.Vector3(0, 1, 0));
    if (v2.lengthSq() < 1e-12) return d ? d.clone() : new THREE.Vector3(0, 1, 0);
    return v2.normalize();
  }
  function num(v, d) { var n = typeof v === 'number' ? v : parseFloat(v); return isFinite(n) ? n : d; }
  function clamp(x, a, b) { return Math.min(Math.max(x, a), b); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var D2R = Math.PI / 180;

  // ------------------------------------------------------ 材料
  var MATS = {
    steel: { c: 0xa9b0b8, m: 0.8, r: 0.3, n: '钢' },
    mild_steel: { c: 0xa3a9b0, m: 0.75, r: 0.38, n: '低碳钢' },
    carbon_steel: { c: 0x9ea6ae, m: 0.75, r: 0.34, n: '45钢' },
    tool_steel: { c: 0xb7bcc2, m: 0.85, r: 0.25, n: '工具钢' },
    hss: { c: 0xc3c7cc, m: 0.9, r: 0.22, n: '高速钢' },
    carbide: { c: 0x4a4f57, m: 0.6, r: 0.35, n: '硬质合金' },
    coated: { c: 0xd8b04a, m: 0.9, r: 0.25, n: '涂层刀片' },
    cast_iron: { c: 0x6b7076, m: 0.5, r: 0.65, n: '铸铁' },
    aluminum: { c: 0xd0d5db, m: 0.7, r: 0.28, n: '铝' },
    brass: { c: 0xc9a44c, m: 0.85, r: 0.3, n: '黄铜' },
    copper: { c: 0xc47a4b, m: 0.85, r: 0.3, n: '紫铜' },
    wood: { c: 0xa87a4f, m: 0.0, r: 0.75, n: '木' },
    plastic: { c: 0x3d78c9, m: 0.0, r: 0.5, n: '塑料' },
    rubber: { c: 0x2a2a2a, m: 0.0, r: 0.9, n: '橡胶' },
    paint_green: { c: 0x4f7d63, m: 0.2, r: 0.55, n: '机床绿漆' },
    paint_blue: { c: 0x3f6192, m: 0.2, r: 0.55, n: '机床蓝漆' },
    paint_gray: { c: 0x8c939c, m: 0.25, r: 0.55, n: '灰漆' },
    paint_red: { c: 0xb8443a, m: 0.2, r: 0.5, n: '红漆' },
    black: { c: 0x26282b, m: 0.3, r: 0.6, n: '黑色' },
    white: { c: 0xeeeeee, m: 0.0, r: 0.6, n: '白色' },
    chalk: { c: 0xf1f1e6, m: 0.0, r: 0.9, n: '划线涂料' },
    glass: { c: 0x9fd3ff, m: 0.1, r: 0.1, n: '玻璃' }
  };
  var matCache = {};
  function mat(name, color, opacity, extra) {
    var key = name + '|' + (color || '') + '|' + (opacity == null ? 1 : opacity) + '|' + (extra || '');
    if (matCache[key]) return matCache[key];
    var m = MATS[name] || MATS.paint_gray;
    var p = { color: m.c, metalness: m.m, roughness: m.r };
    if (color) { try { p.color = new THREE.Color(color); } catch (e) { } }
    if (opacity != null && opacity < 1) { p.transparent = true; p.opacity = opacity; p.depthWrite = opacity > 0.6; }
    if (extra === 'double') p.side = THREE.DoubleSide;
    var mm = new THREE.MeshStandardMaterial(p);
    matCache[key] = mm;
    return mm;
  }
  function M(geo, material) { var m = new THREE.Mesh(geo, material); m.castShadow = true; m.receiveShadow = true; return m; }
  function boxAt(sx, sy, sz, x, y, z, material) { var m = M(new THREE.BoxGeometry(sx, sy, sz), material); m.position.set(x, y, z); return m; }
  // 沿任意轴的圆柱：中心 c，轴向 axis('x'|'y'|'z')
  function cylAt(r1, r2, h, axis, x, y, z, material, seg) {
    var g = new THREE.CylinderGeometry(r1, r2, h, seg || 40);
    if (axis === 'x') g.rotateZ(-Math.PI / 2); else if (axis === 'z') g.rotateX(Math.PI / 2);
    var m = M(g, material); m.position.set(x, y, z); return m;
  }
  function stripeTexture(kind) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 64;
    var g = c.getContext('2d');
    if (kind === 'file') {
      g.fillStyle = '#7d838a'; g.fillRect(0, 0, 256, 64);
      g.strokeStyle = '#4b5056'; g.lineWidth = 2;
      for (var i = -64; i < 256; i += 6) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 40, 64); g.stroke(); }
      g.strokeStyle = '#5c6167'; g.lineWidth = 1;
      for (var j = -64; j < 256; j += 9) { g.beginPath(); g.moveTo(j + 40, 0); g.lineTo(j, 64); g.stroke(); }
    } else if (kind === 'spin') {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 64);
      g.fillStyle = '#d9dde2'; for (var k = 0; k < 256; k += 32) g.fillRect(k, 0, 10, 64);
    } else if (kind === 'teeth') {
      g.fillStyle = '#c9ced4'; g.fillRect(0, 0, 256, 64);
      g.fillStyle = '#3a3f45'; for (var t = 0; t < 256; t += 8) { g.beginPath(); g.moveTo(t, 64); g.lineTo(t + 4, 44); g.lineTo(t + 8, 64); g.fill(); }
    }
    var tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    return tex;
  }
  var texCache = {};
  function tex(kind) { return texCache[kind] || (texCache[kind] = stripeTexture(kind)); }

  // 文字精灵（尺寸单位 mm，始终面向相机）
  function textSprite(text, size, color, bg) {
    text = String(text);
    var lines = text.split('\n');
    var fs = 48, pad = 14;
    var c = document.createElement('canvas'), g = c.getContext('2d');
    g.font = 'bold ' + fs + 'px "Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
    var w = 0; lines.forEach(function (l) { w = Math.max(w, g.measureText(l).width); });
    c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(lines.length * fs * 1.25 + pad * 2);
    g = c.getContext('2d');
    g.font = 'bold ' + fs + 'px "Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
    if (bg !== false) { g.fillStyle = bg || 'rgba(255,255,255,0.88)'; roundRect(g, 0, 0, c.width, c.height, 14); g.fill(); }
    g.fillStyle = color || '#1f2a37'; g.textBaseline = 'top';
    lines.forEach(function (l, i) { g.fillText(l, pad, pad + i * fs * 1.25); });
    var t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    var sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
    var h = size || 8;
    sp.scale.set(h / (fs) * c.width, h / fs * c.height, 1);
    sp.renderOrder = 999;
    return sp;
  }
  function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  // ====================================================== 毛坯切除状态与几何
  // 方形毛坯（板料/方料/条料/块料/box）：局部原点在几何中心，尺寸 L(x) H(y) W(z)
  function newBoxState(L, H, W) { return { shape: 'box', L: L, H: H, W: W, top: 0, holes: [], kerfs: [], ver: 0 }; }
  function boxTopY(st) { return st.H / 2 - st.top; }
  function boxCut(st, type, p, o) {
    var top = boxTopY(st), changed = false, depth = 0;
    if (Math.abs(p.x) > st.L / 2 + 1e-6 || Math.abs(p.z) > st.W / 2 + 1e-6) {
      if (type !== 'saw' && type !== 'file') return 0;
    }
    if (type === 'drill') {
      if (p.y >= top) return 0;
      depth = Math.min(top - p.y, st.H);
      var d = o.dia || 10, h = null;
      for (var i = 0; i < st.holes.length; i++) { var q = st.holes[i]; if (Math.abs(q.x - p.x) < 0.3 && Math.abs(q.z - p.z) < 0.3 && Math.abs(q.d - d) < 0.05) { h = q; break; } }
      if (!h) { h = { x: p.x, z: p.z, d: d, depth: 0 }; st.holes.push(h); }
      if (depth > h.depth + 0.05) { h.depth = depth; changed = true; }
    } else if (type === 'saw') {
      if (Math.abs(p.x) > st.L / 2 || p.y >= top) return 0;
      depth = Math.min(top - p.y, st.H);
      var w = o.width || 1, k = null;
      for (var j = 0; j < st.kerfs.length; j++) if (Math.abs(st.kerfs[j].x - p.x) < w) { k = st.kerfs[j]; break; }
      if (!k) { k = { x: p.x, w: w, depth: 0 }; st.kerfs.push(k); }
      if (depth > k.depth + 0.05) { k.depth = depth; changed = true; }
    } else if (type === 'file') {
      var half = (o.footprint || st.L) / 2;
      if (Math.abs(p.x) > st.L / 2 + half) return 0;
      var nt = st.H / 2 - p.y;
      if (nt > st.top + 0.005) { depth = nt - st.top; st.top = Math.min(nt, st.H - 0.5); changed = true; }
    } else return -1;
    if (changed) st.ver++;
    return depth;
  }
  function boxCutDepth(st) {
    var d = st.top;
    st.holes.forEach(function (h) { d = Math.max(d, h.depth); });
    st.kerfs.forEach(function (k) { d = Math.max(d, k.depth); });
    return d;
  }
  function buildBoxGeometry(st, material, out) {
    var L = st.L, H = st.H, W = st.W, top = boxTopY(st), bot = -H / 2;
    if (!st.holes.length && !st.kerfs.length) {
      out.add(boxAt(L, top - bot, W, 0, (top + bot) / 2, 0, material));
    } else {
      var levels = [top, bot];
      st.holes.forEach(function (h) { levels.push(Math.max(bot, top - h.depth)); });
      st.kerfs.forEach(function (k) { levels.push(Math.max(bot, top - k.depth)); });
      levels.sort(function (a, b) { return b - a; });
      var lv = [levels[0]];
      for (var i = 1; i < levels.length; i++) if (lv[lv.length - 1] - levels[i] > 0.02) lv.push(levels[i]);
      for (var li = 0; li < lv.length - 1; li++) {
        var ya = lv[li], yb = lv[li + 1];
        var activeK = st.kerfs.filter(function (k) { return top - k.depth <= yb + 0.01; });
        var activeH = st.holes.filter(function (h) { return top - h.depth <= yb + 0.01; });
        // X 方向区间（扣除锯缝）
        var iv = [[-L / 2, L / 2]];
        activeK.forEach(function (k) {
          var a = k.x - k.w / 2, b = k.x + k.w / 2, n = [];
          iv.forEach(function (s) {
            if (b <= s[0] || a >= s[1]) { n.push(s); return; }
            if (a > s[0]) n.push([s[0], a]);
            if (b < s[1]) n.push([b, s[1]]);
          });
          iv = n;
        });
        iv.forEach(function (s) {
          if (s[1] - s[0] < 0.05) return;
          var shape = new THREE.Shape();
          shape.moveTo(s[0], W / 2); shape.lineTo(s[1], W / 2); shape.lineTo(s[1], -W / 2); shape.lineTo(s[0], -W / 2); shape.closePath();
          activeH.forEach(function (h) {
            var r = h.d / 2;
            if (h.x - r > s[0] + 0.05 && h.x + r < s[1] - 0.05 && Math.abs(h.z) + r < W / 2 - 0.05) {
              var path = new THREE.Path(); path.absarc(h.x, -h.z, r, 0, Math.PI * 2, true); shape.holes.push(path);
            }
          });
          var g = new THREE.ExtrudeGeometry(shape, { depth: ya - yb, bevelEnabled: false, curveSegments: 28 });
          g.rotateX(-Math.PI / 2); g.translate(0, yb, 0);
          out.add(M(g, material));
        });
      }
    }
    if (st.top > 0.01) {
      var pl = new THREE.Mesh(new THREE.PlaneGeometry(L, W), mat('steel', '#e9edf1'));
      pl.rotation.x = -Math.PI / 2; pl.position.y = top + 0.03; pl.receiveShadow = true;
      if (st.holes.length || st.kerfs.length) pl.visible = false;
      out.add(pl);
    }
  }

  // 圆棒料：局部 X 为轴线，u ∈ [-L/2, L/2]，r(u) 轮廓
  function newBarState(L, R) {
    var du = Math.max(0.2, L / 1500), n = Math.round(L / du);
    du = L / n;
    var r = new Float32Array(n + 1); for (var i = 0; i <= n; i++) r[i] = R;
    return { shape: 'bar', L: L, R: R, du: du, n: n, r: r, kerfs: [], ver: 0 };
  }
  function cloneBar(st) { var c = Object.assign({}, st); c.r = new Float32Array(st.r); c.kerfs = st.kerfs.map(function (k) { return Object.assign({}, k); }); return c; }
  function barRadiusAt(st, u) { var i = Math.round((u + st.L / 2) / st.du); if (i < 0 || i > st.n) return 0; return st.r[i]; }
  // 车削：刀尖在 (u, rt)，带宽 band 内半径大于 rt 的材料被去除；返回最大径向切深
  function latheCut(st, u, rt, band) {
    rt = Math.max(0, rt);
    // 刀尖右侧（+u，尾座方向）一个刀尖宽度内的材料被去除；刀尖恰好贴着端面时不切
    var i0 = Math.ceil((u + 0.02 + st.L / 2) / st.du), i1 = Math.floor((u + band + st.L / 2) / st.du);
    i0 = Math.max(0, i0); i1 = Math.min(st.n, i1);
    var maxd = 0, area = 0;
    for (var i = i0; i <= i1; i++) {
      if (st.r[i] > rt + 1e-4) { maxd = Math.max(maxd, st.r[i] - rt); area += (st.r[i] - rt) * st.du; st.r[i] = rt; }
    }
    if (maxd > 0) st.ver++;
    latheCut.area = area;
    return maxd;
  }
  function barCut(st, type, p, o) {
    if (type === 'lathe') return latheCut(st, p.x, Math.hypot(p.y, p.z), o.band || 0.3);
    if (type === 'saw') {
      if (Math.abs(p.x) > st.L / 2) return 0;
      var rr = barRadiusAt(st, p.x); if (rr <= 0 || p.y >= rr) return 0;
      var depth = Math.min(rr - p.y, 2 * rr), w = o.width || 1, k = null;
      for (var j = 0; j < st.kerfs.length; j++) if (Math.abs(st.kerfs[j].x - p.x) < w) { k = st.kerfs[j]; break; }
      if (!k) { k = { x: p.x, w: w, depth: 0 }; st.kerfs.push(k); }
      if (depth > k.depth + 0.05) { k.depth = depth; st.ver++; }
      return depth;
    }
    return -1;
  }
  function barCutDepth(st) {
    var d = 0; for (var i = 0; i <= st.n; i++) d = Math.max(d, st.R - st.r[i]);
    st.kerfs.forEach(function (k) { d = Math.max(d, k.depth); });
    return d;
  }
  function buildBarGeometry(st, material, out) {
    var L = st.L, du = st.du;
    // 分段（扣除锯缝）
    var cuts = st.kerfs.map(function (k) { return [k.x - k.w / 2, k.x + k.w / 2, k]; }).sort(function (a, b) { return a[0] - b[0]; });
    var pieces = [], a = -L / 2;
    cuts.forEach(function (c) { if (c[0] > a) pieces.push([a, Math.min(c[0], L / 2)]); a = Math.max(a, c[1]); });
    if (a < L / 2) pieces.push([a, L / 2]);
    pieces.forEach(function (pc) { latheRuns(st, pc[0], pc[1], material, out); });
    // 锯缝处剩余的弓形截面
    cuts.forEach(function (c) {
      var k = c[2], r = barRadiusAt(st, k.x), cy = r - k.depth;
      if (r <= 0 || cy <= -r + 0.05) return;
      var shape = new THREE.Shape();
      if (cy >= r - 0.01) shape.absarc(0, 0, r, 0, Math.PI * 2, false);
      else {
        var t1 = Math.asin(clamp(cy / r, -1, 1));
        shape.moveTo(r * Math.cos(Math.PI - t1), cy);
        shape.absarc(0, 0, r, Math.PI - t1, 2 * Math.PI + t1, false);
        shape.closePath();
      }
      var g = new THREE.ExtrudeGeometry(shape, { depth: k.w, bevelEnabled: false, curveSegments: 40 });
      // 形状平面 (sx=z, sy=y)，拉伸方向 → +x
      g.rotateY(Math.PI / 2); g.translate(k.x - k.w / 2, 0, 0);
      out.add(M(g, material));
    });
  }
  function latheRuns(st, ua, ub, material, out) {
    var du = st.du, i0 = Math.max(0, Math.ceil((ua + st.L / 2) / du - 1e-6)), i1 = Math.min(st.n, Math.floor((ub + st.L / 2) / du + 1e-6));
    if (i1 <= i0) return;
    var pts = [[0, ua]];
    pts.push([st.r[i0], ua]);
    for (var i = i0; i <= i1; i++) pts.push([st.r[i], -st.L / 2 + i * du]);
    pts.push([st.r[i1], ub]); pts.push([0, ub]);
    // 去掉共线点
    var s = [pts[0]];
    for (var j = 1; j < pts.length - 1; j++) {
      var p0 = s[s.length - 1], p1 = pts[j], p2 = pts[j + 1];
      var cr = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
      if (Math.abs(cr) > 1e-6) s.push(p1);
    }
    s.push(pts[pts.length - 1]);
    // 按折角拆成若干段，保证台阶处法线锐利
    var runs = [], cur = [s[0]];
    for (var k = 1; k < s.length; k++) {
      cur.push(s[k]);
      if (k < s.length - 1) {
        var ax = s[k][0] - s[k - 1][0], ay = s[k][1] - s[k - 1][1], bx = s[k + 1][0] - s[k][0], by = s[k + 1][1] - s[k][1];
        var cos = (ax * bx + ay * by) / (Math.hypot(ax, ay) * Math.hypot(bx, by) + 1e-12);
        if (cos < 0.85) { runs.push(cur); cur = [s[k]]; }
      }
    }
    if (cur.length > 1) runs.push(cur);
    runs.forEach(function (run) {
      if (run.length < 2) return;
      var allZero = run.every(function (p) { return p[0] < 1e-4; });
      if (allZero) return;
      var g = new THREE.LatheGeometry(run.map(function (p) { return new THREE.Vector2(p[0], p[1]); }), 56);
      g.rotateZ(-Math.PI / 2);
      var m = M(g, material); out.add(m);
    });
  }

  // ====================================================== 元件库
  // 每个构建函数：build(def, rec) 往 rec.spinner / rec.frame 里加网格，可设置 rec.tool / rec.blank / rec.spinAxis
  var BUILD = {};

  // ---------- 通用积木
  BUILD.box = function (d, r) { boxBlank(d, r, [40, 40, 40], 'paint_gray'); };
  BUILD.cylinder = function (d, r) {
    var rad = num(d.r, d.dia != null ? d.dia / 2 : 20), h = num(d.h, num(d.length, 40)), ax = axisName(d.axis, 'y');
    var r2 = num(d.r2, rad);
    r.spinner.add(cylAt(r2, rad, h, ax, 0, 0, 0, r.material, 48));
    if (d.hole) { r.spinner.add(cylAt(num(d.hole, 0) / 2, num(d.hole, 0) / 2, h + 0.4, ax, 0, 0, 0, mat('black'), 32)); }
    r.spinAxis = dirV(ax);
  };
  BUILD.cone = function (d, r) {
    var rad = num(d.r, d.dia != null ? d.dia / 2 : 20), h = num(d.h, 40), ax = axisName(d.axis, 'y');
    r.spinner.add(cylAt(num(d.r2, 0), rad, h, ax, 0, 0, 0, r.material, 48));
    r.spinAxis = dirV(ax);
  };
  BUILD.sphere = function (d, r) {
    var rad = num(d.r, d.dia != null ? d.dia / 2 : 15);
    r.spinner.add(M(new THREE.SphereGeometry(rad, 40, 24), r.material));
  };
  BUILD.extrude = function (d, r) {
    var pts = d.points || [[0, 0], [40, 0], [40, 20], [0, 20]];
    if (pts.length < 3) throw new Error('extrude 至少需要 3 个轮廓点');
    var shape = new THREE.Shape(pts.map(function (p) { return new THREE.Vector2(num(p[0], 0), num(p[1], 0)); }));
    (d.holes || []).forEach(function (h) {
      var path = new THREE.Path();
      if (h.r != null || h.dia != null) path.absarc(num(h.x, 0), num(h.y, 0), num(h.r, h.dia / 2), 0, Math.PI * 2, true);
      else if (Array.isArray(h)) { path.setFromPoints(h.map(function (p) { return new THREE.Vector2(p[0], p[1]); })); }
      shape.holes.push(path);
    });
    var depth = num(d.depth, 10);
    var g = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false, curveSegments: 24 });
    if (d.center !== false) g.translate(0, 0, -depth / 2);
    r.spinner.add(M(g, r.material));
  };
  BUILD.lathe = function (d, r) {
    var pts = (d.points || [[0, 0], [20, 0], [20, 40], [0, 40]]).map(function (p) { return new THREE.Vector2(Math.max(0, num(p[0], 0)), num(p[1], 0)); });
    var g = new THREE.LatheGeometry(pts, 56);
    var ax = axisName(d.axis, 'y');
    if (ax === 'x') g.rotateZ(-Math.PI / 2); else if (ax === 'z') g.rotateX(Math.PI / 2);
    r.spinner.add(M(g, r.material));
    r.spinAxis = dirV(ax);
  };
  BUILD.text = function (d, r) {
    var sp = textSprite(d.text != null ? d.text : '文字', num(d.size, 10), d.color || '#1f2a37', d.bg === false ? false : d.bg);
    r.spinner.add(sp); r.noShadowBox = true;
  };
  BUILD.arrow = function (d, r) {
    var a = V(d.from, new THREE.Vector3()), b = V(d.to, new THREE.Vector3(0, 30, 0));
    var dir = b.clone().sub(a), len = dir.length(); if (len < 1e-6) return;
    dir.normalize();
    var rad = num(d.radius, Math.max(0.6, len * 0.02)), head = Math.min(len * 0.35, rad * 6);
    var mtl = new THREE.MeshStandardMaterial({ color: new THREE.Color(d.color || '#e8590c'), roughness: 0.5, metalness: 0.1 });
    var g = new THREE.Group();
    var shaft = M(new THREE.CylinderGeometry(rad, rad, len - head, 16), mtl); shaft.position.y = (len - head) / 2;
    var cone = M(new THREE.ConeGeometry(rad * 2.6, head, 20), mtl); cone.position.y = len - head / 2;
    g.add(shaft, cone);
    g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.position.copy(a);
    r.spinner.add(g);
    if (d.text) { var sp = textSprite(d.text, num(d.size, 8), d.color || '#c2410c'); sp.position.copy(b.clone().add(dir.clone().multiplyScalar(num(d.size, 8)))); r.spinner.add(sp); }
  };
  BUILD.line = function (d, r) {
    var pts = (d.points || [[0, 0, 0], [50, 0, 0]]).map(function (p) { return V(p); });
    var g = new THREE.BufferGeometry().setFromPoints(pts);
    var m = d.dashed ? new THREE.LineDashedMaterial({ color: new THREE.Color(d.color || '#1f2a37'), dashSize: num(d.dash, 3), gapSize: num(d.gap, 2) })
      : new THREE.LineBasicMaterial({ color: new THREE.Color(d.color || '#1f2a37') });
    var ln = new THREE.Line(g, m); if (d.dashed) ln.computeLineDistances();
    r.spinner.add(ln); r.noShadowBox = true;
  };

  // ---------- 毛坯
  function boxBlank(d, r, defSize, defMat) {
    var s = d.size;
    var L, H, W;
    if (Array.isArray(s)) { L = num(s[0], defSize[0]); H = num(s[1], defSize[1]); W = num(s[2], defSize[2]); }
    else {
      L = num(d.length, defSize[0]);
      H = num(d.thick != null ? d.thick : d.height, d.side != null ? d.side : defSize[1]);
      W = num(d.width, d.side != null ? d.side : defSize[2]);
    }
    if (!(L > 0 && H > 0 && W > 0)) throw new Error('尺寸必须为正数');
    r.blank = newBoxState(L, H, W);
    if (!d.material && !d.color) r.material = mat(defMat);
    r.rebuild = function () { clearChildren(r.spinner); buildBoxGeometry(r.blank, r.material, r.spinner); };
    r.rebuild();
  }
  BUILD.plate = function (d, r) { boxBlank(d, r, [120, 10, 80], 'mild_steel'); };
  BUILD.square_bar = function (d, r) { boxBlank(d, r, [100, 30, 30], 'mild_steel'); };
  BUILD.flat_bar = function (d, r) { boxBlank(d, r, [200, 8, 30], 'mild_steel'); };
  BUILD.block = function (d, r) { boxBlank(d, r, [60, 40, 40], 'mild_steel'); };
  BUILD.bar = function (d, r) {
    var D = num(d.dia, d.r != null ? 2 * d.r : 40), L = num(d.length, 120);
    if (!(D > 0 && L > 0)) throw new Error('棒料直径和长度必须为正数');
    setAxisFrame(r, axisName(d.axis, 'x'));
    r.blank = newBarState(L, D / 2);
    if (!d.material && !d.color) r.material = mat('carbon_steel');
    r.spinAxis = new THREE.Vector3(1, 0, 0);
    r.rebuild = function () { clearChildren(r.spinner); buildBarGeometry(r.blank, r.material, r.spinner); };
    r.rebuild();
    // 旋转时可见的端面标记
    r.endMark = true;
  };

  // ---------- 车床：三爪卡盘 + 主轴箱 + 床身
  BUILD.lathe_chuck = function (d, r) {
    setAxisFrame(r, axisName(d.axis, 'x'));
    var dia = num(d.dia, 160), grip = num(d.grip, 40), jaw = num(d.jaw, 26), R = dia / 2;
    var steel = mat('steel'), dark = mat('cast_iron'), paint = mat(d.material && MATS[d.material] ? d.material : 'paint_green', d.color);
    r.spinner.add(cylAt(R, R, 70, 'x', -35, 0, 0, dark, 64));
    r.spinner.add(cylAt(R * 0.92, R * 0.92, 2, 'x', 0.5, 0, 0, steel, 64));
    r.spinner.add(cylAt(R * 0.8, R * 0.8, 22, 'x', -81, 0, 0, dark, 48));
    for (var k = 0; k < 3; k++) {
      var a = k * 2 * Math.PI / 3 + Math.PI / 2;
      var g = new THREE.Group(); g.rotation.x = a - Math.PI / 2;
      var rIn = grip / 2, jl = Math.min(34, R - rIn - 4);
      g.add(boxAt(jaw, jl * 0.5, 22, jaw / 2, rIn + jl * 0.25, 0, steel));
      g.add(boxAt(jaw * 0.55, jl * 0.5, 22, jaw * 0.275, rIn + jl * 0.75, 0, steel));
      g.add(boxAt(1.5, R - rIn - 2, 10, 1.6, (R + rIn) / 2, 0, mat('black')));
      // 卡盘扳手孔
      var hole = cylAt(4, 4, 6, 'x', 1.2, 0, 0, mat('black'), 16); hole.position.set(-8, R - 3, 0); hole.rotation.z = 0;
      var kh = cylAt(4.5, 4.5, 8, 'y', -30, R + 0.5, 0, mat('black'), 16); g.add(kh);
      r.spinner.add(g);
    }
    r.spinAxis = new THREE.Vector3(1, 0, 0);
    r.chuck = { dia: dia, jaw: jaw };
    if (d.headstock !== false) {
      r.frame.add(cylAt(R * 0.5, R * 0.5, 20, 'x', -102, 0, 0, steel, 40));
      var hh = Math.max(260, dia * 1.5);
      r.frame.add(boxAt(320, hh, Math.max(240, dia * 1.4), -112 - 160, -hh * 0.18, 0, paint));
      r.frame.add(boxAt(60, 26, 70, -200, hh * 0.32 + 13 - hh * 0.18, 60, mat('black')));
    }
    var bl = num(d.bed_len, 700);
    if (bl > 0) {
      var top = -R - 70, bedW = Math.max(300, dia * 1.8);
      r.frame.add(boxAt(bl + 430, 90, bedW, (bl - 430) / 2, top - 45, -bedW * 0.1, paint));
      r.frame.add(boxAt(bl + 430, 14, 26, (bl - 430) / 2, top + 7, -bedW * 0.1 + bedW * 0.32, steel));
      r.frame.add(boxAt(bl + 430, 14, 26, (bl - 430) / 2, top + 7, -bedW * 0.1 - bedW * 0.32, steel));
      r.frame.add(boxAt(bl + 430, 250, bedW * 0.7, (bl - 430) / 2, top - 90 - 125, -bedW * 0.1, paint));
    }
  };
  BUILD.turning_tool = function (d, r) {
    var tw = dirV(d.toward, new THREE.Vector3(0, 0, 1));
    var f = new THREE.Group();
    f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tw);
    r.spinner.add(f);
    // 刀尖在原点，刀具指向 +Z（指向主轴轴线），切削刃朝 -X（朝卡盘方向）
    var ins = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(13, 3), new THREE.Vector2(16, 14), new THREE.Vector2(3, 12)]);
    var ig = new THREE.ExtrudeGeometry(ins, { depth: 4, bevelEnabled: false });
    ig.rotateX(Math.PI / 2); // 形状平面 → XZ，拉伸向 -Y
    ig.scale(1, 1, -1);
    var insert = M(ig, mat(d.insert || 'coated'));
    f.add(insert);
    var sh = num(d.shank, 20), len = num(d.length, 150);
    f.add(boxAt(sh, sh, len, 2 + sh / 2, -4 - sh / 2, -6 - len / 2, mat('carbide', '#59606a')));
    if (d.post !== false) {
      f.add(boxAt(90, 70, 90, 2 + sh / 2, -4 - sh - 35 + sh, -len + 30, mat('paint_gray')));
      f.add(boxAt(110, 14, 110, 2 + sh / 2, -4 - sh - 70 + sh - 7, -len + 30, mat('paint_gray', '#6f7782')));
      f.add(cylAt(6, 6, 30, 'y', 2 + sh / 2 - 25, 15, -len + 30 + 20, steel()));
      f.add(cylAt(6, 6, 30, 'y', 2 + sh / 2 + 25, 15, -len + 30 + 20, steel()));
    }
    r.tool = { kind: 'turning' };
  };
  function steel() { return mat('steel'); }

  // ---------- 台钻、麻花钻、平口钳
  BUILD.drill_press = function (d, r) {
    var hh = num(d.head_h, 200), paint = mat(d.material && MATS[d.material] ? d.material : 'paint_green', d.color);
    var castI = mat('cast_iron');
    r.spinner.add(boxAt(300, 30, 380, 0, -215, -70, paint));
    r.spinner.add(cylAt(32, 32, hh + 420, 'y', 0, (-200 + hh + 220) / 2, -175, mat('steel')));
    r.spinner.add(boxAt(240, 16, 200, 0, -8, 0, castI));
    for (var i = -1; i <= 1; i++) r.spinner.add(boxAt(240, 1, 10, 0, 0.2, i * 55, mat('black')));
    r.spinner.add(boxAt(60, 40, 150, 0, -30, -115, castI));
    r.spinner.add(cylAt(45, 45, 60, 'y', 0, -30, -175, castI));
    r.spinner.add(boxAt(170, 150, 270, 0, hh + 22 + 75, -75, paint));
    r.spinner.add(cylAt(23, 23, 26, 'y', 0, hh + 13, 0, mat('steel')));
    r.spinner.add(boxAt(190, 60, 320, 0, hh + 22 + 150 + 30, -90, paint));
    r.spinner.add(cylAt(55, 55, 170, 'y', 0, hh + 120, -250, mat('paint_gray')));
    // 进给手柄
    r.spinner.add(cylAt(16, 16, 30, 'x', 100, hh + 75, 0, mat('steel')));
    for (var k = 0; k < 3; k++) {
      var g = new THREE.Group(); g.position.set(112, hh + 75, 0); g.rotation.x = k * 2 * Math.PI / 3 + 0.4;
      g.add(cylAt(4, 4, 120, 'y', 0, 60, 0, mat('steel'), 12));
      var ball = M(new THREE.SphereGeometry(11, 20, 14), mat('black')); ball.position.y = 122; g.add(ball);
      r.spinner.add(g);
    }
    r.label_y = hh + 270;
  };
  BUILD.twist_drill = function (d, r) {
    var D = num(d.dia, 10), fl = num(d.flute, clamp(8 * D, 30, 110)), sh = num(d.shank, clamp(3 * D, 22, 50));
    var hss = mat(d.material && MATS[d.material] ? d.material : 'hss', d.color);
    var tipH = D / 2 * Math.tan(31 * D2R);
    var tip = new THREE.ConeGeometry(D / 2, tipH, 32); tip.translate(0, tipH / 2, 0);
    r.spinner.add(M(tip, hss));
    r.spinner.add(cylAt(D * 0.3, D * 0.3, fl - tipH, 'y', 0, tipH + (fl - tipH) / 2, 0, hss, 20));
    [0, Math.PI].forEach(function (ph) {
      var hp = [], N = Math.max(24, Math.ceil(fl / 2));
      for (var i = 0; i <= N; i++) {
        var y = tipH * 0.6 + i / N * (fl - tipH * 0.6), a = ph + y / (Math.PI * D) * 2 * Math.PI * 0.55;
        hp.push(new THREE.Vector3(Math.cos(a) * D * 0.33, y, Math.sin(a) * D * 0.33));
      }
      r.spinner.add(M(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp), N * 2, D * 0.17, 8, false), hss));
    });
    r.spinner.add(cylAt(D / 2 * 0.98, D / 2 * 0.98, sh, 'y', 0, fl + sh / 2, 0, hss, 24));
    var cr = Math.max(16, D * 0.9 + 9), cy = fl + sh - 12;
    r.spinner.add(cylAt(cr, cr * 0.62, 16, 'y', 0, cy + 8, 0, mat('steel'), 32));
    r.spinner.add(cylAt(cr, cr, 40, 'y', 0, cy + 36, 0, mat('steel'), 32));
    for (var k = 0; k < 18; k++) { var a = k / 18 * Math.PI * 2; r.spinner.add(boxAt(2, 30, 2, Math.cos(a) * cr, cy + 36, Math.sin(a) * cr, mat('cast_iron'))); }
    r.spinner.add(cylAt(19, 19, num(d.spindle, 170), 'y', 0, cy + 56 + num(d.spindle, 170) / 2, 0, mat('steel'), 28));
    r.spinAxis = new THREE.Vector3(0, 1, 0);
    r.tool = { kind: 'drill', dia: D };
  };
  function viseCommon(d, r, bench) {
    var open = num(d.open, 40), jw = num(d.jaw_w, bench ? 125 : 120), jh = num(d.jaw_h, bench ? 45 : 30);
    var paint = mat(d.material && MATS[d.material] ? d.material : (bench ? 'paint_blue' : 'paint_gray'), d.color);
    var jawM = mat('tool_steel', '#7e858d'), steelM = mat('steel');
    var plate = 6;
    // 固定钳口（-Z 侧）与活动钳口（+Z 侧）
    r.spinner.add(boxAt(jw, jh, plate, 0, -jh / 2, -open / 2 - plate / 2, jawM));
    r.spinner.add(boxAt(jw + 10, jh + 25, 40, 0, -(jh + 25) / 2, -open / 2 - plate - 20, paint));
    r.spinner.add(boxAt(jw, jh, plate, 0, -jh / 2, open / 2 + plate / 2, jawM));
    r.spinner.add(boxAt(jw + 10, jh + 25, 40, 0, -(jh + 25) / 2, open / 2 + plate + 20, paint));
    for (var i = -3; i <= 3; i++) {
      r.spinner.add(boxAt(1, jh * 0.9, 0.6, i * jw / 7, -jh / 2, -open / 2 + 0.2, mat('black')));
      r.spinner.add(boxAt(1, jh * 0.9, 0.6, i * jw / 7, -jh / 2, open / 2 - 0.2, mat('black')));
    }
    var baseY = -(jh + 25), sx = open / 2 + plate + 40;
    if (bench) {
      r.spinner.add(boxAt(70, 40, open + 170, 0, baseY - 20, 20, paint));
      r.spinner.add(boxAt(60, 30, 60, 0, -15, -open / 2 - plate - 70, paint)); // 砧座
      r.spinner.add(cylAt(90, 90, 22, 'y', 0, baseY - 40 - 11, 0, paint, 48));
      r.spinner.add(cylAt(70, 70, 14, 'y', 0, baseY - 40 - 29, 0, mat('cast_iron'), 48));
      r.spinner.add(cylAt(10, 10, 140, 'z', 0, baseY + 5, sx + 50, steelM, 20));
      r.spinner.add(cylAt(6, 6, 200, 'x', 0, baseY + 5, sx + 120, steelM, 16));
      [-100, 100].forEach(function (x) { var b = M(new THREE.SphereGeometry(10, 16, 12), steelM); b.position.set(x, baseY + 5, sx + 120); r.spinner.add(b); });
    } else {
      var seat = num(d.seat, -jh + 8);
      r.spinner.add(boxAt(jw + 40, 30, open + 200, 0, baseY - 15, 20, paint));
      r.spinner.add(boxAt(jw + 90, 10, 80, 0, baseY - 35, -20, mat('cast_iron')));
      r.spinner.add(cylAt(9, 9, 120, 'z', 0, baseY + 10, sx + 50, steelM, 20));
      r.spinner.add(boxAt(18, 18, 18, 0, baseY + 10, sx + 115, steelM));
      r.spinner.add(cylAt(5, 5, 160, 'x', 0, baseY + 10, sx + 115, steelM, 14));
      if (seat > -jh - 24 && d.parallels !== false) {
        var ph = seat - baseY;
        r.spinner.add(boxAt(jw - 10, ph, 6, 0, baseY + ph / 2, -open / 2 + 4, mat('tool_steel')));
        r.spinner.add(boxAt(jw - 10, ph, 6, 0, baseY + ph / 2, open / 2 - 4, mat('tool_steel')));
      }
    }
  }
  BUILD.machine_vise = function (d, r) { viseCommon(d, r, false); };
  BUILD.bench_vise = function (d, r) { viseCommon(d, r, true); };
  BUILD.workbench = function (d, r) {
    var L = num(d.length, 1200), W = num(d.width, 600), H = num(d.height, 800);
    var wood = mat('wood', d.color);
    r.spinner.add(boxAt(L, 50, W, 0, -25, 0, wood));
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (s) { r.spinner.add(boxAt(60, H - 50, 60, s[0] * (L / 2 - 50), -50 - (H - 50) / 2, s[1] * (W / 2 - 50), mat('paint_gray'))); });
  };

  // ---------- 锉刀、手锯
  BUILD.file_tool = function (d, r) {
    var L = num(d.length, 250), w = num(d.width, 24), t = num(d.thick, 6);
    var face = new THREE.MeshStandardMaterial({ map: tex('file'), metalness: 0.7, roughness: 0.45 });
    var g = new THREE.BoxGeometry(L, t, w);
    var side = mat('tool_steel', '#8b9199');
    r.spinner.add(M(g, [side, side, face, face, side, side])); r.spinner.children[r.spinner.children.length - 1].position.y = t / 2;
    r.spinner.add(boxAt(40, t * 0.8, w * 0.4, -L / 2 - 20, t / 2, 0, mat('tool_steel')));
    r.spinner.add(cylAt(w * 0.5, w * 0.5, 12, 'x', -L / 2 - 30, t / 2, 0, mat('brass')));
    r.spinner.add(cylAt(w * 0.62, w * 0.5, 110, 'x', -L / 2 - 36 - 55, t / 2, 0, mat('wood')));
    r.tool = { kind: 'file', footprint: L };
  };
  BUILD.hacksaw = function (d, r) {
    var bl = num(d.length, 300), bh = 12, kerf = num(d.kerf, 1.0);
    var blade = new THREE.MeshStandardMaterial({ map: tex('teeth'), metalness: 0.6, roughness: 0.4 });
    var g = new THREE.BoxGeometry(bl, bh, Math.max(0.6, kerf * 0.8));
    var sideM = mat('tool_steel', '#9aa1a8');
    r.spinner.add(M(g, [sideM, sideM, sideM, sideM, blade, blade])); r.spinner.children[r.spinner.children.length - 1].position.y = bh / 2;
    var fm = mat('steel', '#56606b'), H = num(d.frame_h, 95);
    r.spinner.add(boxAt(10, H, 8, -bl / 2 - 6, H / 2, 0, fm));
    r.spinner.add(boxAt(10, H, 8, bl / 2 + 6, H / 2, 0, fm));
    r.spinner.add(boxAt(bl + 22, 10, 12, 0, H + 5, 0, fm));
    var hg = new THREE.Group(); hg.position.set(-bl / 2 - 30, 30, 0); hg.rotation.z = -0.35;
    hg.add(boxAt(28, 100, 24, 0, 0, 0, mat('wood', '#8a4b2a')));
    r.spinner.add(hg);
    r.spinner.add(cylAt(4, 4, 30, 'x', bl / 2 + 20, bh / 2, 0, steel(), 12));
    r.tool = { kind: 'saw', kerf: kerf };
  };

  function axisName(a, d) { if (typeof a === 'string' && /^-?[xyz]$/i.test(a.trim())) return a.trim().toLowerCase().replace('-', ''); return d; }
  function setAxisFrame(r, ax) {
    if (ax === 'y') r.frame.rotation.z = Math.PI / 2;
    else if (ax === 'z') r.frame.rotation.y = -Math.PI / 2;
  }
  function clearChildren(o) {
    for (var i = o.children.length - 1; i >= 0; i--) {
      var c = o.children[i]; o.remove(c);
      c.traverse(function (n) { if (n.geometry) n.geometry.dispose(); });
    }
  }

  // ====================================================== 全局状态
  var S = {
    scene: null, values: {}, vars: {}, recs: {}, order: [], issues: [], derivedOut: [],
    motions: {}, spins: [], cutOps: [], segs: [], bounds: [], T: 1, gcode: null, events: [],
    t: 0, playing: false, speed: 1, stepTo: null, cutT: 0, lastEvtT: 0, built: false, fitted: false, gcodeKey: null
  };
  var R = {}; // three 相关对象

  function initThree() {
    var view = $('#view');
    R.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    R.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    R.renderer.shadowMap.enabled = true;
    R.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    view.appendChild(R.renderer.domElement);
    R.renderer.domElement.style.touchAction = 'none';
    R.scene = new THREE.Scene();
    R.scene.background = new THREE.Color(0xeef2f6);
    var pm = new THREE.PMREMGenerator(R.renderer);
    R.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    R.camera = new THREE.PerspectiveCamera(40, 1, 1, 20000);
    R.camera.position.set(300, 260, 420);
    R.controls = new OrbitControls(R.camera, R.renderer.domElement);
    R.controls.enableDamping = true; R.controls.dampingFactor = 0.12;
    R.controls.screenSpacePanning = true;
    R.scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa3ad, 0.6));
    R.sun = new THREE.DirectionalLight(0xffffff, 1.6);
    R.sun.castShadow = true; R.sun.shadow.mapSize.set(2048, 2048); R.sun.shadow.bias = -0.0004;
    R.scene.add(R.sun); R.scene.add(R.sun.target);
    R.world = new THREE.Group(); R.scene.add(R.world);
    R.pathG = new THREE.Group(); R.scene.add(R.pathG);
    R.ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.18 }));
    R.ground.rotation.x = -Math.PI / 2; R.ground.receiveShadow = true; R.scene.add(R.ground);
    R.grid = null;
    var ro = new ResizeObserver(resize); ro.observe(view); resize();
    R.clock = new THREE.Clock();
    R.renderer.setAnimationLoop(frame);
  }
  function resize() {
    var v = $('#view'), w = v.clientWidth || 300, h = v.clientHeight || 300;
    R.renderer.setSize(w, h, false); R.camera.aspect = w / h; R.camera.updateProjectionMatrix();
  }

  // ====================================================== 场景编译
  function issue(level, msg) { S.issues.push({ level: level, msg: msg }); }

  function initValues(sc, keep) {
    var vals = {};
    (sc.params || []).forEach(function (p) {
      if (!p || !p.key) return;
      var t = p.type || 'number', v = p.value;
      if (keep && keep.hasOwnProperty(p.key)) v = keep[p.key];
      if (t === 'gcode') v = String(v == null ? '' : v);
      else if (t === 'bool') v = v ? 1 : 0;
      else if (t === 'select') { var opts = normOptions(p); if (!opts.some(function (o) { return o.value === v; })) v = opts.length ? opts[0].value : 0; }
      else v = num(v, num(p.min, 0));
      vals[p.key] = v;
    });
    return vals;
  }
  function normOptions(p) {
    return (p.options || []).map(function (o, i) {
      if (o && typeof o === 'object') return { label: String(o.label != null ? o.label : o.value), value: num(o.value, i) };
      return { label: String(o), value: typeof o === 'number' ? o : i };
    });
  }

  function computeVars(sc) {
    var vars = {};
    (sc.params || []).forEach(function (p) {
      if (!p || !p.key) return;
      vars[p.key] = S.values[p.key];
      if ((p.type || 'number') === 'select') {
        var o = normOptions(p).filter(function (o) { return o.value === S.values[p.key]; })[0];
        vars[p.key + '_label'] = o ? o.label : '';
      }
    });
    vars.time = 0; vars.done = 0; vars.progress = 0;
    S.derivedOut = [];
    (sc.derived || []).forEach(function (d) {
      if (!d || !d.key) return;
      try { vars[d.key] = X.evaluate(d.expr, vars); }
      catch (e) { vars[d.key] = 0; issue('error', '计算量 ' + (d.label || d.key) + ' 出错：' + e.message); }
      if (d.show !== false) S.derivedOut.push({ label: d.label || d.key, unit: d.unit || '', key: d.key, digits: d.digits });
    });
    return vars;
  }

  function build(keepTime) {
    var sc = S.scene;
    S.issues = []; S.recs = {}; S.order = []; S.motions = {}; S.spins = []; S.cutOps = []; S.segs = []; S.events = []; S.gcode = null;
    clearChildren(R.world); clearChildren(R.pathG); R.hlLine = null; S.curLine = undefined;
    (window.JScene ? JScene.validate(sc) : []).forEach(function (i) { if (i.level === 'error') issue('warn', '场景格式：' + i.msg); });
    S.vars = computeVars(sc);
    // 对象
    (sc.objects || []).forEach(function (raw, idx) {
      if (!raw || typeof raw !== 'object') return;
      var id = raw.id || ('obj' + idx);
      try { buildObject(raw, id); }
      catch (e) {
        issue('warn', '元件 “' + (raw.name || id) + '” 构建失败，已跳过：' + e.message);
        console.warn('[jgsx] object', id, e);
      }
    });
    // 挂接
    S.order.forEach(function (id) {
      var r = S.recs[id], parent = r.def.attach && S.recs[r.def.attach];
      if (r.def.attach && !parent) issue('warn', '元件 ' + id + ' 的 attach “' + r.def.attach + '” 不存在，按世界坐标放置');
      (parent ? parent.group : R.world).add(r.group);
    });
    // 动作
    compileActions(sc.actions || []);
    S.T = Math.max(0.5, S.segs.reduce(function (m, s) { return Math.max(m, s.t1); }, 0));
    R.world.updateMatrixWorld(true);
    if (S.gcode) gcodeDryRun();
    // 初始姿态
    if (!keepTime) S.t = 0;
    S.t = clamp(S.t, 0, S.T);
    resetCuts(); applyPoses(S.t); applyCutsTo(S.t);
    S.lastEvtT = S.t;
    if (!S.fitted) { fitCamera(); S.fitted = true; }
    updateGround();
    renderStatic(); refreshDynamic(true);
    S.built = true;
  }

  function buildObject(raw, id) {
    var d = X.resolve(raw, S.vars, id);
    var type = d.type;
    var rec = { id: id, def: d, type: type, group: new THREE.Group(), frame: new THREE.Group(), spinner: new THREE.Group(), spinAngle: 0 };
    rec.group.add(rec.frame); rec.frame.add(rec.spinner);
    rec.group.name = id;
    var mname = d.material || null;
    if (mname && !MATS[mname] && !d.color) issue('info', '元件 ' + id + ' 的材料 “' + mname + '” 不在材料表中，按默认颜色显示');
    rec.material = mat(mname && MATS[mname] ? mname : (BUILD[type] && /^(box|cylinder|cone|sphere|extrude|lathe)$/.test(type) ? 'paint_gray' : 'steel'), d.color, d.opacity);
    var fn = BUILD[type];
    if (!fn) {
      issue('warn', '元件类型 “' + type + '”（' + id + '）不在元件库中，已用方块代替');
      fn = BUILD.box; rec.fallback = true;
      if (!d.color) rec.material = mat('paint_gray', '#f0b429', 0.85);
    }
    fn(d, rec);
    if (!rec.spinAxis) rec.spinAxis = new THREE.Vector3(0, 1, 0);
    rec.basePos = V(d.pos);
    rec.group.position.copy(rec.basePos);
    var rot = Array.isArray(d.rot) ? d.rot : [0, 0, 0];
    rec.group.rotation.set(num(rot[0], 0) * D2R, num(rot[1], 0) * D2R, num(rot[2], 0) * D2R);
    if (d.scale) rec.group.scale.setScalar(num(d.scale, 1));
    if (d.visible === false || d.visible === 0) rec.group.visible = false;
    if (d.label || rec.fallback) {
      var box = new THREE.Box3().setFromObject(rec.frame);
      var y = rec.label_y != null ? rec.label_y : (isFinite(box.max.y) ? box.max.y : 20) + num(d.label_gap, 14);
      var sp = textSprite(d.label || ('未知元件 ' + type), num(d.label_size, 9), '#1f2a37');
      sp.position.set(isFinite(box.min.x) ? (box.min.x + box.max.x) / 2 : 0, y, isFinite(box.min.z) ? (box.min.z + box.max.z) / 2 : 0);
      if (Array.isArray(d.label_pos)) sp.position.copy(V(d.label_pos));
      rec.group.add(sp);
    }
    if (S.recs[id]) issue('warn', '元件 id “' + id + '” 重复，后者覆盖前者');
    else S.order.push(id);
    S.recs[id] = rec;
  }

  // ------------------------------------------------------ 动作 → 时间轴
  function addMotion(id, t0, t1, fn) { (S.motions[id] = S.motions[id] || []).push({ t0: t0, t1: t1, fn: fn }); }
  function compileActions(actions) {
    var cursor = 0, prevStart = 0, cur = {};
    function curPos(id) { return cur[id] ? cur[id].clone() : (S.recs[id] ? S.recs[id].basePos.clone() : new THREE.Vector3()); }
    actions.forEach(function (raw, i) {
      if (!raw) return;
      var a;
      try { a = X.resolve(raw, S.vars, 'actions[' + i + ']'); }
      catch (e) { issue('warn', '动作 ' + (i + 1) + ' 参数有误，已跳过：' + e.message); return; }
      var start = a.with === 'prev' ? prevStart : (typeof a.at === 'number' ? a.at : cursor);
      var label = a.label || '';
      var tid = a.type === 'gcode_path' ? a.tool : a.target;
      if (a.type !== 'wait' && !S.recs[tid]) { issue('warn', '动作 ' + (i + 1) + '（' + a.type + '）的目标 “' + tid + '” 不存在，已跳过'); return; }
      var dur = 0;
      try {
        switch (a.type) {
          case 'spin': {
            var rpm = num(a.rpm, 0), t1s = typeof a.duration === 'number' ? start + a.duration : Infinity;
            S.spins.push({ id: a.target, t0: start, t1: t1s, rpm: function () { return rpm; }, axis: a.axis ? dirV(a.axis) : null });
            return;
          }
          case 'wait':
            dur = Math.max(0, num(a.duration, 1));
            S.segs.push({ t0: start, t1: start + dur, label: label || '停留' });
            break;
          case 'feed': {
            var p0 = a.from ? V(a.from) : curPos(tid);
            var p1 = a.to ? V(a.to) : p0.clone().add(V(a.by || [0, 0, 0]));
            var dist = p0.distanceTo(p1);
            dur = typeof a.duration === 'number' ? a.duration : (num(a.speed, 0) > 0 ? dist / a.speed * 60 : 1);
            dur = Math.max(0.05, dur);
            (function (p0, p1, t0, t1) {
              addMotion(tid, t0, t1, function (t) { return p0.clone().lerp(p1, clamp((t - t0) / (t1 - t0), 0, 1)); });
            })(p0, p1, start, start + dur);
            cur[tid] = p1.clone();
            S.segs.push({ t0: start, t1: start + dur, label: label || (nameOf(tid) + (a.cut ? ' 切削进给' : ' 移动')) });
            if (a.cut) addCut(a.cut, tid, start, start + dur, dist / dur);
            break;
          }
          case 'reciprocate': {
            var ax = dirV(a.axis || 'x'), stroke = Math.max(0, num(a.stroke, 100)), rate = Math.max(1, num(a.rate, 40));
            var count = typeof a.count === 'number' ? Math.max(0, a.count) : (typeof a.duration === 'number' ? a.duration * rate / 60 : 10);
            dur = Math.max(0.05, count * 60 / rate);
            var fv = V(a.feed || [0, 0, 0]);
            var q0 = curPos(tid);
            (function (q0, t0, rate, stroke, ax, fv, count) {
              addMotion(tid, t0, t0 + dur, function (t) {
                var ph = clamp((t - t0) * rate / 60, 0, count);
                return q0.clone().addScaledVector(ax, stroke / 2 * Math.sin(2 * Math.PI * ph)).addScaledVector(fv, ph);
              });
            })(q0, start, rate, stroke, ax, fv, count);
            cur[tid] = q0.clone().addScaledVector(fv, count).addScaledVector(ax, stroke / 2 * Math.sin(2 * Math.PI * count));
            S.segs.push({ t0: start, t1: start + dur, label: label || (nameOf(tid) + ' 往复 ' + X.fmt(count, 0) + ' 次'), recip: { rate: rate, count: count } });
            if (a.cut) addCut(a.cut, tid, start, start + dur, Math.PI * stroke * rate / 60 + fv.length() * rate / 60 + 1);
            break;
          }
          case 'gcode_path':
            dur = compileGcode(a, start);
            break;
          default:
            issue('warn', '动作类型 “' + a.type + '” 不支持，已跳过');
            return;
        }
      } catch (e) { issue('warn', '动作 ' + (i + 1) + '（' + a.type + '）编译失败：' + e.message); console.warn(e); return; }
      prevStart = start; cursor = Math.max(cursor, start + dur);
    });
  }
  function nameOf(id) { var r = S.recs[id]; return r ? (r.def.name || r.def.label || id) : id; }
  function addCut(cut, tool, t0, t1, speed) {
    var on = S.recs[cut.on];
    if (!on) { issue('warn', '切除对象 “' + cut.on + '” 不存在'); return; }
    if (!on.blank) { issue('info', '“' + nameOf(cut.on) + '” 不是可切削的毛坯（' + on.type + '），切除效果已忽略'); return; }
    var tr = S.recs[tool], o = { type: cut.type };
    if (cut.type === 'drill') o.dia = num(cut.dia, tr.tool && tr.tool.dia || 10);
    if (cut.type === 'saw') o.width = num(cut.width, tr.tool && tr.tool.kerf || 1);
    if (cut.type === 'file') o.footprint = num(cut.footprint, tr.tool && tr.tool.footprint || 200);
    if (cut.type === 'lathe') o.band = num(cut.band, 0.3);
    if ((on.blank.shape === 'bar' && (cut.type === 'drill' || cut.type === 'file')) || (on.blank.shape === 'box' && cut.type === 'lathe'))
      issue('info', '切除类型 ' + cut.type + ' 暂不支持用在 “' + nameOf(cut.on) + '” 这种毛坯上，效果已忽略');
    S.cutOps.push({ t0: t0, t1: t1, tool: tool, on: cut.on, o: o, speed: Math.max(1, speed || 10) });
  }

  // ------------------------------------------------------ G 代码动作
  function compileGcode(a, start) {
    var prog = typeof a.program === 'string' ? a.program : '';
    var st0 = Array.isArray(a.start) ? { x: num(a.start[0], 100), z: num(a.start[1], 10) } : { x: 100, z: 10 };
    var safe = Array.isArray(a.safe) ? { x: num(a.safe[0], st0.x), z: num(a.safe[1], st0.z) } : null;
    var res = JGcode.parse(prog, { start: st0, safe: safe, maxS: num(a.max_rpm, 3000) });
    var origin = V(a.origin || [0, 0, 0]), zd = dirV(a.z_dir || 'x'), xd = dirV(a.x_dir || '-z');
    var rapid = Math.max(100, num(a.rapid, 3000));
    function W(x, z) { return origin.clone().addScaledVector(zd, z).addScaledVector(xd, x / 2); }
    function rpmOf(stt, xd_) {
      if (!stt.spindle) return 0;
      var n = stt.css ? stt.S * 1000 / (Math.PI * Math.max(Math.abs(xd_), 1)) : stt.S;
      return Math.min(n, stt.maxS || 4000);
    }
    var t = start, blocks = [];
    res.blocks.forEach(function (b) {
      var pts = b.pts ? b.pts : [b.from, b.to], wpts = pts.map(function (p) { return W(p.x, p.z); });
      var len = 0, cum = [0];
      for (var i = 1; i < wpts.length; i++) { len += wpts[i].distanceTo(wpts[i - 1]); cum.push(len); }
      var dur, feed = 0;
      if (b.kind === 'rapid') dur = len / rapid * 60;
      else if (b.kind === 'line' || b.kind === 'arc') {
        var F = b.noF ? 0.1 : b.state.F, n = rpmOf(b.state, (b.from.x + b.to.x) / 2);
        feed = b.state.feedMode === 98 ? F : F * n;
        if (!(feed > 0)) feed = 60;
        dur = len / feed * 60;
      } else if (b.kind === 'dwell') dur = Math.max(0.1, b.dwell);
      else dur = 0.3;
      dur = Math.max(dur, 0.06);
      var blk = { b: b, t0: t, t1: t + dur, wpts: wpts, cum: cum, len: len, pts: pts, feed: feed, rpm: rpmOf(b.state, b.to.x) };
      blocks.push(blk);
      S.segs.push({ t0: t, t1: t + dur, label: lineText(prog, b.line), line: b.line, gblk: blk });
      t += dur;
    });
    function posAt(blk, tt) {
      var f = clamp((tt - blk.t0) / (blk.t1 - blk.t0), 0, 1), d = f * blk.len, w = blk.wpts;
      if (w.length < 2 || blk.len < 1e-9) return w[w.length - 1].clone();
      for (var i = 1; i < w.length; i++) if (blk.cum[i] >= d - 1e-9) {
        var seg = blk.cum[i] - blk.cum[i - 1], k = seg > 0 ? (d - blk.cum[i - 1]) / seg : 1;
        return w[i - 1].clone().lerp(w[i], k);
      }
      return w[w.length - 1].clone();
    }
    function progAt(blk, tt) {
      var f = clamp((tt - blk.t0) / (blk.t1 - blk.t0), 0, 1), p = blk.pts, d = f * blk.len;
      if (p.length < 2 || blk.len < 1e-9) return p[p.length - 1];
      for (var i = 1; i < p.length; i++) if (blk.cum[i] >= d - 1e-9) {
        var seg = blk.cum[i] - blk.cum[i - 1], k = seg > 0 ? (d - blk.cum[i - 1]) / seg : 1;
        return { x: p[i - 1].x + (p[i].x - p[i - 1].x) * k, z: p[i - 1].z + (p[i].z - p[i - 1].z) * k };
      }
      return p[p.length - 1];
    }
    var tool = a.tool;
    S.recs[tool].basePos = W(res.start ? res.start.x : st0.x, res.start ? res.start.z : st0.z);
    S.recs[tool].group.position.copy(S.recs[tool].basePos);
    blocks.forEach(function (blk) { addMotion(tool, blk.t0, blk.t1, function (tt) { return posAt(blk, tt); }); });
    var spinIds = a.spin || [a.chuck, a.stock];
    function blockAt(tt) { for (var i = 0; i < blocks.length; i++) if (tt < blocks[i].t1) return blocks[i]; return blocks[blocks.length - 1]; }
    spinIds.forEach(function (id) {
      if (!id || !S.recs[id]) return;
      S.spins.push({ id: id, t0: start, t1: Infinity, rpm: function (tt) { if (!blocks.length) return 0; var bk = blockAt(tt); return bk.rpm * (bk.b.state.spindle || 0); } });
    });
    if (a.stock && S.recs[a.stock] && S.recs[a.stock].blank) {
      blocks.forEach(function (blk) {
        if (blk.b.kind === 'rapid' || blk.b.kind === 'line' || blk.b.kind === 'arc')
          S.cutOps.push({ t0: blk.t0, t1: blk.t1, tool: tool, on: a.stock, o: { type: 'lathe', band: num(a.band, 0.3) }, speed: Math.max(1, blk.len / (blk.t1 - blk.t0)), gblk: blk });
      });
    } else if (a.stock) issue('warn', 'gcode_path 的 stock “' + a.stock + '” 不是棒料毛坯，无法显示车削');
    // 刀路线
    blocks.forEach(function (blk) {
      if (blk.b.kind !== 'rapid' && blk.b.kind !== 'line' && blk.b.kind !== 'arc') return;
      if (blk.len < 1e-6) return;
      var g = new THREE.BufferGeometry().setFromPoints(blk.wpts);
      var ln;
      if (blk.b.kind === 'rapid') { ln = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xe03131, dashSize: 4, gapSize: 3, depthTest: false, transparent: true })); ln.computeLineDistances(); }
      else ln = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x1c7ed6, depthTest: false, transparent: true }));
      ln.renderOrder = 900; R.pathG.add(ln); blk.lineObj = ln;
    });
    S.gcode = { act: a, res: res, blocks: blocks, posAt: posAt, progAt: progAt, blockAt: blockAt, W: W, paramKey: findGcodeParamKey(), ap: num(a.ap_max, 3), chuck: a.chuck, stock: a.stock, tool: tool, rpmOf: rpmOf };
    res.alarms.forEach(function (al) { S.events.push({ t: -1, level: al.level, msg: al.msg, line: al.line, pre: true }); });
    return t - start;
  }
  function lineText(prog, li) { var l = String(prog).split('\n')[li]; return l == null ? '' : l.trim(); }
  function findGcodeParamKey() { var k = null; (S.scene.params || []).forEach(function (p) { if (p && p.type === 'gcode' && !k) k = p.key; }); return k; }

  // 预演一遍 G 代码，找出撞刀、未开主轴切削、切深过大、进入卡盘区
  function gcodeDryRun() {
    var G = S.gcode, stock = G.stock && S.recs[G.stock], chuck = G.chuck && S.recs[G.chuck];
    var bar = stock && stock.blank && stock.blank.shape === 'bar' ? cloneBar(stock.blank) : null;
    var once = {};
    function ev(t, level, msg, line, key) { if (once[key]) return; once[key] = 1; S.events.push({ t: t, level: level, msg: msg, line: line }); }
    G.blocks.forEach(function (blk) {
      var b = blk.b; if (!(b.kind === 'rapid' || b.kind === 'line' || b.kind === 'arc')) return;
      var steps = Math.max(1, Math.ceil(blk.len / 0.2)), maxd = 0, area = 0, firstCutT = null, chuckT = null;
      for (var i = 0; i <= steps; i++) {
        var tt = blk.t0 + (blk.t1 - blk.t0) * i / steps, w = G.posAt(blk, tt);
        if (bar) {
          var p = stock.frame.worldToLocal(w.clone());
          var d = latheCut(bar, p.x, Math.hypot(p.y, p.z), num(G.act.band, 0.3));
          area += latheCut.area;
          if (d > 0.02) { maxd = Math.max(maxd, d); if (firstCutT == null) firstCutT = tt; }
        }
        if (chuck && chuck.chuck && chuckT == null) {
          var q = chuck.frame.worldToLocal(w.clone());
          if (q.x < chuck.chuck.jaw + 1 && q.x > -80 && Math.hypot(q.y, q.z) < chuck.chuck.dia / 2 + 3) chuckT = tt;
        }
      }
      var ln = '第 ' + (b.line + 1) + ' 行';
      if (chuckT != null) ev(chuckT, 'error', ln + '：刀具进入卡盘区域，会撞卡爪！', b.line, 'chuck' + b.line);
      if (firstCutT != null) {
        if (b.kind === 'rapid') ev(firstCutT, 'error', ln + '：G00 快速移动撞上毛坯（快移不能切削，应先 G00 到毛坯外再 G01 切入）', b.line, 'rapid' + b.line);
        else if (!b.state.spindle || !(blk.rpm > 0)) ev(firstCutT, 'error', ln + '：主轴未转（缺少 M03/M04 或 S）就开始切削', b.line, 'spin' + b.line);
        // 切削层厚度 ≈ 去除的截面积 / 走刀长度（车外圆即径向背吃刀量，车端面即轴向切深）
        var ap = blk.len > 0.5 ? area / blk.len : maxd;
        if (b.kind !== 'rapid' && ap > G.ap + 1e-3) ev(firstCutT, 'warn', ln + '：切削层厚度（背吃刀量）约 ' + X.fmt(ap) + ' mm，超过允许值 ' + X.fmt(G.ap) + ' mm，实际加工应分几刀车削', b.line, 'ap' + b.line);
      }
    });
    S.events.sort(function (a, b) { return a.t - b.t; });
  }

  // ====================================================== 播放：姿态、旋转、切除
  function poseAt(id, t) {
    var ms = S.motions[id], r = S.recs[id];
    if (!ms || !ms.length) return r.basePos;
    var best = null;
    for (var i = 0; i < ms.length; i++) if (ms[i].t0 <= t + 1e-9 && (!best || ms[i].t0 >= best.t0)) best = ms[i];
    if (!best) return ms.reduce(function (a, b) { return a.t0 <= b.t0 ? a : b; }).fn(-1e9);
    return best.fn(Math.min(t, best.t1));
  }
  function applyPoses(t) {
    Object.keys(S.motions).forEach(function (id) { var r = S.recs[id]; if (r) r.group.position.copy(poseAt(id, t)); });
  }
  function spinRpm(sp, t) { return t >= sp.t0 && t < sp.t1 ? sp.rpm(t) : 0; }
  function resetCuts() {
    S.order.forEach(function (id) {
      var r = S.recs[id];
      if (r.blank) {
        var d = r.blank;
        r.blank = d.shape === 'box' ? newBoxState(d.L, d.H, d.W) : newBarState(d.L, d.R);
        r.builtVer = -1;
      }
    });
    S.cutT = 0;
  }
  function setChainPose(id, t) {
    var r = S.recs[id]; if (!r) return;
    if (r.def.attach) setChainPose(r.def.attach, t);
    if (S.motions[id]) r.group.position.copy(poseAt(id, t));
  }
  var _w = null;
  function applyCutsTo(t) {
    if (!_w) _w = new THREE.Vector3();
    if (t < S.cutT - 1e-9) resetCuts();
    var a = S.cutT, b = t;
    if (b > a) {
      S.cutOps.forEach(function (op) {
        var lo = Math.max(a, op.t0), hi = Math.min(b, op.t1);
        if (hi < lo || (hi === lo && lo !== op.t1)) return;
        var blank = S.recs[op.on], tool = S.recs[op.tool];
        if (!blank || !tool || !blank.blank) return;
        var n = clamp(Math.ceil((hi - lo) * op.speed / 0.2), 1, 3000);
        for (var i = 0; i <= n; i++) {
          var ts = lo + (hi - lo) * i / n;
          setChainPose(op.tool, ts);
          tool.group.updateWorldMatrix(true, false);
          tool.group.getWorldPosition(_w);
          blank.frame.updateWorldMatrix(true, false);
          var p = blank.frame.worldToLocal(_w.clone());
          if (blank.blank.shape === 'box') boxCut(blank.blank, op.o.type, p, op.o);
          else barCut(blank.blank, op.o.type, p, op.o);
        }
      });
      applyPoses(t);
    }
    S.cutT = Math.max(S.cutT, t);
    S.order.forEach(function (id) {
      var r = S.recs[id];
      if (r.blank && r.builtVer !== r.blank.ver) { r.rebuild(); r.builtVer = r.blank.ver; }
    });
  }

  function frame() {
    var dt = Math.min(0.1, R.clock.getDelta());
    if (S.built && S.playing) {
      var nt = S.t + dt * S.speed;
      if (S.stepTo != null && nt >= S.stepTo) { nt = S.stepTo; S.playing = false; S.stepTo = null; }
      if (nt >= S.T) { nt = S.T; S.playing = false; }
      // 错误事件：到达时自动暂停
      for (var i = 0; i < S.events.length; i++) {
        var e = S.events[i];
        if (e.t >= 0 && e.level === 'error' && e.t > S.t && e.t <= nt) { nt = e.t + 1e-6; S.playing = false; S.stepTo = null; flash(e.msg); break; }
      }
      advance(nt, dt);
      updateTransport();
    }
    if (S.built) spinVisual(dt);
    R.controls.update();
    R.renderer.render(R.scene, R.camera);
  }
  function advance(nt, dt) {
    S.t = nt;
    applyPoses(S.t);
    applyCutsTo(S.t);
    refreshDynamic(!S.playing);
  }
  function spinVisual(dt) {
    var done = {};
    S.spins.forEach(function (sp) {
      var r = S.recs[sp.id]; if (!r) return;
      var rpm = spinRpm(sp, S.t);
      if (!S.playing) rpm = rpm; // 暂停时也保持缓慢显示转动方向？—— 不转
      var rps = S.playing ? rpm / 60 : 0;
      var vis = Math.sign(rps) * Math.min(Math.abs(rps) * Math.max(1, S.speed), 2.2);
      if (done[sp.id]) return; done[sp.id] = 1;
      r.spinAngle += vis * 2 * Math.PI * dt;
      r.spinner.quaternion.setFromAxisAngle(sp.axis || r.spinAxis, r.spinAngle);
    });
  }

  // ====================================================== 相机与地面
  function sceneBox() {
    var box = new THREE.Box3();
    S.order.forEach(function (id) { var r = S.recs[id]; if (r.group.visible && !r.noShadowBox) box.expandByObject(r.frame); });
    if (box.isEmpty()) box.set(new THREE.Vector3(-100, -100, -100), new THREE.Vector3(100, 100, 100));
    return box;
  }
  function fitCamera() {
    var cam = S.scene.camera || {};
    var box = sceneBox(), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    var target = cam.target ? V(cam.target) : c;
    var pos = cam.pos ? V(cam.pos) : target.clone().add(new THREE.Vector3(0.55, 0.5, 1).normalize().multiplyScalar(size * 1.05 + 50));
    R.camera.position.copy(pos); R.controls.target.copy(target);
    R.camera.near = Math.max(0.5, size / 2000); R.camera.far = size * 30 + 5000; R.camera.updateProjectionMatrix();
    R.controls.update();
    R.home = { pos: pos.clone(), target: target.clone() };
  }
  function updateGround() {
    var box = sceneBox(), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    var span = Math.max(s.x, s.z, 200) * 2.2;
    R.ground.position.set(c.x, box.min.y - 0.5, c.z); R.ground.scale.set(span, span, 1);
    if (R.grid) { R.scene.remove(R.grid); R.grid.geometry.dispose(); }
    var step = Math.pow(10, Math.floor(Math.log10(span / 10)));
    R.grid = new THREE.GridHelper(span, Math.round(span / step), 0xc5ccd4, 0xdfe4ea);
    R.grid.position.set(c.x, box.min.y - 0.4, c.z); R.scene.add(R.grid);
    var L = Math.max(s.x, s.y, s.z, 200);
    R.sun.position.set(c.x + L * 0.6, c.y + L * 1.4, c.z + L * 0.8); R.sun.target.position.copy(c);
    var sc = R.sun.shadow.camera; sc.left = -L; sc.right = L; sc.top = L; sc.bottom = -L; sc.near = 1; sc.far = L * 5; sc.updateProjectionMatrix();
  }

  // ====================================================== 界面
  function renderStatic() {
    var sc = S.scene;
    $('#title').textContent = sc.title || '未命名场景';
    $('#subtitle').textContent = sc.desc || sc.description || '';
    document.title = (sc.title || '仿真') + ' · 工训 3D 仿真';
    if (!S.panelBuilt) buildParamPanel();
    var dv = $('#derived');
    dv.innerHTML = S.derivedOut.map(function (d) {
      var v = S.vars[d.key];
      return '<div class="kv"><span>' + esc(d.label) + '</span><b>' + esc(X.fmt(v, d.digits)) + '</b><i>' + esc(d.unit) + '</i></div>';
    }).join('') || '<div class="muted">（无）</div>';
    $('#derivedCard').style.display = S.derivedOut.length ? '' : 'none';
    updateGutter();
    updateTransport();
  }
  function buildParamPanel() {
    var box = $('#params'); box.innerHTML = '';
    var ps = (S.scene.params || []).filter(function (p) { return p && p.key; });
    if (!ps.length) box.innerHTML = '<div class="muted">此场景没有可调参数</div>';
    ps.forEach(function (p) {
      var t = p.type || 'number', row = document.createElement('div');
      row.className = 'param p-' + t;
      var lab = '<label>' + esc(p.label || p.key) + (p.unit ? ' <small>(' + esc(p.unit) + ')</small>' : '') + '</label>';
      if (t === 'gcode') {
        row.innerHTML = lab + '<div class="gcode"><div class="gutter"><div class="gin"></div></div><div class="hl"></div><textarea spellcheck="false" wrap="off"></textarea></div>' + (p.hint ? '<div class="hint">' + esc(p.hint) + '</div>' : '');
        var ta = row.querySelector('textarea'); ta.value = S.values[p.key];
        ta.addEventListener('input', function () { S.values[p.key] = ta.value; updateGutter(); schedule(); });
        ta.addEventListener('scroll', function () { updateGutter(); });
        S.gcodeTA = ta; S.gcodeRow = row;
      } else if (t === 'select') {
        var opts = normOptions(p);
        row.innerHTML = lab + '<select>' + opts.map(function (o) { return '<option value="' + o.value + '"' + (o.value === S.values[p.key] ? ' selected' : '') + '>' + esc(o.label) + '</option>'; }).join('') + '</select>';
        var se = row.querySelector('select');
        se.addEventListener('change', function () { S.values[p.key] = +se.value; schedule(); });
      } else if (t === 'bool') {
        row.innerHTML = '<label class="chk"><input type="checkbox"' + (S.values[p.key] ? ' checked' : '') + '> ' + esc(p.label || p.key) + '</label>';
        var cb = row.querySelector('input');
        cb.addEventListener('change', function () { S.values[p.key] = cb.checked ? 1 : 0; schedule(); });
      } else {
        var mn = num(p.min, Math.min(0, S.values[p.key])), mx = num(p.max, Math.max(100, S.values[p.key] * 2)), st = num(p.step, niceStep(mx - mn));
        row.innerHTML = lab + '<div class="numrow"><input type="range" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + S.values[p.key] + '"><input type="number" min="' + mn + '" max="' + mx + '" step="' + st + '" value="' + S.values[p.key] + '"></div>';
        var rg = row.querySelectorAll('input')[0], nb = row.querySelectorAll('input')[1];
        rg.addEventListener('input', function () { nb.value = rg.value; S.values[p.key] = +rg.value; schedule(); });
        var onNum = function () { if (nb.value === '' || !isFinite(+nb.value)) return; var v = +nb.value; if (v === S.values[p.key]) return; S.values[p.key] = v; rg.value = v; schedule(); };
        nb.addEventListener('input', onNum); nb.addEventListener('change', onNum);
      }
      if (p.desc) { var h = document.createElement('div'); h.className = 'hint'; h.textContent = p.desc; row.appendChild(h); }
      box.appendChild(row);
    });
    S.panelBuilt = true;
  }
  function niceStep(span) { var s = span / 200, p = Math.pow(10, Math.floor(Math.log10(s))); var m = s / p; return (m < 2 ? 1 : m < 5 ? 2 : 5) * p; }
  var schedTimer = null;
  function schedule() {
    if (schedTimer) clearTimeout(schedTimer);
    schedTimer = setTimeout(function () { schedTimer = null; build(true); }, 60);
  }
  function updateGutter() {
    var ta = S.gcodeTA; if (!ta) return;
    var n = ta.value.split('\n').length, gin = S.gcodeRow.querySelector('.gin'), hl = S.gcodeRow.querySelector('.hl');
    var bad = {};
    S.events.forEach(function (e) { if (e.line != null) bad[e.line] = bad[e.line] === 'error' ? 'error' : e.level; });
    var html = '';
    for (var i = 0; i < n; i++) html += '<div class="' + (bad[i] ? 'gl-' + bad[i] : '') + '">' + (i + 1) + '</div>';
    if (gin.innerHTML !== html) gin.innerHTML = html;
    gin.style.transform = 'translateY(' + (-ta.scrollTop) + 'px)';
    var li = S.curLine;
    if (li == null) hl.style.display = 'none';
    else { hl.style.display = ''; hl.style.top = (6 + li * 20 - ta.scrollTop) + 'px'; }
  }
  function currentSeg(t) {
    var best = null;
    for (var i = 0; i < S.segs.length; i++) { var s = S.segs[i]; if (s.t0 <= t + 1e-9 && t < s.t1 - 1e-9) { if (!best || s.t0 >= best.t0) best = s; } }
    return best;
  }
  var lastAlarmHtml = '', lastStatusT = -1;
  function refreshDynamic(force) {
    var now = performance.now();
    if (!force && now - lastStatusT < 90) return;
    lastStatusT = now;
    var t = S.t, seg = currentSeg(t), G = S.gcode, rows = [];
    rows.push(['时间', X.fmt(t, 1) + ' / ' + X.fmt(S.T, 1) + ' s']);
    rows.push(['当前', seg ? seg.label : (t >= S.T - 1e-6 ? '已完成' : '—')]);
    var curLine = null;
    if (G && G.blocks.length) {
      var blk = seg && seg.gblk ? seg.gblk : (t >= S.T - 1e-6 ? G.blocks[G.blocks.length - 1] : null);
      if (blk) {
        curLine = blk.b.line;
        var p = G.progAt(blk, t), st = blk.b.state;
        rows.push(['刀尖坐标', 'X' + X.fmt(p.x, 3) + '  Z' + X.fmt(p.z, 3)]);
        rows.push(['主轴', (st.spindle ? (st.spindle > 0 ? '正转 M03 ' : '反转 M04 ') + X.fmt(blk.rpm, 0) + ' r/min' : '停止') + (st.css ? '（G96 恒线速）' : '')]);
        rows.push(['进给', st.F == null ? '未指定 F' : ('F' + st.F + (st.feedMode === 98 ? ' mm/min' : ' mm/r') + (blk.feed ? '（' + X.fmt(blk.feed, 0) + ' mm/min）' : ''))]);
        rows.push(['冷却/刀具', (st.coolant ? '切削液开 M08' : '切削液关') + (st.T != null ? '  T' + String(st.T).padStart(4, '0') : '')]);
      }
    } else {
      S.spins.forEach(function (sp) { var v = spinRpm(sp, t); if (v) rows.push([nameOf(sp.id) + ' 转速', X.fmt(v, 0) + ' r/min']); });
    }
    if (seg && seg.recip) rows.push(['已往复', X.fmt(Math.min(seg.recip.count, Math.max(0, (t - seg.t0) * seg.recip.rate / 60)), 0) + ' / ' + X.fmt(seg.recip.count, 0) + ' 次']);
    var rt = runtimeVars();
    S.order.forEach(function (id) { var r = S.recs[id]; if (r.blank && rt[id + '_cut'] > 0.005) rows.push([nameOf(id) + ' 切除深度', X.fmt(rt[id + '_cut'], 2) + ' mm']); });
    $('#status').innerHTML = rows.map(function (r) { return '<div class="kv"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>'; }).join('');
    if (curLine !== S.curLine) { S.curLine = curLine; updateGutter(); highlightBlock(seg && seg.gblk); }
    // 报警
    var list = S.issues.map(function (i) { return { level: i.level, msg: i.msg, tag: '场景' }; });
    var vars = Object.assign({}, S.vars, rt);
    (S.scene.checks || []).forEach(function (c, i) {
      if (!c || !c.when) return;
      try { if (X.evaluate(c.when, vars)) list.push({ level: c.level || 'warn', msg: X.interpolate(c.msg || '', vars), tag: '检查' }); }
      catch (e) { list.push({ level: 'info', msg: '检查条件 ' + (i + 1) + ' 有误：' + e.message, tag: '场景' }); }
    });
    S.events.forEach(function (e) {
      if (e.pre) list.push({ level: e.level, msg: e.msg, tag: '程序' });
      else list.push({ level: e.level, msg: e.msg, tag: e.t <= t + 1e-6 ? '已发生' : '预检', future: e.t > t + 1e-6 });
    });
    var rank = { error: 0, warn: 1, info: 2 };
    list.sort(function (a, b) { return (rank[a.level] - rank[b.level]) || ((a.future ? 1 : 0) - (b.future ? 1 : 0)); });
    var html = list.length ? list.map(function (a) {
      return '<li class="al-' + a.level + (a.future ? ' future' : '') + '"><em>' + ({ error: '报警', warn: '注意', info: '提示' }[a.level] || a.level) + '</em><span class="tag">' + a.tag + '</span>' + esc(a.msg) + '</li>';
    }).join('') : '<li class="al-ok"><em>正常</em>参数与操作未发现问题</li>';
    if (html !== lastAlarmHtml) { $('#alarms').innerHTML = html; lastAlarmHtml = html; }
    var ne = list.filter(function (a) { return a.level === 'error' && !a.future; }).length;
    $('#alarmCount').textContent = ne ? ne + ' 个报警' : '';
    updateTransport();
  }
  function runtimeVars() {
    var o = { time: S.t, done: S.t >= S.T - 1e-6 ? 1 : 0, progress: S.T ? S.t / S.T : 0 };
    S.order.forEach(function (id) {
      var r = S.recs[id];
      if (r.blank && /^[A-Za-z_]\w*$/.test(id)) o[id + '_cut'] = r.blank.shape === 'box' ? boxCutDepth(r.blank) : barCutDepth(r.blank);
    });
    return o;
  }
  function highlightBlock(blk) {
    if (R.hlLine) { R.pathG.remove(R.hlLine); R.hlLine.geometry.dispose(); R.hlLine = null; }
    if (!blk || !blk.lineObj) return;
    var g = new THREE.BufferGeometry().setFromPoints(blk.wpts);
    R.hlLine = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xf59f00, depthTest: false, transparent: true }));
    R.hlLine.renderOrder = 950; R.pathG.add(R.hlLine);
  }
  function updateTransport() {
    $('#btnPlay').innerHTML = S.playing ? '❚❚ <span>暂停</span>' : '▶ <span>播放</span>';
    var sl = $('#scrub'); if (document.activeElement !== sl) sl.value = S.T ? Math.round(S.t / S.T * 1000) : 0;
    $('#tlabel').textContent = X.fmt(S.t, 1) + ' / ' + X.fmt(S.T, 1) + ' s';
  }
  function flash(msg) {
    var f = $('#flash'); f.textContent = '⚠ ' + msg; f.classList.add('on');
    clearTimeout(flash._t); flash._t = setTimeout(function () { f.classList.remove('on'); }, 4200);
  }
  function seek(t) {
    S.t = clamp(t, 0, S.T); S.lastEvtT = S.t;
    applyPoses(S.t); applyCutsTo(S.t); refreshDynamic(true);
  }
  function stepOnce() {
    var t = S.t, next = null;
    S.segs.forEach(function (s) { [s.t0, s.t1].forEach(function (b) { if (b > t + 1e-4 && (next == null || b < next)) next = b; }); });
    if (next == null) return;
    // 程序段为零长度时跳过
    S.stepTo = next; S.playing = true;
    if (S.speed < 1) S.speed = 1, $('#speed').value = '1';
  }
  function bindTransport() {
    $('#btnPlay').onclick = function () { if (S.t >= S.T - 1e-6) { seek(0); } S.playing = !S.playing; S.stepTo = null; updateTransport(); };
    $('#btnStep').onclick = function () { stepOnce(); };
    $('#btnReset').onclick = function () { S.playing = false; S.stepTo = null; seek(0); };
    $('#btnHome').onclick = function () { if (R.home) { R.camera.position.copy(R.home.pos); R.controls.target.copy(R.home.target); } };
    $('#speed').onchange = function () { S.speed = +this.value; };
    $('#scrub').oninput = function () { S.playing = false; S.stepTo = null; seek(this.value / 1000 * S.T); };
    $('#btnScenes').onclick = function () { showChooser(true); };
    $('#btnPath').onclick = function () { R.pathG.visible = !R.pathG.visible; this.classList.toggle('off', !R.pathG.visible); };
    window.addEventListener('keydown', function (e) {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); $('#btnPlay').click(); }
      else if (e.key === 'ArrowRight') stepOnce();
    });
  }

  // ====================================================== 场景读入
  function b64urlToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '=';
    var bin = atob(s), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function inflate(bytes) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('浏览器不支持 DecompressionStream，请升级浏览器或使用 #j= 未压缩链接'));
    var fmts = bytes[0] === 0x1f && bytes[1] === 0x8b ? ['gzip'] : ((bytes[0] & 0x0f) === 8 && ((bytes[0] << 8) | bytes[1]) % 31 === 0 ? ['deflate', 'deflate-raw'] : ['deflate-raw', 'deflate']);
    var i = 0;
    function next() {
      if (i >= fmts.length) return Promise.reject(new Error('场景数据解压失败'));
      var f = fmts[i++];
      var ds = new DecompressionStream(f);
      var stream = new Blob([bytes]).stream().pipeThrough(ds);
      return new Response(stream).text().catch(next);
    }
    return next();
  }
  function fromHash() {
    var h = location.hash.replace(/^#/, '');
    if (!h) return Promise.resolve(null);
    var params = {};
    h.split('&').forEach(function (kv) { var i = kv.indexOf('='); if (i > 0) params[kv.slice(0, i)] = kv.slice(i + 1); });
    if (params.s) return inflate(b64urlToBytes(params.s)).then(JSON.parse);
    if (params.j) {
      var j = params.j, txt;
      try { txt = decodeURIComponent(j); } catch (e) { txt = j; }
      if (/^\s*\{/.test(txt)) return Promise.resolve(JSON.parse(txt));
      return Promise.resolve(JSON.parse(new TextDecoder().decode(b64urlToBytes(j))));
    }
    if (params.ex) {
      var ex = (window.JGSX_EXAMPLES || []).filter(function (e) { return e.id === decodeURIComponent(params.ex); })[0];
      if (!ex) return Promise.reject(new Error('找不到示例场景 ' + params.ex));
      return Promise.resolve(JSON.parse(JSON.stringify(ex.scene)));
    }
    return Promise.resolve(null);
  }
  function loadScene(sc) {
    if (!sc || typeof sc !== 'object') throw new Error('场景数据不是 JSON 对象');
    S.scene = sc; S.values = initValues(sc); S.panelBuilt = false; S.fitted = false; S.gcodeTA = null; S.curLine = null;
    S.playing = !!sc.autoplay; S.stepTo = null; S.t = 0;
    S.speed = num(sc.speed, 1); $('#speed').value = String(S.speed);
    if ($('#speed').value !== String(S.speed)) { var o = document.createElement('option'); o.value = S.speed; o.textContent = S.speed + '×'; $('#speed').appendChild(o); $('#speed').value = String(S.speed); }
    $('#paramsCard').classList.toggle('wide', (sc.params || []).some(function (p) { return p && p.type === 'gcode'; }));
    showChooser(false);
    build(false);
  }
  function showError(msg) {
    $('#title').textContent = '场景读入失败';
    $('#subtitle').textContent = msg;
    showChooser(true, msg);
  }
  function showChooser(on, err) {
    var c = $('#chooser');
    c.classList.toggle('on', !!on);
    if (!on) return;
    var list = window.JGSX_EXAMPLES || [];
    $('#chooserErr').textContent = err ? '⚠ ' + err : '';
    $('#exlist').innerHTML = list.map(function (e) {
      return '<a class="ex" href="#ex=' + encodeURIComponent(e.id) + '"><b>' + esc(e.title) + '</b><span>' + esc(e.desc || '') + '</span></a>';
    }).join('') || '<div class="muted">没有找到示例场景（scenes/examples.js）</div>';
  }
  function route() {
    fromHash().then(function (sc) {
      if (!sc) { if (!S.scene) showChooser(true); return; }
      loadScene(sc);
    }).catch(function (e) { console.error(e); showError(e.message || String(e)); });
  }
  function bindChooser() {
    $('#chooserClose').onclick = function () { if (S.scene) showChooser(false); };
    $('#pasteGo').onclick = function () {
      try { var sc = JSON.parse($('#pasteBox').value); history.replaceState(null, '', location.pathname + location.search); loadScene(sc); }
      catch (e) { $('#chooserErr').textContent = '⚠ JSON 解析失败：' + e.message; }
    };
    window.addEventListener('hashchange', route);
    // 自建对话前端可用 iframe + postMessage 传入场景：{type:'jgsx:scene', scene:{...}}
    window.addEventListener('message', function (e) {
      var d = e.data;
      if (d && d.type === 'jgsx:scene' && d.scene) { try { loadScene(typeof d.scene === 'string' ? JSON.parse(d.scene) : d.scene); } catch (err) { showError(err.message); } }
    });
  }

  // ====================================================== 入口
  window.JGSX = { state: S, R: R, seek: seek, load: loadScene, play: function () { S.playing = true; }, pause: function () { S.playing = false; } };
  bindTransport(); bindChooser();
  $('#loading').textContent = '正在加载 3D 引擎（Three.js）…';
  loadThree().then(function () {
    $('#loading').remove();
    initThree();
    route();
    try { if (window.parent !== window) window.parent.postMessage({ type: 'jgsx:ready' }, '*'); } catch (e) { }
  }).catch(function (e) {
    console.error(e);
    $('#loading').innerHTML = '⚠ 3D 引擎加载失败：' + esc(e.message || e) + '<br>本页面需要联网从 CDN 加载 Three.js。';
  });
})();
