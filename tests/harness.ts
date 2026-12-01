/** Loads the real host bundle into an ES3-like sandbox wired to the mock AE. */
import vm from 'node:vm';
import { bundleHost } from '../scripts/build-host.mjs';
import { buildCall, type HostResult } from '../src/panel/lib/bridge';
import { aeGlobals, MComp, World, type MLayer } from './mock-ae';
import { sweepExpressions } from './expr-sandbox';

const BUNDLE = bundleHost();

/** Built-ins that ExtendScript (ES3) does not have. */
const STRIP_ES5 = `
  delete Array.prototype.forEach; delete Array.prototype.map; delete Array.prototype.filter;
  delete Array.prototype.reduce; delete Array.prototype.reduceRight; delete Array.prototype.some;
  delete Array.prototype.every; delete Array.prototype.indexOf; delete Array.prototype.lastIndexOf;
  delete Array.prototype.includes; delete Array.prototype.find; delete Array.isArray;
  delete Object.keys; delete Object.create; delete Object.assign; delete Object.entries;
  delete String.prototype.trim; delete String.prototype.includes; delete String.prototype.startsWith;
  delete Function.prototype.bind; delete Date.now; delete this.JSON;
`;

export interface Session {
  ctx: vm.Context;
  world: World;
  comp: MComp;
  run(action: string, params?: Record<string, unknown>): HostResult;
  context(): Record<string, unknown>;
  sweep(): number;
}

export function session(opts: { width?: number; height?: number; noComp?: boolean } = {}): Session {
  const world = new World();
  const comp = new MComp(world, opts.width ?? 1920, opts.height ?? 1080);
  const ctx = vm.createContext({ ...aeGlobals(opts.noComp ? null : comp, world) });
  vm.runInContext(STRIP_ES5, ctx);
  vm.runInContext(BUNDLE, ctx, { filename: 'aura.jsx' });
  return {
    ctx,
    world,
    comp,
    run(action, params = {}) {
      const raw = vm.runInContext(buildCall(action, { _atPlayhead: true, ...params }), ctx) as string;
      if (typeof raw !== 'string') throw new Error('AURA.run must return a string');
      return JSON.parse(raw) as HostResult;
    },
    context() {
      return JSON.parse(vm.runInContext('AURA.context()', ctx) as string);
    },
    sweep() {
      return sweepExpressions(comp, world.expressions);
    },
  };
}

export function select(comp: MComp, ...layers: MLayer[]) {
  for (const l of comp._layers) l.selected = false;
  for (const l of layers) l.selected = true;
}

export { BUNDLE };
