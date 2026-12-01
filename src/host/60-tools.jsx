/*
 * Aura FX — animator utilities that work on the user's own keyframes.
 */
(function (A) {
    function selectedLeafProps(comp) {
        var sel = comp.selectedProperties;
        var out = [];
        for (var i = 0; i < sel.length; i++) {
            if (sel[i].propertyType === PropertyType.PROPERTY) { out.push(sel[i]); }
        }
        return out;
    }

    function keyedProps(comp) {
        var props = selectedLeafProps(comp);
        var out = [];
        for (var i = 0; i < props.length; i++) {
            if (props[i].canSetExpression && props[i].numKeys >= 2) { out.push(props[i]); }
        }
        if (out.length === 0) {
            throw new Error("Select one or more properties that have at least 2 keyframes (e.g. Position, Scale).");
        }
        return out;
    }

    function isScalar(prop) {
        return prop.propertyValueType === PropertyValueType.OneD;
    }

    function setToolExpression(prop, code) {
        if (prop.expression && prop.expression !== "" && prop.expression.indexOf("// Aura") !== 0) {
            A.warn("Replaced an existing expression on '" + prop.name + "'.");
        }
        A.expr(prop, code, prop.name);
    }

    // ------------------------------------------------------ spring overshoot
    A.register("tools.spring", "Spring Overshoot", function (comp, params) {
        var props = keyedProps(comp);
        var amp = A.num(params.amplitude, 0.06, 0, 10);
        var freq = A.num(params.frequency, 2.6, 0.01, 100);
        var decay = A.num(params.decay, 6, 0.01, 100);
        for (var i = 0; i < props.length; i++) {
            var scalar = isScalar(props[i]);
            setToolExpression(props[i], [
                "// Aura Spring Overshoot",
                "var AMP = " + amp + ";",
                "var FREQ = " + freq + ";",
                "var DECAY = " + decay + ";",
                "var n = 0;",
                "if (numKeys > 0) {",
                "  n = nearestKey(time).index;",
                "  if (key(n).time > time) { n--; }",
                "}",
                "var t = n > 0 ? time - key(n).time : 0;",
                "if (n > 0 && t > 0 && t < 6) {",
                "  var v = velocityAtTime(key(n).time - thisComp.frameDuration / 10);",
                "  var k = AMP * Math.sin(FREQ * t * 2 * Math.PI) / Math.exp(DECAY * t);",
                scalar ? "  value + v * k;" : "  add(value, mul(v, k));",
                "} else {",
                "  value;",
                "}"
            ].join("\n"));
        }
        return { message: "Spring added to " + props.length + " propert" + (props.length === 1 ? "y" : "ies") };
    });

    // ------------------------------------------------------------ easing
    function easeCount(prop) {
        var t = prop.propertyValueType;
        if (t === PropertyValueType.TwoD) { return 2; }
        if (t === PropertyValueType.ThreeD) { return 3; }
        return 1;
    }

    function makeEases(n, influence) {
        var out = [];
        for (var i = 0; i < n; i++) { out.push(new KeyframeEase(0, influence)); }
        return out;
    }

    A.register("tools.ease", "Smooth Ease", function (comp, params) {
        var props = selectedLeafProps(comp);
        var inInf = A.num(params.inInfluence, 88, 0.1, 100);
        var outInf = A.num(params.outInfluence, 40, 0.1, 100);
        var keys = 0;
        for (var i = 0; i < props.length; i++) {
            var prop = props[i];
            var sk = prop.selectedKeys;
            if (!sk || sk.length === 0) { continue; }
            var counts = [easeCount(prop), 1, 2, 3, 4];
            for (var k = 0; k < sk.length; k++) {
                prop.setInterpolationTypeAtKey(sk[k], KeyframeInterpolationType.BEZIER, KeyframeInterpolationType.BEZIER);
                var done = false;
                for (var c = 0; c < counts.length && !done; c++) {
                    try {
                        prop.setTemporalEaseAtKey(sk[k], makeEases(counts[c], inInf), makeEases(counts[c], outInf));
                        done = true;
                    } catch (e) { /* try the next dimension count */ }
                }
                if (done) { keys++; } else { A.warn("Could not ease a keyframe on '" + prop.name + "'."); }
            }
        }
        if (keys === 0) { throw new Error("Select some keyframes in the timeline first."); }
        return { message: "Smooth Ease applied to " + keys + " keyframe" + (keys === 1 ? "" : "s") };
    });

    // -------------------------------------------------------------- loop
    A.register("tools.loop", "Seamless Loop", function (comp, params) {
        var props = keyedProps(comp);
        var mode = A.oneOf(params.mode, ["cycle", "pingpong", "offset", "continue"], "cycle");
        for (var i = 0; i < props.length; i++) {
            setToolExpression(props[i], "// Aura Loop\nloopOut(" + A.quote(mode) + ");");
        }
        return { message: "Loop (" + mode + ") added to " + props.length + " propert" + (props.length === 1 ? "y" : "ies") };
    });

    // ------------------------------------------------------- center anchor
    A.register("tools.anchor", "Center Anchor", function (comp) {
        var layers = A.selectedLayers(comp);
        if (layers.length === 0) { throw new Error("Select one or more layers first."); }
        var moved = 0;
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            if (typeof layer.sourceRectAtTime !== "function") { A.warn("'" + layer.name + "' has no content bounds."); continue; }
            var ap = A.transform(layer, "ADBE Anchor Point");
            var pos = A.transform(layer, "ADBE Position");
            if (ap.numKeys > 0 || pos.numKeys > 0 || ap.expression !== "" || pos.expression !== "") {
                A.warn("Skipped '" + layer.name + "': anchor/position is keyframed or has an expression.");
                continue;
            }
            if (pos.dimensionsSeparated) {
                A.warn("Skipped '" + layer.name + "': position dimensions are separated.");
                continue;
            }
            if (layer.threeDLayer) { A.warn("'" + layer.name + "' is 3D: X/Y rotation is ignored when compensating."); }
            var r = layer.sourceRectAtTime(comp.time, false);
            var oldA = ap.value;
            var newA = [r.left + r.width / 2, r.top + r.height / 2];
            var sc = A.transform(layer, "ADBE Scale").value;
            var rot = A.transform(layer, "ADBE Rotate Z").value * Math.PI / 180;
            var dx = (newA[0] - oldA[0]) * sc[0] / 100;
            var dy = (newA[1] - oldA[1]) * sc[1] / 100;
            var p = pos.value;
            var np = [p[0] + dx * Math.cos(rot) - dy * Math.sin(rot), p[1] + dx * Math.sin(rot) + dy * Math.cos(rot)];
            if (p.length > 2) { np.push(p[2]); newA.push(oldA.length > 2 ? oldA[2] : 0); }
            ap.setValue(newA);
            pos.setValue(np);
            moved++;
        }
        return { message: "Centered the anchor on " + moved + " layer" + (moved === 1 ? "" : "s") };
    });

    // ------------------------------------------------------------- cleanup
    function clearAuraExpressions(group) {
        var count = 0;
        for (var i = 1; i <= group.numProperties; i++) {
            var p = group.property(i);
            if (p.propertyType === PropertyType.PROPERTY) {
                if (p.canSetExpression && p.expression && p.expression.indexOf("Aura ") >= 0) {
                    p.expression = "";
                    count++;
                }
            } else if (p.numProperties > 0) {
                count += clearAuraExpressions(p);
            }
        }
        return count;
    }

    A.register("tools.cleanup", "Remove Aura", function (comp) {
        var layers = A.selectedLayers(comp);
        if (layers.length === 0) { throw new Error("Select the layers to clean up first."); }
        var removed = 0;
        var exprs = 0;
        for (var i = 0; i < layers.length; i++) {
            var layer = layers[i];
            exprs += clearAuraExpressions(layer);
            var parade = layer.property("ADBE Effect Parade");
            if (parade) {
                for (var e = parade.numProperties; e >= 1; e--) {
                    var fx = layer.property("ADBE Effect Parade").property(e);
                    if (fx.name.indexOf(A.PREFIX) === 0) { fx.remove(); removed++; }
                }
            }
            var masks = layer.property("ADBE Mask Parade");
            if (masks) {
                for (var m = masks.numProperties; m >= 1; m--) {
                    var mk = layer.property("ADBE Mask Parade").property(m);
                    if (mk.name.indexOf(A.PREFIX) === 0) { mk.remove(); removed++; }
                }
            }
            if (A.isTextLayer(layer)) {
                var anims = layer.property("ADBE Text Properties").property("ADBE Text Animators");
                for (var a = anims.numProperties; a >= 1; a--) {
                    var an = layer.property("ADBE Text Properties").property("ADBE Text Animators").property(a);
                    if (an.name.indexOf(A.PREFIX) === 0) { an.remove(); removed++; }
                }
            }
        }
        return { message: "Removed " + removed + " Aura item" + (removed === 1 ? "" : "s") + " and " + exprs + " expression" + (exprs === 1 ? "" : "s") };
    });
}(AURA));
