# Aura FX — motion toolkit for After Effects

A panel for Adobe After Effects (2022+) with **text animators, spring-physics shape animations in a modern UI style, a multi-pass "deep" glow, glassmorphism rigs and procedural textures**. Each preset has a live animated preview in the panel and builds a fully editable rig in your comp.

![Aura FX panel](docs/overview.png)

## What's inside (52 presets)

| Category | Presets | How it's built in AE |
| --- | --- | --- |
| **Text** | Fade Up · Focus In · Typewriter · Tracking In · Spring Pop · Wave · Shimmer · Decode · Mask Rise · Bounce Drop · Glitch Settle · Marker Highlight · Number Counter | Text animators + Expression Selectors timed by Expression Controls (stagger, duration/spring/bounce, delay, animate-out). The counter handles separators, decimals, prefix/suffix and values beyond AE's ±1,000,000 slider limit |
| **Transitions** | Circle Reveal · Panel Slide · Shutter Blinds · Zoom Punch · Glitch Cut · Diagonal Swipe | Created at the playhead and trimmed to length. Modes: cover → reveal / cover only / reveal only. The panel reports the exact cut time, when the frame is 100% covered (stagger included) |
| **Shapes** | Squircle Pop · Island Expand · Progress Rings · Bounce Loader · Ripple Pulse · Fluid Toggle · Card Cascade · Liquid Blob · Spark Burst · Comet Spinner · Success Check · Equalizer · Typing Bubble | Single shape layer, groups driven by damped-spring expressions (`Response` / `Damping`). Liquid Blob builds its path live with `createPath()` |
| **Glow** | Deep Glow · Neon Tube · Soft Bloom · Ice Crystal · Solar Flare · Anamorphic Streak | N stacked native Glow passes, radius ×2 per pass, intensity × falloff^i, all linked to 4 master sliders (+ tint A→B, horizontal/vertical streaks) |
| **Glass** | Frosted Card · Clear Pill · Smoked Glass · Aqua Tint | Surface + hidden matte + track-matted backdrop-blur adjustment layer + shadow, all following the Surface's controls; optional animated demo backdrop |
| **Texture** | Film Grain · Paper · Dust & Grunge · Scanlines · Hand-Drawn Boil · Vignette · Light Leak | Fractal Noise / Turbulent Displace / Roughen Edges / masks / shape repeaters, no footage to relink |
| **Tools** | Spring Overshoot · Smooth Ease · Seamless Loop · Smart Wiggle · Stagger Layers · Center Anchor · Remove Aura | Work on your own keyframes and layers. Smart Wiggle adds live sliders and an optional seamless loop |

Design principles:

- **Non-destructive.** Every rig is driven by named Expression Controls (`Aura Fade Up | Stagger (ms)`, `Aura Glass | Backdrop Blur`, …), so you can retime and restyle later from Effect Controls without keyframes.
- **One undo step** per apply. Errors come back as readable messages in the panel. Nothing fails silently: anything the host couldn't set shows up as a warning toast.
- **Previews show what AE renders.** Panel previews use `src/shared/motion.ts`, and the AE expressions are generated with identical math. A parity test enforces this.
- **Resolution-aware.** Sizes are authored at 1080p and scale to the comp (720p, 4K, vertical).
- Applying the same preset twice gets unique names. **Remove Aura** strips every Aura effect, animator and expression from the selected layers.

## Panel UX

Category tabs with search (`/`), favorites, and per-preset settings that persist between sessions. Each card loops its animated example and only animates while on screen. Click a card for the inspector: a large live preview with Replay, grouped controls (drag a label to scrub, Shift for fine), selection-aware hints, Reset, and **Apply** (`Ctrl/⌘+Enter`). Double-click a card or press ⚡ to quick-apply. The status pill shows the active comp and selection. **Start at playhead** (settings) starts new layers at the current time.

## Install

### Development / unsigned (fastest)

```bash
npm install
npm run build        # → dist/ is a complete CEP extension
npm run install:ae   # links dist/ into Adobe/CEP/extensions + enables PlayerDebugMode
```

