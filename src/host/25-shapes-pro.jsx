/*
 * Aura FX — advanced shapes: liquid blob, spark burst, comet spinner,
 * success check, equalizer and typing bubble.
 */
(function (A) {
    var CAP_ROUND = 2;
    var JOIN_ROUND = 2;

    function mixColor(a, b, k) {
        return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, 1];
    }

    // ---------------------------------------------------------------- blob
    A.register("shape.blob", "Liquid Blob", function (comp, params) {
        var u = A.unit(comp);
        var R = A.num(params.radius, 260, 1, 20000) * u;
        var N = A.int(params.points, 8, 3, 32);
        var layer = A.newShapeRig(comp, params, "Liquid Blob");
        var n = A.springControls(layer, "Liquid Blob", params, false);
        var rad = A.slider(layer, A.PREFIX + "Liquid Blob | Radius", R);
        var wob = A.slider(layer, A.PREFIX + "Liquid Blob | Wobble %", A.num(params.wobble, 18, 0, 200));
        var spd = A.slider(layer, A.PREFIX + "Liquid Blob | Morph Speed", A.num(params.speed, 0.6, 0, 100));
        var colorA = A.color(params.colorA, "#22D3EE");
        A.shapeGroup(layer, {
            name: "Blob",
            paths: [{
                expr: [
                    A.motionHeader(n),
                    "var R = " + A.fxRef(rad) + " * Math.max(aMotion(0), 0);",
                    "var WB = " + A.fxRef(wob) + " / 100;",
                    "var t = (time - inPoint) * " + A.fxRef(spd) + ";",
                    "var N = " + N + ";",
                    "var k = 4 / 3 * Math.tan(Math.PI / (2 * N));",
                    "var pts = []; var ins = []; var outs = [];",
                    "for (var i = 0; i < N; i++) {",
                    "  var a = i / N * 2 * Math.PI;",
                    "  var w = Math.sin(a * 2 + t * 1.7 + i * 0.9) * 0.5 + Math.sin(a * 3 - t * 1.3 + i * 2.1) * 0.35 + Math.sin(t * 0.9 + i * 1.3) * 0.15;",
                    "  var r = Math.max(R * (1 + WB * w), 0);",
                    "  var c = Math.cos(a); var s = Math.sin(a);",
                    "  pts.push([c * r, s * r]);",
                    "  ins.push([s * r * k, -c * r * k]);",
                    "  outs.push([-s * r * k, c * r * k]);",
                    "}",
                    "createPath(pts, ins, outs, true);"
                ].join("\n")
            }],
            fill: { color: colorA }
        });
        var ramp = A.addEffect(layer, "ADBE Ramp", A.PREFIX + "Liquid Blob | Gradient");
        A.set(ramp, ["ADBE Ramp-0001", "Start of Ramp"], [-R, -R]);
        A.set(ramp, ["ADBE Ramp-0002", "Start Color"], colorA);
        A.set(ramp, ["ADBE Ramp-0003", "End of Ramp"], [R, R]);
        A.set(ramp, ["ADBE Ramp-0004", "End Color"], A.color(params.colorB, "#8B5CF6"));
        A.softShadow(layer, "Liquid Blob", u, 35);
        return { message: "Liquid Blob created" };
    });

    // --------------------------------------------------------------- burst
    A.register("shape.burst", "Spark Burst", function (comp, params) {
        var u = A.unit(comp);
        var rays = A.int(params.rays, 10, 1, 360);
        var R0 = A.num(params.inner, 70, 0, 20000) * u;
        var R1 = Math.max(R0 + 1, A.num(params.outer, 210, 1, 20000) * u);
        var SW = A.num(params.strokeWidth, 12, 0.1, 1000) * u;
        var layer = A.newShapeRig(comp, params, "Spark Burst");
        var C = A.PREFIX + "Spark Burst | ";
        var dur = A.slider(layer, C + "Duration", A.num(params.duration, 0.8, 0.01, 600));
        var delay = A.slider(layer, C + "Delay", A.num(params.delay, 0, 0, 3600));
        var loop = A.checkbox(layer, C + "Loop", A.bool(params.loop, true));
        var per = A.slider(layer, C + "Loop Every", A.num(params.period, 1.6, 0.05, 3600));
        var head = [
            A.JS_EASE.expo,
            "var DUR = Math.max(" + A.fxRef(dur) + ", 0.01);",
            "var PER = Math.max(" + A.fxRef(per) + ", 0.05);",
            "var t = time - inPoint - " + A.fxRef(delay) + ";",
            "if (" + A.fxRef(loop) + " > 0 && t > 0) { t = t - Math.floor(t / PER) * PER; }",
            "var x = t / DUR;"
        ].join("\n");
        A.shapeGroup(layer, {
            name: "Rays",
            paths: [{ vertices: [[R0, 0], [R1, 0]], closed: false }],
            trim: {
                start: 0,
                startExpr: head + "\nt < 0 ? 0 : aEase((x - 0.22) / 0.78) * 100;",
                end: 0,
                endExpr: head + "\nt < 0 ? 0 : aEase(x / 0.55) * 100;"
            },
            stroke: { color: A.color(params.color, "#FFD60A"), width: SW, cap: CAP_ROUND },
            repeater: { copies: rays, position: [0, 0], rotation: 360 / rays }
        });
        var SZ = SW * 1.6;
        A.shapeGroup(layer, {
            name: "Sparks",
            ellipse: {
                size: [SZ, SZ],
                sizeExpr: head + "\nvar d = " + SZ + " * (1 - aEase(x));\nt < 0 ? [0, 0] : [d, d];",
                position: [R0, 0],
                positionExpr: head + "\nvar r = " + R0 + " + (" + (R1 - R0) + ") * 1.15 * aEase(x);\n[r, 0];"
            },
            fill: { color: A.color(params.sparkColor, "#FF5F8F") },
            repeater: { copies: rays, position: [0, 0], rotation: 360 / rays },
            transform: { rotation: 180 / rays }
        });
        return { message: "Spark Burst created" };
    });

    // --------------------------------------------------------------- orbit
    A.register("shape.orbit", "Comet Spinner", function (comp, params) {
        var u = A.unit(comp);
        var R = A.num(params.radius, 90, 0, 20000) * u;
        var D = A.num(params.dot, 26, 0.1, 5000) * u;
        var trail = A.int(params.trail, 14, 1, 200);
        var layer = A.newShapeRig(comp, params, "Comet Spinner");
        var spd = A.slider(layer, A.PREFIX + "Comet Spinner | Laps per Second", A.num(params.speed, 0.8, 0, 60));
        var eased = A.checkbox(layer, A.PREFIX + "Comet Spinner | Eased Laps", A.bool(params.eased, true));
        A.shapeGroup(layer, {
            name: "Comet",
            ellipse: { size: [D, D], position: [R, 0] },
            fill: { color: A.color(params.color, "#FFFFFF") },
            repeater: {
                copies: trail,
                position: [0, 0],
                rotation: -160 / trail,
                scale: [94, 94],
                startOpacity: 100,
                endOpacity: 0
            }
        });
        A.expr(A.transform(layer, "ADBE Rotate Z"), [
            A.JS_IO,
            "var c = (time - inPoint) * " + A.fxRef(spd) + ";",
            "var n = Math.floor(c);",
            "var f = c - n;",
            "(n + (" + A.fxRef(eased) + " > 0 ? aIO(f) : f)) * 360;"
        ].join("\n"), "Spinner Rotation");
        return { message: "Comet Spinner created" };
    });

    // --------------------------------------------------------------- check
    A.register("shape.check", "Success Check", function (comp, params) {
        var u = A.unit(comp);
        var S = A.num(params.size, 260, 1, 20000) * u;
        var cross = A.oneOf(params.icon, ["check", "cross"], "check") === "cross";
        var color = A.color(params.color, cross ? "#FF453A" : "#30D158");
        var layer = A.newShapeRig(comp, params, cross ? "Error Cross" : "Success Check");
        var n = A.springControls(layer, cross ? "Error Cross" : "Success Check", params, false);
        var h = A.motionHeader(n) + "\n" + A.JS_EASE.expo + "\nvar T = time - inPoint - DELAY;";
        var paths = cross
            ? [
                { vertices: [[-0.17 * S, -0.17 * S], [0.17 * S, 0.17 * S]], closed: false },
                { vertices: [[0.17 * S, -0.17 * S], [-0.17 * S, 0.17 * S]], closed: false }
            ]
            : [{ vertices: [[-0.21 * S, 0.01 * S], [-0.06 * S, 0.16 * S], [0.23 * S, -0.15 * S]], closed: false }];
        A.shapeGroup(layer, {
            name: "Icon",
            paths: paths,
            trim: { start: 0, end: 0, endExpr: h + "\naEase((T - 0.45) / 0.45) * 100;" },
            stroke: { color: A.color(params.iconColor, "#FFFFFF"), width: S * 0.075, cap: CAP_ROUND, join: JOIN_ROUND }
        });
        A.shapeGroup(layer, {
            name: "Disc",
            ellipse: { size: [S, S] },
            fill: { color: color },
            transform: { scaleExpr: h + "\nvar s = 100 * Math.max(aMotion(0.25), 0);\n[s, s];" }
        });
        A.shapeGroup(layer, {
            name: "Ring",
            ellipse: { size: [S, S] },
            trim: { start: 0, end: 0, endExpr: h + "\naEase(T / 0.45) * 100;" },
            stroke: { color: color, width: S * 0.06, cap: CAP_ROUND }
        });
        A.expr(A.transform(layer, "ADBE Scale"), h + "\nvar b = 100 + 6 * Math.sin(Math.max(T - 0.25, 0) * 9) * Math.exp(-Math.max(T - 0.25, 0) * 5);\n[b, b];", "Scale");
        return { message: (cross ? "Error Cross" : "Success Check") + " created" };
    });

    // ----------------------------------------------------------- equalizer
    A.register("shape.equalizer", "Equalizer", function (comp, params) {
        var u = A.unit(comp);
        var N = A.int(params.bars, 9, 1, 200);
        var BW = A.num(params.barWidth, 22, 0.1, 2000) * u;
        var GAP = A.num(params.gap, 14, 0, 2000) * u;
        var HM = A.num(params.height, 240, 1, 20000) * u;
        var bottom = A.oneOf(params.align, ["center", "bottom"], "center") === "bottom";
        var cA = A.color(params.colorA, "#FF5F8F");
        var cB = A.color(params.colorB, "#7C5CFF");
        var layer = A.newShapeRig(comp, params, "Equalizer");
        var spd = A.slider(layer, A.PREFIX + "Equalizer | Energy", A.num(params.speed, 1, 0, 100));
        var hmax = A.slider(layer, A.PREFIX + "Equalizer | Max Height", HM);
        for (var i = 0; i < N; i++) {
            var x = (i - (N - 1) / 2) * (BW + GAP);
            var calc = [
                "var t = (time - inPoint) * " + A.fxRef(spd) + ";",
                "var v = 0.5 + 0.3 * Math.sin(t * 5.1 + " + (i * 1.7) + ") + 0.2 * Math.sin(t * 8.3 + " + (i * 0.6) + " + Math.sin(t * 1.3 + " + i + "));",
                "v = Math.min(Math.max(v, 0.08), 1);",
                "var intro = Math.min(Math.max((time - inPoint) / 0.4, 0), 1);",
                "var h = Math.max(" + BW + ", " + A.fxRef(hmax) + " * v * intro);"
            ].join("\n");
            A.shapeGroup(layer, {
                name: "Bar " + (i + 1),
                rect: {
                    size: [BW, BW],
                    sizeExpr: calc + "\n[" + BW + ", h];",
                    roundness: BW / 2,
                    positionExpr: calc + "\n[" + x + ", " + (bottom ? "-h / 2" : "0") + "];"
                },
                fill: { color: mixColor(cA, cB, N > 1 ? i / (N - 1) : 0) }
            });
        }
        return { message: "Equalizer created" };
    });

    // -------------------------------------------------------------- typing
    A.register("shape.typing", "Typing Bubble", function (comp, params) {
        var u = A.unit(comp);
        var BW = A.num(params.width, 180, 1, 20000) * u;
        var BH = BW * 0.52;
        var layer = A.newShapeRig(comp, params, "Typing Bubble");
        var n = A.springControls(layer, "Typing Bubble", params, false);
        var spd = A.slider(layer, A.PREFIX + "Typing Bubble | Pulse Speed", A.num(params.speed, 1.4, 0, 60));
        var bubble = A.color(params.bubble, "#E9E9EB");
        var dots = A.color(params.dots, "#8E8E93");
        for (var i = 0; i < 3; i++) {
            var k = "var k = 0.5 + 0.5 * Math.sin(2 * Math.PI * (time - inPoint) * " + A.fxRef(spd) + " - " + (i * 0.9) + ");";
            A.shapeGroup(layer, {
                name: "Dot " + (i + 1),
                ellipse: { size: [BH * 0.2, BH * 0.2] },
                fill: { color: dots },
                transform: {
                    positionExpr: k + "\n[" + ((i - 1) * BH * 0.34) + ", -" + (BH * 0.07) + " * k];",
                    opacityExpr: k + "\n35 + 65 * k;"
                }
            });
        }
        A.shapeGroup(layer, {
            name: "Tail Small",
            ellipse: { size: [BH * 0.14, BH * 0.14], position: [-BW / 2 - BH * 0.06, BH / 2 + BH * 0.08] },
            fill: { color: bubble }
        });
        A.shapeGroup(layer, {
            name: "Tail",
            ellipse: { size: [BH * 0.3, BH * 0.3], position: [-BW / 2 + BH * 0.16, BH / 2 - BH * 0.1] },
            fill: { color: bubble }
        });
        A.shapeGroup(layer, {
            name: "Bubble",
            rect: { size: [BW, BH], roundness: BH / 2 },
            fill: { color: bubble }
        });
        // Pop from the bottom-left corner like a chat app.
        var c = A.center(comp);
        A.transform(layer, "ADBE Anchor Point").setValue([-BW / 2, BH / 2]);
        A.transform(layer, "ADBE Position").setValue([c[0] - BW / 2, c[1] + BH / 2]);
        A.expr(A.transform(layer, "ADBE Scale"), A.motionHeader(n) + "\nvar s = 100 * Math.max(aMotion(0), 0);\n[s, s];", "Scale");
        return { message: "Typing Bubble created" };
    });
}(AURA));
