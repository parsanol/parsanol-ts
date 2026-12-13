import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PargRuntime, compileSource, exportGrammar, type ExportTarget } from "../src/runtime.js";
import {
  CONSTRAINED_EXPORT_ABI_MISSING,
  GENERATE_ABI_MISSING,
  PargRuntimeCore,
  exportAvailable,
  exportGrammarOf,
  exportOf,
  generateAvailable,
  generateOf,
  type RenderSegment,
  type WasmModule,
} from "../src/runtime-core.js";
import {
  exportGrammar as exportGrammarWeb,
  initialize,
  PargRuntime as PargRuntimeWeb,
} from "parsanol/browser";

// Three engine doors, the TypeScript tier: the constrained-decoding export
// (ruby#321, ruby#460), the render generation path (rs#459 slice 2), and
// the schema / semantics-hash reads. Each is the engine's own -- Rust is
// the authoritative lowering -- so this runtime reads it back instead of
// porting it. The recovery wrap and the recursion refusal follow the Rust
// tier's oracle (parsanol-rs parsanol/tests/fixtures/export_parity/
// synthetic.json); the byte-exact lowerings are pinned from the fixture.

// The compiled test runs from dist-test/test; walk up to the package root
// where the fixtures and the vendored engine live.
const here = dirname(fileURLToPath(import.meta.url));
let root = here;
while (!existsSync(join(root, "package.json"))) root = dirname(root);

// The engine's refusals cross as string-valued JsValues: this pins the exact
// wire, and an Error carrying the same message.
const engineSays = (expected: string) => (error: unknown) =>
  error === expected || (error instanceof Error && error.message === expected);
const saysItPredates = (message: string) => (error: unknown) =>
  error instanceof Error && error.message === message;

// The constrained-decoding fixture: the repetition spine of its single
// entry, lowered per target. XGrammar spells the bounded repetition
// natively; llguidance has no {m,n} and expands it mechanically.
const XGRAMMAR = `main_entry ::= ( ( ( ( ( ( [\\x61-\\x7a] | [\\x30-\\x39] ) )+ ) ) "=" ( ( ( ( ["] ( ( [ !] | [\\x23-\\x7e] ) )* ["] ) ) | ( ( [\\x30-\\x39]{2,4} ) ) ) ) ";"? ) )+
`;
const LLGUIDANCE = `start: main_entry
main_entry: ( ( ( ( ( ( [\\x61-\\x7a] | [\\x30-\\x39] ) )+ ) ) "=" ( ( ( ( ["] ( ( [ !] | [\\x23-\\x7e] ) )* ["] ) ) | ( ( [\\x30-\\x39] [\\x30-\\x39] [\\x30-\\x39]? [\\x30-\\x39]? ) ) ) ) ";"? ) )+
`;

function constrainedEnvelope(): string {
  const source = readFileSync(join(root, "test", "fixtures", "export_constrained.parg"), "utf8");
  return JSON.stringify(compileSource(source));
}

// `recovery` wraps the spine: a spine item is a body, optionally preceded by
// one junk span -- the declared resync pattern, lowered.
function withRecovery(lowered: string, prefix: string): string {
  const spine = lowered.slice(prefix.length, -1);
  return `${prefix}( ${spine} | ( [\\x00-\\x3b]+ ";" ) ( ${spine} )? )*\n`;
}

const RECURSIVE = `grammar Rec version "1.0.0" edition 2 {
  expr = "(" expr ")" / "x"
  entry main: expr
}
`;
const recursionRefusal = (dialect: string): string =>
  `${dialect}: recursive grammar: atom 1 re-enters while being lowered (inline EBNF cannot carry recursive rules)`;

