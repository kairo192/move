import { useRef } from 'react';
import { clamp, exitFactor, mixHex, spring } from '../../shared/motion';
import { useLoop } from '../lib/ticker';
import { Stage, bool, num, str, useStage, type PreviewProps } from './common';

/** Spring clock shared by the spring-driven rigs — same as AURA.motionHeader. */
export function springClock(v: PreviewProps['v'], t: number, opts: { out?: boolean; hold?: number; extra?: number } = {}) {
  const resp = num(v, 'response', 0.55);
  const damp = num(v, 'damping', 0.6);
  const delay = num(v, 'delay', 0);
  const out = opts.out ?? bool(v, 'animateOut', false);
  const settle = delay + resp * 2.4 + (opts.extra ?? 0);
  const outPoint = settle + (opts.hold ?? 1.3) + (out ? resp * 0.8 + 0.1 : 0);
  const cycle = outPoint + (out ? 0.45 : 0);
  const tt = t % cycle;
  const exit = (off: number) => (out ? exitFactor(outPoint - tt - off, resp * 0.8) : 1);
  const motion = (off = 0) => spring(tt - delay - off, resp, damp) * exit(off);
  const fade = (off: number, d: number) => clamp((tt - delay - off) / d) * exit(off);
  return { tt, motion, fade, cycle };
}

const px = (n: number) => `${n}px`;
export function put(el: HTMLElement | null, x: number, y: number, rest = '') {
  if (el) el.style.transform = `translate(-50%, -50%) translate(${px(x)}, ${px(y)}) ${rest}`;
}

// ───────────────────────────────────────────────────────────── squircle
export function SquirclePreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const el = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const e = el.current;
      if (!e) return;
      const S = num(v, 'size', 360) * k.current;
      const c = springClock(v, t);
      const s = c.motion(0);
      e.style.width = e.style.height = px(S);
      e.style.borderRadius = px((S * num(v, 'roundness', 23)) / 100);
      const a = str(v, 'colorA', '#5E5CE6');
      e.style.background = bool(v, 'gradient', true) ? `linear-gradient(135deg, ${a}, ${str(v, 'colorB', '#FF6BD6')})` : a;
      e.style.boxShadow = bool(v, 'shadow', true)
        ? `0 ${26 * k.current}px ${80 * k.current}px rgba(0,0,0,0.45), inset 0 ${2 * k.current}px 0 rgba(255,255,255,0.25)`
        : 'none';
      e.style.opacity = String(c.fade(0, 0.12));
      put(e, 0, 0, `rotate(${(1 - s) * num(v, 'rotation', -14)}deg) scale(${Math.max(0, s)})`);
    },
    { restartKey, stillTime: 3 },
  );
  return (
    <Stage stageRef={ref}>
      <div ref={el} className="abs" />
    </Stage>
  );
}

// ────────────────────────────────────────────────────────────────── pill
export function PillPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const pill = useRef<HTMLDivElement>(null);
  const dot = useRef<HTMLDivElement>(null);
  const bars = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const kk = k.current;
      const c = springClock(v, t, { out: bool(v, 'animateOut', true), hold: 1.6 });
      const s = c.motion(0);
      const W = Math.max(0, (num(v, 'startWidth', 130) + (num(v, 'endWidth', 400) - num(v, 'startWidth', 130)) * s) * kk);
      const H = Math.max(0, (num(v, 'startHeight', 38) + (num(v, 'endHeight', 92) - num(v, 'startHeight', 38)) * s) * kk);
      const show = clamp((s - 0.55) / 0.35);
      const p = pill.current!;
      p.style.width = px(W);
      p.style.height = px(H);
      p.style.borderRadius = px(Math.min(W, H) / 2);
      p.style.background = str(v, 'color', '#050507');
      put(p, 0, 0);
      const accent = str(v, 'accent', '#30D158');
      const d = dot.current!;
      d.style.width = d.style.height = px(H * 0.3);
      d.style.background = accent;
      d.style.opacity = String(show);
      d.style.boxShadow = `0 0 ${H * 0.25}px ${accent}`;
      put(d, W / 2 - H / 2, 0, `scale(${1 + 0.1 * Math.sin(t * 5)})`);
      bars.current.forEach((b, i) => {
        if (!b) return;
        b.style.width = px(H * 0.075);
        b.style.height = px(H * (0.14 + 0.24 * Math.abs(Math.sin(t * (4.2 + i * 1.3) + i * 1.7))));
        b.style.borderRadius = px(H * 0.04);
        b.style.background = accent;
        b.style.opacity = String(show);
        put(b, -W / 2 + H * 0.5 + i * H * 0.13, 0);
      });
    },
    { restartKey, stillTime: 3 },
  );
  return (
    <Stage stageRef={ref}>
      <div ref={pill} className="abs" style={{ boxShadow: '0 10px 30px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(255,255,255,0.06)' }} />
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          ref={(e) => {
            bars.current[i] = e;
          }}
          className="abs"
        />
      ))}
      <div ref={dot} className="abs" style={{ borderRadius: '50%' }} />
    </Stage>
  );
}

