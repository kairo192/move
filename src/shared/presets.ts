/**
 * Aura FX preset catalogue — the single source of truth shared by the panel
 * UI (inspector + previews) and the test-suite (which runs every preset with
 * its defaults against a simulated After Effects).
 *
 * `action` is the ExtendScript function that implements the preset
 * (see src/host/*.jsx, registered with A.register()). Several presets may
 * share one action with different default parameters (e.g. glow looks).
 */

export type Category = 'text' | 'shapes' | 'glow' | 'glass' | 'texture' | 'tools';

interface BaseParam {
  key: string;
  label: string;
  hint?: string;
  /** Only show this control when another param has a given value. */
  showIf?: { key: string; equals: string | boolean | number | Array<string | boolean | number> };
  group?: string;
}
export interface NumberParam extends BaseParam {
  kind: 'number';
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: string;
}
export interface ColorParam extends BaseParam {
  kind: 'color';
  default: string;
}
export interface ToggleParam extends BaseParam {
  kind: 'toggle';
  default: boolean;
}
export interface SelectParam extends BaseParam {
  kind: 'select';
  default: string;
  options: Array<{ value: string; label: string }>;
}
export interface TextParam extends BaseParam {
  kind: 'text';
  default: string;
  placeholder?: string;
}
export type Param = NumberParam | ColorParam | ToggleParam | SelectParam | TextParam;
export type ParamValues = Record<string, string | number | boolean>;

export type Target =
  | 'text-or-new' //    selected text layers, or a new text layer
  | 'new' //            always builds new layers
  | 'layers-or-adjustment' // selected layers, or a new adjustment layer
  | 'layers' //         requires selected layers
  | 'keyed-properties' // requires selected properties with ≥2 keyframes
  | 'keyframes'; //     requires selected keyframes

export interface Preset {
  id: string;
  action: string;
  category: Category;
  name: string;
  tagline: string;
  tags: string[];
  target: Target;
  params: Param[];
  /** Fixed values sent to the host, not editable in the UI. */
  fixed?: ParamValues;
}

export const CATEGORIES: Array<{ id: Category; label: string; blurb: string }> = [
  { id: 'text', label: 'Text', blurb: 'Per-character animators driven by live expression controls' },
  { id: 'shapes', label: 'Shapes', blurb: 'Fluid, spring-physics shape animations in a modern UI style' },
  { id: 'glow', label: 'Glow', blurb: 'Exponential multi-pass glow with one-knob controls' },
  { id: 'glass', label: 'Glass', blurb: 'Glassmorphism rigs with real backdrop blur' },
  { id: 'texture', label: 'Texture', blurb: 'Procedural grain, paper, boil and light leaks' },
  { id: 'tools', label: 'Tools', blurb: 'Springs, easing, loops and cleanup utilities' },
];

// ───────────────────────────────────────────────────────────── param helpers
const num = (
  key: string,
  label: string,
  def: number,
  min: number,
  max: number,
  step = 1,
  unit?: string,
  extra: Partial<NumberParam> = {},
): NumberParam => ({ kind: 'number', key, label, default: def, min, max, step, unit, ...extra });
const color = (key: string, label: string, def: string, extra: Partial<ColorParam> = {}): ColorParam => ({
  kind: 'color',
  key,
  label,
  default: def,
  ...extra,
});
const toggle = (key: string, label: string, def: boolean, extra: Partial<ToggleParam> = {}): ToggleParam => ({
  kind: 'toggle',
  key,
  label,
  default: def,
  ...extra,
});
const select = (
  key: string,
  label: string,
  def: string,
  options: Array<[string, string]>,
  extra: Partial<SelectParam> = {},
): SelectParam => ({
  kind: 'select',
  key,
  label,
  default: def,
  options: options.map(([value, l]) => ({ value, label: l })),
  ...extra,
});
const text = (key: string, label: string, def: string, extra: Partial<TextParam> = {}): TextParam => ({
  kind: 'text',
  key,
  label,
  default: def,
  ...extra,
});

const G_TEXT = 'New text layer';
const G_TIME = 'Timing';
const G_LOOK = 'Look';
const G_MOTION = 'Motion';

const textLayerParams = (sample = 'Make it move.', size = 110): Param[] => [
  text('text', 'Text', sample, { group: G_TEXT, hint: 'Used only when no text layer is selected' }),
  num('fontSize', 'Font size', size, 12, 400, 1, 'px', { group: G_TEXT }),
  color('color', 'Fill', '#FFFFFF', { group: G_TEXT }),
  text('font', 'Font', '', { group: G_TEXT, placeholder: 'Default font', hint: 'PostScript name, e.g. Inter-Bold' }),
];