describe("the constrained-decoding export", () => {
  it("is carried by the vendored engine", () => {
    assert.ok(PargRuntime.exportAvailable());
  });

  it("lowers to the pinned XGrammar EBNF: one `name ::= body` rule", () => {
    const runtime = new PargRuntime(constrainedEnvelope());
    try {
      const lowered = runtime.export("xgrammar");
      assert.equal(lowered, XGRAMMAR);
      assert.ok(lowered.startsWith("main_entry ::= "));
      assert.ok(lowered.includes(`[\\x30-\\x39]{2,4}`));
    } finally {
      runtime.dispose();
    }
  });

  it("lowers to the pinned llguidance Lark behind the `start:` prologue", () => {
    const runtime = new PargRuntime(constrainedEnvelope());
    try {
      const lowered = runtime.export("llguidance");
      assert.equal(lowered, LLGUIDANCE);
      assert.ok(lowered.startsWith("start: main_entry\n"));
      assert.ok(lowered.includes("\nmain_entry: "));
      assert.ok(lowered.includes(`[\\x30-\\x39] [\\x30-\\x39] [\\x30-\\x39]? [\\x30-\\x39]?`));
    } finally {
      runtime.dispose();
    }
  });

  it("takes the plain grammar by default and wraps the resync into the spine on recovery", () => {
    const runtime = new PargRuntime(constrainedEnvelope());
    try {
      assert.equal(runtime.export("xgrammar", false), XGRAMMAR);
      assert.equal(runtime.export("llguidance", false), LLGUIDANCE);
      assert.equal(runtime.export("xgrammar", true), withRecovery(XGRAMMAR, "main_entry ::= "));
      assert.equal(runtime.export("llguidance", true), withRecovery(LLGUIDANCE, "start: main_entry\nmain_entry: "));
    } finally {
      runtime.dispose();
    }
  });

  it("is a pure function of the envelope: every load and the free function lower the same text", () => {
    const envelope = constrainedEnvelope();
    const jsonLoad = new PargRuntime(envelope);
    const packedLoad = new PargRuntime(PargRuntime.pack(envelope));
    try {
      for (const target of ["xgrammar", "llguidance"] as const) {
        for (const recovery of [false, true]) {
          const lowered = exportGrammar(envelope, target, recovery);
          assert.equal(jsonLoad.export(target, recovery), lowered);
          assert.equal(packedLoad.export(target, recovery), lowered, "the packed load lowers other text");
        }
        // the free function's own default is the plain grammar
        assert.equal(exportGrammar(envelope, target), exportGrammar(envelope, target, false));
      }
    } finally {
      jsonLoad.dispose();
      packedLoad.dispose();
    }
  });

  it("refuses a recursive grammar, naming the construct on both targets", () => {
    // An inline EBNF unfold of a recursive rule is infinite in principle:
    // the rejection is by design.
    const recursive = JSON.stringify(compileSource(RECURSIVE));
    const runtime = new PargRuntime(recursive);
    try {
      const dialects = [["xgrammar", "xgrammar export"], ["llguidance", "llguidance export"]] as const;
      for (const [target, dialect] of dialects) {
        const refusal = engineSays(recursionRefusal(dialect));
        assert.throws(() => runtime.export(target), refusal);
        assert.throws(() => runtime.export(target, true), refusal);
        assert.throws(() => exportGrammar(recursive, target), refusal);
      }
    } finally {
      runtime.dispose();
    }
  });

  it("refuses an unknown target in the engine's words", () => {
    assert.throws(
      () => exportGrammar(constrainedEnvelope(), "gbnf" as ExportTarget),
      engineSays('unknown export target "gbnf" (supported: xgrammar, llguidance)'),
    );
  });

  it("lowers every entry on XGrammar, and needs a default entry for the llguidance start rule", () => {
    const noDefault = JSON.stringify(compileSource(`grammar Two version "1.0.0" edition 2 {
  a = "aa"
  b = "bb"
  entry a: a
  entry b: b
}
`));
    const runtime = new PargRuntime(noDefault);
    try {
      assert.equal(runtime.defaultEntry, null);
      assert.equal(runtime.export("xgrammar"), 'a_entry ::= "aa"\nb_entry ::= "bb"\n');
      assert.throws(() => runtime.export("llguidance"), engineSays('key not found: "default_entry"'));
    } finally {
      runtime.dispose();
    }
  });
});

