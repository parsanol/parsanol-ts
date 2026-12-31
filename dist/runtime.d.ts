/**
 * Compile PARG source to a checksummed artifact in-process — the
 * playground's compiler-in-the-browser seam (site#19). Single-file
 * grammars: `use` imports have no filesystem here and reject with the
 * merge error. The compiler stamp is the wasm build's crate version.
 *
 * @throws when the source does not parse or the grammar is invalid.
 */
export declare function compileSource(source: string): Record<string, unknown>;
/**
 * RFC 8785 (JCS) canonical JSON of a value tree: object keys sorted by
 * UTF-16 code unit, no whitespace, floats in the ECMAScript spelling — the
 * cross-runtime identity of a bound map, computed by the engine. NOT the
 * artifact checksum's canonicalization.
 *
 * The value crosses as `JSON.stringify` text, so the engine re-spells what
 * JavaScript serialized: a float arrives in its shortest round-trip digits,
 * and NaN/Infinity arrive as `null` (JSON.stringify's own rule, since JSON
 * has no spelling for them).
 *
 * @throws when the engine predates the ABI or the value is not JSON.
 */
export declare function canonicalJson(value: unknown): string;
/**
 * The lowercase hex sha256 of {@link canonicalJson}: the canonical gate a
 * runtime checks its own value map against.
 */
export declare function canonicalSha256(value: unknown): string;
/**
 * The reverse writer: a value map rendered through the emission templates
 * keyed by its attributes (`{ attribute: "{field} ..." }`), in the map's own
 * order — the half of GetPut a runtime checks by parsing the result again.
 *
 * @throws when a value has no template, or a template names a field the
 * captures do not carry: the writer never drops a value silently.
 */
export declare function renderTemplates(values: unknown, templates: Record<string, string>): string;
/**
 * The normative text export: an artifact envelope (`envelopeJson`) rendered
 * as RFC 5234 ABNF (`"abnf"`) or W3C XML EBNF (`"ebnf"`) -- the grammar
 * document published beside the artifact, carrying its `##` doc comments and
 * a header pinning the artifact checksum. A pure function of the envelope:
 * the same artifact bytes render the same text.
 *
 * @throws when the engine predates the door, or a construct no dialect
 * spells: the construct is named, never silently dropped.
 */
export declare function exportText(envelopeJson: string, format: TextFormat): string;
/**
 * The constrained-decoding export of an artifact envelope: XGrammar's EBNF
 * (`"xgrammar"`, `name ::= body`) or llguidance's Lark subset
 * (`"llguidance"`, `name: body` behind a `start:` prologue). `recovery`
 * lowers each declared resync pattern as an escape alternative at the
 * repetition spine. A pure function of the envelope: the same artifact bytes
 * lower to the same text.
 *
 * @throws when the engine predates the door, the target is unknown, or the
 * grammar holds a construct the target cannot spell: it is named, never
 * silently dropped.
 */
export declare function exportGrammar(envelopeJson: string, target: ExportTarget, recovery?: boolean): string;
import { PargRuntimeCore, type ArtifactSource, type ExportTarget, type TextFormat } from "./runtime-core.js";
export { deriveTemplate, renderSegments, materializeFromSchema, PargSession, RecursionLimitExceeded, CallDepthLimitExceeded, ShapeDepthLimitExceeded, SchemaVersionError, validateSchemaVersion, SUPPORTED_SCHEMA_MAJOR } from "./runtime-core.js";
export type { FieldRequirement, EntrySchema, Schema, TextFormat, ExportTarget, RenderSegment, RecoveryError, RecoveryEnvelope, ParsingCompatibility, CompatibilityEnvelope, FailureReporter, ReporterError, ReporterEnvelope, Materialized, ParseDiagnostic, ParseDiagnosticEnvelope, SessionStats } from "./runtime-core.js";
/** Node entry: preserves synchronous WASM initialization and filesystem helpers. */
export declare class PargRuntime extends PargRuntimeCore {
    /** `source` is the artifact's JSON text, or its packed bytes (format
     * v2, engine >= 1.7.0): one digest over the bytes verifies it, and an
     * entry's grammar decodes at that entry's first parse. Every read is
     * the JSON load's. */
    constructor(source: ArtifactSource, entry?: string);
    /** The same artifact as bytes (format v2): the engine verifies this
     * JSON artifact with its own JSON load, then packs it. Deterministic.
     * `new PargRuntime(bytes)` loads it; `fromFile` loads either format. */
    static pack(artifactJson: string): Uint8Array;
    /** Whether the vendored engine carries the packed-artifact ABI
     * (format v2, parsanol >= 1.7.0). */
    static packedAvailable(): boolean;
    /** Whether the vendored engine carries the canonical-gate and
     * reverse-writer ABI (parsanol >= 1.8.1). */
    static canonicalAvailable(): boolean;
    /** Whether the vendored engine carries the normative text export ABI
     * (`exportText`; newer than 1.8.4). */
    static textExportAvailable(): boolean;
    /** Whether the vendored engine carries the constrained-decoding export
     * (`export`; parsanol >= 0.20.16). */
    static exportAvailable(): boolean;
    /** Whether the vendored engine carries the render generation path
     * (`generate`; parsanol >= 0.20.19). */
    static generateAvailable(): boolean;
    /** Whether the vendored engine carries the PSW1 binary shaped-tree wire
     * (`parseShapeBinary`; parsanol-rs#1189). When absent, `parseShape` reads
     * the JSON wire. */
    static shapeBinaryAvailable(): boolean;
    /** Whether the vendored engine carries the edit-aware parse session
     * (`openSession`; parsanol-rs#1208). */
    static sessionAvailable(): boolean;
    /** True when this artifact was compiled from `source` (the current .parg
     * revision). The compiler bakes a bare hex digest; artifacts without the
     * field answer false — unverifiable rather than fresh. */
    compiledFrom(source: string): boolean;
    /** Load an artifact file and verify it: a packed artifact (it opens
     * with the `PARGBIN1` magic) loads from its bytes, anything else is
     * JSON text. */
    /** Load an artifact file: the packed magic decides the format, and a
     * `.json` prefers the `<stem>.pargc` beside it when that exists and is
     * not older than the JSON (equal mtimes count: the bake writes both at
     * once). A stale sibling -- a JSON re-baked without packing -- is
     * skipped, as is a sibling that does not open with the packed magic. */
    static fromFile(path: string, entry?: string): PargRuntime;
    /** The artifacts directory: PARG_ARTIFACT_DIR when set. */
    static artifactsDir(): string | null;
    /** Load `<dir>/<grammar>.json`; throws when no artifacts dir is set. */
    static load(grammar: string, entry?: string, dir?: string): PargRuntime;
    /** Load `<dir>/<grammar>.pargc`: the packed artifact a bake emits
     * beside the `.json` (same envelope, same checksum; the load decodes
     * only the small envelope). Throws when no artifacts dir is set. */
    static loadPacked(grammar: string, entry?: string, dir?: string): PargRuntime;
}
