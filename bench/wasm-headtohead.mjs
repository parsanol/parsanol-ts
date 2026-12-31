#!/usr/bin/env node
// Same-host wasm receipt: parsanol wasm vs web-tree-sitter (wasm) on the
// JSON corpus. Covers the three browser-tier axes:
//   1. raw parse throughput (us/byte) on the shared JSON corpus,
//   2. artifact / grammar load (packed .pargc vs Parser.init + Language.load),
//   3. keystroke incremental step (tree-sitter Tree.edit + re-parse; the
//      parsanol session door `PargRuntime.openSession()` -> `edit()` +
//      `parseShape()` when the engine carries it — parsanol-rs#1208 — and
//      the full re-parse fallback on older engines when it does not).
//
// Usage:
//   node bench/wasm-headtohead.mjs [--quick] [--json <path>]
//
// Environment: Node >= 22. Dev dependencies (package.json): web-tree-sitter,
// tree-sitter-json (for its official tree-sitter-json.wasm side module).
//
// Every timed parse is verified complete and error-free before it counts:
// parsanol's JSON grammar rejects trailing bytes (checked), and tree-sitter
// trees must have !rootNode.hasError and rootNode.endIndex === input length.
// The host may be busy: wall and process CPU (process.cpuUsage) are both
// recorded, with min/median/p95/max and the load average at section edges.

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { cpus, loadavg, platform, release, arch, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath, pathToFileURL } from "node:url";

const SCRIPT = fileURLToPath(import.meta.url);
const ROOT = dirname(dirname(SCRIPT));
const require = createRequire(import.meta.url);

const argv = process.argv.slice(2);
const QUICK = argv.includes("--quick");
const JSON_OUT = (() => {
  const i = argv.indexOf("--json");
  return i >= 0 ? argv[i + 1] : null;
})();
const COLD_INDEX = argv.indexOf("--cold");

// ---------------------------------------------------------------- helpers

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function stats(values) {
  const s = [...values].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.max(0, Math.round((s.length - 1) * p)))];
  const sum = s.reduce((a, b) => a + b, 0);
  return {
    n: s.length,
    min: s[0],
    p50: q(0.5),
    p95: q(0.95),
    max: s[s.length - 1],
    mean: sum / s.length,
  };
}

function measureSync(fn) {
  const c0 = process.cpuUsage();
  const t0 = process.hrtime.bigint();
  const out = fn();
  const wallUs = Number(process.hrtime.bigint() - t0) / 1000;
  const c = process.cpuUsage(c0);
  return { out, wallUs, cpuUs: c.user + c.system };
}

async function measureAsync(fn) {
  const c0 = process.cpuUsage();
  const t0 = process.hrtime.bigint();
  const out = await fn();
  const wallUs = Number(process.hrtime.bigint() - t0) / 1000;
  const c = process.cpuUsage(c0);
  return { out, wallUs, cpuUs: c.user + c.system };
}

function fmtUs(us) {
  if (us >= 1_000_000) return `${(us / 1_000_000).toFixed(2)} s`;
  if (us >= 1_000) return `${(us / 1000).toFixed(2)} ms`;
  return `${us.toFixed(1)} us`;
}

function fmtStats(s, unit = "us") {
  const f = unit === "us" ? fmtUs : (v) => `${v.toFixed(2)} ms`;
  return `min ${f(s.min)}, p50 ${f(s.p50)}, p95 ${f(s.p95)}, max ${f(s.max)} (n=${s.n})`;
}

function loadavgNow() {
  return loadavg().map((x) => Number(x.toFixed(2)));
}

function packageVersion(name) {
  const file = join(ROOT, "node_modules", name, "package.json");
  return JSON.parse(readFileSync(file, "utf8")).version;
}

function commandVersion(cmd, args) {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", timeout: 10_000 }).trim();
  } catch {
    return null;
  }
}

function pointAt(text, offset) {
  // 0-based {row, column} for a JS string offset. The corpus is ASCII, so
  // JS code units, bytes and tree-sitter columns coincide.
  let row = 0;
  let lastNewline = -1;
  let idx;
  while ((idx = text.indexOf("\n", lastNewline + 1)) !== -1 && idx < offset) {
    row += 1;
    lastNewline = idx;
  }
  return { row, column: offset - (lastNewline + 1) };
}

// A postorder (type, start, end, missing) hash of a tree-sitter tree, the
// JS counterpart of the native receipt's tree_hash (rs#528). Used on sampled
// steps; the per-step structural check is the S-expression comparison.
function treeRangeHash(tree) {
  const cursor = tree.walk();
  let h = 0;
  for (;;) {
    const s = `${cursor.nodeType}:${cursor.startIndex}:${cursor.endIndex}:${cursor.nodeIsMissing ? 1 : 0}`;
    for (let i = 0; i < s.length; i++) {
      h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
    }
    if (cursor.gotoFirstChild()) continue;
    for (;;) {
      if (cursor.gotoNextSibling()) break;
      if (!cursor.gotoParent()) {
        cursor.delete();
        return h;
      }
    }
  }
}

function spliceEdit(text, edit) {
  return text.slice(0, edit.pos) + edit.text + text.slice(edit.pos + edit.del);
}

function bytesEqual(a, b) {
  return Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
}

function treeSitterEdit(text, next, edit) {
  return {
    startIndex: edit.pos,
    oldEndIndex: edit.pos + edit.del,
    newEndIndex: edit.pos + edit.text.length,
    startPosition: pointAt(text, edit.pos),
    oldEndPosition: pointAt(text, edit.pos + edit.del),
    newEndPosition: pointAt(next, edit.pos + edit.text.length),
  };
}

// ---------------------------------------------------------------- cold child

