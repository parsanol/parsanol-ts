import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// A runtime version IS the engine version plus a one-character runtime
// revision (engine 1.6.0 -> 1.6.0.0; a runtime-only fix -> 1.6.0.1). The
// engine is the crate both vendored wasm tiers were built from, and every
// runtime -- this package, @parsanol/wasm, the ruby gem, the python
// package -- versions this way.
const root = new URL("../../", import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8")) as { version: string };
const builtFrom = (tier: string) =>
  JSON.parse(readFileSync(new URL(`vendor/${tier}/BUILT_FROM.json`, root), "utf8")) as {
    crate_version?: string;
  };

describe("the package version is the engine version + one runtime revision", () => {
  it("both vendored wasm tiers were built from the same engine", () => {
    assert.equal(builtFrom("parsanol-wasm").crate_version, builtFrom("parsanol-web").crate_version);
  });

  it("is {engine crate version}.{one character}", () => {
    const engine = builtFrom("parsanol-wasm").crate_version;
    assert.match(engine ?? "", /^\d+\.\d+\.\d+$/);
    assert.match(pkg.version, /^\d+\.\d+\.\d+\.[0-9]$/);
    assert.equal(pkg.version.slice(0, -2), engine);
  });
});
