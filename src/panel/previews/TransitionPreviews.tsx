import { useId, useRef } from 'react';
import { clamp, inOut, transitionClock } from '../../shared/motion';
import { useLoop } from '../lib/ticker';
import { SampleScene, Stage, bool, num, rng, str, useStage, type PreviewProps } from './common';

const px = (n: number) => `${n}px`;

/**
 * Shared timeline for transition previews: scene A → transition → scene B.
 * `hold` is the extra fully-covered time created by staggering (same as host).
 */
function clock(v: PreviewProps['v'], t: number, hold: number) {
  const mode = str(v, 'mode', 'inout');
  const D = Math.max(num(v, 'duration', 1), 0.05);
  const lead = 0.5;
  const total = lead + D + 2 * hold + 0.7;
  const T = (t % total) - lead;
  const cut = (mode === 'inout' ? D / 2 : mode === 'in' ? Infinity : -Infinity) + hold;
  const c = transitionClock(mode, D, T);
  return { ...c, T, D, mode, showB: T >= cut };
}

function Scenes({ a, b }: { a: React.RefObject<HTMLDivElement | null>; b: React.RefObject<HTMLDivElement | null> }) {
  return (
    <>
      <div ref={a} className="pv-fill">
        <SampleScene label="SCENE A" />
      </div>
      <div ref={b} className="pv-fill" style={{ opacity: 0 }}>
        <SampleScene label="SCENE B" alt />
      </div>
    </>
  );
}

function showScenes(a: HTMLDivElement | null, b: HTMLDivElement | null, showB: boolean) {
  if (a) a.style.opacity = showB ? '0' : '1';
  if (b) b.style.opacity = showB ? '1' : '0';
}

// ───────────────────────────────────────────────────────────── circle
export function CircleTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const cA = useRef<HTMLDivElement>(null);
  const cB = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const off = num(v, 'offset', 0.12);
      const c = clock(v, t, off);
      showScenes(a.current, b.current, c.showB);
      const [w, h] = size.current;
      const origin = str(v, 'origin', 'center');
      const o = { center: [0, 0], left: [-w / 2, 0], right: [w / 2, 0], bottom: [0, h / 2] }[origin] ?? [0, 0];
      const far = Math.max(...[[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => Math.hypot(x - o[0], y - o[1])));
      const DM = far * 2.04;
      const set = (el: HTMLDivElement | null, s: number, color: string) => {
        if (!el) return;
        el.style.width = el.style.height = px(DM * s);
        el.style.background = color;
        el.style.transform = `translate(-50%,-50%) translate(${px(o[0])}, ${px(o[1])})`;
      };
      set(cA.current, c.aIn(0) * (1 - c.aOut(2 * off)), str(v, 'colorA', '#7C5CFF'));
      set(cB.current, c.aIn(off) * (1 - c.aOut(off)), str(v, 'colorB', '#0B0B12'));
    },
    { restartKey, stillTime: 0.4 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <div ref={cA} className="abs" style={{ borderRadius: '50%' }} />
      <div ref={cB} className="abs" style={{ borderRadius: '50%' }} />
    </Stage>
  );
}

// ───────────────────────────────────────────────────────────── panels
export function PanelsTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const panels = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const S = num(v, 'stagger', 0.07);
      const K = 3;
      const c = clock(v, t, S * (K - 1));
      showScenes(a.current, b.current, c.showB);
      const dir = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] }[str(v, 'direction', 'right')] ?? [1, 0];
      const L = (dir[0] !== 0 ? size.current[0] : size.current[1]) * 1.06;
      for (let k = 0; k < K; k++) {
        const el = panels.current[k];
        if (!el) continue;
        const p = -L * (1 - c.aIn(k * S)) + L * c.aOut((2 * (K - 1) - k) * S);
        el.style.background = str(v, `color${k + 1}`, '#000');
        el.style.transform = `translate(${px(dir[0] * p)}, ${px(dir[1] * p)})`;
      }
    },
    { restartKey, stillTime: 0.3 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      {[0, 1, 2].map((k) => (
        <div
          key={k}
          ref={(e) => {
            panels.current[k] = e;
          }}
          className="pv-fill"
          style={{ zIndex: k + 1 }}
        />
      ))}
    </Stage>
  );
}

