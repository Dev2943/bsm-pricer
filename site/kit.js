// Shared helpers for the project explainer pages: DOM, formatting, maths, RNG, SVG charts.

export const $ = (id) => document.getElementById(id);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ───────── formatting ─────────
export const fmt = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '–');
export const pct = (x, d = 1) => (Number.isFinite(x) ? `${(x * 100).toFixed(d)}%` : '–');
export const usd = (x, d = 0) => (Number.isFinite(x) ? `${x < 0 ? '−' : ''}$${fmt(Math.abs(x), d)}` : '–');
export const sgn = (x, d = 2) => (Number.isFinite(x) ? `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(d)}` : '–');

// ───────── normal distribution ─────────
export const normPdf = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
// Hart (1968) double-precision algorithm as given by West (2005); absolute error ~1e-15.
export function normCdf(x) {
  const z = Math.abs(x);
  let c;
  if (z > 37) c = 0;
  else {
    const e = Math.exp(-z * z / 2);
    if (z < 7.07106781186547) {
      let n = 3.52624965998911e-2 * z + 0.700383064443688;
      n = n * z + 6.37396220353165; n = n * z + 33.912866078383; n = n * z + 112.079291497871;
      n = n * z + 221.213596169931; n = n * z + 220.206867912376;
      let d = 8.83883476483184e-2 * z + 1.75566716318264;
      d = d * z + 16.064177579207; d = d * z + 86.7807322029461; d = d * z + 296.564248779674;
      d = d * z + 637.333633378831; d = d * z + 793.826512519948; d = d * z + 440.413735824752;
      c = e * n / d;
    } else {
      let b = z + 0.65; b = z + 4 / b; b = z + 3 / b; b = z + 2 / b; b = z + 1 / b;
      c = e / b / 2.506628274631;
    }
  }
  return x > 0 ? 1 - c : c;
}
// Acklam's rational approximation, polished with one Halley step.
export function normInv(p) {
  if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425; let q, r, x;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  else if (p <= 1 - pl) { q = p - 0.5; r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  else { q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const e = normCdf(x) - p; const u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2);
  return x - u / (1 + x * u / 2);
}
// Regularised lower incomplete gamma P(a, x), for chi-square p-values.
function gammaln(x) {
  const g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x; const t = x + 5.5 - (x + 0.5) * Math.log(x + 5.5); let s = 1.000000000190015;
  for (const k of g) s += k / ++y;
  return -t + Math.log(2.5066282746310005 * s / x);
}
function gammaP(a, x) {
  if (x <= 0) return 0;
  if (x < a + 1) { let sum = 1 / a, del = sum, ap = a; for (let n = 0; n < 500; n++) { del *= x / ++ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; } return sum * Math.exp(-x + a * Math.log(x) - gammaln(a)); }
  let b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-15) break; }
  return 1 - Math.exp(-x + a * Math.log(x) - gammaln(a)) * h;
}
export const chi2Sf = (x, k) => (x <= 0 ? 1 : 1 - gammaP(k / 2, x / 2));

// ───────── seeded RNG ─────────
export function rng(seed = 1) {
  let a = seed >>> 0 || 1;
  const u = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let spare = null;
  const n = () => {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let x, y, s; do { x = 2 * u() - 1; y = 2 * u() - 1; s = x * x + y * y; } while (s >= 1 || s === 0);
    const m = Math.sqrt(-2 * Math.log(s) / s); spare = y * m; return x * m;
  };
  return { u, n };
}

