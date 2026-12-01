import { describe, expect, it } from 'vitest';
import * as acorn from 'acorn';
import { PRESETS, defaultsOf, type Preset } from '../src/shared/presets';
import { BUNDLE, select, session, type Session } from './harness';
import { ExpressionRunner } from './expr-sandbox';
import { PropHandle, TrackMatteType, type MLayer } from './mock-ae';

/** Prepare whatever selection a preset's target needs. */
function prepare(s: Session, preset: Preset) {
  const { comp } = s;
  if (preset.target === 'layers') {
    const t = comp.layers.addText('Hello');
    const sh = comp.layers.addShape();
    select(comp, t, sh);
  }
  if (preset.target === 'keyed-properties' || preset.target === 'keyframes') {
    const layer = comp.layers.addShape();
    const pos = layer.root.find('ADBE Transform Group')!.find('ADBE Position')!;
    const scale = layer.root.find('ADBE Transform Group')!.find('ADBE Scale')!;
    const opa = layer.root.find('ADBE Transform Group')!.find('ADBE Opacity')!;
    pos.keys = [
      { time: 0, value: [0, 0, 0], selected: true },
      { time: 1, value: [100, 0, 0], selected: true },
    ];
    scale.keys = [
      { time: 0, value: [0, 0, 100], selected: true },
      { time: 1, value: [100, 100, 100], selected: true },
    ];
    opa.keys = [
      { time: 0, value: 0, selected: true },
      { time: 1, value: 100, selected: true },
    ];
    const tr = layer.property('ADBE Transform Group')!;
    comp.selectedProperties = [tr, tr.property('ADBE Position'), tr.property('ADBE Scale'), tr.property('ADBE Opacity')];
  }
}

const allLayerNames = (s: Session) => s.comp._layers.map((l) => l.name);

describe('host bundle', () => {
  it('is strict ECMAScript 3 (ExtendScript-safe syntax)', () => {
    expect(() => acorn.parse(BUNDLE, { ecmaVersion: 3 })).not.toThrow();
  });

  it('registers an implementation for every preset action', () => {
    const s = session();
    for (const p of PRESETS) {
      const res = s.run(p.action, { __probe: true });
      expect(res.error ?? '', `${p.id} → ${p.action}`).not.toMatch(/Unknown action/);
    }
  });

  it('reports a friendly error when no composition is active', () => {
    const s = session({ noComp: true });
    const res = s.run('text.fadeUp', {});
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/Open a composition/);
    expect(s.world.undoDepth).toBe(0);
  });

  it('rejects unknown actions without throwing', () => {
    const res = session().run('nope.nothing', {});
    expect(res).toMatchObject({ ok: false });
  });

  it('reports context (comp + selection) for the status bar', () => {
    const s = session();
    const t = s.comp.layers.addText('Hi');
    select(s.comp, t);
    expect(s.context()).toMatchObject({
      ok: true,
      hasComp: true,
      comp: { width: 1920, height: 1080 },
      selection: { layers: 1, text: 1 },
    });
  });
});

describe.each(PRESETS.map((p) => [p.id, p] as const))('preset %s', (_id, preset) => {
  it('applies with default params, no warnings, and all expressions evaluate', () => {
    const s = session();
    prepare(s, preset);
    const res = s.run(preset.action, defaultsOf(preset));
    expect(res.error, JSON.stringify(res)).toBeUndefined();
    expect(res.ok).toBe(true);
    expect(res.warnings).toEqual([]);
    expect(s.world.undoDepth).toBe(0);
    s.sweep();
  });

  it('survives empty and garbage params', () => {
    for (const params of [{}, Object.fromEntries(preset.params.map((p) => [p.key, p.kind === 'number' ? 'NaN' : 42]))]) {
      const s = session();
      prepare(s, preset);
      const res = s.run(preset.action, params);
      expect(res.ok, JSON.stringify(res)).toBe(true);
      s.sweep();
    }
  });

  it('works in 720p and vertical 4K comps', () => {
    for (const [w, h] of [
      [1280, 720],
      [2160, 3840],
    ]) {
      const s = session({ width: w, height: h });
      prepare(s, preset);
      const res = s.run(preset.action, defaultsOf(preset));
      expect(res.ok, JSON.stringify(res)).toBe(true);
      s.sweep();
    }
  });
});

