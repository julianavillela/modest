'use strict';
/* =====================================================================
   NÚCLEO COMPARTILHADO DO SITE MODEST
   Formatação, gerador congruencial, distribuições, estatística (normal e t)
   e componentes de interface usados por todas as páginas.
   ===================================================================== */

/* ---------- Formatação (pt-BR) ---------- */
let DEC = 2;
const _nf = {};
function fmt(x, d = DEC) {
  if (x == null || Number.isNaN(x)) return '—';
  if (x === Infinity) return '∞';
  if (x === -Infinity) return '−∞';
  if (!_nf[d]) _nf[d] = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
  return _nf[d].format(x);
}
const fmtU = u => (u == null || Number.isNaN(u) ? '—' : fmt(u, 4));
const fmtP = x => (x == null || Number.isNaN(x) ? '—' : fmt(100 * x, 1) + '%');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function parseNum(s) {
  if (typeof s === 'number') return s;
  if (s == null) return NaN;
  s = String(s).trim().replace(/\s/g, '');
  if (s === '') return NaN;
  if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '');
  return Number(s.replace(',', '.'));
}
// número no formato do Excel em português (vírgula decimal)
const xl = x => String(+(+x).toFixed(6)).replace('.', ',');

/* ---------- Gerador congruencial linear: X(n+1) = (a·X(n) + c) mod m ---------- */
class LCG {
  constructor(a, c, m, seed) {
    this.a = a; this.c = c; this.m = m;
    this.x = ((seed % m) + m) % m;
    this.big = a * (m - 1) + c > Number.MAX_SAFE_INTEGER;
    if (this.big) { this.A = BigInt(a); this.C = BigInt(c); this.M = BigInt(m); this.X = BigInt(this.x); }
  }
  next() {
    if (this.big) { this.X = (this.A * this.X + this.C) % this.M; this.x = Number(this.X); }
    else this.x = (this.a * this.x + this.c) % this.m;
    return this.x / this.m;
  }
}
function mix32(h) {
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  return h >>> 0;
}
// semente do fluxo j na replicação rep (o fluxo 0 da replicação 0 usa a própria semente)
function streamSeed(base, rep, j, m) {
  if (rep === 0 && j === 0) return base;
  let h = mix32((base >>> 0) ^ 0x9e3779b9);
  h = mix32((h + Math.imul(rep + 1, 0x85ebca6b)) >>> 0);
  h = mix32((h + Math.imul(j + 1, 0xc2b2ae35)) >>> 0);
  return 1 + (h % Math.max(1, m - 1));
}
class GenStream {
  constructor(g) { this.g = g; this.seed = g.x; this.count = 0; this.fallback = 0; this.listLen = 0; }
  next() { this.count++; return this.g.next(); }
}
class ListStream {
  constructor(list, g) { this.list = list; this.g = g; this.seed = g.x; this.count = 0; this.fallback = 0; this.listLen = list.length; }
  next() { const i = this.count++; if (i < this.list.length) return this.list[i]; this.fallback++; return this.g.next(); }
}
// Lista manual de U: aceita 0,2345 / 0.2345 / dígitos de tabela (23 → 0,23)
function parseUList(text) {
  const out = [], bad = [];
  for (const tok of String(text || '').split(/[\s;]+/).filter(Boolean)) {
    const t = tok.replace(/,$/, '');
    if (/^\d+$/.test(t)) { out.push(Number(t) / 10 ** t.length); continue; }
    const v = parseNum(t);
    if (v >= 0 && v < 1) out.push(v); else bad.push(tok);
  }
  return { list: out, bad };
}
function parseValues(text) {
  return String(text || '').split(/[\s;]+/).filter(Boolean).map(t => parseNum(t.replace(/,$/, '')));
}
function validateRng(r, errs) {
  const a = Math.round(parseNum(r.a)), c = Math.round(parseNum(r.c)), m = Math.round(parseNum(r.m)), seed = Math.round(parseNum(r.seed));
  if (!(m > 1 && m <= 2 ** 48)) errs.push('Gerador: o módulo m precisa ser um inteiro entre 2 e 2⁴⁸.');
  if (!(a > 0 && a < m)) errs.push('Gerador: o multiplicador a precisa ficar entre 1 e m − 1.');
  if (!(c >= 0 && c < m)) errs.push('Gerador: o incremento c precisa ficar entre 0 e m − 1.');
  if (!(seed >= 0)) errs.push('Gerador: a semente X₀ precisa ser um inteiro ≥ 0.');
  if (c === 0 && m > 1 && seed % m === 0) errs.push('Gerador: com c = 0 a semente não pode ser 0 (ou múltiplo de m), senão só sai zero.');
  return { a, c, m, seed };
}
function randomSeed(r) {
  const m = Math.round(parseNum(r.m)) || 2147483647;
  return String(1 + Math.floor(Math.random() * (Math.min(m, 2 ** 31) - 2)));
}

