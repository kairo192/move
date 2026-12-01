import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { select, session } from './harness';
import { ExpressionRunner } from './expr-sandbox';
import { ease, inOut, transitionClock } from '../src/shared/motion';
import type { PropHandle } from './mock-ae';

const exprOf = (s: ReturnType<typeof session>, pred: (path: string, mn: string) => boolean) =>
  s.world.expressions.filter((r) => pred(r.node.path(), r.node.def.matchName));
const run = (s: ReturnType<typeof session>, rec: (typeof s.world.expressions)[number], time: number, textIndex = 1, textTotal = 1) =>
  new ExpressionRunner(rec, s.comp).run({ time, textIndex, textTotal });

describe('transitions', () => {
  it('circle fully covers the frame at the midpoint, clear at both ends, and is trimmed', () => {
    const s = session();
    s.comp.time = 2;
    const res = s.run('transition.circle', { duration: 1.2, offset: 0.12 });
    expect(res.ok).toBe(true);
    expect(res.message).toMatch(/cut to your next shot at 2\.72s/);
    const layer = s.comp._layers[0];
    expect(layer.inPoint).toBe(2);
    expect(layer.outPoint).toBeLessThan(3.5 + 0.12);
    const diag = Math.hypot(1920, 1080);
    for (const rec of exprOf(s, (_p, mn) => mn === 'ADBE Vector Ellipse Size')) {
      expect((run(s, rec, 2) as number[])[0]).toBeCloseTo(0, 3);
      expect((run(s, rec, 2.6 + 0.12) as number[])[0]).toBeGreaterThan(diag);
      expect((run(s, rec, 3.45) as number[])[0]).toBeCloseTo(0, 3);
    }
  });

  it('"cover only" holds the colour and is not trimmed', () => {
    const s = session();
    expect(s.run('transition.circle', { mode: 'in', duration: 1 }).ok).toBe(true);
    expect(s.comp._layers[0].outPoint).toBe(s.comp.duration);
    const rec = exprOf(s, (_p, mn) => mn === 'ADBE Vector Ellipse Size')[0];
    expect((run(s, rec, 8) as number[])[0]).toBeGreaterThan(2000);
  });

  it('panels sit exactly on screen at the midpoint', () => {
    const s = session();
    expect(s.run('transition.panels', { duration: 1, stagger: 0 }).ok).toBe(true);
    for (const rec of exprOf(s, (_p, mn) => mn === 'ADBE Vector Position')) {
      expect(run(s, rec, 0.5)).toEqual([expect.closeTo(0, 3), expect.closeTo(0, 3)]);
      expect(Math.abs((run(s, rec, 0) as number[])[0])).toBeGreaterThan(1900);
    }
  });

  it('staggered panels and blinds are all fully on screen at the cut point', () => {
    const s = session();
    const res = s.run('transition.panels', { duration: 1, stagger: 0.1 });
    expect(res.message).toMatch(/at 0\.7s/);
    for (const rec of exprOf(s, (_p, mn) => mn === 'ADBE Vector Position')) {
      expect(run(s, rec, 0.7)).toEqual([expect.closeTo(0, 3), expect.closeTo(0, 3)]);
    }
    const b = session();
    expect(b.run('transition.blinds', { duration: 1, stagger: 0.05, bars: 6 }).ok).toBe(true);
    const widths = exprOf(b, (_p, mn) => mn === 'ADBE Vector Rect Size').map((r) => (run(b, r, 0.5 + 5 * 0.05) as number[])[0]);
    widths.forEach((w) => expect(w).toBeCloseTo(1920, 2));
  });

  it('blinds are full width at the midpoint', () => {
    const s = session();
    expect(s.run('transition.blinds', { duration: 1, stagger: 0, bars: 4 }).ok).toBe(true);
    const sizes = exprOf(s, (_p, mn) => mn === 'ADBE Vector Rect Size').map((r) => (run(s, r, 0.5) as number[])[0]);
    expect(sizes).toHaveLength(4);
    sizes.forEach((w) => expect(w).toBeCloseTo(1920, 2));
  });

  it('zoom punch scales 100 → zoom → 100 and flashes at the cut', () => {
    const s = session();
    expect(s.run('transition.zoom', { duration: 0.6, scale: 300 }).ok).toBe(true);
    const sc = exprOf(s, (p) => p.endsWith('Scale Height'))[0];
    expect(run(s, sc, 0)).toBeCloseTo(100, 3);
    expect(run(s, sc, 0.3)).toBeCloseTo(300, 1);
    expect(run(s, sc, 0.6)).toBeCloseTo(100, 3);
    const flash = exprOf(s, (p, mn) => mn === 'ADBE Opacity' && p.includes('Flash'))[0];
    expect(run(s, flash, 0.3)).toBeCloseTo(55, 0);
    expect(run(s, flash, 0)).toBeLessThan(1);
  });
});

