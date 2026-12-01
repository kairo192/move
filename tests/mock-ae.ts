/**
 * A strict, simulated After Effects scripting DOM.
 *
 * It is deliberately *stricter* than the real thing in the places where
 * scripts usually break:
 *  - Adding a property to a group invalidates every handle previously
 *    obtained for that group's children ("Object is invalid").
 *  - setValue() validates dimensions, ranges and popup indices.
 *  - Unknown effect / property match names throw.
 *  - Every expression that gets set is recorded so the test-suite can
 *    *execute* it in an expression sandbox (see expr-sandbox.ts).
 */

export type VT =
  | 'OneD'
  | 'TwoD'
  | 'ThreeD'
  | 'TwoD_SPATIAL'
  | 'ThreeD_SPATIAL'
  | 'COLOR'
  | 'TEXT_DOCUMENT'
  | 'SHAPE'
  | 'NO_VALUE';

export interface PropDef {
  kind: 'prop';
  matchName: string;
  name: string;
  vt: VT;
  def?: unknown;
  min?: number;
  max?: number;
  int?: boolean;
  noExpr?: boolean;
}
export interface GroupDef {
  kind: 'named' | 'indexed' | 'effect';
  matchName: string;
  name: string;
  children?: Def[];
  canAdd?: string[];
}
export type Def = PropDef | GroupDef;

const P = (matchName: string, name: string, vt: VT, def?: unknown, extra: Partial<PropDef> = {}): PropDef => ({
  kind: 'prop',
  matchName,
  name,
  vt,
  def,
  ...extra,
});
const popup = (matchName: string, name: string, def: number, max: number): PropDef =>
  P(matchName, name, 'OneD', def, { min: 1, max, int: true });
const check = (matchName: string, name: string, def = 0): PropDef => P(matchName, name, 'OneD', def, { min: 0, max: 1, int: true });
const NG = (matchName: string, name: string, children: Def[]): GroupDef => ({ kind: 'named', matchName, name, children });
const IG = (matchName: string, name: string, canAdd: string[], children: Def[] = []): GroupDef => ({
  kind: 'indexed',
  matchName,
  name,
  canAdd,
  children,
});
const white = [1, 1, 1, 1];
const black = [0, 0, 0, 1];

// ───────────────────────────────────────────────────────────────── effects
function effect(matchName: string, name: string, props: PropDef[]): GroupDef {
  return { kind: 'effect', matchName, name, children: props };
}
/** For effects whose internal match names we don't rely on, number them. */
function numbered(matchName: string, name: string, props: Array<[string, VT, unknown?, Partial<PropDef>?]>): GroupDef {
  return effect(
    matchName,
    name,
    props.map(([n, vt, def, extra], i) => P(`${matchName}-${String(i + 1).padStart(4, '0')}`, n, vt, def, extra)),
  );
}

