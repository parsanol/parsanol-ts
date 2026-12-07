//! The PARG artifact runtime for TypeScript: checksum-verified artifact
//! load, native wasm parse, bindings application, and schema-driven
//! materialization. The engine is the vendored parsanol wasm build
//! (PargArtifactJs) — no grammar code lives in this package; the baked
//! artifact is the contract.

import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";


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


import { PargRuntimeCore, isEngineTrap, isPackedArtifact, packedAvailable, packedArtifactOf, type ArtifactSource, type WasmModule } from "./runtime-core.js";
export { deriveTemplate, renderSegments, materializeFromSchema, RecursionLimitExceeded, CallDepthLimitExceeded, ShapeDepthLimitExceeded } from "./runtime-core.js";
export type { FieldRequirement, EntrySchema, Schema, RenderSegment, RecoveryError, RecoveryEnvelope, ParsingCompatibility, CompatibilityEnvelope, FailureReporter, ReporterError, ReporterEnvelope, Materialized } from "./runtime-core.js";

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

  /** True when this artifact was compiled from `source` (the current .parg
   * revision). The compiler bakes a bare hex digest; artifacts without the
   * field answer false — unverifiable rather than fresh. */
  compiledFrom(source: string): boolean {
    if (this.sourceHash === null) return false;
    return this.sourceHash === createHash("sha256").update(source).digest("hex");
  }

  /** Load an artifact file and verify it: a packed artifact (it opens
   * with the `PARGBIN1` magic) loads from its bytes, anything else is
   * JSON text. */
  static fromFile(path: string, entry?: string): PargRuntime {
    const data = readFileSync(path);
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
