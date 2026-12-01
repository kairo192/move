import { useId, useMemo, useRef } from 'react';
import { clamp, hexToRgb } from '../../shared/motion';
import { useLoop } from '../lib/ticker';
import { SampleScene, Stage, bool, num, str, useStage, type PreviewProps } from './common';

const px = (n: number) => `${n}px`;
const cleanId = (s: string) => s.replace(/[^a-zA-Z0-9_-]/g, '');
const FULL = { position: 'absolute', inset: 0, width: '100%', height: '100%' } as const;

/** Updates an feTurbulence seed at `fps` to fake per-frame noise. */
function useSeed(ref: React.RefObject<HTMLDivElement | null>, turb: React.RefObject<SVGFETurbulenceElement | null>, fps: number, restartKey?: number) {
  const last = useRef(-1);
  useLoop(
    ref,
    (t) => {
      if (fps <= 0) return;
      const f = Math.floor(t * fps);
      if (f !== last.current && turb.current) {
        last.current = f;
        turb.current.setAttribute('seed', String(f % 997));
      }
    },
    { restartKey },
  );
}

// ───────────────────────────────────────────────────────────── grain
export function GrainPreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const turb = useRef<SVGFETurbulenceElement>(null);
  const id = cleanId(`n${useId()}`);
  const contrast = num(v, 'contrast', 220) / 100;
  useSeed(ref, turb, bool(v, 'animated', true) ? 24 : 0, restartKey);
  return (
    <Stage stageRef={ref}>
      <SampleScene />
      <svg style={{ ...FULL, mixBlendMode: 'overlay', opacity: num(v, 'amount', 18) / 100 * 2.2 }}>
        <filter id={id}>
          <feTurbulence ref={turb} type="fractalNoise" baseFrequency={clamp(0.9 * (18 / num(v, 'size', 18)), 0.05, 2)} numOctaves={2} seed={1} />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR type="linear" slope={contrast} intercept={0.5 - contrast / 2} />
            <feFuncG type="linear" slope={contrast} intercept={0.5 - contrast / 2} />
            <feFuncB type="linear" slope={contrast} intercept={0.5 - contrast / 2} />
          </feComponentTransfer>
        </filter>
        <rect width="100%" height="100%" filter={`url(#${id})`} />
      </svg>
    </Stage>
  );
}

// ───────────────────────────────────────────────────────────── paper
export function PaperPreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const turb = useRef<SVGFETurbulenceElement>(null);
  const id = cleanId(`p${useId()}`);
  const d = hexToRgb(str(v, 'dark', '#B7A486')).map((x) => x / 255);
  const l = hexToRgb(str(v, 'light', '#F4EEE2')).map((x) => x / 255);
  useSeed(ref, turb, bool(v, 'boil', false) ? num(v, 'fps', 8) : 0, restartKey);
  return (
    <Stage stageRef={ref}>
      <SampleScene />
      <svg style={{ ...FULL, mixBlendMode: 'multiply', opacity: Math.min(1, (num(v, 'amount', 40) / 100) * 1.5) }}>
        <filter id={id}>
          <feTurbulence ref={turb} type="fractalNoise" baseFrequency={clamp(0.045 * (220 / num(v, 'scale', 220)), 0.002, 1)} numOctaves={5} seed={3} />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR type="table" tableValues={`${d[0]} ${l[0]}`} />
            <feFuncG type="table" tableValues={`${d[1]} ${l[1]}`} />
            <feFuncB type="table" tableValues={`${d[2]} ${l[2]}`} />
            <feFuncA type="discrete" tableValues="1" />
          </feComponentTransfer>
        </filter>
        <rect width="100%" height="100%" filter={`url(#${id})`} />
      </svg>
    </Stage>
  );
}