export const EFFECTS: Record<string, GroupDef> = {
  'ADBE Slider Control': effect('ADBE Slider Control', 'Slider Control', [
    P('ADBE Slider Control-0001', 'Slider', 'OneD', 0, { min: -1e6, max: 1e6 }),
  ]),
  'ADBE Checkbox Control': effect('ADBE Checkbox Control', 'Checkbox Control', [check('ADBE Checkbox Control-0001', 'Checkbox')]),
  'ADBE Color Control': effect('ADBE Color Control', 'Color Control', [P('ADBE Color Control-0001', 'Color', 'COLOR', [1, 0, 0, 1])]),
  'ADBE Gaussian Blur 2': effect('ADBE Gaussian Blur 2', 'Gaussian Blur', [
    P('ADBE Gaussian Blur 2-0001', 'Blurriness', 'OneD', 0, { min: 0, max: 10000 }),
    popup('ADBE Gaussian Blur 2-0002', 'Blur Dimensions', 1, 3),
    check('ADBE Gaussian Blur 2-0003', 'Repeat Edge Pixels'),
  ]),
  'ADBE Glo2': effect('ADBE Glo2', 'Glow', [
    popup('ADBE Glo2-0001', 'Glow Based On', 2, 2),
    P('ADBE Glo2-0002', 'Glow Threshold', 'OneD', 60, { min: 0, max: 100 }),
    P('ADBE Glo2-0003', 'Glow Radius', 'OneD', 10, { min: 0, max: 1000 }),
    P('ADBE Glo2-0004', 'Glow Intensity', 'OneD', 1, { min: 0, max: 255 }),
    popup('ADBE Glo2-0005', 'Composite Original', 2, 3),
    popup('ADBE Glo2-0006', 'Glow Operation', 3, 30),
    popup('ADBE Glo2-0007', 'Glow Colors', 1, 3),
    popup('ADBE Glo2-0008', 'Color Looping', 1, 4),
    P('ADBE Glo2-0009', 'Color Loops', 'OneD', 1),
    P('ADBE Glo2-0010', 'Color Phase', 'OneD', 0),
    P('ADBE Glo2-0011', 'A & B Midpoint', 'OneD', 50),
    P('ADBE Glo2-0012', 'Color A', 'COLOR', white),
    P('ADBE Glo2-0013', 'Color B', 'COLOR', black),
    popup('ADBE Glo2-0014', 'Glow Dimensions', 1, 3),
  ]),
  'ADBE Drop Shadow': effect('ADBE Drop Shadow', 'Drop Shadow', [
    P('ADBE Drop Shadow-0001', 'Shadow Color', 'COLOR', black),
    // stored 0–255 internally, displayed as % — exercises A.percentScale()
    P('ADBE Drop Shadow-0002', 'Opacity', 'OneD', 127.5, { min: 0, max: 255 }),
    P('ADBE Drop Shadow-0003', 'Direction', 'OneD', 135),
    P('ADBE Drop Shadow-0004', 'Distance', 'OneD', 5, { min: 0, max: 4000 }),
    P('ADBE Drop Shadow-0005', 'Softness', 'OneD', 0, { min: 0, max: 4000 }),
    check('ADBE Drop Shadow-0006', 'Shadow Only'),
  ]),
  'ADBE Ramp': effect('ADBE Ramp', 'Gradient Ramp', [
    P('ADBE Ramp-0001', 'Start of Ramp', 'TwoD_SPATIAL', [0, 0]),
    P('ADBE Ramp-0002', 'Start Color', 'COLOR', black),
    P('ADBE Ramp-0003', 'End of Ramp', 'TwoD_SPATIAL', [0, 100]),
    P('ADBE Ramp-0004', 'End Color', 'COLOR', white),
    popup('ADBE Ramp-0005', 'Ramp Shape', 1, 2),
    P('ADBE Ramp-0006', 'Ramp Scatter', 'OneD', 0),
    P('ADBE Ramp-0007', 'Blend With Original', 'OneD', 0, { min: 0, max: 100 }),
  ]),
  'ADBE Tint': effect('ADBE Tint', 'Tint', [
    P('ADBE Tint-0001', 'Map Black To', 'COLOR', black),
    P('ADBE Tint-0002', 'Map White To', 'COLOR', white),
    P('ADBE Tint-0003', 'Amount to Tint', 'OneD', 100, { min: 0, max: 100 }),
  ]),
  'ADBE Noise': effect('ADBE Noise', 'Noise', [
    P('ADBE Noise-0001', 'Amount of Noise', 'OneD', 0, { min: 0, max: 100 }),
    check('ADBE Noise-0002', 'Noise Type', 1),
    check('ADBE Noise-0003', 'Clipping', 1),
  ]),
  'ADBE Fractal Noise': numbered('ADBE Fractal Noise', 'Fractal Noise', [
    ['Fractal Type', 'OneD', 1, { min: 1, max: 17, int: true }],
    ['Noise Type', 'OneD', 3, { min: 1, max: 4, int: true }],
    ['Invert', 'OneD', 0],
    ['Contrast', 'OneD', 100, { min: 0, max: 10000 }],
    ['Brightness', 'OneD', 0, { min: -10000, max: 10000 }],
    ['Overflow', 'OneD', 3, { min: 1, max: 4, int: true }],
    ['Transform', 'NO_VALUE'],
    ['Rotation', 'OneD', 0],
    ['Uniform Scaling', 'OneD', 1],
    ['Scale', 'OneD', 100, { min: 1, max: 10000 }],
    ['Scale Width', 'OneD', 100],
    ['Scale Height', 'OneD', 100],
    ['Offset Turbulence', 'TwoD_SPATIAL', [0, 0]],
    ['Perspective Offset', 'OneD', 0],
    ['Complexity', 'OneD', 6, { min: 1, max: 20 }],
    ['Sub Settings', 'NO_VALUE'],
    ['Sub Influence (%)', 'OneD', 70],
    ['Sub Scaling', 'OneD', 56],
    ['Sub Rotation', 'OneD', 0],
    ['Sub Offset', 'TwoD', [0, 0]],
    ['Center Subscale', 'OneD', 0],
    ['Evolution', 'OneD', 0],
    ['Evolution Options', 'NO_VALUE'],
    ['Cycle Evolution', 'OneD', 0],
    ['Cycle (in Revolutions)', 'OneD', 1],
    ['Random Seed', 'OneD', 0],
    ['Opacity', 'OneD', 100],
    ['Blending Mode', 'OneD', 1, { min: 1, max: 20, int: true }],
  ]),
  'ADBE Geometry2': numbered('ADBE Geometry2', 'Transform', [
    ['Anchor Point', 'TwoD_SPATIAL', [960, 540]],
    ['Position', 'TwoD_SPATIAL', [960, 540]],
    ['Uniform Scale', 'OneD', 1, { min: 0, max: 1, int: true }],
    ['Scale Height', 'OneD', 100, { min: -10000, max: 10000 }],
    ['Scale Width', 'OneD', 100, { min: -10000, max: 10000 }],
    ['Skew', 'OneD', 0],
    ['Skew Axis', 'OneD', 0],
    ['Rotation', 'OneD', 0],
    ['Opacity', 'OneD', 100, { min: 0, max: 100 }],
    ["Use Composition's Shutter Angle", 'OneD', 1, { min: 0, max: 1, int: true }],
    ['Shutter Angle', 'OneD', 0, { min: 0, max: 720 }],
    ['Sampling', 'OneD', 1, { min: 1, max: 2, int: true }],
  ]),
  'ADBE Tile': numbered('ADBE Tile', 'Motion Tile', [
    ['Tile Center', 'TwoD_SPATIAL', [960, 540]],
    ['Tile Width', 'OneD', 100, { min: 1, max: 1000 }],
    ['Tile Height', 'OneD', 100, { min: 1, max: 1000 }],
    ['Output Width', 'OneD', 100, { min: 1, max: 1000 }],
    ['Output Height', 'OneD', 100, { min: 1, max: 1000 }],
    ['Mirror Edges', 'OneD', 0, { min: 0, max: 1, int: true }],
    ['Phase', 'OneD', 0],
    ['Horizontal Phase Shift', 'OneD', 0, { min: 0, max: 1, int: true }],
  ]),
  'ADBE Mosaic': numbered('ADBE Mosaic', 'Mosaic', [
    ['Horizontal Blocks', 'OneD', 10, { min: 1, max: 4000, int: true }],
    ['Vertical Blocks', 'OneD', 10, { min: 1, max: 4000, int: true }],
    ['Sharp Colors', 'OneD', 0, { min: 0, max: 1, int: true }],
  ]),
  'ADBE Offset': numbered('ADBE Offset', 'Offset', [
    ['Shift Center To', 'TwoD_SPATIAL', [960, 540]],
    ['Blend With Original', 'OneD', 0, { min: 0, max: 100 }],
  ]),
  'ADBE Wave Warp': numbered('ADBE Wave Warp', 'Wave Warp', [
    ['Wave Type', 'OneD', 1, { min: 1, max: 9, int: true }],
    ['Wave Height', 'OneD', 10, { min: -10000, max: 10000 }],
    ['Wave Width', 'OneD', 40, { min: 1, max: 10000 }],
    ['Direction', 'OneD', 90],
    ['Wave Speed', 'OneD', 1],
    ['Pinning', 'OneD', 1, { min: 1, max: 8, int: true }],
    ['Phase', 'OneD', 0],
    ['Antialiasing (Best Quality)', 'OneD', 1, { min: 1, max: 3, int: true }],
  ]),
  'ADBE Turbulent Displace': numbered('ADBE Turbulent Displace', 'Turbulent Displace', [
    ['Displacement', 'OneD', 1, { min: 1, max: 9, int: true }],
    ['Amount', 'OneD', 50, { min: -10000, max: 10000 }],
    ['Size', 'OneD', 100, { min: 1, max: 10000 }],
    ['Offset (Turbulence)', 'TwoD_SPATIAL', [0, 0]],
    ['Complexity', 'OneD', 1],
    ['Evolution', 'OneD', 0],
    ['Evolution Options', 'NO_VALUE'],
    ['Cycle Evolution', 'OneD', 0],
    ['Cycle (in Revolutions)', 'OneD', 1],
    ['Random Seed', 'OneD', 0],
    ['Pinning', 'OneD', 3, { min: 1, max: 8, int: true }],
    ['Resize Layer', 'OneD', 0],
    ['Antialiasing for Best Quality', 'OneD', 1, { min: 1, max: 2, int: true }],
  ]),
  'ADBE Roughen Edges': numbered('ADBE Roughen Edges', 'Roughen Edges', [
    ['Edge Type', 'OneD', 1, { min: 1, max: 8, int: true }],
    ['Edge Color', 'COLOR', white],
    ['Border', 'OneD', 8, { min: 0, max: 10000 }],
    ['Edge Sharpness', 'OneD', 1],
    ['Fractal Influence', 'OneD', 1],
    ['Scale', 'OneD', 100],
    ['Stretch Width or Height', 'OneD', 0],
    ['Offset (Turbulence)', 'TwoD_SPATIAL', [0, 0]],
    ['Complexity', 'OneD', 2],
    ['Evolution', 'OneD', 0],
    ['Evolution Options', 'NO_VALUE'],
    ['Cycle Evolution', 'OneD', 0],
    ['Cycle (in Revolutions)', 'OneD', 1],
    ['Random Seed', 'OneD', 0],
  ]),
};
// mark topic markers as non-expressible
for (const fx of Object.values(EFFECTS)) {
  for (const c of fx.children ?? []) if (c.kind === 'prop' && c.vt === 'NO_VALUE') c.noExpr = true;
}

