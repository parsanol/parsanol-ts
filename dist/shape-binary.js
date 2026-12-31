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
//
// rs#1209: the value walk is iterative (an explicit container stack) with
// the single-byte varint common case inlined and a per-shape key list
// resolved once, so the hot loop neither recurses nor re-reads the shape
// spans; the wire is decoded on every `parseShape` call.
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
    const end = bytes.length;
    function truncated() {
        throw new Error("truncated PSW1 wire");
    }
    function uvarint() {
        let value = 0;
        let scale = 1;
        for (let shift = 0; shift <= 63; shift += 7) {
            if (pos >= end)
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
            if (p >= end)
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
    /** zigzag-uvarint or plain-uvarint integer with the 64-bit fallback. */
    function readInteger(zigzag) {
        const start = pos;
        const raw = uvarint();
        if (pos - start > SAFE_VARINT_BYTES) {
            const [value, p] = bigUvarint(start);
            pos = p;
            if (zigzag)
                return Number((value >> 1n) ^ -(value & 1n));
            return Number(value);
        }
        if (zigzag)
            return raw % 2 === 0 ? raw / 2 : -((raw + 1) / 2);
        return raw;
    }
    function readTable() {
        const count = uvarint();
        if (count > end - pos)
            throw new Error("PSW1 table count exceeds the wire");
        const table = new Array(count);
        for (let index = 0; index < count; index++) {
            const length = uvarint();
            if (length > end - pos)
                truncated();
            // Short ASCII table strings (keys and most values) build without a
            // TextDecoder call: one `fromCharCode` per byte is ~2.5x faster
            // than a decode over a subarray view.
            if (length <= 48) {
                let text = "";
                let ascii = true;
                for (let k = 0; k < length; k++) {
                    const byte = bytes[pos + k];
                    if (byte >= 0x80) {
                        ascii = false;
                        break;
                    }
                    text += String.fromCharCode(byte);
                }
                if (ascii) {
                    pos += length;
                    table[index] = text;
                    continue;
                }
            }
            table[index] = UTF8.decode(bytes.subarray(pos, pos + length));
            pos += length;
        }
        return table;
    }
    const keys = readTable();
    const strings = readTable();
    const shapeCount = uvarint();
    if (shapeCount > end - pos) {
        throw new Error("PSW1 shape table count exceeds the wire");
    }
    // Each shape resolves to its key list once (instead of a flat index
    // array + per-object range lookup), and the `__proto__` guard is a
    // wire-level flag: a wire without that key (every PARG grammar) takes
    // the plain member-assignment loop.
    const shapes = new Array(shapeCount);
    for (let shape = 0; shape < shapeCount; shape++) {
        const arity = uvarint();
        if (arity > end - pos)
            throw new Error("PSW1 shape arity exceeds the wire");
        const shapeKeys = new Array(arity);
        for (let index = 0; index < arity; index++) {
            const keyIndex = uvarint();
            if (keyIndex >= keys.length)
                throw new Error("PSW1 shape key out of range");
            shapeKeys[index] = keys[keyIndex];
        }
        shapes[shape] = shapeKeys;
    }
    const guarded = keys.indexOf("__proto__") !== -1;
    // The float tag's view is only built when a float is actually read.
    let view = null;
    const frames = [];
    let depth = 0;
    let result;
    let done = false;
    while (!done) {
        if (depth > MAX_DEPTH)
            throw new Error("PSW1 nesting too deep");
        if (pos >= end)
            truncated();
        const tag = bytes[pos++];
        let value;
        let pushed = false;
        switch (tag) {
            case 0x00:
                value = null;
                break;
            case 0x01:
                value = false;
                break;
            case 0x02:
                value = true;
                break;
            case 0x03:
            case 0x04: {
                // One-byte varint fast path: the common case for line/column/
                // offset/length values.
                const first = bytes[pos];
                if (first < 0x80) {
                    pos++;
                    value = tag === 0x03
                        ? first % 2 === 0 ? first / 2 : -((first + 1) / 2)
                        : first;
                }
                else {
                    value = readInteger(tag === 0x03);
                }
                break;
            }
            case 0x05: {
                if (pos + 8 > end)
                    truncated();
                if (view === null) {
                    view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
                }
                value = view.getFloat64(pos, true);
                pos += 8;
                break;
            }
            case 0x06: {
                const first = bytes[pos];
                const index = first < 0x80 ? (pos++, first) : uvarint();
                if (index >= strings.length)
                    throw new Error("PSW1 string index out of range");
                value = strings[index];
                break;
            }
            case 0x07: {
                const first = bytes[pos];
                const length = first < 0x80 ? (pos++, first) : uvarint();
                if (length > end - pos)
                    throw new Error("PSW1 array length exceeds the wire");
                const array = new Array(length);
                if (length === 0) {
                    value = array;
                    break;
                }
                let frame = frames[depth];
                if (frame === undefined) {
                    frame = { container: array, keys: null, index: 0, length };
                    frames.push(frame);
                }
                else {
                    frame.container = array;
                    frame.keys = null;
                    frame.index = 0;
                    frame.length = length;
                }
                depth++;
                pushed = true;
                break;
            }
            case 0x08: {
                const first = bytes[pos];
                const shape = first < 0x80 ? (pos++, first) : uvarint();
                if (shape >= shapeCount)
                    throw new Error("PSW1 shape index out of range");
                const shapeKeys = shapes[shape];
                const length = shapeKeys.length;
                const object = {};
                if (length === 0) {
                    value = object;
                    break;
                }
                let frame = frames[depth];
                if (frame === undefined) {
                    frame = { container: object, keys: shapeKeys, index: 0, length };
                    frames.push(frame);
                }
                else {
                    frame.container = object;
                    frame.keys = shapeKeys;
                    frame.index = 0;
                    frame.length = length;
                }
                depth++;
                pushed = true;
                break;
            }
            default:
                throw new Error(`unknown PSW1 value tag ${tag}`);
        }
        if (pushed)
            continue;
        // Attach the completed value to its parent, closing every container
        // it completes on the way up.
        for (;;) {
            if (depth === 0) {
                result = value;
                done = true;
                break;
            }
            const frame = frames[depth - 1];
            const keys = frame.keys;
            if (keys === null) {
                frame.container[frame.index++] = value;
                if (frame.index < frame.length)
                    break;
                depth--;
                value = frame.container;
                continue;
            }
            const key = keys[frame.index++];
            if (!guarded || key !== "__proto__") {
                frame.container[key] = value;
            }
            else {
                Object.defineProperty(frame.container, key, {
                    value,
                    enumerable: true,
                    writable: true,
                    configurable: true,
                });
            }
            if (frame.index < frame.length)
                break;
            depth--;
            value = frame.container;
        }
    }
    if (pos !== end)
        throw new Error("trailing bytes after the PSW1 value");
    return result;
}
