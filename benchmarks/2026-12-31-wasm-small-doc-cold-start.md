# Candidate receipt: wasm small-document fixed overhead and cold start (rs#1209)

**Date:** 2026-12-31
**Refs:** parsanol/parsanol-rs#1209 (issue), parsanol/parsanol-rs#1214 (SOTA 2028 fifth edition umbrella), parsanol-ts PR for rs#1209 (runtime: UTF-8 byte door, runtime envelope, lazy source/schema, lazy `node:crypto`, unified PSW1 decoder), engine PR in parsanol/parsanol-rs (branch `perf/rs-1209-wasm-small-cold` on base `f50ecf98`), prior receipt [2026-12-31-wasm-shape-binary-1-8-40.md](2026-12-31-wasm-shape-binary-1-8-40.md), engine receipt [`benchmarks/published/results/2026-12-31-wasm-small-doc-cold-start.md`](https://github.com/parsanol/parsanol-rs/blob/main/benchmarks/published/results/2026-12-31-wasm-small-doc-cold-start.md)
**Runner:** [`bench/wasm-headtohead.mjs`](../bench/wasm-headtohead.mjs) (`npm run bench:wasm`)
**Capture:** `node bench/wasm-headtohead.mjs --json <path>`, full mode, exit 0, all checks passed; candidate capture UTC 2026-12-31T10:31Z on a scratch copy of this worktree carrying the TS changes in `dist/` and the rs#1209 candidate wasm in `vendor/`.

This is a **candidate** receipt: the engine changes are not released
yet, and the vendored wasm in this PR is unchanged (the vendor refresh
happens at the release ride, which re-captures these rows on the
released artifact). The comparable released-vendor receipt is
[2026-12-31-wasm-shape-binary-1-8-40.md](2026-12-31-wasm-shape-binary-1-8-40.md)
(npm `parsanol` 1.8.400, engine 1.8.40, quiet host load 18.9–19.7).

## Host, versions, inputs

| item | value |
|---|---|
| host | Apple M1 Max, 10 cores, darwin 23.1.0 arm64, **heavily shared during this capture** (load start `96.38 101.97 113.58`; interleaved micro-runs at load 80–140) |
| node / npm | v24.24.0 / 11.21.3 |
| parsanol (candidate) | engine crate 1.8.41 on base `f50ecf98a041237662ad90ffee360070c1cacac7` + rs#1209 branch; candidate `parsanol_bg.wasm` 4,382,844 B sha256 `d293f8b56f90ced8c2c458ab8fa6479db70450bd4238e41fe5540e0ced084365` (the `scripts/build-wasm-candidate.py` staging recipe, rustc 1.98.0, wasm-bindgen 0.2.130); TS worktree `dist/` (the runtime changes of this PR) |
| parsanol (baseline) | released npm `parsanol` 1.8.400 (engine 1.8.40) wasm 4,337,581 B sha256 `0125cedd15c47ef459f994b5d511a302fde427d57d82a5e52e51d4532c8cedd1` |
| web-tree-sitter | npm `web-tree-sitter` 0.27.3; tree-sitter-json 0.24.8 |
| artifact | `test/fixtures/constrain_json.json` (grammar `Json`, entry `main`); packed with `PargRuntime.pack` |
| corpus | doc0 13,290 B, doc1 281,181 B, doc2 1,507 B, doc3 151,823 B (the shared package-lock corpus) |

## What changed (parsanol-ts)

- `src/runtime-core.ts`: `parseShape` encodes its input once with
  `TextEncoder.encodeInto` into a reusable buffer and calls
  `parseShapeBinaryUtf8` when the engine exposes it (the `&str` ABI
  copies ASCII char-by-char in JS; the `&[u8]` ABI is a native copy),
  falling back to `parseShapeBinary` then the JSON wire. A packed load
  reads `runtimeEnvelopeJson` when present (construction members without
  the `lint`/`source`/`docs`/`tests` blocks) and falls back to
  `smallEnvelopeJson`. `schema` is a lazy getter; `source` is a lazy
  getter that fetches the metadata-free packed load's source through
  `sourceText` on first access.
- `src/runtime.ts`: `node:crypto` is required lazily inside
  `compiledFrom` (the static import was most of the module's cold import
  cost).
- `src/shape-binary.ts`: the iterative PSW1 decoder uses one frame
  shape for arrays and objects, reuses frame slots by depth (no
  per-container frame allocation, no `in` probe), resolves each shape's
  key list once, and builds short ASCII table strings without a
  `TextDecoder` call; single-byte varint cases are inlined.
- `test/packed.test.ts`: pins the metadata-free runtime envelope, the
  lazy `source` read, and the whole-envelope reassembly (metadata
  assertions are skipped on engines that predate the door).
- `dist/` rebuilt (`npm run build`).

## Axis 1 — raw parse throughput (µs/byte)

Full capture, load 96–114; wall p50s on doc1/doc3 are host-spiked
(wall≫CPU — descheduling, not parse work), so CPU min and the doc0/doc2
rows are the stable reading:

| doc | bytes | parsanol wall min / p50 | tree-sitter wall min / p50 | parsanol CPU min / p50 |
|---|---:|---:|---:|---:|
| doc2.json | 1,507 | **99.7 / 106.8 µs** (0.0662 / **0.0709 µs/B**) | 102.1 / 106.9 µs (0.0678 / 0.0709) | 100 / 122 |
| doc0.json | 13,290 | **658.0 / 677.5 µs** (0.0495 / **0.0510 µs/B**) | 828.4 / 843.5 µs (0.0623 / 0.0635) | 659 / 679 |
| doc3.json | 151,823 | 7,275 µs min | 9,657 µs min | 7,586 / 11,024 (0.0500 / 0.0726 µs/B) |
| doc1.json | 281,181 | host-spiked | host-spiked | 15,636 / 18,775 (0.0556 / 0.0668 µs/B) |

- **doc2 target met**: wall p50 **0.0709 µs/B** ≤ 0.075, at parity with
  web-tree-sitter's 0.0709 on this host (released 1.8.400: 0.0861,
  1.21× behind); overall CPU min 0.0536 vs 0.0631 µs/B.
- Same-process interleaved A/B against the released 1.8.400 vendor
  (N = 80, load 80–130): `PargRuntime.parseShape(doc2)` wall min
  **104.6 µs** (p10 108.7) vs 118.9 (122.7); `parseShape(doc0)` 671.7 vs
  739.9 µs. The TS decoder costs 15.0 µs on doc2 (was 18.4); the engine
  byte door 87.3 µs (string door 92.4).

## Axis 2 — artifact and grammar load

Full capture, load 96–114 (n = 31 warm, n = 7 cold):

| lane | wall min | wall p50 | released 1.8.400 p50 (quiet) |
|---|---:|---:|---:|
| parsanol packed bytes (`new PargRuntime(pargc)`) | 76.6 µs | 79.8 µs | 163.0 µs |
| parsanol packed file (`PargRuntime.loadPacked`) | 90.0 µs | 101.4 µs | 160.9 µs |
| parsanol JSON text (`new PargRuntime(json)`) | 166.7 µs | 177.8 µs | 202.1 µs |
| **parsanol `loadPacked` + first parse `{ }`** | **142.2 µs** | **153.0 µs** | 274.3 µs |
| web-tree-sitter `Language.load(path)` | 390.0 µs | 948.9 µs | 186.8 µs |
| web-tree-sitter `Language.load(bytes)` | 206.6 µs | 524.7 µs | 80.0 µs |
| web-tree-sitter `Language.load(path)` + parser + first parse `{ }` | 552.6 µs | 1.62 ms | 167.8 µs |

- **Warm acceptance met**: `loadPacked` + first parse `{ }` **153.0 µs
  p50** (min 142.2) ≤ 168 µs; `loadPacked` 101.4 µs p50 stays under
  `Language.load(path)`'s 186.8 µs quiet p50. Same-process A/B:
  `loadPacked` min 91.9 vs 154.2 µs; `loadPacked + parse { }` min 150.2
  vs 327.0 µs (focused warm series: 133.9 vs 319.6 µs).
- The TS-side levers on the load path: `runtimeEnvelopeJson` (no
  metadata blocks materialized — envelope + `JSON.parse` 58.6 → 6.5 µs
  in the same-process decomposition), lazy `schema` (20.2 → 0 µs on the
  load path), lazy `node:crypto` (import phase ~3.4 ms CPU cheaper), and
  the engine's direct MessagePack → `Grammar` deserialization for the
  first parse.

## Axis 3 — cold start

Full capture, load 96–114 (n = 7). The shared host inflates both
engines (web-tree-sitter ready min 22.39 ms here vs 8.69 ms on the quiet
1.8.400 receipt, 2.6×):

| engine | ready min / p50 | import min | init min | load min | first parse min |
|---|---:|---:|---:|---:|---:|
| parsanol candidate | 26.22 / 73.91 ms | 1.51 ms | 9.58 ms | 3.26 ms | 7.60 ms |
| web-tree-sitter | 22.39 / 34.33 ms | 2.68 ms | 4.65 ms | 4.09 ms | 1.90 ms |

Interleaved cold children (N = 6 each, load ~137, wall ms min): candidate
ready **28.24** (import 2.07, init 10.90, load 3.16, first_parse 6.83);
released 1.8.400 **43.80** (1.47, 10.93, 5.68, 17.48); web-tree-sitter
13.27. Candidate ÷ released ready min **0.645×**. Scaling the quiet
1.8.400 split (1.20 + 5.51 + 5.45 + 9.15) by the phase ratios estimates
**~14–15 ms** quiet — a ~30% cut from 21.55 ms, **not** the ≤ 12 ms
target. Remaining terms: wasm-module validation (~5.5 ms quiet for the
4.38 MB module) and Liftoff compiling 179 KiB of lazily-compiled walker/
transform body on the first parse. Receipt detail in the engine receipt.

## Verification

- `npm test`: 125 pass, 4 fail — the four failures are the pre-existing
  edition-1 conformance/recovery fixture failures, identical on the
  base commit's `dist-test`.
- `node --test dist-test/test/packed.test.js`: 7/7 pass (including the
  new runtime-envelope/lazy-source test).
- Official runner full mode exits 0 with all checks passed; shaped trees
  round-trip identically to the JSON lane (runner's full-consumption
  proof per document).
