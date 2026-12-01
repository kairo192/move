import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { session } from './harness';
import { ExpressionRunner } from './expr-sandbox';
import { MComp, World } from './mock-ae';
import { ease, spring } from '../src/shared/motion';

/** The harness is only useful if it fails where AE would. Prove it. */
describe('mock After Effects is strict', () => {
  it('invalidates sibling handles after addProperty (like AE)', () => {
    const comp = new MComp(new World());
    const layer = comp.layers.addShape();
    const fx = layer.property('ADBE Effect Parade')!;
    const first = fx.addProperty('ADBE Slider Control');
    fx.addProperty('ADBE Slider Control');
    expect(() => first.name).toThrow(/Object is invalid/);
    expect(fx.numProperties).toBe(2); // the parent stays valid
  });

  it('rejects wrong dimensions and out-of-range popups', () => {
    const comp = new MComp(new World());
    const fx = comp.layers.addShape().property('ADBE Effect Parade')!.addProperty('ADBE Glo2');
    expect(() => fx.property('ADBE Glo2-0007')!.setValue(9)).toThrow(/above max/);
    expect(() => fx.property('ADBE Glo2-0012')!.setValue([1, 1])).toThrow(/expected \[r, g, b, a\]/);
  });

  it('runs host code without ES5 built-ins', () => {
    const s = session();
    expect(s.run('text.fadeUp', {}).ok).toBe(true);
    const ctx = vm.createContext({});
    vm.runInContext('delete Array.prototype.indexOf', ctx);
    expect(() => vm.runInContext('[1].indexOf(1)', ctx)).toThrow();
  });

  it('expression sandbox reports missing effects', () => {
    const s = session();
    expect(s.run('shape.squircle', {}).ok).toBe(true);
    const layer = s.comp._layers[0];
    const parade = layer.root.find('ADBE Effect Parade')!;
    parade.children.find((c) => c.name.endsWith('| Response'))!.name = 'renamed';
    const rec = s.world.expressions.find((r) => r.node.def.matchName === 'ADBE Scale')!;
    expect(() => new ExpressionRunner(rec, s.comp).run({ time: 1 })).toThrow(/is missing/);
  });
});

/** Panel previews use src/shared/motion.ts; AE uses the expression strings. They must agree. */
describe('motion parity: panel preview ≡ After Effects expression', () => {
  const s = session();
  const host = (code: string) => vm.runInContext(code, s.ctx);

  it('spring()', () => {
    const fn = host(`(function(){ ${host('AURA.JS_SPRING')}; return aSpring; })()`);
    for (const [r, d] of [
      [0.5, 0.6],
      [1, 1],
      [0.3, 0.2],
      [2, 1.4],
    ]) {
      for (let t = -0.2; t < 3; t += 0.07) expect(fn(t, r, d)).toBeCloseTo(spring(t, r, d), 10);
    }
  });

  it.each(['expo', 'quart', 'back'] as const)('ease %s', (kind) => {
    const fn = host(`(function(){ ${host(`AURA.JS_EASE.${kind}`)}; return aEase; })()`);
    for (let x = -0.2; x < 1.3; x += 0.05) expect(fn(x)).toBeCloseTo(ease[kind](x), 10);
  });
});
