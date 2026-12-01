import { Brush, Clapperboard, Layers, Shapes, Sparkles, Star, Type, Wrench, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { Category } from '../../shared/presets';
import { hexToRgb } from '../../shared/motion';

export const CAT_COLOR: Record<Category | 'favorites', string> = {
  text: '#A78BFA',
  transitions: '#FB7185',
  shapes: '#60A5FA',
  glow: '#F472B6',
  glass: '#22D3EE',
  texture: '#FBBF24',
  tools: '#34D399',
  favorites: '#FBBF24',
};

export const CAT_ICON: Record<Category | 'favorites', LucideIcon> = {
  text: Type,
  transitions: Clapperboard,
  shapes: Shapes,
  glow: Sparkles,
  glass: Layers,
  texture: Brush,
  tools: Wrench,
  favorites: Star,
};

/** CSS custom properties for a category colour (no color-mix(): CEP's Chromium is too old). */
export function catVars(cat: Category | 'favorites'): CSSProperties {
  const hex = CAT_COLOR[cat];
  const [r, g, b] = hexToRgb(hex);
  return {
    '--cat': hex,
    '--cat-14': `rgba(${r},${g},${b},0.14)`,
    '--cat-25': `rgba(${r},${g},${b},0.25)`,
    '--tab-color': hex,
  } as CSSProperties;
}
