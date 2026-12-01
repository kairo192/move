import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import type { ColorParam, NumberParam, SelectParam, TextParam, ToggleParam } from '../../shared/presets';

const decimals = (step: number) => (step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step))));
const roundTo = (x: number, step: number) => {
  const d = decimals(step);
  return Number((Math.round(x / step) * step).toFixed(d));
};

/** Range + numeric field. Drag the label horizontally to scrub (Shift = fine). */
export function NumberControl({ p, value, onChange }: { p: NumberParam; value: number; onChange: (v: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const clampV = (x: number) => Math.min(p.max, Math.max(p.min, x));
  const fill = ((clampV(value) - p.min) / (p.max - p.min)) * 100;
  const scrub = useRef<{ x: number; v: number } | null>(null);

  const onDown = (e: RPointerEvent<HTMLLabelElement>) => {
    scrub.current = { x: e.clientX, v: value };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: RPointerEvent<HTMLLabelElement>) => {
    if (!scrub.current) return;
    const range = p.max - p.min;
    const per = (range / 220) * (e.shiftKey ? 0.1 : 1);
    onChange(clampV(roundTo(scrub.current.v + (e.clientX - scrub.current.x) * per, p.step)));
  };
  const onUp = () => {
    scrub.current = null;
  };

  const commit = () => {
    if (draft === null) return;
    const n = parseFloat(draft);
    if (Number.isFinite(n)) onChange(clampV(roundTo(n, p.step)));
    setDraft(null);
  };

  return (
    <div className="row">
      <label className="scrub" title={p.hint ?? 'Drag to scrub · Shift for fine'} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}>
        {p.label}
      </label>
      <div className="slider">
        <input
          type="range"
          min={p.min}
          max={p.max}
          step={p.step}
          value={clampV(value)}
          style={{ ['--fill' as string]: `${fill}%` }}
          onChange={(e) => onChange(Number(e.target.value))}
          aria-label={p.label}
        />
        <div className="num">
          <input
            value={draft ?? String(roundTo(value, p.step))}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault();
                const dir = e.key === 'ArrowUp' ? 1 : -1;
                onChange(clampV(roundTo(value + dir * p.step * (e.shiftKey ? 10 : 1), p.step)));
              }
            }}
            aria-label={`${p.label} value`}
          />
          {p.unit && <em>{p.unit}</em>}
        </div>
      </div>
      {p.hint && <div className="hint">{p.hint}</div>}
    </div>
  );
}

const HEX = /^#?[0-9a-f]{6}$/i;
export function ColorControl({ p, value, onChange }: { p: ColorParam; value: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div className="row">
      <label>{p.label}</label>
      <div className="color">
        <div className="swatch" style={{ background: value }}>
          <input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} aria-label={p.label} />
        </div>
        <input
          className="text-input hex"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (HEX.test(e.target.value)) onChange(`#${e.target.value.replace('#', '').toUpperCase()}`);
          }}
          onBlur={() => setDraft(value)}
          spellCheck={false}
        />
      </div>
    </div>
  );
}

export function ToggleControl({ p, value, onChange }: { p: ToggleParam; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="row">
      <label>{p.label}</label>
      <div>
        <button className={`switch ${value ? 'on' : ''}`} role="switch" aria-checked={value} aria-label={p.label} onClick={() => onChange(!value)}>
          <i />
        </button>
      </div>
      {p.hint && <div className="hint">{p.hint}</div>}
    </div>
  );
}

/** Segmented control for short option lists, native select otherwise. */
export function SelectControl({ p, value, onChange }: { p: SelectParam; value: string; onChange: (v: string) => void }) {
  const segmented = p.options.length <= 4 && p.options.every((o) => o.label.length <= 11);
  const wrap = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState({ left: 0, width: 0 });
  useLayoutEffect(() => {
    if (!segmented || !wrap.current) return;
    const idx = p.options.findIndex((o) => o.value === value);
    const btn = wrap.current.querySelectorAll('button')[Math.max(0, idx)] as HTMLElement | undefined;
    if (btn) setThumb({ left: btn.offsetLeft, width: btn.offsetWidth });
  }, [value, segmented, p.options]);
  return (
    <div className="row">
      <label>{p.label}</label>
      {segmented ? (
        <div className="seg" ref={wrap} role="radiogroup" aria-label={p.label}>
          <div className="thumb" style={thumb} />
          {p.options.map((o) => (
            <button key={o.value} className={o.value === value ? 'on' : ''} role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
              {o.label}
            </button>
          ))}
        </div>
      ) : (
        <select className="select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={p.label}>
          {p.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
      {p.hint && <div className="hint">{p.hint}</div>}
    </div>
  );
}

export function TextControl({ p, value, onChange }: { p: TextParam; value: string; onChange: (v: string) => void }) {
  return (
    <div className="row">
      <label>{p.label}</label>
      <input className="text-input" value={value} placeholder={p.placeholder} onChange={(e) => onChange(e.target.value)} spellCheck={false} aria-label={p.label} />
      {p.hint && <div className="hint">{p.hint}</div>}
    </div>
  );
}
