/*
 * Aura FX — expression templates.
 *
 * Expressions are generated as strings and attached to properties so that
 * every rig stays live-editable from the Effect Controls panel. The math
 * mirrors src/shared/motion.ts exactly (the panel previews use that file).
 *
 * Expressions target the modern JavaScript expression engine (AE 16+), but
 * deliberately avoid vector operator overloading (`[a,b] * k`) and use
 * mul()/explicit components instead, so they also run on the legacy engine.
 */
(function (A) {
    var q = A.quote;

    /** `effect("name")(1).value` on the same layer */
    A.fxRef = function (name) {
        return "effect(" + q(name) + ")(1).value";
    };

    /** `thisComp.layer("L").effect("name")(1).value` on another layer */
    A.layerFxRef = function (layerName, fxName) {
        return "thisComp.layer(" + q(layerName) + ").effect(" + q(fxName) + ")(1).value";
    };

    A.layerRef = function (layerName) {
        return "thisComp.layer(" + q(layerName) + ")";
    };

    A.JS_SPRING = [
        "function aSpring(t, resp, damp) {",
        "  if (t <= 0) { return 0; }",
        "  var w0 = 2 * Math.PI / Math.max(resp, 0.01);",
        "  var z = Math.max(damp, 0.01);",
        "  if (z >= 1) { return 1 - Math.exp(-w0 * t) * (1 + w0 * t); }",
        "  var wd = w0 * Math.sqrt(1 - z * z);",
        "  return 1 - Math.exp(-z * w0 * t) * (Math.cos(wd * t) + (z * w0 / wd) * Math.sin(wd * t));",
        "}"
    ].join("\n");

    A.JS_EASE = {
        expo: "function aEase(x) { x = Math.min(Math.max(x, 0), 1); return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); }",
        quart: "function aEase(x) { x = Math.min(Math.max(x, 0), 1); return 1 - Math.pow(1 - x, 4); }",
        back: "function aEase(x) { x = Math.min(Math.max(x, 0), 1); var c1 = 1.70158; var c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); }",
        bounce: [
            "function aEase(x) {",
            "  x = Math.min(Math.max(x, 0), 1);",
            "  var n1 = 7.5625; var d1 = 2.75;",
            "  if (x < 1 / d1) { return n1 * x * x; }",
            "  if (x < 2 / d1) { x -= 1.5 / d1; return n1 * x * x + 0.75; }",
            "  if (x < 2.5 / d1) { x -= 2.25 / d1; return n1 * x * x + 0.9375; }",
            "  x -= 2.625 / d1; return n1 * x * x + 0.984375;",
            "}"
        ].join("\n")
    };

    /** Cubic ease-in-out, used by transitions. */
    A.JS_IO = "function aIO(x) { x = Math.min(Math.max(x, 0), 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }";

    A.JS_EXIT = "function aExit(tEnd, w) { var x = Math.min(Math.max(tEnd / Math.max(w, 0.001), 0), 1); return 1 - Math.pow(1 - x, 3); }";

    A.JS_CLAMP = "function aClamp(x, lo, hi) { return Math.min(Math.max(x, lo), hi); }";

    /**
     * Progress function `aProg(tLocal)` for a given easing kind.
     * names: { duration, response, damping } effect names on the same layer.
     */
    A.progressFn = function (kind, names) {
        if (kind === "spring") {
            return [
                "var RESP = " + A.fxRef(names.response) + ";",
                "var DAMP = " + A.fxRef(names.damping) + ";",
                A.JS_SPRING,
                "function aProg(t) { return aSpring(t, RESP, DAMP); }"
            ].join("\n");
        }
        if (kind === "step") {
            return "function aProg(t) { return t >= 0 ? 1 : 0; }";
        }
        return [
            "var DUR = Math.max(" + A.fxRef(names.duration) + ", 0.001);",
            A.JS_EASE[kind] || A.JS_EASE.expo,
            "function aProg(t) { return aEase(t / DUR); }"
        ].join("\n");
    };

    /**
     * Expression Selector "Amount" for staggered in/out reveals.
     * At amount 100% the animator values are fully applied (hidden state);
     * the reveal drives it to 0%.
     */
    A.revealExpr = function (kind, names) {
        return [
            A.progressFn(kind, names),
            "var STAGGER = " + A.fxRef(names.stagger) + " / 1000;",
            "var DELAY = " + A.fxRef(names.delay) + ";",
            "var OUT = " + A.fxRef(names.out) + " > 0;",
            "var i = textIndex - 1;",
            "var n = textTotal;",
            "var p = aProg(time - inPoint - DELAY - i * STAGGER);",
            "if (OUT) { p = Math.min(p, aProg(outPoint - time - (n - 1 - i) * STAGGER)); }",
            "mul(selectorValue, 1 - p);"
        ].join("\n");
    };

    /**
     * Shared header for spring-driven layer rigs. Defines:
     *   aMotion(offset) — spring progress 0→1 (overshoots), with optional exit
     *   aFade(offset, d) — linear 0→1 over d seconds, with optional exit
     * names: { response, damping, delay, out? }
     */
    A.motionHeader = function (names) {
        return [
            A.JS_SPRING,
            A.JS_EXIT,
            "var RESP = " + A.fxRef(names.response) + ";",
            "var DAMP = " + A.fxRef(names.damping) + ";",
            "var DELAY = " + A.fxRef(names.delay) + ";",
            "var OUT = " + (names.out ? A.fxRef(names.out) + " > 0" : "false") + ";",
            "function aMotion(offset) {",
            "  var s = aSpring(time - inPoint - DELAY - offset, RESP, DAMP);",
            "  if (OUT) { s = s * aExit(outPoint - time - offset, RESP * 0.8); }",
            "  return s;",
            "}",
            "function aFade(offset, d) {",
            "  var f = Math.min(Math.max((time - inPoint - DELAY - offset) / Math.max(d, 0.001), 0), 1);",
            "  if (OUT) { f = f * aExit(outPoint - time - offset, RESP * 0.8); }",
            "  return f;",
            "}"
        ].join("\n");
    };

    /**
     * Transition clock. Defines aIn(o) and aOut(o): eased 0→1 progress of the
     * cover phase and the reveal phase, each delayed by `o` seconds.
     *   mode "inout": cover in the first half, reveal in the second
     *   mode "in":    cover over the full duration (stays covered)
     *   mode "out":   start covered, reveal over the full duration
     */
    A.transitionHeader = function (durationName, mode) {
        var m = (mode === "in" || mode === "out") ? mode : "inout";
        return [
            A.JS_IO,
            "var D = Math.max(" + A.fxRef(durationName) + ", 0.01);",
            "var MODE = " + A.quote(m) + ";",
            "var H = MODE === \"inout\" ? D / 2 : D;",
            "var T = time - inPoint;",
            "function aIn(o) { return MODE === \"out\" ? 1 : aIO((T - o) / H); }",
            "function aOut(o) { if (MODE === \"in\") { return 0; } return aIO((T - (MODE === \"inout\" ? H : 0) - o) / H); }",
            "function aInL(o) { return MODE === \"out\" ? 1 : Math.min(Math.max((T - o) / H, 0), 1); }",
            "function aOutL(o) { if (MODE === \"in\") { return 0; } return Math.min(Math.max((T - (MODE === \"inout\" ? H : 0) - o) / H, 0), 1); }",
            "function aInE(o) { var x = aInL(o); return x * x * x; }",
            "function aOutE(o) { var x = aOutL(o); return 1 - Math.pow(1 - x, 3); }"
        ].join("\n");
    };

    /** Wrapped-time helper: `aWrap(x)` returns x modulo 1 in [0, 1). */
    A.JS_WRAP = "function aWrap(x) { return x - Math.floor(x); }";
}(AURA));