// ──────────────────────────────────────────────────────────── text & shape
const TEXT_ANIM_PROPS = [
  'ADBE Text Anchor Point 3D',
  'ADBE Text Position 3D',
  'ADBE Text Scale 3D',
  'ADBE Text Skew',
  'ADBE Text Rotation',
  'ADBE Text Opacity',
  'ADBE Text Fill Color',
  'ADBE Text Stroke Color',
  'ADBE Text Tracking Amount',
  'ADBE Text Blur',
];
const SHAPE_ITEMS = [
  'ADBE Vector Group',
  'ADBE Vector Shape - Rect',
  'ADBE Vector Shape - Ellipse',
  'ADBE Vector Shape - Group',
  'ADBE Vector Graphic - Fill',
  'ADBE Vector Graphic - Stroke',
  'ADBE Vector Filter - Trim',
  'ADBE Vector Filter - Repeater',
];

const vectorTransform = () =>
  NG('ADBE Vector Transform Group', 'Transform', [
    P('ADBE Vector Anchor', 'Anchor Point', 'TwoD_SPATIAL', [0, 0]),
    P('ADBE Vector Position', 'Position', 'TwoD_SPATIAL', [0, 0]),
    P('ADBE Vector Scale', 'Scale', 'TwoD', [100, 100]),
    P('ADBE Vector Skew', 'Skew', 'OneD', 0),
    P('ADBE Vector Skew Axis', 'Skew Axis', 'OneD', 0),
    P('ADBE Vector Rotation', 'Rotation', 'OneD', 0),
    P('ADBE Vector Group Opacity', 'Opacity', 'OneD', 100, { min: 0, max: 100 }),
  ]);