const basedOn = (def: string) =>
  select('basedOn', 'Animate by', def, [
    ['chars', 'Characters'],
    ['words', 'Words'],
    ['lines', 'Lines'],
  ], { group: G_TIME });

const easingParams = (def: 'expo' | 'quart' | 'back' | 'spring', stagger: number, duration: number): Param[] => [
  num('stagger', 'Stagger', stagger, 0, 400, 1, 'ms', { group: G_TIME }),
  select('easing', 'Easing', def, [
    ['expo', 'Expo'],
    ['quart', 'Quart'],
    ['back', 'Back'],
    ['spring', 'Spring'],
  ], { group: G_TIME }),
  num('duration', 'Duration', duration, 0.05, 6, 0.05, 's', {
    group: G_TIME,
    showIf: { key: 'easing', equals: ['expo', 'quart', 'back'] },
  }),
  num('response', 'Response', 0.55, 0.1, 3, 0.01, 's', { group: G_TIME, showIf: { key: 'easing', equals: 'spring' } }),
  num('damping', 'Damping', 0.62, 0.1, 1, 0.01, '', { group: G_TIME, showIf: { key: 'easing', equals: 'spring' } }),
];

const delayOut = (): Param[] => [
  num('delay', 'Delay', 0, 0, 10, 0.05, 's', { group: G_TIME }),
  toggle('animateOut', 'Animate out', false, { group: G_TIME, hint: 'Mirrors the animation before the layer out-point' }),
];

const springParams = (response: number, damping: number): Param[] => [
  num('response', 'Response', response, 0.1, 3, 0.01, 's', { group: G_MOTION, hint: 'Roughly the period of the bounce' }),
  num('damping', 'Damping', damping, 0.1, 1, 0.01, '', { group: G_MOTION, hint: '1 = no overshoot' }),
  num('delay', 'Delay', 0, 0, 10, 0.05, 's', { group: G_MOTION }),
];

