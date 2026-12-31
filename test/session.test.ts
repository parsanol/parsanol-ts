import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PargRuntime } from "../src/runtime.js";

const here = dirname(fileURLToPath(import.meta.url));
let root = here;
while (!existsSync(join(root, "package.json"))) root = dirname(root);

const artifactJson = readFileSync(
  join(root, "test", "fixtures", "constrain_json.json"),
  "utf8",
);
const vendor = createRequire(import.meta.url)(
  join(root, "vendor", "parsanol-wasm", "parsanol.cjs"),
);

function doc(name: string): string {
  return readFileSync(
    join(root, "benchmarks", "corpora", "json", `${name}.json`),
    "utf8",
  );
}

interface TraceEdit {
  pos: number;
  del: number;
  text: string;
}

function trace(name: string): TraceEdit[] {
  const parsed = JSON.parse(
    readFileSync(
      join(root, "benchmarks", "corpora", "traces", `${name}-trace.json`),
      "utf8",
    ),
  ) as { edits: TraceEdit[] };
  return parsed.edits;
}

function splice(text: string, edit: TraceEdit): string {
  return text.slice(0, edit.pos) + edit.text + text.slice(edit.pos + edit.del);
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
}

describe("incremental parse session (parsanol-rs#1208)", () => {
  it("exposes the engine session door", () => {
    assert.equal(PargRuntime.sessionAvailable(), true);
    assert.equal(typeof vendor.PargSessionJs, "function");
    const rt = new PargRuntime(artifactJson);
    const session = rt.openSession();
    try {
      assert.equal(typeof session.edit, "function");
      assert.equal(typeof session.parseShape, "function");
      assert.equal(typeof session.parseShapeBinary, "function");
      assert.equal(typeof session.stats, "function");
    } finally {
      session.dispose();
      rt.dispose();
    }
  });

  it("returns the same tree as a fresh parse across the doc0 trace (200 edits)", () => {
    const rt = new PargRuntime(artifactJson);
    const session = rt.openSession();
    try {
      let text = doc("doc0");
      session.edit(0, 0, text);
      assert.deepEqual(session.parseShape(), rt.parseShape(text));

      let freshWires = 0;
      for (const [step, edit] of trace("doc0").entries()) {
        const next = splice(text, edit);
        session.edit(edit.pos, edit.del, edit.text);
        const shape = session.parseShape();
        const fresh = rt.parseShape(next);
        assert.equal(
          JSON.stringify(shape),
          JSON.stringify(fresh),
          `step ${step}: session tree diverged from a fresh parse`,
        );
        const wire = session.parseShapeBinary();
        const freshWire = rt.artifact.parseShapeBinary(rt.entry, next) as Uint8Array;
        if (bytesEqual(wire, freshWire)) freshWires += 1;
        const stats = session.stats();
        assert.equal(stats.mode, "retained");
        assert.equal(stats.reusable, true);
        assert.equal(stats.cold, false);
        assert.equal(stats.input_len, Buffer.byteLength(next));
        text = next;
      }
      assert.equal(freshWires, 200, "PSW1 wire bytes diverged from a fresh parse");
      const final = session.stats();
      const spliced = (final.spliced_fastpath ?? 0)
        + (final.spliced_parses ?? 0)
        + (final.spliced_deep ?? 0);
      assert.ok(spliced > 100, `session spliced only ${spliced}/200 edits`);
    } finally {
      session.dispose();
      rt.dispose();
    }
  });

  it("returns the same tree as a fresh parse across the doc3 trace (200 edits)", () => {
    const rt = new PargRuntime(artifactJson);
    const session = rt.openSession();
    try {
      let text = doc("doc3");
      session.edit(0, 0, text);
      const seed = session.stats();
      assert.equal(seed.cold, true);
      assert.equal(seed.reusable, true);
      for (const [step, edit] of trace("doc3").entries()) {
        const next = splice(text, edit);
        session.edit(edit.pos, edit.del, edit.text);
        assert.equal(
          JSON.stringify(session.parseShape()),
          JSON.stringify(rt.parseShape(next)),
          `step ${step}: session tree diverged from a fresh parse`,
        );
        if (step % 10 === 0) {
          assert.ok(
            bytesEqual(
              session.parseShapeBinary(),
              rt.artifact.parseShapeBinary(rt.entry, next) as Uint8Array,
            ),
            `step ${step}: PSW1 wire diverged from a fresh parse`,
          );
        }
        text = next;
      }
      assert.equal(session.stats().cold, false);
      const final = session.stats();
      const spliced = (final.spliced_fastpath ?? 0)
        + (final.spliced_parses ?? 0)
        + (final.spliced_deep ?? 0);
      assert.ok(spliced > 100, `session spliced only ${spliced}/200 edits`);
    } finally {
      session.dispose();
      rt.dispose();
    }
  });

  it("keeps the spliced text across a failed edit and recovers on the next", () => {
    const rt = new PargRuntime(artifactJson);
    const session = rt.openSession();
    try {
      session.edit(0, 0, '{"a":1}');
      assert.throws(() => session.edit(6, 0, "x"), /Parse error/);
      assert.equal(session.stats().input_len, 8);
      assert.throws(() => session.parseShape(), /Parse error/);
      // Deleting the stray byte recovers through a cold parse.
      session.edit(6, 1, "");
      assert.deepEqual(session.parseShape(), rt.parseShape('{"a":1}'));
      // A span past the text is refused without changing the session.
      assert.throws(() => session.edit(99, 0, "x"), /out of range/);
      assert.equal(session.stats().input_len, 7);
      assert.deepEqual(session.parseShape(), rt.parseShape('{"a":1}'));
    } finally {
      session.dispose();
      rt.dispose();
    }
  });

  it("maps UTF-16 edit coordinates for non-ASCII text", () => {
    const rt = new PargRuntime(artifactJson);
    const session = rt.openSession();
    const emoji = rt.openSession();
    try {
      session.edit(0, 0, '{"é": "😀x", "b": [1, 2]}');
      // "😀" is at UTF-16 index 7, two units: replace it.
      session.edit(7, 2, "z");
      const afterEmoji = '{"é": "zx", "b": [1, 2]}';
      assert.deepEqual(session.parseShape(), rt.parseShape(afterEmoji));
      // "é" is one UTF-16 unit at index 2 (two UTF-8 bytes).
      session.edit(2, 1, "e");
      assert.deepEqual(
        session.parseShape(),
        rt.parseShape('{"e": "zx", "b": [1, 2]}'),
      );
      // A span inside the surrogate pair is refused and changes nothing.
      emoji.edit(0, 0, '"😀"');
      assert.throws(() => emoji.edit(2, 1, "x"), /out of range/);
      assert.deepEqual(emoji.parseShape(), rt.parseShape('"😀"'));
      emoji.edit(1, 2, "z");
      assert.deepEqual(emoji.parseShape(), rt.parseShape('"z"'));
    } finally {
      emoji.dispose();
      session.dispose();
      rt.dispose();
    }
  });

  it("opens a session on a packed artifact", () => {
    const rt = new PargRuntime(PargRuntime.pack(artifactJson));
    const session = rt.openSession();
    try {
      session.edit(0, 0, '{"a":1}');
      assert.deepEqual(session.parseShape(), rt.parseShape('{"a":1}'));
      session.edit(5, 0, "2");
      assert.deepEqual(session.parseShape(), rt.parseShape('{"a":21}'));
    } finally {
      session.dispose();
      rt.dispose();
    }
  });

  it("serves an entry grammar with state atoms in the retained session", () => {
    const stateAtoms = readFileSync(
      join(root, "test", "fixtures", "state_atoms.json"),
      "utf8",
    );
    const rt = new PargRuntime(stateAtoms);
    const session = rt.openSession();
    try {
      assert.equal(session.stats().mode, "retained");
      assert.equal(session.stats().reusable, true);
      session.edit(0, 0, "a");
      assert.deepEqual(session.parseShape(), rt.parseShape("a"));
      assert.throws(() => session.edit(0, 1, "b"));
      session.edit(0, 1, "a");
      assert.deepEqual(session.parseShape(), rt.parseShape("a"));
    } finally {
      session.dispose();
      rt.dispose();
    }
  });

  it("releases the native session idempotently", () => {
    const rt = new PargRuntime(artifactJson);
    const session = rt.openSession();
    session.edit(0, 0, "{}");
    session.dispose();
    session.dispose();
    assert.throws(() => session.edit(0, 0, "{}"), /disposed/);
    assert.throws(() => session.parseShape(), /disposed/);
    rt.dispose();
  });
});
