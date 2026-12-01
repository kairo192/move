/**
 * Motion math shared by the panel previews.
 *
 * Every function here has a 1:1 twin inside the ExtendScript expression
 * templates (src/host/01-expr.jsx), so what you see in the panel preview is
 * what After Effects renders. If you change a curve here, change it there too
 * — tests/motion-parity.test.ts guards this.
 */

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** Damped harmonic oscillator, normalised so it settles at 1.
 *  `response` ≈ period of the oscillation in seconds,
 *  `damping` is the damping ratio (1 = critically damped, no overshoot). */
export function spring(t: number, response: number, damping: number): number {
  if (t <= 0) return 0;
  const w0 = (2 * Math.PI) / Math.max(response, 0.01);
  const z = Math.max(damping, 0.01);
  if (z >= 1) return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  const wd = w0 * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + ((z * w0) / wd) * Math.sin(wd * t));
}

export type EaseKind = 'expo' | 'quart' | 'back' | 'bounce' | 'spring' | 'step';

export const ease: Record<Exclude<EaseKind, 'spring' | 'step'>, (x: number) => number> = {
  expo: (x) => {
    x = clamp(x);
    return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
  },
  quart: (x) => 1 - Math.pow(1 - clamp(x), 4),
  back: (x) => {
    x = clamp(x);
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  },
  bounce: (x) => {
    x = clamp(x);
    const n1 = 7.5625;
    const d1 = 2.75;
    if (x < 1 / d1) return n1 * x * x;
    if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
    if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
    return n1 * (x -= 2.625 / d1) * x + 0.984375;
  },
};

/** Cubic ease-in-out (transitions). */
export const inOut = (x: number) => {
  x = clamp(x);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/** Transition clock — twin of AURA.transitionHeader. */
export function transitionClock(mode: string, D: number, T: number) {
  const H = mode === 'inout' ? D / 2 : D;
  const inL = (o = 0) => (mode === 'out' ? 1 : clamp((T - o) / H));
  const outL = (o = 0) => (mode === 'in' ? 0 : clamp((T - (mode === 'inout' ? H : 0) - o) / H));
  return {
    aIn: (o = 0) => (mode === 'out' ? 1 : inOut((T - o) / H)),
    aOut: (o = 0) => (mode === 'in' ? 0 : inOut((T - (mode === 'inout' ? H : 0) - o) / H)),
    aInL: inL,
    aOutL: outL,
    aInE: (o = 0) => inL(o) ** 3,
    aOutE: (o = 0) => 1 - (1 - outL(o)) ** 3,
  };
}

/** Progress (0 → 1, may overshoot for spring/back) of one staggered unit. */
export function progress(
  kind: EaseKind,
  tLocal: number,
  duration: number,
  response = 0.5,
  damping = 0.6,
): number {
  if (kind === 'spring') return spring(tLocal, response, damping);
  if (kind === 'step') return tLocal >= 0 ? 1 : 0;
  return ease[kind](tLocal / Math.max(duration, 0.001));
}

/** Exit factor used by "Animate Out": 1 until `window` seconds before the end, then eases to 0. */
export function exitFactor(timeToEnd: number, window: number): number {
  const x = clamp(timeToEnd / Math.max(window, 0.001));
  return 1 - Math.pow(1 - x, 3);
}

export const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0');
  return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16)];
}

export function mixHex(a: string, b: string, k: number): string {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const c = ca.map((v, i) => Math.round(mix(v, cb[i], clamp(k))));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(alpha)})`;
}
