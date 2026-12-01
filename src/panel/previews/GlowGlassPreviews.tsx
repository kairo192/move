import { useId, useMemo, useRef, type ReactElement } from 'react';
import { clamp, hexToRgb, mix, rgba, spring } from '../../shared/motion';
import { useLoop } from '../lib/ticker';
import { Stage, bool, num, str, useStage, type PreviewProps } from './common';

const px = (n: number) => `${n}px`;
const cleanId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '');

function hexMix(a: string, b: string, k: number) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return `rgb(${A.map((x, i) => Math.round(mix(x, B[i], k))).join(',')})`;
}

// ────────────────────────────────────────────────────────────────── glow
/**
 * SVG reconstruction of the AE rig: N Gaussian passes, radius doubling,
 * intensity × falloff^i, summed additively over the source.
 */
export function GlowPreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const fid = cleanId(`g${useId()}`);
  const orb = useRef<SVGCircleElement>(null);
  const word = useRef<SVGTextElement>(null);
  const passes = Math.round(clamp(num(v, 'passes', 6), 1, 8));
  const radius = num(v, 'radius', 10);
  const intensity = num(v, 'intensity', 0.9);
  const falloff = num(v, 'falloff', 0.65);
  const thr = clamp(1.3 - num(v, 'threshold', 50) / 100, 0.15, 1.3);
  const tint = str(v, 'colorMode', 'original') === 'tint';
  const a = str(v, 'colorA', '#FFFFFF');
  const b = str(v, 'colorB', '#7C5CFF');
  const dir = str(v, 'dimensions', 'both');

  const filter = useMemo(() => {
    const nodes: ReactElement[] = [];
    for (let i = 0; i < passes; i++) {
      const sd = Math.min(radius * 2 ** i, 1000) / 2; // viewBox units = comp px
      const sdv = dir === 'horizontal' ? `${sd} ${sd * 0.04}` : dir === 'vertical' ? `${sd * 0.04} ${sd}` : `${sd}`;
      const w = clamp(intensity * falloff ** i * thr, 0, 4);
      nodes.push(<feGaussianBlur key={`b${i}`} in={tint ? 'SourceAlpha' : 'SourceGraphic'} stdDeviation={sdv} result={`b${i}`} />);
      if (tint) {
        nodes.push(<feFlood key={`f${i}`} floodColor={hexMix(a, b, passes > 1 ? i / (passes - 1) : 0)} floodOpacity={1} result={`f${i}`} />);
        nodes.push(<feComposite key={`c${i}`} in={`f${i}`} in2={`b${i}`} operator="in" result={`m${i}`} />);
      }
      nodes.push(
        <feComponentTransfer key={`t${i}`} in={tint ? `m${i}` : `b${i}`} result={`g${i}`}>
          <feFuncA type="linear" slope={w} />
        </feComponentTransfer>,
      );
      if (i > 0)
        nodes.push(<feComposite key={`s${i}`} in={`acc${i - 1}`} in2={`g${i}`} operator="arithmetic" k2={1} k3={1} result={`acc${i}`} />);
      else nodes.push(<feComposite key="s0" in="g0" in2="g0" operator="arithmetic" k2={1} result="acc0" />);
    }
    return nodes;
  }, [passes, radius, intensity, falloff, thr, tint, a, b, dir]);

  useLoop(
    ref,
    (t) => {
      if (orb.current) {
        orb.current.setAttribute('cx', String(Math.cos(t * 1.4) * 260));
        orb.current.setAttribute('cy', String(Math.sin(t * 2.8) * 70 + 10));
      }
      if (word.current) word.current.style.opacity = String(0.82 + 0.18 * Math.sin(t * 2.2));
    },
    { restartKey, stillTime: 0.6 },
  );

  return (
    <Stage stageRef={ref}>
      <svg style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} viewBox="-480 -300 960 600">
        <defs>
          <filter id={fid} x="-1200" y="-800" width="2400" height="1600" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            {filter}
            <feMerge>
              <feMergeNode in={`acc${passes - 1}`} />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <g filter={`url(#${fid})`}>
          <text ref={word} x="0" y="-6" textAnchor="middle" dominantBaseline="middle" fontSize="150" fontWeight="800" letterSpacing="-6" fill="#FFFFFF" fontFamily="var(--font)">
            AURA
          </text>
          <rect x="-200" y="78" width="400" height="10" rx="5" fill="#FF5FD2" />
          <circle ref={orb} r="16" fill="#7CF3FF" />
        </g>
      </svg>
    </Stage>
  );
}

