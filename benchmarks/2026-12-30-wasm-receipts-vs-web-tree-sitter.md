# Receipt: wasm head-to-head — parsanol wasm vs web-tree-sitter (wasm) on JSON

**Date:** 2026-12-30
**Issue:** parsanol/parsanol-ts#185 (SOTA 2028 fourth-edition wave — browser/wasm tier)
**Runner:** [`bench/wasm-headtohead.mjs`](../bench/wasm-headtohead.mjs) (`npm run bench:wasm`)
**Capture:** `node bench/wasm-headtohead.mjs --json <path>`, exit 0, all checks passed
(UTC 2026-12-30T06:51Z; `--quick` was used only for development, never for these numbers).

## Host, versions, inputs

| item | value |
|---|---|
| host | Apple M1 Max, 10 cores, darwin 23.1.0 arm64 |
| node / npm | v24.24.0 / 11.21.3 |
| parsanol | npm `parsanol` 1.8.360; engine crate 1.8.36, commit `ba4fc2644cb24551e448cf848906f7a4e344b761` (target `nodejs`) |
| parsanol wasm | `vendor/parsanol-wasm/parsanol_bg.wasm`, 4,205,541 B, sha256 `5a646534…527d28` (identical to the web build `vendor/parsanol-web/parsanol_bg.wasm`) |
| web-tree-sitter | npm `web-tree-sitter` 0.27.3; `web-tree-sitter.wasm` 212,756 B, sha256 `b64cf74c…dcd658` |
| JSON grammar wasm | npm `tree-sitter-json` 0.24.8 (official grammar package), `tree-sitter-json.wasm` 5,596 B, sha256 `d2119fb9…e2a2405` (language ABI 14) |
| parsanol artifact | `test/fixtures/constrain_json.json` (grammar `Json`, entry `main`), 8,815 B, sha256 `b9aa16da…20a833` — byte-identical checksum to `parsanol-rs` `benchmarks/published/json-artifact.json`; packed with `PargRuntime.pack` to `.pargc` 12,795 B |
| corpus | 4 documents, 447,801 B, the shared `package-lock.json` corpus below — byte-identical to `parsanol-rs` `benchmarks/published/corpora/json` (hashes match the rs receipt prefixes) |
| edit traces | `doc0-trace.json` and `doc3-trace.json`, 200 validity-preserving edits each, byte-identical to the rs#528 traces (`benchmarks/published/corpora/traces`) |
| load average during capture | start `128.70 146.05 155.89`; after load `125.33 143.02 154.32`; after raw parse `119.87 133.55 148.65`; end `109.99 123.82 141.95` |

Corpus:

| doc | bytes | sha256 |
|---|---:|---|
| doc0.json | 13,290 | `69c6abb5402f4cd5724a1ba4f244a6af98bd754d45f6ffc890832fa6325ea1e0` |
| doc1.json | 281,181 | `c73531b2156ddc88a99157b024bf35ebdb4c0587e7e33fee96dabd2b677fce3b` |
| doc2.json | 1,507 | `99fa4bbb8ab4a6acddf005270b6bee242cf69d8a8dde257d19ad3d4e30895dd3` |
| doc3.json | 151,823 | `10c811836ae6d30d7b4ef6ff0d6483caa55f00a885216d3740bea83d7da62beb` |

All four documents are ASCII (code units, bytes and columns coincide), max JSON depth 5.

**Host noise disclosure.** The machine is shared with other builds: load average was
~110-160 on 10 cores for the whole capture. Wall times are therefore inflated and
high-variance (a 13 KB parsanol parse took 4.3-302 ms wall while its CPU time was
4.3-6.1 ms; a tree-sitter doc3 parse took 13.7-252 ms wall at 9.6-13.4 ms CPU).
The runner records both wall (`hrtime.bigint`) and per-operation process CPU
(`process.cpuUsage`, user+system across threads), with min/p50/p95/max. Verdicts
below use **CPU time** (min and p50 agree within headroom) and **min wall**, with
the raw spread shown. An earlier full capture in the same session (load average
133-150) reproduced the same ratios: raw-parse CPU p50 2.504 vs 0.072 µs/B,
tree-sitter incremental CPU p50 65 µs (doc0) / 227 µs (doc3), parsanol
full-reparse fallback 4.65 ms / 254 ms.

## Methodology

- **Shared inputs.** Both engines parse byte-identical documents; parsanol loads
  the shared JSON artifact (unpacked and packed `.pargc`), tree-sitter loads the
  official JSON grammar wasm with its matching runtime wasm.
