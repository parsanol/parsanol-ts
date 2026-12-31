// Shared artifact/runtime behavior; engine loading and host I/O live in entries.
import { decodeShapeBinary } from "./shape-binary.js";
// rs#1209: the UTF-8 byte door. A JS string reaches wasm through
// wasm-bindgen's `&str` ABI that copies ASCII byte-by-byte in a JS loop
// (~3 ns/char); encoding with TextEncoder into a reusable buffer and
// passing the bytes lets the `&[u8]` ABI copy with a native memcpy.
const UTF8_ENCODER = new TextEncoder();
let utf8Scratch = new Uint8Array(4096);
function utf8Input(input) {
    const length = input.length;
    if (utf8Scratch.length < length) {
        utf8Scratch = new Uint8Array(Math.max(length, utf8Scratch.length * 2));
    }
    let result = UTF8_ENCODER.encodeInto(input, utf8Scratch);
    if (result.read < length) {
        // Non-ASCII text needs up to 3 bytes per UTF-16 code unit.
        utf8Scratch = new Uint8Array(length * 3);
        result = UTF8_ENCODER.encodeInto(input, utf8Scratch);
    }
    return utf8Scratch.subarray(0, result.written);
}
/** The packed artifact's magic (format v2): the ASCII bytes `PARGBIN1`. */
export const PACKED_MAGIC = Uint8Array.from([0x50, 0x41, 0x52, 0x47, 0x42, 0x49, 0x4e, 0x31]);
/** Whether `data` opens as a packed artifact (format v2). */
export function isPackedArtifact(data) {
    if (data.length < PACKED_MAGIC.length)
        return false;
    for (let index = 0; index < PACKED_MAGIC.length; index++) {
        if (data[index] !== PACKED_MAGIC[index])
            return false;
    }
    return true;
}
const PACKED_ABI_MISSING = "the loaded engine predates the packed artifact ABI (parsanol >= 1.7.0)";
export const CANONICAL_ABI_MISSING = "the loaded engine predates the canonical gate and reverse writer (parsanol >= 1.8.1)";
function loadArtifact(module, source) {
    if (typeof source === "string")
        return new module.PargArtifactJs(source);
    const fromBytes = module.packedArtifactFromBytes;
    if (typeof fromBytes !== "function")
        throw new Error(PACKED_ABI_MISSING);
    return fromBytes.call(module, source);
}
/** Whether the engine carries the packed-artifact ABI (format v2). */
export function packedAvailable(module) {
    return typeof module.packedArtifactFromBytes === "function"
        && typeof module.packArtifact === "function";
}
export function packedArtifactOf(module) {
    const pack = module.packArtifact;
    if (typeof pack !== "function")
        throw new Error(PACKED_ABI_MISSING);
    return pack.bind(module);
}
/** Whether the engine carries the canonical-gate and reverse-writer ABI
 * (parsanol >= 1.8.1): RFC 8785, its sha256, and the emission templates. */
export function canonicalAvailable(module) {
    return typeof module.canonicalJson === "function"
        && typeof module.canonicalSha256 === "function"
        && typeof module.renderTemplates === "function";
}
/** `canonicalJson` bound to one engine instance. */
export function canonicalJsonOf(module) {
    const call = module.canonicalJson;
    if (typeof call !== "function")
        throw new Error(CANONICAL_ABI_MISSING);
    return call.bind(module);
}
/** `canonicalSha256` bound to one engine instance. */
export function canonicalSha256Of(module) {
    const call = module.canonicalSha256;
    if (typeof call !== "function")
        throw new Error(CANONICAL_ABI_MISSING);
    return call.bind(module);
}
/** `renderTemplates` bound to one engine instance. */
export function renderTemplatesOf(module) {
    const call = module.renderTemplates;
    if (typeof call !== "function")
        throw new Error(CANONICAL_ABI_MISSING);
    return call.bind(module);
}
export const TEXT_EXPORT_ABI_MISSING = "the loaded engine predates the normative text export (parsanol-rs#902; newer than 1.8.4)";
/** Whether the engine carries the normative text export ABI
 * (`exportText`). */