export const ADDABLE: Record<string, () => Def> = {
  // text
  'ADBE Text Animator': () =>
    NG('ADBE Text Animator', 'Animator 1', [
      IG('ADBE Text Selectors', 'Selectors', ['ADBE Text Selector', 'ADBE Text Wiggly Selector', 'ADBE Text Expressible Selector']),
      IG('ADBE Text Animator Properties', 'Properties', TEXT_ANIM_PROPS),
    ]),
  'ADBE Text Expressible Selector': () =>
    NG('ADBE Text Expressible Selector', 'Expression Selector 1', [
      popup('ADBE Text Range Type2', 'Based On', 1, 4),
      popup('ADBE Text Selector Mode', 'Mode', 1, 6),
      P('ADBE Text Expressible Amount', 'Amount', 'ThreeD', [100, 100, 100]),
    ]),
  'ADBE Text Anchor Point 3D': () => P('ADBE Text Anchor Point 3D', 'Anchor Point', 'ThreeD', [0, 0, 0]),
  'ADBE Text Position 3D': () => P('ADBE Text Position 3D', 'Position', 'ThreeD', [0, 0, 0]),
  'ADBE Text Scale 3D': () => P('ADBE Text Scale 3D', 'Scale', 'ThreeD', [100, 100, 100]),
  'ADBE Text Skew': () => P('ADBE Text Skew', 'Skew', 'OneD', 0),
  'ADBE Text Rotation': () => P('ADBE Text Rotation', 'Rotation', 'OneD', 0),
  'ADBE Text Opacity': () => P('ADBE Text Opacity', 'Opacity', 'OneD', 100, { min: 0, max: 100 }),
  'ADBE Text Fill Color': () => P('ADBE Text Fill Color', 'Fill Color', 'COLOR', [1, 0, 0, 1]),
  'ADBE Text Stroke Color': () => P('ADBE Text Stroke Color', 'Stroke Color', 'COLOR', [1, 0, 0, 1]),
  'ADBE Text Tracking Amount': () => P('ADBE Text Tracking Amount', 'Tracking Amount', 'OneD', 0),
  'ADBE Text Blur': () => P('ADBE Text Blur', 'Blur', 'TwoD', [0, 0]),
  // shapes
  'ADBE Vector Group': () =>
    NG('ADBE Vector Group', 'Group 1', [IG('ADBE Vectors Group', 'Contents', SHAPE_ITEMS), vectorTransform()]),
  'ADBE Vector Shape - Rect': () =>
    NG('ADBE Vector Shape - Rect', 'Rectangle Path 1', [
      popup('ADBE Vector Shape Direction', 'Shape Direction', 1, 3),
      P('ADBE Vector Rect Size', 'Size', 'TwoD', [100, 100]),
      P('ADBE Vector Rect Position', 'Position', 'TwoD_SPATIAL', [0, 0]),
      P('ADBE Vector Rect Roundness', 'Roundness', 'OneD', 0, { min: 0, max: 1e6 }),
    ]),
  'ADBE Vector Shape - Ellipse': () =>
    NG('ADBE Vector Shape - Ellipse', 'Ellipse Path 1', [
      popup('ADBE Vector Shape Direction', 'Shape Direction', 1, 3),
      P('ADBE Vector Ellipse Size', 'Size', 'TwoD', [100, 100]),
      P('ADBE Vector Ellipse Position', 'Position', 'TwoD_SPATIAL', [0, 0]),
    ]),
  'ADBE Vector Shape - Group': () =>
    NG('ADBE Vector Shape - Group', 'Path 1', [
      popup('ADBE Vector Shape Direction', 'Shape Direction', 1, 3),
      P('ADBE Vector Shape', 'Path', 'SHAPE'),
    ]),
  'ADBE Vector Graphic - Fill': () =>
    NG('ADBE Vector Graphic - Fill', 'Fill 1', [
      popup('ADBE Vector Blend Mode', 'Blend Mode', 1, 30),
      popup('ADBE Vector Composite Order', 'Composite', 1, 2),
      popup('ADBE Vector Fill Rule', 'Fill Rule', 1, 2),
      P('ADBE Vector Fill Color', 'Color', 'COLOR', [1, 0, 0, 1]),
      P('ADBE Vector Fill Opacity', 'Opacity', 'OneD', 100, { min: 0, max: 100 }),
    ]),
  'ADBE Vector Graphic - Stroke': () =>
    NG('ADBE Vector Graphic - Stroke', 'Stroke 1', [
      popup('ADBE Vector Blend Mode', 'Blend Mode', 1, 30),
      popup('ADBE Vector Composite Order', 'Composite', 1, 2),
      P('ADBE Vector Stroke Color', 'Color', 'COLOR', [1, 1, 1, 1]),
      P('ADBE Vector Stroke Opacity', 'Opacity', 'OneD', 100, { min: 0, max: 100 }),
      P('ADBE Vector Stroke Width', 'Stroke Width', 'OneD', 2, { min: 0, max: 1e6 }),
      popup('ADBE Vector Stroke Line Cap', 'Line Cap', 1, 3),
      popup('ADBE Vector Stroke Line Join', 'Line Join', 1, 3),
    ]),
  'ADBE Vector Filter - Trim': () =>
    NG('ADBE Vector Filter - Trim', 'Trim Paths 1', [
      P('ADBE Vector Trim Start', 'Start', 'OneD', 0, { min: 0, max: 100 }),
      P('ADBE Vector Trim End', 'End', 'OneD', 100, { min: 0, max: 100 }),
      P('ADBE Vector Trim Offset', 'Offset', 'OneD', 0),
      popup('ADBE Vector Trim Type', 'Trim Multiple Shapes', 1, 2),
    ]),
  'ADBE Vector Filter - Repeater': () =>
    NG('ADBE Vector Filter - Repeater', 'Repeater 1', [
      P('ADBE Vector Repeater Copies', 'Copies', 'OneD', 3, { min: 0, max: 1e6 }),
      P('ADBE Vector Repeater Offset', 'Offset', 'OneD', 0),
      popup('ADBE Vector Repeater Order', 'Composite', 1, 2),
      NG('ADBE Vector Repeater Transform', 'Transform', [
        P('ADBE Vector Repeater Anchor', 'Anchor Point', 'TwoD_SPATIAL', [0, 0]),
        P('ADBE Vector Repeater Position', 'Position', 'TwoD_SPATIAL', [100, 0]),
        P('ADBE Vector Repeater Scale', 'Scale', 'TwoD', [100, 100]),
        P('ADBE Vector Repeater Rotation', 'Rotation', 'OneD', 0),
        P('ADBE Vector Repeater Opacity 1', 'Start Opacity', 'OneD', 100),
        P('ADBE Vector Repeater Opacity 2', 'End Opacity', 'OneD', 100),
      ]),
    ]),
  // masks
  'ADBE Mask Atom': () =>
    NG('ADBE Mask Atom', 'Mask 1', [
      P('ADBE Mask Shape', 'Mask Path', 'SHAPE'),
      P('ADBE Mask Feather', 'Mask Feather', 'TwoD', [0, 0]),
      P('ADBE Mask Opacity', 'Mask Opacity', 'OneD', 100),
      P('ADBE Mask Offset', 'Mask Expansion', 'OneD', 0),
    ]),
};