// ───────────────────────────────────────────────────────────── blinds
export function BlindsTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const n = Math.round(clamp(num(v, 'bars', 8), 2, 40));
  const bars = useRef<Array<HTMLDivElement | null>>([]);
  const box = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const S = num(v, 'stagger', 0.035);
      const c = clock(v, t, S * (n - 1));
      showScenes(a.current, b.current, c.showB);
      const vertical = str(v, 'orientation', 'horizontal') === 'vertical';
      const angle = num(v, 'angle', 0);
      const [w0, h0] = size.current;
      const dg = Math.hypot(w0, h0) * 1.08;
      const w = angle ? dg : w0;
      const h = angle ? dg : h0;
      if (box.current) {
        Object.assign(box.current.style, { width: px(w), height: px(h), transform: `translate(-50%,-50%) rotate(${angle}deg)` });
      }
      const L = vertical ? h : w;
      const X = vertical ? w : h;
      const bh = X / n;
      for (let i = 0; i < n; i++) {
        const el = bars.current[i];
        if (!el) continue;
        const pi = c.aIn(i * S);
        const po = c.aOut((n - 1 + i) * S);
        const len = po > 0 ? L * (1 - po) : L * pi;
        const start = po > 0 ? L - len : 0;
        el.style.background = bool(v, 'alternate', true) && i % 2 ? str(v, 'colorB', '#22D3EE') : str(v, 'colorA', '#16161D');
        if (vertical) {
          Object.assign(el.style, { left: px(i * bh), width: px(bh + 1), top: px(start), height: px(len) });
        } else {
          Object.assign(el.style, { top: px(i * bh), height: px(bh + 1), left: px(start), width: px(len) });
        }
      }
    },
    { restartKey, stillTime: 0.3 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <div ref={box} className="abs">
        {Array.from({ length: n }, (_, i) => (
          <div
            key={i}
            ref={(e) => {
              bars.current[i] = e;
            }}
            style={{ position: 'absolute' }}
          />
        ))}
      </div>
    </Stage>
  );
}

// ─────────────────────────────────────────────────────────────── zoom
export function ZoomTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const c = clock({ ...v, mode: 'inout' }, t, 0);
      showScenes(a.current, b.current, c.showB);
      const S = Math.max(num(v, 'scale', 320), 1) / 100;
      const po = c.aOut(0);
      const pi = c.aIn(0);
      const k = po > 0 ? Math.pow(S, 1 - po) : Math.pow(S, pi);
      // approximate the Transform effect's motion blur from the scale velocity
      const vel = Math.abs(Math.log(S)) * (po > 0 ? 1 - Math.abs(po - 0.5) * 2 : 1 - Math.abs(pi - 0.5) * 2);
      const blur = (num(v, 'shutter', 360) / 360) * vel * 6;
      const rot = num(v, 'twist', 12) * (pi - po);
      for (const el of [a.current, b.current]) {
        if (!el) continue;
        el.style.transform = `scale(${k}) rotate(${rot}deg)`;
        el.style.filter = blur > 0.2 ? `blur(${blur}px)` : 'none';
      }
      const x = c.T / c.D;
      if (flash.current) flash.current.style.opacity = String((num(v, 'flash', 55) / 100) * Math.exp(-(((x - 0.5) / 0.09) ** 2)));
    },
    { restartKey, stillTime: 0.2 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <div ref={flash} className="pv-fill" style={{ background: '#fff', mixBlendMode: 'screen', opacity: 0 }} />
    </Stage>
  );
}

