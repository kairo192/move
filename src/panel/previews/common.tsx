import { useRef, type ReactNode, type RefObject } from 'react';
import type { ParamValues, Preset } from '../../shared/presets';
import { useStageScale } from '../lib/ticker';

export interface PreviewProps {
  preset: Preset;
  v: ParamValues;
  restartKey?: number;
  big?: boolean;
}

export const num = (v: ParamValues, key: string, d: number): number => {
  const x = v[key];
  return typeof x === 'number' && Number.isFinite(x) ? x : d;
};
export const str = (v: ParamValues, key: string, d: string): string => {
  const x = v[key];
  return typeof x === 'string' && x !== '' ? x : d;
};
export const bool = (v: ParamValues, key: string, d: boolean): boolean => {
  const x = v[key];
  return typeof x === 'boolean' ? x : d;
};

/** Stage element + a live ref to its scale factor (1920-wide comp, zoomed 2×). */
export function useStage(): { ref: RefObject<HTMLDivElement | null>; k: RefObject<number>; size: RefObject<[number, number]> } {
  const ref = useRef<HTMLDivElement>(null);
  const k = useRef(0.2);
  const size = useRef<[number, number]>([200, 120]);
  useStageScale(ref, (s, w, h) => {
    k.current = s;
    size.current = [w, h];
  });
  return { ref, k, size };
}

export function Stage({
  stageRef,
  children,
  checker,
  className = '',
}: {
  stageRef: RefObject<HTMLDivElement | null>;
  children?: ReactNode;
  checker?: boolean;
  className?: string;
}) {
  return (
    <div ref={stageRef} className={`stage ${checker ? 'checker' : ''} ${className}`}>
      {children}
    </div>
  );
}

/** Deterministic PRNG so previews are stable frame to frame. */
export function rng(seed: number) {
  let s = Math.floor(seed * 9301 + 49297) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

/** A sample scene behind texture / glow previews. */
export function SampleScene({ label = 'AURA', alt = false }: { label?: string; alt?: boolean }) {
  return (
    <div className={`sample-scene ${alt ? 'alt' : ''}`} aria-hidden>
      <div className="ss-sun" />
      <div className="ss-hill a" />
      <div className="ss-hill b" />
      <div className="ss-label">{label}</div>
    </div>
  );
}
