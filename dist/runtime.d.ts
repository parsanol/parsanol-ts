/**
 * Compile PARG source to a checksummed artifact in-process — the
 * playground's compiler-in-the-browser seam (site#19). Single-file
 * grammars: `use` imports have no filesystem here and reject with the
 * merge error. The compiler stamp is the wasm build's crate version.
 *
 * @throws when the source does not parse or the grammar is invalid.
 */
export declare function compileSource(source: string): Record<string, unknown>;
import { PargRuntimeCore, type ArtifactSource } from "./runtime-core.js";
export { deriveTemplate, renderSegments, materializeFromSchema, RecursionLimitExceeded, CallDepthLimitExceeded, ShapeDepthLimitExceeded } from "./runtime-core.js";
export type { FieldRequirement, EntrySchema, Schema, RenderSegment, RecoveryError, RecoveryEnvelope, ParsingCompatibility, CompatibilityEnvelope, FailureReporter, ReporterError, ReporterEnvelope, Materialized } from "./runtime-core.js";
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
