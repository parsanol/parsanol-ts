import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PargRuntime, compileSource, exportText, type TextFormat } from "../src/runtime.js";
import {
  exportText as exportTextWeb,
  initialize,
  PargRuntime as PargRuntimeWeb,
} from "parsanol/browser";

// The normative text export (parsanol-rs#902), the TypeScript tier: the
// ABNF/EBNF rendering is the engine's export, so this runtime reads back the
// Rust tier's own bytes instead of porting the renderer. The golden fixture
// and its pins are the Rust tier's (parsanol-rs
// parsanol/tests/parg_export_text.rs), verbatim: every runtime pins the same
// bytes.

// The compiled test runs from dist-test/test; walk up to the package root
// where the fixtures live.
const here = dirname(fileURLToPath(import.meta.url));
let root = here;
while (!existsSync(join(root, "package.json"))) root = dirname(root);

// Docs, classes, a fold, bounded and open repetitions, an optional, a
// choice, and a skip declaration.
const GOLDEN = readFileSync(join(root, "test", "fixtures", "golden_export.parg"), "utf8");
// The grammar whose positive lookahead no normative text can spell.
const LOOKAHEAD = readFileSync(join(root, "test", "fixtures", "export_text_lookahead.parg"), "utf8");

// The golden ABNF, checksum line blanked: the Rust tier's pin, byte-exact.
const GOLDEN_ABNF = `; normative ABNF export of a sealed PARG artifact.
; grammar: GoldenExport
; version: 2.3.1
CHECKSUM
; captures and bindings are schema data of the artifact, not part of this text.
; default entry: row
; entry row

; the skip declaration: trivia injected between tokens.
skip = ws
; word = lowercase letters and digits, at least two.
word = 2*( %x61-7a / %x30-39 )
; item = a word or a quoted span.
item = word / %x22 *%x20-21 %x22
; mode = the case-insensitive keyword, one of off/on.
mode = %i"on" / %i"off"
; row = items joined by commas, optionally followed by a bang.
row = item *( "," item ) [ "!" ] mode
; ws = whitespace between tokens.
ws = 1*( %x20 / %x9 )
`;

// The golden EBNF, checksum line blanked: the Rust tier's pin, byte-exact.
const GOLDEN_EBNF = `/* normative EBNF export of a sealed PARG artifact. */
/* grammar: GoldenExport */
/* version: 2.3.1 */
CHECKSUM
/* captures and bindings are schema data of the artifact, not part of this text. */
/* default entry: row */
/* entry row */

/* the skip declaration: trivia injected between tokens. */
skip ::= ws
/* word = lowercase letters and digits, at least two. */
word ::= ( [#x61-#x7a] | [#x30-#x39] ) ( [#x61-#x7a] | [#x30-#x39] ) ( [#x61-#x7a] | [#x30-#x39] )*
/* item = a word or a quoted span. */
item ::= word | [#x22] [#x20-#x21]* [#x22]
/* mode = the case-insensitive keyword, one of off/on. */
mode ::= ( "O" / "o" ) ( "N" / "n" ) | ( "O" / "o" ) ( "F" / "f" ) ( "F" / "f" )
/* row = items joined by commas, optionally followed by a bang. */
row ::= item ( "," item )* "!"? mode
/* ws = whitespace between tokens. */
ws ::= ( [#x20] | [#x9] )+
`;

// The checksum line is producer-pinned (it covers the compiler version), so
// the pins compare the text with it blanked -- the Rust tier's own law; the
// header test pins the line's presence separately.
function stripChecksum(text: string): string {
  const lines = text.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  const blanked = lines.map(line =>
    line.startsWith("; artifact checksum:") || line.startsWith("/* artifact checksum:")
      ? "CHECKSUM"
      : line,
  );
  return `${blanked.join("\n")}\n`;
}

function goldenEnvelope(): string {
  return JSON.stringify(compileSource(GOLDEN));
}

// The vendored engine 1.8.4 predates the `exportText` export: the pins wait
// for the engine ride instead of failing on its behalf, and what an engine
// that predates the door answers is pinned in its place.
const carries = PargRuntime.textExportAvailable();
const PREDATES = "the loaded engine predates the normative text export (parsanol-rs#902; newer than 1.8.4)";

