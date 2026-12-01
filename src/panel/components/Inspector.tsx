import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Info, MousePointerClick, RotateCcw, Star, Play, Zap } from 'lucide-react';
import { CATEGORIES, TARGET_HINT, defaultsOf, isVisible, type Param, type ParamValues, type Preset } from '../../shared/presets';
import type { HostContext } from '../lib/bridge';
import { CAT_ICON, catVars } from '../lib/theme';
import { previewFor } from '../previews';
import { ColorControl, NumberControl, SelectControl, TextControl, ToggleControl } from './controls';

interface Props {
  preset: Preset;
  values: ParamValues;
  ctx: HostContext | null;
  busy: boolean;
  fav: boolean;
  closing: boolean;
  onChange(values: ParamValues): void;
  onApply(): void;
  onClose(): void;
  onToggleFav(): void;
}

const MOD = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform) ? '⌘' : 'Ctrl';

/** Does the current AE selection satisfy what this preset needs? */
function selectionNote(preset: Preset, ctx: HostContext | null): string | null {
  if (!ctx || !ctx.hasComp || !ctx.selection) return null;
  const s = ctx.selection;
  if (preset.target === 'layers' && s.layers === 0) return 'Select one or more layers in the timeline first.';
  if ((preset.target === 'keyed-properties' || preset.target === 'keyframes') && s.properties === 0)
    return 'Select keyframed properties (or keyframes) in the timeline first.';
  return null;
}

function Control({ p, values, set }: { p: Param; values: ParamValues; set: (k: string, v: ParamValues[string]) => void }) {
  const v = values[p.key];
  switch (p.kind) {
    case 'number':
      return <NumberControl p={p} value={typeof v === 'number' ? v : p.default} onChange={(x) => set(p.key, x)} />;
    case 'color':
      return <ColorControl p={p} value={typeof v === 'string' ? v : p.default} onChange={(x) => set(p.key, x)} />;
    case 'toggle':
      return <ToggleControl p={p} value={typeof v === 'boolean' ? v : p.default} onChange={(x) => set(p.key, x)} />;
    case 'select':
      return <SelectControl p={p} value={typeof v === 'string' ? v : p.default} onChange={(x) => set(p.key, x)} />;
    case 'text':
      return <TextControl p={p} value={typeof v === 'string' ? v : p.default} onChange={(x) => set(p.key, x)} />;
  }
}

export function Inspector({ preset, values, ctx, busy, fav, closing, onChange, onApply, onClose, onToggleFav }: Props) {
  const Preview = previewFor(preset);
  const [replay, setReplay] = useState(0);
  const Icon = CAT_ICON[preset.category];
  const cat = CATEGORIES.find((c) => c.id === preset.category)!;
  const note = selectionNote(preset, ctx);
  const isDefault = useMemo(() => JSON.stringify(values) === JSON.stringify(defaultsOf(preset)), [values, preset]);

  const groups = useMemo(() => {
    const out: Array<{ name: string; params: Param[] }> = [];
    for (const p of preset.params) {
      if (!isVisible(p, values)) continue;
      const name = p.group ?? 'Settings';
      let g = out.find((x) => x.name === name);
      if (!g) out.push((g = { name, params: [] }));
      g.params.push(p);
    }
    return out;
  }, [preset, values]);

  const set = (k: string, v: ParamValues[string]) => onChange({ ...values, [k]: v });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) onApply();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onApply, onClose]);

  return (
    <div className={`inspector ${closing ? 'closing' : ''}`} style={catVars(preset.category)} role="dialog" aria-label={preset.name}>
      <div className="ins-head">
        <button className="icon-btn" onClick={onClose} aria-label="Back" title="Back (Esc)">
          <ChevronLeft size={18} />
        </button>
        <div className="title">
          <b>{preset.name}</b>
          <span>{preset.tagline}</span>
        </div>
        <span className="chip">
          <Icon size={11} />
          {cat.label}
        </span>
        <button className={`icon-btn ${fav ? 'active' : ''}`} onClick={onToggleFav} aria-label="Favorite" title="Favorite">
          <Star size={15} fill={fav ? 'currentColor' : 'none'} />
        </button>
      </div>

      <div className="ins-body">
        <div className="ins-stage">
          <Preview preset={preset} v={values} restartKey={replay} big />
          <span className="live">
            <i /> Live preview
          </span>
          <button className="replay" onClick={() => setReplay((r) => r + 1)}>
            <Play size={11} /> Replay
          </button>
        </div>

        <div className={`target ${note ? 'need' : ''}`}>
          {note ? <MousePointerClick size={14} /> : <Info size={14} />}
          <div>{note ?? TARGET_HINT[preset.target]}</div>
        </div>

        {groups.map((g) => (
          <div className="group" key={g.name}>
            <h4>{g.name}</h4>
            <div className="rows">
              {g.params.map((p) => (
                <Control key={p.key} p={p} values={values} set={set} />
              ))}
            </div>
          </div>
        ))}
        {preset.params.length === 0 && (
          <div className="group">
            <div className="rows" style={{ padding: 12, color: 'var(--muted)' }}>
              No settings — just select layers and apply.
            </div>
          </div>
        )}
      </div>

      <div className="ins-foot">
        <button className="btn" onClick={() => onChange(defaultsOf(preset))} disabled={isDefault} title="Reset to defaults">
          <RotateCcw size={14} />
        </button>
        <button className="btn primary" onClick={onApply} disabled={busy}>
          {busy ? <div className="spinner" /> : <Zap size={15} />}
          {busy ? 'Applying…' : 'Apply to comp'}
          {!busy && <span className="kbd">{MOD}↵</span>}
        </button>
      </div>
    </div>
  );
}
