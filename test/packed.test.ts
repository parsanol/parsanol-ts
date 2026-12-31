import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PargRuntime } from "../src/runtime.js";
import { isPackedArtifact, PACKED_MAGIC } from "../src/runtime-core.js";

// A minimal self-consistent artifact (str("ab")), checksummed in the
// compiler's canonical form -- the same construction runtime.test.ts uses.
function syntheticArtifact(): string {
  const grammar = { atoms: [{ Str: { pattern: "ab" } }], root: 0 };
  const envelope: Record<string, unknown> = {
    version: "0.0.0",
    grammar: "Synthetic",
    shape: "parsanol-tree/v2",
    edition: 2,
    binding_version: 1,
    entries: { identifier: { root: "identifier", grammar, bindings: [] } },
    preprocess: {},
    tables: {},
    lint: {},
    default_entry: "identifier",
    render: {},
    derive: {},
    tests: [],
    docs: {},
    source: 'grammar Synthetic version "0.0.0" {\n  identifier = "ab"\n  entry identifier: identifier\n}\n',
    source_hash: "",
    compiler_version: "test",
    semantics_hash: `sha256:${"a".repeat(64)}`,
  };
  envelope.source_hash =
    createHash("sha256").update(envelope.source as string).digest("hex");
  return withChecksum(envelope);
}

function canon(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canon);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, v]) => [k, canon(v)]),
    );
  }
  return value;
}

function withChecksum(envelope: Record<string, unknown>): string {
  const payload: Record<string, unknown> = { ...envelope };
  delete payload.checksum;
  envelope.checksum =
    `sha256:${createHash("sha256").update(JSON.stringify(canon(payload))).digest("hex")}`;
  return JSON.stringify(envelope);
}

const sameBytes = (a: Uint8Array, b: Uint8Array): boolean =>
  a.length === b.length && a.every((value, index) => value === b[index]);