export function textExportAvailable(module) {
    return typeof module.exportText === "function";
}
/** `exportText` bound to one engine instance. */
export function exportTextOf(module) {
    const call = module.exportText;
    if (typeof call !== "function")
        throw new Error(TEXT_EXPORT_ABI_MISSING);
    return call.bind(module);
}
function artifactDoor(module, door) {
    const prototype = module.PargArtifactJs.prototype;
    return prototype?.[door];
}
/** Whether the engine's artifact carries the PSW1 binary shaped-tree wire
 * (`parseShapeBinary`, parsanol-rs#1189). When absent, `parseShape` reads
 * the JSON wire as before. */
export function shapeBinaryAvailable(module) {
    return typeof artifactDoor(module, "parseShapeBinary") === "function";
}
export const SESSION_ABI_MISSING = "the loaded engine predates the edit-aware parse session (parsanol-rs#1208; newer than 1.8.41)";
/** Whether the engine's artifact carries the edit-aware parse session
 * (`openSession`, parsanol-rs#1208). */
export function sessionAvailable(module) {
    return typeof artifactDoor(module, "openSession") === "function";
}
/**
 * An edit-aware parse session over one artifact entry (parsanol-rs#1208):
 * the engine's retained walker session (the keystroke lane,
 * `parse_with_edit_retained`) splices only the edited region and keeps the
 * untouched subtrees and memo entries across edits. Open with
 * {@link PargRuntimeCore.openSession}.
 *
 * The session owns its current text, initially empty: `edit(offset,
 * deleteLen, insert)` replaces the UTF-16 span `[offset, offset +
 * deleteLen)` with `insert` and re-parses (the first edit — e.g.
 * `edit(0, 0, document)` — is a cold parse). `parseShape()` returns the
 * same tree a fresh `PargRuntime.parseShape` of the session's text
 * returns; `parseShapeBinary()` returns the PSW1 wire.
 */
export class PargSession {
    runtime;
    native;
    broken = false;
    disposed = false;
    /** @internal Constructed by PargRuntimeCore.openSession. */
    constructor(runtime, session) {
        this.runtime = runtime;
        this.native = session;
    }
    live() {
        if (this.disposed)
            throw new Error("session already disposed");
        if (this.broken)
            throw new Error("session was invalidated by an engine trap; open a new session");
        return this.native;
    }
    guard(call) {
        const session = this.live();
        try {
            return call(session);
        }
        catch (error) {
            if (isEngineTrap(error)) {
                this.broken = true;
                this.runtime.noteEngineTrap(error);
            }
            return rethrowNative(error);
        }
    }
    /** Apply one edit and re-parse: replace the UTF-16 span `[offset,
     * offset + deleteLen)` of the session's text with `insert` (JavaScript
     * string indexes, the coordinates `String.prototype.slice` and the edit
     * traces use). The first edit — e.g. `edit(0, 0, document)` — is a cold
     * parse. Throws on a syntax error; the session keeps the spliced text
     * and recovers on the next edit. */
    edit(offset, deleteLen, insert) {
        if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(deleteLen) || deleteLen < 0) {
            throw new RangeError("edit offset and deleteLen must be non-negative integers");
        }
        this.guard(session => session.edit(offset, deleteLen, insert));
    }
    /** The shaped tree of the session's current text: the same tree a fresh
     * {@link PargRuntimeCore.parseShape} of that text returns. */
    parseShape() {
        return this.guard(session => {
            if (typeof session.parseShapeBinary === "function") {
                return decodeShapeBinary(session.parseShapeBinary());
            }
            return JSON.parse(session.parseShape());
        });
    }
    /** The PSW1 binary shaped-tree wire of the session's current text (the
     * bytes `parseShape` decodes). Throws when the engine predates the
     * binary door. */
    parseShapeBinary() {
        return this.guard(session => {
            if (typeof session.parseShapeBinary !== "function") {
                throw new Error("native engine does not expose the PSW1 binary shape wire");
            }
            return session.parseShapeBinary();
        });
    }
    /** Session counters of the most recent parse. */
    stats() {
        return JSON.parse(this.guard(session => session.stats()));
    }
    /** Release the native session. Idempotent. */
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        if (this.broken)
            return;
        try {
            this.native.free?.();
        }
        catch { /* a trap skipped the Rust drop; GC reclaims */ }
    }
}
export const CONSTRAINED_EXPORT_ABI_MISSING = "the loaded engine predates the constrained-decoding export (parsanol >= 0.20.16)";
/** Whether the engine's artifact carries the constrained-decoding export
 * (`export`). */
