import { useId, useRef } from 'react';
import { clamp, ease, hexToRgb, inOut, mix } from '../../shared/motion';
import { useLoop } from '../lib/ticker';
import { Stage, bool, num, str, useStage, type PreviewProps } from './common';
import { put, springClock } from './ShapePreviews';

const px = (n: number) => `${n}px`;
const mixRgb = (a: string, b: string, k: number) => {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return `rgb(${A.map((x, i) => Math.round(mix(x, B[i], k))).join(',')})`;
};

// ─────────────────────────────────────────────────────────────── blob
export function BlobPreview({ v, restartKey }: PreviewProps) {
  const { ref, size, k } = useStage();
  const path = useRef<SVGPathElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const gid = `bg${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  useLoop(
    ref,
    (t) => {
      const [w, h] = size.current;
      svg.current?.setAttribute('viewBox', `${-w / 2} ${-h / 2} ${w} ${h}`);
      const c = springClock(v, t, { out: false, hold: 4 });
      const R = num(v, 'radius', 260) * k.current * Math.max(c.motion(0), 0);
      const WB = num(v, 'wobble', 18) / 100;
      const N = Math.round(clamp(num(v, 'points', 8), 3, 32));
      const tt = t * num(v, 'speed', 0.6);
      const kk = (4 / 3) * Math.tan(Math.PI / (2 * N));
      const P: number[][] = [];
      const IN: number[][] = [];
      const OUT: number[][] = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * 2 * Math.PI;
        const wv = Math.sin(a * 2 + tt * 1.7 + i * 0.9) * 0.5 + Math.sin(a * 3 - tt * 1.3 + i * 2.1) * 0.35 + Math.sin(tt * 0.9 + i * 1.3) * 0.15;
        const r = Math.max(R * (1 + WB * wv), 0);
        const cs = Math.cos(a);
        const sn = Math.sin(a);
        P.push([cs * r, sn * r]);
        IN.push([sn * r * kk, -cs * r * kk]);
        OUT.push([-sn * r * kk, cs * r * kk]);
      }
      let d = `M${P[0][0]} ${P[0][1]}`;
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        d += ` C${P[i][0] + OUT[i][0]} ${P[i][1] + OUT[i][1]} ${P[j][0] + IN[j][0]} ${P[j][1] + IN[j][1]} ${P[j][0]} ${P[j][1]}`;
      }
      path.current?.setAttribute('d', `${d} Z`);
    },
    { restartKey, stillTime: 3 },
  );
  return (
    <Stage stageRef={ref}>
      <svg ref={svg} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={str(v, 'colorA', '#22D3EE')} />
            <stop offset="1" stopColor={str(v, 'colorB', '#8B5CF6')} />
          </linearGradient>
        </defs>
        <path ref={path} fill={`url(#${gid})`} style={{ filter: 'drop-shadow(0 8px 18px rgba(0,0,0,0.45))' }} />
      </svg>
    </Stage>
  );
}

