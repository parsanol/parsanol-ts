# Receipt: wasm incremental parse session — parsanol 1.8.420 (engine 1.8.42, rs#1208) vs web-tree-sitter (wasm)

**Date:** 2026-12-31
**Refs:** parsanol/parsanol-rs#1208 (issue), parsanol/parsanol-rs#1218 (engine: edit-aware parse session through the wasm binding, released in 1.8.42), parsanol/parsanol-ts#195 (issue), parsanol/parsanol-ts#197 (runtime wiring; the release-commit rebuild of both wasm tiers), prior receipt [2026-12-31-wasm-shape-binary-1-8-40.md](2026-12-31-wasm-shape-binary-1-8-40.md), parsanol-rs receipt [`benchmarks/published/results/2026-12-31-wasm-incremental-session.md`](https://github.com/parsanol/parsanol-rs/blob/main/benchmarks/published/results/2026-12-31-wasm-incremental-session.md)
**Runner:** [`bench/wasm-headtohead.mjs`](../bench/wasm-headtohead.mjs) (`npm run bench:wasm`)
**Capture:** `node bench/wasm-headtohead.mjs --json <path>`, full mode, exit 0, all checks passed (UTC 2026-12-31T15:42Z; host load 233–241).

This is the released-vendor receipt behind the wasm incremental row in
`docs/BENCHMARKS.md` and tracked by parsanol-ts#195: the shipped npm
`parsanol` 1.8.420 vendor build, the first release whose `PargRuntime`
exposes the engine's edit-aware parse session.

## Host, versions, inputs

| item | value |
|---|---|
| host | Apple M1 Max, 10 cores, darwin 23.1.0 arm64 |
| node / npm | v24.24.0 / 11.21.3 |
| parsanol | npm `parsanol` 1.8.420; engine crate 1.8.42, release commit `e8abb4a2b21e4dab083aa6170a16d710d2bee3cb` (tag `parsanol-v1.8.42`; target `nodejs`) |
| parsanol wasm | `vendor/parsanol-wasm/parsanol_bg.wasm` 4,849,881 B, sha256 `368364a9f33853a2881aa7470ef4dfa5b2f203119b4c5cdee8e243961ca08c85` (identical to the web build `vendor/parsanol-web/parsanol_bg.wasm`); built from the release tree via `scripts/build-wasm-candidate.py` (wasm-bindgen 0.2.130, 8 MiB stack); 1.8.410 released wasm 4,339,741 B |
| web-tree-sitter | npm `web-tree-sitter` 0.27.3; `web-tree-sitter.wasm` 212,756 B, sha256 `b64cf74c14a04c90fd4fc8a343632fd25a29ef9d91ae0ada0fe3eaf80cdcd658` |
| JSON grammar wasm | npm `tree-sitter-json` 0.24.8, `tree-sitter-json.wasm` 5,596 B, sha256 `d2119fb98d5912719b13f9458574f8608d2d29dfbe45f6be1f860ea1fe2a2405` |
| parsanol artifact | `test/fixtures/constrain_json.json` (grammar `Json`, entry `main`), 8,815 B, sha256 `b9aa16da1484a2bf8d62d76848364df1628c438bb312d5292bb9b8df1220a833`; packed with `PargRuntime.pack` to `.pargc` 12,795 B |
| corpus | 4 documents, 447,801 B, the shared `package-lock.json` corpus: doc0.json 13,290 B, doc1.json 281,181 B, doc2.json 1,507 B, doc3.json 151,823 B — byte-identical to `parsanol-rs` `benchmarks/published/corpora/json` |
| edit traces | `doc0-trace.json` and `doc3-trace.json`, 200 validity-preserving edits each, byte-identical to the rs#528 traces |
| load average | start `233.71 231.32 243.81`; end `240.71 235.55 242.56` (busy shared host; wall clocks carry heavy stalls, so CPU p50 and the same-session ratio are the load-immune comparators) |

## What changed since the 1.8.40 receipt

