/*
 * Aura FX — transition library: camera moves (whip pan, spin, impact
 * shake), liquid / clock / door wipes, shape irises, halftone & tile grids,
 * pixelate and flash blur.
 *
 * Camera moves run on an adjustment layer: Motion Tile (mirrored edges)
 * fills the frame, the Transform effect moves it with its own motion blur.
 */
(function (A) {
    var CAP_BUTT = 1;

    function diag(comp) { return Math.sqrt(comp.width * comp.width + comp.height * comp.height); }

    function cameraRig(comp, params, name) {
        var t = A.txSetup(comp, params, name, true);
        var C = A.PREFIX + name + " | ";
        var tile = A.addEffect(t.layer, "ADBE Tile", C + "Edge Fill");
        A.set(tile, ["Output Width"], 300);
        A.set(tile, ["Output Height"], 300);
        A.set(tile, ["Mirror Edges"], 1);
        var tf = A.addEffect(t.layer, "ADBE Geometry2", C + "Camera");
        A.set(tf, ["Uniform Scale"], 0);
        A.set(tf, ["Use Composition's Shutter Angle"], 0);
        A.set(tf, ["Shutter Angle"], A.num(params.shutter, 360, 0, 720));
        t.C = C;
        t.cam = tf.name;
        return t;
    }
    function cam(t) { return A.fx(t.layer, t.cam); }

    // ------------------------------------------------------------ whip pan
    A.register("transition.whip", "Whip Pan", function (comp, params) {
        params.mode = "inout";
        var t = cameraRig(comp, params, "Whip Pan");
        var dirs = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
        var d = dirs[A.oneOf(params.direction, ["left", "right", "up", "down"], "left")];
        var str = A.slider(t.layer, t.C + "Stretch %", A.num(params.stretch, 18, 0, 500));
        A.set(cam(t), ["Position"], null, [
            t.header,
            "var CW = thisComp.width; var CH = thisComp.height;",
            "var pi = aInE(0); var po = aOutE(0);",
            "var off = po > 0 ? -(1 - po) : pi;",
            "[CW / 2 + " + d[0] + " * CW * off, CH / 2 + " + d[1] + " * CH * off];"
        ].join("\n"));
        var bell = t.header + "\nvar b = " + A.fxRef(str) + " * Math.sin(Math.PI * Math.min(Math.max(T / D, 0), 1));";
        var along = d[0] !== 0 ? "Scale Width" : "Scale Height";
        var across = d[0] !== 0 ? "Scale Height" : "Scale Width";
        A.set(cam(t), [along], null, bell + "\n100 + b;");
        A.set(cam(t), [across], null, bell + "\n100 - b * 0.3;");
        return A.txFinish(comp, t, 0, "Whip Pan");
    });

    // ---------------------------------------------------------------- spin
    A.register("transition.spin", "Spin", function (comp, params) {
        params.mode = "inout";
        var t = cameraRig(comp, params, "Spin");
        var angV = Math.round(A.num(params.angle, 180, -36000, 36000) / 180) * 180;
        if (angV === 0) { angV = 180; }
        var ang = A.slider(t.layer, t.C + "Rotation (x180°)", angV);
        var zoom = A.slider(t.layer, t.C + "Zoom Dip %", A.num(params.zoom, 20, 0, 95));
        // Whole half-turns only, so the frame is upright again at the end and
        // the rotation stays continuous through the cut: 0 → ANG → 2·ANG (≡ 0°).
        A.set(cam(t), ["Rotation"], null, [
            t.header,
            "var R = " + A.fxRef(ang) + ";",
            "var ANG = Math.round(R / 180) * 180;",
            "if (ANG === 0) { ANG = R < 0 ? -180 : 180; }",
            "var pi = aInE(0); var po = aOutE(0);",
            "po > 0 ? ANG * (1 + po) : ANG * pi;"
        ].join("\n"));
        var sc = t.header + "\n100 - " + A.fxRef(zoom) + " * Math.sin(Math.PI * Math.min(Math.max(T / D, 0), 1));";
        A.set(cam(t), ["Scale Height", "Scale"], null, sc);
        A.set(cam(t), ["Scale Width"], null, sc);
        return A.txFinish(comp, t, 0, "Spin");
    });

    // --------------------------------------------------------------- shake
    A.register("transition.shake", "Impact Shake", function (comp, params) {
        params.mode = "out";
        var u = A.unit(comp);
        var t = cameraRig(comp, params, "Impact Shake");
        var amp = A.slider(t.layer, t.C + "Strength", A.num(params.amplitude, 60, 0, 100000) * u);
        var rot = A.slider(t.layer, t.C + "Rotation", A.num(params.rotation, 4, 0, 360));
        var zoom = A.slider(t.layer, t.C + "Punch-in %", A.num(params.zoom, 8, 0, 500));
        var fps = A.slider(t.layer, t.C + "Rate (fps)", A.num(params.fps, 24, 0.1, 240));
        var head = [
            "posterizeTime(Math.max(" + A.fxRef(fps) + ", 0.1));",
            t.header,
            "var e = Math.pow(1 - aOutL(0), 2);"
        ].join("\n");
        A.set(cam(t), ["Position"], null, head + "\n[thisComp.width / 2 + e * " + A.fxRef(amp) + " * random(-1, 1), thisComp.height / 2 + e * " + A.fxRef(amp) + " * random(-1, 1)];");
        A.set(cam(t), ["Rotation"], null, head + "\ne * " + A.fxRef(rot) + " * random(-1, 1);");
        var sc = head + "\n100 + e * " + A.fxRef(zoom) + ";";
        A.set(cam(t), ["Scale Height", "Scale"], null, sc);
        A.set(cam(t), ["Scale Width"], null, sc);
        var res = A.txFinish(comp, t, 0, "Impact Shake");
        res.message = "Impact Shake added at the playhead — put it right on your beat or cut";
        return res;
    });

    // -------------------------------------------------------------- liquid
    A.register("transition.liquid", "Liquid Wipe", function (comp, params) {
        var u = A.unit(comp);
        var t = A.txSetup(comp, params, "Liquid Wipe", false);
        var DIR = A.oneOf(params.direction, ["right", "left"], "right") === "left" ? -1 : 1;
        var off = A.slider(t.layer, A.PREFIX + "Liquid Wipe | Layer Offset", A.num(params.offset, 0.12, 0, 60));
        var wave = A.slider(t.layer, A.PREFIX + "Liquid Wipe | Wave Height", A.num(params.wave, 90, 0, 100000) * u);
        var waves = A.slider(t.layer, A.PREFIX + "Liquid Wipe | Waves", A.num(params.waves, 2.5, 0, 100));
        var OFF = A.fxRef(off);
        var path = function (oin, oout, phase) {
            return [
                t.header,
                "var CW = thisComp.width; var CH = thisComp.height;",
                "var WV = " + A.fxRef(wave) + "; var K = " + A.fxRef(waves) + ";",
                "var X0 = -CW / 2 - WV - 20; var X1 = CW / 2 + WV + 20;",
                "var pi = aIn(" + oin + "); var po = aOut(" + oout + ");",
                "var front = X0 + (X1 - X0) * pi;",
                "var back = X0 + (X1 - X0) * po;",
                "var N = 28; var pts = []; var tz = [];",
                "for (var i = 0; i <= N; i++) {",
                "  var y = -CH / 2 - 20 + (CH + 40) * i / N;",
                "  var x = front + WV * Math.sin(y / CH * K * 2 * Math.PI + time * 3 + " + phase + ");",
                "  pts.push([" + DIR + " * x, y]); tz.push([0, 0]);",
                "}",
                "for (var j = N; j >= 0; j--) {",
                "  var y2 = -CH / 2 - 20 + (CH + 40) * j / N;",
                "  var x2 = back + WV * Math.sin(y2 / CH * K * 2 * Math.PI + time * 3 + " + phase + " + 1.3);",
                "  pts.push([" + DIR + " * x2, y2]); tz.push([0, 0]);",
                "}",
                "createPath(pts, tz, tz, true);"
            ].join("\n");
        };
        A.shapeGroup(t.layer, { name: "Liquid B", paths: [{ expr: path(OFF, OFF, 0.9) }], fill: { color: A.color(params.colorB, "#0B0B12") } });
        A.shapeGroup(t.layer, { name: "Liquid A", paths: [{ expr: path("0", "2 * " + OFF, 0) }], fill: { color: A.color(params.colorA, "#22D3EE") } });
        return A.txFinish(comp, t, A.num(params.offset, 0.12, 0, 60), "Liquid Wipe");
    });

    // --------------------------------------------------------------- clock
    A.register("transition.clock", "Clock Wipe", function (comp, params) {
        var t = A.txSetup(comp, params, "Clock Wipe", false);
        var R = diag(comp) / 2 * 1.04;
        var off = A.slider(t.layer, A.PREFIX + "Clock Wipe | Layer Offset", A.num(params.offset, 0.1, 0, 60));
        var OFF = A.fxRef(off);
        var ring = function (name, oin, oout, col) {
            A.shapeGroup(t.layer, {
                name: name,
                ellipse: { size: [R, R] },
                trim: {
                    start: 0,
                    startExpr: t.header + "\naOut(" + oout + ") * 100;",
                    end: 0,
                    endExpr: t.header + "\naIn(" + oin + ") * 100;"
                },
                stroke: { color: col, width: R + 2, cap: CAP_BUTT }
            });
        };
        ring("Sweep B", OFF, OFF, A.color(params.colorB, "#121218"));
        ring("Sweep A", "0", "2 * " + OFF, A.color(params.colorA, "#FF5F8F"));
        return A.txFinish(comp, t, A.num(params.offset, 0.1, 0, 60), "Clock Wipe");
    });

    // --------------------------------------------------------------- doors
    A.register("transition.doors", "Split Doors", function (comp, params) {
        var u = A.unit(comp);
        var t = A.txSetup(comp, params, "Split Doors", false);
        var vertical = A.oneOf(params.orientation, ["horizontal", "vertical"], "horizontal") === "vertical";
        var W = comp.width;
        var H = comp.height;
        var travel = vertical ? W / 2 : H / 2;
        var k = t.header + "\nvar k = 1 - aInE(0) + aOutE(0);";
        var pos = function (sign) {
            return k + "\nvar p = " + sign + " * (" + (travel / 2) + " + " + travel + " * k);\n" + (vertical ? "[p, 0];" : "[0, p];");
        };
        A.shapeGroup(t.layer, {
            name: "Seam",
            rect: { size: vertical ? [6 * u, H] : [W, 6 * u], roundness: 0 },
            fill: { color: A.color(params.accent, "#FFD60A") },
            transform: {
                scaleExpr: t.header + "\nvar c = aInE(0) * (1 - aOutE(0));\nvar s = Math.max(0, (c - 0.8) / 0.2) * 100;\n" + (vertical ? "[100, s];" : "[s, 100];")
            }
        });
        var size = vertical ? [W / 2 + 2, H + 4] : [W + 4, H / 2 + 2];
        A.shapeGroup(t.layer, { name: "Door 1", rect: { size: size, roundness: 0 }, fill: { color: A.color(params.color, "#101016") }, transform: { positionExpr: pos(-1) } });
        A.shapeGroup(t.layer, { name: "Door 2", rect: { size: size, roundness: 0 }, fill: { color: A.color(params.color, "#101016") }, transform: { positionExpr: pos(1) } });
        return A.txFinish(comp, t, 0, "Split Doors");
    });

    // ---------------------------------------------------------------- iris
    function polygon(n, rOuter, rInner) {
        var pts = [];
        var steps = rInner ? n * 2 : n;
        for (var i = 0; i < steps; i++) {
            var a = -Math.PI / 2 + i * 2 * Math.PI / steps;
            var r = (rInner && i % 2 === 1) ? rInner : rOuter;
            pts.push([Math.cos(a) * r, Math.sin(a) * r]);
        }
        return pts;
    }

    A.register("transition.iris", "Shape Iris", function (comp, params) {
        var shape = A.oneOf(params.shape, ["star", "heart", "hexagon"], "star");
        var label = { star: "Star Iris", heart: "Heart Iris", hexagon: "Hex Iris" }[shape];
        var t = A.txSetup(comp, params, label, false);
        var C = A.PREFIX + label + " | ";
        var off = A.slider(t.layer, C + "Layer Offset", A.num(params.offset, 0.12, 0, 60));
        var spin = A.slider(t.layer, C + "Spin", A.num(params.spin, 90, -36000, 36000));
        var OFF = A.fxRef(off);
        var pathDef;
        var rIn;
        if (shape === "heart") {
            pathDef = { vertices: A.mapPoints(A.HEART.v, 100), ins: A.mapPoints(A.HEART.i, 100), outs: A.mapPoints(A.HEART.o, 100), closed: true };
            rIn = 38;
        } else if (shape === "hexagon") {
            pathDef = { vertices: polygon(6, 100), closed: true };
            rIn = 86;
        } else {
            pathDef = { vertices: polygon(5, 100, 46), closed: true };
            rIn = 36;
        }
        var SMAX = diag(comp) / 2 / rIn * 100 * 1.06;
        var grp = function (name, oin, oout, col) {
            A.shapeGroup(t.layer, {
                name: name,
                paths: [pathDef],
                fill: { color: col },
                transform: {
                    scaleExpr: t.header + "\nvar s = " + SMAX + " * aIn(" + oin + ") * (1 - aOut(" + oout + "));\n[s, s];",
                    rotationExpr: t.header + "\n" + A.fxRef(spin) + " * (aIn(" + oin + ") - 1 + aOut(" + oout + "));"
                }
            });
        };
        grp("Iris B", OFF, OFF, A.color(params.colorB, "#0B0B12"));
        grp("Iris A", "0", "2 * " + OFF, A.color(params.colorA, "#FFD60A"));
        return A.txFinish(comp, t, A.num(params.offset, 0.12, 0, 60), label);
    });

    // ---------------------------------------------------------------- grid
    A.register("transition.grid", "Grid Reveal", function (comp, params) {
        var tiles = A.oneOf(params.style, ["dots", "tiles"], "dots") === "tiles";
        var label = tiles ? "Tile Pop" : "Halftone Dots";
        var t = A.txSetup(comp, params, label, false);
        var cols = A.int(params.cols, tiles ? 8 : 14, 1, 64);
        var cell = comp.width / cols;
        var rows = Math.ceil(comp.height / cell) + (tiles ? 0 : 1);
        var origin = A.oneOf(params.origin, ["center", "left", "corner"], tiles ? "corner" : "center");
        var spreadV = A.num(params.spread, 0.35, 0, 60);
        var spread = A.slider(t.layer, A.PREFIX + label + " | Wave Spread", spreadV);
        var SP = A.fxRef(spread);
        var color = A.color(params.color, tiles ? "#0E0E14" : "#FF5F8F");
        var W = comp.width;
        var H = comp.height;
        var gh = rows * cell;
        var maxD = Math.sqrt(W * W + gh * gh) / 2;
        for (var r = 0; r < rows; r++) {
            for (var c = 0; c < cols; c++) {
                var x = -W / 2 + cell * (c + 0.5);
                var y = -gh / 2 + cell * (r + 0.5);
                var d;
                if (origin === "left") { d = (c + 0.5) / cols; }
                else if (origin === "corner") { d = (c + r + 1) / (cols + rows); }
                else { d = Math.sqrt(x * x + y * y) / maxD; }
                d = Math.round(d * 1000) / 1000;
                var p = t.header + "\nvar O = " + d + " * " + SP + ";\nvar p = aIn(O) * (1 - aOut(" + SP + " + O));";
                var spec = { name: "Cell " + (r + 1) + "-" + (c + 1), fill: { color: color }, transform: { position: [x, y] } };
                if (tiles) {
                    spec.rect = {
                        size: [cell + 1, cell + 1],
                        sizeExpr: p + "\nvar s = " + (cell + 1) + " * p;\n[s, s];",
                        roundnessExpr: p + "\n" + (cell / 2) + " * (1 - p);"
                    };
                } else {
                    spec.ellipse = { size: [0, 0], sizeExpr: p + "\nvar s = " + (cell * 1.5) + " * p;\n[s, s];" };
                }
                A.shapeGroup(t.layer, spec);
            }
        }
        if (H > gh + 1) { A.warn("Grid does not fully cover the frame height."); }
        return A.txFinish(comp, t, spreadV, label);
    });

    // ------------------------------------------------------------ pixelate
    A.register("transition.pixelate", "Pixelate", function (comp, params) {
        params.mode = "inout";
        var t = A.txSetup(comp, params, "Pixelate", true);
        var blocks = A.slider(t.layer, A.PREFIX + "Pixelate | Coarsest Blocks", A.num(params.blocks, 12, 1, 4000));
        var mo = A.addEffect(t.layer, "ADBE Mosaic", A.PREFIX + "Pixelate | Mosaic");
        var bExpr = [
            t.header,
            "var k = aIn(0) * (1 - aOut(0));",
            "var MAXB = thisComp.width;",
            "var MINB = Math.max(" + A.fxRef(blocks) + ", 1);",
            "var b = Math.exp(Math.log(MAXB) + (Math.log(MINB) - Math.log(MAXB)) * k);"
        ].join("\n");
        A.set(mo, ["Horizontal Blocks"], null, bExpr + "\nMath.min(Math.max(1, Math.round(b)), 4000);");
        A.set(mo, ["Vertical Blocks"], null, bExpr + "\nMath.min(Math.max(1, Math.round(b * thisComp.height / thisComp.width)), 4000);");
        // Mosaic tops out at 4000 blocks: on wider comps (and whenever nothing is
        // pixelated) switch the adjustment layer off rather than leave soft pixels.
        A.expr(A.transform(t.layer, "ADBE Opacity"), bExpr + "\n(k <= 0 || b > 4000) ? 0 : 100;", "Pixelate On/Off");
        A.set(mo, ["Sharp Colors"], 1);
        return A.txFinish(comp, t, 0, "Pixelate");
    });

    // --------------------------------------------------------------- flash
    A.register("transition.flash", "Flash Blur", function (comp, params) {
        params.mode = "inout";
        var u = A.unit(comp);
        var t = A.txSetup(comp, params, "Flash Blur", true);
        var C = A.PREFIX + "Flash Blur | ";
        var bl = A.slider(t.layer, C + "Blur", A.num(params.blur, 60, 0, 5000) * u);
        var fl = A.slider(t.layer, C + "Flash %", A.num(params.flash, 85, 0, 100));
        var gb = A.addEffect(t.layer, "ADBE Gaussian Blur 2", C + "Blur Pass");
        A.set(gb, ["ADBE Gaussian Blur 2-0001", "Blurriness"], null,
            "var D = Math.max(" + A.fxRef(t.dur) + ", 0.01);\nvar x = (time - inPoint) / D;\n" + A.fxRef(bl) + " * Math.exp(-Math.pow((x - 0.5) / 0.25, 2));");
        A.set(gb, ["ADBE Gaussian Blur 2-0003", "Repeat Edge Pixels"], 1);
        var flash = A.addSolidLayer(comp, A.PREFIX + "Flash Blur Light", A.color(params.color, "#FFF4E0"), false);
        flash.blendingMode = BlendingMode.ADD;
        flash.moveBefore(t.layer);
        flash.startTime = t.layer.startTime;
        flash.inPoint = t.layer.inPoint;
        A.created(flash);
        var Z = t.layer.name;
        A.expr(A.transform(flash, "ADBE Opacity"), [
            "var D = Math.max(" + A.layerFxRef(Z, t.dur) + ", 0.01);",
            "var x = (time - inPoint) / D;",
            A.layerFxRef(Z, fl) + " * Math.exp(-Math.pow((x - 0.5) / 0.14, 2));"
        ].join("\n"), "Flash Opacity");
        var res = A.txFinish(comp, t, 0, "Flash Blur");
        flash.outPoint = t.layer.outPoint;
        return res;
    });
}(AURA));