// ───────────────────────────────────────────────────────────────── rings
export function RingsPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const svg = useRef<SVGSVGElement>(null);
  const arcs = useRef<Array<SVGCircleElement | null>>([]);
  const S = num(v, 'size', 440);
  const T = num(v, 'thickness', 46);
  const gap = T * 0.14;
  const rings = [0, 1, 2]
    .map((i) => ({ i, d: S - i * 2 * (T + gap), color: str(v, `color${i + 1}`, '#fff'), pct: num(v, `ring${i + 1}`, 50) }))
    .filter((r) => r.d > T);
  useLoop(
    ref,
    (t) => {
      if (svg.current) svg.current.style.width = px((S + 2 * T) * k.current);
      const c = springClock(v, t, { out: false, hold: 1.6, extra: num(v, 'stagger', 0.12) * 2 });
      rings.forEach((r) => {
        const a = arcs.current[r.i];
        if (!a) return;
        const end = clamp(c.motion(r.i * num(v, 'stagger', 0.12)) * r.pct, 0, 100);
        a.setAttribute('stroke-dasharray', `${end} 100`);
        a.style.opacity = end < 0.2 ? '0' : '1';
      });
    },
    { restartKey, stillTime: 4 },
  );
  return (
    <Stage stageRef={ref}>
      <svg ref={svg} className="abs" style={{ transform: 'translate(-50%,-50%)' }} viewBox={`${-S / 2 - T} ${-S / 2 - T} ${S + 2 * T} ${S + 2 * T}`}>
        {rings.map((r) => (
          <g key={r.i} transform="rotate(-90)">
            <circle r={r.d / 2} fill="none" stroke={r.color} strokeOpacity={num(v, 'track', 22) / 100} strokeWidth={T} />
            <circle
              ref={(e) => {
                arcs.current[r.i] = e;
              }}
              r={r.d / 2}
              fill="none"
              stroke={r.color}
              strokeWidth={T}
              strokeLinecap="round"
              pathLength={100}
              strokeDasharray="0 100"
              style={{ filter: `drop-shadow(0 0 ${T * 0.15}px ${r.color})` }}
            />
          </g>
        ))}
      </svg>
    </Stage>
  );
}

// ────────────────────────────────────────────────────────────────── dots
export function DotsPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const n = Math.round(clamp(num(v, 'count', 3), 1, 9));
  const dots = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const kk = k.current;
      const S = num(v, 'size', 30) * kk;
      for (let i = 0; i < n; i++) {
        const d = dots.current[i];
        if (!d) continue;
        let p = t * num(v, 'speed', 1.1) - i * num(v, 'phase', 0.14);
        p -= Math.floor(p);
        const h = p < 0.5 ? Math.sin((Math.PI * p) / 0.5) : 0;
        d.style.width = d.style.height = px(S);
        d.style.background = str(v, 'color', '#FFFFFF');
        put(d, (i - (n - 1) / 2) * num(v, 'spacing', 50) * kk, -num(v, 'amplitude', 30) * kk * h, `scale(${1 - 0.08 * h}, ${1 + 0.08 * h})`);
      }
    },
    { restartKey, stillTime: 0.3 },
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

// ──────────────────────────────────────────────────────────────── ripple
export function RipplePreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const n = Math.round(clamp(num(v, 'rings', 3), 1, 8));
  const waves = useRef<Array<HTMLDivElement | null>>([]);
  const core = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const kk = k.current;
      const M = num(v, 'size', 560);
      const C = num(v, 'core', 96);
      const P = Math.max(num(v, 'period', 2.4), 0.05);
      const color = str(v, 'color', '#0A84FF');
      const startK = Math.min(C / M, 0.95);
      for (let i = 0; i < n; i++) {
        const w = waves.current[i];
        if (!w) continue;
        let p = t / P + i / n;
        p -= Math.floor(p);
        const s = startK + (1 - startK) * p;
        w.style.width = w.style.height = px(M * kk * s);
        w.style.borderWidth = px(num(v, 'strokeWidth', 5) * kk);
        w.style.borderColor = color;
        w.style.opacity = String((1 - p) ** 2);
        put(w, 0, 0);
      }
      const c = core.current!;
      const b = Math.sin((2 * Math.PI * t) / P);
      c.style.width = c.style.height = px(C * kk);
      c.style.background = color;
      c.style.boxShadow = `0 0 ${C * kk * 0.5}px ${color}`;
      put(c, 0, 0, `scale(${1 + 0.05 * b})`);
    },
    { restartKey, stillTime: 0.8 },
  );
  return (
    <Stage stageRef={ref}>
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          ref={(e) => {
            waves.current[i] = e;
          }}
          className="abs"
          style={{ borderRadius: '50%', borderStyle: 'solid' }}
        />
      ))}
      <div ref={core} className="abs" style={{ borderRadius: '50%' }} />
    </Stage>
  );
}