// ──────────────────────────────────────────────────────────── grunge
export function GrungePreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const turb = useRef<SVGFETurbulenceElement>(null);
  const id = cleanId(`d${useId()}`);
  const density = num(v, 'density', 30) / 100;
  useSeed(ref, turb, num(v, 'fps', 12), restartKey);
  const gain = 18;
  const cut = 0.7 - density * 0.16;
  return (
    <Stage stageRef={ref}>
      <SampleScene />
      <svg style={{ ...FULL, mixBlendMode: 'screen', opacity: num(v, 'amount', 45) / 100 * 1.6 }}>
        <filter id={id}>
          <feTurbulence ref={turb} type="fractalNoise" baseFrequency={clamp(0.3 * (45 / num(v, 'scale', 45)), 0.005, 2)} numOctaves={3} seed={7} />
          <feColorMatrix
            type="matrix"
            values={`0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  ${gain} 0 0 0 ${-gain * cut}`}
          />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${id})`} />
      </svg>
    </Stage>
  );
}

// ───────────────────────────────────────────────────────── scanlines
export function ScanlinesPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const lines = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const el = lines.current;
      if (!el) return;
      const sp = Math.max(1.5, num(v, 'spacing', 6) * k.current * 1.4);
      const th = Math.min(sp, Math.max(0.6, num(v, 'thickness', 2) * k.current * 1.4));
      const c = str(v, 'color', '#000000');
      el.style.backgroundImage = `repeating-linear-gradient(180deg, ${c} 0 ${px(th)}, transparent ${px(th)} ${px(sp)})`;
      el.style.backgroundPosition = `0 ${px((t * num(v, 'roll', 20) * k.current) % sp)}`;
      el.style.opacity = String(Math.min(1, (num(v, 'amount', 22) / 100) * 2.2));
    },
    { restartKey },
  );
  return (
    <Stage stageRef={ref}>
      <SampleScene label="CRT" />
      <div ref={lines} style={FULL} />
    </Stage>
  );
}

// ────────────────────────────────────────────────────────────── boil
export function BoilPreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const turb = useRef<SVGFETurbulenceElement>(null);
  const id = cleanId(`b${useId()}`);
  useSeed(ref, turb, num(v, 'fps', 8), restartKey);
  const amt = num(v, 'amount', 4) * 2.2 + (bool(v, 'roughen', true) ? num(v, 'border', 3) * 0.6 : 0);
  return (
    <Stage stageRef={ref} className="paperish">
      <svg style={FULL} viewBox="-240 -150 480 300">
        <filter id={id} x="-20%" y="-20%" width="140%" height="140%">
          <feTurbulence ref={turb} type="turbulence" baseFrequency={clamp(1.6 / num(v, 'size', 30), 0.005, 0.8)} numOctaves={2} seed={1} result="t" />
          <feDisplacementMap in="SourceGraphic" in2="t" scale={amt} xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <g filter={`url(#${id})`} fill="none" stroke="#1d1b22" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="-120" cy="-10" r="58" fill="#FFD447" />
          <path d="M-20 40 Q 30 -60 80 20 T 170 -10" />
          <path d="M40 -80 l14 28 30 4 -22 21 6 30 -28 -15 -27 15 5 -30 -22 -21 31 -4z" fill="#FF6B8B" />
          <text x="0" y="110" textAnchor="middle" fontSize="44" fontWeight="800" fill="#1d1b22" stroke="none" fontFamily="var(--font)">
            sketchy!
          </text>
        </g>
      </svg>
    </Stage>
  );
}

// ────────────────────────────────────────────────────────── vignette
export function VignettePreview({ v }: PreviewProps) {
  const { ref } = useStage();
  const size = num(v, 'size', 115);
  const inner = clamp(0.62 * (size / 115) - 0.25, 0, 0.95) * 100;
  const [r, g, b] = hexToRgb(str(v, 'color', '#000000'));
  return (
    <Stage stageRef={ref}>
      <SampleScene />
      <div
        style={{
          ...FULL,
          background: `radial-gradient(ellipse ${size * 0.62}% ${size * 0.62}% at 50% 50%, rgba(${r},${g},${b},0) ${inner}%, rgba(${r},${g},${b},1) 100%)`,
          opacity: num(v, 'amount', 55) / 100,
        }}
      />
    </Stage>
  );
}

// ──────────────────────────────────────────────────────────── leaks
export function LeakPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const blobs = useRef<Array<HTMLDivElement | null>>([]);
  const defs = useMemo(
    () => [
      { c: str(v, 'color1', '#FF6A00'), s: 0.95, x: -0.42, y: -0.3, ax: 0.18, ay: 0.12, ph: 0 },
      { c: str(v, 'color2', '#FF2D55'), s: 0.7, x: 0.45, y: 0.25, ax: 0.14, ay: 0.16, ph: 2.4 },
      { c: str(v, 'color3', '#FFD60A'), s: 0.55, x: -0.1, y: 0.42, ax: 0.2, ay: 0.1, ph: 4.1 },
    ],
    [v],
  );
  useLoop(
    ref,
    (t) => {
      const kk = k.current * 0.5;
      const CW = 1920 * kk;
      const CH = 1080 * kk;
      const w = 2 * Math.PI * num(v, 'speed', 0.12) * t;
      defs.forEach((L, i) => {
        const el = blobs.current[i];
        if (!el) return;
        const d = CH * L.s;
        el.style.width = px(d * 1.4);
        el.style.height = px(d);
        el.style.background = L.c;
        el.style.filter = `blur(${num(v, 'softness', 180) * kk}px)`;
        el.style.opacity = String(((70 + 30 * Math.sin(w * 1.7 + L.ph)) / 100) * (num(v, 'amount', 70) / 100));
        const x = CW * L.x + CW * L.ax * Math.sin(w + L.ph);
        const y = CH * L.y + CH * L.ay * Math.cos(w * 0.8 + L.ph);
        el.style.transform = `translate(-50%,-50%) translate(${px(x)}, ${px(y)})`;
      });
    },
    { restartKey },
  );
  return (
    <Stage stageRef={ref}>
      <SampleScene />
      {defs.map((_, i) => (
        <div
          key={i}
          ref={(e) => {
            blobs.current[i] = e;
          }}
          className="abs"
          style={{ borderRadius: '50%', mixBlendMode: 'screen' }}
        />
      ))}
    </Stage>
  );
}