describe('text pro', () => {
  it('counter counts with separators, prefix and suffix', () => {
    const s = session();
    expect(s.run('text.counter', { from: 0, to: 234567, prefix: '$', suffix: '+', duration: 2 }).ok).toBe(true);
    const rec = exprOf(s, (_p, mn) => mn === 'ADBE Text Document')[0];
    expect(run(s, rec, 0)).toBe('$0+');
    expect(run(s, rec, 5)).toBe('$234,567+');
    const mid = run(s, rec, 0.4) as string;
    expect(mid).toMatch(/^\$[\d,]+\+$/);
  });

  it('counter supports values beyond the ±1,000,000 slider limit', () => {
    const s = session();
    expect(s.run('text.counter', { from: 0, to: 2500000000, prefix: '', suffix: '' }).ok).toBe(true);
    const rec = exprOf(s, (_p, mn) => mn === 'ADBE Text Document')[0];
    expect(run(s, rec, 9)).toBe('2,500,000,000');
  });

  it('host number formatter matches the expression', () => {
    const s = session();
    const f = (v: number, d: number, sep: string) => vm.runInContext(`AURA.formatNumber(${v}, ${d}, ${JSON.stringify(sep)})`, s.ctx);
    expect(f(1234567.5, 1, ',')).toBe('1,234,567.5');
    expect(f(-1000, 0, ' ')).toBe('-1 000');
    expect(f(999, 2, ',')).toBe('999.00');
  });

  it('mask rise adds a mask that Remove Aura cleans up', () => {
    const s = session();
    const t = s.comp.layers.addText('Mask me');
    select(s.comp, t);
    expect(s.run('text.maskRise', {}).ok).toBe(true);
    expect(t.root.find('ADBE Mask Parade')!.children.map((c) => c.name)).toEqual(['Aura Mask Rise']);
    expect(s.run('tools.cleanup', {}).ok).toBe(true);
    expect(t.root.find('ADBE Mask Parade')!.children).toHaveLength(0);
  });

  it('glitch settles to clean text after its duration', () => {
    const s = session();
    expect(s.run('text.glitch', { duration: 1, density: 100 }).ok).toBe(true);
    const sel = exprOf(s, (_p, mn) => mn === 'ADBE Text Expressible Amount');
    expect(sel).toHaveLength(2);
    for (const rec of sel) for (let i = 1; i <= 6; i++) expect(Math.abs((run(s, rec, 3, i, 6) as number[])[0])).toBe(0);
  });

  it('highlight layer sits under and is parented to the text', () => {
    const s = session();
    const t = s.comp.layers.addText('Mark');
    select(s.comp, t);
    expect(s.run('text.highlight', {}).ok).toBe(true);
    const hl = s.comp._layers.find((l) => l.name === 'Aura Highlight')!;
    expect(hl.parent).toBe(t);
    expect(hl.index).toBe(t.index + 1);
    const sc = exprOf(s, (_p, mn) => mn === 'ADBE Vector Scale')[0];
    expect(run(s, sc, 5)).toEqual([expect.closeTo(100, 2), 100]);
  });
});