// ────────────────────────────────────────────────────────────── burst
export function BurstPreview({ v, restartKey }: PreviewProps) {
  const { ref, size, k } = useStage();
  const svg = useRef<SVGSVGElement>(null);
  const rays = useRef<Array<SVGLineElement | null>>([]);
  const sparks = useRef<Array<SVGCircleElement | null>>([]);
  const n = Math.round(clamp(num(v, 'rays', 10), 3, 36));
  useLoop(
    ref,
    (t) => {
      const [w, h] = size.current;
      svg.current?.setAttribute('viewBox', `${-w / 2} ${-h / 2} ${w} ${h}`);
      const kk = k.current;
      const R0 = num(v, 'inner', 70) * kk;
      const R1 = Math.max(R0 + 1, num(v, 'outer', 210) * kk);
      const SW = num(v, 'strokeWidth', 12) * kk;
      const DUR = Math.max(num(v, 'duration', 0.8), 0.01);
      // previews keep the burst on screen: no long idle gap between loops
      const PER = Math.min(Math.max(num(v, 'period', 1.6), 0.05), DUR + 0.35);
      let tt = t - num(v, 'delay', 0);
      tt = bool(v, 'loop', true) ? tt - Math.floor(tt / PER) * PER : tt % (DUR + 1.2);
      const x = tt / DUR;
      const te = tt < 0 ? 0 : ease.expo(x / 0.55);
      const ts = tt < 0 ? 0 : ease.expo((x - 0.22) / 0.78);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 * Math.PI;
        const l = rays.current[i];
        if (l) {
          const r0 = R0 + (R1 - R0) * ts;
          const r1 = R0 + (R1 - R0) * te;
          l.setAttribute('x1', String(Math.cos(a) * r0));
          l.setAttribute('y1', String(Math.sin(a) * r0));
          l.setAttribute('x2', String(Math.cos(a) * r1));
          l.setAttribute('y2', String(Math.sin(a) * r1));
          l.setAttribute('stroke-width', String(SW));
          l.style.opacity = te - ts > 0.002 ? '1' : '0';
        }
        const s = sparks.current[i];
        if (s) {
          const b = a + Math.PI / n;
          const r = R0 + (R1 - R0) * 1.15 * ease.expo(x);
          s.setAttribute('cx', String(Math.cos(b) * r));
          s.setAttribute('cy', String(Math.sin(b) * r));
          s.setAttribute('r', String(tt < 0 ? 0 : (SW * 1.6 * (1 - ease.expo(x))) / 2));
        }
      }
    },
    { restartKey, stillTime: 0.35 },
  );
  return (
    <Stage stageRef={ref}>
      <svg ref={svg} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        {Array.from({ length: n }, (_, i) => (
          <line
            key={i}
            ref={(e) => {
              rays.current[i] = e;
            }}
            stroke={str(v, 'color', '#FFD60A')}
            strokeLinecap="round"
          />
        ))}
        {Array.from({ length: n }, (_, i) => (
          <circle
            key={`s${i}`}
            ref={(e) => {
              sparks.current[i] = e;
            }}
            fill={str(v, 'sparkColor', '#FF5F8F')}
          />
        ))}
      </svg>
    </Stage>
  );
}

// ────────────────────────────────────────────────────────────── orbit
export function OrbitPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const n = Math.round(clamp(num(v, 'trail', 14), 2, 40));
  const dots = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const kk = k.current * 1.8; // small UI element: zoomed for legibility
      const R = num(v, 'radius', 90) * kk;
      const D = num(v, 'dot', 26) * kk;
      const cc = t * num(v, 'speed', 0.8);
      const lap = Math.floor(cc);
      const f = cc - lap;
      const rot = (lap + (bool(v, 'eased', true) ? inOut(f) : f)) * 360;
      for (let i = 0; i < n; i++) {
        const el = dots.current[i];
        if (!el) continue;
        const a = ((rot - (160 / n) * i) * Math.PI) / 180;
        const s = Math.pow(0.94, i);
        el.style.width = el.style.height = px(D);
        el.style.background = str(v, 'color', '#FFFFFF');
        el.style.opacity = String(1 - i / n);
        put(el, Math.cos(a) * R, Math.sin(a) * R, `scale(${s})`);
      }
    },
    { restartKey, stillTime: 0.6 },
  );
  return (
    <Stage stageRef={ref}>
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          ref={(e) => {
            dots.current[i] = e;
          }}
          className="abs"
          style={{ borderRadius: '50%' }}
        />
      ))}
    </Stage>
  );
}

