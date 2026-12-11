import { describe, expect, it } from "vitest";
import { crc32, zip } from "./zip";

/** Reads the archive back through its central directory, as any unzip tool does. */
function read(buf: Uint8Array) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const eocd = buf.length - 22;
  expect(v.getUint32(eocd, true)).toBe(0x06054b50);
  const n = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out = new Map<string, string>();
  for (let i = 0; i < n; i++) {
    expect(v.getUint32(p, true)).toBe(0x02014b50);
    const crc = v.getUint32(p + 16, true);
    const size = v.getUint32(p + 24, true);
    const nameLen = v.getUint16(p + 28, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen));
    expect(v.getUint32(local, true)).toBe(0x04034b50);
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const data = buf.subarray(start, start + size);
    expect(crc32(data)).toBe(crc);
    out.set(name, dec.decode(data));
    p += 46 + nameLen;
  }
  return out;
}

describe("zip", () => {
  it("crc32 matches the standard check value", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("round-trips paths and UTF-8 content", () => {
    const files = new Map([
      ["b/Main.kt", "fun main() {}\n"],
      ["a.txt", "héllo ✓"],
      ["empty", ""],
    ]);
    expect(read(zip(files))).toEqual(files);
  });
  it("is deterministic and sorted", () => {
    const a = zip(
      new Map([
        ["z", "1"],
        ["a", "2"],
      ]),
    );
    const b = zip(
      new Map([
        ["a", "2"],
        ["z", "1"],
      ]),
    );
    expect([...a]).toEqual([...b]);
  });
  it("refuses absolute and parent paths", () => {
    expect(() => zip(new Map([["/etc/x", ""]]))).toThrow();
    expect(() => zip(new Map([["a/../../x", ""]]))).toThrow();
  });
});
