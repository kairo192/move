/*
 * Aura FX — shape element library for social / viral edits: hand-drawn
 * annotations, focus frame, location pin, progress bar, cursor click,
 * heart pop, sparkles, confetti and a flowing squiggle.
 */
(function (A) {
    var CAP_ROUND = 2;
    var JOIN_ROUND = 2;

    /** Deterministic PRNG so layouts are reproducible from a seed. */
    A.rng = function (seed) {
        var s = Math.floor(Math.abs(seed) * 9301 + 49297) % 233280;
        return function () {
            s = (s * 9301 + 49297) % 233280;
            return s / 233280;
        };
    };

    function rot(v, deg) {
        var a = deg * Math.PI / 180;
        return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];
    }

    function drawExpr(durRef, delayRef, startFrac, lenFrac) {
        return [
            A.JS_IO,
            "var DUR = Math.max(" + durRef + ", 0.01);",
            "var x = (time - inPoint - " + delayRef + " - DUR * " + startFrac + ") / (DUR * " + lenFrac + ");",
            "aIO(x) * 100;"
        ].join("\n");
    }

    function boil(layer, u) {
        var td = A.addEffect(layer, "ADBE Turbulent Displace", A.PREFIX + "Wobble");
        A.set(td, ["Amount"], 2.5);
        A.set(td, ["Size"], Math.max(1, 22 * u));
        A.set(td, ["Evolution"], null, "posterizeTime(8);\nrandom(0, 3600);");
    }

    /** Smooth open/closed curve through points (Catmull-Rom → Bezier tangents). */
    function smoothPath(pts, closed) {
        var ins = [];
        var outs = [];
        var n = pts.length;
        for (var i = 0; i < n; i++) {
            var prev = pts[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)];
            var next = pts[closed ? (i + 1) % n : Math.min(i + 1, n - 1)];
            var tx = (next[0] - prev[0]) / 6;
            var ty = (next[1] - prev[1]) / 6;
            ins.push([-tx, -ty]);
            outs.push([tx, ty]);
        }
        return { vertices: pts, ins: ins, outs: outs, closed: !!closed };
    }
    A.smoothPath = smoothPath;

    // ---------------------------------------------------------- annotations
    A.register("shape.annotate", "Annotation", function (comp, params) {
        var u = A.unit(comp);
        var kind = A.oneOf(params.kind, ["arrow", "circle", "underline", "strike"], "arrow");
        var names = { arrow: "Sketch Arrow", circle: "Circle Scribble", underline: "Swoosh Underline", strike: "Scribble Out" };
        var S = A.num(params.size, 360, 1, 20000) * u;
        var SW = A.num(params.strokeWidth, 14, 0.1, 1000) * u;
        var col = A.color(params.color, "#FF375F");
        var layer = A.newShapeRig(comp, params, names[kind]);
        var C = A.PREFIX + names[kind] + " | ";
        var dur = A.fxRef(A.slider(layer, C + "Draw Time", A.num(params.duration, 0.7, 0.01, 600)));
        var delay = A.fxRef(A.slider(layer, C + "Delay", A.num(params.delay, 0, 0, 3600)));
        var stroke = { color: col, width: SW, cap: CAP_ROUND, join: JOIN_ROUND };
        var i;
        var pts = [];

        if (kind === "arrow") {
            var up = A.oneOf(params.bend, ["up", "down"], "up") === "up";
            var p0 = [-S / 2, S * 0.18];
            var p1 = [S / 2, -S * 0.1];
            var o0 = up ? [S * 0.25, -S * 0.5] : [S * 0.25, S * 0.35];
            var i1 = up ? [-S * 0.35, -S * 0.15] : [-S * 0.35, S * 0.3];
            var len = Math.sqrt(i1[0] * i1[0] + i1[1] * i1[1]);
            var back = [i1[0] / len * S * 0.17, i1[1] / len * S * 0.17];
            var h1 = rot(back, 28);
            var h2 = rot(back, -28);
            A.shapeGroup(layer, {
                name: "Head",
                paths: [{ vertices: [[p1[0] + h1[0], p1[1] + h1[1]], p1, [p1[0] + h2[0], p1[1] + h2[1]]], closed: false }],
                trim: { start: 0, end: 0, endExpr: drawExpr(dur, delay, 0.8, 0.35) },
                stroke: stroke
            });
            A.shapeGroup(layer, {
                name: "Shaft",
                paths: [{ vertices: [p0, p1], ins: [[0, 0], i1], outs: [o0, [0, 0]], closed: false }],
                trim: { start: 0, end: 0, endExpr: drawExpr(dur, delay, 0, 0.85) },
                stroke: stroke
            });
        } else if (kind === "circle") {
            var n = 16;
            for (i = 0; i <= n; i++) {
                var a = (-200 + 420 * i / n) * Math.PI / 180;
                var k = 1 + 0.05 * Math.sin(3 * a + 1) + 0.07 * i / n;
                pts.push([S / 2 * k * Math.cos(a), S * 0.36 * k * Math.sin(a)]);
            }
            A.shapeGroup(layer, {
                name: "Loop",
                paths: [smoothPath(pts, false)],
                trim: { start: 0, end: 0, endExpr: drawExpr(dur, delay, 0, 1) },
                stroke: stroke,
                transform: { rotation: -8 }
            });
        } else if (kind === "underline") {
            var line = function (len2, dy, amp) {
                var p = [];
                for (var j = 0; j <= 6; j++) {
                    p.push([-len2 / 2 + len2 * j / 6, dy + amp * Math.sin(j * 1.35) - S * 0.02 * j / 6]);
                }
                return smoothPath(p, false);
            };
            A.shapeGroup(layer, {
                name: "Swoosh 2",
                paths: [line(S * 0.72, SW * 1.9, S * 0.018)],
                trim: { start: 0, end: 0, endExpr: drawExpr(dur, delay, 0.45, 0.6) },
                stroke: { color: col, width: SW * 0.75, cap: CAP_ROUND, join: JOIN_ROUND }
            });
            A.shapeGroup(layer, {
                name: "Swoosh",
                paths: [line(S, 0, S * 0.03)],
                trim: { start: 0, end: 0, endExpr: drawExpr(dur, delay, 0, 0.6) },
                stroke: stroke
            });
        } else {
            var r = A.rng(5);
            for (i = 0; i <= 8; i++) {
                pts.push([-S / 2 + S * i / 8 + (r() - 0.5) * S * 0.04, (i % 2 ? 1 : -1) * S * (0.1 + r() * 0.05)]);
            }
            A.shapeGroup(layer, {
                name: "Scribble",
                paths: [{ vertices: pts, closed: false }],
                trim: { start: 0, end: 0, endExpr: drawExpr(dur, delay, 0, 1) },
                stroke: stroke,
                transform: { rotation: -4 }
            });
        }
        if (A.bool(params.boil, true)) { boil(layer, u); }
        return { message: names[kind] + " created" };
    });

    // ---------------------------------------------------------- focus frame
    A.register("shape.focus", "Focus Frame", function (comp, params) {
        var u = A.unit(comp);
        var W = A.num(params.width, 720, 1, 20000) * u;
        var H = A.num(params.height, 460, 1, 20000) * u;
        var c = Math.min(A.num(params.corner, 70, 1, 10000) * u, W / 2, H / 2);
        var SW = A.num(params.strokeWidth, 8, 0.1, 500) * u;
        var col = A.color(params.color, "#FFFFFF");
        var layer = A.newShapeRig(comp, params, "Focus Frame");
        var n = A.springControls(layer, "Focus Frame", params, false);
        var h = A.motionHeader(n);
        var x = W / 2;
        var y = H / 2;
        if (A.bool(params.rec, true)) {
            A.shapeGroup(layer, {
                name: "REC Dot",
                ellipse: { size: [SW * 2.6, SW * 2.6], position: [-x + c * 0.55, -y + c * 0.55] },
                fill: { color: A.color("#FF3B30") },
                transform: { opacityExpr: h + "\n(Math.floor((time - inPoint) * 1.6) % 2 === 0 ? 100 : 25) * aFade(0.2, 0.2);" }
            });
        }
        if (A.bool(params.crosshair, true)) {
            var ch = c * 0.35;
            A.shapeGroup(layer, {
                name: "Crosshair",
                paths: [
                    { vertices: [[-ch, 0], [ch, 0]], closed: false },
                    { vertices: [[0, -ch], [0, ch]], closed: false }
                ],
                stroke: { color: col, width: SW * 0.5, cap: CAP_ROUND },
                transform: { opacityExpr: h + "\naFade(0.25, 0.25) * 70;" }
            });
        }
        A.shapeGroup(layer, {
            name: "Brackets",
            paths: [
                { vertices: [[-x, -y + c], [-x, -y], [-x + c, -y]], closed: false },
                { vertices: [[x - c, -y], [x, -y], [x, -y + c]], closed: false },
                { vertices: [[x, y - c], [x, y], [x - c, y]], closed: false },
                { vertices: [[-x + c, y], [-x, y], [-x, y - c]], closed: false }
            ],
            stroke: { color: col, width: SW, cap: CAP_ROUND, join: JOIN_ROUND },
            transform: {
                scaleExpr: h + "\nvar s = 100 + 25 * (1 - aMotion(0)) + 1.2 * Math.sin((time - inPoint) * 2.2);\n[s, s];",
                opacityExpr: h + "\naFade(0, 0.12) * 100;"
            }
        });
        return { message: "Focus Frame created" };
    });

    // ------------------------------------------------------------------ pin
    A.register("shape.pin", "Location Pin", function (comp, params) {
        var u = A.unit(comp);
        var r = A.num(params.size, 120, 1, 20000) * u / 2;
        var layer = A.newShapeRig(comp, params, "Location Pin");
        var C = A.PREFIX + "Location Pin | ";
        var dur = A.fxRef(A.slider(layer, C + "Drop Time", A.num(params.duration, 0.9, 0.01, 600)));
        var delay = A.fxRef(A.slider(layer, C + "Delay", A.num(params.delay, 0, 0, 3600)));
        var hgt = A.fxRef(A.slider(layer, C + "Drop Height", A.num(params.height, 420, 0, 100000) * u));
        var head = [
            A.JS_EASE.bounce,
            "var DUR = Math.max(" + dur + ", 0.01);",
            "var t = time - inPoint - " + delay + ";",
            "var p = aEase(t / DUR);",
            "var lift = " + hgt + " * (1 - p);"
        ].join("\n");
        var cy = -1.7 * r; // head centre: tip sits at the layer origin
        A.shapeGroup(layer, {
            name: "Hole",
            ellipse: { size: [r * 0.75, r * 0.75], position: [0, cy] },
            fill: { color: A.color(params.dot, "#FFFFFF") }
        });
        A.shapeGroup(layer, {
            name: "Pin",
            paths: [{
                vertices: [[0, 0], [-r, cy], [0, cy - r], [r, cy]],
                ins: [[0.35 * r, -0.5 * r], [0, 0.6 * r], [-0.55 * r, 0], [0, -0.55 * r]],
                outs: [[-0.35 * r, -0.5 * r], [0, -0.55 * r], [0.55 * r, 0], [0, 0.6 * r]],
                closed: true
            }],
            fill: { color: A.color(params.color, "#FF375F") }
        });
        A.shapeGroup(layer, {
            name: "Ripple",
            ellipse: { size: [r * 2, r * 0.7] },
            stroke: { color: A.color(params.color, "#FF375F"), width: Math.max(1, r * 0.06) },
            transform: {
                positionExpr: head + "\n[0, lift];",
                scaleExpr: head + "\nvar q = (t - DUR * 0.4) / 1.4; q = q - Math.floor(q);\nvar s = t < DUR * 0.4 ? 0 : 30 + 220 * q;\n[s, s];",
                opacityExpr: head + "\nvar q = (t - DUR * 0.4) / 1.4; q = q - Math.floor(q);\nt < DUR * 0.4 ? 0 : (1 - q) * 80;"
            }
        });
        A.shapeGroup(layer, {
            name: "Shadow",
            ellipse: { size: [r * 1.4, r * 0.4] },
            fill: { color: [0, 0, 0, 1] },
            transform: {
                positionExpr: head + "\n[0, lift];",
                scaleExpr: head + "\nvar s = 30 + 70 * p;\n[s, s];",
                opacityExpr: head + "\nt < 0 ? 0 : 35 * p;"
            }
        });
        var c = A.center(comp);
        A.transform(layer, "ADBE Position").setValue([c[0], c[1] + r]);
        A.expr(A.transform(layer, "ADBE Position"), head + "\n[value[0], value[1] - lift];", "Pin Drop");
        A.expr(A.transform(layer, "ADBE Scale"), head + "\nvar tt = t - DUR * 0.364;\nvar q = tt > 0 ? 0.22 * Math.exp(-tt * 8) * Math.cos(tt * 25) : 0;\n[100 * (1 + q), 100 * (1 - q)];", "Pin Squash");
        A.expr(A.transform(layer, "ADBE Opacity"), head + "\nt < 0 ? 0 : 100;", "Pin Opacity");
        return { message: "Location Pin created" };
    });

    // ------------------------------------------------------------- progress
    A.register("shape.progress", "Progress Bar", function (comp, params) {
        var u = A.unit(comp);
        var W = A.num(params.width, 900, 1, 20000) * u;
        var H = A.num(params.height, 16, 0.5, 2000) * u;
        var col = A.color(params.color, "#FF375F");
        var layer = A.newShapeRig(comp, params, "Progress Bar");
        var C = A.PREFIX + "Progress Bar | ";
        var dur = A.fxRef(A.slider(layer, C + "Duration", A.num(params.duration, 3, 0.01, 36000)));
        var delay = A.fxRef(A.slider(layer, C + "Delay", A.num(params.delay, 0, 0, 3600)));
        var target = A.fxRef(A.slider(layer, C + "Fill To %", A.num(params.target, 100, 0, 100)));
        var kind = A.oneOf(params.easing, ["linear", "inout", "expo"], "inout");
        var easeFn = kind === "expo" ? A.JS_EASE.expo : kind === "inout"
            ? "function aEase(x) { x = Math.min(Math.max(x, 0), 1); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }"
            : "function aEase(x) { return Math.min(Math.max(x, 0), 1); }";
        var head = [
            easeFn,
            "var p = " + target + " / 100 * aEase((time - inPoint - " + delay + ") / Math.max(" + dur + ", 0.01));",
            "var w = " + W + " * p;"
        ].join("\n");
        if (A.bool(params.knob, true)) {
            A.shapeGroup(layer, {
                name: "Knob",
                ellipse: { size: [H * 2.2, H * 2.2] },
                fill: { color: [1, 1, 1, 1] },
                transform: {
                    positionExpr: head + "\n[" + (-W / 2) + " + w, 0];",
                    scaleExpr: head + "\nvar s = 100 * Math.min(Math.max((time - inPoint - " + delay + ") / 0.25, 0), 1);\n[s, s];"
                }
            });
        }
        A.shapeGroup(layer, {
            name: "Fill",
            rect: {
                size: [H, H],
                sizeExpr: head + "\n[Math.max(w, 0.01), " + H + "];",
                positionExpr: head + "\n[" + (-W / 2) + " + w / 2, 0];",
                roundness: H / 2
            },
            fill: { color: col }
        });
        A.shapeGroup(layer, {
            name: "Track",
            rect: { size: [W, H], roundness: H / 2 },
            fill: { color: A.color(params.track, "#3A3A40") }
        });
        return { message: "Progress Bar created" };
    });

    // --------------------------------------------------------------- cursor
    A.register("shape.cursor", "Cursor Click", function (comp, params) {
        var u = A.unit(comp);
        var S = A.num(params.size, 70, 1, 5000) * u;
        var layer = A.newShapeRig(comp, params, "Cursor Click");
        var C = A.PREFIX + "Cursor Click | ";
        var mt = A.fxRef(A.slider(layer, C + "Move Time", A.num(params.moveTime, 0.9, 0.01, 600)));
        var delay = A.fxRef(A.slider(layer, C + "Delay", A.num(params.delay, 0, 0, 3600)));
        var travel = A.fxRef(A.slider(layer, C + "Travel", A.num(params.travel, 360, 0, 100000) * u));
        var loop = A.fxRef(A.checkbox(layer, C + "Loop", A.bool(params.loop, true)));
        var head = [
            A.JS_IO,
            "var MT = Math.max(" + mt + ", 0.01);",
            "var t = time - inPoint - " + delay + ";",
            "var cyc = MT + 1.5;",
            "if (" + loop + " > 0 && t > 0) { t = t - Math.floor(t / cyc) * cyc; }",
            "var m = aIO(t / MT);",
            "var ct = t - MT;"
        ].join("\n");
        var cursor = [[0, 0], [0, 1], [0.26, 0.76], [0.44, 1.12], [0.58, 1.05], [0.41, 0.7], [0.75, 0.7]];
        A.shapeGroup(layer, {
            name: "Pointer",
            paths: [{ vertices: A.mapPoints(cursor, S), closed: true }],
            stroke: { color: [0, 0, 0, 1], width: S * 0.05, join: JOIN_ROUND },
            fill: { color: A.color(params.color, "#FFFFFF") },
            transform: {
                scaleExpr: head + "\nvar press = ct > 0 ? Math.exp(-Math.pow((ct - 0.08) / 0.07, 2)) : 0;\nvar s = 100 - 14 * press;\n[s, s];"
            }
        });
        A.shapeGroup(layer, {
            name: "Ripple",
            ellipse: { size: [S, S] },
            stroke: { color: A.color(params.ripple, "#0A84FF"), width: S * 0.08 },
            fill: { color: A.color(params.ripple, "#0A84FF"), opacity: 25 },
            transform: {
                scaleExpr: head + "\nvar q = Math.min(Math.max(ct / 0.55, 0), 1);\nvar s = ct > 0 ? 20 + 260 * (1 - Math.pow(1 - q, 3)) : 0;\n[s, s];",
                opacityExpr: head + "\nvar q = Math.min(Math.max(ct / 0.55, 0), 1);\nct > 0 ? 100 * (1 - q) : 0;"
            }
        });
        A.expr(A.transform(layer, "ADBE Position"), head + "\nvar TR = " + travel + ";\nvar a = 1 - m;\n[value[0] + TR * 0.8 * a, value[1] + TR * 0.5 * a - TR * 0.25 * Math.sin(Math.PI * m)];", "Cursor Path");
        A.softShadow(layer, "Cursor Click", u, 30);
        return { message: "Cursor Click created" };
    });

    // ---------------------------------------------------------------- heart
    A.register("shape.heart", "Heart Pop", function (comp, params) {
        var u = A.unit(comp);
        var S = A.num(params.size, 200, 1, 20000) * u;
        var layer = A.newShapeRig(comp, params, "Heart Pop");
        var n = A.springControls(layer, "Heart Pop", params, false);
        var h = A.motionHeader(n) + "\nvar T = time - inPoint - DELAY;";
        var accent = A.color(params.accent, "#FFD60A");
        A.shapeGroup(layer, {
            name: "Heart",
            paths: [{ vertices: A.mapPoints(A.HEART.v, S / 2), ins: A.mapPoints(A.HEART.i, S / 2), outs: A.mapPoints(A.HEART.o, S / 2), closed: true }],
            fill: { color: A.color(params.color, "#FF375F") },
            transform: { scaleExpr: h + "\nvar s = 100 * Math.max(aMotion(0.05), 0);\n[s, s];" }
        });
        A.shapeGroup(layer, {
            name: "Ring",
            ellipse: { size: [S, S] },
            stroke: { color: accent, width: S * 0.08, widthExpr: h + "\nvar q = Math.min(Math.max(T / 0.45, 0), 1);\n" + (S * 0.08) + " * (1 - q);" },
            transform: {
                scaleExpr: h + "\nvar q = Math.min(Math.max(T / 0.45, 0), 1);\nvar s = T < 0 ? 0 : 60 + 100 * (1 - Math.pow(1 - q, 3));\n[s, s];",
                opacityExpr: h + "\nT < 0 || T > 0.45 ? 0 : 100;"
            }
        });
        A.shapeGroup(layer, {
            name: "Dots",
            ellipse: {
                size: [S * 0.09, S * 0.09],
                sizeExpr: h + "\nvar q = Math.min(Math.max((T - 0.08) / 0.5, 0), 1);\nvar d = T < 0.08 ? 0 : " + (S * 0.09) + " * (1 - q);\n[d, d];",
                position: [S * 0.55, 0],
                positionExpr: h + "\nvar q = Math.min(Math.max((T - 0.08) / 0.5, 0), 1);\n[" + (S * 0.55) + " + " + (S * 0.5) + " * (1 - Math.pow(1 - q, 3)), 0];"
            },
            fill: { color: accent },
            repeater: { copies: 7, position: [0, 0], rotation: 360 / 7 }
        });
        return { message: "Heart Pop created" };
    });

    // ------------------------------------------------------------- sparkles
    var SPARKLE = {
        v: [[0, -1], [1, 0], [0, 1], [-1, 0]],
        i: [[0, 0.62], [-0.62, 0], [0, -0.62], [0.62, 0]],
        o: [[0, 0.62], [-0.62, 0], [0, -0.62], [0.62, 0]]
    };
    A.register("shape.sparkles", "Sparkles", function (comp, params) {
        var u = A.unit(comp);
        var count = A.int(params.count, 9, 1, 200);
        var area = A.num(params.area, 900, 1, 40000) * u;
        var size = A.num(params.size, 60, 0.5, 5000) * u;
        var r = A.rng(A.int(params.seed, 7, 1, 100000));
        var layer = A.newShapeRig(comp, params, "Sparkles");
        var spd = A.fxRef(A.slider(layer, A.PREFIX + "Sparkles | Twinkle Speed", A.num(params.speed, 0.8, 0, 100)));
        var col = A.color(params.color, "#FFFFFF");
        var acc = A.color(params.accent, "#FFE08A");
        for (var i = 0; i < count; i++) {
            var s = size * (0.45 + r() * 0.55) / 2;
            var ph = Math.round(r() * 1000) / 1000;
            A.shapeGroup(layer, {
                name: "Sparkle " + (i + 1),
                paths: [{ vertices: A.mapPoints(SPARKLE.v, s), ins: A.mapPoints(SPARKLE.i, s), outs: A.mapPoints(SPARKLE.o, s), closed: true }],
                fill: { color: i % 3 === 1 ? acc : col },
                transform: {
                    position: [(r() - 0.5) * area, (r() - 0.5) * area * 0.6],
                    scaleExpr: "var k = Math.pow(Math.max(0, Math.sin(2 * Math.PI * ((time - inPoint) * " + spd + " + " + ph + "))), 2);\nvar s = 100 * k;\n[s, s];",
                    rotationExpr: "(time - inPoint) * 25 + " + Math.round(ph * 90) + ";"
                }
            });
        }
        return { message: count + " Sparkles created" };
    });

    // ------------------------------------------------------------- confetti
    A.register("shape.confetti", "Confetti", function (comp, params) {
        var u = A.unit(comp);
        var rain = A.oneOf(params.mode, ["burst", "rain"], "burst") === "rain";
        var count = A.int(params.count, 40, 1, 500);
        var PS = A.num(params.size, 26, 0.5, 2000) * u;
        var r = A.rng(A.int(params.seed, 3, 1, 100000));
        var layer = A.newShapeRig(comp, params, rain ? "Confetti Rain" : "Confetti Burst");
        var C = A.PREFIX + (rain ? "Confetti Rain" : "Confetti Burst") + " | ";
        var pow = A.fxRef(A.slider(layer, C + (rain ? "Fall Speed %" : "Power %"), A.num(params.power, 100, 1, 1000)));
        var delay = A.fxRef(A.slider(layer, C + "Delay", A.num(params.delay, 0, 0, 3600)));
        var colors = [A.color(params.color1, "#FF375F"), A.color(params.color2, "#FFD60A"), A.color(params.color3, "#22D3EE"), A.color(params.color4, "#7C5CFF")];
        var W = comp.width;
        var H = comp.height;
        for (var i = 0; i < count; i++) {
            var w = PS * (0.6 + r() * 0.6);
            var spin = Math.round((r() - 0.5) * 1440);
            var flut = Math.round((4 + r() * 8) * 100) / 100;
            var ph = Math.round(r() * 628) / 100;
            var motion;
            if (rain) {
                var x0 = Math.round((r() - 0.5) * W);
                var y0 = Math.round(-H / 2 - 60 - r() * H);
                var vy = Math.round(H * (0.22 + r() * 0.22));
                motion = [
                    "var t = Math.max(time - inPoint - " + delay + ", 0);",
                    "var P = " + pow + " / 100;",
                    "var span = " + (H + 240) + ";",
                    "var EDGE = " + (H / 2 + 120) + ";",
                    "var y = " + y0 + " + " + vy + " * P * t;",
                    "if (y > EDGE) { y = y - EDGE; y = y - Math.floor(y / span) * span - EDGE; }",
                    "[" + x0 + " + " + (40 * u) + " * Math.sin(t * " + (flut / 3) + " + " + ph + "), y];"
                ].join("\n");
            } else {
                var ang = (-90 + (r() - 0.5) * 70) * Math.PI / 180;
                var v = H * (1.3 + r() * 0.8);
                var vx = Math.round(Math.cos(ang) * v);
                var vy2 = Math.round(Math.sin(ang) * v);
                motion = [
                    "var t = time - inPoint - " + delay + ";",
                    "var P = " + pow + " / 100;",
                    "var tt = Math.max(t, 0);",
                    "[" + vx + " * P * tt * Math.exp(-tt * 0.6), " + (H / 2 + 40) + " + " + vy2 + " * P * tt + 0.5 * " + (H * 2.4) + " * tt * tt];"
                ].join("\n");
            }
            A.shapeGroup(layer, {
                name: "Piece " + (i + 1),
                rect: { size: [w, w * 0.5], roundness: 2 * u },
                fill: { color: colors[i % 4] },
                transform: {
                    positionExpr: motion,
                    rotationExpr: "(time - inPoint) * " + spin + ";",
                    scaleExpr: "[100 * Math.cos((time - inPoint) * " + flut + " + " + ph + "), 100];",
                    opacityExpr: "time - inPoint - " + delay + " < 0 ? 0 : 100;"
                }
            });
        }
        return { message: (rain ? "Confetti Rain" : "Confetti Burst") + " created (" + count + " pieces)" };
    });

    // ------------------------------------------------------------- squiggle
    A.register("shape.squiggle", "Squiggle Line", function (comp, params) {
        var u = A.unit(comp);
        var layer = A.newShapeRig(comp, params, "Squiggle Line");
        var C = A.PREFIX + "Squiggle Line | ";
        var len = A.fxRef(A.slider(layer, C + "Length", A.num(params.length, 700, 1, 100000) * u));
        var amp = A.fxRef(A.slider(layer, C + "Wave Height", A.num(params.amplitude, 40, 0, 100000) * u));
        var waves = A.fxRef(A.slider(layer, C + "Waves", A.num(params.waves, 4, 0, 1000)));
        var spd = A.fxRef(A.slider(layer, C + "Flow Speed", A.num(params.speed, 0.6, -100, 100)));
        var dur = A.fxRef(A.slider(layer, C + "Draw Time", A.num(params.duration, 0.8, 0.01, 600)));
        A.shapeGroup(layer, {
            name: "Squiggle",
            paths: [{
                expr: [
                    "var L = " + len + "; var AMP = " + amp + "; var K = " + waves + ";",
                    "var ph = (time - inPoint) * " + spd + " * 2 * Math.PI;",
                    "var N = 48; var pts = []; var tz = [];",
                    "for (var i = 0; i <= N; i++) {",
                    "  var x = -L / 2 + L * i / N;",
                    "  pts.push([x, AMP * Math.sin(2 * Math.PI * K * i / N - ph)]); tz.push([0, 0]);",
                    "}",
                    "createPath(pts, tz, tz, false);"
                ].join("\n")
            }],
            trim: { start: 0, end: 0, endExpr: drawExpr(dur, "0", 0, 1) },
            stroke: { color: A.color(params.color, "#22D3EE"), width: A.num(params.strokeWidth, 14, 0.1, 1000) * u, cap: CAP_ROUND, join: JOIN_ROUND }
        });
        return { message: "Squiggle Line created" };
    });
}(AURA));