// ────────────────────────────────────────────────────────────────── enums
export const PropertyValueType = {
  NO_VALUE: 6412,
  ThreeD_SPATIAL: 6413,
  ThreeD: 6414,
  TwoD_SPATIAL: 6415,
  TwoD: 6416,
  OneD: 6417,
  COLOR: 6418,
  CUSTOM_VALUE: 6419,
  MARKER: 6420,
  LAYER_INDEX: 6421,
  MASK_INDEX: 6422,
  SHAPE: 6423,
  TEXT_DOCUMENT: 6424,
};
export const PropertyType = { PROPERTY: 6212, INDEXED_GROUP: 6213, NAMED_GROUP: 6214 };
export const BlendingMode = { NORMAL: 5212, ADD: 5220, SCREEN: 5219, OVERLAY: 5224, MULTIPLY: 5215, SOFT_LIGHT: 5225 };
export const TrackMatteType = { NO_TRACK_MATTE: 5012, ALPHA: 5013, ALPHA_INVERTED: 5014, LUMA: 5015, LUMA_INVERTED: 5016 };
export const ParagraphJustification = { LEFT_JUSTIFY: 7413, RIGHT_JUSTIFY: 7414, CENTER_JUSTIFY: 7415 };
export const KeyframeInterpolationType = { LINEAR: 6612, BEZIER: 6613, HOLD: 6614 };
export const MaskMode = { NONE: 6812, ADD: 6813, SUBTRACT: 6814 };

export class KeyframeEase {
  constructor(
    public speed: number,
    public influence: number,
  ) {
    if (!(influence >= 0.1 && influence <= 100)) throw new Error(`KeyframeEase influence out of range: ${influence}`);
  }
}
export class Shape {
  vertices: number[][] = [];
  inTangents: number[][] = [];
  outTangents: number[][] = [];
  closed = true;
}
export class TextDocument {
  text: string;
  fontSize = 36;
  fillColor = [1, 1, 1];
  applyFill = true;
  applyStroke = false;
  justification = ParagraphJustification.LEFT_JUSTIFY;
  font = 'ArialMT';
  tracking = 0;
  constructor(text: string) {
    this.text = text;
  }
  resetCharStyle() {}
}

// ─────────────────────────────────────────────────────────── node model
export interface ExprRecord {
  layer: MLayer;
  node: MNode;
  code: string;
}

export class World {
  expressions: ExprRecord[] = [];
  undoDepth = 0;
}

export class MNode {
  children: MNode[] = [];
  gen = 0;
  removed = false;
  name: string;
  value: unknown;
  expression = '';
  keys: Array<{ time: number; value: unknown; selected?: boolean }> = [];
  inverted = false;
  constructor(
    public def: Def,
    public parent: MNode | null,
    public layer: MLayer,
  ) {
    this.name = def.name;
    if (def.kind === 'prop') this.value = clone(def.def);
    else for (const c of def.children ?? []) this.children.push(new MNode(c, this, layer));
  }
  get matchName() {
    return this.def.matchName;
  }
  find(key: string | number): MNode | undefined {
    if (typeof key === 'number') return this.children[key - 1];
    return this.children.find((c) => c.def.matchName === key) ?? this.children.find((c) => c.name === key);
  }
  path(): string {
    const parts: string[] = [];
    let n: MNode | null = this;
    while (n && n.parent) {
      parts.unshift(n.name);
      n = n.parent;
    }
    return `${this.layer.name} › ${parts.join(' › ')}`;
  }
}

function clone<T>(v: T): T {
  return v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T);
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
// Arrays coming from the ExtendScript sandbox have ES5 methods stripped,
// so always borrow this realm's implementations.
const every = <T>(a: ArrayLike<T>, f: (x: T) => boolean) => Array.prototype.every.call(a, f as never);
const isNumArr = (v: unknown, lens: number[]) =>
  Array.isArray(v) && lens.includes(v.length) && every(v as unknown[], (x) => isNum(x));

