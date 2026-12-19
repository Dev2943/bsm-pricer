// Port of black_scholes.py, greeks.py and implied_vol.py (same formulas, same stopping rules).
import { normCdf as N, normPdf as phi } from './kit.js';

export const d1 = ({ S, K, T, r, sigma }) => (Math.log(S / K) + (r + sigma * sigma / 2) * T) / (sigma * Math.sqrt(T));
export const d2 = (i) => d1(i) - i.sigma * Math.sqrt(i.T);

export function price(i, type) {
  const a = d1(i), b = d2(i), disc = Math.exp(-i.r * i.T);
  return type === 'call' ? i.S * N(a) - i.K * disc * N(b) : i.K * disc * N(-b) - i.S * N(-a);
}
export const delta = (i, type) => (type === 'call' ? N(d1(i)) : N(d1(i)) - 1);
export const gamma = (i) => phi(d1(i)) / (i.S * i.sigma * Math.sqrt(i.T));
export const vega = (i) => i.S * phi(d1(i)) * Math.sqrt(i.T);
export function theta(i, type) {
  const common = -i.S * phi(d1(i)) * i.sigma / (2 * Math.sqrt(i.T));
  const k = i.r * i.K * Math.exp(-i.r * i.T);
  return type === 'call' ? common - k * N(d2(i)) : common + k * N(-d2(i));
}
export const rho = (i, type) => (type === 'call' ? 1 : -1) * i.K * i.T * Math.exp(-i.r * i.T) * N((type === 'call' ? 1 : -1) * d2(i));

export function bounds(S, K, T, r, type) {
  const disc = K * Math.exp(-r * T);
  return type === 'call' ? [Math.max(S - disc, 0), S] : [Math.max(disc - S, 0), disc];
}
function checkBounds(m, S, K, T, r, type) {
  const [lo, hi] = bounds(S, K, T, r, type);
  if (m < lo - 1e-10 || m > hi + 1e-10) throw new Error(`A ${type} price of $${m.toFixed(2)} is outside the no-arbitrage range $${lo.toFixed(2)} to $${hi.toFixed(2)}, so no volatility can produce it.`);
}

// Returns { sigma, steps: [{ sigma, error }] } – identical iteration to implied_vol_newton.
export function ivNewton(m, S, K, T, r, type, { guess = 0.2, tol = 1e-8, maxIt = 100 } = {}) {
  checkBounds(m, S, K, T, r, type);
  let sigma = guess; const steps = [];
  for (let it = 0; it < maxIt; it++) {
    const inp = { S, K, T, r, sigma };
    const err = price(inp, type) - m;
    steps.push({ sigma, error: err });
    if (Math.abs(err) < tol) return { sigma, steps };
    const v = vega(inp);
    if (Math.abs(v) < 1e-10) { const b = ivBisection(m, S, K, T, r, type, { tol, maxIt: maxIt * 2 }); return { sigma: b.sigma, steps: [...steps, ...b.steps], fellBack: true }; }
    let next = sigma - err / v;
    if (next <= 0) next = sigma / 2;
    sigma = next;
  }
  throw new Error('Newton-Raphson did not converge.');
}
export function ivBisection(m, S, K, T, r, type, { lo = 1e-4, hi = 5.0, tol = 1e-8, maxIt = 200 } = {}) {
  checkBounds(m, S, K, T, r, type);
  let fLo = price({ S, K, T, r, sigma: lo }, type) - m;
  const fHi = price({ S, K, T, r, sigma: hi }, type) - m;
  if (fLo * fHi > 0) throw new Error('The price is not reachable with a volatility between 0.01% and 500%.');
  const steps = [];
  for (let it = 0; it < maxIt; it++) {
    const mid = (lo + hi) / 2;
    const fMid = price({ S, K, T, r, sigma: mid }, type) - m;
    steps.push({ sigma: mid, error: fMid });
    if (Math.abs(fMid) < tol) return { sigma: mid, steps };
    if (fMid * fLo < 0) hi = mid; else { lo = mid; fLo = fMid; }
  }
  throw new Error('Bisection did not converge.');
}