describe("the normative text export", { skip: carries ? false : "the loaded engine predates the exportText door" }, () => {
  it("renders the pinned ABNF", () => {
    assert.equal(stripChecksum(exportText(goldenEnvelope(), "abnf")), GOLDEN_ABNF);
  });

  it("renders the pinned EBNF", () => {
    assert.equal(stripChecksum(exportText(goldenEnvelope(), "ebnf")), GOLDEN_EBNF);
  });

  it("pins the artifact checksum and identity in the header", () => {
    const envelope = goldenEnvelope();
    const checksum = (JSON.parse(envelope) as { checksum: string }).checksum;
    const abnf = exportText(envelope, "abnf");
    assert.ok(abnf.includes(`; artifact checksum: ${checksum}\n`));
    assert.ok(abnf.includes("; grammar: GoldenExport\n"));
    assert.ok(abnf.includes("; version: 2.3.1\n"));
    assert.ok(abnf.includes("; default entry: row\n"));
    assert.ok(abnf.includes("; entry row\n"));
    // The EBNF dialect carries the same facts in its own comments.
    assert.ok(exportText(envelope, "ebnf").includes(`/* artifact checksum: ${checksum} */`));
  });

  it("is the loaded runtime's own text, a packed load included", () => {
    const envelope = goldenEnvelope();
    const jsonLoad = new PargRuntime(envelope);
    const packedLoad = new PargRuntime(PargRuntime.pack(envelope));
    try {
      for (const format of ["abnf", "ebnf"] as const) {
        const rendered = exportText(envelope, format);
        assert.equal(jsonLoad.exportText(format), rendered);
        // The same artifact renders the same text twice.
        assert.equal(jsonLoad.exportText(format), rendered);
        assert.equal(packedLoad.exportText(format), rendered, "the packed load renders other text");
      }
    } finally {
      jsonLoad.dispose();
      packedLoad.dispose();
    }
  });

  it("refuses a construct no dialect spells, naming it", () => {
    const refusing = JSON.stringify(compileSource(LOOKAHEAD));
    assert.throws(() => exportText(refusing, "abnf"), /abnf text export: .*a positive lookahead \(&x\)/);
    assert.throws(() => exportText(refusing, "ebnf"), /ebnf text export: .*a positive lookahead \(&x\)/);
  });

  it("refuses an unknown format in the engine's words", () => {
    assert.throws(
      () => exportText(goldenEnvelope(), "gbnf" as TextFormat),
      /unknown text format "gbnf" \(supported: abnf, ebnf\)/,
    );
  });
});

describe("an engine that predates the door", { skip: carries ? "the loaded engine carries the exportText door" : false }, () => {
  it("says so, by name, from the free function and from a loaded runtime", () => {
    const saysItPredates = (error: unknown) => error instanceof Error && error.message === PREDATES;
    assert.throws(() => exportText(goldenEnvelope(), "abnf"), saysItPredates);
    const runtime = new PargRuntime(goldenEnvelope());
    try {
      assert.throws(() => runtime.exportText("abnf"), saysItPredates);
    } finally {
      runtime.dispose();
    }
  });
});

describe("the browser entry", async () => {
  await initialize(await WebAssembly.compile(readFileSync(createRequire(import.meta.url).resolve("parsanol/wasm"))));
  const carriesWeb = PargRuntimeWeb.textExportAvailable();

  it("carries the same door over the initialized web engine", { skip: carriesWeb ? false : "the web engine predates the exportText door" }, () => {
    const envelope = goldenEnvelope();
    assert.equal(stripChecksum(exportTextWeb(envelope, "abnf")), GOLDEN_ABNF);
    const runtime = new PargRuntimeWeb(envelope);
    try {
      assert.equal(stripChecksum(runtime.exportText("ebnf")), GOLDEN_EBNF);
    } finally {
      runtime.dispose();
    }
  });

  it("refuses an unknown format in the engine's words", { skip: carriesWeb ? false : "the web engine predates the exportText door" }, () => {
    assert.throws(
      () => exportTextWeb(goldenEnvelope(), "gbnf" as TextFormat),
      /unknown text format "gbnf"/,
    );
  });
});