/* ---------- Normal inversa (Acklam) e t de Student ---------- */
function invNorm(p) {
  p = Math.min(Math.max(p, 1e-12), 1 - 1e-12);
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const pl = 0.02425;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
function lgamma(x) {
  const g = 7, c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1; let s = c[0]; const t = x + g + 0.5;
  for (let i = 1; i < 9; i++) s += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s);
}
function betacf(a, b, x) {
  const FP = 1e-300; let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
  if (Math.abs(d) < FP) d = FP; d = 1 / d; let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m; let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
    d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d; h *= d * c;
    aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
    d = 1 + aa * d; if (Math.abs(d) < FP) d = FP; c = 1 + aa / c; if (Math.abs(c) < FP) c = FP; d = 1 / d;
    const del = d * c; h *= del; if (Math.abs(del - 1) < 3e-14) break;
  }
  return h;
}
function ibeta(a, b, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
}
function tcdf(t, v) { const p = 0.5 * ibeta(v / 2, 0.5, v / (v + t * t)); return t > 0 ? 1 - p : p; }
function tinv(p, v) { let lo = 0, hi = 1000; for (let i = 0; i < 80; i++) { const mid = (lo + hi) / 2; if (tcdf(mid, v) < p) lo = mid; else hi = mid; } return (lo + hi) / 2; }