Restart After Effects, then open **Window ▸ Extensions ▸ Aura FX**. Use `npm run install:ae -- --copy` to copy instead of linking, or `-- --uninstall` to remove it.

### Signed installer (.zxp)

Install Adobe's [ZXPSignCmd](https://github.com/Adobe-CEP/CEP-Resources/tree/master/ZXPSignCMD), then:

```bash
ZXP_PASSWORD=your-password npm run package   # → release/AuraFX-1.0.0.zxp
```

A self-signed certificate is created in `certs/` on first run (git-ignored). Install the `.zxp` with any ZXP installer (e.g. aescripts ZXP Installer).

## Development

```bash
npm run dev        # panel in the browser with a simulated host (no AE needed)
npm test           # 214 tests against a simulated After Effects
npm run typecheck
npm run check      # typecheck + tests + production build (what CI runs)
```

Remote-debug the panel inside AE at <http://localhost:8088> (configured in `cep/.debug`).

### Architecture

```
src/
  shared/presets.ts   single source of truth: presets, params, defaults (UI + tests)
  shared/motion.ts    spring / easing math used by previews (mirrored in host expressions)
  panel/              React 19 + TypeScript UI (Vite → one IIFE script, Chromium 88 target)
    lib/bridge.ts     CEP evalScript bridge (+ simulated host in a normal browser)
    previews/         animated example for every preset (one shared rAF loop)
  host/*.jsx          ExtendScript (ES3) — bundled to dist/host/aura.jsx
    00-core           JSON, param coercion, property/effect helpers, dispatcher, undo
    01-expr           expression templates (spring, easing, reveal selector)
    10-text 20-shapes 30-glow 40-glass 50-texture 60-tools
cep/                  CSXS manifest, debug config, icon
tests/
  mock-ae.ts          strict simulated AE DOM
  expr-sandbox.ts     executes every generated expression
```

### How the host is tested without After Effects

`tests/mock-ae.ts` models the AE scripting DOM and is deliberately **stricter** than AE where scripts usually break:

- Adding a property invalidates earlier handles to sibling properties ("Object is invalid"), like AE does.
- `setValue` checks dimensions, ranges and popup indices. Unknown match names throw.
- The host bundle is parsed as **ES3** and runs with ES5 built-ins (`JSON`, `Array#indexOf`/`forEach`, `Object.keys`, …) removed, as in ExtendScript.
- **Every expression** the host generates is executed across a timeline sweep (and per character for text selectors). Results are checked for finite values of the right dimension, and references to missing effects or layers fail.

Every preset runs with defaults, with empty or garbage params, and in 720p and vertical-4K comps. There are also behaviour tests, for example:

- reveal goes 100→0 and back on animate-out; Decode resolves to the original text
- every transition fully covers the frame at the reported cut time, stagger included
- the counter formats `$234,567+` and counts past ±1,000,000
- rings settle at their target %
- glass layer order, track matte and parenting, plus the legacy track-matte path for AE < 2023
- stagger offsets, wiggle controls, cleanup of effects, animators, masks and expressions

## Compatibility and known limitations

- **After Effects 2022 (v22) or newer**, macOS and Windows. Glass uses `setTrackMatte` on AE 2023+ and the classic track-matte order on older versions.
- **Not yet verified inside a real After Effects install.** The test suite simulates AE closely, but run each category once in AE before relying on it.
- Some **Fractal Noise / Turbulent Displace / Roughen Edges / Transform / Wave Warp / Offset** parameters are addressed by their English display names. On a non-English AE the rig is still created, and any parameter that couldn't be set is listed in a warning toast.
- Deep Glow is built from AE's native Glow effect, so render cost grows with the pass count (6 is a good default). A native GPU plug-in (C++ AE SDK) is a future option.
- The **Font** field takes a PostScript name (e.g. `Inter-Bold`). Unknown fonts fall back to the default with a warning.

## License

MIT
