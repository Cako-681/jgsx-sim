/* 工训智伴 · 3D 仿真 —— 数控车床 G 代码解析与插补（FANUC/广数车床风格的教学子集）
 * 坐标：X 为直径值（U 为直径增量），Z 为轴向（W 为增量）。单位 mm。
 * 支持：G00 G01 G02 G03(R 或 I/K) G04 G50(坐标设定/主轴限速) G54~G59 G96 G97 G98 G99 G21
 *       M03 M04 M05 M08 M09 M00 M01 M02 M30  S F T  N  注释 ( ) ; ；
 * 不支持的指令给出提示并跳过，不报错。
 * 输出 blocks：每个程序段一个，含 kind(rapid/line/arc/dwell/state)、起止点、圆弧采样点、模态状态。
 */
(function (root) {
  'use strict';

  var SUPPORTED_G = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 21: 1, 40: 1, 50: 1, 54: 1, 55: 1, 56: 1, 57: 1, 58: 1, 59: 1, 96: 1, 97: 1, 98: 1, 99: 1 };
  var G_HINT = {
    20: 'G20 英制输入：本仿真只按公制 mm 计算',
    28: 'G28 返回参考点：本仿真不模拟机床参考点，已跳过',
    41: 'G41/G42 刀尖半径补偿：本仿真按理想刀尖点计算，已忽略', 42: 'G41/G42 刀尖半径补偿：本仿真按理想刀尖点计算，已忽略',
    70: 'G70 精车循环：暂不支持，请改写为 G01/G02/G03 逐段程序', 71: 'G71 外圆粗车复合循环：暂不支持，请改写为 G01 逐刀程序',
    72: 'G72 端面粗车循环：暂不支持', 73: 'G73 仿形循环：暂不支持', 74: 'G74 端面钻孔循环：暂不支持', 75: 'G75 切槽循环：暂不支持',
    76: 'G76 螺纹复合循环：暂不支持', 32: 'G32 螺纹切削：暂不支持（只演示外形车削）', 92: 'G92 螺纹单一循环（车床）：暂不支持',
    90: 'G90 在数控车床（FANUC/广数）中是外圆单一固定循环：暂不支持，请改写为 G00/G01 程序',
    94: 'G94 端面单一固定循环（车床）：暂不支持', 91: 'G91 在车床系统中一般不用，增量请用 U/W 编程'
  };
  var M_OK = { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 8: 1, 9: 1, 30: 1 };

  function stripComment(line) {
    var s = line.replace(/\([^)]*\)?/g, ' ');
    var cut = s.search(/[;；]/);
    if (cut >= 0) s = s.slice(0, cut);
    // 教材里常见“N04 X60 直线插补，车端面”：遇到中文等非 G 代码字符即视为注释
    var bad = s.search(/[^A-Za-z0-9.+\-\s%]/);
    if (bad >= 0) s = s.slice(0, bad);
    return s.trim();
  }

  function parseWords(s, lineNo, alarms) {
    var words = [], re = /([A-Za-z])\s*([+-]?\d*\.?\d+|[+-]?\d+\.)/g, m, used = 0;
    var compact = s.replace(/\s+/g, '');
    while ((m = re.exec(compact))) {
      words.push({ L: m[1].toUpperCase(), v: parseFloat(m[2]), raw: m[0] });
      used += m[0].length;
    }
    var rest = compact.replace(re, '').replace(/%/g, '');
    if (rest.length) alarms.push({ level: 'warn', line: lineNo, msg: '第 ' + (lineNo + 1) + ' 行有无法识别的内容“' + rest + '”，已忽略' });
    return words;
  }

  /**
   * opts: { start:{x,z}(G50 之前刀具所在位置, 程序坐标), defaultFeedMode: 99 }
   */
  function parse(program, opts) {
    opts = opts || {};
    var lines = String(program || '').replace(/\r/g, '').split('\n');
    var alarms = [], blocks = [];
    var st = {
      x: opts.start ? opts.start.x : 100, z: opts.start ? opts.start.z : 10,
      mode: 0, feedMode: opts.defaultFeedMode || 99, F: null, S: 0, spindle: 0, coolant: false,
      T: null, css: false, maxS: opts.maxS || 4000, ended: false
    };
    var startPos = null, hasG50 = false, warnedNoF = false, seenMotion = false, hinted = {};
    function hint(key, level, line, msg) { if (hinted[key]) return; hinted[key] = 1; alarms.push({ level: level, line: line, msg: msg }); }
    function snap() { return { feedMode: st.feedMode, F: st.F, S: st.S, spindle: st.spindle, coolant: st.coolant, T: st.T, css: st.css, maxS: st.maxS }; }

    for (var li = 0; li < lines.length; li++) {
      var raw = lines[li];
      var s = stripComment(raw);
      if (!s || /^%$/.test(s)) continue;
      if (/^O\d+/i.test(s)) { s = s.replace(/^O\d+/i, '').trim(); if (!s) continue; }
      if (st.ended) { hint('afterEnd', 'warn', li, '第 ' + (li + 1) + ' 行在 M30/M02 程序结束之后，不会执行'); continue; }
      var words = parseWords(s, li, alarms);
      var g = [], m = [], ax = {}, nNum = null, other = {};
      words.forEach(function (w) {
        if (w.L === 'G') g.push(Math.round(w.v * 10) / 10);
        else if (w.L === 'M') m.push(Math.round(w.v));
        else if (w.L === 'N') nNum = w.v;
        else if ('XZUWRIKFSTP'.indexOf(w.L) >= 0) ax[w.L] = w.v;
        else other[w.L] = w.v;
      });
      Object.keys(other).forEach(function (L) {
        hint('word' + L, 'info', li, '第 ' + (li + 1) + ' 行地址字 ' + L + ' 在本仿真中不起作用，已忽略');
      });

      var isG50 = false, isDwell = false, motion = null;
      g.forEach(function (gc) {
        if (gc === 0 || gc === 1 || gc === 2 || gc === 3) motion = gc;
        else if (gc === 4) isDwell = true;
        else if (gc === 50) isG50 = true;
        else if (gc === 96) st.css = true;
        else if (gc === 97) st.css = false;
        else if (gc === 98 || gc === 99) st.feedMode = gc;
        else if (gc >= 54 && gc <= 59) { hint('g54', 'info', li, 'G' + gc + ' 工件坐标系：本仿真把场景给定的工件原点当作 G' + gc + ' 原点'); }
        else if (!SUPPORTED_G[gc]) {
          var key = Math.floor(gc);
          alarms.push({ level: 'warn', line: li, msg: '第 ' + (li + 1) + ' 行：' + (G_HINT[key] || ('G' + gc + ' 本仿真暂不支持，已跳过该指令')) });
        } else if (gc === 41 || gc === 42 || gc === 40) { /* 忽略 */ }
      });
      if (g.indexOf(41) >= 0 || g.indexOf(42) >= 0) hint('g41', 'info', li, G_HINT[41]);
      var unsupportedCycle = g.some(function (gc) { return [70, 71, 72, 73, 74, 75, 76, 32, 90, 92, 94].indexOf(Math.floor(gc)) >= 0; });

      if (ax.F != null) st.F = ax.F;
      if (ax.T != null) st.T = ax.T;
      var preState = snap();
      // M 代码（M03/M04/M05/M08 等在本段运动前生效；M30 在段尾）
      var endHere = false, pauseHere = false;
      m.forEach(function (mc) {
        if (mc === 3) st.spindle = 1; else if (mc === 4) st.spindle = -1; else if (mc === 5) st.spindle = 0;
        else if (mc === 8) st.coolant = true; else if (mc === 9) st.coolant = false;
        else if (mc === 30 || mc === 2) endHere = true;
        else if (mc === 0 || mc === 1) pauseHere = true;
        else if (!M_OK[mc]) alarms.push({ level: 'info', line: li, msg: '第 ' + (li + 1) + ' 行 M' + mc + ' 本仿真不模拟，已忽略' });
      });

      if (isG50) {
        if (ax.S != null) { st.maxS = ax.S; }
        if (ax.X != null || ax.Z != null) {
          hasG50 = true;
          if (ax.X != null) st.x = ax.X;
          if (ax.Z != null) st.z = ax.Z;
          if (!startPos) startPos = { x: st.x, z: st.z };
        }
        blocks.push({ line: li, n: nNum, kind: 'state', from: { x: st.x, z: st.z }, to: { x: st.x, z: st.z }, state: snap(), note: 'G50 坐标设定' });
        continue;
      }
      if (ax.S != null) st.S = ax.S;
      if (motion !== null) st.mode = motion;

      if (isDwell) {
        var sec = ax.P != null ? ax.P / 1000 : (ax.X != null ? ax.X : (ax.U != null ? ax.U : 0));
        blocks.push({ line: li, n: nNum, kind: 'dwell', dwell: sec, from: { x: st.x, z: st.z }, to: { x: st.x, z: st.z }, state: snap() });
        continue;
      }

      var hasMove = !unsupportedCycle && (ax.X != null || ax.Z != null || ax.U != null || ax.W != null);
      if (unsupportedCycle) {
        blocks.push({ line: li, n: nNum, kind: 'state', from: { x: st.x, z: st.z }, to: { x: st.x, z: st.z }, state: snap(), note: '已跳过（不支持的循环）', skipped: true });
        continue;
      }
      if (!hasMove) {
        blocks.push({ line: li, n: nNum, kind: 'state', from: { x: st.x, z: st.z }, to: { x: st.x, z: st.z }, state: snap(), end: endHere, pause: pauseHere });
        if (endHere) st.ended = true;
        continue;
      }
      if (!startPos) startPos = { x: st.x, z: st.z };
      seenMotion = true;
      var from = { x: st.x, z: st.z };
      var to = { x: from.x, z: from.z };
      if (ax.X != null) to.x = ax.X; if (ax.U != null) to.x = from.x + ax.U;
      if (ax.Z != null) to.z = ax.Z; if (ax.W != null) to.z = from.z + ax.W;
      var b = { line: li, n: nNum, from: from, to: to, state: snap(), end: endHere, pause: pauseHere };
      if (st.mode === 0) b.kind = 'rapid';
      else {
        if (st.F == null || st.F <= 0) {
          b.noF = true;
          if (!warnedNoF) { warnedNoF = true; alarms.push({ level: 'error', line: li, msg: '第 ' + (li + 1) + ' 行：G0' + st.mode + ' 切削进给但从未指定进给量 F（仿真按 F0.1 继续）' }); }
        }
        if (st.mode === 1) b.kind = 'line';
        else {
          var arc = makeArc(from, to, st.mode === 2, ax, li, alarms);
          if (arc) { b.kind = 'arc'; b.arc = arc; b.pts = arc.pts; }
          else b.kind = 'line';
        }
      }
      blocks.push(b);
      st.x = to.x; st.z = to.z;
      if (endHere) st.ended = true;
    }

    if (!st.ended) alarms.push({ level: 'warn', line: null, msg: '程序没有以 M30（或 M02）结束' });
    var sp = startPos || (opts.start ? { x: opts.start.x, z: opts.start.z } : null);
    if (seenMotion && sp) {
      var safe = opts.safe || sp;
      if (Math.abs(st.x - safe.x) > 0.5 || Math.abs(st.z - safe.z) > 0.5)
        alarms.push({ level: 'warn', line: null, msg: '程序结束时刀具停在 X' + r3(st.x) + ' Z' + r3(st.z) + '，没有回到起刀点/安全位置 X' + r3(safe.x) + ' Z' + r3(safe.z) });
    }
    if (!hasG50 && seenMotion) alarms.push({ level: 'info', line: null, msg: '程序没有 G50 坐标设定，仿真按场景给定的起刀点 X' + r3(sp.x) + ' Z' + r3(sp.z) + ' 开始' });
    return { blocks: blocks, alarms: alarms, start: sp, lines: lines.length, end: { x: st.x, z: st.z } };
  }
  function r3(v) { return String(Math.round(v * 1000) / 1000); }

  // 圆弧：在 (z, r) 平面内计算，r = X/2。G02 顺时针（Z 向右、X 向上看）
  function makeArc(from, to, cw, ax, li, alarms) {
    var z0 = from.z, r0 = from.x / 2, z1 = to.z, r1 = to.x / 2, cz, cr;
    var dz = z1 - z0, dr = r1 - r0, d = Math.hypot(dz, dr);
    if (ax.R != null) {
      var R = ax.R;
      if (d < 1e-6) { alarms.push({ level: 'warn', line: li, msg: '第 ' + (li + 1) + ' 行圆弧起点终点重合，已跳过' }); return null; }
      var aR = Math.abs(R);
      if (aR < d / 2 - 1e-3) {
        alarms.push({ level: 'error', line: li, msg: '第 ' + (li + 1) + ' 行圆弧半径 R' + R + ' 小于弦长一半 ' + r3(d / 2) + '，无法成弧，按直线处理' });
        return null;
      }
      var h = Math.sqrt(Math.max(0, aR * aR - d * d / 4));
      var mz = (z0 + z1) / 2, mr = (r0 + r1) / 2;
      var nz = -dr / d, nr = dz / d; // 左法向
      var sgn = (cw ? -1 : 1) * (R > 0 ? 1 : -1);
      cz = mz + sgn * h * nz; cr = mr + sgn * h * nr;
    } else if (ax.I != null || ax.K != null) {
      cz = z0 + (ax.K || 0); cr = r0 + (ax.I || 0);
      var ra = Math.hypot(z0 - cz, r0 - cr), rb = Math.hypot(z1 - cz, r1 - cr);
      if (Math.abs(ra - rb) > 0.05) alarms.push({ level: 'warn', line: li, msg: '第 ' + (li + 1) + ' 行圆弧终点不在圆上（起点半径 ' + r3(ra) + '，终点半径 ' + r3(rb) + '）' });
    } else {
      alarms.push({ level: 'error', line: li, msg: '第 ' + (li + 1) + ' 行 G0' + (cw ? 2 : 3) + ' 缺少 R 或 I/K，按直线处理' });
      return null;
    }
    var rad = Math.hypot(z0 - cz, r0 - cr);
    var a0 = Math.atan2(r0 - cr, z0 - cz), a1 = Math.atan2(r1 - cr, z1 - cz);
    var sweep = a1 - a0;
    if (cw) { while (sweep >= -1e-9) sweep -= 2 * Math.PI; if (d < 1e-6) sweep = -2 * Math.PI; }
    else { while (sweep <= 1e-9) sweep += 2 * Math.PI; if (d < 1e-6) sweep = 2 * Math.PI; }
    if (sweep < -2 * Math.PI) sweep += 2 * Math.PI; if (sweep > 2 * Math.PI) sweep -= 2 * Math.PI;
    var n = Math.max(4, Math.ceil(Math.abs(sweep) * rad / 0.5));
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var a = a0 + sweep * i / n;
      pts.push({ x: 2 * (cr + rad * Math.sin(a)), z: cz + rad * Math.cos(a) });
    }
    pts[pts.length - 1] = { x: to.x, z: to.z };
    return { cz: cz, cr: cr, r: rad, sweep: sweep, pts: pts, cw: cw };
  }

  var api = { parse: parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JGcode = api;
})(typeof window !== 'undefined' ? window : this);