// ────────────────────────────────────────────────────────────── check
export function CheckPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const svg = useRef<SVGSVGElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const disc = useRef<SVGCircleElement>(null);
  const icon = useRef<SVGGElement>(null);
  const cross = str(v, 'icon', 'check') === 'cross';
  useLoop(
    ref,
    (t) => {
      const S = num(v, 'size', 260) * k.current;
      if (svg.current) svg.current.style.width = svg.current.style.height = px(S * 1.3);
      const c = springClock(v, t, { out: false, hold: 1.4, extra: 0.6 });
      const T = c.tt - num(v, 'delay', 0);
      ring.current?.setAttribute('stroke-dasharray', `${ease.expo(T / 0.45)} 1`);
      const s = Math.max(c.motion(0.25), 0);
      disc.current?.setAttribute('transform', `scale(${s})`);
      icon.current?.querySelectorAll('path').forEach((p) => p.setAttribute('stroke-dasharray', `${ease.expo((T - 0.45) / 0.45)} 1`));
      const tb = Math.max(T - 0.25, 0);
      if (svg.current) svg.current.style.transform = `translate(-50%,-50%) scale(${1 + 0.06 * Math.sin(tb * 9) * Math.exp(-tb * 5)})`;
    },
    { restartKey, stillTime: 3 },
  );
  const color = str(v, 'color', cross ? '#FF453A' : '#30D158');
  return (
    <Stage stageRef={ref}>
      <svg ref={svg} className="abs" viewBox="-0.65 -0.65 1.3 1.3" style={{ overflow: 'visible' }}>
        <circle ref={ring} r="0.5" fill="none" stroke={color} strokeWidth="0.06" strokeLinecap="round" pathLength={1} transform="rotate(-90)" strokeDasharray="0 1" />
        <circle ref={disc} r="0.5" fill={color} transform="scale(0)" />
        <g ref={icon} fill="none" stroke={str(v, 'iconColor', '#FFFFFF')} strokeWidth="0.075" strokeLinecap="round" strokeLinejoin="round">
          {cross ? (
            <>
              <path d="M-0.17 -0.17 L0.17 0.17" pathLength={1} strokeDasharray="0 1" />
              <path d="M0.17 -0.17 L-0.17 0.17" pathLength={1} strokeDasharray="0 1" />
            </>
          ) : (
            <path d="M-0.21 0.01 L-0.06 0.16 L0.23 -0.15" pathLength={1} strokeDasharray="0 1" />
          )}
        </g>
      </svg>
    </Stage>
  );
}

// ────────────────────────────────────────────────────────── equalizer
export function EqualizerPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const n = Math.round(clamp(num(v, 'bars', 9), 2, 40));
  const bars = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const kk = k.current;
      const BW = num(v, 'barWidth', 22) * kk;
      const GAP = num(v, 'gap', 14) * kk;
      const HM = num(v, 'height', 240) * kk;
      const bottom = str(v, 'align', 'center') === 'bottom';
      const tt = t * num(v, 'speed', 1);
      for (let i = 0; i < n; i++) {
        const el = bars.current[i];
        if (!el) continue;
        let val = 0.5 + 0.3 * Math.sin(tt * 5.1 + i * 1.7) + 0.2 * Math.sin(tt * 8.3 + i * 0.6 + Math.sin(tt * 1.3 + i));
        val = clamp(val, 0.08, 1);
        const hh = Math.max(BW, HM * val * clamp(t / 0.4));
        el.style.width = px(BW);
        el.style.height = px(hh);
        el.style.borderRadius = px(BW / 2);
        el.style.background = mixRgb(str(v, 'colorA', '#FF5F8F'), str(v, 'colorB', '#7C5CFF'), n > 1 ? i / (n - 1) : 0);
        put(el, (i - (n - 1) / 2) * (BW + GAP), bottom ? HM / 2 - hh / 2 : 0);
      }
    },
    { restartKey, stillTime: 1.3 },
  );
  return (
    <Stage stageRef={ref}>
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          ref={(e) => {
            bars.current[i] = e;
          }}
          className="abs"
        />
      ))}
    </Stage>
  );
}