// ──────────────────────────────────────────────────────────────────── TEXT
const TEXT: Preset[] = [
  {
    id: 'text.fadeUp',
    action: 'text.fadeUp',
    category: 'text',
    name: 'Fade Up',
    tagline: 'Keynote-style rise with blur',
    tags: ['reveal', 'blur', 'clean', 'title'],
    target: 'text-or-new',
    params: [
      ...textLayerParams(),
      basedOn('chars'),
      ...easingParams('expo', 35, 1.0),
      ...delayOut(),
      num('rise', 'Rise', 60, 0, 400, 1, 'px', { group: G_LOOK }),
      num('blur', 'Blur', 14, 0, 100, 1, 'px', { group: G_LOOK }),
    ],
  },
  {
    id: 'text.blurIn',
    action: 'text.blurIn',
    category: 'text',
    name: 'Focus In',
    tagline: 'Words pull into focus from large',
    tags: ['blur', 'scale', 'words', 'cinematic'],
    target: 'text-or-new',
    params: [
      ...textLayerParams('Pure focus, every word.'),
      basedOn('words'),
      ...easingParams('expo', 110, 1.1),
      ...delayOut(),
      num('scale', 'Start scale', 140, 0, 400, 1, '%', { group: G_LOOK }),
      num('blur', 'Blur', 30, 0, 150, 1, 'px', { group: G_LOOK }),
    ],
  },
  {
    id: 'text.typewriter',
    action: 'text.typewriter',
    category: 'text',
    name: 'Typewriter',
    tagline: 'Characters appear one by one',
    tags: ['type', 'terminal', 'reveal'],
    target: 'text-or-new',
    params: [
      ...textLayerParams('Hello, world_', 96),
      num('stagger', 'Speed', 55, 5, 400, 1, 'ms / char', { group: G_TIME }),
      ...delayOut(),
    ],
  },
  {
    id: 'text.trackingIn',
    action: 'text.trackingIn',
    category: 'text',
    name: 'Tracking In',
    tagline: 'Wide cinematic letter-spacing settle',
    tags: ['tracking', 'cinematic', 'trailer'],
    target: 'text-or-new',
    params: [
      ...textLayerParams('HORIZON', 120),
      num('duration', 'Duration', 2.6, 0.2, 10, 0.05, 's', { group: G_TIME }),
      ...delayOut(),
      num('spread', 'Spread', 90, 0, 600, 1, '', { group: G_LOOK, hint: 'Extra tracking at the start' }),
      num('blur', 'Blur', 10, 0, 100, 1, 'px', { group: G_LOOK }),
    ],
    fixed: { easing: 'expo', basedOn: 'chars', stagger: 0 },
  },
  {
    id: 'text.pop',
    action: 'text.pop',
    category: 'text',
    name: 'Spring Pop',
    tagline: 'Bouncy per-letter scale with overshoot',
    tags: ['spring', 'bounce', 'playful', 'scale'],
    target: 'text-or-new',
    params: [
      ...textLayerParams('Boing!', 140),
      basedOn('chars'),
      num('stagger', 'Stagger', 45, 0, 400, 1, 'ms', { group: G_TIME }),
      num('response', 'Response', 0.5, 0.1, 3, 0.01, 's', { group: G_TIME }),
      num('damping', 'Damping', 0.5, 0.1, 1, 0.01, '', { group: G_TIME }),
      ...delayOut(),
      num('rise', 'Rise', 40, 0, 400, 1, 'px', { group: G_LOOK }),
      num('rotation', 'Rotation', 14, -180, 180, 1, '°', { group: G_LOOK }),
    ],
    fixed: { easing: 'spring' },
  },
  {
    id: 'text.wave',
    action: 'text.wave',
    category: 'text',
    name: 'Wave',
    tagline: 'Endless sine wave through letters',
    tags: ['loop', 'wave', 'playful'],
    target: 'text-or-new',
    params: [
      ...textLayerParams('~ good vibes ~'),
      num('amplitude', 'Amplitude', 22, 0, 300, 1, 'px', { group: G_MOTION }),
      num('speed', 'Speed', 0.8, 0.05, 6, 0.05, 'Hz', { group: G_MOTION }),
      num('phase', 'Phase / char', 0.08, 0, 1, 0.01, 'cycles', { group: G_MOTION }),
      num('sway', 'Sway', 6, 0, 90, 1, '°', { group: G_MOTION }),
    ],
  },
  {
    id: 'text.shimmer',
    action: 'text.shimmer',
    category: 'text',
    name: 'Shimmer',
    tagline: 'A light sweep that glides across',
    tags: ['loop', 'shine', 'premium', 'color'],
    target: 'text-or-new',
    params: [
      ...textLayerParams('Premium', 140).map((p): Param => (p.kind === 'color' && p.key === 'color' ? { ...p, default: '#8E8E9A' } : p)),
      color('highlight', 'Highlight', '#FFFFFF', { group: G_LOOK }),
      num('width', 'Width', 2.5, 0.3, 30, 0.1, 'chars', { group: G_LOOK }),
      num('speed', 'Speed', 14, 1, 120, 1, 'chars/s', { group: G_MOTION }),
      num('pause', 'Pause', 1.2, 0, 10, 0.1, 's', { group: G_MOTION }),
    ],
  },
  {
    id: 'text.decode',
    action: 'text.decode',
    category: 'text',
    name: 'Decode',
    tagline: 'Scrambled glyphs resolve left to right',
    tags: ['scramble', 'tech', 'hacker', 'glitch'],
    target: 'text-or-new',
    params: [
      ...textLayerParams('ACCESS GRANTED', 96),
      num('perChar', 'Resolve speed', 45, 5, 500, 1, 'ms / char', { group: G_TIME }),
      num('rate', 'Scramble rate', 18, 1, 60, 1, 'fps', { group: G_TIME }),
      num('delay', 'Delay', 0, 0, 10, 0.05, 's', { group: G_TIME }),
      select('charset', 'Glyphs', 'alnum', [
        ['alnum', 'A–Z 0–9'],
        ['hex', 'Hex'],
        ['binary', 'Binary'],
        ['symbols', 'Symbols'],
      ], { group: G_LOOK }),
    ],
  },
];

