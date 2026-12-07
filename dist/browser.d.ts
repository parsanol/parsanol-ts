import type { InitInput } from "../vendor/parsanol-web/parsanol.js";
import { PargRuntimeCore, type ArtifactSource } from "./runtime-core.js";
export { deriveTemplate, renderSegments, materializeFromSchema, RecursionLimitExceeded, CallDepthLimitExceeded, ShapeDepthLimitExceeded } from "./runtime-core.js";
export type { FieldRequirement, EntrySchema, Schema, RenderSegment, RecoveryError, RecoveryEnvelope, ParsingCompatibility, CompatibilityEnvelope, FailureReporter, ReporterError, ReporterEnvelope, Materialized } from "./runtime-core.js";
/** Fetch/instantiate the web-target engine; custom bytes, module or URL are supported. */
export declare function initialize(input?: InitInput | Promise<InitInput>): Promise<void>;
export default initialize;
/** Compile PARG using the same initialized web engine used for parsing. */
export declare function compileSource(source: string): Record<string, unknown>;
export declare class PargRuntime extends PargRuntimeCore {
    /** `source` is the artifact's JSON text, or its packed bytes (format
     * v2, engine >= 1.7.0): one digest over the bytes verifies it, and an
     * entry's grammar decodes at that entry's first parse. */
    constructor(source: ArtifactSource, entry?: string);
    /** The same artifact as bytes (format v2): the engine verifies this
     * JSON artifact with its own JSON load, then packs it. Deterministic. */
    static pack(artifactJson: string): Uint8Array;
    /** Whether the initialized engine carries the packed-artifact ABI
     * (format v2, parsanol >= 1.7.0). */
    static packedAvailable(): boolean;
    /** Source verification uses asynchronous browser WebCrypto, unlike the Node entry. */
    compiledFrom(source: string): Promise<boolean>;
    /** Load a checksummed artifact over HTTP and verify it: a packed
     * artifact (it opens with the `PARGBIN1` magic) loads from its bytes,
     * anything else is JSON text. Rejects non-success HTTP status. */
    static fromURL(url: string | URL, entry?: string): Promise<PargRuntime>;
}