describe('shapes pro', () => {
  it('blob emits a closed path with the requested lobes', () => {
    const s = session();
    expect(s.run('shape.blob', { points: 9 }).ok).toBe(true);
    const rec = exprOf(s, (_p, mn) => mn === 'ADBE Vector Shape')[0];
    const path = run(s, rec, 2) as { points: number[][]; closed: boolean };
    expect(path.points).toHaveLength(9);
    expect(path.closed).toBe(true);
  });

  it('success check: ring, disc and tick all complete', () => {
    const s = session();
    expect(s.run('shape.check', {}).ok).toBe(true);
    const ends = exprOf(s, (_p, mn) => mn === 'ADBE Vector Trim End').map((r) => run(s, r, 3));
    expect(ends).toEqual([expect.closeTo(100, 1), expect.closeTo(100, 1)]);
  });
});

describe('tools pro', () => {
  it('stagger offsets layers by N frames in selection order', () => {
    const s = session();
    const a = s.comp.layers.addShape();
    const b = s.comp.layers.addShape();
    const c = s.comp.layers.addShape();
    select(s.comp, a, b, c);
    expect(s.run('tools.stagger', { step: 3, order: 'top' }).ok).toBe(true);
    const sorted = [a, b, c].sort((x, y) => x.index - y.index);
    expect(sorted.map((l) => Math.round(l.startTime * 30))).toEqual([0, 3, 6]);
  });

  it('smart wiggle adds live sliders and a seamless-loop expression', () => {
    const s = session();
    const l = s.comp.layers.addShape();
    const tr = l.property('ADBE Transform Group')!;
    s.comp.selectedProperties = [tr.property('ADBE Position') as PropHandle, tr.property('ADBE Rotate Z') as PropHandle];
    const res = s.run('tools.wiggle', { loop: true });
    expect(res.ok, JSON.stringify(res)).toBe(true);
    expect(l.root.find('ADBE Effect Parade')!.children.map((c) => c.name)).toEqual([
      'Aura Wiggle | Frequency',
      'Aura Wiggle | Amplitude',
      'Aura Wiggle | Loop Length',
    ]);
    s.sweep();
  });
});

describe('motion parity (v1.1)', () => {
  const s = session();
  const host = (code: string) => vm.runInContext(code, s.ctx);
  it('bounce ease', () => {
    const fn = host(`(function(){ ${host('AURA.JS_EASE.bounce')}; return aEase; })()`);
    for (let x = -0.1; x < 1.2; x += 0.013) expect(fn(x)).toBeCloseTo(ease.bounce(x), 10);
  });
  it('in-out + transition clock', () => {
    const fn = host(`(function(){ ${host('AURA.JS_IO')}; return aIO; })()`);
    for (let x = -0.1; x < 1.2; x += 0.02) expect(fn(x)).toBeCloseTo(inOut(x), 10);
    for (const mode of ['inout', 'in', 'out']) {
      const src = host(`AURA.transitionHeader("X", ${JSON.stringify(mode)})`).replace(/effect\("X"\)\(1\)\.value/, '1.2');
      for (let t = 0; t < 1.6; t += 0.1) {
        const got = vm.runInNewContext(`var time = ${t}, inPoint = 0; ${src}; [aIn(0.1), aOut(0.1)]`);
        const want = transitionClock(mode, 1.2, t);
        expect(got[0]).toBeCloseTo(want.aIn(0.1), 10);
        expect(got[1]).toBeCloseTo(want.aOut(0.1), 10);
      }
    }
  });
});

describe('motion parity (v1.2 camera clocks)', () => {
  const s = session();
  it('aInL/aOutL/aInE/aOutE match the panel clock', () => {
    for (const mode of ['inout', 'in', 'out']) {
      const src = vm.runInContext(`AURA.transitionHeader("X", ${JSON.stringify(mode)})`, s.ctx).replace(/effect\("X"\)\(1\)\.value/, '0.8');
      for (let t = 0; t < 1.1; t += 0.05) {
        const got = vm.runInNewContext(`var time = ${t}, inPoint = 0; ${src}; [aInL(0.05), aOutL(0.05), aInE(0.05), aOutE(0.05)]`);
        const w = transitionClock(mode, 0.8, t);
        [w.aInL(0.05), w.aOutL(0.05), w.aInE(0.05), w.aOutE(0.05)].forEach((x, i) => expect(got[i]).toBeCloseTo(x, 10));
      }
    }
  });
});