// ───────────────────────────────────────────────────────────── glitch
export function GlitchTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const slices = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const c = clock({ ...v, mode: 'inout' }, t, 0);
      showScenes(a.current, b.current, c.showB);
      const x = clamp(c.T / c.D);
      const e = Math.sin(Math.PI * x) * (num(v, 'intensity', 70) / 100);
      const r = rng(Math.floor(t * num(v, 'fps', 18)) + 3);
      const w = size.current[0];
      const shift = e * (r() < 0.75 ? 1 : 0) * (r() * 2 - 1) * w * 0.12;
      const split = e * 6;
      for (const el of [a.current, b.current]) {
        if (!el) continue;
        el.style.transform = `translateX(${px(shift)})`;
        el.style.filter = split > 0.3 ? `drop-shadow(${split}px 0 0 rgba(255,0,90,.75)) drop-shadow(${-split}px 0 0 rgba(0,240,255,.75)) contrast(${1 + e * 0.6})` : 'none';
      }
      slices.current.forEach((s) => {
        if (!s) return;
        const on = e > 0.05 && r() < 0.8;
        const top = r() * 90;
        const hh = 3 + r() * 14;
        s.style.display = on ? 'block' : 'none';
        s.style.clipPath = `inset(${top}% 0 ${Math.max(0, 100 - top - hh)}% 0)`;
        s.style.transform = `translateX(${px((r() * 2 - 1) * e * w * 0.25)})`;
        s.style.opacity = String(Math.min(1, e * 2));
      });
    },
    { restartKey, stillTime: 0.25 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          ref={(e) => {
            slices.current[i] = e;
          }}
          className="pv-fill"
          style={{ display: 'none' }}
        >
          <SampleScene label="SCENE B" alt={i % 2 === 1} />
        </div>
      ))}
      <div className="pv-chip">CUT</div>
    </Stage>
  );
}

// ────────────────────────────────────────────────────────────── swipe
export function SwipeTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, size, k } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const lead = useRef<HTMLDivElement>(null);
  const trail = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const c = clock({ ...v, mode: 'inout' }, t, 0);
      showScenes(a.current, b.current, c.showB);
      const [w, h] = size.current;
      const dg = Math.hypot(w, h);
      const BW = dg * 1.6;
      const AW = num(v, 'accentWidth', 60) * k.current * 0.5;
      const ang = num(v, 'angle', 20);
      const rad = (ang * Math.PI) / 180;
      const L = dg / 2 + BW / 2 + AW * 2 + 10;
      const base = -L + 2 * L * inOut(c.T / c.D);
      const place = (el: HTMLDivElement | null, width: number, off: number, color: string) => {
        if (!el) return;
        const x = base + off;
        el.style.width = px(width);
        el.style.height = px(dg * 1.3);
        el.style.background = color;
        el.style.transform = `translate(-50%,-50%) translate(${px(Math.cos(rad) * x)}, ${px(Math.sin(rad) * x)}) rotate(${ang}deg)`;
      };
      const accent = str(v, 'accent', '#B6FF3B');
      place(band.current, BW, 0, str(v, 'color', '#0E0E14'));
      place(lead.current, AW, BW / 2 + AW * 0.9, accent);
      place(trail.current, AW * 0.5, -(BW / 2 + AW * 0.7), accent);
    },
    { restartKey, stillTime: 0.35 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <div ref={trail} className="abs" />
      <div ref={band} className="abs" />
      <div ref={lead} className="abs" />
    </Stage>
  );
}

// ════════════════════════════════════════════════════════ v1.2 library

/** Camera-move transitions transform the scenes themselves. */
function useCamera(
  v: PreviewProps['v'],
  restartKey: number | undefined,
  apply: (c: ReturnType<typeof clock>, t: number, w: number, h: number) => { tf: string; blur: number },
) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const c = clock(v, t, 0);
      showScenes(a.current, b.current, c.showB);
      const [w, h] = size.current;
      const { tf, blur } = apply(c, t, w, h);
      for (const el of [a.current, b.current]) {
        if (!el) continue;
        el.style.transform = tf;
        el.style.filter = blur > 0.3 ? `blur(${blur}px)` : 'none';
      }
    },
    { restartKey, stillTime: 0.2 },
  );
  return { ref, a, b };
}