// ────────────────────────────────────────────────────────────────── SHAPES
const SHAPES: Preset[] = [
  {
    id: 'shape.squircle',
    action: 'shape.squircle',
    category: 'shapes',
    name: 'Squircle Pop',
    tagline: 'App-icon squircle springs into place',
    tags: ['icon', 'spring', 'gradient'],
    target: 'new',
    params: [
      num('size', 'Size', 360, 20, 2000, 1, 'px', { group: G_LOOK }),
      num('roundness', 'Corner', 23, 0, 50, 0.5, '%', { group: G_LOOK }),
      color('colorA', 'Color A', '#5E5CE6', { group: G_LOOK }),
      toggle('gradient', 'Gradient', true, { group: G_LOOK }),
      color('colorB', 'Color B', '#FF6BD6', { group: G_LOOK, showIf: { key: 'gradient', equals: true } }),
      toggle('shadow', 'Soft shadow', true, { group: G_LOOK }),
      num('rotation', 'Start rotation', -14, -180, 180, 1, '°', { group: G_MOTION }),
      ...springParams(0.55, 0.55),
      toggle('animateOut', 'Animate out', false, { group: G_MOTION }),
    ],
  },
  {
    id: 'shape.pill',
    action: 'shape.pill',
    category: 'shapes',
    name: 'Island Expand',
    tagline: 'Compact pill morphs into a live banner',
    tags: ['pill', 'morph', 'notification', 'ui'],
    target: 'new',
    params: [
      num('startWidth', 'Start width', 130, 10, 2000, 1, 'px', { group: G_LOOK }),
      num('startHeight', 'Start height', 38, 10, 1000, 1, 'px', { group: G_LOOK }),
      num('endWidth', 'End width', 400, 10, 2000, 1, 'px', { group: G_LOOK }),
      num('endHeight', 'End height', 92, 10, 1000, 1, 'px', { group: G_LOOK }),
      color('color', 'Fill', '#050507', { group: G_LOOK }),
      color('accent', 'Indicator', '#30D158', { group: G_LOOK }),
      ...springParams(0.5, 0.68),
      toggle('animateOut', 'Collapse at end', true, { group: G_MOTION }),
    ],
  },
  {
    id: 'shape.rings',
    action: 'shape.rings',
    category: 'shapes',
    name: 'Progress Rings',
    tagline: 'Concentric rings fill with spring',
    tags: ['progress', 'data', 'fitness', 'stroke'],
    target: 'new',
    params: [
      num('size', 'Size', 440, 40, 2000, 1, 'px', { group: G_LOOK }),
      num('thickness', 'Thickness', 46, 2, 200, 1, 'px', { group: G_LOOK }),
      num('ring1', 'Outer', 82, 0, 100, 1, '%', { group: 'Values' }),
      num('ring2', 'Middle', 64, 0, 100, 1, '%', { group: 'Values' }),
      num('ring3', 'Inner', 46, 0, 100, 1, '%', { group: 'Values' }),
      color('color1', 'Outer color', '#FF2D6F', { group: G_LOOK }),
      color('color2', 'Middle color', '#A6F23A', { group: G_LOOK }),
      color('color3', 'Inner color', '#2CE5F0', { group: G_LOOK }),
      num('track', 'Track opacity', 22, 0, 100, 1, '%', { group: G_LOOK }),
      num('stagger', 'Stagger', 0.12, 0, 2, 0.01, 's', { group: G_MOTION }),
      ...springParams(1.0, 0.82),
    ],
  },
  {
    id: 'shape.dots',
    action: 'shape.dots',
    category: 'shapes',
    name: 'Bounce Loader',
    tagline: 'Three dots, endless soft bounce',
    tags: ['loader', 'loop', 'dots'],
    target: 'new',
    params: [
      num('count', 'Dots', 3, 2, 9, 1, '', { group: G_LOOK }),
      num('size', 'Dot size', 30, 2, 300, 1, 'px', { group: G_LOOK }),
      num('spacing', 'Spacing', 50, 2, 600, 1, 'px', { group: G_LOOK }),
      color('color', 'Color', '#FFFFFF', { group: G_LOOK }),
      num('amplitude', 'Bounce height', 30, 0, 400, 1, 'px', { group: G_MOTION }),
      num('speed', 'Speed', 1.1, 0.1, 6, 0.05, 'Hz', { group: G_MOTION }),
      num('phase', 'Phase offset', 0.14, 0, 1, 0.01, 'cycles', { group: G_MOTION }),
    ],
  },
  {
    id: 'shape.ripple',
    action: 'shape.ripple',
    category: 'shapes',
    name: 'Ripple Pulse',
    tagline: 'Concentric waves radiating out',
    tags: ['loop', 'pulse', 'live', 'radar'],
    target: 'new',
    params: [
      num('rings', 'Waves', 3, 1, 8, 1, '', { group: G_LOOK }),
      num('size', 'Max size', 560, 40, 3000, 1, 'px', { group: G_LOOK }),
      num('core', 'Core size', 96, 0, 1000, 1, 'px', { group: G_LOOK }),
      num('strokeWidth', 'Stroke', 5, 0.5, 60, 0.5, 'px', { group: G_LOOK }),
      color('color', 'Color', '#0A84FF', { group: G_LOOK }),
      num('period', 'Period', 2.4, 0.2, 10, 0.05, 's', { group: G_MOTION }),
    ],
  },
  {
    id: 'shape.toggle',
    action: 'shape.toggle',
    category: 'shapes',
    name: 'Fluid Toggle',
    tagline: 'Switch knob stretches across with spring',
    tags: ['ui', 'switch', 'spring'],
    target: 'new',
    params: [
      num('width', 'Width', 240, 20, 2000, 1, 'px', { group: G_LOOK }),
      color('onColor', 'On', '#34C759', { group: G_LOOK }),
      color('offColor', 'Off', '#3A3A3F', { group: G_LOOK }),
      color('knobColor', 'Knob', '#FFFFFF', { group: G_LOOK }),
      num('toggleAt', 'Switch at', 0.6, 0, 20, 0.05, 's', { group: G_MOTION }),
      num('toggleBack', 'Switch back at', 0, 0, 30, 0.05, 's', { group: G_MOTION, hint: '0 = never' }),
      num('response', 'Response', 0.45, 0.1, 3, 0.01, 's', { group: G_MOTION }),
      num('damping', 'Damping', 0.68, 0.1, 1, 0.01, '', { group: G_MOTION }),
    ],
  },
  {
    id: 'shape.cards',
    action: 'shape.cards',
    category: 'shapes',
    name: 'Card Cascade',
    tagline: 'Notification cards stack in with stagger',
    tags: ['ui', 'cards', 'list', 'stagger'],
    target: 'new',
    params: [
      num('count', 'Cards', 3, 1, 8, 1, '', { group: G_LOOK }),
      num('width', 'Width', 560, 40, 2000, 1, 'px', { group: G_LOOK }),
      num('height', 'Height', 124, 20, 1000, 1, 'px', { group: G_LOOK }),
      num('radius', 'Corner', 30, 0, 200, 1, 'px', { group: G_LOOK }),
      color('color', 'Card', '#F5F5F7', { group: G_LOOK }),
      color('accent', 'Icon', '#FF9F0A', { group: G_LOOK }),
      num('rise', 'Rise', 240, 0, 2000, 1, 'px', { group: G_MOTION }),
      num('stagger', 'Stagger', 0.09, 0, 2, 0.01, 's', { group: G_MOTION }),
      ...springParams(0.6, 0.74),
    ],
  },
];