export function validateValue(def: PropDef, v: unknown, where: string) {
  const fail = (why: string) => {
    throw new Error(`setValue(${JSON.stringify(v)}) on ${where}: ${why}`);
  };
  switch (def.vt) {
    case 'OneD':
      if (!isNum(v)) fail('expected a finite number');
      if (def.min !== undefined && (v as number) < def.min) fail(`below min ${def.min}`);
      if (def.max !== undefined && (v as number) > def.max) fail(`above max ${def.max}`);
      if (def.int && !Number.isInteger(v)) fail('expected an integer menu index');
      break;
    case 'TwoD':
    case 'TwoD_SPATIAL':
      if (!isNumArr(v, [2])) fail('expected [x, y]');
      break;
    case 'ThreeD':
    case 'ThreeD_SPATIAL':
      if (!isNumArr(v, [2, 3])) fail('expected [x, y] or [x, y, z]');
      break;
    case 'COLOR':
      if (!isNumArr(v, [3, 4])) fail('expected [r, g, b, a]');
      break;
    case 'TEXT_DOCUMENT':
      if (!(v instanceof TextDocument)) fail('expected a TextDocument');
      break;
    case 'SHAPE': {
      const s = v as Shape;
      if (!(s instanceof Shape)) fail('expected a Shape');
      if (s.vertices.length !== s.inTangents.length || s.vertices.length !== s.outTangents.length)
        fail('vertices/tangents length mismatch');
      if (!every(s.vertices, (p) => isNumArr(p, [2]))) fail('bad vertex');
      break;
    }
    case 'NO_VALUE':
      fail('property has no value');
  }
}

const VT_DIMS: Record<VT, number> = {
  OneD: 1,
  TwoD: 2,
  ThreeD: 3,
  TwoD_SPATIAL: 2,
  ThreeD_SPATIAL: 3,
  COLOR: 4,
  TEXT_DOCUMENT: 0,
  SHAPE: 0,
  NO_VALUE: 0,
};

/** A reference to a node, valid only until a sibling is added/removed. */
export class PropHandle {
  constructor(
    private n: MNode,
    private stamp: Array<[MNode, number]>,
    private world: World,
  ) {}
  private c(): MNode {
    if (this.n.removed) throw new Error(`Object is invalid (removed): ${this.n.name}`);
    for (const [node, gen] of this.stamp) {
      if (node.gen !== gen || node.removed)
        throw new Error(`Object is invalid: '${this.n.name}' was fetched before '${node.name}' changed`);
    }
    return this.n;
  }
  private child(n: MNode) {
    return new PropHandle(n, [...this.stamp, [this.n, this.n.gen]], this.world);
  }
  get name() {
    return this.c().name;
  }
  set name(v: string) {
    const n = this.c();
    if (n.def.kind === 'prop' && n.parent?.def.kind !== 'indexed') throw new Error(`Can't rename ${n.name}`);
    n.name = String(v);
  }
  get matchName() {
    return this.c().def.matchName;
  }
  get propertyIndex() {
    const n = this.c();
    return n.parent ? n.parent.children.indexOf(n) + 1 : 0;
  }
  get propertyType() {
    const d = this.c().def;
    if (d.kind === 'prop') return PropertyType.PROPERTY;
    return d.kind === 'indexed' ? PropertyType.INDEXED_GROUP : PropertyType.NAMED_GROUP;
  }
  get propertyValueType() {
    const d = this.c().def;
    return d.kind === 'prop' ? PropertyValueType[d.vt] : PropertyValueType.NO_VALUE;
  }
  get numProperties() {
    const n = this.c();
    return n.def.kind === 'prop' ? undefined : n.children.length;
  }
  get propertyDepth() {
    let d = 0;
    for (let n = this.c(); n.parent; n = n.parent) d++;
    return d;
  }
  propertyGroup(levels = 1): PropHandle | MLayer | null {
    let n: MNode | null = this.c();
    for (let i = 0; i < levels && n; i++) n = n.parent;
    if (!n) return null;
    if (!n.parent) return n.layer; // the layer root
    return new PropHandle(n, [], this.world);
  }
  get parentProperty(): PropHandle | null {
    const n = this.c();
    return n.parent ? new PropHandle(n.parent, this.stamp.slice(0, -1), this.world) : null;
  }
  get enabled() {
    return true;
  }
  property(key: string | number) {
    const n = this.c();
    if (n.def.kind === 'prop') throw new Error(`${n.name} has no sub-properties`);
    const ch = n.find(key);
    return ch ? this.child(ch) : null;
  }
  canAddProperty(mn: string) {
    const n = this.c();
    if (n.def.kind === 'effect') return false;
    if (n.def.kind !== 'indexed') return false;
    const allowed = n.def.canAdd ?? [];
    if (n.def.matchName === 'ADBE Effect Parade') return mn in EFFECTS;
    return allowed.includes(mn) && (mn in ADDABLE || mn in EFFECTS);
  }
  addProperty(mn: string) {
    const n = this.c();
    if (!this.canAddProperty(mn)) throw new Error(`Can't add '${mn}' to '${n.name}'`);
    const def = n.def.matchName === 'ADBE Effect Parade' ? EFFECTS[mn] : ADDABLE[mn]();
    const node = new MNode(def, n, n.layer);
    if (def.kind === 'named' && n.def.kind === 'indexed') {
      // AE names new items "Thing N"
      const count = n.children.filter((c) => c.def.matchName === mn).length + 1;
      node.name = def.name.replace(/ 1$/, ` ${count}`);
    }
    n.children.push(node);
    n.gen++;
    return this.child(node);
  }
  remove() {
    const n = this.c();
    if (!n.parent) throw new Error("Can't remove root");
    n.parent.children.splice(n.parent.children.indexOf(n), 1);
    n.parent.gen++;
    n.removed = true;
  }
  private leaf(): PropDef {
    const d = this.c().def;
    if (d.kind !== 'prop') throw new Error(`'${this.n.name}' is a group, not a property`);
    return d;
  }
  get value() {
    const d = this.leaf();
    if (d.vt === 'TEXT_DOCUMENT') {
      const td = this.n.value as TextDocument;
      const copy = new TextDocument(td.text);
      Object.assign(copy, td);
      return copy;
    }
    return clone(this.n.value);
  }
  setValue(v: unknown) {
    const d = this.leaf();
    if (this.n.keys.length > 0) throw new Error(`Can't setValue on keyframed property ${this.n.path()}`);
    validateValue(d, v, this.n.path());
    this.n.value = d.vt === 'TEXT_DOCUMENT' || d.vt === 'SHAPE' ? v : clone(v);
  }
  get numKeys() {
    this.leaf();
    return this.n.keys.length;
  }
  keyTime(i: number) {
    return this.n.keys[i - 1].time;
  }
  get selectedKeys() {
    this.leaf();
    return this.n.keys.map((k, i) => (k.selected ? i + 1 : 0)).filter(Boolean);
  }
  setInterpolationTypeAtKey(i: number, a: number, b: number) {
    if (!this.n.keys[i - 1]) throw new Error('bad key index');
    if (![a, b].every((x) => Object.values(KeyframeInterpolationType).includes(x))) throw new Error('bad interpolation');
  }
  setTemporalEaseAtKey(i: number, inE: KeyframeEase[], outE: KeyframeEase[]) {
    const d = this.leaf();
    if (!this.n.keys[i - 1]) throw new Error('bad key index');
    const spatial = d.vt.endsWith('SPATIAL');
    const want = spatial ? 1 : d.vt === 'COLOR' ? 1 : VT_DIMS[d.vt];
    if (inE.length !== want || outE.length !== want) throw new Error(`Ease array must have ${want} item(s)`);
  }
  get canSetExpression() {
    const d = this.c().def;
    return d.kind === 'prop' && !d.noExpr && d.vt !== 'NO_VALUE';
  }
  get expression() {
    this.leaf();
    return this.n.expression;
  }
  set expression(code: string) {
    if (!this.canSetExpression) throw new Error(`Can't set expression on ${this.n.path()}`);
    this.n.expression = String(code);
    this.world.expressions = this.world.expressions.filter((r) => r.node !== this.n);
    if (code) this.world.expressions.push({ layer: this.n.layer, node: this.n, code: String(code) });
  }
  get expressionError() {
    return '';
  }
  get hasMax() {
    const d = this.c().def;
    return d.kind === 'prop' && d.max !== undefined;
  }
  get maxValue() {
    const d = this.leaf();
    return d.max;
  }
  get dimensionsSeparated() {
    return false;
  }
  get inverted() {
    return this.c().inverted;
  }
  set inverted(v: boolean) {
    const n = this.c();
    if (n.def.matchName !== 'ADBE Mask Atom') throw new Error('inverted is only valid on masks');
    n.inverted = !!v;
  }
}