export function WhipTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, a, b } = useCamera({ ...v, mode: 'inout' }, restartKey, (c, _t, w, h) => {
    const d = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] }[str(v, 'direction', 'left')] ?? [-1, 0];
    const pi = c.aInE(0);
    const po = c.aOutE(0);
    const off = po > 0 ? -(1 - po) : pi;
    const bell = Math.sin(Math.PI * clamp(c.T / c.D));
    const st = (num(v, 'stretch', 18) / 100) * bell;
    const sx = d[0] !== 0 ? 1 + st : 1 - st * 0.3;
    const sy = d[0] !== 0 ? 1 - st * 0.3 : 1 + st;
    return {
      tf: `translate(${px(d[0] * w * off * 0.45)}, ${px(d[1] * h * off * 0.45)}) scale(${sx}, ${sy}) scale(1.15)`,
      blur: (num(v, 'shutter', 360) / 360) * bell * 14,
    };
  });
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
    </Stage>
  );
}

export function SpinTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, a, b } = useCamera({ ...v, mode: 'inout' }, restartKey, (c) => {
    const raw = num(v, 'angle', 180);
    const ang = Math.round(raw / 180) * 180 || (raw < 0 ? -180 : 180); // same as host: whole half-turns
    const pi = c.aInE(0);
    const po = c.aOutE(0);
    const rot = po > 0 ? ang * (1 + po) : ang * pi;
    const bell = Math.sin(Math.PI * clamp(c.T / c.D));
    const sc = 1 - (num(v, 'zoom', 20) / 100) * bell;
    return { tf: `rotate(${rot}deg) scale(${sc * 1.9})`, blur: (num(v, 'shutter', 360) / 360) * bell * 9 };
  });
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
    </Stage>
  );
}

export function ShakeTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, a, b } = useCamera({ ...v, mode: 'out', duration: num(v, 'duration', 0.6) + 0.0 }, restartKey, (c, t, _w, _h) => {
    const r = rng(Math.floor(t * num(v, 'fps', 24)) + 11);
    const e = (1 - c.aOutL(0)) ** 2;
    const k = 0.25;
    return {
      tf: `translate(${px(e * num(v, 'amplitude', 60) * k * (r() * 2 - 1))}, ${px(e * num(v, 'amplitude', 60) * k * (r() * 2 - 1))}) rotate(${e * num(v, 'rotation', 4) * (r() * 2 - 1)}deg) scale(${1.08 + (e * num(v, 'zoom', 8)) / 100})`,
      blur: (num(v, 'shutter', 180) / 360) * e * 3,
    };
  });
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <div className="pv-chip">BEAT</div>
    </Stage>
  );
}