// ──────────────────────────────────────────────────────────────────── GLOW
const glowParams = (o: {
  radius: number;
  passes: number;
  intensity: number;
  falloff: number;
  threshold: number;
  colorMode: string;
  colorA: string;
  colorB: string;
  dimensions?: string;
}): Param[] => [
  num('radius', 'Radius', o.radius, 1, 200, 0.5, 'px', { group: 'Glow', hint: 'Base radius; every pass doubles it' }),
  num('passes', 'Passes', o.passes, 2, 8, 1, '', { group: 'Glow', hint: 'More passes = deeper, wider falloff' }),
  num('intensity', 'Intensity', o.intensity, 0, 4, 0.05, '', { group: 'Glow' }),
  num('falloff', 'Falloff', o.falloff, 0.1, 1, 0.01, '', { group: 'Glow', hint: 'Intensity multiplier per pass' }),
  num('threshold', 'Threshold', o.threshold, 0, 100, 1, '%', { group: 'Glow' }),
  select('dimensions', 'Direction', o.dimensions ?? 'both', [
    ['both', 'Radial'],
    ['horizontal', 'Horizontal'],
    ['vertical', 'Vertical'],
  ], { group: 'Glow' }),
  select('colorMode', 'Color', o.colorMode, [
    ['original', 'Original'],
    ['tint', 'Tint A → B'],
  ], { group: 'Color' }),
  color('colorA', 'Inner (A)', o.colorA, { group: 'Color', showIf: { key: 'colorMode', equals: 'tint' } }),
  color('colorB', 'Outer (B)', o.colorB, { group: 'Color', showIf: { key: 'colorMode', equals: 'tint' } }),
  select('target', 'Apply to', 'auto', [
    ['auto', 'Selected layers (or new adjustment)'],
    ['adjustment', 'New adjustment layer'],
  ], { group: 'Target' }),
];

const glowPreset = (
  id: string,
  name: string,
  tagline: string,
  tags: string[],
  o: Parameters<typeof glowParams>[0],
): Preset => ({
  id,
  action: 'glow.deep',
  category: 'glow',
  name,
  tagline,
  tags,
  target: 'layers-or-adjustment',
  params: glowParams(o),
});

