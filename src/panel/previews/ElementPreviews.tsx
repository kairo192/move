import { useId, useMemo, useRef } from 'react';
import { clamp, ease, inOut, spring } from '../../shared/motion';
import { useLoop } from '../lib/ticker';
import { Stage, bool, num, rng, str, useStage, type PreviewProps } from './common';
import { springClock } from './ShapePreviews';
import { HEART_D } from './TransitionPreviews';

const FULL = { position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' } as const;

/** Catmull-Rom → cubic Bezier SVG path (same tangents as the host's smoothPath). */
function smooth(pts: number[][], closed = false) {
  const n = pts.length;
  let d = `M${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[closed ? (i + 2) % n : Math.min(i + 2, n - 1)];
    d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
  }
  return closed ? `${d} Z` : d;
}

/** Sets an SVG viewBox in comp pixels centred on the stage, so geometry can be authored like the host's. */
function useCompSvg() {
  const { ref, k, size } = useStage();
  const svg = useRef<SVGSVGElement>(null);
  const fit = () => {
    const [w, h] = size.current;
    const kk = k.current;
    svg.current?.setAttribute('viewBox', `${-w / 2 / kk} ${-h / 2 / kk} ${w / kk} ${h / kk}`);
  };
  return { ref, svg, fit };
}

// ───────────────────────────────────────────────────────── annotations
export function AnnotatePreview({ v, restartKey, preset }: PreviewProps) {
  const { ref, svg, fit } = useCompSvg();
  const parts = useRef<Array<SVGPathElement | null>>([]);
  const wobbleId = `wob${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const kind = str({ ...preset.fixed, ...v }, 'kind', 'arrow');
  const S = num(v, 'size', 360);
  const SW = num(v, 'strokeWidth', 14);
  const segs = useMemo((): Array<{ d: string; start: number; len: number; w: number; rot?: number }> => {
    if (kind === 'arrow') {
      const up = str(v, 'bend', 'up') === 'up';
      const p0 = [-S / 2, S * 0.18];
      const p1 = [S / 2, -S * 0.1];
      const o0 = up ? [S * 0.25, -S * 0.5] : [S * 0.25, S * 0.35];
      const i1 = up ? [-S * 0.35, -S * 0.15] : [-S * 0.35, S * 0.3];
      const l = Math.hypot(i1[0], i1[1]);
      const bk = [(i1[0] / l) * S * 0.17, (i1[1] / l) * S * 0.17];
      const rt = (q: number[], deg: number) => {
        const a = (deg * Math.PI) / 180;
        return [q[0] * Math.cos(a) - q[1] * Math.sin(a), q[0] * Math.sin(a) + q[1] * Math.cos(a)];
      };
      const h1 = rt(bk, 28);
      const h2 = rt(bk, -28);
      return [
        { d: `M${p0} C${p0[0] + o0[0]} ${p0[1] + o0[1]} ${p1[0] + i1[0]} ${p1[1] + i1[1]} ${p1[0]} ${p1[1]}`, start: 0, len: 0.85, w: SW },
        { d: `M${p1[0] + h1[0]} ${p1[1] + h1[1]} L${p1[0]} ${p1[1]} L${p1[0] + h2[0]} ${p1[1] + h2[1]}`, start: 0.8, len: 0.35, w: SW },
      ];
    }
    if (kind === 'circle') {
      const pts: number[][] = [];
      for (let i = 0; i <= 16; i++) {
        const a = ((-200 + (420 * i) / 16) * Math.PI) / 180;
        const kk = 1 + 0.05 * Math.sin(3 * a + 1) + (0.07 * i) / 16;
        pts.push([(S / 2) * kk * Math.cos(a), S * 0.36 * kk * Math.sin(a)]);
      }
      return [{ d: smooth(pts), start: 0, len: 1, w: SW, rot: -8 }];
    }
    if (kind === 'underline') {
      const line = (len: number, dy: number, amp: number) =>
        smooth(Array.from({ length: 7 }, (_, j) => [-len / 2 + (len * j) / 6, dy + amp * Math.sin(j * 1.35) - (S * 0.02 * j) / 6]));
      return [
        { d: line(S, 0, S * 0.03), start: 0, len: 0.6, w: SW },
        { d: line(S * 0.72, SW * 1.9, S * 0.018), start: 0.45, len: 0.6, w: SW * 0.75 },
      ];
    }
    const r = rng(5);
    const pts = Array.from({ length: 9 }, (_, i) => [-S / 2 + (S * i) / 8 + (r() - 0.5) * S * 0.04, (i % 2 ? 1 : -1) * S * (0.1 + r() * 0.05)]);
    return [{ d: `M${pts.map((p) => p.join(' ')).join(' L')}`, start: 0, len: 1, w: SW, rot: -4 }];
  }, [kind, S, SW, v]);
  useLoop(
    ref,
    (t) => {
      fit();
      const dur = Math.max(num(v, 'duration', 0.7), 0.01);
      const tt = (t % (num(v, 'delay', 0) + dur * 1.2 + 1.4)) - num(v, 'delay', 0);
      segs.forEach((s, i) => parts.current[i]?.setAttribute('stroke-dasharray', `${inOut((tt - dur * s.start) / (dur * s.len))} 1`));
    },
    { restartKey, stillTime: 3 },
  );
  return (
    <Stage stageRef={ref} className="light-stage">
      <div className="pv-note">your subject</div>
      <svg ref={svg} style={FULL}>
        {segs.map((s, i) => (
          <path
            key={i}
            ref={(e) => {
              parts.current[i] = e;
            }}
            d={s.d}
            fill="none"
            stroke={str(v, 'color', '#FF375F')}
            strokeWidth={s.w}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={1}
            strokeDasharray="0 1"
            transform={s.rot ? `rotate(${s.rot})` : undefined}
            style={bool(v, 'boil', true) ? { filter: `url(#${wobbleId})` } : undefined}
          />
        ))}
        <filter id={wobbleId}>
          <feTurbulence type="turbulence" baseFrequency="0.03" numOctaves="2" seed="2" />
          <feDisplacementMap in="SourceGraphic" scale="4" />
        </filter>
      </svg>
    </Stage>
  );
}

// ───────────────────────────────────────────────────────── focus frame
export function FocusPreview({ v, restartKey }: PreviewProps) {
  const { ref, svg, fit } = useCompSvg();
  const g = useRef<SVGGElement>(null);
  const rec = useRef<SVGGElement>(null);
  const W = num(v, 'width', 720) / 2;
  const H = num(v, 'height', 460) / 2;
  const c = Math.min(num(v, 'corner', 70), W, H);
  const d = `M${-W} ${-H + c} L${-W} ${-H} L${-W + c} ${-H} M${W - c} ${-H} L${W} ${-H} L${W} ${-H + c} M${W} ${H - c} L${W} ${H} L${W - c} ${H} M${-W + c} ${H} L${-W} ${H} L${-W} ${H - c}`;
  useLoop(
    ref,
    (t) => {
      fit();
      const ck = springClock(v, t, { out: false, hold: 2.2 });
      const s = 1 + 0.25 * (1 - ck.motion(0)) + 0.012 * Math.sin(t * 2.2);
      g.current?.setAttribute('transform', `scale(${s})`);
      if (g.current) g.current.style.opacity = String(ck.fade(0, 0.12));
      if (rec.current) rec.current.style.opacity = String((Math.floor(t * 1.6) % 2 === 0 ? 1 : 0.25) * ck.fade(0.2, 0.2));
    },
    { restartKey, stillTime: 2 },
  );
  const col = str(v, 'color', '#FFFFFF');
  const SW = num(v, 'strokeWidth', 8);
  return (
    <Stage stageRef={ref}>
      <div className="pv-fill" style={{ background: 'radial-gradient(60% 70% at 50% 45%, #3b3f58, #14141c)' }} />
      <svg ref={svg} style={FULL}>
        <g ref={g}>
          <path d={d} fill="none" stroke={col} strokeWidth={SW} strokeLinecap="round" strokeLinejoin="round" />
        </g>
        {bool(v, 'crosshair', true) && (
          <path d={`M${-c * 0.35} 0 H${c * 0.35} M0 ${-c * 0.35} V${c * 0.35}`} stroke={col} strokeWidth={SW * 0.5} opacity={0.7} strokeLinecap="round" />
        )}
        {bool(v, 'rec', true) && (
          <g ref={rec}>
            <circle cx={-W + c * 0.55} cy={-H + c * 0.55} r={SW * 1.3} fill="#FF3B30" />
            <text x={-W + c * 0.55 + SW * 2.4} y={-H + c * 0.55} dominantBaseline="middle" fill={col} fontSize={SW * 3.2} fontWeight={700} fontFamily="var(--font)">
              REC
            </text>
          </g>
        )}
      </svg>
    </Stage>
  );
}

// ──────────────────────────────────────────────────────────────── pin
export function PinPreview({ v, restartKey }: PreviewProps) {
  const { ref, svg, fit } = useCompSvg();
  const pin = useRef<SVGGElement>(null);
  const shadow = useRef<SVGEllipseElement>(null);
  const ripple = useRef<SVGEllipseElement>(null);
  const r = num(v, 'size', 120) / 2;
  const cy = -1.7 * r;
  useLoop(
    ref,
    (t) => {
      fit();
      const DUR = Math.max(num(v, 'duration', 0.9), 0.01);
      const tt = (t % (DUR + 2.6)) - num(v, 'delay', 0);
      const p = ease.bounce(tt / DUR);
      const lift = num(v, 'height', 420) * (1 - p);
      const ts = tt - DUR * 0.364;
      const q = ts > 0 ? 0.22 * Math.exp(-ts * 8) * Math.cos(ts * 25) : 0;
      pin.current?.setAttribute('transform', `translate(0 ${r - lift}) scale(${1 + q} ${1 - q})`);
      if (pin.current) pin.current.style.opacity = tt < 0 ? '0' : '1';
      shadow.current?.setAttribute('transform', `translate(0 ${r}) scale(${0.3 + 0.7 * p})`);
      if (shadow.current) shadow.current.style.opacity = String(tt < 0 ? 0 : 0.35 * p);
      let rq = (tt - DUR * 0.4) / 1.4;
      rq -= Math.floor(rq);
      const rs = tt < DUR * 0.4 ? 0 : 0.3 + 2.2 * rq;
      ripple.current?.setAttribute('transform', `translate(0 ${r}) scale(${rs})`);
      if (ripple.current) ripple.current.style.opacity = String(tt < DUR * 0.4 ? 0 : (1 - rq) * 0.8);
    },
    { restartKey, stillTime: 2 },
  );
  const col = str(v, 'color', '#FF375F');
  return (
    <Stage stageRef={ref}>
      <div className="pv-fill pv-map" />
      <svg ref={svg} style={FULL}>
        <ellipse ref={shadow} rx={r * 0.7} ry={r * 0.2} fill="#000" />
        <ellipse ref={ripple} rx={r} ry={r * 0.35} fill="none" stroke={col} strokeWidth={Math.max(1, r * 0.06)} />
        <g ref={pin}>
          <path
            d={`M0 0 C${-0.35 * r} ${-0.5 * r} ${-r} ${cy + 0.6 * r} ${-r} ${cy} C${-r} ${cy - 0.55 * r} ${-0.55 * r} ${cy - r} 0 ${cy - r} C${0.55 * r} ${cy - r} ${r} ${cy - 0.55 * r} ${r} ${cy} C${r} ${cy + 0.6 * r} ${0.35 * r} ${-0.5 * r} 0 0 Z`}
            fill={col}
          />
          <circle cy={cy} r={r * 0.375} fill={str(v, 'dot', '#FFFFFF')} />
        </g>
      </svg>
    </Stage>
  );
}

// ─────────────────────────────────────────────────────────── progress
export function ProgressPreview({ v, restartKey }: PreviewProps) {
  const { ref, svg, fit } = useCompSvg();
  const fill = useRef<SVGRectElement>(null);
  const knob = useRef<SVGCircleElement>(null);
  const W = num(v, 'width', 900);
  const H = num(v, 'height', 16);
  useLoop(
    ref,
    (t) => {
      fit();
      const dur = Math.max(num(v, 'duration', 3), 0.01);
      const tt = (t % (num(v, 'delay', 0) + dur + 1)) - num(v, 'delay', 0);
      const x = tt / dur;
      const e = str(v, 'easing', 'inout');
      const p = (num(v, 'target', 100) / 100) * (e === 'expo' ? ease.expo(x) : e === 'inout' ? inOut(x) : clamp(x));
      fill.current?.setAttribute('width', String(Math.max(W * p, 0.01)));
      knob.current?.setAttribute('cx', String(-W / 2 + W * p));
      knob.current?.setAttribute('r', String(H * 1.1 * clamp(tt / 0.25)));
    },
    { restartKey, stillTime: 2 },
  );
  const col = str(v, 'color', '#FF375F');
  return (
    <Stage stageRef={ref}>
      <svg ref={svg} style={FULL}>
        <rect x={-W / 2} y={-H / 2} width={W} height={H} rx={H / 2} fill={str(v, 'track', '#3A3A40')} />
        <rect ref={fill} x={-W / 2} y={-H / 2} height={H} rx={H / 2} fill={col} />
        {bool(v, 'knob', true) && <circle ref={knob} cy={0} fill="#fff" style={{ filter: `drop-shadow(0 0 6px ${col})` }} />}
      </svg>
    </Stage>
  );
}

// ───────────────────────────────────────────────────────────── cursor
const CURSOR = [[0, 0], [0, 1], [0.26, 0.76], [0.44, 1.12], [0.58, 1.05], [0.41, 0.7], [0.75, 0.7]];
export function CursorPreview({ v, restartKey }: PreviewProps) {
  const { ref, svg, fit } = useCompSvg();
  const ptr = useRef<SVGGElement>(null);
  const rip = useRef<SVGCircleElement>(null);
  const S = num(v, 'size', 70);
  useLoop(
    ref,
    (t) => {
      fit();
      const MT = Math.max(num(v, 'moveTime', 0.9), 0.01);
      const cyc = MT + 1.5;
      let tt = t - num(v, 'delay', 0);
      if (bool(v, 'loop', true) && tt > 0) tt -= Math.floor(tt / cyc) * cyc;
      else tt %= cyc;
      const m = inOut(tt / MT);
      const ct = tt - MT;
      const TR = num(v, 'travel', 360);
      const a = 1 - m;
      const x = TR * 0.8 * a;
      const y = TR * 0.5 * a - TR * 0.25 * Math.sin(Math.PI * m);
      const press = ct > 0 ? Math.exp(-(((ct - 0.08) / 0.07) ** 2)) : 0;
      ptr.current?.setAttribute('transform', `translate(${x} ${y}) scale(${1 - 0.14 * press})`);
      const q = clamp(ct / 0.55);
      const s = ct > 0 ? 0.2 + 2.6 * (1 - (1 - q) ** 3) : 0;
      rip.current?.setAttribute('transform', `translate(${x} ${y}) scale(${s})`);
      if (rip.current) rip.current.style.opacity = String(ct > 0 ? 1 - q : 0);
    },
    { restartKey, stillTime: 1.05 },
  );
  const ripple = str(v, 'ripple', '#0A84FF');
  return (
    <Stage stageRef={ref}>
      <div className="pv-fill pv-ui" />
      <svg ref={svg} style={FULL}>
        <circle ref={rip} r={S / 2} fill={ripple} fillOpacity={0.25} stroke={ripple} strokeWidth={S * 0.08} />
        <g ref={ptr}>
          <polygon
            points={CURSOR.map((p) => `${p[0] * S},${p[1] * S}`).join(' ')}
            fill={str(v, 'color', '#FFFFFF')}
            stroke="#000"
            strokeWidth={S * 0.05}
            strokeLinejoin="round"
            style={{ filter: 'drop-shadow(0 4px 6px rgba(0,0,0,.45))' }}
          />
        </g>
      </svg>
    </Stage>
  );
}

// ────────────────────────────────────────────────────────────── heart
export function HeartPreview({ v, restartKey }: PreviewProps) {
  const { ref, svg, fit } = useCompSvg();
  const heart = useRef<SVGPathElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  const dots = useRef<Array<SVGCircleElement | null>>([]);
  const S = num(v, 'size', 200);
  useLoop(
    ref,
    (t) => {
      fit();
      const ck = springClock(v, t, { out: false, hold: 1.6 });
      const T = ck.tt - num(v, 'delay', 0);
      const s = Math.max(spring(T - 0.05, num(v, 'response', 0.45), num(v, 'damping', 0.4)), 0);
      heart.current?.setAttribute('transform', `scale(${(s * S) / 200})`);
      const q = clamp(T / 0.45);
      ring.current?.setAttribute('r', String(T < 0 ? 0 : (S / 2) * (0.6 + 1.0 * (1 - (1 - q) ** 3))));
      ring.current?.setAttribute('stroke-width', String(S * 0.08 * (1 - q)));
      if (ring.current) ring.current.style.opacity = T < 0 || T > 0.45 ? '0' : '1';
      const dq = clamp((T - 0.08) / 0.5);
      dots.current.forEach((d, i) => {
        if (!d) return;
        const a = (i / 7) * 2 * Math.PI;
        const rr = S * 0.55 + S * 0.5 * (1 - (1 - dq) ** 3);
        d.setAttribute('cx', String(Math.cos(a) * rr));
        d.setAttribute('cy', String(Math.sin(a) * rr));
        d.setAttribute('r', String(T < 0.08 ? 0 : S * 0.045 * (1 - dq)));
      });
    },
    { restartKey, stillTime: 0.25 },
  );
  const acc = str(v, 'accent', '#FFD60A');
  return (
    <Stage stageRef={ref}>
      <svg ref={svg} style={FULL}>
        <circle ref={ring} fill="none" stroke={acc} />
        {Array.from({ length: 7 }, (_, i) => (
          <circle key={i} ref={(e) => { dots.current[i] = e; }} fill={acc} />
        ))}
        <path ref={heart} d={HEART_D} fill={str(v, 'color', '#FF375F')} />
      </svg>
    </Stage>
  );
}

// ─────────────────────────────────────────────────────────── sparkles
export function SparklesPreview({ v, restartKey }: PreviewProps) {
  const { ref, svg, fit } = useCompSvg();
  const items = useMemo(() => {
    const r = rng(Math.round(num(v, 'seed', 7)) || 7);
    const count = Math.round(clamp(num(v, 'count', 9), 1, 60));
    const area = num(v, 'area', 900);
    return Array.from({ length: count }, (_, i) => {
      const s = (num(v, "size", 60) * 1.8 * (0.45 + r() * 0.55)) / 2; // zoomed for legibility
      const ph = r();
      return { s, ph, x: (r() - 0.5) * area, y: (r() - 0.5) * area * 0.6, acc: i % 3 === 1 };
    });
  }, [v]);
  const els = useRef<Array<SVGPathElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      fit();
      items.forEach((it, i) => {
        const k = Math.max(0, Math.sin(2 * Math.PI * (t * num(v, 'speed', 0.8) + it.ph))) ** 2;
        els.current[i]?.setAttribute('transform', `translate(${it.x} ${it.y}) rotate(${t * 25 + it.ph * 90}) scale(${k * it.s})`);
      });
    },
    { restartKey, stillTime: 0.3 },
  );
  return (
    <Stage stageRef={ref}>
      <div className="pv-fill" style={{ background: 'radial-gradient(70% 70% at 50% 50%, #2b1d4d, #0e0b18)' }} />
      <svg ref={svg} style={FULL}>
        {items.map((it, i) => (
          <path
            key={i}
            ref={(e) => {
              els.current[i] = e;
            }}
            d="M0 -1 C0 -0.38 0.38 0 1 0 C0.38 0 0 0.38 0 1 C0 0.38 -0.38 0 -1 0 C-0.38 0 0 -0.38 0 -1 Z"
            fill={it.acc ? str(v, 'accent', '#FFE08A') : str(v, 'color', '#FFFFFF')}
            style={{ filter: 'drop-shadow(0 0 0.15px #fff)' }}
          />
        ))}
      </svg>
    </Stage>
  );
}