/* ---------- Distribuições (método da transformada inversa) ---------- */
const DIST = {
  exp:   { label: 'Exponencial', fields: [['mean', 'Média']] },
  unif:  { label: 'Uniforme', fields: [['a', 'Mínimo (a)'], ['b', 'Máximo (b)']] },
  norm:  { label: 'Normal', fields: [['mu', 'Média (μ)'], ['sigma', 'Desvio-padrão (σ)']] },
  tri:   { label: 'Triangular', fields: [['a', 'Mínimo'], ['m', 'Moda'], ['b', 'Máximo']] },
  const: { label: 'Constante', fields: [['v', 'Valor']] },
  disc:  { label: 'Discreta (tabela de probabilidades)', fields: [] },
  seq:   { label: 'Valores informados (lista)', fields: [] },
};
// opts.neg = true permite valores negativos (Monte Carlo); sem ele, tempos ≥ 0 (filas)
function compileDist(d, where, errs, opts = {}) {
  const P = k => parseNum(d.p[k]);
  const bad = msg => errs.push(`${where}: ${msg}`);
  const neg = !!opts.neg;
  switch (d.type) {
    case 'exp': {
      const m = P('mean');
      if (!(m > 0)) bad('a média da exponencial precisa ser maior que zero.');
      return { type: 'exp', needsU: true, mean: m, var: m * m, f: u => -m * Math.log(1 - u), short: `Exponencial(média ${fmt(m)})`,
        formula: `x = −${fmt(m)} · ln(1 − U)`, excel: `=-${xl(m)}*LN(1-ALEATÓRIO())` };
    }
    case 'unif': {
      const a = P('a'), b = P('b');
      if (!((neg || a >= 0) && b > a)) bad(neg ? 'na uniforme, o mínimo precisa ser menor que o máximo.' : 'na uniforme, use 0 ≤ mínimo < máximo.');
      return { type: 'unif', needsU: true, mean: (a + b) / 2, var: (b - a) ** 2 / 12, f: u => a + (b - a) * u, short: `Uniforme(${fmt(a)}; ${fmt(b)})`,
        formula: `x = ${fmt(a)} + (${fmt(b)} − ${fmt(a)}) · U`, excel: `=${xl(a)}+(${xl(b)}-${xl(a)})*ALEATÓRIO()` };
    }
    case 'norm': {
      const mu = P('mu'), s = P('sigma');
      if (!(neg ? Number.isFinite(mu) : mu > 0)) bad(neg ? 'informe a média da normal.' : 'a média da normal precisa ser maior que zero.');
      if (!(s >= 0)) bad('o desvio-padrão não pode ser negativo.');
      return { type: 'norm', needsU: true, mean: mu, var: s * s,
        f: neg ? u => mu + s * invNorm(u) : u => Math.max(0, mu + s * invNorm(u)), short: `Normal(${fmt(mu)}; ${fmt(s)})`,
        formula: neg ? `x = ${fmt(mu)} + ${fmt(s)} · Φ⁻¹(U)` : `x = máx(0; ${fmt(mu)} + ${fmt(s)} · Φ⁻¹(U))`,
        excel: neg ? `=INV.NORM.N(ALEATÓRIO();${xl(mu)};${xl(s)})` : `=MÁXIMO(0;INV.NORM.N(ALEATÓRIO();${xl(mu)};${xl(s)}))` };
    }
    case 'tri': {
      const a = P('a'), m = P('m'), b = P('b');
      if (!((neg || a >= 0) && a <= m && m <= b && b > a)) bad('na triangular, use mínimo ≤ moda ≤ máximo, com mínimo < máximo' + (neg ? '.' : ' e mínimo ≥ 0.'));
      const F = (m - a) / (b - a);
      return { type: 'tri', needsU: true, mean: (a + m + b) / 3, var: (a * a + m * m + b * b - a * m - a * b - m * b) / 18,
        f: u => (u < F ? a + Math.sqrt(u * (b - a) * (m - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - m))),
        short: `Triangular(${fmt(a)}; ${fmt(m)}; ${fmt(b)})`,
        formula: `x = a + √(U(b−a)(m−a)) se U < ${fmt(F, 4)}; senão x = b − √((1−U)(b−a)(b−m))`,
        excel: `=SE(U<${xl(F)};${xl(a)}+RAIZ(U*${xl((b - a) * (m - a))});${xl(b)}-RAIZ((1-U)*${xl((b - a) * (b - m))}))` };
    }
    case 'const': {
      const v = P('v');
      if (!(neg ? Number.isFinite(v) : v >= 0)) bad(neg ? 'informe o valor.' : 'o valor constante não pode ser negativo.');
      return { type: 'const', needsU: false, mean: v, var: 0, f: () => v, short: `Constante(${fmt(v)})`, formula: `x = ${fmt(v)} (não usa número aleatório)`, excel: `=${xl(v)}` };
    }
    case 'disc': {
      const rows = (d.rows || []).map(r => ({ v: parseNum(r.v), w: parseNum(r.p) })).filter(r => !(Number.isNaN(r.v) && Number.isNaN(r.w)));
      if (!rows.length) bad('a tabela está vazia.');
      if (rows.some(r => !(neg ? Number.isFinite(r.v) : r.v >= 0))) bad(neg ? 'todo valor da tabela precisa ser um número.' : 'todo valor da tabela precisa ser um número ≥ 0.');
      if (rows.some(r => !(r.w >= 0))) bad('as probabilidades (ou frequências) precisam ser números ≥ 0.');
      const tot = rows.reduce((s, r) => s + (r.w || 0), 0);
      if (rows.length && !(tot > 0)) bad('a soma das probabilidades precisa ser maior que zero.');
      let cum = 0;
      const tab = rows.map(r => { const lo = cum; cum += r.w / tot; return { v: r.v, p: r.w / tot, lo, hi: cum }; });
      if (tab.length) tab[tab.length - 1].hi = 1;
      const mean = tab.reduce((s, r) => s + r.v * r.p, 0);
      const vr = tab.reduce((s, r) => s + r.v * r.v * r.p, 0) - mean * mean;
      return { type: 'disc', needsU: true, mean, var: vr, tab, total: tot, normalized: Math.abs(tot - 1) > 1e-9,
        f: u => { for (const r of tab) if (u < r.hi) return r.v; return tab[tab.length - 1].v; },
        short: `Discreta (${tab.length} valores)`, formula: 'x = valor cuja faixa acumulada contém U',
        excel: '=PROCV(ALEATÓRIO();tabela_acumulada;2;VERDADEIRO)' };
    }
    case 'seq': {
      const vals = parseValues(d.list);
      if (!vals.length) bad('informe pelo menos um valor na lista.');
      if (vals.some(v => !(v >= 0))) bad('a lista tem valores inválidos ou negativos.');
      const mean = vals.reduce((s, v) => s + v, 0) / (vals.length || 1);
      const vr = vals.reduce((s, v) => s + (v - mean) ** 2, 0) / (vals.length || 1);
      const o = { type: 'seq', needsU: false, mean, var: vr, vals, used: 0,
        f: () => { const v = vals[o.used % vals.length]; o.used++; return v; },
        short: `Lista (${vals.length} valores)`, formula: 'usa os valores na ordem digitada (recomeça do início se acabar)', excel: 'valores digitados numa coluna' };
      return o;
    }
  }
  bad('distribuição desconhecida.');
  return { type: '?', needsU: false, mean: NaN, var: NaN, f: () => 0, short: '?' };
}
// cria a configuração de uma distribuição (todos os parâmetros guardados como texto)
function D(type, p = {}, extra = {}) {
  return Object.assign({ type, p: Object.assign({ mean: '5', a: '2', b: '8', mu: '5', sigma: '1', m: '5', v: '5' }, p),
    rows: [{ v: '1', p: '0,3' }, { v: '2', p: '0,5' }, { v: '3', p: '0,2' }], list: '' }, extra);
}