const GLOW: Preset[] = [
  glowPreset('glow.deep', 'Deep Glow', 'Physically-inspired exponential falloff', ['bloom', 'light', 'neutral'], {
    radius: 10, passes: 6, intensity: 0.9, falloff: 0.65, threshold: 50, colorMode: 'original', colorA: '#FFFFFF', colorB: '#7C5CFF',
  }),
  glowPreset('glow.neon', 'Neon Tube', 'Hot core with saturated halo', ['neon', 'cyberpunk', 'sign'], {
    radius: 6, passes: 5, intensity: 1.4, falloff: 0.72, threshold: 35, colorMode: 'tint', colorA: '#FFD1F5', colorB: '#FF2BD6',
  }),
  glowPreset('glow.bloom', 'Soft Bloom', 'Dreamy highlights-only bloom', ['bloom', 'soft', 'dreamy'], {
    radius: 20, passes: 5, intensity: 0.55, falloff: 0.6, threshold: 72, colorMode: 'original', colorA: '#FFFFFF', colorB: '#FFFFFF',
  }),
  glowPreset('glow.ice', 'Ice Crystal', 'Cold cyan glow with white core', ['cold', 'cyan', 'clean'], {
    radius: 8, passes: 6, intensity: 1.1, falloff: 0.66, threshold: 45, colorMode: 'tint', colorA: '#E8FBFF', colorB: '#00B8FF',
  }),
  glowPreset('glow.solar', 'Solar Flare', 'Warm, intense and wide', ['warm', 'fire', 'sun'], {
    radius: 12, passes: 7, intensity: 1.3, falloff: 0.68, threshold: 40, colorMode: 'tint', colorA: '#FFF3C4', colorB: '#FF5A00',
  }),
  glowPreset('glow.streak', 'Anamorphic Streak', 'Horizontal lens-style light streak', ['lens', 'streak', 'cinematic'], {
    radius: 18, passes: 6, intensity: 1.0, falloff: 0.7, threshold: 55, colorMode: 'tint', colorA: '#DDF3FF', colorB: '#2F6BFF', dimensions: 'horizontal',
  }),
];

// ──────────────────────────────────────────────────────────────────── GLASS
const glassParams = (o: {
  width: number;
  height: number;
  radius: number;
  blur: number;
  frost: number;
  tint: string;
  border: number;
  sheen: number;
  label?: string;
}): Param[] => [
  num('width', 'Width', o.width, 20, 4000, 1, 'px', { group: 'Panel' }),
  num('height', 'Height', o.height, 20, 4000, 1, 'px', { group: 'Panel' }),
  num('radius', 'Corner', o.radius, 0, 1000, 1, 'px', { group: 'Panel' }),
  text('label', 'Label', o.label ?? '', { group: 'Panel', placeholder: 'Optional text inside the glass' }),
  num('blur', 'Backdrop blur', o.blur, 0, 300, 1, 'px', { group: 'Material' }),
  num('frost', 'Frost', o.frost, 0, 100, 1, '%', { group: 'Material', hint: 'Opacity of the tinted surface' }),
  color('tint', 'Tint', o.tint, { group: 'Material' }),
  num('sheen', 'Sheen', o.sheen, 0, 100, 1, '%', { group: 'Material', hint: 'Top-lit gradient on the surface' }),
  num('border', 'Edge light', o.border, 0, 100, 1, '%', { group: 'Material' }),
  num('borderWidth', 'Edge width', 1.5, 0, 20, 0.5, 'px', { group: 'Material' }),
  num('grain', 'Grain', 4, 0, 50, 1, '%', { group: 'Material' }),
  num('shadow', 'Shadow', 35, 0, 100, 1, '%', { group: 'Depth' }),
  num('shadowBlur', 'Shadow blur', 60, 0, 300, 1, 'px', { group: 'Depth' }),
  toggle('animateIn', 'Float in', true, { group: G_MOTION }),
  num('response', 'Response', 0.75, 0.1, 3, 0.01, 's', { group: G_MOTION, showIf: { key: 'animateIn', equals: true } }),
  num('damping', 'Damping', 0.8, 0.1, 1, 0.01, '', { group: G_MOTION, showIf: { key: 'animateIn', equals: true } }),
  num('delay', 'Delay', 0, 0, 10, 0.05, 's', { group: G_MOTION, showIf: { key: 'animateIn', equals: true } }),
  select('backdrop', 'Demo backdrop', 'auto', [
    ['auto', 'Only if comp is empty'],
    ['always', 'Always add'],
    ['never', 'Never'],
  ], { group: 'Scene', hint: 'Animated colour blobs so the glass has something to blur' }),
];

const glassPreset = (id: string, name: string, tagline: string, tags: string[], o: Parameters<typeof glassParams>[0]): Preset => ({
  id,
  action: 'glass.panel',
  category: 'glass',
  name,
  tagline,
  tags,
  target: 'new',
  params: glassParams(o),
});

const GLASS: Preset[] = [
  glassPreset('glass.frosted', 'Frosted Card', 'Classic light frosted panel', ['card', 'light', 'ui'], {
    width: 640, height: 400, radius: 48, blur: 40, frost: 14, tint: '#FFFFFF', border: 45, sheen: 35,
  }),
  glassPreset('glass.pill', 'Clear Pill', 'Thin, crisp capsule button', ['button', 'pill', 'minimal'], {
    width: 440, height: 120, radius: 60, blur: 26, frost: 10, tint: '#FFFFFF', border: 60, sheen: 45, label: 'Continue',
  }),
  glassPreset('glass.dark', 'Smoked Glass', 'Dark, moody, high-contrast', ['dark', 'moody', 'premium'], {
    width: 640, height: 400, radius: 40, blur: 55, frost: 38, tint: '#0B0B12', border: 22, sheen: 18,
  }),
  glassPreset('glass.aqua', 'Aqua Tint', 'Cool colour-tinted glass', ['tint', 'blue', 'fresh'], {
    width: 560, height: 560, radius: 120, blur: 48, frost: 20, tint: '#64D2FF', border: 50, sheen: 40,
  }),
];

