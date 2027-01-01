# Receipt: wasm shape binary lane — parsanol 1.8.400 (engine 1.8.40, rs#1189) vs web-tree-sitter (wasm)

**Date:** 2026-12-31
**Refs:** parsanol/parsanol-rs#1189 (issue), parsanol/parsanol-rs#1194 (engine: direct AST shape wires, released in 1.8.40), parsanol/parsanol-ts#191 (PSW1 decoder; `PargRuntime.parseShape` reads `parseShapeBinary` when the engine exposes it), parsanol/parsanol-ts#192 (1.8.400 ride), parsanol/parsanol-ts#193 (1.8.410 ride, re-check below), parsanol-rs receipt [`benchmarks/published/results/2026-12-31-wasm-shape-materialization.md`](https://github.com/parsanol/parsanol-rs/blob/main/benchmarks/published/results/2026-12-31-wasm-shape-materialization.md), prior receipt [2026-12-31-wasm-raw-parse-1-8-39.md](2026-12-31-wasm-raw-parse-1-8-39.md)
**Runner:** [`bench/wasm-headtohead.mjs`](../bench/wasm-headtohead.mjs) (`npm run bench:wasm`)
**Capture:** `node bench/wasm-headtohead.mjs --json <path>`, full mode, exit 0, all checks passed; 1.8.400 capture UTC 2026-12-30T22:34Z (local 2026-12-31 06:34 HKT), 1.8.410 capture UTC 2026-12-31T02:20Z.

This is the released-vendor receipt behind the numbers cited in `docs/BENCHMARKS.md`
(§ Wasm tier — shape materialization) and routed by parsanol/parsanol-rs#1204: the
shipped npm `parsanol` 1.8.400 vendor build, the first release whose
`PargRuntime.parseShape` takes the PSW1 binary door. The engine candidate and
prototype numbers (pre-release build, binary-wired scratch runtime) are in the
parsanol-rs receipt above; the vendored wasm code is the same rs#1194 code.

## Host, versions, inputs

| item | value |
|---|---|
| host | Apple M1 Max, 10 cores, darwin 23.1.0 arm64 |
| node / npm | v24.24.0 / 11.21.3 |
| parsanol (1.8.400 capture) | npm `parsanol` 1.8.400; engine crate 1.8.40, commit `caa15418ff85769496f8222474e614f1cb8474c4` (target `nodejs`) |
| parsanol wasm (1.8.400) | `vendor/parsanol-wasm/parsanol_bg.wasm` 4,337,581 B, sha256 `0125cedd15c47ef459f994b5d511a302fde427d57d82a5e52e51d4532c8cedd1` (identical to the web build) |
| parsanol (1.8.410 re-check) | npm `parsanol` 1.8.410; engine crate 1.8.41, commit `7b451c8cee93e3f414e5543138a45e8976c9c124`; wasm 4,339,741 B, sha256 `0065e63543e7fc562b04bb2d3da46519725a5041609c02a6edfc92a1ffbc6873` |
| web-tree-sitter | npm `web-tree-sitter` 0.27.3; `web-tree-sitter.wasm` 212,756 B, sha256 `b64cf74c14a04c90fd4fc8a343632fd25a29ef9d91ae0ada0fe3eaf80cdcd658` |
| JSON grammar wasm | npm `tree-sitter-json` 0.24.8, `tree-sitter-json.wasm` 5,596 B, sha256 `d2119fb98d5912719b13f9458574f8608d2d29dfbe45f6be1f860ea1fe2a2405` |
| parsanol artifact | `test/fixtures/constrain_json.json` (grammar `Json`, entry `main`), 8,815 B, sha256 `b9aa16da1484a2bf8d62d76848364df1628c438bb312d5292bb9b8df1220a833`; packed with `PargRuntime.pack` to `.pargc` 12,795 B |
| corpus | 4 documents, 447,801 B, the shared `package-lock.json` corpus: doc0.json 13,290 B, doc1.json 281,181 B, doc2.json 1,507 B, doc3.json 151,823 B — byte-identical to `parsanol-rs` `benchmarks/published/corpora/json` |
| edit traces | `doc0-trace.json` and `doc3-trace.json`, 200 validity-preserving edits each, byte-identical to the rs#528 traces |
| load average, 1.8.400 capture | start `18.88 20.87 20.37`; after load `18.88 20.87 20.37`; after raw parse `18.88 20.87 20.37`; after incremental `19.72 21.00 20.43`; end `19.72 21.00 20.43` |
| load average, 1.8.410 re-check | start `65.13 54.88 67.49`; end `68.47 56.50 67.71` (busy host; the re-check compares minima, see below) |

## What changed since the 1.8.390 receipt

`parsanol-rs#1194` (engine 1.8.40) renders the shape JSON directly from the shaped
AST (no `serde_json::Value` tree) and adds `parseShapeBinary(entry, input)` —
the PSW1 binary wire encoded directly from the AST; `to_parslet_compatible`
dropped 0.037 → 0.009 µs/B with byte-identical shaped trees. `parsanol-ts#191`
adds the bounds-checked PSW1 decoder (`src/shape-binary.ts`) and makes
`PargRuntime.parseShape` read the binary door when the engine exposes it
(`PargRuntime.shapeBinaryAvailable()`); the 1.8.400 ride (`parsanol-ts#192`)
rebuilds both wasm tiers from the 1.8.40 release commit so the binary lane is
live on the published package. The binary and JSON lanes are byte-identical
(pinned fixtures in `test/fixtures/psw1/`).

