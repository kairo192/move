import { useLayoutEffect, useMemo, useRef } from 'react';
import { clamp, ease, mixHex, progress, type EaseKind } from '../../shared/motion';
import type { ParamValues } from '../../shared/presets';
import { useLoop } from '../lib/ticker';
import { Stage, num, rng, str, bool, useStage, type PreviewProps } from './common';

interface Unit {
  s: string;
  idx: number; // -1 for whitespace (not animated, like "Characters Excluding Spaces")
}

function split(text: string, by: string): Unit[] {
  const parts = by === 'words' ? text.split(/(\s+)/) : by === 'lines' ? text.split(/(\n)/) : Array.from(text);
  let i = 0;
  return parts.filter((p) => p !== '').map((s) => ({ s, idx: /^\s+$/.test(s) ? -1 : i++ }));
}

const CHARSETS: Record<string, string> = {
  alnum: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789',
  hex: '0123456789ABCDEF',
  binary: '01',
  symbols: '!<>-_\\/[]{}=+*^?#%&@$',
};

const px = (n: number) => `${n}px`;

/** Same formatting as the host's counter expression. */
function formatCount(v: ParamValues, value: number): string {
  const dec = Math.round(clamp(num(v, 'decimals', 0), 0, 6));
  const sep = ({ comma: ',', space: ' ', none: '' } as Record<string, string>)[str(v, 'separator', 'comma')] ?? ',';
  let s = value.toFixed(dec);
  if (sep) {
    const parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, sep);
    s = parts.join('.');
  }
  const pre = typeof v.prefix === 'string' ? v.prefix : '';
  const suf = typeof v.suffix === 'string' ? v.suffix : '';
  return pre + s + suf;
}

