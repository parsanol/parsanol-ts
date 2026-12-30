// The PSW1 binary shaped-tree wire decoder (parsanol-rs#1172 wire,
// parsanol-rs#1189 wasm door `PargArtifactJs.parseShapeBinary`).
//
// The wire carries the same tree the JSON shape text carries, as typed
// tokens with per-wire tables. Layout (all varints are unsigned LEB128,
// 7 bits per byte, low group first):
//
//   magic            4 bytes: "PSW1"
//   key table        uvarint count, then count x (uvarint len, UTF-8 bytes)
//   string table     uvarint count, then count x (uvarint len, UTF-8 bytes)
//   shape table      uvarint count, then count x (uvarint arity, arity x key index)
//   value            exactly one value encoding; no trailing bytes
//
// Value tags:
//
//   0x00  null
//   0x01  false
//   0x02  true
//   0x03  integer: zigzag(i64) as uvarint
//   0x04  integer: u64 as uvarint
//   0x05  float: 8 bytes, IEEE-754 f64 little-endian
//   0x06  string: uvarint string-table index
//   0x07  array: uvarint len, then len values
//   0x08  object: uvarint shape index, then one value per shape key in order
//
// The decoder builds the same JS value tree `JSON.parse` of the JSON wire
// produces: object keys are created in shape-key order (the JSON wire's
// order), table strings are shared across repeated values, and every length
// and index is bounds-checked so a malformed wire is an error, not a hang
// or a crash.
const PSW1_MAGIC = [0x50, 0x53, 0x57, 0x31];
const MAX_DEPTH = 1000;
// A varint longer than 7 bytes can exceed the exact-integer range; the
// integer tags re-read those with BigInt so the resulting JS number is the
// nearest double, matching JSON.parse of the decimal spelling.
const SAFE_VARINT_BYTES = 7;
const UTF8 = new TextDecoder("utf-8", { fatal: true });
/** Decode a `PSW1` binary shaped-tree wire into its JS value tree. */
export function decodeShapeBinary(bytes) {
    if (bytes.length < PSW1_MAGIC.length ||
        bytes[0] !== PSW1_MAGIC[0] ||
        bytes[1] !== PSW1_MAGIC[1] ||
        bytes[2] !== PSW1_MAGIC[2] ||
        bytes[3] !== PSW1_MAGIC[3]) {
        throw new Error("not a PSW1 wire");
    }
    let pos = PSW1_MAGIC.length;
    function truncated() {
        throw new Error("truncated PSW1 wire");
    }
    function uvarint() {
        let value = 0;
        let scale = 1;
        for (let shift = 0; shift <= 63; shift += 7) {
            if (pos >= bytes.length)
                truncated();
            const byte = bytes[pos++];
            if (shift === 63 && byte > 1)
                throw new Error("PSW1 varint overflow");
            value += (byte & 0x7f) * scale;
            if (byte < 0x80)
                return value;
            scale *= 128;
        }
        throw new Error("PSW1 varint overflow");
    }
    function bigUvarint(start) {
        let value = 0n;
        let shift = 0n;
        let p = start;
        for (;;) {
            if (p >= bytes.length)
                truncated();
            const byte = bytes[p++];
            if (shift === 63n && byte > 1)
                throw new Error("PSW1 varint overflow");
            value |= BigInt(byte & 0x7f) << shift;
            if (byte < 0x80)
                return [value, p];
            shift += 7n;
            if (shift > 63n)
                throw new Error("PSW1 varint overflow");
        }
    }
    function readInteger(zigzag) {
        const start = pos;
        const raw = uvarint();
        if (pos - start > SAFE_VARINT_BYTES) {
            const [value, end] = bigUvarint(start);
            pos = end;
            if (zigzag)
                return Number((value >> 1n) ^ -(value & 1n));
            return Number(value);
        }
        if (zigzag)
            return raw % 2 === 0 ? raw / 2 : -((raw + 1) / 2);
        return raw;
    }
    function readString() {
        const length = uvarint();
        if (length > bytes.length - pos)
            truncated();
        const text = UTF8.decode(bytes.subarray(pos, pos + length));
        pos += length;
        return text;
    }
    function readTable() {
        const count = uvarint();
        if (count > bytes.length - pos)
            throw new Error("PSW1 table count exceeds the wire");
        const table = new Array(count);
        for (let index = 0; index < count; index++)
            table[index] = readString();
        return table;
    }
    const keys = readTable();
    const strings = readTable();
    const shapeCount = uvarint();
    if (shapeCount > bytes.length - pos) {
        throw new Error("PSW1 shape table count exceeds the wire");
    }
    const shapeStarts = new Int32Array(shapeCount + 1);
    const shapeKeys = [];
    for (let shape = 0; shape < shapeCount; shape++) {
        shapeStarts[shape] = shapeKeys.length;
        const arity = uvarint();
        if (arity > bytes.length - pos)
            throw new Error("PSW1 shape arity exceeds the wire");
        for (let index = 0; index < arity; index++) {
            const keyIndex = uvarint();
            if (keyIndex >= keys.length)
                throw new Error("PSW1 shape key out of range");
            shapeKeys.push(keys[keyIndex]);
        }
    }
    shapeStarts[shapeCount] = shapeKeys.length;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    function readValue(depth) {
        if (depth > MAX_DEPTH)
            throw new Error("PSW1 nesting too deep");
        if (pos >= bytes.length)
            truncated();
        const tag = bytes[pos++];
        switch (tag) {
            case 0x00:
                return null;
            case 0x01:
                return false;
            case 0x02:
                return true;
            case 0x03:
                return readInteger(true);
            case 0x04:
                return readInteger(false);
            case 0x05: {
                if (pos + 8 > bytes.length)
                    truncated();
                const value = view.getFloat64(pos, true);
                pos += 8;
                return value;
            }
            case 0x06: {
                const index = uvarint();
                if (index >= strings.length)
                    throw new Error("PSW1 string index out of range");
                return strings[index];
            }
            case 0x07: {
                const length = uvarint();
                if (length > bytes.length - pos)
                    throw new Error("PSW1 array length exceeds the wire");
                const items = new Array(length);
                for (let index = 0; index < length; index++)
                    items[index] = readValue(depth + 1);
                return items;
            }
            case 0x08: {
                const shape = uvarint();
                if (shape >= shapeCount)
                    throw new Error("PSW1 shape index out of range");
                const start = shapeStarts[shape];
                const end = shapeStarts[shape + 1];
                const object = {};
                for (let index = start; index < end; index++) {
                    const key = shapeKeys[index];
                    const item = readValue(depth + 1);
                    if (key === "__proto__") {
                        Object.defineProperty(object, key, {
                            value: item,
                            enumerable: true,
                            writable: true,
                            configurable: true,
                        });
                    }
                    else {
                        object[key] = item;
                    }
                }
                return object;
            }
            default:
                throw new Error(`unknown PSW1 value tag ${tag}`);
        }
    }
    const value = readValue(0);
    if (pos !== bytes.length)
        throw new Error("trailing bytes after the PSW1 value");
    return value;
}