describe('text presets', () => {
  it('animate the selected text layer instead of creating a new one', () => {
    const s = session();
    const t = s.comp.layers.addText('Existing');
    select(s.comp, t);
    const res = s.run('text.fadeUp', {});
    expect(res.ok).toBe(true);
    expect(s.comp.numLayers).toBe(1);
    expect(t.root.find('ADBE Text Properties')!.find('ADBE Text Animators')!.children[0].name).toBe('Aura Fade Up');
  });

  it('stack: applying twice on one layer keeps both rigs independent', () => {
    const s = session();
    const t = s.comp.layers.addText('Twice');
    select(s.comp, t);
    expect(s.run('text.fadeUp', {}).ok).toBe(true);
    expect(s.run('text.fadeUp', {}).ok).toBe(true);
    const anims = t.root.find('ADBE Text Properties')!.find('ADBE Text Animators')!.children.map((c) => c.name);
    expect(anims).toEqual(['Aura Fade Up', 'Aura Fade Up 2']);
    s.sweep();
  });

  it('reveal amount goes 100 → 0, and back to 100 when animating out', () => {
    const s = session();
    expect(s.run('text.fadeUp', { animateOut: true, stagger: 30, duration: 0.8, easing: 'expo' }).ok).toBe(true);
    const rec = s.world.expressions.find((r) => r.node.def.matchName === 'ADBE Text Expressible Amount')!;
    const runner = new ExpressionRunner(rec, s.comp);
    const amount = (time: number, textIndex = 1) => (runner.run({ time, textIndex, textTotal: 6 }) as number[])[0];
    expect(amount(0)).toBeCloseTo(100, 3);
    expect(amount(0.2, 1)).toBeLessThan(amount(0.2, 6)); // stagger: first char ahead of last
    expect(amount(3)).toBeCloseTo(0, 2);
    expect(amount(s.comp.duration - 0.001)).toBeGreaterThan(95);
  });

  it('decode resolves to the original text', () => {
    const s = session();
    expect(s.run('text.decode', { text: 'HELLO WORLD', perChar: 40 }).ok).toBe(true);
    const rec = s.world.expressions.find((r) => r.node.def.matchName === 'ADBE Text Document')!;
    const runner = new ExpressionRunner(rec, s.comp);
    expect(runner.run({ time: 5 })).toBe('HELLO WORLD');
    const early = runner.run({ time: 0.05 }) as string;
    expect(early).toHaveLength(11);
    expect(early).not.toBe('HELLO WORLD');
  });

  it('starts new layers at the playhead', () => {
    const s = session();
    s.comp.time = 2.5;
    expect(s.run('text.pop', {}).ok).toBe(true);
    expect(s.comp._layers[0].inPoint).toBe(2.5);
  });
});

describe('shape presets', () => {
  it('squircle settles at 100% scale and 0° rotation', () => {
    const s = session();
    expect(s.run('shape.squircle', {}).ok).toBe(true);
    const byMatch = (mn: string) => s.world.expressions.find((r) => r.node.def.matchName === mn)!;
    expect(new ExpressionRunner(byMatch('ADBE Scale'), s.comp).run({ time: 6 })).toEqual([
      expect.closeTo(100, 1),
      expect.closeTo(100, 1),
    ]);
    expect(new ExpressionRunner(byMatch('ADBE Rotate Z'), s.comp).run({ time: 6 })).toBeCloseTo(0, 1);
    expect(new ExpressionRunner(byMatch('ADBE Scale'), s.comp).run({ time: 0 })).toEqual([0, 0]);
  });

  it('rings fill to their target percentages', () => {
    const s = session();
    expect(s.run('shape.rings', { ring1: 75, ring2: 50, ring3: 25 }).ok).toBe(true);
    const ends = s.world.expressions
      .filter((r) => r.node.def.matchName === 'ADBE Vector Trim End')
      .map((r) => new ExpressionRunner(r, s.comp).run({ time: 8 }) as number);
    expect(ends.map((v) => Math.round(v))).toEqual([75, 50, 25]);
  });
});

describe('glow', () => {
  it('creates an adjustment layer when nothing is selected', () => {
    const s = session();
    const res = s.run('glow.deep', { passes: 4 });
    expect(res.ok).toBe(true);
    const adj = s.comp._layers[0];
    expect(adj.adjustmentLayer).toBe(true);
    const fx = adj.root.find('ADBE Effect Parade')!.children.map((c) => c.name);
    expect(fx.filter((n) => n.includes('Pass'))).toHaveLength(4);
  });

  it('applies to selected layers, radius doubles per pass', () => {
    const s = session();
    const a = s.comp.layers.addShape();
    select(s.comp, a);
    expect(s.run('glow.deep', { passes: 3, radius: 10 }).ok).toBe(true);
    const radii = s.world.expressions
      .filter((r) => r.node.def.matchName === 'ADBE Glo2-0003')
      .map((r) => new ExpressionRunner(r, s.comp).run({ time: 1 }));
    expect(radii).toEqual([10, 20, 40]);
    expect(s.comp.numLayers).toBe(1);
  });
});

