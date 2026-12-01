/*
 * Aura FX — ExtendScript host: core runtime.
 *
 * IMPORTANT: this code runs in Adobe ExtendScript, which is ECMAScript 3.
 * No let/const, arrow functions, trailing commas, JSON, Array#forEach/map/
 * indexOf, Object.keys or String#trim. The test-suite parses the bundle as
 * ES3 and executes it with those built-ins removed.
 *
 * AE gotcha handled throughout: adding a property to a group invalidates
 * previously obtained references to that group's children. Helpers here
 * always configure a property immediately after adding it, or re-fetch it.
 */
var AURA = (typeof AURA !== "undefined" && AURA) ? AURA : {};

(function (A) {
    A.version = "1.0.0";
    A.actions = {};
    A._warnings = [];
    A._created = [];
    A.PREFIX = "Aura ";

    // ------------------------------------------------------------- JSON out
    function pad4(n) {
        var s = n.toString(16);
        while (s.length < 4) { s = "0" + s; }
        return s;
    }

    function quote(str) {
        var out = "\"";
        for (var i = 0; i < str.length; i++) {
            var c = str.charAt(i);
            var code = str.charCodeAt(i);
            if (c === "\"") { out += "\\\""; }
            else if (c === "\\") { out += "\\\\"; }
            else if (c === "\n") { out += "\\n"; }
            else if (c === "\r") { out += "\\r"; }
            else if (c === "\t") { out += "\\t"; }
            else if (code < 32 || code === 0x2028 || code === 0x2029) { out += "\\u" + pad4(code); }
            else { out += c; }
        }
        return out + "\"";
    }
    /** Quote a string as a JavaScript/JSON string literal. */
    A.quote = quote;

    A.isArray = function (v) {
        return Object.prototype.toString.call(v) === "[object Array]";
    };

    A.stringify = function (v) {
        if (v === null || v === undefined) { return "null"; }
        var t = typeof v;
        if (t === "number") { return isFinite(v) ? String(v) : "null"; }
        if (t === "boolean") { return v ? "true" : "false"; }
        if (t === "string") { return quote(v); }
        var parts = [];
        var i;
        if (A.isArray(v)) {
            for (i = 0; i < v.length; i++) { parts.push(A.stringify(v[i])); }
            return "[" + parts.join(",") + "]";
        }
        if (t === "object") {
            for (var k in v) {
                if (v.hasOwnProperty(k) && typeof v[k] !== "function") {
                    parts.push(quote(k) + ":" + A.stringify(v[k]));
                }
            }
            return "{" + parts.join(",") + "}";
        }
        return "null";
    };

    // ------------------------------------------------------- param coercion
    A.num = function (v, def, min, max) {
        var n = (typeof v === "number") ? v : parseFloat(v);
        if (isNaN(n) || !isFinite(n)) { n = def; }
        if (min !== undefined && n < min) { n = min; }
        if (max !== undefined && n > max) { n = max; }
        return n;
    };

    A.int = function (v, def, min, max) {
        return Math.round(A.num(v, def, min, max));
    };

    A.bool = function (v, def) {
        if (v === undefined || v === null) { return !!def; }
        return v === true || v === "true" || v === 1 || v === "1";
    };

    A.str = function (v, def) {
        if (v === undefined || v === null) { return def; }
        return String(v);
    };

    A.oneOf = function (v, options, def) {
        for (var i = 0; i < options.length; i++) {
            if (options[i] === v) { return v; }
        }
        return def;
    };

    /** "#RRGGBB" → [r, g, b, 1] in 0..1 */
    A.color = function (v, def) {
        if (A.isArray(v) && v.length >= 3) {
            return [A.num(v[0], 1, 0, 1), A.num(v[1], 1, 0, 1), A.num(v[2], 1, 0, 1), 1];
        }
        var s = A.str(v, def || "#FFFFFF");
        if (s.charAt(0) === "#") { s = s.substr(1); }
        if (s.length === 3) { s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2); }
        var r = parseInt(s.substr(0, 2), 16);
        var g = parseInt(s.substr(2, 2), 16);
        var b = parseInt(s.substr(4, 2), 16);
        if (isNaN(r) || isNaN(g) || isNaN(b)) { return def ? A.color(def) : [1, 1, 1, 1]; }
        return [r / 255, g / 255, b / 255, 1];
    };

    A.rgb = function (c) { return [c[0], c[1], c[2]]; };

    // ------------------------------------------------------------- feedback
    A.warn = function (msg) {
        for (var i = 0; i < A._warnings.length; i++) {
            if (A._warnings[i] === msg) { return; }
        }
        A._warnings.push(msg);
    };

    A.created = function (layer) {
        A._created.push(layer.name);
    };

    // ---------------------------------------------------------- comp & layers
    A.activeComp = function () {
        var item = (app.project) ? app.project.activeItem : null;
        if (!item || !(item instanceof CompItem)) {
            throw new Error("Open a composition first: click into its timeline or viewer, then try again.");
        }
        return item;
    };

    /** Scale factor so sizes authored for 1080p adapt to the comp. */
    A.unit = function (comp) {
        return Math.min(comp.width, comp.height * 16 / 9) / 1920;
    };

    A.layerNameExists = function (comp, name) {
        for (var i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).name === name) { return true; }
        }
        return false;
    };

    A.layerPrefixExists = function (comp, prefix) {
        for (var i = 1; i <= comp.numLayers; i++) {
            if (comp.layer(i).name.indexOf(prefix) === 0) { return true; }
        }
        return false;
    };

    A.uniqueLayerName = function (comp, base) {
        if (!A.layerNameExists(comp, base)) { return base; }
        var n = 2;
        while (A.layerNameExists(comp, base + " " + n)) { n++; }
        return base + " " + n;
    };

    /** A base name such that no existing layer name starts with it. */
    A.uniquePrefix = function (comp, base) {
        if (!A.layerPrefixExists(comp, base + " |") && !A.layerNameExists(comp, base)) { return base; }
        var n = 2;
        while (A.layerPrefixExists(comp, base + " " + n + " |") || A.layerNameExists(comp, base + " " + n)) { n++; }
        return base + " " + n;
    };

    A.selectedLayers = function (comp) {
        var sel = comp.selectedLayers;
        var out = [];
        for (var i = 0; i < sel.length; i++) { out.push(sel[i]); }
        return out;
    };

    A.isTextLayer = function (layer) {
        return layer instanceof TextLayer;
    };

    A.transform = function (layer, matchName) {
        return layer.property("ADBE Transform Group").property(matchName);
    };

    /** Start a freshly created layer at the playhead (if requested). */
    A.placeAtPlayhead = function (comp, layer, params) {
        if (!A.bool(params._atPlayhead, true)) { return; }
        var t = comp.time;
        if (t > 0.0001 && t < comp.duration - 0.5) {
            layer.startTime = 0;
            layer.inPoint = t;
        }
    };

    A.center = function (comp) {
        return [comp.width / 2, comp.height / 2];
    };

    A.addSolidLayer = function (comp, name, color, adjustment) {
        var layer = comp.layers.addSolid(A.rgb(color || [0, 0, 0, 1]), A.uniqueLayerName(comp, name),
            comp.width, comp.height, comp.pixelAspect, comp.duration);
        if (adjustment) { layer.adjustmentLayer = true; }
        return layer;
    };

    A.addShapeLayer = function (comp, name) {
        var layer = comp.layers.addShape();
        layer.name = A.uniqueLayerName(comp, name);
        A.transform(layer, "ADBE Position").setValue(A.center(comp));
        return layer;
    };

    // ------------------------------------------------------------- properties
    function matches(prop, names) {
        for (var i = 0; i < names.length; i++) {
            if (prop.matchName === names[i] || prop.name === names[i]) { return true; }
        }
        return false;
    }

    /** Recursive lookup by match name or (English) display name. */
    A.findProp = function (group, names) {
        if (!group) { return null; }
        var i;
        for (i = 0; i < names.length; i++) {
            try {
                var direct = group.property(names[i]);
                if (direct) { return direct; }
            } catch (e) { /* not addressable by this name */ }
        }
        var n = 0;
        try { n = group.numProperties; } catch (e2) { n = 0; }
        for (i = 1; i <= n; i++) {
            var p = group.property(i);
            if (matches(p, names)) { return p; }
            if (p.numProperties && p.numProperties > 0) {
                var deep = A.findProp(p, names);
                if (deep) { return deep; }
            }
        }
        return null;
    };

    function describe(names) { return names[names.length - 1]; }

    /** Set a value (and/or expression) on a child property, warning — never throwing — if it is missing. */
    A.set = function (group, names, value, expression) {
        var prop = A.findProp(group, names);
        var where = "";
        try { where = group.name; } catch (e0) { where = "?"; }
        if (!prop) {
            A.warn("Property '" + describe(names) + "' not found on '" + where + "'.");
            return null;
        }
        if (value !== undefined && value !== null) {
            try { prop.setValue(value); } catch (e) {
                A.warn("Could not set '" + describe(names) + "' on '" + where + "': " + e.toString());
            }
        }
        if (expression) { A.expr(prop, expression, describe(names)); }
        return prop;
    };

    A.expr = function (prop, code, label) {
        if (!prop) { return; }
        if (!prop.canSetExpression) {
            A.warn("'" + label + "' does not accept expressions.");
            return;
        }
        try {
            prop.expression = code;
            if (prop.expressionError && prop.expressionError !== "") {
                A.warn("Expression on '" + label + "': " + prop.expressionError);
            }
        } catch (e) {
            A.warn("Expression on '" + label + "' failed: " + e.toString());
        }
    };

    /** Some percentage parameters are stored 0–255 internally; scale accordingly. */
    A.percentScale = function (prop) {
        try {
            if (prop && prop.hasMax && prop.maxValue > 100.5) { return prop.maxValue / 100; }
        } catch (e) { /* ignore */ }
        return 1;
    };

    A.setPercent = function (group, names, pct) {
        var prop = A.findProp(group, names);
        if (!prop) {
            A.warn("Property '" + describe(names) + "' not found.");
            return null;
        }
        try { prop.setValue(pct * A.percentScale(prop)); } catch (e) {
            A.warn("Could not set '" + describe(names) + "': " + e.toString());
        }
        return prop;
    };

    // ---------------------------------------------------------------- effects
    A.effects = function (layer) {
        return layer.property("ADBE Effect Parade");
    };

    A.uniqueEffectName = function (layer, base) {
        var parade = A.effects(layer);
        function taken(name) {
            for (var i = 1; i <= parade.numProperties; i++) {
                if (parade.property(i).name === name) { return true; }
            }
            return false;
        }
        if (!taken(base)) { return base; }
        var n = 2;
        while (taken(base + " " + n)) { n++; }
        return base + " " + n;
    };

    /** Add an effect; returns the effect (valid until the next effect is added). */
    A.addEffect = function (layer, matchName, name) {
        var parade = A.effects(layer);
        if (!parade.canAddProperty(matchName)) {
            throw new Error("This After Effects installation does not provide the effect '" + matchName + "'.");
        }
        var finalName = name ? A.uniqueEffectName(layer, name) : null;
        var fx = parade.addProperty(matchName);
        if (finalName) { fx.name = finalName; }
        return fx;
    };

    /** Re-fetch an effect by name (safe after other effects were added). */
    A.fx = function (layer, name) {
        return A.effects(layer).property(name);
    };

    A.slider = function (layer, name, value) {
        var fx = A.addEffect(layer, "ADBE Slider Control", name);
        A.set(fx, ["ADBE Slider Control-0001", "Slider"], value);
        return fx.name;
    };

    A.checkbox = function (layer, name, on) {
        var fx = A.addEffect(layer, "ADBE Checkbox Control", name);
        A.set(fx, ["ADBE Checkbox Control-0001", "Checkbox"], on ? 1 : 0);
        return fx.name;
    };

    A.colorControl = function (layer, name, color) {
        var fx = A.addEffect(layer, "ADBE Color Control", name);
        A.set(fx, ["ADBE Color Control-0001", "Color"], color);
        return fx.name;
    };

    // -------------------------------------------------------------- dispatch
    /**
     * Register an action.
     *   id    — "category.name", must match `action` in src/shared/presets.ts
     *   label — shown in Edit ▸ Undo
     *   fn    — function (comp, params) → { message: string }
     */
    A.register = function (id, label, fn) {
        A.actions[id] = { label: label, run: fn };
    };

    A.run = function (action, params) {
        A._warnings = [];
        A._created = [];
        var entry = A.actions[action];
        if (!entry) {
            return A.stringify({ ok: false, error: "Unknown action '" + action + "'. Reload the panel." });
        }
        var undoOpen = false;
        try {
            var comp = A.activeComp();
            app.beginUndoGroup("Aura FX: " + entry.label);
            undoOpen = true;
            var res = entry.run(comp, params || {}) || {};
            app.endUndoGroup();
            undoOpen = false;
            return A.stringify({
                ok: true,
                message: res.message || (entry.label + " applied"),
                warnings: A._warnings,
                created: A._created
            });
        } catch (e) {
            if (undoOpen) {
                try { app.endUndoGroup(); } catch (e2) { /* ignore */ }
            }
            var msg = (e && e.message) ? e.message : String(e);
            return A.stringify({
                ok: false,
                error: msg,
                line: (e && e.line) ? e.line : null,
                warnings: A._warnings,
                partial: A._created.length > 0
            });
        }
    };

    /** Lightweight state snapshot polled by the panel's status bar. */
    A.context = function () {
        try {
            var item = app.project ? app.project.activeItem : null;
            var info = { ok: true, version: A.version, host: app.version, hasComp: false };
            if (item && item instanceof CompItem) {
                var sel = item.selectedLayers;
                var types = { text: 0, shape: 0, other: 0 };
                for (var i = 0; i < sel.length; i++) {
                    if (sel[i] instanceof TextLayer) { types.text++; }
                    else if (sel[i] instanceof ShapeLayer) { types.shape++; }
                    else { types.other++; }
                }
                info.hasComp = true;
                info.comp = {
                    name: item.name,
                    width: item.width,
                    height: item.height,
                    fps: Math.round(item.frameRate * 100) / 100,
                    duration: Math.round(item.duration * 100) / 100,
                    time: Math.round(item.time * 100) / 100
                };
                info.selection = {
                    layers: sel.length,
                    text: types.text,
                    shape: types.shape,
                    other: types.other,
                    properties: item.selectedProperties.length
                };
            }
            return A.stringify(info);
        } catch (e) {
            return A.stringify({ ok: false, error: String(e) });
        }
    };
}(AURA));
