/*
 * Aura FX — advanced text: mask rise, bounce drop, glitch settle,
 * marker highlight and number counter.
 */
(function (A) {
    var q = A.quote;

    function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

    // ------------------------------------------------------------ mask rise
    function rectShape(l, t, r, b) {
        return A.makeShape([[l, t], [r, t], [r, b], [l, b]], true);
    }

    A.register("text.maskRise", "Mask Rise", function (comp, params) {
        var rect = null;
        return A.textReveal(comp, params, "Mask Rise", function (p, u, layer) {
            rect = layer.sourceRectAtTime(layer.inPoint, false);
            var travel = rect.height * A.num(p.rise, 100, 1, 1000) / 100;
            return [{ match: "ADBE Text Position 3D", value: [0, travel, 0] }];
        }, null, function (layer, base) {
            var r = rect || layer.sourceRectAtTime(layer.inPoint, false);
            var padX = r.width * 0.08 + 40;
            var padY = r.height * 0.18;
            var mask = layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
            mask.name = base;
            mask.property("ADBE Mask Shape").setValue(rectShape(r.left - padX, r.top - padY * 2, r.left + r.width + padX, r.top + r.height + padY));
        });
    });

    // ----------------------------------------------------------- bounce drop
    A.register("text.drop", "Bounce Drop", function (comp, params) {
        return A.textReveal(comp, params, "Bounce Drop", function (p, u) {
            return [
                { match: "ADBE Text Position 3D", value: [0, -A.num(p.height, 320, -10000, 10000) * u, 0] },
                { match: "ADBE Text Opacity", value: 0 }
            ];
        }, "bounce");
    });

    // ---------------------------------------------------------- glitch text
    A.register("text.glitch", "Glitch Settle", function (comp, params) {
        var layers = A.textTargets(comp, params);
        var u = A.unit(comp);
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            var base = A.textUniquePrefix(layer, A.PREFIX + "Glitch");
            var dur = A.slider(layer, base + " | Duration", A.num(params.duration, 1.4, 0.01, 3600));
            var delay = A.slider(layer, base + " | Delay", A.num(params.delay, 0, 0, 3600));
            var fps = A.slider(layer, base + " | Rate (fps)", A.num(params.fps, 15, 0.1, 240));
            var inten = A.slider(layer, base + " | Intensity", A.num(params.intensity, 60, 0, 100000) * u);
            var dens = A.slider(layer, base + " | Density %", A.num(params.density, 45, 0, 100));
            var loop = A.checkbox(layer, base + " | Recurring", A.bool(params.loop, false));
            var col = A.colorControl(layer, base + " | Colour", A.color(params.accent, "#00F0FF"));
            var head = [
                "var DUR = Math.max(" + A.fxRef(dur) + ", 0.01);",
                "var FPS = Math.max(" + A.fxRef(fps) + ", 0.1);",
                "var DEN = " + A.fxRef(dens) + " / 100;",
                "var t = time - inPoint - " + A.fxRef(delay) + ";",
                "var env = 0;",
                "if (" + A.fxRef(loop) + " > 0) {",
                "  var cyc = DUR + 2.5;",
                "  var lt = t - Math.floor(t / cyc) * cyc;",
                "  env = t < 0 ? 0 : (lt < DUR ? 1 - lt / DUR : 0);",
                "} else {",
                "  env = (t < 0 || t > DUR) ? 0 : 1 - t / DUR;",
                "}",
                "var f = Math.floor((time - inPoint) * FPS);"
            ].join("\n");
            A.addTextAnimator(layer, base, [
                { match: "ADBE Text Position 3D", value: [60 * u, 0, 0], expr: "[" + A.fxRef(inten) + ", 0, 0];" },
                { match: "ADBE Text Skew", value: 25 }
            ], A.BASED_ON.chars, head + "\nseedRandom(textIndex * 7919 + f, true);\nvar on = random() < DEN * env * 1.6 ? 1 : 0;\nmul(selectorValue, on * random(-1, 1));");
            A.addTextAnimator(layer, base + " Colour", [
                { match: "ADBE Text Fill Color", value: A.color(params.accent, "#00F0FF"), expr: A.fxRef(col) + ";" }
            ], A.BASED_ON.chars, head + "\nseedRandom(textIndex * 104729 + f, true);\nmul(selectorValue, random() < DEN * env ? 1 : 0);");
        }
        return { message: "Glitch Settle applied to " + plural(layers.length, "text layer") };
    });

    // ------------------------------------------------------ marker highlight
    A.register("text.highlight", "Marker Highlight", function (comp, params) {
        var layers = A.textTargets(comp, params);
        var u = A.unit(comp);
        for (var i = 0; i < layers.length; i++) {
            var text = layers[i];
            var r = text.sourceRectAtTime(text.inPoint, false);
            var pad = A.num(params.padding, 24, 0, 10000) * u;
            var cov = A.num(params.coverage, 55, 1, 1000) / 100;
            var w = r.width + pad * 2;
            var h = r.height * cov;
            var hl = comp.layers.addShape();
            hl.name = A.uniqueLayerName(comp, A.PREFIX + "Highlight");
            hl.moveAfter(text);
            hl.startTime = text.startTime;
            hl.inPoint = text.inPoint;
            hl.outPoint = text.outPoint;
            hl.parent = text;
            A.transform(hl, "ADBE Anchor Point").setValue([0, 0]);
            A.transform(hl, "ADBE Position").setValue([0, 0]);
            A.created(hl);
            var dur = A.slider(hl, A.PREFIX + "Highlight | Duration", A.num(params.duration, 0.7, 0.01, 3600));
            var delay = A.slider(hl, A.PREFIX + "Highlight | Delay", A.num(params.delay, 0.2, 0, 3600));
            A.shapeGroup(hl, {
                name: "Marker",
                rect: { size: [w, h], roundness: Math.min(A.num(params.roundness, 10, 0, 10000) * u, h / 2) },
                fill: { color: A.color(params.marker, "#FFD60A") },
                transform: {
                    anchor: [-w / 2, 0],
                    position: [r.left - pad, r.top + r.height - h / 2 + r.height * 0.06],
                    skew: A.num(params.skew, -6, -70, 70),
                    scaleExpr: [
                        A.JS_EASE.expo,
                        "var p = aEase((time - inPoint - " + A.fxRef(delay) + ") / Math.max(" + A.fxRef(dur) + ", 0.01));",
                        "[100 * p, 100];"
                    ].join("\n")
                }
            });
        }
        return { message: "Marker Highlight added behind " + plural(layers.length, "text layer") };
    });

    // -------------------------------------------------------- number counter
    function format(v, decimals, sep) {
        var s = v.toFixed(decimals);
        if (sep === "") { return s; }
        var neg = s.charAt(0) === "-";
        if (neg) { s = s.substr(1); }
        var dot = s.indexOf(".");
        var intPart = dot >= 0 ? s.substr(0, dot) : s;
        var frac = dot >= 0 ? s.substr(dot) : "";
        var out = "";
        for (var i = 0; i < intPart.length; i++) {
            if (i > 0 && (intPart.length - i) % 3 === 0) { out += sep; }
            out += intPart.charAt(i);
        }
        return (neg ? "-" : "") + out + frac;
    }

    A.register("text.counter", "Number Counter", function (comp, params) {
        var sepMap = { comma: ",", space: " ", none: "" };
        var sep = sepMap[A.oneOf(params.separator, ["comma", "space", "none"], "comma")];
        var decimals = A.int(params.decimals, 0, 0, 6);
        var prefix = A.str(params.prefix, "");
        var suffix = A.str(params.suffix, "");
        params.text = prefix + format(A.num(params.to, 25000), decimals, sep) + suffix;
        var layers = A.textTargets(comp, params);
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            var base = A.textUniquePrefix(layer, A.PREFIX + "Counter");
            // Expression sliders are limited to ±1,000,000 — larger values are baked in.
            var fromV = A.num(params.from, 0, -1e15, 1e15);
            var toV = A.num(params.to, 25000, -1e15, 1e15);
            var fromRef = Math.abs(fromV) <= 1e6 ? A.fxRef(A.slider(layer, base + " | From", fromV)) : String(fromV);
            var toRef = Math.abs(toV) <= 1e6 ? A.fxRef(A.slider(layer, base + " | To", toV)) : String(toV);
            var dec = A.slider(layer, base + " | Decimals", decimals);
            var dur = A.slider(layer, base + " | Duration", A.num(params.duration, 2.2, 0.01, 3600));
            var delay = A.slider(layer, base + " | Delay", A.num(params.delay, 0, 0, 3600));
            var src = layer.property("ADBE Text Properties").property("ADBE Text Document");
            A.expr(src, [
                A.JS_EASE.expo,
                "var FROM = " + fromRef + ";",
                "var TO = " + toRef + ";",
                "var DEC = Math.round(Math.min(Math.max(" + A.fxRef(dec) + ", 0), 6));",
                "var p = aEase((time - inPoint - " + A.fxRef(delay) + ") / Math.max(" + A.fxRef(dur) + ", 0.01));",
                "var s = (FROM + (TO - FROM) * p).toFixed(DEC);",
                "var SEP = " + q(sep) + ";",
                "if (SEP !== \"\") {",
                "  var parts = s.split(\".\");",
                "  parts[0] = parts[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, SEP);",
                "  s = parts.join(\".\");",
                "}",
                q(prefix) + " + s + " + q(suffix) + ";"
            ].join("\n"), base + " Source Text");
        }
        return { message: "Number Counter applied to " + plural(layers.length, "text layer") };
    });

    A.formatNumber = format;
}(AURA));