/* ---------- Componentes de interface ---------- */
const $ = (s, r = document) => r.querySelector(s);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat(Infinity)) { if (k == null || k === false) continue; e.append(k.nodeType ? k : String(k)); }
  return e;
}
const SC = k => `var(--c${(k % 6) + 1})`;
const IN_FRAME = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const PREFS = (() => { try { return Object.assign({ comma: true }, JSON.parse(localStorage.getItem('modest-prefs') || '{}')); } catch (e) { return { comma: true }; } })();
function savePrefs() { try { localStorage.setItem('modest-prefs', JSON.stringify(PREFS)); } catch (e) { /* sem armazenamento */ } }

function txt(id, label, value, onInput, opts = {}) {
  const inp = h('input', { type: 'text', id, value: value ?? '', class: opts.num ? 'num' : null, inputmode: opts.num ? 'decimal' : null, placeholder: opts.ph || null, autocomplete: 'off' });
  inp.addEventListener('input', () => onInput(inp.value));
  if (opts.onchange) inp.addEventListener('change', opts.onchange);
  return h('label', { class: 'field', for: id }, h('span', null, label), inp);
}

/* Editor de distribuição: tipo, parâmetros, tabela discreta, resumo com a fórmula */
function distInfo(d, opts) {
  const errs = []; const cd = compileDist(d, '', errs, opts);
  if (errs.length) return h('div', { class: 'info' }, 'Complete os parâmetros.');
  const box = h('div', { class: 'info' }, `média = ${fmt(cd.mean)} · ${cd.formula}`);
  if (cd.type === 'disc') {
    const t = h('table', { class: 'faixas' }, h('tr', null, h('th', null, 'Valor'), h('th', null, 'Prob.'), h('th', null, 'Acumulada'), h('th', null, 'Faixa de U')),
      cd.tab.map(r => h('tr', null, h('td', null, fmt(r.v)), h('td', null, fmt(r.p, 4)), h('td', null, fmt(r.hi, 4)), h('td', null, `${fmt(r.lo, 2)} ≤ U < ${fmt(r.hi, 2)}`))));
    return h('div', { class: 'info' }, box,
      cd.normalized ? h('div', null, `As frequências somam ${fmt(cd.total)}; foram convertidas em probabilidades.`) : null,
      h('details', null, h('summary', null, 'Ver faixas de números aleatórios'), t));
  }
  return box;
}
function distEditor(d, idp, onChange, opts = {}) {
  const types = opts.types || Object.keys(DIST);
  const wrap = h('div', { class: 'dist' });
  const info = h('div');
  const refresh = () => { info.replaceChildren(distInfo(d, opts)); };
  const sel = h('select', { id: idp + '-type', 'aria-label': 'Distribuição' }, types.map(k => h('option', { value: k, selected: d.type === k }, DIST[k].label)));
  sel.addEventListener('change', () => { d.type = sel.value; wrap.replaceWith(distEditor(d, idp, onChange, opts)); onChange(); });
  wrap.append(sel);
  const fields = DIST[d.type].fields;
  if (fields.length) {
    wrap.append(h('div', { class: fields.length === 3 ? 'grid3' : 'grid2' },
      fields.map(([key, label]) => txt(`${idp}-${key}`, label, d.p[key], v => { d.p[key] = v; refresh(); onChange(); }, { num: true }))));
  }
  if (d.type === 'disc') {
    const redraw = () => { wrap.replaceWith(distEditor(d, idp, onChange, opts)); onChange(); };
    const tb = h('table', { class: 'disc-tab' }, h('tr', null, h('th', null, 'Valor'), h('th', null, 'Prob. ou freq.'), h('th', null, '')),
      d.rows.map((r, i) => h('tr', null,
        h('td', null, h('input', { type: 'text', class: 'num', id: `${idp}-v${i}`, value: r.v, 'aria-label': `Valor ${i + 1}`, oninput: e => { r.v = e.target.value; refresh(); onChange(); } })),
        h('td', null, h('input', { type: 'text', class: 'num', id: `${idp}-p${i}`, value: r.p, 'aria-label': `Probabilidade ${i + 1}`, oninput: e => { r.p = e.target.value; refresh(); onChange(); } })),
        h('td', null, h('button', { class: 'btn icon small', type: 'button', title: 'Remover linha', 'aria-label': 'Remover linha', onclick: () => { d.rows.splice(i, 1); redraw(); } }, '×')))));
    wrap.append(tb, h('div', { class: 'row' },
      h('button', { class: 'btn small', type: 'button', onclick: () => { d.rows.push({ v: '', p: '' }); redraw(); } }, '+ linha'),
      h('span', { class: 'hint' }, 'Pode usar frequências observadas; o simulador normaliza.')));
  }
  if (d.type === 'seq') {
    const ta = h('textarea', { id: idp + '-list', placeholder: 'Ex.: 2 5 1 3 4 (separe por espaço, ; ou quebra de linha)', 'aria-label': 'Valores' });
    ta.value = d.list || '';
    ta.addEventListener('input', () => { d.list = ta.value; refresh(); onChange(); });
    wrap.append(ta, h('p', { class: 'hint' }, 'Útil quando o enunciado já dá os tempos. Não usa números aleatórios.'));
  }
  refresh(); wrap.append(info);
  return wrap;
}