// An engine that predates the doors: the vendored artifact handle behind a
// class whose prototype carries neither method -- the shape wasm-bindgen
// gives an older build. No artifact of the real engine is touched.
function predatingModule(): WasmModule {
  const engine = createRequire(import.meta.url)(
    join(root, "vendor", "parsanol-wasm", "parsanol.cjs"),
  ) as WasmModule;
  const Real = engine.PargArtifactJs;
  class Predating {
    constructor(artifactJson: string) {
      return new Real(artifactJson);
    }
  }
  return { ...engine, PargArtifactJs: Predating };
}

function predatingRuntime(envelope: string): PargRuntimeCore {
  const module = predatingModule();
  return new PargRuntimeCore(envelope, undefined, () => module);
}

describe("an engine that predates the doors", () => {
  it("is answered before any artifact is built", () => {
    const module = predatingModule();
    assert.equal(exportAvailable(module), false);
    assert.equal(generateAvailable(module), false);
    assert.throws(() => exportOf(module), saysItPredates(CONSTRAINED_EXPORT_ABI_MISSING));
    assert.throws(() => exportGrammarOf(module), saysItPredates(CONSTRAINED_EXPORT_ABI_MISSING));
    assert.throws(() => generateOf(module), saysItPredates(GENERATE_ABI_MISSING));
  });

  it("refuses from a loaded runtime, each door by name, while its older doors still answer", () => {
    const runtime = predatingRuntime(constrainedEnvelope());
    try {
      assert.throws(() => runtime.export("xgrammar"), saysItPredates(CONSTRAINED_EXPORT_ABI_MISSING));
      assert.throws(() => runtime.generate("default", {}), saysItPredates(GENERATE_ABI_MISSING));
      assert.ok(runtime.parseShape("a=12;"));
      assert.equal(typeof runtime.schemaTypescript(), "string");
    } finally {
      runtime.dispose();
    }
  });
});

// The render generation fixture. The Rust frontend recognizes a `render`
// block and skips it, so no artifact it compiles carries a render spec: the
// fixture stamps one the way the Ruby compiler bakes it -- the envelope's
// `render` map -- and reseals the envelope under the compiler's canonical
// checksum (runtime.test.ts's construction). A render spec is envelope
// semantics, so the semantics hash is stamped over it too (ruby#377).
const GREETING = `grammar Greeting version "1.0.0" edition 2 {
  word = 1*( %x61-7A )
  greeting = "hello " [ ( word ) as stage ":" ] ( word ) as name
  entry main: greeting

  bindings greeting {
    stage -> stage (string)
    name  -> name (string)
  }
}
`;

const RENDER: Record<string, RenderSegment[]> = {
  default: [{ type: "field", field: "name" }],
  greet: [
    { type: "literal", text: "hello " },
    { type: "cond", field: "stage", then: [{ type: "field", field: "stage" }, { type: "literal", text: ":" }] },
    { type: "field", field: "name" },
  ],
  loud: [
    { type: "literal", text: "HELLO " },
    { type: "field", field: "name" },
    { type: "literal", text: "!" },
  ],
};

// The compiler's canonical form -- recursively key-sorted, JSON.stringify
// escaping -- over the keys the engine's own stamps leave out.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(Object.keys(record).sort().map(key => [key, canonical(record[key])]));
  }
  return value;
}

function stamp(envelope: Record<string, unknown>, excluded: string[], key: string): void {
  const payload = Object.fromEntries(Object.entries(envelope).filter(([name]) => !excluded.includes(name)));
  envelope[key] = `sha256:${createHash("sha256").update(JSON.stringify(canonical(payload))).digest("hex")}`;
}

function sealed(envelope: Record<string, unknown>): string {
  stamp(envelope, ["checksum", "byte_checksum", "compiler_version", "unicode_tables", "semantics_hash", "validated", "model_bindings"], "semantics_hash");
  stamp(envelope, ["checksum", "byte_checksum"], "checksum");
  return JSON.stringify(envelope);
}

