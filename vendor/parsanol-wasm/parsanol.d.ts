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
     * Parse and bind in one step: the bound attribute hash as JSON.
     *
     * Returns `{}` when the entry declares no `bindings` block — the
     * parse succeeded, there was simply nothing to bind.
     */
    parseAndBind(entry: string, input: string): string;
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
     * Best-effort recovery (TODO.sota/1): success returns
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
