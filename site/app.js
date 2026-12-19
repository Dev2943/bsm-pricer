import { $, $$, fmt, pct, slider, seg, chart, legend, setStatus, normCdf } from './kit.js';
import * as B from './bs.js';

let type = 'call';
const days = (v) => (v >= 365 ? `${(v / 365).toFixed(2)} yr` : `${v} days`);
const S = slider('S', { fmt: (v) => `$${v.toFixed(2)}`, onInput: update });
const K = slider('K', { fmt: (v) => `$${v.toFixed(2)}`, onInput: update });
const T = slider('T', { fmt: days, onInput: update });
const SIG = slider('sig', { fmt: (v) => pct(v, 1), onInput: update });
const R = slider('r', { fmt: (v) => pct(v, 2), onInput: update });
const typeSeg = seg('type', (v) => { type = v; update(); });

const inputs = () => ({ S: S.get(), K: K.get(), T: T.get() / 365, r: R.get(), sigma: SIG.get() });
const PRESETS = {
  hull: { S: 100, K: 100, T: 365, sig: 0.2, r: 0.05, type: 'call' },
  otm: { S: 100, K: 130, T: 60, sig: 0.25, r: 0.05, type: 'call' },
  deep: { S: 100, K: 60, T: 120, sig: 0.25, r: 0.05, type: 'call' },
  expiry: { S: 100, K: 101, T: 1, sig: 0.3, r: 0.05, type: 'call' },
};
$$('#presets button').forEach((b) => b.addEventListener('click', () => {
  const p = PRESETS[b.dataset.p];
  S.set(p.S); K.set(p.K); T.set(p.T); SIG.set(p.sig); R.set(p.r); type = p.type; typeSeg.set(p.type);
  update();
}));

// ───────── pricer ─────────
function priceSection(i) {
  const p = B.price(i, type);
  const intrinsic = Math.max(type === 'call' ? i.S - i.K : i.K - i.S, 0);
  const itm = type === 'call' ? B.d2(i) : -B.d2(i);
  const probItm = normCdf(itm);
  $('price-kpis').innerHTML = `
    <div><dt>${type === 'call' ? 'Call' : 'Put'} price</dt><dd>$${p.toFixed(4)}</dd><span>per share</span></div>
    <div><dt>Intrinsic value</dt><dd>$${intrinsic.toFixed(2)}</dd><span>if exercised now</span></div>
    <div><dt>Time value</dt><dd>$${Math.max(0, p - intrinsic).toFixed(2)}</dd><span>paying for possibility</span></div>
    <div><dt>Chance it ends in the money</dt><dd>${pct(probItm, 1)}</dd><span>N(${type === 'call' ? '' : '−'}d₂), risk-neutral</span></div>`;
  const lo = Math.max(1, Math.min(i.S, i.K) * 0.5), hi = Math.max(i.S, i.K) * 1.5, n = 160;
  const xs = Array.from({ length: n }, (_, k) => lo + (hi - lo) * k / (n - 1));
  chart($('value-chart'), {
    title: 'Option value against stock price',
    x: { label: 'stock price ($)', fmt: (v) => `$${fmt(v)}` }, y: { fmt: (v) => `$${fmt(v)}`, zero: true },
    series: [
      { x: xs, y: xs.map((s) => Math.max(type === 'call' ? s - i.K : i.K - s, 0)), color: 'var(--ink-3)', dash: '5 5', width: 1.5 },
      { x: xs, y: xs.map((s) => B.price({ ...i, S: s }, type)), color: 'var(--ice)', width: 2.2 },
    ],
    vlines: [{ x: i.K, label: 'strike', color: 'var(--ink-3)' }],
    marks: [{ x: i.S, y: p, color: 'var(--ice)' }],
    hover: (s) => `stock <b>$${s.toFixed(2)}</b> · option <b>$${B.price({ ...i, S: s }, type).toFixed(2)}</b>`,
  });
  $('value-legend').innerHTML = legend([['var(--ice)', 'value today'], ['var(--ink-3)', 'payoff at expiry', true]]);
  const c = B.price(i, 'call'), pp = B.price(i, 'put'), rhs = i.S - i.K * Math.exp(-i.r * i.T);
  $('parity').innerHTML = `Put-call parity: C − P = ${c.toFixed(4)} − ${pp.toFixed(4)} = ${(c - pp).toFixed(4)} &nbsp;·&nbsp; S − K·e<sup>−rT</sup> = ${rhs.toFixed(4)} &nbsp;<b>✓ equal</b>`;
  const d1 = B.d1(i), d2 = B.d2(i);
  $('formula').textContent = type === 'call'
    ? `C = S·N(d₁) − K·e^(−rT)·N(d₂)   d₁ = ${d1.toFixed(4)}   d₂ = ${d2.toFixed(4)}`
    : `P = K·e^(−rT)·N(−d₂) − S·N(−d₁)   d₁ = ${d1.toFixed(4)}   d₂ = ${d2.toFixed(4)}`;
}