function greetingEnvelope(): string {
  return sealed({ ...compileSource(GREETING), render: RENDER });
}

function boundOf(runtime: PargRuntime, input: string): Record<string, unknown> {
  const bound = runtime.parseAndBind(input);
  assert.notEqual(bound, null, `${input} parses and binds`);
  return bound as Record<string, unknown>;
}

describe("the render generation path", () => {
  it("is carried by the vendored engine", () => {
    assert.ok(PargRuntime.generateAvailable());
  });

  it("emits the pinned text of every declared variant", () => {
    const runtime = new PargRuntime(greetingEnvelope());
    try {
      const staged = boundOf(runtime, "hello core:main");
      assert.deepEqual(staged, { stage: "core", name: "main" });
      assert.equal(runtime.generate("default", staged), "main");
      assert.equal(runtime.generate("greet", staged), "hello core:main");
      assert.equal(runtime.generate("loud", staged), "HELLO main!");
      // An absent field emits nothing, and its cond segment is skipped.
      const bare = boundOf(runtime, "hello main");
      assert.deepEqual(bare, { name: "main" });
      assert.equal(runtime.generate("greet", bare), "hello main");
    } finally {
      runtime.dispose();
    }
  });

  it("emits nothing for a field whose value is not a string, a number or a boolean", () => {
    const runtime = new PargRuntime(greetingEnvelope());
    try {
      assert.equal(runtime.generate("greet", { stage: 7, name: 1.5 }), "hello 7:1.5");
      assert.equal(runtime.generate("greet", { stage: true, name: false }), "hello true:false");
      // An object or an array is present (its cond segment runs) but spells nothing.
      assert.equal(runtime.generate("greet", { stage: ["core"], name: { word: "main" } }), "hello :");
      assert.equal(runtime.generate("greet", { stage: null, name: null }), "hello ");
    } finally {
      runtime.dispose();
    }
  });

  it("agrees with the generic interpreter of the same spec", () => {
    const runtime = new PargRuntime(greetingEnvelope());
    try {
      for (const input of ["hello core:main", "hello main"]) {
        const bound = boundOf(runtime, input);
        for (const variant of Object.keys(RENDER)) {
          assert.equal(runtime.generate(variant, bound), runtime.render(bound, variant), `${variant} of ${input}`);
        }
      }
    } finally {
      runtime.dispose();
    }
  });

  it("round-trips: the generated text re-parses to the same bound map", () => {
    const runtime = new PargRuntime(greetingEnvelope());
    try {
      for (const input of ["hello core:main", "hello main"]) {
        const bound = boundOf(runtime, input);
        assert.deepEqual(runtime.parseAndBind(runtime.generate("greet", bound)), bound, input);
      }
    } finally {
      runtime.dispose();
    }
  });

  it("is the loaded runtime's own text, a packed load included", () => {
    const envelope = greetingEnvelope();
    const jsonLoad = new PargRuntime(envelope);
    const packedLoad = new PargRuntime(PargRuntime.pack(envelope));
    try {
      const bound = boundOf(jsonLoad, "hello core:main");
      for (const variant of Object.keys(RENDER)) {
        assert.equal(packedLoad.generate(variant, bound), jsonLoad.generate(variant, bound), variant);
        // the bound map's own key order does not matter
        assert.equal(jsonLoad.generate(variant, { name: bound["name"], stage: bound["stage"] }), jsonLoad.generate(variant, bound), variant);
      }
    } finally {
      jsonLoad.dispose();
      packedLoad.dispose();
    }
  });

  it("refuses a variant the artifact does not declare, naming it", () => {
    const runtime = new PargRuntime(greetingEnvelope());
    const unstamped = new PargRuntime(JSON.stringify(compileSource(GREETING)));
    try {
      assert.throws(() => runtime.generate("nope", {}), engineSays('render variant "nope" not declared'));
      // the frontend compiles no render section: an unstamped artifact has none
      assert.throws(() => unstamped.generate("greet", {}), engineSays('render variant "greet" not declared'));
    } finally {
      runtime.dispose();
      unstamped.dispose();
    }
  });
});

