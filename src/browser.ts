/** Browser entry backed by the target=web Parsanol engine. */
import initWasm, * as webWasm from "../vendor/parsanol-web/parsanol.js";
import type { InitInput } from "../vendor/parsanol-web/parsanol.js";
import { PargRuntimeCore, canonicalAvailable, canonicalJsonOf, canonicalSha256Of, exportAvailable, exportGrammarOf, exportTextOf, generateAvailable, isPackedArtifact, packedAvailable, packedArtifactOf, renderTemplatesOf, shapeBinaryAvailable, sessionAvailable, textExportAvailable, type ArtifactSource, type ExportTarget, type TextFormat, type WasmModule } from "./runtime-core.js";
export { deriveTemplate, renderSegments, materializeFromSchema, PargSession, RecursionLimitExceeded, CallDepthLimitExceeded, ShapeDepthLimitExceeded, SchemaVersionError, validateSchemaVersion, SUPPORTED_SCHEMA_MAJOR } from "./runtime-core.js";
export { PargArtifactJs } from "../vendor/parsanol-web/parsanol.js";
export type { FieldRequirement, EntrySchema, Schema, TextFormat, ExportTarget, RenderSegment, RecoveryError, RecoveryEnvelope, ParsingCompatibility, CompatibilityEnvelope, FailureReporter, ReporterError, ReporterEnvelope, Materialized, ParseDiagnostic, ParseDiagnosticEnvelope, SessionStats } from "./runtime-core.js";

let initialized = false;

/** Fetch/instantiate the web-target engine; custom bytes, module or URL are supported. */
export async function initialize(input?: InitInput | Promise<InitInput>): Promise<void> {
  await initWasm(input === undefined ? undefined : { module_or_path: input });
  initialized = true;
}
export default initialize;

function wasm(): WasmModule {
  if (!initialized) throw new Error("Parsanol browser engine is not initialized; await initialize() first");
  return webWasm;
}

/** Compile PARG using the same initialized web engine used for parsing. */
export function compileSource(source: string): Record<string, unknown> {
  return JSON.parse(wasm().compileSource(source)) as Record<string, unknown>;
}

/** RFC 8785 canonical JSON of a value tree, through the initialized engine
 * (engine >= 1.8.1). The value crosses as `JSON.stringify` text, so
 * NaN/Infinity arrive as `null`. NOT the artifact checksum's form. */
export function canonicalJson(value: unknown): string {
  return canonicalJsonOf(wasm())(JSON.stringify(value));
}

/** The lowercase hex sha256 of {@link canonicalJson}: the canonical gate. */
export function canonicalSha256(value: unknown): string {
  return canonicalSha256Of(wasm())(JSON.stringify(value));
}

/** The reverse writer: a value map through its emission templates, in the
 * map's own order. Throws when a value has no template or a template names
 * an absent field. */
export function renderTemplates(values: unknown, templates: Record<string, string>): string {
  return renderTemplatesOf(wasm())(JSON.stringify(values), JSON.stringify(templates));
}

/** The normative text export: an artifact envelope as RFC 5234 ABNF
 * (`"abnf"`) or W3C XML EBNF (`"ebnf"`) through the initialized engine --
 * the grammar document published beside the artifact. Throws when the
 * engine predates the door or a construct no dialect spells. */
export function exportText(envelopeJson: string, format: TextFormat): string {
  return exportTextOf(wasm())(envelopeJson, format);
}

/** The constrained-decoding export of an artifact envelope: XGrammar's EBNF
 * (`"xgrammar"`) or llguidance's Lark subset (`"llguidance"`), each declared
 * resync pattern lowered as a spine escape alternative under `recovery`.
 * Throws when the engine predates the door, the target is unknown, or a
 * construct cannot be spelled: it is named, never silently dropped. */
export function exportGrammar(envelopeJson: string, target: ExportTarget, recovery = false): string {
  return exportGrammarOf(wasm())(envelopeJson, target, recovery);
}

export class PargRuntime extends PargRuntimeCore {
  /** `source` is the artifact's JSON text, or its packed bytes (format
   * v2, engine >= 1.7.0): one digest over the bytes verifies it, and an
   * entry's grammar decodes at that entry's first parse. */
  constructor(source: ArtifactSource, entry?: string) {
    super(source, entry, wasm);
  }

  /** The same artifact as bytes (format v2): the engine verifies this
   * JSON artifact with its own JSON load, then packs it. Deterministic. */
  static pack(artifactJson: string): Uint8Array {
    return packedArtifactOf(wasm())(artifactJson);
  }

  /** Whether the initialized engine carries the packed-artifact ABI
   * (format v2, parsanol >= 1.7.0). */
  static packedAvailable(): boolean {
    return packedAvailable(wasm());
  }

  /** Whether the initialized engine carries the canonical-gate and
   * reverse-writer ABI (engine >= 1.8.1). */
  static canonicalAvailable(): boolean {
    return canonicalAvailable(wasm());
  }

  /** Whether the initialized engine carries the normative text export ABI
   * (`exportText`; newer than 1.8.4). */
  static textExportAvailable(): boolean {
    return textExportAvailable(wasm());
  }

  /** Whether the initialized engine carries the constrained-decoding export
   * (`export`; parsanol >= 0.20.16). */
  static exportAvailable(): boolean {
    return exportAvailable(wasm());
  }

  /** Whether the initialized engine carries the render generation path
   * (`generate`; parsanol >= 0.20.19). */
  static generateAvailable(): boolean {
    return generateAvailable(wasm());
  }

  /** Whether the initialized engine carries the PSW1 binary shaped-tree wire
   * (`parseShapeBinary`; parsanol-rs#1189). When absent, `parseShape` reads
   * the JSON wire. */
  static shapeBinaryAvailable(): boolean {
    return shapeBinaryAvailable(wasm());
  }

  /** Whether the initialized engine carries the edit-aware parse session
   * (`openSession`; parsanol-rs#1208). */
  static sessionAvailable(): boolean {
    return sessionAvailable(wasm());
  }

  /** Source verification uses asynchronous browser WebCrypto, unlike the Node entry. */
  async compiledFrom(source: string): Promise<boolean> {
    if (this.sourceHash === null) return false;
    if (!globalThis.crypto?.subtle) throw new Error("source verification requires WebCrypto in a secure context");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
    const hex = Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, "0")).join("");
    return this.sourceHash === hex;
  }

  /** Load a checksummed artifact over HTTP and verify it: a packed
   * artifact (it opens with the `PARGBIN1` magic) loads from its bytes,
   * anything else is JSON text. Rejects non-success HTTP status. */
  static async fromURL(url: string | URL, entry?: string): Promise<PargRuntime> {
    await initialize();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`artifact fetch failed: HTTP ${response.status}`);
    const data = new Uint8Array(await response.arrayBuffer());
    return new PargRuntime(isPackedArtifact(data) ? data : new TextDecoder().decode(data), entry);
  }
}
