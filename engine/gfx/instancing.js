/**
 * @fileoverview Zero-allocation per-instance batch builder packing 16-float
 * camera-relative model matrices and 4-float RGBA colours into preallocated Float32Arrays.
 */

export const INSTANCE_MATRIX_STRIDE = 16;
export const INSTANCE_COLOR_STRIDE = 4;

export function createInstanceBatch(maxInstances) {
  const cap = Number.isFinite(maxInstances) && maxInstances > 0 ? maxInstances | 0 : 0;
  const matrices = new Float32Array(cap * INSTANCE_MATRIX_STRIDE);
  const colors = new Float32Array(cap * INSTANCE_COLOR_STRIDE);
  let count = 0;

  function reset() { count = 0; }

  function push(matrix16, r, g, b, a = 1) {
    if (count >= cap) return false;
    const mOff = count * INSTANCE_MATRIX_STRIDE;
    for (let i = 0; i < 16; i += 1) matrices[mOff + i] = matrix16[i];
    const cOff = count * INSTANCE_COLOR_STRIDE;
    colors[cOff] = r; colors[cOff + 1] = g; colors[cOff + 2] = b; colors[cOff + 3] = a;
    count += 1;
    return true;
  }

  return {
    capacity: cap,
    get count() { return count; },
    matrices,
    colors,
    reset,
    push,
  };
}