describe("packed artifacts (format v2)", {
  skip: PargRuntime.packedAvailable()
    ? false
    : "the vendored engine predates the packed artifact ABI (parsanol >= 1.7.0)",
}, () => {
  const json = syntheticArtifact();

  it("a packed runtime reads like its JSON", () => {
    const reference = new PargRuntime(json);
    const packed = new PargRuntime(PargRuntime.pack(json));
    assert.equal(packed.isPacked, true);
    assert.equal(reference.isPacked, false);
    assert.equal(packed.entry, reference.entry);
    assert.equal(packed.shape, reference.shape);
    assert.equal(packed.sourceHash, reference.sourceHash);
    assert.equal(packed.compilerVersion, reference.compilerVersion);
    assert.equal(packed.semanticsHash, reference.semanticsHash);
    assert.deepEqual(packed.envelope["checksum"], reference.envelope["checksum"]);
    assert.deepEqual(packed.schema, reference.schema);
    assert.deepEqual(packed.parseShape("ab"), reference.parseShape("ab"));
    // The small envelope: every member but the grammar bodies.
    const entries = packed.envelope["entries"] as Record<string, Record<string, unknown>>;
    assert.equal("grammar" in entries["identifier"], false);
    assert.deepEqual(packed.wholeEnvelope(), reference.envelope);
  });

  it("reads the metadata-free runtime envelope and the lazy source when the engine has them", () => {
    const reference = new PargRuntime(json);
    const packed = new PargRuntime(PargRuntime.pack(json));
    try {
      const hasRuntimeEnvelope =
        typeof (packed.artifact as { runtimeEnvelopeJson?: unknown }).runtimeEnvelopeJson === "function";
      assert.equal(
        hasRuntimeEnvelope,
        typeof (packed.artifact as { sourceText?: unknown }).sourceText === "function",
        "the runtime-envelope and source doors ship together",
      );
      assert.equal(packed.source, reference.source, "the source door returns the embedded text");
      assert.equal(packed.sourceHash, reference.sourceHash);
      if (hasRuntimeEnvelope) {
        // rs#1209: the packed construction envelope omits the compile-time
        // metadata; the whole tree still materializes from its blocks.
        for (const field of ["lint", "source", "docs", "tests"]) {
          assert.equal(field in packed.envelope, false, `${field} stays in its lazy block`);
        }
        const entry = (packed.envelope["entries"] as Record<string, Record<string, unknown>>)["identifier"]!;
        assert.equal(entry["root"], "identifier");
        assert.equal("grammar" in entry, false);
        assert.deepEqual(packed.wholeEnvelope(), reference.envelope);
      } else {
        assert.ok("tests" in packed.envelope, "an older engine keeps the small envelope");
      }
    } finally {
      reference.dispose();
      packed.dispose();
    }
  });

  it("packs deterministically and both loads answer the same bytes", () => {
    const bytes = PargRuntime.pack(json);
    assert.equal(isPackedArtifact(bytes), true);
    assert.deepEqual(Array.from(bytes.subarray(0, 8)), Array.from(PACKED_MAGIC));
    assert.equal(sameBytes(PargRuntime.pack(json), bytes), true);
    assert.equal(sameBytes(new PargRuntime(json).toBytes(), bytes), true);
    assert.equal(sameBytes(new PargRuntime(bytes).toBytes(), bytes), true);
    assert.equal(isPackedArtifact(new TextEncoder().encode(json)), false);
  });

  it("fromFile loads whichever format the file is", () => {
    const dir = mkdtempSync(join(tmpdir(), "parsanol-packed-"));
    writeFileSync(join(dir, "a.json"), json);
    writeFileSync(join(dir, "a.pargc"), PargRuntime.pack(json));
    // the sibling is not older than the JSON: it is what the JSON path loads
    const asJson = PargRuntime.fromFile(join(dir, "a.json"));
    const asPacked = PargRuntime.fromFile(join(dir, "a.pargc"));
    assert.equal(asJson.isPacked, true);
    assert.equal(asPacked.isPacked, true);
    assert.deepEqual(asPacked.parseShape("ab"), asJson.parseShape("ab"));
    assert.deepEqual(asPacked.envelope["checksum"], asJson.envelope["checksum"]);
    // loadPacked reads <grammar>.pargc from the artifacts directory.
    const named = PargRuntime.loadPacked("a", undefined, dir);
    assert.equal(named.isPacked, true);
  });

  it("a .json path prefers its .pargc sibling when it is not older", () => {
    const dir = mkdtempSync(join(tmpdir(), "parsanol-pargc-"));
    const jsonPath = join(dir, "demo.artifact.json");
    const packPath = join(dir, "demo.artifact.pargc");
    writeFileSync(jsonPath, json);
    writeFileSync(packPath, PargRuntime.pack(json));
    const now = new Date();
    utimesSync(jsonPath, now, now);
    utimesSync(packPath, now, now);
    assert.equal(PargRuntime.fromFile(jsonPath).isPacked, true);
    // a JSON re-baked after the pack outranks the stale sibling
    const newer = new Date(Date.now() + 60_000);
    utimesSync(jsonPath, newer, newer);
    assert.equal(PargRuntime.fromFile(jsonPath).isPacked, false);
    // a sibling without the packed magic is ignored
    writeFileSync(packPath, json);
    utimesSync(packPath, now, now);
    assert.equal(PargRuntime.fromFile(jsonPath).isPacked, false);
  });

  it("a tampered byte refuses at load, and the engine names the digest", () => {
    const damaged = PargRuntime.pack(json);
    damaged[damaged.length - 1] ^= 0x01;
    assert.throws(() => new PargRuntime(damaged), /checksum/i);
  });

  it("JSON text is not a packed artifact", () => {
    assert.throws(
      () => new PargRuntime(new TextEncoder().encode(json)),
      /not a packed artifact/,
    );
  });
});
