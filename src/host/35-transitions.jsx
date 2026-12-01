/*
 * Aura FX — transitions.
 *
 * Every transition is created at the playhead, trimmed to its own length and
 * timed by a single "Duration" slider. In "Cover → Reveal" mode the frame is
 * fully covered at the midpoint — that's where you cut to the next shot.
 */
(function (A) {
    function setup(comp, params, name, adjustment) {
        var layer = adjustment
            ? A.addSolidLayer(comp, A.PREFIX + name, [1, 1, 1, 1], true)
            : A.addShapeLayer(comp, A.PREFIX + name);
        A.placeAtPlayhead(comp, layer, params);
        A.created(layer);
        var mode = A.oneOf(params.mode, ["inout", "in", "out"], "inout");
        var D = A.num(params.duration, 1, 0.02, 600);
        var dur = A.slider(layer, A.PREFIX + name + " | Duration", D);
        return { layer: layer, mode: mode, D: D, dur: dur, header: A.transitionHeader(dur, mode) };
    }

    /** Trim to the transition length (+ stagger tail) unless it should hold. */
    // hold: seconds the frame stays fully covered (the stagger spread) before revealing
    function finish(comp, t, hold, label) {
        var layer = t.layer;
        hold = hold || 0;
        if (t.mode !== "in") {
            var end = layer.inPoint + t.D + hold * 2 + comp.frameDuration;
            if (end < layer.outPoint) { layer.outPoint = end; }
        }
        var cut = layer.inPoint + (t.mode === "inout" ? t.D / 2 : t.D) + hold;
        var msg = label + " added";
        if (t.mode === "inout") { msg += " — cut to your next shot at " + (Math.round(cut * 100) / 100) + "s"; }
        return { message: msg };
    }

    A.txSetup = setup;
    A.txFinish = finish;

    function diag(comp) { return Math.sqrt(comp.width * comp.width + comp.height * comp.height); }

    // --------------------------------------------------------------- circle
    A.register("transition.circle", "Circle Reveal", function (comp, params) {
        var t = setup(comp, params, "Circle Reveal", false);
        var W = comp.width;
        var H = comp.height;
        var origins = { center: [0, 0], left: [-W / 2, 0], right: [W / 2, 0], bottom: [0, H / 2] };
        var o = origins[A.oneOf(params.origin, ["center", "left", "right", "bottom"], "center")];
        var far = 0;
        var corners = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]];
        for (var i = 0; i < 4; i++) {
            var dx = corners[i][0] - o[0];
            var dy = corners[i][1] - o[1];
            far = Math.max(far, Math.sqrt(dx * dx + dy * dy));
        }
        var DM = far * 2 * 1.02;
        var off = A.slider(t.layer, A.PREFIX + "Circle Reveal | Layer Offset", A.num(params.offset, 0.12, 0, 60));
        var OFF = A.fxRef(off);
        A.shapeGroup(t.layer, {
            name: "Circle B",
            ellipse: { size: [0, 0], sizeExpr: t.header + "\nvar s = " + DM + " * aIn(" + OFF + ") * (1 - aOut(" + OFF + "));\n[s, s];" },
            fill: { color: A.color(params.colorB, "#0B0B12") },
            transform: { position: o }
        });
        A.shapeGroup(t.layer, {
            name: "Circle A",
            ellipse: { size: [0, 0], sizeExpr: t.header + "\nvar s = " + DM + " * aIn(0) * (1 - aOut(2 * " + OFF + "));\n[s, s];" },
            fill: { color: A.color(params.colorA, "#7C5CFF") },
            transform: { position: o }
        });
        return finish(comp, t, A.num(params.offset, 0.12, 0, 60), "Circle Reveal");
    });

    // --------------------------------------------------------------- panels
    A.register("transition.panels", "Panel Slide", function (comp, params) {
        var t = setup(comp, params, "Panel Slide", false);
        var dirs = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] };
        var d = dirs[A.oneOf(params.direction, ["right", "left", "down", "up"], "right")];
        var L = (d[0] !== 0 ? comp.width : comp.height) * 1.06;
        var stag = A.slider(t.layer, A.PREFIX + "Panel Slide | Stagger", A.num(params.stagger, 0.07, 0, 60));
        var S = A.fxRef(stag);
        var colors = [
            A.color(params.color1, "#FF5F8F"),
            A.color(params.color2, "#FFC24B"),
            A.color(params.color3, "#121218")
        ];
        // top-most panel first (it enters last and leaves first)
        for (var k = colors.length - 1; k >= 0; k--) {
            var inOff = k + " * " + S;
            var outOff = (2 * (colors.length - 1) - k) + " * " + S;
            A.shapeGroup(t.layer, {
                name: "Panel " + (k + 1),
                rect: { size: [comp.width * 1.04, comp.height * 1.04], roundness: 0 },
                fill: { color: colors[k] },
                transform: {
                    positionExpr: t.header + "\nvar p = -" + L + " * (1 - aIn(" + inOff + ")) + " + L + " * aOut(" + outOff + ");\n[" + d[0] + " * p, " + d[1] + " * p];"
                }
            });
        }
        return finish(comp, t, A.num(params.stagger, 0.07, 0, 60) * (colors.length - 1), "Panel Slide");
    });

    // --------------------------------------------------------------- blinds
    A.register("transition.blinds", "Shutter Blinds", function (comp, params) {
        var angle = A.num(params.angle, 0, -89, 89);
        var label = angle !== 0 ? "Slash Stripes" : "Shutter Blinds";
        var t = setup(comp, params, label, false);
        var n = A.int(params.bars, 8, 1, 200);
        var vertical = A.oneOf(params.orientation, ["horizontal", "vertical"], "horizontal") === "vertical";
        var L = vertical ? comp.height : comp.width; // growth axis length
        var X = vertical ? comp.width : comp.height; // stacking axis length
        if (angle !== 0) { L = diag(comp) * 1.08; X = L; } // rotated stripes must cover the corners
        var bh = X / n;
        var stag = A.slider(t.layer, A.PREFIX + label + " | Stagger", A.num(params.stagger, 0.035, 0, 60));
        var alt = A.bool(params.alternate, true);
        var cA = A.color(params.colorA, "#16161D");
        var cB = A.color(params.colorB, "#22D3EE");
        for (var i = 0; i < n; i++) {
            var y = -X / 2 + bh * (i + 0.5);
            var calc = [
                t.header,
                "var O = " + i + " * " + A.fxRef(stag) + ";",
                "var OO = " + (n - 1 + i) + " * " + A.fxRef(stag) + ";",
                "var L = " + L + ";",
                "var pi = aIn(O);",
                "var po = aOut(OO);",
                "var w = 0; var x = 0;",
                "if (po > 0) { w = L * (1 - po); x = L / 2 - w / 2; } else { w = L * pi; x = -L / 2 + w / 2; }"
            ].join("\n");
            A.shapeGroup(t.layer, {
                name: "Bar " + (i + 1),
                rect: {
                    size: [0, bh + 1],
                    sizeExpr: calc + "\n" + (vertical ? "[" + (bh + 1) + ", w];" : "[w, " + (bh + 1) + "];"),
                    positionExpr: calc + "\n" + (vertical ? "[" + y + ", x];" : "[x, " + y + "];"),
                    roundness: 0
                },
                fill: { color: (alt && i % 2 === 1) ? cB : cA },
                transform: angle !== 0 ? { rotation: angle } : null
            });
        }
        return finish(comp, t, A.num(params.stagger, 0.035, 0, 60) * (n - 1), label);
    });

    // ----------------------------------------------------------------- zoom
    A.register("transition.zoom", "Zoom Punch", function (comp, params) {
        params.mode = "inout";
        var t = setup(comp, params, "Zoom Punch", true);
        var C = A.PREFIX + "Zoom Punch | ";
        var sc = A.slider(t.layer, C + "Zoom %", A.num(params.scale, 320, 100, 100000));
        var tw = A.slider(t.layer, C + "Twist", A.num(params.twist, 12, -3600, 3600));
        var fl = A.slider(t.layer, C + "Flash %", A.num(params.flash, 55, 0, 100));
        var fx = A.addEffect(t.layer, "ADBE Geometry2", C + "Transform");
        A.set(fx, ["Uniform Scale"], 0);
        var scaleExpr = t.header + "\nvar S = Math.max(" + A.fxRef(sc) + ", 1) / 100;\nvar po = aOut(0);\npo > 0 ? 100 * Math.pow(S, 1 - po) : 100 * Math.pow(S, aIn(0));";
        A.set(fx, ["Scale Height", "Scale"], null, scaleExpr);
        A.set(fx, ["Scale Width"], null, scaleExpr);
        A.set(fx, ["Rotation"], null, t.header + "\n" + A.fxRef(tw) + " * (aIn(0) - aOut(0));");
        A.set(fx, ["Use Composition's Shutter Angle"], 0);
        A.set(fx, ["Shutter Angle"], A.num(params.shutter, 360, 0, 720));

        var flash = A.addSolidLayer(comp, A.PREFIX + "Zoom Punch Flash", [1, 1, 1, 1], false);
        flash.blendingMode = BlendingMode.ADD;
        flash.moveBefore(t.layer);
        flash.startTime = t.layer.startTime;
        flash.inPoint = t.layer.inPoint;
        A.created(flash);
        var Z = t.layer.name;
        A.expr(A.transform(flash, "ADBE Opacity"), [
            "var D = Math.max(" + A.layerFxRef(Z, t.dur) + ", 0.01);",
            "var x = (time - inPoint) / D;",
            "var b = Math.exp(-Math.pow((x - 0.5) / 0.09, 2));",
            A.layerFxRef(Z, fl) + " * b;"
        ].join("\n"), "Flash Opacity");
        var res = finish(comp, t, 0, "Zoom Punch");
        flash.outPoint = t.layer.outPoint;
        return res;
    });

    // --------------------------------------------------------------- glitch
    A.register("transition.glitch", "Glitch Cut", function (comp, params) {
        params.mode = "inout";
        var t = setup(comp, params, "Glitch Cut", true);
        var C = A.PREFIX + "Glitch Cut | ";
        var inten = A.slider(t.layer, C + "Intensity %", A.num(params.intensity, 70, 0, 100));
        var fps = A.slider(t.layer, C + "Rate (fps)", A.num(params.fps, 18, 0.1, 240));
        var noise = A.slider(t.layer, C + "Noise %", A.num(params.noise, 25, 0, 100));
        var head = [
            "posterizeTime(Math.max(" + A.fxRef(fps) + ", 0.1));",
            "var D = Math.max(" + A.fxRef(t.dur) + ", 0.01);",
            "var x = Math.min(Math.max((time - inPoint) / D, 0), 1);",
            "var e = Math.sin(Math.PI * x) * " + A.fxRef(inten) + " / 100;",
            "var on = random() < 0.75 ? 1 : 0;"
        ].join("\n");
        var ww = A.addEffect(t.layer, "ADBE Wave Warp", C + "Tear");
        A.set(ww, ["Wave Type"], 2);
        A.set(ww, ["Wave Height"], null, head + "\ne * on * random(10, 90);");
        A.set(ww, ["Wave Width"], null, head + "\nrandom(20, 260);");
        A.set(ww, ["Phase"], null, head + "\nrandom(0, 360);");
        var off = A.addEffect(t.layer, "ADBE Offset", C + "Shift");
        A.set(off, ["Shift Center To"], null, head + "\n[thisComp.width / 2 + e * on * random(-1, 1) * thisComp.width * 0.12, thisComp.height / 2];");
        var nz = A.addEffect(t.layer, "ADBE Noise", C + "Noise");
        A.set(nz, ["ADBE Noise-0001", "Amount of Noise"], null, head + "\ne * " + A.fxRef(noise) + ";");
        return finish(comp, t, 0, "Glitch Cut");
    });

    // ---------------------------------------------------------------- swipe
    A.register("transition.swipe", "Diagonal Swipe", function (comp, params) {
        params.mode = "inout";
        var t = setup(comp, params, "Diagonal Swipe", false);
        var u = A.unit(comp);
        var dg = diag(comp);
        var BW = dg * 1.6;
        var AW = A.num(params.accentWidth, 60, 0, 10000) * u;
        var ang = A.num(params.angle, 20, -89, 89);
        var rad = ang * Math.PI / 180;
        var L = dg / 2 + BW / 2 + AW * 2 + 10;
        var move = function (offset) {
            return [
                A.JS_IO,
                "var D = Math.max(" + A.fxRef(t.dur) + ", 0.01);",
                "var x = -" + L + " + 2 * " + L + " * aIO((time - inPoint) / D) + (" + offset + ");",
                "[" + Math.cos(rad) + " * x, " + Math.sin(rad) + " * x];"
            ].join("\n");
        };
        var accent = A.color(params.accent, "#B6FF3B");
        if (AW > 0) {
            A.shapeGroup(t.layer, {
                name: "Accent Lead",
                rect: { size: [AW, dg * 1.3], roundness: 0 },
                fill: { color: accent },
                transform: { rotation: ang, positionExpr: move(BW / 2 + AW * 0.9) }
            });
            A.shapeGroup(t.layer, {
                name: "Accent Trail",
                rect: { size: [AW * 0.5, dg * 1.3], roundness: 0 },
                fill: { color: accent },
                transform: { rotation: ang, positionExpr: move(-(BW / 2 + AW * 0.7)) }
            });
        }
        A.shapeGroup(t.layer, {
            name: "Band",
            rect: { size: [BW, dg * 1.3], roundness: 0 },
            fill: { color: A.color(params.color, "#0E0E14") },
            transform: { rotation: ang, positionExpr: move(0) }
        });
        return finish(comp, t, 0, "Diagonal Swipe");
    });
}(AURA));