async function coldMode(engine, tmpDir, grammarWasmPath) {
  const t0 = performance.now();
  let out;
  if (engine === "parsanol") {
    const { PargRuntime } = await import(
      pathToFileURL(join(ROOT, "dist", "runtime.js")).href
    );
    const importMs = performance.now() - t0;
    // Instantiate the vendored engine wasm, then load the packed .pargc
    // through the runtime's public packed loader.
    PargRuntime.packedAvailable();
    const initMs = performance.now() - t0 - importMs;
    const rt = PargRuntime.loadPacked("json", "main", tmpDir);
    const loadEnd = performance.now();
    const loadMs = loadEnd - t0 - importMs - initMs;
    const p0 = performance.now();
    const shape = rt.parseShape('{"a":1}');
    const firstParseMs = performance.now() - p0;
    const ok = !!shape && typeof shape === "object" && !Array.isArray(shape);
    rt.dispose();
    out = {
      engine,
      load_ms: loadEnd - t0,
      import_ms: importMs,
      runtime_init_ms: initMs,
      artifact_load_ms: loadMs,
      first_parse_ms: firstParseMs,
      ready_ms: loadEnd - t0 + firstParseMs,
      since_start_ms: process.uptime() * 1000,
      ok,
    };
  } else if (engine === "tree-sitter") {
    const { Parser, Language } = await import("web-tree-sitter");
    const importMs = performance.now() - t0;
    await Parser.init();
    const initMs = performance.now() - t0 - importMs;
    const lang = await Language.load(grammarWasmPath);
    const loadMs = performance.now() - t0 - importMs - initMs;
    const parser = new Parser();
    parser.setLanguage(lang);
    const loadEnd = performance.now();
    const p0 = performance.now();
    const tree = parser.parse('{"a":1}');
    const firstParseMs = performance.now() - p0;
    const ok =
      !!tree &&
      !tree.rootNode.hasError &&
      tree.rootNode.endIndex === 7;
    tree?.delete();
    parser.delete();
    out = {
      engine,
      load_ms: loadEnd - t0,
      import_ms: importMs,
      runtime_init_ms: initMs,
      artifact_load_ms: loadMs,
      first_parse_ms: firstParseMs,
      ready_ms: loadEnd - t0 + firstParseMs,
      since_start_ms: process.uptime() * 1000,
      ok,
    };
  } else {
    throw new Error(`unknown cold engine: ${engine}`);
  }
  console.log(JSON.stringify(out));
}

async function coldChild(engine, tmpDir, grammarWasmPath) {
  const stdout = execFileSync(
    process.execPath,
    [SCRIPT, "--cold", engine, tmpDir, grammarWasmPath],
    { encoding: "utf8", timeout: 180_000 },
  );
  const lines = stdout.trim().split("\n").filter(Boolean);
  const result = JSON.parse(lines[lines.length - 1]);
  if (!result.ok) {
    throw new Error(`cold child failed for ${engine}: ${stdout}`);
  }
  return result;
}

// ---------------------------------------------------------------- main

