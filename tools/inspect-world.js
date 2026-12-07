import { readFileSync } from 'node:fs';

import { isVwldBuffer, readCompiledWorld } from '../engine/world/read.js';
import { validateWorld } from '../engine/world/validate.js';

const inputPath = process.argv[2];
if (!inputPath) {
  process.stderr.write('Usage: node tools/inspect-world.js <file.vwld | file.world.json>\n');
  process.exit(1);
}

const raw = readFileSync(inputPath);
let world;
if (isVwldBuffer(raw)) {
  const decoded = readCompiledWorld(raw);
  world = decoded.world;
  process.stdout.write(`Format: .vwld v${decoded.header.versionMajor}.${decoded.header.versionMinor} (${raw.byteLength} bytes)\n`);
  process.stdout.write(`Chunks (${decoded.chunks.length}):\n`);
  for (const ch of decoded.chunks) {
    process.stdout.write(`  - ${ch.tag} offset=${ch.offset} length=${ch.length} crc32=0x${ch.crc32.toString(16).padStart(8, '0')}\n`);
  }
} else {
  world = JSON.parse(raw.toString('utf8'));
  process.stdout.write(`Format: .world.json (${raw.byteLength} bytes)\n`);
}

const validation = validateWorld(world);
process.stdout.write(`Name: ${(world.meta && world.meta.name) || 'Untitled'}\n`);
process.stdout.write(`Counts: entities=${validation.stats.entities}, meshes=${validation.stats.meshes}, triangles=${validation.stats.triangles}, stars=${validation.stats.stars}, lights=${validation.stats.lights}, behaviours=${validation.stats.behaviours}\n`);
process.stdout.write(`Validation: ${validation.ok ? 'OK' : 'FAILED'}\n`);
if (validation.warnings.length > 0) {
  process.stdout.write(`Warnings: ${validation.warnings.join('; ')}\n`);
}
if (!validation.ok) {
  for (const err of validation.errors) process.stderr.write(`  - ${err}\n`);
  process.exit(1);
}