`parsanol-rs#1218` (engine 1.8.42, issue rs#1208) exposes an edit-aware parse
session through the wasm binding, additively:
`PargArtifactJs.openSession(entry)` -> `PargSessionJs` with
`edit(offset, deleteLen, insert)` (UTF-16 coordinates), `parseShape()`,
`parseShapeBinary()` and `stats()`. The session drives the retained walker
keystroke lane (`IncrementalParser::parse_with_edit_retained`): the
token-width fast-path splice on the JSON corpus, the deep splice elsewhere;
the raw tree is adopted into a scratch arena (`AstArena::adopt_node`) and
normalized there, so shape materialization never writes to the incremental
session's arena. The engine's incremental timers use a wasm-safe `Clock`
mirroring `VmClock`. The bytecode-VM `VmSession` was rejected: its per-edit
memo translation (O(carried entries)) measured edit p50 131.8 us doc0 /
1,234.5 us doc3 on the candidate wasm — 3.4x / 6.9x over the box.

`parsanol-ts#197` wires the session on `PargRuntime`:
`PargRuntime.openSession()` -> `PargSession` with `edit(offset, deleteLen,
insert)`, `parseShape()`, `parseShapeBinary()`, `stats()`, `dispose()`, and
`PargRuntime.sessionAvailable()`; engines without `openSession` are
detected (older engines keep the full-reparse fallback measured by the
runner). Both wasm tiers were rebuilt from the 1.8.42 release commit
(`parsanol-ts#197`), which also carries the rs#1209 engine doors
(`parseShapeBinaryUtf8`, `runtimeEnvelopeJson`, `sourceText`) feature-detected
by the runtime; `test/depth.test.ts`'s failure-injection lane now includes
`parseShapeBinaryUtf8`.

## Axis 1 — raw parse throughput (µs/byte)

All-4-document total, 447,801 B, interleaved A/B (`PargRuntime.parseShape`
vs `parser.parse`), 1.8.42 capture at load 234–241 (wall numbers are
load-skewed; the quiet-host 1.8.400 receipt is the raw-parse reference):

| engine (1.8.42 capture) | CPU p50 | CPU min | wall p50 | wall min |
|---|---:|---:|---:|---:|
| **parsanol 1.8.420** (`PargRuntime.parseShape`) | **0.0653 µs/B** (29,241 µs) | **0.0599** (26,816 µs) | 1.374 (615,046 µs) | 0.469 (210,052 µs) |
| web-tree-sitter 0.27.3 wasm (`parser.parse`) | 0.0712 µs/B (31,898 µs) | 0.0637 (28,545 µs) | 1.234 (552,538 µs) | 0.580 (259,767 µs) |
| ratio (parsanol ÷ tree-sitter) | **0.917×** | **0.941×** | — | — |

Per-document CPU p50 µs/B (reps): doc2 0.1035 (31), doc0 0.0549 (15), doc3
0.0661 (5), doc1 0.0652 (3); tree-sitter 0.0750, 0.0661, 0.0743, 0.0698.

## Axis 2 — artifact and grammar load

Warm repeated loads in one process (3 warmups + 31 reps), 1.8.42 capture
(load-skewed wall; CPU min/p50):

| lane | wall min | wall p50 | CPU min | CPU p50 |
|---|---:|---:|---:|---:|
| parsanol packed file (`PargRuntime.loadPacked`, `.pargc` 12,795 B) | 94.0 µs | 99.8 µs | 93 µs | 101 µs |
| parsanol packed bytes (`new PargRuntime(pargc)`) | 76.3 µs | 79.2 µs | 77 µs | 81 µs |
| parsanol JSON text (`new PargRuntime(json)`, 8,815 B) | 170.2 µs | 237.2 µs | 180 µs | 257 µs |
| web-tree-sitter `Language.load(path)` | 166.2 µs | 222.3 µs | 162 µs | 223 µs |
| web-tree-sitter `Language.load(bytes)` | 73.0 µs | 186.8 µs | 80 µs | 134 µs |
| parsanol `loadPacked` + first parse `{ }` | 143.1 µs | 151.2 µs | 143 µs | 156 µs |
| web-tree-sitter `Language.load(path)` + parser + first parse `{ }` | 155.5 µs | 220.3 µs | 168 µs | 262 µs |

`PargRuntime.pack` (JSON -> `.pargc`, 5 reps): wall min 462.0 µs, p50 475.6 µs.
Cold (fresh process, ready to parse, n=7): parsanol wall min 21.48 ms / p50
78.59 ms; web-tree-sitter min 54.73 ms / p50 387.45 ms (loaded host).

## Axis 3 — keystroke incremental (the point of this receipt)

Interleaved A/B per trace step (alternating order), 200 validity-preserving
edits on doc0 and doc3; the parsanol session arm is `session.edit(offset,
deleteLen, insert)` (edit + incremental re-parse, no shape render), the
tree-sitter arm is `Tree.edit` + `parser.parse(next, tree)`.

| incremental edit+parse p50 | parsanol session | web-tree-sitter 0.27.3 wasm | ratio (wall) |
|---|---:|---:|---:|
| doc0.json (13,290 B) | **wall 25.1 µs / CPU 26 µs** (wall min 9.8 / CPU min 10) | wall 73.2 µs / CPU 75 µs (min 33.2 / 34) | **0.34×** |
| doc3.json (151,823 B) | **wall 47.7 µs / CPU 54 µs** (wall min 35.5 / CPU min 36) | wall 216.3 µs / CPU 219 µs (min 173.4 / 175) | **0.22×** |

The box was wasm edit+parse p50 <= web-tree-sitter wasm (doc0 <= 39 µs,
doc3 <= 178 µs, the quiet-host web-tree-sitter numbers of the 1.8.390
receipt): the released session reads 25.1 µs / 26 µs CPU (doc0) and
47.7 µs / 54 µs CPU (doc3), under both the box and the same-session
tree-sitter wall p50 (73.2 / 216.3 µs, 2.9× / 4.5×; CPU 75 / 219 µs,
2.9× / 4.1×). Speedup vs a fresh `PargRuntime.parseShape` p50 CPU:
**30.8×** (doc0; fresh 802 µs) and **155.3×** (doc3; fresh 8,388 µs);
tree-sitter's own incremental speedup in the same capture: 11.4× / 46.9×.

Identity and session state (full 200-step trace per document):

| item | doc0 | doc3 |
|---|---:|---:|
| shaped trees equal to a fresh `parseShape` at every step | 200/200 | 200/200 |
| sampled PSW1 wires byte-identical to a fresh `parseShapeBinary` | 21/21 | 9/9 |
| fast-path splices (`stats().spliced_fastpath`) | 200/200 | 200/200 |
| `stats()` mode / reusable / cold | retained / true / false | retained / true / false |
| walker memo entries at trace end | 7,773 | 46,917 (max 65,536) |
| session memory (`stats().memory_bytes`) | 298,815 B | 3,196,503 B |
| session input length at trace end | 13,525 B | 152,102 B |

End-to-end keystroke-to-tree (`session.edit` + `session.parseShape`, the
full consumption step a consumer reads; disclosed separately because the
session box is edit+parse, while shape materialization is O(n)):

| step, p50 CPU | parsanol `edit + parseShape` | fresh `parseShape` | tree-sitter `edit+parse` (lazy Tree handle) |
|---|---:|---:|---:|
| doc0.json | 855 µs (wall 846.6 µs) | 802 µs | 75 µs |
| doc3.json | 8.85 ms (wall 126.3 ms, load-skewed) | 8.39 ms | 219 µs |

Shape materialization (adopt + normalize + PSW1 render + JS decode) costs
about a fresh parse's wire — 818 µs CPU p50 doc0, 8.62 ms doc3 — because
tree-sitter's `Tree` is a lazy handle over its nodes while parsanol's
`parseShape()` returns the materialized shape value tree. A lazy shape
handle or incremental wire splice is out of scope here; the engine receipt
(`parsanol-rs` `benchmarks/published/results/2026-12-31-wasm-incremental-session.md`)
carries the native keystroke-lane numbers.

## Verdict

- **Incremental edit+parse: lead** — parsanol session wall p50 **25.1 µs vs
  web-tree-sitter wasm 73.2 µs** (doc0, 0.34×) and **47.7 µs vs 216.3 µs**
  (doc3, 0.22×); CPU p50 26 vs 75 and 54 vs 219; both under the box
  (doc0 39 µs, doc3 178 µs) with margin. Identity 200/200 trees on both
  documents, sampled PSW1 wires byte-identical, fast-path splice on every
  step.
- **Named residual:** `parseShape()` is O(n) per call (855 µs / 8.85 ms CPU
  p50 on doc0/doc3, about the cost of a fresh parse's wire); a lazy shape
  handle or incremental wire splice is a follow-up. Entries with an
  ascii-state-match policy run the session on the artifact path
  (`stats().mode === "fallback"`, no incremental reuse).
- Wasm size: 4,849,881 B (1.8.410 4,339,741 B; +510,140 B for the retained
  keystroke lane machinery and the rs#1209 small-document doors carried by
  the 1.8.42 release).
- Pre-existing flake noted during verification (not introduced by this
  lane): `test/call-depth.test.ts` "allows an explicit larger budget without
  changing later default calls" intermittently hits the host wasm stack
  ceiling on `parseShapeWithCallDepth(nested(300), ..., 8192)` on both the
  1.8.41 released vendor and 1.8.42 (2/5 runs on each); the 256-level bound
  in `test/depth.test.ts` is stable.
