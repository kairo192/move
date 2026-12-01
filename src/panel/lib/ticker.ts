import { useEffect, useRef, type RefObject } from 'react';

/**
 * One shared requestAnimationFrame loop for every preview on screen.
 * Subscribers only receive frames while their element is visible, and the
 * whole loop sleeps when the panel is hidden — previews cost ~nothing when
 * the user isn't looking at them.
 */
type Sub = (now: number) => void;
const subs = new Set<Sub>();
let raf = 0;

function frame(now: number) {
  subs.forEach((s) => s(now));
  raf = subs.size && !document.hidden ? requestAnimationFrame(frame) : 0;
}
function wake() {
  if (!raf && subs.size && !document.hidden) raf = requestAnimationFrame(frame);
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', wake);

export const reducedMotion = () =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Calls `draw(t)` every frame with seconds since start (or since `restartKey`
 * last changed) while `ref` is on screen. With reduced motion, draws a single
 * representative frame at `stillTime`.
 */
export function useLoop(
  ref: RefObject<Element | null>,
  draw: (t: number) => void,
  opts: { restartKey?: unknown; stillTime?: number } = {},
) {
  const drawRef = useRef(draw);
  drawRef.current = draw;
  const start = useRef(0);
  const visible = useRef(false);

  useEffect(() => {
    start.current = performance.now();
  }, [opts.restartKey]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reducedMotion()) {
      drawRef.current(opts.stillTime ?? 1.5);
      return;
    }
    start.current = performance.now();
    const io = new IntersectionObserver(([e]) => {
      visible.current = e.isIntersecting;
      if (visible.current) wake();
    });
    io.observe(el);
    const sub: Sub = (now) => {
      if (visible.current) drawRef.current((now - start.current) / 1000);
    };
    subs.add(sub);
    wake();
    return () => {
      subs.delete(sub);
      io.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Pixel scale of a preview stage relative to a 1920-wide comp (zoomed 2× for legibility). */
export function useStageScale(ref: RefObject<HTMLElement | null>, onScale: (k: number, w: number, h: number) => void) {
  const cb = useRef(onScale);
  cb.current = onScale;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      cb.current(w / 960, w, h);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
}
