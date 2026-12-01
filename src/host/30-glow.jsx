/*
 * Aura FX — deep (exponential) glow.
 *
 * A real-world light bloom falls off roughly exponentially, which a single
 * Glow effect can't reproduce. We stack N native Glow passes whose radius
 * doubles each pass while intensity decays by a falloff factor, all linked by
 * expressions to four master sliders (Radius / Intensity / Falloff / Threshold).
 */
(function (A) {
    var GLOW = "ADBE Glo2";
    var P = {
        threshold: ["Glow Threshold", "ADBE Glo2-0002"],
        radius: ["Glow Radius", "ADBE Glo2-0003"],
        intensity: ["Glow Intensity", "ADBE Glo2-0004"],
        colors: ["Glow Colors", "ADBE Glo2-0007"],
        colorA: ["Color A", "ADBE Glo2-0012"],
        colorB: ["Color B", "ADBE Glo2-0013"],
        dimensions: ["Glow Dimensions", "ADBE Glo2-0014"]
    };
    var DIMENSIONS = { both: 1, horizontal: 2, vertical: 3 };
    var GLOW_COLORS_AB = 2;

    function uniqueBase(layer, base) {
        var parade = A.effects(layer);
        var taken = function (name) {
            for (var i = 1; i <= parade.numProperties; i++) {
                if (parade.property(i).name.indexOf(name + " |") === 0) { return true; }
            }
            return false;
        };
        if (!taken(base)) { return base; }
        var n = 2;
        while (taken(base + " " + n)) { n++; }
        return base + " " + n;
    }

    function applyGlow(layer, params) {
        var base = uniqueBase(layer, A.PREFIX + "Glow");
        var passes = A.int(params.passes, 6, 1, 12);
        var tint = A.oneOf(params.colorMode, ["original", "tint"], "original") === "tint";
        var dims = DIMENSIONS[A.oneOf(params.dimensions, ["both", "horizontal", "vertical"], "both")];

        var radius = A.slider(layer, base + " | Radius", A.num(params.radius, 10, 0, 1000));
        var intensity = A.slider(layer, base + " | Intensity", A.num(params.intensity, 0.9, 0, 50));
        var falloff = A.slider(layer, base + " | Falloff", A.num(params.falloff, 0.65, 0, 1));
        var threshold = A.slider(layer, base + " | Threshold", A.num(params.threshold, 50, 0, 100));
        var ca = null;
        var cb = null;
        if (tint) {
            ca = A.colorControl(layer, base + " | Color A", A.color(params.colorA, "#FFFFFF"));
            cb = A.colorControl(layer, base + " | Color B", A.color(params.colorB, "#7C5CFF"));
        }

        for (var i = 0; i < passes; i++) {
            var fx = A.addEffect(layer, GLOW, base + " | Pass " + (i + 1));
            var thr = A.findProp(fx, P.threshold);
            var k = A.percentScale(thr);
            A.set(fx, P.threshold, null, A.fxRef(threshold) + (k !== 1 ? " * " + k : "") + ";");
            A.set(fx, P.radius, null, "Math.min(" + A.fxRef(radius) + " * Math.pow(2, " + i + "), 1000);");
            A.set(fx, P.intensity, null, A.fxRef(intensity) + " * Math.pow(" + A.fxRef(falloff) + ", " + i + ");");
            if (dims !== 1) { A.set(fx, P.dimensions, dims); }
            if (tint) {
                A.set(fx, P.colors, GLOW_COLORS_AB);
                A.set(fx, P.colorA, null, A.fxRef(ca) + ";");
                A.set(fx, P.colorB, null, A.fxRef(cb) + ";");
            }
        }
    }

    A.register("glow.deep", "Deep Glow", function (comp, params) {
        var mode = A.oneOf(params.target, ["auto", "adjustment"], "auto");
        var layers = [];
        var i;
        if (mode === "auto") {
            var sel = A.selectedLayers(comp);
            for (i = 0; i < sel.length; i++) {
                if (sel[i].property("ADBE Effect Parade")) { layers.push(sel[i]); }
            }
            if (sel.length > layers.length) { A.warn("Cameras and lights can't take effects and were skipped."); }
        }
        if (layers.length === 0) {
            var adj = A.addSolidLayer(comp, A.PREFIX + "Deep Glow", [1, 1, 1, 1], true);
            A.created(adj);
            layers.push(adj);
        }
        for (i = 0; i < layers.length; i++) { applyGlow(layers[i], params); }
        return {
            message: "Deep Glow applied to " + (layers.length === 1 ? "'" + layers[0].name + "'" : layers.length + " layers")
        };
    });
}(AURA));
