export interface WasmModule {
    PargArtifactJs: new (artifactJson: string) => any;
    compileSource: (source: string) => string;
    /** A JSON artifact verified by the engine's own load, then packed. */
    readonly packArtifact?: (artifactJson: string) => Uint8Array;
    /** A packed artifact, verified by one digest over the bytes. */
    readonly packedArtifactFromBytes?: (bytes: Uint8Array) => any;
    /** RFC 8785 canonical JSON of one value tree, JSON text in and out
     * (engine >= 1.8.1). */
    readonly canonicalJson?: (valueJson: string) => string;
    /** The lowercase hex sha256 of `canonicalJson`. */
    readonly canonicalSha256?: (valueJson: string) => string;
    /** The reverse writer: a value map through its emission templates. */
    readonly renderTemplates?: (valuesJson: string, templatesJson: string) => string;
    /** The normative text export: an artifact envelope as RFC 5234 ABNF or
     * W3C XML EBNF, JSON text in and grammar text out (parsanol-rs#902; the
     * first engine release carrying it is newer than 1.8.4). */
    readonly exportText?: (envelopeJson: string, format: string) => string;
}
/** The normative text dialects: RFC 5234 ABNF, or the W3C XML EBNF. */
export type TextFormat = "abnf" | "ebnf";
/** The constrained-decoding targets: XGrammar's EBNF dialect, or llguidance's
 * Lark subset. */
export type ExportTarget = "xgrammar" | "llguidance";
type PargArtifactJs = any;
/** The packed artifact's magic (format v2): the ASCII bytes `PARGBIN1`. */
export declare const PACKED_MAGIC: Uint8Array<ArrayBuffer>;
/** Whether `data` opens as a packed artifact (format v2). */
export declare function isPackedArtifact(data: Uint8Array): boolean;
/** An artifact's source: the JSON text, or the packed bytes the engine
 * verifies with one digest (format v2). */
export type ArtifactSource = string | Uint8Array;
export declare const CANONICAL_ABI_MISSING = "the loaded engine predates the canonical gate and reverse writer (parsanol >= 1.8.1)";
/** Whether the engine carries the packed-artifact ABI (format v2). */
export declare function packedAvailable(module: WasmModule): boolean;
export declare function packedArtifactOf(module: WasmModule): (artifactJson: string) => Uint8Array;
/** Whether the engine carries the canonical-gate and reverse-writer ABI
 * (parsanol >= 1.8.1): RFC 8785, its sha256, and the emission templates. */
export declare function canonicalAvailable(module: WasmModule): boolean;
/** `canonicalJson` bound to one engine instance. */
export declare function canonicalJsonOf(module: WasmModule): (valueJson: string) => string;
/** `canonicalSha256` bound to one engine instance. */
export declare function canonicalSha256Of(module: WasmModule): (valueJson: string) => string;
/** `renderTemplates` bound to one engine instance. */
export declare function renderTemplatesOf(module: WasmModule): (valuesJson: string, templatesJson: string) => string;
export declare const TEXT_EXPORT_ABI_MISSING = "the loaded engine predates the normative text export (parsanol-rs#902; newer than 1.8.4)";
/** Whether the engine carries the normative text export ABI
 * (`exportText`). */
export declare function textExportAvailable(module: WasmModule): boolean;
/** `exportText` bound to one engine instance. */
export declare function exportTextOf(module: WasmModule): (envelopeJson: string, format: string) => string;
/** Whether the engine's artifact carries the PSW1 binary shaped-tree wire
 * (`parseShapeBinary`, parsanol-rs#1189). When absent, `parseShape` reads
 * the JSON wire as before. */
export declare function shapeBinaryAvailable(module: WasmModule): boolean;
export declare const SESSION_ABI_MISSING = "the loaded engine predates the edit-aware parse session (parsanol-rs#1208; newer than 1.8.41)";
/** Whether the engine's artifact carries the edit-aware parse session
 * (`openSession`, parsanol-rs#1208). */
export declare function sessionAvailable(module: WasmModule): boolean;
/** The native session handle the engine's `openSession` returns. The
 * binary shape door is optional so an engine exposing only the JSON wire
 * keeps working. */
interface PargSessionJs {
    edit(offset: number, deleteLen: number, insert: string): void;
    parseShape(): string;
    parseShapeBinary?(): Uint8Array;
    stats(): string;
    free?(): void;
}
/** Session counters of the engine's edit-aware parse session
 * (parsanol-rs#1208): the most recent parse's counters, the reuse class
 * and the session's sizes. `input_len` is bytes. */
