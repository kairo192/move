/**
 * Executes recorded After Effects expressions against the mock DOM.
 *
 * Provides the subset of the AE expression language Aura uses (time, value,
 * effect(), thisComp.layer(), textIndex/selectorValue, vector helpers …).
 * Missing effects/layers throw exactly like AE's "effect named X is missing".
 */
import vm from 'node:vm';
import type { ExprRecord, MComp, MLayer, MNode, PropDef } from './mock-ae';
import { TextDocument } from './mock-ae';

export interface Sample {
  time: number;
  textIndex?: number;
  textTotal?: number;
}

const DIMS: Record<string, number[]> = {
  OneD: [1],
  TwoD: [2],
  TwoD_SPATIAL: [2],
  ThreeD: [1, 2, 3],
  ThreeD_SPATIAL: [2, 3],
  COLOR: [3, 4],
};

function vec(a: unknown, fn: string): number[] {
  if (!Array.isArray(a)) throw new Error(`${fn}() expects an array, got ${typeof a}`);
  return a as number[];
}

function findEffect(layer: MLayer, name: string): MNode {
  const parade = layer.root.find('ADBE Effect Parade')!;
  const fx = parade.children.find((c) => c.name === name);
  if (!fx) throw new Error(`effect named "${name}" is missing on layer "${layer.name}"`);
  return fx;
}

function layerApi(layer: MLayer) {
  const tr = layer.root.find('ADBE Transform Group')!;
  const prop = (mn: string) => ({
    get value() {
      return structuredClone(tr.find(mn)!.value);
    },
  });
  return {
    name: layer.name,
    inPoint: layer.inPoint,
    outPoint: layer.outPoint,
    effect(name: string) {
      const fx = findEffect(layer, name);
      return (key: number | string) => {
        const p = fx.find(key);
        if (!p) throw new Error(`effect "${name}" has no parameter ${key}`);
        return { value: structuredClone(p.value) };
      };
    },
    transform: {
      opacity: prop('ADBE Opacity'),
      position: prop('ADBE Position'),
      scale: prop('ADBE Scale'),
      rotation: prop('ADBE Rotate Z'),
      anchorPoint: prop('ADBE Anchor Point'),
    },
  };
}

function compApi(comp: MComp) {
  return {
    width: comp.width,
    height: comp.height,
    frameDuration: comp.frameDuration,
    duration: comp.duration,
    numLayers: comp.numLayers,
    layer(key: string | number) {
      const l = typeof key === 'number' ? comp._layers[key - 1] : comp._layers.find((x) => x.name === key);
      if (!l) throw new Error(`layer named "${key}" is missing`);
      return layerApi(l);
    },
  };
}