// ───────── Greeks ─────────
const GREEKS = {
  delta: { name: 'Delta Δ', f: (i, t) => B.delta(i, t), dp: 4,
    say: (v) => `Stock up $1 → option ${v >= 0 ? 'gains' : 'loses'} about $${Math.abs(v).toFixed(2)}.`,
    note: 'Delta runs from 0 to 1 for a call (−1 to 0 for a put). It is also the number of shares needed to hedge one option.' },
  gamma: { name: 'Gamma Γ', f: (i) => B.gamma(i), dp: 4,
    say: (v) => `Stock up $1 → delta rises by ${v.toFixed(3)}.`,
    note: 'Gamma peaks when the option is at the money and close to expiry: that is where the hedge has to be adjusted most often. Same for calls and puts.' },
  vega: { name: 'Vega ν', f: (i) => B.vega(i), dp: 3,
    say: (v) => `Volatility up 1 point → option gains $${(v / 100).toFixed(2)}.`,
    note: 'Vega is what the implied-volatility solver divides by. Where it is tiny (deep in or out of the money), the solver becomes unstable.' },
  theta: { name: 'Theta Θ', f: (i, t) => B.theta(i, t), dp: 3,
    say: (v) => `One day passes → option ${v <= 0 ? 'loses' : 'gains'} $${Math.abs(v / 365).toFixed(3)}.`,
    note: 'Theta is the cost of waiting. Shown per year in the code; the card divides by 365 for a per-day figure.' },
  rho: { name: 'Rho ρ', f: (i, t) => B.rho(i, t), dp: 3,
    say: (v) => `Rates up 1 point → option ${v >= 0 ? 'gains' : 'loses'} $${Math.abs(v / 100).toFixed(2)}.`,
    note: 'Rho is the smallest effect for short-dated options and grows with time to expiry.' },
};
let pick = 'delta';
function greekSection(i) {
  $('greek-cards').innerHTML = Object.entries(GREEKS).map(([k, g]) => {
    const v = g.f(i, type);
    return `<button type="button" class="greek" data-g="${k}" aria-pressed="${k === pick}"><span class="g-name">${g.name}</span><span class="g-val">${v.toFixed(g.dp)}</span><span class="g-say">${g.say(v)}</span></button>`;
  }).join('');
  const g = GREEKS[pick];
  const lo = Math.max(1, Math.min(i.S, i.K) * 0.5), hi = Math.max(i.S, i.K) * 1.5, n = 160;
  const xs = Array.from({ length: n }, (_, k) => lo + (hi - lo) * k / (n - 1));
  const same = pick === 'gamma' || pick === 'vega';
  const series = same
    ? [{ x: xs, y: xs.map((s) => g.f({ ...i, S: s }, 'call')), color: 'var(--ice)', width: 2.2 }]
    : [{ x: xs, y: xs.map((s) => g.f({ ...i, S: s }, 'call')), color: 'var(--up)', width: 2 }, { x: xs, y: xs.map((s) => g.f({ ...i, S: s }, 'put')), color: 'var(--dn)', width: 2 }];
  $('greek-title').textContent = `${g.name} against stock price`;
  chart($('greek-chart'), {
    title: `${g.name} against stock price`, x: { label: 'stock price ($)', fmt: (v) => `$${fmt(v)}` }, y: { fmt: (v) => fmt(v, 2) },
    series, hlines: [{ y: 0, color: 'var(--line-2)', dash: false }], vlines: [{ x: i.K, label: 'strike' }],
    marks: [{ x: i.S, y: g.f(i, same ? 'call' : type), color: same ? 'var(--ice)' : type === 'call' ? 'var(--up)' : 'var(--dn)' }],
    hover: (s) => same ? `stock <b>$${s.toFixed(2)}</b> · ${g.name} <b>${g.f({ ...i, S: s }, 'call').toFixed(g.dp)}</b>`
      : `stock <b>$${s.toFixed(2)}</b> · call <b>${g.f({ ...i, S: s }, 'call').toFixed(g.dp)}</b> · put <b>${g.f({ ...i, S: s }, 'put').toFixed(g.dp)}</b>`,
  });
  $('greek-legend').innerHTML = same ? legend([['var(--ice)', 'call and put (identical)']]) : legend([['var(--up)', 'call'], ['var(--dn)', 'put']]);
  $('greek-note').textContent = g.note;
}
$('greek-cards').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) { pick = b.dataset.g; greekSection(inputs()); } });

