//! The PARG artifact runtime for TypeScript: checksum-verified artifact
//! load, native wasm parse, bindings application, and schema-driven
//! materialization. The engine is the vendored parsanol wasm build
//! (PargArtifactJs) — no grammar code lives in this package; the baked
//! artifact is the contract.

import { createRequire } from "node:module";
import { existsSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";


/** The `<stem>.pargc` beside a `<stem>.json`, read when it exists and is
 * not older than the JSON; null otherwise. */
function pargcSiblingOf(path: string): Uint8Array | null {
  if (!/\.json$/i.test(path)) {
    return null;
  }
  const sibling = path.replace(/\.json$/i, ".pargc");
  if (!existsSync(sibling)) {
    return null;
  }
  if (statSync(sibling).mtimeMs >= statSync(path).mtimeMs) {
    return readFileSync(sibling);
  }
  return null;
}

/**
 * Compile PARG source to a checksummed artifact in-process — the
 * playground's compiler-in-the-browser seam (site#19). Single-file
 * grammars: `use` imports have no filesystem here and reject with the
 * merge error. The compiler stamp is the wasm build's crate version.
 *
 * @throws when the source does not parse or the grammar is invalid.
 */
export function compileSource(source: string): Record<string, unknown> {
  const engine = wasm();
  try {
    return JSON.parse(engine.compileSource(source)) as Record<string, unknown>;
  } catch (error) {
    if (isEngineTrap(error)) resetWasm(engine);
    throw error;
  }
}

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
export function canonicalJson(value: unknown): string {
  const engine = wasm();
  try {
    return canonicalJsonOf(engine)(JSON.stringify(value));
  } catch (error) {
    if (isEngineTrap(error)) resetWasm(engine);
    throw error;
  }
}

/**
 * The lowercase hex sha256 of {@link canonicalJson}: the canonical gate a
 * runtime checks its own value map against.
 */
export function canonicalSha256(value: unknown): string {
  const engine = wasm();
  try {
    return canonicalSha256Of(engine)(JSON.stringify(value));
  } catch (error) {
    if (isEngineTrap(error)) resetWasm(engine);
    throw error;
  }
}

/**
 * The reverse writer: a value map rendered through the emission templates
 * keyed by its attributes (`{ attribute: "{field} ..." }`), in the map's own
 * order — the half of GetPut a runtime checks by parsing the result again.
 *
 * @throws when a value has no template, or a template names a field the
 * captures do not carry: the writer never drops a value silently.
 */
export function renderTemplates(values: unknown, templates: Record<string, string>): string {
  const engine = wasm();
  try {
    return renderTemplatesOf(engine)(JSON.stringify(values), JSON.stringify(templates));
  } catch (error) {
    if (isEngineTrap(error)) resetWasm(engine);
    throw error;
  }
}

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
export function exportText(envelopeJson: string, format: TextFormat): string {
  const engine = wasm();
  try {
    return exportTextOf(engine)(envelopeJson, format);
  } catch (error) {
    if (isEngineTrap(error)) resetWasm(engine);
    throw error;
  }
}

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
export function exportGrammar(envelopeJson: string, target: ExportTarget, recovery = false): string {
  const engine = wasm();
  try {
    return exportGrammarOf(engine)(envelopeJson, target, recovery);
  } catch (error) {
    if (isEngineTrap(error)) resetWasm(engine);
    throw error;
  }
}

/** Walk up from this module to the package root (which holds package.json). */
const packageRootCache = (() => {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (; !existsSync(join(dir, "package.json")); dir = dirname(dir)) {
    if (dir === dirname(dir)) throw new Error("package.json not found above the parg runtime");
  }
  return dir;
})();

function packageRoot(): string {
  return packageRootCache;
}

// The vendored wasm glue is CommonJS and lives outside the compiled tree,
// so resolve it against the package root at runtime. Loading is deferred
// to the first artifact construction: importing this module costs
// nothing, and the ~1.5 MB wasm compiles only when parsing is real.
const require = createRequire(import.meta.url);
let wasmModule: WasmModule | null = null;

function enginePath(): string {
  return join(packageRoot(), "vendor", "parsanol-wasm", "parsanol.cjs");
}

function wasm(): WasmModule {
  if (wasmModule === null) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    wasmModule = require(enginePath()) as WasmModule;
  }
  return wasmModule;
}

/** Drop a trapped engine: the bindings instantiate the wasm when the module
 * loads, so evicting it from the require cache makes the next `wasm()` call
 * build a fresh instance. A stale caller cannot drop a newer engine. */
function resetWasm(engine: WasmModule): void {
  if (wasmModule !== engine) return;
  wasmModule = null;
  delete require.cache[require.resolve(enginePath())];
}


import { PargRuntimeCore, isEngineTrap, isPackedArtifact, packedAvailable, packedArtifactOf, canonicalAvailable, canonicalJsonOf, canonicalSha256Of, exportAvailable, exportGrammarOf, exportTextOf, generateAvailable, renderTemplatesOf, shapeBinaryAvailable, sessionAvailable, textExportAvailable, type ArtifactSource, type ExportTarget, type TextFormat, type WasmModule } from "./runtime-core.js";
export { deriveTemplate, renderSegments, materializeFromSchema, PargSession, RecursionLimitExceeded, CallDepthLimitExceeded, ShapeDepthLimitExceeded, SchemaVersionError, validateSchemaVersion, SUPPORTED_SCHEMA_MAJOR } from "./runtime-core.js";
export type { FieldRequirement, EntrySchema, Schema, TextFormat, ExportTarget, RenderSegment, RecoveryError, RecoveryEnvelope, ParsingCompatibility, CompatibilityEnvelope, FailureReporter, ReporterError, ReporterEnvelope, Materialized, ParseDiagnostic, ParseDiagnosticEnvelope, SessionStats } from "./runtime-core.js";

