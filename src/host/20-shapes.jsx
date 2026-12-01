/*
 * Aura FX — fluid shape animations (spring physics).
 *
 * Every rig is a single shape layer whose groups are driven by expressions
 * reading Expression Controls on the same layer (Response / Damping / Delay …),
 * so the physics can be tuned live without keyframes.
 */
(function (A) {
    var CAP_ROUND = 2;

    function setIf(group, match, value, expr) {
        if (value !== undefined || expr) {
            A.set(group, [match], value === undefined ? null : value, expr);
        }
    }

    /**
     * Builds one shape group. All sub-properties are configured right after
     * they are added (AE invalidates sibling references on add).
     * spec: { name, rect?, ellipse?, trim?, stroke?, fill?, repeater?, transform? }
     */
    A.shapeGroup = function (layer, spec) {
        var contents = layer.property("ADBE Root Vectors Group");
        var group = contents.addProperty("ADBE Vector Group");
        group.name = spec.name;
        var vectors = group.property("ADBE Vectors Group");
        var p;
        if (spec.rect) {
            p = vectors.addProperty("ADBE Vector Shape - Rect");
            p.name = spec.name + " Path";
            setIf(p, "ADBE Vector Rect Size", spec.rect.size, spec.rect.sizeExpr);
            setIf(p, "ADBE Vector Rect Roundness", spec.rect.roundness, spec.rect.roundnessExpr);
            setIf(p, "ADBE Vector Rect Position", spec.rect.position, spec.rect.positionExpr);
        }
        if (spec.ellipse) {
            p = vectors.addProperty("ADBE Vector Shape - Ellipse");
            p.name = spec.name + " Path";
            setIf(p, "ADBE Vector Ellipse Size", spec.ellipse.size, spec.ellipse.sizeExpr);
            setIf(p, "ADBE Vector Ellipse Position", spec.ellipse.position, spec.ellipse.positionExpr);
        }
        if (spec.paths) {
            for (var pi = 0; pi < spec.paths.length; pi++) {
                var pd = spec.paths[pi];
                p = vectors.addProperty("ADBE Vector Shape - Group");
                p.name = spec.name + " Path " + (pi + 1);
                var shp = undefined;
                if (pd.vertices) { shp = pd.ins ? A.makeShapeT(pd.vertices, pd.ins, pd.outs, pd.closed) : A.makeShape(pd.vertices, pd.closed); }
                setIf(p, "ADBE Vector Shape", shp, pd.expr);
            }
        }
        if (spec.trim) {
            p = vectors.addProperty("ADBE Vector Filter - Trim");
            setIf(p, "ADBE Vector Trim Start", spec.trim.start, spec.trim.startExpr);
            setIf(p, "ADBE Vector Trim End", spec.trim.end, spec.trim.endExpr);
            setIf(p, "ADBE Vector Trim Offset", spec.trim.offset, spec.trim.offsetExpr);
        }
        if (spec.stroke) {
            p = vectors.addProperty("ADBE Vector Graphic - Stroke");
            setIf(p, "ADBE Vector Stroke Color", spec.stroke.color, spec.stroke.colorExpr);
            setIf(p, "ADBE Vector Stroke Opacity", spec.stroke.opacity, spec.stroke.opacityExpr);
            setIf(p, "ADBE Vector Stroke Width", spec.stroke.width, spec.stroke.widthExpr);
            setIf(p, "ADBE Vector Stroke Line Cap", spec.stroke.cap);
            setIf(p, "ADBE Vector Stroke Line Join", spec.stroke.join);
        }
        if (spec.fill) {
            p = vectors.addProperty("ADBE Vector Graphic - Fill");
            setIf(p, "ADBE Vector Fill Color", spec.fill.color, spec.fill.colorExpr);
            setIf(p, "ADBE Vector Fill Opacity", spec.fill.opacity, spec.fill.opacityExpr);
        }
        if (spec.repeater) {
            p = vectors.addProperty("ADBE Vector Filter - Repeater");
            setIf(p, "ADBE Vector Repeater Copies", spec.repeater.copies);
            var rt = p.property("ADBE Vector Repeater Transform");
            setIf(rt, "ADBE Vector Repeater Position", spec.repeater.position);
            setIf(rt, "ADBE Vector Repeater Rotation", spec.repeater.rotation);
            setIf(rt, "ADBE Vector Repeater Scale", spec.repeater.scale);
            setIf(rt, "ADBE Vector Repeater Opacity 1", spec.repeater.startOpacity);
            setIf(rt, "ADBE Vector Repeater Opacity 2", spec.repeater.endOpacity);
        }
        if (spec.transform) {
            var tg = group.property("ADBE Vector Transform Group");
            var t = spec.transform;
            setIf(tg, "ADBE Vector Anchor", t.anchor);
            setIf(tg, "ADBE Vector Position", t.position, t.positionExpr);
            setIf(tg, "ADBE Vector Skew", t.skew);
            setIf(tg, "ADBE Vector Scale", t.scale, t.scaleExpr);
            setIf(tg, "ADBE Vector Rotation", t.rotation, t.rotationExpr);
            setIf(tg, "ADBE Vector Group Opacity", t.opacity, t.opacityExpr);
        }
        return spec.name;
    };

    /** Static open/closed polyline as an AE Shape (straight segments). */
    A.makeShape = function (vertices, closed) {
        var sh = new Shape();
        var zeros = [];
        for (var i = 0; i < vertices.length; i++) { zeros.push([0, 0]); }
        sh.vertices = vertices;
        sh.inTangents = zeros;
        sh.outTangents = zeros;
        sh.closed = !!closed;
        return sh;
    };

    /** Bezier shape with explicit in/out tangents (relative to each vertex). */
    A.makeShapeT = function (vertices, ins, outs, closed) {
        var sh = new Shape();
        sh.vertices = vertices;
        sh.inTangents = ins;
        sh.outTangents = outs;
        sh.closed = !!closed;
        return sh;
    };

    /** Scale + translate a vertex list. */
    A.mapPoints = function (pts, k, dx, dy) {
        var out = [];
        for (var i = 0; i < pts.length; i++) { out.push([pts[i][0] * k + (dx || 0), pts[i][1] * k + (dy || 0)]); }
        return out;
    };

    /** Normalised heart (≈ radius 1, centred), shared by Heart Iris and Heart Pop. */
    A.HEART = {
        v: [[0, 0.8], [-1, -0.6], [0, -0.8], [1, -0.6]],
        i: [[0, 0], [0, 0.6], [-0.4, -0.5], [0, -0.5]],
        o: [[0, 0], [0, -0.5], [0.4, -0.5], [0, 0.6]]
    };

    A.springControls = function (layer, label, params, withOut, outDefault) {
        var base = A.PREFIX + label;
        var names = {
            response: A.slider(layer, base + " | Response", A.num(params.response, 0.55, 0.05, 10)),
            damping: A.slider(layer, base + " | Damping", A.num(params.damping, 0.6, 0.05, 1)),
            delay: A.slider(layer, base + " | Delay", A.num(params.delay, 0, 0, 3600)),
            out: null
        };
        if (withOut) {
            names.out = A.checkbox(layer, base + " | Animate Out", A.bool(params.animateOut, outDefault));
        }
        return names;
    };

    A.softShadow = function (layer, label, u, opacityPct) {
        var fx = A.addEffect(layer, "ADBE Drop Shadow", A.PREFIX + label + " | Shadow");
        A.set(fx, ["ADBE Drop Shadow-0001", "Shadow Color"], [0, 0, 0, 1]);
        A.setPercent(fx, ["ADBE Drop Shadow-0002", "Opacity"], opacityPct);
        A.set(fx, ["ADBE Drop Shadow-0003", "Direction"], 180);
        A.set(fx, ["ADBE Drop Shadow-0004", "Distance"], 26 * u);
        A.set(fx, ["ADBE Drop Shadow-0005", "Softness"], 80 * u);
    };

    A.newShapeRig = function (comp, params, name) { return newLayer(comp, params, name); };

    function newLayer(comp, params, name) {
        var layer = A.addShapeLayer(comp, A.PREFIX + name);
        A.placeAtPlayhead(comp, layer, params);
        A.created(layer);
        return layer;
    }

    // ------------------------------------------------------------ squircle
    A.register("shape.squircle", "Squircle Pop", function (comp, params) {
        var u = A.unit(comp);
        var S = A.num(params.size, 360, 1, 10000) * u;
        var corner = A.num(params.roundness, 23, 0, 50) / 100;
        var colorA = A.color(params.colorA, "#5E5CE6");
        var layer = newLayer(comp, params, "Squircle");
        var n = A.springControls(layer, "Squircle", params, true, false);
        var rot = A.slider(layer, A.PREFIX + "Squircle | Start Rotation", A.num(params.rotation, -14, -3600, 3600));

        A.shapeGroup(layer, {
            name: "Squircle",
            rect: { size: [S, S], roundness: S * corner },
            fill: { color: colorA }
        });

        if (A.bool(params.gradient, true)) {
            var ramp = A.addEffect(layer, "ADBE Ramp", A.PREFIX + "Squircle | Gradient");
            A.set(ramp, ["ADBE Ramp-0001", "Start of Ramp"], [-S / 2, -S / 2]);
            A.set(ramp, ["ADBE Ramp-0002", "Start Color"], colorA);
            A.set(ramp, ["ADBE Ramp-0003", "End of Ramp"], [S / 2, S / 2]);
            A.set(ramp, ["ADBE Ramp-0004", "End Color"], A.color(params.colorB, "#FF6BD6"));
        }
        if (A.bool(params.shadow, true)) { A.softShadow(layer, "Squircle", u, 45); }

        var h = A.motionHeader(n);
        A.expr(A.transform(layer, "ADBE Scale"), h + "\nvar s = aMotion(0);\n[100 * s, 100 * s];", "Scale");
        A.expr(A.transform(layer, "ADBE Rotate Z"), h + "\n(1 - aMotion(0)) * " + A.fxRef(rot) + ";", "Rotation");
        A.expr(A.transform(layer, "ADBE Opacity"), h + "\naFade(0, 0.12) * 100;", "Opacity");
        return { message: "Squircle Pop created" };
    });

    // ---------------------------------------------------------------- pill
    A.register("shape.pill", "Island Expand", function (comp, params) {
        var u = A.unit(comp);
        var layer = newLayer(comp, params, "Island");
        var n = A.springControls(layer, "Island", params, true, true);
        var w0 = A.slider(layer, A.PREFIX + "Island | Start Width", A.num(params.startWidth, 130, 1, 10000) * u);
        var h0 = A.slider(layer, A.PREFIX + "Island | Start Height", A.num(params.startHeight, 38, 1, 10000) * u);
        var w1 = A.slider(layer, A.PREFIX + "Island | End Width", A.num(params.endWidth, 400, 1, 10000) * u);
        var h1 = A.slider(layer, A.PREFIX + "Island | End Height", A.num(params.endHeight, 92, 1, 10000) * u);

        var h = [
            A.motionHeader(n),
            A.JS_CLAMP,
            "var s = aMotion(0);",
            "var W = Math.max(" + A.fxRef(w0) + " + (" + A.fxRef(w1) + " - " + A.fxRef(w0) + ") * s, 0);",
            "var H = Math.max(" + A.fxRef(h0) + " + (" + A.fxRef(h1) + " - " + A.fxRef(h0) + ") * s, 0);",
            "var SHOW = aClamp((s - 0.55) / 0.35, 0, 1);"
        ].join("\n");

        // Live indicator dot (top-most group).
        A.shapeGroup(layer, {
            name: "Indicator",
            ellipse: { size: [10, 10], sizeExpr: h + "\nvar d = H * 0.3;\n[d, d];" },
            fill: { color: A.color(params.accent, "#30D158") },
            transform: {
                positionExpr: h + "\n[W / 2 - H / 2, 0];",
                opacityExpr: h + "\nSHOW * 100;",
                scaleExpr: h + "\nvar b = 100 + 10 * Math.sin((time - inPoint) * 5);\n[b, b];"
            }
        });

        // Audio-style bars on the left.
        for (var i = 0; i < 4; i++) {
            A.shapeGroup(layer, {
                name: "Bar " + (i + 1),
                rect: {
                    size: [4, 10],
                    sizeExpr: h + "\nvar bw = H * 0.075;\nvar bh = H * (0.14 + 0.24 * Math.abs(Math.sin((time - inPoint) * (4.2 + " + i + " * 1.3) + " + i + " * 1.7)));\n[bw, bh];",
                    roundnessExpr: h + "\nH * 0.04;"
                },
                fill: { color: A.color(params.accent, "#30D158") },
                transform: {
                    positionExpr: h + "\n[-W / 2 + H * 0.5 + " + i + " * H * 0.13, 0];",
                    opacityExpr: h + "\nSHOW * 100;"
                }
            });
        }

        A.shapeGroup(layer, {
            name: "Pill",
            rect: {
                size: [100, 30],
                sizeExpr: h + "\n[W, H];",
                roundnessExpr: h + "\nMath.min(W, H) / 2;"
            },
            fill: { color: A.color(params.color, "#050507") }
        });
        return { message: "Island Expand created" };
    });

    // --------------------------------------------------------------- rings
    A.register("shape.rings", "Progress Rings", function (comp, params) {
        var u = A.unit(comp);
        var S = A.num(params.size, 440, 1, 10000) * u;
        var T = A.num(params.thickness, 46, 0.5, 2000) * u;
        var gap = T * 0.14;
        var layer = newLayer(comp, params, "Rings");
        var n = A.springControls(layer, "Rings", params, false);
        var stag = A.slider(layer, A.PREFIX + "Rings | Stagger", A.num(params.stagger, 0.12, 0, 60));
        var track = A.slider(layer, A.PREFIX + "Rings | Track Opacity", A.num(params.track, 22, 0, 100));
        var defs = [
            { pct: params.ring1, def: 82, color: params.color1, cdef: "#FF2D6F", label: "Outer" },
            { pct: params.ring2, def: 64, color: params.color2, cdef: "#A6F23A", label: "Middle" },
            { pct: params.ring3, def: 46, color: params.color3, cdef: "#2CE5F0", label: "Inner" }
        ];
        var h = A.motionHeader(n);
        for (var i = 0; i < defs.length; i++) {
            var d = S - i * 2 * (T + gap);
            if (d <= T) { A.warn("Ring " + (i + 1) + " skipped: thickness too large for the size."); continue; }
            var pctName = A.slider(layer, A.PREFIX + "Rings | " + defs[i].label + " %", A.num(defs[i].pct, defs[i].def, 0, 100));
            var colName = A.colorControl(layer, A.PREFIX + "Rings | " + defs[i].label + " Color", A.color(defs[i].color, defs[i].cdef));
            A.shapeGroup(layer, {
                name: defs[i].label + " Ring",
                ellipse: { size: [d, d] },
                trim: {
                    start: 0,
                    end: 0,
                    endExpr: h + "\nMath.min(Math.max(aMotion(" + i + " * " + A.fxRef(stag) + ") * " + A.fxRef(pctName) + ", 0), 100);"
                },
                stroke: { color: A.color(defs[i].color, defs[i].cdef), colorExpr: A.fxRef(colName) + ";", width: T, cap: CAP_ROUND }
            });
            A.shapeGroup(layer, {
                name: defs[i].label + " Track",
                ellipse: { size: [d, d] },
                stroke: {
                    color: A.color(defs[i].color, defs[i].cdef),
                    colorExpr: A.fxRef(colName) + ";",
                    width: T,
                    opacityExpr: A.fxRef(track) + ";"
                }
            });
        }
        return { message: "Progress Rings created" };
    });

    // ---------------------------------------------------------------- dots
    A.register("shape.dots", "Bounce Loader", function (comp, params) {
        var u = A.unit(comp);
        var count = A.int(params.count, 3, 1, 50);
        var S = A.num(params.size, 30, 0.5, 5000) * u;
        var gap = A.num(params.spacing, 50, 0, 10000) * u;
        var layer = newLayer(comp, params, "Loader");
        var amp = A.slider(layer, A.PREFIX + "Loader | Bounce Height", A.num(params.amplitude, 30, -5000, 5000) * u);
        var spd = A.slider(layer, A.PREFIX + "Loader | Speed (Hz)", A.num(params.speed, 1.1, 0, 60));
        var ph = A.slider(layer, A.PREFIX + "Loader | Phase Offset", A.num(params.phase, 0.14, -10, 10));
        var color = A.color(params.color, "#FFFFFF");
        for (var i = 0; i < count; i++) {
            var x = (i - (count - 1) / 2) * gap;
            var h = [
                A.JS_WRAP,
                "var p = aWrap((time - inPoint) * " + A.fxRef(spd) + " - " + i + " * " + A.fxRef(ph) + ");",
                "var k = p < 0.5 ? Math.sin(Math.PI * p / 0.5) : 0;"
            ].join("\n");
            A.shapeGroup(layer, {
                name: "Dot " + (i + 1),
                ellipse: { size: [S, S] },
                fill: { color: color },
                transform: {
                    position: [x, 0],
                    positionExpr: h + "\n[" + x + ", -" + A.fxRef(amp) + " * k];",
                    scaleExpr: h + "\n[100 - 8 * k, 100 + 8 * k];"
                }
            });
        }
        return { message: "Bounce Loader created" };
    });

    // -------------------------------------------------------------- ripple
    A.register("shape.ripple", "Ripple Pulse", function (comp, params) {
        var u = A.unit(comp);
        var waves = A.int(params.rings, 3, 1, 30);
        var M = A.num(params.size, 560, 1, 20000) * u;
        var C = A.num(params.core, 96, 0, 20000) * u;
        var SW = A.num(params.strokeWidth, 5, 0.1, 500) * u;
        var color = A.color(params.color, "#0A84FF");
        var layer = newLayer(comp, params, "Ripple");
        var per = A.slider(layer, A.PREFIX + "Ripple | Period", A.num(params.period, 2.4, 0.05, 600));
        if (C > 0) {
            A.shapeGroup(layer, {
                name: "Core",
                ellipse: { size: [C, C] },
                fill: { color: color },
                transform: {
                    scaleExpr: "var b = Math.sin(2 * Math.PI * (time - inPoint) / Math.max(" + A.fxRef(per) + ", 0.05));\n[100 + 5 * b, 100 + 5 * b];"
                }
            });
        }
        var startK = Math.min(C / M, 0.95);
        for (var i = 0; i < waves; i++) {
            var h = [
                A.JS_WRAP,
                "var p = aWrap((time - inPoint) / Math.max(" + A.fxRef(per) + ", 0.05) + " + i + " / " + waves + ");",
                "var s = (" + startK + " + (1 - " + startK + ") * p) * 100;"
            ].join("\n");
            A.shapeGroup(layer, {
                name: "Wave " + (i + 1),
                ellipse: { size: [M, M] },
                stroke: { color: color, width: SW, widthExpr: h + "\n" + SW + " * 100 / Math.max(s, 1);" },
                transform: {
                    scaleExpr: h + "\n[s, s];",
                    opacityExpr: h + "\nMath.pow(1 - p, 2) * 100;"
                }
            });
        }
        return { message: "Ripple Pulse created" };
    });

    // -------------------------------------------------------------- toggle
    A.register("shape.toggle", "Fluid Toggle", function (comp, params) {
        var u = A.unit(comp);
        var W = A.num(params.width, 240, 1, 10000) * u;
        var H = W * 0.6;
        var pad = H * 0.08;
        var KD = H - 2 * pad;
        var TR = W / 2 - H / 2;
        var layer = newLayer(comp, params, "Toggle");
        var on = A.colorControl(layer, A.PREFIX + "Toggle | On Color", A.color(params.onColor, "#34C759"));
        var off = A.colorControl(layer, A.PREFIX + "Toggle | Off Color", A.color(params.offColor, "#3A3A3F"));
        var knob = A.colorControl(layer, A.PREFIX + "Toggle | Knob Color", A.color(params.knobColor, "#FFFFFF"));
        var t1 = A.slider(layer, A.PREFIX + "Toggle | Switch At", A.num(params.toggleAt, 0.6, 0, 3600));
        var t2 = A.slider(layer, A.PREFIX + "Toggle | Switch Back At", A.num(params.toggleBack, 0, 0, 3600));
        var resp = A.slider(layer, A.PREFIX + "Toggle | Response", A.num(params.response, 0.45, 0.05, 10));
        var damp = A.slider(layer, A.PREFIX + "Toggle | Damping", A.num(params.damping, 0.68, 0.05, 1));

        var h = [
            A.JS_SPRING,
            A.JS_CLAMP,
            "var RESP = " + A.fxRef(resp) + ";",
            "var DAMP = " + A.fxRef(damp) + ";",
            "var T1 = " + A.fxRef(t1) + ";",
            "var T2 = " + A.fxRef(t2) + ";",
            "function aState(t) {",
            "  var v = aSpring(t - T1, RESP, DAMP);",
            "  if (T2 > T1) { v = v - aSpring(t - T2, RESP, DAMP); }",
            "  return v;",
            "}",
            "var t = time - inPoint;",
            "var s = aState(t);",
            "var vel = Math.abs(aState(t + 0.01) - s) / 0.01;",
            "var KD = " + KD + ";"
        ].join("\n");

        A.shapeGroup(layer, {
            name: "Knob",
            rect: {
                size: [KD, KD],
                sizeExpr: h + "\nvar stretch = KD * 0.35 * Math.min(vel / 5, 1);\n[KD + stretch, KD];",
                roundness: KD / 2
            },
            fill: { color: A.color(params.knobColor, "#FFFFFF"), colorExpr: A.fxRef(knob) + ";" },
            transform: { positionExpr: h + "\n[-" + TR + " + 2 * " + TR + " * aClamp(s, -0.12, 1.12), 0];" }
        });
        A.shapeGroup(layer, {
            name: "Track",
            rect: { size: [W, H], roundness: H / 2 },
            fill: {
                color: A.color(params.offColor, "#3A3A3F"),
                colorExpr: [
                    h,
                    "var a = " + A.fxRef(off) + ";",
                    "var b = " + A.fxRef(on) + ";",
                    "var k = aClamp(s, 0, 1);",
                    "[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, 1];"
                ].join("\n")
            }
        });
        A.softShadow(layer, "Toggle", u, 30);
        return { message: "Fluid Toggle created" };
    });

    // --------------------------------------------------------------- cards
    A.register("shape.cards", "Card Cascade", function (comp, params) {
        var u = A.unit(comp);
        var count = A.int(params.count, 3, 1, 30);
        var W = A.num(params.width, 560, 1, 10000) * u;
        var H = A.num(params.height, 124, 1, 10000) * u;
        var R = Math.min(A.num(params.radius, 30, 0, 10000) * u, H / 2);
        var gap = 18 * u;
        var layer = newLayer(comp, params, "Cards");
        var n = A.springControls(layer, "Cards", params, false);
        var stag = A.slider(layer, A.PREFIX + "Cards | Stagger", A.num(params.stagger, 0.09, 0, 60));
        var rise = A.slider(layer, A.PREFIX + "Cards | Rise", A.num(params.rise, 240, -10000, 10000) * u);
        var head = A.motionHeader(n);
        var cardColor = A.color(params.color, "#F5F5F7");
        var accent = A.color(params.accent, "#FF9F0A");
        var ink = [0.11, 0.11, 0.12, 1];
        var LA = W * 0.46;
        var LB = W * 0.3;

        for (var i = 0; i < count; i++) {
            var y = (i - (count - 1) / 2) * (H + gap);
            var off = i + " * " + A.fxRef(stag);
            var pos = function (x, dy) {
                return head + "\nvar s = aMotion(" + off + ");\n[" + x + ", " + (y + dy) + " + " + A.fxRef(rise) + " * (1 - s)];";
            };
            var opa = head + "\naFade(" + off + ", 0.22) * 100;";
            var icon = H * 0.52;
            var x0 = -W / 2 + H / 2;
            var tx = -W / 2 + H * 0.92;
            A.shapeGroup(layer, {
                name: "Card " + (i + 1) + " Title",
                rect: { size: [LA, H * 0.13], roundness: H * 0.065 },
                fill: { color: ink, opacity: 85 },
                transform: { positionExpr: pos(tx + LA / 2, -H * 0.12), opacityExpr: opa }
            });
            A.shapeGroup(layer, {
                name: "Card " + (i + 1) + " Subtitle",
                rect: { size: [LB, H * 0.1], roundness: H * 0.05 },
                fill: { color: ink, opacity: 35 },
                transform: { positionExpr: pos(tx + LB / 2, H * 0.14), opacityExpr: opa }
            });
            A.shapeGroup(layer, {
                name: "Card " + (i + 1) + " Icon",
                rect: { size: [icon, icon], roundness: icon * 0.23 },
                fill: { color: accent },
                transform: { positionExpr: pos(x0, 0), opacityExpr: opa }
            });
            A.shapeGroup(layer, {
                name: "Card " + (i + 1),
                rect: { size: [W, H], roundness: R },
                fill: { color: cardColor },
                transform: { positionExpr: pos(0, 0), opacityExpr: opa }
            });
        }
        A.softShadow(layer, "Cards", u, 28);
        return { message: "Card Cascade created" };
    });
}(AURA));