- **Full-consumption proof before timing.** Parsanol's JSON grammar rejects
  trailing bytes: checked for every corpus document (`text + "x"` refused). Tree-sitter
  parses must have `!rootNode.hasError` and `rootNode.endIndex === text.length`
  (also checked: `text + "x"` yields an error). Every timed iteration repeats the
  check and aborts the run on a failure.
- **Warmup, interleaving, repetitions.** Warmup runs before every timed section;
  parsanol/tree-sitter pairs are interleaved per round, with the order alternating
  every round. Raw-parse reps per document: doc2 31, doc0 15, doc3 5, doc1 3
  (large documents get fewer reps; the same reps are used for both engines).
  Warm-load series: 3 warmups + 31 reps. Cold-process series: 7 fresh child
  processes per engine, alternating order.
- **Canonical wasm paths.** Parsanol: `dist/runtime.js` `PargRuntime.parseShape`
  (the shipped Node entry; the vendored wasm `PargArtifactJs.parseShape` is
  measured separately as the engine-only split). Tree-sitter: `web-tree-sitter`
  0.27.3 `Parser.parse` (returns a lazy `Tree` handle). Note the materialization
  asymmetry: parsanol's `parseShape` returns a fully materialized value tree
  (Rust serializes the shape to JSON, the runtime `JSON.parse`s it), while
  tree-sitter returns a lazy tree handle; the raw-binding split below bounds the
  JS bridge share.
- **Grammar wasm source.** `@vscode/tree-sitter-wasm@0.3.1` was considered, but it
  ships no JSON grammar (16 languages, no `tree-sitter-json.wasm`).
  `web-tree-sitter`'s own `web-tree-sitter.wasm` plus the official
  `tree-sitter-json` package's wasm is the matching pair.
- **Incremental.** Same traces and step definition as rs#528: splice the text
  (bookkeeping, outside the timed region), then for tree-sitter time
  `Tree.edit(edit)` + `Parser.parse(next, oldTree)`. A fresh parse of `next` is
  also timed each step (the from-scratch baseline). Identity is checked every
  step: error-free, full span, and full S-expression equality against the fresh
  parse; the range hash `(type, startIndex, endIndex, isMissing)` is checked on
  every 10th step for doc0 (21 checks, including the last) and every 25th for
  doc3 (9 checks). Parsanol's wasm surface exposes no incremental entry point
  (scanned: `PargRuntime` prototype, `PargArtifactJs` prototype, `WasmParser`
  prototype, and the vendored wasm exports); its cheapest per-keystroke step is
  therefore a full re-parse, measured on the same traces (all 200 steps on doc0;
  5 sampled steps on doc3).

## Axis 1 — raw parse throughput (µs/byte)

Per-document results (CPU p50/min and wall p50/min; ratios are tree-sitter ÷ parsanol):

| doc | bytes | reps | parsanol CPU p50 | parsanol CPU min | tree-sitter CPU p50 | tree-sitter CPU min | CPU p50 ratio | CPU min ratio |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| doc2.json | 1,507 | 31 | 0.399 µs/B | 0.299 µs/B | 0.088 µs/B | 0.069 µs/B | 4.5× | 4.3× |
| doc0.json | 13,290 | 15 | 0.356 µs/B | 0.327 µs/B | 0.067 µs/B | 0.062 µs/B | 5.3× | 5.3× |
| doc3.json | 151,823 | 5 | 1.699 µs/B | 1.587 µs/B | 0.070 µs/B | 0.063 µs/B | 24.3× | 25.2× |
| doc1.json | 281,181 | 3 | 3.100 µs/B | 3.043 µs/B | 0.066 µs/B | 0.064 µs/B | 47.0× | 47.6× |
| **total (447,801 B)** | | | **2.534 µs/B** | **2.460 µs/B** | **0.0678 µs/B** | **0.0636 µs/B** | **37.4×** | **38.7×** |

Per-document absolute times (for the spread; wall is noise-inflated on this host):

