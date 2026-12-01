import type { ComponentType } from 'react';
import type { Preset } from '../../shared/presets';
import type { PreviewProps } from './common';
import { TextPreview } from './TextPreview';
import { CardsPreview, DotsPreview, PillPreview, RingsPreview, RipplePreview, SquirclePreview, TogglePreview } from './ShapePreviews';
import { GlassPreview, GlowPreview } from './GlowGlassPreviews';
import {
  BlindsTransitionPreview,
  CircleTransitionPreview,
  GlitchTransitionPreview,
  PanelsTransitionPreview,
  SwipeTransitionPreview,
  ZoomTransitionPreview,
} from './TransitionPreviews';
import {
  BlobPreview,
  BurstPreview,
  CheckPreview,
  EqualizerPreview,
  OrbitPreview,
  StaggerToolPreview,
  TypingPreview,
  WiggleToolPreview,
} from './ProPreviews';
import {
  AnchorToolPreview,
  BoilPreview,
  CleanupToolPreview,
  EaseToolPreview,
  GrainPreview,
  GrungePreview,
  LeakPreview,
  LoopToolPreview,
  PaperPreview,
  ScanlinesPreview,
  SpringToolPreview,
  VignettePreview,
} from './TextureToolPreviews';

const BY_ACTION: Record<string, ComponentType<PreviewProps>> = {
  'transition.circle': CircleTransitionPreview,
  'transition.panels': PanelsTransitionPreview,
  'transition.blinds': BlindsTransitionPreview,
  'transition.zoom': ZoomTransitionPreview,
  'transition.glitch': GlitchTransitionPreview,
  'transition.swipe': SwipeTransitionPreview,
  'shape.blob': BlobPreview,
  'shape.burst': BurstPreview,
  'shape.orbit': OrbitPreview,
  'shape.check': CheckPreview,
  'shape.equalizer': EqualizerPreview,
  'shape.typing': TypingPreview,
  'tools.stagger': StaggerToolPreview,
  'tools.wiggle': WiggleToolPreview,
  'shape.squircle': SquirclePreview,
  'shape.pill': PillPreview,
  'shape.rings': RingsPreview,
  'shape.dots': DotsPreview,
  'shape.ripple': RipplePreview,
  'shape.toggle': TogglePreview,
  'shape.cards': CardsPreview,
  'glow.deep': GlowPreview,
  'glass.panel': GlassPreview,
  'texture.grain': GrainPreview,
  'texture.paper': PaperPreview,
  'texture.grunge': GrungePreview,
  'texture.scanlines': ScanlinesPreview,
  'texture.boil': BoilPreview,
  'texture.vignette': VignettePreview,
  'texture.leak': LeakPreview,
  'tools.spring': SpringToolPreview,
  'tools.ease': EaseToolPreview,
  'tools.loop': LoopToolPreview,
  'tools.anchor': AnchorToolPreview,
  'tools.cleanup': CleanupToolPreview,
};

export function previewFor(preset: Preset): ComponentType<PreviewProps> {
  if (preset.category === 'text') return TextPreview;
  return BY_ACTION[preset.action] ?? TextPreview;
}

export type { PreviewProps };
