import { createHash } from "node:crypto";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PargRuntime, SchemaVersionError } from "../src/runtime.js";

// Runtime parity (parsanol-ts#160): shared fixtures for schema_version
// validation, structured parse diagnostics, state atoms, Unicode
// boundaries/lookbehind/classes, and large-input stack safety.

const here = dirname(fileURLToPath(import.meta.url));
let root = here;
while (!existsSync(join(root, "package.json"))) root = dirname(root);
const fixture = (name: string): string =>
  readFileSync(join(root, "test", "fixtures", name), "utf8");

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

function stamped(remove: boolean, schemaVersion: unknown): string {
  const env = JSON.parse(fixture("parg_diagnostics_parity.artifact.json"));
  if (remove) delete env.schema_version;
  else env.schema_version = schemaVersion;
  delete env.checksum;
  env.checksum =
    `sha256:${createHash("sha256").update(JSON.stringify(canon(env))).digest("hex")}`;
  return JSON.stringify(env);
}

describe("schema_version validation (rs#1007)", () => {
  it("accepts 1.x.y and absent", () => {
    for (const version of ["1.0.0", "1.9.9"]) {
      const rt = new PargRuntime(stamped(false, version));
      assert.ok(rt.entry.length > 0);
    }
    const absent = new PargRuntime(stamped(true, undefined));
    assert.ok(absent.entry.length > 0);
  });

  it("rejects a non-1 major with SchemaVersionError", () => {
    assert.throws(() => new PargRuntime(stamped(false, "2.0.0")), SchemaVersionError);
  });

  it("rejects malformed values with SchemaVersionError", () => {
    for (const bad of ["1.2", "1.0.0.0", "v1.0.0", "", 1]) {
      assert.throws(() => new PargRuntime(stamped(false, bad)), SchemaVersionError);
    }
  });
});

describe("structured parse diagnostics parity (rs#1010)", () => {
  const fixtureDoc = JSON.parse(fixture("parg_diagnostics_parity.json")) as {
    entry: string;
    cases: { name: string; input: string; diagnostic: Record<string, unknown> }[];
  };
  const rt = new PargRuntime(
    fixture("parg_diagnostics_parity.artifact.json"),
    fixtureDoc.entry,
  );

  for (const testCase of fixtureDoc.cases) {
    it(`matches the shared diagnostic: ${testCase.name}`, () => {
      const got = rt.parseShapeDiagnostic(testCase.input);
      assert.equal(got.ok, false);
      if (!got.ok) assert.deepEqual(got.diagnostic, testCase.diagnostic);
    });
  }

  it("returns { ok: true, shape } on acceptance", () => {
    const got = rt.parseShapeDiagnostic("xy:;");
    assert.equal(got.ok, true);
    if (got.ok) assert.ok(got.shape !== undefined);
  });
});

describe("state atoms and Unicode boundaries", () => {
  it("parses a dynamic state-atom artifact and rejects a bad input", () => {
    const rt = new PargRuntime(fixture("state_atoms.json"));
    assert.equal(rt.envelope["dynamic"], true);
    assert.notEqual(rt.parseShape("a"), undefined);
    assert.throws(() => rt.parseShape("b"));
  });

  for (const name of [
    "unicode_word_boundary.json",
    "unicode_lookbehind.json",
    "unicode_classes.json",
  ]) {
    it(`replays the embedded suite: ${name}`, () => {
      const rt = new PargRuntime(fixture(name));
      assert.deepEqual(rt.runTests(), []);
    });
  }
});

describe("large-input stack safety", () => {
  it("parses a 20k-element JSON array on the wasm engine", () => {
    const rt = new PargRuntime(fixture("constrain_json.json"));
    const text = `[${Array.from({ length: 20000 }, (_, i) => i).join(",")}]`;
    assert.notEqual(rt.parseShape(text), undefined);
  });

  it("deep nesting is a typed resource error, not a stack crash", () => {
    const rt = new PargRuntime(fixture("constrain_json.json"));
    const text = "[".repeat(5000) + "1" + "]".repeat(5000);
    assert.throws(() => rt.parseShape(text));
  });
});
