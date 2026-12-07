import { fromAxisAngle, multiply, normalize } from '../math/quat.js';

export const BEHAVIOUR_SPIN = 1;
export const BEHAVIOUR_ORBIT = 2;
export const BEHAVIOUR_BOB = 3;

const scratchAxis = new Float32Array(3);
const scratchDeltaQuat = new Float32Array(4);
const scratchCurQuat = new Float32Array(4);
const scratchOutQuat = new Float32Array(4);

/**
 * Steps all declarative behaviours in a runtime scene without allocating.
 * Mutates scene.rotation and scene.position in place deterministically.
 *
 * Behaviour params layout (6 floats per record):
 * - SPIN:  [axisX, axisY, axisZ, speedRadSec, 0, 0]
 * - ORBIT: [centerX, centerY, centerZ, speedRadSec, phaseRad, radius]
 * - BOB:   [axisX, axisY, axisZ, amplitude, speedRadSec, phaseRad]
 *
 * @param {object} scene Runtime SoA scene created by buildScene.
 * @param {number} dtSec Fixed step delta in seconds.
 */
export function stepBehaviours(scene, dtSec) {
  const b = scene.behaviours;
  const count = b.count;
  if (count === 0 || dtSec === 0) return;

  const types = b.type;
  const entities = b.entityIndex;
  const params = b.params;
  const basePos = b.basePosition;
  const elapsed = b.elapsed;

  const pos = scene.position;
  const rot = scene.rotation;

  for (let i = 0; i < count; i += 1) {
    const type = types[i];
    const eIdx = entities[i];
    const pOff = i * 6;
    const t = elapsed[i] + dtSec;
    elapsed[i] = t;

    if (type === BEHAVIOUR_SPIN) {
      scratchAxis[0] = params[pOff];
      scratchAxis[1] = params[pOff + 1];
      scratchAxis[2] = params[pOff + 2];
      const angle = params[pOff + 3] * dtSec;
      fromAxisAngle(scratchDeltaQuat, scratchAxis, angle);

      const rOff = eIdx * 4;
      scratchCurQuat[0] = rot[rOff];
      scratchCurQuat[1] = rot[rOff + 1];
      scratchCurQuat[2] = rot[rOff + 2];
      scratchCurQuat[3] = rot[rOff + 3];

      multiply(scratchOutQuat, scratchDeltaQuat, scratchCurQuat);
      normalize(scratchOutQuat, scratchOutQuat);

      rot[rOff] = scratchOutQuat[0];
      rot[rOff + 1] = scratchOutQuat[1];
      rot[rOff + 2] = scratchOutQuat[2];
      rot[rOff + 3] = scratchOutQuat[3];
    } else if (type === BEHAVIOUR_ORBIT) {
      const cx = params[pOff];
      const cy = params[pOff + 1];
      const cz = params[pOff + 2];
      const speed = params[pOff + 3];
      const phase = params[pOff + 4];
      const radius = params[pOff + 5];
      const angle = phase + speed * t;

      const eOff = eIdx * 3;
      const bOff = i * 3;
      pos[eOff] = cx + Math.cos(angle) * radius;
      pos[eOff + 1] = basePos[bOff + 1];
      pos[eOff + 2] = cz + Math.sin(angle) * radius;
    } else if (type === BEHAVIOUR_BOB) {
      const ax = params[pOff];
      const ay = params[pOff + 1];
      const az = params[pOff + 2];
      const amplitude = params[pOff + 3];
      const speed = params[pOff + 4];
      const phase = params[pOff + 5];
      const offset = Math.sin(phase + speed * t) * amplitude;

      const eOff = eIdx * 3;
      const bOff = i * 3;
      pos[eOff] = basePos[bOff] + ax * offset;
      pos[eOff + 1] = basePos[bOff + 1] + ay * offset;
      pos[eOff + 2] = basePos[bOff + 2] + az * offset;
    }
  }
}
