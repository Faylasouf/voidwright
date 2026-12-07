/**
 * Dependency-free IEEE 802.3 CRC32 implementation for `.vwld` chunk integrity.
 */

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let bit = 0; bit < 8; bit += 1) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[i] = c >>> 0;
}

/**
 * Computes unsigned 32-bit CRC32 over a Uint8Array slice.
 * @param {Uint8Array} bytes
 * @param {number} [offset=0]
 * @param {number} [length=bytes.length - offset]
 * @returns {number} Unsigned 32-bit CRC32.
 */
export function crc32(bytes, offset = 0, length = bytes.length - offset) {
  let crc = 0xffffffff;
  const end = offset + length;
  for (let i = offset; i < end; i += 1) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
