/* @ts-self-types="./parsanol.d.ts" */

/**
 * A verified PARG artifact exposed to JavaScript: checksum-verified
 * load, native parse, bindings application, embedded-suite runs and
 * the binding-requirements schema (PN 2/4).
 */
export class PargArtifactJs {
    static __wrap(ptr) {
        const obj = Object.create(PargArtifactJs.prototype);
        obj.__wbg_ptr = ptr;
        PargArtifactJsFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PargArtifactJsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_pargartifactjs_free(ptr, 0);
    }
    /**
     * Apply an entry's DECLARED bindings artifact (parsanol-ruby#432)
     * to a parsanol-shape tree. The bindings artifact is verified
     * (kind, checksum, `ts` target, binding version) and pair-checked
     * against this parse artifact by grammar source hash before the
     * shared apply core runs.
     * @param {string} bindings_json
     * @param {string} entry
     * @param {string} shape_json
     * @returns {string}
     */
    applyBindingsArtifact(bindings_json, entry, shape_json) {
        let ptr0, len0, ptr1, len1, ptr2, len2;
        try {
            ptr0 = passStringToWasm0(bindings_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(shape_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len2 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr2) { wasm.__wbindgen_free(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_applyBindingsArtifact(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Apply an entry's bindings to a parsanol-shape tree (JSON text).
     * @param {string} entry
     * @param {string} shape_json
     * @returns {string}
     */
    applyBindings(entry, shape_json) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(shape_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_applyBindings(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Declared entry point names, sorted.
     * @returns {string[]}
     */
    entryNames() {
        const ret = wasm.pargartifactjs_entryNames(this.__wbg_ptr);
        var v1 = getArrayJsValueFromWasm0(ret[0], ret[1]);
        wasm.__wbindgen_free(ret[0], ret[1] * 4, 4);
        return v1;
    }
    /**
     * The WHOLE envelope as JSON text; on a packed artifact every
     * entry's grammar body decodes here.
     * @returns {string}
     */
    envelopeJson() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.pargartifactjs_envelopeJson(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * Lower the artifact to a constrained-decoder grammar form
     * (`target`: "xgrammar" | "llguidance"); `recovery` lowers each
     * declared resync pattern as an escape alternative at the
     * repetition spine. Rust is the authoritative lowering — TS
     * inherits it through this surface instead of a per-language port.
     * @param {string} target
     * @param {boolean} recovery
     * @returns {string}
     */
    export(target, recovery) {
        const val2 = +recovery;
        const ptr0 = passStringToWasm0(target, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.pargartifactjs_export(this.__wbg_ptr, ptr0, len0, val2);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Load and digest-verify a PACKED artifact (format v2). An entry's
     * grammar decodes on its first use. The JS door is the free function
     * `packedArtifactFromBytes`: wasm-bindgen places an associated
     * function on the prototype, where a factory cannot be called.
     * @param {Uint8Array | number[]} bytes
     * @returns {PargArtifactJs}
     */
    static from_bytes(bytes) {
        const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.pargartifactjs_from_bytes(ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return PargArtifactJs.__wrap(ret[0]);
    }
    /**
     * Emit a render variant against a bound attribute map (rs#459
     * slice 2 — the graduated generation path). `model_json` is the
     * bound map as JSON text (what `parseAndBind` returns). Rust is
     * the authoritative lowering; TS inherits it through this surface
     * instead of a per-language renderer.
     * @param {string} variant
     * @param {string} model_json
     * @returns {string}
     */
    generate(variant, model_json) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(variant, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(model_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_generate(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Load and checksum-verify an artifact envelope.
     * @param {string} artifact_json
     */
    constructor(artifact_json) {
        const ptr0 = passStringToWasm0(artifact_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.pargartifactjs_new(ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        PargArtifactJsFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Open an edit-aware parse session over `entry` (parsanol-rs#1208).
     *
     * The session owns its current text (initially empty) and re-parses
     * edits incrementally through the engine's retained walker session
     * (`IncrementalParser`, the keystroke lane): `edit(offset,
     * deleteLen, insert)` splices the text and re-parses only the region
     * the edit touched, and `parseShape` / `parseShapeBinary` return the
     * same shaped-tree wire a fresh parse of that text returns
     * (byte-identical). The first edit — e.g. `edit(0, 0, document)` —
     * is a cold parse.
     *
     * An entry with an ascii-state-match policy still opens a session:
     * every edit is a full parse through the artifact's own path (the
     * same tree and error surface, no reuse).
     * @param {string} entry
     * @returns {PargSessionJs}
     */
    openSession(entry) {
        const ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.pargartifactjs_openSession(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return PargSessionJs.__wrap(ret[0]);
    }
    /**
     * Parse and bind in one step: the bound attribute hash as JSON.
     *
     * Returns `{}` when the entry declares no `bindings` block — the
     * parse succeeded, there was simply nothing to bind.
     * @param {string} entry
     * @param {string} input
     * @returns {string}
     */
    parseAndBind(entry, input) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_parseAndBind(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Parse an entry and return the `PSW1` binary shaped-tree wire,
     * taking the input as UTF-8 bytes (rs#1209). The JS runtime encodes
     * its string with `TextEncoder.encodeInto` into a reusable buffer
     * and passes the bytes: wasm-bindgen's `&str` ABI copies an ASCII
     * string byte-by-byte in a JS loop (~3 ns/char), the `&[u8]` ABI a
     * native `memcpy`. The bytes must be valid UTF-8; the result is
     * byte-identical to `parseShapeBinary`. Returns the same
     * `Uint8Array`.
     * @param {string} entry
     * @param {Uint8Array | number[]} input
     * @returns {Uint8Array}
     */
    parseShapeBinaryUtf8(entry, input) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passArray8ToWasm0(input, wasm.__wbindgen_malloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_parseShapeBinaryUtf8(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    /**
     * Parse an entry and return the `PSW1` binary shaped-tree wire
     * (rs#1172's wire, rs#1189's wasm door) as a `Uint8Array`. The bytes
     * decode (`parsanol::parg::binary_wire::decode`) to the same tree as
     * `parseShape`'s JSON text, byte-identically.
     * @param {string} entry
     * @param {string} input
     * @returns {Uint8Array}
     */
    parseShapeBinary(entry, input) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_parseShapeBinary(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v3 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v3;
    }
    /**
     * Structured parse diagnostic (rs#1010): `{"ok": true, "shape": ...}`
     * on acceptance, `{"ok": false, "diagnostic": {code, offset, line,
     * column, expected, rule_path, message, severity}}` on a syntax
     * rejection. Runtime aborts still throw.
     * @param {string} entry
     * @param {string} input
     * @returns {string}
     */
    parseShapeDiagnostic(entry, input) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_parseShapeDiagnostic(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Best-effort recovery: success returns
     * `{"ok": true, "shape": ...}`; failure returns
     * `{"ok": false, "captures": ..., "error": ..., "consumed_upto"}`.
     * @param {string} entry
     * @param {string} input
     * @returns {string}
     */
    parseShapeRecovering(entry, input) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_parseShapeRecovering(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Explicit finite VM atom-depth budget (1..=8192), local to this call.
     * The default API keeps its 1024-call WASM guard. This does not change the
     * rule-recursion or shape-JSON budgets, nor guarantee a host stack size.
     * @param {string} entry
     * @param {string} input
     * @param {string} compatibility
     * @param {string} reporter
     * @param {number} max_call_depth
     * @returns {string}
     */
    parseShapeWithCallDepth(entry, input, compatibility, reporter, max_call_depth) {
        const val5 = +max_call_depth;
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(compatibility, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passStringToWasm0(reporter, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len3 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr3) { wasm.__wbindgen_free(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.__wbindgen_free(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_parseShapeWithCallDepth(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, val5);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Explicit compatibility without changing parseShape defaults.
     * The JSON envelope contains either shape or causal error diagnostics;
     * it does not claim best-effort recovery captures.
     * @param {string} entry
     * @param {string} input
     * @param {string} compatibility
     * @returns {string}
     */
    parseShapeWithCompatibility(entry, input, compatibility) {
        let ptr0, len0, ptr1, len1, ptr2, len2;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(compatibility, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len2 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr2) { wasm.__wbindgen_free(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_parseShapeWithCompatibility(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Explicit reporter without changing existing parseShape defaults.
     * Compatibility is "strict" or "parslet"; reporter is "default" or
     * "deepest". The owned JSON result uses the existing shape/error envelope.
     * @param {string} entry
     * @param {string} input
     * @param {string} compatibility
     * @param {string} reporter
     * @returns {string}
     */
    parseShapeWithReporter(entry, input, compatibility, reporter) {
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(compatibility, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passStringToWasm0(reporter, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len3 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr3) { wasm.__wbindgen_free(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.__wbindgen_free(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_parseShapeWithReporter(this.__wbg_ptr, ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Parse an entry with the native engine; returns the parsanol-shape
     * tree as JSON text. The text is rendered directly from the shaped
     * AST (`PargArtifact::parse_shape_json`, rs#1189) — byte-identical to
     * `serde_json::to_string` of the `parse_shape` value, without
     * materializing the intermediate `serde_json::Value` tree.
     * @param {string} entry
     * @param {string} input
     * @returns {string}
     */
    parseShape(entry, input) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pargartifactjs_parseShape(this.__wbg_ptr, ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Run the artifact's embedded tests; returns the failure list as
     * JSON (empty array means green).
     * @returns {string}
     */
    runTests() {
        const ret = wasm.pargartifactjs_runTests(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The runtime envelope as JSON text (rs#1209): the members a runtime
     * needs at construction, WITHOUT the entry grammar bodies and
     * WITHOUT the compile-time metadata (`lint`, `source`, `docs`,
     * `tests`), which stay in their lazy blocks. Unlike
     * `smallEnvelopeJson`, this never materializes metadata, so a packed
     * load neither decodes those blocks nor serializes them.
     * @returns {string}
     */
    runtimeEnvelopeJson() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.pargartifactjs_runtimeEnvelopeJson(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * The binding-requirements schema as TypeScript source.
     * @returns {string}
     */
    schemaTypescript() {
        const ret = wasm.pargartifactjs_schemaTypescript(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The binding-requirements schema as JSON text.
     * @returns {string}
     */
    schema() {
        const ret = wasm.pargartifactjs_schema(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * The semantics hash (ruby#377): sha256 over the canonicalized
     * envelope minus the producer set — byte-stable across re-bakes
     * by a newer compiler when the grammar is unchanged. `undefined`
     * on artifacts baked before the field existed.
     * @returns {string | undefined}
     */
    semanticsHash() {
        const ret = wasm.pargartifactjs_semanticsHash(this.__wbg_ptr);
        return ret;
    }
    /**
     * The envelope WITHOUT the entry grammar bodies, as JSON text (the
     * whole envelope on a JSON load): what a caller needs at
     * construction -- the scalars, the entries' roots and bindings, the
     * preprocess steps and tables, the tests.
     * @returns {string}
     */
    smallEnvelopeJson() {
        let deferred1_0;
        let deferred1_1;
        try {
            const ret = wasm.pargartifactjs_smallEnvelopeJson(this.__wbg_ptr);
            deferred1_0 = ret[0];
            deferred1_1 = ret[1];
            return getStringFromWasm0(ret[0], ret[1]);
        } finally {
            wasm.__wbindgen_free(deferred1_0, deferred1_1, 1);
        }
    }
    /**
     * The embedded PARG source text (compile-time metadata): decoded
     * from its lazy block on this call. `undefined` when the artifact
     * carries no source.
     * @returns {string | undefined}
     */
    sourceText() {
        const ret = wasm.pargartifactjs_sourceText(this.__wbg_ptr);
        let v1;
        if (ret[0] !== 0) {
            v1 = getStringFromWasm0(ret[0], ret[1]);
            wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        }
        return v1;
    }
}
if (Symbol.dispose) PargArtifactJs.prototype[Symbol.dispose] = PargArtifactJs.prototype.free;

/**
 * An edit-aware parse session over one entry of a PARG artifact
 * (parsanol-rs#1208).
 *
 * Open with `artifact.openSession(entry)`. The session owns its current
 * text (initially empty): `edit(offset, deleteLen, insert)` replaces
 * the UTF-16 span `[offset, offset + deleteLen)` of that text with
 * `insert` and re-parses through the engine's retained walker session
 * (`IncrementalParser`, the keystroke lane), re-parsing only the region
 * the edit touched. The first edit — e.g. `edit(0, 0, document)` — is a
 * cold parse.
 *
 * `parseShape()` / `parseShapeBinary()` return the shaped tree of the
 * session's current text in the same wires a fresh
 * `PargArtifactJs.parseShape` / `parseShapeBinary` of that text returns
 * (byte-identical). The retained tree is adopted into the session's
 * scratch arena and normalized there, so materializing the shape never
 * writes to the incremental session's arena.
 */
export class PargSessionJs {
    static __wrap(ptr) {
        const obj = Object.create(PargSessionJs.prototype);
        obj.__wbg_ptr = ptr;
        PargSessionJsFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        PargSessionJsFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_pargsessionjs_free(ptr, 0);
    }
    /**
     * Apply one edit and re-parse: replace the UTF-16 span
     * `[offset, offset + delete_len)` of the session's current text with
     * `insert`, then re-parse incrementally through the engine's retained
     * session (a cold parse for the first edit, or after a failed
     * parse). Offsets are JavaScript string indexes (UTF-16 code units,
     * the coordinates `String.prototype.slice` and the edit traces use);
     * ASCII text maps 1:1 to bytes.
     *
     * A syntax failure throws `Parse error: ...` and leaves the session
     * without a tree; the next edit re-seeds from the edited text. The
     * text is updated before the parse, so after a failed edit the
     * session's text is the spliced one.
     * @param {number} offset
     * @param {number} delete_len
     * @param {string} insert
     */
    edit(offset, delete_len, insert) {
        const val2 = +offset;
        const val3 = +delete_len;
        const ptr0 = passStringToWasm0(insert, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.pargsessionjs_edit(this.__wbg_ptr, val2, val3, ptr0, len0);
        if (ret[1]) {
            throw takeFromExternrefTable0(ret[0]);
        }
    }
    /**
     * The shaped tree of the session's current text as the `PSW1`
     * binary wire (byte-identical to
     * `PargArtifactJs.parseShapeBinary(entry, text)` of that text).
     * @returns {Uint8Array}
     */
    parseShapeBinary() {
        const ret = wasm.pargsessionjs_parseShapeBinary(this.__wbg_ptr);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v1 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
        return v1;
    }
    /**
     * The shaped tree of the session's current text as shape JSON text
     * (byte-identical to `PargArtifactJs.parseShape(entry, text)` of
     * that text).
     * @returns {string}
     */
    parseShape() {
        const ret = wasm.pargsessionjs_parseShape(this.__wbg_ptr);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Session counters of the most recent parse, as JSON text: `mode`
     * ("retained" | "fallback"), `reusable`, `input_len` (bytes), the
     * walker's memo counters (`hits`, `misses`, `entries`, `max_entries`,
     * `recycles`, `spliced_parses`, `spliced_deep`, `spliced_fastpath`)
     * and `cold` (the most recent parse ran without a previous tree).
     * @returns {string}
     */
    stats() {
        const ret = wasm.pargsessionjs_stats(this.__wbg_ptr);
        return ret;
    }
}
if (Symbol.dispose) PargSessionJs.prototype[Symbol.dispose] = PargSessionJs.prototype.free;

/**
 * WASM parser instance
 *
 * Create with `new WasmParser(grammarJson)` and parse with `parse(input)`.
 */
export class WasmParser {
    static __wrap(ptr) {
        const obj = Object.create(WasmParser.prototype);
        obj.__wbg_ptr = ptr;
        WasmParserFinalization.register(obj, obj.__wbg_ptr, obj);
        return obj;
    }
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        WasmParserFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_wasmparser_free(ptr, 0);
    }
    /**
     * Create a new parser from a PARG artifact envelope and entry name.
     *
     * The artifact's canonical checksum is verified before any parsing;
     * a mismatched or corrupt artifact is rejected (PN 2).
     *
     * # Arguments
     * * `artifact_json` - JSON text of the PARG artifact envelope
     * * `entry` - entry point name declared in the artifact
     * @param {string} artifact_json
     * @param {string} entry
     * @returns {WasmParser}
     */
    static fromArtifact(artifact_json, entry) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(artifact_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.wasmparser_fromArtifact(ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return WasmParser.__wrap(ret[0]);
    }
    /**
     * Create a new parser from a PACKED artifact (format v2) and an
     * entry name: the JS door is `wasmParserFromPackedArtifact`.
     * @param {Uint8Array | number[]} bytes
     * @param {string} entry
     * @returns {WasmParser}
     */
    static from_packed_artifact(bytes, entry) {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.wasmparser_from_packed_artifact(ptr0, len0, ptr1, len1);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return WasmParser.__wrap(ret[0]);
    }
    /**
     * Create a new parser from grammar JSON
     *
     * # Arguments
     * * `grammar_json` - JSON string representing the grammar
     *
     * # Returns
     * A new WasmParser instance
     *
     * # Throws
     * If the grammar JSON is invalid
     * @param {string} grammar_json
     */
    constructor(grammar_json) {
        const ptr0 = passStringToWasm0(grammar_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmparser_new(ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        this.__wbg_ptr = ret[0];
        WasmParserFinalization.register(this, this.__wbg_ptr, this);
        return this;
    }
    /**
     * Parse input and return JavaScript AST
     *
     * # Arguments
     * * `input` - The input string to parse
     *
     * # Returns
     * A JavaScript object representing the parsed AST
     *
     * # Throws
     * If parsing fails
     * @param {string} input
     * @returns {any}
     */
    parse(input) {
        const ptr0 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmparser_parse(this.__wbg_ptr, ptr0, len0);
        if (ret[2]) {
            throw takeFromExternrefTable0(ret[1]);
        }
        return takeFromExternrefTable0(ret[0]);
    }
    /**
     * Parse and return flat array (for Opal compatibility)
     *
     * # Arguments
     * * `input` - The input string to parse
     *
     * # Returns
     * A Uint32Array containing the flattened AST
     *
     * # Throws
     * If parsing fails
     * @param {string} input
     * @returns {BigUint64Array}
     */
    parse_flat(input) {
        const ptr0 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wasmparser_parse_flat(this.__wbg_ptr, ptr0, len0);
        if (ret[3]) {
            throw takeFromExternrefTable0(ret[2]);
        }
        var v2 = getArrayU64FromWasm0(ret[0], ret[1]).slice();
        wasm.__wbindgen_free(ret[0], ret[1] * 8, 8);
        return v2;
    }
    /**
     * Parse and return JSON string
     *
     * # Arguments
     * * `input` - The input string to parse
     *
     * # Returns
     * A JSON string representing the parsed AST
     *
     * # Throws
     * If parsing fails
     * @param {string} input
     * @returns {string}
     */
    parse_json(input) {
        let deferred3_0;
        let deferred3_1;
        try {
            const ptr0 = passStringToWasm0(input, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len0 = WASM_VECTOR_LEN;
            const ret = wasm.wasmparser_parse_json(this.__wbg_ptr, ptr0, len0);
            var ptr2 = ret[0];
            var len2 = ret[1];
            if (ret[3]) {
                ptr2 = 0; len2 = 0;
                throw takeFromExternrefTable0(ret[2]);
            }
            deferred3_0 = ptr2;
            deferred3_1 = len2;
            return getStringFromWasm0(ptr2, len2);
        } finally {
            wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
        }
    }
}
if (Symbol.dispose) WasmParser.prototype[Symbol.dispose] = WasmParser.prototype.free;

/**
 * RFC 8785 (JCS) canonical JSON of a value tree (JSON text in, canonical
 * text out): object keys sorted by UTF-16 code unit, no whitespace,
 * floats in the ECMAScript spelling — the cross-runtime canonical form
 * every runtime reproduces for the same value map.
 * @param {string} value_json
 * @returns {string}
 */
export function canonicalJson(value_json) {
    let deferred3_0;
    let deferred3_1;
    try {
        const ptr0 = passStringToWasm0(value_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.canonicalJson(ptr0, len0);
        var ptr2 = ret[0];
        var len2 = ret[1];
        if (ret[3]) {
            ptr2 = 0; len2 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred3_0 = ptr2;
        deferred3_1 = len2;
        return getStringFromWasm0(ptr2, len2);
    } finally {
        wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
    }
}

/**
 * The lowercase hex sha256 of `canonicalJson`: the canonical gate a
 * runtime checks its own value map against.
 * @param {string} value_json
 * @returns {string}
 */
export function canonicalSha256(value_json) {
    let deferred3_0;
    let deferred3_1;
    try {
        const ptr0 = passStringToWasm0(value_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.canonicalSha256(ptr0, len0);
        var ptr2 = ret[0];
        var len2 = ret[1];
        if (ret[3]) {
            ptr2 = 0; len2 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred3_0 = ptr2;
        deferred3_1 = len2;
        return getStringFromWasm0(ptr2, len2);
    } finally {
        wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
    }
}

/**
 * Compile PARG source to a checksummed artifact — the playground's
 * compiler-in-the-browser (site#19). Single-file grammars: `use`
 * imports have no filesystem here and reject with the merge error.
 * @param {string} source
 * @returns {string}
 */
export function compileSource(source) {
    let deferred3_0;
    let deferred3_1;
    try {
        const ptr0 = passStringToWasm0(source, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.compileSource(ptr0, len0);
        var ptr2 = ret[0];
        var len2 = ret[1];
        if (ret[3]) {
            ptr2 = 0; len2 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred3_0 = ptr2;
        deferred3_1 = len2;
        return getStringFromWasm0(ptr2, len2);
    } finally {
        wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
    }
}

/**
 * The normative text export (parsanol-rs#902): an artifact envelope
 * (`envelope_json`) rendered in `format` ("abnf" | "ebnf") — RFC 5234
 * ABNF or W3C XML EBNF, the grammar document published beside the
 * artifact. A pure function of the envelope: the same artifact bytes render
 * the same text, the `##` doc comments and the checksum header included. A
 * construct no dialect spells throws naming it — never a silent drop.
 * @param {string} envelope_json
 * @param {string} format
 * @returns {string}
 */
export function exportText(envelope_json, format) {
    let deferred4_0;
    let deferred4_1;
    try {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(envelope_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(format, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.exportText(ptr0, len0, ptr1, len1);
        var ptr3 = ret[0];
        var len3 = ret[1];
        if (ret[3]) {
            ptr3 = 0; len3 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred4_0 = ptr3;
        deferred4_1 = len3;
        return getStringFromWasm0(ptr3, len3);
    } finally {
        wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
    }
}

/**
 * Lower a JSON Schema (JSON text) to a checksummed PARG artifact (JSON
 * text): the browser-side MaskBench front door (rs#1227). A construct
 * outside the exact subset rejects naming the construct.
 * @param {string} schema_json
 * @returns {string}
 */
export function jsonschemaToParg(schema_json) {
    let deferred3_0;
    let deferred3_1;
    try {
        const ptr0 = passStringToWasm0(schema_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.jsonschemaToParg(ptr0, len0);
        var ptr2 = ret[0];
        var len2 = ret[1];
        if (ret[3]) {
            ptr2 = 0; len2 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred3_0 = ptr2;
        deferred3_1 = len2;
        return getStringFromWasm0(ptr2, len2);
    } finally {
        wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
    }
}

/**
 * Verify a JSON artifact with the JSON load's own tiers, then pack it
 * (format v2). The bytes load through `packedArtifactFromBytes` and
 * `wasmParserFromPackedArtifact`.
 * @param {string} artifact_json
 * @returns {Uint8Array}
 */
export function packArtifact(artifact_json) {
    const ptr0 = passStringToWasm0(artifact_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.packArtifact(ptr0, len0);
    if (ret[3]) {
        throw takeFromExternrefTable0(ret[2]);
    }
    var v2 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
    wasm.__wbindgen_free(ret[0], ret[1] * 1, 1);
    return v2;
}

/**
 * Load and digest-verify a PACKED artifact (format v2): the bytes
 * `packArtifact` produced. An entry's grammar decodes on its first use.
 * @param {Uint8Array | number[]} bytes
 * @returns {PargArtifactJs}
 */
export function packedArtifactFromBytes(bytes) {
    const ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.packedArtifactFromBytes(ptr0, len0);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return PargArtifactJs.__wrap(ret[0]);
}

/**
 * Lower a regex (full-match semantics) to a checksummed PARG artifact
 * (JSON text).
 * @param {string} pattern
 * @returns {string}
 */
export function regexToParg(pattern) {
    let deferred3_0;
    let deferred3_1;
    try {
        const ptr0 = passStringToWasm0(pattern, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.regexToParg(ptr0, len0);
        var ptr2 = ret[0];
        var len2 = ret[1];
        if (ret[3]) {
            ptr2 = 0; len2 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred3_0 = ptr2;
        deferred3_1 = len2;
        return getStringFromWasm0(ptr2, len2);
    } finally {
        wasm.__wbindgen_free(deferred3_0, deferred3_1, 1);
    }
}

/**
 * The reverse writer: a value map (`values_json`) rendered through the
 * emission templates keyed by its attributes (`templates_json`, the
 * object `{"attribute": "{field} ..."`), in the map's own order. A value
 * with no template, or a template naming an absent field, throws — the
 * writer never drops a value silently.
 * @param {string} values_json
 * @param {string} templates_json
 * @returns {string}
 */
export function renderTemplates(values_json, templates_json) {
    let deferred4_0;
    let deferred4_1;
    try {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(values_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(templates_json, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.renderTemplates(ptr0, len0, ptr1, len1);
        var ptr3 = ret[0];
        var len3 = ret[1];
        if (ret[3]) {
            ptr3 = 0; len3 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred4_0 = ptr3;
        deferred4_1 = len3;
        return getStringFromWasm0(ptr3, len3);
    } finally {
        wasm.__wbindgen_free(deferred4_0, deferred4_1, 1);
    }
}

/**
 * Install the panic hook (better panic messages in the console).
 *
 * The glue's real bootstrap is the DEFAULT export —
 * `__wbg_init(module_or_path?)` / `initSync` — which calls this on
 * its way up; calling it directly is only needed outside the
 * bootstrap. It is deliberately NOT named `init`: that name in the
 * generated d.ts typed the bootstrap as `() => void` and hid the
 * real signatures (rs#308).
 */
export function setPanicHook() {
    wasm.setPanicHook();
}

/**
 * A parser over one entry of a PACKED artifact (format v2): the digest
 * over the bytes is verified before any parsing, and the entry's
 * grammar decodes here, once.
 *
 * # Arguments
 * * `bytes` - the packed artifact (`packArtifact` produced it)
 * * `entry` - entry point name declared in the artifact
 * @param {Uint8Array | number[]} bytes
 * @param {string} entry
 * @returns {WasmParser}
 */
export function wasmParserFromPackedArtifact(bytes, entry) {
    let ptr0, len0, ptr1, len1;
    try {
        ptr0 = passArray8ToWasm0(bytes, wasm.__wbindgen_malloc);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(entry, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.__wbindgen_free(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.__wbindgen_free(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.wasmParserFromPackedArtifact(ptr0, len0, ptr1, len1);
    if (ret[2]) {
        throw takeFromExternrefTable0(ret[1]);
    }
    return WasmParser.__wrap(ret[0]);
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_string_get_7ce8eee7fd327545: function(arg0, arg1) {
            const obj = arg1;
            const ret = typeof(obj) === 'string' ? obj : undefined;
            var ptr1 = isLikeNone(ret) ? 0 : passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            var len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
            getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
        },
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_error_757e9472f8410341: function(arg0, arg1) {
            let deferred0_0;
            let deferred0_1;
            try {
                deferred0_0 = arg0;
                deferred0_1 = arg1;
                console.error(getStringFromWasm0(arg0, arg1));
            } finally {
                wasm.__wbindgen_free(deferred0_0, deferred0_1, 1);
            }
        },
        __wbg_getRandomValues_8b6f1f663e6f188d: function() { return handleError(function (arg0, arg1) {
            globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
        }, arguments); },
        __wbg_new_37eb45aaf5eeb820: function() {
            const ret = new Array();
            return ret;
        },
        __wbg_new_787b9fb330d55d78: function(arg0, arg1) {
            const ret = new Error(getStringFromWasm0(arg0, arg1));
            return ret;
        },
        __wbg_new_bb74001155cb8ca8: function() {
            const ret = new Error();
            return ret;
        },
        __wbg_new_cd4348290afae586: function() {
            const ret = new Object();
            return ret;
        },
        __wbg_now_463ac581d2fc7ea3: function() {
            const ret = Date.now();
            return ret;
        },
        __wbg_push_c9f4893fc209f768: function(arg0, arg1) {
            const ret = arg0.push(arg1);
            return ret;
        },
        __wbg_set_2793479888329cb6: function() { return handleError(function (arg0, arg1, arg2) {
            const ret = Reflect.set(arg0, arg1, arg2);
            return ret;
        }, arguments); },
        __wbg_set_name_822e3903f3184979: function(arg0, arg1, arg2) {
            arg0.name = getStringFromWasm0(arg1, arg2);
        },
        __wbg_stack_575c4e0918581b9c: function(arg0, arg1) {
            const ret = arg1.stack;
            const ptr1 = passStringToWasm0(ret, wasm.__wbindgen_malloc, wasm.__wbindgen_realloc);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
            getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
        },
        __wbg_stringify_0a0fbf2ef722380a: function() { return handleError(function (arg0) {
            const ret = JSON.stringify(arg0);
            return ret;
        }, arguments); },
        __wbindgen_generic_0000000000000001: function(arg0) {
            // Cast intrinsic for `F64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_generic_0000000000000002: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./parsanol_bg.js": import0,
    };
}

const PargArtifactJsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_pargartifactjs_free(ptr, 1));
const PargSessionJsFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_pargsessionjs_free(ptr, 1));
const WasmParserFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_wasmparser_free(ptr, 1));

function addToExternrefTable0(obj) {
    const idx = wasm.__externref_table_alloc();
    wasm.__wbindgen_externrefs.set(idx, obj);
    return idx;
}

function getArrayJsValueFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    const mem = getDataViewMemory0();
    const result = [];
    for (let i = ptr; i < ptr + 4 * len; i += 4) {
        result.push(wasm.__wbindgen_externrefs.get(mem.getUint32(i, true)));
    }
    wasm.__externref_drop_slice(ptr, len);
    return result;
}

function getArrayU64FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getBigUint64ArrayMemory0().subarray(ptr / 8, ptr / 8 + len);
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedBigUint64ArrayMemory0 = null;
function getBigUint64ArrayMemory0() {
    if (cachedBigUint64ArrayMemory0 === null || cachedBigUint64ArrayMemory0.byteLength === 0) {
        cachedBigUint64ArrayMemory0 = new BigUint64Array(wasm.memory.buffer);
    }
    return cachedBigUint64ArrayMemory0;
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function handleError(f, args) {
    try {
        return f.apply(this, args);
    } catch (e) {
        const idx = addToExternrefTable0(e);
        wasm.__wbindgen_exn_store(idx);
    }
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.__externref_table_dealloc(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedBigUint64ArrayMemory0 = null;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.__wbindgen_start();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('parsanol_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