// The schema doors. `schema` and `semanticsHash` were already surfaced, as
// properties read once at construction, so their contract is pinned here
// rather than wrapped a second time; `schemaTypescript` is the new door.
const HEADER = "// Generated by parsanol pg schema --ts — binding-requirements types.\n";

const INI = readFileSync(join(root, "test", "fixtures", "ini.parg"), "utf8");
const INI_TYPESCRIPT = `${HEADER}
export interface Main {
  name: string;
  key: string;
  value: string;
}
`;

// Every type and card the TypeScript emission spells: a collection leaf, a
// snake_case path, an integer, a boolean and two optionals.
const TYPED = `grammar Record version "1.0.0" edition 2 {
  digits = 1*( %x30-39 )
  flag = "true" / "false"
  word = 1*( %x61-7A / %x5F )
  field = ( word ) as publisher_name "/" ( word ) as title ":" ( digits ) as year [ "-" ( flag ) as enabled ] [ "#" ( digits ) as note ] ";"
  record = 1*( field )
  entry main: record

  bindings record {
    title          -> items[].title (string, 1*)
    publisher_name -> items[].publisher_name (string, 1*)
    year           -> items[].year (integer, 1*)
    enabled        -> items[].enabled (boolean, 0..1)
    note           -> items[].note (integer, 0..1)
  }
}
`;
const TYPED_TYPESCRIPT = `${HEADER}
export interface Main {
  title: string[];
  publisherName: string[];
  year: number[];
  enabled: boolean | null;
  note: number | null;
}
`;

describe("the binding-requirements schema", () => {
  it("is the engine's own schema, one record per entry", () => {
    const runtime = new PargRuntime(JSON.stringify(compileSource(INI)));
    try {
      assert.deepEqual(runtime.schema, JSON.parse(runtime.artifact.schema()));
      const main = runtime.schema["main"];
      assert.equal(main.root, "ini");
      assert.deepEqual(main.fields, {
        "sections[].name": { type: "string", card: "1" },
        "settings[].key": { type: "string", card: "1" },
        "settings[].value": { type: "string", card: "1" },
      });
      // the example tests are the schema's examples
      assert.deepEqual(main.examples[0], {
        input: "[core]\nname = x\n[extra]\ndebug = true\n",
        captures: {
          sections: [{ name: "core" }, { name: "extra" }],
          settings: [{ key: "name", value: "x" }, { key: "debug", value: "true" }],
        },
      });
    } finally {
      runtime.dispose();
    }
  });

  it("is TypeScript source: every declared field is a property, typed by its type and card", () => {
    const runtime = new PargRuntime(JSON.stringify(compileSource(TYPED)));
    try {
      // the declared bindings are real: the artifact binds through them
      assert.deepEqual(runtime.parseAndBind("iso/std:2024-true#7;"), {
        items: [{ title: "std", publisher_name: "iso", year: 2024, enabled: true, note: 7 }],
      });
      assert.equal(runtime.schemaTypescript(), TYPED_TYPESCRIPT);
      // one property per declared field, in declaration order: the leaf of
      // its path, snake_case folded to camelCase
      const fold = (name: string): string => name.toLowerCase().replaceAll("_", "");
      assert.deepEqual(
        runtime.schemaTypescript().split("\n").filter(line => line.startsWith("  ")).map(line => fold(line.trim().split(":")[0] ?? "")),
        Object.keys(runtime.schema["main"].fields).map(path => fold(path.split("].").pop() ?? path)),
      );
    } finally {
      runtime.dispose();
    }
  });

  it("names one interface per entry", () => {
    const runtime = new PargRuntime(JSON.stringify(compileSource(`grammar Two version "1.0.0" edition 2 {
  a = "aa"
  b = "bb"
  entry a: a
  entry b: b
}
`)));
    try {
      assert.equal(runtime.schemaTypescript(), `${HEADER}
export interface A {
}

export interface B {
}
`);
    } finally {
      runtime.dispose();
    }
  });

  it("is the same text from a packed load, and from every read", () => {
    const envelope = JSON.stringify(compileSource(INI));
    const jsonLoad = new PargRuntime(envelope);
    const packedLoad = new PargRuntime(PargRuntime.pack(envelope));
    try {
      assert.equal(jsonLoad.schemaTypescript(), INI_TYPESCRIPT);
      assert.equal(packedLoad.schemaTypescript(), INI_TYPESCRIPT);
      assert.deepEqual(packedLoad.schema, jsonLoad.schema);
    } finally {
      jsonLoad.dispose();
      packedLoad.dispose();
    }
  });
});