// ────────────────────────────────────────────────────────────────── TEXTURE
const TEXTURE: Preset[] = [
  {
    id: 'texture.grain',
    action: 'texture.grain',
    category: 'texture',
    name: 'Film Grain',
    tagline: 'Organic animated grain overlay',
    tags: ['film', 'noise', 'analog'],
    target: 'new',
    params: [
      num('amount', 'Amount', 18, 0, 100, 1, '%', { group: G_LOOK }),
      num('size', 'Grain size', 18, 2, 200, 1, '%', { group: G_LOOK }),
      num('contrast', 'Contrast', 220, 50, 800, 1, '%', { group: G_LOOK }),
      toggle('animated', 'Animated', true, { group: G_MOTION }),
    ],
  },
  {
    id: 'texture.paper',
    action: 'texture.paper',
    category: 'texture',
    name: 'Paper',
    tagline: 'Warm fibrous print texture',
    tags: ['print', 'organic', 'warm'],
    target: 'new',
    params: [
      num('amount', 'Amount', 40, 0, 100, 1, '%', { group: G_LOOK }),
      num('scale', 'Fiber scale', 220, 10, 1000, 1, '%', { group: G_LOOK }),
      color('light', 'Paper', '#F4EEE2', { group: G_LOOK }),
      color('dark', 'Fiber', '#B7A486', { group: G_LOOK }),
      toggle('boil', 'Stop-motion boil', false, { group: G_MOTION }),
      num('fps', 'Boil rate', 8, 1, 30, 1, 'fps', { group: G_MOTION, showIf: { key: 'boil', equals: true } }),
    ],
  },
  {
    id: 'texture.grunge',
    action: 'texture.grunge',
    category: 'texture',
    name: 'Dust & Grunge',
    tagline: 'Specks and scratches that flicker',
    tags: ['dust', 'vintage', 'dirty'],
    target: 'new',
    params: [
      num('amount', 'Amount', 45, 0, 100, 1, '%', { group: G_LOOK }),
      num('density', 'Density', 30, 0, 100, 1, '%', { group: G_LOOK }),
      num('scale', 'Scale', 45, 5, 500, 1, '%', { group: G_LOOK }),
      num('fps', 'Flicker rate', 12, 0, 60, 1, 'fps', { group: G_MOTION, hint: '0 = static' }),
    ],
  },
  {
    id: 'texture.scanlines',
    action: 'texture.scanlines',
    category: 'texture',
    name: 'Scanlines',
    tagline: 'CRT lines with a slow roll',
    tags: ['crt', 'retro', 'screen'],
    target: 'new',
    params: [
      num('spacing', 'Spacing', 6, 2, 100, 1, 'px', { group: G_LOOK }),
      num('thickness', 'Thickness', 2, 0.5, 50, 0.5, 'px', { group: G_LOOK }),
      num('amount', 'Opacity', 22, 0, 100, 1, '%', { group: G_LOOK }),
      color('color', 'Color', '#000000', { group: G_LOOK }),
      num('roll', 'Roll speed', 20, -500, 500, 1, 'px/s', { group: G_MOTION }),
    ],
  },
  {
    id: 'texture.boil',
    action: 'texture.boil',
    category: 'texture',
    name: 'Hand-Drawn Boil',
    tagline: 'Wobbly line-boil on any layer',
    tags: ['sketch', 'cartoon', 'organic'],
    target: 'layers',
    params: [
      num('amount', 'Wobble', 4, 0, 50, 0.5, '', { group: G_LOOK }),
      num('size', 'Detail size', 30, 2, 300, 1, '', { group: G_LOOK }),
      toggle('roughen', 'Rough edges', true, { group: G_LOOK }),
      num('border', 'Edge roughness', 3, 0, 50, 0.5, '', { group: G_LOOK, showIf: { key: 'roughen', equals: true } }),
      num('fps', 'Boil rate', 8, 1, 30, 1, 'fps', { group: G_MOTION }),
    ],
  },
  {
    id: 'texture.vignette',
    action: 'texture.vignette',
    category: 'texture',
    name: 'Vignette',
    tagline: 'Smooth radial edge falloff',
    tags: ['frame', 'focus', 'cinematic'],
    target: 'new',
    params: [
      num('amount', 'Amount', 55, 0, 100, 1, '%', { group: G_LOOK }),
      num('size', 'Size', 115, 30, 300, 1, '%', { group: G_LOOK }),
      color('color', 'Color', '#000000', { group: G_LOOK }),
    ],
  },
  {
    id: 'texture.leak',
    action: 'texture.leak',
    category: 'texture',
    name: 'Light Leak',
    tagline: 'Drifting warm film light leaks',
    tags: ['film', 'warm', 'light'],
    target: 'new',
    params: [
      num('amount', 'Intensity', 70, 0, 100, 1, '%', { group: G_LOOK }),
      color('color1', 'Color 1', '#FF6A00', { group: G_LOOK }),
      color('color2', 'Color 2', '#FF2D55', { group: G_LOOK }),
      color('color3', 'Color 3', '#FFD60A', { group: G_LOOK }),
      num('softness', 'Softness', 180, 0, 600, 1, 'px', { group: G_LOOK }),
      num('speed', 'Drift speed', 0.12, 0, 2, 0.01, 'Hz', { group: G_MOTION }),
    ],
  },
];