export function TextPreview({ preset, v, restartKey }: PreviewProps) {
  const { ref: stage, k, size } = useStage();
  const box = useRef<HTMLDivElement>(null);
  const spans = useRef<Array<HTMLSpanElement | null>>([]);
  const fit = useRef(1);
  const id = preset.id;
  const text = str(v, 'text', 'Aura');
  const whole = id === 'text.decode' || id === 'text.counter' || id === 'text.highlight';
  const basedOn = ['text.typewriter', 'text.trackingIn', 'text.wave', 'text.shimmer', 'text.glitch'].includes(id) ? 'chars' : str(v, 'basedOn', 'chars');
  const units = useMemo(() => (whole ? [{ s: id === 'text.counter' ? formatCount(v, num(v, 'to', 25000)) : text, idx: 0 }] : split(text, basedOn)), [text, basedOn, id, whole, v]);
  const marker = useRef<HTMLElement>(null);
  const count = Math.max(1, units.reduce((m, u) => Math.max(m, u.idx + 1), 0));

  // Fit text to the stage width.
  useLayoutEffect(() => {
    fit.current = 1;
  }, [text, v.fontSize, v.font]);

  useLoop(
    stage,
    (t) => {
      const el = box.current;
      if (!el) return;
      const fs = num(v, 'fontSize', 110) * k.current;
      el.style.fontSize = `${fs * fit.current}px`;
      if (fit.current === 1) {
        el.style.letterSpacing = '0';
        const w = el.scrollWidth;
        const max = size.current[0] * 0.88;
        if (w > max && w > 0) fit.current = max / w;
        el.style.fontSize = `${fs * fit.current}px`;
      }
      const kk = k.current * fit.current;
      const color = str(v, 'color', '#FFFFFF');
      el.style.color = color;

      // ── v1.1 effects
      if (id === 'text.counter') {
        const dur = Math.max(num(v, 'duration', 2.2), 0.01);
        const delay = num(v, 'delay', 0);
        const cycle = delay + dur + 1.4;
        const p = ease.expo(((t % cycle) - delay) / dur);
        const s = spans.current[0];
        if (s) s.textContent = formatCount(v, num(v, 'from', 0) + (num(v, 'to', 25000) - num(v, 'from', 0)) * p);
        return;
      }
      if (id === 'text.highlight') {
        const dur = Math.max(num(v, 'duration', 0.7), 0.01);
        const delay = num(v, 'delay', 0.2);
        const cycle = delay + dur + 1.6;
        const p = ease.expo(((t % cycle) - delay) / dur);
        const m = marker.current;
        if (m) {
          const pad = num(v, 'padding', 24) * kk;
          const cov = num(v, 'coverage', 55) / 100;
          m.style.left = m.style.right = px(-pad);
          m.style.height = `${cov * 100}%`;
          m.style.bottom = '-6%';
          m.style.background = str(v, 'marker', '#FFD60A');
          m.style.borderRadius = px(num(v, 'roundness', 10) * kk);
          m.style.transform = `skewX(${-num(v, 'skew', -6)}deg) scaleX(${p})`;
        }
        return;
      }
      if (id === 'text.glitch') {
        const DUR = Math.max(num(v, 'duration', 1.4), 0.01);
        const tl = t - num(v, 'delay', 0);
        let env: number;
        if (bool(v, 'loop', false)) {
          const cyc = DUR + 2.5;
          const lt = tl - Math.floor(tl / cyc) * cyc;
          env = tl < 0 ? 0 : lt < DUR ? 1 - lt / DUR : 0;
        } else {
          const cyc = DUR + 1.5;
          const lt = tl % cyc;
          env = lt < 0 || lt > DUR ? 0 : 1 - lt / DUR;
        }
        const f = Math.floor(t * num(v, 'fps', 15));
        const den = num(v, 'density', 45) / 100;
        const accent = str(v, 'accent', '#00F0FF');
        units.forEach((u, i) => {
          const s = spans.current[i];
          if (!s || u.idx < 0) return;
          const r = rng(u.idx * 7919 + f + 1);
          const on = r() < den * env * 1.6 ? 1 : 0;
          const amt = on * (r() * 2 - 1);
          s.style.transform = `translateX(${num(v, 'intensity', 60) * kk * amt}px) skewX(${-25 * amt}deg)`;
          s.style.color = r() < den * env ? accent : color;
        });
        return;
      }

      // ── looping effects
      if (id === 'text.wave') {
        const F = num(v, 'speed', 0.8);
        const PH = num(v, 'phase', 0.08);
        units.forEach((u, i) => {
          const s = spans.current[i];
          if (!s || u.idx < 0) return;
          const w = Math.sin(2 * Math.PI * (F * t - u.idx * PH));
          s.style.transform = `translateY(${-num(v, 'amplitude', 22) * kk * w}px) rotate(${num(v, 'sway', 6) * w}deg)`;
        });
        return;
      }
      if (id === 'text.shimmer') {
        const W = Math.max(num(v, 'width', 2.5), 0.1);
        const SPD = Math.max(num(v, 'speed', 14), 0.01);
        const cycle = (count + 6 * W) / SPD + num(v, 'pause', 1.2);
        const tt = t - Math.floor(t / cycle) * cycle;
        const head = tt * SPD - 3 * W;
        const hl = str(v, 'highlight', '#FFFFFF');
        units.forEach((u, i) => {
          const s = spans.current[i];
          if (!s || u.idx < 0) return;
          const d = u.idx - head;
          const g = Math.exp(-(d * d) / (2 * W * W));
          s.style.color = mixHex(color, hl, g);
          s.style.textShadow = g > 0.05 ? `0 0 ${10 * kk * g}px ${hl}` : 'none';
        });
        return;
      }
      if (id === 'text.decode') {
        const per = Math.max(num(v, 'perChar', 45), 1) / 1000;
        const rate = Math.max(num(v, 'rate', 18), 0.1);
        const delay = num(v, 'delay', 0);
        const cycle = delay + text.length * per + 1.6;
        const tt = t % cycle;
        const done = Math.floor((tt - delay) / per);
        const r = rng(Math.floor(tt * rate) + 1);
        const cs = CHARSETS[str(v, 'charset', 'alnum')] ?? CHARSETS.alnum;
        let out = '';
        for (let i = 0; i < text.length; i++) {
          const c = text.charAt(i);
          out += c === ' ' || c === '\n' || i < done ? c : cs.charAt(Math.floor(r() * cs.length));
        }
        const s = spans.current[0];
        if (s) s.textContent = out;
        return;
      }

      // ── staggered reveals (identical math to AURA.revealExpr)
      const kind: EaseKind =
        id === 'text.typewriter' ? 'step' : id === 'text.pop' ? 'spring' : id === 'text.drop' ? 'bounce' : ((str(v, 'easing', 'expo') as EaseKind) ?? 'expo');
      const stagger = id === 'text.trackingIn' ? 0 : num(v, 'stagger', 35) / 1000;
      const dur = num(v, 'duration', 1);
      const resp = num(v, 'response', 0.55);
      const damp = num(v, 'damping', 0.6);
      const delay = num(v, 'delay', 0);
      const out = bool(v, 'animateOut', false);
      const settle = kind === 'spring' ? resp * 2.4 : kind === 'step' ? 0.3 : dur;
      const inTotal = delay + (count - 1) * stagger + settle;
      const outTotal = out ? (count - 1) * stagger + settle : 0;
      const outPoint = inTotal + 1.3 + outTotal;
      const cycle = outPoint + (out ? 0.4 : 0);
      const tt = t % cycle;

      let groupA = 0;
      units.forEach((u, i) => {
        const s = spans.current[i];
        if (!s || u.idx < 0) return;
        let p = progress(kind, tt - delay - u.idx * stagger, dur, resp, damp);
        if (out) p = Math.min(p, progress(kind, outPoint - tt - (count - 1 - u.idx) * stagger, dur, resp, damp));
        const a = 1 - p;
        groupA = a;
        const op = clamp(1 - a);
        s.style.opacity = String(op);
        switch (id) {
          case 'text.fadeUp': {
            const b = num(v, 'blur', 14) * kk * a;
            s.style.transform = `translateY(${num(v, 'rise', 60) * kk * a}px)`;
            s.style.filter = b > 0.05 ? `blur(${b}px)` : 'none';
            break;
          }
          case 'text.blurIn': {
            const b = num(v, 'blur', 30) * kk * a;
            s.style.transform = `scale(${1 + (num(v, 'scale', 140) / 100 - 1) * a})`;
            s.style.filter = b > 0.05 ? `blur(${b}px)` : 'none';
            break;
          }
          case 'text.maskRise':
            s.style.transform = `translateY(${(num(v, 'rise', 100) / 100) * 1.05 * a}em)`;
            s.style.opacity = '1';
            break;
          case 'text.drop':
            s.style.transform = `translateY(${-num(v, 'height', 320) * kk * a}px)`;
            break;
          case 'text.pop':
            s.style.transform = `translateY(${num(v, 'rise', 40) * kk * a}px) rotate(${num(v, 'rotation', 14) * a}deg) scale(${Math.max(0, 1 - a)})`;
            break;
          case 'text.trackingIn': {
            const b = num(v, 'blur', 10) * kk * a;
            s.style.filter = b > 0.05 ? `blur(${b}px)` : 'none';
            break;
          }
          default:
            break;
        }
      });
      if (id === 'text.trackingIn') el.style.letterSpacing = `${(num(v, 'spread', 90) * groupA) / 1000}em`;
    },
    { restartKey: `${restartKey}|${text}|${basedOn}`, stillTime: 6 },
  );

  return (
    <Stage stageRef={stage} className={id === 'text.highlight' ? 'light-stage' : ''}>
      <div ref={box} className={`preview-text ${id === 'text.maskRise' ? 'pv-mask' : ''} ${id === 'text.highlight' ? 'marked' : ''}`}>
        {id === 'text.highlight' && <i ref={marker} className="pv-marker" />}
        {units.map((u, i) => (
          <span
            key={`${i}-${u.s}`}
            ref={(el) => {
              spans.current[i] = el;
            }}
          >
            {u.s}
          </span>
        ))}
      </div>
    </Stage>
  );
}
