/*
 * Aura FX — glassmorphism rig.
 *
 * Layer stack (top → bottom), all sharing the Surface's controls:
 *   [Label]          optional text, parented to Surface
 *   Surface          tinted fill + edge light + top sheen; holds all controls
 *   Matte            hidden copy of the panel shape (alpha matte source)
 *   Backdrop Blur    adjustment layer: Gaussian Blur (+ grain), track-matted
 *   Shadow           blurred dark copy, parented to Surface
 *   [Backdrop]       optional animated colour field so the glass reads
 */
(function (A) {
    function shapeLayer(comp, name) {
        var layer = comp.layers.addShape();
        layer.name = name;
        A.transform(layer, "ADBE Position").setValue(A.center(comp));
        return layer;
    }

    function buildBackdrop(comp, u) {
        var bg = shapeLayer(comp, A.uniqueLayerName(comp, A.PREFIX + "Backdrop"));
        var blobs = [
            { c: "#7C5CFF", s: 0.62, ax: 0.26, ay: 0.18, f: 0.23, p: 0.0 },
            { c: "#FF4D8D", s: 0.5, ax: 0.22, ay: 0.24, f: 0.31, p: 2.1 },
            { c: "#22D3EE", s: 0.46, ax: 0.3, ay: 0.16, f: 0.19, p: 4.2 },
            { c: "#FFB224", s: 0.3, ax: 0.18, ay: 0.26, f: 0.37, p: 1.3 }
        ];
        for (var i = 0; i < blobs.length; i++) {
            var b = blobs[i];
            var d = comp.height * b.s;
            A.shapeGroup(bg, {
                name: "Blob " + (i + 1),
                ellipse: { size: [d, d] },
                fill: { color: A.color(b.c) },
                transform: {
                    positionExpr: "[" + (comp.width * b.ax) + " * Math.sin(time * " + b.f + " * 2 * Math.PI + " + b.p + "), " +
                        (comp.height * b.ay) + " * Math.cos(time * " + (b.f * 0.8) + " * 2 * Math.PI + " + b.p + ")];"
                }
            });
        }
        A.shapeGroup(bg, {
            name: "Base",
            rect: { size: [comp.width * 1.3, comp.height * 1.3], roundness: 0 },
            fill: { color: A.color("#0B0E1A") }
        });
        var blur = A.addEffect(bg, "ADBE Gaussian Blur 2", A.PREFIX + "Backdrop | Blur");
        A.set(blur, ["ADBE Gaussian Blur 2-0001", "Blurriness"], 24 * u);
        A.set(blur, ["ADBE Gaussian Blur 2-0003", "Repeat Edge Pixels"], 1);
        bg.moveToEnd();
        A.created(bg);
        return bg;
    }

    A.register("glass.panel", "Glass Panel", function (comp, params) {
        var u = A.unit(comp);
        var wasEmpty = comp.numLayers === 0;
        var backdrop = A.oneOf(params.backdrop, ["auto", "always", "never"], "auto");
        var animate = A.bool(params.animateIn, true);
        var W = A.num(params.width, 640, 1, 30000) * u;
        var H = A.num(params.height, 400, 1, 30000) * u;
        var R = A.num(params.radius, 48, 0, 30000) * u;
        var tint = A.color(params.tint, "#FFFFFF");
        var base = A.uniquePrefix(comp, A.PREFIX + "Glass");
        var S = base + " | Surface";

        if (backdrop === "always" || (backdrop === "auto" && wasEmpty)) { buildBackdrop(comp, u); }

        // ---- create the stack, then enforce order explicitly
        var shadow = shapeLayer(comp, base + " | Shadow");
        var blurL = A.addSolidLayer(comp, base + " | Backdrop Blur", [1, 1, 1, 1], true);
        var matte = shapeLayer(comp, base + " | Matte");
        var surface = shapeLayer(comp, S);
        var label = null;
        var labelText = A.str(params.label, "");
        if (labelText !== "") {
            label = comp.layers.addText(labelText);
            var src = label.property("ADBE Text Properties").property("ADBE Text Document");
            var doc = src.value;
            try { doc.resetCharStyle(); } catch (e0) { /* older hosts */ }
            doc.fontSize = Math.max(6, Math.min(1296, Math.min(H * 0.3, W * 0.12)));
            doc.applyFill = true;
            doc.fillColor = [1, 1, 1];
            doc.applyStroke = false;
            doc.justification = ParagraphJustification.CENTER_JUSTIFY;
            src.setValue(doc);
            var r = label.sourceRectAtTime(0, false);
            A.transform(label, "ADBE Anchor Point").setValue([r.left + r.width / 2, r.top + r.height / 2]);
            A.transform(label, "ADBE Position").setValue(A.center(comp));
        }
        surface.moveToBeginning();
        matte.moveAfter(surface);
        blurL.moveAfter(matte);
        shadow.moveAfter(blurL);
        if (label) { label.moveBefore(surface); }

        var rig = [surface, matte, blurL, shadow];
        if (label) { rig.push(label); }
        for (var i = 0; i < rig.length; i++) {
            A.placeAtPlayhead(comp, rig[i], params);
            A.created(rig[i]);
        }

        // ---- controls (all on Surface)
        var C = A.PREFIX + "Glass | ";
        var cW = A.slider(surface, C + "Width", W);
        var cH = A.slider(surface, C + "Height", H);
        var cR = A.slider(surface, C + "Corner Radius", R);
        var cBlur = A.slider(surface, C + "Backdrop Blur", A.num(params.blur, 40, 0, 2000) * u);
        var cShadow = A.slider(surface, C + "Shadow Opacity", A.num(params.shadow, 35, 0, 100));
        var cShadowBlur = A.slider(surface, C + "Shadow Blur", A.num(params.shadowBlur, 60, 0, 2000) * u);
        var names = null;
        if (animate) { names = A.springControls(surface, "Glass", params, false); }

        // ---- parent BEFORE any transform expressions exist on Surface
        matte.parent = surface;
        shadow.parent = surface;
        A.transform(matte, "ADBE Position").setValue([0, 0]);
        A.transform(shadow, "ADBE Position").setValue([0, 22 * u]);
        if (label) {
            label.parent = surface;
            A.transform(label, "ADBE Position").setValue([0, 0]);
        }

        // ---- Surface look
        var sizeLocal = "[" + A.fxRef(cW) + ", " + A.fxRef(cH) + "];";
        var roundLocal = "Math.min(" + A.fxRef(cR) + ", Math.min(" + A.fxRef(cW) + ", " + A.fxRef(cH) + ") / 2);";
        A.shapeGroup(surface, {
            name: "Glass",
            rect: { size: [W, H], sizeExpr: sizeLocal, roundness: R, roundnessExpr: roundLocal },
            stroke: {
                color: [1, 1, 1, 1],
                opacity: A.num(params.border, 45, 0, 100),
                width: A.num(params.borderWidth, 1.5, 0, 500) * u
            },
            fill: { color: tint, opacity: A.num(params.frost, 14, 0, 100) }
        });
        var sheen = A.num(params.sheen, 35, 0, 100);
        if (sheen > 0) {
            var ramp = A.addEffect(surface, "ADBE Ramp", C + "Sheen");
            A.set(ramp, ["ADBE Ramp-0001", "Start of Ramp"], [0, -H / 2], "[0, -" + A.fxRef(cH) + " / 2];");
            A.set(ramp, ["ADBE Ramp-0002", "Start Color"], [1, 1, 1, 1]);
            A.set(ramp, ["ADBE Ramp-0003", "End of Ramp"], [0, H / 2], "[0, " + A.fxRef(cH) + " / 2];");
            A.set(ramp, ["ADBE Ramp-0004", "End Color"], [tint[0] * 0.62, tint[1] * 0.62, tint[2] * 0.62, 1]);
            A.set(ramp, ["ADBE Ramp-0007", "Blend With Original"], 100 - sheen);
        }

        // ---- Matte & Shadow follow Surface's size controls
        var sizeRemote = "[" + A.layerFxRef(S, cW) + ", " + A.layerFxRef(S, cH) + "];";
        var roundRemote = "Math.min(" + A.layerFxRef(S, cR) + ", Math.min(" + A.layerFxRef(S, cW) + ", " + A.layerFxRef(S, cH) + ") / 2);";
        var surfOpacity = A.layerRef(S) + ".transform.opacity.value";
        A.shapeGroup(matte, {
            name: "Matte",
            rect: { size: [W, H], sizeExpr: sizeRemote, roundness: R, roundnessExpr: roundRemote },
            fill: { color: [1, 1, 1, 1] }
        });
        A.shapeGroup(shadow, {
            name: "Shadow",
            rect: { size: [W, H], sizeExpr: sizeRemote, roundness: R, roundnessExpr: roundRemote },
            fill: { color: [0, 0, 0, 1] }
        });
        var sBlur = A.addEffect(shadow, "ADBE Gaussian Blur 2", C + "Shadow Blur");
        A.set(sBlur, ["ADBE Gaussian Blur 2-0001", "Blurriness"], null, A.layerFxRef(S, cShadowBlur) + ";");
        A.expr(A.transform(shadow, "ADBE Opacity"), A.layerFxRef(S, cShadow) + " * " + surfOpacity + " / 100;", "Shadow Opacity");

        // ---- Backdrop blur (adjustment layer, alpha-matted to the panel shape)
        var gb = A.addEffect(blurL, "ADBE Gaussian Blur 2", C + "Blur");
        A.set(gb, ["ADBE Gaussian Blur 2-0001", "Blurriness"], null, A.layerFxRef(S, cBlur) + ";");
        A.set(gb, ["ADBE Gaussian Blur 2-0003", "Repeat Edge Pixels"], 1);
        var grain = A.num(params.grain, 4, 0, 100);
        if (grain > 0) {
            var nz = A.addEffect(blurL, "ADBE Noise", C + "Grain");
            A.set(nz, ["ADBE Noise-0001", "Amount of Noise"], grain);
            A.set(nz, ["ADBE Noise-0002", "Use Color Noise"], 0);
        }
        A.expr(A.transform(blurL, "ADBE Opacity"), surfOpacity + ";", "Blur Opacity");
        if (typeof blurL.setTrackMatte === "function" && typeof TrackMatteType !== "undefined") {
            blurL.setTrackMatte(matte, TrackMatteType.ALPHA); // AE 2023+
            matte.enabled = false;
        } else {
            blurL.trackMatteType = TrackMatteType.ALPHA; // legacy: matte is the layer directly above
        }

        if (label) {
            A.expr(A.transform(label, "ADBE Opacity"), surfOpacity + ";", "Label Opacity");
        }

        // ---- Float-in motion on Surface (children inherit via parenting)
        if (animate) {
            var h = A.motionHeader(names);
            A.expr(A.transform(surface, "ADBE Scale"), h + "\nvar k = 94 + 6 * aMotion(0);\n[k, k];", "Glass Scale");
            A.expr(A.transform(surface, "ADBE Position"),
                h + "\nvar s = aMotion(0);\n[value[0], value[1] + " + (60 * u) + " * (1 - s)];", "Glass Position");
            A.expr(A.transform(surface, "ADBE Opacity"), h + "\naFade(0, 0.3) * 100;", "Glass Opacity");
        }
        return { message: "Glass panel created — tweak it from '" + S + "' › Effect Controls" };
    });

    A.buildBackdrop = buildBackdrop;
}(AURA));
