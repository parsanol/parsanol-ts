import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PargRuntime } from "../src/runtime.js";
import { decodeShapeBinary } from "../src/shape-binary.js";

const here = dirname(fileURLToPath(import.meta.url));
let root = here;
while (!existsSync(join(root, "package.json"))) root = dirname(root);

const artifactJson = readFileSync(
  join(root, "test", "fixtures", "constrain_json.json"),
  "utf8",
);
// The real vendored engine is the JSON-shape oracle (its parseShape JSON
// wire is byte-identical before and after parsanol-rs#1189).
const vendor = createRequire(import.meta.url)(
  join(root, "vendor", "parsanol-wasm", "parsanol.cjs"),
);

// The corpus PSW1 wires were emitted by `parseShapeBinary` from the
// parsanol-rs#1189 wasm build (engine crate 1.8.39 on parsanol-rs#1194
// commit 1a10840; wasm 4,359,913 B sha256
// 0770b13ee55cedecc5e2e4c51954d2e83b24d96a4ee5a4543222d5792760ada8) for
// artifact test/fixtures/constrain_json.json entry `main` over
// benchmarks/corpora/json/docN.json. The sha256 pins each wire's bytes.
const CORPUS = [
  {
    name: "doc0",
    bytes: 11843,
    sha256: "704ae97b39e9ac032a7b0b7a55aec20420c1e2113d9a5e04ef2e5a6a19c8330b",
  },
  {
    name: "doc1",
    bytes: 249717,
    sha256: "4135d646a55af3d9183d60b51b5983e5d4fda4f10076707706695b2731aacc47",
  },
  {
    name: "doc2",
    bytes: 1596,
    sha256: "b1a85a8866267e53291c6c10c67386b1d171e2d48eb8da2e13179b5bf39175d4",
  },
  {
    name: "doc3",
    bytes: 132716,
    sha256: "55434111948b23e6390918d7a9b50bf7b5513c2cdb25c4d3bde6750fcc8443bb",
  },
];

function corpusInput(name: string): string {
  return readFileSync(
    join(root, "benchmarks", "corpora", "json", `${name}.json`),
    "utf8",
  );
}

function corpusWire(name: string): Uint8Array {
  return new Uint8Array(
    readFileSync(join(root, "test", "fixtures", "psw1", `${name}.psw1`)),
  );
}

function uvarint(value: bigint): number[] {
  const out: number[] = [];
  let rest = value;
  while (rest >= 0x80n) {
    out.push(Number(rest & 0x7fn) | 0x80);
    rest >>= 7n;
  }
  out.push(Number(rest));
  return out;
}

function zigzag(value: bigint): bigint {
  return (value << 1n) ^ (value >> 63n);
}

function f64(value: number): number[] {
  const bytes = new Uint8Array(8);
  new DataView(bytes.buffer).setFloat64(0, value, true);
  return Array.from(bytes);
}

function psw1(parts: {
  keys?: string[];
  strings?: string[];
  shapes?: number[][];
  value: number[];
}): Uint8Array {
  const out: number[] = [0x50, 0x53, 0x57, 0x31];
  const encoder = new TextEncoder();
  const table = (entries: string[]): void => {
    out.push(...uvarint(BigInt(entries.length)));
    for (const entry of entries) {
      const bytes = encoder.encode(entry);
      out.push(...uvarint(BigInt(bytes.length)), ...bytes);
    }
  };
  table(parts.keys ?? []);
  table(parts.strings ?? []);
  const shapes = parts.shapes ?? [];
  out.push(...uvarint(BigInt(shapes.length)));
  for (const shape of shapes) {
    out.push(...uvarint(BigInt(shape.length)));
    for (const key of shape) out.push(...uvarint(BigInt(key)));
  }
  out.push(...parts.value);
  return Uint8Array.from(out);
}