// ──────────────────────────────────────────────────────────────── toggle
export function TogglePreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const track = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  useLoop(
    ref,
    (t) => {
      const kk = k.current;
      const W = num(v, 'width', 240) * kk;
      const H = W * 0.6;
      const KD = H - 2 * H * 0.08;
      const TR = W / 2 - H / 2;
      const resp = num(v, 'response', 0.45);
      const damp = num(v, 'damping', 0.68);
      const t1 = num(v, 'toggleAt', 0.6);
      const back = num(v, 'toggleBack', 0);
      const t2 = back > t1 ? back : t1 + resp * 2.4 + 0.9; // preview always returns so it loops
      const cycle = t2 + resp * 2.4 + 0.6;
      const tt = t % cycle;
      const state = (x: number) => spring(x - t1, resp, damp) - spring(x - t2, resp, damp);
      const s = state(tt);
      const vel = Math.abs(state(tt + 0.01) - s) / 0.01;
      const kOn = clamp(s);
      const tr = track.current!;
      tr.style.width = px(W);
      tr.style.height = px(H);
      tr.style.borderRadius = px(H / 2);
      tr.style.background = mixHex(str(v, 'offColor', '#3A3A3F'), str(v, 'onColor', '#34C759'), kOn);
      put(tr, 0, 0);
      const kn = knob.current!;
      const stretch = KD * 0.35 * Math.min(vel / 5, 1);
      kn.style.width = px(KD + stretch);
      kn.style.height = px(KD);
      kn.style.borderRadius = px(KD / 2);
      kn.style.background = str(v, 'knobColor', '#FFFFFF');
      put(kn, -TR + 2 * TR * clamp(s, -0.12, 1.12), 0);
    },
    { restartKey, stillTime: 2 },
  );
  return (
    <Stage stageRef={ref}>
      <div ref={track} className="abs" style={{ boxShadow: '0 12px 30px rgba(0,0,0,0.35)' }} />
      <div ref={knob} className="abs" style={{ boxShadow: '0 3px 10px rgba(0,0,0,0.35)' }} />
    </Stage>
  );
}

// ───────────────────────────────────────────────────────────────── cards
export function CardsPreview({ v, restartKey }: PreviewProps) {
  const { ref, k } = useStage();
  const n = Math.round(clamp(num(v, 'count', 3), 1, 8));
  const cards = useRef<Array<HTMLDivElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      const kk = k.current;
      const W = num(v, 'width', 560) * kk;
      const H = num(v, 'height', 124) * kk;
      const gap = 18 * kk;
      const stag = num(v, 'stagger', 0.09);
      const c = springClock(v, t, { out: false, hold: 1.4, extra: stag * n });
      for (let i = 0; i < n; i++) {
        const el = cards.current[i];
        if (!el) continue;
        const s = c.motion(i * stag);
        const y = (i - (n - 1) / 2) * (H + gap);
        el.style.width = px(W);
        el.style.height = px(H);
        el.style.borderRadius = px(Math.min(num(v, 'radius', 30) * kk, H / 2));
        el.style.background = str(v, 'color', '#F5F5F7');
        el.style.opacity = String(c.fade(i * stag, 0.22));
        el.style.setProperty('--h', px(H));
        el.style.setProperty('--accent', str(v, 'accent', '#FF9F0A'));
        put(el, 0, y + num(v, 'rise', 240) * kk * (1 - s));
      }
    },
    { restartKey, stillTime: 3 },
  );
  return (
    <Stage stageRef={ref}>
      {Array.from({ length: n }, (_, i) => (
        <div
          key={i}
          ref={(e) => {
            cards.current[i] = e;
          }}
          className="abs pv-card"
        >
          <i />
          <b />
          <s />
        </div>
      ))}
    </Stage>
  );
}