export function LiquidTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, size, k } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const polys = useRef<Array<SVGPolygonElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const off = num(v, 'offset', 0.12);
      const c = clock(v, t, off);
      showScenes(a.current, b.current, c.showB);
      const [W, H] = size.current;
      svg.current?.setAttribute('viewBox', `${-W / 2} ${-H / 2} ${W} ${H}`);
      const WV = num(v, 'wave', 90) * k.current * 0.5;
      const K = num(v, 'waves', 2.5);
      const DIR = str(v, 'direction', 'right') === 'left' ? -1 : 1;
      const X0 = -W / 2 - WV - 4;
      const X1 = W / 2 + WV + 4;
      const layers = [
        { oin: off, oout: off, ph: 0.9 },
        { oin: 0, oout: 2 * off, ph: 0 },
      ];
      layers.forEach((L, idx) => {
        const front = X0 + (X1 - X0) * c.aIn(L.oin);
        const back = X0 + (X1 - X0) * c.aOut(L.oout);
        const pts: string[] = [];
        const N = 24;
        for (let i = 0; i <= N; i++) {
          const y = -H / 2 - 4 + ((H + 8) * i) / N;
          pts.push(`${DIR * (front + WV * Math.sin((y / H) * K * 2 * Math.PI + t * 3 + L.ph))},${y}`);
        }
        for (let i = N; i >= 0; i--) {
          const y = -H / 2 - 4 + ((H + 8) * i) / N;
          pts.push(`${DIR * (back + WV * Math.sin((y / H) * K * 2 * Math.PI + t * 3 + L.ph + 1.3))},${y}`);
        }
        polys.current[idx]?.setAttribute('points', pts.join(' '));
      });
    },
    { restartKey, stillTime: 0.45 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <svg ref={svg} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <polygon ref={(e) => { polys.current[1] = e; }} fill={str(v, 'colorA', '#22D3EE')} />
        <polygon ref={(e) => { polys.current[0] = e; }} fill={str(v, 'colorB', '#0B0B12')} />
      </svg>
    </Stage>
  );
}

export function ClockTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const rings = useRef<Array<SVGCircleElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const off = num(v, 'offset', 0.1);
      const c = clock(v, t, off);
      showScenes(a.current, b.current, c.showB);
      const [W, H] = size.current;
      const R = Math.hypot(W, H) / 2 * 1.04;
      svg.current?.setAttribute('viewBox', `${-W / 2} ${-H / 2} ${W} ${H}`);
      [
        { oin: 0, oout: 2 * off },
        { oin: off, oout: off },
      ].forEach((L, i) => {
        const el = rings.current[i];
        if (!el) return;
        const s = c.aOut(L.oout) * 100;
        const e = c.aIn(L.oin) * 100;
        el.setAttribute('r', String(R / 2));
        el.setAttribute('stroke-width', String(R + 2));
        el.setAttribute('stroke-dasharray', `${Math.max(e - s, 0)} 100`);
        el.setAttribute('stroke-dashoffset', String(-s));
      });
    },
    { restartKey, stillTime: 0.4 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <svg ref={svg} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <g transform="rotate(-90)">
          <circle ref={(e) => { rings.current[0] = e; }} fill="none" pathLength={100} stroke={str(v, 'colorA', '#FF5F8F')} />
          <circle ref={(e) => { rings.current[1] = e; }} fill="none" pathLength={100} stroke={str(v, 'colorB', '#121218')} />
        </g>
      </svg>
    </Stage>
  );
}

export function DoorsTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const d1 = useRef<HTMLDivElement>(null);
  const d2 = useRef<HTMLDivElement>(null);
  const seam = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const c = clock(v, t, 0);
      showScenes(a.current, b.current, c.showB);
      const vertical = str(v, 'orientation', 'horizontal') === 'vertical';
      const [W, H] = size.current;
      const travel = vertical ? W / 2 : H / 2;
      const kk = 1 - c.aInE(0) + c.aOutE(0);
      const col = str(v, 'color', '#101016');
      [d1.current, d2.current].forEach((el, i) => {
        if (!el) return;
        const sign = i ? 1 : -1;
        const p = sign * (travel / 2 + travel * kk);
        Object.assign(el.style, vertical ? { width: px(W / 2 + 1), height: px(H) } : { width: px(W), height: px(H / 2 + 1) });
        el.style.background = col;
        el.style.transform = `translate(-50%,-50%) translate(${px(vertical ? p : 0)}, ${px(vertical ? 0 : p)})`;
      });
      const cc = c.aInE(0) * (1 - c.aOutE(0));
      const s = Math.max(0, (cc - 0.8) / 0.2);
      if (seam.current) {
        Object.assign(seam.current.style, vertical ? { width: '3px', height: px(H) } : { width: px(W), height: '3px' });
        seam.current.style.background = str(v, 'accent', '#FFD60A');
        seam.current.style.transform = `translate(-50%,-50%) scale(${vertical ? 1 : s}, ${vertical ? s : 1})`;
        seam.current.style.boxShadow = `0 0 10px ${str(v, 'accent', '#FFD60A')}`;
      }
    },
    { restartKey, stillTime: 0.45 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <div ref={d1} className="abs" />
      <div ref={d2} className="abs" />
      <div ref={seam} className="abs" />
    </Stage>
  );
}

