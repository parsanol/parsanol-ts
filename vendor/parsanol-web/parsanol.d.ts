/* tslint:disable */
/* eslint-disable */

/**
 * A verified PARG artifact exposed to JavaScript: checksum-verified
 * load, native parse, bindings application, embedded-suite runs and
 * the binding-requirements schema (PN 2/4).
 */
export class PargArtifactJs {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Apply an entry's DECLARED bindings artifact (parsanol-ruby#432)
     * to a parsanol-shape tree. The bindings artifact is verified
     * (kind, checksum, `ts` target, binding version) and pair-checked
     * against this parse artifact by grammar source hash before the
     * shared apply core runs.
     */
    applyBindingsArtifact(bindings_json: string, entry: string, shape_json: string): string;
    /**
     * Apply an entry's bindings to a parsanol-shape tree (JSON text).
     */
    applyBindings(entry: string, shape_json: string): string;
    /**
     * Declared entry point names, sorted.
     */
    entryNames(): string[];
    /**
     * The WHOLE envelope as JSON text; on a packed artifact every
     * entry's grammar body decodes here.
     */
    envelopeJson(): string;
    /**
     * Lower the artifact to a constrained-decoder grammar form
     * (`target`: "xgrammar" | "llguidance"); `recovery` lowers each
     * declared resync pattern as an escape alternative at the
     * repetition spine. Rust is the authoritative lowering — TS
     * inherits it through this surface instead of a per-language port.
     */
    export(target: string, recovery: boolean): string;
    /**
     * Load and digest-verify a PACKED artifact (format v2). An entry's
     * grammar decodes on its first use. The JS door is the free function
     * `packedArtifactFromBytes`: wasm-bindgen places an associated
     * function on the prototype, where a factory cannot be called.
     */
    static from_bytes(bytes: Uint8Array | number[]): PargArtifactJs;
    /**
     * Emit a render variant against a bound attribute map (rs#459
     * slice 2 — the graduated generation path). `model_json` is the
     * bound map as JSON text (what `parseAndBind` returns). Rust is
     * the authoritative lowering; TS inherits it through this surface
     * instead of a per-language renderer.
     */
    generate(variant: string, model_json: string): string;
    /**
     * Load and checksum-verify an artifact envelope.
     */
    constructor(artifact_json: string);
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
     */
    openSession(entry: string): PargSessionJs;
    /**
     * Parse and bind in one step: the bound attribute hash as JSON.
     *
     * Returns `{}` when the entry declares no `bindings` block — the
     * parse succeeded, there was simply nothing to bind.
     */
    parseAndBind(entry: string, input: string): string;
    /**
     * Parse an entry and return the `PSW1` binary shaped-tree wire,
     * taking the input as UTF-8 bytes (rs#1209). The JS runtime encodes
     * its string with `TextEncoder.encodeInto` into a reusable buffer
     * and passes the bytes: wasm-bindgen's `&str` ABI copies an ASCII
     * string byte-by-byte in a JS loop (~3 ns/char), the `&[u8]` ABI a
     * native `memcpy`. The bytes must be valid UTF-8; the result is
     * byte-identical to `parseShapeBinary`. Returns the same
     * `Uint8Array`.
     */
    parseShapeBinaryUtf8(entry: string, input: Uint8Array | number[]): Uint8Array;
    /**
     * Parse an entry and return the `PSW1` binary shaped-tree wire
     * (rs#1172's wire, rs#1189's wasm door) as a `Uint8Array`. The bytes
     * decode (`parsanol::parg::binary_wire::decode`) to the same tree as
     * `parseShape`'s JSON text, byte-identically.
     */
    parseShapeBinary(entry: string, input: string): Uint8Array;
    /**
     * Structured parse diagnostic (rs#1010): `{"ok": true, "shape": ...}`
     * on acceptance, `{"ok": false, "diagnostic": {code, offset, line,
     * column, expected, rule_path, message, severity}}` on a syntax
     * rejection. Runtime aborts still throw.
     */
    parseShapeDiagnostic(entry: string, input: string): string;
    /**
     * Best-effort recovery: success returns
     * `{"ok": true, "shape": ...}`; failure returns
     * `{"ok": false, "captures": ..., "error": ..., "consumed_upto"}`.
     */
    parseShapeRecovering(entry: string, input: string): string;
    /**
     * Explicit finite VM atom-depth budget (1..=8192), local to this call.
     * The default API keeps its 1024-call WASM guard. This does not change the
     * rule-recursion or shape-JSON budgets, nor guarantee a host stack size.
     */
    parseShapeWithCallDepth(entry: string, input: string, compatibility: string, reporter: string, max_call_depth: number): string;
    /**
     * Explicit compatibility without changing parseShape defaults.
     * The JSON envelope contains either shape or causal error diagnostics;
     * it does not claim best-effort recovery captures.
     */
    parseShapeWithCompatibility(entry: string, input: string, compatibility: string): string;
    /**
     * Explicit reporter without changing existing parseShape defaults.
     * Compatibility is "strict" or "parslet"; reporter is "default" or
     * "deepest". The owned JSON result uses the existing shape/error envelope.
     */
    parseShapeWithReporter(entry: string, input: string, compatibility: string, reporter: string): string;
    /**
     * Parse an entry with the native engine; returns the parsanol-shape
     * tree as JSON text. The text is rendered directly from the shaped
     * AST (`PargArtifact::parse_shape_json`, rs#1189) — byte-identical to
     * `serde_json::to_string` of the `parse_shape` value, without
     * materializing the intermediate `serde_json::Value` tree.
     */
    parseShape(entry: string, input: string): string;
    /**
     * Run the artifact's embedded tests; returns the failure list as
     * JSON (empty array means green).
     */
    runTests(): string;
    /**
     * The runtime envelope as JSON text (rs#1209): the members a runtime
     * needs at construction, WITHOUT the entry grammar bodies and
     * WITHOUT the compile-time metadata (`lint`, `source`, `docs`,
     * `tests`), which stay in their lazy blocks. Unlike
     * `smallEnvelopeJson`, this never materializes metadata, so a packed
     * load neither decodes those blocks nor serializes them.
     */
    runtimeEnvelopeJson(): string;
    /**
     * The binding-requirements schema as TypeScript source.
     */
    schemaTypescript(): string;
    /**
     * The binding-requirements schema as JSON text.
     */
    schema(): string;
    /**
     * The semantics hash (ruby#377): sha256 over the canonicalized
     * envelope minus the producer set — byte-stable across re-bakes
     * by a newer compiler when the grammar is unchanged. `undefined`
     * on artifacts baked before the field existed.
     */
    semanticsHash(): string | undefined;
    /**
     * The envelope WITHOUT the entry grammar bodies, as JSON text (the
     * whole envelope on a JSON load): what a caller needs at
     * construction -- the scalars, the entries' roots and bindings, the
     * preprocess steps and tables, the tests.
     */
    smallEnvelopeJson(): string;
    /**
     * The embedded PARG source text (compile-time metadata): decoded
     * from its lazy block on this call. `undefined` when the artifact
     * carries no source.
     */
    sourceText(): string | undefined;
}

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
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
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
     */
    edit(offset: number, delete_len: number, insert: string): void;
    /**
     * The shaped tree of the session's current text as the `PSW1`
     * binary wire (byte-identical to
     * `PargArtifactJs.parseShapeBinary(entry, text)` of that text).
     */
    parseShapeBinary(): Uint8Array;
    /**
     * The shaped tree of the session's current text as shape JSON text
     * (byte-identical to `PargArtifactJs.parseShape(entry, text)` of
     * that text).
     */
    parseShape(): string;
    /**
     * Session counters of the most recent parse, as JSON text: `mode`
     * ("retained" | "fallback"), `reusable`, `input_len` (bytes), the
     * walker's memo counters (`hits`, `misses`, `entries`, `max_entries`,
     * `recycles`, `spliced_parses`, `spliced_deep`, `spliced_fastpath`)
     * and `cold` (the most recent parse ran without a previous tree).
     */
    stats(): string;
}