export interface SessionStats {
    /** "retained" (the walker's retained incremental session — the keystroke
     * lane) or "fallback" (an ascii-state-match entry: every edit is a full
     * parse through the artifact's own path). */
    mode: string;
    hits: number;
    misses: number;
    stores: number;
    entries: number;
    kept_prefix: number;
    shifted_suffix: number;
    dropped: number;
    /** The most recent parse ran without a previous tree (the first edit,
     * or the first after a failure). */
    cold: boolean;
    compacted: boolean;
    reusable: boolean;
    memo_len: number;
    input_len: number;
    compactions: number;
    /** Retained-engine counters (present when `mode` is "retained"). */
    hit_rate?: number;
    max_entries?: number;
    recycles?: number;
    spliced_parses?: number;
    spliced_deep?: number;
    spliced_fastpath?: number;
    memory_bytes?: number;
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
export declare class PargSession {
    private readonly runtime;
    private readonly native;
    private broken;
    private disposed;
    /** @internal Constructed by PargRuntimeCore.openSession. */
    constructor(runtime: PargRuntimeCore, session: PargSessionJs);
    private live;
    private guard;
    /** Apply one edit and re-parse: replace the UTF-16 span `[offset,
     * offset + deleteLen)` of the session's text with `insert` (JavaScript
     * string indexes, the coordinates `String.prototype.slice` and the edit
     * traces use). The first edit — e.g. `edit(0, 0, document)` — is a cold
     * parse. Throws on a syntax error; the session keeps the spliced text
     * and recovers on the next edit. */
    edit(offset: number, deleteLen: number, insert: string): void;
    /** The shaped tree of the session's current text: the same tree a fresh
     * {@link PargRuntimeCore.parseShape} of that text returns. */
    parseShape(): unknown;
    /** The PSW1 binary shaped-tree wire of the session's current text (the
     * bytes `parseShape` decodes). Throws when the engine predates the
     * binary door. */
    parseShapeBinary(): Uint8Array;
    /** Session counters of the most recent parse. */
    stats(): SessionStats;
    /** Release the native session. Idempotent. */
    dispose(): void;
}
export declare const CONSTRAINED_EXPORT_ABI_MISSING = "the loaded engine predates the constrained-decoding export (parsanol >= 0.20.16)";
/** Whether the engine's artifact carries the constrained-decoding export
 * (`export`). */
export declare function exportAvailable(module: WasmModule): boolean;
/** The artifact's `export`, as a function of an artifact handle. */
export declare function exportOf(module: WasmModule): (artifact: PargArtifactJs, target: string, recovery: boolean) => string;
/** `exportGrammar` bound to one engine instance. The wasm carries the
 * lowering as an artifact method only, so the envelope enters through a
 * verified load: the artifact is built, lowered, and released here. */
export declare function exportGrammarOf(module: WasmModule): (envelopeJson: string, target: string, recovery: boolean) => string;
export declare const GENERATE_ABI_MISSING = "the loaded engine predates the render generation path (parsanol >= 0.20.19)";
/** Whether the engine's artifact carries the render generation path
 * (`generate`). */
export declare function generateAvailable(module: WasmModule): boolean;
/** The artifact's `generate`, as a function of an artifact handle. */
export declare function generateOf(module: WasmModule): (artifact: PargArtifactJs, variant: string, modelJson: string) => string;
/** A native rule-recursion resource guard, distinct from syntax refusal. */
export declare class RecursionLimitExceeded extends Error {
    readonly depth: number;
    readonly maxDepth: number;
    readonly category = "recursion_limit";
    constructor(depth: number, maxDepth: number, message?: string);
}
/** WASM VM-call budget, separate from the rule-reference recursion guard. */
export declare class CallDepthLimitExceeded extends Error {
    readonly depth: number;
    readonly maxDepth: number;
    readonly category = "call_depth_limit";
    constructor(depth: number, maxDepth: number, message?: string);
}
/** Container nesting budget at the WASM binding shape-JSON bridge. */
export declare class ShapeDepthLimitExceeded extends Error {
    readonly depth: number;
    readonly maxDepth: number;
    readonly category = "shape_depth_limit";
    constructor(depth: number, maxDepth: number, message?: string);
}
/** The envelope's explicit schema version (rs#1007 / ruby#650): absent or
 * null is a legacy artifact (accepted); present must be MAJOR.MINOR.PATCH
 * whose major this runtime loads. */
export declare const SUPPORTED_SCHEMA_MAJOR = 1;
/** The artifact declares a schema_version this runtime cannot load. */
export declare class SchemaVersionError extends Error {
    constructor(message: string);
}
/** Reject an artifact schema_version this runtime does not load: mirrors
 * the engine's check (rs#1007) and the Ruby/Python loaders. */
export declare function validateSchemaVersion(schemaVersion: unknown): void;
/** A structured parse diagnostic (rs#1010 / ruby#646): the machine-readable
 * fields returned for a rejected input, identical across runtimes. */
export interface ParseDiagnostic {
    code: string;
    offset: number;
    line: number;
    column: number;
    expected: string[];
    rule_path: string[];
    message: string;
    severity: string;
}
export type ParseDiagnosticEnvelope = {
    ok: true;
    shape: unknown;
} | {
    ok: false;
    diagnostic: ParseDiagnostic;
};
/** A host stack overflow (RangeError) or wasm trap (RuntimeError) inside a
 * native call. A trap unwinds the host frames without running the wasm
 * epilogues, so the instance's linear-memory stack pointer and allocator
 * state are no longer trustworthy: later calls on that instance can fail
 * with "memory access out of bounds" even for trivial input. */
export declare function isEngineTrap(error: unknown): boolean;
/** A field requirement from the binding-requirements schema. */
export interface FieldRequirement {
    type: string;
    card: string;
    preprocess?: string;
}
/** The binding-requirements schema record for one entry. */
export interface EntrySchema {
    root: string;
    fields: Record<string, FieldRequirement>;
    examples: {
        input: string;
        captures: Record<string, unknown>;
    }[];
}
export type Schema = Record<string, EntrySchema>;
/**
 * A loaded, checksum-verified PG artifact with its schema: the JSON
 * text, or the same artifact packed (format v2, engine >= 1.7.0).
 * Construction throws when the checksum -- the canonical one, or the
 * digest over the packed bytes -- does not verify.
 */
export declare class PargRuntimeCore {
    /** The native artifact handle. Replaced after an engine trap, when the
     * entry re-instantiates the wasm engine (see `isEngineTrap`). */
    artifact: PargArtifactJs;
    readonly renderSpec: Record<string, RenderSegment[]>;
    readonly entry: string;
    readonly defaultEntry: string | null;
    private disposed;
    /** parsanol-ts#5 provenance: SHA-256 of the .parg source text and the
     * compiler version. Null for artifacts compiled before these fields
     * existed (unverifiable, not stale). */
    readonly sourceHash: string | null;
    readonly compilerVersion: string | null;
    private sourceValue;
    private sourceLazy;
    /** ruby#377 semantics fingerprint: stable across producer metadata
     * (compiler_version, unicode_tables), so gates can tell "re-baked by
     * a newer compiler" from "the grammar changed". Null for artifacts
     * baked before the field existed (parsanol >= 1.3.117 / rs 0.19.14). */
    readonly semanticsHash: string | null;
    /** The envelope as loaded. On a packed load it is the runtime envelope:
     * every member the runtime needs at construction, without the entries'
     * grammar bodies and without the compile-time metadata (`lint`,
     * `source`, `docs`, `tests`) — those stay in their lazy blocks and are
     * read through their own doors (rs#1209: `source` is fetched on first
     * access). On a JSON load it is the whole envelope parsed from the
     * text. */
    readonly envelope: Record<string, unknown>;
    private schemaValue;
    private whole;
    private readonly artifactSource;
    private readonly engine;
    private readonly resetEngine;
    private module;
    /** `resetEngine` drops a trapped engine so the next `engine()` call
     * instantiates a fresh one; entries without it keep the old behavior. */
    constructor(source: ArtifactSource, entry: string | undefined, engine: () => WasmModule, resetEngine?: (engine: WasmModule) => void);
    /** The binding-requirements schema: one record per entry (`root`,
     * `fields`, `examples`). Computed by the engine on first access: the
     * constructor does not pay the schema call at load (rs#1209). */
    get schema(): Schema;
    /** The embedded PARG source text, or null when the artifact carries
     * none. On a packed load it is compile-time metadata from its lazy
     * block: read on first access (rs#1209). */
    get source(): string | null;
    /** The wire-format family ("parsanol-tree/v2"): a shape bump requires a
     * new engine family; same-shape artifacts parse identically forever. */
    get shape(): string | null;
    /** Whether this runtime was loaded from packed bytes (format v2). */
    get isPacked(): boolean;
    /** The artifact as packed bytes (format v2). A packed load answers with
     * the bytes it came from; a JSON load packs the text it was loaded from
     * -- the engine verifies it with its own JSON load first. Deterministic:
     * the same artifact, the same bytes. */
    toBytes(): Uint8Array;
    /** The whole envelope. On a JSON load this is `envelope`; on a packed
     * load every entry's grammar body decodes here, once. */
    wholeEnvelope(): Record<string, unknown>;
    /** Run one native call. After an engine trap the entry drops the trapped
     * instance and this runtime rebuilds its artifact on a fresh one, so one
     * refused input cannot break every later parse in the process. The
     * original error is rethrown unchanged. */
    private native;
    /** @internal Drop and rebind the engine after a trap observed inside a
     * native call (a session call uses the same recovery). */
    noteEngineTrap(error: unknown): void;
    /** Open an edit-aware parse session over this runtime's entry
     * (parsanol-rs#1208): the engine's retained walker session splices only
     * the edited region and keeps the untouched subtrees and memo entries
     * across edits. The session owns its text, initially empty:
     * `session.edit(0, 0, document)` seeds it with a cold parse. */
    openSession(): PargSession;
    /** Rebuild the artifact on the current engine. The old handle belongs to
     * the dropped instance and is not freed through it. */
    private rebind;
    /** Parse with the native wasm engine; returns the parsanol-shape tree.
     * When the engine exposes `parseShapeBinaryUtf8` (rs#1209) the input is
     * encoded once with TextEncoder and the PSW1 binary wire is decoded
     * directly; an engine with only `parseShapeBinary` (parsanol-rs#1189)
     * passes the string; older engines fall back to `JSON.parse` of the
     * JSON wire. */
    parseShape(input: string): unknown;
    /** Structured parse diagnostic (rs#1010): `{ ok: true, shape }` on
     * acceptance; `{ ok: false, diagnostic }` — code, offset, line, column,
     * expected, rule_path, message, severity — on a syntax rejection.
     * Runtime aborts (recursion/call-depth/timeout) still throw. */
    parseShapeDiagnostic(input: string): ParseDiagnosticEnvelope;
    /** Release the native artifact, tolerating a stranded ownership guard.
     * A host-stack-exhausted parse can leave the wasm-bindgen borrow flag
     * set (the trap skips the Rust drop), after which the generated
     * `free()` throws; the runtime is still disposable — the wasm object
     * is left to the host GC. Safe to call twice. */
    dispose(): void;
    /** Explicit historical memo/causal-diagnostic policy; old APIs remain strict.
     * This is a parse result, not a best-effort recovery capture envelope. */
    parseShapeWithCompatibility(input: string, compatibility: ParsingCompatibility): CompatibilityEnvelope;
    /**
     * Parse with an explicit failure reporter. `"deepest"` reports the
     * furthest failure (how the Ruby engine reports refusals); `"default"`
     * keeps the existing parseShape cause selection. The result is the
     * shape-or-error envelope:
     * `{ ok: true, shape } | { ok: false, error }`.
     */
    parseShapeWithReporter(input: string, compatibility: ParsingCompatibility, reporter?: FailureReporter): ReporterEnvelope;
    /** Parse with an explicit finite VM-call budget for this invocation only.
     * Rule-reference and shape-JSON limits remain independent. Older methods
     * retain the engine's default budget. */
    parseShapeWithCallDepth(input: string, compatibility: ParsingCompatibility, reporter: FailureReporter, maxCallDepth: number): ReporterEnvelope;
    /**
     * Best-effort syntax recovery. Resource aborts throw typed errors. Success returns
     * `{ ok: true, shape }`; failure returns
     * `{ ok: false, captures, error, consumed_upto }` — the captures
     * observed before the failure plus the failure wire.
     */
    parseShapeRecovering(input: string): RecoveryEnvelope;
    /** Apply the entry's bindings to a parsanol-shape tree. */
    applyBindings(shape: unknown): Record<string, unknown>;
    /** Apply an entry's DECLARED bindings artifact (parsanol-ruby#432) to
     * a parsanol-shape tree. The engine verifies the artifact (kind,
     * canonical-JSON checksum, `ts` target pin, binding version) and
     * pair-checks it against this artifact by grammar source hash before
     * the shared apply core runs — the JSON materialized is the JSON the
     * checksum pinned. */
    applyBindingsArtifact(bindingsJson: string, shape: unknown): Record<string, unknown>;
    /** Parse and bind in one step. */
    parseAndBind(input: string): Record<string, unknown> | null;
    /**
     * Schema-driven materialization: the schema (from the artifact, not
     * hand-written model code) declares the fields a data model must
     * implement; the bound captures populate a structurally-typed object.
     * Card `1*`/`*` fields become arrays; `0..1` fields become nullable.
     */
    materialize(input: string): Materialized | null;
    /** Render the identifier string from a bound map (F6). */
    render(bound: Record<string, unknown>, variant?: string): string;
    /** Parse, bind, and render in one step. */
    renderString(input: string, variant?: string): string | null;
    /** Evaluate a named derive spec against a bound map (F6). */
    derive(name: string, bound: Record<string, unknown>): string;
    /** Parse, bind, and evaluate a derive spec in one step. */
    deriveString(input: string, name: string): string | null;
    /** Run the artifact's embedded tests; empty list means green. */
    runTests(): string[];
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
    exportText(format: TextFormat): string;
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
    export(target: ExportTarget, recovery?: boolean): string;
    /** Emit a render variant against a bound attribute map -- the engine's
     * graduated generation path, the lowering of the spec {@link render}
     * interprets. `bound` crosses as JSON text; a field whose value is not a
     * string, a number or a boolean emits nothing.
     *
     * @throws when the engine predates the door, or the artifact declares no
     * such variant.
     */
    generate(variant: string, bound: Record<string, unknown>): string;
    /** The binding-requirements schema ({@link schema}) as TypeScript source:
     * one interface per entry, one property per bound field. Cards ending in
     * `*` become arrays; `0..1` becomes nullable. */
    schemaTypescript(): string;
}
/** F6 v1 derive evaluator: {field} interpolates from the bound map. */
export declare function deriveTemplate(derive: Record<string, string>, name: string, bound: Record<string, unknown>): string;
export type RenderSegment = {
    type: "field";
    field: string;
} | {
    type: "literal";
    text: string;
} | {
    type: "cond";
    field: string;
    then: RenderSegment[];
};
/** F6 v1 generic renderer: field / literal / cond-presence segments. */
export declare function renderSegments(segments: RenderSegment[] | null, bound: Record<string, unknown>): string;
/** A schema-materialized identifier: typed fields plus provenance. */
export type ParsingCompatibility = "strict" | "parslet";
export type CompatibilityEnvelope = {
    ok: true;
    shape: unknown;
} | {
    ok: false;
    error: {
        offset: number;
        ranked: [number, string[]][];
    };
};
/** The failure-report mode for parseShapeWithReporter: "deepest" reports
 * the furthest failure (the Ruby engine's refusal report). */
export type FailureReporter = "default" | "deepest";
export type ReporterError = {
    offset: number;
    ranked: [number, string[]][];
} | {
    category: "recursion_limit";
    offset: null;
    depth: number;
    max_depth: number;
};
export type ReporterEnvelope = {
    ok: true;
    shape: unknown;
} | {
    ok: false;
    error: ReporterError;
};
export interface RecoveryError {
    offset: number;
    message?: string;
    expected?: string[];
    line?: number;
    column?: number;
}
/** The parseShapeRecovering envelope (TODO.sota/1). */
export interface RecoveryEnvelope {
    ok: boolean;
    shape?: unknown;
    captures?: Record<string, unknown[]>;
    error?: RecoveryError;
    consumed_upto?: number;
    /** R1.5: the deepest repetition prefix the failed parse matched,
     * shaped exactly like the root (tagged array; Named-wrapped when the
     * root rule is named). Null when nothing matched. */
    partial?: unknown;
    /** The declarative resync points taken (R2's wire; empty until the
     * grammar declares resyncs). */
    resyncs?: unknown[];
    /** The recovered spans: every prefix the recovery replayed. */
    recovered_spans?: {
        offset: number;
        end: number;
    }[];
}
export interface Materialized {
    entry: string;
    attributes: Record<string, unknown>;
}
/**
 * Schema-driven materialization independent of any wasm handle —
 * the same function the model layer will build on (T2 codegen emits the
 * static view of exactly these fields).
 */
export declare function materializeFromSchema(schema: EntrySchema, bound: Record<string, unknown>): Materialized;
export {};
