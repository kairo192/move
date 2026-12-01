import { useCallback, useRef, useState } from 'react';
import { Check, TriangleAlert, X } from 'lucide-react';

export interface Toast {
  id: number;
  kind: 'ok' | 'warn' | 'err';
  title: string;
  details?: string[];
  leaving?: boolean;
}

export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => {
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 260);
  }, []);
  const push = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = ++seq.current;
      setToasts((list) => [...list.slice(-2), { ...t, id }]);
      const ms = t.kind === 'ok' ? 3200 : t.kind === 'warn' ? 7000 : 9000;
      setTimeout(() => dismiss(id), ms);
    },
    [dismiss],
  );
  return { toasts, push, dismiss };
}

export function Toasts({ toasts, dismiss }: { toasts: Toast[]; dismiss(id: number): void }) {
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <ToastView key={t.id} t={t} dismiss={dismiss} />
      ))}
    </div>
  );
}

function ToastView({ t, dismiss }: { t: Toast; dismiss(id: number): void }) {
  return (
    <div className={`toast ${t.kind} ${t.leaving ? 'leaving' : ''}`}>
      <div className="ic">{t.kind === 'ok' ? <Check size={13} strokeWidth={3} /> : t.kind === 'warn' ? <TriangleAlert size={12} /> : <X size={13} strokeWidth={3} />}</div>
      <div className="body">
        <b>{t.title}</b>
        {t.details && t.details.length > 0 && (
          <ul>
            {t.details.slice(0, 4).map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        )}
      </div>
      <button className="close" onClick={() => dismiss(t.id)} aria-label="Dismiss">
        <X size={13} />
      </button>
    </div>
  );
}
