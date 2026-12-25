// A ZIP archive of files kept as they are (no compression: pictures and sounds are compressed
// already), for a browser that cannot write into a folder: one download that keeps the folders.
import type { FileMap } from "../wasm/types.ts";

const LOCAL_HEADER = 0x04034b50;
const CENTRAL_HEADER = 0x02014b50;
const END_OF_ARCHIVE = 0x06054b50;
/** The version of the format an archive with folders needs, 2.0. */
const VERSION = 20;
/** The names are UTF-8. */
const UTF8_NAMES = 0x0800;
/** 1 January 1980, the first day the format can write. */
const DATE = 0x0021;

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let value = n;
  for (let bit = 0; bit < 8; bit += 1) {
    const low = value & 1;
    value >>>= 1;
    if (low === 1) {
      value ^= 0xedb88320;
    }
  }
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Numbers one after the other, little-endian: `[value, bytes]`. */
function record(fields: readonly (readonly [number, 2 | 4])[]): Uint8Array {
  const length = fields.reduce((sum, [, size]) => sum + size, 0);
  const view = new DataView(new ArrayBuffer(length));
  let at = 0;
  for (const [value, size] of fields) {
    if (size === 2) {
      view.setUint16(at, value, true);
    } else {
      view.setUint32(at, value, true);
    }
    at += size;
  }
  return new Uint8Array(view.buffer);
}

function join(parts: readonly Uint8Array[]): Uint8Array {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const all = new Uint8Array(length);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

export function zipOf(files: FileMap): Uint8Array {
  const contents: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  const entries = Object.entries(files);
  for (const [path, bytes] of entries) {
    const name = new TextEncoder().encode(path);
    const about = [
      [VERSION, 2],
      [UTF8_NAMES, 2],
      [0, 2], // stored
      [0, 2], // midnight
      [DATE, 2],
      [crc32(bytes), 4],
      [bytes.length, 4],
      [bytes.length, 4],
      [name.length, 2],
      [0, 2], // no extra field
    ] as const;
    const header = record([[LOCAL_HEADER, 4], ...about]);
    contents.push(header, name, bytes);
    directory.push(
      record([
        [CENTRAL_HEADER, 4],
        [VERSION, 2],
        ...about,
        [0, 2], // no comment
        [0, 2], // first disk
        [0, 2],
        [0, 4],
        [offset, 4],
      ]),
      name,
    );
    offset += header.length + name.length + bytes.length;
  }
  const index = join(directory);
  const end = record([
    [END_OF_ARCHIVE, 4],
    [0, 2],
    [0, 2],
    [entries.length, 2],
    [entries.length, 2],
    [index.length, 4],
    [offset, 4],
    [0, 2],
  ]);
  return join([...contents, index, end]);
}