describe("the semantics hash", () => {
  it("is the engine's own answer for the loaded artifact", () => {
    const runtime = new PargRuntime(JSON.stringify(compileSource(INI)));
    try {
      assert.equal(runtime.semanticsHash, runtime.artifact.semanticsHash());
      assert.equal(runtime.semanticsHash, runtime.envelope["semantics_hash"]);
      assert.match(runtime.semanticsHash as string, /^sha256:[0-9a-f]{64}$/);
    } finally {
      runtime.dispose();
    }
  });

  it("is stable: every load of the artifact, and a recompile of its source, read the same hash", () => {
    const envelope = JSON.stringify(compileSource(INI));
    const first = new PargRuntime(envelope);
    const again = new PargRuntime(envelope);
    const packedLoad = new PargRuntime(PargRuntime.pack(envelope));
    const recompiled = new PargRuntime(JSON.stringify(compileSource(INI)));
    const other = new PargRuntime(JSON.stringify(compileSource(TYPED)));
    try {
      for (const runtime of [again, packedLoad, recompiled]) {
        assert.equal(runtime.semanticsHash, first.semanticsHash);
      }
      // another grammar is another identity
      assert.notEqual(other.semanticsHash, first.semanticsHash);
    } finally {
      first.dispose();
      again.dispose();
      packedLoad.dispose();
      recompiled.dispose();
      other.dispose();
    }
  });

  it("is null on an artifact baked before the field existed", () => {
    const envelope = compileSource(INI);
    delete envelope.semantics_hash;
    stamp(envelope, ["checksum", "byte_checksum"], "checksum");
    const runtime = new PargRuntime(JSON.stringify(envelope));
    try {
      assert.equal(runtime.artifact.semanticsHash(), undefined);
      assert.equal(runtime.semanticsHash, null);
    } finally {
      runtime.dispose();
    }
  });
});

describe("the browser entry", async () => {
  await initialize(await WebAssembly.compile(readFileSync(createRequire(import.meta.url).resolve("parsanol/wasm"))));

  it("carries the three doors over the initialized web engine", () => {
    assert.ok(PargRuntimeWeb.exportAvailable());
    assert.ok(PargRuntimeWeb.generateAvailable());
    assert.equal(exportGrammarWeb(constrainedEnvelope(), "xgrammar"), XGRAMMAR);
    const constrained = new PargRuntimeWeb(constrainedEnvelope());
    const greeting = new PargRuntimeWeb(greetingEnvelope());
    try {
      assert.equal(constrained.export("llguidance"), LLGUIDANCE);
      assert.equal(greeting.generate("greet", { stage: "core", name: "main" }), "hello core:main");
      assert.equal(greeting.schemaTypescript(), `${HEADER}
export interface Main {
  stage: string;
  name: string;
}
`);
    } finally {
      constrained.dispose();
      greeting.dispose();
    }
  });

  it("refuses in the engine's words over the web engine too", () => {
    const recursive = JSON.stringify(compileSource(RECURSIVE));
    assert.throws(
      () => exportGrammarWeb(recursive, "llguidance"),
      engineSays(recursionRefusal("llguidance export")),
    );
    assert.throws(
      () => exportGrammarWeb(constrainedEnvelope(), "gbnf" as ExportTarget),
      engineSays('unknown export target "gbnf" (supported: xgrammar, llguidance)'),
    );
  });
});