// ───────── implied volatility ─────────
function solve(trap = false) {
  const i = inputs(); const m = +$('mkt').value; const out = $('iv-out');
  let n, b;
  try { n = B.ivNewton(m, i.S, i.K, i.T, i.r, type); b = B.ivBisection(m, i.S, i.K, i.T, i.r, type); }
  catch (e) { out.innerHTML = `<p class="err-msg">${e.message}</p>`; $('iv-table').innerHTML = ''; $('iv-chart').innerHTML = ''; $('iv-legend').innerHTML = ''; return; }
  let trapHtml = '';
  if (trap) {
    const n2 = B.ivNewton(m + 0.01, i.S, i.K, i.T, i.r, type);
    trapHtml = `<div class="callout warn mt">Quote <b>$${m.toFixed(2)}</b> → σ = <b>${pct(n.sigma, 2)}</b>. Quote one cent higher, <b>$${(m + 0.01).toFixed(2)}</b> → σ = <b>${pct(n2.sigma, 2)}</b>. Vega here is only ${B.vega({ ...i, sigma: n.sigma }).toFixed(3)}, so a penny moves the answer by ${((n2.sigma - n.sigma) * 100).toFixed(1)} volatility points.</div>`;
  }
  out.innerHTML = `<dl class="kpis mt"><div><dt>Implied volatility</dt><dd>${pct(n.sigma, 3)}</dd><span>Newton: ${n.steps.length} steps${n.fellBack ? ' (fell back to bisection)' : ''}</span></div><div><dt>Bisection agrees</dt><dd>${pct(b.sigma, 3)}</dd><span>${b.steps.length} steps</span></div></dl>${trapHtml}`;
  const lg = (e) => Math.max(1e-16, Math.abs(e));
  chart($('iv-chart'), {
    title: 'Pricing error per iteration', y: { log: true, min: 1e-16, max: Math.max(10, ...b.steps.map((s) => lg(s.error))) , fmt: (v) => `1e${Math.round(Math.log10(v))}` },
    x: { min: 1, max: Math.max(8, b.steps.length), label: 'iteration', fmt: (v) => fmt(v) },
    series: [
      { x: b.steps.map((_, k) => k + 1), y: b.steps.map((s) => lg(s.error)), color: 'var(--amber)', width: 1.8 },
      { type: 'dots', x: b.steps.map((_, k) => k + 1), y: b.steps.map((s) => lg(s.error)), color: 'var(--amber)', r: 2 },
      { x: n.steps.map((_, k) => k + 1), y: n.steps.map((s) => lg(s.error)), color: 'var(--ice)', width: 2.4 },
      { type: 'dots', x: n.steps.map((_, k) => k + 1), y: n.steps.map((s) => lg(s.error)), color: 'var(--ice)', r: 3.5 },
    ],
    hlines: [{ y: 1e-8, label: 'stop: error < 1e-8', color: 'var(--ink-3)' }],
  });
  $('iv-legend').innerHTML = legend([['var(--ice)', `Newton-Raphson (${n.steps.length} steps)`], ['var(--amber)', `bisection (${b.steps.length} steps)`]]);
  const rows = Math.max(n.steps.length, 6);
  let t = '<thead><tr><th>step</th><th>Newton σ</th><th>price error</th><th>bisection σ</th><th>price error</th></tr></thead><tbody>';
  for (let k = 0; k < rows; k++) {
    const a = n.steps[k], c = b.steps[k];
    t += `<tr><td>${k + 1}</td><td class="${a && k === n.steps.length - 1 ? 'hit' : ''}">${a ? pct(a.sigma, 4) : ''}</td><td>${a ? a.error.toExponential(2) : ''}</td><td>${c ? pct(c.sigma, 4) : ''}</td><td>${c ? c.error.toExponential(2) : ''}</td></tr>`;
  }
  $('iv-table').innerHTML = t + `</tbody>${b.steps.length > rows ? `<caption class="note" style="caption-side:bottom;text-align:left">…bisection continues for ${b.steps.length - rows} more steps.</caption>` : ''}`;
}
$('solve').addEventListener('click', () => solve());
$('use-model').addEventListener('click', () => { $('mkt').value = B.price(inputs(), type).toFixed(2); solve(); });
$('trap').addEventListener('click', () => {
  S.set(100); K.set(60); T.set(120); SIG.set(0.25); R.set(0.05); type = 'call'; typeSeg.set('call');
  update();
  $('mkt').value = B.price(inputs(), 'call').toFixed(2);
  solve(true);
  $('iv').scrollIntoView({ behavior: 'smooth' });
});

function update() {
  const i = inputs();
  priceSection(i);
  greekSection(i);
}

try {
  update();
  solve();
  setStatus('Pricing live in your browser · same formulas as the Python code');
} catch (e) {
  console.error(e);
  setStatus('Something went wrong loading the calculator.', false);
}
