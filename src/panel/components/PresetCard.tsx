import { memo } from 'react';
import { Star, Zap } from 'lucide-react';
import type { ParamValues, Preset } from '../../shared/presets';
import { catVars } from '../lib/theme';
import { previewFor } from '../previews';

interface Props {
  preset: Preset;
  values: ParamValues;
  index: number;
  fav: boolean;
  busy: boolean;
  onOpen(): void;
  onQuickApply(): void;
  onToggleFav(): void;
}

export const PresetCard = memo(function PresetCard({ preset, values, index, fav, busy, onOpen, onQuickApply, onToggleFav }: Props) {
  const Preview = previewFor(preset);
  return (
    <div
      className="card"
      style={{ ...catVars(preset.category), ['--i' as string]: index }}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onDoubleClick={(e) => {
        e.preventDefault();
        onQuickApply();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      aria-label={`${preset.name}: ${preset.tagline}`}
    >
      <Preview preset={preset} v={values} />
      <div className="meta">
        <div className="name">{preset.name}</div>
        <div className="tagline">{preset.tagline}</div>
      </div>
      <button
        className="quick"
        title="Quick apply with current settings (or double-click the card)"
        onClick={(e) => {
          e.stopPropagation();
          onQuickApply();
        }}
        aria-label={`Quick apply ${preset.name}`}
      >
        <Zap size={13} />
      </button>
      <button
        className={`fav ${fav ? 'on' : ''}`}
        title={fav ? 'Remove from favorites' : 'Add to favorites'}
        onClick={(e) => {
          e.stopPropagation();
          onToggleFav();
        }}
        aria-label={fav ? 'Unfavorite' : 'Favorite'}
      >
        <Star size={13} fill={fav ? 'currentColor' : 'none'} />
      </button>
      {busy && (
        <div className="busy">
          <div className="spinner" />
        </div>
      )}
    </div>
  );
});