describe("PSW1 shape wire decoder", () => {
  it("decodes every corpus PSW1 wire to the JSON engine's shape tree", () => {
    const raw = new vendor.PargArtifactJs(artifactJson);
    for (const { name, bytes, sha256 } of CORPUS) {
      const wire = corpusWire(name);
      assert.equal(wire.length, bytes, `${name}: fixture length drifted`);
      assert.equal(
        createHash("sha256").update(wire).digest("hex"),
        sha256,
        `${name}: fixture bytes drifted`,
      );
      const expected = JSON.parse(raw.parseShape("main", corpusInput(name)));
      const decoded = decodeShapeBinary(wire);
      assert.deepEqual(decoded, expected, `${name}: decoded shape diverges`);
      assert.equal(
        JSON.stringify(decoded),
        JSON.stringify(expected),
        `${name}: object key order diverges from the JSON wire`,
      );
    }
  });

  it("decodes every value tag and preserves shape key order", () => {
    const value = [
      0x07, ...uvarint(11n),
      // null, false, true
      0x00, 0x01, 0x02,
      // 0, -1 (zigzag), 42 (zigzag)
      0x03, 0x00,
      0x03, 0x01,
      0x03, 0x54,
      // 1.5 and -0.0 (f64 little-endian)
      0x05, ...f64(1.5),
      0x05, ...f64(-0.0),
      // string table index 0
      0x06, 0x00,
      // object shape 0 = [a, b]: {a: 1, b: "x"} (b is string index 1)
      0x08, 0x00, 0x03, 0x02, 0x06, 0x01,
      // [300]
      0x07, 0x01, 0x04, ...uvarint(300n),
    ];
    const decoded = decodeShapeBinary(
      psw1({
        keys: ["a", "b"],
        strings: ["héllo", "x"],
        shapes: [[0, 1]],
        value,
      }),
    ) as unknown[];
    assert.equal(decoded.length, 11);
    assert.equal(decoded[0], null);
    assert.equal(decoded[1], false);
    assert.equal(decoded[2], true);
    assert.equal(decoded[3], 0);
    assert.equal(decoded[4], -1);
    assert.equal(decoded[5], 42);
    assert.equal(decoded[6], 1.5);
    assert.equal(Object.is(decoded[7], -0.0), true);
    assert.equal(decoded[8], "héllo");
    assert.deepEqual(decoded[9], { a: 1, b: "x" });
    assert.deepEqual(Object.keys(decoded[9] as object), ["a", "b"]);
    assert.deepEqual(decoded[10], [300]);
  });

  it("decodes 64-bit integer tags through the BigInt path", () => {
    const i64Min = -(1n << 63n);
    const i64Max = (1n << 63n) - 1n;
    const u64Max = (1n << 64n) - 1n;
    const decoded = decodeShapeBinary(
      psw1({
        value: [
          0x07, ...uvarint(3n),
          0x03, ...uvarint(zigzag(i64Min)),
          0x03, ...uvarint(zigzag(i64Max)),
          0x04, ...uvarint(u64Max),
        ],
      }),
    ) as number[];
    assert.equal(decoded[0], Number(i64Min));
    assert.equal(decoded[1], Number(i64Max));
    assert.equal(decoded[2], Number(u64Max));
    assert.equal(decoded[0], JSON.parse(i64Min.toString()));
    assert.equal(decoded[1], JSON.parse(i64Max.toString()));
    assert.equal(decoded[2], JSON.parse(u64Max.toString()));
  });

  it("keeps an own __proto__ key when a shape names it", () => {
    const decoded = decodeShapeBinary(
      psw1({
        keys: ["__proto__", "safe"],
        shapes: [[0, 1]],
        value: [0x08, 0x00, 0x03, 0x02, 0x03, 0x04],
      }),
    ) as Record<string, unknown>;
    assert.equal(Object.getPrototypeOf(decoded), Object.prototype);
    assert.equal(Object.prototype.hasOwnProperty.call(decoded, "__proto__"), true);
    assert.deepEqual(Object.keys(decoded), ["__proto__", "safe"]);
    assert.equal(decoded["__proto__"], 1);
    assert.equal(decoded["safe"], 2);
  });

  it("refuses malformed wires instead of hanging or crashing", () => {
    assert.throws(() => decodeShapeBinary(new Uint8Array([0x50, 0x53, 0x57])), /PSW1/);
    assert.throws(
      () => decodeShapeBinary(Uint8Array.from([0x50, 0x53, 0x57, 0x58, 0x00])),
      /not a PSW1 wire/,
    );
    assert.throws(
      () => decodeShapeBinary(psw1({ value: [0x06] })),
      /truncated PSW1 wire/,
    );
    assert.throws(
      () => decodeShapeBinary(psw1({ value: [0x07, 0x01] })),
      /array length exceeds the wire/,
    );
    assert.throws(
      () => decodeShapeBinary(psw1({ value: [0x00, 0x00] })),
      /trailing bytes/,
    );
    assert.throws(
      () => decodeShapeBinary(psw1({ value: [0x09] })),
      /unknown PSW1 value tag/,
    );
    assert.throws(
      () => decodeShapeBinary(psw1({ value: [0x06, 0x00] })),
      /string index out of range/,
    );
    assert.throws(
      () =>
        decodeShapeBinary(
          psw1({ keys: ["a"], shapes: [[1]], value: [0x08, 0x00, 0x00] }),
        ),
      /shape key out of range/,
    );
    assert.throws(
      () => decodeShapeBinary(psw1({ value: [0x08, 0x00] })),
      /shape index out of range/,
    );
    let nested: number[] = [0x00];
    for (let index = 0; index <= 1000; index++) {
      nested = [0x07, 0x01, ...nested];
    }
    assert.throws(() => decodeShapeBinary(psw1({ value: nested })), /nesting too deep/);
  });
});

describe("PargRuntime PSW1 shape lane", () => {
  it("reports shapeBinaryAvailable according to the vendored engine", () => {
    const vendored =
      typeof vendor.PargArtifactJs.prototype.parseShapeBinary === "function";
    assert.equal(PargRuntime.shapeBinaryAvailable(), vendored);
  });

  it("parseShape agrees with the JSON engine wire through the active lane", () => {
    // With the 1.8.390 vendor (no parseShapeBinary) this exercises the JSON
    // fallback and keeps the PR green until the 1.8.40 ride rebuilds the
    // vendor wasm; with a vendor carrying parseShapeBinary the same check
    // exercises the PSW1 decoder end to end.
    const raw = new vendor.PargArtifactJs(artifactJson);
    const runtime = new PargRuntime(artifactJson);
    try {
      for (const { name } of CORPUS) {
        const input = corpusInput(name);
        const expected = JSON.parse(raw.parseShape("main", input));
        const actual = runtime.parseShape(input);
        assert.deepEqual(actual, expected, `${name}: runtime shape diverges`);
        assert.equal(
          JSON.stringify(actual),
          JSON.stringify(expected),
          `${name}: runtime key order diverges`,
        );
      }
    } finally {
      runtime.dispose();
    }
  });
});
