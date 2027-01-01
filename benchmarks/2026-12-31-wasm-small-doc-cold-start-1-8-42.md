# Receipt: wasm small-document fixed overhead and cold start — parsanol 1.8.420 (engine 1.8.42, rs#1209) vs web-tree-sitter (wasm)

**Date:** 2026-12-31
**Refs:** parsanol/parsanol-rs#1209 (issue), parsanol/parsanol-rs#1221 (engine: small-document fixed overhead and cold start, released in 1.8.42), parsanol/parsanol-ts#196 (runtime wiring; the release-commit rebuild of both wasm tiers), candidate receipt [2026-12-31-wasm-small-doc-cold-start.md](2026-12-31-wasm-small-doc-cold-start.md), prior released receipt [2026-12-31-wasm-shape-binary-1-8-40.md](2026-12-31-wasm-shape-binary-1-8-40.md), engine receipt [`benchmarks/published/results/2026-12-31-wasm-small-doc-cold-start.md`](https://github.com/parsanol/parsanol-rs/blob/main/benchmarks/published/results/2026-12-31-wasm-small-doc-cold-start.md), release-ride receipt [2026-12-31-wasm-incremental-1-8-42.md](2026-12-31-wasm-incremental-1-8-42.md) (same released vendor, incremental axis)
**Runner:** [`bench/wasm-headtohead.mjs`](../bench/wasm-headtohead.mjs) (`npm run bench:wasm`)
**Capture:** `node bench/wasm-headtohead.mjs --json <path>`, full mode, exit 0, all checks passed (UTC 2026-12-31T18:27:28Z–18:32:33Z; host load see the disclosure below).

This is the released-vendor receipt behind the rs#1209 rows in `parsanol-rs`
`docs/BENCHMARKS.md` (`§ Wasm tier — small documents and cold start`):
the shipped npm `parsanol` 1.8.420 vendor build (engine 1.8.42, the
release whose wasm also carries the rs#1208 incremental-session
bindings), measured same-session against web-tree-sitter 0.27.3 wasm and
against the candidate receipt's rows.

## Load disclosure

The capture ran on a heavily shared host: 1-minute load average **204.28**
at start (5-min 220.88, 15-min 253.93) and **183.60** at end (202.91 /
236.10). At load >150 the absolute wall clocks are inflated — host
descheduling shows as wall≫CPU on the large documents and as
process-start stalls in the cold children (`since_start_ms` min 612 ms
for parsanol, 433 ms for tree-sitter; a fresh node process normally
starts in well under a second). Every comparison below is interleaved in
one process (raw parse, alternating order per rep), same-session (warm
loads), or alternating child order (cold); **CPU and the same-session
ratios are the load-immune comparators**. The absolute targets are read
against the quiet/candidate captures:

- quiet-host baseline: the released 1.8.400 receipt [2026-12-31-wasm-shape-binary-1-8-40.md](2026-12-31-wasm-shape-binary-1-8-40.md) (load 18.9–19.7);
- candidate receipt: [2026-12-31-wasm-small-doc-cold-start.md](2026-12-31-wasm-small-doc-cold-start.md) (load 96–114);
- release-ride receipt: [2026-12-31-wasm-incremental-1-8-42.md](2026-12-31-wasm-incremental-1-8-42.md), an earlier full capture of the same released npm 1.8.420 build at load 233–241 (warm `loadPacked` + first parse 143.1 µs min / 151.2 µs p50; cold min 21.48 ms).

## Host, versions, inputs

