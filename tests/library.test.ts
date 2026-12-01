import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { session } from './harness';
import { ExpressionRunner } from './expr-sandbox';
import { CATEGORIES, PRESETS, SECTIONS } from '../src/shared/presets';

type S = ReturnType<typeof session>;
const recs = (s: S, pred: (path: string, mn: string) => boolean) => s.world.expressions.filter((r) => pred(r.node.path(), r.node.def.matchName));
const at = (s: S, rec: S['world']['expressions'][number], time: number) => new ExpressionRunner(rec, s.comp).run({ time });
const cutOf = (msg: string | undefined) => Number(/at ([\d.]+)s/.exec(msg ?? '')![1]);
const DIAG = Math.hypot(1920, 1080);

/** Point-in-polygon for the liquid path. */
function inside(pts: number[][], x: number, y: number) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

describe('library sections', () => {
  it('every transition and shape appears in exactly one section', () => {
    for (const cat of ['transitions', 'shapes'] as const) {
      const ids = SECTIONS[cat]!.flatMap((s) => s.ids);
      const inCat = PRESETS.filter((p) => p.category === cat).map((p) => p.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect([...ids].sort()).toEqual([...inCat].sort());
    }
    expect(CATEGORIES.map((c) => c.id)).toContain('transitions');
  });

  it('preset ids are unique', () => {
    const ids = PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('transition library covers the frame at the reported cut', () => {
  it('liquid wipe: every sample point of the frame is inside both liquid layers at the cut', () => {
    const s = session();
    const res = s.run('transition.liquid', { duration: 1.2, offset: 0.1 });
    const cut = cutOf(res.message);
    expect(cut).toBeCloseTo(0.7, 5);
    for (const rec of recs(s, (_p, mn) => mn === 'ADBE Vector Shape')) {
      const path = at(s, rec, cut) as { points: number[][] };
      for (let x = -950; x <= 950; x += 95) for (let y = -530; y <= 530; y += 106) expect(inside(path.points, x, y)).toBe(true);
      const start = at(s, rec, 0) as { points: number[][] };
      expect(inside(start.points, 0, 0)).toBe(false);
    }
  });

  it('clock wipe: both sweeps are full circles at the cut and gone at the end', () => {
    const s = session();
    const res = s.run('transition.clock', { duration: 1, offset: 0.1 });
    const cut = cutOf(res.message);
    const ends = recs(s, (_p, mn) => mn === 'ADBE Vector Trim End');
    const starts = recs(s, (_p, mn) => mn === 'ADBE Vector Trim Start');
    ends.forEach((r) => expect(at(s, r, cut)).toBeCloseTo(100, 4));
    starts.forEach((r) => expect(at(s, r, cut)).toBeCloseTo(0, 4));
    starts.forEach((r) => expect(at(s, r, 1.3)).toBeCloseTo(100, 4));
  });

  it('split doors are closed (meeting in the middle) at the cut', () => {
    const s = session();
    const res = s.run('transition.doors', { duration: 1 });
    const cut = cutOf(res.message);
    const doors = recs(s, (p, mn) => mn === 'ADBE Vector Position' && p.includes('Door'));
    expect(doors).toHaveLength(2);
    const ys = doors.map((r) => (at(s, r, cut) as number[])[1]);
    expect(ys.map(Math.abs)).toEqual([expect.closeTo(270, 3), expect.closeTo(270, 3)]);
    expect(Math.abs((at(s, doors[0], 0) as number[])[1])).toBeGreaterThan(700);
  });

  it.each(['star', 'heart', 'hexagon'])('%s iris is large enough to cover the corners at the cut', (shape) => {
    const s = session();
    const res = s.run('transition.iris', { shape, duration: 1.2, offset: 0.1 });
    const cut = cutOf(res.message);
    const rIn = { star: 36, heart: 38, hexagon: 86 }[shape]!;
    for (const r of recs(s, (_p, mn) => mn === 'ADBE Vector Scale')) {
      const sc = (at(s, r, cut) as number[])[0];
      expect((rIn * sc) / 100).toBeGreaterThanOrEqual(DIAG / 2);
      expect((at(s, r, 0) as number[])[0]).toBeCloseTo(0, 4);
    }
  });

  it.each(['dots', 'tiles'])('%s grid: every cell is fully grown at the cut', (style) => {
    const s = session();
    const res = s.run('transition.grid', { style, duration: 1, spread: 0.3 });
    const cut = cutOf(res.message);
    const cells = recs(s, (_p, mn) => mn === 'ADBE Vector Ellipse Size' || mn === 'ADBE Vector Rect Size');
    expect(cells.length).toBeGreaterThanOrEqual(40);
    const cell = 1920 / (style === 'dots' ? 14 : 8);
    for (const r of cells) {
      const v = (at(s, r, cut) as number[])[0];
      expect(v).toBeGreaterThanOrEqual(style === 'dots' ? cell * Math.SQRT2 : cell);
    }
  });

  it('slash stripes are rotated and cover the diagonal at the cut', () => {
    const s = session();
    const res = s.run('transition.blinds', { angle: -28, bars: 7, duration: 1, stagger: 0.04 });
    const cut = cutOf(res.message);
    const sizes = recs(s, (_p, mn) => mn === 'ADBE Vector Rect Size').map((r) => (at(s, r, cut) as number[])[0]);
    sizes.forEach((w) => expect(w).toBeGreaterThan(DIAG));
    const groups = s.comp._layers[0].root.find('ADBE Root Vectors Group')!.children;
    expect(groups[0].find('ADBE Vector Transform Group')!.find('ADBE Vector Rotation')!.value).toBe(-28);
  });

  it('whip pan: frame sits still at start/end and is pushed a full width at the cut', () => {
    const s = session();
    s.run('transition.whip', { duration: 0.5, direction: 'left' });
    const pos = recs(s, (p) => p.endsWith('Camera › Position'))[0];
    expect(at(s, pos, 0)).toEqual([960, 540]);
    expect((at(s, pos, 0.25) as number[])[0]).toBeCloseTo(960 - 1920, 3);
    expect((at(s, pos, 0.5) as number[])[0]).toBeCloseTo(960, 3);
  });

  it.each([180, 90, 270, -360])('spin %s°: continuous through the cut and upright at the end', (angle) => {
    const s = session();
    s.run('transition.spin', { duration: 0.6, angle });
    const r = recs(s, (p) => p.endsWith('Camera › Rotation'))[0];
    const before = at(s, r, 0.2999) as number;
    const after = at(s, r, 0.3001) as number;
    expect(Math.abs(after - before)).toBeLessThan(1);
    expect(at(s, r, 0)).toBeCloseTo(0, 5);
    expect(((at(s, r, 0.6) as number) % 360 + 360) % 360).toBeCloseTo(0, 5);
  });

  it('pixelate is coarsest exactly at the cut and invisible at the ends', () => {
    const s = session();
    s.run('transition.pixelate', { duration: 0.8, blocks: 12 });
    const hb = recs(s, (p) => p.endsWith('Horizontal Blocks'))[0];
    expect(at(s, hb, 0.4)).toBe(12);
    expect(at(s, hb, 0)).toBe(1920);
    expect(at(s, hb, 0.8)).toBe(1920);
  });

  it('pixelate switches itself off at the ends, even on comps wider than Mosaic allows', () => {
    for (const w of [1920, 7680]) {
      const s = session({ width: w, height: Math.round((w * 9) / 16) });
      s.run('transition.pixelate', { duration: 0.8, blocks: 12 });
      const op = recs(s, (_p, mn) => mn === 'ADBE Opacity')[0];
      expect(at(s, op, 0)).toBe(0);
      expect(at(s, op, 0.8)).toBe(0);
      expect(at(s, op, 0.4)).toBe(100);
      const hb = recs(s, (p) => p.endsWith('Horizontal Blocks'))[0];
      for (let t = 0; t <= 0.8; t += 0.05) expect(at(s, hb, t) as number).toBeLessThanOrEqual(4000);
    }
  });

  it('slash stripes is named as such in the timeline', () => {
    const s = session();
    s.run('transition.blinds', { angle: 30 });
    expect(s.comp._layers[0].name).toBe('Aura Slash Stripes');
    expect(s.comp._layers[0].root.find('ADBE Effect Parade')!.children.map((c) => c.name)).toContain('Aura Slash Stripes | Stagger');
  });

  it('impact shake decays to a still frame', () => {
    const s = session();
    s.run('transition.shake', { duration: 0.6 });
    const pos = recs(s, (p) => p.endsWith('Camera › Position'))[0];
    expect(at(s, pos, 0.6)).toEqual([960, 540]);
    expect(at(s, pos, 0.02)).not.toEqual([960, 540]);
  });
});

describe('shape elements', () => {
  it('shapeGroup does not leak a static path into a later expression-only path', () => {
    const s = session();
    const layer = s.comp.layers.addShape();
    layer.name = 'Mixed';
    s.ctx.__layer = layer;
    vm.runInContext('AURA.shapeGroup(__layer, { name: "G", paths: [{ vertices: [[0,0],[10,0]], closed: false }, {}] })', s.ctx);
    const vectors = layer.root.find('ADBE Root Vectors Group')!.children[0].find('ADBE Vectors Group')!;
    const [p1, p2] = vectors.children.map((c) => c.find('ADBE Vector Shape')!.value);
    expect(p1).toBeTruthy();
    expect(p2).toBeUndefined();
  });

  it.each(['arrow', 'circle', 'underline', 'strike'])('%s annotation fully draws on', (kind) => {
    const s = session();
    expect(s.run('shape.annotate', { kind, duration: 0.6 }).ok).toBe(true);
    const ends = recs(s, (_p, mn) => mn === 'ADBE Vector Trim End');
    expect(ends.length).toBeGreaterThan(0);
    ends.forEach((r) => {
      expect(at(s, r, 0)).toBeCloseTo(0, 5);
      expect(at(s, r, 2)).toBeCloseTo(100, 5);
    });
  });

  it('progress bar reaches its target', () => {
    const s = session();
    s.run('shape.progress', { width: 1000, target: 60, duration: 2 });
    const size = recs(s, (_p, mn) => mn === 'ADBE Vector Rect Size')[0];
    expect((at(s, size, 3) as number[])[0]).toBeCloseTo(600 * (1920 / 1920), 3);
  });

  it('location pin lands at the comp centre', () => {
    const s = session();
    s.run('shape.pin', { duration: 0.9, height: 400 });
    const pos = recs(s, (_p, mn) => mn === 'ADBE Position')[0];
    const landed = at(s, pos, 2) as number[];
    const start = at(s, pos, 0) as number[];
    expect(landed[1] - start[1]).toBeCloseTo(400, 3);
  });

  it('confetti burst fires up then falls off screen; rain keeps falling in view', () => {
    const s = session();
    s.run('shape.confetti', { mode: 'burst', count: 12 });
    const ys = recs(s, (_p, mn) => mn === 'ADBE Vector Position').map((r) => [at(s, r, 0.4) as number[], at(s, r, 4) as number[]]);
    expect(ys).toHaveLength(12);
    ys.forEach(([early, late]) => {
      expect(early[1]).toBeLessThan(540);
      expect(late[1]).toBeGreaterThan(540);
    });
    const r = session();
    r.run('shape.confetti', { mode: 'rain', count: 30 });
    // every piece starts above the frame and falls in from the top
    recs(r, (_p, mn) => mn === 'ADBE Vector Position').forEach((rec) => {
      expect((at(r, rec, 0) as number[])[1]).toBeLessThan(-540);
    });
    recs(r, (_p, mn) => mn === 'ADBE Vector Position').forEach((rec) => {
      const y = (at(r, rec, 7) as number[])[1];
      expect(y).toBeGreaterThanOrEqual(-660);
      expect(y).toBeLessThanOrEqual(660);
    });
  });

  it('sparkles layout is reproducible from its seed', () => {
    const pos = (seed: number) => {
      const s = session();
      s.run('shape.sparkles', { seed, count: 5 });
      return s.comp._layers[0].root.find('ADBE Root Vectors Group')!.children.map((g) => g.find('ADBE Vector Transform Group')!.find('ADBE Vector Position')!.value);
    };
    expect(pos(42)).toEqual(pos(42));
    expect(pos(42)).not.toEqual(pos(43));
  });
});