export function exportAvailable(module) {
    return typeof artifactDoor(module, "export") === "function";
}
/** The artifact's `export`, as a function of an artifact handle. */
export function exportOf(module) {
    const call = artifactDoor(module, "export");
    if (typeof call !== "function")
        throw new Error(CONSTRAINED_EXPORT_ABI_MISSING);
    return (artifact, target, recovery) => call.call(artifact, target, recovery);
}
/** `exportGrammar` bound to one engine instance. The wasm carries the
 * lowering as an artifact method only, so the envelope enters through a
 * verified load: the artifact is built, lowered, and released here. */
export function exportGrammarOf(module) {
    const lower = exportOf(module);
    return (envelopeJson, target, recovery) => {
        const artifact = new module.PargArtifactJs(envelopeJson);
        try {
            return lower(artifact, target, recovery);
        }
        finally {
            try {
                artifact.free();
            }
            catch { /* a trap skipped the Rust drop; GC reclaims */ }
        }
    };
}
export const GENERATE_ABI_MISSING = "the loaded engine predates the render generation path (parsanol >= 0.20.19)";
/** Whether the engine's artifact carries the render generation path
 * (`generate`). */
export function generateAvailable(module) {
    return typeof artifactDoor(module, "generate") === "function";
}
/** The artifact's `generate`, as a function of an artifact handle. */
export function generateOf(module) {
    const call = artifactDoor(module, "generate");
    if (typeof call !== "function")
        throw new Error(GENERATE_ABI_MISSING);
    return (artifact, variant, modelJson) => call.call(artifact, variant, modelJson);
}
/** A native rule-recursion resource guard, distinct from syntax refusal. */
export class RecursionLimitExceeded extends Error {
    depth;
    maxDepth;
    category = "recursion_limit";
    constructor(depth, maxDepth, message) {
        super(message ?? `Recursion limit exceeded: depth ${depth}, limit ${maxDepth}`);
        this.depth = depth;
        this.maxDepth = maxDepth;
        this.name = "RecursionLimitExceeded";
    }
}
/** WASM VM-call budget, separate from the rule-reference recursion guard. */
export class CallDepthLimitExceeded extends Error {
    depth;
    maxDepth;
    category = "call_depth_limit";
    constructor(depth, maxDepth, message) {
        super(message ?? `VM call depth exceeded: depth ${depth}, limit ${maxDepth}`);
        this.depth = depth;
        this.maxDepth = maxDepth;
        this.name = "CallDepthLimitExceeded";
    }
}
/** Container nesting budget at the WASM binding shape-JSON bridge. */
export class ShapeDepthLimitExceeded extends Error {
    depth;
    maxDepth;
    category = "shape_depth_limit";
    constructor(depth, maxDepth, message) {
        super(message ?? `Binding shape depth exceeded: depth ${depth}, limit ${maxDepth}`);
        this.depth = depth;
        this.maxDepth = maxDepth;
        this.name = "ShapeDepthLimitExceeded";
    }
}
function nativeResource(value) {
    if (value === null || typeof value !== "object")
        return null;
    const wire = value;
    if (typeof wire["depth"] !== "number" || typeof wire["max_depth"] !== "number")
        return null;
    const message = typeof wire["message"] === "string" ? wire["message"] : undefined;
    if (wire["category"] === "recursion_limit")
        return new RecursionLimitExceeded(wire["depth"], wire["max_depth"], message);
    if (wire["category"] === "call_depth_limit")
        return new CallDepthLimitExceeded(wire["depth"], wire["max_depth"], message);
    if (wire["category"] === "shape_depth_limit")
        return new ShapeDepthLimitExceeded(wire["depth"], wire["max_depth"], message);
    return null;
}
function rethrowNative(error) { throw nativeResource(error) ?? error; }
/** The envelope's explicit schema version (rs#1007 / ruby#650): absent or
 * null is a legacy artifact (accepted); present must be MAJOR.MINOR.PATCH
 * whose major this runtime loads. */
