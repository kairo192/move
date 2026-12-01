import { useCallback, useEffect, useState } from 'react';
import type { ParamValues } from '../../shared/presets';

/** Tiny localStorage-backed state (CEP persists localStorage per extension). */
const KEY = 'aura-fx:v1:';

function read<T>(k: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(KEY + k);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(k: string, v: unknown) {
  try {
    localStorage.setItem(KEY + k, JSON.stringify(v));
  } catch {
    /* storage full or disabled — non-fatal */
  }
}

export function usePersistent<T>(k: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => read(k, initial));
  useEffect(() => write(k, v), [k, v]);
  return [v, setV];
}

export interface Settings {
  atPlayhead: boolean;
}

export function useFavorites() {
  const [favs, setFavs] = usePersistent<string[]>('favorites', []);
  const toggle = useCallback(
    (id: string) => setFavs((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id])),
    [setFavs],
  );
  return { favs, toggle, isFav: (id: string) => favs.includes(id) };
}

/** Per-preset parameter overrides, remembered between sessions. */
export function useParamMemory() {
  const [mem, setMem] = usePersistent<Record<string, ParamValues>>('params', {});
  const save = useCallback(
    (id: string, values: ParamValues) => setMem((m) => ({ ...m, [id]: values })),
    [setMem],
  );
  const clear = useCallback(
    (id: string) =>
      setMem((m) => {
        const next = { ...m };
        delete next[id];
        return next;
      }),
    [setMem],
  );
  return { mem, save, clear };
}