/* Painel do gerador de números aleatórios.
   labels: um rótulo por fluxo (usados no modo "lista do enunciado", guardados em r.lists[i]). */
const RNG_PRESETS = {
  minstd: { label: 'MINSTD (Park e Miller)', a: '16807', c: '0', m: '2147483647' },
  nr: { label: 'Numerical Recipes', a: '1664525', c: '1013904223', m: '4294967296' },
  randu: { label: 'RANDU (exemplo de gerador ruim)', a: '65539', c: '0', m: '2147483648' },
  aula: { label: 'Pequeno, para fazer à mão', a: '21', c: '7', m: '100' },
};
function rngPanel(r, labels, onChange, onRerender, note) {
  if (!Array.isArray(r.lists)) r.lists = [];
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Origem dos números aleatórios' },
    h('button', { type: 'button', 'aria-pressed': r.mode === 'lcg', onclick: () => { r.mode = 'lcg'; onRerender(); } }, 'Gerador'),
    h('button', { type: 'button', 'aria-pressed': r.mode === 'manual', onclick: () => { r.mode = 'manual'; onRerender(); } }, 'Lista do enunciado'));
  const genSel = h('select', { id: 'rng-preset', 'aria-label': 'Parâmetros conhecidos' }, h('option', { value: '' }, 'Parâmetros conhecidos…'),
    Object.entries(RNG_PRESETS).map(([k, p]) => h('option', { value: k }, p.label)));
  genSel.addEventListener('change', () => { const p = RNG_PRESETS[genSel.value]; if (!p) return; Object.assign(r, { a: p.a, c: p.c, m: p.m }); onRerender(); });
  const box = h('div', { class: 'panel' }, h('h2', null, 'Números aleatórios'), seg);
  box.append(h('div', { class: 'formula' }, 'Xₙ₊₁ = (a·Xₙ + c) mod m     U = Xₙ₊₁ / m'),
    h('div', { class: 'grid4' },
      txt('rng-a', 'a', r.a, v => { r.a = v; onChange(); }, { num: true }),
      txt('rng-c', 'c', r.c, v => { r.c = v; onChange(); }, { num: true }),
      txt('rng-m', 'm', r.m, v => { r.m = v; onChange(); }, { num: true }),
      txt('rng-seed', 'Semente X₀', r.seed, v => { r.seed = v; onChange(); }, { num: true })),
    h('div', { class: 'row' }, genSel,
      h('button', { class: 'btn', type: 'button', onclick: () => { r.seed = randomSeed(r); onRerender(); } }, 'Sortear semente')),
    note ? h('p', { class: 'hint' }, note) : null);
  if (r.mode === 'manual') {
    box.append(h('p', { class: 'hint' }, 'Cole os números do enunciado, na ordem. Aceita 0,2345, 0.2345 ou dígitos de tabela (23 vira 0,23). Se a lista acabar, o gerador completa e um aviso aparece acima dos resultados.'));
    labels.forEach((label, i) => {
      const id = `rng-l${i}`;
      const ta = h('textarea', { id, 'aria-label': label, placeholder: 'Ex.: 0,23 0,71 0,05 …' }); ta.value = r.lists[i] || '';
      ta.addEventListener('input', () => { r.lists[i] = ta.value; onChange(); });
      box.append(h('label', { class: 'field', for: id }, h('span', null, label), ta));
    });
  }
  return box;
}