/**
 * WASM parser instance
 *
 * Create with `new WasmParser(grammarJson)` and parse with `parse(input)`.
 */
export class WasmParser {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Create a new parser from a PARG artifact envelope and entry name.
     *
     * The artifact's canonical checksum is verified before any parsing;
     * a mismatched or corrupt artifact is rejected (PN 2).
     *
     * # Arguments
     * * `artifact_json` - JSON text of the PARG artifact envelope
     * * `entry` - entry point name declared in the artifact
     */
    static fromArtifact(artifact_json: string, entry: string): WasmParser;
    /**
     * Create a new parser from a PACKED artifact (format v2) and an
     * entry name: the JS door is `wasmParserFromPackedArtifact`.
     */
    static from_packed_artifact(bytes: Uint8Array | number[], entry: string): WasmParser;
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
     */
    constructor(grammar_json: string);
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
     */
    parse(input: string): any;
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
     */
    parse_flat(input: string): BigUint64Array;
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
     */
    parse_json(input: string): string;
}

/**
 * RFC 8785 (JCS) canonical JSON of a value tree (JSON text in, canonical
 * text out): object keys sorted by UTF-16 code unit, no whitespace,
 * floats in the ECMAScript spelling — the cross-runtime canonical form
 * every runtime reproduces for the same value map.
 */