// ═══════════════════════════════════════════════════════════════ TOOLS
function Graph({ d, children }: { d: string; children?: React.ReactNode }) {
  return (
    <svg style={FULL} viewBox="0 0 160 100" preserveAspectRatio="none">
      <path d="M10 85 H150 M10 15 H150" stroke="rgba(255,255,255,0.08)" strokeDasharray="2 3" />
      <path d={d} fill="none" stroke="url(#tg)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <defs>
        <linearGradient id="tg" x1="0" x2="1">
          <stop offset="0" stopColor="#8B5CF6" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
      </defs>
      {children}
    </svg>
  );
}

/** Value of a keyframed 0→1 move (0.25s→0.85s) plus Aura's inertial bounce. */
function springValue(t: number, amp: number, freq: number, decay: number) {
  const t0 = 0.25;
  const t1 = 0.85;
  if (t < t1) return clamp((t - t0) / (t1 - t0));
  const v = 1 / (t1 - t0);
  const tt = t - t1;
  return 1 + (v * amp * Math.sin(freq * tt * 2 * Math.PI)) / Math.exp(decay * tt);
}

export function SpringToolPreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const ball = useRef<SVGCircleElement>(null);
  const amp = num(v, 'amplitude', 0.06);
  const freq = num(v, 'frequency', 2.6);
  const decay = num(v, 'decay', 6);
  const D = 2.6;
  const d = useMemo(() => {
    let s = '';
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * D;
      s += `${i ? 'L' : 'M'}${10 + (i / 120) * 140} ${85 - springValue(t, amp, freq, decay) * 70}`;
    }
    return s;
  }, [amp, freq, decay]);
  useLoop(
    ref,
    (t) => {
      const tt = t % (D + 0.5);
      const val = springValue(Math.min(tt, D), amp, freq, decay);
      ball.current?.setAttribute('cx', String(10 + (Math.min(tt, D) / D) * 140));
      ball.current?.setAttribute('cy', String(85 - val * 70));
    },
    { restartKey, stillTime: 1.2 },
  );
  return (
    <Stage stageRef={ref}>
      <Graph d={d}>
        <circle ref={ball} r="4" fill="#fff" style={{ filter: 'drop-shadow(0 0 4px #22D3EE)' }} />
      </Graph>
    </Stage>
  );
}

function bezier(x1: number, y1: number, x2: number, y2: number) {
  const bx = (t: number) => 3 * (1 - t) ** 2 * t * x1 + 3 * (1 - t) * t * t * x2 + t ** 3;
  const by = (t: number) => 3 * (1 - t) ** 2 * t * y1 + 3 * (1 - t) * t * t * y2 + t ** 3;
  return (x: number) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const m = (lo + hi) / 2;
      if (bx(m) < x) lo = m;
      else hi = m;
    }
    return by((lo + hi) / 2);
  };
}

