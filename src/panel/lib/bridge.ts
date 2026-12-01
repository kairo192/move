/**
 * Panel ⇄ After Effects bridge.
 *
 * Inside AE the CEP runtime injects `window.__adobe_cep__`; we talk to the
 * ExtendScript host (dist/host/aura.jsx) through evalScript. In a normal
 * browser (npm run dev) a simulated host answers instead, so the whole UI can
 * be developed and demoed without After Effects.
 */

export interface HostResult {
  ok: boolean;
  message?: string;
  error?: string;
  warnings?: string[];
  created?: string[];
  partial?: boolean;
  line?: number | null;
}

export interface HostContext {
  ok: boolean;
  version?: string;
  host?: string;
  hasComp: boolean;
  comp?: { name: string; width: number; height: number; fps: number; duration: number; time: number };
  selection?: { layers: number; text: number; shape: number; other: number; properties: number };
  error?: string;
}

interface CEP {
  evalScript(script: string, callback?: (result: string) => void): void;
  getSystemPath(type: string): string;
  getHostEnvironment(): string;
}

declare global {
  interface Window {
    __adobe_cep__?: CEP;
  }
}

/** Serialises a host call. JSON is a valid ES3 object literal (bar U+2028/9). */
export function buildCall(action: string, params: Record<string, unknown>): string {
  const safe = (s: string) => s.replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `AURA.run(${safe(JSON.stringify(action))}, ${safe(JSON.stringify(params))})`;
}

export const isInAE = () => typeof window !== 'undefined' && !!window.__adobe_cep__;

function evalScript(script: string): Promise<string> {
  return new Promise((resolve) => {
    window.__adobe_cep__!.evalScript(script, (r) => resolve(r));
  });
}

function extensionPath(): string {
  let p = decodeURI(window.__adobe_cep__!.getSystemPath('extension'));
  p = navigator.platform.toLowerCase().startsWith('win') ? p.replace('file:///', '') : p.replace('file://', '');
  return p;
}

let hostReady: Promise<void> | null = null;

/** Makes sure the ExtendScript bundle is loaded (it can be lost when AE resets the engine). */
function ensureHost(): Promise<void> {
  if (!hostReady) {
    hostReady = (async () => {
      const v = await evalScript('typeof AURA === "object" && AURA.version ? AURA.version : ""');
      if (!v || v === 'EvalScript error.') {
        const file = JSON.stringify(`${extensionPath()}/host/aura.jsx`);
        await evalScript(`$.evalFile(new File(${file}))`);
      }
    })().catch((e) => {
      hostReady = null;
      throw e;
    });
  }
  return hostReady;
}

function parse<T>(raw: string, fallback: T): T {
  if (!raw || raw === 'EvalScript error.' || raw === 'undefined') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function runAction(action: string, params: Record<string, unknown>): Promise<HostResult> {
  if (!isInAE()) return simulate(action, params);
  try {
    await ensureHost();
    const raw = await evalScript(buildCall(action, params));
    const res = parse<HostResult>(raw, {
      ok: false,
      error: 'After Effects did not answer. Reload the panel (Window ▸ Extensions ▸ Aura FX).',
    });
    if (!res.ok && /Unknown action/.test(res.error ?? '')) hostReady = null;
    return res;
  } catch (e) {
    return { ok: false, error: String(e) };
  }
}

export async function getContext(): Promise<HostContext> {
  if (!isInAE()) return simulatedContext;
  try {
    await ensureHost();
    return parse<HostContext>(await evalScript('AURA.context()'), { ok: false, hasComp: false, error: 'No response' });
  } catch (e) {
    return { ok: false, hasComp: false, error: String(e) };
  }
}

/** Panel background colour reported by AE, so we can blend in. */
export function hostBackground(): string | null {
  if (!isInAE()) return null;
  try {
    const env = JSON.parse(window.__adobe_cep__!.getHostEnvironment());
    const c = env?.appSkinInfo?.panelBackgroundColor?.color;
    if (!c) return null;
    return `rgb(${Math.round(c.red)}, ${Math.round(c.green)}, ${Math.round(c.blue)})`;
  } catch {
    return null;
  }
}

// ───────────────────────────────────────────── browser preview (no AE)
const simulatedContext: HostContext = {
  ok: true,
  version: 'preview',
  host: 'browser',
  hasComp: true,
  comp: { name: 'Preview Comp', width: 1920, height: 1080, fps: 30, duration: 10, time: 0 },
  selection: { layers: 0, text: 0, shape: 0, other: 0, properties: 0 },
};

async function simulate(action: string, _params: Record<string, unknown>): Promise<HostResult> {
  await new Promise((r) => setTimeout(r, 450));
  return {
    ok: true,
    message: `Preview mode — "${action}" would be applied in After Effects`,
    warnings: [],
    created: [],
  };
}
