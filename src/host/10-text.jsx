/*
 * Aura FX — text animations.
 *
 * Each preset adds ONE text animator driven by an Expression Selector plus a
 * small set of Expression Controls (sliders / checkboxes) on the layer, so the
 * timing stays editable after the fact without touching keyframes.
 */
(function (A) {
    var BASED_ON = { chars: 2, words: 3, lines: 4 }; // 2 = Characters Excluding Spaces

    var CHARSETS = {
        alnum: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
        hex: "0123456789ABCDEF",
        binary: "01",
        symbols: "!<>-_\\/[]{}=+*^?#%&@$"
    };

    // ------------------------------------------------------------- targets
    function createTextLayer(comp, params) {
        var u = A.unit(comp);
        var txt = A.str(params.text, "Aura");
        if (txt === "") { txt = "Aura"; }
        var layer = comp.layers.addText(txt);
        var src = layer.property("ADBE Text Properties").property("ADBE Text Document");
        var doc = src.value;
        try { doc.resetCharStyle(); } catch (e0) { /* older hosts */ }
        doc.fontSize = Math.max(1, Math.min(1296, A.num(params.fontSize, 110, 1, 1296) * u));
        doc.applyFill = true;
        doc.fillColor = A.rgb(A.color(params.color, "#FFFFFF"));
        doc.applyStroke = false;
        doc.justification = ParagraphJustification.CENTER_JUSTIFY;
        var font = A.str(params.font, "");
        if (font !== "") {
            var known = true;
            try {
                if (app.fonts && app.fonts.getFontsByPostScriptName) {
                    var found = app.fonts.getFontsByPostScriptName(font);
                    known = !!(found && found.length);
                }
            } catch (e1) { known = true; }
            if (known) {
                try { doc.font = font; } catch (e2) { known = false; }
            }
            if (!known) { A.warn("Font '" + font + "' is not installed; kept the default font."); }
        }
        src.setValue(doc);

        // Center the anchor on the glyphs and the layer in the comp.
        var r = layer.sourceRectAtTime(0, false);
        A.transform(layer, "ADBE Anchor Point").setValue([r.left + r.width / 2, r.top + r.height / 2]);
        A.transform(layer, "ADBE Position").setValue(A.center(comp));
        A.placeAtPlayhead(comp, layer, params);
        A.created(layer);
        return layer;
    }

    function textTargets(comp, params) {
        var sel = A.selectedLayers(comp);
        var out = [];
        var skipped = 0;
        for (var i = 0; i < sel.length; i++) {
            if (A.isTextLayer(sel[i])) { out.push(sel[i]); } else { skipped++; }
        }
        if (out.length === 0) {
            if (skipped > 0) { A.warn("No text layer selected, so a new one was created."); }
            out.push(createTextLayer(comp, params));
        } else if (skipped > 0) {
            A.warn(skipped + " selected non-text layer(s) were skipped.");
        }
        return out;
    }
    A.textTargets = textTargets;
    A.createTextLayer = createTextLayer;

    /** "Aura Fade Up", or "Aura Fade Up 2" if already used on this layer. */
    function uniquePrefix(layer, base) {
        var taken = function (name) {
            var parade = A.effects(layer);
            var i;
            for (i = 1; i <= parade.numProperties; i++) {
                if (parade.property(i).name.indexOf(name + " |") === 0) { return true; }
            }
            var anims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
            for (i = 1; i <= anims.numProperties; i++) {
                if (anims.property(i).name === name) { return true; }
            }
            return false;
        };
        if (!taken(base)) { return base; }
        var n = 2;
        while (taken(base + " " + n)) { n++; }
        return base + " " + n;
    }

    /**
     * Adds a text animator with the given animator properties and an
     * Expression Selector whose Amount is driven by `amountExpr`.
     * props: [{ match, value?, expr? }]
     */
    function addAnimator(layer, name, props, basedOn, amountExpr) {
        var animators = layer.property("ADBE Text Properties").property("ADBE Text Animators");
        var anim = animators.addProperty("ADBE Text Animator");
        anim.name = name;
        var idx = anim.propertyIndex;
        var getAnim = function () {
            return layer.property("ADBE Text Properties").property("ADBE Text Animators").property(idx);
        };
        for (var i = 0; i < props.length; i++) {
            var group = getAnim().property("ADBE Text Animator Properties");
            if (!group.canAddProperty(props[i].match)) {
                A.warn("Text animator property '" + props[i].match + "' is not available.");
                continue;
            }
            var ap = group.addProperty(props[i].match);
            if (props[i].value !== undefined) { ap.setValue(props[i].value); }
            if (props[i].expr) { A.expr(ap, props[i].expr, name); }
        }
        var sel = getAnim().property("ADBE Text Selectors").addProperty("ADBE Text Expressible Selector");
        A.set(sel, ["ADBE Text Range Type2", "Based On"], basedOn);
        A.set(sel, ["ADBE Text Expressible Amount", "Amount"], null, amountExpr);
    }

    A.textUniquePrefix = function (layer, base) { return uniquePrefix(layer, base); };
    A.addTextAnimator = function (layer, name, props, basedOn, amountExpr) { addAnimator(layer, name, props, basedOn, amountExpr); };
    A.BASED_ON = BASED_ON;

    // ------------------------------------------------------------- reveals
    /**
     * Generic staggered reveal.
     * buildProps(params, u) → animator property list (the "hidden" state).
     */
    function reveal(comp, params, title, buildProps, forcedKind, post) {
        var layers = textTargets(comp, params);
        var u = A.unit(comp);
        var kind = forcedKind || A.oneOf(params.easing, ["expo", "quart", "back", "bounce", "spring"], "expo");
        var basedOn = BASED_ON[params.basedOn] || BASED_ON.chars;
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            var base = uniquePrefix(layer, A.PREFIX + title);
            var names = {};
            names.stagger = A.slider(layer, base + " | Stagger (ms)", A.num(params.stagger, 35, 0, 10000));
            if (kind === "spring") {
                names.response = A.slider(layer, base + " | Response", A.num(params.response, 0.55, 0.05, 10));
                names.damping = A.slider(layer, base + " | Damping", A.num(params.damping, 0.6, 0.05, 1));
            } else if (kind !== "step") {
                names.duration = A.slider(layer, base + " | Duration", A.num(params.duration, 1, 0.01, 60));
            }
            names.delay = A.slider(layer, base + " | Delay", A.num(params.delay, 0, 0, 3600));
            names.out = A.checkbox(layer, base + " | Animate Out", A.bool(params.animateOut, false));
            addAnimator(layer, base, buildProps(params, u, layer), basedOn, A.revealExpr(kind, names));
            if (post) { post(layer, base, names, u); }
        }
        return { message: title + " applied to " + layers.length + " text layer" + (layers.length === 1 ? "" : "s") };
    }

    A.textReveal = function (comp, params, title, buildProps, forcedKind, post) {
        return reveal(comp, params, title, buildProps, forcedKind, post);
    };

    A.register("text.fadeUp", "Fade Up", function (comp, params) {
        return reveal(comp, params, "Fade Up", function (p, u) {
            var props = [
                { match: "ADBE Text Position 3D", value: [0, A.num(p.rise, 60, -5000, 5000) * u, 0] },
                { match: "ADBE Text Opacity", value: 0 }
            ];
            var blur = A.num(p.blur, 14, 0, 1000) * u;
            if (blur > 0) { props.push({ match: "ADBE Text Blur", value: [blur, blur] }); }
            return props;
        });
    });

    A.register("text.blurIn", "Focus In", function (comp, params) {
        return reveal(comp, params, "Focus In", function (p, u) {
            var s = A.num(p.scale, 140, 0, 2000);
            var blur = A.num(p.blur, 30, 0, 1000) * u;
            var props = [
                { match: "ADBE Text Scale 3D", value: [s, s, 100] },
                { match: "ADBE Text Opacity", value: 0 }
            ];
            if (blur > 0) { props.push({ match: "ADBE Text Blur", value: [blur, blur] }); }
            return props;
        });
    });

    A.register("text.typewriter", "Typewriter", function (comp, params) {
        params.basedOn = "chars";
        return reveal(comp, params, "Typewriter", function () {
            return [{ match: "ADBE Text Opacity", value: 0 }];
        }, "step");
    });

    A.register("text.trackingIn", "Tracking In", function (comp, params) {
        params.basedOn = "chars";
        if (params.stagger === undefined) { params.stagger = 0; }
        return reveal(comp, params, "Tracking In", function (p, u) {
            var blur = A.num(p.blur, 10, 0, 1000) * u;
            var props = [
                { match: "ADBE Text Tracking Amount", value: A.num(p.spread, 90, -1000, 5000) },
                { match: "ADBE Text Opacity", value: 0 }
            ];
            if (blur > 0) { props.push({ match: "ADBE Text Blur", value: [blur, blur] }); }
            return props;
        }, A.oneOf(params.easing, ["expo", "quart", "back"], "expo"));
    });

    A.register("text.pop", "Spring Pop", function (comp, params) {
        return reveal(comp, params, "Spring Pop", function (p, u) {
            return [
                { match: "ADBE Text Scale 3D", value: [0, 0, 100] },
                { match: "ADBE Text Position 3D", value: [0, A.num(p.rise, 40, -5000, 5000) * u, 0] },
                { match: "ADBE Text Rotation", value: A.num(p.rotation, 14, -3600, 3600) },
                { match: "ADBE Text Opacity", value: 0 }
            ];
        }, "spring");
    });

    // ------------------------------------------------------------- loops
    A.register("text.wave", "Wave", function (comp, params) {
        var layers = textTargets(comp, params);
        var u = A.unit(comp);
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            var base = uniquePrefix(layer, A.PREFIX + "Wave");
            var amp = A.slider(layer, base + " | Amplitude", A.num(params.amplitude, 22, -5000, 5000) * u);
            var spd = A.slider(layer, base + " | Speed (Hz)", A.num(params.speed, 0.8, 0, 60));
            var ph = A.slider(layer, base + " | Phase / Char", A.num(params.phase, 0.08, -10, 10));
            var sway = A.slider(layer, base + " | Sway", A.num(params.sway, 6, -360, 360));
            addAnimator(layer, base, [
                { match: "ADBE Text Position 3D", value: [0, 0, 0], expr: "[0, -" + A.fxRef(amp) + ", 0];" },
                { match: "ADBE Text Rotation", value: 0, expr: A.fxRef(sway) + ";" }
            ], BASED_ON.chars, [
                "var F = " + A.fxRef(spd) + ";",
                "var PH = " + A.fxRef(ph) + ";",
                "mul(selectorValue, Math.sin(2 * Math.PI * (F * (time - inPoint) - (textIndex - 1) * PH)));"
            ].join("\n"));
        }
        return { message: "Wave applied to " + layers.length + " text layer" + (layers.length === 1 ? "" : "s") };
    });

    A.register("text.shimmer", "Shimmer", function (comp, params) {
        var layers = textTargets(comp, params);
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            var base = uniquePrefix(layer, A.PREFIX + "Shimmer");
            var hl = A.colorControl(layer, base + " | Highlight", A.color(params.highlight, "#FFFFFF"));
            var w = A.slider(layer, base + " | Width (chars)", A.num(params.width, 2.5, 0.1, 1000));
            var spd = A.slider(layer, base + " | Speed (chars/s)", A.num(params.speed, 14, 0.1, 10000));
            var pause = A.slider(layer, base + " | Pause", A.num(params.pause, 1.2, 0, 3600));
            addAnimator(layer, base, [
                { match: "ADBE Text Fill Color", value: A.color(params.highlight, "#FFFFFF"), expr: A.fxRef(hl) + ";" }
            ], BASED_ON.chars, [
                "var W = Math.max(" + A.fxRef(w) + ", 0.1);",
                "var SPD = Math.max(" + A.fxRef(spd) + ", 0.01);",
                "var PAUSE = Math.max(" + A.fxRef(pause) + ", 0);",
                "var cycle = (textTotal + 6 * W) / SPD + PAUSE;",
                "var t = time - inPoint;",
                "t = t - Math.floor(t / cycle) * cycle;",
                "var d = (textIndex - 1) - (t * SPD - 3 * W);",
                "mul(selectorValue, Math.exp(-(d * d) / (2 * W * W)));"
            ].join("\n"));
        }
        return { message: "Shimmer applied to " + layers.length + " text layer" + (layers.length === 1 ? "" : "s") };
    });

    A.register("text.decode", "Decode", function (comp, params) {
        var layers = textTargets(comp, params);
        var charset = CHARSETS[A.oneOf(params.charset, ["alnum", "hex", "binary", "symbols"], "alnum")];
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            var base = uniquePrefix(layer, A.PREFIX + "Decode");
            var per = A.slider(layer, base + " | Resolve (ms/char)", A.num(params.perChar, 45, 1, 100000));
            var rate = A.slider(layer, base + " | Scramble Rate", A.num(params.rate, 18, 0.1, 240));
            var delay = A.slider(layer, base + " | Delay", A.num(params.delay, 0, 0, 3600));
            var src = layer.property("ADBE Text Properties").property("ADBE Text Document");
            A.expr(src, [
                "var src = \"\" + value;",
                "var PER = Math.max(" + A.fxRef(per) + ", 1) / 1000;",
                "var RATE = Math.max(" + A.fxRef(rate) + ", 0.1);",
                "var DELAY = " + A.fxRef(delay) + ";",
                "var CS = " + A.quote(charset) + ";",
                "var done = Math.floor((time - inPoint - DELAY) / PER);",
                "seedRandom(Math.floor((time - inPoint) * RATE), true);",
                "var out = \"\";",
                "for (var i = 0; i < src.length; i++) {",
                "  var c = src.charAt(i);",
                "  if (c === \" \" || c === \"\\r\" || c === \"\\n\" || i < done) { out += c; }",
                "  else { out += CS.charAt(Math.floor(random(CS.length))); }",
                "}",
                "out;"
            ].join("\n"), base + " Source Text");
        }
        return { message: "Decode applied to " + layers.length + " text layer" + (layers.length === 1 ? "" : "s") };
    });
}(AURA));
