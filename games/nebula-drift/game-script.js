/**
 * G1 Proving Game ("Nebula Drift") gameplay script using ONLY the sandboxed 1.0 Script API.
 * Moves `player-ship`, harvests all 8 `crystal-*` collectibles, tracks score/timer, and signals win state.
 */

const PLAYER_ID = 'player-ship';
const CRYSTAL_PREFIX = 'crystal-';
const TOTAL_CRYSTALS = 8;

export function createNebulaDriftScript({
  onStateChange = null,
  movementState = null,
  baseSpeed = 16,
  boostMultiplier = 1.8,
  collectRadius = 2.6,
  arenaRadius = 60,
} = {}) {
  const collected = new Set();
  const state = {
    score: 0,
    totalCrystals: TOTAL_CRYSTALS,
    remaining: TOTAL_CRYSTALS,
    elapsedSec: 0,
    won: false,
  };

  function notify() {
    if (typeof onStateChange === 'function') onStateChange({ ...state });
  }

  return {
    getState: () => ({ ...state }),
    onStart(api) {
      collected.clear();
      state.score = 0;
      state.remaining = TOTAL_CRYSTALS;
      state.elapsedSec = 0;
      state.won = false;
      api.entities.setPosition(PLAYER_ID, 0, 0, 0);
      notify();
    },
    onUpdate(api, dtSec) {
      if (state.won || !(dtSec > 0)) return;
      state.elapsedSec += dtSec;

      const ship = api.entities.get(PLAYER_ID);
      if (!ship) return;

      const mv = movementState || api.input;
      const mx = Number(mv.moveX) || 0;
      const my = Number(mv.moveY) || 0;
      const mz = Number(mv.moveZ) || 0;
      const speed = baseSpeed * (mv.boost ? boostMultiplier : 1);

      let nx = ship.position[0] + mx * speed * dtSec;
      let ny = ship.position[1] + my * speed * dtSec;
      let nz = ship.position[2] + mz * speed * dtSec;

      const distOrigin = Math.hypot(nx, ny, nz);
      if (distOrigin > arenaRadius) {
        const s = arenaRadius / distOrigin;
        nx *= s; ny *= s; nz *= s;
      }
      api.entities.setPosition(PLAYER_ID, nx, ny, nz);

      const rSq = collectRadius * collectRadius;
      const allIds = api.entities.list();
      let changed = false;

      for (let i = 0; i < allIds.length; i += 1) {
        const id = allIds[i];
        if (!id.startsWith(CRYSTAL_PREFIX) || collected.has(id)) continue;
        const crystal = api.entities.get(id);
        if (!crystal) continue;
        const dx = crystal.position[0] - nx;
        const dy = crystal.position[1] - ny;
        const dz = crystal.position[2] - nz;
        if (dx * dx + dy * dy + dz * dz <= rSq) {
          collected.add(id);
          api.entities.setScale(id, 0, 0, 0);
          api.entities.setPosition(id, 0, -9999, 0);
          state.score = collected.size;
          state.remaining = Math.max(0, TOTAL_CRYSTALS - state.score);
          if (state.score >= TOTAL_CRYSTALS) state.won = true;
          changed = true;
        }
      }

      if (changed) notify();
    },
    onDestroy() {
      collected.clear();
    },
  };
}