// ────────────────────────────────────────────────────────────────── layers
const transformGroup = (twoD = true) =>
  NG('ADBE Transform Group', 'Transform', [
    P('ADBE Anchor Point', 'Anchor Point', 'ThreeD_SPATIAL', [0, 0, 0]),
    P('ADBE Position', 'Position', 'ThreeD_SPATIAL', [0, 0, 0]),
    P('ADBE Scale', 'Scale', 'ThreeD', [100, 100, 100]),
    P('ADBE Orientation', 'Orientation', 'ThreeD', [0, 0, 0]),
    P('ADBE Rotate X', 'X Rotation', 'OneD', 0),
    P('ADBE Rotate Y', 'Y Rotation', 'OneD', 0),
    P('ADBE Rotate Z', twoD ? 'Rotation' : 'Z Rotation', 'OneD', 0),
    P('ADBE Opacity', 'Opacity', 'OneD', 100, { min: 0, max: 100 }),
  ]);

let layerIds = 0;

export class AVLayer {
  id = ++layerIds;
  name = '';
  enabled = true;
  adjustmentLayer = false;
  blendingMode = BlendingMode.NORMAL;
  threeDLayer = false;
  trackMatteType = TrackMatteType.NO_TRACK_MATTE;
  trackMatteLayer: AVLayer | null = null;
  selected = false;
  startTime = 0;
  private _in = 0;
  private _out: number;
  private _parent: AVLayer | null = null;
  root: MNode;
  removed = false;
  constructor(
    public containingComp: MComp,
    public world: World,
    extraGroups: Def[],
  ) {
    this._out = containingComp.duration;
    this.root = new MNode(
      NG('root', 'root', [
        NG('ADBE Marker', 'Marker', []),
        ...extraGroups,
        IG('ADBE Mask Parade', 'Masks', ['ADBE Mask Atom']),
        IG('ADBE Effect Parade', 'Effects', []),
        transformGroup(),
      ]),
      null,
      this as unknown as MLayer,
    );
  }
  get index() {
    return this.containingComp._layers.indexOf(this as unknown as MLayer) + 1;
  }
  get inPoint() {
    return this._in;
  }
  set inPoint(v: number) {
    if (!isNum(v)) throw new Error('inPoint must be a number');
    this._in = v;
  }
  get outPoint() {
    return this._out;
  }
  set outPoint(v: number) {
    this._out = v;
  }
  get parent() {
    return this._parent;
  }
  set parent(p: AVLayer | null) {
    if (p) {
      if (p === this) throw new Error("A layer can't be its own parent");
      if (p.containingComp !== this.containingComp) throw new Error('Parent must be in the same comp');
      for (let a: AVLayer | null = p; a; a = a.parent) if (a === this) throw new Error('Parenting cycle');
    }
    this._parent = p;
  }
  get numProperties() {
    return this.root.children.length;
  }
  property(key: string | number) {
    const n = this.root.find(key);
    return n ? new PropHandle(n, [[this.root, this.root.gen]], this.world) : null;
  }
  setTrackMatte(layer: AVLayer, type: number) {
    if (layer === this) throw new Error("Can't matte a layer with itself");
    if (layer.containingComp !== this.containingComp) throw new Error('Matte must be in the same comp');
    this.trackMatteLayer = layer;
    this.trackMatteType = type;
  }
  sourceRectAtTime(_t: number, _ext: boolean) {
    return { top: -60, left: -240, width: 480, height: 120 };
  }
  private move(to: number) {
    const arr = this.containingComp._layers;
    arr.splice(arr.indexOf(this as unknown as MLayer), 1);
    arr.splice(to, 0, this as unknown as MLayer);
  }
  moveToBeginning() {
    this.move(0);
  }
  moveToEnd() {
    this.move(this.containingComp._layers.length);
  }
  moveBefore(other: AVLayer) {
    const arr = this.containingComp._layers;
    arr.splice(arr.indexOf(this as unknown as MLayer), 1);
    arr.splice(arr.indexOf(other as unknown as MLayer), 0, this as unknown as MLayer);
  }
  moveAfter(other: AVLayer) {
    const arr = this.containingComp._layers;
    arr.splice(arr.indexOf(this as unknown as MLayer), 1);
    arr.splice(arr.indexOf(other as unknown as MLayer) + 1, 0, this as unknown as MLayer);
  }
  remove() {
    const arr = this.containingComp._layers;
    arr.splice(arr.indexOf(this as unknown as MLayer), 1);
    this.removed = true;
  }
}

