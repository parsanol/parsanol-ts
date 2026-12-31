# parsanol

The PARG artifact runtime for TypeScript: load a checksum-verified
`.parg` artifact, parse through the parsanol wasm engine, apply the
artifact's bindings, and materialize schema-driven models.

The engine is the vendored parsanol wasm build (`vendor/parsanol-wasm/`,
nodejs target) — **no grammar code lives here**; the baked artifact is
the contract.

## Releases

parsanol is one product on **four runtimes**: **rs** (crates.io +
release binaries), **ruby** (rubygems), **python** (PyPI, `parsanol`),
and **typescript** (npm, `parsanol` — this package, which ships the wasm
bindings). **Every engine update releases all four together**; a release
that ships some runtimes and not the rest is incomplete.

## Usage

```ts
import { PargRuntime } from "parsanol";

// PARG_ARTIFACT_DIR (or an explicit dir) holds the baked artifacts.
const rt = PargRuntime.load("iso", undefined, process.env.PARG_ARTIFACT_DIR);

const bound = rt.parseAndBind("ISO 5537:2025");   // bound capture map
const shape = rt.parseShape("ISO 5537:2025");     // parsanol-shape tree
const text = rt.renderString("ISO 5537:2025");    // F6 render
```

Construction throws unless the artifact's embedded checksum verifies.

### Canonical identity, the writer, and the normative text export

The engine owns the model surface — the RFC 8785 canonical form of a
value map, the reverse writer, and the normative grammar text — so no
runtime ports any of them:

```ts
rt.canonicalSha256(bound);        // the cross-runtime identity (RFC 8785 JCS)
rt.canonicalJson(bound);          // its canonical JSON text
rt.renderTemplates(bound, { identifier: "ISO {number}" });  // the writer (GetPut)
rt.exportText("abnf");            // the normative grammar document:
rt.exportText("ebnf");            //   RFC 5234 (+RFC 7405) or W3C XML EBNF;
                                  //   an unspellable construct errors naming itself
rt.export("xgrammar");            // constrained-decoding lowering ("xgrammar" | "llguidance")
rt.export("llguidance", true);    //   recovery=true lowers declared resync patterns
rt.generate("default", bound);    // graduated render-variant generation from a bound map
rt.schemaTypescript();            // generated TypeScript interfaces for the bound entries
```

`canonical*` sort keys by UTF-16 code unit and spell floats the
ECMAScript way (`-0.0` -> `0`) — the same sha every runtime reproduces.
`renderTemplates` refuses (never silently drops) a value with no
template or a template naming an absent field. `PargRuntime.canonicalAvailable()`,
`PargRuntime.exportAvailable()`, and `PargRuntime.generateAvailable()` check
whether the vendored engine carries each ABI; older engines refuse with an
explicit "predates" error. The free functions (`canonicalJson`, `exportText`,
`exportGrammar`, etc.) work without an artifact instance.

### Packed artifacts (format v2, engine >= 1.7.0)

The JSON artifact is the source of truth; the engine also carries the same
artifact as bytes. One digest over the file verifies it, the load decodes
only the small envelope, and an entry's grammar decodes at that entry's
first parse -- on the largest real artifact (364 KB) the load drops from
4.44 ms to 0.32 ms. Every read is the JSON load's.

```ts
import { PargRuntime } from "parsanol";
import { readFileSync } from "node:fs";

// Produce: the engine verifies the JSON artifact with its own JSON load,
// then packs it. Deterministic -- the same artifact, the same bytes.
const bytes = PargRuntime.pack(readFileSync("iso.json", "utf8"));

const rt = new PargRuntime(bytes);              // the digest over the bytes verifies it
rt.isPacked;                                    // true
rt.toBytes();                                   // the bytes it came from

// Or let the file decide: fromFile loads whichever format it is.
const fromFile = PargRuntime.fromFile("iso.pargc");            // or iso.json
const named = PargRuntime.loadPacked("iso", undefined, dir);  // <dir>/iso.pargc
```

- Only an artifact that passed the engine's JSON verification is ever
  packed, so a packed file's provenance is its JSON's: `sourceHash`,
  `compilerVersion`, `shape` and the canonical checksum read as before.
- `rt.envelope` on a packed load is the **small envelope** -- every member
  but the entries' grammar bodies. `rt.wholeEnvelope()` materializes the
  whole tree once.
- `PargRuntime.fromFile("<stem>.json")` prefers the `<stem>.pargc`
  beside it when it exists and is not older than the JSON (equal mtimes
  count -- the bake writes both at once). A stale sibling is skipped: a
  JSON re-baked without packing keeps loading as JSON, and so does a
  sibling that does not open with the packed magic. `fromURL` stays
  explicit: a browser has no file clock to compare against.
- `PargRuntime.packedAvailable()` says whether the vendored engine carries
  the packed ABI; an older engine keeps every JSON path.