describe('glass', () => {
  it('builds the layer stack in the right order with a track matte', () => {
    const s = session();
    const res = s.run('glass.panel', { label: 'Hi', backdrop: 'auto' });
    expect(res.ok, JSON.stringify(res)).toBe(true);
    const names = allLayerNames(s);
    expect(names).toEqual([
      'Hi',
      'Aura Glass | Surface',
      'Aura Glass | Matte',
      'Aura Glass | Backdrop Blur',
      'Aura Glass | Shadow',
      'Aura Backdrop',
    ]);
    const L = (n: string) => s.comp._layers.find((l) => l.name === n) as MLayer;
    expect(L('Aura Glass | Backdrop Blur').trackMatteLayer).toBe(L('Aura Glass | Matte'));
    expect(L('Aura Glass | Backdrop Blur').trackMatteType).toBe(TrackMatteType.ALPHA);
    expect(L('Aura Glass | Backdrop Blur').adjustmentLayer).toBe(true);
    expect(L('Aura Glass | Matte').enabled).toBe(false);
    expect(L('Aura Glass | Matte').parent).toBe(L('Aura Glass | Surface'));
    expect(L('Hi').parent).toBe(L('Aura Glass | Surface'));
    s.sweep();
  });

  it('a second panel gets its own unique rig, and no extra backdrop', () => {
    const s = session();
    expect(s.run('glass.panel', {}).ok).toBe(true);
    expect(s.run('glass.panel', {}).ok).toBe(true);
    const names = allLayerNames(s);
    expect(names.filter((n) => n.startsWith('Aura Glass 2 |'))).toHaveLength(4);
    expect(names.filter((n) => n.startsWith('Aura Backdrop'))).toHaveLength(1);
    s.sweep();
  });

  it('falls back to legacy track mattes on older AE', () => {
    const s = session();
    // Simulate AE < 2023: no setTrackMatte()
    const proto = Object.getPrototypeOf(Object.getPrototypeOf(s.comp.layers.addShape()));
    const saved = proto.setTrackMatte;
    delete proto.setTrackMatte;
    try {
      expect(s.run('glass.panel', { backdrop: 'never' }).ok).toBe(true);
      const blur = s.comp._layers.find((l) => l.name.endsWith('Backdrop Blur'))!;
      const matte = s.comp._layers.find((l) => l.name.endsWith('| Matte'))!;
      expect(blur.trackMatteType).toBe(TrackMatteType.ALPHA);
      expect(matte.index).toBe(blur.index - 1);
    } finally {
      proto.setTrackMatte = saved;
    }
  });
});

describe('tools', () => {
  it('Remove Aura strips every Aura effect, animator and expression', () => {
    const s = session();
    const t = s.comp.layers.addText('Clean me');
    select(s.comp, t);
    expect(s.run('text.fadeUp', {}).ok).toBe(true);
    expect(s.run('text.decode', {}).ok).toBe(true);
    expect(s.run('glow.deep', {}).ok).toBe(true);
    const res = s.run('tools.cleanup', {});
    expect(res.ok).toBe(true);
    expect(t.root.find('ADBE Effect Parade')!.children).toHaveLength(0);
    expect(t.root.find('ADBE Text Properties')!.find('ADBE Text Animators')!.children).toHaveLength(0);
    expect(t.root.find('ADBE Text Properties')!.find('ADBE Text Document')!.expression).toBe('');
  });

  it('spring/loop refuse politely when nothing is keyed', () => {
    const s = session();
    for (const a of ['tools.spring', 'tools.loop', 'tools.ease']) {
      const res = s.run(a, {});
      expect(res.ok).toBe(false);
      expect(res.error).toMatch(/Select/);
    }
  });

  it('center anchor compensates position (no visual jump)', () => {
    const s = session();
    const l = s.comp.layers.addShape();
    const tr = l.property('ADBE Transform Group')!;
    (tr.property('ADBE Position') as PropHandle).setValue([500, 500, 0]);
    (tr.property('ADBE Scale') as PropHandle).setValue([200, 200, 100]);
    select(s.comp, l);
    expect(s.run('tools.anchor', {}).ok).toBe(true);
    // mock content rect centre = (0, 0) relative offset → anchor moves to (0,0): no change
    const ap = (tr.property('ADBE Anchor Point') as PropHandle).value as number[];
    const pos = (tr.property('ADBE Position') as PropHandle).value as number[];
    expect(ap.slice(0, 2)).toEqual([0, 0]);
    expect(pos.slice(0, 2)).toEqual([500, 500]);
  });
});