export function canonicalJson(value_json: string): string;

/**
 * The lowercase hex sha256 of `canonicalJson`: the canonical gate a
 * runtime checks its own value map against.
 */
export function canonicalSha256(value_json: string): string;

/**
 * Compile PARG source to a checksummed artifact — the playground's
 * compiler-in-the-browser (site#19). Single-file grammars: `use`
 * imports have no filesystem here and reject with the merge error.
 */
export function compileSource(source: string): string;

/**
 * The normative text export (parsanol-rs#902): an artifact envelope
 * (`envelope_json`) rendered in `format` ("abnf" | "ebnf") — RFC 5234
 * ABNF or W3C XML EBNF, the grammar document published beside the
 * artifact. A pure function of the envelope: the same artifact bytes render
 * the same text, the `##` doc comments and the checksum header included. A
 * construct no dialect spells throws naming it — never a silent drop.
 */
export function exportText(envelope_json: string, format: string): string;

/**
 * Lower a JSON Schema (JSON text) to a checksummed PARG artifact (JSON
 * text): the browser-side MaskBench front door (rs#1227). A construct
 * outside the exact subset rejects naming the construct.
 */
export function jsonschemaToParg(schema_json: string): string;

/**
 * Verify a JSON artifact with the JSON load's own tiers, then pack it
 * (format v2). The bytes load through `packedArtifactFromBytes` and
 * `wasmParserFromPackedArtifact`.
 */
export function packArtifact(artifact_json: string): Uint8Array;

/**
 * Load and digest-verify a PACKED artifact (format v2): the bytes
 * `packArtifact` produced. An entry's grammar decodes on its first use.
 */
export function packedArtifactFromBytes(bytes: Uint8Array | number[]): PargArtifactJs;

/**
 * Lower a regex (full-match semantics) to a checksummed PARG artifact
 * (JSON text).
 */
export function regexToParg(pattern: string): string;

/**
 * The reverse writer: a value map (`values_json`) rendered through the
 * emission templates keyed by its attributes (`templates_json`, the
 * object `{"attribute": "{field} ..."`), in the map's own order. A value
 * with no template, or a template naming an absent field, throws — the
 * writer never drops a value silently.
 */
export function renderTemplates(values_json: string, templates_json: string): string;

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
export function setPanicHook(): void;

/**
 * A parser over one entry of a PACKED artifact (format v2): the digest
 * over the bytes is verified before any parsing, and the entry's
 * grammar decodes here, once.
 *
 * # Arguments
 * * `bytes` - the packed artifact (`packArtifact` produced it)
 * * `entry` - entry point name declared in the artifact
 */