The format, the C ABI and the measurement:
[parsanol-rs: docs/PACKED-ARTIFACTS.md](https://github.com/parsanol/parsanol-rs/blob/main/docs/PACKED-ARTIFACTS.md).

## Provenance

Every artifact embeds its provenance; the runtime exposes and verifies
it (parsanol-ts#5):

```ts
rt.sourceHash;                    // SHA-256 of the .parg source (bare hex)
rt.compilerVersion;               // the compiler that produced the artifact
rt.source;                        // the embedded .parg source text
rt.shape;                         // wire-format family, "parsanol-tree/v2"
rt.compiledFrom(currentSource);   // false = the artifact is stale
```

A stale artifact (`compiledFrom` false against the current grammar text)
means the source moved since compilation — recompile or fall back.
`shape` moves independently of `compilerVersion`: the same
`parsanol-tree/v2` artifact parses identically on every engine, forever;
a shape bump means a new engine family.

## Recovery (best-effort partial parses)

`parseShapeRecovering` never throws: on success it returns
`{ ok: true, shape }`; on failure it returns the "what did match"
answer alongside the failure —

```ts
const r = rt.parseShapeRecovering("ab 4");
// { ok: false,
//   error: { offset: 4, expected: [...] },
//   captures: { text: [{ value: "ab", offset: 0, ... }] },
//   consumed_upto: 4 }
```

- `captures` carries every capture observed before the failure
  (best-effort: it may include captures from branches that later
  failed — same semantics as the rs recovery journal).
- `consumed_upto` is the furthest position any successful match ended.

The strict `parseShape` contract is unchanged; recovery is the
editors-and-linters answer.

## Incremental parse sessions (parsanol-rs#1208)

`openSession()` opens an edit-aware parse session over the runtime's entry
(`PargRuntime.sessionAvailable()` reports whether the vendored engine
carries the door). The engine's retained walker session splices only the
edited region and keeps the untouched subtrees and memo entries across
edits; `parseShape()` returns the same tree a fresh `parseShape` of the
session's text returns.

```ts
const session = rt.openSession();
session.edit(0, 0, document);                  // seed: cold parse of the text
for (const edit of edits) {
  session.edit(edit.pos, edit.del, edit.text); // splice + incremental parse
  const shape = session.parseShape();          // same tree as rt.parseShape(text)
}
session.dispose();
```

- `edit(offset, deleteLen, insert)` replaces the UTF-16 span
  `[offset, offset + deleteLen)` of the session's text (JavaScript string
  indexes, the coordinates `String.prototype.slice` uses) and re-parses;
  the first edit — e.g. `edit(0, 0, document)` — is a cold parse. A
  syntax failure throws `Parse error: ...` and the next edit re-seeds
  from a cold parse.
- `parseShape()` / `parseShapeBinary()` return the session's tree in the
  same wires a fresh `parseShape` / `parseShapeBinary` of its text
  returns (byte-identical).
- `stats()` returns the engine's session counters (`hits`, `misses`,
  `kept_prefix`, `shifted_suffix`, `dropped`, `cold`, `compacted`,
  `reusable`, `memo_len`, `input_len`, `compactions`, `mode`).
- An entry grammar outside the bytecode VM (state atoms) still opens a
  session: every edit is a full parse through the artifact's own path
  (`stats().mode === "fallback"`).

## Structured parse diagnostics (engine >= 1.8.16)

