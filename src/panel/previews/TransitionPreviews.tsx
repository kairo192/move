import { useRef } from 'react';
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
  useLoop(
    ref,
    (t) => {
      const S = num(v, 'stagger', 0.035);
      const c = clock(v, t, S * (n - 1));
      showScenes(a.current, b.current, c.showB);
      const vertical = str(v, 'orientation', 'horizontal') === 'vertical';
      const [w, h] = size.current;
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
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          ref={(e) => {
            bars.current[i] = e;
          }}
          style={{ position: 'absolute' }}
        />
      ))}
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
