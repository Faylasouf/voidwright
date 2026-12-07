/**
 * @fileoverview Deterministic, allocation-free spatial hash grid broadphase for Voidwright.
 */

import { SHAPE_SPHERE } from './colliders.js';

function nextPowerOfTwo(n) {
  let p = 16;
  while (p < n) p <<= 1;
  return p;
}

function hashCell(cx, cy, cz, mask) {
  return ((Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(cz, 83492791)) >>> 0) & mask;
}

function hashPair(a, b, mask) {
  return ((Math.imul(a, 2654435761) ^ Math.imul(b, 2246822519)) >>> 0) & mask;
}

export function clear(hash) {
  const head = hash.bucketHead;
  const used = hash.usedBuckets;
  for (let i = 0; i < hash.usedBucketCount; i += 1) head[used[i]] = -1;
  hash.usedBucketCount = 0;
  hash.entryCount = 0;
  hash.pairCount = 0;
}

export function insert(hash, id, minX, minY, minZ, maxX, maxY, maxZ) {
  const inv = hash.invCellSize;
  const x0 = Math.floor(minX * inv);
  const y0 = Math.floor(minY * inv);
  const z0 = Math.floor(minZ * inv);
  const x1 = Math.floor(maxX * inv);
  const y1 = Math.floor(maxY * inv);
  const z1 = Math.floor(maxZ * inv);

  const mask = hash.tableMask;
  const head = hash.bucketHead;
  const used = hash.usedBuckets;
  const entryId = hash.entryId;
  const entryCellX = hash.entryCellX;
  const entryCellY = hash.entryCellY;
  const entryCellZ = hash.entryCellZ;
  const entryNext = hash.entryNext;
  const maxEntries = hash.maxEntries;

  let entryCount = hash.entryCount;
  let usedBucketCount = hash.usedBucketCount;

  for (let cx = x0; cx <= x1; cx += 1) {
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        if (entryCount >= maxEntries) {
          hash.entryCount = entryCount;
          hash.usedBucketCount = usedBucketCount;
          return;
        }
        const bucket = hashCell(cx, cy, cz, mask);
        const prevHead = head[bucket];
        if (prevHead === -1) used[usedBucketCount++] = bucket;
        entryId[entryCount] = id;
        entryCellX[entryCount] = cx;
        entryCellY[entryCount] = cy;
        entryCellZ[entryCount] = cz;
        entryNext[entryCount] = prevHead;
        head[bucket] = entryCount;
        entryCount += 1;
      }
    }
  }
  hash.entryCount = entryCount;
  hash.usedBucketCount = usedBucketCount;
}

export function insertStore(hash, store) {
  const count = store.count;
  const center = store.center;
  const radius = store.radius;
  const halfExtents = store.halfExtents;
  const shape = store.shape;
  for (let i = 0; i < count; i += 1) {
    const i3 = i * 3;
    const cx = center[i3];
    const cy = center[i3 + 1];
    const cz = center[i3 + 2];
    if (shape[i] === SHAPE_SPHERE) {
      const r = radius[i];
      insert(hash, i, cx - r, cy - r, cz - r, cx + r, cy + r, cz + r);
    } else {
      const hx = halfExtents[i3];
      const hy = halfExtents[i3 + 1];
      const hz = halfExtents[i3 + 2];
      insert(hash, i, cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz);
    }
  }
}