export class ExpressionRunner {
  private ctx: vm.Context;
  private script: vm.Script;
  private env: Record<string, unknown>;
  constructor(
    public rec: ExprRecord,
    comp: MComp,
  ) {
    const { node, layer } = rec;
    const def = node.def as PropDef;
    const keys = node.keys;
    let rand = 1;
    const random = (a?: unknown, b?: unknown) => {
      rand = (rand * 16807) % 2147483647;
      const r = rand / 2147483647;
      if (a === undefined) return r;
      if (b === undefined) return r * (a as number);
      return (a as number) + r * ((b as number) - (a as number));
    };
    const lin = (t: number, a: number, b: number, v0: number, v1: number) => {
      const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
      return v0 + (v1 - v0) * k;
    };
    const self = layerApi(layer);
    this.env = {
      Math,
      thisComp: compApi(comp),
      thisLayer: self,
      effect: self.effect,
      transform: self.transform,
      inPoint: layer.inPoint,
      outPoint: layer.outPoint,
      selectorValue: [100, 100, 100],
      numKeys: keys.length,
      key: (i: number) => ({ index: i, time: keys[i - 1].time, value: keys[i - 1].value }),
      nearestKey: (t: number) => {
        let best = 0;
        keys.forEach((k, i) => {
          if (Math.abs(k.time - t) < Math.abs(keys[best].time - t)) best = i;
        });
        return { index: best + 1, time: keys[best].time };
      },
      velocityAtTime: () => (Array.isArray(node.value) ? (node.value as number[]).map(() => 12) : 12),
      valueAtTime: () => structuredClone(node.value),
      loopOut: (mode = 'cycle') => {
        if (!['cycle', 'pingpong', 'offset', 'continue'].includes(mode)) throw new Error(`bad loopOut type ${mode}`);
        return structuredClone(node.value);
      },
      mul: (a: unknown, k: number) => vec(a, 'mul').map((x) => x * k),
      div: (a: unknown, k: number) => vec(a, 'div').map((x) => x / k),
      add: (a: unknown, b: unknown) => vec(a, 'add').map((x, i) => x + (vec(b, 'add')[i] ?? 0)),
      sub: (a: unknown, b: unknown) => vec(a, 'sub').map((x, i) => x - (vec(b, 'sub')[i] ?? 0)),
      clamp: (v: number, a: number, b: number) => Math.min(b, Math.max(a, v)),
      linear: (t: number, a: unknown, b: unknown, v0?: unknown, v1?: unknown) => {
        const [t0, t1, A0, A1] = v0 === undefined ? [0, 1, a, b] : [a as number, b as number, v0, v1];
        if (Array.isArray(A0)) return (A0 as number[]).map((x, i) => lin(t, t0, t1, x, vec(A1, 'linear')[i]));
        return lin(t, t0, t1, A0 as number, A1 as number);
      },
      createPath: (points: unknown, ins: unknown, outs: unknown, closed: unknown) => {
        const arrs = [points, ins, outs].map((x) => vec(x, 'createPath') as unknown as number[][]);
        if (!arrs.every((a) => a.length === arrs[0].length)) throw new Error('createPath: points/tangents length mismatch');
        if (!arrs.every((a) => a.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))))
          throw new Error('createPath: non-finite point');
        return { __path: true, points: arrs[0], closed: !!closed };
      },
      random,
      seedRandom: () => undefined,
      posterizeTime: (fps: number) => {
        if (!(fps > 0)) throw new Error('posterizeTime needs fps > 0');
      },
      wiggle: () => structuredClone(node.value),
      framesToTime: (f: number) => f * comp.frameDuration,
      timeToFrames: (t: number) => Math.round(t / comp.frameDuration),
    };
    this.ctx = vm.createContext(this.env);
    try {
      this.script = new vm.Script(rec.code, { filename: node.path() });
    } catch (e) {
      throw new Error(`Syntax error in expression on ${node.path()}: ${(e as Error).message}\n${rec.code}`);
    }
    void def;
  }

  run(s: Sample): unknown {
    const { node } = this.rec;
    const def = node.def as PropDef;
    this.env.time = s.time;
    this.env.textIndex = s.textIndex ?? 1;
    this.env.textTotal = s.textTotal ?? 1;
    this.env.value =
      def.vt === 'TEXT_DOCUMENT' ? (node.value as TextDocument).text : structuredClone(node.value);
    let result: unknown;
    try {
      result = this.script.runInContext(this.ctx, { timeout: 500 });
    } catch (e) {
      throw new Error(`Expression on ${node.path()} threw at t=${s.time}: ${(e as Error).message}\n---\n${this.rec.code}`);
    }
    this.validate(result, s);
    return result;
  }

  private validate(r: unknown, s: Sample) {
    const { node } = this.rec;
    const def = node.def as PropDef;
    const bad = (why: string) => {
      throw new Error(
        `Expression on ${node.path()} returned ${JSON.stringify(r)} at t=${s.time} (textIndex ${s.textIndex}): ${why}\n---\n${this.rec.code}`,
      );
    };
    if (def.vt === 'TEXT_DOCUMENT') {
      if (typeof r !== 'string') bad('expected a string');
      return;
    }
    if (def.vt === 'SHAPE') {
      if (!r || typeof r !== 'object' || !(r as { __path?: boolean }).__path) bad('expected createPath() result');
      return;
    }
    const dims = DIMS[def.vt];
    if (!dims) bad(`unsupported property type ${def.vt}`);
    if (dims.length === 1 && dims[0] === 1) {
      const v = Array.isArray(r) && r.length === 1 ? r[0] : r;
      if (typeof v !== 'number' || !Number.isFinite(v)) bad('expected a finite number');
      return;
    }
    if (!Array.isArray(r) || !dims.includes(r.length)) bad(`expected array of length ${dims.join('/')}`);
    if (!(r as unknown[]).every((x) => typeof x === 'number' && Number.isFinite(x))) bad('non-finite component');
  }
}

/** Run every recorded expression across a timeline sweep; returns #evaluations. */
export function sweepExpressions(comp: MComp, records: ExprRecord[]): number {
  let count = 0;
  for (const rec of records) {
    if (rec.layer.removed || rec.node.removed) continue;
    const runner = new ExpressionRunner(rec, comp);
    const { inPoint, outPoint } = rec.layer;
    const times = [-0.2, 0, 0.03, 0.2, 0.5, 1, 1.7, 3, 5].map((t) => inPoint + t);
    times.push(outPoint - 0.4, outPoint - 0.01, outPoint);
    const usesText = /textIndex|textTotal|selectorValue/.test(rec.code);
    const total = usesText ? 6 : 1;
    for (const time of times) {
      for (let i = 1; i <= total; i++) {
        runner.run({ time, textIndex: i, textTotal: total });
        count++;
      }
    }
  }
  return count;
}