/* ---------- Exportação para o Excel ---------- */
function cellOut(v) {
  if (v == null || (typeof v === 'number' && Number.isNaN(v))) return '';
  if (typeof v === 'number') { const s = String(+v.toFixed(6)); return PREFS.comma ? s.replace('.', ',') : s; }
  return String(v).replace(/[\t\n\r]+/g, ' ');
}
function toTSV(head, rows) { return [head, ...rows].map(r => r.map(cellOut).join('\t')).join('\r\n'); }
function toCSV(head, rows) {
  const sep = PREFS.comma ? ';' : ',';
  return '﻿' + [head, ...rows].map(r => r.map(v => { const s = cellOut(v); return typeof v !== 'number' && /[";,\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(sep)).join('\r\n');
}
function fallbackCopy(text, msg, n) {
  const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0' }); ta.value = text; document.body.append(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  msg.textContent = ok ? `Copiado: ${n} linhas. Cole no Excel com Ctrl+V.` : 'Não foi possível copiar automaticamente neste navegador.';
}
/* Arquivo .xlsx de verdade, montado aqui mesmo (zip sem compressão), sem bibliotecas externas */
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipStore(files) {
  const enc = new TextEncoder(), local = [], central = []; let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, 0, true); lh.setUint16(12, 33, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true);
    lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    local.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true); ch.setUint16(12, 0, true); ch.setUint16(14, 33, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint32(42, off, true);
    central.push(new Uint8Array(ch.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  return new Blob([...local, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const xmlEsc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const colName = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
function makeXlsx(head, rows, sheetName = 'Dados') {
  const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const cell = (v, r, c, s) => {
    const ref = colName(c) + r;
    if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return '';
    if (typeof v === 'number') return `<c r="${ref}"${s ? ` s="${s}"` : ''}><v>${+v.toFixed(8)}</v></c>`;
    return `<c r="${ref}" t="inlineStr"${s ? ` s="${s}"` : ''}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`;
  };
  let sd = `<row r="1">${head.map((v, c) => cell(String(v), 1, c, 1)).join('')}</row>`;
  rows.forEach((row, i) => { sd += `<row r="${i + 2}">${row.map((v, c) => cell(v, i + 2, c, 0)).join('')}</row>`; });
  const width = Math.min(40, Math.max(10, ...head.map(x => String(x).length + 2)));
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${NS}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${Math.max(1, head.length)}" width="${width}" customWidth="1"/></cols><sheetData>${sd}</sheetData></worksheet>`;
  const name = xmlEsc(String(sheetName).replace(/[\[\]:*?/\\]/g, ' ').slice(0, 31) || 'Dados');
  return zipStore([
    { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
    { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
    { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${NS}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
    { name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${NS}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>` },
    { name: 'xl/worksheets/sheet1.xml', data: sheet },
  ]);
}
// Botão "Exportar para o Excel": baixa um .xlsx. Dentro do visualizador do Claude o download é bloqueado,
// então ali a tabela é copiada para colar no Excel.
function exportBar(getData, filename, sheetName) {
  const msg = h('span', { class: 'note', role: 'status' });
  const btn = h('button', { class: 'btn small', type: 'button', onclick: async () => {
    const { head, rows } = getData();
    if (IN_FRAME) {
      const text = toTSV(head, rows);
      try { await navigator.clipboard.writeText(text); msg.textContent = `Este visualizador não permite downloads: a tabela (${rows.length} linhas) foi copiada. Cole no Excel com Ctrl+V.`; }
      catch (e) { fallbackCopy(text, msg, rows.length); }
      return;
    }
    const url = URL.createObjectURL(makeXlsx(head, rows, sheetName || filename.replace(/\.xlsx$/, '')));
    const a = h('a', { href: url, download: filename });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    msg.textContent = `Arquivo ${filename} baixado (${rows.length} linhas).`;
  } }, 'Exportar para o Excel');
  return h('div', { class: 'row', style: 'align-items:center' }, btn, msg);
}

/* ---------- Abas ---------- */
// tabs: [[id, rótulo]], render(id, painel) chamado ao abrir uma aba "suja"
function makeTabs(tabs, storeKey, render) {
  const T = $('#tabs'), P = $('#panels'), dirty = new Set(tabs.map(t => t[0]));
  let active = tabs[0][0];
  try { const t = localStorage.getItem(storeKey); if (t && tabs.some(x => x[0] === t)) active = t; } catch (e) { /* ignora */ }
  T.replaceChildren(); P.replaceChildren();
  for (const [id, label] of tabs) {
    T.append(h('button', { class: 'tab', role: 'tab', id: `tab-${id}`, 'aria-selected': id === active, 'aria-controls': `panel-${id}`, onclick: () => api.select(id) }, label));
    P.append(h('div', { class: 'tabpanel', role: 'tabpanel', id: `panel-${id}`, 'aria-labelledby': `tab-${id}`, hidden: id !== active }));
  }
  const api = {
    get active() { return active; },
    select(id) {
      active = id;
      for (const [t] of tabs) { $(`#tab-${t}`).setAttribute('aria-selected', t === id); $(`#panel-${t}`).hidden = t !== id; }
      try { localStorage.setItem(storeKey, id); } catch (e) { /* ignora */ }
      api.refresh();
    },
    invalidate(ids) { (ids || tabs.map(t => t[0])).forEach(t => dirty.add(t)); api.refresh(); },
    refresh() { if (!dirty.has(active)) return; if (render(active, $(`#panel-${active}`)) !== false) dirty.delete(active); },
  };
  return api;
}

/* ---------- Exemplos com enunciado, explicações e gabarito ---------- */
if (PREFS.guide === undefined) PREFS.guide = true;
const brl = x => (x < 0 ? '−R$ ' + fmt(-x, 2) : 'R$ ' + fmt(x, 2));
function miniTable(head, rows) {
  return `<div class="mini-wrap"><table class="mini"><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
// procura uma nota pelo nome, sem diferenciar maiúsculas
function noteFor(map, name) {
  if (!map) return null;
  const k = String(name || '').trim().toLowerCase();
  const hit = Object.entries(map).find(([n]) => n.toLowerCase() === k);
  return hit ? hit[1] : null;
}
// caixa "No exemplo: …" (some quando o usuário desliga as explicações)
function guide(html, label = 'No exemplo') {
  if (!PREFS.guide || !html) return null;
  return h('div', { class: 'guide' }, h('span', { class: 'lbl' }, label), h('div', { html }));
}
function guideList(map, names) {
  if (!map) return null;
  const items = names.map(n => [n, noteFor(map, n)]).filter(([, t]) => t);
  if (!items.length) return null;
  return guide(`<ul>${items.map(([n, t]) => `<li><b class="nm">${esc(n)}</b>: ${t}</li>`).join('')}</ul>`);
}
function guideToggle(onToggle) {
  return h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'guide-on', checked: PREFS.guide, onchange: e => { PREFS.guide = e.target.checked; savePrefs(); onToggle(); } }), 'Mostrar enunciado e explicações');
}
// seletor: "Modelo em branco" primeiro, depois os exemplos prontos agrupados
function presetSelect(presets, current, onPick) {
  const ex = Object.entries(presets).filter(([k]) => k !== 'livre');
  const sel = h('select', { id: 'preset', class: 'ex-sel', 'aria-label': 'Modelo' },
    presets.livre ? h('option', { value: 'livre', selected: current === 'livre' }, presets.livre.label) : null,
    h('optgroup', { label: 'Exemplos prontos' }, ex.map(([k, p]) => h('option', { value: k, selected: k === current }, p.label))));
  sel.addEventListener('change', () => onPick(sel.value));
  return sel;
}
// enunciado do exemplo, logo abaixo do seletor (só quando o exemplo tem enunciado)
function enunciadoBox(preset) {
  if (!preset || !preset.enunciado || !PREFS.guide) return null;
  return h('details', { class: 'enunciado', open: true },
    h('summary', null, h('span', null, h('span', { class: 'eyebrow', style: 'display:block' }, 'Enunciado'), h('span', { class: 'ttl' }, preset.titulo || preset.label)), h('span', { class: 'tog' }, 'mostrar / ocultar')),
    h('div', { class: 'body', html: preset.enunciado + '<p class="note">Abaixo, cada parte do modelo explica de onde veio no enunciado. A resolução de cada item está na aba Resumo.</p>' }));
}
// primeiro bloco da coluna do modelo: seletor + (se houver) enunciado
function modelHeader(presets, current, onPick, onToggle) {
  const PR = presets[current] || {}, hasEx = !!PR.enunciado;
  return [
    h('div', { class: 'panel' }, h('h2', null, 'Modelo'),
      presetSelect(presets, current, onPick),
      hasEx ? guideToggle(onToggle) : null,
      h('p', { class: 'hint' }, current === 'livre'
        ? 'Monte o seu exercício nas seções abaixo, ou escolha um exemplo pronto: cada um traz enunciado, explicação de cada parte e resolução.'
        : 'Para um exercício novo, parta deste exemplo e troque os números, ou volte ao modelo em branco.')),
    enunciadoBox(PR),
  ];
}
function gabaritoCard(preset, makeCtx) {
  if (!preset || !preset.gabarito || !PREFS.guide) return null;
  let html;
  try { html = preset.gabarito(makeCtx()); }
  catch (e) { html = '<p class="note">A resolução usa os nomes do exemplo original, e alguns foram alterados ou removidos. Escolha o exemplo de novo para ver a resolução.</p>'; }
  return h('div', { class: 'card gabarito' },
    h('h4', null, 'Resolução do exemplo', h('span', { class: 'pill warn' }, 'gabarito')),
    h('div', { html }),
    h('p', { class: 'note' }, 'Os valores simulados mudam um pouco com a semente e com o número de repetições. Quando existe valor exato, ele aparece para comparação.'));
}
// Φ(x): distribuição normal padrão acumulada
function normCdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp(-x * x / 2);
  const p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x >= 0 ? 1 - p : p;
}