// ─────────────────────────────────────────────────────────── confetti
export function ConfettiPreview({ v, restartKey, preset }: PreviewProps) {
  const { ref, svg, fit } = useCompSvg();
  const rain = str({ ...preset.fixed, ...v }, 'mode', 'burst') === 'rain';
  const pieces = useMemo(() => {
    const r = rng(Math.round(num(v, 'seed', 3)) || 3);
    const count = Math.round(clamp(num(v, 'count', 40), 1, 200));
    const cols = [1, 2, 3, 4].map((i) => str(v, `color${i}`, '#fff'));
    return Array.from({ length: count }, (_, i) => {
      const w = num(v, 'size', 26) * (0.6 + r() * 0.6);
      const spin = (r() - 0.5) * 1440;
      const flut = 4 + r() * 8;
      const ph = r() * 6.28;
      if (rain) return { w, spin, flut, ph, c: cols[i % 4], x0: (r() - 0.5) * 1920, y0: -540 - 60 - r() * 1080, vy: 1080 * (0.22 + r() * 0.22), vx: 0, vy2: 0 };
      const ang = ((-90 + (r() - 0.5) * 70) * Math.PI) / 180;
      const vel = 1080 * (1.3 + r() * 0.8);
      return { w, spin, flut, ph, c: cols[i % 4], x0: 0, y0: 0, vy: 0, vx: Math.cos(ang) * vel, vy2: Math.sin(ang) * vel };
    });
  }, [v, rain]);
  const els = useRef<Array<SVGRectElement | null>>([]);
  useLoop(
    ref,
    (t) => {
      fit();
      const P = num(v, 'power', 100) / 100;
      const tt = rain ? t : t % 3.2;
      pieces.forEach((p, i) => {
        let x: number;
        let y: number;
        if (rain) {
          const span = 1080 + 240;
          const edge = 540 + 120;
          y = p.y0 + p.vy * P * tt;
          if (y > edge) y = y - edge - Math.floor((y - edge) / span) * span - edge;
          x = p.x0 + 40 * Math.sin(tt * (p.flut / 3) + p.ph);
        } else {
          x = p.vx * P * tt * Math.exp(-tt * 0.6);
          y = 540 + 40 + p.vy2 * P * tt + 0.5 * 1080 * 2.4 * tt * tt;
        }
        els.current[i]?.setAttribute('transform', `translate(${x} ${y}) rotate(${tt * p.spin}) scale(${Math.cos(tt * p.flut + p.ph)} 1)`);
      });
    },
    { restartKey, stillTime: 0.7 },
  );
  return (
    <Stage stageRef={ref}>
      <svg ref={svg} style={FULL}>
        {pieces.map((p, i) => (
          <rect key={i} ref={(e) => { els.current[i] = e; }} x={-p.w / 2} y={-p.w / 4} width={p.w} height={p.w / 2} rx={2} fill={p.c} />
        ))}
      </svg>
    </Stage>
  );
}

