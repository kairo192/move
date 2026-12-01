/*
 * Aura FX — pro tools: stagger layers in time, smart wiggle.
 */
(function (A) {
    A.register("tools.stagger", "Stagger Layers", function (comp, params) {
        var layers = A.selectedLayers(comp);
        if (layers.length < 2) { throw new Error("Select at least two layers to stagger."); }
        var order = A.oneOf(params.order, ["selection", "top", "bottom", "random"], "selection");
        var i;
        if (order === "top") { layers.sort(function (a, b) { return a.index - b.index; }); }
        if (order === "bottom") { layers.sort(function (a, b) { return b.index - a.index; }); }
        if (order === "random") {
            for (i = layers.length - 1; i > 0; i--) {
                var j = Math.floor(Math.random() * (i + 1));
                var tmp = layers[i];
                layers[i] = layers[j];
                layers[j] = tmp;
            }
        }
        var step = A.num(params.step, 4, -100000, 100000) * comp.frameDuration;
        for (i = 1; i < layers.length; i++) {
            layers[i].startTime = layers[i].startTime + i * step;
        }
        return { message: "Staggered " + layers.length + " layers by " + A.num(params.step, 4) + " frames" };
    });

    A.register("tools.wiggle", "Smart Wiggle", function (comp, params) {
        var sel = comp.selectedProperties;
        var props = [];
        var i;
        for (i = 0; i < sel.length; i++) {
            if (sel[i].propertyType === PropertyType.PROPERTY && sel[i].canSetExpression) { props.push(sel[i]); }
        }
        if (props.length === 0) { throw new Error("Select one or more properties to wiggle (e.g. Position, Rotation)."); }
        var loop = A.bool(params.loop, true);
        // One control set per layer, created before any expression is written.
        var byLayer = {};
        var targets = [];
        for (i = 0; i < props.length; i++) {
            var layer = props[i].propertyGroup(props[i].propertyDepth);
            var key = "L" + layer.index;
            if (!byLayer[key]) {
                var base = A.PREFIX + "Wiggle";
                byLayer[key] = {
                    f: A.slider(layer, base + " | Frequency", A.num(params.frequency, 2, 0, 1000)),
                    a: A.slider(layer, base + " | Amplitude", A.num(params.amplitude, 30, 0, 1e6)),
                    l: loop ? A.slider(layer, base + " | Loop Length", A.num(params.loopDuration, 3, 0.05, 3600)) : null
                };
            }
            targets.push({ prop: props[i], c: byLayer[key] });
        }
        var done = 0;
        for (i = 0; i < targets.length; i++) {
            var c = targets[i].c;
            var code = [
                "// Aura Smart Wiggle",
                "var F = " + A.fxRef(c.f) + ";",
                "var AMP = " + A.fxRef(c.a) + ";"
            ];
            if (c.l) {
                code.push(
                    "var L = Math.max(" + A.fxRef(c.l) + ", 0.01);",
                    "var t = time % L;",
                    "var w1 = wiggle(F, AMP, 1, 0.5, t);",
                    "var w2 = wiggle(F, AMP, 1, 0.5, t - L);",
                    "linear(t, 0, L, w1, w2);"
                );
            } else {
                code.push("wiggle(F, AMP);");
            }
            try {
                A.expr(targets[i].prop, code.join("\n"), targets[i].prop.name);
                done++;
            } catch (e) {
                A.warn("A selected effect property changed while adding controls — select it again and re-apply.");
            }
        }
        return { message: "Smart Wiggle added to " + done + " propert" + (done === 1 ? "y" : "ies") };
    });
}(AURA));