// ───────── stats ─────────
export const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
export const std = (a, ddof = 1) => { const m = mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - ddof)); };
export function quantile(sorted, q) { // linear interpolation, numpy default
  const h = (sorted.length - 1) * q, lo = Math.floor(h), hi = Math.ceil(h);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

// ───────── controls ─────────
export function slider(id, { fmt: f = (v) => v, onInput } = {}) {
  const el = $(id); const out = document.querySelector(`output[for="${id}"]`);
  const paint = () => {
    const p = ((+el.value - +el.min) / (+el.max - +el.min)) * 100;
    el.style.setProperty('--p', `${p}%`);
    if (out) out.textContent = f(+el.value);
  };
  el.addEventListener('input', () => { paint(); onInput && onInput(+el.value); });
  paint();
  return { get: () => +el.value, set: (v) => { el.value = v; paint(); }, el };
}
export function seg(root, onPick) {
  const btns = $$('button', typeof root === 'string' ? $(root) : root);
  const pick = (b, fire = true) => { btns.forEach((o) => o.setAttribute('aria-pressed', String(o === b))); if (fire) onPick(b.dataset.v, b); };
  btns.forEach((b) => b.addEventListener('click', () => pick(b)));
  return { set: (v) => pick(btns.find((b) => b.dataset.v === String(v)), false) };
}
export function setStatus(text, ok = true) { const s = $('status'); if (s) { s.textContent = text; s.className = `status${ok ? '' : ' err'}`; } }

// ───────── SVG charts ─────────
function niceTicks(lo, hi, n = 5) {
  if (!(hi > lo)) { hi = lo + 1; }
  const span = hi - lo, step0 = span / n, mag = 10 ** Math.floor(Math.log10(step0)), r = step0 / mag;
  const step = (r >= 5 ? 10 : r >= 2 ? 5 : r >= 1 ? 2 : 1) * mag;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toPrecision(12));
  return out;
}
function logTicks(lo, hi) { const e0 = Math.floor(Math.log10(lo)), e1 = Math.ceil(Math.log10(hi)), step = Math.max(1, Math.ceil((e1 - e0) / 6)); const out = []; for (let e = e1; e >= e0; e -= step) { const v = 10 ** e; if (v >= lo * 0.999 && v <= hi * 1.001) out.push(v); } return out; }
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/**
 * chart(el, opts) – draws into el (re-draws on resize).
 * opts: { h, x:{min,max,log,fmt,label,ticks}, y:{...}, series:[{type:'line'|'area'|'band'|'bars'|'dots'|'step',
 *   x, y, y0, color, width, dash, opacity, r}], vlines:[{x,color,dash,label}], hlines:[{y,color,dash,label}], hover:(xv)=>html }
 */
