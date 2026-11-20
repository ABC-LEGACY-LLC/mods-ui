/* ======================================================================
  MODS · ZIP — the package's container, written and read here

     A ZIP because that is the file a person can open, look into and send
     on: mods.json for the engine, README.md for the person. The format is
     the plain one: entries STORED (no compression), names in UTF-8, every
     date the zip epoch. So exporting the same mods twice differs only where
     the package itself says when it was made.

     Reading is more forgiving than writing, because people re-zip things:
     a DEFLATED entry is inflated with the browser's own DecompressionStream
     where it exists. Nothing is believed before it is measured. An entry
     whose stated size is past CONFIG.MODS.MAX_PACKAGE is refused before it
     is inflated, and an inflated one is cut off at that limit too, because
     a ZIP can state a small size and unpack into a large one.
   ====================================================================== */
import { CONFIG } from '../core/config.js';

// the format's own signatures and fields (APPNOTE.TXT), not tunables
const SIG_LOCAL = 0x04034b50, SIG_CENTRAL = 0x02014b50, SIG_END = 0x06054b50;
const VERSION = 20, UTF8 = 0x0800, STORED = 0, DEFLATED = 8;
const EPOCH = 0x21;          // 1980-01-01, the earliest date the format can say
const END_SIZE = 22, LOCAL_SIZE = 30, CENTRAL_SIZE = 46, COMMENT_MOST = 65535;

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

function concat(parts) {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** `[[name, Uint8Array], …]` → the bytes of a ZIP holding them, stored. */
export function zip(files) {
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  for (const [name, data] of files) {
    const n = enc.encode(name);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(LOCAL_SIZE));
    local.setUint32(0, SIG_LOCAL, true);
    local.setUint16(4, VERSION, true);
    local.setUint16(6, UTF8, true);
    local.setUint16(8, STORED, true);
    local.setUint16(12, EPOCH, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, n.length, true);
    parts.push(new Uint8Array(local.buffer), n, data);
    const c = new DataView(new ArrayBuffer(CENTRAL_SIZE));
    c.setUint32(0, SIG_CENTRAL, true);
    c.setUint16(4, VERSION, true);
    c.setUint16(6, VERSION, true);
    c.setUint16(8, UTF8, true);
    c.setUint16(10, STORED, true);
    c.setUint16(14, EPOCH, true);
    c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true);
    c.setUint32(24, data.length, true);
    c.setUint16(28, n.length, true);
    c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), n);
    offset += LOCAL_SIZE + n.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.length, 0);
  const end = new DataView(new ArrayBuffer(END_SIZE));
  end.setUint32(0, SIG_END, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return concat([...parts, ...central, new Uint8Array(end.buffer)]);
}

async function inflate(raw) {
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const reader = stream.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > CONFIG.MODS.MAX_PACKAGE) { reader.cancel(); throw new Error('unpacks past the size a package may have'); }
    chunks.push(value);
  }
  return concat(chunks);
}

/** The bytes of a ZIP → Map(name → Uint8Array). Throws, with a reason a
 *  person can read, on anything that is not a ZIP this build can open. */
export async function unzip(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = -1;
  for (let i = bytes.length - END_SIZE; i >= 0 && i >= bytes.length - END_SIZE - COMMENT_MOST; i--) {
    if (v.getUint32(i, true) === SIG_END) { end = i; break; }
  }
  if (end < 0) throw new Error('not a ZIP file');
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const dec = new TextDecoder();
  const out = new Map();
  for (let k = 0; k < count; k++) {
    if (p + CENTRAL_SIZE > bytes.length || v.getUint32(p, true) !== SIG_CENTRAL) throw new Error('a damaged ZIP file');
    const method = v.getUint16(p + 10, true);
    const packed = v.getUint32(p + 20, true), full = v.getUint32(p + 24, true);
    const nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
    const at = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + CENTRAL_SIZE, p + CENTRAL_SIZE + nlen));
    if (full > CONFIG.MODS.MAX_PACKAGE || packed > CONFIG.MODS.MAX_PACKAGE) throw new Error(`${name}: larger than a package may be`);
    if (at + LOCAL_SIZE > bytes.length || v.getUint32(at, true) !== SIG_LOCAL) throw new Error('a damaged ZIP file');
    const start = at + LOCAL_SIZE + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    const raw = bytes.subarray(start, start + packed);
    if (method === STORED) out.set(name, raw);
    else if (method === DEFLATED && typeof DecompressionStream === 'function') out.set(name, await inflate(raw));
    else throw new Error(`${name}: compressed in a way this browser cannot open`);
    p += CENTRAL_SIZE + nlen + xlen + clen;
  }
  return out;
}