async function main() {
  const meta = {
    date: new Date().toISOString(),
    node: process.version,
    npm_version: commandVersion("npm", ["--version"]),
    host: `${platform()} ${release()} ${arch()}`,
    cpu: cpus()[0]?.model ?? "unknown",
    cores: cpus().length,
    loadavg_start: loadavgNow(),
    parsanol_package_version: JSON.parse(
      readFileSync(join(ROOT, "package.json"), "utf8"),
    ).version,
    web_tree_sitter_version: packageVersion("web-tree-sitter"),
    tree_sitter_json_version: packageVersion("tree-sitter-json"),
  };

  const corpusDir = join(ROOT, "benchmarks", "corpora", "json");
  const tracesDir = join(ROOT, "benchmarks", "corpora", "traces");
  const artifactPath = join(ROOT, "test", "fixtures", "constrain_json.json");
  const artifactJson = readFileSync(artifactPath, "utf8");
  const artifactBytes = readFileSync(artifactPath);
  const engineBuiltFrom = JSON.parse(
    readFileSync(join(ROOT, "vendor", "parsanol-wasm", "BUILT_FROM.json"), "utf8"),
  );
  const parsanolWasmPath = join(ROOT, "vendor", "parsanol-wasm", "parsanol_bg.wasm");
  const parsanolWasmBytes = readFileSync(parsanolWasmPath);
  const grammarWasmPath = require.resolve("tree-sitter-json/tree-sitter-json.wasm");
  const grammarWasmBytes = readFileSync(grammarWasmPath);
  const tsRuntimeWasmPath = require.resolve("web-tree-sitter/web-tree-sitter.wasm");
  meta.engine_crate_version = engineBuiltFrom.crate_version;
  meta.engine_source_commit = engineBuiltFrom.built_source_commit;
  meta.engine_target = engineBuiltFrom.target;
  meta.binaries = {
    "vendor/parsanol-wasm/parsanol_bg.wasm": {
      bytes: parsanolWasmBytes.length,
      sha256: sha256(parsanolWasmBytes),
    },
    "vendor/parsanol-web/parsanol_bg.wasm": {
      bytes: readFileSync(
        join(ROOT, "vendor", "parsanol-web", "parsanol_bg.wasm"),
      ).length,
      sha256: sha256(
        readFileSync(join(ROOT, "vendor", "parsanol-web", "parsanol_bg.wasm")),
      ),
    },
    "web-tree-sitter/web-tree-sitter.wasm": {
      bytes: readFileSync(tsRuntimeWasmPath).length,
      sha256: sha256(readFileSync(tsRuntimeWasmPath)),
    },
    "tree-sitter-json/tree-sitter-json.wasm": {
      bytes: grammarWasmBytes.length,
      sha256: sha256(grammarWasmBytes),
    },
    "test/fixtures/constrain_json.json": {
      bytes: artifactBytes.length,
      sha256: sha256(artifactBytes),
    },
  };

  const docNames = ["doc0.json", "doc1.json", "doc2.json", "doc3.json"];
  const docs = docNames.map((name) => {
    const file = join(corpusDir, name);
    const buf = readFileSync(file);
    const text = buf.toString("utf8");
    JSON.parse(text); // the corpus must be real JSON
    return { name, bytes: Buffer.byteLength(buf), sha256: sha256(buf), text };
  });

  // Engines.
  const { PargRuntime } = await import(
    pathToFileURL(join(ROOT, "dist", "runtime.js")).href
  );
  const psRt = new PargRuntime(artifactJson);
  const vendorWasm = require(join(ROOT, "vendor", "parsanol-wasm", "parsanol.cjs"));
  const rawArtifact = new vendorWasm.PargArtifactJs(artifactJson);

  const { Parser, Language } = await import("web-tree-sitter");
  await Parser.init();
  const tsLanguage = await Language.load(grammarWasmPath);
  const tsParser = new Parser();
  tsParser.setLanguage(tsLanguage);

  // Full-consumption proof before timing: the JSON grammar must reject
  // trailing bytes on the parsanol side, and both engines must accept the
  // corpus cleanly.
  for (const doc of docs) {
    const bad = `${doc.text}x`;
    let rejected = false;
    try {
      psRt.parseShape(bad);
    } catch {
      rejected = true;
    }
    if (!rejected) {
      throw new Error(`parsanol accepted trailing bytes after ${doc.name}`);
    }
    const psShape = psRt.parseShape(doc.text);
    if (!psShape || typeof psShape !== "object") {
      throw new Error(`parsanol did not return a shape for ${doc.name}`);
    }
    const tree = tsParser.parse(doc.text);
    if (!tree || tree.rootNode.hasError || tree.rootNode.endIndex !== doc.text.length) {
      throw new Error(`tree-sitter did not parse ${doc.name} cleanly`);
    }
    tree.delete();
    const trailing = tsParser.parse(`${doc.text}x`);
    if (
      trailing &&
      !trailing.rootNode.hasError &&
      trailing.rootNode.endIndex === doc.text.length + 1
    ) {
      throw new Error(`tree-sitter accepted trailing bytes after ${doc.name}`);
    }
    trailing?.delete();
  }

  // ------------------------------------------------------------ load axis
  const loadWarmReps = QUICK ? 5 : 31;
  const coldReps = QUICK ? 3 : 7;
  const packedBytes = PargRuntime.pack(artifactJson);
  const tmpDir = mkdtempSync(join(tmpdir(), "parsanol-ts-185-"));
  writeFileSync(join(tmpDir, "json.pargc"), packedBytes);

  // Warm up the packed/JSON loader and measure pack once (informational).
  new PargRuntime(packedBytes).dispose();
  new PargRuntime(artifactJson).dispose();
  const packSamples = [];
  for (let i = 0; i < (QUICK ? 2 : 5); i++) {
    const t = measureSync(() => PargRuntime.pack(artifactJson));
    packSamples.push({ wall: t.wallUs, cpu: t.cpuUs });
  }

  async function warmSeries(label, fn, cleanup, repeats) {
    for (let i = 0; i < (QUICK ? 2 : 3); i++) {
      const r = await fn();
      cleanup?.(r);
    }
    const wall = [];
    const cpu = [];
    for (let i = 0; i < repeats; i++) {
      const r = await measureAsync(fn);
      wall.push(r.wallUs);
      cpu.push(r.cpuUs);
      cleanup?.(r.out);
    }
    return { label, n: repeats, wall: stats(wall), cpu: stats(cpu) };
  }

  const warmLoads = [];
  warmLoads.push(
    await warmSeries(
      "parsanol packed bytes (new PargRuntime(pargc))",
      async () => new PargRuntime(packedBytes),
      (rt) => rt?.dispose(),
      loadWarmReps,
    ),
  );
  warmLoads.push(
    await warmSeries(
      "parsanol packed file (PargRuntime.loadPacked)",
      async () => PargRuntime.loadPacked("json", "main", tmpDir),
      (rt) => rt?.dispose(),
      loadWarmReps,
    ),
  );
  warmLoads.push(
    await warmSeries(
      "parsanol JSON text (new PargRuntime(json))",
      async () => new PargRuntime(artifactJson),
      (rt) => rt?.dispose(),
      loadWarmReps,
    ),
  );
  warmLoads.push(
    await warmSeries(
      "web-tree-sitter Language.load(path)",
      async () => Language.load(grammarWasmPath),
      null,
      loadWarmReps,
    ),
  );
  warmLoads.push(
    await warmSeries(
      "web-tree-sitter Language.load(bytes)",
      async () => Language.load(grammarWasmBytes),
      null,
      loadWarmReps,
    ),
  );
  warmLoads.push(
    await warmSeries(
      "parsanol loadPacked + first parse { } (grammar decode included)",
      async () => {
        const rt = PargRuntime.loadPacked("json", "main", tmpDir);
        rt.parseShape("{}");
        return rt;
      },
      (rt) => rt?.dispose(),
      loadWarmReps,
    ),
  );
  warmLoads.push(
    await warmSeries(
      "web-tree-sitter Language.load(path) + parser + first parse { }",
      async () => {
        const lang = await Language.load(grammarWasmPath);
        const parser = new Parser();
        parser.setLanguage(lang);
        const tree = parser.parse("{}");
        tree?.delete();
        parser.delete();
        return lang;
      },
      null,
      loadWarmReps,
    ),
  );

  const coldRuns = { parsanol: [], "tree-sitter": [] };
  for (let i = 0; i < coldReps; i++) {
    const order = i % 2 === 0 ? ["parsanol", "tree-sitter"] : ["tree-sitter", "parsanol"];
    for (const engine of order) {
      coldRuns[engine].push(await coldChild(engine, tmpDir, grammarWasmPath));
    }
  }
  const coldLoads = ["parsanol", "tree-sitter"].map((engine) => ({
    engine,
    n: coldRuns[engine].length,
    load_ms: stats(coldRuns[engine].map((r) => r.load_ms)),
    import_ms: stats(coldRuns[engine].map((r) => r.import_ms)),
    runtime_init_ms: stats(coldRuns[engine].map((r) => r.runtime_init_ms)),
    artifact_load_ms: stats(coldRuns[engine].map((r) => r.artifact_load_ms)),
    first_parse_ms: stats(coldRuns[engine].map((r) => r.first_parse_ms)),
    ready_ms: stats(coldRuns[engine].map((r) => r.ready_ms)),
    since_start_ms: stats(coldRuns[engine].map((r) => r.since_start_ms)),
  }));

  const load = {
    sizes: {
      artifact_json_bytes: artifactBytes.length,
      artifact_pargc_bytes: packedBytes.length,
      parsanol_wasm_bytes: parsanolWasmBytes.length,
      web_tree_sitter_wasm_bytes: readFileSync(tsRuntimeWasmPath).length,
      tree_sitter_json_wasm_bytes: grammarWasmBytes.length,
    },
    pack: {
      n: packSamples.length,
      wall: stats(packSamples.map((s) => s.wall)),
      cpu: stats(packSamples.map((s) => s.cpu)),
    },
    warm: warmLoads,
    cold: coldLoads,
    loadavg_after: loadavgNow(),
  };

  // ------------------------------------------------------- raw parse axis
  const rawReps = QUICK
    ? { "doc0.json": 4, "doc1.json": 1, "doc2.json": 7, "doc3.json": 2 }
    : { "doc0.json": 15, "doc1.json": 3, "doc2.json": 31, "doc3.json": 5 };
  const warmupRuns = (name) => (name === "doc3.json" || name === "doc1.json" ? 1 : 3);

  for (const doc of docs) {
    for (let i = 0; i < warmupRuns(doc.name); i++) {
      psRt.parseShape(doc.text);
      const tree = tsParser.parse(doc.text);
      tree.delete();
    }
  }

  const rawSamples = new Map(
    docs.map((d) => [d.name, { parsanol: [], tree_sitter: [] }]),
  );
  const maxReps = Math.max(...docs.map((d) => rawReps[d.name]));
  for (let r = 0; r < maxReps; r++) {
    for (const doc of docs) {
      if (r >= rawReps[doc.name]) continue;
      const order =
        r % 2 === 0 ? ["parsanol", "tree-sitter"] : ["tree-sitter", "parsanol"];
      for (const engine of order) {
        if (engine === "parsanol") {
          const t = measureSync(() => psRt.parseShape(doc.text));
          if (!t.out || typeof t.out !== "object") {
            throw new Error(`parsanol parse returned no shape (${doc.name})`);
          }
          rawSamples.get(doc.name).parsanol.push({
            wall: t.wallUs,
            cpu: t.cpuUs,
          });
        } else {
          const t = measureSync(() => tsParser.parse(doc.text));
          const tree = t.out;
          if (
            !tree ||
            tree.rootNode.hasError ||
            tree.rootNode.endIndex !== doc.text.length
          ) {
            throw new Error(`tree-sitter parse failed (${doc.name})`);
          }
          tree.delete();
          rawSamples.get(doc.name).tree_sitter.push({
            wall: t.wallUs,
            cpu: t.cpuUs,
          });
        }
      }
    }
  }

  const rawDocs = docs.map((doc) => {
    const s = rawSamples.get(doc.name);
    const psWall = stats(s.parsanol.map((x) => x.wall));
    const psCpu = stats(s.parsanol.map((x) => x.cpu));
    const tsWall = stats(s.tree_sitter.map((x) => x.wall));
    const tsCpu = stats(s.tree_sitter.map((x) => x.cpu));
    return {
      name: doc.name,
      bytes: doc.bytes,
      sha256: doc.sha256,
      reps: rawReps[doc.name],
      parsanol: {
        wall: psWall,
        cpu: psCpu,
        us_per_byte_wall_min: psWall.min / doc.bytes,
        us_per_byte_wall_p50: psWall.p50 / doc.bytes,
        us_per_byte_cpu_min: psCpu.min / doc.bytes,
        us_per_byte_cpu_p50: psCpu.p50 / doc.bytes,
      },
      tree_sitter: {
        wall: tsWall,
        cpu: tsCpu,
        us_per_byte_wall_min: tsWall.min / doc.bytes,
        us_per_byte_wall_p50: tsWall.p50 / doc.bytes,
        us_per_byte_cpu_min: tsCpu.min / doc.bytes,
        us_per_byte_cpu_p50: tsCpu.p50 / doc.bytes,
      },
    };
  });

  const totalBytes = docs.reduce((a, d) => a + d.bytes, 0);
  const sumStat = (pick, field) =>
    rawDocs.reduce((a, d) => a + pick(d)[field], 0);
  const rawTotals = {
    bytes: totalBytes,
    reps_note: "per-document reps differ by document size; totals sum per-document statistics",
    parsanol: {
      wall_min_us: sumStat((d) => d.parsanol.wall, "min"),
      wall_p50_us: sumStat((d) => d.parsanol.wall, "p50"),
      cpu_min_us: sumStat((d) => d.parsanol.cpu, "min"),
      cpu_p50_us: sumStat((d) => d.parsanol.cpu, "p50"),
    },
    tree_sitter: {
      wall_min_us: sumStat((d) => d.tree_sitter.wall, "min"),
      wall_p50_us: sumStat((d) => d.tree_sitter.wall, "p50"),
      cpu_min_us: sumStat((d) => d.tree_sitter.cpu, "min"),
      cpu_p50_us: sumStat((d) => d.tree_sitter.cpu, "p50"),
    },
  };
  rawTotals.parsanol.us_per_byte_wall_min =
    rawTotals.parsanol.wall_min_us / totalBytes;
  rawTotals.parsanol.us_per_byte_wall_p50 =
    rawTotals.parsanol.wall_p50_us / totalBytes;
  rawTotals.parsanol.us_per_byte_cpu_min =
    rawTotals.parsanol.cpu_min_us / totalBytes;
  rawTotals.parsanol.us_per_byte_cpu_p50 =
    rawTotals.parsanol.cpu_p50_us / totalBytes;
  rawTotals.tree_sitter.us_per_byte_wall_min =
    rawTotals.tree_sitter.wall_min_us / totalBytes;
  rawTotals.tree_sitter.us_per_byte_wall_p50 =
    rawTotals.tree_sitter.wall_p50_us / totalBytes;
  rawTotals.tree_sitter.us_per_byte_cpu_min =
    rawTotals.tree_sitter.cpu_min_us / totalBytes;
  rawTotals.tree_sitter.us_per_byte_cpu_p50 =
    rawTotals.tree_sitter.cpu_p50_us / totalBytes;

  // Engine-only split: the raw wasm binding returns the shape JSON text;
  // PargRuntime.parseShape additionally JSON.parses it. This isolates the
  // JS bridge share from the engine cost (secondary, smaller reps).
  const rawSplitReps = QUICK
    ? { "doc0.json": 2, "doc3.json": 1 }
    : { "doc0.json": 5, "doc3.json": 3 };
  const rawSplit = [];
  for (const name of Object.keys(rawSplitReps)) {
    const doc = docs.find((d) => d.name === name);
    rawArtifact.parseShape("main", doc.text); // warm
    psRt.parseShape(doc.text);
    const rtWall = [];
    const rtCpu = [];
    const rawWall = [];
    const rawCpu = [];
    for (let i = 0; i < rawSplitReps[name]; i++) {
      const order = i % 2 === 0 ? ["runtime", "binding"] : ["binding", "runtime"];
      for (const which of order) {
        if (which === "runtime") {
          const t = measureSync(() => psRt.parseShape(doc.text));
          rtWall.push(t.wallUs);
          rtCpu.push(t.cpuUs);
        } else {
          const t = measureSync(() => rawArtifact.parseShape("main", doc.text));
          if (typeof t.out !== "string" || t.out.length === 0) {
            throw new Error(`raw binding returned no shape JSON (${doc.name})`);
          }
          rawWall.push(t.wallUs);
          rawCpu.push(t.cpuUs);
        }
      }
    }
    rawSplit.push({
      name,
      bytes: doc.bytes,
      reps: rawSplitReps[name],
      runtime_parse_shape: {
        wall: stats(rtWall),
        cpu: stats(rtCpu),
      },
      raw_binding_parse_shape_json_text: {
        wall: stats(rawWall),
        cpu: stats(rawCpu),
      },
    });
  }

  const raw_parse = {
    docs: rawDocs,
    totals: rawTotals,
    raw_binding_split: rawSplit,
    loadavg_after: loadavgNow(),
  };

  // ---------------------------------------------------- incremental axis
  const runtimeMethods = Object.getOwnPropertyNames(
    Object.getPrototypeOf(psRt),
  );
  const artifactMethods = Object.getOwnPropertyNames(
    Object.getPrototypeOf(psRt.artifact),
  );
  const incrementalPattern = /increment|edit|session|keystroke|retain/i;
  const incrementalApiFound = [...runtimeMethods, ...artifactMethods].filter(
    (name) => incrementalPattern.test(name),
  );
  const vendorExportNames = Object.keys(vendorWasm);
  const wasmParserMethods = vendorWasm.WasmParser?.prototype
    ? Object.getOwnPropertyNames(vendorWasm.WasmParser.prototype)
    : [];
  const sessionClassMethods = vendorWasm.PargSessionJs?.prototype
    ? Object.getOwnPropertyNames(vendorWasm.PargSessionJs.prototype)
    : [];
  const vendorIncremental = [
    ...vendorExportNames.filter((name) => incrementalPattern.test(name)),
    ...wasmParserMethods.filter((name) => incrementalPattern.test(name)),
    ...sessionClassMethods.filter((name) => incrementalPattern.test(name)),
  ];
  const parsanolApi = {
    runtime_methods: runtimeMethods,
    artifact_methods: artifactMethods,
    vendor_wasm_exports: vendorExportNames,
    wasm_parser_methods: wasmParserMethods,
    session_class_methods: sessionClassMethods,
    incremental_api_found: [
      ...incrementalApiFound,
      ...vendorIncremental.map((n) => `vendor:${n}`),
    ],
  };
  const sessionAvailable = PargRuntime.sessionAvailable();

  const traceSpecs = [
    {
      doc: "doc0.json",
      trace: "doc0-trace.json",
      rangeHashEvery: QUICK ? 1 : 10,
      quickSteps: 25,
    },
    {
      doc: "doc3.json",
      trace: "doc3-trace.json",
      rangeHashEvery: QUICK ? 1 : 25,
      quickSteps: 3,
    },
  ];

  const tsIncremental = [];
  const parsanolSession = [];
  for (const spec of traceSpecs) {
    const doc = docs.find((d) => d.name === spec.doc);
    const trace = JSON.parse(
      readFileSync(join(tracesDir, spec.trace), "utf8"),
    );
    const allEdits = trace.edits;
    const edits = QUICK ? allEdits.slice(0, spec.quickSteps) : allEdits;
    let text = doc.text;
    let tree = tsParser.parse(text);
    if (!tree || tree.rootNode.hasError || tree.rootNode.endIndex !== text.length) {
      throw new Error(`tree-sitter initial parse failed (${spec.doc})`);
    }
    let session = null;
    let psSeed = null;
    if (sessionAvailable) {
      session = psRt.openSession();
      psSeed = measureSync(() => session.edit(0, 0, text));
      const seedShape = session.parseShape();
      const seedFresh = psRt.parseShape(text);
      if (JSON.stringify(seedShape) !== JSON.stringify(seedFresh)) {
        throw new Error(`parsanol session seed tree diverged (${spec.doc})`);
      }
    }
    const incrWall = [];
    const incrCpu = [];
    const freshWall = [];
    const freshCpu = [];
    const psEditWall = [];
    const psEditCpu = [];
    const psShapeWall = [];
    const psShapeCpu = [];
    const psFreshWall = [];
    const psFreshCpu = [];
    let cleanCount = 0;
    let sexprOk = 0;
    let rangeChecked = 0;
    let rangeOk = 0;
    let psTreesOk = 0;
    let psWireChecked = 0;
    let psWireOk = 0;
    for (let i = 0; i < edits.length; i++) {
      const edit = edits[i];
      const next = spliceEdit(text, edit);
      const editInput = treeSitterEdit(text, next, edit);

      // Interleave the two engines' incremental steps (alternating order)
      // so a load spike hits both arms alike.
      let tsInc;
      let psInc;
      if (i % 2 === 0) {
        tsInc = measureSync(() => {
          tree.edit(editInput);
          return tsParser.parse(next, tree);
        });
        if (session) psInc = measureSync(() => session.edit(edit.pos, edit.del, edit.text));
      } else {
        if (session) psInc = measureSync(() => session.edit(edit.pos, edit.del, edit.text));
        tsInc = measureSync(() => {
          tree.edit(editInput);
          return tsParser.parse(next, tree);
        });
      }
      const newTree = tsInc.out;
      if (!newTree) throw new Error(`incremental parse returned null (${spec.doc} step ${i})`);
      incrWall.push(tsInc.wallUs);
      incrCpu.push(tsInc.cpuUs);
      if (session) {
        psEditWall.push(psInc.wallUs);
        psEditCpu.push(psInc.cpuUs);
      }

      let freshTimed;
      let psFreshTimed;
      if (i % 2 === 0) {
        freshTimed = measureSync(() => tsParser.parse(next));
        if (session) psFreshTimed = measureSync(() => psRt.parseShape(next));
      } else {
        if (session) psFreshTimed = measureSync(() => psRt.parseShape(next));
        freshTimed = measureSync(() => tsParser.parse(next));
      }
      const fresh = freshTimed.out;
      if (!fresh) throw new Error(`fresh parse returned null (${spec.doc} step ${i})`);
      freshWall.push(freshTimed.wallUs);
      freshCpu.push(freshTimed.cpuUs);

      const clean =
        !newTree.rootNode.hasError &&
        newTree.rootNode.endIndex === next.length &&
        !fresh.rootNode.hasError &&
        fresh.rootNode.endIndex === next.length;
      if (clean) cleanCount += 1;

      // Structural identity every step: the full S-expression (node kinds,
      // ERROR/MISSING markers) of the incremental tree vs a fresh parse.
      const sameSexpr =
        newTree.rootNode.toString() === fresh.rootNode.toString();
      if (sameSexpr) sexprOk += 1;

      // Range identity on sampled steps (and the last step): postorder
      // (type, startIndex, endIndex, isMissing) hash.
      if (i % spec.rangeHashEvery === 0 || i === edits.length - 1) {
        rangeChecked += 1;
        if (treeRangeHash(newTree) === treeRangeHash(fresh)) rangeOk += 1;
      }

      if (session) {
        psFreshWall.push(psFreshTimed.wallUs);
        psFreshCpu.push(psFreshTimed.cpuUs);
        // The session's shaped tree after the edit: normalize + PSW1 wire
        // + JS decode, the full keystroke-to-tree step a consumer reads.
        const shape = measureSync(() => session.parseShape());
        psShapeWall.push(shape.wallUs);
        psShapeCpu.push(shape.cpuUs);
        if (JSON.stringify(shape.out) === JSON.stringify(psFreshTimed.out)) {
          psTreesOk += 1;
        } else {
          throw new Error(`parsanol session tree diverged (${spec.doc} step ${i})`);
        }
        // Sampled byte-identity of the PSW1 wire against a fresh render.
        if (i % spec.rangeHashEvery === 0 || i === edits.length - 1) {
          psWireChecked += 1;
          const wire = session.parseShapeBinary();
          const freshWire = psRt.artifact.parseShapeBinary(psRt.entry, next);
          if (bytesEqual(wire, freshWire)) psWireOk += 1;
        }
      }

      tree.delete();
      fresh.delete();
      tree = newTree;
      text = next;
    }
    tsIncremental.push({
      doc: spec.doc,
      trace: spec.trace,
      edits_total: allEdits.length,
      steps: edits.length,
      identity: {
        clean: cleanCount,
        sexpr_ok: sexprOk,
        range_checked: rangeChecked,
        range_ok: rangeOk,
      },
      incremental_edit_plus_parse: {
        wall: stats(incrWall),
        cpu: stats(incrCpu),
      },
      fresh_parse: {
        wall: stats(freshWall),
        cpu: stats(freshCpu),
      },
      incremental_p50_speedup_vs_fresh_cpu:
        stats(freshCpu).p50 / stats(incrCpu).p50,
    });
    if (session) {
      const finalStats = session.stats();
      const psEditPlusShapeWall = psEditWall.map((v, k) => v + psShapeWall[k]);
      const psEditPlusShapeCpu = psEditCpu.map((v, k) => v + psShapeCpu[k]);
      parsanolSession.push({
        doc: spec.doc,
        trace: spec.trace,
        edits_total: allEdits.length,
        steps: edits.length,
        seed_parse: {
          wall: psSeed.wallUs,
          cpu: psSeed.cpuUs,
        },
        identity: {
          trees_ok: psTreesOk,
          wire_checked: psWireChecked,
          wire_ok: psWireOk,
        },
        stats: finalStats,
        incremental_edit_plus_parse: {
          wall: stats(psEditWall),
          cpu: stats(psEditCpu),
        },
        shape_render_and_decode: {
          wall: stats(psShapeWall),
          cpu: stats(psShapeCpu),
        },
        incremental_edit_plus_shape: {
          wall: stats(psEditPlusShapeWall),
          cpu: stats(psEditPlusShapeCpu),
        },
        fresh_parse: {
          wall: stats(psFreshWall),
          cpu: stats(psFreshCpu),
        },
        incremental_p50_speedup_vs_fresh_cpu:
          stats(psFreshCpu).p50 / stats(psEditCpu).p50,
      });
      session.dispose();
    }
    tree.delete();
  }

  // parsanol's fallback on an engine without the session door: the cheapest
  // per-keystroke step is a full re-parse. Measure it over the same traces:
  // every step on doc0, a sampled subset on doc3 (the per-step cost equals
  // the raw-parse row for the same document).
  const parsanolFallback = [];
  if (!sessionAvailable) {
    for (const spec of traceSpecs) {
      const doc = docs.find((d) => d.name === spec.doc);
      const trace = JSON.parse(
        readFileSync(join(tracesDir, spec.trace), "utf8"),
      );
      const allEdits = trace.edits;
      const limit = QUICK ? spec.quickSteps : allEdits.length;
      const doc3Samples = new Set([0, 49, 99, 149, 199]);
      let text = doc.text;
      const wall = [];
      const cpu = [];
      let okCount = 0;
      let timed = 0;
      for (let i = 0; i < limit; i++) {
        const edit = allEdits[i];
        text = spliceEdit(text, edit);
        const shouldTime =
          spec.doc !== "doc3.json" ||
          doc3Samples.has(i) ||
          i === limit - 1;
        if (!shouldTime) continue;
        const t = measureSync(() => psRt.parseShape(text));
        if (!t.out || typeof t.out !== "object") {
          throw new Error(`parsanol fallback parse failed (${spec.doc} step ${i})`);
        }
        wall.push(t.wallUs);
        cpu.push(t.cpuUs);
        okCount += 1;
        timed += 1;
      }
      parsanolFallback.push({
        doc: spec.doc,
        trace: spec.trace,
        edits_total: allEdits.length,
        steps_advanced: limit,
        steps_timed: timed,
        ok: okCount,
        full_reparse_fallback: {
          wall: stats(wall),
          cpu: stats(cpu),
        },
      });
    }
  }

  const incremental = {
    parsanol_api: parsanolApi,
    tree_sitter: tsIncremental,
    parsanol_session: parsanolSession,
    parsanol_fallback: parsanolFallback,
    loadavg_after: loadavgNow(),
  };

  // ------------------------------------------------------------ report
  meta.loadavg_end = loadavgNow();
  meta.corpus = docs.map((d) => ({
    name: d.name,
    bytes: d.bytes,
    sha256: d.sha256,
  }));
  const report = { meta, load, raw_parse, incremental };
  if (JSON_OUT) {
    writeFileSync(JSON_OUT, JSON.stringify(report, null, 2) + "\n");
  }

  // Human summary.
  const out = [];
  out.push("# wasm head-to-head (parsanol wasm vs web-tree-sitter wasm)");
  out.push(`host: ${meta.host}, cpu: ${meta.cpu}, cores: ${meta.cores}, node ${meta.node}`);
  out.push(
    `loadavg start ${meta.loadavg_start.join(" ")} | after load ${load.loadavg_after.join(" ")} | after raw ${raw_parse.loadavg_after.join(" ")} | after incremental ${incremental.loadavg_after.join(" ")} | end ${meta.loadavg_end.join(" ")}`,
  );
  out.push(
    `versions: node ${meta.node}, npm ${meta.npm_version}, parsanol ${meta.parsanol_package_version} (engine ${meta.engine_crate_version}, ${meta.engine_source_commit.slice(0, 7)}), web-tree-sitter ${meta.web_tree_sitter_version}, tree-sitter-json ${meta.tree_sitter_json_version}`,
  );
  out.push("");
  out.push("## load");
  out.push(
    `sizes: parsanol wasm ${load.sizes.parsanol_wasm_bytes} B, artifact json ${load.sizes.artifact_json_bytes} B -> pargc ${load.sizes.artifact_pargc_bytes} B; web-tree-sitter wasm ${load.sizes.web_tree_sitter_wasm_bytes} B + json grammar ${load.sizes.tree_sitter_json_wasm_bytes} B`,
  );
  out.push(`pack json->pargc: ${fmtStats(load.pack.wall)}`);
  out.push("warm loads:");
  for (const row of load.warm) {
    out.push(`  ${row.label}: wall ${fmtStats(row.wall)} | cpu ${fmtStats(row.cpu)}`);
  }
  out.push("cold (fresh process, ready to parse):");
  for (const row of load.cold) {
    out.push(
      `  ${row.engine}: load ${fmtStats(row.load_ms, "ms")} (import ${fmtStats(row.import_ms, "ms")}, runtime init ${fmtStats(row.runtime_init_ms, "ms")}, artifact/grammar load ${fmtStats(row.artifact_load_ms, "ms")}, first parse ${fmtStats(row.first_parse_ms, "ms")}, ready ${fmtStats(row.ready_ms, "ms")}) | since process start ${fmtStats(row.since_start_ms, "ms")}`,
    );
  }
  out.push("");
  out.push("## raw parse (interleaved A/B, min/p50 of wall and process CPU)");
  for (const d of raw_parse.docs) {
    const p = d.parsanol;
    const t = d.tree_sitter;
    out.push(
      `${d.name} (${d.bytes} B, reps ${d.reps}): parsanol wall ${fmtStats(p.wall)} (${p.us_per_byte_wall_p50.toFixed(3)} us/B p50, ${p.us_per_byte_wall_min.toFixed(3)} min) cpu ${fmtStats(p.cpu)} (${p.us_per_byte_cpu_p50.toFixed(3)} us/B p50, ${p.us_per_byte_cpu_min.toFixed(3)} min) | tree-sitter wall ${fmtStats(t.wall)} (${t.us_per_byte_wall_p50.toFixed(3)} us/B p50, ${t.us_per_byte_wall_min.toFixed(3)} min) cpu ${fmtStats(t.cpu)} (${t.us_per_byte_cpu_p50.toFixed(3)} us/B p50, ${t.us_per_byte_cpu_min.toFixed(3)} min)`,
    );
  }
  {
    const p = raw_parse.totals.parsanol;
    const t = raw_parse.totals.tree_sitter;
    out.push(
      `TOTAL ${raw_parse.totals.bytes} B: parsanol wall p50 ${p.wall_p50_us.toFixed(0)} us (${p.us_per_byte_wall_p50.toFixed(3)} us/B), min ${p.wall_min_us.toFixed(0)} us (${p.us_per_byte_wall_min.toFixed(3)} us/B); cpu p50 ${p.cpu_p50_us.toFixed(0)} us (${p.us_per_byte_cpu_p50.toFixed(3)} us/B), min ${p.cpu_min_us.toFixed(0)} us (${p.us_per_byte_cpu_min.toFixed(3)} us/B)`,
    );
    out.push(
      `TOTAL ${raw_parse.totals.bytes} B: tree-sitter wall p50 ${t.wall_p50_us.toFixed(0)} us (${t.us_per_byte_wall_p50.toFixed(3)} us/B), min ${t.wall_min_us.toFixed(0)} us (${t.us_per_byte_wall_min.toFixed(3)} us/B); cpu p50 ${t.cpu_p50_us.toFixed(0)} us (${t.us_per_byte_cpu_p50.toFixed(3)} us/B), min ${t.cpu_min_us.toFixed(0)} us (${t.us_per_byte_cpu_min.toFixed(3)} us/B)`,
    );
  }
  out.push("raw binding split (runtime parseShape vs raw binding JSON-text shape):");
  for (const row of raw_parse.raw_binding_split) {
    out.push(
      `  ${row.name}: runtime wall ${fmtStats(row.runtime_parse_shape.wall)} cpu ${fmtStats(row.runtime_parse_shape.cpu)} | binding wall ${fmtStats(row.raw_binding_parse_shape_json_text.wall)} cpu ${fmtStats(row.raw_binding_parse_shape_json_text.cpu)}`,
    );
  }
  out.push("");
  out.push("## incremental");
  out.push(
    `parsanol incremental API methods found: ${parsanolApi.incremental_api_found.length === 0 ? "none (runtime, artifact and vendored wasm export surfaces scanned)" : parsanolApi.incremental_api_found.join(", ")}`,
  );
  for (const row of incremental.tree_sitter) {
    out.push(
      `tree-sitter ${row.doc} (${row.steps}/${row.edits_total} steps): identity clean ${row.identity.clean}/${row.steps}, sexpr ${row.identity.sexpr_ok}/${row.steps}, range ${row.identity.range_ok}/${row.identity.range_checked} checked | edit+parse wall ${fmtStats(row.incremental_edit_plus_parse.wall)} cpu ${fmtStats(row.incremental_edit_plus_parse.cpu)} | fresh wall ${fmtStats(row.fresh_parse.wall)} cpu ${fmtStats(row.fresh_parse.cpu)} | p50 CPU speedup ${row.incremental_p50_speedup_vs_fresh_cpu.toFixed(1)}x`,
    );
  }
  for (const row of incremental.parsanol_session) {
    out.push(
      `parsanol session ${row.doc} (${row.steps}/${row.edits_total} steps): identity trees ${row.identity.trees_ok}/${row.steps}, wire ${row.identity.wire_ok}/${row.identity.wire_checked} checked | edit+parse wall ${fmtStats(row.incremental_edit_plus_parse.wall)} cpu ${fmtStats(row.incremental_edit_plus_parse.cpu)} | edit+shape wall ${fmtStats(row.incremental_edit_plus_shape.wall)} cpu ${fmtStats(row.incremental_edit_plus_shape.cpu)} | fresh wall ${fmtStats(row.fresh_parse.wall)} cpu ${fmtStats(row.fresh_parse.cpu)} | p50 CPU edit+parse speedup vs fresh ${row.incremental_p50_speedup_vs_fresh_cpu.toFixed(1)}x | p50 CPU edit+shape speedup vs fresh ${(row.fresh_parse.cpu.p50 / row.incremental_edit_plus_shape.cpu.p50).toFixed(1)}x`,
    );
  }
  for (const row of incremental.parsanol_session) {
    const ts = incremental.tree_sitter.find((r) => r.doc === row.doc);
    if (!ts) continue;
    const ratio = row.incremental_edit_plus_parse.wall.p50 / ts.incremental_edit_plus_parse.wall.p50;
    out.push(
      `incremental edit+parse p50 ${row.doc}: parsanol session wall ${row.incremental_edit_plus_parse.wall.p50.toFixed(1)} us / cpu ${row.incremental_edit_plus_parse.cpu.p50.toFixed(1)} us vs tree-sitter wall ${ts.incremental_edit_plus_parse.wall.p50.toFixed(1)} us / cpu ${ts.incremental_edit_plus_parse.cpu.p50.toFixed(1)} us (ratio wall ${ratio.toFixed(2)}x)`,
    );
  }
  for (const row of incremental.parsanol_fallback) {
    out.push(
      `parsanol fallback (full reparse, no incremental API) ${row.doc} (${row.steps_timed} timed of ${row.steps_advanced} advanced, total edits ${row.edits_total}, ok ${row.ok}/${row.steps_timed}): wall ${fmtStats(row.full_reparse_fallback.wall)} cpu ${fmtStats(row.full_reparse_fallback.cpu)}`,
    );
  }
  console.log(out.join("\n"));

  psRt.dispose();
  rawArtifact.free();
  tsParser.delete();
}

if (COLD_INDEX >= 0) {
  const engine = argv[COLD_INDEX + 1];
  const tmpDir = argv[COLD_INDEX + 2];
  const grammarWasmPath = argv[COLD_INDEX + 3];
  if (!existsSync(join(tmpDir, "json.pargc"))) {
    throw new Error(`missing packed artifact in ${tmpDir}`);
  }
  await coldMode(engine, tmpDir, grammarWasmPath);
} else {
  await main();
}