// ───────────────────────────────────────────────────────────── typing
export function TypingPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const wrap = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const dots = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const BW = num(v, 'width', 180) * k.current * 1.8; // zoomed for legibility
      const BH = BW * 0.52;
      const c = springClock(v, t, { out: false, hold: 2.4 });
      const s = Math.max(c.motion(0), 0);
      const w = wrap.current!;
      w.style.width = px(BW);
      w.style.height = px(BH);
      w.style.transform = `translate(-50%,-50%) scale(${s})`;
      w.style.setProperty('--b', str(v, 'bubble', '#E9E9EB'));
      w.style.setProperty('--bh', px(BH));
      if (bubble.current) bubble.current.style.borderRadius = px(BH / 2);
      dots.current.forEach((d, i) => {
        if (!d) return;
        const kk = 0.5 + 0.5 * Math.sin(2 * Math.PI * t * num(v, 'speed', 1.4) - i * 0.9);
        d.style.width = d.style.height = px(BH * 0.2);
        d.style.background = str(v, 'dots', '#8E8E93');
        d.style.opacity = String(0.35 + 0.65 * kk);
        put(d, (i - 1) * BH * 0.34, -BH * 0.07 * kk);
      });
    },
    { restartKey, stillTime: 2 },
  );
  return (
    <Stage stageRef={ref}>
      <div ref={wrap} className="abs pv-bubble" style={{ transformOrigin: '0% 100%' }}>
        <i className="t1" />
        <i className="t2" />
        <div ref={bubble} className="pv-fill" style={{ background: 'var(--b)' }} />
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            ref={(e) => {
              dots.current[i] = e;
            }}
            className="abs"
            style={{ borderRadius: '50%' }}
          />
        ))}
      </div>
    </Stage>
  );
}

// ────────────────────────────────────────────────────────────── tools
export function StaggerToolPreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const rows = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const step = num(v, 'step', 4);
      const p = clamp(((t % 3) - 0.6) / 0.8);
      const e = inOut(p) * (1 - clamp(((t % 3) - 2.5) / 0.4));
      const order = str(v, 'order', 'selection');
      rows.current.forEach((r, i) => {
        if (!r) return;
        const idx = order === 'bottom' ? 4 - i : order === 'random' ? [2, 0, 3, 1, 4][i] : i;
        r.style.transform = `translateX(${idx * step * 2.2 * e}px)`;
      });
    },
    { restartKey, stillTime: 1.6 },
  );
  return (
    <Stage stageRef={ref}>
      <div className="pv-timeline">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            ref={(e) => {
              rows.current[i] = e;
            }}
            style={{ background: ['#A78BFA', '#60A5FA', '#22D3EE', '#34D399', '#FBBF24'][i] }}
          />
        ))}
      </div>
    </Stage>
  );
}

export function WiggleToolPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const dot = useRef<HTMLDivElement>(null);
  const trail = useRef<SVGPolylineElement>(null);
  const pts = useRef<number[][]>([]);
  useLoop(
    ref,
    (t) => {
      const F = num(v, 'frequency', 2);
      const AMP = num(v, 'amplitude', 30) * k.current * 1.5;
      const L = bool(v, 'loop', true) ? Math.max(num(v, 'loopDuration', 3), 0.2) : 1e9;
      const tt = t % L;
      const noise = (x: number, s: number) =>
        Math.sin(x * 2.1 * F + s) * 0.5 + Math.sin(x * 3.7 * F + s * 2.3) * 0.3 + Math.sin(x * 5.3 * F + s * 1.7) * 0.2;
      const w = (x: number) => [noise(x, 1), noise(x, 4)];
      const a = w(tt);
      const b = w(tt - L);
      const kk = L < 1e8 ? tt / L : 0;
      const x = (a[0] + (b[0] - a[0]) * kk) * AMP;
      const y = (a[1] + (b[1] - a[1]) * kk) * AMP;
      if (dot.current) put(dot.current, x, y);
      pts.current.push([x, y]);
      if (pts.current.length > 40) pts.current.shift();
      trail.current?.setAttribute('points', pts.current.map((p) => p.join(',')).join(' '));
    },
    { restartKey, stillTime: 1 },
  );
  return (
    <Stage stageRef={ref}>
      <svg className="abs" style={{ overflow: 'visible', width: 1, height: 1 }}>
        <polyline ref={trail} fill="none" stroke="rgba(52,211,153,0.5)" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <div ref={dot} className="abs" style={{ width: 12, height: 12, borderRadius: '50%', background: '#fff', boxShadow: '0 0 10px #34D399' }} />
    </Stage>
  );
}