// ──────────────────────────────────────────────────────────────────── TOOLS
const TOOLS: Preset[] = [
  {
    id: 'tools.spring',
    action: 'tools.spring',
    category: 'tools',
    name: 'Spring Overshoot',
    tagline: 'Physics bounce after every keyframe',
    tags: ['expression', 'bounce', 'inertia'],
    target: 'keyed-properties',
    params: [
      num('amplitude', 'Amplitude', 0.06, 0, 0.5, 0.005, '', { group: G_MOTION }),
      num('frequency', 'Frequency', 2.6, 0.1, 10, 0.05, 'Hz', { group: G_MOTION }),
      num('decay', 'Decay', 6, 0.5, 20, 0.1, '', { group: G_MOTION }),
    ],
  },
  {
    id: 'tools.ease',
    action: 'tools.ease',
    category: 'tools',
    name: 'Smooth Ease',
    tagline: 'Fluid UI-style ease on selected keys',
    tags: ['keyframes', 'easing', 'graph'],
    target: 'keyframes',
    params: [
      num('outInfluence', 'Ease out of key', 40, 0.1, 100, 0.1, '%', { group: 'Influence' }),
      num('inInfluence', 'Ease into key', 88, 0.1, 100, 0.1, '%', { group: 'Influence' }),
    ],
  },
  {
    id: 'tools.loop',
    action: 'tools.loop',
    category: 'tools',
    name: 'Seamless Loop',
    tagline: 'Loop keyframes forever',
    tags: ['expression', 'loop', 'cycle'],
    target: 'keyed-properties',
    params: [
      select('mode', 'Mode', 'cycle', [
        ['cycle', 'Cycle'],
        ['pingpong', 'Ping-pong'],
        ['offset', 'Offset'],
        ['continue', 'Continue'],
      ], { group: G_MOTION }),
    ],
  },
  {
    id: 'tools.anchor',
    action: 'tools.anchor',
    category: 'tools',
    name: 'Center Anchor',
    tagline: 'Anchor to content centre, no jump',
    tags: ['anchor', 'layout', 'utility'],
    target: 'layers',
    params: [],
  },
  {
    id: 'tools.cleanup',
    action: 'tools.cleanup',
    category: 'tools',
    name: 'Remove Aura',
    tagline: 'Strip Aura effects & animators',
    tags: ['cleanup', 'reset', 'utility'],
    target: 'layers',
    params: [],
  },
];

export const PRESETS: Preset[] = [...TEXT, ...SHAPES, ...GLOW, ...GLASS, ...TEXTURE, ...TOOLS];

export const TARGET_HINT: Record<Target, string> = {
  'text-or-new': 'Applies to selected text layers — or creates a new text layer',
  new: 'Builds new layers in the active composition',
  'layers-or-adjustment': 'Applies to selected layers — or a new adjustment layer',
  layers: 'Applies to the selected layers',
  'keyed-properties': 'Select properties that have 2+ keyframes',
  keyframes: 'Select keyframes in the timeline',
};

export function defaultsOf(preset: Preset): ParamValues {
  const out: ParamValues = {};
  for (const p of preset.params) out[p.key] = p.default;
  return { ...out, ...(preset.fixed ?? {}) };
}

export function isVisible(param: Param, values: ParamValues): boolean {
  if (!param.showIf) return true;
  const v = values[param.showIf.key];
  const want = param.showIf.equals;
  return Array.isArray(want) ? want.includes(v as never) : v === want;
}

export function findPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}