export const SUPPORTED_SCHEMA_MAJOR = 1;
const SCHEMA_VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;
/** The artifact declares a schema_version this runtime cannot load. */
export class SchemaVersionError extends Error {
    constructor(message) {
        super(message);
        this.name = "SchemaVersionError";
    }
}
/** Reject an artifact schema_version this runtime does not load: mirrors
 * the engine's check (rs#1007) and the Ruby/Python loaders. */
export function validateSchemaVersion(schemaVersion) {
    if (schemaVersion === undefined || schemaVersion === null)
        return;
    const match = typeof schemaVersion === "string"
        ? SCHEMA_VERSION_PATTERN.exec(schemaVersion)
        : null;
    if (match === null) {
        throw new SchemaVersionError(`artifact schema_version ${JSON.stringify(schemaVersion)} is malformed ` +
            `(want MAJOR.MINOR.PATCH; this runtime supports ${SUPPORTED_SCHEMA_MAJOR}.x.y)`);
    }
    if (Number(match[1]) !== SUPPORTED_SCHEMA_MAJOR) {
        throw new SchemaVersionError(`artifact schema_version ${JSON.stringify(schemaVersion)} is not supported ` +
            `by this runtime (supports ${SUPPORTED_SCHEMA_MAJOR}.x.y) — ` +
            "upgrade parsanol or recompile the grammar");
    }
}
/** A host stack overflow (RangeError) or wasm trap (RuntimeError) inside a
 * native call. A trap unwinds the host frames without running the wasm
 * epilogues, so the instance's linear-memory stack pointer and allocator
 * state are no longer trustworthy: later calls on that instance can fail
 * with "memory access out of bounds" even for trivial input. */
export function isEngineTrap(error) {
    return error instanceof RangeError || error instanceof WebAssembly.RuntimeError;
}
/**
 * A loaded, checksum-verified PG artifact with its schema: the JSON
 * text, or the same artifact packed (format v2, engine >= 1.7.0).
 * Construction throws when the checksum -- the canonical one, or the
 * digest over the packed bytes -- does not verify.
 */