export class TextLayer extends AVLayer {
  constructor(comp: MComp, world: World, text: string) {
    super(comp, world, [
      NG('ADBE Text Properties', 'Text', [
        P('ADBE Text Document', 'Source Text', 'TEXT_DOCUMENT'),
        NG('ADBE Text Path Options', 'Path Options', []),
        NG('ADBE Text More Options', 'More Options', []),
        IG('ADBE Text Animators', 'Animators', ['ADBE Text Animator']),
      ]),
    ]);
    this.name = text;
    this.root.find('ADBE Text Properties')!.find('ADBE Text Document')!.value = new TextDocument(text);
  }
}
export class ShapeLayer extends AVLayer {
  constructor(comp: MComp, world: World) {
    super(comp, world, [IG('ADBE Root Vectors Group', 'Contents', SHAPE_ITEMS)]);
    this.name = 'Shape Layer';
  }
}
export class SolidLayer extends AVLayer {}
export type MLayer = AVLayer;

export class CompItem {}
export class MComp extends CompItem {
  name = 'Main';
  width: number;
  height: number;
  pixelAspect = 1;
  frameRate = 30;
  duration = 10;
  time = 0;
  _layers: MLayer[] = [];
  selectedProperties: unknown[] = [];
  constructor(
    public world: World,
    w = 1920,
    h = 1080,
  ) {
    super();
    this.width = w;
    this.height = h;
  }
  get frameDuration() {
    return 1 / this.frameRate;
  }
  get numLayers() {
    return this._layers.length;
  }
  get selectedLayers() {
    return this._layers.filter((l) => l.selected);
  }
  layer(i: number | string) {
    const l = typeof i === 'number' ? this._layers[i - 1] : this._layers.find((x) => x.name === i);
    if (!l) throw new Error(`No layer ${i}`);
    return l;
  }
  private insert<T extends MLayer>(l: T): T {
    this._layers.unshift(l);
    return l;
  }
  get layers() {
    return {
      length: this._layers.length,
      addText: (t: string) => this.insert(new TextLayer(this, this.world, String(t ?? ''))),
      addShape: () => this.insert(new ShapeLayer(this, this.world)),
      addSolid: (color: number[], name: string, w: number, h: number, par: number, dur: number) => {
        if (!isNumArr(color, [3])) throw new Error('addSolid color must be [r, g, b]');
        if (![w, h].every((x) => Number.isInteger(x) && x >= 1 && x <= 30000)) throw new Error('addSolid bad size');
        if (!isNum(par) || !isNum(dur)) throw new Error('addSolid bad pixelAspect/duration');
        const l = new SolidLayer(this, this.world, []);
        l.name = name;
        return this.insert(l);
      },
    };
  }
}

/** Globals injected into the ExtendScript sandbox. */
export function aeGlobals(comp: MComp | null, world: World) {
  return {
    app: {
      version: '24.3.0',
      project: { activeItem: comp },
      beginUndoGroup: () => {
        world.undoDepth++;
      },
      endUndoGroup: () => {
        world.undoDepth--;
      },
    },
    CompItem,
    AVLayer,
    TextLayer,
    ShapeLayer,
    PropertyValueType,
    PropertyType,
    BlendingMode,
    TrackMatteType,
    ParagraphJustification,
    KeyframeInterpolationType,
    MaskMode,
    KeyframeEase,
    Shape,
    TextDocument,
  };
}