const STAR = Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  const r = i % 2 ? 46 : 100;
  return `${Math.cos(a) * r},${Math.sin(a) * r}`;
}).join(' ');
const HEX = Array.from({ length: 6 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 3;
  return `${Math.cos(a) * 100},${Math.sin(a) * 100}`;
}).join(' ');
export const HEART_D = 'M0 80 C0 80 -100 0 -100 -60 C-100 -110 -40 -130 0 -80 C40 -130 100 -110 100 -60 C100 0 0 80 0 80 Z';

export function IrisTransitionPreview({ v, restartKey, preset }: PreviewProps) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const g = useRef<Array<SVGGElement | null>>([]);
  const shape = str({ ...preset.fixed, ...v }, 'shape', 'star');
  const rIn = { star: 36, heart: 38, hexagon: 86 }[shape] ?? 36;
  useLoop(
    ref,
    (t) => {
      const off = num(v, 'offset', 0.12);
      const c = clock(v, t, off);
      showScenes(a.current, b.current, c.showB);
      const [W, H] = size.current;
      svg.current?.setAttribute('viewBox', `${-W / 2} ${-H / 2} ${W} ${H}`);
      const SMAX = (Math.hypot(W, H) / 2 / rIn) * 1.06;
      [
        { oin: 0, oout: 2 * off },
        { oin: off, oout: off },
      ].forEach((L, i) => {
        const s = SMAX * c.aIn(L.oin) * (1 - c.aOut(L.oout));
        const r = num(v, 'spin', 90) * (c.aIn(L.oin) - 1 + c.aOut(L.oout));
        g.current[i]?.setAttribute('transform', `rotate(${r}) scale(${Math.max(s, 0.0001)})`);
      });
    },
    { restartKey, stillTime: 0.4 },
  );
  const Shape = ({ fill }: { fill: string }) =>
    shape === 'heart' ? <path d={HEART_D} fill={fill} transform="scale(0.5)" /> : <polygon points={shape === 'hexagon' ? HEX : STAR} fill={fill} />;
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <svg ref={svg} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <g ref={(e) => { g.current[0] = e; }}>
          <Shape fill={str(v, 'colorA', '#FFD60A')} />
        </g>
        <g ref={(e) => { g.current[1] = e; }}>
          <Shape fill={str(v, 'colorB', '#0B0B12')} />
        </g>
      </svg>
    </Stage>
  );
}

