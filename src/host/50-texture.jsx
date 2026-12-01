/*
 * Aura FX — procedural textures (grain, paper, grunge, scanlines, boil,
 * vignette, light leaks). Everything is generated with native effects and
 * shape layers — no footage files to relink.
 *
 * Note: a few third-level effect parameters (Fractal Noise, Turbulent
 * Displace, Roughen Edges) are addressed by their English display names. On a
 * non-English AE install the rig is still created; any parameter that could
 * not be found is reported as a warning in the panel.
 */
(function (A) {
    var FN = "ADBE Fractal Noise";

    function overlaySolid(comp, params, name, color, mode, opacityPct) {
        var layer = A.addSolidLayer(comp, A.PREFIX + name, color, false);
        layer.blendingMode = mode;
        A.transform(layer, "ADBE Opacity").setValue(opacityPct);
        A.created(layer);
        return layer;
    }

    function fractal(layer, label, cfg) {
        var fx = A.addEffect(layer, FN, A.PREFIX + label);
        if (cfg.contrast !== undefined) { A.set(fx, ["Contrast"], cfg.contrast); }
        if (cfg.brightness !== undefined) { A.set(fx, ["Brightness"], cfg.brightness); }
        if (cfg.scale !== undefined) { A.set(fx, ["Scale"], cfg.scale); }
        if (cfg.complexity !== undefined) { A.set(fx, ["Complexity"], cfg.complexity); }
        if (cfg.evolutionExpr) { A.set(fx, ["Evolution"], null, cfg.evolutionExpr); }
        return fx;
    }

    function boilExpr(fpsRef) {
        return "posterizeTime(Math.max(" + fpsRef + ", 0.01));\nrandom(0, 36000);";
    }

    // ------------------------------------------------------------- grain
    A.register("texture.grain", "Film Grain", function (comp, params) {
        var layer = overlaySolid(comp, params, "Film Grain", [0.5, 0.5, 0.5, 1], BlendingMode.OVERLAY,
            A.num(params.amount, 18, 0, 100));
        fractal(layer, "Grain | Noise", {
            contrast: A.num(params.contrast, 220, 0, 10000),
            brightness: 0,
            scale: A.num(params.size, 18, 1, 10000),
            complexity: 2,
            evolutionExpr: A.bool(params.animated, true) ? "random(0, 36000);" : null
        });
        return { message: "Film Grain added" };
    });

    // ------------------------------------------------------------- paper
    A.register("texture.paper", "Paper", function (comp, params) {
        var layer = overlaySolid(comp, params, "Paper", [1, 1, 1, 1], BlendingMode.MULTIPLY,
            A.num(params.amount, 40, 0, 100));
        var rate = null;
        if (A.bool(params.boil, false)) {
            rate = A.slider(layer, A.PREFIX + "Paper | Boil Rate", A.num(params.fps, 8, 0.1, 120));
        }
        fractal(layer, "Paper | Fibers", {
            contrast: 160,
            brightness: 0,
            scale: A.num(params.scale, 220, 1, 10000),
            complexity: 8,
            evolutionExpr: rate ? boilExpr(A.fxRef(rate)) : null
        });
        var tint = A.addEffect(layer, "ADBE Tint", A.PREFIX + "Paper | Tint");
        A.set(tint, ["ADBE Tint-0001", "Map Black To"], A.color(params.dark, "#B7A486"));
        A.set(tint, ["ADBE Tint-0002", "Map White To"], A.color(params.light, "#F4EEE2"));
        A.set(tint, ["ADBE Tint-0003", "Amount to Tint"], 100);
        return { message: "Paper texture added" };
    });

    // ------------------------------------------------------------ grunge
    A.register("texture.grunge", "Dust & Grunge", function (comp, params) {
        var layer = overlaySolid(comp, params, "Dust & Grunge", [0, 0, 0, 1], BlendingMode.SCREEN,
            A.num(params.amount, 45, 0, 100));
        var fps = A.num(params.fps, 12, 0, 120);
        var rate = fps > 0 ? A.slider(layer, A.PREFIX + "Grunge | Flicker Rate", fps) : null;
        fractal(layer, "Grunge | Specks", {
            contrast: 520,
            brightness: -170 + A.num(params.density, 30, 0, 100) * 1.4,
            scale: A.num(params.scale, 45, 1, 10000),
            complexity: 6,
            evolutionExpr: rate ? boilExpr(A.fxRef(rate)) : null
        });
        return { message: "Dust & Grunge added" };
    });

    // --------------------------------------------------------- scanlines
    A.register("texture.scanlines", "Scanlines", function (comp, params) {
        var u = A.unit(comp);
        var sp = Math.max(1, A.num(params.spacing, 6, 1, 1000) * u);
        var th = Math.min(sp, A.num(params.thickness, 2, 0.1, 1000) * u);
        var layer = A.addShapeLayer(comp, A.PREFIX + "Scanlines");
        A.created(layer);
        A.transform(layer, "ADBE Opacity").setValue(A.num(params.amount, 22, 0, 100));
        var roll = A.slider(layer, A.PREFIX + "Scanlines | Roll Speed", A.num(params.roll, 20, -100000, 100000) * u);
        var copies = Math.ceil(comp.height / sp) + 3;
        A.shapeGroup(layer, {
            name: "Lines",
            rect: { size: [comp.width * 1.2, th], roundness: 0 },
            fill: { color: A.color(params.color, "#000000") },
            repeater: { copies: copies, position: [0, sp] },
            transform: {
                positionExpr: [
                    "var SP = " + sp + ";",
                    "var y = (time - inPoint) * " + A.fxRef(roll) + ";",
                    "y = y - Math.floor(y / SP) * SP;",
                    "[0, -" + (comp.height / 2) + " - SP + y];"
                ].join("\n")
            }
        });
        return { message: "Scanlines added" };
    });

    // -------------------------------------------------------------- boil
    A.register("texture.boil", "Hand-Drawn Boil", function (comp, params) {
        var sel = A.selectedLayers(comp);
        var layers = [];
        for (var i = 0; i < sel.length; i++) {
            if (sel[i].property("ADBE Effect Parade")) { layers.push(sel[i]); }
        }
        if (layers.length === 0) {
            throw new Error("Select one or more layers (text, shapes, footage) to apply Hand-Drawn Boil.");
        }
        var rough = A.bool(params.roughen, true);
        for (i = 0; i < layers.length; i++) {
            var layer = layers[i];
            var base = A.PREFIX + "Boil";
            var rate = A.slider(layer, base + " | Rate (fps)", A.num(params.fps, 8, 0.1, 120));
            var td = A.addEffect(layer, "ADBE Turbulent Displace", base + " | Displace");
            A.set(td, ["Amount"], A.num(params.amount, 4, 0, 1000));
            A.set(td, ["Size"], A.num(params.size, 30, 1, 10000));
            A.set(td, ["Evolution"], null, boilExpr(A.fxRef(rate)));
            if (rough) {
                var re = A.addEffect(layer, "ADBE Roughen Edges", base + " | Edges");
                A.set(re, ["Border"], A.num(params.border, 3, 0, 1000));
                A.set(re, ["Evolution"], null, boilExpr(A.fxRef(rate)));
            }
        }
        return { message: "Hand-Drawn Boil applied to " + layers.length + " layer" + (layers.length === 1 ? "" : "s") };
    });

    // ---------------------------------------------------------- vignette
    function ellipseShape(cx, cy, rx, ry) {
        var k = 0.5523;
        var s = new Shape();
        s.vertices = [[cx, cy - ry], [cx + rx, cy], [cx, cy + ry], [cx - rx, cy]];
        s.inTangents = [[-rx * k, 0], [0, -ry * k], [rx * k, 0], [0, ry * k]];
        s.outTangents = [[rx * k, 0], [0, ry * k], [-rx * k, 0], [0, -ry * k]];
        s.closed = true;
        return s;
    }

    A.register("texture.vignette", "Vignette", function (comp, params) {
        var layer = overlaySolid(comp, params, "Vignette", A.color(params.color, "#000000"), BlendingMode.NORMAL,
            A.num(params.amount, 55, 0, 100));
        var size = A.num(params.size, 115, 1, 1000) / 100;
        var rx = comp.width / 2 * size;
        var ry = comp.height / 2 * size;
        var mask = layer.property("ADBE Mask Parade").addProperty("ADBE Mask Atom");
        mask.name = A.PREFIX + "Vignette";
        mask.property("ADBE Mask Shape").setValue(ellipseShape(comp.width / 2, comp.height / 2, rx, ry));
        var f = Math.min(comp.width, comp.height) * 0.45 * size;
        mask.property("ADBE Mask Feather").setValue([f, f]);
        mask.inverted = true;
        return { message: "Vignette added" };
    });

    // -------------------------------------------------------- light leak
    A.register("texture.leak", "Light Leak", function (comp, params) {
        var u = A.unit(comp);
        var layer = A.addShapeLayer(comp, A.PREFIX + "Light Leak");
        A.created(layer);
        layer.blendingMode = BlendingMode.SCREEN;
        A.transform(layer, "ADBE Opacity").setValue(A.num(params.amount, 70, 0, 100));
        var spd = A.slider(layer, A.PREFIX + "Light Leak | Drift Speed", A.num(params.speed, 0.12, 0, 60));
        var leaks = [
            { c: params.color1, d: "#FF6A00", s: 0.95, x: -0.42, y: -0.3, ax: 0.18, ay: 0.12, ph: 0.0 },
            { c: params.color2, d: "#FF2D55", s: 0.7, x: 0.45, y: 0.25, ax: 0.14, ay: 0.16, ph: 2.4 },
            { c: params.color3, d: "#FFD60A", s: 0.55, x: -0.1, y: 0.42, ax: 0.2, ay: 0.1, ph: 4.1 }
        ];
        for (var i = 0; i < leaks.length; i++) {
            var L = leaks[i];
            var d = comp.height * L.s;
            var cx = comp.width * L.x;
            var cy = comp.height * L.y;
            A.shapeGroup(layer, {
                name: "Leak " + (i + 1),
                ellipse: { size: [d * 1.4, d] },
                fill: { color: A.color(L.c, L.d) },
                transform: {
                    positionExpr: [
                        "var w = 2 * Math.PI * " + A.fxRef(spd) + " * (time - inPoint);",
                        "[" + cx + " + " + (comp.width * L.ax) + " * Math.sin(w + " + L.ph + "), " +
                            cy + " + " + (comp.height * L.ay) + " * Math.cos(w * 0.8 + " + L.ph + ")];"
                    ].join("\n"),
                    opacityExpr: "var w = 2 * Math.PI * " + A.fxRef(spd) + " * (time - inPoint);\n70 + 30 * Math.sin(w * 1.7 + " + L.ph + ");"
                }
            });
        }
        var blur = A.addEffect(layer, "ADBE Gaussian Blur 2", A.PREFIX + "Light Leak | Softness");
        A.set(blur, ["ADBE Gaussian Blur 2-0001", "Blurriness"], A.num(params.softness, 180, 0, 5000) * u);
        return { message: "Light Leak added" };
    });
}(AURA));