`parseShapeDiagnostic` returns the machine-readable diagnostic every
runtime agrees on (rs#1010): `{ ok: true, shape }` on acceptance, or
`{ ok: false, diagnostic }` with `code`, `offset`, `line`, `column`,
`expected`, `rule_path`, `message` and `severity` on a syntax rejection.
Resource aborts still throw typed errors.

```ts
const got = rt.parseShapeDiagnostic("xy:?");
// { ok: false,
//   diagnostic: { code: "unexpected_token", offset: 3, line: 1, column: 4,
//                 expected: ["';'"], rule_path: ["main", "pair"], ... } }
```

## Schema version and state atoms

An artifact's explicit `schema_version` is validated at load (rs#1007):
absent or null is a legacy artifact; a present field must be
`MAJOR.MINOR.PATCH` with major 1. Anything else throws
`SchemaVersionError`.

Dynamic artifacts whose runtime state uses the portable state atoms
(`set`/`state`/`switch`, `push`/`pop`/`peek`/`shift`, `inc`/`dec`/`count`,
`copy`/`eq`) parse through the wasm engine like any other artifact.
Host-only artifacts (`host_only: true`, carrying `customs` — Ruby custom
atom bindings) still reject at the boundary with the Ruby-runtime
routing answer.

## Vendored engine freshness

`vendor/parsanol-wasm/BUILT_FROM` records the parsanol-rs commit the
wasm was built from; `scripts/check-wasm-freshness.sh` fails when
parsanol-rs has moved. Refresh with `npm run refresh-wasm`.

## Conformance

`PargRuntime` parses with the same wasm binary the Rust and Ruby
engines validate against, so artifact-level conformance is inherited:
any baked artifact that passes its embedded tests on the other engines
passes here identically. Run the runtime tests with
`PARG_ARTIFACT_DIR=<artifacts> npm test` (the artifact-gated case
skips when no artifacts dir is set).

## Benchmarks

`bench/bench.mjs` (`npm run bench`, with `PARG_ARTIFACT_DIR` set) measures
artifact load, parse+bind and render against baked artifacts.
`bench/wasm-headtohead.mjs` (`npm run bench:wasm`) is the same-host wasm
head-to-head against web-tree-sitter on the JSON corpus: raw parse, packed
artifact load and keystroke incremental step. Dated receipts and the corpus
live in [`benchmarks/`](benchmarks/README.md).

## Browser runtime

The browser entry ships the target=web wasm build inside this package
(`vendor/parsanol-web`, the same engine the other runtimes load) — the
`parsanol` package is the single npm package for the wasm tier
(`@parsanol/wasm` is retired). It fetches WASM relative to the generated web
module. The raw `PargArtifactJs` class is re-exported from `parsanol/browser`
for callers that need the wasm-bindgen surface directly.

```ts
import initialize, { PargRuntime, PargArtifactJs } from "parsanol/browser";
await initialize();
const parser = await PargRuntime.fromURL("/artifacts/example.json");
const shape = parser.parseShape("input");
```

To provide your own WASM location or bytes, pass them to `initialize`. A
synchronous constructor requires initialization first. Pass original artifact
and binding JSON text unchanged; parsing and reserializing checksum-bound
resources can change their numeric representations.

A Cloudflare Worker cannot fetch the WASM relative to the module. Import it as
a WASM module through the `parsanol/wasm` subpath (wrangler/esbuild resolve it
through the `exports` map) and pass the module to `initialize`:

```ts
import wasm from "parsanol/wasm";
import initialize, { PargRuntime } from "parsanol/browser";
await initialize(wasm);
const parser = new PargRuntime(artifactJson);
```

Build scripts can locate the same file with `require.resolve("parsanol/wasm")`.

The browser entry takes packed artifacts too: `new PargRuntime(bytes)`,
`PargRuntime.pack(json)` and a `fromURL` that loads whichever format the
response holds.

The browser entry has HTTP `fromURL` instead of Node filesystem helpers. Its
`compiledFrom(source)` uses asynchronous WebCrypto: `await` its result. The
Node entry retains its synchronous API. Browser-aware package resolution also
selects this entry; the explicit `/browser` import supplies its browser types.

`npm run test:browser` checks the packed package in real Chrome/Chromium,
including native parsing, compiler agreement, recovery, artifact verification,
and HTTP failures. Set `CHROME_BIN` to an existing browser if needed.
`npm run refresh-wasm-candidate -- --source <parsanol-rs> --bindgen <wasm-bindgen 0.2.130>
--target-dir <dir>` builds both vendored bindings (web + nodejs) from the
pinned parsanol-rs commit. The older `npm run refresh-web-wasm -- <version>`
pulled the same web build from the retired `@parsanol/wasm` npm package; it
still works for versions that package published. No Rust build or Node
polyfill runs in the browser.

Parser resource guards are distinct from syntax refusals. The WASM engine keeps
its 1000 rule-reference recursion budget and additionally limits simultaneous VM
atom calls to 1024, before the host call stack can throw and strand a borrow.
`RecursionLimitExceeded` and `CallDepthLimitExceeded` expose `category`, `depth`
and `maxDepth`. These budgets count engine calls, not parentheses in user input.
For an explicit per-invocation budget, call
`runtime.parseShapeWithCallDepth(input, compatibility, reporter, maxCallDepth)`.
It returns the same shape-or-refusal envelope as `parseShapeWithReporter` and
accepts only integer budgets in `1..8192`. Existing methods retain their default
budget; rule-reference and shape limits are independent. Both Node and browser
entries expose this method. The budget is the enforcement ceiling, not a depth
guarantee: recursion past the host stack surfaces as a host `RangeError` before
the budget is reached. Engine 1.5.22's frame diet roughly doubled the
achievable depth on the shipped wasm (depth 400 recurses in the standard
harness); the bound remains engine- and host-specific. A stack-exhausted call
can leave the artifact's ownership guard stuck — it still parses, but `free()`
may throw; drop the whole runtime in that case instead.

Binding shape JSON has a separate 512-container budget. `applyBindings` and
`applyBindingsArtifact` throw `ShapeDepthLimitExceeded` (`category: "shape_depth_limit"`,
`depth`, `maxDepth`) above that budget. The bounded bridge accepts parser-produced
depth-64 Amath shapes, which exceed serde JSON's implicit 127-container guard.

A resource abort leaves the artifact reusable and freeable. Generic VM/host errors
retain their original type; they are never relabeled as a depth error.

The 1024 budget does not always fit the host stack. A warm Node process, or a
parse started from deep in the JavaScript stack, can overflow the host stack
inside the WASM call and throw `RangeError`. Such a trap skips the WASM stack
cleanup, so that instance would fail every later call with "memory access out
of bounds". In Node, after a `RangeError` or `WebAssembly.RuntimeError` from a
native call, the runtime drops that engine instance and rebuilds every
`PargRuntime` artifact on a fresh one before its next call. The error is
rethrown unchanged. The browser entry does not re-instantiate yet.