export function wasmParserFromPackedArtifact(bytes: Uint8Array | number[], entry: string): WasmParser;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_pargartifactjs_free: (a: number, b: number) => void;
    readonly __wbg_pargsessionjs_free: (a: number, b: number) => void;
    readonly __wbg_wasmparser_free: (a: number, b: number) => void;
    readonly canonicalJson: (a: number, b: number) => [number, number, number, number];
    readonly canonicalSha256: (a: number, b: number) => [number, number, number, number];
    readonly compileSource: (a: number, b: number) => [number, number, number, number];
    readonly exportText: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly jsonschemaToParg: (a: number, b: number) => [number, number, number, number];
    readonly packArtifact: (a: number, b: number) => [number, number, number, number];
    readonly packedArtifactFromBytes: (a: number, b: number) => [number, number, number];
    readonly pargartifactjs_applyBindings: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly pargartifactjs_applyBindingsArtifact: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly pargartifactjs_entryNames: (a: number) => [number, number];
    readonly pargartifactjs_envelopeJson: (a: number) => [number, number];
    readonly pargartifactjs_export: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly pargartifactjs_from_bytes: (a: number, b: number) => [number, number, number];
    readonly pargartifactjs_generate: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly pargartifactjs_new: (a: number, b: number) => [number, number, number];
    readonly pargartifactjs_openSession: (a: number, b: number, c: number) => [number, number, number];
    readonly pargartifactjs_parseAndBind: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly pargartifactjs_parseShape: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly pargartifactjs_parseShapeBinary: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly pargartifactjs_parseShapeBinaryUtf8: (a: number, b: number, c: number, d: number, e: number) => [number, number, number, number];
    readonly pargartifactjs_parseShapeDiagnostic: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly pargartifactjs_parseShapeRecovering: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly pargartifactjs_parseShapeWithCallDepth: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number, number];
    readonly pargartifactjs_parseShapeWithCompatibility: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number, number];
    readonly pargartifactjs_parseShapeWithReporter: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number) => [number, number, number];
    readonly pargartifactjs_runTests: (a: number) => [number, number, number];
    readonly pargartifactjs_runtimeEnvelopeJson: (a: number) => [number, number];
    readonly pargartifactjs_schema: (a: number) => [number, number, number];
    readonly pargartifactjs_schemaTypescript: (a: number) => [number, number, number];
    readonly pargartifactjs_semanticsHash: (a: number) => any;
    readonly pargartifactjs_smallEnvelopeJson: (a: number) => [number, number];
    readonly pargartifactjs_sourceText: (a: number) => [number, number];
    readonly pargsessionjs_edit: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly pargsessionjs_parseShape: (a: number) => [number, number, number];
    readonly pargsessionjs_parseShapeBinary: (a: number) => [number, number, number, number];
    readonly pargsessionjs_stats: (a: number) => any;
    readonly parsanol_c_last_error: () => number;
    readonly parsanol_c_last_failure: () => number;
    readonly parsanol_c_parse: (a: bigint, b: number, c: number, d: number) => number;
    readonly parsanol_c_parse_len: (a: bigint, b: number, c: number, d: number, e: number) => number;
    readonly parsanol_c_register: (a: number) => bigint;
    readonly parsanol_c_release: (a: bigint) => void;
    readonly parsanol_c_shutdown_parser_worker: () => void;
    readonly parsanol_c_vm_session_new: (a: number) => bigint;
    readonly parsanol_c_vm_session_parse: (a: bigint, b: number, c: number, d: bigint, e: bigint, f: bigint, g: number, h: number) => number;
    readonly parsanol_c_vm_session_release: (a: bigint) => number;
    readonly parsanol_c_vm_session_stats: (a: bigint, b: number, c: number) => number;
    readonly parsanol_grammar_atom_count: (a: number) => number;
    readonly parsanol_grammar_free: (a: number) => void;
    readonly parsanol_grammar_new: (a: number) => number;
    readonly parsanol_grammar_new_with_error: (a: number, b: number) => number;
    readonly parsanol_grammar_root: (a: number) => number;
    readonly parsanol_jsonschema_to_parg: (a: number) => number;
    readonly parsanol_mask_accepting: (a: number) => number;
    readonly parsanol_mask_advance_forced_into: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => number;
    readonly parsanol_mask_advance_into: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly parsanol_mask_free: (a: number) => void;
    readonly parsanol_mask_open: (a: number, b: number, c: number) => number;
    readonly parsanol_mask_step: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly parsanol_mask_step_into: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly parsanol_mask_update: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly parsanol_parg_apply_bindings: (a: number, b: number, c: number) => number;
    readonly parsanol_parg_artifact_envelope_json: (a: number) => number;
    readonly parsanol_parg_artifact_free: (a: number) => void;
    readonly parsanol_parg_artifact_load: (a: number, b: number) => number;
    readonly parsanol_parg_artifact_parse_and_bind: (a: number, b: number, c: number) => number;
    readonly parsanol_parg_artifact_parse_recovering: (a: number, b: number, c: number) => number;
    readonly parsanol_parg_artifact_parse_with_compatibility: (a: number, b: number, c: number, d: number) => number;
    readonly parsanol_parg_artifact_prepare: (a: number, b: number) => number;
    readonly parsanol_parg_artifact_small_envelope_json: (a: number) => number;
    readonly parsanol_parg_binary_free: (a: number, b: number) => void;
    readonly parsanol_parg_canonical_json: (a: number) => number;
    readonly parsanol_parg_canonical_sha256: (a: number) => number;
    readonly parsanol_parg_error: (a: number, b: number) => number;
    readonly parsanol_parg_error_prepared: (a: number, b: number) => number;
    readonly parsanol_parg_export: (a: number, b: number, c: number) => number;
    readonly parsanol_parg_export_text: (a: number, b: number) => number;
    readonly parsanol_parg_free: (a: number) => void;
    readonly parsanol_parg_generate: (a: number, b: number, c: number) => number;
    readonly parsanol_parg_grammar_free: (a: number) => void;
    readonly parsanol_parg_grammar_prepare: (a: number) => number;
    readonly parsanol_parg_pack: (a: number, b: number) => number;
    readonly parsanol_parg_parse: (a: number, b: number) => number;
    readonly parsanol_parg_parse_and_bind: (a: number, b: number, c: number) => number;
    readonly parsanol_parg_parse_binary: (a: number, b: number, c: number) => number;
    readonly parsanol_parg_parse_prepared: (a: number, b: number) => number;
    readonly parsanol_parg_parse_prepared_binary: (a: number, b: number, c: number) => number;
    readonly parsanol_parg_parse_recovering: (a: number, b: number, c: number) => number;
    readonly parsanol_parg_parse_with_compatibility: (a: number, b: number, c: number, d: number) => number;
    readonly parsanol_parg_parse_with_reporter: (a: number, b: number, c: number, d: number, e: number) => number;
    readonly parsanol_parg_render_templates: (a: number, b: number) => number;
    readonly parsanol_parse: (a: number, b: number, c: number) => number;
    readonly parsanol_parse_end_pos: (a: number, b: number) => number;
    readonly parsanol_parse_simple: (a: number, b: number) => number;
    readonly parsanol_regex_to_parg: (a: number) => number;
    readonly parsanol_result_ast_json: (a: number) => number;
    readonly parsanol_result_end_pos: (a: number) => number;
    readonly parsanol_result_error: (a: number) => number;
    readonly parsanol_result_free: (a: number) => void;
    readonly parsanol_result_success: (a: number) => number;
    readonly parsanol_version: () => number;
    readonly regexToParg: (a: number, b: number) => [number, number, number, number];
    readonly renderTemplates: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly setPanicHook: () => void;
    readonly wasmParserFromPackedArtifact: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wasmparser_fromArtifact: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wasmparser_from_packed_artifact: (a: number, b: number, c: number, d: number) => [number, number, number];
    readonly wasmparser_new: (a: number, b: number) => [number, number, number];
    readonly wasmparser_parse: (a: number, b: number, c: number) => [number, number, number];
    readonly wasmparser_parse_flat: (a: number, b: number, c: number) => [number, number, number, number];
    readonly parsanol_string_free: (a: number) => void;
    readonly parsanol_parg_pack_free: (a: number, b: number) => void;
    readonly wasmparser_parse_json: (a: number, b: number, c: number) => [number, number, number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __externref_drop_slice: (a: number, b: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