## Axis 1 — raw parse throughput (µs/byte)

All-4-document total, 447,801 B, interleaved A/B (reps per document as listed
below; `PargRuntime.parseShape` on the PSW1 binary lane vs `parser.parse`):

| engine (1.8.400 capture, load 18.9–19.7) | wall p50 | wall min | CPU p50 | CPU min |
|---|---:|---:|---:|---:|
| **parsanol 1.8.400** (`PargRuntime.parseShape`, PSW1 binary lane) | **0.0521 µs/B** (23,337 µs) | **0.0504** (22,589 µs) | **0.0556** (24,898 µs) | **0.0527** (23,609 µs) |
| web-tree-sitter 0.27.3 wasm (`parser.parse`) | 0.0610 µs/B (27,317 µs) | 0.0598 (26,761 µs) | 0.0615 (27,522 µs) | 0.0598 (26,760 µs) |
| ratio (parsanol ÷ tree-sitter) | **0.854×** (1.17× faster) | **0.844×** (1.18×) | **0.905×** (1.11×) | **0.882×** (1.13×) |

Per-document wall p50 / min µs/B (reps):

| doc | bytes | reps | parsanol 1.8.400 p50 / min | tree-sitter p50 / min | ratio p50 |
|---|---:|---:|---:|---:|---:|
| doc2.json | 1,507 | 31 | 0.0861 / 0.0781 | 0.0711 / 0.0679 | **1.21×** (fixed-overhead gap) |
| doc0.json | 13,290 | 15 | 0.0587 / 0.0572 | 0.0633 / 0.0621 | 0.93× |
| doc3.json | 151,823 | 5 | 0.0523 / 0.0507 | 0.0621 / 0.0612 | 0.84× |
| doc1.json | 281,181 | 3 | 0.0515 / 0.0499 | 0.0602 / 0.0589 | 0.86× |

The 1.5 KB doc2 remains the only size class where tree-sitter wasm is ahead
(the fixed per-call overhead); the per-byte cost of the other three documents
is flat at 0.052–0.059 µs/B wall p50 (min 0.050–0.057). CPU p50 per document: doc0 0.0588 vs
0.0634, doc1 0.0543 vs 0.0602, doc2 0.0876 vs 0.0717, doc3 0.0573 vs 0.0635.

### 1.8.410 re-check (engine 1.8.41, load 65–68)

After the 1.8.41 ride (`parsanol-ts#193`; engine delta is parsanol-rs#1198, the
LR-lane loop fix, no wasm API change) the same full run at host load 65–68 read:
parsanol wall p50 **0.0531 µs/B** (min **0.0524**), CPU p50 0.0584 (min 0.0530);
web-tree-sitter same-session wall min 0.0618 / CPU min 0.0624 (its p50 0.377
was host-spiked, so the minimum is the comparator) — parsanol ÷ tree-sitter
wall min **0.847×**; no regression vs 1.8.400. The 1.8.410 capture is a
re-check only; the 1.8.400 capture above is the quiet-host receipt.

## Axis 2 — artifact and grammar load

1.8.400 capture, load 18.9–19.7 (n=31 warm, n=7 cold):

| lane | wall min | wall p50 |
|---|---:|---:|
| parsanol packed file (`PargRuntime.loadPacked`, `.pargc` 12,795 B) | 151.8 µs | **160.9 µs** |
| parsanol packed bytes (`new PargRuntime(pargc)`) | 149.0 µs | 163.0 µs |
| parsanol JSON text (`new PargRuntime(json)`, 8,815 B) | 186.4 µs | 202.1 µs |
| web-tree-sitter `Language.load(path)` | 145.9 µs | 186.8 µs |
| web-tree-sitter `Language.load(bytes)` | 67.4 µs | 80.0 µs |
| parsanol `loadPacked` + first parse `{ }` | 262.8 µs | 274.3 µs |
| web-tree-sitter `Language.load(path)` + parser + first parse `{ }` | 126.4 µs | 167.8 µs |

`PargRuntime.pack` (JSON → `.pargc`, 5 reps): min 462.0 µs, p50 475.6 µs.
Cold (fresh process, ready to parse, n=7): parsanol p50 21.55 ms (ready min
20.42), web-tree-sitter p50 9.17 ms (min 8.69).

## Axis 3 — keystroke incremental

parsanol wasm exposes **no incremental session API** (runtime, artifact and
vendored wasm export surfaces scanned: none) — still the named residual from
the 1.8.390 receipt. Fallback (full reparse, 200/200 edits applied): doc0 p50
760.0 µs (min 722.6), doc3 p50 7.92 ms (min 7.87); web-tree-sitter incremental
doc0 edit+parse p50 39.3 µs (21.1× over fresh), doc3 p50 177.8 µs (51.7× over
fresh). The native incremental lanes lead (see `docs/BENCHMARKS.md`); this row
is a wasm-surface gap only.

## Verdict

- **Raw parse (released 1.8.400 binary shape lane): lead** — wall p50 0.0521 vs
  0.0610 µs/B (1.17×), CPU p50 0.0556 vs 0.0615 (1.11×), wall min 0.0504 vs
  0.0598; per-doc lead on doc0/doc1/doc3.
- **Named residuals:** the 1.5 KB doc2 fixed-overhead gap (0.086 vs 0.071 µs/B
  wall p50); no wasm incremental session API; artifact load is parity
  (`load(path)`-level) while `Language.load(bytes)` is faster (no checksum to
  verify on the tree-sitter side).
- 1.8.410 re-check: no regression (min ratio 0.847×).