export function queryPairs(hash) {
  let stamp = (hash.queryStamp + 1) >>> 0;
  if (stamp === 0) {
    hash.pairStamp.fill(0);
    stamp = 1;
  }
  hash.queryStamp = stamp;

  const head = hash.bucketHead;
  const used = hash.usedBuckets;
  const entryId = hash.entryId;
  const entryCellX = hash.entryCellX;
  const entryCellY = hash.entryCellY;
  const entryCellZ = hash.entryCellZ;
  const entryNext = hash.entryNext;
  const pairs = hash.pairs;
  const maxPairs = hash.maxPairs;
  const pairMask = hash.pairTableMask;
  const pairStamp = hash.pairStamp;
  const pairA = hash.pairA;
  const pairB = hash.pairB;

  let pairCount = 0;

  for (let u = 0; u < hash.usedBucketCount; u += 1) {
    const bucket = used[u];
    for (let nodeA = head[bucket]; nodeA !== -1; nodeA = entryNext[nodeA]) {
      const idA = entryId[nodeA];
      const ax = entryCellX[nodeA];
      const ay = entryCellY[nodeA];
      const az = entryCellZ[nodeA];
      for (let nodeB = entryNext[nodeA]; nodeB !== -1; nodeB = entryNext[nodeB]) {
        if (entryCellX[nodeB] !== ax || entryCellY[nodeB] !== ay || entryCellZ[nodeB] !== az) continue;
        const idB = entryId[nodeB];
        if (idA === idB) continue;
        const a = idA < idB ? idA : idB;
        const b = idA < idB ? idB : idA;

        let slot = hashPair(a, b, pairMask);
        let duplicate = false;
        while (pairStamp[slot] === stamp) {
          if (pairA[slot] === a && pairB[slot] === b) {
            duplicate = true;
            break;
          }
          slot = (slot + 1) & pairMask;
        }
        if (!duplicate) {
          if (pairCount >= maxPairs) {
            hash.pairCount = pairCount;
            return pairCount;
          }
          pairStamp[slot] = stamp;
          pairA[slot] = a;
          pairB[slot] = b;
          const p2 = pairCount * 2;
          pairs[p2] = a;
          pairs[p2 + 1] = b;
          pairCount += 1;
        }
      }
    }
  }
  hash.pairCount = pairCount;
  return pairCount;
}

export function createSpatialHash(cellSize, maxPairs, maxEntries, tableSize = 4096) {
  if (!(cellSize > 0) || !Number.isFinite(cellSize)) throw new RangeError('cellSize must be positive finite');
  if (!Number.isInteger(maxPairs) || maxPairs <= 0) throw new RangeError('maxPairs must be positive integer');

  const resolvedTableSize = nextPowerOfTwo(tableSize);
  const resolvedMaxEntries = maxEntries !== undefined ? maxEntries : Math.max(4096, maxPairs * 2);
  const pairTableSize = nextPowerOfTwo(maxPairs * 2 + 1);
  const bucketHead = new Int32Array(resolvedTableSize);
  bucketHead.fill(-1);

  const hash = {
    cellSize,
    invCellSize: 1 / cellSize,
    maxPairs,
    pairs: new Int32Array(maxPairs * 2),
    pairCount: 0,
    tableSize: resolvedTableSize,
    tableMask: resolvedTableSize - 1,
    bucketHead,
    usedBuckets: new Int32Array(resolvedTableSize),
    usedBucketCount: 0,
    maxEntries: resolvedMaxEntries,
    entryId: new Int32Array(resolvedMaxEntries),
    entryCellX: new Int32Array(resolvedMaxEntries),
    entryCellY: new Int32Array(resolvedMaxEntries),
    entryCellZ: new Int32Array(resolvedMaxEntries),
    entryNext: new Int32Array(resolvedMaxEntries),
    entryCount: 0,
    pairTableMask: pairTableSize - 1,
    pairStamp: new Uint32Array(pairTableSize),
    pairA: new Int32Array(pairTableSize),
    pairB: new Int32Array(pairTableSize),
    queryStamp: 0,
    clear() { clear(hash); },
    insert(id, minX, minY, minZ, maxX, maxY, maxZ) { insert(hash, id, minX, minY, minZ, maxX, maxY, maxZ); },
    insertStore(store) { insertStore(hash, store); },
    queryPairs() { return queryPairs(hash); },
  };
  return hash;
}