export class PargRuntimeCore {
    /** The native artifact handle. Replaced after an engine trap, when the
     * entry re-instantiates the wasm engine (see `isEngineTrap`). */
    artifact;
    renderSpec;
    entry;
    defaultEntry;
    disposed = false;
    /** parsanol-ts#5 provenance: SHA-256 of the .parg source text and the
     * compiler version. Null for artifacts compiled before these fields
     * existed (unverifiable, not stale). */
    sourceHash;
    compilerVersion;
    sourceValue;
    sourceLazy;
    /** ruby#377 semantics fingerprint: stable across producer metadata
     * (compiler_version, unicode_tables), so gates can tell "re-baked by
     * a newer compiler" from "the grammar changed". Null for artifacts
     * baked before the field existed (parsanol >= 1.3.117 / rs 0.19.14). */
    semanticsHash;
    /** The envelope as loaded. On a packed load it is the runtime envelope:
     * every member the runtime needs at construction, without the entries'
     * grammar bodies and without the compile-time metadata (`lint`,
     * `source`, `docs`, `tests`) — those stay in their lazy blocks and are
     * read through their own doors (rs#1209: `source` is fetched on first
     * access). On a JSON load it is the whole envelope parsed from the
     * text. */
    envelope;
    schemaValue = null;
    whole = null;
    artifactSource;
    engine;
    resetEngine;
    module;
    /** `resetEngine` drops a trapped engine so the next `engine()` call
     * instantiates a fresh one; entries without it keep the old behavior. */
    constructor(source, entry, engine, resetEngine) {
        const packed = typeof source !== "string";
        if (packed && !isPackedArtifact(source)) {
            throw new Error("not a packed artifact: the bytes do not open with the PARGBIN1 magic " +
                "(JSON text loads through new PargRuntime(text))");
        }
        this.artifactSource = source;
        this.engine = engine;
        this.resetEngine = resetEngine;
        this.module = engine();
        // The JSON text is checked for the Ruby-only routing answer BEFORE
        // the engine sees it. A packed load decodes only the small envelope
        // (no grammar body), so the same check runs on that. When the engine
        // carries the runtime-envelope door (rs#1209) the metadata-free
        // envelope is read directly: `smallEnvelopeJson` materializes the
        // compile-time metadata blocks, which construction never needs.
        let parsed;
        if (packed) {
            this.artifact = loadArtifact(this.module, source);
            const runtimeEnvelope = this.artifact.runtimeEnvelopeJson;
            parsed = JSON.parse(typeof runtimeEnvelope === "function"
                ? runtimeEnvelope.call(this.artifact)
                : this.artifact.smallEnvelopeJson());
        }
        else {
            parsed = JSON.parse(source);
        }
        this.envelope = parsed;
        validateSchemaVersion(parsed["schema_version"]);
        // Host-only artifacts (parsanol-ruby#129/#647): custom atoms bind Ruby
        // closures, so their grammars deserialize portably but parse only on a
        // Ruby runtime. Fail here, at the boundary, with the routing answer
        // instead of a wasm deserialization error deep in the atom tree.
        // State atoms are portable: `dynamic` alone parses here.
        if (parsed["host_only"] === true || parsed["customs"] !== undefined) {
            throw new Error("this artifact binds host-only custom atoms and parses only on a " +
                "Ruby runtime (parsanol-ruby#129)");
        }
        if (!packed)
            this.artifact = loadArtifact(this.module, source);
        this.renderSpec =
            parsed["render"] ?? {};
        // The compiler bakes default_entry: JSON key order is not preserved
        // across engines, so the sorted entry list cannot rederive it.
        this.defaultEntry = parsed["default_entry"] ?? null;
        this.sourceHash = parsed["source_hash"] ?? null;
        this.compilerVersion = parsed["compiler_version"] ?? null;
        this.sourceValue = parsed["source"] ?? null;
        // The runtime envelope omits `source` (compile-time metadata): read
        // it through the engine's `sourceText` door on first access.
        this.sourceLazy = packed && parsed["source"] === undefined;
        this.semanticsHash = parsed["semantics_hash"] ?? null;
        this.entry = entry ?? this.defaultEntry ?? this.artifact.entryNames()[0];
    }
    /** The binding-requirements schema: one record per entry (`root`,
     * `fields`, `examples`). Computed by the engine on first access: the
     * constructor does not pay the schema call at load (rs#1209). */
    get schema() {
        if (this.schemaValue === null) {
            this.schemaValue = JSON.parse(this.native(artifact => artifact.schema()));
        }
        return this.schemaValue;
    }
    /** The embedded PARG source text, or null when the artifact carries
     * none. On a packed load it is compile-time metadata from its lazy
     * block: read on first access (rs#1209). */
    get source() {
        if (this.sourceLazy) {
            this.sourceLazy = false;
            if (typeof this.artifact.sourceText === "function") {
                this.sourceValue = this.native(artifact => artifact.sourceText() ?? null);
            }
        }
        return this.sourceValue;
    }
    /** The wire-format family ("parsanol-tree/v2"): a shape bump requires a
     * new engine family; same-shape artifacts parse identically forever. */
    get shape() {
        return this.envelope["shape"] ?? null;
    }
    /** Whether this runtime was loaded from packed bytes (format v2). */
    get isPacked() {
        return typeof this.artifactSource !== "string";
    }
    /** The artifact as packed bytes (format v2). A packed load answers with
     * the bytes it came from; a JSON load packs the text it was loaded from
     * -- the engine verifies it with its own JSON load first. Deterministic:
     * the same artifact, the same bytes. */
    toBytes() {
        return typeof this.artifactSource === "string"
            ? packedArtifactOf(this.engine())(this.artifactSource)
            : this.artifactSource;
    }
    /** The whole envelope. On a JSON load this is `envelope`; on a packed
     * load every entry's grammar body decodes here, once. */
    wholeEnvelope() {
        if (this.whole === null) {
            this.whole = JSON.parse(this.native(artifact => artifact.envelopeJson()));
        }
        return this.whole;
    }
    /** Run one native call. After an engine trap the entry drops the trapped
     * instance and this runtime rebuilds its artifact on a fresh one, so one
     * refused input cannot break every later parse in the process. The
     * original error is rethrown unchanged. */
    native(call) {
        if (this.engine() !== this.module)
            this.rebind();
        try {
            return call(this.artifact);
        }
        catch (error) {
            this.noteEngineTrap(error);
            throw error;
        }
    }
    /** @internal Drop and rebind the engine after a trap observed inside a
     * native call (a session call uses the same recovery). */
    noteEngineTrap(error) {
        if (this.resetEngine && isEngineTrap(error)) {
            this.resetEngine(this.module);
            try {
                this.rebind();
            }
            catch { /* retried on the next call */ }
        }
    }
    /** Open an edit-aware parse session over this runtime's entry
     * (parsanol-rs#1208): the engine's retained walker session splices only
     * the edited region and keeps the untouched subtrees and memo entries
     * across edits. The session owns its text, initially empty:
     * `session.edit(0, 0, document)` seeds it with a cold parse. */
    openSession() {
        try {
            return this.native(artifact => {
                const open = artifact.openSession;
                if (typeof open !== "function")
                    throw new Error(SESSION_ABI_MISSING);
                return new PargSession(this, open.call(artifact, this.entry));
            });
        }
        catch (error) {
            return rethrowNative(error);
        }
    }
    /** Rebuild the artifact on the current engine. The old handle belongs to
     * the dropped instance and is not freed through it. */
    rebind() {
        const module = this.engine();
        this.artifact = loadArtifact(module, this.artifactSource);
        this.module = module;
    }
    /** Parse with the native wasm engine; returns the parsanol-shape tree.
     * When the engine exposes `parseShapeBinaryUtf8` (rs#1209) the input is
     * encoded once with TextEncoder and the PSW1 binary wire is decoded
     * directly; an engine with only `parseShapeBinary` (parsanol-rs#1189)
     * passes the string; older engines fall back to `JSON.parse` of the
     * JSON wire. */
    parseShape(input) {
        try {
            return this.native(artifact => {
                if (typeof artifact.parseShapeBinaryUtf8 === "function") {
                    return decodeShapeBinary(artifact.parseShapeBinaryUtf8(this.entry, utf8Input(input)));
                }
                if (typeof artifact.parseShapeBinary === "function") {
                    return decodeShapeBinary(artifact.parseShapeBinary(this.entry, input));
                }
                return JSON.parse(artifact.parseShape(this.entry, input));
            });
        }
        catch (error) {
            return rethrowNative(error);
        }
    }
    /** Structured parse diagnostic (rs#1010): `{ ok: true, shape }` on
     * acceptance; `{ ok: false, diagnostic }` — code, offset, line, column,
     * expected, rule_path, message, severity — on a syntax rejection.
     * Runtime aborts (recursion/call-depth/timeout) still throw. */
    parseShapeDiagnostic(input) {
        if (typeof this.artifact.parseShapeDiagnostic !== "function") {
            throw new Error("native engine does not expose parseShapeDiagnostic");
        }
        try {
            return JSON.parse(this.native(artifact => artifact.parseShapeDiagnostic(this.entry, input)));
        }
        catch (error) {
            return rethrowNative(error);
        }
    }
    /** Release the native artifact, tolerating a stranded ownership guard.
     * A host-stack-exhausted parse can leave the wasm-bindgen borrow flag
     * set (the trap skips the Rust drop), after which the generated
     * `free()` throws; the runtime is still disposable — the wasm object
     * is left to the host GC. Safe to call twice. */
    dispose() {
        if (this.disposed)
            return;
        this.disposed = true;
        try {
            this.artifact.free();
        }
        catch { /* the guard stayed set; GC reclaims */ }
    }
    /** Explicit historical memo/causal-diagnostic policy; old APIs remain strict.
     * This is a parse result, not a best-effort recovery capture envelope. */
    parseShapeWithCompatibility(input, compatibility) {
        if (typeof this.artifact.parseShapeWithCompatibility !== "function") {
            throw new Error("native engine does not expose explicit parsing compatibility");
        }
        try {
            const result = JSON.parse(this.native(artifact => artifact.parseShapeWithCompatibility(this.entry, input, compatibility)));
            const resource = nativeResource(result?.error);
            if (resource)
                throw resource;
            return result;
        }
        catch (error) {
            return rethrowNative(error);
        }
    }
    /**
     * Parse with an explicit failure reporter. `"deepest"` reports the
     * furthest failure (how the Ruby engine reports refusals); `"default"`
     * keeps the existing parseShape cause selection. The result is the
     * shape-or-error envelope:
     * `{ ok: true, shape } | { ok: false, error }`.
     */
    parseShapeWithReporter(input, compatibility, reporter = "default") {
        if (typeof this.artifact.parseShapeWithReporter !== "function") {
            throw new Error("native engine does not expose the failure reporter");
        }
        try {
            const result = JSON.parse(this.native(artifact => artifact.parseShapeWithReporter(this.entry, input, compatibility, reporter)));
            const resource = nativeResource(result?.error);
            if (resource)
                throw resource;
            return result;
        }
        catch (error) {
            return rethrowNative(error);
        }
    }
    /** Parse with an explicit finite VM-call budget for this invocation only.
     * Rule-reference and shape-JSON limits remain independent. Older methods
     * retain the engine's default budget. */
    parseShapeWithCallDepth(input, compatibility, reporter, maxCallDepth) {
        if (!Number.isInteger(maxCallDepth) || maxCallDepth < 1 || maxCallDepth > 8192) {
            throw new RangeError("maxCallDepth must be an integer in 1..8192");
        }
        try {
            const result = JSON.parse(this.native(artifact => {
                if (typeof artifact.parseShapeWithCallDepth !== "function") {
                    throw new Error("native engine does not expose per-call depth");
                }
                return artifact.parseShapeWithCallDepth(this.entry, input, compatibility, reporter, maxCallDepth);
            }));
            const resource = nativeResource(result?.error);
            if (resource)
                throw resource;
            return result;
        }
        catch (error) {
            return rethrowNative(error);
        }
    }
    /**
     * Best-effort syntax recovery. Resource aborts throw typed errors. Success returns
     * `{ ok: true, shape }`; failure returns
     * `{ ok: false, captures, error, consumed_upto }` — the captures
     * observed before the failure plus the failure wire.
     */
    parseShapeRecovering(input) {
        try {
            return JSON.parse(this.native(artifact => artifact.parseShapeRecovering(this.entry, input)));
        }
        catch (error) {
            return rethrowNative(error);
        }
    }
    /** Apply the entry's bindings to a parsanol-shape tree. */
    applyBindings(shape) {
        try {
            return JSON.parse(this.native(artifact => artifact.applyBindings(this.entry, JSON.stringify(shape))));
        }
        catch (error) {
            return rethrowNative(error);
        }
    }
    /** Apply an entry's DECLARED bindings artifact (parsanol-ruby#432) to
     * a parsanol-shape tree. The engine verifies the artifact (kind,
     * canonical-JSON checksum, `ts` target pin, binding version) and
     * pair-checks it against this artifact by grammar source hash before
     * the shared apply core runs — the JSON materialized is the JSON the
     * checksum pinned. */
    applyBindingsArtifact(bindingsJson, shape) {
        try {
            return JSON.parse(this.native(artifact => artifact.applyBindingsArtifact(bindingsJson, this.entry, JSON.stringify(shape))));
        }
        catch (error) {
            return rethrowNative(error);
        }
    }
    /** Parse and bind in one step. */
    parseAndBind(input) {
        try {
            return JSON.parse(this.native(artifact => artifact.parseAndBind(this.entry, input)));
        }
        catch {
            return null;
        }
    }
    /**
     * Schema-driven materialization: the schema (from the artifact, not
     * hand-written model code) declares the fields a data model must
     * implement; the bound captures populate a structurally-typed object.
     * Card `1*`/`*` fields become arrays; `0..1` fields become nullable.
     */
    materialize(input) {
        const bound = this.parseAndBind(input);
        if (bound === null)
            return null;
        const schema = this.schema[this.entry];
        if (!schema)
            throw new Error(`artifact has no schema for entry ${this.entry}`);
        return materializeFromSchema(schema, bound);
    }
    /** Render the identifier string from a bound map (F6). */
    render(bound, variant = "default") {
        return renderSegments((this.renderSpec[variant] ?? null), bound);
    }
    /** Parse, bind, and render in one step. */
    renderString(input, variant = "default") {
        const bound = this.parseAndBind(input);
        return bound === null ? null : this.render(bound, variant);
    }
    /** Evaluate a named derive spec against a bound map (F6). */
    derive(name, bound) {
        return deriveTemplate((this.envelope["derive"] ?? {}), name, bound);
    }
    /** Parse, bind, and evaluate a derive spec in one step. */
    deriveString(input, name) {
        const bound = this.parseAndBind(input);
        return bound === null ? null : this.derive(name, bound);
    }
    /** Run the artifact's embedded tests; empty list means green. */
    runTests() {
        return JSON.parse(this.native(artifact => artifact.runTests()));
    }
    /** The normative grammar text of this artifact: `format` is "abnf" (RFC
     * 5234 with RFC 7405 %i/%s strings) or "ebnf" (the W3C XML notation) --
     * the document published beside the artifact, carrying its `##` doc
     * comments and a header pinning the artifact checksum. A pure function of
     * the envelope: the same artifact renders the same text, a packed load
     * included (its whole envelope materializes here). The engine renders it
     * -- no grammar text is assembled on this side.
     *
     * @throws when the engine predates the door, or a construct no dialect
     * spells: the construct is named, never silently dropped.
     */
    exportText(format) {
        const engine = this.engine();
        try {
            return exportTextOf(engine)(JSON.stringify(this.wholeEnvelope()), format);
        }
        catch (error) {
            if (this.resetEngine && isEngineTrap(error))
                this.resetEngine(this.module);
            throw error;
        }
    }
    /** The constrained-decoding lowering of this artifact: `target`
     * "xgrammar" (EBNF `name ::= body`) or "llguidance" (Lark `name: body`
     * behind a `start:` prologue). `recovery` lowers each declared resync
     * pattern as an escape alternative at the repetition spine. The engine
     * lowers -- a packed load's whole envelope included.
     *
     * @throws when the engine predates the door, the target is unknown, or
     * the grammar holds a construct the target cannot spell: it is named,
     * never silently dropped.
     */
    export(target, recovery = false) {
        return this.native(artifact => exportOf(this.module)(artifact, target, recovery));
    }
    /** Emit a render variant against a bound attribute map -- the engine's
     * graduated generation path, the lowering of the spec {@link render}
     * interprets. `bound` crosses as JSON text; a field whose value is not a
     * string, a number or a boolean emits nothing.
     *
     * @throws when the engine predates the door, or the artifact declares no
     * such variant.
     */
    generate(variant, bound) {
        return this.native(artifact => generateOf(this.module)(artifact, variant, JSON.stringify(bound)));
    }
    /** The binding-requirements schema ({@link schema}) as TypeScript source:
     * one interface per entry, one property per bound field. Cards ending in
     * `*` become arrays; `0..1` becomes nullable. */
    schemaTypescript() {
        return this.native(artifact => artifact.schemaTypescript());
    }
}
/** F6 v1 derive evaluator: {field} interpolates from the bound map. */
export function deriveTemplate(derive, name, bound) {
    const template = derive[name];
    if (template === undefined)
        throw new Error(`derive spec ${name} not declared`);
    return template.replace(/\{(\w+)\}/g, (_, field) => {
        const value = bound[field];
        return value === undefined || value === null ? "" : String(value);
    });
}
/** F6 v1 generic renderer: field / literal / cond-presence segments. */
export function renderSegments(segments, bound) {
    let out = "";
    for (const segment of segments ?? []) {
        if (segment.type === "field") {
            const value = bound[segment.field];
            out += value === undefined || value === null ? "" : String(value);
        }
        else if (segment.type === "literal") {
            out += segment.text;
        }
        else if (segment.type === "cond") {
            const value = bound[segment.field];
            if (value !== undefined && value !== null)
                out += renderSegments(segment.then, bound);
        }
    }
    return out;
}
/**
 * Schema-driven materialization independent of any wasm handle —
 * the same function the model layer will build on (T2 codegen emits the
 * static view of exactly these fields).
 */
export function materializeFromSchema(schema, bound) {
    const attributes = {};
    for (const [path, requirements] of Object.entries(schema.fields)) {
        const leaf = path.includes("[]")
            ? (path.split("].").pop() ?? path)
            : path;
        const value = bound[leaf];
        if (requirements.card.endsWith("*")) {
            const list = Array.isArray(value) ? value : value === undefined ? [] : [value];
            attributes[leaf] = list;
        }
        else if (requirements.card === "0..1") {
            attributes[leaf] = value === undefined ? null : value;
        }
        else {
            attributes[leaf] = value;
        }
    }
    return { entry: schema.root, attributes };
}