export function EaseToolPreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const ball = useRef<SVGCircleElement>(null);
  const x1 = num(v, 'outInfluence', 40) / 100;
  const x2 = 1 - num(v, 'inInfluence', 88) / 100;
  const f = useMemo(() => bezier(x1, 0, x2, 1), [x1, x2]);
  const d = `M10 85 C ${10 + x1 * 140} 85, ${10 + x2 * 140} 15, 150 15`;
  useLoop(
    ref,
    (t) => {
      const tt = (t % 2.2) / 1.6;
      const x = clamp(tt);
      ball.current?.setAttribute('cx', String(10 + x * 140));
      ball.current?.setAttribute('cy', String(85 - f(x) * 70));
    },
    { restartKey, stillTime: 0.8 },
  );
  return (
    <Stage stageRef={ref}>
      <Graph d={d}>
        <path d={`M10 85 L${10 + x1 * 140} 85 M150 15 L${10 + x2 * 140} 15`} stroke="rgba(255,255,255,0.35)" />
        <circle cx={10 + x1 * 140} cy={85} r="2.5" fill="#FBBF24" />
        <circle cx={10 + x2 * 140} cy={15} r="2.5" fill="#FBBF24" />
        <circle ref={ball} r="4" fill="#fff" style={{ filter: 'drop-shadow(0 0 4px #8B5CF6)' }} />
      </Graph>
    </Stage>
  );
}

function loopValue(mode: string, t: number) {
  const p = t % 1;
  const n = Math.floor(t);
  const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * x);
  switch (mode) {
    case 'pingpong':
      return n % 2 ? 1 - ease(p) : ease(p);
    case 'offset':
      return (n + ease(p)) / 3;
    case 'continue':
      return t < 1 ? ease(p) : 1 + (t - 1) * 0;
    default:
      return ease(p);
  }
}

export function LoopToolPreview({ v, restartKey }: PreviewProps) {
  const { ref } = useStage();
  const ball = useRef<SVGCircleElement>(null);
  const mode = str(v, 'mode', 'cycle');
  const d = useMemo(() => {
    let s = '';
    for (let i = 0; i <= 120; i++) {
      const t = (i / 120) * 3;
      s += `${i ? 'L' : 'M'}${10 + (i / 120) * 140} ${85 - Math.min(loopValue(mode, t), 1) * 70}`;
    }
    return s;
  }, [mode]);
  useLoop(
    ref,
    (t) => {
      const tt = t % 3;
      ball.current?.setAttribute('cx', String(10 + (tt / 3) * 140));
      ball.current?.setAttribute('cy', String(85 - Math.min(loopValue(mode, tt), 1) * 70));
    },
    { restartKey, stillTime: 1.4 },
  );
  return (
    <Stage stageRef={ref}>
      <Graph d={d}>
        <rect x="10" y="10" width="46.6" height="80" fill="rgba(139,92,246,0.08)" />
        <circle ref={ball} r="4" fill="#fff" style={{ filter: 'drop-shadow(0 0 4px #34D399)' }} />
      </Graph>
    </Stage>
  );
}

export function AnchorToolPreview({ restartKey }: PreviewProps) {
  const { ref } = useStage();
  const cross = useRef<SVGGElement>(null);
  useLoop(
    ref,
    (t) => {
      const p = clamp(((t % 2.6) - 0.5) / 0.9);
      const e = 1 - (1 - p) ** 3;
      cross.current?.setAttribute('transform', `translate(${-40 + 40 * e} ${-28 + 28 * e})`);
    },
    { restartKey, stillTime: 2 },
  );
  return (
    <Stage stageRef={ref}>
      <svg style={FULL} viewBox="-80 -50 160 100">
        <rect x="-40" y="-28" width="80" height="56" rx="10" fill="rgba(96,165,250,0.18)" stroke="#60A5FA" strokeWidth="1.5" />
        <g ref={cross} stroke="#fff" strokeWidth="1.5">
          <circle r="6" fill="none" />
          <path d="M-10 0 H10 M0 -10 V10" />
        </g>
      </svg>
    </Stage>
  );
}

export function CleanupToolPreview({ restartKey }: PreviewProps) {
  const { ref } = useStage();
  const rows = useRef<Array<HTMLDivElement | null>>([]);
  const items = ['Aura Glow | Pass 1', 'Aura Fade Up', 'Aura Glow | Radius', 'Aura Wave | Speed'];
  useLoop(
    ref,
    (t) => {
      const tt = t % 3.2;
      rows.current.forEach((r, i) => {
        if (!r) return;
        const p = clamp((tt - 0.6 - i * 0.18) / 0.35);
        const back = clamp((tt - 2.7) / 0.3);
        const gone = p * (1 - back);
        r.style.opacity = String(1 - gone);
        r.style.transform = `translateX(${gone * 30}px) scale(${1 - gone * 0.06})`;
      });
    },
    { restartKey, stillTime: 0.3 },
  );
  return (
    <Stage stageRef={ref}>
      <div className="pv-list">
        {items.map((s, i) => (
          <div
            key={s}
            ref={(e) => {
              rows.current[i] = e;
            }}
          >
            {s}
          </div>
        ))}
      </div>
    </Stage>
  );
}