| doc | parsanol CPU p50 (min) | parsanol wall p50 (min) | tree-sitter CPU p50 (min) | tree-sitter wall p50 (min) |
|---|---:|---:|---:|---:|
| doc2.json | 602 µs (450 µs) | 604 µs (449 µs) | 133 µs (104 µs) | 125 µs (103 µs) |
| doc0.json | 4.73 ms (4.34 ms) | 8.91 ms (4.34 ms) | 885 µs (829 µs) | 881 µs (828 µs) |
| doc3.json | 257.9 ms (241.0 ms) | 5.14 s (4.29 s) | 10.68 ms (9.58 ms) | 188.3 ms (13.7 ms) |
| doc1.json | 871.6 ms (855.7 ms) | 16.48 s (16.46 s) | 18.66 ms (17.98 ms) | 580.5 ms (303.0 ms) |
| **total** | **1.135 s (1.102 s)** | **21.63 s (20.75 s)** | **30.36 ms (28.49 ms)** | **769.8 ms (317.6 ms)** |

Raw-binding split (engine-only JSON-text binding vs the runtime path that also
`JSON.parse`s the shape):

| doc | reps | `PargRuntime.parseShape` CPU p50 (min) | raw `PargArtifactJs.parseShape` CPU p50 (min) | JS `JSON.parse` share |
|---|---:|---:|---:|---:|
| doc0.json | 5 | 5.04 ms (4.43 ms) | 4.48 ms (4.22 ms) | ~0.56 ms (~11%) |
| doc3.json | 3 | 246.3 ms (242.0 ms) | 255.3 ms (242.6 ms) | within noise (<1%) |

**Analysis.**

- **Tree-sitter wins the same-host wasm comparison; the parsanol wasm loss is
  published with the same prominence as any win.** Measured: 2.534 µs/B vs
  0.0678 µs/B CPU p50 (37.4×), 2.460 vs 0.0636 µs/B CPU min (38.7×). This is a
  **wasm-tier** gap, not the engine-strategy gap: the current native lanes lead
  tree-sitter — `parsanol-rs` `docs/BENCHMARKS.md` (main, 2026-12-27 same-host
  head-to-head) reads the VM at 0.021 µs/B and the interpreter with the compiled
  front door at 0.023 µs/B against tree-sitter's rust binding at 0.032 µs/B
  (parsanol 1.49× ahead), and the native shaped parse (`parsanol-python` PyO3
  `artifact.parse`, 100 KB in 6.05 ms) is ~0.06 µs/B. (The "37× behind" figure
  in the rs benchmark history is the historical 2026-11-15 1.5.1 receipt, VM
  1.073 vs 0.029 µs/B, superseded by the native engine work.)
  Relative to the current native lanes, the wasm parse path is **~40-120×
  slower**: 2.534 µs/B vs ~0.06 (≈42×), 0.021 (≈120×) and 0.023 (≈110×); per
  document, doc3 1.699 and doc1 3.100 µs/B are ≈28×/52× the native shaped cell
  and ≈80×/146× the native VM. Tree-sitter's wasm tier, by contrast, is only
  ~2.1× its native rust binding (0.0678 vs 0.032 µs/B). The wasm port therefore
  penalizes parsanol catastrophically and tree-sitter mildly, with the
  raw-binding split below placing the cost engine-side. This is a wasm-tier
  parse-path profile candidate, not the engine-strategy gap.