// ───────────────────────────────────────────────────────────────── glass
const BLOBS = [
  { c: '#7C5CFF', s: 0.62, ax: 0.26, ay: 0.18, f: 0.23, p: 0.0 },
  { c: '#FF4D8D', s: 0.5, ax: 0.22, ay: 0.24, f: 0.31, p: 2.1 },
  { c: '#22D3EE', s: 0.46, ax: 0.3, ay: 0.16, f: 0.19, p: 4.2 },
  { c: '#FFB224', s: 0.3, ax: 0.18, ay: 0.26, f: 0.37, p: 1.3 },
];
const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

export function GlassPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const blobs = useRef<Array<HTMLDivElement | null>>([]);
  const panel = useRef<HTMLDivElement>(null);
  const shadow = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const kk = k.current * 0.75; // show ~2/3 of the comp
      const CH = 1080 * kk;
      const CW = 1920 * kk;
      BLOBS.forEach((b, i) => {
        const el = blobs.current[i];
        if (!el) return;
        const d = CH * b.s;
        el.style.width = el.style.height = px(d);
        el.style.background = b.c;
        el.style.filter = `blur(${24 * kk}px)`;
        const x = CW * b.ax * Math.sin(t * b.f * 2 * Math.PI + b.p);
        const y = CH * b.ay * Math.cos(t * b.f * 0.8 * 2 * Math.PI + b.p);
        el.style.transform = `translate(-50%,-50%) translate(${px(x)}, ${px(y)})`;
      });

      const animate = bool(v, 'animateIn', true);
      const resp = num(v, 'response', 0.75);
      const delay = num(v, 'delay', 0);
      const cycle = delay + resp * 2.4 + 2.2;
      const tt = animate ? t % cycle : 99;
      const s = animate ? spring(tt - delay, resp, num(v, 'damping', 0.8)) : 1;
      const fade = animate ? clamp((tt - delay) / 0.3) * clamp((cycle - tt) / 0.25) : 1;
      const W = num(v, 'width', 640) * kk;
      const H = num(v, 'height', 400) * kk;
      const R = Math.min(num(v, 'radius', 48) * kk, Math.min(W, H) / 2);
      const tint = str(v, 'tint', '#FFFFFF');
      const sc = 0.94 + 0.06 * s;
      const dy = 60 * kk * (1 - s);

      const p = panel.current!;
      p.style.width = px(W);
      p.style.height = px(H);
      p.style.borderRadius = px(R);
      const blur = num(v, 'blur', 40) * kk;
      (p.style as CSSStyleDeclaration & { webkitBackdropFilter: string }).webkitBackdropFilter = `blur(${blur}px)`;
      p.style.backdropFilter = `blur(${blur}px)`;
      const sheen = num(v, 'sheen', 35) / 100;
      p.style.backgroundColor = rgba(tint, num(v, 'frost', 14) / 100);
      p.style.backgroundImage = `linear-gradient(180deg, rgba(255,255,255,${0.35 * sheen}), rgba(255,255,255,0) 55%, rgba(0,0,0,${0.12 * sheen}))`;
      p.style.setProperty('--noise', NOISE);
      p.style.setProperty('--grain', String(num(v, 'grain', 4) / 100));
      p.style.border = `${Math.max(0.5, num(v, 'borderWidth', 1.5) * kk)}px solid rgba(255,255,255,${num(v, 'border', 45) / 100})`;
      p.style.opacity = String(fade);
      p.style.fontSize = px(Math.min(H * 0.3, W * 0.12));
      p.style.transform = `translate(-50%,-50%) translateY(${px(dy)}) scale(${sc})`;

      const sh = shadow.current!;
      sh.style.width = px(W);
      sh.style.height = px(H);
      sh.style.borderRadius = px(R);
      sh.style.filter = `blur(${(num(v, 'shadowBlur', 60) * kk) / 2}px)`;
      sh.style.opacity = String((num(v, 'shadow', 35) / 100) * fade);
      sh.style.transform = `translate(-50%,-50%) translateY(${px(dy + 22 * kk * sc)}) scale(${sc})`;
    },
    { restartKey, stillTime: 4 },
  );
  const label = str(v, 'label', '');
  return (
    <Stage stageRef={ref} className="glass-stage">
      <div className="abs" style={{ inset: 0, left: 0, top: 0, width: '100%', height: '100%', background: '#0B0E1A' }} />
      {BLOBS.map((_, i) => (
        <div
          key={i}
          ref={(e) => {
            blobs.current[i] = e;
          }}
          className="abs"
          style={{ borderRadius: '50%' }}
        />
      ))}
      <div ref={shadow} className="abs" style={{ background: '#000' }} />
      <div ref={panel} className="abs pv-glass">
        {label && <span>{label}</span>}
      </div>
    </Stage>
  );
}
