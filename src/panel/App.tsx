import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Search, Settings2, Sparkles, X } from 'lucide-react';
import { CATEGORIES, PRESETS, SECTIONS, defaultsOf, type Category, type ParamValues, type Preset } from '../shared/presets';
import { getContext, hostBackground, isInAE, runAction, type HostContext } from './lib/bridge';
import { useFavorites, useParamMemory, usePersistent } from './lib/store';
import { CAT_ICON, catVars } from './lib/theme';
import { PresetCard } from './components/PresetCard';
import { Inspector } from './components/Inspector';
import { Toasts, useToasts } from './components/Toasts';

type Tab = Category | 'favorites';

function StatusPill({ ctx }: { ctx: HostContext | null }) {
  if (!isInAE()) {
    return (
      <div className="status preview" title="Running in a browser: actions are simulated">
        <i className="dot" />
        <span>Preview mode</span>
      </div>
    );
  }
  if (!ctx || !ctx.ok || !ctx.hasComp || !ctx.comp) {
    return (
      <div className="status warn" title="Click into a composition's timeline or viewer">
        <i className="dot" />
        <span>No active comp</span>
      </div>
    );
  }
  const sel = ctx.selection?.layers ?? 0;
  return (
    <div className="status" title={`${ctx.comp.width}×${ctx.comp.height} · ${ctx.comp.fps} fps · ${ctx.comp.duration}s`}>
      <i className="dot" />
      <span>
        {ctx.comp.name} · {sel ? `${sel} selected` : `${ctx.comp.width}×${ctx.comp.height}`}
      </span>
    </div>
  );
}