export function GridTransitionPreview({ v, restartKey, preset }: PreviewProps) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const tiles = str({ ...preset.fixed, ...v }, 'style', 'dots') === 'tiles';
  const cols = Math.round(clamp(num(v, 'cols', tiles ? 8 : 14), 2, 32));
  const rows = Math.ceil((cols * 1080) / 1920) + (tiles ? 0 : 1);
  const cells = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const spread = num(v, 'spread', 0.35);
      const c = clock(v, t, spread);
      showScenes(a.current, b.current, c.showB);
      const [W] = size.current;
      const cell = W / cols;
      const gh = rows * cell;
      const maxD = Math.hypot(W, gh) / 2;
      const origin = str(v, 'origin', tiles ? 'corner' : 'center');
      const color = str(v, 'color', tiles ? '#0E0E14' : '#FF5F8F');
      for (let r = 0; r < rows; r++) {
        for (let q = 0; q < cols; q++) {
          const el = cells.current[r * cols + q];
          if (!el) continue;
          const x = -W / 2 + cell * (q + 0.5);
          const y = -gh / 2 + cell * (r + 0.5);
          const d = origin === 'left' ? (q + 0.5) / cols : origin === 'corner' ? (q + r + 1) / (cols + rows) : Math.hypot(x, y) / maxD;
          const O = d * spread;
          const p = c.aIn(O) * (1 - c.aOut(spread + O));
          const s = (tiles ? cell + 1 : cell * 1.5) * p;
          el.style.width = el.style.height = px(s);
          el.style.borderRadius = tiles ? px((cell / 2) * (1 - p)) : '50%';
          el.style.background = color;
          el.style.transform = `translate(-50%,-50%) translate(${px(x)}, ${px(y)})`;
        }
      }
    },
    { restartKey, stillTime: 0.5 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      {Array.from({ length: rows * cols }, (_, i) => (
        <div key={i} ref={(e) => { cells.current[i] = e; }} className="abs" />
      ))}
    </Stage>
  );
}

export function PixelateTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, size } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const idRef = useRef(`px${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`);
  const flood = useRef<SVGFEFloodElement>(null);
  const comp = useRef<SVGFECompositeElement>(null);
  const morph = useRef<SVGFEMorphologyElement>(null);
  useLoop(
    ref,
    (t) => {
      const c = clock({ ...v, mode: 'inout' }, t, 0);
      showScenes(a.current, b.current, c.showB);
      const k = c.aIn(0) * (1 - c.aOut(0));
      const W = size.current[0];
      const blocks = Math.exp(Math.log(W) + (Math.log(Math.max(num(v, 'blocks', 12), 1)) - Math.log(W)) * k);
      const bs = Math.max(1, Math.round(W / blocks));
      if (wrap.current) wrap.current.style.filter = bs > 1 ? `url(#${idRef.current})` : 'none';
      flood.current?.setAttribute('x', String(bs / 2));
      flood.current?.setAttribute('y', String(bs / 2));
      comp.current?.setAttribute('width', String(bs));
      comp.current?.setAttribute('height', String(bs));
      morph.current?.setAttribute('radius', String(bs / 2));
    },
    { restartKey, stillTime: 0.45 },
  );
  return (
    <Stage stageRef={ref}>
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <filter id={idRef.current} x="0" y="0" width="100%" height="100%">
          <feFlood ref={flood} x="4" y="4" height="1" width="1" />
          <feComposite ref={comp} width="8" height="8" />
          <feTile result="a" />
          <feComposite in="SourceGraphic" in2="a" operator="in" />
          <feMorphology ref={morph} operator="dilate" radius="4" />
        </filter>
      </svg>
      <div ref={wrap} className="pv-fill">
        <Scenes a={a} b={b} />
      </div>
    </Stage>
  );
}

export function FlashTransitionPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const a = useRef<HTMLDivElement>(null);
  const b = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const c = clock({ ...v, mode: 'inout' }, t, 0);
      showScenes(a.current, b.current, c.showB);
      const x = c.T / c.D;
      const blur = num(v, 'blur', 60) * k.current * 0.5 * Math.exp(-(((x - 0.5) / 0.25) ** 2));
      for (const el of [a.current, b.current]) if (el) el.style.filter = blur > 0.3 ? `blur(${blur}px)` : 'none';
      if (flash.current) {
        flash.current.style.background = str(v, 'color', '#FFF4E0');
        flash.current.style.opacity = String((num(v, 'flash', 85) / 100) * Math.exp(-(((x - 0.5) / 0.14) ** 2)));
      }
    },
    { restartKey, stillTime: 0.45 },
  );
  return (
    <Stage stageRef={ref}>
      <Scenes a={a} b={b} />
      <div ref={flash} className="pv-fill" style={{ mixBlendMode: 'screen', opacity: 0 }} />
    </Stage>
  );
}