| item | value |
|---|---|
| host | Apple M1 Max, 10 cores, darwin 23.1.0 arm64 |
| node / npm | v24.24.0 / 11.21.3 |
| parsanol | npm `parsanol` 1.8.420; engine crate 1.8.42, release commit `e8abb4a2b21e4dab083aa6170a16d710d2bee3cb` (tag `parsanol-v1.8.42`, tree `94ca710cf42e05a9a4dfe1e94e2a4df6acc44fbf`; target `nodejs`, rust 1.94.0, wasm-bindgen 0.2.130, 8 MiB stack) |
| parsanol wasm | `vendor/parsanol-wasm/parsanol_bg.wasm` 4,849,881 B, sha256 `368364a9f33853a2881aa7470ef4dfa5b2f203119b4c5cdee8e243961ca08c85` (identical to the web build `vendor/parsanol-web/parsanol_bg.wasm`); 1.8.410 released wasm 4,339,741 B; candidate build 4,382,844 B |
| web-tree-sitter | npm `web-tree-sitter` 0.27.3; `web-tree-sitter.wasm` 212,756 B, sha256 `b64cf74c14a04c90fd4fc8a343632fd25a29ef9d91ae0ada0fe3eaf80cdcd658` |
| JSON grammar wasm | npm `tree-sitter-json` 0.24.8, `tree-sitter-json.wasm` 5,596 B, sha256 `d2119fb98d5912719b13f9458574f8608d2d29dfbe45f6be1f860ea1fe2a2405` |
| parsanol artifact | `test/fixtures/constrain_json.json` (grammar `Json`, entry `main`), 8,815 B, sha256 `b9aa16da1484a2bf8d62d76848364df1628c438bb312d5292bb9b8df1220a833`; packed with `PargRuntime.pack` to `.pargc` 12,795 B |
| corpus | 4 documents, 447,801 B, the shared `package-lock.json` corpus: doc0.json 13,290 B, doc1.json 281,181 B, doc2.json 1,507 B, doc3.json 151,823 B — byte-identical to `parsanol-rs` `benchmarks/published/corpora/json` |
| load average | start `204.28 220.88 253.93`; end `183.60 202.91 236.10` (busy shared host; disclose wall) |

## What changed since the 1.8.400 baseline

The candidate receipt carries the full change list; in brief:

- **Engine (parsanol-rs#1221)**: per-parse fixed work cut — `GrammarFacts` precomputed once per decoded entry, SWAR line index, direct MessagePack → `Grammar` deserializer over the packed block (no `serde_json::Value` tree / clone / regex-syntax class decode), compact MessagePack reader replacing `rmp_serde` on the load path, arena capacity floor 64 KiB → 4 KiB, `ahash` for arena maps; the wasm binding doors `parseShapeBinaryUtf8` (UTF-8 byte door), `runtimeEnvelopeJson` (construction envelope without the lazy `lint`/`source`/`docs`/`tests` blocks) and `sourceText`. An LTO + `opt-level="s"`-deps rebuild was rejected (wasm −13% but cold CPU only −2.5% and warm load regressed).
- **Runtime (parsanol-ts#196)**: `parseShape` encodes once into a reusable buffer and calls `parseShapeBinaryUtf8` when present (fallback to `parseShapeBinary` then the JSON wire); packed load reads `runtimeEnvelopeJson`; lazy `schema` and `source` getters; lazy `node:crypto`; iterative PSW1 decoder (one frame shape reused by depth, per-shape key lists, short-ASCII strings without `TextDecoder`, inlined single-byte varints); `test/packed.test.ts` pins the runtime envelope, lazy source and whole-envelope reassembly.

## Axis 1 — raw parse throughput (µs/byte)

Interleaved A/B (`PargRuntime.parseShape` vs `parser.parse`), alternating
order per rep; wall numbers are load-inflated, `doc1`/`doc3` wall rows are
host-spiked (wall≫CPU — descheduling on the large documents):

| doc | bytes | reps | parsanol wall min / p50 | tree-sitter wall min / p50 | ratio wall p50 | parsanol CPU min / p50 | tree-sitter CPU min / p50 | ratio CPU p50 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| doc2.json | 1,507 | 31 | 116.5 / 132.0 µs (**0.0773 / 0.0876 µs/B**) | 113.9 / 122.0 µs (0.0756 / 0.0810) | 1.08× | 117 / 147 µs (0.0776 / 0.0975) | 116 / 126 µs (0.0770 / 0.0836) | 1.17× |
| doc0.json | 13,290 | 15 | **772.7 / 803.3 µs** (0.0581 / **0.0604 µs/B**) | 920.1 / 959.0 µs (0.0692 / 0.0722) | **0.84×** | 773 / 804 µs (0.0582 / 0.0605) | 918 / 961 µs (0.0691 / 0.0723) | 0.84× |
| doc3.json | 151,823 | 5 | wall host-spiked (86.21 ms min) | wall host-spiked (74.43 ms min) | — | **9,851 / 10,203 µs** (0.0649 / 0.0672) | 12,121 / 12,335 µs (0.0798 / 0.0812) | 0.83× |
| doc1.json | 281,181 | 3 | wall host-spiked (297.4 ms min) | wall host-spiked (344.5 ms min) | — | **17,348 / 21,781 µs** (0.0617 / 0.0775) | 21,449 / 26,881 µs (0.0763 / 0.0956) | 0.81× |

All-4 total CPU: parsanol **0.0627 µs/B min / 0.0735 p50** vs
web-tree-sitter **0.0773 / 0.0900** (0.81× / 0.82×) — lead held. The
same-session ratios match the candidate capture (doc0 0.84×, doc3 0.81×,
doc1 0.81×, overall CPU min 0.81× vs 0.81×); absolute values are ~15–20%
higher than the candidate capture because of the host load (tree-sitter's
own doc2 wall p50 moved 0.0709 → 0.0810 µs/B between the two captures).

**doc2 row (the rs#1209 target ≤ 0.075 µs/B):** the candidate capture
(load 96–114) measured wall p50 **106.8 µs = 0.0709 µs/B** vs
web-tree-sitter 106.9 µs = 0.0709 (parity) with output parity at min
(99.7 vs 102.1 µs). On this released-vendor capture at load 184–204:

- wall **min** parity: 116.5 vs 113.9 µs (0.0773 vs 0.0756 µs/B, 1.02×);
- CPU **min** parity: 117 vs 116 µs (0.0776 vs 0.0770 µs/B, 1.01×);
- wall **p50** 132.0 vs 122.0 µs (0.0876 vs 0.0810 µs/B, 1.08×); CPU p50
  147 vs 126 µs (0.0975 vs 0.0836, 1.17×).

The absolute ≤ 0.075 µs/B wall p50 target is **not re-demonstrated on this
loaded host** (both engines read above their quiet values; tree-sitter
itself +14% over its quiet 0.0709). The interleaved reading — parity at
min and CPU min, 1.02–1.08× at wall p50 — is consistent with the
candidate's fixed-overhead closure; a quiet-host re-capture remains the
cleanest confirmation.

## Axis 2 — artifact and grammar load

Warm repeated loads in one process (3 warmups + 31 reps), same session as
the raw-parse rows; wall is load-inflated (p95 stalls up to 100+ ms), CPU
and the same-session ratio are the load-immune reading:

| lane | wall min | wall p50 | CPU min | CPU p50 |
|---|---:|---:|---:|---:|
| parsanol packed bytes (`new PargRuntime(pargc)`) | 88.1 µs | 217.4 µs | 89 µs | 149 µs |
| parsanol packed file (`PargRuntime.loadPacked`) | 107.2 µs | 240.4 µs | 109 µs | 146 µs |
| parsanol JSON text (`new PargRuntime(json)`, 8,815 B) | 198.9 µs | 275.6 µs | 200 µs | 454 µs |
| web-tree-sitter `Language.load(path)` | 204.2 µs | 639.0 µs | 182 µs | 447 µs |
| web-tree-sitter `Language.load(bytes)` | 89.3 µs | 1.74 ms | 99 µs | 280 µs |
| **parsanol `loadPacked` + first parse `{ }`** | **162.5 µs** | **296.9 µs** | 180 µs | 411 µs |
| **web-tree-sitter `Language.load(path)` + parser + first parse `{ }`** | 225.8 µs | 638.4 µs | 222 µs | 507 µs |

- `PargRuntime.loadPacked` stays below `Language.load(path)` in the
  same-session capture: wall min 107.2 vs 204.2 µs (0.53×), p50 240.4 vs
  639.0 µs (0.38×); CPU min 109 vs 182 µs (0.60×), p50 146 vs 447 µs
  (0.33×) — **met**.
- Warm `loadPacked` + first parse `{ }`: same-session **0.47×** tree-sitter
  at wall p50 (296.9 vs 638.4 µs) and **0.72×** at wall min (162.5 vs
  225.8 µs), 0.81× CPU min/p50 — the same-session lead over tree-sitter
  holds. The absolute ≤ 168 µs target is **met on the quiet-ish released
  captures**: 143.1 µs min / 151.2 µs p50 (release-ride capture,
  2026-12-31T15:42Z) and 153.0 µs p50 (candidate, load 96–114). On this
  capture the absolute p50 is load-inflated (tree-sitter's own lane reads
  638.4 µs p50 vs its 167.8 µs quiet value) — disclose.

## Axis 3 — cold start

Fresh process to ready-to-parse, n = 7 per engine, alternating child
order. The shared host dominates this axis: process start alone
(`since_start_ms`) took 612 ms min for parsanol and 433 ms min for
tree-sitter (load 184–204), and the phase timings are convolved with
scheduler stalls.

| engine (this capture, load 184–204) | ready min / p50 | import min | init min | load min | first parse min |
|---|---:|---:|---:|---:|---:|
| parsanol 1.8.420 | 44.57 / 414.44 ms | 1.65 ms | 17.76 ms | 3.37 ms | 15.01 ms |
| web-tree-sitter 0.27.3 wasm | 40.70 / 394.11 ms | 2.69 ms | 9.68 ms | 2.62 ms | 2.30 ms |

The absolute cold rows are **not usable on this host** (both engines ~2×
above their loaded-host 15:42Z values: parsanol min 21.48 ms / p50
78.59 ms, tree-sitter min 54.73 ms / p50 387.45 ms — and the quiet 1.8.400
baseline was parsanol p50 21.55 ms vs tree-sitter 9.17 ms).

**Cold ready ≤ 12 ms is NOT met.** The candidate receipt's quiet estimate
was ~14–15 ms from the 1.8.400 phase split (import 1.20 + init 5.51 +
load 5.45 + first parse 9.15 ms = 21.31 ms) scaled by the candidate-phase
ratios; the released wasm's code section grew again with the rs#1208
session bindings (4,849,881 B vs 4,382,844 B candidate, +10.7%), so
module validation — ~5.5 ms quiet for the 4.38 MB module — is somewhat
larger now (~6 ms). The two remaining structural terms:

- **runtime init** — V8 validating the module's code section (lazy
  compilation is on; ~290 functions are Liftoff-compiled on first use).
  An LTO + `opt-level="s"`-deps rebuild shrank the wasm 13% but cut cold
  CPU only 2.5% while regressing warm `loadPacked + parse { }` by ~12 µs;
  rejected.
- **first parse** — Liftoff compiling ~179 KiB of lazily-compiled body
  (the JSON grammar's non-VM walker path, `to_parslet_compatible_in`, the
  grammar-fingerprint hash, arena, binary wire). Trimming that is
  outlining/lazy-splitting work in the walker/transform, not a
  wasm-binding change.

## Verdict

- **doc2 fixed-overhead gap**: at parity with web-tree-sitter in the
  interleaved same-session capture (wall min 116.5 vs 113.9 µs, CPU min
  117 vs 116 µs; wall p50 1.08×, CPU p50 1.17×); candidate wall p50
  0.0709 vs 0.0709 µs/B. The absolute ≤ 0.075 µs/B target is not
  re-demonstrated on this loaded host — **partially met / disclosed**.
- **doc0/doc1/doc3 lead held**: wall p50 0.84× (doc0), CPU p50 0.83×
  (doc3) / 0.81× (doc1), all-4 CPU min 0.0627 vs 0.0773 µs/B (0.81×) —
  **met**.
- **packed load ≤ `Language.load(path)`**: 0.53× wall min / 0.60× CPU min
  in the same-session capture — **met**.
- **warm `loadPacked` + first parse ≤ 168 µs**: same-session 0.47×
  tree-sitter p50 / 0.72× min, 0.81× CPU; absolute 143.1 min / 151.2 p50
  µs on the 15:42Z released capture (153.0 µs p50 candidate) — **met**;
  this capture's absolute p50 is load-inflated — disclosed.
- **cold ready ≤ 12 ms**: **not met** — quiet estimate ~14–15 ms (module
  validation of the 4.85 MB wasm ~6 ms + ~179 KiB first-parse Liftoff
  body); LTO/opt-s rebuild rejected. This capture's cold rows are
  unusable (host load 184–204; process-start stalls).
- **Other axes on the same capture** (full mode runs all three axes; the
  incremental axis is the subject of [2026-12-31-wasm-incremental-1-8-42.md](2026-12-31-wasm-incremental-1-8-42.md)):
  the released session is present and leads same-session web-tree-sitter
  (doc0 27.1 / 29.0 µs wall/CPU vs 76.8 / 78.0; doc3 51.9 / 57.0 vs
  231.2 / 236.0; identity 200/200 trees both docs, sampled PSW1 wires
  21/21 and 9/9 byte-identical, fast-path splice 200/200).

**Receipts:** this one (released-vendor, rs#1209); candidate [2026-12-31-wasm-small-doc-cold-start.md](2026-12-31-wasm-small-doc-cold-start.md); engine [`benchmarks/published/results/2026-12-31-wasm-small-doc-cold-start.md`](https://github.com/parsanol/parsanol-rs/blob/main/benchmarks/published/results/2026-12-31-wasm-small-doc-cold-start.md); release-ride [2026-12-31-wasm-incremental-1-8-42.md](2026-12-31-wasm-incremental-1-8-42.md).
