/* 工训智伴 · 3D 仿真 —— 场景描述 JSON 的结构校验（页面与编码工具共用）
 * 只做结构与表达式语法检查，不渲染。返回 [{level, msg}]。
 */
(function (root) {
  'use strict';
  var CATALOG = {
    // 设备与工具
    lathe_chuck: '卧式车床（三爪卡盘+主轴箱+床身）', turning_tool: '外圆车刀（含刀架）',
    drill_press: '台钻', twist_drill: '麻花钻（含钻夹头）', machine_vise: '平口钳（机用虎钳）',
    bench_vise: '台虎钳', file_tool: '锉刀', hacksaw: '手锯', workbench: '钳工台',
    // 毛坯
    bar: '圆棒料', plate: '板料', square_bar: '方料', flat_bar: '条料（扁钢）', block: '块料',
    // 通用积木
    box: '长方体', cylinder: '圆柱', cone: '圆锥/圆台', sphere: '球', extrude: '拉伸轮廓', lathe: '回转轮廓',
    text: '文字标注', arrow: '箭头', line: '折线'
  };
  var ACTIONS = { spin: 1, feed: 1, reciprocate: 1, gcode_path: 1, wait: 1 };
  var CUTS = { drill: 1, saw: 1, file: 1, lathe: 1 };
  var PTYPES = { number: 1, gcode: 1, select: 1, bool: 1 };
  var ID = /^[A-Za-z_][A-Za-z0-9_]*$/;

  function validate(sc) {
    var out = [];
    function E(m) { out.push({ level: 'error', msg: m }); }
    function W(m) { out.push({ level: 'warn', msg: m }); }
    if (!sc || typeof sc !== 'object' || Array.isArray(sc)) { E('场景必须是 JSON 对象'); return out; }
    if (!sc.title) W('缺少 title（场景标题）');
    var keys = {};
    (sc.params || []).forEach(function (p, i) {
      if (!p || !p.key) { E('params[' + i + '] 缺少 key'); return; }
      if (!ID.test(p.key)) E('参数名 ' + p.key + ' 只能用英文字母、数字、下划线，且不能以数字开头');
      if (keys[p.key]) E('参数名 ' + p.key + ' 重复');
      keys[p.key] = 1;
      var t = p.type || 'number';
      if (!PTYPES[t]) W('参数 ' + p.key + ' 的 type “' + t + '” 不认识，按 number 处理');
      if (t === 'number') {
        if (typeof p.value !== 'number') E('参数 ' + p.key + ' 的 value 必须是数值');
        if (typeof p.min === 'number' && typeof p.max === 'number' && p.min >= p.max) E('参数 ' + p.key + ' 的 min 必须小于 max');
      }
      if (t === 'select' && !(Array.isArray(p.options) && p.options.length)) E('选择参数 ' + p.key + ' 需要 options 数组');
      if (t === 'gcode' && typeof p.value !== 'string') E('G 代码参数 ' + p.key + ' 的 value 必须是字符串');
    });
    (sc.derived || []).forEach(function (d, i) {
      if (!d || !d.key || !d.expr) { E('derived[' + i + '] 需要 key 和 expr'); return; }
      if (!ID.test(d.key)) E('计算量名 ' + d.key + ' 不合法');
      if (keys[d.key]) E('计算量名 ' + d.key + ' 与参数重名');
      keys[d.key] = 1;
      syntax(d.expr, 'derived.' + d.key);
    });
    var ids = {};
    if (!Array.isArray(sc.objects) || !sc.objects.length) E('objects 必须是非空数组');
    (sc.objects || []).forEach(function (o, i) {
      if (!o || typeof o !== 'object') { E('objects[' + i + '] 不是对象'); return; }
      if (!o.id) E('objects[' + i + '] 缺少 id');
      else if (ids[o.id]) E('元件 id “' + o.id + '” 重复');
      ids[o.id] = 1;
      if (!o.type) E('元件 ' + (o.id || i) + ' 缺少 type');
      else if (!CATALOG[o.type]) W('元件类型 “' + o.type + '” 不在目录中，页面会用方块代替');
      scanBraces(o, 'objects.' + (o.id || i));
    });
    (sc.objects || []).forEach(function (o) { if (o && o.attach && !ids[o.attach]) E('元件 ' + o.id + ' 的 attach 指向不存在的 “' + o.attach + '”'); });
    (sc.actions || []).forEach(function (a, i) {
      if (!a || !ACTIONS[a.type]) { E('actions[' + i + '] 的 type 必须是 ' + Object.keys(ACTIONS).join('/')); return; }
      var tg = a.type === 'gcode_path' ? a.tool : a.target;
      if (a.type !== 'wait' && !ids[tg]) E('actions[' + i + '] (' + a.type + ') 的目标 “' + tg + '” 不存在');
      if (a.type === 'gcode_path' && a.stock && !ids[a.stock]) E('gcode_path 的 stock “' + a.stock + '” 不存在');
      if (a.cut) {
        if (!CUTS[a.cut.type]) E('actions[' + i + '].cut.type 必须是 ' + Object.keys(CUTS).join('/'));
        if (!ids[a.cut.on]) E('actions[' + i + '].cut.on “' + a.cut.on + '” 不存在');
      }
      scanBraces(a, 'actions[' + i + ']');
    });
    (sc.checks || []).forEach(function (c, i) {
      if (!c || !c.when || !c.msg) { E('checks[' + i + '] 需要 when 和 msg'); return; }
      if (['error', 'warn', 'info'].indexOf(c.level || 'warn') < 0) W('checks[' + i + '].level 应为 error/warn/info');
      syntax(c.when, 'checks[' + i + '].when');
    });
    function syntax(src, where) {
      try { root.JExpr.compile(String(src)); } catch (e) { E(where + ' 表达式错误：' + e.message); }
    }
    function scanBraces(v, where) {
      if (typeof v === 'string') {
        var m, re = /\{([^{}]+)\}/g;
        while ((m = re.exec(v))) { var inner = m[1].replace(/\|\d\s*$/, ''); syntax(inner, where); }
      } else if (Array.isArray(v)) v.forEach(function (x, i) { scanBraces(x, where + '[' + i + ']'); });
      else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { if (k !== 'program') scanBraces(v[k], where + '.' + k); });
    }
    return out;
  }
  var api = { validate: validate, CATALOG: CATALOG, ACTIONS: Object.keys(ACTIONS), CUTS: Object.keys(CUTS) };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JScene = api;
})(typeof window !== 'undefined' ? window : this);