export function App() {
  const [tab, setTab] = usePersistent<Tab>('tab', 'text');
  const [atPlayhead, setAtPlayhead] = usePersistent('atPlayhead', true);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [ctx, setCtx] = useState<HostContext | null>(null);
  const [menu, setMenu] = useState(false);
  const { favs, toggle, isFav } = useFavorites();
  const { mem, save } = useParamMemory();
  const { toasts, push, dismiss } = useToasts();
  const searchRef = useRef<HTMLInputElement>(null);

  const valuesFor = useCallback((p: Preset): ParamValues => ({ ...defaultsOf(p), ...(mem[p.id] ?? {}) }), [mem]);
  const open = openId ? PRESETS.find((p) => p.id === openId) ?? null : null;

  // Blend with AE's panel colour and poll the comp/selection state.
  useEffect(() => {
    const bg = hostBackground();
    if (bg) document.documentElement.style.setProperty('--bg', bg);
    let alive = true;
    const poll = async () => {
      if (document.hidden) return;
      const c = await getContext();
      if (alive) setCtx(c);
    };
    poll();
    const id = window.setInterval(poll, 1500);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.tagName === 'INPUT';
      if ((e.key === '/' && !typing) || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f')) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const apply = useCallback(
    async (p: Preset, values: ParamValues) => {
      if (busyId) return;
      setBusyId(p.id);
      const res = await runAction(p.action, { ...values, ...(p.fixed ?? {}), _atPlayhead: atPlayhead });
      setBusyId(null);
      if (res.ok && !isInAE()) {
        push({ kind: 'ok', title: `${p.name} · preview only`, details: ['Open the panel inside After Effects to apply it to a comp.'] });
      } else if (res.ok) {
        const warns = res.warnings ?? [];
        push({ kind: warns.length ? 'warn' : 'ok', title: res.message ?? `${p.name} applied`, details: warns });
      } else {
        push({
          kind: 'err',
          title: res.error ?? 'Something went wrong',
          details: [...(res.warnings ?? []), ...(res.partial ? ['Some layers were created — press Ctrl/Cmd+Z to undo.'] : [])],
        });
      }
      getContext().then(setCtx);
    },
    [atPlayhead, busyId, push],
  );

  const close = useCallback(() => {
    setClosing(true);
    setTimeout(() => {
      setOpenId(null);
      setClosing(false);
    }, 200);
  }, []);

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => {
    if (q) {
      return PRESETS.filter((p) => [p.name, p.tagline, p.category, ...p.tags].join(' ').toLowerCase().includes(q));
    }
    if (tab === 'favorites') return PRESETS.filter((p) => favs.includes(p.id));
    return PRESETS.filter((p) => p.category === tab);
  }, [q, tab, favs]);

  // Library sections (Transitions / Shapes) when browsing a tab without a search.
  const groups = useMemo((): Array<{ name: string; items: Preset[] }> => {
    const secs = !q && tab !== 'favorites' ? SECTIONS[tab as Category] : undefined;
    if (!secs) return [{ name: '', items: visible }];
    return secs
      .map((sec) => ({ name: sec.name, items: sec.ids.map((id) => visible.find((p) => p.id === id)).filter((p): p is Preset => !!p) }))
      .filter((g) => g.items.length > 0);
  }, [q, tab, visible]);

  const tabs: Array<{ id: Tab; label: string; count: number }> = [
    ...CATEGORIES.map((c) => ({ id: c.id as Tab, label: c.label, count: PRESETS.filter((p) => p.category === c.id).length })),
    { id: 'favorites', label: 'Favorites', count: favs.length },
  ];
  const blurb = q
    ? `${visible.length} result${visible.length === 1 ? '' : 's'} for “${query.trim()}”`
    : tab === 'favorites'
      ? 'Your starred presets'
      : CATEGORIES.find((c) => c.id === tab)?.blurb;

  return (
    <div className={`app ${open ? 'inspector-open' : ''}`}>
      <header className="header">
        <div className="logo" aria-hidden />
        <div className="brand">
          <b>Aura FX</b>
          <span>Motion toolkit</span>
        </div>
        <div className="spacer" />
        <StatusPill ctx={ctx} />
        <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label="Settings" title="Settings">
          <Settings2 size={16} />
        </button>
      </header>

      {menu && (
        <div className="popover" role="menu" onMouseLeave={() => setMenu(false)}>
          <div className="item">
            <Clock size={15} />
            <div>
              Start at playhead
              <small>New layers begin at the current time</small>
            </div>
            <button className={`switch ${atPlayhead ? 'on' : ''}`} role="switch" aria-checked={atPlayhead} onClick={() => setAtPlayhead(!atPlayhead)}>
              <i />
            </button>
          </div>
          <hr />
          <div className="about">
            <Sparkles size={11} /> Aura FX 1.2 · every rig is driven by live Expression Controls — tweak anything later in Effect Controls. Undo is a single
            step.
          </div>
        </div>
      )}

      <nav className="tabs" role="tablist">
        {tabs.map((t) => {
          const Icon = CAT_ICON[t.id];
          return (
            <button
              key={t.id}
              role="tab"
              aria-selected={!q && tab === t.id}
              className={`tab ${!q && tab === t.id ? 'on' : ''}`}
              style={catVars(t.id)}
              onClick={() => {
                setTab(t.id);
                setQuery('');
              }}
            >
              <Icon size={13} />
              {t.label}
              {t.count > 0 && <span className="count">{t.count}</span>}
            </button>
          );
        })}
      </nav>

      <div className="toolbar">
        <label className="search">
          <Search size={14} />
          <input ref={searchRef} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search presets, e.g. spring, neon, blur…" />
          {query ? (
            <button onClick={() => setQuery('')} aria-label="Clear search">
              <X size={13} />
            </button>
          ) : (
            <span className="kbd">/</span>
          )}
        </label>
      </div>
      <div className="intro">{blurb}</div>

      <main className="scroll">
        {visible.length ? (
          groups.map((g, gi) => (
            <section key={`${q ? 'search' : tab}-${g.name}`}>
              {g.name && (
                <h3 className="section-title">
                  {g.name} <em>{g.items.length}</em>
                </h3>
              )}
              <div className="grid">
                {g.items.map((p, i) => (
                  <PresetCard
                    key={p.id}
                    preset={p}
                    values={valuesFor(p)}
                    index={gi * 3 + i}
                    fav={isFav(p.id)}
                    busy={busyId === p.id}
                    onOpen={() => setOpenId(p.id)}
                    onQuickApply={() => apply(p, valuesFor(p))}
                    onToggleFav={() => toggle(p.id)}
                  />
                ))}
              </div>
            </section>
          ))
        ) : (
          <div className="empty">
            {tab === 'favorites' && !q ? (
              <>
                <Sparkles size={22} />
                Star presets you love and they'll live here.
              </>
            ) : (
              <>
                <Search size={22} />
                Nothing matches “{query}”.
              </>
            )}
          </div>
        )}
      </main>

      {open && (
        <Inspector
          preset={open}
          values={valuesFor(open)}
          ctx={ctx}
          busy={busyId === open.id}
          fav={isFav(open.id)}
          closing={closing}
          onChange={(v) => save(open.id, v)}
          onApply={() => apply(open, valuesFor(open))}
          onClose={close}
          onToggleFav={() => toggle(open.id)}
        />
      )}

      <Toasts toasts={toasts} dismiss={dismiss} />
    </div>
  );
}