/** Node entry: preserves synchronous WASM initialization and filesystem helpers. */
export class PargRuntime extends PargRuntimeCore {
  /** `source` is the artifact's JSON text, or its packed bytes (format
   * v2, engine >= 1.7.0): one digest over the bytes verifies it, and an
   * entry's grammar decodes at that entry's first parse. Every read is
   * the JSON load's. */
  constructor(source: ArtifactSource, entry?: string) {
    super(source, entry, wasm, resetWasm);
  }

  /** The same artifact as bytes (format v2): the engine verifies this
   * JSON artifact with its own JSON load, then packs it. Deterministic.
   * `new PargRuntime(bytes)` loads it; `fromFile` loads either format. */
  static pack(artifactJson: string): Uint8Array {
    return packedArtifactOf(wasm())(artifactJson);
  }

  /** Whether the vendored engine carries the packed-artifact ABI
   * (format v2, parsanol >= 1.7.0). */
  static packedAvailable(): boolean {
    return packedAvailable(wasm());
  }

  /** Whether the vendored engine carries the canonical-gate and
   * reverse-writer ABI (parsanol >= 1.8.1). */
  static canonicalAvailable(): boolean {
    return canonicalAvailable(wasm());
  }

  /** Whether the vendored engine carries the normative text export ABI
   * (`exportText`; newer than 1.8.4). */
  static textExportAvailable(): boolean {
    return textExportAvailable(wasm());
  }

  /** Whether the vendored engine carries the constrained-decoding export
   * (`export`; parsanol >= 0.20.16). */
  static exportAvailable(): boolean {
    return exportAvailable(wasm());
  }

  /** Whether the vendored engine carries the render generation path
   * (`generate`; parsanol >= 0.20.19). */
  static generateAvailable(): boolean {
    return generateAvailable(wasm());
  }

  /** Whether the vendored engine carries the PSW1 binary shaped-tree wire
   * (`parseShapeBinary`; parsanol-rs#1189). When absent, `parseShape` reads
   * the JSON wire. */
  static shapeBinaryAvailable(): boolean {
    return shapeBinaryAvailable(wasm());
  }

  /** Whether the vendored engine carries the edit-aware parse session
   * (`openSession`; parsanol-rs#1208). */
  static sessionAvailable(): boolean {
    return sessionAvailable(wasm());
  }

  /** True when this artifact was compiled from `source` (the current .parg
   * revision). The compiler bakes a bare hex digest; artifacts without the
   * field answer false — unverifiable rather than fresh. */
  compiledFrom(source: string): boolean {
    if (this.sourceHash === null) return false;
    // Node's crypto module is loaded on first use: importing it costs
    // about half of the runtime module's cold import time (rs#1209).
    const { createHash } = require("node:crypto") as typeof import("node:crypto");
    return this.sourceHash === createHash("sha256").update(source).digest("hex");
  }

  /** Load an artifact file and verify it: a packed artifact (it opens
   * with the `PARGBIN1` magic) loads from its bytes, anything else is
   * JSON text. */
  /** Load an artifact file: the packed magic decides the format, and a
   * `.json` prefers the `<stem>.pargc` beside it when that exists and is
   * not older than the JSON (equal mtimes count: the bake writes both at
   * once). A stale sibling -- a JSON re-baked without packing -- is
   * skipped, as is a sibling that does not open with the packed magic. */
  static fromFile(path: string, entry?: string): PargRuntime {
    const data = readFileSync(path);
    const sibling = pargcSiblingOf(path);
    if (sibling !== null && isPackedArtifact(sibling)) {
      return new PargRuntime(sibling, entry);
    }
    return new PargRuntime(isPackedArtifact(data) ? data : data.toString("utf8"), entry);
  }

  /** The artifacts directory: PARG_ARTIFACT_DIR when set. */
  static artifactsDir(): string | null {
    return process.env.PARG_ARTIFACT_DIR ?? null;
  }

  /** Load `<dir>/<grammar>.json`; throws when no artifacts dir is set. */
  static load(grammar: string, entry?: string, dir?: string): PargRuntime {
    const base = dir ?? PargRuntime.artifactsDir();
    if (!base) {
      throw new Error("no artifacts directory: set PARG_ARTIFACT_DIR or pass dir");
    }
    return PargRuntime.fromFile(join(base, `${grammar}.json`), entry);
  }

  /** Load `<dir>/<grammar>.pargc`: the packed artifact a bake emits
   * beside the `.json` (same envelope, same checksum; the load decodes
   * only the small envelope). Throws when no artifacts dir is set. */
  static loadPacked(grammar: string, entry?: string, dir?: string): PargRuntime {
    const base = dir ?? PargRuntime.artifactsDir();
    if (!base) {
      throw new Error("no artifacts directory: set PARG_ARTIFACT_DIR or pass dir");
    }
    return PargRuntime.fromFile(join(base, `${grammar}.pargc`), entry);
  }

}
