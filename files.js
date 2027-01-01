// Finds the arcade board's ROMs in what the player picked: a .zip, or the loose files.
// Each is known by its contents (CRC-32), so names don't matter. Everything happens on the player's own device.
"use strict";
const Files = (() => {
  // The World set. Where each goes: the core's memory (0 program, 1 pictures, 2 music, 3 samples), from where, and how its bytes lie.
  const NEED = {
    f9a5ce83: ["ff_36.11f", 0, 0, "every second"], "65f11215": ["ff_42.11h", 0, 1, "every second"], e1033784: ["ff_37.12f", 0, 0x40000, "every second"], "995e968a": ["ffe_43.12h", 0, 0x40001, "every second"],
    c747696e: ["ff-32m.8h", 0, 0x80000, "swapped"],
    "9c284108": ["ff-5m.7a", 1, 0, "pairs"], a7584dfb: ["ff-7m.9a", 1, 2, "pairs"], "0b605e44": ["ff-1m.3a", 1, 4, "pairs"], "52291cd2": ["ff-3m.5a", 1, 6, "pairs"],
    b8367eb5: ["ff_09.12b", 2, 0, "music"], "375c66e7": ["ff_18.11c", 3, 0, "plain"], "1ef137f9": ["ff_19.12c", 3, 0x20000, "plain"],
  };
  const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; ++k) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n; });
  function crc(d) { let c = -1; for (let i = 0; i < d.length; ++i) c = TABLE[(c ^ d[i]) & 255] ^ c >>> 8; return ((c ^ -1) >>> 0).toString(16).padStart(8, "0"); }

  async function inflate(data) {
    if (!window.DecompressionStream) throw new Error("This browser can't open .zip files. Unzip it in the Files app and choose all the files inside.");
    return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
  }
  const isZip = (d) => d.length > 22 && d[0] === 0x50 && d[1] === 0x4b && d[2] === 3 && d[3] === 4;
  async function* unzip(d) {
    const v = new DataView(d.buffer, d.byteOffset, d.length);
    let end = d.length - 22;
    while (end >= 0 && end > d.length - 65600 && v.getUint32(end, true) !== 0x06054b50) --end;
    if (end < 0 || v.getUint32(end, true) !== 0x06054b50) throw new Error("That .zip file is damaged.");
    let at = v.getUint32(end + 16, true);
    for (let n = v.getUint16(end + 10, true); n > 0 && at + 46 <= d.length && v.getUint32(at, true) === 0x02014b50; --n) {
      const packed = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), full = v.getUint32(at + 24, true), local = v.getUint32(at + 42, true);
      const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), data = d.subarray(from, from + size);
      if (full && full < 32e6) yield packed ? await inflate(data) : data.slice();
      at += 46 + v.getUint16(at + 28, true) + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    }
  }

  // The picked files to { crc: bytes }, complete, or an Error that says what is missing.
  async function find(files) {
    const found = {};
    const look = async (data, depth) => {
      if (isZip(data) && depth < 3) { for await (const d of unzip(data)) await look(d, depth + 1); return; }
      const c = crc(data);
      if (NEED[c]) found[c] = data;
    };
    for (const f of files) if (f.size < 64e6) await look(new Uint8Array(await f.arrayBuffer()), 0);
    const all = Object.keys(NEED), missing = all.filter((c) => !found[c]).map((c) => NEED[c][0]);
    if (missing.length === all.length) throw new Error("There are no Final Fight arcade ROMs in that. Choose the .zip of the arcade board's files, World version: ffight.zip.");
    if (missing.length) throw new Error("This set lacks " + missing.length + " of the World version's files: " + missing.join(", ") + ".");
    return found;
  }

  // Lays the files out in the core's memory as the board wires them.
  function place(core, roms) {
    const M = core.HEAPU8;
    for (const c in NEED) {
      const [, room, at, how] = NEED[c], d = roms[c], to = core._room(room) + at;
      if (how === "every second") for (let i = 0; i < d.length; ++i) M[to + i * 2] = d[i];
      else if (how === "swapped") for (let i = 0; i < d.length; ++i) M[to + (i ^ 1)] = d[i];
      else if (how === "pairs") for (let i = 0; i < d.length; i += 2) { M[to + i * 4] = d[i]; M[to + i * 4 + 1] = d[i + 1]; }
      else if (how === "music") { M.set(d.subarray(0, 0x8000), to); M.set(d.subarray(0x8000), to + 0x10000); }
      else M.set(d, to);
    }
  }
  return { find, place };
})();