// ─────────────────────────────────────────────────────────── squiggle
export function SquigglePreview({ v, restartKey }: PreviewProps) {
  const { ref, svg, fit } = useCompSvg();
  const path = useRef<SVGPathElement>(null);
  useLoop(
    ref,
    (t) => {
      fit();
      const L = num(v, 'length', 700);
      const A = num(v, 'amplitude', 40);
      const K = num(v, 'waves', 4);
      const ph = t * num(v, 'speed', 0.6) * 2 * Math.PI;
      let d = '';
      for (let i = 0; i <= 48; i++) d += `${i ? 'L' : 'M'}${-L / 2 + (L * i) / 48} ${A * Math.sin((2 * Math.PI * K * i) / 48 - ph)}`;
      path.current?.setAttribute('d', d);
      const dur = Math.max(num(v, 'duration', 0.8), 0.01);
      path.current?.setAttribute('stroke-dasharray', `${inOut((t % (dur + 3)) / dur)} 1`);
    },
    { restartKey, stillTime: 2 },
  );
  return (
    <Stage stageRef={ref}>
      <svg ref={svg} style={FULL}>
        <path ref={path} fill="none" stroke={str(v, 'color', '#22D3EE')} strokeWidth={num(v, 'strokeWidth', 14)} strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
      </svg>
    </Stage>
  );
}