export function chart(el, opts) {
  el._opts = opts;
  if (!el._ro) { el._ro = new ResizeObserver(() => draw(el)); el._ro.observe(el); }
  draw(el);
}
function draw(el) {
  const o = el._opts; if (!o) return;
  const W = Math.max(260, el.clientWidth || 600), H = o.h || Math.round(Math.min(340, Math.max(220, W * 0.5)));
  const pad = { l: o.padL ?? 52, r: o.padR ?? 14, t: 14, b: o.x?.label ? 42 : 28 };
  const all = (k) => o.series.flatMap((s) => [...(s[k] || []), ...(k === 'y' && s.y0 ? s.y0 : [])]).filter(Number.isFinite);
  const xs = all('x'), ys = all('y');
  let xmin = o.x?.min ?? Math.min(...xs), xmax = o.x?.max ?? Math.max(...xs);
  let ymin = o.y?.min ?? Math.min(...ys), ymax = o.y?.max ?? Math.max(...ys);
  if (o.y?.min === undefined && !o.y?.log) { const m = (ymax - ymin) * 0.06 || Math.abs(ymax) * 0.1 || 1; ymin -= m; ymax += m; if (o.y?.zero && ymin > 0) ymin = 0; }
  const xl = !!o.x?.log, yl = !!o.y?.log;
  const tx = (v) => pad.l + ((xl ? Math.log10(v) - Math.log10(xmin) : v - xmin) / (xl ? Math.log10(xmax) - Math.log10(xmin) : xmax - xmin || 1)) * (W - pad.l - pad.r);
  const ty = (v) => H - pad.b - ((yl ? Math.log10(Math.max(v, ymin)) - Math.log10(ymin) : v - ymin) / (yl ? Math.log10(ymax) - Math.log10(ymin) : ymax - ymin || 1)) * (H - pad.t - pad.b);
  const fx = o.x?.fmt || ((v) => fmt(v, Math.abs(xmax - xmin) < 5 ? 2 : 0)), fy = o.y?.fmt || ((v) => fmt(v, Math.abs(ymax - ymin) < 5 ? 2 : 0));
  const xt = o.x?.ticks || (xl ? logTicks(xmin, xmax) : niceTicks(xmin, xmax, W < 420 ? 4 : 6));
  const yt = o.y?.ticks || (yl ? logTicks(ymin, ymax) : niceTicks(ymin, ymax, 5));
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img"${o.title ? ` aria-label="${esc(o.title)}"` : ''}>`;
  for (const v of yt) if (v >= ymin && v <= ymax) s += `<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${ty(v)}" y2="${ty(v)}"/><text x="${pad.l - 6}" y="${ty(v) + 4}" text-anchor="end">${esc(fy(v))}</text>`;
  for (const v of xt) if (v >= xmin && v <= xmax) s += `<text x="${tx(v)}" y="${H - pad.b + 16}" text-anchor="middle">${esc(fx(v))}</text>`;
  s += `<line class="ax" x1="${pad.l}" x2="${W - pad.r}" y1="${H - pad.b}" y2="${H - pad.b}"/>`;
  if (o.x?.label) s += `<text class="lbl" x="${(pad.l + W - pad.r) / 2}" y="${H - 6}" text-anchor="middle">${esc(o.x.label)}</text>`;
  if (o.y?.label) s += `<text class="lbl" x="${pad.l}" y="${pad.t - 2}" text-anchor="start">${esc(o.y.label)}</text>`;
  s += `<defs><clipPath id="c${el.id}"><rect x="${pad.l}" y="${pad.t - 2}" width="${W - pad.l - pad.r}" height="${H - pad.t - pad.b + 4}"/></clipPath></defs><g clip-path="url(#c${el.id})">`;
  for (const se of o.series) {
    const col = se.color || 'var(--ice)', op = se.opacity ?? 1, n = se.x.length;
    if (se.type === 'bars') {
      const bw = se.bw ?? (n > 1 ? Math.abs(tx(se.x[1]) - tx(se.x[0])) * (se.gap ?? 0.8) : 20);
      for (let i = 0; i < n; i++) { if (!Number.isFinite(se.y[i])) continue; const y0 = ty(se.base ?? Math.max(0, ymin)), y1 = ty(se.y[i]); s += `<rect x="${tx(se.x[i]) - bw / 2}" y="${Math.min(y0, y1)}" width="${bw}" height="${Math.max(0.5, Math.abs(y1 - y0))}" fill="${Array.isArray(col) ? col[i] : col}" opacity="${op}" rx="1.5"/>`; }
      continue;
    }
    if (se.type === 'dots') { for (let i = 0; i < n; i++) if (Number.isFinite(se.y[i])) s += `<circle cx="${tx(se.x[i])}" cy="${ty(se.y[i])}" r="${se.r ?? 3}" fill="${Array.isArray(col) ? col[i] : col}" opacity="${op}"/>`; continue; }
    const pts = []; for (let i = 0; i < n; i++) if (Number.isFinite(se.y[i])) { if (se.type === 'step' && pts.length) pts.push(`${tx(se.x[i]).toFixed(1)},${pts[pts.length - 1].split(',')[1]}`); pts.push(`${tx(se.x[i]).toFixed(1)},${ty(se.y[i]).toFixed(1)}`); }
    if (se.type === 'band' || se.type === 'area') {
      const lo = se.type === 'band' ? se.y0 : se.x.map(() => se.base ?? Math.max(ymin, Math.min(0, ymax)));
      const back = []; for (let i = n - 1; i >= 0; i--) back.push(`${tx(se.x[i]).toFixed(1)},${ty(lo[i]).toFixed(1)}`);
      s += `<polygon points="${pts.join(' ')} ${back.join(' ')}" fill="${col}" opacity="${se.opacity ?? 0.18}"/>`;
      if (se.type === 'area' && se.width !== 0) s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="${se.width ?? 1.5}"/>`;
      continue;
    }
    s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="${se.width ?? 1.8}" opacity="${op}" stroke-linejoin="round"${se.dash ? ` stroke-dasharray="${se.dash}"` : ''}/>`;
  }
  s += '</g>';
  for (const v of o.vlines || []) if (v.x >= xmin && v.x <= xmax) s += `<line x1="${tx(v.x)}" x2="${tx(v.x)}" y1="${pad.t}" y2="${H - pad.b}" stroke="${v.color || 'var(--ink-3)'}" stroke-width="1.2" ${v.dash !== false ? 'stroke-dasharray="4 4"' : ''}/>${v.label ? `<text x="${tx(v.x) + (v.right ? -5 : 5)}" y="${pad.t + 10 + (v.dy || 0)}" text-anchor="${v.right ? 'end' : 'start'}" style="fill:${v.color || 'var(--ink-2)'}">${esc(v.label)}</text>` : ''}`;
  for (const v of o.hlines || []) if (v.y >= ymin && v.y <= ymax) s += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${ty(v.y)}" y2="${ty(v.y)}" stroke="${v.color || 'var(--ink-3)'}" stroke-width="1.2" ${v.dash !== false ? 'stroke-dasharray="4 4"' : ''}/>${v.label ? `<text x="${W - pad.r - 4}" y="${ty(v.y) - 5}" text-anchor="end" style="fill:${v.color || 'var(--ink-2)'}">${esc(v.label)}</text>` : ''}`;
  for (const m of o.marks || []) s += `<circle cx="${tx(m.x)}" cy="${ty(m.y)}" r="${m.r || 5}" fill="${m.color || 'var(--ink)'}" stroke="var(--field)" stroke-width="2"/>${m.label ? `<text x="${tx(m.x) + 9}" y="${ty(m.y) - 8}" style="fill:${m.color || 'var(--ink)'}">${esc(m.label)}</text>` : ''}`;
  s += `<line class="guide" x1="0" x2="0" y1="${pad.t}" y2="${H - pad.b}" stroke="var(--ink-3)" stroke-width="1" opacity="0"/></svg>`;
  el.innerHTML = s + (o.hover ? '<div class="tip" hidden></div>' : '');
  if (o.hover) {
    const svg = el.querySelector('svg'), tip = el.querySelector('.tip'), guide = el.querySelector('.guide');
    const inv = (px) => (xl ? 10 ** (Math.log10(xmin) + ((px - pad.l) / (W - pad.l - pad.r)) * (Math.log10(xmax) - Math.log10(xmin))) : xmin + ((px - pad.l) / (W - pad.l - pad.r)) * (xmax - xmin));
    const move = (ev) => {
      const r = svg.getBoundingClientRect(), px = ((ev.clientX - r.left) / r.width) * W;
      if (px < pad.l || px > W - pad.r) { tip.hidden = true; guide.setAttribute('opacity', 0); return; }
      const res = o.hover(inv(px)); if (!res) return;
      const gx = res.x !== undefined ? tx(res.x) : px;
      guide.setAttribute('x1', gx); guide.setAttribute('x2', gx); guide.setAttribute('opacity', 0.6);
      tip.innerHTML = res.html ?? res; tip.hidden = false;
      tip.style.left = `${Math.min(Math.max((gx / W) * r.width, 70), r.width - 70)}px`; tip.style.top = `${(pad.t / H) * r.height + 4}px`;
    };
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerleave', () => { tip.hidden = true; guide.setAttribute('opacity', 0); });
  }
}
export const legend = (items) => `<div class="legend">${items.map(([c, t, dash]) => `<span><i class="${dash ? 'dash' : ''}" style="${dash ? `border-color:${c}` : `background:${c}`}"></i>${t}</span>`).join('')}</div>`;

// Diverging colour for heatmaps: v in [-1, 1]
export function heat(v) {
  const t = Math.max(-1, Math.min(1, v));
  return t >= 0 ? `rgba(88,214,141,${0.08 + 0.5 * t})` : `rgba(255,107,107,${0.08 + 0.5 * -t})`;
}