- **Wasm-tier observation: parsanol's per-byte cost grows with document size**
  (0.30 µs/B at 1.5 KB → 0.33 at 13 KB → 1.59 at 152 KB → 3.04 at 281 KB; ~8.7×
  from doc0 to doc1), while tree-sitter is flat at 0.062-0.070 µs/B across all
  four documents. The total is therefore dominated by doc1 (parsanol 856 ms of
  1.102 s CPU). This is part of the wasm parse-path profile follow-up
  (parsanol-rs#1176).
- **The JS bridge is not the gap.** `JSON.parse` of the shape is ≤ ~11% on doc0
  and noise on doc3; even the engine-only binding is ~5× slower on doc0 and ~25×
  slower on doc3. (Output shapes also differ in kind: parsanol materializes a
  typed value tree; tree-sitter returns a lazy concrete-tree handle.)
- Wall totals are inflated by contention (parsanol 20.75 s wall-min vs 1.102 s
  CPU-min) because long operations are descheduled mid-run; min wall and CPU
  agree on the direction and on the per-document ordering.

**Verdict — Axis 1: tree-sitter wins the wasm comparison (parsanol loss on the
same-host wasm axis, no parity claim); the gap is a wasm-tier parse-path gap,
not the native engine strategy (native VM 0.021 vs tree-sitter rust 0.032 µs/B).**
Named follow-up: [parsanol-rs#1176](https://github.com/parsanol/parsanol-rs/issues/1176)
— profile the wasm raw parse path: does the wasm build reach the VM and the
compiled front door, where do the ~2.5 µs/B go, and why does the per-byte cost
grow with document size? No wasm-specific fix belongs in `parsanol-ts`.

## Axis 2 — artifact / grammar load (ms)

Inputs: parsanol wasm 4,205,541 B + `.pargc` 12,795 B (from 8,815 B JSON);
tree-sitter runtime wasm 212,756 B + JSON grammar wasm 5,596 B.

Cold process, ready to parse (7 fresh child processes per engine, alternating
order; min and p50 because the host noise dominates the mean/max):

| phase | parsanol min (p50) | tree-sitter min (p50) |
|---|---:|---:|
| module import | 1.27 ms (1.76 ms) | 2.65 ms (2.73 ms) |
| runtime wasm init (`packedAvailable()` / `Parser.init()`) | 6.98 ms (22.08 ms) | 5.39 ms (9.98 ms) |
| artifact / grammar load (`loadPacked()` / `Language.load(path)`) | 5.62 ms (9.33 ms) | 1.89 ms (5.51 ms) |
| **load total** | **25.21 ms (49.05 ms)** | **12.64 ms (55.08 ms)** |
| first parse `{"a":1}` | 10.03 ms (138.70 ms) | 2.26 ms (6.14 ms) |
| **ready to parse total** | **42.73 ms (374.94 ms)** | **19.39 ms (99.68 ms)** |

Warm repeated loads in one process (3 warmups + 31 reps, min and p50):

| operation | wall min (p50) | CPU min (p50) |
|---|---:|---:|
| parsanol packed bytes (`new PargRuntime(pargc)`) | 149.5 µs (181.7 µs) | 151 µs (279 µs) |
| parsanol packed file (`PargRuntime.loadPacked`) | 177.3 µs (233.4 µs) | 185 µs (342 µs) |
| parsanol JSON text (`new PargRuntime(json)`) | 208.7 µs (217.1 µs) | 215 µs (357 µs) |
| web-tree-sitter `Language.load(path)` | 262.4 µs (1.25 ms) | 190 µs (469 µs) |
| web-tree-sitter `Language.load(bytes)` | 82.0 µs (182.3 µs) | 90 µs (134 µs) |
| parsanol `loadPacked` + first parse `{}` (grammar decode) | 310.8 µs (338.7 µs) | 411 µs (865 µs) |
| tree-sitter `Language.load(path)` + parser + first parse `{}` | 411.6 µs (1.82 ms) | 282 µs (591 µs) |

Informational: `PargRuntime.pack(json → pargc)` takes 381.6 µs min / 394.7 µs
p50 (n=5).

**Analysis.**

- **Cold startup is explained parity, not a win.** Both initialize a wasm engine
  and load a grammar/artifact in tens of milliseconds; tree-sitter is ~2× faster
  at the minimum because its runtime wasm is ~20× smaller (0.218 MB runtime +
  5.6 KB grammar vs parsanol's 4.21 MB full engine) and its one-time grammar load
  is a 5.6 KB side-module compile vs parsanol's cold JIT/grammar decode. The
  p50s overlap (49.05 vs 55.08 ms) because the host's scheduling noise dominates
  a ~20 ms operation. The `.pargc` artifact itself is tiny (12.8 KB) and is not
  the cold-start cost; `loadPacked` is 5.62 ms cold (JIT of the packed loader)
  and 177-233 µs warm.
- **Warm artifact load: parity, with each engine ahead on one path.** From memory,
  tree-sitter's `Language.load(bytes)` is ~1.7-1.8× faster (82-90 µs vs
  150-151 µs for packed bytes). From file, the packed `.pargc` loader is faster
  than `Language.load(path)` (177 µs vs 262 µs wall min; CPU p50 342 µs vs
  469 µs). Including the first parse (which pays parsanol's lazy grammar decode
  and both engines' first-call JIT), the two are within ~1.5× either way in min
  values (310.8 vs 411.6 µs wall; 411 vs 282 µs CPU), and within noise in p50.
  The packed format's lazy entry-grammar decode is disclosed in the table; the
  matched "load + first parse `{}`" rows include it.
- `JSON` artifact load is 208.7-217.1 µs versus packed 149.5-181.7 µs; the packed
  loader is the faster path by ~30%.

**Verdict — Axis 2: explained parity.** Cold ready-to-parse 42.7 ms vs 19.4 ms
min (2.2×, dominated by the 4.2 MB engine wasm vs 0.22 MB runtime + 0.006 MB
grammar); warm load is sub-millisecond on both (packed file 0.18 ms vs
`Language.load(path)` 0.26 ms; in-memory bytes 0.15 ms vs 0.08 ms). No trailing
gap on this axis. If cold browser startup is ever made a criterion, trimming the
engine wasm binary is the engine-side lever.

## Axis 3 — keystroke incremental step (µs)

**Parsanol wasm surface scan: no incremental API.** `PargRuntime` methods are
`constructor, compiledFrom`; `PargArtifactJs` methods are the full-parse and
artifact doors (`parseShape`, `parseShapeRecovering`,
`parseShapeWithCompatibility`, `parseShapeWithReporter`,
`parseShapeWithCallDepth`, `parseAndBind`, `applyBindings`,
`applyBindingsArtifact`, `envelopeJson`, `smallEnvelopeJson`, `export`,
`generate`, `runTests`, `schema`, `schemaTypescript`, `semanticsHash`,
`entryNames`, `free`); `WasmParser` methods are `parse`, `parse_flat`,
`parse_json`; the vendored wasm exports list `PargArtifactJs, WasmParser,
canonicalJson, canonicalSha256, compileSource, exportText, packArtifact,
packedArtifactFromBytes, renderTemplates, setPanicHook,
wasmParserFromPackedArtifact`. Nothing matches
`/increment|edit|session|keystroke|retain/i`. (The Rust crate has
`IncrementalParser`/`parse_with_edit_retained` and, in engine 1.8.36,
`VmSession`; none is exposed through wasm-bindgen.)

Tree-sitter incremental (`Tree.edit` + `Parser.parse(next, oldTree)`) on the
committed 200-edit traces:

| doc | steps | identity clean | S-expr equal | range hash | edit+parse wall min / p50 / p95 | edit+parse CPU min / p50 / p95 | fresh-parse CPU p50 | speedup (CPU p50) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| doc0.json | 200 | 200/200 | 200/200 | 21/21 | 24.8 / 62.5 / 198.3 µs | 27 / 69 / 193 µs | 840 µs | 12.2× |
| doc3.json | 200 | 200/200 | 200/200 | 9/9 | 164.4 / 218.8 / 30.08 ms | 172 / 229 / 499 µs | 10.33 ms | 45.1× |

Parsanol's fallback (no incremental API; full `PargRuntime.parseShape` of the
edited text per keystroke, same traces):

| doc | steps timed | parse ok | full-reparse wall min / p50 | full-reparse CPU min / p50 / p95 |
|---|---:|---:|---:|---:|
| doc0.json | 200 (all 200 edits applied) | 200/200 | 4.31 / 6.35 ms | 4.31 / 4.64 / 7.27 ms |
| doc3.json | 5 (sampled from the 200-edit trace; all edits applied to reach each sample) | 5/5 | 3.04 / 3.14 s | 232.6 / 242.4 / 255.1 ms |

**Analysis.**

- **Tree-sitter's wasm incremental path works and is fast on this host:**
  69 µs/step (doc0) and 229 µs/step (doc3) CPU p50, 12.2× and 45.1× faster than
  its own fresh parse, with 200/200 identity on both traces (error-free, full
  span, identical S-expression every step; sampled range hashes all match).
  The p95 walls include host scheduling spikes (the incremental parse is only
  tens-hundreds of µs of work, so a single deschedule dominates the wall tail).
- **Parsanol's gap is the missing API, not a slow incremental implementation.**
  Its cheapest wasm step is a full re-parse: 4.64 ms/step on doc0 and 242.4
  ms/step on doc3 against tree-sitter's 69 µs and 229 µs — **67× on doc0 and
  ~1,058× on doc3**. (For scale, tree-sitter's own fresh parse is 840 µs and
  10.33 ms, so parsanol's full parse is ~5.5×/23× slower even before the
  incremental advantage.) The native incremental lanes lead tree-sitter
  (`parsanol-rs` `docs/BENCHMARKS.md`, same-host 2026-12-27: 10.5 vs 13.5 µs on
  doc0, 30.5 vs 99.7 µs on doc3; rs#1165 shipped the retained parse phase in
  1.8.36 and rs#1169 covers end-to-end), so this is again a wasm-surface
  exposure gap: the engine has the capability, the wasm build does not expose it.

**Verdict — Axis 3: trailing axis (parsanol loss: no API).** Named follow-up:
expose the incremental session through wasm-bindgen in `parsanol-rs` (a JS
session object wrapping the crate's retained incremental parser / `VmSession`
with `edit` + `parse`), ship it on the next engine train, and re-run this exact
runner on the committed traces. Acceptance bar for the wasm leg is a
per-keystroke step at least 10× below a full re-parse (matching the rs#1169
criterion) with identity 200/200 on both traces.

## Verdict summary

| axis | parsanol wasm | web-tree-sitter wasm | verdict | follow-up |
|---|---|---|---|---|
| raw parse (µs/B, corpus total) | 2.534 µs/B CPU p50 (2.460 min) | 0.0678 µs/B CPU p50 (0.0636 min) | **loss (wasm comparison)** (37.4× CPU p50; 38.7× min) — wasm-tier gap: ~40-120× the current native lanes (native VM 0.021, interpreter front door 0.023, native shaped parse ~0.06 µs/B vs tree-sitter rust 0.032 µs/B) | parsanol-rs#1176: profile the wasm raw parse path (VM + compiled front door? document-size growth 0.30 → 3.04 µs/B, 1.5 KB → 281 KB) |
| artifact load (packed `.pargc` vs `Parser.init` + `Language.load`) | cold 25.2 ms load / 42.7 ms ready min; warm packed 0.15-0.18 ms | cold 12.6 ms load / 19.4 ms ready min; warm 0.08 ms bytes / 0.26 ms file | **explained parity**: cold 2.2× explained by 4.2 MB vs 0.22 MB wasm + 5.6 KB grammar; warm sub-ms each way (parsanol wins file path, tree-sitter wins in-memory) | none required; wasm-size trim is the lever if cold start becomes a criterion |
| keystroke incremental step | no incremental API; full re-parse 4.64 ms (doc0) / 242 ms (doc3) p50 CPU | 69 µs (doc0) / 229 µs (doc3) p50 CPU, identity 200/200 both | **trailing (loss)**: 67× / ~1,058× gap | parsanol-rs: expose the native incremental session (native lanes lead tree-sitter; wasm exposes none of it; ride rs#1165/rs#1169); re-run this runner on the same traces |
| browser runner | — | — | not covered by this receipt (Node.js runner per scope) | headless-Chrome runner (both engines, same corpus) |

## Reproduce

```
npm install
node bench/wasm-headtohead.mjs --json /tmp/parsanol-wasm-185.json
# or: npm run bench:wasm
```

The runner reads the committed corpus (`benchmarks/corpora/json/`), traces
(`benchmarks/corpora/traces/`) and `test/fixtures/constrain_json.json`, writes
the complete structured capture with `--json`, and exits non-zero on any failed
full-consumption or identity check. `--quick` is a short development mode (small
reps/steps) and is not the source of this receipt.

## Open items (named)

1. **Engine: wasm incremental session exposure (parsanol-rs).** Export the
   retained incremental parser / `VmSession` through `wasm-bindgen` on the
   artifact/runtime surface; the native incremental lanes already lead
   tree-sitter (`parsanol-rs` `docs/BENCHMARKS.md`) but the wasm build exposes
   none of it. Re-run `bench/wasm-headtohead.mjs` unchanged on the committed
   traces. Engine leg only; `parsanol-ts` needs no API invention once the wasm
   exposes it.
2. **Engine: wasm raw-parse path (parsanol-rs#1176).**
   [parsanol-rs#1176](https://github.com/parsanol/parsanol-rs/issues/1176):
   the wasm parse path reads 2.534 µs/B against the current native lanes (VM
   0.021, interpreter compiled front door 0.023, native shaped parse ~0.06
   µs/B — ~40-120× faster) while tree-sitter wasm is only ~2.1× its native
   binding. Profile whether the wasm build reaches the VM + compiled front door,
   where the ~2.5 µs/B go, and why the per-byte cost grows with document size
   (0.30 → 3.04 µs/B from 1.5 KB to 281 KB); not a runtime-side patch.
3. **Browser runner (parsanol-ts).** This receipt is the Node.js runner. A
   headless-Chrome runner (serving both engines' wasm same-host, same corpus;
   `scripts/test-browser.py` is the existing Chrome harness pattern) is the
   remaining half of issue #185's "node and browser runner" work item.
4. **Engine docs row (parsanol-rs).** Publish the summary row in
   `parsanol-rs` `docs/BENCHMARKS.md` from that repository's own PR (outside
   this repo).
