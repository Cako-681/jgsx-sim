/* 工训智伴 · 3D 仿真  —— 安全的小型表达式解释器
 * 不使用 eval / new Function。支持：
 *   数字、参数名、PI、E、true/false
 *   + - * / % ^(乘方)  一元 - ! not
 *   < <= > >= == != && || and or   三目 a ? b : c
 *   函数：见 FUNCS
 * 对外：JExpr.compile / evaluate / resolve / interpolate / fmt
 */
(function (root) {
  'use strict';
  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var D2R = Math.PI / 180;

  var FUNCS = Object.create(null);
  var F = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos,
    atan: Math.atan, atan2: Math.atan2, sqrt: Math.sqrt, abs: Math.abs,
    min: Math.min, max: Math.max, floor: Math.floor, ceil: Math.ceil,
    round: function (x, n) { var k = Math.pow(10, n || 0); return Math.round(x * k) / k; },
    pow: Math.pow, exp: Math.exp, log: Math.log, log10: function (x) { return Math.log(x) / Math.LN10; },
    sign: Math.sign, hypot: Math.hypot,
    clamp: function (x, a, b) { return Math.min(Math.max(x, a), b); },
    deg: function (r) { return r / D2R; }, rad: function (d) { return d * D2R; },
    sind: function (d) { return Math.sin(d * D2R); }, cosd: function (d) { return Math.cos(d * D2R); },
    tand: function (d) { return Math.tan(d * D2R); },
    'if': function (c, a, b) { return c ? a : b; }
  };
  Object.keys(F).forEach(function (k) { FUNCS[k] = F[k]; });
  var CONSTS = Object.create(null);
  CONSTS.PI = Math.PI; CONSTS.E = Math.E; CONSTS['true'] = 1; CONSTS['false'] = 0;

  function ExprError(msg) { var e = new Error(msg); e.name = 'ExprError'; return e; }

  // ---------- 词法 ----------
  function tokenize(src) {
    var toks = [], i = 0, n = src.length;
    while (i < n) {
      var c = src[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') { i++; continue; }
      if ((c >= '0' && c <= '9') || (c === '.' && src[i + 1] >= '0' && src[i + 1] <= '9')) {
        var m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
        toks.push({ t: 'num', v: parseFloat(m[0]) }); i += m[0].length; continue;
      }
      if (/[A-Za-z_]/.test(c)) {
        var m2 = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
        var w = m2[0]; i += w.length;
        if (w === 'and') toks.push({ t: 'op', v: '&&' });
        else if (w === 'or') toks.push({ t: 'op', v: '||' });
        else if (w === 'not') toks.push({ t: 'op', v: '!' });
        else toks.push({ t: 'id', v: w });
        continue;
      }
      var two = src.substr(i, 2);
      if (['<=', '>=', '==', '!=', '&&', '||', '**'].indexOf(two) >= 0) {
        toks.push({ t: 'op', v: two === '**' ? '^' : two }); i += 2; continue;
      }
      if ('+-*/%^()<>!?:,'.indexOf(c) >= 0) { toks.push({ t: 'op', v: c }); i++; continue; }
      if (c === '=') throw ExprError('表达式里比较相等要写 ==，不能写单个 =');
      if (c === '×') { toks.push({ t: 'op', v: '*' }); i++; continue; }
      if (c === '÷') { toks.push({ t: 'op', v: '/' }); i++; continue; }
      if (c === 'π') { toks.push({ t: 'id', v: 'PI' }); i++; continue; }
      throw ExprError('表达式含有不认识的字符“' + c + '”');
    }
    return toks;
  }

  // ---------- 语法（递归下降） ----------
  function parse(src) {
    if (typeof src !== 'string') src = String(src);
    if (src.length > 600) throw ExprError('表达式过长（>600 字符）');
    var toks = tokenize(src), p = 0, depth = 0;
    function peek() { return toks[p]; }
    function isOp(v) { var t = toks[p]; return t && t.t === 'op' && t.v === v; }
    function eat(v) { if (!isOp(v)) throw ExprError('表达式缺少“' + v + '”：' + src); p++; }
    function enter() { if (++depth > 60) throw ExprError('表达式嵌套太深'); }
    function ternary() {
      enter();
      var c = binary(0);
      if (isOp('?')) { p++; var a = ternary(); eat(':'); var b = ternary(); depth--; return { k: '?', c: c, a: a, b: b }; }
      depth--; return c;
    }
    var LEVELS = [['||'], ['&&'], ['==', '!='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/', '%']];
    function binary(lv) {
      if (lv >= LEVELS.length) return unary();
      var left = binary(lv + 1);
      for (;;) {
        var t = peek();
        if (t && t.t === 'op' && LEVELS[lv].indexOf(t.v) >= 0) { p++; left = { k: 'b', op: t.v, l: left, r: binary(lv + 1) }; }
        else return left;
      }
    }
    function unary() {
      if (isOp('-')) { p++; enter(); var u = { k: 'neg', x: unary() }; depth--; return u; }
      if (isOp('+')) { p++; return unary(); }
      if (isOp('!')) { p++; enter(); var u2 = { k: 'not', x: unary() }; depth--; return u2; }
      return power();
    }
    function power() {
      var base = primary();
      if (isOp('^')) { p++; enter(); var e = unary(); depth--; return { k: 'b', op: '^', l: base, r: e }; }
      return base;
    }
    function primary() {
      var t = peek();
      if (!t) throw ExprError('表达式不完整：' + src);
      if (t.t === 'num') { p++; return { k: 'n', v: t.v }; }
      if (t.t === 'id') {
        p++;
        if (isOp('(')) {
          p++;
          if (!has(FUNCS, t.v)) throw ExprError('不支持的函数 ' + t.v + '()');
          var args = [];
          if (!isOp(')')) { for (;;) { args.push(ternary()); if (isOp(',')) { p++; continue; } break; } }
          eat(')');
          return { k: 'f', name: t.v, args: args };
        }
        return { k: 'v', name: t.v };
      }
      if (isOp('(')) { p++; var e = ternary(); eat(')'); return e; }
      throw ExprError('表达式在“' + t.v + '”处有误：' + src);
    }
    var ast = ternary();
    if (p < toks.length) throw ExprError('表达式在“' + toks[p].v + '”处多余：' + src);
    return ast;
  }

  function num(x, what) {
    if (typeof x === 'boolean') return x ? 1 : 0;
    if (typeof x !== 'number') throw ExprError(what + ' 不是数值');
    return x;
  }
  function ev(node, vars) {
    switch (node.k) {
      case 'n': return node.v;
      case 'v':
        if (vars && has(vars, node.name)) return num(vars[node.name], '“' + node.name + '”');
        if (CONSTS[node.name] !== undefined) return CONSTS[node.name];
        throw ExprError('未定义的参数或变量“' + node.name + '”');
      case 'neg': return -ev(node.x, vars);
      case 'not': return ev(node.x, vars) ? 0 : 1;
      case '?': return ev(node.c, vars) ? ev(node.a, vars) : ev(node.b, vars);
      case 'f': {
        var a = node.args.map(function (x) { return ev(x, vars); });
        return num(FUNCS[node.name].apply(null, a), node.name + '()');
      }
      case 'b': {
        var op = node.op;
        if (op === '&&') { return ev(node.l, vars) ? (ev(node.r, vars) ? 1 : 0) : 0; }
        if (op === '||') { return ev(node.l, vars) ? 1 : (ev(node.r, vars) ? 1 : 0); }
        var l = ev(node.l, vars), r = ev(node.r, vars);
        switch (op) {
          case '+': return l + r; case '-': return l - r; case '*': return l * r;
          case '/': return l / r; case '%': return l % r; case '^': return Math.pow(l, r);
          case '<': return l < r ? 1 : 0; case '<=': return l <= r ? 1 : 0;
          case '>': return l > r ? 1 : 0; case '>=': return l >= r ? 1 : 0;
          case '==': return Math.abs(l - r) < 1e-9 ? 1 : 0; case '!=': return Math.abs(l - r) >= 1e-9 ? 1 : 0;
        }
      }
    }
    throw ExprError('内部错误：未知节点');
  }
  function collect(node, out) {
    if (!node) return out;
    if (node.k === 'v') out.push(node.name);
    ['x', 'c', 'a', 'b', 'l', 'r'].forEach(function (k) { if (node[k] && typeof node[k] === 'object') collect(node[k], out); });
    if (node.args) node.args.forEach(function (a) { collect(a, out); });
    return out;
  }

  var cache = Object.create(null), cacheN = 0;
  function compile(src) {
    src = String(src);
    if (cache[src]) return cache[src];
    var ast = parse(src);
    var c = { src: src, ast: ast, vars: collect(ast, []), eval: function (vars) { return ev(ast, vars); } };
    if (cacheN++ > 3000) { cache = Object.create(null); cacheN = 0; }
    cache[src] = c;
    return c;
  }
  function evaluate(src, vars) {
    if (typeof src === 'number') return src;
    if (typeof src === 'boolean') return src ? 1 : 0;
    var v = compile(src).eval(vars);
    if (!isFinite(v)) throw ExprError('表达式结果不是有限数值：' + src);
    return v;
  }

  function fmt(v, digits) {
    if (typeof v !== 'number') return String(v);
    if (!isFinite(v)) return String(v);
    if (digits != null) return v.toFixed(digits);
    var a = Math.abs(v);
    var d = a >= 100 ? 1 : a >= 1 ? 2 : 3;
    return String(parseFloat(v.toFixed(d)));
  }

  var WHOLE = /^\s*\{([^{}]+)\}\s*$/;
  var PART = /\{([^{}]+)\}/g;
  function splitFmt(inner) {
    var m = /^(.*[^|])\|(\d)\s*$/.exec(inner);
    return m ? { e: m[1], d: +m[2] } : { e: inner, d: null };
  }
  // 文本中的 {表达式} 替换为数值；{x|1} 表示保留 1 位小数
  function interpolate(str, vars) {
    return String(str).replace(PART, function (all, inner) {
      var s = splitFmt(inner);
      var name = s.e.trim();
      if (vars && has(vars, name) && typeof vars[name] === 'string') return vars[name];
      try { return fmt(evaluate(s.e, vars), s.d); } catch (e) { return '?'; }
    });
  }
  // 深度解析：字符串整体是 "{expr}" → 数值；含 {..} 的其它字符串 → 文本插值；数组/对象递归
  function resolve(val, vars, path) {
    if (typeof val === 'string') {
      var m = WHOLE.exec(val);
      if (m) {
        var name = m[1].trim();
        if (vars && has(vars, name) && typeof vars[name] === 'string') return vars[name];
        try { return evaluate(splitFmt(m[1]).e, vars); }
        catch (e) { e.message = (path ? path + '：' : '') + e.message; throw e; }
      }
      if (val.indexOf('{') >= 0) return interpolate(val, vars);
      return val;
    }
    if (Array.isArray(val)) return val.map(function (x, i) { return resolve(x, vars, path ? path + '[' + i + ']' : ''); });
    if (val && typeof val === 'object') {
      var o = {};
      for (var k in val) if (has(val, k)) o[k] = resolve(val[k], vars, path ? path + '.' + k : k);
      return o;
    }
    return val;
  }

  var api = { compile: compile, evaluate: evaluate, resolve: resolve, interpolate: interpolate, fmt: fmt, FUNCS: Object.keys(F), CONSTS: ['PI', 'E', 'true', 'false'] };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.JExpr = api;
})(typeof window !== 'undefined' ? window : this);
