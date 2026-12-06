import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// A runtime version IS the engine version plus a one-character runtime
// revision. npm takes three numeric segments only, so here the revision
// is folded into the patch digit: patch = engine patch * 10 + revision
// (engine 1.6.0 -> 1.6.0; a runtime-only fix -> 1.6.1; engine 1.6.1 ->
// 1.6.10). PyPI and RubyGems carry the literal form (1.6.0.0).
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

  it("is {engine major}.{engine minor}.{engine patch * 10 + revision}", () => {
    const engine = builtFrom("parsanol-wasm").crate_version ?? "";
    assert.match(engine, /^\d+\.\d+\.\d+$/);
    assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
    const [engineMajor, engineMinor, enginePatch] = engine.split(".").map(Number);
    const [major, minor, patch] = pkg.version.split(".").map(Number);
    assert.equal(major, engineMajor);
    assert.equal(minor, engineMinor);
    assert.equal(Math.floor(patch / 10), enginePatch);
  });
});
